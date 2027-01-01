import {memo, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import {classHighlighter, highlightTree} from '@lezer/highlight'
import {PostgreSQL} from '@codemirror/lang-sql'
import {ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, ChevronLeft, ChevronRight, Circle, CodeXml, ExternalLink, FlaskConical, List} from 'lucide-react'
import {clean, reference, useCourse, type Lesson} from '../../../entities/course'
import {useProgress, useStore} from '../../../entities/profile'
import {pad} from '../../../shared/lib'
import {useNavigation, type Doc} from '../../../shared/navigation'
import {CopyButton, Dialog, IconButton, cx} from '../../../shared/ui'

export const SQLText = memo(function SQLText({code}: {code: string}) {
  const out: ReactNode[] = []
  let last = 0
  highlightTree(PostgreSQL.language.parser.parse(code), classHighlighter, (from, to, classes) => {
    if (from > last) out.push(code.slice(last, from))
    out.push(<span key={from} className={classes}>{code.slice(from, to)}</span>)
    last = to
  })
  if (code.length > last) out.push(code.slice(last))
  return <code>{out}</code>
})

// Personal lesson prose is escaped before rendering. GFM still detects URLs
// in plain text, so allow only the lesson's approved sources and the rubric.
export const Prose = memo(function Prose({text, path = '', className}: {
  text: string; path?: string; className?: string
}) {
  const {read, experiment} = useNavigation()
  const store = useStore()
  const personal = path.startsWith('personal/')
  const allowed = personal ? store.value.units?.find(u => path.startsWith(`personal/${u.id}/`))?.content.reading : null
  return <div className={cx('prose', className)}>
    <Markdown remarkPlugins={[gfm]} skipHtml components={{
      a: ({children, href}) => {
        if (!href) return <>{children}</>
        if (personal && href !== '../../course/review-rubric.md' &&
            !allowed?.some(key => href === reference(key))) return <>{children}</>
        if (/^https?:\/\//i.test(href)) {
          return <a href={href} rel="noreferrer noopener" target="_blank">{children}<ExternalLink size={12}/></a>
        }
        const link = new URL(href, `${location.origin}/${path}`)
        if (link.origin !== location.origin) return <>{children}</>
        return <a href={link.hash || '#'} onClick={e => {
          e.preventDefault()
          read(decodeURIComponent(link.pathname.slice(1)), decodeURIComponent(link.hash.slice(1)))
        }}>{children}</a>
      },
      img: ({alt}) => <>{alt}</>,
      pre: ({node, children}) => {
        const code = node?.children[0]
        if (code?.type !== 'element' || code.children[0]?.type !== 'text') return <pre>{children}</pre>
        const language = String(code.properties.className ?? '').replace('language-', '')
        const text = code.children[0].value.replace(/\n$/, '')
        const sql = language.toLowerCase() === 'sql'
        return <section className="snippet">
          <div><span>{language || 'Пример'}</span>
            {sql && <button className="bare" onClick={() => experiment(text)}><FlaskConical size={14}/>В редактор</button>}
            <CopyButton text={text} label="Копировать пример"/>
          </div>
          <pre>{sql ? <SQLText code={text}/> : children}</pre>
        </section>
      },
      table: ({children}) => <div className="table-scroll"><table>{children}</table></div>,
    }}>{text}</Markdown>
  </div>
})

export function ChapterList({lesson, active, onSelect}: {
  lesson: Lesson; active?: string; onSelect?: (p: string) => void
}) {
  const course = useCourse()
  const {read} = useNavigation()
  const {profile} = useProgress()
  return <div className="chapter-list">
    {lesson.chapters.map((path, i) => <button key={path} className={cx(active === path && 'selected')}
      aria-current={active === path ? 'page' : undefined}
      onClick={() => onSelect ? onSelect(path) : read(path)}>
      {profile.read[path] ? <CheckCircle2 role="img" aria-label="Прочитано" className="success-text" size={16}/> : <span>{pad(i+1)}</span>}
      <b>{course.titles.get(path)}</b>
      <ChevronRight size={15}/>
    </button>)}
  </div>
}

export function Reader({doc, back, close}: {doc: Doc; back?: () => void; close: () => void}) {
  const course = useCourse()
  const store = useStore()
  const {read, select, study} = useNavigation()
  const {profile} = useProgress()
  const {path, anchor} = doc
  const lesson = course.lessonByPath.get(path)
  const position = lesson?.chapters.indexOf(path) ?? -1
  const practice = course.practiceByPath.get(path)
  const chapters = lesson?.chapters ?? []
  const paths = lesson ? chapters : course.data.cards.includes(path) ? course.data.cards : course.data.guides
  const [showNav, setShowNav] = useState(false)
  const outlet = useRef<HTMLElement>(null)
  // Two visits to the same chapter can have different positions in the back stack.
  const positions = useRef(new WeakMap<Doc, {top: number; control?: number}>())
  const title = lesson ? `Урок ${lesson.id} · ${lesson.title}` : practice ? `Практика ${practice.id}` : 'Справочник'
  const document = course.data.docs[path]
  const readNow = profile.read[path]
  const first = lesson?.practices[0]
  const next = first?.tasks.find(t => !profile.tasks[t.id]?.done) ?? first?.tasks[0]
  const go = (p: string) => {setShowNav(false); read(p)}
  useLayoutEffect(() => {
    const parent = outlet.current!
    const saved = positions.current.get(doc)
    if (saved) {
      parent.scrollTop = saved.top
      const control = saved.control === undefined ? null : parent.querySelectorAll<HTMLElement>('a,button')[saved.control]
      ;(control ?? parent).focus({preventScroll: true})
      return
    }
    parent.scrollTop = 0
    parent.focus({preventScroll: true})
    if (!anchor) return
    const used = new Set<string>()
    for (const el of parent.querySelectorAll<HTMLElement>('h1,h2,h3,h4,h5,h6')) {
      const name = (el.textContent ?? '').normalize().toLowerCase().trim()
        .replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-')
      let id = name, n = 1
      while (used.has(id)) id = name + '-' + n++
      used.add(id)
      if (id === anchor) {
        el.tabIndex = -1
        el.focus({preventScroll: true})
        el.scrollIntoView({block: 'start'})
        break
      }
    }
  }, [doc, anchor])
  return <Dialog title={title} className="reader" onClose={close}
    prefix={<>{back && <IconButton label="К предыдущему материалу" icon={ArrowLeft} onClick={() => {setShowNav(false); back()}}/>}
      <IconButton className="menu-toggle" label="Оглавление" aria-expanded={showNav} icon={List} onClick={() => setShowNav(!showNav)}/></>}>
    <div className="reading">
      <aside className={cx(showNav && 'shown')}>
        <div className="kicker"><BookOpen/> {lesson ? 'Материалы урока' : practice ? 'Условия' : 'Разделы'}</div>
        {lesson ? <ChapterList lesson={lesson} active={path} onSelect={go}/> : practice ?
          <div className="chapter-list">{practice.tasks.map(t =>
            <button key={t.id} onClick={() => select(t.id)}><span>{pad(t.number)}</span><b>{clean(t.text).slice(0, 65)}…</b><ChevronRight size={15}/></button>)}</div> :
          <div className="chapter-list">{paths.map(p =>
            <button key={p} aria-current={p === path ? 'page' : undefined} className={cx(p === path && 'selected')} onClick={() => go(p)}>
              <b>{course.titles.get(p)}</b>
            </button>)}</div>}
      </aside>
      <div className="reading-main">
        <article ref={outlet} tabIndex={0} aria-label={course.titles.get(path) || title}
          onScroll={e => positions.current.set(doc, {top: e.currentTarget.scrollTop})}
          onClickCapture={e => {
            const control = (e.target as Element).closest('a,button')
            if (control) positions.current.set(doc, {top: e.currentTarget.scrollTop,
              control: Array.from(e.currentTarget.querySelectorAll('a,button')).indexOf(control)})
          }}>
          {lesson && <button className="link" onClick={() => study({view:'map',lesson:lesson.id,chapter:path})}>Навыки урока</button>}
          {document && <Prose text={document} path={path}/>}
          {lesson && !document && <>
            <h1>{lesson.title}</h1>
            <ChapterList lesson={lesson} onSelect={go}/>
            {lesson.practices.map(p => <button className="btn soft" key={p.id} onClick={() => read(p.path)}>
              <CodeXml size={16}/>Условия практики {p.id.slice(-2)}
            </button>)}
          </>}
          {practice && <>
            <Prose text={practice.intro} path={path}/>
            {practice.tasks.map((t, i) => <section key={t.id} className="reader-task">
              {practice.tasks[i-1]?.block !== t.block && <h2>{t.block}</h2>}
              {practice.tasks[i-1]?.block !== t.block && practice.blockIntros?.[t.block] &&
                <Prose text={practice.blockIntros[t.block]} path={path}/>}
              <div className="kicker">Задание {t.number}</div>
              <Prose text={t.text} path={path}/>
              <button className="link" onClick={() => study({view:'map',task:t.id})}>Навыки задания</button>{' '}
              <button className="link" onClick={() => select(t.id)}>Открыть задание<ArrowRight size={15}/></button>
            </section>)}
          </>}
        </article>
        {lesson && <footer className="actions">
          {position > 0 && <IconButton label="Предыдущая глава" icon={ChevronLeft} onClick={() => go(chapters[position-1])}/>}
          {position >= 0 && <button className={cx('bare', readNow && 'success-text')} onClick={() => store.change({read: {[path]: !readNow}})}>
            {readNow ? <Check size={16}/> : <Circle size={15}/>}{readNow ? 'Прочитано' : 'Отметить прочитанным'}
          </button>}
          {position + 1 < chapters.length ?
            <button className="btn soft push" onClick={() => go(chapters[position+1])}>{position < 0 ? 'Начать чтение' : 'Далее'} <ArrowRight size={16}/></button> :
            next && <button className="btn primary push" onClick={() => select(next.id)}>К практике<ArrowRight size={16}/></button>}
        </footer>}
      </div>
    </div>
  </Dialog>
}
