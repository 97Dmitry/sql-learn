import {useMemo, useRef, useState, type RefObject} from 'react'
import {AlignLeft, ArrowLeftRight, Columns2, FileInput, Network, Play, Square} from 'lucide-react'
import {Editor, type EditorHandle} from '../../../features/editor'
import {Difference, Results} from '../../../features/results'
import {message} from '../../../shared/api'
import {problemFor, type Run} from '../../../shared/sql'
import {CopyButton, Dialog, IconButton, useFeedback} from '../../../shared/ui'
import type {EditorContext} from '../model/session'
import {QueryDiagram} from './QueryDiagram'

type Variant = {code: string; run?: Run; index: number}
type Side = 0 | 1
const sides = [0, 1] as const

function stale({run, code}: Variant, source: string) {
  return !!run && (run.code !== code || run.source !== source)
}

function VariantEditor({input, variant, side, context, edit, run, pending, copy, apply, showDiagram}: {
  input: RefObject<EditorHandle | null>; variant: Variant; side: Side; context: EditorContext
  edit: (sql: string) => void; run: () => void; pending?: Side; copy: () => void
  apply: () => void; showDiagram: () => void
}) {
  const {session, ...editor} = context
  const label = `Вариант ${side + 1}`
  const current = stale(variant, session.source) ? undefined : variant.run
  const problem = useMemo(() => problemFor(current), [current])
  return <>
    <div className="variant-head">
      <strong>{label}</strong>
      <IconButton className="push" icon={AlignLeft} label={`Форматировать вариант ${side + 1}`} onClick={() => input.current?.format()}/>
      <IconButton icon={Network} label={`ER-диаграмма варианта ${side + 1}`} onClick={showDiagram} disabled={!session.ready || pending !== undefined}/>
      <CopyButton text={variant.code} label={`Копировать вариант ${side + 1}`}/>
      <IconButton icon={ArrowLeftRight} label={`Скопировать в вариант ${2 - side}`} onClick={copy} disabled={pending !== undefined}/>
    </div>
    <Editor {...editor} label={label} ref={input} value={variant.code} onChange={edit} problem={problem}
      onRun={run} onSave={apply}/>
    <div className="run-bar">
      {pending === side ? <button className="btn stop" onClick={session.cancel}><Square size={14}/>Остановить</button> :
        <button className="btn execute" aria-label={`Выполнить вариант ${side + 1}`} onClick={run}
          disabled={!session.ready || pending !== undefined || !variant.code.trim()}>
          <Play size={14} fill="currentColor"/>Выполнить<kbd>Ctrl ↵</kbd>
        </button>}
      <button className="btn check push" title="Перенести текст в исходный редактор (Ctrl + S)" onClick={apply} disabled={pending !== undefined}>
        <FileInput size={16}/>В редактор
      </button>
    </div>
  </>
}

export function Comparison({context, filename, value, apply, run, index, close}: {
  context: EditorContext; filename: string; value: string; apply: (text: string) => void
  run?: Run; index: number; close: () => void
}) {
  const {session} = context
  const {confirm, notify} = useFeedback()
  const inputs = [useRef<EditorHandle>(null), useRef<EditorHandle>(null)]
  const initial = useRef(value)
  const [variants, set] = useState<[Variant, Variant]>([{code: value, run, index}, {code: value, index: 0}])
  const [active, choose] = useState<Side>(0)
  const [pending, wait] = useState<Side>()
  const [diagram, showDiagram] = useState<Side>()
  const [diff, compare] = useState(false)
  const [left, right] = variants.map(v => v.run?.answer.grids[v.index])
  const issues = variants.flatMap((v, i) => {
    const reason = !v.run ? 'нет запуска' : v.run.answer.error ? 'ошибка выполнения' :
      v.run.source !== session.source ? 'сеанс завершён' : v.run.code !== v.code ? 'текст изменён' :
        !v.run.answer.grids[v.index]?.columns.length ? 'выбери табличный результат' : ''
    return reason ? [`Вариант ${i + 1} — ${reason}`] : []
  })
  function change(side: Side, patch: Partial<Variant>) {
    set(current => {
      const pair: [Variant, Variant] = [...current]
      pair[side] = {...current[side], ...patch}
      return pair
    })
    compare(false)
  }
  async function execute(side: Side) {
    if (!session.ready || pending !== undefined) return notify('Дождись готовности подключения.')
    const fragment = inputs[side].current!.selection()
    if (!fragment.sql.trim()) return notify('Введи SQL или выдели фрагмент.')
    const {code} = variants[side]
    const base = {id: filename, code, ...fragment, sandbox: session.sandbox}
    wait(side)
    compare(false)
    try {
      const answer = await session.query(fragment.sql)
      if (!answer) return
      change(side, {run: {...base, answer, source: answer.source}, index: Math.max(0, answer.grids.length - 1)})
    } catch (e) {
      change(side, {run: {...base, source: session.source, answer: {
        error: {message: message(e)}, elapsed: 0, grids: [], notices: [],
      }}, index: 0})
    } finally { wait(undefined) }
  }
  async function copy(side: Side) {
    const other = side === 0 ? 1 : 0
    const code = variants[side].code
    if (code !== variants[other].code) {
      if (variants[other].code && !await confirm({title: `Заменить вариант ${other + 1}?`,
        text: `В него будет скопирован весь текст варианта ${side + 1}.`, accept: 'Заменить'})) return
      change(other, {code})
    }
    choose(other)
  }
  async function transfer(side: Side) {
    if (pending !== undefined) return
    const {code} = variants[side]
    if (code === value) return notify('Текст уже есть в исходном редакторе.')
    if (!await confirm({title: 'Перенести запрос в редактор?',
      text: `Вариант ${side + 1} заменит текст в ${filename}. Запуск и проверка не выполнятся. Оба варианта останутся открытыми.`,
      accept: 'Перенести'})) return
    apply(code)
    notify('Текст перенесён в редактор.')
  }
  async function dismiss() {
    if (variants.some(v => v.code !== initial.current && v.code !== value) && !await confirm({title: 'Закрыть сравнение?',
      text: 'Временные варианты и их результаты исчезнут. Скопируй нужный SQL или перенеси его в исходный редактор.',
      accept: 'Закрыть сравнение'})) return
    close()
  }
  return <Dialog title="Сравнение запросов" prefix={<Columns2 size={20}/>} className="comparison" onClose={dismiss} busy={pending !== undefined}>
    <div className="compare-body">
      <div className="compare-intro">
        <strong>{session.source}</strong>
        <span>Оба варианта временные. Запускай их по очереди в одном сеансе. «В редактор» заменит текст в {filename}.</span>
      </div>
      <div className="switch-variant tabs">
        {sides.map(i => <button key={i} aria-pressed={i === active} onClick={() => choose(i)}>Вариант {i + 1}</button>)}
      </div>
      <div className="compare-pair compare-inputs">
        {sides.map(i => <section key={i} className="code-area" data-active={active === i}>
          <VariantEditor input={inputs[i]} side={i} context={context} variant={variants[i]} pending={pending}
            edit={code => change(i, {code})} run={() => execute(i)} copy={() => copy(i)} apply={() => transfer(i)} showDiagram={() => showDiagram(i)}/>
        </section>)}
      </div>
      <div className="tabs compare-tabs">
        <button aria-pressed={!diff} onClick={() => compare(false)}>Результаты</button>
        <button aria-pressed={diff} onClick={() => compare(true)} disabled={pending !== undefined}>Различия</button>
      </div>
      {diff && !!issues.length && <div className="compare-issues" role="status">{issues.map(s => <p key={s}>{s}</p>)}
        <button className="link" onClick={() => compare(false)}>К результатам</button>
      </div>}
      {!issues.length && left && right && <div className="compare-report" hidden={!diff}>
        <Difference left={left} right={right}/>
      </div>}
      <div className="compare-pair compare-outputs" hidden={diff}>
        {sides.map(i => {
          const v = variants[i]
          const number = v.run?.answer.grids[v.index]?.number
          return <section key={i} className="output" data-active={active === i} aria-label={`Результат варианта ${i + 1}`}>
            {v.run && pending !== i && <details className="compare-origin">
              <summary>Вариант {i + 1}{number && ` · Команда №${number}`}{v.run.partial && ' · Выделение'} · SQL</summary>
              <p>{v.run.source}{v.run.partial && ` · Смещение ${v.run.offset}`}</p>
              <pre>{v.run.sql}</pre>
            </details>}
            {v.run && v.run.source !== session.source && <span className="compare-expired">Сеанс завершён. Повтори запуск.</span>}
            <Results status={{phase: pending === i ? 'busy' : 'ready'}} run={v.run} index={v.index}
              stale={!!v.run && v.run.code !== v.code} setIndex={index => change(i, {index})} locate={pos => inputs[i].current?.locate(pos)}/>
          </section>
        })}
      </div>
    </div>
    {diagram !== undefined && <QueryDiagram context={context} value={variants[diagram].code}
      edit={code => change(diagram, {code})} close={() => showDiagram(undefined)}/>}
  </Dialog>
}
