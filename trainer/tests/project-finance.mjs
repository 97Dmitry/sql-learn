import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'

// The two branches use independent aggregates. All statements after the
// course bootstrap run in one read-only snapshot of a new in-memory database.
export let acceptance
const db = await PGlite.create()
const query = async sql => (await db.query(sql)).rows
const sample = `
orders(order_id,created_at,currency_code) AS (
  VALUES (41,timestamptz '2024-03-01 UTC','USD'),(42,'2024-03-01 UTC','USD'),(43,'2024-03-01 UTC','EUR')),
order_items(order_item_id,order_id,product_id,quantity,unit_price,line_discount) AS (
  VALUES (1,41,1,1,20.00,0.00),(2,42,1,1,30.00,0.00)),
payments(payment_id,order_id,captured_at,payment_status,amount) AS (
  VALUES (1,41,timestamptz '2024-03-02 UTC','captured',10.00),(2,41,'2024-03-02 UTC','captured',10.00),
         (3,42,'2024-03-02 UTC','captured',30.00)),
returns(order_item_id,processed_at,return_status,refund_amount) AS (
  VALUES (2,timestamptz '2024-04-11 UTC','approved',5.00)),
order_status_history(history_id,order_id,changed_at,order_status) AS (
  VALUES (1,41,timestamptz '2024-03-02 UTC','new'),(2,41,'2024-03-02 UTC','paid')),
price_history(price_history_id,product_id,valid_from,price) AS (
  VALUES (1,1,timestamptz '2024-02-01 UTC',15.00),(2,1,'2024-03-01 UTC',20.00)),`

const report = (end, fixture) => `WITH ${fixture}
bounds AS (SELECT timestamptz '2024-02-01 UTC' AS lo,timestamptz '${end} UTC' AS hi),
cohort AS (
  SELECT order_id,created_at,currency_code AS currency,hi
  FROM orders CROSS JOIN bounds WHERE created_at>=lo AND created_at<hi),
prices AS (
  SELECT i.order_item_id, i.order_id, i.quantity::numeric*i.unit_price-i.line_discount AS amount,
     (SELECT h.price FROM price_history h WHERE h.product_id=i.product_id AND h.valid_from<=c.created_at
       ORDER BY h.valid_from DESC,h.price_history_id DESC LIMIT 1) AS quoted
  FROM order_items i JOIN cohort c USING(order_id)),
registry AS (
  SELECT c.order_id,c.currency,
    (SELECT h.order_status FROM order_status_history h WHERE h.order_id=c.order_id AND h.changed_at>=c.created_at
     AND h.changed_at<c.hi ORDER BY h.changed_at DESC,h.history_id DESC LIMIT 1) AS status,
    coalesce((SELECT sum(amount) FROM prices i WHERE i.order_id=c.order_id),0.00) AS billed,
    coalesce((SELECT sum(p.amount) FROM payments p WHERE p.order_id=c.order_id
      AND p.payment_status IN ('captured','partially_refunded')
      AND p.captured_at>=c.created_at AND p.captured_at<c.hi),0.00) AS captured,
    coalesce((SELECT sum(r.refund_amount) FROM returns r JOIN order_items i USING(order_item_id)
      WHERE i.order_id=c.order_id AND r.return_status='approved'
      AND r.processed_at>=c.created_at AND r.processed_at<c.hi),0.00) AS refunded
  FROM cohort c),
ledger AS (
  SELECT order_id,currency,created_at AS at,quantity*unit_price-line_discount AS billed,0.00 AS captured,0.00 AS refunded
    FROM cohort JOIN order_items USING(order_id)
  UNION ALL
  SELECT order_id,currency,captured_at,0.00,amount,0.00 FROM cohort JOIN payments USING(order_id)
    WHERE payment_status IN ('captured','partially_refunded') AND captured_at>=created_at AND captured_at<hi
  UNION ALL
  SELECT order_id,currency,processed_at,0.00,0.00,refund_amount FROM cohort JOIN order_items USING(order_id)
    JOIN returns USING(order_item_id)
    WHERE return_status='approved' AND refund_amount IS NOT NULL AND processed_at>=created_at AND processed_at<hi),
expected AS (
  SELECT order_id,currency,coalesce(sum(billed),0.00) AS billed,coalesce(sum(captured),0.00) AS captured,
    coalesce(sum(refunded),0.00) AS refunded FROM cohort LEFT JOIN ledger USING(order_id,currency)
  GROUP BY order_id,currency),
daily AS (
  SELECT c.currency,d::date AS day,coalesce(sum(captured-refunded),0.00) AS net
  FROM (SELECT DISTINCT currency FROM cohort) c CROSS JOIN bounds
    CROSS JOIN LATERAL generate_series(lo,hi-interval '1 day',interval '1 day') d
    LEFT JOIN ledger l ON l.currency=c.currency AND l.at::date=d::date
  GROUP BY c.currency,d),
monthly AS (
  SELECT currency,date_trunc('month',created_at) AS month,sum(captured-refunded) AS net
  FROM registry JOIN cohort USING(order_id,currency) GROUP BY currency,date_trunc('month',created_at))
`

const registry = `SELECT order_id AS id,currency,status,
    billed::text,captured::text,refunded::text,(captured-refunded)::text AS net,
    (billed-captured+refunded)::text AS gap FROM registry ORDER BY order_id`

async function verify(end, fixture='') {
  const withClause = report(end,fixture)
  const rows = await query(withClause+registry)
  assert.ok(rows.length && new Set(rows.map(r=>r.id)).size===rows.length)
  for (const row of rows) for (const k of ['billed','captured','refunded','net','gap']) assert.match(row[k],/^-?\d+\.\d{2}$/)
  const compare = sql => query(withClause+`, actual AS (${sql}),
    extra AS (TABLE actual EXCEPT ALL TABLE expected), missing AS (TABLE expected EXCEPT ALL TABLE actual)
    SELECT order_id AS id,'extra' AS issue FROM extra UNION ALL SELECT order_id,'missing' FROM missing ORDER BY id,issue`)
  const select = 'SELECT order_id,currency,billed,captured,refunded FROM registry'
  assert.deepEqual(await compare(select),[])
  const totals = await query(withClause+`
    SELECT currency,sum(captured-refunded)::text AS net FROM expected GROUP BY currency ORDER BY currency`)
  for (const source of ['daily','monthly']) assert.deepEqual(await query(withClause+
    'SELECT currency,sum(net)::text AS net FROM '+source+' GROUP BY currency ORDER BY currency'),totals)
  if (fixture) {
    assert.equal(rows[0].status,'paid')
    assert.equal(rows[0].captured,'20.00')
    assert.equal(rows[2].status,null)
    assert.equal(rows[2].net,'0.00')
    assert.equal(rows[1].gap,end==='2024-05-01' ? '5.00' : '0.00')
    assert.equal((await query(withClause+'SELECT quoted::text FROM prices WHERE order_id=41'))[0].quoted,'20.00')
    assert.deepEqual(await compare(select+' WHERE order_id<>42 UNION ALL '+select+' WHERE order_id=41'),
      [{id:41,issue:'extra'},{id:42,issue:'missing'}])
    const offset = 'SELECT order_id,currency,billed,captured+CASE order_id WHEN 41 THEN 0.01 WHEN 42 THEN -0.01 ELSE 0 END,refunded FROM registry'
    const mismatches = await compare(offset)
    assert.deepEqual(mismatches.map(row=>row.id),[41,41,42,42])
    return {rows,totals,mismatches}
  } else {
    assert.equal(rows.length,end==='2024-05-01'?31:29)
    assert.deepEqual(totals,[{currency:'EUR',net:'3250.00'},{currency:'USD',net:end==='2024-05-01'?'6280.28':'6073.29'}])
    console.log(end,rows.length,totals)
  }
  return {rows,totals}
}

try {
  await db.exec('CREATE ROLE sql_admin NOLOGIN SUPERUSER; SET ROLE sql_admin;')
  await db.exec(readFileSync(new URL('../public/bundle/init.sql',import.meta.url),'utf8'))
  await db.exec("RESET ROLE; SET ROLE sql_student; SET search_path=pg_catalog,academy; SET timezone='UTC'; BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY")
  const full = await verify('2024-05-01')
  const short = await verify('2024-04-11')
  assert.ok(short.rows.some(a=>full.rows.find(b=>b.id===a.id)?.net!==a.net))
  const {mismatches} = await verify('2024-05-01',sample)
  await verify('2024-04-11',sample)
  const release = await query(`WITH requests(id,key,version,policy,lo,hi) AS (
    VALUES (1,'r',1,1,'02-01','05-01'),(2,'r',1,1,'02-01','05-01'),(3,'r',1,1,'02-01','04-11'))
    SELECT CASE WHEN a.id=b.id THEN 'publish' WHEN (a.version,a.policy,a.lo,a.hi)=(b.version,b.policy,b.lo,b.hi)
      THEN 'replay' ELSE 'conflict' END AS action
    FROM requests a JOIN requests b USING(key) WHERE b.id=1 ORDER BY a.id`)
  assert.deepEqual(release.map(r=>r.action),['publish','replay','conflict'])
  acceptance = {
    sql:report('2024-05-01','')+registry,
    summary:`До 11 апреля в реестр вошло ${short.rows.length} заказов, до 1 мая — ${full.rows.length}. Сверка по заказам обнаружила обе ошибки на одну сотую, хотя итог по валюте совпал.`,
    metrics:{orders:full.rows.length,currencies:full.totals,compensation:mismatches},
    stages:{cutoff:short.totals,registry:full.rows,ledger:full.totals,compare:mismatches,release},
  }
  await db.exec('ROLLBACK')
} finally {await db.close()}
