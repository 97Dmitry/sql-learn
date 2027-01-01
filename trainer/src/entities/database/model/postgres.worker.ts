import {PGlite, protocol, type QueryOptions, type Results} from '@electric-sql/pglite'
import {limitRows, type Answer, type Cell, type Column, type Grid, type SqlError, type Table} from '../../../shared/sql'
import type {Request, WorkerMessage} from './protocol'
import {eventData, eventTable} from './events'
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
  let budget: number | undefined
  const first = Math.max(0, items.length - 30)
  return items.slice(first).map((item, index) => {
    const columns = item.fields.map(f => ({name: f.name, type: types.get(f.dataTypeID) ?? `oid ${f.dataTypeID}`}))
    const limited = limitRows(item.rows as Cell[][], budget, columns)
    budget = limited.budget
    return {number: first + index + 1, columns, rows: limited.rows, clipped: limited.clipped,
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

async function start(input = 0, events = false) {
  const [db, init] = await Promise.all([PGlite.create(), fetch('/bundle/init.sql')])
  if (!init.ok) throw new Error('В сборке нет данных для схемы academy.')
  // The database dies with this worker. No persistent filesystem, connection
  // string or credentials of a host installation are accepted.
  await db.exec('CREATE ROLE sql_admin NOLOGIN SUPERUSER; SET ROLE sql_admin;')
  await db.exec(await init.text())
  // Only immutable assets in the application can populate a test copy.
  // Never take setup SQL, role names or paths from a profile or editor.
  if (input === 1 || input === 2) {
    const variant = await fetch('/bundle/case-' + input + '.sql')
    if (!variant.ok) throw new Error('В сборке отсутствуют данные для проверки.')
    await db.exec(await variant.text())
  }
  if (events) {
    await db.exec(eventTable)
    await db.exec("COPY sandbox.events FROM '/dev/blob' WITH (FORMAT CSV)", {blob:eventData(input)})
    await db.exec('ALTER TABLE sandbox.events OWNER TO sql_student')
  }
  await db.exec(`RESET ROLE; SET SESSION AUTHORIZATION sql_student;
    SET search_path TO pg_catalog, academy; SET TIME ZONE 'UTC'; SET DateStyle TO 'ISO, MDY';`)
  const check = await db.query<{pid: number; version: string; locale: string; valid: boolean}>(`
    SELECT pg_backend_pid() AS pid, current_setting('server_version') AS version,
           (SELECT datcollate FROM pg_database WHERE datname=current_database()) AS locale,
           current_user='sql_student' AND NOT (SELECT rolsuper FROM pg_roles WHERE rolname=current_user)
           AND NOT has_table_privilege('academy.products','UPDATE')
           AND has_schema_privilege('sandbox','CREATE')
           AND EXISTS(SELECT 1 FROM academy.products) AS valid`)
  const {pid, version, locale, valid} = check.rows[0]
  if (!valid || !version.startsWith('18.')) throw new Error('Проверь версию PostgreSQL и права роли sql_student. Они должны соответствовать требованиям курса.')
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
  self.onmessage = async ({data}: MessageEvent<Request>) => {
    const answer = await execute(db, data)
    if (!data.sandbox) return send({answer})
    // Sync asks for ReadyForQuery even in a failed transaction. It neither
    // runs SQL nor commits, rolls back or restarts the student's transaction.
    const wire = await db.execProtocol(protocol.serialize.sync()).catch(() => undefined)
    const ready = wire?.messages.find(m => m.name === 'readyForQuery')
    const status = ready && 'status' in ready ? ready.status : undefined
    const transaction = status === 'I' || status === 'T' || status === 'E' ? status : undefined
    send({answer, transaction})
  }
  send({ready: {pid, version, locale, signatures: functions.rows}})
}
function fatal(error: unknown) {send({fatal:describe(error).message})}
if (self.name === 'trial') {
  self.onmessage = ({data}) => {
    self.onmessage = null
    if (![0,1,2].includes(data.input)) return fatal(new Error('Неизвестный набор данных.'))
    void start(data.input, data.events === true).catch(fatal)
  }
} else void start().catch(fatal)
