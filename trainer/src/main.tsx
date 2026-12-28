import {createRoot} from 'react-dom/client'
import '@fontsource-variable/onest'
import '@fontsource-variable/jetbrains-mono'
import './base.css'
import './workspace.css'
import './reading.css'
import './pages.css'
import './settings.css'
import './adaptive.css'
import {Course, type Bundle} from './course'
import {Database} from './postgres'
import {Progress, api, message} from './profile'
import {Reviews} from './reviews'
import {App} from './App'

const root = createRoot(document.getElementById('root')!)

async function start() {
  root.render(<main className="boot"><img src="/logo.svg" alt=""/><h1>SQL Learn</h1><p>Открываем курс…</p></main>)
  try {
    const [response, state] = await Promise.all([
      fetch('/bundle/course.json'), api<ConstructorParameters<typeof Progress>[0]>('state'),
    ])
    if (!response.ok) throw new Error('В сборке нет материалов курса.')
    const course = new Course(await response.json() as Bundle)
    const store = new Progress(state)
    const db = new Database()
    const reviews = new Reviews(store)
    root.render(<App course={course} store={store} db={db} reviews={reviews}/>)
  } catch (e) {
    root.render(<main className="boot"><img src="/logo.svg" alt=""/><h1>Не удалось открыть тренажёр</h1>
      <p>{message(e)}</p><p>Проверь, что сервер SQL Learn работает. Открой ссылку из текущего окна сервера.</p>
      <button className="btn primary" onClick={start}>Повторить</button></main>)
  }
}

void start()
