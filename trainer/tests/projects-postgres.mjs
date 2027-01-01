// Explicit, opt-in acceptance checks. Each exercise gets a new PostgreSQL
// server with no network, ports, existing database or student profile.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {chmodSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createInterface} from 'node:readline'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {Timeline,readProtocol,writeProtocol,snapshotSQL,capture} from '../src/shared/transactions/index.ts'
import {parsePlan} from '../src/features/results/model/plans.ts'

const names = ['booking','locks','coupons','slow-report','scale']
const [flag,project,...extra] = process.argv.slice(2)
assert.ok(flag==='--run' && (project==='all' || names.includes(project)) && !extra.length,
  'Укажи --run и название проекта или all. Потребуется согласованный запуск на одноразовых стендах.')
const root = fileURLToPath(new URL('../../',import.meta.url))
const host = process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT ? process.env.DOCKER_HOST :
  execFileSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}).trim()
assert.match(host,/^unix:\/\/\/[^\r\n?#!]+$/)
const env = {...process.env,DOCKER_HOST:host}
for (const key of ['DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH']) delete env[key]
const docker = (...args) => execFileSync('docker',args,{env,timeout:90000,encoding:'utf8'}).trim()
const image = docker('image','inspect','postgres:18','--format','{{.Id}}')
assert.match(image,/^sha256:[a-f0-9]{64}$/)
const output = mkdtempSync(join(tmpdir(),'sql-learn-results-'))
console.log('Каталог результатов',output)

function create(name,init,token) {
  const size = name==='scale' ? 8 : 2
  const id = docker('create','--network=none','--shm-size=512m','--pids-limit=256',
    '--label','org.sql-learn.project-test='+token,
    '--tmpfs','/var/lib/postgresql:rw,size='+size+'g',
    '--mount','type=bind,source='+init+',target=/docker-entrypoint-initdb.d,readonly',
    '-e','POSTGRES_DB=sql_learn','-e','POSTGRES_USER=sql_admin',
    '-e','POSTGRES_PASSWORD=temporary-project-test',image)
  assert.match(id,/^[a-f0-9]{64}$/)
  return id
}

function inspect(id,token) {
  const [info] = JSON.parse(docker('inspect','--type=container',id))
  assert.equal(info.Id,id)
  assert.equal(info.Config.Labels['org.sql-learn.project-test'],token)
  assert.equal(info.Image,image)
  return info
}

async function start(id,init,token,name) {
  const info=inspect(id,token)
  assert.equal(info.HostConfig.NetworkMode,'none')
  assert.deepEqual(Object.keys(info.HostConfig.Tmpfs),['/var/lib/postgresql'])
  assert.equal(info.Mounts.length,1)
  const [mount] = info.Mounts
  assert.ok(mount.Type==='bind' && mount.Source===init && !mount.RW && mount.Destination==='/docker-entrypoint-initdb.d')
  docker('start',id)
  for (let i=0;;i++) {
    try {
      docker('exec',id,'pg_isready','-q','-h','127.0.0.1','-U','sql_admin','-d','sql_learn')
      break
    } catch (e) {
      if (i>=90 || !inspect(id,token).State.Running) throw e
      await delay(500)
    }
  }
  const disk=docker('exec',id,'df','-Pk','/var/lib/postgresql').split('\n').at(-1).split(/\s+/)
  assert.equal(disk[0],'tmpfs')
  assert.ok(Number(disk[3]) > (name==='scale'?7:1)*1024*1024)
  console.log(name,'· свободно на tmpfs, КиБ',disk[3])
}

async function psql(id, slot, clients) {
  const read = slot!=='A' && slot!=='B'
  const options = '-c default_transaction_read_only='+(read?'on':'off')+
    ' -c statement_timeout=60s -c lock_timeout=8s -c idle_in_transaction_session_timeout=180s'+
    ' -c timezone=UTC -c search_path=pg_catalog,sandbox,academy'
  const child = spawn('docker',['exec','-i','--user','postgres','-e','PGAPPNAME=course-'+slot,
    '-e','PGOPTIONS='+options,'-e','PGCLIENTENCODING=UTF8','-e','LC_MESSAGES=C',id,
    'psql','-XAtqw','-v','ON_ERROR_STOP=on','-h','/var/run/postgresql','-U','sql_student','-d','sql_learn'],
    {env,stdio:['pipe','pipe','pipe']})
  const done=once(child,'exit')
  clients.push(async()=>{child.stdin.end(); await done})
  const notifications=[]
  let diagnostics=''
  const notification=line=>{
    if (!line.startsWith('Asynchronous notification')) return false
    notifications.push(line)
    return true
  }
  createInterface({input:child.stderr}).on('line',line=>{
    if (!notification(line)) diagnostics=(diagnostics+'\n'+line).slice(-2000)
  })
  const stream=createInterface({input:child.stdout})[Symbol.asyncIterator]()
  const marker='end_'+randomUUID()
  let busy=false
  async function send(sql,allowError=false) {
    assert.ok(!busy,slot+' выполняет другую команду.')
    busy=true
    try {
      const statement=sql.trimEnd()
      assert.doesNotMatch(statement,/^\s*\\(?!\.$)/m)
      child.stdin.write('\\set ON_ERROR_STOP '+(allowError?'off':'on')+'\n'+statement+
        (/;\s*$|\\\.$/.test(statement)?'':';')+'\n\\echo '+marker+' :SQLSTATE\n')
      const rows=[]
      for (;;) {
        const {value,done}=await stream.next()
        assert.ok(!done,slot+' · '+sql.slice(0,120)+' · '+diagnostics)
        if (value.startsWith(marker+' ')) {
          const code=value.slice(marker.length+1)
          assert.match(code,/^[A-Z0-9]{5}$/)
          if (!allowError) assert.equal(code,'00000',diagnostics)
          return {code,rows}
        }
        if (!notification(value)) rows.push(value)
      }
    } finally {busy=false}
  }
  const {rows:[row]}=await send(`SELECT pg_backend_pid(),current_setting('server_version'),current_database(),
    current_user,current_setting('transaction_read_only'),current_setting('application_name'),
    inet_client_addr() IS NULL,has_schema_privilege('sandbox','CREATE'),
    NOT EXISTS (SELECT FROM pg_class WHERE relnamespace='sandbox'::regnamespace),
    NOT EXISTS (SELECT FROM pg_proc WHERE pronamespace='sandbox'::regnamespace),
    NOT EXISTS (SELECT FROM pg_type WHERE typnamespace='sandbox'::regnamespace)`)
  const [pid,server,...rest]=row.split('|')
  assert.match(server,/^18\./)
  assert.deepEqual(rest,['sql_learn','sql_student',read?'on':'off','course-'+slot,'t','t','t','t','t'])
  return {pid:Number(pid),slot,server,send,notifications}
}

async function exercise(name,id,clients) {
  const journal=new Timeline('terminal')
  const transcript=[]
  const audit=await psql(id,'status',clients)
  // Reading another connection's state does not establish a snapshot in it.
  let pending=Promise.resolve()
  async function connect(slot) {
    const {pid,server,notifications,send}=await psql(id,slot,clients)
    journal.connect(slot,pid)
    async function perform(sql,allowError=false,snapshot=false) {
      journal.send(slot,sql,snapshot)
      const event=journal.entries().at(-1)
      if (!snapshot) transcript.push({slot,sql})
      const start = performance.now()
      const {code,rows}=await send(sql,allowError)
      const elapsed = performance.now()-start
      const status = pending.then(()=>audit.send(`SELECT CASE state WHEN 'idle' THEN 'I'
        WHEN 'idle in transaction' THEN 'T' WHEN 'idle in transaction (aborted)' THEN 'E'
        ELSE '?' END FROM pg_stat_activity WHERE pid=${pid} AND usename=current_user`))
      pending=status.then(()=>{})
      const {rows:[transaction]}=await status
      assert.match(transaction,/^[ITE]$/)
      journal.finish(slot,{pid,transaction,grids:code==='00000'?[{command:event.tags[0],rows:[]}]:[],
        error:code==='00000'?undefined:{code}})
      return {code,rows,elapsed,transaction}
    }
    return {slot,pid,server,notifications,
      run:async sql=>(await perform(sql)).rows,
      timed:sql=>perform(sql),
      // A single statement may return an expected error (e.g. a deadlock).
      result:sql=>perform(sql,true),
      error:async sql=>{
        const {code}=await perform(sql,true)
        assert.notEqual(code,'00000','Ожидалась ошибка PostgreSQL.')
        return code
      },
      observe:async sql=>(await perform(sql,false,true)).rows}
  }
  const a=await connect('A'), b=await connect('B'), observer=await connect('observer')
  assert.equal(new Set([a.pid,b.pid,observer.pid]).size,3)
  const snapshot=async()=>{
    const result=await observer.observe(snapshotSQL({A:a.pid,B:b.pid}))
    const rows=result.map(line=>[line.slice(0,line.indexOf('|')),line.slice(line.indexOf('|')+1)])
    capture(journal,{grids:[{rows,clipped:false}]})
    const entry=journal.entries().at(-1)
    assert.equal(entry.snapshot.length,3)
    const processes=[...entry.snapshot]
    processes.captured=entry.captured
    return processes
  }
  const {run}=await import('./projects/'+name+'.mjs')
  const result=await run({a,b,observer,snapshot})
  assert.ok(result.summary && result.metrics && result.stages)
  if (name==='slow-report' || name==='scale') {
    const tree=parsePlan({raw:JSON.stringify(result.plan),source:a.server})
    assert.equal(tree.error,undefined)
    assert.ok(tree.nodes.some(n=>n.fields['Actual Loops']>0))
  }
  for (const slot of ['A','B','observer']) {
    assert.equal(journal.entries().findLast(e=>e.slot===slot).tx,'I',slot+' оставил открытую транзакцию')
    journal.disconnect(slot)
  }
  assert.equal(journal.entries()[0].id,1)
  const protocol=writeProtocol('terminal',journal.entries())
  assert.deepEqual(readProtocol(protocol).events,JSON.parse(protocol).events)
  assert.doesNotMatch(protocol,/password|PGOPTIONS|session_key|client_addr|usename|application_name/i)
  const record={name,server:a.server,image,recorded:new Date().toISOString(),...result,protocol,transcript}
  writeFileSync(join(output,name+'.json'),JSON.stringify(record),{flag:'wx',mode:0o600})
  console.log(name,a.server,result.summary,JSON.stringify(result.metrics))
}

// Sync cleanup also runs if a signal interrupts an outstanding query.
process.once('SIGINT',()=>process.exit(130))
process.once('SIGTERM',()=>process.exit(143))
for (const name of project==='all'?names:[project]) {
  const folder=mkdtempSync(join(tmpdir(),'sql-learn-project-'))
  const init=resolve(folder,'db','init')
  const token=randomUUID()
  const clients=[]
  let id
  function cleanup() {
    process.off('exit',cleanup)
    if (id) {
      inspect(id,token)
      docker('rm','--force',id)
      assert.equal(docker('ps','-a','-q','--filter','label=org.sql-learn.project-test='+token),'')
      console.log(name,'· временный сервер удалён.')
    }
    rmSync(folder,{recursive:true,force:true})
  }
  process.once('exit',cleanup)
  try {
    const seed=execFileSync('git',['archive','HEAD','--','db/init'],{cwd:root,maxBuffer:2_000_000})
    execFileSync('tar',['-xf','-','-C',folder],{input:seed})
    chmodSync(init,0o755)
    for (const f of readdirSync(init,{withFileTypes:true})) {
      assert.ok(f.isFile() && f.name.endsWith('.sql'))
      chmodSync(join(init,f.name),0o644)
    }
    id=create(name,init,token)
    console.log(name,'· контейнер',id,'· метка',token)
    await start(id,init,token,name)
    await exercise(name,id,clients)
  } finally {
    await Promise.allSettled(clients.map(close=>close()))
    cleanup()
  }
}
