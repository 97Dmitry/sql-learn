import {BookOpen, Database, Download, RotateCcw} from 'lucide-react'
import {TransactionJournal} from '../../../features/transactions'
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
        text: db.sandbox ? 'Ты потеряешь все изменения в базе, включая таблицы, созданные в этой вкладке. Решения останутся в профиле.' :
          'Тренажёр создаст в памяти новую копию базы. В ней можно выполнять несколько команд подряд и менять данные в схеме sandbox. Запускай только проверенный SQL.',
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
    <p>В этой вкладке работает отдельная копия базы на PGlite. В схеме <code>academy</code> доступно {course.data.tables.length} таблиц. Тренажёр не подключается к твоим базам.</p>
    <p>{db.sandbox ? 'Можно запустить несколько команд подряд и управлять транзакциями. Свои объекты создавай в схеме sandbox. Если в транзакции произошла ошибка, выполни ROLLBACK, чтобы отменить изменения.' :
      'Запускай по одной команде. Если в редакторе несколько команд, выдели нужную. Чтобы менять данные в лабораторной работе, включи песочницу.'}</p>
    <p className="sub">На выполнение отводится {db.sandbox ? 60 : 15} с. Тренажёр показывает до 500 строк. Если перезагрузить вкладку, остановить запрос или превысить лимит времени, тренажёр создаст базу заново. Текст решений остаётся в профиле.</p>
    <div className="inline wrap">
      <TransactionJournal journal={db.journal}/>
      <button className="btn primary" onClick={() => restart(!db.sandbox)} disabled={state.phase === 'busy'}>
        <Database size={16}/>{db.sandbox ? 'Вернуть режим чтения' : 'Включить песочницу'}
      </button>
      <button className="btn outline" onClick={() => restart(db.sandbox)} disabled={state.phase === 'busy'}><RotateCcw size={16}/>Перезапустить</button>
    </div>
    <hr/>
    <h3>Лаборатория в Docker</h3>
    <p>Уже в первом уроке ты можешь запускать запросы в сеансе A на отдельном сервере PostgreSQL 18. Нужен Docker с поддержкой контейнеров Linux. После остановки сервера данные останутся в томе Docker.</p>
    <p>Основной редактор и локальная сверка работают в PGlite. Между редакторами можно переносить текст запроса. Изменения в одной базе не влияют на другую.</p>
    <button className="btn primary" onClick={() => panel('lab')}><Database size={16}/>Открыть лабораторию</button>
    <p className="sub">Чтобы работать из терминала без приложения, скачай лабораторию для Docker Compose. Она хранит данные в отдельном томе.</p>
    <div className="inline wrap">
      <a className="btn outline" href="/bundle/sql-learn-lab.zip" download><Download size={16}/>Скачать лабораторию</a>
      <button className="link" onClick={() => read('course/labs/README.md')}><BookOpen size={16}/>Открыть инструкцию</button>
    </div>
  </div>
}
