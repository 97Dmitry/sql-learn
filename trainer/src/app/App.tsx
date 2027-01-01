import {useCallback, useEffect, useLayoutEffect, useMemo, useState} from 'react'
import {BookMarked, BookOpen, ChartNoAxesColumn, CircleAlert, Moon, Search, Settings, SquareTerminal, Sun} from 'lucide-react'
import {CourseProvider, withPersonal, type Course} from '../entities/course'
import {reading} from '../entities/database'
import {backup, useProgress, useStore} from '../entities/profile'
import {Reader} from '../features/reading'
import {useTutor} from '../features/tutor'
import {Author} from '../pages/author'
import {Curriculum} from '../pages/course'
import {DockerLab} from '../pages/lab'
import {ProgressPage} from '../pages/progress'
import {Reference} from '../pages/reference'
import {Preferences} from '../pages/settings'
import {StudyRunner, Experiment, TaskList, Workspace, defaultView, type WorkView} from '../pages/workspace'
import {NavigationProvider, type Doc, type Navigation, type StudyTarget, type Training, type Origin, type Page, type Panel} from '../shared/navigation'
import {IconButton, cx, useFeedback} from '../shared/ui'
import {SearchDialog} from './SearchDialog'
import {useProfileSync} from './useProfileSync'

const pages = [
  ['work', 'Тренажёр', SquareTerminal], ['course', 'Курс', BookOpen],
  ['reference', 'Справочник', BookMarked], ['progress', 'Прогресс', ChartNoAxesColumn],
] as const

export function App({course: base}: {course: Course}) {
  useProfileSync()
  const store = useStore()
  const reviews = useTutor()
  const {notify} = useFeedback()
  const {profile, error, conflict} = useProgress()
  const course = useMemo(() => withPersonal(base, profile.units), [base,profile.units])
  const item = course.byID.get(profile.current) ?? course.byID.get('warmup')!
  const [target, setTarget] = useState<StudyTarget>()
  const [training, train] = useState<Training>()
  const [page, setPage] = useState<Page>('work')
  const [moduleID, setModule] = useState(item.module.id)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [term, setTerm] = useState('')
  const [stack, stackDocs] = useState<Doc[]>([])
  const [trial, experiment] = useState<string>()
  const [source, compose] = useState<Origin | null>()
  const [view, setView] = useState<WorkView>(defaultView)
  const [epoch, setEpoch] = useState(0)
  const [stopped, stop] = useState(false)
  const [systemDark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const {theme} = profile.settings
  const dark = theme === 'system' ? systemDark : theme === 'dark'
  const doc = stack.at(-1)
  useEffect(() => {if (panel !== 'search') setTerm('')}, [panel])
  useLayoutEffect(() => {document.documentElement.dataset.theme = dark ? 'dark' : 'light'}, [dark])
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const change = () => setDark(query.matches)
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return
      if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK') {
        e.preventDefault()
        setPanel('search')
      }
    }
    query.addEventListener('change', change)
    window.addEventListener('keydown', key)
    return () => {
      query.removeEventListener('change', change)
      window.removeEventListener('keydown', key)
    }
  }, [])
  useEffect(() => {
    if (view.bottom === 'check' && item.task.id !== 'warmup' && !reviews.state().status) void reviews.refresh()
  }, [reviews, view.bottom, item.task.id])
  useEffect(() => {
    document.title = `${page === 'work' ? item.lesson.title : pages.find(([k]) => k === page)?.[1]} · SQL Learn`
    window.scrollTo(0, 0)
  }, [page, item.task.id, item.lesson.title])

  const navigate = useCallback<Navigation['navigate']>((target, id) => {
    setTarget(undefined)
    setPage(target)
    if (id) setModule(id)
    setPanel(null)
    stackDocs([])
    compose(undefined)
    experiment(undefined)
  }, [])
  const navigation: Navigation = useMemo<Navigation>(() => ({
    navigate, panel: setPanel, experiment, train,
    study: next => {
      navigate('progress')
      setTarget(next)
    },
    lookup: word => {
      const query = word.toLowerCase().trim().replace(/\s+/g, '_')
      const chapter = reading.get(query)
      const path = chapter && course.lessons.find(l => l.id === chapter.slice(0,5))?.chapters
        .find(p => p.includes(`/lecture/${chapter.slice(-2)}-`))
      if (path) return navigation.read(path)
      if (course.data.tables.some(t => t.name === query)) return navigation.schema(query)
      setTerm(word)
      setPanel('search')
    },
    author: origin => compose(origin ?? null),
    read: (path, anchor = '') => {
      if (path === 'course/progress.md') return navigate('progress')
      if (path === 'course/reference/README.md' || path === 'course/reference/') return navigate('reference')
      const module = course.data.modules.find(m => m.path === path)
      if (module || path === 'course/00-overview.md' || path === 'README.md') return navigate('course', module?.id)
      if (!course.data.docs[path] && !course.lessonByPath.has(path) && !course.practiceByPath.has(path)) {
        notify(`Этот файл доступен в репозитории: ${path}`)
        return
      }
      setPanel(null)
      stackDocs(list => [...list.slice(-60), {path, anchor}])
    },
    select: (id, tab, attemptAt) => {
      const target = course.byID.get(id)
      if (!target) return
      navigate('work', target.module.id)
      if (id !== store.value.current) store.change({current: id})
      setView({...defaultView, bottom: tab === 'check' ? 'check' : 'result', attemptAt})
    },
    schema: name => {
      navigate('work')
      setView(v => ({...v, left: 'schema', target: name}))
    },
  }), [course, navigate, notify, store])
  if (stopped) return <main className="boot"><img src="/logo.svg" alt=""/><h1>Сервер остановлен</h1>
    <p>Закрой окно. Чтобы продолжить работу, снова запусти SQL Learn.</p></main>
  return <CourseProvider value={course}><NavigationProvider value={navigation}>
    <header className="masthead">
      <div className="topbar">
        <button className="brand" onClick={() => navigate('work')}><img src="/logo.svg" alt=""/>SQL Learn</button>
        <nav className="top-nav" aria-label="Основные разделы">
          {pages.map(([id, title, Icon]) => <button key={id} className={cx(page === id && 'active')}
            aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon size={18}/>{title}</button>)}
        </nav>
        <div className="global-tools">
          <button className="search-toggle" aria-label="Поиск по курсу" onClick={() => setPanel('search')}>
            <Search size={17}/><span>Поиск</span><kbd>Ctrl K</kbd>
          </button>
          <IconButton icon={dark ? Sun : Moon} size={19} label={dark ? 'Включить светлую тему' : 'Включить тёмную тему'}
            onClick={() => store.change({settings: {...profile.settings, theme: dark ? 'light' : 'dark'}})}/>
          <IconButton icon={Settings} size={20} label="Настройки" onClick={() => setPanel('settings')}/>
        </div>
      </div>
    </header>
    {error && <div className="save-error" role="alert"><CircleAlert size={17}/><span>{error}</span>
      <button onClick={() => backup(profile)}>Скачать копию</button>
      {!conflict && <button onClick={() => void store.flush()}>Повторить</button>}</div>}
    <Workspace key={epoch} item={item} view={view} visible={page === 'work'} change={patch => setView(prev => ({...prev, ...patch}))}/>
    {page === 'course' && <Curriculum key={moduleID} moduleID={moduleID}/>}
    {page === 'reference' && <Reference/>}
    {page === 'progress' && <ProgressPage target={target}/>}
    {source !== undefined && <Author origin={source} close={() => compose(undefined)} added={path => {
      navigate('course','P')
      stackDocs([{path,anchor:''}])
    }}/>}
    {panel === 'tasks' ? <TaskList item={item}/> : panel === 'search' ? <SearchDialog item={item} initialTerm={term}/> :
      panel === 'lab' ? <DockerLab item={item}/> :
      panel && <Preferences key={panel} item={item} page={panel} stopped={() => stop(true)} replaced={() => {
        reviews.cancel()
        setEpoch(c => c + 1)
        setView(defaultView)
        navigate('work', course.byID.get(store.value.current)?.module.id)
      }}/>}
    {training && <StudyRunner plan={training} close={() => train(undefined)}/>}
    {doc && <Reader doc={doc} close={() => stackDocs([])}
      back={stack.length > 1 ? () => stackDocs(s => s.slice(0, -1)) : undefined}/>}
    {trial !== undefined && <Experiment item={item} initialCode={trial} close={() => experiment(undefined)}/>}
  </NavigationProvider></CourseProvider>
}
