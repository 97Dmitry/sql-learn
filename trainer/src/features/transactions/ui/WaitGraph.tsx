import {useId} from 'react'
import type {Process, Slot} from '../../../shared/transactions'

export const labels:Record<Slot,string> = {
  A:'Сеанс A', B:'Сеанс B', observer:'Наблюдатель', admin:'Администратор', sandbox:'Песочница',
}
export const timestamp = (at:number|null) => at ? new Date(at).toISOString().replace('T',' ').replace('Z',' UTC') : '—'

export function WaitGraph({processes}: {processes:Process[]}) {
  const marker = useId()
  const points = processes.map((p,i) => ({...p, x:i%2 ? 368 : processes.length === 1 ? 232 : 96, y:i<2 ? 47 : 171}))
  const edges = points.flatMap(a => a.blockers.map(pid => {
    const b = points.find(p => p.pid === pid)!
    const dx = b.x-a.x, dy = b.y-a.y
    const scale = 1/Math.max(Math.abs(dx)/81,Math.abs(dy)/31)
    const start = [a.x+scale*dx,a.y+scale*dy]
    const end = [b.x-scale*dx,b.y-scale*dy]
    const curve = [(a.x+b.x)/2-dy*.18,(a.y+b.y)/2+dx*.13]
    return {a,b,d:'M' + start + ' Q' + curve + ' ' + end}
  }))
  return <>
    <h3>Граф ожиданий</h3>
    <p>Стрелка идёт от ожидающего процесса к тому, кто мешает ему продолжить работу.</p>
    <svg className="tx-graph" viewBox={'0 0 464 ' + (points.length > 2 ? 218 : 94)}
      role="img" aria-label="Связи процессов по pg_blocking_pids">
      <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10Z" fill="var(--amber)"/>
      </marker></defs>
      {edges.map(({a,b,d}) => <path key={a.pid+'-'+b.pid} d={d} markerEnd={'url(#'+marker+')'}
        fill="none" stroke="var(--amber)" strokeWidth="2.4"/>)}
      {points.map(p => <g key={p.pid} transform={`translate(${p.x} ${p.y})`}>
        <rect x="-78" y="-28" width="156" height="56" rx="9" fill="var(--surface)"
          stroke={p.blockers.length ? 'var(--amber)' : 'var(--border)'}/>
        <text textAnchor="middle" y="-4">{labels[p.slot]}</text>
        <text textAnchor="middle" y="15">PID {p.pid}</text>
      </g>)}
    </svg>
    {edges.length ? edges.map(({a,b}) => <p key={a.pid+'-'+b.pid}>
      <strong>PID {a.pid} → PID {b.pid}</strong> · {labels[a.slot]} ждёт освобождения блокировки.
    </p>) : <p>Между процессами на снимке нет ожиданий блокировок.</p>}
    <p className="sub">Снимок охватывает только указанные сеансы. Долгое выполнение команды само по себе не доказывает блокировку.</p>
    {processes.map(p => <section key={p.pid} className="tx-process">
      <h4>{labels[p.slot]} · PID {p.pid}</h4>
      <code>{p.state} {p.wait && ' · ' + p.wait + (p.event ? ' / ' + p.event : '')}</code>
      <dl>
        <dt>Подключение</dt><dd>{timestamp(p.started)}</dd>
        <dt>Начало транзакции</dt><dd>{timestamp(p.transaction)}</dd>
        <dt>Начало команды</dt><dd>{timestamp(p.command)}</dd>
      </dl>
      <details>
        <summary>Блокировки pg_locks · {p.locks.length + p.omitted}</summary>
        {p.locks.map((lock,i) => <div key={i} className="tx-lock">
          <b className={lock.granted ? '' : 'warn-text'}>{lock.granted ? 'Получена' : 'Ожидание'}</b>
          <code>{lock.mode} · {lock.resource}</code>
          {lock.relation !== null && <span>OID {lock.relation}</span>}
          {lock.xid !== null && <span>XID {lock.xid}</span>}
          {lock.since && <span>с {timestamp(lock.since)}</span>}
        </div>)}
        {p.omitted>0 && <p>В снимок не вошло записей о блокировках — {p.omitted}.</p>}
      </details>
    </section>)}
  </>
}
