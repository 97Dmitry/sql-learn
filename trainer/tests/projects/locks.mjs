import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

const stock = 'SELECT product, quantity FROM sandbox.lock_stock ORDER BY product'
const versions = `SELECT product, quantity, xmin, xmax, ctid FROM sandbox.lock_stock WHERE product=11`
const opening = ['11|5', '12|8']

function spend(trial, product, units) {
  return `WITH changed AS (
    UPDATE sandbox.lock_stock SET quantity=quantity-${units}
    WHERE product=${product} RETURNING product, quantity
  )
  INSERT INTO sandbox.lock_debits (trial, pid, product, units, balance)
  SELECT ${trial}, pg_backend_pid(), product, ${units}, quantity FROM changed
  RETURNING product, balance`
}

function countWaiting(edges) {
  return edges == null ? null : new Set(edges.map(([from]) => from)).size
}

function bounds(before, first, last, after) {
  assert(before <= first && first <= last && last <= after)
  return {lowerMs:last-first, upperMs:after-before}
}

async function connection(session) {
  const [line] = await session.run(`SELECT json_build_object(
    'pid', pg_backend_pid(), 'role', current_user, 'database', current_database(),
    'version', current_setting('server_version_num')::integer,
    'label', current_setting('application_name'), 'zone', current_setting('TimeZone'),
    'connection', CASE WHEN inet_client_addr() IS NULL THEN 'socket' ELSE 'TCP' END,
    'tls', (SELECT ssl FROM pg_stat_ssl WHERE pid=pg_backend_pid()),
    'inherited', ARRAY(SELECT rolname FROM pg_roles WHERE rolname<>current_user
         AND pg_has_role(current_user, oid, 'USAGE') ORDER BY 1),
    'isolation', current_setting('transaction_isolation'),
    'readOnly', current_setting('transaction_read_only')::boolean,
    'lockTimeout', current_setting('lock_timeout')::interval=interval '8 seconds',
    'statementTimeout', current_setting('statement_timeout')::interval=interval '60 seconds',
    'idleTimeout', current_setting('idle_in_transaction_session_timeout'),
    'schema', ARRAY(SELECT p FROM unnest(ARRAY['USAGE','CREATE']) p
         WHERE has_schema_privilege('sandbox',p)))`)
  const info = JSON.parse(line)
  assert.equal(info.pid, session.pid)
  assert.equal(info.label, 'course-' + session.slot)
  assert.equal(info.role, 'sql_student')
  assert.equal(info.zone, 'UTC')
  assert.equal(Math.floor(info.version / 10000), 18)
  assert.equal(info.readOnly, session.slot === 'observer')
  assert.equal(info.isolation, 'read committed')
  assert(info.lockTimeout && info.statementTimeout)
  assert.deepEqual(info.schema, ['USAGE','CREATE'])
  return info
}

export async function run({a,b,observer,snapshot}) {
  const hypothesis = 'Долгая команда сама по себе не доказывает блокировку. Ищу Lock и PID блокирующего в одном снимке.'
  const connections = await Promise.all([a,b,observer].map(connection))
  assert.equal(new Set(connections.map(c => c.database)).size, 1)
  assert.equal(new Set(connections.map(c => c.pid)).size, 3)
  assert.deepEqual(await a.run(`SELECT bool_and(to_regclass('sandbox.' || n) IS NULL)
    FROM unnest(ARRAY['lock_stock','lock_debits','lock_parent','lock_charge']) AS n`), ['t'])
  await a.run(`BEGIN;
    CREATE TABLE sandbox.lock_stock(product integer PRIMARY KEY, quantity integer NOT NULL CHECK(quantity>=0));
    CREATE TABLE sandbox.lock_debits(trial integer, pid integer, product integer, units integer, balance integer,
      PRIMARY KEY(trial,pid,product));
    INSERT INTO sandbox.lock_stock VALUES (11,5),(12,8);
    CREATE TABLE sandbox.lock_parent(product integer PRIMARY KEY, quantity integer NOT NULL);
    CREATE TABLE sandbox.lock_charge(product integer REFERENCES sandbox.lock_parent, units integer);
    INSERT INTO sandbox.lock_parent VALUES (11,5);
    COMMIT`)
  const [oid] = await a.run("SELECT 'sandbox.lock_stock'::regclass::oid")
  for (const [i,session] of [a,b,observer].entries()) {
    const [acl] = await session.run(`SELECT json_build_object(
      'owner', relowner=current_user::regrole,
      'table', ARRAY(SELECT p FROM unnest(ARRAY[
        'SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p
        WHERE has_table_privilege(c.oid,p)),
      'columns', (SELECT json_object_agg(attname, ARRAY(
          SELECT p FROM unnest(ARRAY['SELECT','INSERT','UPDATE','REFERENCES']) p
          WHERE has_column_privilege(c.oid,attnum,p)))
        FROM pg_attribute WHERE attrelid=c.oid AND attnum>0 AND NOT attisdropped))
      FROM pg_class c WHERE c.oid='sandbox.lock_stock'::regclass`)
    const privileges = connections[i].privileges = JSON.parse(acl)
    assert(privileges.owner && privileges.table.includes('UPDATE'))
    assert(privileges.columns.quantity.includes('UPDATE') && privileges.columns.product.includes('SELECT'))
  }

  const trials = []
  let current
  async function observe(label) {
    const sessions = await snapshot()
    const captured = sessions.captured ?? sessions[0].captured
    assert(Number.isSafeInteger(captured))
    assert.equal(sessions.length,3)
    const edges = sessions.filter(p => p.wait === 'Lock').flatMap(p => p.blockers.map(id => [p.pid,id]))
    const graph = {label,captured,edges,blocked:countWaiting(edges)}
    current.graphs.push(graph)
    return {...graph, ...Object.fromEntries(sessions.map(p => [p.slot,p]))}
  }
  async function waiting(who, forWhom, label, confirmed = () => true) {
    for (let i=0; i<70; i++) {
      const frame = await observe(label)
      if (frame.edges.some(([from,to]) => from===who.pid && to===forWhom.pid) && confirmed(frame)) return frame
      await delay(15)
    }
    throw Error('Наблюдатель не успел подтвердить ожидание в опыте ' + current.number)
  }
  async function begin(title) {
    if (trials.length) await a.run('UPDATE sandbox.lock_stock SET quantity=CASE product WHEN 11 THEN 5 ELSE 8 END')
    const before = await observer.run(stock)
    assert.deepEqual(before,opening)
    current = {number:trials.length+1,title,before,graphs:[]}
    trials.push(current)
    await Promise.all([a.run('BEGIN'),b.run('BEGIN')])
    return current.number
  }
  async function finish(expected) {
    const final = await observe('После обеих транзакций')
    assert.equal(final.blocked,0)
    for (const process of [final.A,final.B]) {
      assert.equal(process.transaction,null)
      assert.equal(process.state,'idle')
    }
    current.after = await observer.run(stock)
    assert.deepEqual(current.after,expected)
    current.committed = await observer.run(`SELECT pid,product,units,balance FROM sandbox.lock_debits
      WHERE trial=${current.number} ORDER BY product, balance DESC`)
    const byLog = await observer.run(`SELECT product, initial-coalesce(sum(units),0)
      FROM (VALUES (11,5),(12,8)) AS balances(product,initial)
      LEFT JOIN (SELECT * FROM sandbox.lock_debits WHERE trial=${current.number}) d USING(product)
      GROUP BY product,initial ORDER BY product`)
    assert.deepEqual(byLog,current.after)
  }

  const responses = []
  for (const mode of ['COMMIT','ROLLBACK','ORDERED','TIMEOUT']) {
    const number = await begin(mode)
    assert.deepEqual(await a.run(spend(number,11,1)),['11|4'])
    const own = await a.run(versions)
    const external = await observer.run(versions)
    assert.deepEqual(await b.run(versions),external)
    assert.match(own[0],/^11\|4\|/)
    assert.match(external[0],/^11\|5\|/)
    assert.notEqual(own[0].split('|')[2],external[0].split('|')[2])
    const before = await observe('До команды B')
    assert.equal(before.blocked,0)
    const pending = b.result(spend(number,11,2))
    // У только что начавшегося ожидания pg_locks.waitstart ещё может быть NULL.
    const conflictIn = frame => frame.B.locks.find(l => !l.granted && l.resource==='transactionid'
      && l.mode==='ShareLock' && l.xid!=null && l.since!=null
      && frame.A.locks.some(held => held.granted && held.mode==='ExclusiveLock' && held.xid===l.xid))
    const first = await waiting(b,a,'B ждёт начала работы со строкой',
      frame => frame.B.event==='transactionid' && conflictIn(frame))
    assert.equal(first.A.state,'idle in transaction')
    assert.equal(first.B.state,'active')
    assert.equal(first.B.event,'transactionid')
    const conflict = conflictIn(first)
    for (const process of [first.A,first.B]) {
      assert(process.transaction<=process.command && process.command<=first.captured)
      assert(process.locks.some(l => l.relation===Number(oid) && l.mode==='RowExclusiveLock' && l.granted))
    }
    if (mode==='ORDERED') assert.deepEqual(await a.run(spend(number,12,1)),['12|7'])
    await delay(70)
    const last = await observe('Перед завершением ожидания')
    assert.deepEqual(last.edges,[[b.pid,a.pid]])
    assert.equal(first.B.command,last.B.command)
    assert.equal(last.B.event,'transactionid')
    assert.deepEqual(conflictIn(last),conflict)
    if (mode!=='TIMEOUT') await a.run(mode==='ROLLBACK' ? 'ROLLBACK' : 'COMMIT')
    const response = await pending
    const after = await observe('После ответа B')
    assert.equal(after.blocked,0)
    const [elapsed] = await observer.run(`SELECT round(extract(epoch FROM state_change-query_start)*1000,3)
      FROM pg_stat_activity WHERE pid=${b.pid}`)
    const duration = bounds(before.captured,first.captured,last.captured,after.captured)
    assert(Number(elapsed)>=duration.lowerMs-1)
    const measurement = {mode,own,external,conflict,duration,commandMs:Number(elapsed),response,
      blocked:[last.blocked,after.blocked],snapshots:[before,first,last,after].map(f => f.captured)}
    responses.push(measurement)
    if (mode==='TIMEOUT') {
      assert.equal(response.code,'55P03')
      await Promise.all([a.run('ROLLBACK'),b.run('ROLLBACK')])
      await finish(opening)
      continue
    }
    assert.equal(response.code,'00000')
    const balance = mode==='ROLLBACK' ? '11|3' : '11|2'
    assert.deepEqual(response.rows,[balance])
    measurement.newSnapshot = await observer.run(versions)
    assert.equal(measurement.newSnapshot[0].split('|')[1], mode==='ROLLBACK' ? '5' : '4')
    if (mode==='ORDERED') assert.deepEqual(await b.run(spend(number,12,2)),['12|5'])
    await b.run('COMMIT')
    await finish([balance,mode==='ORDERED'?'12|5':'12|8'])
  }
  const control = await begin('Разные товары')
  await a.run(spend(control,11,1))
  assert.deepEqual(await b.run(spend(control,12,2)),['12|6'])
  assert.equal((await observe('B обновил товар 12 при открытой A')).blocked,0)
  await Promise.all([a.run('COMMIT'),b.run('COMMIT')])
  await finish(['11|4','12|6'])

  const charge = 'INSERT INTO sandbox.lock_charge VALUES (11,1) RETURNING product'
  for (const key of [false,true]) {
    await begin(key?'Ссылка при изменении ключа':'Ссылка при изменении количества')
    await a.run('UPDATE sandbox.lock_parent SET ' + (key?'product=12':'quantity=4'))
    const insert = b.run(charge)
    if (key) await waiting(b,a,'Проверка внешнего ключа ждёт A')
    else {
      assert.deepEqual(await insert,['11'])
      assert.equal((await observe('Ссылка проверена до завершения A')).blocked,0)
    }
    await a.run('ROLLBACK')
    assert.deepEqual(await insert,['11'])
    await b.run('ROLLBACK')
    assert.deepEqual(await observer.run('SELECT * FROM sandbox.lock_parent'),['11|5'])
    assert.deepEqual(await observer.run('SELECT * FROM sandbox.lock_charge'),[])
    await finish(opening)
  }

  await begin('Два читателя блокируют один сеанс')
  await a.run(stock)
  await observer.run('BEGIN READ ONLY')
  await observer.run(stock)
  const exclusive = b.run('LOCK TABLE sandbox.lock_stock IN ACCESS EXCLUSIVE MODE')
  let multiple
  for (let attempts=0; attempts<40; attempts++) {
    await delay(20)
    await observer.run('SELECT pg_stat_clear_snapshot()')
    multiple = await observe('B ждёт A и наблюдателя')
    if (multiple.edges.length===2) break
  }
  await observer.run('ROLLBACK')
  await a.run('ROLLBACK')
  await exclusive
  await b.run('ROLLBACK')
  assert.deepEqual(multiple.B.blockers.slice().sort((x,y)=>x-y),[a.pid,observer.pid].sort((x,y)=>x-y))
  assert.equal(multiple.blocked,1)
  assert.equal(multiple.edges.length,2)
  await finish(opening)

  const number = await begin('Взаимоблокировка')
  await a.run(spend(number,11,1))
  await b.run(spend(number,12,2))
  const crossA = a.result(spend(number,12,1))
  const chain = await waiting(a,b,'Первое ребро')
  assert.equal(chain.blocked,1)
  const crossB = b.result(spend(number,11,2))
  let cycle
  for (let i=0; i<25; i++) {
    const frame = await observe('Проверка цикла')
    if (frame.blocked===2) {
      cycle = frame.edges
      break
    }
    if (!frame.blocked) break
    await delay(15)
  }
  const outcomes = await Promise.all([crossA,crossB].map(async (request,i) => {
    const result = await request
    const session = [a,b][i]
    await session.run('ROLLBACK')
    return {pid:session.pid,...result}
  }))
  const victims = outcomes.filter(r => r.code==='40P01')
  assert.equal(victims.length,1)
  assert.equal(outcomes.filter(r => r.rows.length===1).length,1)
  if (cycle) {
    assert(cycle.some(([from,to])=>from===a.pid && to===b.pid))
    assert(cycle.some(([from,to])=>from===b.pid && to===a.pid))
  }
  await finish(opening)

  const reversed = [a.pid,b.pid]
  const actual = trials[0].graphs.find(g => g.blocked===1).edges
  assert.deepEqual(actual,[[b.pid,a.pid]])
  assert(!actual.some(([from,to]) => from===reversed[0] && to===reversed[1]))
  assert.deepEqual(bounds(100,130,170,200),{lowerMs:40,upperMs:100})
  assert.equal(countWaiting([[31,20],[31,21]]),1)
  assert.equal(countWaiting([]),0)
  assert.equal(countWaiting(null),null)
  const {lowerMs,upperMs} = responses[0].duration
  const metrics = {
    duration:{lowerMs,upperMs,commandMs:responses[0].commandMs, sampleMs:40,
      assumption:'Между двумя снимками B непрерывно ждал ту же транзакцию. Один снимок дал бы лишь нижнюю границу 0 мс.'},
    blocked:{before:responses[0].blocked[0],after:responses[0].blocked[1],
      twoBlockers:multiple.edges,waiters:multiple.blocked,sample:1}
  }
  const stages = {
    access:`Открыты три соединения sql_student в ${connections[0].database}. Права владельца проверены по таблице и столбцам. Наблюдатель работает только на чтение. В примере с аутентификацией действует первое совпавшее правило для ученика. Наличие TLS на сервере не раскрывает проверку сертификата клиентом. Владелец обычно обходит RLS без FORCE. При политике для товара 11 кассир не увидит товар 12 по USING. WITH CHECK запретит создать такую строку. Без права SELECT запрос получит отказ ещё до фильтрации.`,
    snapshots:`A видит ${responses[0].own[0]}, B и наблюдатель видят ${responses[0].external[0]} (товар, остаток, xmin, xmax, ctid). После COMMIT A новый снимок показывает 4. Оба UPDATE получили RowExclusiveLock таблицы. Изменения количества одной строки требуют несовместимых блокировок FOR NO KEY UPDATE. В pg_locks видно ожидание XID. Разные товары дали 4 и 6 без ожидания. Проверка внешнего ключа с FOR KEY SHARE прошла при смене количества и ждала при смене ключа.`,
    waits:`B (${b.pid}) → A (${a.pid}). B ждёт ShareLock на XID ${responses[0].conflict.xid}. A простаивает в открытой транзакции. При непрерывном ожидании границы составляют ${lowerMs}–${upperMs} мс. Команда B заняла ${metrics.duration.commandMs} мс. После возобновления число ожидающих снизилось с 1 до 0. Два читателя в отдельном опыте дали два ребра и один ожидающий PID.`,
    cycle:`Сначала A ждал B. ${cycle?'Наблюдатель подтвердил оба направления цикла.':'До снятия цикла наблюдатель успел увидеть только первое ребро. Второе направление следует из конфликта встречных UPDATE и ответа сервера.'} PostgreSQL прервал транзакцию PID ${victims[0].pid} с 40P01. Обе транзакции откачены. Одиночное ожидание до лимита дало 55P03. В порядке 11, 12 после фиксации A обе команды B прошли, остатки 2 и 5.`,
    response:'После COMMIT A кассир B списал 2 из 4, осталось 2. После ROLLBACK A он списал 2 из 5, осталось 3. Остатки совпали с журналом. Оба сеанса вышли из транзакций. После ошибки откати транзакцию и повтори её целиком после проверки уже проведённых списаний. При повторении сравни время, PID, SQLSTATE и длительность с графом без текста команд. Согласуй с владельцем фиксацию проверенных изменений или откат.'
  }
  return {
    summary:`Проведено ${trials.length} опытов. Ожидание B заняло от ${lowerMs} до ${upperMs} мс при непрерывной блокировке. Фиксация и откат A оставили 2 и 3 единицы соответственно. Сервер различил 40P01 и 55P03.`,
    hypothesis,connections,trials,responses,cycle,outcomes,metrics,stages,
    mistake:`Стрелка ${reversed.join(' → ')} ошибочна. B ждал XID, а A уже закончил команду и удерживал блокировку. Выбор самой долгой команды не показывает владельца ресурса.`
  }
}
