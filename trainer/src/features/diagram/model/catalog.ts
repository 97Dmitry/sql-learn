import type {Answer, Cell, Grid, Table} from '../../../shared/sql'

type Execute = (sql: string) => Promise<Answer | undefined>
type Key = {name: string; primary: boolean; period: boolean; columns: string[]}
export type Relation = Table & {
  id: string; oid: number; schema: string; visible: boolean; keys: Key[]
  partitioned: boolean; readAll: boolean
}
export type ForeignKey = {
  name: string; child: string; parent: string; columns: string[]; references: string[]
  unique: boolean; required: boolean; period: boolean; enforced: boolean; validated: boolean
}
export type Catalog = {tables: Relation[]; links: ForeignKey[]}
export type RowFilter = {origin: Relation; source: string[]; table: Relation; columns: string[]; values: string[]; period: boolean}

// Keep names, ordinals and FK pairs separate. The session may have a custom
// search_path, so resolve catalog objects, functions and operators explicitly.
// No data queries, user views, expression evaluation or transaction control.
const metadata = `
WITH relations AS MATERIALIZED (
  SELECT t.oid, n.nspname, t.relname, t.relkind, pg_catalog.pg_table_is_visible(t.oid) AS visible,
         pg_catalog.has_table_privilege(t.oid,'SELECT') AS read_all
  FROM pg_catalog.pg_class t
  JOIN pg_catalog.pg_namespace n ON n.oid OPERATOR(pg_catalog.=) t.relnamespace
  WHERE n.nspname OPERATOR(pg_catalog.=) ANY(ARRAY['academy','sandbox']::pg_catalog.name[])
    AND t.relkind OPERATOR(pg_catalog.=) ANY(ARRAY['r','p']::pg_catalog."char"[])
    AND pg_catalog.has_schema_privilege(n.oid,'USAGE')
    AND (pg_catalog.has_table_privilege(t.oid,'SELECT')
         OR pg_catalog.has_any_column_privilege(t.oid,'SELECT'))
), document AS MATERIALIZED (
  SELECT pg_catalog.json_build_array(
    (SELECT pg_catalog.json_agg(pg_catalog.json_build_array(
       t.oid::pg_catalog.int8, t.nspname, t.relname, t.visible, t.relkind, t.read_all) ORDER BY t.nspname, t.relname)
     FROM relations t),
    (SELECT pg_catalog.json_agg(pg_catalog.json_build_array(
       t.oid::pg_catalog.int8, a.attnum, a.attname, pg_catalog.format_type(a.atttypid,a.atttypmod),
       NOT (a.attnotnull OR d.typnotnull)) ORDER BY t.oid,a.attnum)
     FROM relations t
     JOIN pg_catalog.pg_attribute a ON a.attrelid OPERATOR(pg_catalog.=) t.oid
     JOIN pg_catalog.pg_type d ON d.oid OPERATOR(pg_catalog.=) a.atttypid
     WHERE a.attnum OPERATOR(pg_catalog.>) 0 AND NOT a.attisdropped
       AND (t.read_all OR pg_catalog.has_column_privilege(t.oid,a.attnum,'SELECT'))),
    (SELECT pg_catalog.json_agg(pg_catalog.json_build_array(
       t.oid::pg_catalog.int8, k.relname, i.indisprimary, i.indisexclusion,
       ARRAY(SELECT a.num FROM pg_catalog.unnest(i.indkey) WITH ORDINALITY AS a(num,pos)
             WHERE a.pos OPERATOR(pg_catalog.<=) i.indnkeyatts ORDER BY a.pos))
       ORDER BY t.oid,i.indisprimary DESC,i.indexrelid)
     FROM relations t
     JOIN pg_catalog.pg_index i ON i.indrelid OPERATOR(pg_catalog.=) t.oid
     JOIN pg_catalog.pg_class k ON k.oid OPERATOR(pg_catalog.=) i.indexrelid
     WHERE i.indisunique AND i.indisvalid AND i.indislive AND i.indpred IS NULL
       AND i.indexprs IS NULL),
    (SELECT pg_catalog.json_agg(pg_catalog.json_build_array(
       c.conname,c.conrelid::pg_catalog.int8,c.confrelid::pg_catalog.int8,
       c.conkey,c.confkey,c.confmatchtype,c.conenforced,c.convalidated,c.conperiod) ORDER BY c.oid)
     FROM pg_catalog.pg_constraint c
     JOIN relations child ON child.oid OPERATOR(pg_catalog.=) c.conrelid
     JOIN relations parent ON parent.oid OPERATOR(pg_catalog.=) c.confrelid
     WHERE c.contype OPERATOR(pg_catalog.=) 'f')
  )::pg_catalog.text AS body
)
SELECT pg_catalog.md5(body), pg_catalog.substr(body, pos, 3000)
FROM document, pg_catalog.generate_series(1, pg_catalog.length(body), 3000) AS part(pos)
ORDER BY pos LIMIT 64`

async function query(execute: Execute, sql: string): Promise<Grid> {
  const result = await execute(sql)
  if (result?.error) throw new Error(result.error.message)
  if (!result || result.grids.length !== 1) throw new Error('Нет результата. Проверь подключение к базе.')
  return result.grids[0]
}

type Document = [
  [number, string, string, boolean, string, boolean][],
  [number, number, string, string, boolean][],
  [number, string, boolean, boolean, number[]][],
  [string, number, number, number[], number[], string, boolean, boolean, boolean][],
]

export async function loadCatalog(execute: Execute): Promise<Catalog> {
  // Both transports clip long strings and limit result rows. One page of
  // metadata fits even when each Unicode character requires four bytes.
  const chunks: string[] = []
  let version: string | undefined
  for (;;) {
    const grid = await query(execute, metadata + ` OFFSET ${chunks.length}`)
    if (grid.clipped) throw new Error('Схема загрузилась не полностью. Повтори загрузку.')
    for (const [hash, part] of grid.rows) {
      if (!hash || !part || (version && version !== hash)) throw new Error('За время загрузки схема изменилась. Повтори загрузку.')
      version = hash
      chunks.push(part)
    }
    if (grid.rows.length < 64) break
  }
  const [relations, fields, keys, constraints]: Document = JSON.parse(chunks.join(''))
  const byOID = new Map<number, Relation>()
  const names = new Map<number, Map<number, string>>()
  for (const [oid, schema, name, visible, kind, readAll] of relations ?? []) {
    byOID.set(oid, {oid, schema, name, id: schema + '.' + name, visible, keys: [], columns: [], count: null,
      partitioned: kind === 'p', readAll})
    names.set(oid, new Map())
  }
  for (const [oid, num, name, type, nullable] of fields ?? []) {
    byOID.get(oid)!.columns.push({name, type, nullable})
    names.get(oid)!.set(num, name)
  }
  // Column grants can leave only part of a constraint readable.
  function columnsFor(oid: number, nums: number[]) {
    const columns = nums.map(i => names.get(oid)!.get(i))
    return columns.every((c): c is string => c !== undefined) ? columns : undefined
  }
  for (const [oid, name, primary, period, nums] of keys ?? []) {
    const columns = columnsFor(oid, nums)
    if (!columns) continue
    const table = byOID.get(oid)!
    table.keys.push({name, primary, period, columns})
    if (primary) for (const field of table.columns) if (columns.includes(field.name)) field.key = true
  }
  const links: ForeignKey[] = []
  for (const [name, source, target, src, dst, match, enforced, validated, period] of constraints ?? []) {
    const columns = columnsFor(source, src), references = columnsFor(target, dst)
    if (!columns || !references) continue
    const child = byOID.get(source)!, parent = byOID.get(target)!
    const fields = columns.map(column => child.columns.find(c => c.name === column)!)
    const required = enforced && validated &&
      (match === 'f' ? fields.some(c => !c.nullable) : fields.every(c => !c.nullable))
    // A PERIOD reference can span several adjacent parent records. Uniqueness
    // including the period does not limit the number of overlapping children.
    const equal = period ? columns.slice(0, -1) : columns
    const unique = child.keys.some(k => k.columns.every(c => equal.includes(c)))
    links.push({name, child: child.id, parent: parent.id, columns, references, unique, required,
      period, enforced, validated})
    fields.forEach((c, i) => {c.ref ??= parent.name + '.' + references[i]})
  }
  return {tables: [...byOID.values()], links}
}

export function follow(catalog: Catalog, link: ForeignKey, fromChild: boolean, row: Cell[], clipped = false): RowFilter | undefined {
  const origin = catalog.tables.find(t => t.id === (fromChild ? link.child : link.parent))
  const table = catalog.tables.find(t => t.id === (fromChild ? link.parent : link.child))
  if (!origin || !table || row.length !== origin.columns.length) return
  const source = fromChild ? link.columns : link.references
  const columns = fromChild ? link.references : link.columns
  const values = source.map(name => row[origin.columns.findIndex(c => c.name === name)])
  // MATCH SIMPLE rows with a NULL component have no parent. A clipped key
  // cannot safely identify a record, even when its visible prefix matches.
  if (!values.every((v): v is string => typeof v === 'string' && !(clipped && v.endsWith('…')))) return
  return {origin, source, table, columns, values, period: link.period}
}

const identifier = (name: string) => '"' + name.replaceAll('"', '""') + '"'
const literal = (value: string) => "E'" + value.replaceAll('\\', '\\\\').replaceAll("'", "''") + "'"

const pageSize = 100
export type Page = Grid & {offset: number; next?: number}

export async function preview(execute: Execute, table: Relation, filter?: RowFilter, offset = 0): Promise<Page> {
  if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(offset + pageSize)) {
    throw new Error('Не удалось определить первую строку страницы. Открой таблицу заново.')
  }
  if (!['academy','sandbox'].includes(table.schema) || !Number.isSafeInteger(table.oid) ||
      filter && (filter.table !== table || !filter.columns.length || filter.columns.length !== filter.values.length ||
      !['academy','sandbox'].includes(filter.origin.schema) || filter.source.length !== filter.columns.length ||
      filter.source.some(name => !filter.origin.columns.some(c => c.name === name)) ||
      filter.columns.some(name => !table.columns.some(c => c.name === name)))) {
    throw new Error('Связь недоступна. Вернись к схеме и обнови её.')
  }
  // Both identifiers and wire values may contain quotes, comments, etc.
  // Use E strings independently of the session's standard_conforming_strings.
  const fields = table.readAll ? 't.*' : table.columns.map(c => 't.' + identifier(c.name)).join(', ')
  // System columns require a table grant. With column grants, order only
  // by readable values, including types without their own ordering operator.
  const order = table.readAll ? 't.tableoid, t.ctid' : `ROW(${fields})::pg_catalog.text COLLATE pg_catalog."C"`
  const conditions = filter?.columns.map((name, i) => {
    const operator = filter.period && i === filter.columns.length - 1 ? '&&' : '='
    // A parent's bigint may be outside the range of its child's integer.
    // Infer the source type without reading a row or interpolating type SQL.
    const relation = identifier(filter.origin.schema) + '.' + identifier(filter.origin.name)
    const source = `SELECT s.${identifier(filter.source[i])} FROM ONLY ${relation} s WHERE FALSE`
    return `t.${identifier(name)} OPERATOR(pg_catalog.${operator}) COALESCE((${source}), ${literal(filter.values[i])})`
  }) ?? []
  // Ordinary inheritance must not add rows from unrelated child tables.
  const from = (table.partitioned ? '' : 'ONLY ') + identifier(table.schema) + '.' + identifier(table.name)
  const sql = `SELECT ${fields} FROM ${from} AS t
WHERE EXISTS (SELECT FROM pg_catalog.pg_class c
  WHERE c.oid OPERATOR(pg_catalog.=) ${table.oid}::pg_catalog.oid
    AND c.relname OPERATOR(pg_catalog.=) ${literal(table.name)}
    AND c.relnamespace OPERATOR(pg_catalog.=) ${literal(table.schema)}::pg_catalog.regnamespace)
${conditions.map(s => 'AND ' + s).join('\n')}
ORDER BY ${order}
LIMIT ${pageSize + 1} OFFSET ${offset}`
  const grid = await query(execute, sql)
  if (grid.columns.length !== table.columns.length || grid.columns.some((c, i) => c.name !== table.columns[i].name)) {
    throw new Error('Столбцы таблицы изменились. Обнови схему на диаграмме.')
  }
  // A single extra row detects the last page without a separate count query.
  // Both transports may exhaust their text budget before returning 100 rows.
  const rows = grid.rows.slice(0, pageSize)
  const next = grid.count > rows.length && rows.length ? offset + rows.length : undefined
  return {...grid, rows, count: rows.length, offset, next}
}
