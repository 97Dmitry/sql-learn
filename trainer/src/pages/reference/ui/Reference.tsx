import {useState} from 'react'
import {BookMarked, ChevronRight, FileText, LibraryBig, Search, Table2} from 'lucide-react'
import {useCourse} from '../../../entities/course'
import {searchText} from '../../../shared/lib'
import {useNavigation} from '../../../shared/navigation'
import {Empty, Filter} from '../../../shared/ui'

export function Reference() {
  const course = useCourse()
  const {read, panel, schema} = useNavigation()
  const [query, set] = useState('')
  const q = searchText(query.trim())
  const cards = course.data.cards.filter(p => searchText(course.data.docs[p]).includes(q))
    .sort((a, b) => Number(a.includes('/module-')) - Number(b.includes('/module-')))
  const guides = course.data.guides.filter(p => searchText(course.data.docs[p]).includes(q))
  const tables = course.data.tables.filter(t => [t.name, ...t.columns.map(c => c.name)].some(s => s.includes(q)))
  return <main className="page page-scroll">
    <div className="shelf">
      <div className="section-head inline wrap"><h1>Справочник</h1>
        <button className="link push" onClick={() => panel('search')}><Search size={16}/>Искать во всём курсе</button>
      </div>
      <Filter query={query} set={set} hint="Конструкция, сообщение об ошибке, таблица или столбец"/>
      {cards.length > 0 && <>
        <h2>Правила и конструкции</h2>
        <div className="reference-cards">
          {cards.map(p => {
            const title = course.titles.get(p)!.replace(/^Справка: /, '')
            const next = title[0].toUpperCase() + title.slice(1)
            const match = next.match(/^(\d+)\. (.*)$/)
            return <button key={p} className="panel" onClick={() => read(p)}>
              <span>{match?.[1] ?? <BookMarked size={16}/>}</span>{match?.[2] ?? next}<ChevronRight size={15}/>
            </button>
          })}
        </div>
      </>}
      {tables.length > 0 && <>
        <h2>Схема <code>academy</code></h2>
        <div className="table-chips">{tables.map(t => <button key={t.name} onClick={() => schema(t.name)}>
          <Table2 size={15}/>{t.name}</button>)}</div>
      </>}
      {guides.length > 0 && <>
        <h2>Руководства и источники</h2>
        <div className="guides panel">{guides.map(p => <button key={p} onClick={() => read(p)}>
          <FileText size={16}/>{p === 'course/reference-library.md' ? 'Библиотека источников' : course.titles.get(p)}
          <ChevronRight size={16}/></button>)}</div>
      </>}
      {!cards.length && !guides.length && !tables.length && <Empty icon={LibraryBig} title="Ничего не найдено"/>}
    </div>
  </main>
}
