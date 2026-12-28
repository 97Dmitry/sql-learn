// Synthetic examples only. Keep approved answers out of the repository.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile} from 'node:fs/promises'
import {discrepancy} from '../src/entities/course/model/offline.ts'

const fingerprint = data => createHash('sha256').update(JSON.stringify(data)).digest('hex')
const bag = rows => fingerprint(rows.map(r => JSON.stringify(r)).sort())
const columns = ['code', 'price', 'optional']
const a = ['x','12.5',null]
const b = ['y','12.5','']
const c = ['z','9999999999999999999999.9','☃']
const rule = {
  columns, count: 4, bags: [bag([a,a,b,c]), bag([a,b,b,c])], keys: [1],
  order: fingerprint([a,a,b,c].map(r => [r[1]])),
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
assert.match(await discrepancy(rule,{...grid([a,a,b,c]),columns:columns.toReversed().map(name=>({name}))}), /Столбец/)
const {checks,parts} = JSON.parse(await readFile(new URL('../offline.json',import.meta.url),'utf8'))
assert.equal(Object.keys(checks).length,46)
assert.deepEqual(Object.keys(parts).sort(),[1,2,3,4,5,6].map(n => `15.08.01.0${n}`))
assert.deepEqual(Object.keys(parts).sort().map(k => parts[k].length),[1,4,4,2,1,1])
const sample = [['a','10.00'],['b','8.00']]
const report = {columns:['code','net'],count:2,bags:[bag(sample)]}
const section = rows => ({rows,count:rows.length,columns:report.columns.map(name => ({name}))})
assert.equal(await discrepancy(report,section(sample.toReversed())), '')
assert.match(await discrepancy(report,section([['a','10.01'],['b','7.99']])), /значения/)
assert.match(await discrepancy(report,section([['a','10'],['b','8']])), /значения/)
console.log('Сверка: порядок, равенства, дубликаты, точные числа, NULL, неполный результат, 13 выдач проекта.')
