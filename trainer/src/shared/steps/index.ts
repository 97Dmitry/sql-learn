import {parse, scanSync} from 'libpg-query'
import type {Analysis, Relation} from './types'
import {SourceText} from './source'
import {build} from './analyze'
export type * from './types'
export * from './trace'

// Loading the grammar is the only asynchronous work. Parsing never contacts a
// database, looks up a relation, or runs a function from the submitted text.
export async function analyzeSQL(sql: string, relations: readonly Relation[] = []): Promise<Analysis> {
  let version = 0
  try {
    const parsed = await parse(sql)
    version = parsed.version!
    if (Math.floor(version/10000) !== 18) throw Error('Для разбора требуется грамматика PostgreSQL 18.')
    const {tokens} = scanSync(sql)
    return build(new SourceText(sql,tokens),parsed,relations)
  } catch (e) {
    // libpg-query already subtracts 1 from PostgreSQL's one-based character
    // index. A non-BMP character takes two units in CodeMirror.
    const fault = (e as {sqlDetails?:{cursorPosition:number; message:string}}).sqlDetails
    const from = Array.from(sql).slice(0,fault?.cursorPosition ?? 0).join('').length
    const to = from + (String.fromCodePoint(sql.codePointAt(from) ?? 0).length)
    const message = fault?.message ?? (e instanceof Error ? e.message : 'Не удалось разобрать запрос.')
    return {sql,version,statements:[],scopes:[],steps:[],error:{from,to:Math.min(sql.length,to),message}}
  }
}

// Discard EXPLAIN's existing options. In particular, a request for estimates
// never inherits ANALYZE from the editor. Validate exactly one SQL statement
// both before wrapping and in the final command sent to PostgreSQL.
export async function explainSQL(text:string, analyze:boolean) {
  const parsed = await parse(text)
  const statements = parsed.stmts ?? []
  if (statements.length!==1) throw Error('Выдели одну команду для получения плана.')
  const statement = statements[0].stmt
  if (!statement) throw Error('Напиши запрос для получения плана.')
  const start = statements[0].stmt_location ?? 0
  const length = statements[0].stmt_len
  const raw = new TextDecoder().decode(new TextEncoder().encode(text).slice(start,length ? start+length : undefined))
  const {tokens} = new SourceText(raw,scanSync(raw).tokens)
  let first = 0
  if ('ExplainStmt' in statement) {
    first++
    if (tokens[first]?.word==='(' && tokens[first].mate < tokens.length-1) first=tokens[first].mate+1
    else while (['ANALYZE','ANALYSE','VERBOSE'].includes(tokens[first]?.word)) first++
  }
  const sql = raw.slice(tokens[first]?.from ?? 0).trim()
  const command = 'EXPLAIN ('+(analyze?'ANALYZE, BUFFERS, ':'')+'FORMAT JSON) '+sql
  const checked = (await parse(command)).stmts
  if (checked?.length!==1 || !checked[0].stmt || !('ExplainStmt' in checked[0].stmt)) {
    throw Error('Не удалось выделить одну команду для EXPLAIN.')
  }
  return {sql,command}
}
