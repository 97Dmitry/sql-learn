import {useRef, useState} from 'react'
import {ArrowLeft, Bot, Check, ChevronRight, Database, Download, ExternalLink, FileUp, KeyRound, Keyboard, LoaderCircle, Power, Settings2, Trash2} from 'lucide-react'
import type {Exercise} from '../../../entities/course'
import {useDatabase} from '../../../entities/database'
import {backup, useProgress, useStore, type Profile, type Settings} from '../../../entities/profile'
import {choice, useReviews} from '../../../features/tutor'
import {api, message} from '../../../shared/api'
import {useNavigation} from '../../../shared/navigation'
import {Dialog, IconButton, useFeedback} from '../../../shared/ui'
import {resetProgress, type Scope} from '../model/reset'
import {CodexSettings} from './CodexSettings'
import {DatabaseSettings} from './DatabaseSettings'

const shortcuts = [
  ['Ctrl + Enter', 'Выполнить запрос или выделенный фрагмент'],
  ['Ctrl + Пробел', 'Подсказки по словам SQL, функциям, таблицам и полям'],
  ['Tab или Enter', 'Принять выбранную подсказку. Часто выбираемые варианты поднимаются в списке'],
  ['F1', 'Разбор слова или выделения в основном редакторе'],
  ['Alt + Shift + F', 'Форматировать SQL или выделенный фрагмент'],
  ['Ctrl + S', 'Сохранить отдельную версию ответа'],
  ['Ctrl + F', 'Найти в редакторе'],
  ['Ctrl + Z', 'Отменить изменение текста'],
  ['Ctrl + K', 'Найти задание, материал или таблицу'],
  ['Esc, затем Tab', 'Перейти из редактора к следующему элементу'],
  ['↑ ↓ · Home · End', 'Выбрать строку в столбце номеров результата. Enter открывает её целиком'],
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

function SettingsHome({replace, stop}: {replace: (p: Profile) => void; stop: () => void}) {
  const store = useStore()
  const {panel} = useNavigation()
  const {confirm} = useFeedback()
  const {profile} = useProgress()
  const {settings: s} = profile
  const {models, status} = useReviews()
  const update = (patch: Partial<Settings>) => store.change({settings: {...store.value.settings, ...patch}})
  const file = useRef<HTMLInputElement>(null)
  const [error, showError] = useState('')
  async function load(input: File) {
    showError('')
    if (input.size > 48 * 1024 * 1024) return showError('Предельный размер файла — 48 МиБ.')
    try {
      const imported = JSON.parse(await input.text()) as Profile
      if (![1, 2].includes(imported?.format) || !imported.settings || !imported.tasks) throw new Error()
      const text = 'Текущий прогресс, решения и настройки будут заменены. Сначала скачай копию, если хочешь их сохранить.' +
        (imported.format === 1 ? ' В этой копии прежний модуль 01. Его задания и отметки о чтении не перенесутся, пересдачи станут личными уроками. Новый модуль 01 начнётся с нуля.' : '')
      if (await confirm({title: 'Восстановить профиль из файла?', text, accept: 'Заменить профиль', danger: true})) replace(imported)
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
    <button className="setting-row" disabled={!Object.keys(s.completionCounts ?? {}).length} onClick={async () => {
      if (await confirm({title: 'Сбросить рейтинг подсказок?', text: 'Счётчики выбора слов, функций, таблиц и полей будут удалены. Решения, оценки и остальные настройки сохранятся.', accept: 'Сбросить рейтинг'})) {
        update({completionCounts: undefined})
      }
    }}><Trash2 size={17}/><span>Сбросить рейтинг подсказок<small>Частота выбора хранится в локальном профиле</small></span></button>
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
  const store = useStore()
  const {confirm} = useFeedback()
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
        if (await confirm({title: `Сбросить: ${scopes.find(row => row[0] === scope)![1]}?`, text: `${text} Вернуть удалённый прогресс можно только из сохранённой копии.`, accept: 'Удалить прогресс', danger: true})) replace(resetProgress(store.value, item, scope))
      }}><Trash2 size={16}/>Сбросить</button>
    </div>
  </div>
}

const titles = {
  settings: 'Настройки', codex: 'Настройки Codex', database: 'Учебная база',
  shortcuts: 'Горячие клавиши', reset: 'Сброс прогресса',
}
export function Preferences({item, page, replaced, stopped}: {
  item: Exercise; page: keyof typeof titles; replaced: () => void; stopped: () => void
}) {
  const store = useStore()
  const db = useDatabase()
  const {panel} = useNavigation()
  const {confirm} = useFeedback()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const {busy: reviewing} = useReviews()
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
