import {useId, useMemo, useRef, useState} from 'react'
import {BookOpen, ChevronRight, ClipboardList, LibraryBig, Search, Table2} from 'lucide-react'
import {useCourse, type Exercise} from '../entities/course'
import {useNavigation} from '../shared/navigation'
import {cx, Dialog, Empty, Filter} from '../shared/ui'

export function SearchDialog({item, initialTerm}: {item: Exercise; initialTerm: string}) {
  const course = useCourse()
  const {panel, read, schema, select} = useNavigation()
  const [query, set] = useState(initialTerm)
  const [index, choose] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const listID = useId()
  const results = useMemo(() => course.find(query), [course, query])
  function open(i: number) {
    const found = results[i]
    if (found?.doc) read(found.doc)
    if (found?.table) schema(found.table)
    if (found?.id) select(found.id)
  }
  return <Dialog className="search-dialog" title="Поиск по курсу" onClose={() => panel(null)}>
    <div className="search-body" onKeyDown={e => {
      if (!results.length || e.nativeEvent.isComposing || (e.target as HTMLElement).tagName !== 'INPUT') return
      if (e.key === 'Enter') {e.preventDefault(); open(index); return}
      const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
      if (!by) return
      e.preventDefault()
      const next = Math.max(0, Math.min(results.length - 1, index + by))
      choose(next)
      list.current?.children[next]?.scrollIntoView({block: 'nearest'})
    }}>
      <Filter query={query} set={s => {set(s); choose(0); list.current?.scrollTo({top: 0})}} hint="Например, DISTINCT ON или 03.02" focus
        role="combobox" aria-label="Поиск по курсу" aria-autocomplete="list" aria-expanded={results.length > 0}
        aria-controls={results.length ? listID : undefined} aria-activedescendant={results.length ? `${listID}-${index}` : undefined}/>
      <span role="status" className="sr-only">{query.trim() && (results.length ?
        `Показано результатов: ${results.length}. Выбери результат стрелками вверх и вниз. Нажми Enter, чтобы открыть его.` : 'Совпадений нет')}</span>
      <div className="scroll search-list" ref={list} id={listID} role={results.length ? 'listbox' : undefined}
        aria-label={results.length ? 'Результаты поиска' : undefined}>
        {!query.trim() ? <>
          <div className="kicker">Быстрый доступ</div>
          <button onClick={() => read(item.lesson.path)}><BookOpen size={17}/>{item.lesson.id} · {item.lesson.title}</button>
          <button onClick={() => read(item.practice.path)}><ClipboardList size={17}/>Условия практики</button>
          <button onClick={() => read('course/reference-index.md')}><LibraryBig size={17}/>Указатель конструкций SQL</button>
        </> : results.length ? results.map((entry, i) => {
          const Icon = entry.id ? ClipboardList : entry.doc ? BookOpen : Table2
          return <button key={entry.id || entry.doc || entry.table} id={`${listID}-${i}`} role="option" tabIndex={-1}
            aria-selected={index === i} className={cx(index === i && 'selected')} onClick={() => open(i)}>
            <Icon size={17}/><div><b>{entry.title}</b><small>{entry.detail}</small></div><ChevronRight size={16}/>
          </button>
        }) : <Empty icon={Search} title="Совпадений нет">Попробуй часть названия или отдельное слово.</Empty>}
      </div>
    </div>
  </Dialog>
}
