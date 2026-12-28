// Compare the shipped PostgreSQL worker with the very same reviewed,
// read-only examples used in the native PostgreSQL course checks.
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {launch} from './app.mjs'

const jobs = JSON.parse(execFileSync('python3', ['../scripts/check-lecture-examples.py', '--json'], {encoding: 'utf8'}))
// Only server activity and transport metadata differ. New exceptions must
// be explained in the lecture and explicitly reviewed here.
assert.deepEqual(jobs.filter(j => j[3] !== null).map(j => j[0]), [
  'course/module-10/lesson-06-observation/lecture/01-activity.md:1',
  'course/module-14/lesson-02-connections/lecture/01-routing.md:1',
  'course/module-14/lesson-07-observability/lecture/01-now.md:1',
])
await launch(async ({page}) => {
  const url = page.workers().find(w => w.url().includes('postgres.worker'))?.url()
  assert.ok(url)
  const {diff, version, locale} = await page.evaluate(async ({url, jobs}) => {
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
    const diff = []
    for (const [key, sql, native, browser] of jobs) {
      const expected = browser ?? native
      const result = receive()
      worker.postMessage({sql, sandbox: false})
      const {answer} = await result
      const rows = answer.grids[0]?.rows
      const got = answer.error ? `${answer.error.code}: ${answer.error.message}` :
        rows.length ? rows.map(r => r.map(x => x ?? '∅').join(' │ ')).join('\n') : '(0 строк)'
      if (got !== expected) diff.push({key, expected: expected.slice(0, 220), got: got.slice(0, 220)})
    }
    worker.terminate()
    return {...ready, diff}
  }, {url, jobs})
  console.log(`PostgreSQL ${version} (${locale}), примеров: ${jobs.length}, из них 3 с отдельным выводом для PGlite. Расхождений: ${diff.length}.`)
  if (diff.length) console.log(diff.slice(0, 12))
  assert.equal(diff.length, 0)
})
