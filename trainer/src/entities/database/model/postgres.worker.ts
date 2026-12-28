import {PGlite, type QueryOptions, type Results} from '@electric-sql/pglite'
import type {Answer, Cell, Column, Grid, SqlError, Table} from '../../../shared/sql'
import type {Request, WorkerMessage} from './protocol'
import {functionNames, type Signature} from './sqlHelp'

const send = (message: WorkerMessage) => postMessage(message)
const types = new Map<number, string>()
// The wire text preserves numeric scale, int8 precision, timestamptz offset,
// array lower bounds and PostgreSQL's spelling of booleans.
const parsers: Record<number, (raw: string) => string> = {}
const textValue = (raw: string) => raw

function describe(error: unknown): SqlError {
  const e = error as Partial<SqlError>
  return {
    message: String(e.message || 'Ошибка PostgreSQL').slice(0, 2000),
    detail: e.detail?.slice(0, 2000), hint: e.hint?.slice(0, 1000),
    code: e.code, position: Number(e.position) || undefined,
  }
}

function prepare(items: Results<unknown>[]): Grid[] {
  let budget = 1_000_000
  return items.slice(-30).map(item => {
    const columns = item.fields.map(f => ({name: f.name, type: types.get(f.dataTypeID) ?? `oid ${f.dataTypeID}`}))
    const rows: Cell[][] = []
    let clipped = false
    for (const row of item.rows as Cell[][]) {
      if (budget <= 0 || rows.length >= 500) break
      rows.push(row.map(v => {
        if (v === null) return v
        const s = String(v)
        const max = Math.max(0, Math.min(16384, budget))
        budget -= s.length + 1
        if (s.length <= max) return s
        clipped = true
        return s.slice(0, max) + '…'
      }))
    }
    return {columns, rows, clipped: clipped || rows.length < item.rows.length,
      count: item.rowCount ?? item.affectedRows ?? item.rows.length, command: item.command || 'SQL'}
  })
}

async function sandboxTables(db: PGlite) {
  const result = await db.query<Column & {relation: string}>(`
    SELECT c.relname AS relation, a.attname AS name,
           pg_catalog.format_type(a.atttypid, a.atttypmod) AS type,
           NOT a.attnotnull AS nullable
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_attribute a ON c.oid=a.attrelid
    WHERE c.relnamespace='sandbox'::regnamespace AND a.attnum>0 AND NOT a.attisdropped
          AND c.relkind IN ('r','v','m','p')
    ORDER BY c.relname,a.attnum LIMIT 500`)
  const tables = new Map<string, Table>()
  for (const {relation, ...column} of result.rows) {
    const table = tables.get(relation) ?? {name: relation, columns: [] as Column[], schema: 'sandbox', count: null}
    table.columns.push(column)
    tables.set(relation, table)
  }
  return Array.from(tables.values())
}

async function execute(db: PGlite, {sql, sandbox}: Request): Promise<Answer> {
  const started = performance.now()
  const answer: Answer = {elapsed: 0, grids: [], notices: []}
  const options: QueryOptions = {rowMode: 'array', parsers,
    onNotice: notice => {
      if (answer.notices.length < 20) answer.notices.push(String(notice.message).slice(0, 500))
    },
  }
  try {
    if (sandbox) {
      const results = await db.exec(sql, options)
      answer.grids = prepare(results)
      if (results.length > 30) answer.notices.push('Показаны последние 30 команд.')
      // A failed transaction must remain available for ROLLBACK in the editor.
      answer.tables = await sandboxTables(db).catch(() => undefined)
    } else {
      await db.exec('BEGIN READ ONLY')
      try {
        const result = await db.query<Cell[]>(sql, [], options)
        answer.grids = prepare([result])
      } finally {
        await db.exec('ROLLBACK')
      }
    }
  } catch (e) {
    answer.error = describe(e)
  }
  answer.elapsed = Math.round((performance.now() - started) * 10) / 10
  return answer
}

async function start() {
  const [db, init] = await Promise.all([PGlite.create(), fetch('/bundle/init.sql')])
  if (!init.ok) throw new Error('В сборке отсутствует набор academy.')
  // The database dies with this worker. No persistent filesystem, connection
  // string or credentials of a host installation are accepted.
  await db.exec('CREATE ROLE sql_admin NOLOGIN SUPERUSER; SET ROLE sql_admin;')
  await db.exec(await init.text())
  await db.exec(`RESET ROLE; SET SESSION AUTHORIZATION sql_student;
    SET search_path TO pg_catalog, academy; SET TIME ZONE 'UTC'; SET DateStyle TO 'ISO, MDY';`)
  const check = await db.query<{version: string; locale: string; valid: boolean}>(`
    SELECT current_setting('server_version') AS version,
           (SELECT datcollate FROM pg_database WHERE datname=current_database()) AS locale,
           current_user='sql_student' AND NOT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
           AND NOT has_table_privilege('academy.products','UPDATE')
           AND has_schema_privilege('sandbox','CREATE')
           AND EXISTS(SELECT 1 FROM academy.products) AS valid`)
  const {version, locale, valid} = check.rows[0]
  if (!valid || !version.startsWith('18.')) throw new Error('Версия PostgreSQL или права sql_student не соответствуют курсу.')
  const catalog = await db.query<{id: number; name: string}>('SELECT oid::int AS id, format_type(oid,NULL) AS name FROM pg_type')
  // PGlite merges parser maps by enumerating their own properties.
  for (const row of catalog.rows) {
    types.set(row.id, row.name)
    parsers[row.id] = textValue
  }
  const functions = await db.query<Signature>(`
    SELECT proname AS name, prokind AS kind, pg_get_function_arguments(oid) AS args,
           pg_get_function_result(oid) AS result
    FROM pg_catalog.pg_proc
    WHERE pronamespace='pg_catalog'::regnamespace AND prokind IN ('f','a','w')
      AND proname=ANY(string_to_array($1::text,' '))
    ORDER BY proname,pronargs,oid`, [functionNames.join(' ')])
  self.onmessage = async ({data}: MessageEvent<Request>) => send({answer: await execute(db, data)})
  send({ready: {version, locale, signatures: functions.rows}})
}
start().catch(error => send({fatal: describe(error).message}))
