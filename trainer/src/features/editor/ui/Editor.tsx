import {useImperativeHandle, useLayoutEffect, useRef, type Ref} from 'react'
import {Compartment, EditorState, Prec} from '@codemirror/state'
import {EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder} from '@codemirror/view'
import {defaultKeymap, history, historyKeymap, indentWithTab} from '@codemirror/commands'
import {bracketMatching, HighlightStyle, indentUnit, syntaxHighlighting} from '@codemirror/language'
import {PostgreSQL, sql} from '@codemirror/lang-sql'
import {acceptCompletion, closeCompletion, completionStatus, closeBrackets, closeBracketsKeymap, pickedCompletion, startCompletion} from '@codemirror/autocomplete'
import {highlightSelectionMatches, openSearchPanel, searchKeymap} from '@codemirror/search'
import {setDiagnostics} from '@codemirror/lint'
import {tags} from '@lezer/highlight'
import {useStore, type Progress, type Settings} from '../../../entities/profile'
import {bytes} from '../../../shared/lib'
import type {Fragment, SqlError} from '../../../shared/sql'
import {completion, keyword, type CompletionOptions, type Suggestion} from '../lib/completion'

export type EditorHandle = {
  selection: () => Fragment
  format: () => Promise<void>
  insert: (text: string) => void
  locate: (offset: number) => void
  search: () => void
  suggest: () => void
}
type Props = CompletionOptions & {
  label?: string
  ref: Ref<EditorHandle>
  value: string
  settings: Pick<Settings, 'indent'|'wrap'|'suggest'|'fontSize'>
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

function settings(props: Props, store: Progress) {
  const s = props.settings
  return [
    EditorState.tabSize.of(s.indent), indentUnit.of(' '.repeat(s.indent)),
    s.wrap ? EditorView.lineWrapping : [],
    completion(props, s.suggest, () => store.value.settings.completionCounts),
  ]
}

function fragment(view: EditorView): Fragment {
  const {from, to, empty} = view.state.selection.main
  return empty ? {sql: view.state.doc.toString(), offset: 0, partial: false} :
    {sql: view.state.sliceDoc(from, to), offset: from, partial: true}
}

export function Editor(props: Props) {
  const store = useStore()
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
        current.current.onNotice('Не удалось отформатировать этот фрагмент. Текст не изменился.')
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
          syntaxHighlighting(colors), dark, config.current.of(settings(current.current, store)),
          EditorView.contentAttributes.of({'aria-label': current.current.label ?? 'Редактор SQL', spellcheck: 'false', autocapitalize: 'off'}),
          placeholder('Напиши запрос…   Ctrl + Пробел — подсказки'),
          EditorState.changeFilter.of(tr => {
            if (tr.newDoc.length <= 16000 || bytes(tr.newDoc.toString()) <= 65536) return true
            queueMicrotask(() => current.current.onNotice('Ответ превышает 64 КиБ. Вставь более короткий фрагмент.'))
            return false
          }),
          EditorView.updateListener.of(update => {
            for (const tr of update.transactions) {
              const picked: Suggestion | undefined = tr.annotation(pickedCompletion)
              if (tr.docChanged && picked?.usageKey) store.recordCompletion(picked.usageKey)
            }
            if (update.docChanged && current.current.value !== update.state.doc.toString()) {
              current.current.onChange(update.state.doc.toString())
            }
          }),
          // CodeMirror closes a visible list on blur, but a delayed request
          // can still open above the results after a click on "Run".
          EditorView.domEventHandlers({
            blur(_event, view) {
              if (completionStatus(view.state) === 'pending') closeCompletion(view)
            },
          }),
          Prec.highest(keymap.of([
            {key: 'Mod-Enter', run: view => { closeCompletion(view); current.current.onRun(); return true }},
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
  }, [store])
  useLayoutEffect(() => {
    editor.current!.dispatch({effects: config.current.reconfigure(settings(current.current, store))})
  }, [store, options.indent, options.wrap, options.suggest, tables, related, props.signatures])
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
