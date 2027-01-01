import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {launch,shot} from './app.mjs'

await launch(async ({page}) => {
  const button = (name, root = page) => root.getByRole('button',{name,exact:true})
  const journal = page.locator('.tx-journal')
  const work = page.locator('.workbench')
  const lab = page.locator('.docker-lab')
  const inspect = async name => {
    await shot(page,name)
    assert.deepEqual(await journal.evaluate(root => [...root.querySelectorAll('.modal-frame,.tx-grid,.tx-bar,.tx-info,.tx-list')]
      .filter(el => el.scrollWidth > el.clientWidth+2).map(el => el.className)), [])
  }
  async function save(label) {
    const download = page.waitForEvent('download')
    await button(label,journal).click()
    const content = await readFile(await (await download).path(),'utf8')
    assert.doesNotMatch(content,/PRIVATE_|password|ticket|usename|application_name/i)
    return JSON.parse(content)
  }
  await page.locator('.connection').click()
  await button('Включить песочницу').click()
  await button('Включить').click()
  await page.locator('.connection .waiting').waitFor({timeout:65000})
  const run = async sql => {
    await work.locator('.cm-content').click()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(sql)
    await page.keyboard.press('Control+Enter')
    await page.locator('.connection .waiting').waitFor()
  }
  await run("BEGIN READ ONLY; SAVEPOINT private_name; SELECT 'PRIVATE_VALUE'")
  await work.locator('.results-table').getByText('PRIVATE_VALUE').waitFor()
  await run('SELECT 1/0')
  await work.locator('.sql-error').waitFor()
  await run('ROLLBACK TO private_name')
  await run('ROLLBACK')
  await button('Журнал транзакций',work).click()
  await journal.locator('.tx-events').getByText('Ответ ROLLBACK TO',{exact:true}).waitFor()
  const first = await save('Скачать список')
  assert.equal(first.source,'sandbox')
  assert.deepEqual(first.events.filter(e => e.kind === 'finish').map(e => e.tx),['T','E','T','I'])
  assert(first.events.every(e => e.slot === 'sandbox' && e.pid > 0))
  assert(first.events.some(e => e.code === '22012'))
  await inspect('transactions-pglite')
  await button('Закрыть',journal).click()

  // Never reach the Docker engine. All sessions and lock samples below
  // are fixtures, including an unrelated request that must not be replayed.
  const calls = []
  const ports = {A:101,B:202,observer:303}
  await page.route('**/api/lab**', async route => {
    const endpoint = new URL(route.request().url()).pathname
    if (endpoint === '/api/lab') return route.fulfill({json:{state:'running',generation:'fixture'}})
    if (endpoint === '/api/lab/disconnect') return route.fulfill({json:{}})
    assert.equal(endpoint,'/api/lab/query')
    const {slot,sql} = route.request().postDataJSON()
    calls.push(slot)
    assert(slot === 'observer' ? sql.includes('pg_blocking_pids') : sql === 'SELECT pg_catalog.pg_backend_pid()')
    const processes = Object.entries(ports).map(([slot,pid]) => ({
      slot,pid,state:'active',wait:slot === 'B' ? 'Lock' : null,event:slot === 'B' ? 'transactionid' : null,
      blockers:slot === 'B' ? [101] : [],started:Date.now(),transaction:null,command:Date.now(),omitted:0,
      locks:[{resource:'transactionid',mode:'ShareLock',xid:9,since:null,relation:null,granted:slot !== 'B'}],
    }))
    const rows = slot === 'observer' ? processes.map(p => [String(Date.now()),JSON.stringify(p)]) : [[String(ports[slot])]]
    const grid = {rows,number:1,command:'SELECT 1',columns:[],count:rows.length,clipped:false}
    await route.fulfill({json:{session:'PRIVATE_TICKET_'+slot,pid:ports[slot],transaction:'I',grids:[grid],notices:[],elapsed:2}})
  })
  await button('Docker').click()
  await button('Журнал транзакций',lab).click()
  await button('Подключить A и B',journal).click()
  await button('Снять ожидания',journal).click()
  await journal.locator('.tx-graph').waitFor()
  assert.match(await journal.innerText(),/PID 202 → PID 101/)
  const state = await save('Скачать список')
  assert.equal(state.source,'docker')
  assert(state.events.every(e => e.slot !== 'sandbox'))
  await journal.locator('.tx-row input').first().check()
  const selected = await save('Скачать выбранное (1)')
  assert.deepEqual(selected.events,[state.events.at(-1)])
  await inspect('transactions-docker')
  const upload = async value => journal.locator('input[type=file]').setInputFiles({
    name:'example.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value)),
  })
  await upload(selected)
  await button('Вернуться в журнал',journal).waitFor()
  assert.equal(await journal.locator('.tx-row').count(),1)
  await upload({format:'broken'})
  await journal.getByRole('alert').waitFor()
  assert.equal(await journal.locator('.tx-row').count(),1)
  await button('Вернуться в журнал',journal).click()
  await page.setViewportSize({width:360,height:720})
  await inspect('transactions-mobile')
  assert.deepEqual(calls,['A','B','observer'])
  await button('Закрыть',journal).click()
  await button('Закрыть',lab).click()
  console.log('Проверены журнал песочницы и граф Docker на тестовых данных. Импорт и просмотр не запускают SQL.')
})
