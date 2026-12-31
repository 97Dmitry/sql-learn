import assert from 'node:assert/strict'
import {compareGrids} from '../src/features/results/model/difference.ts'

const grid = (rows, names = ['id', 'value']) => ({
  columns: names.map(name => ({name, type: 'text'})),
  rows, count: rows.length, clipped: false, command: 'SELECT',
})
const pair = [['1', 'a'], ['2', 'b']]
const a = grid(pair)
const b = grid([...pair].reverse())
const empty = grid([])

// Names are metadata. Identity is positional, even for repeated headers.
const renamed = compareGrids(a, grid(pair, ['id', 'id']))
assert.deepEqual(renamed.columns, [1])
assert.deepEqual(renamed.rows.changes, [])
assert.deepEqual(compareGrids(empty, empty).rows.moved, [])
assert.equal(compareGrids(a, empty).rows.removed, 2)
assert.equal(compareGrids(empty, b).rows.added, 2)
assert.equal(compareGrids(a, grid([], [])).reason, 'no-table')
assert.equal(compareGrids(a, grid([], ['id'])).reason, 'width')
const incompatible = grid(pair)
incompatible.columns[1].type = 'bigint'
assert.equal(compareGrids(a, incompatible).reason, 'types')
for (const partial of [{...a, clipped: true}, {...a, count: 3}, grid([['x']])]) {
  for (const result of [compareGrids(partial, a), compareGrids(a, partial)]) {
    assert.equal(result.reason, 'incomplete')
    assert.equal(result.rows, undefined)
  }
}

const reordered = compareGrids(a, b).rows
assert.deepEqual(reordered.changes, [])
assert.deepEqual(reordered.moved, [{left: 0, right: 1}, {left: 1, right: 0}])
const repeated = grid([pair[0], ...pair])
const deleted = compareGrids(repeated, a).rows
assert.equal(deleted.removed, 1)
assert.equal(deleted.added, 0)
assert.deepEqual(deleted.changes[0].left, [0, 1])
assert.deepEqual(deleted.changes[0].right, [0])
assert.deepEqual(deleted.moved, [])
assert.deepEqual(compareGrids(a, grid([['0', 'z'], ...pair])).rows.moved, [])

// A row key matches on the full tuple. A repeated key on either side keeps
// all occurrences, including unchanged ones, instead of guessing pairs.
const names = ['tenant', 'id', 'price', 'memo']
const x = grid([['a', '1', '9007199254740992', null], ['a', '2', '12.00', ''], ['b', '1', '10', '']], names)
const y = grid([['a', '2', '12.00', ''], ['a', '1', '9007199254740993', ''], ['b', '1', '10', 'NULL']], names)
const keyed = compareGrids(x, y, [0, 1]).rows
assert.equal(keyed.edited, 2)
assert.equal(keyed.ambiguous, 0)
assert.deepEqual(keyed.changes.map(c => [c.left, c.right, c.fields]), [[[0], [1], [2,3]], [[2], [2], [3]]])
assert.deepEqual(keyed.moved, reordered.moved)
for (const [lhs, rhs] of [[a, repeated], [repeated, a]]) {
  const dup = compareGrids(lhs, rhs, [0]).rows
  assert.equal(dup.ambiguous, 1)
  assert.equal(dup.edited, 0)
  assert.equal(dup.changes[0].left.length + dup.changes[0].right.length, 3)
}
const ambiguous = compareGrids(x, y, [0]).rows
assert.equal(ambiguous.edited, 1)
assert.equal(ambiguous.ambiguous, 1)
assert.deepEqual(ambiguous.changes.filter(c => c.ambiguous).map(c => [c.left, c.right]),
  [[[0], []], [[], [1]], [[1], [0]]])
const special = grid([[null, '1'], [null, '2'], ['NULL', '1'], ['', '1'], ['a|b', 'c'], ['a', 'b|c']])
assert.equal(compareGrids(special, special, [0]).rows.ambiguous, 1)
assert.equal(compareGrids(special, special, [0, 1]).rows.ambiguous, 0)
assert.equal(compareGrids(grid([['a','10.00']]), grid([['a','10.0']]), [0]).rows.edited, 1)
console.log('Сравнение выдач, порядка, повторов, ключей и неполных результатов.')
