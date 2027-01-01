import type {Answer} from '../sql'

export const slots = ['A','B','observer','admin','sandbox'] as const
export type Slot = typeof slots[number]
export type Status = 'I'|'T'|'E'|'?'
export type Source = 'docker'|'sandbox'|'terminal'
export type Kind = 'connect'|'send'|'finish'|'cancel'|'close'|'lost'|'snapshot'
const kinds:Kind[] = ['connect','send','finish','cancel','close','lost','snapshot']
const verbs = ['BEGIN','COMMIT','ROLLBACK','ROLLBACK TO','SAVEPOINT','RELEASE','SELECT','INSERT','UPDATE',
  'DELETE','TRUNCATE','MERGE','CREATE','DROP','ALTER','SET','RESET','COPY','CALL','DO','LOCK','EXPLAIN',
  'PREPARE','EXECUTE','LISTEN','NOTIFY','UNLISTEN','SHOW','VACUUM','ANALYZE','SQL','SNAPSHOT']
const states = ['active','idle','idle in transaction','idle in transaction (aborted)','fastpath function call',
  'disabled','other']
const waits = ['Activity','BufferPin','Client','Extension','InjectionPoint','IO','IPC','Lock','LWLock','Timeout','other']
const resources = ['relation','extend','frozenid','page','tuple','transactionid','virtualxid','spectoken',
  'object','userlock','advisory','applytransaction','other']
const modes = ['AccessShareLock','RowShareLock','RowExclusiveLock','ShareUpdateExclusiveLock','ShareLock',
  'ShareRowExclusiveLock','ExclusiveLock','AccessExclusiveLock','SIReadLock','other']

export type Lock = {resource:string; mode:string; granted:boolean; relation:number|null; xid:number|null; since:number|null}
export type Process = {
  pid:number; slot:Slot; state:string; wait:string|null; event:string|null
  started:number|null; transaction:number|null; command:number|null
  blockers:number[]; locks:Lock[]; omitted:number
}
export type Entry = {
  id:number; at:number; kind:Kind; slot:Slot; link:number; pid:number|null; tx:Status
  batch?:number; block?:number; tags?:string[]; code?:string; captured?:number; snapshot?:Process[]
}
export type Protocol = {source:Source; events:Entry[]}
const format = 'sql-learn.transactions/1'
export const maxBytes = 8 * 1024 * 1024
const maxEntries = 3000

// Neither the SQL nor the command tags returned by extensions are log fields.
// The same allowlist is used for imports and server command completions.
function verb(command:string) {
  // Read only leading keywords. Neither comments (including nested block
  // comments) nor the name of a savepoint belong in the protocol.
  let pos = 0
  function word() {
    while (pos < command.length) {
      if (/\s/.test(command[pos])) {pos++; continue}
      if (command.startsWith('--',pos)) {
        while (pos < command.length && !/[\r\n]/.test(command[pos])) pos++
      } else if (command.startsWith('/*',pos)) {
        let depth = 1
        pos += 2
        while (depth && pos < command.length) {
          if (command.startsWith('/*',pos)) {depth++; pos+=2}
          else if (command.startsWith('*/',pos)) {depth--; pos+=2}
          else pos++
        }
      } else break
    }
    const start = pos
    while (pos < command.length && /[a-z]/i.test(command[pos])) pos++
    return command.slice(start,pos).toUpperCase()
  }
  const first = word()
  if (first === 'ROLLBACK') {
    const next = word()
    if (next === 'TO' || (next === 'WORK' || next === 'TRANSACTION') && word() === 'TO') return 'ROLLBACK TO'
  }
  if (first === 'START') return 'BEGIN'
  if (first === 'END') return 'COMMIT'
  if (first === 'ABORT') return 'ROLLBACK'
  return first && verbs.includes(first) ? first : 'SQL'
}

function ensure(ok:unknown): asserts ok {
  if (!ok) throw Error('Проверь формат протокола, номера процессов и состав событий.')
}

function integer(n:unknown, lo = 0, hi = Number.MAX_SAFE_INTEGER) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= lo && n <= hi
}
function pid(n:unknown) {return integer(n,1,2147483647)}
function date(n:unknown) {return n === null || integer(n,1,8640000000000000)}
function shape(o:unknown, fields:string) {
  const keys = fields.split(' ')
  ensure(o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).every(k => keys.includes(k)))
}
function validSlot(slot:Slot, source:Source) {
  return slots.includes(slot) && (source === 'sandbox' ? slot === 'sandbox' :
    slot !== 'sandbox' && (source !== 'terminal' || slot !== 'admin'))
}

export function checkSnapshot(processes:Process[], source:Source) {
  ensure(Array.isArray(processes) && processes.length <= 4 && source !== 'sandbox')
  const known = new Set(processes.map(p => p.pid))
  ensure(known.size === processes.length && new Set(processes.map(p => p.slot)).size === known.size)
  for (const p of processes) {
    shape(p, 'pid slot state wait event started transaction command blockers locks omitted')
    ensure(pid(p.pid) && validSlot(p.slot,source) && states.includes(p.state) &&
      (p.wait === null || waits.includes(p.wait)) && (p.event === null || resources.includes(p.event)) &&
      date(p.started) && date(p.transaction) && date(p.command) && integer(p.omitted))
    ensure(Array.isArray(p.blockers) && p.blockers.length <= 4 && new Set(p.blockers).size === p.blockers.length &&
      p.blockers.every(id => id !== p.pid && known.has(id)))
    ensure(Array.isArray(p.locks) && p.locks.length <= 80)
    for (const lock of p.locks) {
      shape(lock, 'resource mode granted relation xid since')
      ensure(resources.includes(lock.resource) && modes.includes(lock.mode) && typeof lock.granted === 'boolean' &&
        (lock.relation === null || integer(lock.relation,0,4294967295)) &&
        (lock.xid === null || integer(lock.xid,0,4294967295)) && date(lock.since))
    }
  }
  return processes
}

function checkEntry(e:Entry, source:Source) {
  shape(e,'id at kind slot link pid tx batch block tags code captured snapshot')
  ensure(integer(e.id,1) && e.at !== null && date(e.at) && kinds.includes(e.kind) && validSlot(e.slot,source)
    && integer(e.link,1) && (e.pid === null || pid(e.pid)) && ['I','T','E','?'].includes(e.tx))
  if (e.batch !== undefined) ensure(integer(e.batch,1))
  if (e.block !== undefined) ensure(integer(e.block,1))
  if (e.tags !== undefined) ensure(Array.isArray(e.tags) && e.tags.length <= 30 && e.tags.every(t => verbs.includes(t)))
  if (e.code !== undefined) ensure(typeof e.code === 'string' && /^[A-Z0-9]{5}$/.test(e.code))
  if (e.kind === 'snapshot') {
    ensure(e.slot === 'observer' && e.snapshot && (e.captured === undefined || integer(e.captured,1,8640000000000000)))
    ensure(e.snapshot.some(p => p.slot === 'observer' && p.pid === e.pid))
    checkSnapshot(e.snapshot,source)
  } else ensure(e.snapshot === undefined && e.captured === undefined)
}

// Validate the complete file before replacing the view. Imported events
// are never appended to a live timeline or passed to the query executor.
export function readProtocol(text:string):Protocol {
  if (new TextEncoder().encode(text).length > maxBytes) throw Error('Размер файла превышает 8 МиБ.')
  const events:Entry[] = []
  let source:Source | undefined
  try {
    for (const line of text.trim().split(/\r?\n/)) {
      if (!line.trim()) continue
      const value = JSON.parse(line)
      shape(value,'format source events')
      ensure(value.format === format && ['docker','sandbox','terminal'].includes(value.source) &&
        (!source || value.source === source && source === 'terminal') && Array.isArray(value.events))
      const mode:Source = value.source
      source = mode
      for (const e of value.events) {
        checkEntry(e,mode)
        ensure(events.length < maxEntries)
        events.push(e)
      }
    }
    ensure(source && events.length)
    if (source === 'terminal') {
      events.sort((a,b) => a.at-b.at)
      events.forEach((e,i) => {e.id = i+1})
    }
    const links = new Map<string,number>()
    let last = 0
    for (const e of events) {
      ensure(e.id > last)
      last = e.id
      const link = e.slot + '/' + e.link
      if (e.pid !== null) {
        ensure(!links.has(link) || links.get(link) === e.pid)
        links.set(link,e.pid)
      }
    }
    return {source,events}
  } catch {
    throw Error('Не удалось прочитать протокол. Выбери экспорт журнала или строки JSON из psql.')
  }
}

export function writeProtocol(source:Source, events:Entry[]) {
  const text = JSON.stringify({format,source,events})
  readProtocol(text)
  return text
}

type Session = {link:number; pid:number|null; tx:Status; batch?:number; block?:number}
type Result = Pick<Answer,'grids'|'error'> & {transaction?:Status; pid?:number}

// One in-memory timeline per database. Connection numbers are local counters,
// unrelated to a server session ticket, profile ID, password or container name.
export class Timeline {
  private sessions = new Map<Slot,Session>()
  private serial = 0
  private links = 0
  private listeners = new Set<() => void>()
  private log:Entry[] = []
  readonly source:Source
  constructor(source:Source) {this.source = source}
  entries = () => this.log
  subscribe = (fn:() => void) => {
    this.listeners.add(fn)
    return () => {this.listeners.delete(fn)}
  }
  private append(slot:Slot, kind:Kind, details:Partial<Entry> = {}) {
    const session = this.sessions.get(slot)
    if (!session) return
    const row:Entry = {id:++this.serial, at:Date.now(), slot, kind, ...session, ...details}
    this.log = [...this.log.slice(1-maxEntries), row]
    this.listeners.forEach(fn => fn())
  }
  connect(slot:Slot, backend?:number) {
    ensure(validSlot(slot,this.source))
    this.disconnect(slot)
    this.sessions.set(slot,{link:++this.links, pid:backend ?? null, tx:'I'})
    this.append(slot,'connect')
  }
  disconnect(slot:Slot, lost = false) {
    this.append(slot,lost ? 'lost' : 'close',lost ? {tx:'?'} : {})
    this.sessions.delete(slot)
  }
  send(slot:Slot, sql:string, snapshot = false) {
    if (!this.sessions.has(slot)) this.connect(slot)
    const session = this.sessions.get(slot)!
    session.batch = this.serial + 1
    this.append(slot,'send',{tags:[snapshot ? 'SNAPSHOT' : verb(sql)]})
  }
  cancel(slot:Slot) {this.append(slot,'cancel')}
  finish(slot:Slot, answer:Result) {
    const session = this.sessions.get(slot)
    if (!session?.batch) return
    if (answer.pid && !session.pid) {
      session.pid = answer.pid
      this.log = this.log.map(e => e.link === session.link ? {...e, pid:session.pid} : e)
    }
    const previous = session.tx
    session.tx = answer.transaction ?? '?'
    const code = answer.error?.code
    const sent = this.log.find(e => e.id === session.batch)?.tags?.[0]
    const tags = answer.grids.slice(-30).map(g => verb(g.command))
    if (sent === 'ROLLBACK TO' && tags[0] === 'ROLLBACK') tags[0] = sent
    // A block number identifies the send that opened the explicit
    // transaction, not a PostgreSQL XID. Savepoints stay in that block.
    if (session.tx === 'T' || session.tx === 'E') {
      if (!session.block || tags.includes('COMMIT') || tags.includes('ROLLBACK') && previous !== 'E' && sent !== 'ROLLBACK TO') {
        session.block = session.batch
      }
    }
    this.append(slot,'finish',{tags, code:code && /^[A-Z0-9]{5}$/.test(code) ? code : undefined})
    if (session.tx === 'I' || session.tx === '?') delete session.block
    delete session.batch
  }
  snapshot(at:number, processes:Process[]) {
    checkSnapshot(processes,this.source)
    const observer = this.sessions.get('observer')
    ensure(observer && processes.some(p => p.slot === 'observer' && p.pid === observer.pid))
    ensure(processes.every(p => this.sessions.get(p.slot)?.pid === p.pid))
    this.append('observer','snapshot',{captured:at,snapshot:processes})
  }
}

// Only PIDs already associated with this exercise are eligible. Do not fetch
// query text, database names, client addresses, role names or login data.
export function snapshotSQL(pids:Partial<Record<Slot,number>>) {
  const values = slots.flatMap(slot => {
    const id = pids[slot]
    return (slot === 'A' || slot === 'B' || slot === 'admin') && pid(id) ? ["('" + slot + "', " + id + ")"] : []
  })
  values.push("('observer', pg_catalog.pg_backend_pid())")
  return `WITH chosen(slot,pid) AS (VALUES ${values.join(', ')}),
clock AS MATERIALIZED (
  SELECT (EXTRACT(EPOCH FROM pg_catalog.clock_timestamp())*1000)::bigint AS at
), watched AS MATERIALIZED (
  SELECT a.pid, c.slot, a.state, a.wait_event_type, a.wait_event,
         (EXTRACT(EPOCH FROM a.backend_start)*1000)::bigint AS started,
         (EXTRACT(EPOCH FROM a.xact_start)*1000)::bigint AS transaction,
         (EXTRACT(EPOCH FROM a.query_start)*1000)::bigint AS command
  FROM chosen c JOIN pg_catalog.pg_stat_activity a ON a.pid=c.pid
  WHERE a.datname=pg_catalog.current_database() AND a.application_name='course-' || c.slot
    AND (a.pid=pg_catalog.pg_backend_pid() OR a.usename=current_user OR c.slot='admin')
), numbered AS (
  SELECT l.pid, l.locktype, l.mode, l.granted, l.relation, l.transactionid, l.waitstart,
    pg_catalog.row_number() OVER (PARTITION BY l.pid ORDER BY l.granted, l.waitstart, l.locktype, l.mode, l.relation) n
  FROM pg_catalog.pg_locks l JOIN watched w ON w.pid=l.pid
), processes AS (
  SELECT w.pid, w.slot, COALESCE(w.state,'other') AS state,
    w.wait_event_type AS wait, CASE WHEN w.wait_event_type='Lock' THEN w.wait_event END AS event,
    w.started, w.transaction, w.command,
    ARRAY(SELECT b.pid FROM watched b WHERE b.pid=ANY(pg_catalog.pg_blocking_pids(w.pid)) ORDER BY b.pid) AS blockers,
    COALESCE((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'resource',l.locktype,'mode',l.mode,'granted',l.granted,'relation',l.relation::bigint,
      'xid',l.transactionid::text::bigint,'since',(EXTRACT(EPOCH FROM l.waitstart)*1000)::bigint) ORDER BY l.n)
      FROM numbered l WHERE l.pid=w.pid AND l.n<=60),'[]'::jsonb) AS locks,
    (SELECT pg_catalog.count(*) FROM numbered l WHERE l.pid=w.pid AND l.n>60) AS omitted
  FROM watched w
)
SELECT c.at, pg_catalog.to_jsonb(p)::text FROM clock c CROSS JOIN processes p ORDER BY p.slot`
}

export function capture(journal:Timeline, answer:Answer) {
  const grid = answer.grids[0]
  if (answer.error || !grid?.rows.length || grid.clipped) throw Error('Нет полного снимка. Проверь подключение наблюдателя.')
  const at = Number(grid.rows[0][0])
  ensure(date(at))
  journal.snapshot(at,grid.rows.map(row => JSON.parse(row[1] || 'null')))
}
