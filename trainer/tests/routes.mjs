import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {diagnose} from '../src/features/knowledge/model/study.ts'
import {buildRoute} from '../src/features/knowledge/model/route.ts'
import {reconcileLearning, updateProject} from '../src/entities/profile/model/learning.ts'

const now = Date.UTC(2026, 2, 28, 23, 30)
const day = 86_400_000
const work = (data = {}) => ({code:'draft', done:false, history:[], star:false, updated:now-2, ...data})
const rating = (kind = 'independent', at = now) => ({
  at, kind, code:'draft', answer:'a'.repeat(64), detail:'', interval:1, due:at+day,
})
const good = (id, at = now) => work({
  study:[rating('independent', at)],
  history:[{kind:'review', at, code:'draft', review:{items:[{id,status:'ok'}]}}],
})
const topic = (id, lesson, requires = []) => ({
  id, lesson, requires, title:'Тема ' + id, chapter:id+'.md', tasks:[id+'1',id+'2'],
  practice:id+'1', control:id+'2',
})
const goal = (id, kind = 'skill') => ({kind,id})
const profile = (objective, tasks = {}) => ({tasks, practices:{}, read:{}, current:'warmup', learning:{goal:objective}})
function catalog(skills, projects = []) {
  const byID = new Map()
  for (const s of skills) for (const id of s.tasks) byID.set(id,{practice:{id:'practice'}, task:{id}})
  const lessons = [...new Set(skills.map(s => s.lesson))].map(id => ({id}))
  const modules = [{id:'first',title:'Введение',lessons:lessons.slice(0,1)},
    {id:'target',title:'Цель',lessons:lessons.slice(1)}]
  return {skills,byID,data:{modules,projects}}
}
function route(course, saved, at = now, objective) {
  return buildRoute(course, saved, diagnose(course,saved,at), at, objective)
}

test('Общие предпосылки встречаются один раз до зависящих от них тем. Чтение и отметки не закрывают пробелы', () => {
  const course = catalog([topic('a','1'),topic('b','2',['a']),topic('c','3',['a']),topic('d','4',['b','c']),topic('x','5')])
  const p = profile(goal('d'), {a1:work({done:true}),x1:work({study:[rating('assisted', now-4*day)]})})
  p.read['a.md'] = true
  const before = structuredClone(p)
  const first = route(course,p)
  assert.deepEqual(first.steps.map(s => s.task), ['a1','b1','c1','d1'])
  assert.deepEqual(first.steps.map(s => s.kind), ['prepare','prepare','prepare','practice'])
  assert.match(first.steps[0].reason,/Тема b/)
  assert.match(first.steps[0].reason,/прочитал/)
  assert.equal(first.resume, undefined)
  assert.equal(first.total,1)
  assert.equal(first.finished,0)
  assert.deepEqual(p,before)

  p.tasks.a1 = work({study:[rating()]})
  const next = route(course,p)
  assert.deepEqual(next.steps.map(s => s.task),['b1','c1','d1'])
  assert.deepEqual(next.upcoming.map(s => s.task),['a2'])
  const other = route(course,p,now,goal('x'))
  assert.deepEqual(other.steps.map(s => s.task),['x1'])
  assert.deepEqual(p.learning.goal,goal('d'))
})

test('Сроки повторений, трудности и подтверждение навыка пересчитываются без переноса пропущенной даты', () => {
  const course = catalog([topic('x','base'),topic('a','one'),topic('b','two'),topic('c','two'),topic('d','one')])
  const p = profile(goal('target','module'), {
    x1:good('x1',now-10*day), a1:good('a1',now-day), b1:good('b1',now-3*day),
    c1:good('c1',now-day), d1:work({study:[rating('assisted')]}),
  })
  const before = structuredClone(p)
  const r = route(course,p)
  assert.deepEqual([r.total,r.finished,r.complete],[4,3,false])
  assert.deepEqual(r.steps.map(s=>s.task),['b2','a2','c2','d1'])
  assert.deepEqual(r.steps.map(s=>s.kind),['review','review','review','difficulty'])
  assert.deepEqual(r.steps.map(s=>s.due),[now-2*day,now,now,now+day])
  assert.deepEqual(r.upcoming.map(s => s.task),['d1'])
  assert.match(r.steps.at(-1).reason,/помощ/)
  assert.equal(route(course,p,now+10*day).steps[0].due,now-2*day)
  assert.deepEqual(p,before)
  p.tasks.d1 = work({study:[rating()]})
  assert.equal(route(course,p).steps.at(-1).kind,'control')
  p.tasks.d1 = good('d1')
  const complete = route(course,p)
  assert.equal(complete.complete,true)
  assert.equal(complete.finished,4)
  assert.equal(complete.steps.length,3)
  assert.equal(complete.upcoming.length,1)
})

test('Сохранённое задание относится к выбранной теме. Можно вернуться к черновику после смены цели и импорта', () => {
  const course = catalog([topic('a','one'),topic('b','two'),topic('p','P01')])
  const p = profile(goal('a'), {a1:work(),a2:work({updated:now}),b1:work(),p2:work()})
  p.current = 'a1'
  assert.equal(route(course,p).resume.task,'a1')
  p.current = 'b1'
  assert.equal(route(course,p).resume.task,'a2')
  p.learning.goal = goal('p')
  course.skills[2].prerequisites = 'Проверь, как работает ORDER BY.'
  const personal = route(course,JSON.parse(JSON.stringify(p)))
  assert.equal(personal.resume.task,'p2')
  assert.match(personal.steps[0].reason,/ORDER BY/)
  p.tasks.p2.done = true
  assert.equal(route(course,p).resume,undefined)
  assert.equal(route(course,p,now,goal('missing')),undefined)
  const imported = {...p,learning:reconcileLearning(p.learning,{modules:[],projects:[],skills:[]})}
  assert.equal(route(course,imported),undefined)
})

test('Пересдача закрывает только связанную ошибку, в том числе через несколько попыток', () => {
  const a = topic('a','base')
  a.tasks.push('p1','p2','q1')
  const course = catalog([a,topic('p','P01'),topic('q','P02')])
  course.byID.get('p1').task.corrects = ['a1']
  course.byID.get('p2').task.corrects = ['a2']
  course.byID.get('q1').task.corrects = ['p1']
  const p = profile(goal('a'), {a1:work({history:[{kind:'error',at:now-100}]})})
  const first = route(course,p)
  assert.equal(first.steps[0].task,'q1')
  assert.match(first.steps[0].reason,/пересдачи/)
  p.tasks.p2 = good('p2',now-1)
  assert.equal(route(course,p).steps[0].task,'q1')
  p.tasks.q1 = good('q1')
  assert.equal(route(course,p).complete,true)
  assert.deepEqual(route(course,p).steps,[])
  assert.deepEqual(p.practices,{})
})

const example = {id:'example',title:'Проект',stages:[
  {id:'one',title:'Собрать данные',skills:['a']}, {id:'two',title:'Сверить итог',skills:['b']},
]}
const record = (p,stage,action) => {
  p.learning = updateProject(p.learning,'example',stage,action,now)
}
const done = {type:'done',evidence:[{kind:'check',text:'Проверено'}]}

test('Этап и защита восстанавливаются отдельно от цели. Правки открывают работу снова и не меняют зачёт', () => {
  const course = catalog([topic('a','base'),topic('b','next',['a'])],[example])
  const p = profile(goal('example','project'))
  let r = route(course,p)
  assert.equal(r.resume.stage,'one')
  assert.deepEqual(r.steps.filter(s=>s.project).map(s=>s.kind),['stage','stage','defense'])
  assert.deepEqual([r.total,r.finished,r.complete],[2,0,false])

  record(p,'two',{type:'edit',code:'SELECT 1'})
  p.learning.goal = goal('a')
  assert.equal(route(course,p).title,'Тема a')
  p.learning.goal = goal('example','project')
  p.learning.project = 'other'
  p.learning.stage = 'some-stage'
  r = route(course,structuredClone(p))
  assert.equal(r.resume.stage,'two')
  assert.match(r.resume.reason,/черновик/)
  record(p,'two',done)
  assert.equal(route(course,p).resume.stage,'one')
  record(p,'one',{type:'edit',note:'Проверка'})
  record(p,'one',done)
  r = route(course,p)
  assert.deepEqual([r.finished,r.complete,r.resume.kind],[2,false,'defense'])
  assert.deepEqual(r.steps.map(s=>s.kind),['defense'])
  record(p,'one',{type:'defense',text:'Описание'})
  record(p,'one',{type:'defend',required:['one','two']})
  r = route(course,p)
  assert.deepEqual([r.finished,r.complete,r.resume,r.steps.length],[2,true,undefined,0])
  record(p,'two',{type:'edit',code:'SELECT 2'})
  r = route(course,p)
  assert.deepEqual([r.finished,r.complete,r.resume.stage],[1,false,'two'])
  assert.deepEqual(p.tasks,{})
  assert.deepEqual(p.practices,{})
})

test('Весь актуальный каталог. У каждой цели есть маршрут до задания или защиты', () => {
  const data = JSON.parse(readFileSync('public/bundle/course.json','utf8'))
  const {skills,projects,modules} = data
  const byID = new Map([['warmup',{task:{id:'warmup'},practice:{id:'warmup'}}]])
  for (const m of modules) for (const l of m.lessons) for (const practice of l.practices) {
    for (const task of practice.tasks) byID.set(task.id,{task,practice})
  }
  const course = {data,skills,byID}
  const p = profile()
  const states = diagnose(course,p,now)
  const verify = (kind,id) => {
    const r = buildRoute(course,p,states,now,goal(id,kind))
    assert.ok(r && r.steps.length && !r.complete && !r.finished,id)
    const seen = new Set()
    for (const step of r.steps) {
      assert.ok(step.reason && step.title,id)
      if (!step.state) continue
      assert.ok(byID.has(step.task) && step.state.skill.tasks.includes(step.task),id)
      assert.ok(!seen.has(step.state.skill.id),id)
      for (const parent of step.state.skill.requires) assert.ok(seen.has(parent),id + ': ' + parent)
      seen.add(step.state.skill.id)
    }
    return {r,seen}
  }
  for (const s of skills) assert.ok(verify('skill',s.id).seen.has(s.id))
  for (const m of modules) {
    const {r,seen} = verify('module',m.id)
    const direct = skills.filter(s=>m.lessons.some(l=>l.id===s.lesson))
    assert.equal(r.total,direct.length)
    for (const s of direct) assert.ok(seen.has(s.id))
  }
  assert.ok(projects.length >= 8)
  for (const project of projects) {
    const {r,seen} = verify('project',project.id)
    assert.equal(r.total,project.stages.length)
    assert.deepEqual(r.steps.filter(s=>s.kind==='stage').map(s=>s.stage),project.stages.map(s=>s.id))
    assert.equal(r.steps.at(-1).kind,'defense')
    for (const stage of project.stages) for (const id of stage.skills) assert.ok(seen.has(id))
  }
  console.log('Маршруты. Проверено навыков — %d, модулей — %d, проектов — %d.',skills.length, modules.length, projects.length)
})
