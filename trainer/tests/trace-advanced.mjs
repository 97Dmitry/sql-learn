import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {loadModule, parseSync} from 'libpg-query'
import {deparseSync} from 'pgsql-deparser'
import {recursiveRows, windowFrame} from '../src/shared/steps/traceAdvanced.ts'

const statement = sql => parseSync(sql).stmts[0].stmt.SelectStmt
const names = rows => rows.fields.map(n => n.name)
const quote = name => '"' + name.replaceAll('"', '""') + '"'

async function windows(db) {
  const values = " FROM (VALUES (1,1,'A'), (2,1,'A'), (3,3,'A'), (4,1,'B'), (5,NULL,'B')) t(id,n,k)"
  async function check(over, expected, declarations = '', target = 'sum(n)') {
    const ast = statement('SELECT ' + target + ' OVER ' + over + values + declarations)
    const expression = ast.targetList[0].ResTarget.val
    const frame = windowFrame({expression}, ast, 't.id')
    const result = await db.query('SELECT ' + frame + ' AS members' + values + ' ORDER BY id')
    assert.deepEqual(result.rows.map(r => r.members.map(Number)), expected, over)
  }
  await check('(PARTITION BY k ORDER BY n)', [[1,2], [1,2], [1,2,3], [4], [4,5]])
  await check('(ORDER BY id ROWS BETWEEN 1 PRECEDING AND CURRENT ROW EXCLUDE CURRENT ROW)',
    [[], [1], [2], [3], [4]])
  await check('("срез" GROUPS BETWEEN 1 PRECEDING AND 1 FOLLOWING EXCLUDE GROUP)',
    [[3], [3], [1,2], [5], [4]], ' WINDOW base AS (PARTITION BY k), "срез" AS (base ORDER BY n)')
  await check('w', [[1], [2], [1,2,3], [4], [4,5]],
    ' WINDOW w AS (PARTITION BY k ORDER BY n RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW EXCLUDE TIES)')
  await check('(ORDER BY id DESC RANGE BETWEEN CURRENT ROW AND 1 FOLLOWING)', [[1], [2,1], [3,2], [4,3], [5,4]],
    '', 'json_arrayagg(n)')
  await check('(PARTITION BY k ORDER BY id ROWS BETWEEN 1 FOLLOWING AND 1 FOLLOWING)',
    [[2], [3], [], [5], []], '', 'lag(n)')
  const grouped = statement('SELECT sum(count(*)) OVER (ORDER BY k)' + values + ' GROUP BY k')
  const frame = windowFrame({expression:grouped.targetList[0].ResTarget.val}, grouped,
    "array_to_string(array_agg(id ORDER BY id), ',')")
  const result = await db.query('SELECT ' + frame + ' AS members' + values + ' GROUP BY k ORDER BY k')
  assert.deepEqual(result.rows.map(r => r.members), [['1,2,3'], ['1,2,3','4,5']])
  const missing = statement('SELECT count(*) OVER unknown_window')
  assert.throws(() => windowFrame({expression:missing.targetList[0].ResTarget.val}, missing, 'id'), /unknown_window/)
}

async function recursive(db, ast, key) {
  const cte = ast.withClause.ctes.at(-1).CommonTableExpr
  const prefix = deparseSync({WithClause:ast.withClause}, {pretty:false})
  const sql = recursiveRows(cte, prefix)
  assert.ok(sql, key)
  const plain = await db.query(prefix + ' SELECT * FROM ' + quote(cte.ctename))
  const trace = await db.query(sql)
  assert.deepEqual(names(trace), [...names(plain), '__slr_rid','__slr_parent','__slr_depth'], key)
  const ordered = rows => rows.map(row => JSON.stringify(row)).sort()
  const rows = new Map()
  const projected = []
  for (const {__slr_rid:id, __slr_parent:parent, __slr_depth:depth, ...value} of trace.rows) {
    assert(!rows.has(id), key)
    assert.equal(typeof id, 'string', key)
    if (depth === 0) assert.equal(parent, null, key)
    else assert.equal(rows.get(parent)?.depth, depth-1, key)
    rows.set(id, {parent, depth, value})
    projected.push(value)
  }
  assert.deepEqual(ordered(projected), ordered(plain.rows), key)
  return rows
}

export async function checkAdvanced(db) {
  await loadModule()
  await windows(db)
  const check = sql => recursive(db, statement('WITH RECURSIVE ' + sql + ' SELECT 1'), sql)
  const edges = 'e(a,b) AS (VALUES (1,2),(1,3),(2,4),(3,4),(4,1)), '
  const walk = 'walk(n) AS (VALUES(1) UNION ALL SELECT b FROM e JOIN walk w ON w.n=e.a)'
  const cycle = await check(edges + walk + ' SEARCH DEPTH FIRST BY n SET ord CYCLE n SET repeated USING visited')
  assert.equal(cycle.size, 7)
  const parents = [...cycle.values()].filter(r => r.value.n === 4).map(r => cycle.get(r.parent).value.n).sort()
  assert.deepEqual(parents, [2,3])
  assert.equal([...cycle.values()].filter(r => r.value.repeated).length, 2)
  const unique = await check(edges + walk.replace('UNION ALL', 'UNION'))
  assert.deepEqual([...unique.values()].map(r => r.depth), [0,1,1,2])
  await check("t(n, tag) AS (VALUES (1,NULL::text),(1,NULL::text),(2,'x') UNION SELECT n%3+1, tag FROM t)")
  await check('t(k) AS (VALUES (1),(1) UNION ALL SELECT k+1 FROM t WHERE k < 3)')
  await check('t AS (SELECT 1 AS n UNION ALL SELECT n+1 FROM t WHERE n < 3)')
  await check('"Цепь"("ключ") AS (VALUES(3) UNION ALL SELECT p."ключ"-1 FROM "Цепь" AS p WHERE p."ключ">1)')
  await check('t(n) AS (VALUES(1) UNION SELECT * FROM (SELECT n%3+1 FROM t) x)')
  await check('t(n) AS (VALUES(1) UNION ALL SELECT DISTINCT n+1 FROM t CROSS JOIN (VALUES(1),(1)) x WHERE n<4)')
  await check('t(n) AS (VALUES(1),(1) UNION SELECT n%3+1 FROM t CROSS JOIN (VALUES(1),(1)) x) ' +
    'SEARCH DEPTH FIRST BY n SET ord CYCLE n SET cyc TO 1 DEFAULT 0 USING visited')
  await check(edges + walk.replace('UNION ALL', 'UNION') + ' CYCLE n SET repeated USING visited')
  await check('e(a,b) AS (VALUES(1,2),(1,3),(2,4),(3,4)), ' + walk.replace('UNION ALL', 'UNION') +
    ' SEARCH BREADTH FIRST BY n SET bfs')
  const capped = 'WITH RECURSIVE r(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM r)'
  const cte = statement(capped + ' SELECT 1').withClause.ctes[0].CommonTableExpr
  const stop = await db.query(recursiveRows(cte, capped))
  assert.equal(stop.rows.length, 501)
  assert.equal(stop.rows.at(-1).__slr_depth, 500)
  const jobs = JSON.parse(execFileSync('python3', ['../scripts/check-lecture-examples.py', '--json'],
    {encoding:'utf8', cwd:new URL('../', import.meta.url)}))
  let count = 0
  for (const [key, sql] of jobs) {
    const ast = statement(sql)
    if (!ast?.withClause?.recursive) continue
    await recursive(db, ast, key)
    count++
  }
  assert.ok(count)
  console.log('Рамки окон и рекурсивные запросы проверены. Примеров из лекций с WITH RECURSIVE — ' + count + '.')
}

if (import.meta.main) {
  const db = new PGlite()
  try {
    const files = ['00-roles','01-schema','02-seed','03-schema-enrichment','04-seed-enrichment',
      '05-privileges','06-seed-coverage']
    const init = files.map(name => readFileSync(new URL('../../db/init/' + name + '.sql', import.meta.url), 'utf8'))
    await db.exec(init.join('\n') + "\nRESET ROLE; SET SESSION AUTHORIZATION sql_student; SET search_path = pg_catalog, academy; SET statement_timeout = '4s'; BEGIN READ ONLY;")
    await checkAdvanced(db)
  } finally {
    await db.close()
  }
}
