import {BookOpen, Database, Download, RotateCcw} from 'lucide-react'
import {useCourse} from '../../../entities/course'
import {useDatabase, useDatabaseStatus} from '../../../entities/database'
import {useNavigation} from '../../../shared/navigation'
import {cx, useFeedback} from '../../../shared/ui'

export function DatabaseSettings() {
  const db = useDatabase()
  const course = useCourse()
  const {panel, read} = useNavigation()
  const {confirm} = useFeedback()
  const state = useDatabaseStatus()
  async function restart(sandbox: boolean) {
    if (db.sandbox || sandbox) {
      if (!await confirm({
        title: db.sandbox ? 'Удалить временную песочницу?' : 'Включить песочницу?',
        text: db.sandbox ? 'Исчезнут все созданные в этой вкладке таблицы и изменения в базе. Решения останутся в профиле.' :
          'Откроется новая копия PostgreSQL в памяти. В ней можно выполнять несколько команд и изменять sandbox. Запускай только проверенный SQL.',
        accept: db.sandbox ? 'Пересоздать базу' : 'Включить', danger: db.sandbox,
      })) return
    }
    db.start(sandbox)
    panel(null)
  }
  return <div className="settings-body scroll">
    <div className="status-card">
      <span className={cx('dot', state.phase === 'ready' ? 'ok' : state.phase === 'failed' ? 'bad' : 'waiting')}/>
      <div><b>{state.phase === 'failed' ? 'Не удалось запустить базу' : state.phase === 'loading' ? 'Загрузка PostgreSQL…' :
        state.phase === 'busy' ? 'Запрос выполняется' : db.sandbox ? 'Временная песочница' : 'Только чтение'}</b>
        <p className={state.error ? 'danger-text' : 'sub'}>{state.error || `${state.info?.version ?? 'PostgreSQL 18'} · ${state.info?.locale ?? '…'} · UTC`}</p>
      </div>
    </div>
    <h3>Встроенный PostgreSQL</h3>
    <p>В этой вкладке работает отдельная копия базы на PGlite. В схеме <code>academy</code> доступно {course.data.tables.length} таблиц. Внешних подключений к твоим базам нет.</p>
    <p>{db.sandbox ? 'Доступны несколько SQL-команд и явные транзакции. Для своих объектов указывай схему sandbox. Выйди из транзакции после ошибки через ROLLBACK.' :
      'Выполняется одна команда или выделенный фрагмент в транзакции только для чтения. Для изменения данных в лабораторных включи песочницу.'}</p>
    <p className="sub">Ограничения: {db.sandbox ? 60 : 15} с на запуск, показ до 500 строк. Перезагрузка вкладки, остановка запроса или тайм-аут очищают временную базу. В профиле хранится текст решений.</p>
    <div className="inline wrap">
      <button className="btn primary" onClick={() => restart(!db.sandbox)} disabled={state.phase === 'busy'}>
        <Database size={16}/>{db.sandbox ? 'Вернуть режим чтения' : 'Включить песочницу'}
      </button>
      <button className="btn outline" onClick={() => restart(db.sandbox)} disabled={state.phase === 'busy'}><RotateCcw size={16}/>Перезапустить</button>
    </div>
    <hr/>
    <h3>Лаборатория в Docker</h3>
    <p>С первого урока можно выполнять SQL на отдельном PostgreSQL 18 в сеансе A. Для этого нужен Docker с Linux-контейнерами. Данные сохраняются в томе после остановки сервера.</p>
    <p>Основной редактор и локальная сверка продолжают работать в PGlite. Между редакторами можно перенести текст SQL. Данные двух баз независимы.</p>
    <button className="btn primary" onClick={() => panel('lab')}><Database size={16}/>Открыть лабораторию</button>
    <p className="sub">Для работы из терминала без приложения есть отдельная лаборатория с Docker Compose. Она использует свой том.</p>
    <div className="inline wrap">
      <a className="btn outline" href="/bundle/sql-learn-lab.zip" download><Download size={16}/>Скачать лабораторию</a>
      <button className="link" onClick={() => read('course/labs/README.md')}><BookOpen size={16}/>Открыть инструкцию</button>
    </div>
  </div>
}
