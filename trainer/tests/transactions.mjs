import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {capture, readProtocol, snapshotSQL, Timeline, writeProtocol} from '../src/shared/transactions/index.ts'

const timeline = new Timeline('docker')
const reply = (pid, transaction, command, code) => ({
  pid, transaction, session:'PRIVATE_TICKET',
  grids:command ? [{command, rows:[['PRIVATE_VALUE']]}] : [],
  error:code ? {message:'PRIVATE_ERROR',code} : undefined,
})
timeline.send('A', "BEGIN READ ONLY; /* PRIVATE_TEXT */")
timeline.finish('A',reply(11,'T','BEGIN'))
timeline.send('B',"UPDATE sandbox.stock SET memo='PRIVATE_VALUE'")
timeline.send('A','SAVEPOINT PRIVATE_NAME')
timeline.finish('A',reply(11,'T','SAVEPOINT'))
timeline.send('observer','SELECT ...',true)
timeline.finish('observer',reply(33,'I','SELECT 1'))
timeline.finish('B',reply(22,'E',null,'55P03'))
timeline.send('A','ROLLBACK TO SAVEPOINT PRIVATE_NAME')
timeline.finish('A',reply(11,'T','ROLLBACK'))
timeline.send('A','RELEASE SAVEPOINT PRIVATE_NAME')
timeline.finish('A',reply(11,'T','RELEASE'))
timeline.send('A','COMMIT')
timeline.finish('A',reply(11,'I','COMMIT'))
timeline.send('B','ROLLBACK')
timeline.finish('B',reply(22,'I','ROLLBACK'))
timeline.send('B','SELECT 1')
timeline.cancel('B')
timeline.disconnect('B',true)
timeline.send('B','SELECT 2')
timeline.finish('B',reply(22,'I','SELECT 1'))
timeline.send('admin',"ALTER ROLE example PASSWORD 'PRIVATE_SECRET'")
timeline.finish('admin',reply(77,'I','ALTER ROLE'))
timeline.disconnect('admin')
assert.equal(new Set(timeline.entries().filter(e => e.slot === 'B').map(e => e.link)).size,2)
assert.ok(timeline.entries().some(e => e.code === '55P03' && e.tx === 'E'))
assert.ok(timeline.entries().some(e => e.tags?.includes('ROLLBACK TO') && e.kind === 'finish'))
assert.deepEqual(timeline.entries().filter(e => e.kind === 'send').map(e => e.pid),[11,22,11,33,11,11,11,22,22,22,77])
assert.equal(timeline.entries().find(e => e.kind === 'lost').tx,'?')

const commented = new Timeline('docker')
commented.send('A','BEGIN')
commented.finish('A',reply(11,'T','BEGIN'))
const block = commented.entries().at(-1).block
commented.send('A','-- откат\n/* A /* B */ */ ROLLBACK TRANSACTION /* C */ TO s')
commented.finish('A',reply(11,'T','ROLLBACK'))
assert.deepEqual(commented.entries().at(-1).tags,['ROLLBACK TO'])
assert.equal(commented.entries().at(-1).block,block)

const terminal = readFileSync(new URL('../../scripts/lab-protocol.sql',import.meta.url), 'utf8').replaceAll('\r\n','\n')
const script = terminal.slice(terminal.indexOf('WITH current_session'),terminal.indexOf('\\g ('))
const browser = snapshotSQL({A:11,B:22})
const body = sql => sql.slice(sql.indexOf('clock AS MATERIALIZED'),sql.indexOf('FROM watched w\n)'))
assert.equal(body(script),body(browser))
assert.doesNotMatch(browser,/\b(query|client_addr|password|client_hostname|query_id)\b/i)
assert.doesNotMatch(snapshotSQL({A:'1);SELECT 1;--'}),/SELECT 1;/)
function terminalSQL(settings) {
  const values = {journal_a:11,journal_b:22,journal_event:'snapshot',journal_tx:'I',journal_tag:'SQL',
    journal_code:'00000',...settings}
  return script.replace(/:'([a-z_]+)'/g,(_,name) => "'" + String(values[name]).replaceAll("'", "''") + "'")
}

// Replace only the catalog inputs on a disposable PGlite. The real SELECT,
// joining and filtering logic runs unchanged against four synthetic sessions.
// PID 9001 blocks B as well, but is outside the chosen exercise.
function fixture(sql, waiting = true) {
  const now = "timestamptz '2026-03-01 09:00:00+00'"
  const sessions = `(SELECT s.*,current_database() datname, ${now} backend_start,${now} xact_start,${now} query_start,
    current_user usename,'SELECT PRIVATE_CONTENT' query FROM (VALUES
    (11,'course-A','idle in transaction',null,null),
    (22,'course-B','active','Lock','transactionid'),
    (33,'course-observer','active',null,null),
    (9001,'course-A','active','Lock','tuple')) s(pid,application_name,state,wait_event_type,wait_event))`
  const locks = `(SELECT pid,'transactionid' locktype,'ShareLock' mode,pid=11 granted,
    NULL::oid relation, '234'::xid transactionid, ${now} waitstart
    FROM (VALUES(11),(22),(9001)) x(pid))`
  return sql.replaceAll('pg_catalog.pg_stat_activity', sessions)
    .replaceAll('pg_catalog.pg_locks',locks).replaceAll('pg_catalog.pg_backend_pid()', '33')
    .replaceAll('pg_catalog.pg_blocking_pids(w.pid)',waiting ?
      '(CASE WHEN w.pid=22 THEN ARRAY[11,33,9001] ELSE ARRAY[]::int[] END)' : 'ARRAY[]::int[]')
}
const db = new PGlite()
try {
  await db.exec("SET application_name='course-observer'; BEGIN READ ONLY")
  const actual = await db.query(snapshotSQL({}))
  assert.equal(actual.rows.length,1)
  assert.equal(JSON.parse(actual.rows[0].to_jsonb).slot,'observer')
  for (const waiting of [true,false]) {
    const result = await db.query(fixture(browser,waiting),[],{rowMode:'array'})
    capture(timeline,{grids:[result]})
    const processes = timeline.entries().at(-1).snapshot
    assert.deepEqual(processes.map(p => p.pid),[11,22,33])
    assert.deepEqual(processes[1].blockers,waiting ? [11,33] : [])
    assert.equal(processes[1].locks[0].granted,false)
  }
  async function line(settings) {
    const sql = fixture(terminalSQL(settings))
    return JSON.stringify((await db.query(sql)).rows[0].jsonb_build_object)
  }
  const lines = [
    await line({journal_event:'connect'}),
    await line({journal_event:'send',journal_tag:"SELECT 'PRIVATE_TOKEN'",journal_code:'PRIVATE_PASSWORD'}),
    await line({journal_event:'finish',journal_tx:'E',journal_code:'57014'}),
    await line({journal_event:'snapshot'}),
  ].join('\n')
  assert.doesNotMatch(lines,/PRIVATE_|9001|password|ticket|usename|backend_start|application_name/i)
  const terminalLog = readProtocol(lines)
  assert.equal(terminalLog.events.length,4)
  assert.equal(terminalLog.events[1].tags[0],'SQL')
  const outside = await line({journal_event:'snapshot',journal_b:9001})
  assert.doesNotMatch(outside,/"pid":9001|PRIVATE_CONTENT/)
  assert.equal(readProtocol(outside).events[0].snapshot.length,2)
  assert.equal(terminalLog.events[2].code,'57014')
  assert.deepEqual(terminalLog.events[3].snapshot[1].blockers,[11,33])
  assert.deepEqual(readProtocol(writeProtocol(terminalLog.source,terminalLog.events)),terminalLog)
} finally {await db.close()}

const exported = writeProtocol('docker',timeline.entries())
assert.doesNotMatch(exported,/PRIVATE_|9001|password|ticket|usename|backend_start|application_name/i)
const restored = readProtocol(exported)
assert.equal(writeProtocol(restored.source,restored.events), exported)
const snapshots = restored.events.filter(e => e.snapshot)
assert.equal(snapshots.length,2)
assert.ok(snapshots.every(e => Number.isSafeInteger(e.captured)))
const outside = structuredClone(snapshots[0].snapshot)
outside.find(p => p.slot === 'A').pid = 9999
outside.find(p => p.slot === 'B').blockers = []
assert.throws(() => timeline.snapshot(Date.now(),outside))
assert.equal(readProtocol(writeProtocol('docker', [snapshots[1]])).events[0].id,snapshots[1].id)
for (const mutate of [
  e => {e.sql='SELECT PRIVATE_TEXT'},
  e => {e.session='PRIVATE_TICKET'},
  e => {e.tags=['PRIVATE_TEXT']},
  e => {e.snapshot[0].blockers.push(9001)},
  e => {e.snapshot[0].password='PRIVATE_SECRET'},
  e => {e.snapshot[0].locks[0].query='PRIVATE_QUERY'},
  e => {e.snapshot[0].wait='PRIVATE_VALUE'},
  e => {e.snapshot[0].blockers=[11]},
  e => {e.kind='other'},
]) {
  const bad = structuredClone(snapshots[0])
  mutate(bad)
  assert.throws(() => writeProtocol('docker',[bad]))
}
assert.throws(() => readProtocol(exported + exported))
assert.throws(() => readProtocol('{'))
const sandbox = new Timeline('sandbox')
assert.throws(() => sandbox.connect('A',1))
sandbox.connect('sandbox',42)
sandbox.send('sandbox','SELECT 1/0')
sandbox.finish('sandbox',reply(42,'E',null,'22012'))
sandbox.disconnect('sandbox')
sandbox.connect('sandbox',42)
assert.equal(new Set(sandbox.entries().map(e => e.link)).size,2)
assert.equal(readProtocol(writeProtocol('sandbox',sandbox.entries())).source,'sandbox')
console.log('Журнал транзакций, граф ожиданий, смена сеансов и защита экспорта Docker, PGlite и psql проверены.')

// Inventory is built from the published catalog. These are simulated wire
// completions, not permission to execute commands found in learning material.
export function checkTransactionCatalog(course) {
  const cases = new Map()
  const signals = /транзакц|блокиров|взаимоблок|точк[аиу] сохранения|переподключ|pg_(?:locks|blocking_pids|stat_activity)|lock_timeout|\b(?:begin|commit|rollback|savepoint|release|abort|lock|listen|notify|unlisten)\b/i
  for (const [file, text] of Object.entries(course.docs)) {
    if (!file.endsWith('.md') || !file.startsWith('course/')) continue
    const code = [...text.matchAll(/^```sql\n([\s\S]*?)\n```$/gm)]
    for (const [i, [, sql]] of code.entries()) {
      if (signals.test(sql)) cases.set(file + ':' + (i+1),sql)
    }
    if (signals.test(text)) cases.set(file,text)
  }
  let practices = 0
  for (const m of course.modules) for (const lesson of m.lessons) for (const practice of lesson.practices) {
    for (const task of practice.tasks) {
      const lab = task.trials.parts.some(p => p.kind === 'lab')
      const body = [practice.intro,practice.blockIntros[task.block],task.text].join('\n')
      if (lab || signals.test(body)) {
        cases.set(task.id,body)
        practices++
      }
    }
  }
  const tested = new Set()
  const commands = new Set()
  for (const [id,text] of cases) {
    const tags = new Set(text.toUpperCase().match(/\b(?:BEGIN|START TRANSACTION|COMMIT|ROLLBACK TO|ROLLBACK|SAVEPOINT|RELEASE|LOCK|LISTEN|NOTIFY|UNLISTEN)\b/g))
    if (!tags.size) tags.add('SELECT')
    const multi = /блокиров|ожидани|pg_(?:locks|blocking_pids|stat_activity)|lock_timeout|deadlock|наблюдател/i.test(text)
    for (const [slot,pid] of multi ? [['A',11],['B',22],['observer',33]] : [['sandbox',42]]) {
      const log = new Timeline(multi ? 'docker' : 'sandbox')
      log.connect(slot,pid)
      for (const tag of tags) {
        const verb = tag === 'START TRANSACTION' ? 'BEGIN' : tag
        const tx = ['COMMIT','ROLLBACK'].includes(verb) ? 'I' : 'T'
        log.send(slot,tag)
        log.finish(slot,reply(pid,tx,verb === 'ROLLBACK TO' ? 'ROLLBACK' : verb))
        const [send,finish] = log.entries().slice(-2)
        assert.deepEqual([send.kind,send.tags[0],finish.kind,finish.tags[0],finish.tx],
          ['send',verb,'finish',verb,tx],id)
        commands.add(verb)
      }
      log.disconnect(slot)
      assert.equal(log.entries().at(-1).kind,'close',id)
    }
    tested.add(id)
  }
  assert.deepEqual(tested,new Set(cases.keys()))
  for (const tag of ['BEGIN','COMMIT','ROLLBACK','ROLLBACK TO','SAVEPOINT','RELEASE','LOCK','NOTIFY','LISTEN']) {
    assert.ok(commands.has(tag),tag)
  }
  console.log('Проверено обработчиков событий на данных каталога по идентификаторам — ' +
    tested.size + ' из ' + cases.size + ', включая ' + practices + ' заданий. SQL из каталога не выполнялся.')
}

checkTransactionCatalog(JSON.parse(readFileSync(new URL('../public/bundle/course.json',import.meta.url), 'utf8')))
