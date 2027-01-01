import {useMemo, useRef} from 'react'
import {AlignLeft, ArrowDownToLine, CircleStop, Database, HardDrive, LoaderCircle, Play, RefreshCw, RotateCcw, Save, ShieldAlert, Square, Unplug} from 'lucide-react'
import {TransactionJournal} from '../../../features/transactions'
import {useCourse, type Exercise} from '../../../entities/course'
import {useDatabaseStatus} from '../../../entities/database'
import {useStore} from '../../../entities/profile'
import {QueryEditor, type EditorHandle} from '../../../widgets/query-editor'
import {Results, ResultTools} from '../../../features/results'
import {problemFor} from '../../../shared/sql'
import {CopyButton, Dialog, IconButton, cx, useFeedback} from '../../../shared/ui'
import {labels, slots, useLab} from '../model/useLab'
import './lab.css'

const actions = {status:'Проверка Docker', start:'Запуск PostgreSQL', stop:'Остановка', reset:'Подготовка новой базы', cleanup:'Очистка тома'}
const titles = {running:'Сервер запущен', stopped:'Сервер остановлен', empty:'Первый запуск', unavailable:'Docker недоступен', lost:'Том не найден'}
const tx = {I:'Вне транзакции', T:'В транзакции', E:'Транзакция прервана'}

export function DockerLab({item}: {item: Exercise}) {
  const course = useCourse()
  const store = useStore()
  const {notify} = useFeedback()
  const editor = useRef<EditorHandle>(null)
  const lab = useLab(item.task.id, () => editor.current!.selection())
  const {state, operation, running, ready, tabs, slot, active, admin} = lab
  const status = useDatabaseStatus()
  const problem = useMemo(() => active.run?.code === active.code ? problemFor(active.run) : undefined, [active])
  const related = useMemo(() => course.tables(item.task), [course, item.task])
  const role = admin ? 'sql_admin' : 'sql_student'
  const command = state?.name ? `docker exec -it --user postgres -e PGAPPNAME=course-${slot} -e "PGOPTIONS=-c search_path=pg_catalog,academy -c timezone=UTC -c lock_timeout=8s -c statement_timeout=60s -c idle_in_transaction_session_timeout=180s${slot === 'observer' ? ' -c default_transaction_read_only=on' : ''}" ${state.name} psql -X -P pager=off -U ${role} -d sql_learn` : ''
  return <Dialog title="Лаборатория Docker" className="docker-lab" prefix={<Database size={20}/>} busy={!ready} onClose={lab.close}>
    <div className="lab-body">
      <aside className="lab-control scroll">
        <div className="inline">
          <span className="kicker">PostgreSQL 18</span>
          <IconButton icon={RefreshCw} label="Обновить статус Docker" className="push" disabled={!ready} onClick={() => lab.manage('status')}/>
        </div>
        <h3 className="inline" role="status">{operation ? <><LoaderCircle className="spin" size={15}/>{actions[operation]}…</> :
          <><span className={cx('dot',running ? 'ok' : state?.state === 'unavailable' ? 'bad' : 'waiting')}/>{state ? titles[state.state] : 'Нет связи'}</>}</h3>
        {operation && ['start','reset'].includes(operation) && <p>При первом запуске Docker скачает образ и подготовит 17 таблиц. Это может занять несколько минут.</p>}
        {state?.message && <p className="danger-text">{state.message}</p>}
        {lab.error && <p className="danger-text" role="alert">{lab.error}</p>}
        {state?.state === 'lost' && <p>Docker не нашёл прежний том. Чтобы создать базу заново, подтверди сброс.</p>}
        {state?.pending && <div className="lab-warning">
          <p>После прерванной операции осталась копия базы. Удали её перед созданием новой базы.</p>
          <button className="link danger-text" onClick={() => lab.manage('cleanup')} disabled={!ready}>Удалить лишний том</button>
        </div>}
        <div className="lab-actions">
          <TransactionJournal journal={lab.journal}
            prepare={running && ready ? lab.prepare : undefined}
            observe={running && !operation && !tabs.observer.pending ? lab.observe : undefined}/>
          {running ? <button className="btn outline" disabled={!ready} onClick={() => lab.manage('stop')}><CircleStop size={16}/>Остановить сервер</button> :
            <button className="btn primary" disabled={!ready || !state || state.state === 'lost' || state.state === 'unavailable' || (!!state.pending && !state.generation)} onClick={() => lab.manage('start')}><Play size={16}/>Запустить в Docker</button>}
          {state?.generation && <button className="bare danger-text" disabled={!ready || !!state.pending} onClick={() => lab.manage('reset')}><RotateCcw size={15}/>Вернуть исходную базу</button>}
        </div>
        <section>
          <h4 className="inline"><HardDrive size={16}/>Постоянный том</h4>
          <p>Зафиксированные изменения сохранятся после перезапуска сервера. При закрытии окна сеансы завершатся. Если сервер запущен, он продолжит работу.</p>
          {state?.volume && <details><summary>Имя тома</summary><code>{state.volume}</code></details>}
        </section>
        <section>
          <h4>Как работать</h4>
          <p>Сеансы A и B независимы. В обоих ты работаешь от имени <code>sql_student</code>. В схеме <code>academy</code> можно читать данные, в <code>sandbox</code> можно создавать свои объекты. Если запрос ждёт освобождения блокировки, переключись на соседнюю вкладку.</p>
          <p>Команда может выполняться до 60 с и ждать освобождения блокировки до 8 с. При бездействии сервер закроет сеанс через 3 минуты в транзакции или через 15 минут вне её.</p>
          {running && command && !admin && <details>
            <summary>Подключить psql</summary>
            <p>Выполни команду в терминале на компьютере с Docker. Она откроет отдельный сеанс.</p>
            <code>{command}</code><CopyButton text={command} label="Скопировать команду psql"/>
          </details>}
        </section>
        <p>Начни с сеанса A. Чтобы сохранить текст в задании, нажми Ctrl + S и подтверди перенос. Запрос при этом не выполнится. Для локальной сверки вернись в основной редактор PGlite.</p>
      </aside>
      <div className="lab-console">
        <nav className="tabs lab-tabs" aria-label="Сеансы PostgreSQL">
          {slots.map(k => <button key={k} aria-pressed={slot === k} className={cx(slot === k && 'active', k === 'admin' && 'danger-text')} onClick={() => lab.choose(k)}>
            {tabs[k].pending ? <LoaderCircle size={15} className="spin"/> : k === 'admin' ? <ShieldAlert size={16}/> :
              <span className={cx('dot', tabs[k].session ? tabs[k].transaction === 'I' ? 'ok' : 'waiting' : 'idle')}/>}
            {labels[k]}</button>)}
        </nav>
        <div className="inline lab-session">
          <b>{role}</b>
          {active.pid && <span>PID {active.pid}</span>}
          {active.transaction && <strong className={cx(active.transaction === 'E' && 'danger-text', active.transaction === 'T' && 'warn-text')}>{tx[active.transaction]}</strong>}
          {active.session && <IconButton icon={Unplug} className="push" label="Завершить сеанс" disabled={!!active.pending} onClick={lab.detach}/>}
        </div>
        {admin && <p className="lab-warning"><ShieldAlert size={17}/>Полные права внутри контейнера. Проверь каждую команду. Не вводи секреты.</p>}
        {slot === 'observer' && <p className="lab-hint">В сеансе наблюдателя транзакции по умолчанию открываются только для чтения.</p>}
        <div className="code-area">
          <QueryEditor key={slot} ref={editor} value={active.code} settings={store.value.settings} tables={course.data.tables} related={related}
            filename={`${slot}.sql`} run={active.run} index={active.index}
            session={{source:lab.source, sandbox:true, ready:running && !operation && !active.pending, query:lab.query, cancel:lab.cancel}}
            signatures={status.info?.signatures} problem={problem} onChange={lab.edit}
            onNotice={notify} onRun={lab.execute} onSave={lab.save}>
            <IconButton icon={AlignLeft} label="Форматировать SQL сеанса" onClick={() => editor.current?.format()}/>
            <CopyButton text={active.code} label="Скопировать SQL сеанса"/>
            {!admin && <>
              <IconButton icon={ArrowDownToLine} label="Загрузить текст из задания" onClick={lab.fromTask}/>
              <IconButton icon={Save} label="Сохранить в задание" onClick={lab.save} disabled={!active.code.trim()}/>
            </>}
          </QueryEditor>
          <div className="run-bar">
            {active.pending ? <button className="btn stop" onClick={lab.cancel}><Square size={14}/>Прервать сеанс</button> :
              <button className={cx('btn',admin ? 'danger' : 'execute')} disabled={!running || !!operation || !active.code.trim()} onClick={lab.execute}>
                <Play size={15}/>{admin ? 'Проверить и выполнить' : 'Выполнить'}<kbd>Ctrl Enter</kbd></button>}
            <span className="push">{running ? 'Docker · sql_learn' : 'Нет подключения'}</span>
          </div>
        </div>
        <div className="output">
          {active.run?.answer.grids[active.index] && <div className="lab-result inline">
            <span>{active.run.answer.grids[active.index].command}</span>
            <ResultTools grid={active.run.answer.grids[active.index]}/>
          </div>}
          {active.error ? <div role="alert" className="sql-error scroll">{active.error}</div> :
            <Results key={slot} status={{phase:active.pending ? 'busy' : 'ready'}} run={active.run} index={active.index}
              setIndex={lab.setIndex} plan={() => editor.current?.plan()} steps={() => editor.current?.steps()} stale={!!active.run && active.run.code !== active.code} locate={pos => editor.current?.locate(pos)}/>}
        </div>
      </div>
    </div>
  </Dialog>
}
