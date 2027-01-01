import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {Timeline, writeProtocol} from '../src/shared/transactions/index.ts'

const hooks = registerHooks({resolve(id,context,next) {
  if (id === '../../../features/results') id+='/model/plans.ts'
  if (id === '../../../shared/transactions') id+='/index.ts'
  return next(id,context)
}})
const {missingProof,correct,evidence} = await import('../src/pages/progress/ui/projectProof.ts')
hooks.deregister()
const {projects} = JSON.parse(readFileSync('public/bundle/course.json','utf8'))
assert.throws(()=>evidence('journal','{"password":"example"}'))
assert.throws(()=>evidence('postgres','[{"Plan":'))
const plan = kind=>evidence(kind,JSON.stringify([{Plan:{'Node Type':'Result','Actual Loops':1,'Actual Rows':1}}]))
const estimated = evidence('postgres','[{"Plan":{"Node Type":"Result"}}]')

// Synthetic entries, no calls to PostgreSQL. Reversed snapshot order and
// omitted sessions must not qualify as a record of a released wait.
function journal(phases) {
  const timeline = new Timeline('docker')
  const slots = ['A','B','observer']
  for (const [i,slot] of slots.entries()) {
    timeline.send(slot,'SELECT 42')
    timeline.finish(slot,{pid:i+1,transaction:'I',grids:[{command:'SELECT 1'}]})
  }
  phases.forEach((phase,index)=>timeline.snapshot(1000+index,slots.map((slot,i)=>({
    pid:i+1,slot,state:'active',wait:null,event:null,started:null,transaction:null,
    command:null,blockers:phase && i===1 ? [1] : [],locks:[],omitted:0,
  }))))
  return evidence('journal',writeProtocol('docker',timeline.entries()))
}
for (const project of projects) {
  const result = (...files)=>missingProof(project,{tasks:{
    [project.stages[0].id]:{done:1,versions:[{evidence:files}]},
  }})
  for (const m of project.metrics) {
    assert.ok(correct(m,m.sample.expected.replaceAll('−','-').replaceAll(',','.')))
    assert.ok(!correct(m,m.sample.incorrect))
    assert.ok(!correct(m,''))
  }
  if (project.environment==='local') {
    assert.equal(result(),undefined)
    continue
  }
  assert.ok(result())
  assert.ok(result(plan('plan'),estimated))
  if (project.environment==='postgres') {
    assert.equal(result(plan('postgres')),undefined)
    assert.ok(result(journal([true,false])))
  } else {
    assert.ok(result(plan('postgres')))
    const incomplete = journal([])
    const partial = JSON.parse(incomplete.text)
    partial.events=partial.events.filter(e=>e.slot!=='B')
    assert.ok(result(evidence('journal',JSON.stringify(partial))))
    assert.equal(result(journal([true,false])),undefined)
    if (project.waiting_graph) {
      assert.ok(result(incomplete))
      assert.ok(result(journal([false,true])))
    } else assert.equal(result(incomplete),undefined)
  }
}
console.log('Проверены ограничения защиты для всех проектов и порядок снимков на тестовых данных.')
