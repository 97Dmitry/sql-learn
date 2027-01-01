import {createPortal} from 'react-dom'
import {useRef, useState, useSyncExternalStore} from 'react'
import {Camera, Download, History, Plug, Upload} from 'lucide-react'
import {maxBytes, readProtocol, writeProtocol, type Entry, type Protocol, type Timeline} from '../../../shared/transactions'
import {Dialog, IconButton} from '../../../shared/ui'
import {labels, timestamp, WaitGraph} from './WaitGraph'
import './transactions.css'

type Props = {
  journal:Timeline; compact?:boolean
  observe?:() => Promise<void>; prepare?:() => Promise<void>
}
const title = 'Журнал транзакций'
const sources = {terminal:'Терминал',docker:'Лаборатория Docker',sandbox:'Песочница PGlite'}
const states = {I:'Вне транзакции', T:'В транзакции', E:'Транзакция прервана', '?':'Состояние неизвестно'}
const kinds = {connect:'Подключение',send:'Отправка',finish:'Ответ',cancel:'Запрос отмены',
  close:'Сеанс закрыт',lost:'Связь потеряна',snapshot:'Снимок ожиданий'}

function TerminalHelp() {
  return <details className="tx-help">
    <summary>Как перенести протокол из psql</summary>
    <div className="scroll">
      <p>В архиве лаборатории открой <code>scripts/lab-protocol.sql</code>. Скопируй файл на учебный сервер командой ниже.
        В каждом терминале войди через <code>scripts/lab-session.sh</code>.</p>
      <pre>docker cp scripts/lab-protocol.sql sql-learn-lab-postgres:/tmp/lab-protocol.sql</pre>
      <p>Метки ставь вручную. Перед командой задай тип события, операцию и состояние транзакции.
        Для начала транзакции выполни в psql эти строки, затем свою команду.</p>
      <pre>{'\\set journal_event send\n\\set journal_tag BEGIN\n\\set journal_tx I\n\\i /tmp/lab-protocol.sql'}</pre>
      <p>После ответа замени <code>send</code> на <code>finish</code>. Укажи состояние после команды и снова вызови файл.
        I означает вне транзакции, T — в транзакции, E — ошибка внутри неё. Линия времени показывает момент регистрации события.</p>
      <p>Скрипт выполняет SELECT. Если для опыта важно, когда транзакция получит снимок данных,
        не вызывай скрипт между BEGIN и первой выборкой или командой SET TRANSACTION SNAPSHOT.</p>
      <p>При ошибке внутри транзакции запрос журнала тоже завершится ошибкой. До отката выполни <code>\set journal_code :SQLSTATE</code>.
        После отката отметь ошибку с состоянием E и отдельно запиши откат.</p>
      <p>Для снимка в сеансе наблюдателя установи <code>journal_event</code> в <code>snapshot</code>.
        Укажи PID своих сеансов через <code>journal_a</code> и <code>journal_b</code>. Их можно узнать запросом <code>SELECT pg_backend_pid()</code>.
        Обновляй номера при переподключении. Чужие сеансы и команды не включай.</p>
      <p>Скопируй полученные строки JSON без приглашений psql в файл .jsonl в кодировке UTF-8. Открой файл здесь.
        Тренажёр читает его локально и не подключается к серверу.</p>
    </div>
  </details>
}

function Details({entry,events}: {entry:Entry;events:Entry[]}) {
  const pair = entry.batch && events.find(e => e.id === entry.batch && e.link === entry.link)
  return <>
    <span className="kicker">{timestamp(entry.at)}</span>
    <h3>{kinds[entry.kind]} · {labels[entry.slot]}</h3>
    <div className="tx-meta">
      <span>Подключение №{entry.link}</span>
      {entry.block && <span>Начало блока · отправка №{entry.block}</span>}
      <span>{entry.pid ? 'PID '+entry.pid : 'PID неизвестен'}</span>
      <span className={entry.tx === 'E' ? 'danger-text' : ''}>{states[entry.tx]}</span>
    </div>
    {pair && entry.kind === 'finish' && <p>Отправка №{pair.id} · до ответа прошло {Math.max(0,entry.at-pair.at)} мс.</p>}
    {entry.code && <p className="danger-text">Ошибка PostgreSQL · SQLSTATE {entry.code}</p>}
    {entry.code === '55P03' && <p>Блокировку получить не удалось. Проверь NOWAIT и ограничение lock_timeout.</p>}
    {entry.code === '57014' && <p>Выполнение прервано. Проверь отмену команды и ограничение statement_timeout.</p>}
    {entry.code === '40P01' && <p>Сервер обнаружил взаимоблокировку. Сравни порядок захвата ресурсов в обоих сеансах.</p>}
    {entry.kind === 'lost' && <p>Ответ не получен. Перед повтором проверь, какие изменения сохранились.</p>}
    {entry.kind === 'cancel' && <p>Отмена запрошена. Команда могла завершиться до закрытия соединения.</p>}
    {!!entry.tags?.length && <div>
      <p>{entry.kind === 'send' ? 'Начало отправленного фрагмента' : 'Завершённые команды'}</p>
      <ol>{entry.tags.map((t,i) => <li key={i}><code>{t}</code></li>)}</ol>
    </div>}
    {entry.snapshot && <><p>Время снимка на сервере · {timestamp(entry.captured ?? entry.at)}</p>
      <WaitGraph processes={entry.snapshot}/></>}
    {entry.kind === 'finish' && <p className="sub">Для фрагмента из нескольких команд сервер сообщает общее состояние транзакции после ответа.
      В ответе видны до 30 последних завершённых команд. При ошибке в песочнице их список может отсутствовать.</p>}
  </>
}

function Viewer({journal, observe, prepare, close}: Props & {close:() => void}) {
  const live = useSyncExternalStore(journal.subscribe,journal.entries)
  const [file, setFile] = useState<Protocol>()
  const [marked, setMarked] = useState<number[]>([])
  const [focus, select] = useState<number>()
  const [filter, setFilter] = useState('all')
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const {events,source} = file ?? {events:live, source:journal.source}
  const visible = events.filter(e => filter === 'all' || filter === 'errors' && e.code ||
    filter === 'snapshot' && e.snapshot || e.slot === filter)
  const active = visible.find(e => e.id === focus) ?? visible.at(-1)
  const chosen = new Set(marked)
  const selected = events.filter(e => chosen.has(e.id))
  function view(protocol?:Protocol) {
    setFile(protocol)
    setMarked([])
    select(undefined)
    setFilter('all')
    fail('')
  }
  async function perform(fn:() => Promise<void>) {
    setBusy(true)
    fail('')
    try {
      await fn()
      setFilter('all')
      select(undefined)
    } catch (e) {fail(e instanceof Error ? e.message : 'Операцию выполнить не удалось.')}
    finally {setBusy(false)}
  }
  function save() {
    try {
      const text = writeProtocol(source,selected.length ? selected : visible)
      const url = URL.createObjectURL(new Blob([text],{type:'application/json'}))
      const a = document.createElement('a')
      a.href = url
      a.download = 'sql-learn-transactions.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 30000)
      fail('')
    } catch {fail('Выбери меньше событий. Размер файла ограничен 8 МиБ.')}
  }

  return <Dialog title={title} prefix={<History size={20}/>} onClose={close} className="tx-journal" busy={busy}>
    <div className="tx-bar inline wrap">
      <b>{file ? 'Файл · ' : ''}{sources[source]}</b>
      {file ? <button className="link" onClick={() => view()}>Вернуться в журнал</button> : journal.source === 'docker' && <>
        <button className="btn outline" disabled={!prepare || busy} onClick={() => prepare && perform(prepare)}>
          <Plug size={15}/>Подключить A и B</button>
        <button className="btn primary" disabled={!observe || busy} onClick={() => observe && perform(observe)}>
          <Camera size={15}/>Снять ожидания</button>
      </>}
      <input hidden ref={input} type="file" accept=".json,.jsonl,application/json" onChange={e => {
        const chosen = e.target.files?.[0]
        e.target.value = ''
        if (chosen) void perform(async () => {
          if (chosen.size > maxBytes) throw Error('Размер файла превышает 8 МиБ.')
          view(readProtocol(await chosen.text()))
        })
      }}/>
      <button className="btn outline push" disabled={busy} onClick={() => input.current?.click()}><Upload size={15}/>Открыть протокол</button>
      <button className="btn outline" disabled={busy || !selected.length && !visible.length} onClick={save}>
        <Download size={15}/>Скачать {selected.length ? 'выбранное (' + selected.length + ')' : 'список'}</button>
    </div>
    {error && <p role="alert" className="danger-text tx-message">{error}</p>}
    <div className="tx-grid">
      <div className="tx-list">
        <div className="tx-filter inline wrap">
          <select aria-label="Показать события" value={filter} onChange={e => setFilter(e.target.value)}>
            <option value="all">Все события</option>
            {[...new Set(events.map(e => e.slot))].map(s => <option key={s} value={s}>{labels[s]}</option>)}
            <option value="errors">Ошибки</option>
            {source !== 'sandbox' && <option value="snapshot">Снимки</option>}
          </select>
          <span>{visible.length} из {events.length}</span>
          {!!marked.length && <button className="link push" onClick={() => setMarked([])}>Снять отметки</button>}
        </div>
        <div className="tx-events scroll">
          {visible.slice().reverse().map(e => <div className="tx-row" key={e.id}>
            <input type="checkbox" aria-label={'Для экспорта · событие ' + e.id} checked={chosen.has(e.id)}
              onChange={() => setMarked(current => chosen.has(e.id) ? current.filter(i => i !== e.id) : [...current,e.id])}/>
            <button aria-pressed={e.id === active?.id} onClick={() => select(e.id)}>
              <span><time>{timestamp(e.at).slice(11,23)}</time> · {labels[e.slot]} · №{e.id}</span>
              <strong className={e.code ? 'danger-text' : ''}>{kinds[e.kind]} {e.tags?.slice(0,3).join(' → ')} {e.code}</strong>
              <small>{e.pid && 'PID ' + e.pid + ' · '}{states[e.tx]}</small>
            </button>
          </div>)}
          {!visible.length && <p className="tx-message">Событий пока нет.</p>}
        </div>
      </div>
      <section className="tx-info scroll" key={active?.id}>
        {!file && source === 'docker' && !active?.snapshot && <p className="tx-help">До опыта подключи A и B, чтобы получить их PID.
          Во время ожидания нажми «Снять ожидания». Наблюдатель прочитает сведения только об открытых сеансах с известными PID.
          Повтори снимок после освобождения ресурса.</p>}
        {active ? <Details entry={active} events={events}/> :
          <p>Выбери событие на шкале времени. Чтобы сохранить часть протокола, отметь нужные строки.</p>}
      </section>
    </div>
    <footer>
      <p>Время указано в UTC. Вкладка хранит до 3 000 последних событий. В экспорт не входят текст SQL, результаты и данные для входа.</p>
      <TerminalHelp/>
    </footer>
  </Dialog>
}

export function TransactionJournal(props:Props) {
  const [open, show] = useState(false)
  return <>
    {props.compact ? <IconButton icon={History} label={title} onClick={() => show(true)}/> :
      <button className="btn outline" onClick={() => show(true)}><History size={16}/>{title}</button>}
    {open && createPortal(<Viewer {...props} close={() => show(false)}/>,document.body)}
  </>
}
