import assert from 'node:assert/strict'
import {checkDemoSQL, launch, shot} from './app.mjs'
import {checkTools} from './query-tools.mjs'
import {checkPostgresDiagram} from './diagram-postgres.mjs'

const labFolder = process.argv[2]
assert.ok(labFolder && process.env.SQLLEARN_TEST_DOCKER_UI === '1', 'Запусти через go test -run TestDockerBrowser')
const sessions = `SELECT application_name, pid, usename
FROM pg_stat_activity
WHERE datname = current_database()
  AND application_name IN ('course-A', 'course-B', 'course-observer')
ORDER BY application_name COLLATE "C";`
checkDemoSQL(sessions)

await launch(async ({page, start}) => {
  const lab = page.locator('.docker-lab')
  const click = name => lab.getByRole('button', {name,exact:true}).click()
  const decide = name => page.locator('.confirm').getByRole('button',{name,exact:true}).click()
  const status = text => page.waitForFunction(text => {
    const box = document.querySelector('.lab-control')
    return box?.querySelector('h3')?.textContent.includes(text) || !!box?.querySelector('.danger-text[role=alert]')
  }, text, {timeout:240000}).then(async () => {
    assert.equal(await lab.locator('.lab-control [role=alert]').count(), 0, await lab.locator('.lab-control').innerText())
    assert.ok((await lab.locator('h3').first().innerText()).includes(text))
  })
  const open = async () => {
    await page.locator('.connection').click()
    await page.getByRole('button',{name:'Открыть лабораторию',exact:true}).click()
  }
  const type = async sql => {
    await lab.locator('.cm-content').click()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(sql)
  }
  const pid = () => lab.locator('.lab-session span').innerText()
  const query = async (sql, value) => {
    await type(sql)
    await page.keyboard.press('Control+Enter')
    await page.waitForFunction(value => document.querySelector('.lab-console .results-table tbody')?.textContent.includes(value), value)
    return pid()
  }
  async function checkSession(expected) {
    const queries = []
    function collect(request) {
      if (request.url().endsWith('/api/lab/query')) {
        const {slot, admin, session} = request.postDataJSON()
        queries.push([slot, admin, Boolean(session)])
      }
    }
    page.on('request', collect)
    await checkTools(page, '.docker-lab')
    // Each session holds a test SELECT. Estimate it without ANALYZE.
    await click('План запроса')
    const plans=page.locator('dialog.query-plans')
    await plans.getByRole('button',{name:'Получить план',exact:true}).click()
    await plans.locator('.plan-info').getByText(/без выполнения/).waitFor()
    await plans.getByRole('button',{name:'Закрыть',exact:true}).click()
    page.off('request', collect)
    // Two explicit measurements in the main editor, each variant and the diagram.
    assert.deepEqual(queries, Array(12).fill([expected, false, true]))
  }
  const volume = () => lab.locator('.lab-control section details code').first().textContent()
  const inspect = async name => {
    await shot(page, name)
    const bad = await lab.evaluate(root => [...root.querySelectorAll('.modal-frame,.lab-body,.lab-control,.lab-console,.lab-tabs,.lab-session,.file-bar,.run-bar')]
      .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className))
    assert.deepEqual(bad, [], 'Переполнение ' + name)
  }
  // Completion preferences are shared. Transferring SQL still requires a separate action.
  await page.getByRole('button',{name:'К практике',exact:true}).click()
  assert.equal(await page.locator('.workbench .filename').innerText(), '01.01.01.01.sql')
  const draft = 'SELECT current_user, count(*) AS products FROM academy.products;'
  const selected = page.locator('.cm-tooltip-autocomplete li[aria-selected=true] .cm-completionLabel')
  await page.locator('.workbench .cm-content').click()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText('SELE')
  await page.keyboard.press('Control+Space')
  assert.equal(await selected.textContent(), 'SELECT')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(draft)
  await page.getByRole('button',{name:'Docker',exact:true}).click()
  await status('Первый запуск')
  await click('Запустить в Docker')
  await status('Сервер запущен')
  const initial = await volume()
  assert.match(initial, /^sql-learn-[a-f0-9]+-data$/)
  await click('Загрузить текст из задания')
  await lab.locator('.cm-content').getByText(draft, {exact:true}).waitFor()
  assert.equal(await lab.locator('.results-table,.lab-session span').count(), 0)
  await lab.locator('.cm-content').click()
  await page.keyboard.press('Control+Enter')
  await lab.locator('.results-table tbody').getByText('sql_student').waitFor()
  const a = await pid()
  assert.equal(await lab.locator('.results-table tbody td:last-child').innerText(), '18')
  await checkPostgresDiagram(page)
  await checkSession('A')
  assert.equal(await pid(), a)
  await type('s')
  await page.keyboard.press('Control+Space')
  assert.equal(await selected.textContent(), 'SELECT')
  await page.keyboard.press('Escape')
  await type(draft + ' -- Docker A')
  await page.keyboard.press('Control+s')
  await decide('Сохранить в задание')
  await page.waitForFunction(() => document.querySelector('.workbench .cm-content').textContent.includes('-- Docker A'))
  assert.equal(await page.locator('.workbench .results-table').count(), 0)
  assert.match(await page.locator('.crumbs .connection').innerText(), /PGlite/)
  await click('Сеанс B')
  const b = await query("SELECT current_setting('application_name') AS session;", 'course-B')
  await checkSession('B')
  // An in-flight query must not be mistaken for an earlier successful run.
  const gate = Promise.withResolvers()
  await page.route('**/api/lab/query', async route => {
    await gate.promise
    await route.continue()
  }, {times:1})
  await type('SELECT 48945 AS marker')
  await page.keyboard.press('Control+Enter')
  await lab.getByRole('button', {name:'Прервать сеанс'}).waitFor()
  for (const name of ['Сравнить запросы', 'ER-диаграмма']) {
    assert.ok(await lab.getByRole('button', {name, exact:true}).isDisabled())
  }
  await click('Прервать сеанс')
  await decide('Отмена')
  gate.resolve()
  await lab.locator('.results-table').getByText('48945').waitFor()
  assert.equal(await pid(), b)
  await click('Наблюдатель')
  const observer = await query("SELECT current_setting('transaction_read_only') AS read_only;", 'on')
  await checkSession('observer')
  await click('Журнал транзакций')
  const journal = page.locator('dialog.tx-journal')
  await journal.getByRole('button',{name:'Снять ожидания'}).click()
  await journal.locator('.tx-graph').waitFor()
  assert.equal(await journal.locator('.tx-graph rect').count(),3)
  await journal.getByRole('button',{name:'Закрыть',exact:true}).click()
  assert.equal(await pid(), observer)
  assert.equal(new Set([a, b, observer]).size, 3)
  // Compare all three session badges with a single observation on the server.
  assert.equal(await query(sessions, 'course-observer'), observer)
  assert.deepEqual(await lab.locator('.results-table tbody td').allInnerTexts(), [
    'course-A', a.slice(4), 'sql_student',
    'course-B', b.slice(4), 'sql_student',
    'course-observer', observer.slice(4), 'sql_student',
  ])
  if (process.env.SCREENSHOTS) {
    await page.locator('.toast').waitFor({state:'hidden'})
    await page.mouse.move(1, 1)
    await shot(page, 'lab-sessions')
  }
  await click('Сеанс A')
  assert.equal(await query('SELECT product_id, product_name, price\nFROM academy.products\nORDER BY product_id LIMIT 4;', 'Orbit Mouse'), a)
  await inspect('lab-desktop')
  await click('Администратор')
  await type('SELECT current_user;')
  await lab.getByRole('button',{name:/^Проверить и выполнить/}).click()
  await decide('Отмена')
  // No privileged SQL is sent from a test. Confirm the role gate on each
  // tool, then exercise the confirmed UI path with a local transport fixture.
  await click('Сравнить запросы')
  const comparison = page.locator('.comparison')
  const variant = i => comparison.getByRole('button', {name:'Выполнить вариант ' + i})
  await variant(1).click()
  await decide('Отмена')
  assert.equal(await comparison.locator('.results-table').count(), 0)
  await comparison.getByRole('button',{name:'Закрыть'}).click()
  await click('ER-диаграмма')
  await decide('Отмена')
  await page.locator('.er-diagram [role=alert]').waitFor()
  await page.locator('.er-diagram [aria-label="Закрыть"]').click()
  assert.equal(await lab.locator('.lab-session span').count(),0)
  const privileged = []
  await page.route('**/api/lab/query', async route => {
    const {slot, admin, session, sql} = route.request().postDataJSON()
    const catalog = sql.includes('pg_catalog.pg_class')
    privileged.push([slot, admin, session, catalog])
    const grid = {columns:[{name:'current_user', type:'name'}], rows:[['sql_admin']], count:1, number:1, command:'SELECT 1', clipped:false}
    if (catalog) grid.rows = [['version', JSON.stringify([[[1,'sandbox','private_table',true,'r',true]],[[1,1,'id','integer',false]],[],[]])]]
    await route.fulfill({json:{session:'fixture', pid:999, transaction:'I', elapsed:1, notices:[], grids:[grid]}})
  })
  await click('Сравнить запросы')
  for (const i of [1,2]) {
    await variant(i).click()
    await decide('Выполнить как sql_admin')
    await comparison.locator('.output').nth(i-1).getByText('sql_admin', {exact:true}).waitFor()
  }
  await comparison.getByRole('button',{name:'Различия'}).click()
  assert.equal(await comparison.locator('.difference-status').innerText(),'Результаты совпадают')
  await comparison.getByRole('button',{name:'Закрыть'}).click()
  await click('ER-диаграмма')
  await decide('Выполнить как sql_admin')
  await page.locator('.er-node[data-table="sandbox.private_table"]').waitFor()
  await page.locator('.er-diagram [aria-label="Закрыть"]').click()
  assert.deepEqual(privileged, [['admin',true,'',false],['admin',true,'fixture',false],['admin',true,'fixture',true]])
  await page.unroute('**/api/lab/query')
  await page.route('**/api/lab/disconnect', route => route.fulfill({json:{}}), {times:1})
  await click('Завершить сеанс')
  await lab.locator('.lab-session span').waitFor({state:'hidden'})
  await click('Сеанс A')
  await page.setViewportSize({width:320,height:800})
  await inspect('lab-mobile')
  await page.setViewportSize({width:1280,height:850})
  await click('Вернуть исходную базу')
  await decide('Отмена')
  assert.equal(await pid(),a)
  await click('Завершить сеанс')
  await lab.locator('.lab-session span').waitFor({state:'hidden'})
  await click('Сравнить запросы')
  assert.equal(await comparison.locator('.results-table').count(), 0)
  await comparison.getByRole('button',{name:'Закрыть'}).click()
  await click('ER-диаграмма')
  await page.locator('.er-node').first().waitFor()
  await page.locator('.er-diagram [aria-label="Закрыть"]').click()
  assert.notEqual(await pid(), a)
  await click('Остановить сервер')
  await decide('Остановить сервер')
  await status('Сервер остановлен')
  assert.equal(await volume(),initial)
  await page.goto(await start())
  await open()
  await status('Сервер остановлен')
  await click('Запустить в Docker')
  await status('Сервер запущен')
  assert.equal(await volume(),initial)
  await click('Вернуть исходную базу')
  await decide('Удалить данные и пересоздать')
  await page.waitForFunction(old => {
    const name = document.querySelector('.lab-control section details code')?.textContent
    return name && name !== old
  }, initial, {timeout:150000})
  await status('Сервер запущен')
  await query('SELECT count(*) AS orders FROM academy.orders;', '31')
  console.log('Docker: первый урок, перенос SQL без автозапуска, три сеанса, отмена прав администратора, остановка, перезапуск и сброс проверены.')
}, {labFolder})
