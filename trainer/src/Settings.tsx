import {useEffect, useRef, useState, useSyncExternalStore} from 'react'
import {ArrowLeft, BookOpen, Bot, Check, ChevronRight, Database, Download, ExternalLink, FileUp, KeyRound, Keyboard, LoaderCircle, LogIn, LogOut, Power, RefreshCw, RotateCcw, Settings2, Trash2} from 'lucide-react'
import type {Exercise} from './course'
import {DockerLab} from './DockerLab'
import {detachCleared} from './personal'
import {api, backup, message, useProgress, type Profile, type Settings} from './profile'
import {choice, useReviews} from './reviews'
import {CopyButton, cx, Dialog, IconButton, useApp, type Panel} from './ui'

const shortcuts = [
  ['Ctrl + Enter', 'Выполнить запрос или выделенный фрагмент'],
  ['Ctrl + Пробел', 'Подсказки по таблицам, полям и функциям'],
  ['F1', 'Разбор слова или выделения в основном редакторе'],
  ['Alt + Shift + F', 'Форматировать SQL или выделенный фрагмент'],
  ['Ctrl + S', 'Сохранить отдельную версию ответа'],
  ['Ctrl + F', 'Найти в редакторе'],
  ['Ctrl + Z', 'Отменить изменение текста'],
  ['Ctrl + K', 'Найти задание, материал или таблицу'],
  ['Esc', 'Закрыть окно или выйти из режима фокуса'],
]

function Hotkeys() {
  return <div className="settings-body scroll">
    <dl className="shortcuts">
      {shortcuts.map(([keys, label]) => <div key={keys}><dt>{label}</dt><dd><kbd>{keys}</kbd></dd></div>)}
    </dl>
    <p className="sub">Наведи курсор на имя функции, чтобы сверить типы аргументов. В схеме нажми на имя поля для вставки или на значок глаза для просмотра строк. На macOS используй ⌘ вместо Ctrl.</p>
  </div>
}

function DatabaseSettings() {
  const {db, panel, confirm, course, read} = useApp()
  const state = useSyncExternalStore(db.subscribe, db.state)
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
    <p>Запусти отдельный PostgreSQL 18 для записи, администрирования и одновременных сеансов. Изменения сохраняются в томе Docker после остановки. Нужен запущенный Docker с Linux-контейнерами.</p>
    <button className="btn primary" onClick={() => panel('lab')}><Database size={16}/>Открыть лабораторию</button>
    <p className="sub">Для работы из терминала без приложения есть отдельная лаборатория с Docker Compose. Она использует свой том.</p>
    <div className="inline wrap">
      <a className="btn outline" href="/bundle/sql-learn-lab.zip" download><Download size={16}/>Скачать лабораторию</a>
      <button className="link" onClick={() => read('course/labs/README.md')}><BookOpen size={16}/>Открыть инструкцию</button>
    </div>
  </div>
}

function CodexSettings() {
  const {store, reviews, confirm} = useApp()
  const {settings} = useProgress(store).profile
  const {models = [], login, transient, status, busy, loading, authError} = useReviews(reviews)
  const {model, levels, valid, effort} = choice(settings, models)
  const idle = !loading && !busy
  const ready = status === 'ready'
  useEffect(() => {if (!reviews.state().busy) void reviews.refresh()}, [reviews])
  useEffect(() => {
    if (!login) return
    const timer = window.setInterval(() => void reviews.refresh(), 3000)
    return () => window.clearInterval(timer)
  }, [reviews, login])
  const labels = {
    ready: 'Аккаунт ChatGPT подключён', login: 'Требуется вход в ChatGPT',
    missing: 'Codex CLI не найден', unavailable: 'Codex не отвечает',
  }
  const set = (model: string, effort: string) => store.change({settings: {...settings, model, effort}})
  return <div className="settings-body scroll codex-settings">
    <div className="status-card">
      <span className={cx('dot', ready ? 'ok' : 'waiting')}/>
      <div><b>{status ? labels[status] : 'Подключение к Codex…'}</b>
        <p className="sub">{busy ? `Идёт проверка ${busy}` : transient ? 'Вход действует до остановки процесса Codex.' : 'Отдельный профиль SQL Learn'}</p>
      </div>
      <IconButton className={cx('push', !!loading && 'spin')} icon={RefreshCw} label="Обновить список моделей" disabled={!idle} onClick={() => reviews.refresh()}/>
    </div>
    {authError && <p role="alert" className="danger-text">{authError}</p>}
    {status === 'missing' && <p>Установи <a href="https://developers.openai.com/codex/cli/" target="_blank" rel="noreferrer">Codex CLI</a>, затем перезапусти SQL Learn. Можно указать путь параметром <code>-codex</code>.</p>}
    {status === 'unavailable' && !authError && <p>Проверь версию Codex CLI и доступ к сети. Попробуй обновить список моделей.</p>}
    {login ? <div className="device-code">
      <p>Открой страницу входа, авторизуйся в ChatGPT и введи код. Доступ по коду устройства включается в настройках безопасности ChatGPT.</p>
      <div className="inline"><code>{login.userCode}</code><CopyButton text={login.userCode} label="Копировать код входа"/></div>
      <p className="sub">Не передавай этот код другим. После подтверждения окно обновится автоматически.</p>
      <div className="inline wrap">
        <a href={login.verificationUrl} className="btn primary" target="_blank" rel="noreferrer">Перейти к входу<ExternalLink size={15}/></a>
        <button className="btn outline" disabled={!idle} onClick={() => reviews.refresh('cancel')}>Отменить вход</button>
      </div>
    </div> : status === 'login' ? <button className="btn primary" disabled={!idle} onClick={() => reviews.refresh('login')}>
      {loading ? <LoaderCircle className="spin" size={16}/> : <LogIn size={16}/>}Войти по коду устройства
    </button> : ready && <button className="link" disabled={!idle} onClick={async () => {
      if (await confirm({title: 'Выйти из Codex?', text: 'Выйдет только профиль SQL Learn. Прогресс и решения сохранятся.', accept: 'Выйти'})) void reviews.refresh('logout')
    }}><LogOut size={15}/>Выйти из аккаунта</button>}
    <hr/>
    <h3>Модель проверки</h3>
    {models.length ? <>
      <label className="select-setting">Модель
        <select value={settings.model} disabled={!idle || !!login} onChange={e => set(e.target.value, '')}>
          <option value="">Автоматически · {(models.find(m => m.isDefault) ?? models[0]).displayName}</option>
          {!model && <option value={settings.model} disabled>{settings.model} · недоступна</option>}
          {models.map(m => <option key={m.model} value={m.model}>{m.displayName}</option>)}
        </select>
      </label>
      {model && <div className="model-description">{model.model}{model.description && ` · ${model.description}`}</div>}
      <label className="select-setting">Глубина рассуждения (effort)
        <select value={settings.effort} disabled={!idle || !!login || !model || !levels.length} onChange={e => set(settings.model, e.target.value)}>
          <option value="">По умолчанию{model?.defaultReasoningEffort && ` · ${model.defaultReasoningEffort}`}</option>
          {settings.effort && !valid && <option value={settings.effort} disabled>{settings.effort} · недоступно</option>}
          {levels.map(v => <option key={v.reasoningEffort} value={v.reasoningEffort}>{v.reasoningEffort}</option>)}
        </select>
      </label>
      {valid && <div className="model-description">{levels.find(l => l.reasoningEffort === effort)?.description}</div>}
      {!valid && <p className="warn-text">Выбранная комбинация недоступна. <button className="link" onClick={() => set('', '')}>Использовать настройки Codex</button></p>}
    </> : <p className="sub">{loading ? 'Получаем каталог…' : 'Список моделей и уровней effort запрашивается у Codex CLI. После входа обнови список.'}</p>}
    <p className="sub">Модель и effort сохраняются с профилем. Более глубокий разбор может занять больше времени и лимита. Доступность зависит от аккаунта.</p>
    <hr/>
    <p>Проверка запускается после подтверждения. В Codex уходят текст ответа, задание, критерии и схема учебной БД. Вывод SQL прикладывается по желанию. При создании урока передаётся тема, при пересдаче — условия и отзыв. Для отправки прошлых решений на пересдачу нужно отдельное согласие. Для каждого запроса создаётся временный диалог.</p>
  </div>
}

type Scope = 'task'|'practice'|'lesson'|'module'|'all'
function cleared(p: Profile, item: Exercise, scope: Scope): Profile {
  if (scope === 'all') return {...p, current: 'warmup', tasks: {}, read: {}, practices: {}}
  const result = {...p, tasks: {...p.tasks}, read: {...p.read}, practices: {...p.practices}}
  if (scope === 'task') {
    delete result.tasks[item.task.id]
    if (item.task.id !== 'warmup') delete result.practices[item.practice.id]
    return result
  }
  const lessons = scope === 'module' ? item.module.lessons : [item.lesson]
  for (const lesson of lessons) {
    if (scope !== 'practice') {
      for (const path of lesson.chapters) delete result.read[path]
      if (lesson.id === '01.01') delete result.tasks.warmup
    }
    for (const p of scope === 'practice' ? [item.practice] : lesson.practices) {
      for (const t of p.tasks) delete result.tasks[t.id]
      delete result.practices[p.id]
    }
  }
  return result
}

function SettingsHome({replace, stop}: {replace: (p: Profile) => void; stop: () => void}) {
  const {store, reviews, panel, confirm} = useApp()
  const {profile} = useProgress(store)
  const {settings: s} = profile
  const {models, status} = useReviews(reviews)
  const update = (patch: Partial<Settings>) => store.change({settings: {...s, ...patch}})
  const file = useRef<HTMLInputElement>(null)
  const [error, showError] = useState('')
  async function load(input: File) {
    showError('')
    if (input.size > 48 * 1024 * 1024) return showError('Предельный размер файла — 48 МиБ.')
    try {
      const imported = JSON.parse(await input.text()) as Profile
      if (imported?.format !== 1 || !imported.settings || !imported.tasks) throw new Error()
      if (await confirm({title: 'Восстановить профиль из файла?', text: 'Текущий прогресс, решения и настройки будут заменены. Сначала скачай копию, если хочешь их сохранить.', accept: 'Заменить профиль', danger: true})) replace(imported)
    } catch {showError('Выбери JSON-файл профиля, выгруженный из SQL Learn.')}
  }
  return <div className="settings-body scroll">
    <h3>Интерфейс и редактор</h3>
    <label className="setting">Тема<select value={s.theme} onChange={e => update({theme: e.target.value as Settings['theme']})}>
      <option value="light">Светлая</option><option value="dark">Тёмная</option><option value="system">Системная</option></select>
    </label>
    <label className="setting">Размер шрифта SQL <span className="inline"><input type="range" min="12" max="22" value={s.fontSize} onChange={e => update({fontSize: Number(e.target.value)})}/>{s.fontSize} px</span></label>
    <label className="setting">Отступ<select value={s.indent} onChange={e => update({indent: e.target.value === '2' ? 2 : 4})}>
      <option value="2">2 пробела</option><option value="4">4 пробела</option></select></label>
    <label className="setting">Перенос длинных строк<input type="checkbox" checked={s.wrap} onChange={e => update({wrap: e.target.checked})}/></label>
    <label className="setting">Автоподсказки при вводе<input type="checkbox" checked={s.suggest} onChange={e => update({suggest: e.target.checked})}/></label>
    <hr/>
    <button className="setting-row" onClick={() => panel('codex')}><Bot size={19}/><span>Codex · модель и effort
      <small>{status === 'ready' ? choice(s, models).label : 'Вход и параметры проверки'}</small></span><ChevronRight size={17}/></button>
    <button className="setting-row" onClick={() => panel('database')}><Database size={18}/>Учебная база и песочница<ChevronRight size={17}/></button>
    <button className="setting-row" onClick={() => panel('lab')}><Database size={18}/><span>Лаборатория Docker<small>Постоянная база · сеансы A и B · администрирование</small></span><ChevronRight size={17}/></button>
    <button className="setting-row" onClick={() => panel('shortcuts')}><Keyboard size={19}/>Горячие клавиши<ChevronRight size={17}/></button>
    <hr/>
    <h3>Локальный профиль</h3>
    <p className="sub">Файл содержит решения, закладки, оценки и настройки. Вход в Codex не переносится.</p>
    <div className="inline wrap">
      <button className="btn outline" onClick={() => backup(store.value)}><Download size={16}/>Скачать копию</button>
      <button className="btn outline" onClick={() => file.current?.click()}><FileUp size={16}/>Восстановить</button>
      <input ref={file} type="file" hidden accept=".json,application/json" aria-label="Файл профиля" onChange={e => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (f) void load(f)
      }}/>
    </div>
    {error && <p role="alert" className="danger-text">{error}</p>}
    <button className="setting-row danger-text" onClick={() => panel('reset')}><Trash2 size={17}/>Сбросить прогресс<ChevronRight size={17}/></button>
    <hr/>
    <div className="inline wrap">
      <button className="bare" onClick={stop}><Power size={16}/>Завершить работу SQL Learn</button>
      <a className="link sub push" href="/third-party.txt" target="_blank" rel="noreferrer">Лицензии<ExternalLink size={14}/></a>
    </div>
  </div>
}

function Reset({item, replace}: {item: Exercise; replace: (p: Profile) => void}) {
  const {store, confirm} = useApp()
  const [scope, choose] = useState<Scope>('task')
  const scopes: [Scope, string][] = [
    ['task', item.task.id === 'warmup' ? 'Разминка' : `Задание ${item.task.id}`],
    ['practice', `Практика ${item.practice.id}`], ['lesson', `Урок ${item.lesson.id}`],
    ['module', `Модуль ${item.module.id}`], ['all', 'Весь курс'],
  ]
  const text = 'Будут удалены ответы, история, закладки и оценки выбранной части, включая общие проверки затронутых практик.' +
    (['lesson', 'module', 'all'].includes(scope) ? ' Отметки о чтении также сбросятся.' : '') +
    (store.value.units?.length ? ' Личные уроки сохранятся. После удаления исходной оценки пересдача станет самостоятельным уроком и перестанет давать зачёт за исходную практику.' : '')
  return <div className="settings-body scroll">
    <h3>Что начать заново?</h3>
    {scopes.map(([value, label]) => <label key={value} className="choice reset-option">
      <input type="radio" name="scope" checked={scope === value} onChange={() => choose(value)}/>{label}
    </label>)}
    <p>{text} Настройки и обе учебные базы сохранятся.</p>
    <div className="inline wrap">
      <button className="btn outline" onClick={() => backup(store.value)}><Download size={16}/>Скачать копию</button>
      <button className="btn danger push" onClick={async () => {
        if (await confirm({title: `Сбросить: ${scopes.find(row => row[0] === scope)![1]}?`, text: `${text} Вернуть удалённый прогресс можно только из сохранённой копии.`, accept: 'Удалить прогресс', danger: true})) replace(detachCleared(cleared(store.value, item, scope)))
      }}><Trash2 size={16}/>Сбросить</button>
    </div>
  </div>
}

const titles = {
  settings: 'Настройки', codex: 'Настройки Codex', database: 'Учебная база',
  shortcuts: 'Горячие клавиши', reset: 'Сброс прогресса',
}
export function Preferences({item, page, replaced, stopped}: {
  item: Exercise; page: Exclude<Panel, 'tasks'|'search'>; replaced: () => void; stopped: () => void
}) {
  const {store, db, confirm, reviews, panel} = useApp()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const {busy: reviewing} = useReviews(reviews)
  async function apply(value?: Profile) {
    if (reviewing || db.state().phase === 'busy') return setError('Дождись завершения запроса и проверки или отмени их.')
    setBusy(true)
    setError('')
    try {
      if (value) {
        await store.replace(value)
        replaced()
      } else {
        if (!await confirm({title: 'Завершить работу SQL Learn?', text: 'Локальный сервер остановится. Временная база и подключение Codex закроются. Профиль сохранится. Запущенный контейнер Docker продолжит работу.', accept: 'Завершить'})) return
        await store.flush()
        if (store.state().dirty) throw new Error(store.state().error)
        await api('shutdown', {})
        stopped()
      }
    } catch (err) {setError(message(err))}
    finally {setBusy(false)}
  }
  if (page === 'lab') return <DockerLab item={item}/>
  return <Dialog title={titles[page]} onClose={() => panel(null)} busy={busy} className="preferences"
    prefix={page === 'settings' ? <Settings2 size={20}/> : <><IconButton icon={ArrowLeft} label="К настройкам" onClick={() => panel('settings')} disabled={busy}/>{page === 'codex' && <KeyRound size={18}/>}</>}>
    {error && <div className="setting-error danger-text" role="alert">{error}</div>}
    {busy ? <div className="working"><LoaderCircle size={16} className="spin"/>Сохранение…</div> :
      page === 'settings' ? <SettingsHome replace={apply} stop={() => apply()}/> :
      page === 'reset' ? <Reset item={item} replace={apply}/> :
      page === 'codex' ? <CodexSettings/> :
      page === 'database' ? <DatabaseSettings/> : <Hotkeys/>}
    {page === 'settings' && <footer className="settings-saved"><Check size={15}/>Изменения сохраняются автоматически</footer>}
  </Dialog>
}
