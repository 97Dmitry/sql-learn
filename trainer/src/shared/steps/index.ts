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
