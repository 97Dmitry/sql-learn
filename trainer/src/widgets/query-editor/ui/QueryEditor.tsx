import {useImperativeHandle, useRef, useState, type ComponentProps, type ReactNode, type Ref} from 'react'
import {createPortal} from 'react-dom'
import {Columns2, FileCode2, Network} from 'lucide-react'
import {QueryDiagram} from './QueryDiagram'
import {Editor, type EditorHandle as Handle} from '../../../features/editor'
import type {Run} from '../../../shared/sql'
import type {EditorContext} from '../model/session'
import type {PlanInput} from '../../../features/results'
import {PlanButton, PlanHistory} from './QueryPlan'
import {StepsButton} from './Steps'
import {Comparison} from './Comparison'
import './query-editor.css'

export type EditorHandle = Handle & {diagram: () => void; steps: () => void; plan: () => void}
type Props = Omit<ComponentProps<typeof Editor>, 'ref'> & EditorContext & {
  ref: Ref<EditorHandle>
  onCompare?: () => void
  filename: string
  run?: Run
  index: number
  children?: ReactNode
}

// Every entry point (including temporary examples and Docker) gets the same
// controls. The parent owns the draft and the last submitted result.
export function QueryEditor({ref, onCompare, filename, run, index, session, children, ...editor}: Props) {
  const input = useRef<Handle>(null)
  const plans = useRef<HTMLButtonElement>(null)
  const steps = useRef<HTMLButtonElement>(null)
  const [tool, open] = useState<'compare'|'diagram'>()
  const {value, onChange, settings, tables, related, signatures, onNotice} = editor
  const context = {settings, tables, related, signatures, onNotice, session}
  useImperativeHandle(ref, () => ({...input.current!, plan:() => plans.current?.click(), steps:() => steps.current?.click(), diagram: () => open('diagram')}), [])
  const [recent, save] = useState<PlanInput[]>([])
  const remember = (plan: PlanInput) => save(prev => [plan, ...prev.filter(item => item !== plan)].slice(0,12))
  return <PlanHistory.Provider value={{recent,remember}}>
    <div className="file-bar">
      <FileCode2 size={17}/><span className="filename" title={filename}>{filename}</span>
      <button className="format push" aria-label="Сравнить запросы" title="Сравнить запросы" onClick={() => open('compare')} disabled={!session.ready}>
        <Columns2 size={17}/><span>Сравнить</span>
      </button>
      <button className="format" aria-label="ER-диаграмма" title="ER-диаграмма" onClick={() => open('diagram')} disabled={!session.ready}>
        <Network size={17}/><span>ER-диаграмма</span>
      </button>
      <StepsButton context={context} editor={input} value={value} button={steps}/>
      <PlanButton context={context} editor={input} value={value} run={run} index={index} button={plans}/>
      {children}
    </div>
    <Editor {...editor} ref={input}/>
    {tool === 'compare' && createPortal(<Comparison onCompare={onCompare} context={context} filename={filename} value={value}
      apply={onChange} run={run} index={index} close={() => open(undefined)}/>, document.body)}
    {tool === 'diagram' && <QueryDiagram context={context} value={value} edit={onChange} close={() => open(undefined)}/>}
  </PlanHistory.Provider>
}
