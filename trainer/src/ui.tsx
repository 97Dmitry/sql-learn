import {createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode} from 'react'
import {Check, Copy, Search, X, type LucideIcon} from 'lucide-react'
import type {Course} from './course'
import type {Database} from './postgres'
import type {Progress} from './profile'
import type {Reviews} from './reviews'
import type {Origin} from './personal'

export type Page = 'work' | 'course' | 'reference' | 'progress'
export type Panel = 'tasks' | 'settings' | 'search' | 'database' | 'shortcuts' | 'reset' | 'codex' | 'lab'
export type Doc = {path: string; anchor: string}
export type Question = {title: string; text: string; accept: string; danger?: boolean}
export type Services = {
  course: Course; store: Progress; db: Database; reviews: Reviews
  notify: (text: string) => void
  confirm: (question: Question) => Promise<boolean>
  navigate: (page: Page, moduleID?: string) => void
  panel: (panel: Panel | null) => void
  read: (path: string, anchor?: string) => void
  lookup: (word: string) => void
  experiment: (code: string) => void
  select: (id: string, tab?: 'task'|'check', attemptAt?: number) => void
  schema: (table: string) => void
  author: (source?: Origin) => void
}

export const ServicesContext = createContext<Services | null>(null)
export const useApp = () => useContext(ServicesContext)!
export const cx = (...values: (string|false|null|undefined)[]) => values.filter(Boolean).join(' ')

export function IconButton({icon: Icon, label, className, size = 18, ...props}: {
  icon: LucideIcon; label: string; size?: number
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className={cx('icon', className)} aria-label={label} title={label} {...props}>
    <Icon size={size} aria-hidden/>
  </button>
}

export function CopyButton({text, label = 'Копировать', className}: {text: string; label?: string; className?: string}) {
  const {notify} = useApp()
  const [copied, set] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => set(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  return <IconButton icon={copied ? Check : Copy} label={copied ? 'Скопировано' : label} size={16}
    className={cx(copied && 'success-text', className)} onClick={async () => {
      try {await navigator.clipboard.writeText(text); set(true)}
      catch {notify('Браузер запретил копирование. Выдели текст и нажми Ctrl+C.')}
    }}/>
}

export function Dialog({title, children, onClose, className, prefix, busy = false}: {
  title: string; children: ReactNode; onClose: () => void; prefix?: ReactNode; className?: string; busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const outside = useRef(false)
  useLayoutEffect(() => {
    const modal = ref.current!
    modal.showModal()
    modal.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () => modal.close()
  }, [])
  return <dialog ref={ref} aria-labelledby={id} className={cx('modal', className)}
    onCancel={e => {e.preventDefault(); if (!busy) onClose()}}
    onPointerDown={e => {outside.current = e.target === ref.current}}
    onClick={e => {if (outside.current && e.target === ref.current && !busy) onClose()}}>
    <div className="modal-frame">
      <header className="modal-head">{prefix}<h2 id={id}>{title}</h2>
        <IconButton icon={X} label="Закрыть" onClick={onClose} disabled={busy}/>
      </header>
      {children}
    </div>
  </dialog>
}

export function Filter({query, set, hint, focus = false}: {
  query: string; set: (s: string) => void; hint: string; focus?: boolean
}) {
  return <label className="filter">
    <Search size={17}/><input value={query} onChange={e => set(e.target.value)} placeholder={hint}
      data-autofocus={focus || undefined} aria-label={hint} autoComplete="off"/>
    {query && <IconButton icon={X} size={15} label="Очистить поиск" onClick={() => set('')}/>}
  </label>
}

export function Empty({icon: Icon, title, children}: {icon: LucideIcon; title: string; children?: ReactNode}) {
  return <div className="empty">
    <Icon size={25}/><strong>{title}</strong>{children}
  </div>
}

export function Meter({done, total}: {done: number; total: number}) {
  return <span className="meter" role="progressbar" aria-label="Выполнено" aria-valuenow={done} aria-valuemax={total} aria-valuemin={0}>
    <i style={{width: `${100 * done / (total || 1)}%`}}/>
  </span>
}
