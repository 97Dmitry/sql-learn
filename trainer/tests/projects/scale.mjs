// Только для нового одноразового сервера из projects-postgres.mjs.
// Имена объектов и весь SQL заданы тестом. Сеансы не читают файлы ученика.
import assert from 'node:assert/strict'

const sizes = [2000,200000,2000000]
const chunk = 100000
const ddl = `(event_id bigint PRIMARY KEY, account_id integer NOT NULL,
  occurred_at timestamptz NOT NULL, state text NOT NULL, channel text NOT NULL,
  amount numeric(10,2) NOT NULL, note text)`
const variants = ['events_large','events_fast']
const indexName = 'events_fast_by_account'
const policy = {primary:'Последние 20 событий счёта 17', minReadGain:0.20, maxWriteGrowth:0.50,
  maxIndexBytes:128*1024*1024}

async function one(client,query) {
  const rows = await client.run(query)
  assert.equal(rows.length,1,query)
  return rows[0]
}
const json = async (client,query) => JSON.parse(await one(client,query))
const columns = 'event_id,account_id,occurred_at,state,channel,amount,note'
const minute = 60000
const epoch = Date.UTC(2024,0,1)
const cents = n => (n/100).toFixed(2)

// В каждой тысяче каждый счёт представлен один раз. В каждой сотне
// единственный сбой. Сдвиг распределяет их между счетами. Дополнительные
// сбои счёта 5 во второй сотне тысяч нужны для сечения из главы 08.07.
function insert(table,start,end) {
  return `INSERT INTO sandbox.${table} (${columns})
    SELECT i, (i-1)%1000+1, timestamptz '2024-01-01 00:00+00'+(i-1)*interval '1 minute',
      CASE WHEN r=0 THEN 'failed' WHEN r<20 THEN 'pending' ELSE 'ok' END,
      CASE WHEN r<20 THEN 'app' ELSE 'web' END,
      ((i-1)%997+1)*0.01, CASE WHEN i%10<>0 THEN 'заказ '||i END
    FROM (
      SELECT i, (i-1+100-CASE WHEN k>=100 AND k%20=0 THEN 4 ELSE k%100 END)%100 AS r
      FROM (SELECT i, (i-1)/1000 AS k FROM generate_series(${start},${end}) AS seq(i)) g
    ) numbered ORDER BY i;`
}

function stateOf(id) {
  const row = id-1
  const k = Math.floor(row/1000)
  const failure = k>=100 && k%20===0 ? 4 : k%100
  const rank = (row%100-failure+100)%100
  return rank===0 ? 'failed' : rank<20 ? 'pending' : 'ok'
}
const amountOf = id => (id-1)%997+1
function accountRows(n) {
  const result = []
  for (let id=17; id<=n; id+=1000) {
    const time = new Date(epoch+(id-1)*minute).toISOString().replace('T',' ').replace('.000Z','+00')
    result.push([id,time,stateOf(id),cents(amountOf(id))].join('|'))
  }
  return result.reverse()
}
function januaryRows(n) {
  const sums = {failed:0,ok:0,pending:0}
  for (let i=1;i<=Math.min(n,31*1440);i++) sums[stateOf(i)] += amountOf(i)
  return Object.entries(sums).map(([state,value])=>state+'|'+cents(value))
}
const account = (t,limit=true) => `SELECT event_id, occurred_at, state, amount FROM sandbox.${t}
  WHERE account_id=17 ORDER BY occurred_at DESC,event_id DESC${limit?' LIMIT 20':''}`
const january = t => `SELECT state,sum(amount) FROM sandbox.${t}
  WHERE occurred_at>='2024-01-01 00:00+00' AND occurred_at<'2024-02-01 00:00+00'
  GROUP BY state ORDER BY state COLLATE "C"`

function difference(left,right) {
  const counts = new Map()
  for (const row of left) counts.set(row,(counts.get(row) ?? 0)+1)
  for (const row of right) counts.set(row,(counts.get(row) ?? 0)-1)
  return [...counts.values()].reduce((s,c)=>s+Math.abs(c),0)
}
function verify(actual,expected) {
  assert.equal(difference(actual,expected),0)
  assert.deepEqual(actual,expected)
}

async function copyTrial(a) {
  const copy = rows => `COPY sandbox.scale_csv FROM STDIN WITH (FORMAT CSV, HEADER MATCH);
id,note
${rows}
\\.`
  await a.run('BEGIN; CREATE TABLE sandbox.scale_csv(id int PRIMARY KEY,note text);')
  await a.run(copy('1,""\n2,\n3,заказ'))
  assert.deepEqual(await a.run(`SELECT id,note IS NULL,length(note) FROM sandbox.scale_csv ORDER BY id;`),
    ['1|f|0','2|t|','3|f|5'])
  const errors = []
  for (const [body,expected] of [['4,новый\nнет,текст','22P02'],['4,новый\n1,повтор','23505']]) {
    await a.run('SAVEPOINT checked_copy;')
    const state = await a.error(copy(body))
    assert.equal(state,expected)
    errors.push(state)
    await a.run('ROLLBACK TO checked_copy; RELEASE checked_copy;')
    assert.equal(await one(a,'SELECT count(*) FROM sandbox.scale_csv;'),'3')
  }
  await a.run('ROLLBACK;')
  return {errors,check:'Заголовок совпал. Поле в пустых кавычках дало пустую строку, пропуск дал NULL. Нечисловой номер отклонён при вводе, повтор номера нарушил первичный ключ. Ни одна часть ошибочной порции не сохранилась.'}
}

async function space(a,table) {
  const id = `'sandbox.${table}'::regclass`
  const result = await json(a,`SELECT json_build_object('heap',pg_relation_size(${id}),
    'total',pg_total_relation_size(${id}),'indexes',pg_indexes_size(${id}),
    'files', (SELECT json_object_agg(c.relname,pg_total_relation_size(c.oid))
      FROM pg_index i JOIN pg_class c ON c.oid=i.indexrelid WHERE i.indrelid=${id}));`)
  assert.equal(result.indexes,Object.values(result.files).reduce((s,v)=>s+v,0))
  assert.ok(result.total >= result.heap+result.indexes)
  return result
}

async function validate(a,table,n) {
  const stats = await json(a,`SELECT row_to_json(s) FROM (
    SELECT count(*) AS rows, min(event_id) AS lo,max(event_id) AS hi,
      count(*) FILTER(WHERE note IS NULL) AS missing,
      count(DISTINCT amount) AS amounts, min(amount) AS min_amount,max(amount) AS max_amount,
      bool_and(occurred_at=timestamptz '2024-01-01 00:00+00'+(event_id-1)*interval '1 minute'
        AND channel=CASE state WHEN 'ok' THEN 'web' ELSE 'app' END
        AND (note IS NULL OR note='заказ '||event_id)) AS valid,
      count(*) FILTER(WHERE account_id=9 AND occurred_at>='2024-02-01' AND occurred_at<'2024-03-01') AS feb9,
      count(*) FILTER(WHERE account_id=4 AND occurred_at>='2024-03-01' AND occurred_at<'2024-04-01') AS mar4,
      count(*) FILTER(WHERE state='failed' AND occurred_at>='2024-02-01' AND occurred_at<'2024-03-01') AS feb_failed
    FROM sandbox.${table}) s;`)
  assert.deepEqual([stats.rows,stats.lo,stats.hi,stats.missing,stats.amounts,stats.valid],[n,1,n,n/10,997,true])
  assert.ok(stats.min_amount>=0.01 && stats.max_amount<=10000)
  const counts = `count(*) FILTER(WHERE state='ok'), count(*) FILTER(WHERE state='pending'),
    count(*) FILTER(WHERE state='failed')`
  const halves = await a.run(`SELECT ${counts} FROM sandbox.${table} GROUP BY event_id>${n/2};`)
  assert.deepEqual(halves,Array(2).fill([n*40/100,n*19/200,n/200].join('|')))
  const accounts = await a.run(`SELECT account_id,${counts} FROM sandbox.${table} GROUP BY account_id ORDER BY account_id;`)
  assert.equal(accounts.length,1000)
  for (let i=1;i<=1000;i++) {
    const freq = {ok:0,pending:0,failed:0}
    for (let id=i;id<=n;id+=1000) freq[stateOf(id)]++
    assert.equal(accounts[i-1],[i,...Object.values(freq)].join('|'))
    if (n>=200000 && (i===4 || i===5)) assert.ok(freq.failed >= (i===4 ? 2 : 6))
  }
  if (n>=200000) assert.ok(stats.feb9>20 && stats.mar4>=2 && stats.feb_failed>50)
  verify(await a.run(account(table)+';'),accountRows(n).slice(0,20))
  verify(await a.run(january(table)+';'),januaryRows(n))
  return {stats,halves,accounts:accounts.length,account17:accounts[16],account5:accounts[4]}
}

async function generate(a,n,tables) {
  const [base,copy] = tables
  const series = []
  for (const t of tables) {
    await a.run(`CREATE TABLE sandbox.${t} ${ddl};`)
    const start = await one(a,'SELECT pg_current_wal_insert_lsn();')
    assert.match(start,/^[A-F0-9]+\/[A-F0-9]+$/)
    for (let i=1;i<=n;i+=chunk) await a.run(insert(t,i,Math.min(n,i+chunk-1)))
    const wal = Number(await one(a,`SELECT pg_wal_lsn_diff(pg_current_wal_insert_lsn(),'${start}');`))
    assert.ok(wal>0)
    await a.run(`ANALYZE sandbox.${t};`)
    series.push({table:t,wal,bytes:await space(a,t)})
  }
  // PRIMARY KEY гарантирует единственность номера. Сверяем в обе стороны
  // все семь полей, включая неизвестное примечание.
  const mismatches = await one(a,`SELECT count(*) FROM sandbox.${base} x FULL JOIN sandbox.${copy} y USING(event_id)
    WHERE x.event_id IS NULL OR y.event_id IS NULL OR
      ROW(x.account_id,x.occurred_at,x.state,x.channel,x.amount,x.note) IS DISTINCT FROM
      ROW(y.account_id,y.occurred_at,y.state,y.channel,y.amount,y.note);`)
  assert.equal(mismatches,'0')
  return {rows:n,batch:Math.min(chunk,n),series,mismatches:0,checks:await validate(a,base,n)}
}

async function versionTrial(a) {
  await a.run(`CREATE TABLE sandbox.hot_probe (LIKE sandbox.events INCLUDING ALL) WITH (fillfactor=75);
    INSERT INTO sandbox.hot_probe SELECT * FROM sandbox.events WHERE event_id=17;`)
  const status = () => json(a,`SELECT row_to_json(s) FROM (
    SELECT p.event_id,p.ctid::text AS address,octet_length(p.note) AS original_bytes,
      pg_column_size(p.note) AS stored_bytes,x.n_tup_upd AS updates,x.n_tup_hot_upd AS hot
    FROM sandbox.hot_probe p CROSS JOIN pg_stat_xact_user_tables x
    WHERE x.relid='sandbox.hot_probe'::regclass) s;`)
  const before = await status()
  await a.run("UPDATE sandbox.hot_probe SET note=repeat(note,500);")
  const text = await status()
  await a.run("UPDATE sandbox.hot_probe SET event_id=18;")
  const key = await status()
  assert.equal(new Set([before.address,text.address,key.address]).size,3)
  assert.ok(text.original_bytes>before.original_bytes)
  assert.deepEqual([text.updates,text.hot,key.updates,key.hot],[1,1,2,1])
  return {before,text,key,reason:'Изменение примечания не затронуло индекс, на странице было место для новой версии. При смене ключа потребовалась новая запись индекса.'}
}

async function smallIndexes(a) {
  await a.run(`CREATE TABLE sandbox.shuffled (LIKE sandbox.events INCLUDING ALL);
    INSERT INTO sandbox.shuffled SELECT * FROM sandbox.events ORDER BY md5(event_id::text),event_id;
    ANALYZE sandbox.shuffled;`)
  const stats = await a.run(`SELECT tablename,round(correlation::numeric,3) FROM pg_stats
    WHERE schemaname='sandbox' AND tablename IN ('events','shuffled') AND attname='occurred_at'
    ORDER BY tablename;`)
  assert.equal(stats.length,2)
  assert.equal(Number(stats[0].split('|')[1]),1)
  assert.ok(Math.abs(Number(stats[1].split('|')[1]))<0.2)
  verify(await a.run(account('shuffled')+';'),accountRows(2000))
  await a.run(`CREATE INDEX scale_brin ON sandbox.events USING brin(occurred_at) WITH(pages_per_range=2);
    CREATE INDEX scale_gin ON sandbox.events USING gin ((ARRAY[state,channel]));
    CREATE INDEX scale_gist ON sandbox.events USING gist
      (int8range(event_id,event_id+1,'[)'));`)
  const probes = [
    ["occurred_at>='2024-01-01' AND occurred_at<'2024-01-01 01:00+00'",'60'],
    ["ARRAY[state,channel] @> ARRAY['failed']",'20'],
    ["int8range(event_id,event_id+1,'[)') && int8range(100,105,'[)')",'5'],
  ]
  for (const [condition,n] of probes) {
    assert.equal(await one(a,`SELECT count(*) FROM sandbox.events WHERE ${condition};`),n)
    assert.equal(await one(a,`SELECT count(*) FROM sandbox.shuffled WHERE ${condition};`),n)
  }
  return {correlation:stats,methods:'BRIN хранит сводки по диапазонам страниц и помогает при высокой корреляции со временем. Для вхождения метки в массив подходит GIN, для пересечения диапазонов можно использовать GiST. Выбор плана зависит от стоимости чтения.'}
}

async function service(a,b,observer) {
  await a.run(`BEGIN;
    CREATE TABLE sandbox.service_events (LIKE sandbox.events INCLUDING ALL);
    INSERT INTO sandbox.service_events SELECT * FROM sandbox.events WHERE event_id<=2000;
    CREATE TABLE sandbox.service_refs (event_id bigint REFERENCES sandbox.service_events ON DELETE CASCADE);
    INSERT INTO sandbox.service_refs SELECT event_id FROM sandbox.service_events WHERE event_id%100=0;
    ANALYZE sandbox.service_events;
    COMMIT;`)
  const counts = 'SELECT (SELECT count(*) FROM sandbox.service_events), (SELECT count(*) FROM sandbox.service_refs);'
  await b.run('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;')
  const before = await one(b,counts)
  assert.equal(before,'2000|20')
  const removed = await a.run(`WITH deleted AS (
    DELETE FROM sandbox.service_events WHERE event_id%10=0 RETURNING event_id
  ) SELECT event_id FROM deleted ORDER BY event_id;`)
  assert.deepEqual(removed,Array.from({length:200},(_,i)=>String(10*(i+1))))
  const held = await one(b,counts)
  const fresh = await one(observer,counts)
  assert.equal(held,before)
  assert.equal(fresh,'1800|0')
  await b.run('ROLLBACK;')
  assert.equal(await one(b,counts),fresh)
  const truncateCode = await a.error('TRUNCATE sandbox.service_events;')
  assert.equal(truncateCode,'0A000')
  await a.run('BEGIN; TRUNCATE sandbox.service_events,sandbox.service_refs;')
  assert.equal(await one(a,counts),'0|0')
  assert.equal(await one(observer,`SELECT count(*) FROM pg_locks WHERE pid=${a.pid} AND
    relation='sandbox.service_events'::regclass AND mode='AccessExclusiveLock' AND granted;`),'1')
  await a.run('ROLLBACK;')
  assert.equal(await one(observer,counts),fresh)
  const limits = await json(a,`SELECT json_build_object(
    'rows',reltuples,'base',current_setting('autovacuum_vacuum_threshold')::int,
    'scale',current_setting('autovacuum_vacuum_scale_factor')::numeric,
    'max',current_setting('autovacuum_vacuum_max_threshold')::int,
    'pause',current_setting('autovacuum_naptime'),'xidAge',age(relfrozenxid),
    'maxAge',current_setting('autovacuum_freeze_max_age')::int)
    FROM pg_class WHERE oid='sandbox.service_events'::regclass;`)
  const threshold = limits.base+Math.max(0,limits.rows)*limits.scale
  limits.threshold = limits.max<0 ? threshold : Math.min(threshold,limits.max)
  limits.secondsAt100XidsPerSecond = Math.max(0,limits.maxAge-limits.xidAge)/100
  const size = async () => (await space(a,'service_events')).heap
  const files = [await size()]
  await a.run('VACUUM (ANALYZE) sandbox.service_events;')
  files.push(await size())
  await a.run(`INSERT INTO sandbox.service_events
    SELECT * FROM sandbox.events WHERE event_id<=2000 AND event_id%10=0;`)
  files.push(await size())
  assert.equal(await one(a,counts),'2000|0')
  return {before,held,fresh,removed:removed.length,truncateCode,limits,heapBytes:files,
    conclusion:'Старый снимок сохранил видимость удалённых строк. Полная очистка требует блокировки AccessExclusiveLock и учёта внешних ключей. После завершения старого снимка и очистки повторная загрузка позволяет оценить использование места. Размер файла сам по себе не показывает число свободных страниц. Интервал запуска фоновой очистки не гарантирует срок её завершения. Оценка по XID предполагает расход одного номера на транзакцию.'}
}

async function partitions(a,plan) {
  await a.run(`CREATE TABLE sandbox.by_month (LIKE sandbox.events) PARTITION BY RANGE(occurred_at);
    CREATE TABLE sandbox.scale_jan PARTITION OF sandbox.by_month FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');
    CREATE TABLE sandbox.scale_feb PARTITION OF sandbox.by_month FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');`)
  assert.equal(await a.error('ALTER TABLE sandbox.by_month ADD PRIMARY KEY(event_id);'),'0A000')
  await a.run(`ALTER TABLE sandbox.by_month ADD PRIMARY KEY(event_id,occurred_at);
    INSERT INTO sandbox.by_month SELECT * FROM sandbox.events WHERE event_id BETWEEN 44141 AND 45140;
    ANALYZE sandbox.by_month;`)
  const edge = await a.run(`SELECT event_id,relname FROM sandbox.by_month t JOIN pg_class c ON t.tableoid=c.oid
    WHERE event_id IN (44640,44641) ORDER BY event_id;`)
  assert.deepEqual(edge,['44640|scale_jan','44641|scale_feb'])
  const scans = {}
  for (const [from,name] of [['2024-02-01','month'],['2024-01-31 23:59+00','boundary']]) {
    const sql = `SELECT event_id FROM sandbox.by_month WHERE occurred_at>='${from}'
      AND occurred_at<'2024-02-01 00:01+00' ORDER BY event_id`
    const tree = await plan(name,sql)
    const tables = nodes(tree).map(n=>n['Relation Name']).filter(Boolean).sort()
    assert.deepEqual(tables,name==='month'?['scale_feb']:['scale_feb','scale_jan'])
    scans[name] = {tables,ids:await a.run(sql+';')}
    assert.deepEqual(scans[name].ids,name==='month'?['44641']:['44640','44641'])
  }
  const bytes = await one(a,`SELECT sum(pg_indexes_size(relid)) FROM pg_partition_tree('sandbox.by_month') WHERE isleaf;`)
  assert.ok(Number(bytes)>0)
  await a.run(`BEGIN; UPDATE sandbox.by_month SET event_id=44640 WHERE event_id=44641;`)
  assert.equal(await one(a,'SELECT count(*) FROM sandbox.by_month WHERE event_id=44640;'),'2')
  await a.run('ROLLBACK; BEGIN; ALTER TABLE sandbox.by_month DETACH PARTITION sandbox.scale_jan;')
  assert.equal(await one(a,'SELECT (SELECT count(*) FROM sandbox.by_month),(SELECT count(*) FROM sandbox.scale_jan);'),'500|500')
  await a.run('ROLLBACK;')
  const archive = await one(a,'SELECT count(*),count(*) FILTER(WHERE event_id<=44152) FROM sandbox.by_month;')
  assert.equal(archive,'1000|12')
  const extensions = await a.run('SELECT name,installed_version FROM pg_available_extensions WHERE installed_version IS NOT NULL ORDER BY name;')
  return {edge,scans,leafIndexBytes:Number(bytes),archive,extensions,
    conclusion:'В месячном запросе сервер исключил январь. Составной ключ допускает одинаковые номера в разные даты, поэтому для общей уникальности нужен отдельный реестр. Перед отключением секции проверь внешние ключи, индексы и блокировки. Для удалённого архива отбор на стороне источника сократил бы передачу с 1000 до 12 строк. Для временного ряда учитывай порядок записи, для географических координат — систему координат и доступность пространственного расширения.'}
}

function nodes(tree) {
  return [tree,...(tree.Plans ?? []).flatMap(nodes)]
}

function range(sample) {
  assert.equal(sample.length,5)
  const sorted = [...sample].sort((a,b)=>a-b)
  return {ms:sample,median:sorted[2],min:sorted[0],max:sorted[4]}
}
function order(i) {
  return i%2 ? [1,0] : [0,1]
}

// Отдельный контроль. Наблюдатель ещё не видит порцию, хотя INSERT
// уже завершился. Эти вызовы не входят в пять пар измерений.
async function premature(a,observer) {
  await a.run('CREATE TABLE sandbox.scale_commit (LIKE sandbox.events INCLUDING ALL);')
  const insertOnly = await a.timed('BEGIN;\n'+insert('scale_commit',1,1000))
  assert.equal(insertOnly.code,'00000')
  const count = 'SELECT count(*) FROM sandbox.scale_commit;'
  assert.equal(await one(a,count),'1000')
  assert.equal(await one(observer,count),'0')
  const commit = await a.timed('COMMIT;')
  assert.equal(commit.code,'00000')
  assert.equal(await one(observer,count),'1000')
  return {insertMs:insertOnly.elapsed,commitMs:commit.elapsed,visibleBefore:0,visibleAfter:1000}
}

async function workload(a,b,n,plan) {
  const cases = {account:[account,accountRows(n).slice(0,20)],january:[january,januaryRows(n)]}
  const reads = {}
  const indexReads = async () => Number(await one(a,`SELECT idx_scan FROM pg_stat_user_indexes
    WHERE indexrelid='sandbox.${indexName}'::regclass;`))
  const initial = await indexReads()
  for (const [label,[query,expected]] of Object.entries(cases)) {
    const samples = [[],[]]
    for (const table of variants) verify(await a.run(query(table)+';'),expected)
    for (let pair=0;pair<5;pair++) {
      for (const j of order(pair)) {
        const sql = query(variants[j])
        const measurement = {}
        await plan(label+'-'+j,sql,measurement)
        // EXPLAIN ANALYZE получает план. Содержимое выборки проверяем
        // отдельно по собственному расчёту, без включения в замер.
        verify(await a.run(sql+';'),expected)
        samples[j].push(measurement)
      }
    }
    reads[label] = samples.map((rows,i)=>({table:variants[i],...range(rows.map(r=>r.time)),samples:rows}))
  }
  const final = await indexReads()
  const writes = [[],[]]
  const pairs = []
  for (let pair=0;pair<5;pair++) {
    const start = n+pair*1000+1
    const end = start+999
    for (const j of order(pair)) {
      const t = variants[j]
      const sql = insert(t,start,end)
      // Один вызов клиента от BEGIN до ответа на COMMIT. Аудит
      // состояния и последующая сверка идут уже за границей замера.
      const {code,elapsed} = await a.timed('BEGIN;\n'+sql+'\nCOMMIT;')
      assert.equal(code,'00000')
      assert.ok(elapsed>0)
      writes[j].push({first:start,last:end,time:Number(elapsed.toFixed(4))})
      assert.equal(await one(b,`SELECT count(*),min(event_id),max(event_id) FROM sandbox.${t}
        WHERE event_id BETWEEN ${start} AND ${end};`),`1000|${start}|${end}`)
    }
    const portion = t => `SELECT ${columns} FROM sandbox.${t}
      WHERE event_id BETWEEN ${start} AND ${end} ORDER BY event_id;`
    verify(await b.run(portion(variants[0])),await b.run(portion(variants[1])))
    pairs.push(order(pair).map(j=>variants[j]))
  }
  return {pairs,reads,indexReads:{initial,final},writes:writes.map((rows,i)=>({
    table:variants[i],...range(rows.map(r=>r.time)),portion:1000,samples:rows,
  }))}
}

function infrastructure() {
  const log = [[0,20],[25,60]]
  function recoverable(minutes) {
    let edge = 0
    for (const [start,end] of log) {
      if (start>edge) break
      edge = Math.max(edge,end)
    }
    return minutes<=edge
  }
  const points = {'10:15':recoverable(15),'10:30':recoverable(30)}
  assert.deepEqual(points,{'10:15':true,'10:30':false})
  const seconds = 20*1024/40
  assert.equal(seconds,512)
  return {
    recovery:{points,assessment:'Расчёт по условию. Между 10:20 и 10:25 отсутствует часть WAL. После восстановления физической копии дальнейшее воспроизведение остановится на разрыве. Для логического переноса нужны схема, типы, таблицы и данные, затем ограничения, индексы и права. Сверяем номера, значения, кратность и зависимости.'},
    upgrade:{seconds,assessment:'Расчёт по условию. 512 секунд нужны только на однократное копирование. Добавь время остановки записи, проверки, перестроения индексов и переключения клиентов. Для перехода 17 → 18 нужен перенос в совместимый кластер. При минорном обновлении той же основной версии формат данных сохраняется. Сверь расширения, правила сортировки, планы и подключение клиентов. До открытия записи можно вернуть прежний маршрут. После новых операций сначала перенеси и проверь их.'},
  }
}

export async function run({a,b,observer}) {
  assert.equal(await one(a,`SELECT current_user,current_setting('TimeZone'),count(*) FROM pg_class
    WHERE relnamespace='sandbox'::regnamespace;`),'sql_student|UTC|0')
  const settings = await json(a,`SELECT json_agg(row_to_json(s)) FROM (
    SELECT name,setting,unit,source,context,pending_restart FROM pg_settings
    WHERE name IN ('server_version','shared_buffers','work_mem','maintenance_work_mem','temp_buffers',
      'hash_mem_multiplier','effective_cache_size','autovacuum_work_mem','synchronous_commit','fsync',
      'max_parallel_workers_per_gather','statement_timeout','lock_timeout','checkpoint_timeout')
    ORDER BY name) s;`)
  const plans = new Map()
  async function plan(name,sql,measurement) {
    const raw = await a.run(`EXPLAIN (ANALYZE,BUFFERS,SUMMARY,FORMAT JSON) ${sql};`)
    const result = JSON.parse(raw.join('\n'))
    const report = result[0]
    const root = report.Plan
    assert.ok(root['Actual Loops']>0 && report['Execution Time']>=0)
    if (!plans.has(name)) plans.set(name,result)
    if (measurement) Object.assign(measurement,{
      time:report['Execution Time'],hits:root['Shared Hit Blocks'],reads:root['Shared Read Blocks'],
      tempRead:root['Temp Read Blocks'],tempWritten:root['Temp Written Blocks'],
      indexes:nodes(root).filter(n=>n['Index Name']).map(n=>({name:n['Index Name'],loops:n['Actual Loops']})),
      workers:nodes(root).reduce((s,n)=>s+(n['Workers Launched']??0),0),
      sortKiB:nodes(root).reduce((s,n)=>s+(n['Sort Space Type']==='Memory'?n['Sort Space Used']:0),0),
    })
    return root
  }

  const copy = await copyTrial(a)
  await a.run('BEGIN;')
  const small = await generate(a,sizes[0],['events','events_copy'])
  const hot = await versionTrial(a)
  const probes = await smallIndexes(a)
  await a.run('ROLLBACK;')
  assert.equal(await one(a,"SELECT to_regclass('sandbox.events') IS NULL;"),'t')

  const medium = await generate(a,sizes[1],['events','events_copy'])
  const correct = await a.run(account('events')+';')
  const unbounded = await a.run(account('events_copy',false)+';')
  verify(unbounded,accountRows(sizes[1]))
  const extra = difference(correct,unbounded)
  assert.equal(extra,180)
  const changed = [...correct]
  changed[0] = changed[1]
  assert.equal(difference(correct,changed),2)
  const inverted = [...correct].reverse()
  assert.equal(difference(correct,inverted),0)
  assert.notDeepEqual(correct,inverted)
  const differentPeriod = january('events_copy').replace('2024-02-01','2024-01-31')
  const wrongJanuary = difference(januaryRows(sizes[1]),await a.run(differentPeriod+';'))
  assert.ok(wrongJanuary>0)
  const partialWrite = await premature(a,observer)
  const serviceCheck = await service(a,b,observer)
  const sections = await partitions(a,plan)

  const n = sizes[2]
  const large = await generate(a,n,variants)
  const before = await space(a,variants[1])
  await a.run(`CREATE INDEX ${indexName} ON sandbox.events_fast(account_id,occurred_at DESC,event_id DESC);`)
  const after = await space(a,variants[1])
  const indexBytes = after.indexes-before.indexes
  assert.equal(indexBytes,after.files[indexName])
  assert.ok(indexBytes>0)
  const status = await one(a,`SELECT i.indisvalid,i.indisready,i.indislive,
    (SELECT count(*) FROM pg_depend d WHERE d.classid='pg_class'::regclass
      AND d.objid=i.indexrelid AND d.refobjid=i.indrelid)
    FROM pg_index i WHERE i.indexrelid='sandbox.${indexName}'::regclass;`)
  assert.match(status,/^t\|t\|t\|[1-9]\d*$/)
  const {pairs,reads,writes,indexReads} = await workload(a,b,n,plan)
  const final = n+5000
  const expected = accountRows(final)
  assert.ok(expected.length>20)
  const lastOffset = Math.floor((expected.length-1)/20)*20
  for (const t of variants) {
    assert.equal(await one(b,`SELECT count(*) FROM sandbox.${t};`),String(final))
    verify(await b.run(account(t)+';'),expected.slice(0,20))
    verify(await b.run(account(t)+` OFFSET ${lastOffset};`),expected.slice(lastOffset))
    verify(await b.run(january(t)+';'),januaryRows(final))
  }
  assert.equal(new Set(expected.map(row=>row.split('|')[3])).size,997)
  const endSizes = []
  for (const t of variants) endSizes.push(await space(a,t))
  const [base,indexed] = reads.account
  const gain = base.median>0 ? 1-indexed.median/base.median : null
  const growth = writes[1].median/writes[0].median-1
  const candidate = gain!==null && gain>=policy.minReadGain && growth<=policy.maxWriteGrowth &&
    indexBytes<=policy.maxIndexBytes && base.min>indexed.max
  const decision = candidate ?
    'Для поиска по счёту индекс прошёл выбранные пороги на этом стенде.' :
    'Для замены исходного варианта данных недостаточно или превышена цена изменений. Сохрани исходную схему.'
  // Проверка возврата на копии с уже зафиксированными новыми событиями.
  await a.run(`DROP INDEX sandbox.${indexName};`)
  assert.equal(await one(b,`SELECT count(*) FROM sandbox.events_fast;`),String(final))
  verify(await b.run(account(variants[1])+';'),expected.slice(0,20))
  assert.equal(Object.keys((await space(a,variants[1])).files).length,1)

  const workKiB = Number(settings.find(s=>s.name==='work_mem').setting)
  const hashFactor = Number(settings.find(s=>s.name==='hash_mem_multiplier').setting)
  const memory = {}
  for (const [label,[{Plan:root}]] of plans) {
    const all = nodes(root)
    const processes = 1+all.reduce((n,node)=>n+(node['Workers Launched']??0),0)
    const sorts = all.filter(s=>['Sort','Incremental Sort'].includes(s['Node Type'])).length
    const hashes = all.filter(s=>s['Node Type']==='Hash'||s.Strategy==='Hashed').length
    memory[label] = {processes,sorts,hashes,estimateKiB:workKiB*processes*(sorts+hashFactor*hashes)}
  }
  const primary = plans.get('account-1')
  const rest = [...plans.entries()].filter(([name])=>name!=='account-1')
  return {
    summary:`На двух копиях по ${n} строк проверены два чтения и запись пяти порций по 1000 строк. ${decision} При снятии ограничения найдены лишние строки — ${extra}.`,
    metrics:{read:reads,write:writes,indexes:{before,after,indexBytes,endSizes},results:{mismatches:0,lastOffset,final}},
    plan:primary,plans:rest.map(([,p])=>p),planNames:rest.map(([name])=>name),
    mistakes:{
      read:`При пропуске 31 января в контрольном запросе число расхождений в обе стороны составило ${wrongJanuary}. Для основных измерений совпадение периодов проверено по независимому расчёту.`,
      write:'Если завершать замер сразу после вставки, пропадает время фиксации. После пробной вставки сеанс A видел 1000 строк, наблюдатель видел их только после COMMIT.',
      indexes:`Полный размер индексов ${after.indexes} байт включает исходный ключ. Прирост составил ${indexBytes} байт.`,
      results:`Без ограничения получено ${unbounded.length} строк вместо 20. При подмене одной строки копией другой разница по кратности равна двум. Перестановка меняет порядок при равном составе.`,
    },
    stages:{
      generator:{copy,series:[small,medium,large],order:'По возрастанию номера. Для каждого размера две генерации, полная сверка семи полей, частот по каждому счёту и обеим половинам.'},
      storage:{hot,wal:'WAL измерен за интервалы загрузки. В прирост входят записи индексов и фоновых процессов. Перед сбросом изменённой страницы нужен сброс соответствующей записи WAL. После контрольной точки возможны полные образы страниц. При синхронной фиксации и включённом fsync сервер ожидает локальный сброс WAL. Временный стенд в памяти не даёт гарантий при потере узла.'},
      indexes:{probes,status,indexReads,bytes:indexBytes,results:{extra,wrongJanuary,final,lastOffset},
        note:'Счётчики статистики могут обновляться с задержкой. План показывает фактические проходы. Обычное построение индекса блокирует запись. После отказа проверяют действительность, готовность и зависимости индекса.'},
      workload:{pairs,policy,gain,growth,decision,settings,memory,partialWrite,
        medianMs:{account:reads.account.map(s=>s.median),january:reads.january.map(s=>s.median),writes:writes.map(s=>s.median)},
        assessment:'Оценка памяти предполагает одновременную работу всех сортировок и хешей в ведущем процессе и каждом рабочем процессе. Это расчёт по настройкам, фактическое потребление зависит от плана. Страницы должны попадать на диск после соответствующих записей WAL.',
        conditions:'Показаны серверные времена чтения и клиентские времена записи с подтверждением. В каждой паре порядок вариантов менялся. Общий кеш не очищался. Для оценки памяти учитывай одновременно работающие узлы и процессы, для хеширования также hash_mem_multiplier. Изменённые страницы могут записываться позднее фиксации.'},
      service:serviceCheck,partitions:sections,...infrastructure(),
    },
  }
}
