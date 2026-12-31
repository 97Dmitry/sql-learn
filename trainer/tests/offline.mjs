// Synthetic examples only. Keep approved answers out of the repository.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {compareObservation} from '../src/entities/course/model/observation.ts'
import {checkTrial, discrepancy} from '../src/entities/course/model/offline.ts'
import {limitRows} from '../src/shared/sql/index.ts'

const fingerprint = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')
const bag = rows => fingerprint(rows.map(r => JSON.stringify(r)).sort())
const columns = ['code', 'price', 'optional']
const a = ['x','12.5',null]
const b = ['y','12.5','']
const c = ['z','9999999999999999999999.9','☃']
const rule = {
  columns, count: 4, bags: [bag([a,a,b,c]), bag([a,b,b,c])], keys: [1], decimal: [1],
  orders: [fingerprint([a,a,b,c].map(r => [r[1]]))],
}
const grid = rows => ({rows, count: rows.length, columns: columns.map(name => ({name}))})
for (const rows of [[a,a,b,c],[b,a,b,c],[b,a,['x','12.500',null],c]]) {
  assert.equal(await discrepancy(rule,grid(rows)), '')
}
assert.match(await discrepancy(rule,grid([c,a,a,b])), /порядок/)
assert.match(await discrepancy(rule,grid([a,a,a,c])), /значения/)
assert.match(await discrepancy(rule,grid([a,a,b])), /меньше/)
assert.match(await discrepancy(rule,grid([a,a,b,c,c])), /больше/)
assert.match(await discrepancy(rule,grid([a,a,['y','12.5',null],c])), /значения/)
assert.match(await discrepancy(rule,grid([a,a,b,['z','9999999999999999999999.8','☃']])), /значения/)
assert.match(await discrepancy(rule,{...grid([a,a,b,c]),clipped:true}), /сокращён/)
assert.match(await discrepancy(rule,{...grid([a,a,b]),count:4}), /сокращён/)
assert.match(await discrepancy(rule,grid([a,a,b,c.slice(0,2)])), /сокращён/)
assert.match(await discrepancy({...rule,decimal:undefined},grid([a,a,['y','12.50',''],c])), /значения/)
assert.match(await discrepancy(rule,{...grid([a,a,b,c]),columns:columns.toReversed().map(name=>({name}))}), /Столбец/)
// A trial has its own allowed results for each input. A user-provided
// control query compares multiplicity and only the specified order keys.
const fixed = {inputs:[{rules:[rule]},{rules:[{columns,count:0,bags:[bag([])]},rule]}]}
assert.equal(await checkTrial(fixed,0,grid([b,a,a,c])), '')
assert.equal(await checkTrial(fixed,1,grid([])), '')
assert.equal(await checkTrial(fixed,1,grid([a,b,b,c])), '')
assert.ok(await checkTrial(fixed,0,grid([])))
assert.ok(await checkTrial(fixed,0,{...grid([a,a,b,c]),clipped:true}))
const named = {...grid([a,a,b,c]),columns:columns.toReversed().map(name=>({name}))}
assert.ok(await checkTrial(fixed,0,named))
assert.equal(await checkTrial({...fixed,ignoreNames:true},0,named),'')
const witness = {inputs:[{rules:[{...rule,bags:rule.bags.slice(0,1)}],proof:[a,a,b,c].map(r=>bag([r]))}]}
assert.doesNotMatch(await checkTrial(witness,0,{columns:[{name:'wrong'}],rows:[['wrong']],count:1}), /строку №/)
assert.match(await checkTrial(witness,0,grid([a,a,a,c])), /№3.+чаще, чем в контрольной выборке/)
assert.match(await checkTrial(witness,0,grid([a,a,[...b.slice(0,2),null],c])), /№3.+В контрольной выборке такой строки нет/)
const unknown = {inputs:[{}]}
assert.equal(await checkTrial(unknown,0,grid([a])),undefined)
assert.equal(await checkTrial(unknown,0,grid([b,a]),grid([a,b])), '')
assert.ok(await checkTrial(unknown,0,grid([b,b]),grid([a,b])))
assert.ok(await checkTrial(unknown,0,grid([b,a]),{...grid([a,b]),clipped:true}))
assert.match(await checkTrial({...unknown,controlKeys:[0]},0,grid([b,a]),grid([a,b])), /порядок/)
assert.equal(await checkTrial({...unknown,controlKeys:[1]},0,grid([b,a]),grid([a,b])), '')
const equality = {inputs:[{rules:[{columns,count:1}]}],equal:[0,1]}
assert.equal(await checkTrial(equality,0,grid([['1','1',null]])), '')
assert.ok(await checkTrial(equality,0,grid([[null,null,'1']])))
assert.ok(await checkTrial(equality,0,grid([a])))
const names = ['tx','stmt','observed']
const clock = {inputs:[{rules:[{columns:names,count:1}]}],clock:true}
const times = (values, type='timestamp with time zone') => ({
  ...grid([values]), columns:names.map(name=>({name,type})),
})
assert.equal(await checkTrial(clock,0,times(['01','01','02'])), '')
assert.ok(await checkTrial(clock,0,times(['02','01','02'])))
assert.ok(await checkTrial(clock,0,times(['01','01','02'],'text')))
assert.equal(compareObservation('SQLSTATE 42P01','42p01'),true)
assert.equal(compareObservation('SQLSTATE 22012','SQLSTATE 23505'),false)
assert.equal(compareObservation('> 9007199254740992','9007199254740993'),true)
assert.equal(compareObservation('<= -0,25','-0.24999'),false)
assert.equal(compareObservation('1.0','1,00'),true)
assert.equal(compareObservation('> 1','2 мс'),undefined)
assert.equal(compareObservation('План изменился','нет'),undefined)
const {checks,parts,practices} = JSON.parse(await readFile(new URL('../offline.json',import.meta.url),'utf8'))
const project = Object.keys(parts).filter(id => id.startsWith('15.08.')).sort()
assert.deepEqual(project,[1,2,3,4,5,6].map(n => `15.08.01.0${n}`))
assert.deepEqual(project.map(k => parts[k].length),[1,4,4,2,1,1])
const active = [...Object.keys(checks),...Object.keys(parts)]
assert.equal(new Set(active).size,active.length)
assert.deepEqual([...new Set(active.map(k => k.slice(0,8)))].sort(), Object.keys(practices).sort())
assert.equal(Object.keys(practices).length,49)
assert.equal(Object.keys(checks).length,484)
assert.equal(Object.keys(parts).length,105)
const coverage = {}
for (const id of active) {
  const count = coverage[id.slice(0,2)] ??= [0,0]
  count[0]++
  count[1] += parts[id]?.length ?? 1
}
assert.deepEqual(coverage, {
  '01':[114,120], '02':[99,108], '03':[66,70], '04':[81,96],
  '05':[83,95], '06':[57,69], '07':[83,98], '15':[6,13],
})
assert.deepEqual(checks['01.05.01.03'].keys,[1])
assert.equal(checks['01.07.01.09'].bags.length,80)
assert.equal(parts['03.04.01.05'][0].orders.length,4)
assert.equal(checks['07.02.01.07'].orders.length,4)
const frames = ['02','03','08'].map(n => checks[`07.03.01.${n}`])
assert.ok(frames.every(rule => rule.count === 13))
assert.equal(new Set(frames.flatMap(rule => rule.bags)).size,3)
for (let lesson=1;lesson<=6;lesson++) {
  const practice = `01.0${lesson}.01.`
  assert.equal(active.filter(id => id.startsWith(practice)).length,16)
  assert.equal(parts[practice+'16'].length,2)
}
assert.ok(!active.includes('01.07.01.16') && !active.includes('01.07.01.20'))
// New foundation tasks must exercise distinct results on the course data.
// A single task can explicitly compare two orderings of the same rows.
const foundations = new Map()
for (const id of active.filter(id => id.startsWith('01.'))) {
  for (const output of parts[id] ?? [checks[id]]) {
    if (!output.count) continue
    for (const hash of output.bags) {
      const previous = foundations.get(hash)
      assert.ok(!previous || previous === id, `Совпали строки заданий ${previous} и ${id}`)
      foundations.set(hash,id)
    }
  }
}
const [byOutput,byInput] = parts['01.05.01.16']
assert.deepEqual(byInput.bags,byOutput.bags)
assert.deepEqual([byOutput.keys,byInput.keys],[[0],[0]])
assert.notDeepEqual(byInput.orders,byOutput.orders)
const sample = [['a','10.00'],['b','8.00']]
const report = {columns:['code','net'],count:2,bags:[bag(sample)]}
const section = rows => ({rows,count:rows.length,columns:report.columns.map(name => ({name}))})
assert.equal(await discrepancy(report,section(sample.toReversed())), '')
assert.match(await discrepancy(report,section([['a','10.01'],['b','7.99']])), /значения/)
assert.match(await discrepancy(report,section([['a','10'],['b','8']])), /значения/)
const empty = {columns:['code','net'],count:0,bags:[bag([])]}
assert.equal(await discrepancy(empty,section([])), '')
assert.match(await discrepancy(empty,section([[null,null]])), /больше/)
const script = fileURLToPath(new URL('../../scripts/fingerprint-results.mjs',import.meta.url))
const run = input => spawnSync(process.execPath,['--experimental-strip-types',script],{input,encoding:'utf8'})
const source = {columns,variants:[[a,a,b,c],[a,b,b,c]],keys:[1],decimal:[1]}
const alternate = {columns,variants:[[a,b,c],[b,a,c]],keys:[0]}
const result = run(JSON.stringify([source,{columns:empty.columns,variants:[[]]},alternate]))
assert.equal(result.status,0,result.stderr)
const [first,second,ordered] = JSON.parse(result.stdout)
assert.deepEqual([first,second],[rule,empty])
assert.deepEqual(ordered.orders,alternate.variants.map(rows => fingerprint(rows.map(r => [r[0]]))))
for (const rows of alternate.variants) assert.equal(await discrepancy(ordered,grid(rows)), '')
assert.match(await discrepancy(ordered,grid([a,c,b])),/порядок/)
assert.match(await discrepancy(ordered,grid([a,a,c])),/значения/)
const full = [['x','12','ы'.repeat(16384)]]
assert.equal(run(JSON.stringify([{...source,variants:[full]}])).status,0)
const firstGrid = limitRows([[null,'абв']],6)
assert.equal(firstGrid.budget,2)
assert.deepEqual(limitRows([['abc']],firstGrid.budget).rows,[['ab…']])
for (const bad of [
  {sql:'private_marker'}, {decimal:[true]}, {keys:[2,2]}, {keys:[3]}, {columns:['code','code','x']},
  {variants:[[a],[b,b]]}, {variants:[[a,b],[a,b]]}, {variants:[[a,c],[c,b]]},
  {variants:[[['private_marker',12.5,null]]]}, {variants:[[a.slice(0,2)]]},
  {variants:[Array(501).fill(a)]}, {variants:[[['x','12','ы'.repeat(16385)]]]},
  {variants:[Array(62).fill(full[0])]}, {variants:[[a,b],[b,a]]},
]) {
  const error = run(JSON.stringify([source,{...source,...bad}]))
  assert.equal(error.status,1)
  assert.equal(error.stdout,'')
  assert.doesNotMatch(error.stderr,/private_marker/)
}
assert.doesNotMatch(run('{"private_marker":').stderr,/private_marker/)
console.log(`Сверка: ${active.length} заданий. Проверены порядок, варианты, дубликаты, точность, NULL, неполный вывод и подготовка правил.`)
