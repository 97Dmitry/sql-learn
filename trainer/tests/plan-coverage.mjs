import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync, globSync, readFileSync} from 'node:fs'
import {PGlite} from '@electric-sql/pglite'
import {parse} from 'libpg-query'
import {changes, matchPlans, measurement, parsePlan} from '../src/features/results/model/plans.ts'
import {operation} from '../src/features/results/model/operations.ts'

// The inventory comes from public sources and the shipped reader. Never walk
// the whole course tree: local submissions and reviews do not belong here.
if (!existsSync('public/bundle/course.json')) {
  execFileSync('python3', ['../scripts/build-trainer-course.py'], {stdio:'inherit'})
}
const {docs} = JSON.parse(readFileSync('public/bundle/course.json', 'utf8'))
const files = globSync(['course/module-*/lesson-*/lecture/*.md', 'course/module-*/lesson-*/practices/practice-*.md',
  'course/module-*/lesson-*/summary.md', 'course/module-*/lesson-*/topics.md', 'course/module-*/README.md',
  'course/reference/**/*.md', 'course/labs/**/*.md', 'README*.md', 'trainer/README*.md'], {cwd: '..'})
const planText = /(?:\bcost=\d+\.?\d*\.\.|\bactual (?:time|rows)=|\bnever executed\b|^\s*-> +[A-Z]|^\s*(?:\w+ )*Scan on )/m
const planJSON = /"Node Type"\s*:|"Plan"\s*:\s*{/
function examples(text) {
  const found = []
  const prose = text.replaceAll('\r\n', '\n').replace(
    /^[ \t]*(?:\x60{3}|~{3})([\w-]*)[^\n]*\n([\s\S]*?)^[ \t]*(?:\x60{3}|~{3})/gm, (_, language, body) => {
      if (/^(?:sql|pgsql|postgresql|psql)$/i.test(language) && /\bEXPLAIN\b/i.test(body)) found.push(['block', body])
      else if (planJSON.test(body)) found.push(['json', body])
      else if (planText.test(body)) found.push(['text', body])
      else if (/^\s*EXPLAIN\b/im.test(body)) found.push(['block', body])
      return ''
    })
  for (const [_, inline] of prose.matchAll(/\x60([^\x60\n]*\bEXPLAIN\b[^\x60\n]*)\x60/gi)) {
    if (!/^\s*EXPLAIN\b/i.test(inline)) continue
    const option = /^\s*EXPLAIN\s*(?:\([^)]*\)|(?:ANALYZE|VERBOSE|\s)*)\s*$/i.test(inline)
    found.push([option ? 'notation' : 'inline', inline])
  }
  return found
}
const inventory = new Map(Object.entries(docs).filter(([id]) => /\.(?:md|sql)$/i.test(id))
  .map(([id, body]) => [id, examples(id.endsWith('.sql') ? '\x60\x60\x60sql\n' + body + '\n\x60\x60\x60' : body)]))
for (const file of files) {
  const id = file.replaceAll('\\', '/')
  const entries = examples(readFileSync('../' + file, 'utf8'))
  if ((entries.length && id.includes('/lecture/')) || inventory.has(id)) assert.deepEqual(inventory.get(id), entries, id)
  inventory.set(id, entries)
}

const expected = new Map()
const commands = []
const displays = []
for (const [file, entries] of inventory) {
  for (const [index, [kind, body]] of entries.entries()) {
    const key = file + '#' + (index + 1)
    if (kind === 'json' || kind === 'text') {
      displays.push({key, body, kind})
      expected.set(key, kind)
      continue
    }
    // Parse the entire block, including EXPLAIN after setup commands. Course
    // SQL is never sent to the database, even if it is a simple SELECT.
    const tree = await parse(kind === 'notation' ? body + ' SELECT 1' : body)
    const statements = tree.stmts.filter(s => s.stmt.ExplainStmt)
    if (/^\s*EXPLAIN\b/im.test(body)) assert.ok(statements.length, key)
    for (const [i, {stmt}] of statements.entries()) {
      const id = key + '/' + (i + 1)
      expected.set(id, kind)
      commands.push({key:id, body, kind, explain:stmt.ExplainStmt})
    }
  }
}

const covered = new Map()
function check(key, kind, raw, sql) {
  const run = parsePlan({raw, source:key, sql})
  assert.ok(!run.error && run.nodes.length, key + ': ' + run.error)
  assert.equal(run.input.raw, raw, key)
  assert.equal(run.input.sql, sql, key)
  let n = 0
  function visit(fields, parent, position) {
    const node = run.nodes[n++]
    assert.equal(node.type, fields['Node Type'], key)
    assert.equal(node.parent, parent, key)
    assert.equal(node.position, position, key)
    assert.deepEqual(node.fields, fields, key)
    if (kind !== 'json') assert.doesNotMatch(operation(node.type), /нет описания этой операции/, key + ': ' + node.type)
    for (const [i, child] of (fields.Plans || []).entries()) visit(child, node.id, i)
  }
  const doc = JSON.parse(raw)
  for (const [index, item] of (Array.isArray(doc) ? doc : [doc]).entries()) visit(item.Plan, undefined, index)
  assert.equal(n, run.nodes.length, key)
  const {forward, ambiguousLeft} = matchPlans(run.nodes, run.nodes, [])
  assert.equal(forward.size + ambiguousLeft.size, n, key)
  assert.ok(!covered.has(key), key)
  covered.set(key, kind)
  return run
}

// Printed plans in the lectures are excerpts, not JSON. Build test inputs
// from their visible topology and measurements. Keep this adapter out of
// the production parser, which must reject plain text and preserve it.
function printed(body, key) {
  const parents = []
  let root
  for (const line of body.trimEnd().split('\n')) {
    if (!line.trim()) continue
    if (!root || /^\s*-> /.test(line)) {
      const depth = line.search(/\S/)
      const type = line.trim().replace(/^->\s*/, '').split(/  +| on | \(| (?:rows|cost)=/)[0].trim()
      const fields = {'Node Type': type === 'HashAggregate' ? 'Aggregate' : type}
      if (!root) root = fields
      else {
        while (parents.length && parents.at(-1).depth >= depth) parents.pop()
        assert.ok(parents.length, key + ': ' + line)
        ;(parents.at(-1).fields.Plans ??= []).push(fields)
      }
      parents.push({depth, fields})
    }
    const fields = parents.at(-1).fields
    const values = {'Plan Rows': /(?<!actual )\brows=([\d.]+)/, 'Actual Rows': /actual rows=([\d.]+)/,
      'Actual Loops': /\bloops=(\d+)/, 'Shared Hit Blocks': /\bhit=(\d+)/}
    for (const [name, pattern] of Object.entries(values)) {
      const match = line.match(pattern)
      if (match) fields[name] = Number(match[1])
    }
  }
  return JSON.stringify([{Plan:root}])
}
for (const {key, body, kind} of displays) {
  const raw = kind === 'json' ? body : printed(body, key)
  const run = check(key, kind, raw)
  if (kind === 'text') {
    assert.equal(run.nodes.length, 1 + [...body.matchAll(/^\s*-> /gm)].length, key)
    const invalid = parsePlan({raw:body, source:key})
    assert.ok(invalid.error && invalid.input.raw === body, key)
  }
}

// Only constant options can reach pg.exec. The query and its input data are
// independent of every example, including EXPLAIN EXECUTE and GENERIC_PLAN.
const flags = {analyze:'ANALYZE', verbose:'VERBOSE', generic_plan:'GENERIC_PLAN', costs:'COSTS',
  timing:'TIMING', buffers:'BUFFERS', summary:'SUMMARY', settings:'SETTINGS', wal:'WAL', memory:'MEMORY'}
function options(explain, key) {
  const values = {}
  for (const {DefElem: {defname, arg}} of explain.options || []) {
    if (defname === 'format') continue
    assert.ok(Object.hasOwn(flags, defname), key + ': ' + defname)
    const value = arg?.String?.sval ?? 'on'
    assert.match(value, /^(on|off|true|false|1|0)$/, key)
    values[defname] = /^(on|true|1)$/.test(value)
  }
  return values
}
const samples = new Map()
const pg = new PGlite()
try {
  for (const {key, kind, body, explain} of commands) {
    const opt = options(explain, key)
    const mode = ['FORMAT JSON', ...Object.keys(flags).filter(name => name in opt)
      .map(name => flags[name] + (opt[name] ? ' ON' : ' OFF'))].join(', ')
    if (!samples.has(mode)) {
      const [grid] = await pg.exec('EXPLAIN (' + mode + ') SELECT x, count(*) FROM (VALUES(3),(2),(3),(1)) v(x) GROUP BY x ORDER BY x LIMIT 2')
      samples.set(mode, JSON.stringify(grid.rows[0]['QUERY PLAN']))
    }
    const run = check(key, kind, samples.get(mode), body)
    const analyzed = !!opt.analyze
    const before = run.nodes[0].fields
    assert.equal('Plan Rows' in before, opt.costs !== false, key)
    assert.equal('Actual Loops' in before, analyzed, key)
    assert.equal('Actual Total Time' in before, analyzed && opt.timing !== false, key)
    assert.equal('Shared Hit Blocks' in before, opt.buffers ?? analyzed, key)
    assert.equal(measurement(before, 'Actual Rows'), analyzed ? 2 : undefined, key)
    assert.equal('Settings' in run.documents[0], !!opt.settings, key)
    const after = {...before, 'Plan Rows': (before['Plan Rows'] ?? 0) + 1}
    const diff = changes(before, after)
    assert.equal(diff.length, 1, key)
    assert.equal(diff[0].key, 'Plan Rows', key)
  }
} finally {await pg.close()}

assert.deepEqual(covered, expected)
const count = kind => [...covered.values()].filter(type => type === kind).length
// Guard against accidentally narrowing the discovery patterns.
assert.ok(count('block') >= 28 && count('inline') >= 3 && count('text') >= 6 && count('notation') > 0)
console.log('Планы курса. Проверено %d из %d. EXPLAIN в блоках SQL — %d, в строках — %d, обозначений режимов — %d, текстовых планов — %d, JSON — %d. Режимов PGlite на контрольной выборке — %d.',
  covered.size, expected.size, count('block'), count('inline'), count('notation'), count('text'), count('json'), samples.size)
