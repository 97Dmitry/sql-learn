import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'

const statuses = ['failed','ok']
const methods = ['repeat','group']
const contract = readFileSync(new URL('../../../scripts/check-lab-data.sql',import.meta.url),'utf8').replaceAll('\r\n','\n')
// Повторно проверь обе выборки перед изменением контрольной суммы.
assert.equal(createHash('sha256').update(contract).digest('hex'),
  'b0af8fdb9196647301d12d99a5d0b5d969146fd55403caac481a30499ed50593')
const [schemaCheck,contentCheck] = contract.split(';')
const unchanged = ['0|0']
const allColumns = 'event_id,account_id,occurred_at,state,channel,amount,note'
const compare = (left,right) => `WITH x AS (${left}), y AS (${right})
  SELECT (SELECT count(*) FROM (TABLE x EXCEPT ALL TABLE y) missing),
         (SELECT count(*) FROM (TABLE y EXCEPT ALL TABLE x) extra)`
const compareLoads = compare('SELECT '+allColumns+' FROM sandbox.events',
  'SELECT '+allColumns+' FROM sandbox.report_copy')

async function load(a,n) {
  assert.deepEqual(await a.run("SELECT to_regclass('sandbox.events') IS NULL"),['t'])
  await a.run(`BEGIN;
    CREATE TABLE sandbox.events(
      event_id bigint PRIMARY KEY,account_id integer NOT NULL,occurred_at timestamptz NOT NULL,
      state text NOT NULL,channel text NOT NULL,amount numeric(10,2) NOT NULL,note text)`)
  const schema = await a.run(schemaCheck)
  assert.deepEqual(schema,['t|t|t|t|t'])
  // Тот же цикл из 25 сдвигов, что в scripts/labs/events.py.
  await a.run(`INSERT INTO sandbox.events(${allColumns})
    WITH numbered AS (
      SELECT i+1 AS id,i%1000 AS account,(i/1000)%25 AS batch
      FROM generate_series(0,${n-1}) AS s(i)
    ), classified AS (
      SELECT *, (account+100-CASE WHEN batch=24 THEN 41 ELSE batch END)%100 AS p FROM numbered
    )
    SELECT id,account+1,timestamptz '2024-01-01 00:00+00'+(id-1)*interval '1 minute',
      CASE WHEN p=0 THEN 'failed' WHEN p<20 THEN 'pending' ELSE 'ok' END,
      CASE WHEN p<20 THEN 'app' ELSE 'web' END,(id%1000000+1)/100.0,
      CASE WHEN id%10<>0 THEN 'заказ '||id END FROM classified ORDER BY id`)
  const content = await a.run(contentCheck)
  assert.deepEqual(content,[n===2000?'2000|t|t|t|t|t|t|t|0|0|0|2|0|0||f':
    '200000|t|t|t|t|t|t|t|42|45|8|200|8|417|t|t'])
  await a.run('ANALYZE sandbox.events')
  const [stamp] = await a.run(`SELECT clock_timestamp(),pg_relation_size('sandbox.events'),
    pg_indexes_size('sandbox.events'),pg_total_relation_size('sandbox.events')`)
  return {n,schema,content,stamp}
}

async function prepare(a) {
  const pilot = await load(a,2000)
  await a.run(`CREATE TABLE sandbox.report_copy AS TABLE sandbox.events;
    SAVEPOINT original;
    UPDATE sandbox.report_copy SET amount=0.05-amount WHERE event_id IN (1,2)`)
  const detected = await a.run(compareLoads)
  assert.deepEqual(detected,['2|2'])
  await a.run('ROLLBACK TO original')
  assert.deepEqual(await a.run(compareLoads),unchanged)
  await a.run('ROLLBACK')
  assert.deepEqual(await a.run("SELECT to_regclass('sandbox.report_copy') IS NULL"),['t'])
  const first = await load(a,200000)
  await a.run('ALTER TABLE sandbox.events RENAME TO report_copy; ALTER INDEX sandbox.events_pkey RENAME TO copy_pkey; COMMIT')
  const second = await load(a,200000)
  const difference = await a.run(compareLoads)
  assert.deepEqual(difference,unchanged)
  await a.run('COMMIT')
  await a.run('CREATE INDEX by_account ON sandbox.events(account_id,state) INCLUDE(amount)')
  await a.run('VACUUM (ANALYZE) sandbox.events')
  const stats = await a.run(`SELECT last_analyze,n_mod_since_analyze,pg_relation_size('sandbox.by_account')
    FROM pg_stat_user_tables WHERE relid='sandbox.events'::regclass`)
  const frequencies = await a.run(`SELECT val,round(freq::numeric,5) FROM pg_stats,
      LATERAL unnest(most_common_vals::text::text[],most_common_freqs) AS pairs(val,freq)
      WHERE schemaname='sandbox' AND tablename='events' AND attname='state' ORDER BY val`)
  assert.equal(frequencies.length,3)
  const actual = await a.run('SELECT state,count(*) FROM sandbox.events GROUP BY 1 ORDER BY 1')
  assert.deepEqual(actual,['failed|2000','ok|160000','pending|38000'])
  return {pilot,detected,first,second,difference,stats,frequencies,actual,
    generator:'Счета 1–1000 по кругу, сдвиги 0–23 и 41. Первая минута 2024-01-01 00:00 UTC. Каждый десятый заказ без примечания.'}
}

function nodes(root) {
  return [root,...(root.Plans ?? []).flatMap(nodes)]
}
function deviation(node) {
  const loops = node['Actual Loops']
  if (!loops) return null
  const estimate = node['Plan Rows']
  const actual = node['Actual Rows']
  return {estimate,actual,loops,total:actual*loops,error:(actual-estimate)*loops}
}
function blocks(node) {
  return {read:node['Shared Read Blocks'],hit:node['Shared Hit Blocks'],
    tempRead:node['Temp Read Blocks'],tempWritten:node['Temp Written Blocks']}
}
function measurement([{Plan:root,...plan}]) {
  const m = {ms:plan['Execution Time'],planning:plan['Planning Time'],
    ...blocks(root), rows:root['Actual Rows']*root['Actual Loops']}
  for (const value of Object.values(m)) assert(Number.isFinite(value) && value>=0)
  return m
}
const measured = 'ANALYZE, BUFFERS, TIMING OFF, SETTINGS'
const detailed = 'ANALYZE, BUFFERS, TIMING ON, SETTINGS'
const estimated = 'COSTS, SETTINGS'
function planner(a,plans) {
  return async (label,sql,options=measured) => {
    assert(!Object.hasOwn(plans,label))
    const result = await a.run(`EXPLAIN (${options}, FORMAT JSON) ${sql}`)
    const plan = JSON.parse(result.join('\n'))
    const root = plan[0].Plan
    assert(root['Total Cost']>=root['Startup Cost'])
    if (options.includes('ANALYZE')) measurement(plan)
    else assert(!Object.hasOwn(root,'Actual Rows') && !Object.hasOwn(plan[0],'Execution Time'))
    plans[label] = plan
    return nodes(root)
  }
}

function report(method,state,source='sandbox.events',accounts=1000,filter='true') {
  const sub = method==='repeat'
    ? `LATERAL (SELECT count(*) AS n,sum(amount) AS total FROM ${source}
        WHERE account_id=a.id AND state=${state} AND (${filter})) r ON true`
    : `(SELECT account_id,count(*) AS n,sum(amount) AS total FROM ${source}
        WHERE state=${state} AND (${filter}) GROUP BY account_id) r ON r.account_id=a.id`
  return `SELECT a.id,coalesce(r.n,0) AS n,coalesce(r.total,0) AS total
    FROM generate_series(1,${accounts}) a(id) LEFT JOIN ${sub}
    ORDER BY total DESC,a.id`
}
const manual = `(VALUES (1,'failed',3.00),(1,'failed',3.00),(1,'ok',4.00),(2,'ok',2.00))
  s(account_id,state,amount)`

async function equivalence(a,explain) {
  const variants = {}
  for (const status of statuses) {
    const versions = methods.map(method => report(method,`'${status}'`))
    const output = await a.run(versions[0])
    assert.equal(output.length,1000)
    assert.deepEqual(await a.run(versions[1]),output)
    const difference = await a.run(compare(...versions))
    assert.deepEqual(difference,unchanged)
    const seen = new Set()
    let last = Infinity, prior = 0, events = 0, empty = 0
    for (const row of output) {
      const [id,n,value] = row.split('|').map(Number)
      assert(id>=1 && id<=1000 && !seen.has(id))
      seen.add(id)
      assert(value<last || value===last && id>prior)
      assert.equal(n===0,value===0)
      if (!n) empty++
      prior=id
      last=value
      events+=n
    }
    assert.equal(events,status==='failed'?2000:160000)
    assert.equal(empty,status==='failed'?750:0)
    const missingZeros = await a.run(compare(versions[0],`SELECT * FROM (${versions[1]}) g WHERE n>0`))
    assert.deepEqual(missingZeros,[empty+'|0'])
    const sample = status==='failed'?['1|2|6.00','2|0|0']:['1|1|4.00','2|1|2.00']
    for (const method of methods) assert.deepEqual(await a.run(report(method,`'${status}'`,manual,2)),sample)
    const source = 'SELECT event_id,account_id,state,amount,note FROM sandbox.events WHERE '
    const yes = `state='${status}'`
    const left = source+yes+' OR note IS NULL'
    const right = source+yes+' UNION ALL '+source+'note IS NULL'
    const corrected = right+' AND ('+yes+') IS NOT TRUE'
    const overlap = Number((await a.run(`SELECT count(*) FROM sandbox.events WHERE ${yes} AND note IS NULL`))[0])
    assert(overlap>0)
    assert.deepEqual(await a.run(compare(left,right)),['0|'+overlap])
    assert.deepEqual(await a.run(compare(left,corrected)),unchanged)
    variants[status] = {versions,output,difference,events,empty,missingZeros,sample,overlap}
  }
  const charges = [
    `SELECT o.order_id,o.currency_code,coalesce((SELECT sum(fee_amount) FROM academy.payments p
       WHERE p.order_id=o.order_id),0) AS fees FROM academy.orders o WHERE o.user_id=2 ORDER BY 1`,
    `SELECT o.order_id,o.currency_code,coalesce(r.fees,0) AS fees FROM academy.orders o
       LEFT JOIN (SELECT order_id,sum(fee_amount) AS fees FROM academy.payments GROUP BY order_id) r
       USING(order_id) WHERE o.user_id=2 ORDER BY 1`
  ]
  const fees = await a.run(charges[0])
  assert.deepEqual(fees,['2|USD|0.00','8|USD|4.40','17|USD|0','21|USD|0','29|EUR|8.00'])
  assert.deepEqual(await a.run(compare(...charges)),unchanged)
  const attempts = await a.run(`SELECT o.order_id,count(p.payment_id) FROM academy.orders o
     LEFT JOIN academy.payments p USING(order_id) WHERE o.user_id=2 GROUP BY 1 ORDER BY 1`)
  assert(attempts.some(r => r.endsWith('|0')) && attempts.some(r => Number(r.split('|')[1])>1))
  for (const [i,sql] of charges.entries()) {
    await explain('feesOne'+i,sql)
    await explain('feesAll'+i,sql.replace('WHERE o.user_id=2',''))
  }
  await explain('unknownStatus',report('group','$1::text'),'GENERIC_PLAN')
  await explain('literalStatus',variants.failed.versions[1],estimated)
  return {...variants,fees,attempts}
}

async function path(a,explain) {
  const twice = `WITH selected AS MATERIALIZED (
      SELECT account_id,amount FROM sandbox.events WHERE state='failed')
    SELECT (SELECT count(*) FROM selected),(SELECT sum(amount) FROM selected)`
  const reuse = await explain('twice',twice)
  const cte = reuse.find(n => n['Subplan Name']==='CTE selected')
  const readers = reuse.filter(n => n['Node Type']==='CTE Scan')
  assert.equal(cte['Actual Loops'],1)
  assert.equal(readers.length,2)
  assert.deepEqual(readers.map(n => n['Actual Rows']),[2000,2000])
  const numbered = `SELECT row_number() OVER (ORDER BY total DESC,id) AS pos,* FROM (
    ${report('group',"'failed'")}) result ORDER BY pos`
  const window = (await explain('numbered',numbered)).find(n => n['Node Type']==='WindowAgg')
  assert.equal(window['Actual Rows'],1000)
  const distinct = 'SELECT DISTINCT account_id FROM sandbox.events ORDER BY 1'
  const recursive = `WITH RECURSIVE accounts(id) AS (
    VALUES (1) UNION ALL SELECT id+1 FROM accounts WHERE id<1000)
    SELECT id FROM accounts ORDER BY 1`
  assert.deepEqual(await a.run(compare(distinct,recursive)),unchanged)
  const names = (await explain('distinct',distinct)).map(n=>n['Node Type'])
  const deduplication = names.find(name => ['Unique','Aggregate','Group'].includes(name))
  assert(deduplication)
  const recursion = await explain('recursive',recursive)
  assert(recursion.some(n=>n['Node Type']==='Recursive Union'))
  const work = recursion.find(n=>n['Node Type']==='WorkTable Scan')
  assert.equal(work['Actual Loops'],1000)
  const limit = await explain('stopped','SELECT event_id FROM sandbox.events ORDER BY event_id LIMIT 5')
  assert.equal(limit[1]['Actual Rows'],5)
  assert(limit[1]['Plan Rows']>1000)
  const skipped = await explain('skipped',`SELECT CASE WHEN x=0 THEN
    (SELECT count(*) FROM sandbox.events) ELSE 1 END FROM generate_series(1,2) AS x`)
  assert(skipped.some(n=>n['Actual Loops']===0 && deviation(n)===null))
  return {twice:await a.run(twice),computed:cte['Actual Loops'],readers:readers.length,
    window:window['Node Type'],deduplication,recursivePasses:work['Actual Loops'],
    limit:'LIMIT запросил лишь пять строк. Оценку полного прохода здесь проверять нельзя.',
    skipped:'Подзапрос пропущен во всех ветвях CASE. Нет наблюдения для оценки отклонения.'}
}

async function lookup(a,explain) {
  const source = 'sandbox.report_copy'
  const february = "occurred_at >= '2024-02-01 00:00+00' AND occurred_at < '2024-03-01 00:00+00'"
  const select = `SELECT event_id,amount FROM ${source} WHERE state='failed' AND ${february}`
  const scan = async (label,sql=select,options) => {
    const tree = await explain(label,sql,options)
    const n = tree.find(n=>n['Index Name']) ?? tree.find(n=>n['Relation Name']==='report_copy')
    return {method:n['Node Type'],index:n['Index Name'],condition:n['Index Cond'],filter:n.Filter,
      fetches:n['Heap Fetches'],read:blocks(tree[0]),rows:tree[0]['Actual Rows'],searches:n['Index Searches']}
  }
  await a.run('VACUUM (ANALYZE) sandbox.report_copy')
  const order = {}
  for (const [label,keys] of [['timeFirst','occurred_at,state'],['stateFirst','state,occurred_at']]) {
    const index = label==='timeFirst'?'by_time':'by_state'
    await a.run(`CREATE INDEX ${index} ON ${source}(${keys}) INCLUDE(event_id,amount)`)
    order[label]=await scan(label)
    assert.equal(order[label].rows,417)
    await a.run('DROP INDEX sandbox.'+index)
  }
  await a.run(`CREATE INDEX rare_in_month ON ${source}(occurred_at) INCLUDE(event_id,amount) WHERE state='failed'`)
  const partial = {literal:await scan('partial'),other:await scan('other',select.replace("'failed'","'ok'")),
    parameter:await scan('parameter',select.replace("'failed'",'$1::text'),'GENERIC_PLAN')}
  assert.equal(partial.literal.index,'rare_in_month')
  assert.notEqual(partial.parameter.index,'rare_in_month')
  assert.notEqual(partial.other.index,'rare_in_month')
  await a.run(`UPDATE ${source} SET amount=amount WHERE state='failed' AND ${february}`)
  partial.dirty = await scan('dirty')
  await a.run('VACUUM (ANALYZE) sandbox.report_copy')
  partial.clean = await scan('clean')
  assert(partial.dirty.fetches>partial.clean.fetches)
  await a.run(`CREATE INDEX by_day ON ${source} (((occurred_at AT TIME ZONE 'UTC')::date))`)
  await a.run('ANALYZE sandbox.report_copy')
  const day = `SELECT event_id FROM ${source} WHERE (occurred_at AT TIME ZONE 'UTC')::date=date '2024-02-29'`
  const range = `SELECT event_id FROM ${source} WHERE occurred_at>='2024-02-29 00:00+00' AND occurred_at<'2024-03-01 00:00+00'`
  assert.deepEqual(await a.run(compare(day,range)),unchanged)
  const date = await scan('dayUTC',day)
  assert.equal(date.rows,1440)
  assert.equal(date.index,'by_day')

  const note = "to_tsvector('simple',coalesce(note,''))"
  const channel = "to_tsvector('simple',coalesce(channel,''))"
  const document = `(setweight(${note},'A') || setweight(${channel},'B'))`
  await a.run(`CREATE INDEX report_words ON ${source} USING gin (${document})`)
  const word = text => `phraseto_tsquery('simple','${text}')`
  const phrase = `(${note} @@ ${word('ЗАКАЗ 1')} OR ${channel} @@ ${word('ЗАКАЗ 1')})`
  const weighted = `${document} @@ to_tsquery('simple','заказ:A & 1:A & app:B')`
  const ids = async condition => a.run(`SELECT event_id FROM ${source} WHERE ${condition} ORDER BY 1`)
  assert.deepEqual(await ids(phrase),['1'])
  assert.deepEqual(await ids(weighted),['1'])
  const across = word('1 app')
  const boundary = await ids(`${document} @@ ${across}`)
  assert.deepEqual(boundary,['1'])
  assert.deepEqual(await ids(`${note} @@ ${across} OR ${channel} @@ ${across}`),[])
  const nulls = await a.run(`SELECT count(*) FROM ${source} WHERE note IS NULL AND
    ${document} @@ to_tsquery('simple','web:B | app:B')`)
  assert.deepEqual(nulls,['20000'])
  const textPlans = {}
  for (const [label,condition] of [['exactPhrase',phrase],['weightedWords',weighted]]) {
    const sql = report('group',"'failed'",source,1000,condition)
    const rows = await a.run(sql)
    assert.equal(rows.length,1000)
    assert.equal(rows[0],'1|1|0.02')
    assert.equal(rows.filter(row=>row.endsWith('|0|0')).length,999)
    textPlans[label] = await scan(label,sql)
  }
  const [available] = await a.run("SELECT EXISTS(SELECT FROM pg_extension WHERE extname='pg_trgm')")
  const fragment = "coalesce(note,'') || ' ' || channel"
  assert.deepEqual(await ids(`${fragment} ILIKE '%заказ 1 app%'`),['1'])
  assert.deepEqual(await ids(`${fragment} ILIKE '%заказ 1 apq%'`),[])
  const typo = report('group',"'failed'",source,1000,`${fragment} ILIKE '%заказ 1 apq%'`)
  const missed = await a.run(typo)
  assert.equal(missed.filter(row=>row.endsWith('|0|0')).length,1000)
  textPlans.typo = await scan('typo',typo)
  assert.equal(available,'f','На этом чистом стенде ожидается отсутствие pg_trgm.')
  return {order,partial,date,boundary,nulls,textPlans,
    search:'Вес A относится к примечанию, B к каналу. Для слов подходит GIN по взвешенному вектору. Фразу проверяем отдельно внутри каждого поля. Объединение векторов дало лишнее совпадение у события 1. ILIKE пропустил опечатку. Расширение pg_trgm для приближённого поиска с GiST или GIN отсутствует, установка не проводилась.'}
}

async function estimates(a,explain,plans) {
  const source = 'sandbox.report_copy'
  const settings = await a.run(`SELECT current_setting('work_mem'),current_setting('max_parallel_workers_per_gather'),
    current_setting('jit'),current_setting('jit_above_cost')`)
  const sorted = `SELECT note,amount,event_id FROM ${source} ORDER BY note,amount,event_id`
  async function sort(label) {
    const nodes = await explain(label,sorted,detailed)
    const workers = nodes.find(n=>n['Workers Planned']!=null)
    const s = nodes.find(n=>n['Node Type']==='Sort')
    assert.equal(nodes[0]['Actual Rows'],200000)
    assert(s && s['Sort Space Used']>0)
    return {method:s['Sort Method'],space:s['Sort Space Type'],kiB:s['Sort Space Used'],...blocks(nodes[0]),
      ms:plans[label][0]['Execution Time'],planned:workers?.['Workers Planned']??0,launched:workers?.['Workers Launched']??0}
  }
  const normal = await sort('normalSort')
  await a.run(`BEGIN; SET LOCAL parallel_setup_cost=0; SET LOCAL parallel_tuple_cost=0;
    SET LOCAL min_parallel_table_scan_size=0`)
  const parallel = await sort('parallelSort')
  await a.run('SET LOCAL max_parallel_workers_per_gather=0')
  const serial = await sort('serialSort')
  await a.run("SET LOCAL work_mem='64MB'")
  const memory = await sort('memorySort')
  await a.run('ROLLBACK')
  assert.equal(serial.launched,0)
  assert.equal(memory.space,'Memory')
  assert.equal(memory.tempWritten,0)
  const counts = await a.run(`SELECT count(*),count(*) FILTER(WHERE state='failed'),
    count(*) FILTER(WHERE channel='web'),count(*) FILTER(WHERE channel='app') FROM ${source}`)
  assert.deepEqual(counts,['200000|2000|160000|40000'])
  const status = async label => {
    const report = {}
    for (const channel of ['web','app']) {
      const sql = `SELECT event_id FROM ${source} WHERE state='failed' AND channel='${channel}'`
      const nodes = await explain(label+channel,sql)
      const n = nodes.find(n=>n['Relation Name']==='report_copy')
      assert(n && n.Filter?.includes('channel'))
      report[channel]={method:n['Node Type'],...deviation(n),rejected:n['Rows Removed by Filter']}
    }
    return report
  }
  const modified = async () => {
    await a.run('SELECT pg_stat_force_next_flush()')
    return a.run(`SELECT last_analyze,n_mod_since_analyze,last_autoanalyze
      FROM pg_stat_user_tables WHERE relid='sandbox.report_copy'::regclass`)
  }
  await a.run(`ANALYZE ${source}`)
  const initial = await status('independent')
  assert.equal(initial.web.total,0)
  assert.equal(initial.app.total,2000)
  const before = await modified()
  const changed = await a.run(`WITH edited AS (UPDATE ${source} SET channel='web' WHERE state='failed' RETURNING 1)
    SELECT count(*) FROM edited`)
  assert.deepEqual(changed,['2000'])
  const dirty = await modified()
  const stale = await status('oldStats')
  assert.equal(stale.web.total,2000)
  assert.equal(stale.app.total,0)
  await a.run(`ANALYZE ${source}`)
  const fresh = await status('freshStats')
  const after = await modified()
  await a.run(`UPDATE ${source} SET channel='app' WHERE state='failed';
    CREATE STATISTICS sandbox.report_joint(mcv,dependencies) ON state,channel FROM ${source};
    ANALYZE ${source}`)
  const joint = await status('joint')
  assert.equal(joint.web.total,0)
  assert.equal(joint.app.total,2000)
  assert(Math.abs(joint.app.error)<Math.abs(initial.app.error))
  assert(Math.abs(joint.web.error)<Math.abs(initial.web.error))
  assert.deepEqual(await a.run(compareLoads),unchanged)
  return {settings,normal,parallel,serial,memory,counts,independentPrediction:{web:1600,app:400},
    initial,before,changed,dirty,stale,fresh,after,joint}
}

function median(values) {
  assert.equal(values.length,5)
  assert(values.every(Number.isFinite))
  return values.slice().sort((x,y)=>x-y)[2]
}
function diff(left,right) {
  return right>=left ? right-left : null
}
const threshold = {main:'ok',decrease:0.15,acceptableGrowth:0.05,majority:4}
function decide(runs) {
  const wins = runs.ok.deltas.filter(d=>d<0).length
  return wins>=threshold.majority &&
    runs.ok.group.median<=runs.ok.repeat.median*(1-threshold.decrease) &&
    runs.failed.group.median<=runs.failed.repeat.median*(1+threshold.acceptableGrowth)
    ? 'Перейти на группировку при сохранении условий опыта.'
    : 'Сохранить исходный запрос до дополнительных измерений.'
}

async function benchmark(plans,variants,explain) {
  const series = {}
  for (const status of statuses) {
    const runs = {pairs:[],warm:{},deltas:[],interrupted:[],invalid:[]}
    const measure = async (label,method,options) => {
      const sql = variants[status].versions[methods.indexOf(method)]
      const key = status+label+method
      await explain(key,sql,options)
      const m = measurement(plans[key])
      assert.equal(m.rows,1000)
      return {...m,key}
    }
    for (const method of methods) runs.warm[method] = await measure('Warm',method)
    for (let i=0; i<5; i++) {
      const order = i%2 ? ['group','repeat'] : methods
      const pair = {order}
      for (const method of order) pair[method] = await measure('Run'+(i+1),method)
      runs.pairs.push(pair)
      runs.deltas.push(Number((pair.group.ms-pair.repeat.ms).toFixed(3)))
    }
    for (const method of methods) {
      const values = runs.pairs.map(row=>row[method].ms)
      const center = median(values)
      const mad = median(values.map(t=>Math.abs(center-t)))
      const outliers = values.filter(t=>Math.abs(t-center)>Math.max(center*0.05,mad*3))
      runs[method] = {values,median:center,mad,outliers}
    }
    const detailedPair = await measure('Timed','repeat',detailed)
    runs.overhead = {timed:detailedPair,differenceMs:Number((detailedPair.ms-runs.repeat.median).toFixed(3))}
    // Ошибка отбора измерений. Выбраны лучший групповой и худший повторный запуск.
    runs.biased = {group:Math.min(...runs.group.values),repeat:Math.max(...runs.repeat.values)}
    runs.biased.delta = Number((runs.biased.group-runs.biased.repeat).toFixed(3))
    runs.medianDelta = Number((runs.group.median-runs.repeat.median).toFixed(3))
    series[status]=runs
  }
  return series
}

async function baseline(plans,variants,explain,snapshot) {
  const observed = {}
  for (const status of statuses) {
    const where = `SELECT event_id FROM sandbox.events WHERE state='${status}'`
    const [prediction] = await explain('estimate'+status,where,estimated)
    const [distribution] = await explain('actual'+status,where)
    assert.equal(distribution['Actual Rows'],variants[status].events)
    const examples = {}
    for (const [i,sql] of variants[status].versions.entries()) {
      const id = status+methods[i]
      const [pg] = await explain(id+'Estimate',sql,estimated)
      const before = await snapshot()
      const tree = await explain(id,sql)
      const after = await snapshot()
      const sample = measurement(plans[id])
      assert.equal(sample.rows,1000)
      assert(tree.some(n=>n['Node Type']==='Sort'))
      assert(tree.some(n=>n['Node Type']==='Aggregate'))
      const scan = tree.find(n=>n['Relation Name']==='events')
      if (i===0) assert.equal(scan['Actual Loops'],1000)
      const filtered = (scan['Rows Removed by Filter']??0)*scan['Actual Loops']
      const sessions = [before,after].map(frame => {
        const {state,wait,blockers} = frame.find(p=>p.slot==='A')
        assert.deepEqual(blockers,[])
        return {at:frame.captured,state,wait,blockers}
      })
      examples[methods[i]] = {startup:pg['Startup Cost'],cost:pg['Total Cost'],sample,sessions,
        path:tree.map(n=>n['Node Type']),scan:scan['Node Type'],rows:deviation(scan),filtered,
        children:tree[0].Plans.map(blocks)}
    }
    observed[status] = {predicted:prediction['Plan Rows'],actual:distribution['Actual Rows'],...examples}
  }
  return observed
}

export async function run({a,snapshot}) {
  const hypotheses = [
    'Для частого статуса тысяча поисков может проиграть общей группировке. Сравню проходы по индексу, строки и буферы.',
    'Сортировка большого промежуточного результата может выйти за пределы памяти. Проверю метод сортировки и временные блоки.',
    'По ok нужна экономия медианы от 15% при выигрыше в четырёх парах из пяти. Допускаю замедление по failed до 5% на тех же индексах.'
  ]
  const [settings] = await a.run(`SELECT current_user,current_database(),current_setting('TimeZone'),
     current_setting('server_version_num'),current_setting('work_mem'),current_setting('shared_buffers'),
     current_setting('statement_timeout'),current_setting('lock_timeout')`)
  assert.match(settings,/^sql_student\|sql_learn\|UTC\|18/)
  const data = await prepare(a)
  const plans = {}
  const explain = planner(a,plans)
  const variants = await equivalence(a,explain)
  const observations = await baseline(plans,variants,explain,snapshot)
  const route = await path(a,explain)
  const search = await lookup(a,explain)
  const estimatesReport = await estimates(a,explain,plans)
  const series = await benchmark(plans,variants,explain)
  const sample = {time:median([10,7,11,35,8]),
    rows:deviation({'Plan Rows':4,'Actual Rows':7,'Actual Loops':3}).error,
    blocks:blocks({'Shared Read Blocks':14,Plans:[{'Shared Read Blocks':11}]}).read,
    increments:[diff(100,110),diff(110,3)]}
  assert.deepEqual(sample,{time:10,rows:9,blocks:14,increments:[10,null]})
  const time = Object.fromEntries(statuses.map(status=>[status,
    Object.fromEntries(methods.map(method=>[method,series[status][method].median]))]))
  const metrics = {time,rows:observations.ok.repeat.rows,
    blocks:{root:blocks(plans.okrepeat[0].Plan),children:observations.ok.repeat.children},sample}
  const choice = decide(series)
  const {serial,memory,parallel,initial,joint,stale,fresh} = estimatesReport
  const difference = statuses.map(s=>`${s} ${series[s].biased.delta} мс вместо ${series[s].medianDelta} мс`).join(', ')
  const jit = plans.parallelSort[0].JIT?.Timing?.Total
  const biased = series.ok.biased.group<=series.ok.biased.repeat*(1-threshold.decrease) &&
    series.failed.biased.group<=series.failed.biased.repeat*(1+threshold.acceptableGrowth)
  const mistyped = `Если взять лучший запуск группировки и худший запуск повторного поиска, разность составит ${difference}. По ним можно было бы ${biased?'выбрать группировку':'оставить повторный поиск'}. Одна пара не подтверждает выигрыш в четырёх из пяти пар. Удаление пустых счетов теряет ${variants.failed.empty} из 1000 строк для failed, для ok потерь нет. По сокращённой выдаче выбирать запрос нельзя.`
  const stages = {
    baseline:`PostgreSQL ${a.server}. Пробные 2000 строк удалены откатом. Две загрузки по 200 000 совпали по всем семи полям. Для failed оценка ${observations.failed.predicted}, факт 2000. Для ok оценка ${observations.ok.predicted}, факт 160 000. Стоимость до первой строки и до конца в плане группировки ok равна ${observations.ok.group.startup} и ${observations.ok.group.cost}. Фактические времена планирования и выполнения составили ${observations.ok.group.sample.planning} и ${observations.ok.group.sample.ms} мс. На снимках до и после команды нет блокировок. Процессорное время из них не вычислить.`,
    path:`При повторном поиске для ok узел ${observations.ok.repeat.scan} получил в среднем ${metrics.rows.actual} строк за каждый из ${metrics.rows.loops} проходов. Всего около ${metrics.rows.total}, отклонение от оценки ${metrics.rows.error}. Вариант с группировкой отфильтровал около ${observations.ok.group.filtered} строк. Обе ветви сортируют результат. Общую выборку вычислили один раз и прочитали дважды. Номера дал WindowAgg, повторы убрал ${route.deduplication}, рабочая таблица прочитана ${route.recursivePasses} раз.`,
    search:`За февраль оба порядка ключей вернули 417 строк. Число чтений общих блоков при ведущей дате и ведущем статусе составило ${search.order.timeFirst.read.read} и ${search.order.stateFirst.read.read}. Частичный индекс подходит известному failed, для неизвестного параметра условие не доказано. Дата UTC дала 1440 строк. Число проверок в таблице после обновления составило ${search.partial.dirty.fetches}, после VACUUM осталось ${search.partial.clean.fetches}. ${search.search}`,
    estimates:`Независимые частоты дают 1600 строк для failed и web, 400 для failed и app. Фактически 0 и 2000. На чтении копии оценки ${initial.web.estimate} и ${initial.app.estimate} изменились до ${joint.web.estimate} и ${joint.app.estimate} после совместной статистики. После изменения канала 2000 строк оценка для failed и web составила ${stale.web.estimate}, после ANALYZE она стала ${fresh.web.estimate}. Без рабочих процессов сортировка заняла ${serial.kiB} КиБ (${serial.space}), временных блоков записано ${serial.tempWritten}. При work_mem 64 МБ потребовалось ${memory.kiB} КиБ памяти. При локальном снижении расчётной стоимости параллельной обработки запущено ${parallel.launched} из ${parallel.planned} запланированных процессов. Время выполнения команды составило ${parallel.ms} мс против ${serial.ms} мс при одном процессе. Вклад каждого процесса по этим замерам не выделить. ${jit==null?'Данных о времени JIT нет.':'На JIT ушло '+jit+' мс.'}`,
    variants:`Разности EXCEPT ALL пусты в обе стороны. Ручная сверка failed дала две операции на 6,00 и нулевой счёт. UNION ALL без исключения пересечения продублировал ${variants.failed.overlap} и ${variants.ok.overlap} операций. После устранения пересечения обе выборки совпали. Стоимость группировки по failed составила ${plans.literalStatus[0].Plan['Total Cost']}, при неизвестном статусе ${plans.unknownStatus[0].Plan['Total Cost']}. Комиссии по пяти заказам совпали, включая 4,40 USD и 8,00 EUR. Сохранились заказы без попыток. Для всех покупателей число отдельных поисков растёт, и полная группировка может окупиться.`,
    series:`Выполнены прогревы и по пять пар с переменой порядка. Медианы для повторного поиска и группировки по failed составили ${time.failed.repeat} и ${time.failed.group} мс, по ok ${time.ok.repeat} и ${time.ok.group} мс. ${choice} Корень плана ok показал ${metrics.blocks.root.read} чтений и ${metrics.blocks.root.hit} попаданий. Счётчики потомков уже включены, физическое чтение не доказано. Разница с подробным замером ${series.ok.overhead.differenceMs} мс включает шум. Счётчик 100 → 110 вырос на 10, после падения до 3 нужен новый интервал. ${mistyped}`
  }
  return {
    summary:`Проверены 200 000 событий и 1000 счетов для каждого статуса. Медианы повторного поиска и группировки по failed составили ${time.failed.repeat} и ${time.failed.group} мс, по ok ${time.ok.repeat} и ${time.ok.group} мс. ${choice}`,
    stages,metrics,settings,hypotheses,threshold,data,variants,observations,route,search,estimates:estimatesReport,
    series,mistake:mistyped,plan:plans.okrepeat,plans
  }
}
