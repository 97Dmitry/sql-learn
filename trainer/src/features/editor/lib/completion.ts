import type {EditorState} from '@codemirror/state'
import {hoverTooltip} from '@codemirror/view'
import {syntaxTree} from '@codemirror/language'
import {PostgreSQL, keywordCompletionSource, schemaCompletionSource, type SQLNamespace} from '@codemirror/lang-sql'
import {autocompletion, ifNotIn, type Completion, type CompletionSource} from '@codemirror/autocomplete'
import {callForm, reading, special, type Signature} from '../../../entities/database'
import {identifier, shortType, tableName, type Column, type Table} from '../../../shared/sql'

export type CompletionOptions = {
  tables: Table[]
  related: Table[]
  signatures?: Signature[]
  onHelp?: (keyword: string) => void
}

function field(t: Table, c: Column): Completion {
  return {label: c.name, apply: identifier(c.name), type: 'property', detail: `${shortType(c.type)} · ${t.name}`,
    info: `${tableName(t)}.${c.name}\n${c.type}${c.nullable ? ' · допускает NULL' : ' · NOT NULL'}${c.key ? ' · PK' : ''}${c.ref ? `\n→ ${c.ref}` : ''}`}
}

const avoid = ['String', 'LineComment', 'BlockComment', 'DollarQuotedString', 'QuotedIdentifier']

// Limit inference to SQL tokens, so a comment or a quoted literal containing a
// table name cannot move unrelated columns to the top of the suggestions.
function inQuery(state: EditorState, tables: Table[]) {
  const names = new Set(tables.map(t => t.name))
  const mentions = new Set<string>()
  const tree = syntaxTree(state)
  for (const match of state.doc.toString().matchAll(/[a-z_][a-z0-9_]*/gi)) {
    const name = match[0].toLowerCase()
    if (!names.has(name) || mentions.has(name)) continue
    const node = tree.resolveInner(match.index, 1)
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

export function completion({tables, related, signatures, onHelp}: CompletionOptions, suggest: boolean) {
  const schema: Record<string, Record<string, SQLNamespace>> = Object.create(null)
  const important = new Set(related.map(tableName))
  const functions = catalog(signatures)
  const calls: Completion[] = Array.from(functions, ([label, forms]) => ({
    label, type: 'function', detail: 'PostgreSQL 18', info: [...forms].join('\n'), boost: 4,
  }))
  for (const t of tables) {
    const group = schema[t.schema ?? 'academy'] ??= Object.create(null)
    group[t.name.replaceAll('.', '\\.')] = {
      self: {label: t.name, apply: identifier(t.name), type: 'class', detail: `${t.schema ?? 'academy'} · ${t.columns.length} пол.`,
        info: t.columns.map(c => `${c.name}: ${shortType(c.type)}`).join('\n'),
        boost: important.has(tableName(t)) ? 24 : 1},
      children: t.columns.map(c => field(t, c)),
    }
  }
  // CodeMirror resolves qualified identifiers and table aliases. Supply
  // unqualified columns only for tables in this exercise or in the current SQL.
  const columns: CompletionSource = ctx => {
    const word = ctx.matchBefore(/[a-z_][\da-z_]*/i)
    if (!word && !ctx.explicit) return null
    const from = word?.from ?? ctx.pos
    if (ctx.state.sliceDoc(Math.max(0, from - 1), from) === '.') return null
    const mentioned = inQuery(ctx.state, tables)
    const options: Completion[] = []
    for (const t of tables) {
      const used = mentioned.has(t.name)
      if (used || important.has(tableName(t))) {
        for (const c of t.columns) options.push({...field(t, c), boost: used ? 18 : 7})
      }
    }
    return {from, options: [...options, ...calls], validFor: /^[\da-z_]*$/i}
  }
  const tooltip = hoverTooltip((view, pos) => {
    const word = keyword(view.state, pos)
    if (!word) return null
    const {value, from, to} = word
    const forms = functions.get(value)
    const chapter = onHelp && reading.get(value)
    const matching = tables.filter(t => t.name === value)
    const lines = matching.map(t => `${tableName(t)} · ${t.columns.length} пол.`)
    if (forms && !lines.length) lines.push(...forms)
    if (!lines.length && !chapter) {
      const used = inQuery(view.state, tables)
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
    override: [
      ifNotIn(avoid, schemaCompletionSource({dialect: PostgreSQL, schema, defaultSchema: 'academy'})),
      ifNotIn(avoid, columns), ifNotIn(avoid, keywordCompletionSource(PostgreSQL, true)),
    ],
    // Once the popup is visible, an immediate Tab after Ctrl+Space must
    // accept the completion instead of inserting indentation.
    activateOnTyping: suggest, activateOnTypingDelay: 180, interactionDelay: 0,
  })]
}
