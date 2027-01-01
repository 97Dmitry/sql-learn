import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {parseSync} from 'libpg-query'

// Use the same read-only connection settings as check-lecture-examples.py.
// Keep each command in its own -c argument. In particular, neither psql nor
// a shell may interpret backslashes or line breaks inside a SQL string.
export function checkNative(jobs,plans,compare) {
  const container = process.env.COURSE_CONTAINER
  assert.equal(container,'sql-learn-verify-postgres')
  const options = ['default_transaction_read_only=on','statement_timeout=10s','lock_timeout=2s',
    'search_path=pg_catalog,academy','TimeZone=UTC','DateStyle=ISO,MDY','IntervalStyle=postgres','extra_float_digits=1']
  const args = ['exec','-e','PGOPTIONS=' + options.map(x=>'-c '+x).join(' '),container,
    'psql','-XqA','-v','ON_ERROR_STOP=1','-U','sql_student','-d','sql_learn',
    '-P','footer=off','-P','null=\x1d','-F','\x1f','-R','\x1e']
  function run(commands) {
    return execFileSync('docker',[...args,...commands.flatMap(sql=>['-c',sql])],{
      encoding:'utf8',timeout:120_000,maxBuffer:32*1024*1024,
    })
  }
  const check = run(["SELECT current_user,current_setting('transaction_read_only'),current_setting('server_version')"])
  assert.match(check,/\x1esql_student\x1fon\x1f18\./)
  function grid(raw) {
    const [header,...data] = raw.split('\x1e')
    const columns = header.split('\x1f').map(name=>({name}))
    const rows = data.map(line=>{
      const values = line.split('\x1f').map(field=>field==='\x1d' ? null : field)
      assert.equal(values.length,columns.length,'Нарушена граница полей в результате psql')
      return values
    })
    return {columns,rows}
  }
  const marker = "SELECT 'sql-learn-end' AS boundary"
  for (let start=0;start<jobs.length;start+=12) {
    const commands = []
    const batch = jobs.slice(start,start+12)
    for (const [j,[,sql]] of batch.entries()) {
      const plan = plans[start+j].plan
      assert.ok(plan.sql,plan.reason)
      const {stmts} = parseSync(plan.sql)
      assert.ok(stmts.length === 1 && stmts[0].stmt.SelectStmt, batch[j][0])
      commands.push(sql,marker,plan.sql,marker)
    }
    const parts = run(commands).split('\nboundary\x1esql-learn-end\n')
    assert.equal(parts.pop(),'')
    assert.equal(parts.length,2*batch.length)
    batch.forEach((_,j)=>compare('PostgreSQL',start+j,grid(parts[j*2]),grid(parts[j*2+1])))
  }
}
