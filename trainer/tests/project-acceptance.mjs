import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {readProtocol} from '../src/shared/transactions/index.ts'
import {projectFlows} from './projects-ui.mjs'

const [directory,...extra] = process.argv.slice(2)
assert.ok(directory && !extra.length,'Укажи каталог результатов tests/projects-postgres.mjs --run all.')
const {projects} = JSON.parse(readFileSync(new URL('../public/bundle/course.json',import.meta.url),'utf8'))
const results = new Map()
const local = {
  sales:()=>import('./project-sales.mjs'),
  finance:()=>import('./project-finance.mjs'),
  retention:()=>import('./project-retention.mjs'),
}
for (const project of projects) {
  const {id} = project
  assert.match(id,/^[a-z-]+$/)
  let data
  if (project.environment==='local') {
    data = (await local[id]()).acceptance
    assert.ok(data.sql)
  } else {
    // The browser receives the transcript as text only. Never run imported SQL.
    data = JSON.parse(readFileSync(join(directory,id+'.json'),'utf8'))
    assert.equal(data.name,id)
    assert.match(data.server,/^18\./)
    assert.ok(readProtocol(data.protocol).events.length && data.transcript.length)
    if (project.environment==='postgres') assert.ok(data.plan)
  }
  assert.ok(data.summary,id)
  for (const metric of project.metrics) assert.ok(Object.hasOwn(data.metrics,metric.id),id+'/'+metric.id)
  assert.deepEqual(Object.keys(data.stages).sort(),project.stages.map(stage=>stage.id).sort(),id)
  results.set(id,data)
}
await projectFlows(results)
