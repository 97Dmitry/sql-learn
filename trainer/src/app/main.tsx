import {createRoot} from 'react-dom/client'
import '@fontsource-variable/onest'
import '@fontsource-variable/jetbrains-mono'
import './styles/base.css'
import './styles/workspace.css'
import './styles/reading.css'
import './styles/pages.css'
import './styles/settings.css'
import './styles/adaptive.css'
import {Course, withPersonal, type Bundle} from '../entities/course'
import {Database, DatabaseProvider} from '../entities/database'
import {Progress, ProgressProvider, type Snapshot} from '../entities/profile'
import {Reviews, TutorProvider} from '../features/tutor'
import {api, captureLaunchKey, message} from '../shared/api'
import {App} from './App'
import {Feedback} from './Feedback'

captureLaunchKey()
const root = createRoot(document.getElementById('root')!)

async function start() {
  root.render(<main className="boot"><img src="/logo.svg" alt=""/><h1>SQL Learn</h1><p>Открываем курс…</p></main>)
  try {
    const [response, state] = await Promise.all([
      fetch('/bundle/course.json'), api<Snapshot>('state'),
    ])
    if (!response.ok) throw new Error(response.status === 404 ? 'В сборке нет материалов курса.' :
      `Не удалось загрузить материалы курса (HTTP ${response.status}).`)
    const course = new Course(await response.json() as Bundle)
    const store = new Progress(state, profile => withPersonal(course,profile.units).data)
    const db = new Database()
    const reviews = new Reviews(store)
    root.render(
      <ProgressProvider value={store}>
        <DatabaseProvider value={db}>
          <TutorProvider value={reviews}>
            <Feedback><App course={course}/></Feedback>
          </TutorProvider>
        </DatabaseProvider>
      </ProgressProvider>,
    )
  } catch (e) {
    root.render(<main className="boot"><img src="/logo.svg" alt=""/><h1>Не удалось открыть тренажёр</h1>
      <p role="alert">{message(e)}</p><p>Проверь, запущен ли SQL Learn. Открой ссылку из окна работающего сервера.</p>
      <button className="btn primary" onClick={start}>Повторить</button></main>)
  }
}

void start()
