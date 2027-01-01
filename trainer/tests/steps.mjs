import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, readFileSync, globSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {analyzeSQL,planTrace} from './step-api.mjs'
import {parse, scan} from 'libpg-query'

const kinds = new Set()
function census(value, counts = {scopes:0, joins:0, windows:0, links:0}) {
  if (!value || typeof value !== 'object') return counts
  if (value.SelectStmt || value.larg && value.rarg && value.op?.startsWith?.('SETOP_')) {
    if (value.SelectStmt) counts.scopes++
    else counts.scopes += 2
  }
  if (value.JoinExpr) counts.joins++
  if (value.FuncCall?.over) counts.windows++
  if (value.SubLink?.subselect?.SelectStmt) counts.links++
  for (const v of Object.values(value)) census(v,counts)
  return counts
}
function verify(a, key) {
  assert.ok(!a.error,key + ': ' + a.error?.message)
  for (const fragment of [...a.statements,...a.scopes,...a.steps,...a.scopes.flatMap(s=>s.sources)]) {
    assert.ok(fragment.sql?.trim(),key + ': empty fragment')
    assert.equal(fragment.sql,a.sql.slice(fragment.from,fragment.to),key)
  }
  for (const step of a.steps) {
    kinds.add(step.kind)
    const s = a.scopes[step.scope]
    assert.ok(s && step.from >= s.from && step.to <= s.to,key + ': ' + step.sql)
    assert.equal(a.steps[step.id], step, key)
    if (step.dependency != null) assert.ok(a.scopes[step.dependency],key)
  }
  for (const s of a.scopes) {
    assert.equal(a.scopes[s.id],s,key)
    assert.ok(a.statements[s.statement],key)
    for (const dep of s.depends) assert.ok(a.scopes[dep],key)
    const parts = a.steps.filter(step=>step.scope===s.id).map(step=>step.kind)
    const ast = s.ast
    const has = (kind, condition = true) => {
      if (condition) assert.ok(parts.includes(kind),key + ': missing ' + kind + ' in ' + s.sql)
    }
    if (ast.larg) {
      has(ast.op.slice(6).toLowerCase())
      assert.ok(s.depends.length >= 2,key)
    } else has(ast.valuesLists ? 'values' : 'select')
    for (const [field,kind] of Object.entries({whereClause:'where', groupClause:'group', havingClause:'having',
      sortClause:'order',limitOffset:'offset',fromClause:'from',windowClause:'window',
      lockingClause:'lock',intoClause:'into'})) has(kind, !!ast[field])
    if (ast.limitCount) assert.ok(parts.includes('fetch') || parts.includes('limit'),key)
    if (ast.distinctClause) has(Object.keys(ast.distinctClause[0]).length ? 'distinctOn' : 'distinct')
    if (ast.withClause) assert.equal(parts.filter(k=>k==='cte'||k==='recursive').length,ast.withClause.ctes.length,key)
  }
}

async function check(sql, key=sql) {
  const a = await analyzeSQL(sql)
  verify(a,key)
  return a
}

const example = await check("/* Я😀 */ SELECT a.*, (SELECT count(*) FROM b WHERE b.i=a.i) FROM a LEFT JOIN LATERAL (SELECT a.i AS j) x ON true WHERE x.j IS DISTINCT FROM 4")
assert.deepEqual(example.scopes.slice(1).map(s=>s.correlated),[['a'],['a']])
assert.equal(example.steps.find(s=>s.kind==='where' && s.scope===0).sql,'WHERE x.j IS DISTINCT FROM 4')
assert.equal(example.steps.find(s=>s.side==='pairs').sql,'ON true')
assert.equal(example.steps.find(s=>s.kind==='aggregate').sql,'count(*)')
const implicit = await check("SELECT * FROM (VALUES(1),(2)) a(x), jsonb_each(jsonb_build_object('a',x)) q ORDER BY 1")
assert.equal(implicit.scopes[0].sources[1].lateral, true)
assert.equal(implicit.steps.some(s => s.side === 'right'), false)
const independent = await check("SELECT * FROM (VALUES(1),(2)) a(x), generate_series(1,2) q")
assert.equal(independent.scopes[0].sources[1].lateral, false)
assert.equal(independent.steps.some(s => s.side === 'right'), true)
const recursive = await check('WITH RECURSIVE q(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM q WHERE n<10) SELECT n FROM q ORDER BY n')
const cte = recursive.steps.find(s=>s.kind==='recursive')
assert.equal(recursive.scopes[cte.dependency].kind,'cte')
const branches = recursive.scopes[cte.dependency].depends
assert.equal(recursive.scopes[branches[1]].sources[0].scope,cte.dependency)
const set = await check('(VALUES (1) EXCEPT ALL VALUES (2)) UNION SELECT 3 INTERSECT SELECT 4 ORDER BY 1 OFFSET 1 FETCH FIRST ROW WITH TIES')
assert.deepEqual(set.scopes[0].depends.map(id=>set.scopes[id].ast.op),['SETOP_EXCEPT','SETOP_INTERSECT'])
const nestedSet = await check('SELECT 1 WHERE 2 IN ((SELECT 2) UNION ALL (SELECT 1))')
assert.equal(nestedSet.scopes[1].sql,'(SELECT 2) UNION ALL (SELECT 1)')
const shadow = await check('WITH a AS (SELECT 1) SELECT * FROM (WITH a AS (SELECT 2) SELECT * FROM a) t, a')
assert.equal(shadow.scopes[0].sources[1].scope,1)
assert.notEqual(shadow.scopes.find(s=>s.kind==='subquery').sources[0].scope,1)
const qualified = await analyzeSQL('SELECT (SELECT price FROM payments WHERE order_id = id) FROM orders o',[
  {name:'payments',columns:[{name:'price'},{name:'order_id'}]}, {name:'orders',columns:[{name:'id'}]},
])
assert.deepEqual(qualified.scopes[1].correlated,['o'])
for (const mode of ['ROWS','GROUPS','RANGE']) {
  const part = mode + ' BETWEEN 1 PRECEDING AND CURRENT ROW EXCLUDE TIES'
  const window = await check('SELECT sum(x) OVER w FROM t WINDOW w AS (ORDER BY x ' + part + ')')
  assert.equal(window.steps.find(s=>s.kind==='frame').sql,part)
}
const unicode = "SELECT 'Я😀;' AS text; SELECT $tag$FROM ( SELECT ;$tag$ AS value"
const repeated = await check(unicode)
assert.equal(repeated.statements.length,2)
assert.ok(repeated.scopes[1].sql.startsWith('SELECT $tag$'))
const bad = "SELECT 'Я😀' FROM ;"
assert.equal((await analyzeSQL(bad)).error.from,bad.indexOf(';'))
const corrected = await check(bad.replace(';','t;'))
assert.equal(corrected.steps[0].sql,'FROM t')
await check('SELECT x INTO TEMP TABLE t FROM a')
await check('WITH c AS (DELETE FROM t RETURNING *) SELECT * FROM c')
await check('SELECT 1 AS x FOR UPDATE')
await check('SELECT DISTINCT ON (k) k, count(*) FROM t GROUP BY k HAVING count(*) > 1 ORDER BY k OFFSET 1 LIMIT 2')

if (!existsSync('public/bundle/course.json')) {
  execFileSync('python3',['../scripts/build-trainer-course.py'],{stdio:'inherit'})
}
const doc = JSON.parse(readFileSync('public/bundle/course.json','utf8'))
const blocks = body => [...body.matchAll(/^[ \t]*(?:\x60{3}|~{3})(?:sql|postgresql|pgsql)[ \t]*\r?\n([\s\S]*?)^[ \t]*(?:\x60{3}|~{3})/gim)]
  .map(m=>m[1].replaceAll('\r\n','\n'))

// This list names public material classes only. Never traverse submissions,
// reviews, local progress, or generated files to discover examples.
const sources = globSync(['course/module-*/lesson-*/lecture/*.md','course/module-*/lesson-*/summary.md',
  'course/module-*/lesson-*/topics.md','course/module-*/lesson-*/practices/practice-*.md',
  'course/module-*/README.md','course/reference/**/*.md','course/labs/**/*.md',
  'README.md','README.en.md','trainer/README.md'],{cwd:'..'})
const materials = new Map(Object.entries(doc.docs).map(([id,body])=>[id,blocks(body)]))
for (const file of sources) {
  const id = file.replaceAll('\\','/')
  const samples = blocks(readFileSync('../'+file,'utf8'))
  if (samples.length && id.includes('/lecture/') || materials.has(id)) assert.deepEqual(materials.get(id),samples,id)
  else if (samples.length) materials.set(id,samples)
}
const warmup = readFileSync('src/entities/course/model/warmup.ts','utf8').match(/export const example = \x60([^\x60]*)\x60/)
assert.ok(warmup)
materials.set('warmup',[warmup[1]])
let total = 0, fragments = 0, scopes = 0, queries = 0
const restricted = {}
for (const [id,samples] of materials) {
  for (const [i,sql] of samples.entries()) {
    total++
    const key = id + ':' + (i+1)
    let parsed
    try {parsed = await parse(sql)} catch {
      const t = (await scan(sql)).tokens.filter(t=>!t.tokenName.endsWith('_COMMENT'))
      // Some chapters illustrate a clause or the notation used in a grammar
      // diagram. An unparseable standalone query must still fail the build.
      const template = t[0].text.toUpperCase()==='SELECT' && t.some(x=>x.text==='[') &&
        t.some(x=>x.text==='select_list')
      assert.ok(template || !t.some(x=>['SELECT','WITH','VALUES','TABLE'].includes(x.text.toUpperCase())),key)
      const error = (await analyzeSQL(sql)).error
      assert.ok(error && error.from >= 0 && error.to<=sql.length,key)
      fragments++
      continue
    }
    const a = await check(sql,key)
    assert.equal(a.statements.length,parsed.stmts.length,key)
    for (const [j,stmt] of a.statements.entries()) {
      if (!stmt.ast.SelectStmt) continue
      queries++
      const plan = planTrace(a,j)
      if (plan.reason) {
        const digest = createHash('sha256').update(stmt.sql).digest('hex')
        restricted[key+':'+(j+1)] = [digest,plan.reason]
      } else {
        const steps = a.steps.filter(s => a.scopes[s.scope].statement===j)
        assert.deepEqual(plan.sources.map(s=>s.id),steps.map(s=>s.id),key)
        assert.deepEqual(plan.sources.map(s=>s.kind),steps.map(s=>s.kind),key)
      }
    }
    const expected = census(parsed)
    assert.equal(a.scopes.length,expected.scopes,key)
    assert.equal(a.steps.filter(s=>s.kind==='join' && !s.side && s.expression?.JoinExpr).length,expected.joins,key)
    assert.ok(a.steps.filter(s=>s.kind==='frame').length>=expected.windows,key)
    if (parsed.stmts.every(s=>s.stmt.SelectStmt)) {
      assert.equal(a.steps.filter(s=>s.kind==='subquery').length,expected.links,key)
    }
    scopes += a.scopes.length
  }
}
if (process.argv.includes('--inventory')) {
  console.log(JSON.stringify(restricted,null,2))
  process.exit(0)
}
assert.deepEqual(restricted,JSON.parse(readFileSync('steps/restricted.json','utf8')),
  'Проверь, почему нельзя выполнить эти команды, и сверь перечень отказов.')
console.log('Отдельных выборок — %d, из них только для чтения текста — %d.',queries,Object.keys(restricted).length)
for (const kind of ['from','join','lateral','where','group','aggregate','having','window','frame',
  'select','values','subquery','cte','recursive','distinct','distinctOn','except','union','intersect',
  'order','limit','fetch','offset','lock','into']) assert.ok(kinds.has(kind),kind)
console.log('Разбор PostgreSQL 18. Блоков SQL — %d, отдельных фрагментов и шаблонов — %d, областей видимости — %d, видов шагов — %d.',
  total,fragments,scopes,kinds.size)
