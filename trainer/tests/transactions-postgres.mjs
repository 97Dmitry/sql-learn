// Explicit integration test on a fresh checkout of only the verification
// fixture. No student profile, user SQL file, existing service or host port.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {chmodSync,mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {readProtocol,writeProtocol} from '../src/shared/transactions/index.ts'

const flags = process.argv.slice(2)
assert.ok(!flags.length || flags.length === 1 && flags[0] === '--wait-graph')
const root = fileURLToPath(new URL('../../',import.meta.url))
const fixture = 'infra/verify.compose.yml'
const name = 'sql-learn-verify-postgres'
const script = readFileSync(join(root,'scripts/lab-protocol.sql'),'utf8')
for (const line of script.split('\n').map(s => s.trim()).filter(s => s.startsWith('\\'))) {
  assert.match(line,/^\\(?:if |else$|endif$|set journal_|unset journal_|g \(format=unaligned tuples_only=on\)$)/)
}

const host = process.env.DOCKER_HOST && !process.env.DOCKER_CONTEXT ? process.env.DOCKER_HOST :
  execFileSync('docker',['context','inspect','--format','{{.Endpoints.docker.Host}}'],{encoding:'utf8'}).trim()
assert.match(host,/^unix:\/\/\/[^\r\n?#!]+$/)
const env = {...process.env,DOCKER_HOST:host}
for (const key of ['DOCKER_CONTEXT','DOCKER_TLS','DOCKER_TLS_VERIFY','DOCKER_CERT_PATH','COMPOSE_FILE',
                   'COMPOSE_PROJECT_NAME','COMPOSE_PROFILES','COMPOSE_ENV_FILES']) delete env[key]
const docker = (...args) => execFileSync('docker',args,{env,timeout:100000,encoding:'utf8'}).trim()
const present = () => docker('ps','-a','--no-trunc','-q','--filter','name=^/'+name+'$')
const version = docker('image','inspect','postgres:18','--format','{{.Id}}')
assert.equal(present(),'','Имя стенда уже занято.')
const folder = mkdtempSync(join(tmpdir(),'sql-learn-psql-'))
const compose = (...args) => docker('compose','--project-name','sql-learn-verify','-f',join(folder,fixture),...args)

function ownContainer() {
  const id = present()
  if (!id) return
  const labels = JSON.parse(docker('inspect','--type=container','--format','{{json .Config.Labels}}',id))
  if (labels['com.docker.compose.project.config_files'] !== resolve(folder,fixture)) return
  assert.match(id,/^[a-f0-9]{64}$/)
  assert.equal(labels['com.docker.compose.project'],'sql-learn-verify')
  assert.equal(labels['com.docker.compose.service'],'postgres')
  return id
}

async function connection(id,slot,clients) {
  const options = '-c default_transaction_read_only=on -c statement_timeout=12s -c lock_timeout=5s ' +
    '-c idle_in_transaction_session_timeout=30s -c timezone=UTC -c search_path=pg_catalog'
  const child = spawn('docker',['exec','-i','--user','postgres','-e','PGAPPNAME=course-'+slot,
    '-e','PGOPTIONS='+options,'-e','PGCLIENTENCODING=UTF8',id,'psql','-XAtqw','-v','ON_ERROR_STOP=on',
    '-h','/var/run/postgresql','-U','sql_student','-d','sql_learn'],{env,stdio:['pipe','pipe','pipe']})
  const done = once(child,'exit')
  clients.push(async () => {child.stdin.end(); await done})
  let diagnostics = ''
  child.stderr.setEncoding('utf8').on('data',chunk => {diagnostics += chunk})
  const output = createInterface({input:child.stdout})[Symbol.asyncIterator]()
  async function run(sql) {
    child.stdin.write(sql + '\n\\echo END_STEP\n')
    const rows = []
    for (;;) {
      const row = await output.next()
      assert(!row.done,'psql ' + slot + ' прекратил работу. ' + diagnostics.slice(-500))
      if (row.value === 'END_STEP') return rows
      rows.push(row.value)
    }
  }
  const [info] = await run(`SELECT pg_backend_pid(), current_user, current_setting('transaction_read_only'),
     current_setting('server_version'), current_setting('application_name'), inet_client_addr() IS NULL;`)
  const [pid,user,readOnly,server,app,local] = info.split('|')
  assert.match(server,/^18\./)
  assert.deepEqual([user,readOnly,app,local],['sql_student','on','course-'+slot,'t'])
  return {run,pid:Number(pid),server,user,slot}
}

async function exercise(id,clients) {
  const a = await connection(id,'A',clients)
  const b = await connection(id,'B',clients)
  const observer = await connection(id,'observer',clients)
  const outsider = await connection(id,'outside',clients)
  assert.equal(new Set([a.pid,b.pid,observer.pid,outsider.pid]).size,4)
  const lines = []
  async function mark(client,options = {}) {
    const commands = Object.entries(options).map(([k,v]) => '\\set journal_' + k + ' ' + v).join('\n')
    const result = await client.run(commands + '\n' + script)
    assert.equal(result.length,1)
    const [line] = result
    assert.doesNotMatch(line,/PRIVATE_|password|usename|application_name|client_addr|backend_start|session_key|query_text/i)
    const event = readProtocol(line).events[0]
    assert.equal(event.pid,client.pid)
    assert.equal(event.slot,client.slot)
    lines.push(line)
    return event
  }
  const snapshot = async () => {
    const event = await mark(observer,{event:'snapshot',a:a.pid,b:b.pid,tx:'I'})
    assert.deepEqual(event.snapshot.map(p => p.pid),[a.pid,b.pid,observer.pid])
    return event.snapshot
  }
  for (const client of [a,b,observer]) assert.equal((await mark(client)).kind,'connect')
  await mark(a,{event:'send',tag:'BEGIN',tx:'I'})
  await a.run('BEGIN READ ONLY;')
  await mark(a,{event:'finish',tag:'BEGIN',tx:'T'})
  await a.run('SAVEPOINT private_point;')
  await mark(a,{event:'finish',tag:'SAVEPOINT',tx:'T'})
  const sent = await mark(a,{event:'send',tag:"'SELECT PRIVATE_VALUE'"})
  assert.deepEqual(sent.tags,['SQL'])
  // A failed transaction rejects the logging SELECT. Preserve SQLSTATE
  // locally in psql and issue the next read only after recovery.
  await a.run('\\set ON_ERROR_STOP off\nSELECT 1/0;\n\\set journal_code :SQLSTATE\n' +
    '\\set ON_ERROR_STOP on\nROLLBACK TO SAVEPOINT private_point;')
  const error = await mark(a,{event:'finish',tag:'SELECT',tx:'E'})
  assert.equal(error.code,'22012')
  assert.equal((await mark(a,{event:'finish',tag:"'ROLLBACK TO'",tx:'T'})).code,undefined)
  await a.run('ROLLBACK;')
  await mark(a,{event:'finish',tag:'ROLLBACK',tx:'I'})
  await b.run("SELECT 'PRIVATE_VALUE';")
  await outsider.run("SELECT 'PRIVATE_TEXT';")
  assert.deepEqual(await outsider.run(script),[])
  const filtered = await mark(observer,{event:'snapshot',a:outsider.pid,b:b.pid})
  assert.deepEqual(filtered.snapshot.map(p => p.pid),[b.pid,observer.pid])
  assert((await snapshot()).every(p => p.blockers.length === 0))
  if (flags.includes('--wait-graph')) {
    const {checkWaiting} = await import('./transactions-waiting.mjs')
    await checkWaiting(a,b,snapshot)
  }
  for (const client of [a,b,observer]) await mark(client,{event:'close',tx:'I'})
  const protocol = readProtocol(lines.join('\n'))
  assert.deepEqual(readProtocol(writeProtocol(protocol.source,protocol.events)),protocol)
  console.log('PostgreSQL ' + a.server + ', ' + a.user + ', только чтение. Строк JSON из psql — ' + lines.length + '.')
}

const clients = []
try {
  const archive = execFileSync('git',['archive','HEAD','--','db/init',fixture],{cwd:root,maxBuffer:2_000_000})
  execFileSync('tar',['-xf','-','-C',folder],{input:archive})
  for (const directory of ['','db','db/init','infra']) chmodSync(join(folder,directory),0o755)
  for (const f of readdirSync(join(folder,'db/init'),{withFileTypes:true})) {
    assert.ok(f.isFile() && f.name.endsWith('.sql'))
    chmodSync(join(folder,'db/init',f.name),0o644)
  }
  chmodSync(join(folder,fixture),0o644)
  assert.equal(compose('ps','-a','-q'),'','В проекте проверки уже есть контейнер.')
  assert.equal(present(),'')
  compose('up','-d','--wait','--wait-timeout','80','--no-recreate','--pull','never')
  const id = ownContainer()
  assert.ok(id,'Не удалось подтвердить принадлежность стенда.')
  const inspect = field => docker('inspect','--type=container','--format',field,id)
  assert.equal(inspect('{{.Image}}'),version)
  assert.equal(inspect('{{.HostConfig.NetworkMode}}'),'none')
  assert.deepEqual(JSON.parse(inspect('{{json .HostConfig.Tmpfs}}')),{'/var/lib/postgresql':''})
  const mounts = JSON.parse(inspect('{{json .Mounts}}'))
  assert.equal(mounts.length,1)
  assert.equal(mounts[0].Source,resolve(folder,'db/init'))
  assert.equal(mounts[0].Destination,'/docker-entrypoint-initdb.d')
  assert.equal(mounts[0].RW,false)
  await exercise(id,clients)
} finally {
  await Promise.allSettled(clients.map(close => close()))
  const owned = ownContainer()
  if (owned) {
    docker('rm','--force',owned)
    assert.notEqual(present(),owned)
    console.log('Собственный одноразовый стенд удалён.')
  }
  rmSync(folder,{recursive:true})
}
