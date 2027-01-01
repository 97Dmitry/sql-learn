import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {parseSync} from 'libpg-query'
import {analyzeSQL, planTrace, decodeTrace} from './step-api.mjs'
import {checkAdvanced} from './trace-advanced.mjs'

const files = ['00-roles','01-schema','02-seed','03-schema-enrichment','04-seed-enrichment',
  '05-privileges','06-seed-coverage']
const db = await PGlite.create()
const coverage = new Set()

async function check() {
  const init = files.map(name => readFileSync(new URL('../../db/init/' + name + '.sql',import.meta.url),'utf8'))
  await db.exec(init.join('\n') + "\nRESET ROLE; SET SESSION AUTHORIZATION sql_student; SET search_path = pg_catalog, academy; SET statement_timeout = '6s';")
  const parsers = Object.fromEntries((await db.query('SELECT oid::int oid FROM pg_type')).rows.map(r => [r.oid,x => x]))
  async function run(sql) {
    const {fields,rows} = await db.query(sql,[],{parsers,rowMode:'array'})
    return {columns:fields.map(f => ({name:f.name,type:'text'})),rows,count:rows.length,clipped:false}
  }
  async function trace(sql,index = 0) {
    const analysis = await analyzeSQL(sql)
    assert.equal(analysis.error,undefined,analysis.error?.message)
    const snapshot = structuredClone(analysis)
    const plan = planTrace(analysis,index)
    assert.deepEqual(analysis,snapshot)
    assert.ok(!plan.reason,plan.reason)
    const commands = parseSync(plan.sql).stmts
    assert.equal(commands.length,1)
    assert.ok(commands[0].stmt.SelectStmt)
    const result = await run(plan.sql)
    const stages = decodeTrace(plan,result)
    assert.deepEqual(decodeTrace(plan,result),stages)
    assert.deepEqual(stages.map(t => t.step),analysis.steps.filter(s =>
      analysis.scopes[s.scope].statement === index).map(s => s.id))
    const ids = stages.flatMap(t => t.rows.map(r => r.id))
    const unique = new Set(ids)
    assert.equal(unique.size,ids.length)
    for (const stage of stages) {
      coverage.add(analysis.steps[stage.step].kind)
      assert.equal(stage.grid.rows.length,stage.rows.length)
      assert.equal(stage.grid.count,stage.rows.length+stage.omitted)
      for (const row of stage.rows) {
        for (const id of [...row.parents,...row.frame ?? []]) assert.ok(unique.has(id),id)
        assert.ok(!row.parents.includes(row.id))
      }
    }
    const final = stages.at(-1).grid
    // The test runner alone executes the independent reference query.
    const expected = await run(analysis.statements[index].sql)
    assert.deepEqual(final.columns.map(c => c.name),expected.columns.map(c => c.name))
    assert.equal(final.count,expected.rows.length)
    assert.deepEqual(final.rows,expected.rows.slice(0,final.rows.length),sql)
    assert.ok(final.rows.length || !expected.rows.length,sql)
    const find = (kind,n = 0) => stages.filter(t => analysis.steps[t.step].kind === kind).at(n)
    return {stages,find,final,plan,result}
  }
  // Only this disposable PGlite instance gets the view. Its expression
  // would leave a session marker even in a read-only transaction.
  await db.exec(`CREATE VIEW sandbox.trace_marker AS SELECT set_config('sqllearn.trace_touched','yes',false) AS touched;
    CREATE TABLE sandbox.trace_data(k integer);
    CREATE TABLE sandbox."Отсчёты"("метка" text, "порядок" integer PRIMARY KEY, "сигнал" numeric);
    INSERT INTO sandbox."Отсчёты" VALUES ('A',9,0.10),(NULL,2,0.1),('A',1,0.10),(NULL,5,NULL);
    INSERT INTO sandbox.trace_data VALUES (1),(1),(2);
    BEGIN READ ONLY`)
  async function refused(sql,pattern) {
    const plan = planTrace(await analyzeSQL(sql))
    assert.ok(!plan.reason,plan.reason)
    const result = await run(plan.sql)
    assert.throws(() => decodeTrace(plan,result),pattern)
    assert.deepEqual((await run("SELECT pg_catalog.current_setting('sqllearn.trace_touched', true)")).rows,[[null]])
  }
  await refused('SELECT * FROM sandbox.trace_marker',/представлен/)
  await refused('WITH x AS (SELECT * FROM sandbox.trace_marker) SELECT touched FROM x',/представлен/)
  await db.exec('SET LOCAL search_path = sandbox,pg_catalog')
  await refused('SELECT * FROM trace_marker',/pg_catalog/)
  await refused('SELECT count(*) OVER () FROM trace_data',/pg_catalog/)
  await db.exec('SET LOCAL search_path = pg_catalog, academy')
  await trace('SELECT k FROM sandbox.trace_data WHERE k > 0 ORDER BY k')
  await checkAdvanced(db)
  for (const sql of [
    'DELETE FROM academy.products', 'SELECT * INTO tmp FROM academy.products',
    'SELECT * FROM academy.products FOR SHARE',
    'WITH q AS (DELETE FROM academy.products RETURNING *) SELECT * FROM q',
    'SELECT random()', 'SELECT sum(random()) OVER ()', 'SELECT pg_sleep(0)',
    "SELECT set_config('search_path','sandbox',false)", "SELECT nextval('x')",
    'SELECT sandbox.sum(1)', 'SELECT unknown_function(2)', 'SELECT 1::sandbox.my_type',
    'SELECT 1 OPERATOR(sandbox.+) 2', 'SELECT * FROM academy.products TABLESAMPLE SYSTEM(2)',
    'SELECT (',
  ]) assert.ok(planTrace(await analyzeSQL(sql)).reason,sql)
  const multi = await trace("SELECT random(); SELECT '1;2' AS code; DELETE FROM academy.products",1)
  assert.deepEqual(multi.final.rows,[['1;2']])
  assert.doesNotMatch(multi.plan.sql,/random|DELETE/i)
  assert.throws(() => decodeTrace(multi.plan,{...multi.result,clipped:true}),/получить/)
  const text = await trace(String.raw`SELECT 'a,(b)' AS r, 'q"uote' AS r, ARRAY[1,NULL] AS a, E'x\\y' AS b,
    '' AS empty, NULL AS missing, 1234567890123456789.200::numeric AS exact, true AS ok, '🐘' AS "Ж"`)
  assert.equal(text.final.columns.filter(c => c.name === 'r').length,2)
  const filter = await trace('SELECT n FROM (VALUES (1),(1),(2),(NULL)) v(n) WHERE n=1 ORDER BY n')
  assert.deepEqual(filter.find('from').rows.map(r => r.truth),['TRUE','TRUE','FALSE','NULL'])
  assert.match(filter.find('from').rows[3].reason,/NULL/)
  assert.notDeepEqual(filter.find('where').rows[0].parents,filter.find('where').rows[1].parents)
  const empty = await trace('SELECT i FROM generate_series(1,3) i WHERE i>4')
  assert.equal(empty.final.count,0)
  assert.equal(empty.final.columns[0].name,'i')
  const join = await trace(`SELECT a.i,b.j FROM (VALUES (1),(2),(NULL)) a(i)
    LEFT JOIN (VALUES (1),(1)) b(j) ON a.i=b.j ORDER BY a.i`)
  const pairs = join.find('join')
  assert.deepEqual(pairs.rows.map(r => r.truth).sort(),['FALSE','FALSE','NULL','NULL','TRUE','TRUE'])
  assert.ok(pairs.rows.every(r => r.parents.length === 2))
  assert.ok(pairs.rows.filter(r => r.truth !== 'TRUE').every(r => r.reason))
  assert.equal(join.find('join',1).rows.length,4)
  const right = await trace('SELECT x.i FROM generate_series(1,3) x(i) JOIN generate_series(2,3) y(j) ON i=j ORDER BY i')
  assert.ok(right.find('from',1).rows.every(r => right.find('join',1).rows.some(p => p.parents.includes(r.id))))
  const grouping = await trace(`SELECT k, 10/sum(x) AS quotient FROM (VALUES (1,1),(1,4),(2,0),(3,NULL)) t(k,x)
    GROUP BY k HAVING sum(x)>0 ORDER BY k`)
  const group = grouping.find('group')
  assert.equal(group.rows[group.grid.rows.findIndex(([k]) => k === '1')].parents.length,2)
  assert.deepEqual(grouping.find('aggregate',-1).rows.map(r => r.truth).sort(),['FALSE','NULL','TRUE'])
  await trace('SELECT x, count(*) FROM (VALUES (1),(2)) t(x) GROUP BY DISTINCT ROLLUP(x), ROLLUP(x) ORDER BY x')
  const framed = await trace(`SELECT v,sum(v) OVER w AS s FROM (VALUES (3),(2),(1)) t(v)
    WINDOW w AS (ORDER BY v ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) ORDER BY v`)
  assert.deepEqual(framed.find('frame').rows.map(r => r.frame.length),[1,2,2])
  assert.deepEqual(framed.find('frame').rows[1].frame,framed.find('window').rows.slice(0,2).map(r => r.id))
  const distinct = await trace('SELECT DISTINCT n FROM (VALUES (1),(1),(NULL),(NULL)) t(n) ORDER BY n')
  assert.ok(distinct.find('distinct').rows.every(r => r.parents.length === 2))
  const first = await trace('SELECT DISTINCT ON (k) k,v FROM (VALUES(1,3),(1,2),(2,4)) t(k,v) ORDER BY k,v')
  assert.deepEqual(first.final.rows,[['1','2'],['2','4']])
  assert.equal(first.find('order').rows.filter(r => r.reason).length,1)
  const page = await trace('SELECT n FROM (VALUES (1),(1),(2),(3)) t(n) ORDER BY n OFFSET 1 LIMIT 2')
  assert.equal(page.find('order').rows.filter(r => r.reason).length,1)
  assert.equal(page.find('offset').rows.filter(r => r.reason).length,1)
  await trace('SELECT n FROM (VALUES(1),(1),(2)) t(n) ORDER BY n FETCH FIRST 1 ROW WITH TIES')
  for (const op of ['UNION','INTERSECT','EXCEPT']) for (const all of ['','ALL']) {
    const set = await trace('VALUES(1),(1),(NULL),(2) ' + op + ' ' + all + ' VALUES(1),(NULL) ORDER BY 1')
    const output = set.find(op.toLowerCase())
    assert.ok(output.rows.every(r => r.parents.length))
    if (op === 'INTERSECT' && all) assert.ok(output.rows.every(r => r.parents.length === 2))
  }
  const correlated = await trace(`SELECT i, (SELECT count(*) FROM (VALUES(1),(2)) b(j) WHERE i=j) k
    FROM (VALUES(1),(3)) a(i) ORDER BY i`)
  assert.equal(correlated.find('subquery').rows.length,2)
  assert.ok(correlated.find('select',-1).rows.every(r => r.parents.length === 2))
  const lateral = await trace(`SELECT i,x FROM (VALUES(1),(2)) t(i)
    CROSS JOIN LATERAL (SELECT generate_series(1,i) AS x) f ORDER BY i,x`)
  assert.ok(lateral.find('lateral').rows.every(r => r.parents.length === 2))
  const cte = await trace('WITH x(i) AS (VALUES (1),(1)) SELECT i FROM x ORDER BY i')
  assert.ok(cte.find('cte').rows.every(r => r.parents.length === 1))
  const chain = await trace(`WITH RECURSIVE t(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM t WHERE i<3)
    SELECT i FROM t ORDER BY i`)
  const recursive = chain.find('recursive').rows
  assert.deepEqual(recursive.map(r => r.iteration),[0,1,2])
  assert.ok(recursive[2].parents.includes(recursive[1].id))
  const large = await trace("SELECT i,repeat('🐘',20) AS text FROM generate_series(1,600) i ORDER BY i")
  assert.equal(large.final.count,600)
  assert.equal(large.final.rows.length,500)
  assert.ok(large.final.clipped)
  assert.equal(large.stages.at(-1).omitted,100)
  assert.ok(large.result.rows.every(r => r[4].length <= 16384))
  const scaled = await trace('SELECT DISTINCT "сигнал" FROM sandbox."Отсчёты" ORDER BY 1')
  assert.deepEqual(scaled.find('distinct').rows.map(r => r.parents.length).sort(),[1,3])
  const textNumbers = await trace("SELECT DISTINCT v FROM (VALUES ('1.0'),('1.00')) d(v) ORDER BY 1")
  assert.equal(textNumbers.find('distinct').rows.length,2)
  const renamed = await trace(`WITH "Датчики" AS (
      SELECT "метка" AS channel, "порядок" AS serial_no, "сигнал" AS reading FROM sandbox."Отсчёты"
    ) SELECT DISTINCT ON (channel) channel, serial_no FROM "Датчики"
    ORDER BY channel, reading DESC NULLS LAST, serial_no`)
  assert.deepEqual(renamed.final.rows,[['A','1'],[null,'2']])
  const before = renamed.find('order')
  for (const [i,row] of renamed.find('distinctOn').rows.entries()) {
    const chosen = before.rows.findIndex(r => r.id === row.parents[0])
    assert.deepEqual(before.grid.rows[chosen],renamed.final.rows[i])
    assert.equal(chosen,before.grid.rows.findIndex(r => r[0]===renamed.final.rows[i][0]))
  }
  const correlatedNulls = await trace(`SELECT x.k,(SELECT COUNT(*) FROM (VALUES(NULL::int),(NULL),(2)) y(z)
    WHERE x.k IS NOT DISTINCT FROM y.z) AS hits
    FROM (VALUES(NULL::int),(2),(NULL)) x(k) ORDER BY k`)
  assert.deepEqual(correlatedNulls.final.rows,[['2','1'],[null,'2'],[null,'2']])
  assert.deepEqual(correlatedNulls.find('select',-1).rows.map(r => r.parents[1]),
    correlatedNulls.find('subquery').rows.map(r => r.id))
  const duplicated = await trace(`WITH t(v) AS (VALUES(NULL::int),(NULL),(4),(4))
    SELECT a.v,b.v FROM t a JOIN t b ON a.v IS NOT DISTINCT FROM b.v ORDER BY 1`)
  assert.equal(new Set(duplicated.find('join',1).rows.map(r => r.parents.slice(0,2).join(':'))).size,8)
  const repeated = await trace(`WITH RECURSIVE levels(n) AS (VALUES(1),(1)
    UNION ALL SELECT n+1 FROM levels WHERE n<3) SELECT * FROM levels ORDER BY n`)
  const path = repeated.find('recursive').rows
  assert.deepEqual(path.map(r => r.iteration),[0,0,1,1,2,2])
  assert.equal(new Set(path.map(r => r.parents[0])).size,6)
  assert.ok(path.slice(4).every(r => r.reason))
  const limited = await trace(`WITH RECURSIVE levels(n) AS (VALUES(1)
    UNION ALL SELECT n+1 FROM levels) SELECT * FROM levels LIMIT 4`)
  assert.deepEqual(limited.final.rows,[['1'],['2'],['3'],['4']])
  assert.equal(limited.find('recursive').lowerBound,true)
  const duplicateWindow = await trace(`SELECT "порядок", sum("сигнал") OVER (ORDER BY "метка" RANGE CURRENT ROW)
    FROM sandbox."Отсчёты" ORDER BY 1`)
  const windows = duplicateWindow.find('window')
  assert.ok(windows.rows.every(r => r.frame.length === 2))
  assert.equal(new Set(windows.rows.flatMap(r => r.frame)).size,4)
  const skip = await trace('VALUES(1),(1),(1) OFFSET (1+0)')
  assert.deepEqual(skip.find('offset').rows.map(r => r.parents[0]),skip.find('values').rows.slice(1).map(r => r.id))
  await trace('SELECT to_jsonb(d), d, d IS NULL FROM (VALUES(1),(NULL)) d(n) ORDER BY n')
  await trace('SELECT x,(SELECT (SELECT x)) AS q FROM (VALUES(1),(2)) v(x) ORDER BY x')
  await trace('WITH a(x) AS (VALUES(1),(NULL)), b(y) AS (VALUES(2),(NULL)) SELECT * FROM a FULL JOIN b ON a.x=b.y ORDER BY 1,2')
  await trace("SELECT * FROM (VALUES(1),(2)) a(x), jsonb_each(jsonb_build_object('a',x)) q ORDER BY 1")
  await trace("SELECT current_schema(), 'sql_student'::regrole")
  const counter = await trace("SELECT pg_relation_size('academy.products') + pg_relation_size('academy.products') AS n ORDER BY n")
  assert.equal(counter.plan.sql.match(/pg_catalog\.pg_relation_size\(/g)?.length,1)
  await db.exec('ROLLBACK')
  assert.deepEqual([...coverage].sort(),['cte','recursive','values','from','join','lateral','subquery','where',
    'group','aggregate','having','window','frame','select','distinct','distinctOn','union','intersect','except',
    'order','offset','limit','fetch'].sort())
  console.log('Проверены шаги выбора строк, связи и границы результата. Виды шагов — ' + coverage.size + '.')
}

try { await check() } finally { await db.close() }
