// Only imported by transactions-postgres.mjs --wait-graph on an explicitly
// approved throwaway server. The lock lifetime is the read-only transaction.
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

export async function checkWaiting(a,b,snapshot) {
  const operation = 'SELECT pg_catalog.pg_advisory_xact_lock(190019,42);'
  const edges = processes => processes.flatMap(p => p.blockers.map(holder => [p.pid,holder]))
  const advisory = (processes,pid) => processes.find(p => p.pid === pid).locks
    .filter(lock => lock.resource === 'advisory' && lock.mode === 'ExclusiveLock')
  await Promise.all([a.run('BEGIN READ ONLY;'),b.run('BEGIN READ ONLY;')])
  await a.run(operation)
  const before = await snapshot()
  assert.deepEqual(edges(before),[])
  assert.deepEqual(advisory(before,a.pid).map(l => l.granted),[true])

  let done = false
  const acquiring = b.run(operation + '\n\\echo :SQLSTATE').then(
    rows => ({rows}), error => ({error}),
  ).finally(() => {done = true})
  try {
    const until = performance.now() + 3000
    for (;;) {
      assert(!done,'Сеанс B завершил команду до подтверждения ожидания.')
      const current = await snapshot()
      if (edges(current).length) {
        assert.deepEqual(edges(current),[[b.pid,a.pid]])
        const waiter = current.find(p => p.pid === b.pid)
        assert.equal(waiter.state,'active')
        assert.equal(waiter.wait,'Lock')
        assert.equal(waiter.event,'advisory')
        assert.deepEqual(advisory(current,b.pid).map(l => l.granted),[false])
        assert.deepEqual(advisory(current,a.pid).map(l => l.granted),[true])
        break
      }
      assert(performance.now() < until,'Наблюдатель не подтвердил ожидание B → A.')
      await delay(35)
    }
  } finally {
    await a.run('ROLLBACK;')
  }
  const answer = await acquiring
  if (answer.error) throw answer.error
  assert.equal(answer.rows.at(-1),'00000')
  const resumed = await snapshot()
  assert.deepEqual(edges(resumed),[])
  assert.deepEqual(advisory(resumed,a.pid),[])
  assert.deepEqual(advisory(resumed,b.pid).map(l => l.granted),[true])
  await b.run('ROLLBACK;')
  const final = await snapshot()
  assert.deepEqual(edges(final),[])
  assert.deepEqual(advisory(final,b.pid),[])
  console.log('Граф ожиданий и освобождение блокировки после отката подтверждены наблюдателем.')
}
