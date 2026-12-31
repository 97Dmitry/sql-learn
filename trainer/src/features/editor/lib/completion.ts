import type {EditorState} from '@codemirror/state'
import {hoverTooltip} from '@codemirror/view'
import {syntaxTree} from '@codemirror/language'
import {PostgreSQL, keywordCompletionSource, schemaCompletionSource, type SQLNamespace} from '@codemirror/lang-sql'
import {autocompletion, ifNotIn, type Completion, type CompletionResult, type CompletionSource} from '@codemirror/autocomplete'
import {callForm, reading, special, type Signature} from '../../../entities/database'
import {identifier, shortType, tableName, type Column, type Table} from '../../../shared/sql'

export type CompletionOptions = {
  tables: Table[]
  related: Table[]
  signatures?: Signature[]
  onHelp?: (keyword: string) => void
}

// Only the dialect and the shipped catalog mint keys. In particular, an alias
// discovered by the SQL parser and a table in sandbox never enter the profile.
export type Suggestion = Completion & {usageKey?: string; taskOnly?: boolean}
const academy = (t: Table) => (t.schema ?? 'academy') === 'academy'

function field(t: Table, c: Column): Suggestion {
  return {label: c.name, apply: identifier(c.name), type: 'property', detail: `${shortType(c.type)} · ${t.name}`,
    usageKey: academy(t) ? `column:${tableName(t)}.${c.name}` : undefined,
    info: `${tableName(t)}.${c.name}\n${c.type}${c.nullable ? ' · допускает NULL' : ' · NOT NULL'}${c.key ? ' · PK' : ''}${c.ref ? `\n→ ${c.ref}` : ''}`}
}

const avoid = ['String', 'LineComment', 'BlockComment', 'DollarQuotedString', 'QuotedIdentifier']

function position(state: EditorState, from: number) {
  const node = syntaxTree(state).resolveInner(from, -1)
  let prev = node.childBefore(from) ?? (node.to === from ? node : null)
  while (prev?.name === 'LineComment' || prev?.name === 'BlockComment') prev = prev.prevSibling
  // At the trailing space in "FROM " the cursor is outside the statement.
  if (prev?.name === 'Statement') prev = prev.lastChild
  if (prev?.name === '.') return 'qualified'
  if (!prev || prev.name === ';') return 'start'
  if (prev.name === 'Keyword' && /^(from|join|into|update|table|only)$/i.test(state.sliceDoc(prev.from, prev.to))) return 'table'
  return 'expression'
}

// CodeMirror penalizes a case mismatch more than the entire range of boost.
// Match direct prefixes in the user's case, retaining the original spelling
// for both display and insertion. Fuzzy matches keep the default score.
function rank(result: CompletionResult, prefix: string, at: ReturnType<typeof position>, counts: Record<string, number>): CompletionResult {
  const lower = prefix.toLowerCase()
  const options = result.options.map((option: Suggestion) => {
    const {usageKey, label, type} = option
    if (!usageKey || !label.toLowerCase().startsWith(lower)) return option
    const hits = counts[usageKey] ?? 0
    const contextual = (at === 'start' && type === 'keyword') || (at === 'table' && type === 'class') ||
      (at === 'expression' && (type === 'function' || (type === 'property' && !option.taskOnly)))
    // The SQL position wins over frequency; within it, each extra pick counts.
    // The total stays below 99, so a prefix cannot outrank an exact match.
    const boost = (contextual ? 50 : 0) + (hits ? 25 + 24 * hits / (hits + 4) : option.boost ?? 0)
    if (label.startsWith(prefix)) return {...option, boost}
    return {...option, boost, label: prefix + label.slice(prefix.length), displayLabel: label, apply: option.apply ?? label}
  })
  return {...result, options, getMatch: (_, matched) => matched ?? [], validFor: undefined,
    // Reuse the source list as the prefix grows or shrinks, not a prior ranking.
    update: (_, from, to, ctx) => {
      const text = ctx.state.sliceDoc(from, to)
      return /^[a-z0-9_]*$/i.test(text) ? rank(result, text, at, counts) : null
    }}
}

// Ignore other statements, comments and literals when prioritizing columns.
function inQuery(state: EditorState, tables: Table[], pos: number) {
  const mentions = new Set<string>()
  const tree = syntaxTree(state)
  const statement = tree.topNode.childBefore(pos)
  if (statement?.name !== 'Statement' || (statement.to <= pos && statement.lastChild?.name === ';')) return mentions
  const names = new Set(tables.map(t => t.name))
  const text = state.sliceDoc(statement.from, statement.to)
  for (const match of text.matchAll(/[a-z_][a-z0-9_]*/gi)) {
    const name = match[0].toLowerCase()
    if (!names.has(name) || mentions.has(name)) continue
    const node = tree.resolveInner(statement.from + match.index, 1)
    if (!avoid.includes(node.name) || node.name === 'QuotedIdentifier') mentions.add(name)
  }
  return mentions
}

export function keyword(state: EditorState, pos: number) {
  const word = state.wordAt(pos)
  if (!word || avoid.includes(syntaxTree(state).resolveInner(word.from, 1).name)) return
  let value = state.sliceDoc(word.from, word.to).toLowerCase()
  const following = state.sliceDoc(word.to, word.to + 22)
  if (/^(left|right)$/.test(value) && /^\s+(outer\s+)?join\b/i.test(following)) value += '_join'
  if (value === 'distinct' && /^\s+on\b/i.test(following)) value += '_on'
  return {value, from: word.from, to: word.to}
}

function catalog(signatures?: Signature[]) {
  const functions = new Map<string, Set<string>>()
  for (const row of signatures ?? []) {
    if (special.has(row.name)) continue
    const forms = functions.get(row.name) ?? new Set<string>()
    forms.add(callForm(row))
    functions.set(row.name, forms)
  }
  for (const [name, summary] of special) functions.set(name, new Set([summary]))
  return functions
}

export function completion({tables, related, signatures, onHelp}: CompletionOptions, suggest: boolean,
  getCounts: () => Record<string, number> | undefined) {
  const schema: Record<string, Record<string, SQLNamespace>> = Object.create(null)
  const important = new Set(related.map(tableName))
  const functions = catalog(signatures)
  const calls: Suggestion[] = Array.from(functions, ([label, forms]) => ({
    label, type: 'function', usageKey: `function:${label}`, detail: 'PostgreSQL 18', info: [...forms].join('\n'), boost: 4,
  }))
  for (const t of tables) {
    const group = schema[t.schema ?? 'academy'] ??= Object.create(null)
    const self: Suggestion = {
      label: t.name, apply: identifier(t.name), type: 'class', detail: `${t.schema ?? 'academy'} · столбцов: ${t.columns.length}`,
      usageKey: academy(t) ? `table:${tableName(t)}` : undefined,
      info: t.columns.map(c => `${c.name}: ${shortType(c.type)}`).join('\n'),
      boost: important.has(tableName(t)) ? 24 : 1,
    }
    group[t.name.replaceAll('.', '\\.')] = {self, children: t.columns.map(c => field(t, c))}
  }
  // CodeMirror resolves qualified identifiers and table aliases. Supply
  // unqualified columns only for tables in this exercise or in the current SQL.
  const columns: CompletionSource = ctx => {
    const word = ctx.matchBefore(/[a-z_][\da-z_]*/i)
    if (!word && !ctx.explicit) return null
    const from = word?.from ?? ctx.pos
    const mentioned = inQuery(ctx.state, tables, ctx.pos)
    const options: Suggestion[] = []
    for (const t of tables) {
      const used = mentioned.has(t.name)
      if (used || important.has(tableName(t))) {
        for (const c of t.columns) options.push({...field(t, c), boost: used ? 18 : 7, taskOnly: !used && mentioned.size > 0})
      }
    }
    return {from, options: [...options, ...calls], validFor: /^[\da-z_]*$/i}
  }
  const keywords = keywordCompletionSource(PostgreSQL, true, (label, type): Suggestion => ({
    label, type, boost: -1, usageKey: `keyword:${label.toLowerCase()}`,
  }))
  const names = schemaCompletionSource({dialect: PostgreSQL, schema, defaultSchema: 'academy'})
  function ranked(source: CompletionSource) {
    return ifNotIn(avoid, async ctx => {
      const result = await source(ctx)
      if (!result) return null
      const at = position(ctx.state, result.from)
      if (at === 'qualified' && source !== names) return null
      const counts = getCounts()
      return counts ? rank(result, ctx.state.sliceDoc(result.from, ctx.pos), at, counts) : result
    })
  }
  const tooltip = hoverTooltip((view, pos) => {
    const word = keyword(view.state, pos)
    if (!word) return null
    const {value, from, to} = word
    const forms = functions.get(value)
    const chapter = onHelp && reading.get(value)
    const matching = tables.filter(t => t.name === value)
    const lines = matching.map(t => `${tableName(t)} · столбцов: ${t.columns.length}`)
    if (forms && !lines.length) lines.push(...forms)
    if (!lines.length && !chapter) {
      const used = inQuery(view.state, tables, pos)
      const candidates = tables.filter(t => t.columns.some(c => c.name === value))
      const active = candidates.filter(t => used.has(t.name))
      for (const t of (active.length ? active : candidates)) {
        const c = t.columns.find(c => c.name === value)!
        lines.push(`${tableName(t)}.${value} · ${c.type}${c.nullable ? '' : ' NOT NULL'}${c.key ? ' · PK' : ''}${c.ref ? ` → ${c.ref}` : ''}`)
      }
    }
    if (!lines.length && !chapter) return null
    return {pos: from, end: to, above: true, create() {
      const dom = document.createElement('div')
      dom.className = 'sql-help'
      dom.textContent = lines.join('\n')
      if (chapter) {
        const link = document.createElement('div')
        link.textContent = `F1 · Перейти к разбору в уроке ${chapter.slice(0,5)}`
        dom.append(link)
      }
      return {dom}
    }}
  })
  return [tooltip, autocompletion({
    override: [ranked(names), ranked(columns), ranked(keywords)],
    // Once the popup is visible, an immediate Tab after Ctrl+Space must
    // accept the completion instead of inserting indentation.
    activateOnTyping: suggest, activateOnTypingDelay: 180, interactionDelay: 0,
  })]
}
