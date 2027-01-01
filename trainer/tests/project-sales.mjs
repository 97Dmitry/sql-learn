// Test-only checks. Run after the course build with node tests/project-sales.mjs.
// The two sources share queries. Every changed input is a SELECT or VALUES
// expression inside one read-only transaction in an in-memory instance.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'

export let acceptance
const read = file => readFileSync(new URL(file,import.meta.url),'utf8')
const project = JSON.parse(read('../public/bundle/course.json')).projects.find(p=>p.id==='sales')
assert.deepEqual(project.stages.map(s=>s.id),['lines','labels','joins','hierarchy','totals','pages'])
const fixture = [
  [1,'USD','А',2,10,3],[1,'USD','Б',1,17,0],[2,'USD','В',1,6,0],
  [3,'EUR','А',2,10,0],[4,'USD','Б',5,1,0],
]
for (const row of fixture) assert.ok(read('../../course/projects/sales.md').includes('| '+row.join(' | ')+' |'))

const academy = `
  orders AS (SELECT * FROM academy.orders),
  order_items AS (SELECT * FROM academy.order_items),
  products AS (SELECT * FROM academy.products),
  categories AS (SELECT * FROM academy.categories),
  reviews AS (SELECT * FROM academy.product_reviews)`
const control = ({time="TIMESTAMPTZ '2024-03-10 12:00+00'", status="'paid'", extra='', price=10, units=2}={}) => `
  orders AS (
    SELECT order_id,currency_code,CASE WHEN order_id=4 THEN 'cancelled' ELSE ${status} END AS order_status,
           CASE WHEN order_id=1 THEN ${time} ELSE TIMESTAMPTZ '2024-03-10 12:00+00' END AS created_at
    FROM (VALUES (1,'USD'),(2,'USD'),(3,'EUR'),(4,'USD')) AS o(order_id,currency_code)),
  order_items(order_item_id,order_id,product_id,quantity,unit_price,line_discount) AS (VALUES
    (1,1,1,${units},10.00,3.00),(2,1,2,1,17.00,0.00),(3,2,3,1,6.00,0.00),
    (4,3,1,2,10.00,0.00),(5,4,2,5,1.00,0.00)${extra}),
  products(product_id,category_id,sku,product_name,price,rating,currency_code) AS (VALUES
    (1,3,'А_5%','А',${price},4.50,'USD'),(2,3,'а_5%','Б',17,NULL,'USD'),(3,NULL,'А_5% ','В',6,NULL,'USD')),
  categories(category_id,parent_category_id,category_name) AS (VALUES
    (1,NULL,'Корень'),(2,1,'Ветка'),(3,2,'Группа'),(4,NULL,'Отдельный корень')),
  reviews(review_id,product_id) AS (VALUES (1,1),(2,1))`

// A sale is a line, not a payment. Include February 1, exclude May 1 (UTC).
const report = source => `WITH RECURSIVE ${source},
  lines AS (
    SELECT o.currency_code AS currency, o.order_status, o.created_at, i.order_item_id, o.order_id, i.product_id,
           i.quantity, i.unit_price, i.line_discount, i.quantity*i.unit_price-i.line_discount AS amount
    FROM orders o JOIN order_items i USING (order_id)
    WHERE o.created_at >= TIMESTAMPTZ '2024-02-01 00:00+00'
      AND o.created_at < TIMESTAMPTZ '2024-05-01 00:00+00'
      AND o.order_status IN ('paid','shipped','delivered')),
  sales AS (
    SELECT l.*,p.product_name,p.category_id,c.category_name
    FROM lines l JOIN products p USING (product_id) LEFT JOIN categories c USING (category_id)),
  totals AS (
    SELECT currency, grouping(product_id)+grouping(category_id) AS level,
           product_id,product_name,category_id,category_name,
           count(DISTINCT order_id) AS orders,sum(quantity) AS units,round(sum(amount),2) AS revenue,
           round(sum(amount)/sum(quantity),2) AS average,
           count(DISTINCT order_id) FILTER (WHERE order_status='delivered') AS delivered,
           array_agg(DISTINCT order_id::int ORDER BY order_id::int) AS ids
    FROM sales GROUP BY currency, GROUPING SETS
      ((product_id,product_name,category_id,category_name),(category_id,category_name),())),
  rated AS (
    SELECT product_id,category_id,
           sku||' · '||product_name||' · '||coalesce(category_name,'Без категории') AS label,
           count(rating) OVER by_category AS known, max(rating) OVER by_category AS best
    FROM products LEFT JOIN categories USING (category_id)
    WINDOW by_category AS (PARTITION BY category_id))`

// Independent control from raw facts with integer cents. No SQL aggregation
// or dimension joins are reused for selecting orders or calculating amounts.
const cents = text => Number(text.replace('.',''))
function expected(facts,products) {
  const groups = new Map(), latest = new Map()
  for (const [currency,status,at,line,order,id,qty,price,discount] of facts) {
    if (at < Date.UTC(2024,1,1) || at >= Date.UTC(2024,4,1) || !['paid','shipped','delivered'].includes(status)) continue
    const [name,category,title] = products.get(id)
    const previous = latest.get(id)
    if (!previous || at>previous.at || +at===+previous.at && line>previous.line) latest.set(id,{at,line})
    for (const [level,keys] of [[0,[id,name,category,title]],[1,[null,null,category,title]],[2,[null,null,null,null]]]) {
      const key = [currency,level,keys[0],keys[2]].join('/')
      const g = groups.get(key) ?? {keys:[currency,level,...keys],orders:new Set(),delivered:new Set(),units:0,total:0}
      g.orders.add(order)
      if (status==='delivered') g.delivered.add(order)
      g.units += qty
      g.total += qty*cents(price)-cents(discount)
      groups.set(key,g)
    }
  }
  const all = [...groups.values()].map(g=>[...g.keys,g.orders.size,g.units,(g.total/100).toFixed(2),
    (Math.round(g.total/g.units)/100).toFixed(2),g.delivered.size,[...g.orders].sort((a,b)=>a-b)])
  const cmp = (a,b) => a===b ? 0 : a===null || b!==null && a>b ? 1 : -1
  all.sort((a,b)=>cmp(a[0],b[0])||cmp(a[1],b[1])||cmp(a[2],b[2])||cmp(a[4],b[4]))
  return {all,latest:[...latest].map(([id,v])=>[id,v.line]).sort((a,b)=>a[0]-b[0])}
}

const db = await PGlite.create()
const rows = async (sql,args=[]) => (await db.query(sql,args,{rowMode:'array',parsers:{20:Number,1700:text=>text}})).rows
const query = source => (sql,args) => rows(report(source)+'\n'+sql,args)
const summary = 'SELECT currency,orders,units,revenue,delivered FROM totals WHERE level=2 ORDER BY currency'
const sorted = 'SELECT * FROM totals ORDER BY currency,level,product_id NULLS LAST,category_id NULLS LAST'
const after = `SELECT product_id,revenue FROM totals WHERE level=0 AND currency=$1
  AND ($2::numeric IS NULL OR revenue<$2 OR revenue=$2 AND product_id>$3)
  ORDER BY revenue DESC,product_id FETCH FIRST 2 ROWS ONLY`

async function checkReport(source,totals,counts,unsold) {
  const run = query(source)
  const facts = await run(`SELECT currency_code,order_status,created_at,order_item_id,order_id,product_id,
    quantity,unit_price,line_discount FROM orders JOIN order_items USING (order_id)`)
  const products = await run(`SELECT product_id,product_name,category_id,category_name
    FROM products LEFT JOIN categories USING (category_id)`)
  const oracle = expected(facts,new Map(products.map(([id,...fields])=>[id,fields])))
  const result = await run(sorted)
  assert.deepEqual(result,oracle.all)
  assert.deepEqual(await run(summary),totals)
  assert.deepEqual(await run(`SELECT count(*),count(DISTINCT order_item_id),count(DISTINCT product_id),
    count(DISTINCT category_id) FROM sales`),[counts])
  assert.deepEqual(await run(`SELECT product_id,order_item_id FROM (
    SELECT DISTINCT ON(product_id) product_id,order_item_id FROM sales
    ORDER BY product_id,created_at DESC,order_item_id DESC) s ORDER BY product_id`),oracle.latest)
  const units = new Map()
  for (const r of result) if (r[1]===1) units.set(r[4],(units.get(r[4])??0)+r[7])
  assert.deepEqual(await run(`SELECT category_id FROM sales GROUP BY category_id
    HAVING sum(quantity)>=2 ORDER BY category_id`),[...units].filter(([,n])=>n>=2).map(([id])=>[id])
    .sort(([a],[b])=>(a??Infinity)-(b??Infinity)))
  assert.deepEqual(await run(`SELECT count(*) FROM products p
    WHERE NOT EXISTS (SELECT FROM lines l WHERE l.product_id=p.product_id)`),[[unsold]])
  assert.deepEqual(await run(`SELECT count(*) FROM (
    SELECT p.product_id,c.currency FROM products p CROSS JOIN (SELECT DISTINCT currency FROM lines) c
    EXCEPT SELECT product_id,currency FROM sales) missing`),
    [[products.length*totals.length-result.filter(r=>r[1]===0).length]])
  const pairs = await run(`SELECT a.product_id,b.product_id FROM products a
    JOIN products b ON a.category_id=b.category_id AND a.product_id<b.product_id ORDER BY 1,2`)
  assert.deepEqual(pairs,products.flatMap(([id,,c])=>products.filter(([other,,d])=>c!==null && c===d && id<other)
    .map(([other])=>[id,other])).sort((a,b)=>a[0]-b[0]||a[1]-b[1]))
  const paths = await run(`, ancestors(origin,node,parent,path) AS (
    SELECT DISTINCT category_id,category_id,parent_category_id,ARRAY[category_id::int]
    FROM sales JOIN categories USING (category_id)
    UNION ALL SELECT a.origin,c.category_id,c.parent_category_id,a.path||c.category_id::int
    FROM ancestors a JOIN categories c ON c.category_id=a.parent WHERE NOT c.category_id=ANY(a.path))
    SELECT origin,path FROM ancestors WHERE parent IS NULL ORDER BY origin`)
  assert.equal(paths.length,counts[3])
  assert.ok(paths.every(([id,path])=>path[0]===id && path.length===new Set(path).size))
  if (source===academy) assert.ok(paths.some(([,path])=>path.length>1))
  else assert.deepEqual(paths,[[3,[3,2,1]]])
  const labels = await run('SELECT label,known,best FROM rated')
  assert.equal(labels.length,products.length)
  assert.ok(labels.some(([label,n,best])=>label.endsWith('Без категории') && n===0 && best===null))
  for (const [currency] of totals) {
    const list = result.filter(r=>r[0]===currency && r[1]===0).map(r=>[r[2],r[8]])
      .sort((a,b)=>cents(b[1])-cents(a[1])||a[0]-b[0])
    const top = await run(`SELECT product_id,revenue FROM (
      SELECT * FROM totals WHERE level=0 AND currency=$1 ORDER BY revenue DESC FETCH FIRST 3 ROWS WITH TIES
    ) leaders ORDER BY revenue DESC,product_id`,[currency])
    assert.deepEqual(top,list.filter(([,r],i)=>i<3 || r===list[2][1]))
    const pages = []
    for (let i=0;i<list.length;i+=2) {
      const [id,value] = pages.at(-1) ?? [null,null]
      pages.push(...await run(after,[currency,value,id]))
    }
    assert.deepEqual(pages,list)
    assert.deepEqual(await run(after,[currency,pages.at(-1)[1],pages.at(-1)[0]]),[])
    console.log(currency,'· лидеры',top,'· страниц',Math.ceil(pages.length/2))
  }
  console.log('Групп',result.length,'· категорий с ключом',paths.length,'· итог по валютам',totals)
  return {paths,labels,products:result.filter(r=>r[1]===0),lines:facts.length}
}

try {
  await db.exec('CREATE ROLE sql_admin NOLOGIN SUPERUSER; SET ROLE sql_admin;')
  await db.exec(read('../public/bundle/init.sql'))
  await db.exec(`RESET ROLE; SET SESSION AUTHORIZATION sql_student;
    SET search_path TO pg_catalog, academy; SET TIME ZONE 'UTC'; BEGIN READ ONLY`)
  assert.deepEqual(await rows("SELECT current_user,current_setting('transaction_read_only')"),[['sql_student','on']])
  const base = query(academy)
  const demo = query(control())
  const checked = await checkReport(academy,[['USD',18,36,'7118.50',7]],[28,28,15,8],3)
  await checkReport(control(),[['EUR',1,2,'20.00',0],['USD',2,4,'40.00',0]],[4,4,3,1],0)

  const fields = await db.query(report(academy)+`
    SELECT order_item_id, 'order_item_id'::text AS literal,order_id,quantity,unit_price,line_discount,amount
    FROM lines ORDER BY order_item_id LIMIT 1`)
  assert.deepEqual(fields.fields.map(f=>[f.name,f.dataTypeID]),[['order_item_id',20],['literal',25],
    ['order_id',20],['quantity',23],['unit_price',1700],['line_discount',1700],['amount',1700]])
  assert.equal(fields.rows[0].literal,'order_item_id')
  assert.notEqual(fields.rows[0].order_item_id,fields.rows[0].literal)
  assert.deepEqual(await rows(`SELECT CASE WHEN pg_input_is_valid(v,'integer') THEN v::int END,
    (pg_input_error_info(v,'integer')).sql_error_code FROM (VALUES ('2'),('2а'),('2147483648')) AS t(v)`),
    [[2,null],[null,'22P02'],[null,'22003']])
  for (const [time,n] of [['2024-02-01',2],['2024-05-01',0]]) {
    assert.deepEqual(await query(control({time:"TIMESTAMPTZ '"+time+" 00:00+00'"}))(
      'SELECT count(*) FROM lines WHERE order_id=1'),[[n]])
  }
  const empty = query(control({status:'NULL::text'}))
  assert.deepEqual(await empty(sorted),[])
  assert.deepEqual(await empty(`SELECT sum(amount),ARRAY(SELECT order_id FROM lines),ARRAY[NULL::int] FROM lines`),
    [[null,[],[null]]])
  assert.deepEqual(await query(control({extra:',(6,1,1,2,10.00,3.00)'}))(
    'SELECT order_item_id FROM lines WHERE product_id=1 AND amount=17 ORDER BY 1'),[[1],[6]])
  assert.deepEqual(await query(control({price:999}))(sorted),await demo(sorted))
  assert.deepEqual(await query(control({units:3}))(summary),[['EUR',1,2,'20.00',0],['USD',2,5,'50.00',0]])

  // Case sensitive literal matching. Exact codes take precedence over fragments.
  assert.deepEqual(await demo(`SELECT sku,length(sku),octet_length(sku),
    CASE WHEN sku='А_5%' THEN 'exact' WHEN strpos(sku,'А_5%')>0 THEN 'part' END AS mode
    FROM (SELECT product_id,sku FROM products UNION ALL SELECT 4,'АХ50') codes ORDER BY product_id`),
    [['А_5%',4,5,'exact'],['а_5%',4,5,null],['А_5% ',5,6,'part'],['АХ50',4,6,null]])
  assert.deepEqual(await rows(`SELECT coalesce(title,'Без категории') FROM (VALUES (NULL),(''),(' ')) c(title)`),
    [['Без категории'],[''],[' ']])
  assert.deepEqual(await demo('SELECT DISTINCT known,best FROM rated WHERE category_id=3'),[[1,'4.50']])
  assert.deepEqual(await demo(`SELECT order_item_id FROM lines NATURAL JOIN
    (SELECT product_id,currency_code AS currency FROM products) p ORDER BY 1`),[[1],[2],[3]])
  assert.deepEqual(await demo('SELECT order_item_id FROM sales WHERE category_id IS NULL'),[[3]])

  // A raw one-to-many join multiplies lines. Trace it back to the original IDs.
  const bad = `SELECT currency,count(*),round(sum(amount),2) FROM sales
    LEFT JOIN reviews USING (product_id) GROUP BY currency ORDER BY currency`
  assert.deepEqual(await demo(bad),[['EUR',2,'40.00'],['USD',4,'57.00']])
  assert.deepEqual(await demo(`SELECT order_item_id FROM sales LEFT JOIN reviews USING(product_id)
    GROUP BY order_item_id HAVING count(*)>1 ORDER BY 1`),[[1],[4]])
  const wrong = await base(bad)
  assert.deepEqual(wrong,[['USD',39,'10765.30']])
  assert.deepEqual(await demo(`SELECT orders, (SELECT sum(orders)::int FROM totals
      WHERE level=0 AND currency='USD' AND category_id=3) AS added
    FROM totals WHERE level=1 AND currency='USD' AND category_id=3`),[[1,2]])
  assert.deepEqual(await demo(`SELECT sum(amount),sum(DISTINCT amount) FROM lines WHERE order_id=1`),
    [['34.00','17.00']])

  // Exercise an isolated root, a chain and an explicit cycle without modifying a category.
  assert.deepEqual(await demo(`, tree(id,path) AS (
    SELECT category_id,ARRAY[category_id] FROM categories WHERE parent_category_id IS NULL
    UNION ALL SELECT c.category_id,t.path||c.category_id FROM tree t JOIN categories c ON c.parent_category_id=t.id)
    SELECT path FROM tree ORDER BY path`),[[[1]],[[1,2]],[[1,2,3]],[[4]]])
  assert.deepEqual(await demo(`, walk(id,path,cycle) AS (
    SELECT 3,ARRAY[3],false UNION ALL
    SELECT p.item,w.path||p.item,p.item=ANY(w.path) FROM walk w JOIN categories c ON c.category_id=w.id
    CROSS JOIN LATERAL (VALUES (coalesce(c.parent_category_id,3))) p(item) WHERE NOT w.cycle)
    SELECT id,path FROM walk WHERE cycle`),[[3,[3,2,1,3]]])

  // Inserting a leader into a copy shifts OFFSET but not the last key.
  assert.deepEqual(await rows(`WITH list(id,r) AS (VALUES (1,40),(2,30),(3,20),(4,20),(5,10)),
    leaders AS (SELECT * FROM list ORDER BY r DESC FETCH FIRST 3 ROWS WITH TIES),
    changed AS (SELECT * FROM list UNION ALL SELECT 6,50)
    SELECT ARRAY(SELECT id FROM leaders ORDER BY r DESC,id),
           ARRAY(SELECT id FROM changed WHERE r<30 OR r=30 AND id>2 ORDER BY r DESC,id LIMIT 2),
           ARRAY(SELECT id FROM changed ORDER BY r DESC,id OFFSET 2 LIMIT 2)`),[[[1,2,3,4],[3,4],[2,3]]])
  assert.deepEqual(await rows(`WITH p(id,label) AS (VALUES (1,'А'),(2,'А'),(3,NULL),(4,NULL))
    SELECT count(*),(SELECT count(*) FROM (SELECT DISTINCT label FROM p) d) FROM p`),[[4,2]])

  const checks = {
    orders:"SELECT count(DISTINCT id),count(*) FROM (VALUES (1,'А'),(1,'Б'),(2,'А')) AS p(id,name)",
    units:'SELECT sum(qty),sum(DISTINCT qty) FROM (VALUES (2,true),(2,true),(5,false)) AS p(qty,paid) WHERE paid',
    revenue:'SELECT qty*price-discount,qty*(price-discount) FROM (VALUES (3,10.00,2.00)) AS p(qty,price,discount)',
  }
  assert.deepEqual(project.metrics.map(m=>m.id),Object.keys(checks))
  for (const {id,sample} of project.metrics) {
    const [[right,faulty]] = await rows(checks[id])
    assert.deepEqual([String(right),String(faulty)], [sample.expected,sample.incorrect].map(s=>s.split(' ')[0]))
    assert.notEqual(right,faulty)
  }
  console.log('Ошибка в соединении с отзывами',wrong,'· контрольные примеры',project.metrics.length)
  const totals = await base(summary)
  const [[currency,orders,units,revenue]] = totals
  acceptance = {
    sql:report(academy)+'\n'+sorted,
    summary:`Заказов — ${orders}, товаров — ${units}. Из-за соединения с отзывами сумма выросла с ${revenue} до ${wrong[0][2]} ${currency}.`,
    metrics:{orders,units,revenue},
    stages:{lines:checked.lines,labels:checked.labels,joins:{wrong,totals},hierarchy:checked.paths,totals,
      pages:checked.products.map(r=>[r[2],r[8]])},
  }
  await db.exec('ROLLBACK')
} finally { await db.close() }
