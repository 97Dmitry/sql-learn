import assert from 'node:assert/strict'
import {test} from 'node:test'
import {checkLearningSize, projectLimits, reconcileLearning, updateProject} from '../src/entities/profile/model/learning.ts'
import {registerHooks} from 'node:module'
import {existsSync, readFileSync} from 'node:fs'
import ts from 'typescript'

// Vite resolves extensionless local imports in these models.
const hooks = registerHooks({
  load(url, context, next) {
    if (!url.endsWith('/course/model/catalog.ts')) return next(url,context)
    // The catalog uses a constructor parameter property that Node cannot strip.
    const options = {module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}
    const source = ts.transpileModule(readFileSync(new URL(url),'utf8'),{compilerOptions:options}).outputText
    return {format:'module',source,shortCircuit:true}
  },
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && context.parentURL?.endsWith('.ts')) {
      for (const suffix of ['.ts', '/index.ts']) {
        if (existsSync(new URL(specifier+suffix,context.parentURL))) return next(specifier+suffix,context)
      }
    }
    return next(specifier,context)
  },
})
const {Progress} = await import('../src/entities/profile/model/progress.ts')
const {credits, removeUnit} = await import('../src/entities/profile/model/retakes.ts')
hooks.deregister()

const exercise = '01.01.01.01'
const base = {
  format:2, current:exercise, read:{}, practices:{}, settings:{},
  tasks:{[exercise]:{code:'SELECT 1',done:false,updated:1,history:[]}},
}
const catalog = {
  modules:[{id:'01'}], skills:[{id:'01.01.01'}],
  projects:[{id:'sales',stages:[{id:'lines'},{id:'totals'}]}],
}
const resolve = p => p.units?.length ? {...catalog,modules:[...catalog.modules,{id:'P'}],
  skills:[...catalog.skills,...p.units.map(u=>({id:u.id+'.01'}))]} : catalog
const required = ['lines','totals']
const sample = {kind:'plan',text:'Проверка <2>'}
function savedProject() {
  let learning = {goal:{kind:'project',id:'sales'}}
  for (const stage of required) {
    learning = updateProject(learning,'sales',stage,{type:'edit',code:'SELECT 2',note:'Заметка'},1)
    learning = updateProject(learning,'sales',stage,{type:'done',evidence:[sample]},2)
  }
  learning = updateProject(learning,'sales','lines',{type:'defense',text:'Вывод'},3)
  return updateProject(learning,'sales','lines',{type:'defend',required},4)
}

// Exercise the real Progress queue and JSON transport with an in-memory profile.
function client(t, profile = base) {
  let revision = 0, disk = structuredClone(profile)
  t.mock.method(globalThis,'fetch',async (route,request) => {
    assert.equal(route,'/api/save')
    const data = JSON.parse(request.body)
    assert.equal(data.revision,revision)
    if (data.replace) disk = data.replace
    else disk.learning = data.learning
    return Response.json({revision:++revision,profile:disk})
  })
  return {store:new Progress({profile,revision},resolve),saved:() => disk}
}

test('Editing one stage revokes its defense and retains version evidence without grading practice', async t => {
  const {store,saved} = client(t)
  const act = (type,fields={},stage='lines') => store.project('sales',stage,{type,...fields})
  const work = () => store.value.learning.projects.sales
  const draft = () => work().tasks.lines
  const evidence = [{...sample}]
  store.change({learning:{goal:{kind:'project',id:'sales'}}})
  act('open')
  assert.throws(()=>act('done',{evidence}))
  act('edit',{code:'SELECT 2'})
  act('edit',{note:'Заметка'})
  assert.throws(()=>act('done',{evidence:[]}))
  act('save',{evidence})
  const original = draft()
  act('done',{evidence})
  assert.equal(draft().versions.length,1)
  assert.ok(draft().done)
  assert.equal(original.done,undefined)
  act('defense',{text:'Вывод'})
  assert.throws(()=>act('defend',{required:['lines']}),/все этапы/)
  assert.throws(()=>act('defend',{required}),/заверши/)
  act('edit',{code:'SELECT 3'},'totals')
  act('done',{evidence},'totals')
  assert.throws(()=>act('defend',{required:['lines','lines']}))
  assert.throws(()=>act('defend',{required:['lines','retired']}))
  act('defend',{required})
  evidence[0].text = 'Изменено'
  assert.deepEqual(draft().versions[0].evidence,[sample])
  assert.ok(work().defended)
  assert.deepEqual(work().defenseStages,required)
  assert.equal(credits(store.value).size,0)
  assert.deepEqual(store.value.tasks,base.tasks)
  assert.deepEqual(store.value.practices,base.practices)
  await store.flush()
  const backup = JSON.parse(JSON.stringify(store.value))
  assert.deepEqual(saved(),backup)
  const old = draft()
  act('edit',{code:'SELECT 4'})
  assert.equal(draft().done,undefined)
  assert.equal(work().defended,undefined)
  assert.equal(work().defenseStages,undefined)
  assert.equal(draft().versions,old.versions)
  assert.deepEqual(draft().versions[0].evidence,[sample])
  act('save',{evidence})
  act('restore',{at:old.versions[0].at})
  assert.equal(draft().code,'SELECT 2')
  assert.equal(draft().versions.length,2)
  assert.equal(draft().done,undefined)
  act('clear')
  assert.equal(draft(),undefined)
  assert.ok(work().tasks.totals.done)
  await store.replace(base)
  assert.equal(store.value.learning,undefined)
  await store.replace(backup)
  assert.deepEqual(store.value,backup)
  assert.ok(work().defended)
  act('defense',{text:'Другой вывод'})
  assert.equal(work().defended,undefined)
  assert.equal(work().defenseStages,undefined)
  await store.flush()
})

test('Resolve stale goals and defenses before publishing either a loaded profile or an import', async t => {
  const learning = savedProject()
  assert.equal(reconcileLearning(learning,catalog),learning)
  const work = learning.projects.sales
  learning.goal = {kind:'skill',id:'P13.01'}
  learning.stage = work.stage = 'retired'
  work.tasks.retired = work.tasks.lines
  delete work.tasks.lines
  work.defenseStages = ['retired','totals']
  const profile = {...base,learning}
  const {store,saved} = client(t,profile)
  const verify = () => {
    const restored = store.value.learning
    assert.equal(restored.goal,undefined)
    assert.equal(restored.stage,'lines')
    assert.equal(restored.projects.sales.stage,'lines')
    assert.equal(restored.projects.sales.defended,undefined)
    assert.equal(restored.projects.sales.defenseStages,undefined)
    assert.equal(restored.projects.sales.tasks.retired.code,'SELECT 2')
  }
  verify()
  await store.flush()
  assert.equal(saved().learning.goal,undefined)
  await store.replace(base)
  const stop = store.subscribe(verify)
  await store.replace(profile)
  stop()
  verify()
  assert.equal(saved().learning.projects.sales.defended,undefined)
  assert.equal(store.state().dirty,false)
  assert.equal(work.defended,4)
  // An old, unfinished draft must not block a new defense.
  const current = savedProject()
  const project = current.projects.sales
  project.tasks.retired = {code:'old',note:'',versions:[],updated:1}
  delete project.defended
  delete project.defenseStages
  await store.replace({...base,learning:current})
  store.project('sales','lines',{type:'defend',required})
  await store.flush()
  assert.ok(saved().learning.projects.sales.defended)
  assert.equal(reconcileLearning(saved().learning,catalog),saved().learning)
})

test('A removed project or a shorter project invalidates its defense without losing text', () => {
  const learning = savedProject()
  for (const projects of [[],[{id:'sales',stages:[{id:'lines'}]}]]) {
    const next = reconcileLearning(learning,{...catalog,projects})
    assert.equal(next.projects.sales.defended,undefined)
    assert.equal(next.projects.sales.defense,'Вывод')
    assert.equal(next.projects.sales.tasks.totals.code,'SELECT 2')
    assert.equal(next.goal?.id,projects[0]?.id)
    assert.equal(next.project,projects[0]?.id)
    assert.equal(next.stage,projects[0]?.stages[0].id)
  }
})

test('Personal goals survive an import with the lesson and disappear on deletion', async t => {
  const {store} = client(t)
  const local = {...base,units:[{id:'P01'}],current:'P01.01.01',read:{'personal/P01/doc':true},
    tasks:{...base.tasks,'P01.01.01':{code:'SELECT 2'}}}
  for (const goal of [{kind:'skill',id:'P01.01'},{kind:'module',id:'P'}]) {
    await store.replace({...local,learning:{...savedProject(),goal}})
    assert.deepEqual(store.value.learning.goal,goal)
    const changed = removeUnit(store.value,'P01')
    assert.equal(changed.learning.goal,undefined)
    assert.equal(changed.current,'warmup')
    assert.ok(changed.learning.projects.sales.defended)
    assert.equal(credits(changed).size,0)
    assert.deepEqual(changed.tasks,base.tasks)
    assert.deepEqual(store.value.learning.goal,goal)
  }
  assert.equal(removeUnit({...store.value,units:[{id:'P01'},{id:'P02'}]},'P01').learning.goal.id,'P')
})

test('Project limits count UTF-8 bytes and JSON escaping, and version IDs stay ordered', () => {
  let learning
  for (let n=0;n<25;n++) {
    learning = updateProject(learning,'sales','lines',{type:'edit',code:'SELECT '+n},1)
    learning = updateProject(learning,'sales','lines',{type:'save',evidence:[]},1)
  }
  const history = learning.projects.sales.tasks.lines.versions
  assert.equal(history.length,20)
  assert.ok(history.every((v,i)=>!i || history[i-1].at>v.at))
  assert.throws(()=>updateProject(learning,'constructor','lines',{type:'open'}))
  assert.throws(()=>updateProject(learning,'sales','__proto__',{type:'open'}))
  const act = action => updateProject(learning,'sales','lines',action)
  assert.throws(()=>act({type:'save',evidence:Array(33).fill(sample)}))
  assert.throws(()=>act({type:'edit',note:'я'.repeat(projectLimits.note/2+1)}))
  const text = 'я'.repeat(projectLimits.text/2+1)
  assert.throws(()=>act({type:'done',evidence:[{kind:'plan',text}]}))
  assert.ok(act({type:'done',evidence:[{kind:'journal',text}]}))
  const item = {text:'<'.repeat(180000)}
  assert.throws(()=>checkLearningSize({evidence:Array(49).fill(item)},learning),/48 МиБ/)
})

test('Control answers travel with the defense tab and only a changed answer revokes a defense', async t => {
  const {store,saved} = client(t,{...base,learning:savedProject()})
  const act = action => store.project('sales','defense',action)
  const answer = (metric,text) => act({type:'answer',metric,text})
  const work = () => store.value.learning.projects.sales
  const original = work()
  act({type:'open'})
  assert.equal(work().defended,original.defended)
  answer('orders','2')
  assert.equal(work().defended,undefined)
  assert.equal(work().defenseStages,undefined)
  assert.equal(work().tasks,original.tasks)
  assert.equal(work().defense,original.defense)
  assert.equal(work().tasks.defense,undefined)
  answer('revenue','150,00')
  assert.throws(()=>act({type:'defend',required:['lines']}))
  act({type:'defend',required})
  const defended = work().defended
  assert.ok(defended)
  answer('orders','2')
  assert.equal(work().defended,defended)
  await store.flush()
  const backup = structuredClone(saved())
  await store.replace(base)
  await store.replace(backup)
  assert.equal(store.value.learning.stage,'defense')
  assert.equal(work().stage,'defense')
  assert.equal(work().defended,defended)
  assert.deepEqual(work().answers,{orders:'2',revenue:'150,00'})
  answer('orders','3')
  assert.equal(work().defended,undefined)
  assert.equal(work().defenseStages,undefined)
  assert.equal(backup.learning.projects.sales.answers.orders,'2')
  assert.deepEqual(work().tasks,original.tasks)
  assert.equal(credits(store.value).size,0)
  answer('orders','')
  assert.deepEqual(work().answers,{revenue:'150,00'})
  answer('revenue','')
  await store.flush()
  assert.equal(saved().learning.projects.sales.answers,undefined)
})

test('Control answers accept 64 keys and 256 UTF-8 bytes per value, preserving state on rejection', async t => {
  const {store} = client(t)
  const answer = (metric,text) => store.project('sales','defense',{type:'answer',metric,text})
  const text = 'я'.repeat(128)
  for (let i=0;i<64;i++) answer('metric-'+i,text)
  const before = store.value
  for (const id of ['__proto__','constructor','prototype','../orders','']) assert.throws(()=>answer(id,'x'),/показателя/)
  assert.throws(()=>answer('metric-0',text+'x'),/256 байт/)
  assert.throws(()=>answer('metric-64','x'),/64 ответов/)
  assert.equal(store.value,before)
  answer('metric-0','2')
  answer('metric-1','')
  answer('metric-64','3')
  const answers = store.value.learning.projects.sales.answers
  assert.equal(Object.keys(answers).length,64)
  assert.equal(answers['metric-0'],'2')
  assert.equal(answers['metric-64'],'3')
  await store.flush()
})
