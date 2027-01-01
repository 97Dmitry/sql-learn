import assert from 'node:assert/strict'
import {test} from 'node:test'
import {controlWork, daily, diagnose, preparation, recommendations, schedule} from '../src/features/knowledge/model/study.ts'

const day = 86_400_000
const now = Date.UTC(2026, 2, 28, 23, 30)
const answer = 'a'.repeat(64)
const version = 'b'.repeat(64)
const query = 'c'.repeat(64)
const changed = 'd'.repeat(64)
const rows = {kind:'rows', inputs:[{rules:[{}]},{rules:[{}]},{rules:[{}]}]}
const lab = {kind:'lab', inputs:[{},{}]}
const reason = {kind:'reason', inputs:[{},{}]}
const skill = (id, lesson, requires = []) => ({
  id, lesson, requires, title:id, description:id, chapter:id + '.md',
  tasks:[id + '1', id + '2', id + '3'], practice:id + '1', control:id + '3',
})
function catalog(skills = [skill('a','lesson')], parts = [rows]) {
  const byID = new Map()
  for (const {tasks} of skills) for (const id of tasks) {
    byID.set(id,{practice:{id:'practice'}, task:{id,trials:{parts}}})
  }
  return {skills,byID}
}
const work = (data = {}) => ({code:'draft', done:false, history:[], star:false, updated:0, ...data})
const profile = (tasks = {}, practices = {}) => ({tasks,practices,read:{},current:'a1'})
const event = (kind, at = now, options = {}) => ({kind,at,detail:'',answer,...options})
const rate = (kind = 'independent', at = now, interval = 1, options = {}) =>
  event(kind,at,{interval,due:at + interval * day,code:'draft',...options})
const evidence = (input, status = 'match', options = {}) =>
  ({at:now - 100 + input, status, answer, version, query, part:0, input, ...options})
const trial = ({status,...fields}) => event('trial',fields.at,{...fields,result:status})
const review = (status = 'ok', id = 'a1') => ({items:[{id,status,note:'note'}]})
const state = (data, parts = [rows], practices) =>
  diagnose(catalog(undefined,parts),profile({a1:work(data)},practices),now)[0]

test('Opening, editing, reading and ticking a task do not schedule review or count as attempts', () => {
  const original = profile({a1:work({done:true,star:true,history:[{kind:'save',at:now}]})})
  original.read['a.md'] = true
  const snapshot = structuredClone(original)
  const [s] = diagnose(catalog(),original,now)
  assert.equal(s.level,'new')
  assert.equal(s.reason,'Пока нет данных')
  assert.equal(s.attempts,0)
  assert.equal(s.due,undefined)
  assert.equal(s.last,undefined)
  assert.deepEqual(original,snapshot)
  assert.equal(state({study:[rate('independent',now+1)]}).level,'new')
  assert.equal(state({history:[{kind:'run',at:now}]}).level,'started')
})

test('Legacy lessons offer an optional protocol without making every task a lab', () => {
  const s = state({study:[rate()]},[rows,{...lab,optional:true}])
  assert.equal(s.level,'independent')
})

test('Intervals are exact UTC days. Only independent ratings advance them', () => {
  const course = catalog()
  const saved = profile({a1:work({study:[]})})
  let at = now
  for (const expected of [1,3,7,7]) {
    const states = diagnose(course,saved,at)
    const result = schedule(states,'a1','independent',at)
    assert.deepEqual(result,{interval:expected,due:at + expected * day})
    saved.tasks.a1.study.unshift(rate('independent',at,expected))
    const [later] = diagnose(course,saved,result.due + 10 * day)
    assert.equal(later.due,result.due)
    assert.equal(later.interval,expected)
    assert.equal(later.level,'independent')
    at = result.due
  }
  saved.tasks.a1.study.unshift(event('comparison',at),event('revision',at))
  const states = diagnose(course,saved,at)
  assert.equal(states[0].due,at)
  assert.equal(states[0].independent,4)
  for (const kind of ['difficult','assisted']) {
    assert.deepEqual(schedule(states,'a2',kind,at),{interval:1,due:at+day})
    const after = diagnose(course,profile({a1:saved.tasks.a1,a2:work({study:[rate(kind,at)]})}),at)
    assert.equal(after[0].level,'difficult')
    assert.equal(after[0].due,at+day)
  }
  assert.equal(schedule([...states,{...states[0],interval:1}],'a1','independent',at).interval,3)
  assert.equal(schedule([...states,{...states[0],interval:undefined}],'a1','independent',at).interval,1)
})

test('A rating, a partial match and an ordinary query comparison are separate facts', () => {
  const checks = [0,1,2].map(input => evidence(input))
  const saved = state({evidence:checks,study:[event('comparison'),...checks.map(trial)]})
  assert.equal(saved.matched,3)
  assert.equal(saved.total,9)
  assert.equal(saved.attempts,3)
  assert.equal(saved.level,'started')
  assert.equal(saved.due,undefined)
  assert.equal(state({study:[rate()],evidence:[checks[0]]}).level,'independent')
  assert.equal(state({study:[rate()],evidence:checks}).level,'confirmed')
  assert.equal(state({study:[rate()],evidence:checks},[rows,reason]).level,'independent')
  assert.equal(state({study:[rate()],evidence:checks},[rows,rows]).level,'independent')
  assert.equal(state({study:[rate()],evidence:checks},[{kind:'rows',inputs:[{},{},{}]}]).matched,0)
  assert.equal(state({study:[rate()],history:[{kind:'match',at:now}]}).level,'independent')
  assert.equal(state({study:[event('comparison',now,{result:'match'})]}).matched,0)
})

test('Do not pool different answers, plan versions, modified copies or different SQL for one part', () => {
  const checks = [evidence(0),evidence(1)]
  for (const changedField of [{answer:changed},{version:changed},{query:changed},{separate:true}]) {
    const s = state({study:[rate()],evidence:[...checks,evidence(2,'match',changedField)]})
    assert.notEqual(s.level,'confirmed')
  }
  const last = evidence(2,'match',{query:changed,separate:true})
  const adapted = state({study:[rate()],evidence:[...checks,last]},[{...rows,adapt:true}])
  assert.equal(adapted.level,'confirmed')
  const revised = state({study:[event('revision',now,{answer:changed}),rate('independent',now-1)],
    evidence:[...checks,evidence(2)]})
  assert.equal(revised.level,'started')
  assert.equal(revised.matched,0)
  const invalid = state({study:[rate()],evidence:[...checks,evidence(1),evidence(3),evidence(1,'match',{part:10})]})
  assert.equal(invalid.matched,2)
})

test('A corrected result on the failed input changes the diagnosis and the control task', () => {
  const failed = evidence(2,'mismatch',{at:now-200})
  const original = state({evidence:[failed,evidence(0)],study:[rate()]})
  assert.equal(original.level,'difficult')
  assert.equal(original.trouble,'a1')
  assert.equal(original.control,'a2')
  assert.match(original.reason,/вариант 3/)
  const checks = [0,1,2].map(i => evidence(i,'match',{answer:changed}))
  const fixed = state({evidence:checks,study:[rate('independent',now,3,{answer:changed}),...checks.map(trial),trial(failed)]})
  assert.equal(fixed.level,'confirmed')
  assert.equal(fixed.trouble,undefined)
  assert.equal(fixed.control,'a3')
  assert.equal(fixed.attempts,5)
  assert.equal(fixed.due,now+3*day)
  assert.equal(state({history:[{at:now-500,kind:'error'}],study:[rate()],evidence:checks.map(e => ({...e,answer}))}).level,'confirmed')
  assert.equal(state({study:[rate()],evidence:checks.map(e => ({...e,answer})),history:[{at:now,kind:'mismatch'}]}).level,'difficult')
})

test('A prediction is never a lab observation. A saved protocol is not an automatic match', () => {
  const prediction = event('prediction',now-1)
  const accepted = {kind:'review',at:now,review:review(),code:'draft'}
  const pending = state({study:[rate(),prediction],history:[accepted]},[lab])
  assert.equal(pending.level,'started')
  assert.match(pending.reason,/стенде/)
  const manual = evidence(0,'manual')
  const recorded = state({study:[rate()],evidence:[manual]},[lab])
  assert.equal(recorded.level,'independent')
  assert.equal(recorded.matched,0)
  assert.equal(state({study:[rate(),event('observation')],history:[accepted]},[lab]).level,'confirmed')
  assert.equal(state({study:[rate()],evidence:[evidence(0,'observed')]},[lab]).level,'started')
  assert.equal(state({evidence:[evidence(0,'mismatch')]},[lab]).level,'difficult')
})

test('Use task-specific feedback for the answer reviewed, independently of practice credit', () => {
  const good = {kind:'review',at:now,review:review(),code:'draft'}
  const obsolete = {...good,code:'previous'}
  assert.equal(state({history:[good]}).level,'started')
  assert.equal(state({study:[rate()],history:[good]}).level,'confirmed')
  assert.equal(state({study:[rate()],history:[obsolete]}).level,'independent')
  const assessment = {at:now,answers:{a1:'draft'},review:review('revise')}
  const saved = profile({a1:work({study:[rate()]})},{practice:[assessment]})
  const original = structuredClone(saved)
  const [s] = diagnose(catalog(),saved,now)
  assert.equal(s.level,'difficult')
  assert.equal(s.trouble,'a1')
  assert.deepEqual(saved,original)
  const other = {practice:[{...assessment,review:review('unclear','another')}]}
  assert.equal(state({study:[rate()]},[rows],other).level,'independent')
  const ok = {practice:[{...assessment,review:review()}]}
  assert.equal(state({study:[rate()]},[reason],ok).level,'confirmed')
})

test('Prerequisites follow transitive links once, including across module boundaries', () => {
  const course = catalog([
    skill('x','prior'), skill('z','earlier'), skill('a','first',['x']), skill('b','second',['a','x','z']),
    skill('personal','P01',['b']),
  ])
  const empty = diagnose(course,profile(),now)
  const ids = states => states.map(s => s.skill.id)
  assert.deepEqual(ids(preparation(empty,['second'])),['x','z','a'])
  assert.deepEqual(ids(preparation(empty,['first','second'])),['x','z'])
  assert.deepEqual(ids(preparation(empty,['P01'])),['x','z','a','b'])
  const started = diagnose(course,profile({x1:work({study:[rate()]}),z2:work({study:[rate('assisted')]})}),now)
  assert.deepEqual(ids(preparation(started,['first','second'])),['z'])
  assert.equal(recommendations(started,'second',now)[0].task,'z2')
})

test('Unresolved prerequisites precede overdue topics, then earliest date and course order break ties', () => {
  const course = catalog([skill('z','other'),skill('a','other'),skill('b','other'),skill('c','intro'),skill('d','lesson',['c'])])
  const tasks = {
    c1:work({study:[rate('difficult',now-day)]}),
    z1:work({study:[rate('independent',now-2*day)]}),
    a1:work({study:[rate('independent',now-2*day)]}),
    b1:work({study:[rate('independent',now-3*day)]}),
  }
  const states = diagnose(course,profile(tasks),now)
  const before = structuredClone(states)
  assert.deepEqual(recommendations(states,'lesson',now).map(s => [s.kind,s.task]),
    [['required','c1'],['due','b1'],['due','z1'],['due','a1']])
  const session = daily(states,'lesson',now)
  assert.deepEqual(session.map(s => s.task),['c1','b1','z1'])
  assert.equal(session.reduce((n,s) => n+s.minutes,0),15)
  assert.deepEqual(states,before)
  assert.equal(schedule(states,'c1','independent',now).interval,1)
  const next = diagnose(course,profile({...tasks,c1:work({study:[rate()]})}),now)
  assert.equal(recommendations(next,'lesson',now)[0].task,'b1')
})

test('The day boundary is inclusive. Empty queues fall back to the current lesson', () => {
  const course = catalog([skill('z','prior'),skill('a','current')])
  const states = diagnose(course,profile({z1:work({study:[rate('independent',now-day)]})}),now)
  assert.deepEqual(recommendations(states,'current',now-1).map(s => s.kind),['practice'])
  assert.equal(daily(states,'current',now-1)[0].task,'a1')
  assert.equal(daily(states,'current',now-1)[0].minutes,10)
  assert.equal(recommendations(states,'current',now)[0].task,'z1')
  assert.equal(recommendations(states,'current',now)[0].kind,'due')
  assert.equal(states[0].control,'z2')
})

test('Controls retain every selected skill, even for shared tasks. Daily practice runs a task once', () => {
  const a = skill('a','current')
  const b = {...skill('b','current'), tasks:['a1','a3'], practice:'a1', control:'a3'}
  const course = catalog([a,b,skill('c','current'),skill('d','later')])
  const states = diagnose(course,profile(),now)
  const chosen = controlWork(states,['b','a','b','c'])
  assert.deepEqual(chosen.map(t => t.state.skill.id),['a','b','c'])
  assert.deepEqual(chosen.map(t => t.task),['a3','a3','c3'])
  assert.deepEqual(daily(states,'current',now).map(s => s.task),['a1','c1'])
  assert.equal(daily(states,'current',now).reduce((n,s) => n+s.minutes,0),10)
  assert.deepEqual(controlWork(states,new Set()),[])
  const failed = diagnose(course,profile({a1:work({study:[rate('assisted')]})}),now)
  assert.deepEqual(controlWork(failed,['a','b']).map(t => t.task),['a2','a3'])
  assert.equal(schedule(failed,'a1','independent',now).interval,1)
})

test('A successful independent retake only resolves the tasks named in its prerequisites', () => {
  const original = {...skill('a','lesson'), tasks:['a1','a2','a3','p1','p2']}
  const course = catalog([original,skill('p','P01')])
  course.byID.get('p1').task.corrects = ['a1']
  course.byID.get('p2').task.corrects = ['p1']
  const error = work({study:[rate('difficult',now-day)]})
  const fixed = work({study:[rate()],evidence:[0,1,2].map(n => evidence(n))})
  const check = changes => diagnose(course,profile({a1:error,...changes}),now)[0]
  assert.equal(check({p1:work({study:[rate()]})}).trouble,'a1')
  assert.equal(check({p1:fixed}).level,'confirmed')
  assert.equal(check({p2:fixed}).level,'confirmed')
  assert.equal(check({p2:fixed,a2:error}).trouble,'a2')
  assert.equal(check({p2:fixed,a1:work({study:[rate('difficult',now)]})}).level,'difficult')
})

test('A training answer cannot inherit a review for the saved draft or an unrelated query', () => {
  const history = [{kind:'review',at:now,review:review(),code:'draft'}]
  const rating = rate('independent',now,1,{code:'training'})
  assert.equal(state({study:[rating],history}).level,'independent')
  assert.equal(state({study:[{...rating,code:undefined}],history}).level,'independent')
  const checks = [0,1,2].map(n => trial(evidence(n,'match',{separate:true})))
  assert.equal(state({study:[rating,...checks]}).level,'independent')
  assert.equal(state({study:[rating,...checks.map(t => ({...t,separate:false}))]}).level,'confirmed')
})

test('A later trial, including a failure, supersedes the older result only for the corresponding input', () => {
  const checks = [0,1,2].map(n => evidence(n))
  const error = evidence(1,'error',{at:now-5})
  const partial = state({study:[rate(),trial(error)],evidence:checks})
  assert.equal(partial.level,'difficult')
  assert.equal(partial.matched,2)
  assert.equal(partial.attempts,5)
  const pending = state({study:[rate(),event('observation',now-1,{answer:changed})]},[lab])
  assert.equal(pending.level,'started')
  const alternate = trial(evidence(0,'match',{query:changed,at:now-1}))
  assert.equal(state({study:[rate(),alternate],evidence:checks}).matched,1)
  const corrected = state({study:[rate(),trial(error)],evidence:checks,
    history:[{at:now-1,kind:'review',review:review(),code:'draft'}]})
  assert.equal(corrected.level,'confirmed')
  assert.equal(corrected.matched,2)
})

test('All added skills and tasks take part in diagnosis and planning without a built-in list of IDs', () => {
  const skills = Array.from({length:31},(_,i) => skill('user-' + i + '-', 'custom-' + i))
  const course = catalog(skills)
  const initial = diagnose(course,profile(),now)
  const ids = new Set(skills.map(s => s.id))
  assert.deepEqual(new Set(initial.map(s => s.skill.id)),ids)
  assert.deepEqual(new Set(controlWork(initial,ids).map(t => t.state.skill.id)),ids)
  for (const s of skills) {
    assert.equal(daily(initial,s.lesson,now)[0].task,s.practice)
    for (const id of s.tasks) {
      const tasks = {[id]:work({study:[rate('difficult',now)]})}
      const states = diagnose(course,profile(tasks),now)
      assert.deepEqual(states.filter(v => v.trouble).map(v => v.trouble),[id])
      const [choice] = controlWork(states,[s.id])
      assert.notEqual(choice.task,s.practice)
      assert.ok(s.tasks.includes(choice.task))
    }
  }
})
