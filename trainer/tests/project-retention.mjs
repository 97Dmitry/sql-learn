// Standalone verification of the retention project. No course SQL, saved
// answers or browser profile are read. Only the application's seed is loaded.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'

export let acceptance
const init = readFileSync(new URL('../public/bundle/init.sql',import.meta.url),'utf8')
const db = await PGlite.create()
const rows = async sql => (await db.query(sql,[],{rowMode:'array'})).rows

const academy = `SELECT order_id, user_id::text, order_status, created_at FROM academy.orders`
const sample = `VALUES
  ( 1, 'А', 'paid', TIMESTAMPTZ '2024-01-31 23:59+00'),
  ( 2, 'А', 'paid', '2024-02-01 00:01+00'),
  ( 3, 'А', 'paid', '2024-02-01 00:10+00'),
  ( 4, 'А', 'paid', '2024-04-01 12:00+00'),
  ( 5, 'Б', 'paid', '2024-01-10 12:00+00'),
  ( 6, 'Б', 'paid', '2024-03-02 12:00+00'),
  ( 7, 'Б', 'cancelled', '2024-02-01 12:00+00'),
  ( 8, 'В', 'paid', '2024-02-29 12:00+00'),
  ( 9, 'В', 'paid', '2024-05-01 12:00+00'),
  (10, 'Г', 'cancelled', '2024-01-10 12:00+00'),
  (11, 'Д', 'paid', '2024-05-02 12:00+00')`

// UTC timestamps without a zone are used for calendar arithmetic only.
// Purchases and session gaps use the original instants.
const query = (source,report) => rows(buildSQL(source,report))
function buildSQL(source, report) {
  const people = source === academy ? 'SELECT user_id::text FROM academy.users' : 'SELECT DISTINCT buyer FROM orders'
  return `WITH
    cut AS (SELECT TIMESTAMPTZ '2024-05-16 00:00+00' AS stop),
    orders(id,buyer,status,ts) AS (${source}),
    people(buyer) AS (${people}),
    history AS (SELECT * FROM orders WHERE ts < (SELECT stop FROM cut)),
    paid AS (
      SELECT id,buyer,ts, date_trunc('month',ts AT TIME ZONE 'UTC') AS month
      FROM history WHERE status IN ('paid','shipped','delivered')
    ),
    months AS (
      SELECT m AS month,m+interval '1 month' AS following
      FROM cut,generate_series((SELECT min(month) FROM paid),
        date_trunc('month',stop AT TIME ZONE 'UTC') - interval '1 month', interval '1 month') AS cal(m)
    ),
    first_paid AS (
      SELECT DISTINCT ON (buyer) buyer,id,month AS cohort FROM paid ORDER BY buyer,ts,id
    ),
    counts AS (
      SELECT buyer,month,count(*)::int AS n FROM paid GROUP BY buyer,month
    ),
    calendar AS (
      SELECT f.buyer, f.cohort,m.month, coalesce(c.n,0) AS n,
             (row_number() OVER (PARTITION BY f.buyer ORDER BY m.month)-1)::int AS age
      FROM first_paid f JOIN months m ON m.month>=f.cohort
      LEFT JOIN counts c ON c.buyer=f.buyer AND c.month=m.month
    ),
    activity AS (
      SELECT *, n>0 AS active,
             sum(n) OVER person AS total,
             coalesce(sum(n) FILTER (WHERE age>0) OVER person,0) AS later,
             bool_or(age>0 AND n>0) OVER (person ORDER BY month ROWS UNBOUNDED PRECEDING) AS returned
      FROM calendar WINDOW person AS (PARTITION BY buyer)
    ),
    grouped AS (
      SELECT cohort,age,count(*)::int AS size,count(*) FILTER (WHERE active)::int AS buyers,
             count(*) FILTER (WHERE returned)::int AS back,
             coalesce(string_agg(buyer,',' ORDER BY buyer COLLATE "C") FILTER (WHERE active),'') AS ids
      FROM activity GROUP BY cohort,age
    ),
    rates AS (
      SELECT *, 100.0*buyers/size AS pct FROM grouped
    ),
    grid AS (
      SELECT *, avg(pct) OVER (timeline ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS rolling,
             lag(pct) OVER timeline AS prev,
             first_value(pct) OVER full_span AS initial, last_value(pct) OVER full_span AS final,
             rank() OVER (PARTITION BY age ORDER BY pct DESC) AS place,
             cume_dist() OVER (PARTITION BY age ORDER BY pct) AS through,
             ntile(2) OVER (PARTITION BY age ORDER BY pct DESC,cohort) AS half
      FROM rates WINDOW timeline AS (PARTITION BY cohort ORDER BY age),
        full_span AS (timeline ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING)
    )
    ${report}`
}

const output = `SELECT to_char(cohort,'YYYY-MM'),age,size,buyers,round(pct,2)::text,
  back,round(rolling,2)::text,ids FROM grid ORDER BY cohort,age`
const seeded = [
  ['2024-02',0,3,3,'100.00',0,'100.00','1,2,4'],
  ['2024-02',1,3,3,'100.00',3,'100.00','1,2,4'],
  ['2024-02',2,3,2,'66.67',3,'88.89','2,4'],
  ['2024-03',0,6,6,'100.00',0,'100.00','10,11,13,15,6,8'],
  ['2024-03',1,6,2,'33.33',2,'66.67','13,15'],
]
const control = [
  ['2024-01',0,2,2,'100.00',0,'100.00','А,Б'],
  ['2024-01',1,2,1,'50.00',1,'75.00','А'],
  ['2024-01',2,2,1,'50.00',2,'66.67','Б'],
  ['2024-01',3,2,1,'50.00',2,'50.00','А'],
  ['2024-02',0,1,1,'100.00',0,'100.00','В'],
  ['2024-02',1,1,0,'0.00',0,'50.00',''],
  ['2024-02',2,1,0,'0.00',0,'33.33',''],
]

async function calendar() {
  assert.deepEqual(await query(sample,`SELECT month::date::text,following::date::text,following::date-month::date
    FROM months ORDER BY month`),[
    ['2024-01-01','2024-02-01',31],['2024-02-01','2024-03-01',29],
    ['2024-03-01','2024-04-01',31],['2024-04-01','2024-05-01',30],
  ])
  assert.deepEqual(await query(sample,`SELECT (ts AT TIME ZONE 'Europe/Moscow')::text,
    (ts AT TIME ZONE 'Europe/Moscow' AT TIME ZONE 'Europe/Moscow')=ts FROM paid WHERE buyer='А' ORDER BY ts LIMIT 2`),
    [['2024-02-01 02:59:00',true],['2024-02-01 03:01:00',true]])
  assert.deepEqual(await rows(`SELECT (d+1)-d, (extract(epoch FROM
     ((d+1)::timestamp AT TIME ZONE 'Europe/Berlin' - (d::timestamp AT TIME ZONE 'Europe/Berlin')))/3600)::int
    FROM (VALUES (date '2024-03-31'), (date '2024-10-27')) AS days(d) ORDER BY d`),[[1,23],[1,25]])
  assert.deepEqual(await rows(`SELECT (t AT TIME ZONE 'Europe/Berlin')::text FROM
    (VALUES (timestamptz '2024-10-27 00:30+00'), ('2024-10-27 01:30+00')) AS instants(t) ORDER BY t`),
    [['2024-10-27 02:30:00'],['2024-10-27 02:30:00']])
}

async function firstOrders() {
  const first = `, earliest AS (SELECT DISTINCT ON (buyer) * FROM history ORDER BY buyer,ts,id)
    SELECT p.buyer,f.id::int,e.id::int, (e.status IN ('paid','shipped','delivered')) IS TRUE AS retained_if_filtered_last
    FROM people p LEFT JOIN first_paid f USING (buyer) LEFT JOIN earliest e USING (buyer)
    ORDER BY p.buyer COLLATE "C"`
  const buyers = await query(academy,first)
  assert.deepEqual(buyers.filter(r=>r[1]!==null).map(r=>r[1]).sort((a,b)=>a-b),[1,2,6,10,11,13,22,26,27])
  assert.deepEqual(buyers.find(r=>r[0]==='8'),['8',27,7,false])
  assert.ok(buyers.some(r=>r[1]===null))
  assert.deepEqual(await query(sample,first),[
    ['А',1,1,true],['Б',5,5,true],['В',8,8,true],['Г',null,10,false],['Д',11,11,true],
  ])
  const ties = sample + `, (12,'А','cancelled','2024-01-01 00:01+00'),(0,'А','paid','2024-01-31 23:59+00')`
  assert.deepEqual((await query(ties,first))[0],['А',0,12,false])
  assert.deepEqual(await query(ties,output),control)
  return buyers.filter(r=>r[1]===null).map(r=>r[0])
}

async function activity() {
  const summary = `SELECT f.buyer,coalesce(max(total),0)::int,coalesce(max(later),0)::int,
    bool_and(active) FILTER (WHERE age>0)
    FROM first_paid f LEFT JOIN activity a USING(buyer) GROUP BY f.buyer ORDER BY f.buyer COLLATE "C"`
  const regular = (await query(academy,summary)).filter(r=>r[3]).map(r=>r[0])
  assert.deepEqual(regular,['13','15','2','4'])
  assert.deepEqual(await query(sample,summary),[['А',4,3,false],['Б',2,1,false],['В',1,0,false],['Д',0,0,null]])
  assert.deepEqual(await query(sample,`SELECT age,active,n,total::int,later::int FROM activity WHERE buyer='А' ORDER BY age`),
    [[0,true,1,4,3],[1,true,2,4,3],[2,false,0,4,3],[3,true,1,4,3]])
  for (const [subset,missing] of [
    [`VALUES ('А'),('Б')`,'В'],[`VALUES ('А'),('Б'),('А'),(NULL)`,'В'],
    [`SELECT NULL::text WHERE false`,'А,Б,В'],
  ]) {
    assert.deepEqual(await query(sample,`, checklist(buyer) AS (${subset})
      SELECT string_agg(DISTINCT buyer COLLATE "C",',' ORDER BY buyer COLLATE "C")
      FROM calendar c WHERE age>0 AND NOT EXISTS (SELECT FROM checklist t WHERE t.buyer=c.buyer)`),[[missing]])
  }
  return regular
}

async function cohorts() {
  for (const [source,expected] of [[academy,seeded],[sample,control]]) {
    assert.deepEqual(await query(source,output),expected)
    const [[count]] = await query(source,`SELECT count(DISTINCT buyer)::int FROM paid
      WHERE ts < timestamptz '2024-05-01 00:00+00'`)
    assert.equal(expected.filter(r=>r[1]===0).reduce((n,r)=>n+r[2],0),count)
  }
  const extended = sample + `, (12,'А','paid','2024-05-14 08:00+00'),(13,'Б','paid','2024-05-16 00:00+00')`
  assert.deepEqual(await query(extended,output),control)
  assert.deepEqual(await query(extended,'SELECT count(*)::int,max(id) FROM paid'),[[10,12]])
  // Dropping quiet months makes March look like the next month after
  // January for Б and removes both zeros from В's three-month mean.
  const next = condition => query(sample,`SELECT to_char(month,'YYYY-MM'),
    to_char(lead(month) OVER (ORDER BY month),'YYYY-MM') FROM activity
    WHERE buyer='Б' ${condition} ORDER BY month LIMIT 1`)
  assert.deepEqual(await next(''),[['2024-01','2024-02']])
  assert.deepEqual(await next('AND active'),[['2024-01','2024-03']])
  assert.deepEqual(await query(sample,`SELECT round(avg(pct),2)::text,round(avg(pct) FILTER(WHERE buyers>0),2)::text
    FROM grid WHERE cohort=date '2024-02-01'`),[['33.33','100.00']])
  // Two extra metric controls from the project brief.
  assert.deepEqual(await rows(`SELECT count(DISTINCT buyer)::int,count(*)::int FROM
    (VALUES ('А',true),('А',true),('Б',true),('В',false)) AS jan(buyer,paid) WHERE paid`),[[2,3]])
  assert.deepEqual(await rows(`SELECT round(100.0*count(*) FILTER(WHERE n>0)/count(*),2)::text,
    round(100.0*sum(n)/count(*),2)::text FROM (VALUES (2),(0),(0),(0)) AS feb(n)`),[['25.00','50.00']])
}

async function windows() {
  const compare = `SELECT age,place::int,through,half,round(prev)::int,round(initial)::int,round(final)::int
    FROM grid ORDER BY cohort,age`
  assert.deepEqual(await query(sample,compare),[
    [0,1,1,1,null,100,50],[1,1,1,1,100,100,50],[2,1,1,1,50,100,50],[3,1,1,1,50,100,50],
    [0,1,1,2,null,100,0],[1,2,0.5,2,100,100,0],[2,2,0.5,2,0,100,0],
  ])
  assert.deepEqual((await query(academy,compare)).at(-1),[1,2,0.5,2,100,100,33])
  const single = sample + `, (12,'Е','paid','2024-04-10 00:00+00')`
  assert.deepEqual((await query(single,compare)).at(-1),[0,1,1,2,null,100,100])
  assert.deepEqual(await rows(`WITH peers(id,pct) AS (VALUES(1,10),(2,30),(3,30),(4,90))
    SELECT round(avg(pct) OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING EXCLUDE CURRENT ROW),2)::text,
           round(avg(pct) OVER (w ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING EXCLUDE GROUP),2)::text,
           sum(pct) OVER (ORDER BY pct,id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW)::int,
           sum(pct) OVER (ORDER BY pct RANGE BETWEEN 1 PRECEDING AND CURRENT ROW)::int
    FROM peers WINDOW w AS (ORDER BY pct)
    ORDER BY id OFFSET 1 LIMIT 1`),[['43.33','50.00',40,60]])
}

const sessions = `, gaps AS (
    SELECT *, ts-lag(ts) OVER timeline AS gap, lead(ts) OVER timeline-ts AS next_gap
    FROM paid WINDOW timeline AS (PARTITION BY buyer ORDER BY ts,id)
  ), marked AS (
    SELECT *,sum((gap IS NULL OR gap>interval '30 minutes')::int)
      OVER (PARTITION BY buyer ORDER BY ts,id ROWS UNBOUNDED PRECEDING) AS session
    FROM gaps
  ), visits AS (
    SELECT buyer,session, count(*)::int AS n, extract(epoch FROM max(ts)-min(ts))/60 AS minutes
    FROM marked GROUP BY buyer,session
  )`
async function patterns() {
  const streaks = `, days AS (
    SELECT DISTINCT buyer,(ts AT TIME ZONE 'UTC')::date AS d FROM paid
  ), islands AS (
    SELECT *, d-row_number() OVER (PARTITION BY buyer ORDER BY d)::int AS island FROM days
  )
  SELECT buyer,min(d)::text,max(d)::text FROM islands GROUP BY buyer,island HAVING count(*)>1 ORDER BY buyer,island`
  assert.deepEqual(await query(sample,streaks),[['А','2024-01-31','2024-02-01']])
  assert.deepEqual(await query(academy,streaks),[])
  const list = `SELECT n,minutes::int FROM visits WHERE buyer='А' ORDER BY session`
  assert.deepEqual(await query(sample,sessions+list),[[3,11],[1,0]])
  const boundary = `VALUES(1,'А','paid',timestamptz '2024-04-01 12:00+00'),
    (2,'А','paid','2024-04-01 12:30+00'),(3,'А','paid','2024-04-01 13:00:01+00')`
  assert.deepEqual(await query(boundary,sessions+list),[[2,30],[1,0]])
  assert.deepEqual(await query(boundary,sessions+'SELECT (extract(epoch FROM next_gap))::int FROM gaps ORDER BY id'),
    [[1800],[1801],[null]])
  const stats = `SELECT regr_count(minutes,n)::int,mode() WITHIN GROUP (ORDER BY minutes)::int,
    percentile_disc(.5) WITHIN GROUP (ORDER BY minutes)::int,percentile_cont(.5) WITHIN GROUP (ORDER BY minutes),
    round(stddev_samp(minutes),2)::text,round(corr(minutes,n)::numeric,2)::text FROM visits`
  assert.deepEqual(await query(academy,sessions+stats),[[18,0,0,0,'0.00',null]])
  assert.deepEqual(await query(sample,sessions+stats),[[7,0,0,0,'4.16','1.00']])
  assert.deepEqual(await query(boundary,sessions+stats),[[2,0,0,15,'21.21','1.00']])
  assert.deepEqual(await query(sample,sessions+stats+` WHERE buyer='Д'`),[[1,0,0,0,null,null]])
}

try {
  await db.exec('CREATE ROLE sql_admin NOLOGIN SUPERUSER; SET ROLE sql_admin;')
  await db.exec(init)
  await db.exec(`RESET ROLE; SET SESSION AUTHORIZATION sql_student;
    SET search_path TO pg_catalog, academy; SET TIME ZONE 'UTC'; SET DateStyle TO 'ISO, MDY'; BEGIN READ ONLY`)
  const [[role,readOnly,version]] = await rows("SELECT current_user,current_setting('transaction_read_only'),current_setting('server_version')")
  assert.equal(role,'sql_student')
  assert.equal(readOnly,'on')
  const clock = async () => (await rows('SELECT transaction_timestamp()::text,clock_timestamp()::text'))[0]
  const [start,time] = await clock()
  await calendar()
  const missing = await firstOrders()
  const every = await activity()
  await cohorts()
  await windows()
  await patterns()
  const [again,later] = await clock()
  assert.equal(start,again)
  assert.notEqual(time,later)
  await db.exec("SET LOCAL TIME ZONE 'Europe/Berlin'")
  assert.deepEqual(await query(sample,output),control)
  assert.deepEqual(await query(academy,output),seeded)
  const grid = await query(academy,output)
  const cohort = grid.filter(r=>r[1]===0).map(([month,,size])=>[month,size])
  const rate = grid.map(([month,age,,,pct])=>[month,age,pct])
  acceptance = {
    sql:buildSQL(academy,output),
    summary:'В отчёт вошли полные месяцы до мая. После пропуска месяцев без покупок средняя доля для когорты В выросла с 33,33 % до 100 %.',
    metrics:{cohort,rate},
    stages:{calendar:cohort,first:{missing},activity:{every},grid,windows:await query(sample,output),
      patterns:await query(sample,sessions+' SELECT buyer,n,minutes::int FROM visits ORDER BY buyer,session')},
  }
  await db.exec('ROLLBACK')
  console.log('Удержание покупателей · PGlite, PostgreSQL %s. Проверены все шесть этапов.',version)
  console.log('academy · %d строк, без покупок — %s. Покупали каждый следующий полный месяц — %s.',seeded.length,missing.join(', '),every.join(', '))
  console.log('Контрольный пример · %d строк. При пропуске нулевых месяцев у Б февраль заменился мартом, средняя доля по когорте В выросла с 33,33 %% до 100 %%.',control.length)
} finally {await db.close()}
