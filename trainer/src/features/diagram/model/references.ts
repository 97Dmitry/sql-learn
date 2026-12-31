import {PostgreSQL} from '@codemirror/lang-sql'
import type {Relation} from './catalog'

// Keep SQL local. CodeMirror handles quoted strings, dollar bodies and nested
// comments. Only relation positions can select a table, never an alias or a
// column with the same spelling.
type Token = {word: string; quoted?: boolean; group?: Token[]}
type Scope = {tokens: Token[]; ctes: Set<string>; joined?: boolean}
const keyword = (t?: Token) => t && !t.quoted ? t.word : ''

function statements(sql: string) {
  const statements: Token[][] = [[]]
  const stack = [statements[0]]
  let quotedEnd = -1
  PostgreSQL.language.parser.parse(sql).iterate({enter(node) {
    if (node.node.firstChild || node.name.endsWith('Comment') || node.type.isError) return
    const tokens = stack.at(-1)!
    const text = sql.slice(node.from, node.to)
    if (node.name === ';') {
      if (stack.length === 1) {
        stack[0] = []
        statements.push(stack[0])
      }
    } else if (node.name === '(' || node.name === '[') {
      const group: Token[] = []
      tokens.push({word: '', group})
      stack.push(group)
    } else if (node.name === ')' || node.name === ']') {
      if (stack.length > 1) stack.pop()
    } else if (node.name === 'QuotedIdentifier') {
      const word = text.slice(1, text.endsWith('"') ? -1 : undefined).replaceAll('""', '"')
      // The SQL dialect may split "a""b" at the escaped quote.
      if (quotedEnd === node.from) tokens.at(-1)!.word += '"' + word
      else tokens.push({word, quoted: true})
      quotedEnd = node.to
    } else if (node.name.endsWith('String')) {
      tokens.push({word: ''})
    } else {
      tokens.push({word: text.replace(/[A-Z]/g, c => c.toLowerCase())})
    }
  }})
  return statements
}

// A non-recursive CTE sees preceding siblings but not itself. WITH RECURSIVE
// exposes all names in the list, including forward references.
function withList(tokens: Token[], start: number, outer: Set<string>, pending: Scope[]) {
  const recursive = keyword(tokens[start]) === 'recursive'
  let i = recursive ? start + 1 : start
  const ctes = new Set(outer)
  let after = start
  while (tokens[i]?.word) {
    const name = tokens[i++].word
    if (tokens[i]?.group) i++ // optional column names
    if (keyword(tokens[i++]) !== 'as') break
    if (keyword(tokens[i]) === 'not') i++
    if (keyword(tokens[i]) === 'materialized') i++
    const body = tokens[i++]?.group
    if (!body) break
    pending.push({tokens: body, ctes: recursive ? ctes : new Set(ctes)})
    ctes.add(name)
    after = i
    if (keyword(tokens[i++]) !== ',') break
  }
  return {ctes, after}
}

const endsList = new Set(['where','group','having','window','order','limit','offset','fetch',
  'union','except','intersect','returning','set','values','for','when','select'])

export function sqlTables(sql: string, tables: Relation[]): Set<string> {
  const found = new Set<string>()
  const qualified = new Map(tables.map(t => [t.id, t]))
  const visible = new Map(tables.filter(t => t.visible).map(t => [t.name, t]))
  const pending: Scope[] = statements(sql).map(tokens => ({tokens, ctes: new Set()}))
  // Use a work list rather than recursing on arbitrarily nested editor input.
  while (pending.length) {
    let {tokens, ctes, joined} = pending.pop()!
    const at = (i: number) => keyword(tokens[i])
    let list = !!joined, expect = !!joined, target = false, command = ''
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i], word = at(i)
      if (token.group) {
        pending.push({tokens: token.group, ctes, joined: expect})
        expect = false
        continue
      }
      if (word === 'with') {
        const scope = withList(tokens, i + 1, ctes, pending)
        ctes = scope.ctes
        i = scope.after - 1
        continue
      }
      if (word === 'select' || word === 'delete' || word === 'merge' || word === 'insert') command = word
      if (endsList.has(word)) list = false
      if (word === 'from' && at(i-1) !== 'distinct' && command ||
          word === 'join' || word === 'using' && ['delete','merge'].includes(command) && !tokens[i+1]?.group ||
          word === ',' && list) {
        list = expect = true
        target = false
        continue
      }
      if (word === 'update' && !['for','do','key'].includes(at(i-1))) command = word
      if (word === 'update' && command === word || word === 'into' || word === 'table' ||
          word === 'copy' || word === 'truncate') {
        target = expect = true
        continue
      }
      if (!expect || ['only','lateral','if','exists'].includes(word)) continue
      expect = false
      const schema = at(i+1) === '.'
      const name = schema ? tokens[i+2]?.word : token.word
      if (schema) i += 2
      if (!name || (!target && tokens[i+1]?.group)) continue // table-valued function
      const table = schema ? qualified.get(token.word + '.' + name) : !ctes.has(name) && visible.get(name)
      if (table) found.add(table.id)
    }
  }
  return found
}
