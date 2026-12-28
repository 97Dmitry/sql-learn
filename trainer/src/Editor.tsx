import {useImperativeHandle, useLayoutEffect, useRef, type Ref} from 'react'
import {Compartment, EditorState, Prec} from '@codemirror/state'
import {EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, hoverTooltip, keymap, lineNumbers, placeholder} from '@codemirror/view'
import {defaultKeymap, history, historyKeymap, indentWithTab} from '@codemirror/commands'
import {bracketMatching, HighlightStyle, indentUnit, syntaxHighlighting, syntaxTree} from '@codemirror/language'
import {PostgreSQL, keywordCompletionSource, schemaCompletionSource, sql, type SQLNamespace} from '@codemirror/lang-sql'
import {acceptCompletion, autocompletion, closeBrackets, closeBracketsKeymap, ifNotIn, startCompletion, type Completion, type CompletionSource} from '@codemirror/autocomplete'
import {highlightSelectionMatches, openSearchPanel, searchKeymap} from '@codemirror/search'
import {setDiagnostics} from '@codemirror/lint'
import {tags} from '@lezer/highlight'
import {shortType, tableName, type Column, type Table} from './course'
import {bytes, type Settings} from './profile'
import type {SqlError} from './postgres'
import {callForm, reading, special, type Signature} from './sqlHelp'

export type Fragment = {sql: string; offset: number; partial: boolean}
export type EditorHandle = {
  selection: () => Fragment
  format: () => Promise<void>
  insert: (text: string) => void
  locate: (offset: number) => void
  search: () => void
  suggest: () => void
}
type Props = {
  ref: Ref<EditorHandle>
  value: string
  settings: Settings
  tables: Table[]
  related: Table[]
  signatures?: Signature[]
  onHelp?: (keyword: string) => void
  problem?: SqlError & {offset: number}
  onChange: (code: string) => void
  onNotice: (text: string) => void
  onRun: () => void
  onSave: () => void
}

const colors = HighlightStyle.define([
  {tag: tags.keyword, color: '#c6a7ff', fontWeight: '600'},
  {tag: tags.name, color: '#a9dddd'},
  {tag: [tags.typeName, tags.standard(tags.name)], color: '#95bfff'},
  {tag: [tags.number, tags.null, tags.bool], color: '#ffbd7b'},
  {tag: [tags.operator, tags.punctuation, tags.paren], color: '#d3d8eb'},
  {tag: tags.string, color: '#b2e9a9'},
  {tag: tags.comment, color: '#93a1ba', fontStyle: 'italic'},
])
const dark = EditorView.theme({
  '&': {height: '100%', background: 'transparent', color: '#dee4f3'},
  '.cm-content': {caretColor: '#f7f6ff'},
  '.cm-cursor': {borderLeftColor: '#f7f6ff'},
  '.cm-gutters': {background: 'transparent', color: '#838fa9', border: 'none'},
  '.cm-activeLineGutter': {background: 'transparent', color: '#ccd3e5'},
  '.cm-activeLine': {background: 'transparent'},
  '&.cm-focused .cm-activeLine': {background: '#ffffff08'},
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {background: '#564a91aa'},
}, {dark: true})

export const identifier = (s: string) => /^[a-z_][\da-z_]*$/.test(s) ? s : `"${s.replaceAll('"', '""')}"`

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

function keyword(state: EditorState, pos: number) {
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

function completion({tables, related, settings, signatures, onHelp}: Props) {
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
    activateOnTyping: settings.suggest, activateOnTypingDelay: 180, interactionDelay: 0,
  })]
}

function settings(props: Props) {
  const s = props.settings
  return [
    EditorState.tabSize.of(s.indent), indentUnit.of(' '.repeat(s.indent)),
    s.wrap ? EditorView.lineWrapping : [],
    completion(props),
  ]
}

function fragment(view: EditorView): Fragment {
  const {from, to, empty} = view.state.selection.main
  return empty ? {sql: view.state.doc.toString(), offset: 0, partial: false} :
    {sql: view.state.sliceDoc(from, to), offset: from, partial: true}
}

export function Editor(props: Props) {
  const {ref, value, problem, tables, related, settings: options} = props
  const current = useRef(props)
  const mount = useRef<HTMLDivElement>(null)
  const editor = useRef<EditorView | null>(null)
  const config = useRef(new Compartment())
  useLayoutEffect(() => { current.current = props })
  useImperativeHandle(ref, () => ({
    selection: () => fragment(editor.current!),
    insert(text) {
      const view = editor.current!
      view.dispatch(view.state.replaceSelection(text))
      view.focus()
    },
    locate(pos) {
      const view = editor.current!
      view.dispatch({selection: {anchor: Math.max(0, Math.min(pos, view.state.doc.length))}, scrollIntoView: true})
      view.focus()
    },
    search() {openSearchPanel(editor.current!)},
    suggest() {editor.current!.focus(); startCompletion(editor.current!)},
    async format() {
      const view = editor.current!
      const {sql, offset} = fragment(view)
      if (!sql.trim()) return
      const original = view.state.doc
      try {
        const {format} = await import('sql-formatter')
        const insert = format(sql, {language: 'postgresql', keywordCase: 'upper', tabWidth: current.current.settings.indent})
        if (view !== editor.current || view.state.doc !== original) return
        view.dispatch({changes: {from: offset, to: offset + sql.length, insert},
          selection: {anchor: offset}, scrollIntoView: true})
        view.focus()
      } catch {
        current.current.onNotice('Форматтер не распознал этот фрагмент. Исходный текст сохранён.')
      }
    },
  }), [])

  useLayoutEffect(() => {
    const view = new EditorView({
      parent: mount.current!,
      state: EditorState.create({
        doc: current.current.value,
        extensions: [
          lineNumbers(), history(), drawSelection(), highlightActiveLine(), highlightActiveLineGutter(),
          bracketMatching(), closeBrackets(), highlightSelectionMatches(), sql({dialect: PostgreSQL}),
          syntaxHighlighting(colors), dark, config.current.of(settings(current.current)),
          EditorView.contentAttributes.of({'aria-label': 'Редактор SQL', spellcheck: 'false', autocapitalize: 'off'}),
          placeholder('Напиши запрос…   Ctrl + Пробел — подсказки'),
          EditorState.changeFilter.of(tr => {
            if (tr.newDoc.length <= 16000 || bytes(tr.newDoc.toString()) <= 65536) return true
            queueMicrotask(() => current.current.onNotice('Ответ превышает 64 КиБ. Вставь фрагмент поменьше.'))
            return false
          }),
          EditorView.updateListener.of(update => {
            if (update.docChanged && current.current.value !== update.state.doc.toString()) {
              current.current.onChange(update.state.doc.toString())
            }
          }),
          Prec.highest(keymap.of([
            {key: 'Mod-Enter', run: () => { current.current.onRun(); return true }},
            {key: 'F1', run: view => {
              if (!current.current.onHelp) return false
              const {from, to, empty} = view.state.selection.main
              const term = empty ? keyword(view.state, from)?.value : view.state.sliceDoc(from, to)
              current.current.onHelp(term?.trim().slice(0, 80) ?? '')
              return true
            }},
            {key: 'Mod-s', run: () => { current.current.onSave(); return true }},
            {key: 'Shift-Alt-f', run: () => {
              if (ref && typeof ref !== 'function') void ref.current?.format()
              return true
            }},
            {key: 'Tab', run: acceptCompletion},
          ])),
          keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, ...searchKeymap, indentWithTab]),
        ],
      }),
    })
    editor.current = view
    return () => { editor.current = null; view.destroy() }
  }, [])
  useLayoutEffect(() => {
    editor.current!.dispatch({effects: config.current.reconfigure(settings(current.current))})
  }, [options, tables, related, props.signatures])
  useLayoutEffect(() => {
    const view = editor.current!
    if (view.state.doc.toString() !== value) {
      view.dispatch({changes: {from: 0, to: view.state.doc.length, insert: value}, selection: {anchor: 0}})
    }
  }, [value])
  useLayoutEffect(() => {
    const view = editor.current!
    const from = Math.min(problem?.offset ?? 0, view.state.doc.length)
    view.dispatch(setDiagnostics(view.state, problem ? [{from, to: Math.min(from + 1, view.state.doc.length),
      severity: 'error', message: problem.message}] : []))
  }, [problem])
  return <div className="sql-editor" ref={mount} style={{fontSize: options.fontSize}}/>
}
