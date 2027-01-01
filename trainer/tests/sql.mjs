import assert from 'node:assert/strict'
import './difference.mjs'
import './study.mjs'
import './diagram-model.mjs'
import {registerHooks} from 'node:module'
import {exportText} from '../src/features/results/lib/exportText.ts'
import {problemFor} from '../src/shared/sql/index.ts'

// Resolve the same public entry point Vite uses for the journal.
const hooks = registerHooks({resolve(id,context,next) {
  return next(id === '../../../shared/transactions' ? id+'/index.ts' : id,context)
}})
const {Database} = await import('../src/entities/database/model/database.ts')
hooks.deregister()

// PostgreSQL positions start at one within the submitted fragment. The
// editor's absolute offset counts the surrogate pair as two UTF-16 units.
const fragment = {sql: 'Я😀\n?', offset: 17}
const errorAt = position => problemFor({...fragment, answer: {error: {message: 'error', position}}})
assert.equal(errorAt(1).offset, 17)
assert.equal(errorAt(4).offset, 21)
assert.equal(errorAt(5).offset, 22)
assert.equal(errorAt(undefined), undefined)

// NULL, a literal \N and an empty string must remain distinguishable.
// Protect spreadsheet formulas in headers and cells, but keep negative decimals.
const grid = {
  columns: [{name: 'x'}, {name: '=y'}, {name: 'z'}],
  rows: [[null, '\\N', ''], ['-12.50', ' +1', 'a\t"b"\nc']],
}
assert.equal(exportText(grid, true),
  `"x","'=y","z"\r\n\\N,"\\N",""\r\n"-12.50","' +1","a\t""b""\nc"`)
assert.equal(exportText(grid, false),
  `x\t'=y\tz\r\n\\N\t"\\N"\t\r\n-12.50\t' +1\t"a\t""b""\nc"`)

// A terminated worker can still have a message queued. Deliver it while its
// replacement is busy and check that only the new worker can finish the run.
const workers = []
globalThis.window = {setTimeout, clearTimeout}
globalThis.Worker = class {
  constructor() { workers.push(this) }
  postMessage(request) { this.request = request }
  terminate() { this.terminated = true }
  send(data) { this.onmessage({data}) }
}
const db = new Database()
const [first] = workers
const ready = {version: 'test', locale: 'C', signatures: []}
assert.throws(() => db.run('SELECT 1'))
first.send({ready})
const pending = db.run('SELECT 1')
assert.deepEqual(first.request, {sql: 'SELECT 1', sandbox: false})
assert.throws(() => db.run('SELECT 2'))
db.start(true, 'cancelled')
assert.equal(first.terminated, true)
assert.equal((await pending).error.message, 'cancelled')
const second = workers[1]
second.send({ready})
const current = db.run('SELECT 2')
assert.deepEqual(second.request, {sql: 'SELECT 2', sandbox: true})
first.send({answer: {error: {message: 'stale'}}})
first.onerror({message: 'stale'})
assert.equal(db.state().phase, 'busy')
const answer = {grids: [], elapsed: 1, notices: []}
second.send({answer})
assert.deepEqual(await current, answer)
assert.equal(db.state().phase, 'ready')
console.log('SQL: позиция ошибки в выделении, CSV/TSV, перезапуск и поздние ответы Worker.')
