// Compare the packaged PostgreSQL worker against the same reviewed read-only
// examples as the native PostgreSQL course checks. No extracted example can
// reach either database until the course script has verified the manifest.
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {launch} from './app.mjs'
import {checkNative} from './native-steps.mjs'
import {analyzeSQL, planTrace, decodeTrace} from './step-api.mjs'

const jobs = JSON.parse(execFileSync('python3', ['../scripts/check-lecture-examples.py', '--json'], {encoding:'utf8'}))
assert.deepEqual(jobs.filter(j => j[3] !== null).map(j => j[0]), [
  'course/module-10/lesson-06-observation/lecture/01-activity.md:1',
  'course/module-14/lesson-02-connections/lecture/01-routing.md:1',
  'course/module-14/lesson-07-observability/lecture/01-now.md:1',
])

const plans = []
for (const [key,sql] of jobs) {
  const analysis = await analyzeSQL(sql)
  assert.equal(analysis.error,undefined,key)
  assert.equal(analysis.statements.length,1,key)
  const plan = planTrace(analysis)
  plans.push({plan, ordered:!!analysis.scopes[0].ast.sortClause, count:analysis.steps.length})
}

const diff = []
function compare(engine,i,actual,packets) {
  const {plan,ordered,count} = plans[i]
  const [key,,native,browser] = jobs[i]
  try {
    assert.ok(!actual.error,actual.error)
    const expected = engine === 'PGlite' ? browser ?? native : native
    const text = actual.rows.length ? actual.rows.map(r => r.map(x => x ?? '∅').join(' │ ')).join('\n') : '(0 строк)'
    assert.equal(text,expected,'Выдача отличается от примера в лекции')
    assert.ok(!plan.reason,plan.reason)
    assert.ok(!packets.error,packets.error)
    const stages = decodeTrace(plan,packets)
    assert.equal(stages.length,count,'Число шагов')
    const last = stages.at(-1).grid
    assert.ok(!last.clipped && !actual.clipped,'Результат показан частично')
    const rows = a => ordered ? a : a.map(row=>JSON.stringify(row)).sort()
    assert.deepEqual(rows(last.rows),rows(actual.rows))
    assert.deepEqual(last.columns.map(c=>c.name),actual.columns.map(c=>c.name))
  } catch (e) {
    diff.push({engine,i,key,issue:e.message.slice(0,320)})
  }
}
await launch(async ({page}) => {
  const url = page.workers().find(w => w.url().includes('postgres.worker'))?.url()
  assert.ok(url)
  const session = await page.evaluateHandle(async url => {
    const worker = new Worker(url, {type: 'module'})
    function receive() {
      return new Promise((resolve, reject) => {
        const id = setTimeout(() => reject(Error('Worker timeout')), 30000)
        worker.onmessage = e => {clearTimeout(id); resolve(e.data)}
        worker.onerror = e => {clearTimeout(id); reject(Error(e.message))}
      })
    }
    const {ready, fatal} = await receive()
    if (fatal) throw Error(fatal)
    return {
      ready, worker,
      async run(sql) {
        if (!sql) return null
        const result = receive()
        worker.postMessage({sql,sandbox:false})
        const {answer} = await result
        return answer.error ? {error:answer.error.code + ' ' + answer.error.message} : answer.grids[0]
      },
    }
  },url)
  for (let start=0;start<jobs.length;start+=12) {
    const batch = jobs.slice(start,start+12).map(([,sql],j)=>[sql,plans[start+j].plan.sql])
    const results = await session.evaluate(async ({run},batch)=>{
      const output = []
      for (const [sql,trace] of batch) output.push([await run(sql), await run(trace)])
      return output
    },batch)
    results.forEach(([direct,trace],j)=>compare('PGlite',start+j,direct,trace))
  }
  const {version,locale} = await session.evaluate(({ready,worker})=>{worker.terminate();return ready})
  console.log('PGlite %s (%s). Сравнили итог разбора с прямым выполнением %d примеров. Расхождений — %d.',
    version,locale,jobs.length,diff.length)
})
if (process.env.COURSE_CONTAINER) {
  const n = diff.length
  checkNative(jobs,plans,compare)
  console.log('PostgreSQL 18. Сравнили итог разбора с прямым выполнением %d примеров. Расхождений — %d.',
    jobs.length,diff.length-n)
} else {
  console.log('Проверка PostgreSQL 18 пропущена. Для одноразового стенда задай COURSE_CONTAINER=sql-learn-verify-postgres.')
}
for (const issue of diff) console.error(JSON.stringify(issue))
assert.equal(diff.length,0)
