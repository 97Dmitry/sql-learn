// Read reviewed result sets, never SQL. No access to a database or course files.
import {readFileSync} from 'node:fs'
import {resultHashes} from '../trainer/src/entities/course/model/offline.ts'
import {limitRows} from '../trainer/src/shared/sql/index.ts'

function requireInput(ok) {
  if (!ok) throw new Error()
}

async function rule(input) {
  const {columns, variants, decimal, keys} = input
  requireInput(Object.keys(input).every(k => ['columns','variants','decimal','keys'].includes(k)))
  requireInput(Array.isArray(columns) && columns.length && new Set(columns).size === columns.length &&
    columns.every(c => typeof c === 'string' && /^[a-z][a-z0-9_]*$/.test(c)))
  for (const indices of [decimal, keys]) {
    if (indices === undefined) continue
    requireInput(Array.isArray(indices) && indices.length && new Set(indices).size === indices.length &&
      indices.every(i => Number.isInteger(i) && i >= 0 && i < columns.length))
  }
  requireInput(Array.isArray(variants) && variants.length)
  const count = variants[0].length
  const bags = new Set()
  const orders = new Set()
  for (const rows of variants) {
    requireInput(Array.isArray(rows) && rows.length === count &&
      rows.every(row => Array.isArray(row) && row.length === columns.length &&
        row.every(cell => cell === null || typeof cell === 'string')))
    requireInput(!limitRows(rows).clipped)
    const {bag, order} = await resultHashes(rows, {decimal, keys})
    requireInput(!bags.has(bag) || (order && !orders.has(order)))
    bags.add(bag)
    if (order) orders.add(order)
    // Independent membership tests must never admit an unreviewed combination.
    requireInput(bags.size === 1 || orders.size <= 1)
  }
  return {columns, count, bags: [...bags], decimal, keys, orders: keys && [...orders]}
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  requireInput(Array.isArray(input) && input.length)
  const output = []
  for (const entry of input) output.push(await rule(entry))
  console.log(JSON.stringify(output))
} catch {
  // JSON parse errors can include the original data.
  console.error('Проверьте формат и размеры выдач, повторы вариантов и совместимость порядков с составом строк.')
  process.exitCode = 1
}
