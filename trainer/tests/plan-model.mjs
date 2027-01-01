import assert from 'node:assert/strict'
import {changes, execution, matchPlans, measurement, moved, pairNodes, parsePlan} from '../src/features/results/model/plans.ts'
import {operation} from '../src/features/results/model/operations.ts'

import {limitRows} from '../src/shared/sql/index.ts'
import {explainSQL} from './step-api.mjs'

const doc = JSON.stringify([{Plan:{'Node Type':'Result',Output:['a'.repeat(24000)]}}])
const columns = [{name:'QUERY PLAN',type:'json'}]
assert.deepEqual(limitRows([[doc]],30000,columns).rows,[[doc]])
assert.ok(limitRows([[doc]],20000,columns).clipped)
assert.ok(limitRows([[doc]],30000).clipped)

const statement = "SELECT ';' AS разделитель"
for (const prefix of ['', 'EXPLAIN ANALYSE VERBOSE ', '/* запрет запуска */ EXPLAIN (ANALYZE, FORMAT JSON) ']) {
  const {command,sql} = await explainSQL(prefix + statement + '; -- конец',false)
  assert.equal(sql,statement)
  assert.equal(command,'EXPLAIN (FORMAT JSON) ' + statement)
}
assert.equal((await explainSQL('SELECT 1',true)).command,'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT 1')
for (const text of ['SELECT 1; /* ... */ DELETE FROM t','EXPLAIN SELECT 1; COMMIT;', 'BEGIN','-- пусто']) {
  await assert.rejects(explainSQL(text,false))
}

const parse = data => parsePlan({raw: typeof data === 'string' ? data : JSON.stringify(data), source: 'Тест'})
const root = (type, children = []) => ({'Node Type': type, Plans: children})
const scan = (name, type = 'Seq Scan') => ({'Node Type': type, 'Relation Name': name, Alias: name})
const workers = [{'Worker Number': 0, 'Actual Loops': 1, 'Actual Rows': 2, 'Shared Hit Blocks': 2}]
const source = [{Plan: {
  ...root('Gather Merge', [
    {...scan('a'), 'Actual Loops': 0, 'Actual Rows': 0, 'Actual Total Time': 0},
    {...scan('b'), 'Actual Loops': 1, 'Actual Rows': 0, 'Actual Total Time': 0},
    {...scan('c'), 'Actual Loops': 3, 'Actual Rows': 0, 'Actual Total Time': 0.1, 'Local Read Blocks': 7, Workers: workers},
  ]),
  'Workers Planned': 3, 'Workers Launched': 2, 'Plan Rows': 0, 'Future Field': {k: [null, 1, {a: 'abc'}]},
}, 'Execution Time': 0, Settings: {work_mem: '8MB'}}, {Plan: { ...root('New extension'), 'Unknown': true}}]

const run = parse(source)
assert.equal(run.error, undefined)
assert.deepEqual(run.documents, source)
assert.deepEqual(run.nodes.map(n => [n.id, n.depth, n.parent, n.position]), [
  [0, 0, undefined, 0], [1, 1, 0, 0], [2, 1, 0, 1], [3, 1, 0, 2], [4, 0, undefined, 1],
])
assert.deepEqual(parse({'QUERY PLAN': source}).documents, source)
assert.deepEqual(parse([{'QUERY PLAN': source}]).documents, source)
assert.deepEqual(parse([{'QUERY PLAN': JSON.stringify(source)}]).documents, source)
assert.deepEqual(parse({'QUERY PLAN': source, 'Plan': root('Result')}).documents[0]['QUERY PLAN'], source)
assert.deepEqual(parse(source[0]).documents, source.slice(0, 1))
const [estimate, never, empty, rounded] = run.nodes.map(n => n.fields)
assert.equal(measurement(estimate, 'Plan Rows'), 0)
assert.equal(measurement(estimate, 'Actual Rows'), undefined)
assert.equal(measurement(never, 'Actual Rows'), undefined)
assert.equal(measurement(never, 'Actual Total Time'), undefined)
assert.equal(measurement(never, 'Actual Loops'), 0)
assert.equal(measurement(empty, 'Actual Rows'), 0)
assert.equal(measurement(empty, 'Actual Total Time'), 0)
assert.equal(measurement(rounded, 'Actual Total Time'), 0.1)
assert.equal(measurement(rounded, 'Local Read Blocks'), 7)
assert.deepEqual(rounded.Workers, workers)
assert.match(execution(estimate), /Нет данных/)
assert.match(execution(never), /не выполнялся/)
assert.match(execution(empty), /вернул 0 строк/)
assert.match(execution(rounded), /среднем/)
assert.match(operation('Gather Merge'), /параллельн/)
for (const name of ['New extension', '__proto__', 'constructor', 'toString']) {
  assert.match(operation(name), /нет описания/)
}

for (const raw of ['[{"Plan":', '…', 'null', '[]', '{}', 'true', '["test"]',
  '[{"Plan":{"Node Type":"Result"}},{}]', '{"Plan":{"Plans":[]}}',
  ...[{'Node Type': 1}, {Plans: [42]}, {Plans: null}, {'Actual Loops': -1}, {'Actual Loops': 0.5},
    {'Plan Rows': false}, {'Shared Hit Blocks': '0'}, {Workers: [null]}, {Workers: [{} , {'Actual Rows': []}]}]
    .map(fields => JSON.stringify({Plan: {...root('Result'), ...fields}})),
]) {
  const failed = parse(raw)
  assert.ok(failed.error, raw)
  assert.equal(failed.input.raw, raw)
  assert.equal(failed.nodes.length, 0)
}

const first = parse({Plan: root('Hash Join', [scan('t'), root('Hash', [scan('s')])])}).nodes
const second = parse({Plan: root('Limit', [root('Hash Join', [
  root('Hash', [scan('s')]), {...scan('t', 'Index Scan'), 'Index Name': 'test'},
])])}).nodes
const matched = matchPlans(first, second, [])
assert.deepEqual([...matched.forward], [[0, 1], [1, 4], [2, 2], [3, 3]])
assert.equal(moved(first[0], second[1], matched.forward), true)
assert.equal(moved(first[1], second[4], matched.forward), true)
assert.equal(moved(first[3], second[3], matched.forward), false)
assert.equal(moved(first[3], second[3], new Map()), undefined)
assert.deepEqual(changes(first[1].fields, second[4].fields).map(c => c.key), ['Node Type', 'Index Name'])

const duplicates = parse({Plan: root('Append', [scan('t'), scan('t')])}).nodes
for (const [left, right] of [[first, duplicates], [duplicates, first], [duplicates, duplicates]]) {
  const {forward, ambiguousLeft, ambiguousRight} = matchPlans(left, right, [])
  assert.equal(forward.has(1), false)
  assert.ok(ambiguousLeft.has(1) && ambiguousRight.has(1))
}
let manual = pairNodes([], {left: 1, right: 2})
assert.equal(matchPlans(first, duplicates, manual).ambiguousRight.size, 0)
manual = pairNodes(manual, {left: 2, right: 1})
assert.deepEqual([...matchPlans(duplicates, duplicates, manual).forward], [[1, 2], [2, 1], [0, 0]])
manual = pairNodes(manual, {left: 2, right: 2})
assert.deepEqual(manual, [{left: 2, right: 2}])
assert.deepEqual([...matchPlans(duplicates, duplicates, manual).reverse], [[2, 2], [0, 0]])
assert.deepEqual([...matchPlans(first, second, [{left: 1, right: 3}]).forward], [[1, 3], [0, 1], [2, 2]])

const diff = changes(never, empty)
assert.equal(diff.find(c => c.key === 'Actual Loops').delta, 1)
assert.equal(diff.find(c => c.key === 'Actual Rows').delta, undefined)
assert.equal(diff.find(c => c.key === 'Actual Rows').after, 0)
assert.equal(changes({'Actual Total Time': 0.3}, {'Actual Total Time': 0.1})[0].delta, -0.2)
assert.deepEqual(changes({future: [null, {a: 1, b: 2}]}, {future: [null, {b: 2, a: 1}]}), [])
assert.equal(changes({future: [null, {a: 1, b: 2}]}, {future: [null, {b: 3, a: 1}]})[0].key, 'future')
assert.equal(changes(JSON.parse('{"__proto__":"data"}'), {})[0].after, undefined)

// An unusually deep plan should not overflow the call stack.
const depth = 5000
const deep = parse('{"Plan":' + '{"Node Type":"Result","Plans":['.repeat(depth) +
  '{"Node Type":"Result"}' + ']}'.repeat(depth) + '}')
assert.equal(deep.nodes.at(-1).depth, depth)
console.log('Планы EXPLAIN. Проверены дерево, показатели, ошибки, однозначные и ручные пары узлов.')
