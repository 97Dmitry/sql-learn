import assert from 'node:assert/strict'
import {checkTools} from './query-tools.mjs'

const button = (root,name) => root.getByRole('button',{name,exact:true})
const sql = 'SELECT 42 AS checked'

// Run on the first stage of every project in a temporary browser profile.
// Never execute a restored draft or a command from a project description.
export async function checkProjectEditor(page,project) {
  const section = page.locator('.project-page[data-project]')
  assert.equal(await section.getAttribute('data-project'),project.id)
  const root = section.locator('.project-editor')
  const field = root.locator('.cm-content[aria-label="SQL проекта"]')
  const menu = name => root.getByRole('combobox',{name,exact:true})
  const mode = menu('Данные запроса')
  const current = await mode.inputValue()
  assert.equal(current,'local')
  await field.focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(sql)
  if (project.id === 'sales') await checkTools(page,'.project-editor')
  for (const name of ['Сравнить запросы','ER-диаграмма','Разобрать по шагам','План запроса','Лаборатория Docker']) {
    assert.ok(await button(root,name).isEnabled(),project.id+' · '+name)
  }

  const output = root.locator('.output')
  const run = async () => {
    assert.equal(await field.innerText(),sql)
    await root.locator('.run-bar .execute').click()
    await output.getByRole('cell',{name:'42',exact:true}).waitFor({timeout:80000})
    assert.match(await output.locator('thead th').nth(1).textContent(),/^checked/)
    assert.deepEqual(await output.locator('tbody td').allTextContents(),['42'])
  }
  const attach = async (label,kind) => {
    const rows = section.locator('.project-work > .project-evidence li[data-kind="'+kind+'"]')
    const before = await rows.count()
    await button(root,label).click()
    await rows.nth(before).waitFor({state:'attached'})
    assert.equal(await rows.count(),before+1)
  }

  await run()
  await attach('Приложить результат','observation')
  await button(root,'Получить план JSON').click()
  await button(root,'Приложить план JSON').waitFor({timeout:30000})
  const raw = await output.locator('tbody td').textContent()
  assert.equal(JSON.parse(raw)[0].Plan['Node Type'],'Result')
  await button(root,'План запроса').click()
  const plans = page.locator('dialog.query-plans')
  await plans.locator('.plan-node').first().waitFor()
  await button(plans,'Закрыть').click()
  await attach('Приложить план JSON','plan')

  await mode.selectOption('variant')
  const linked = menu('Связанное задание')
  const ids = await linked.locator('option').evaluateAll(options=>options.map(o=>o.value))
  assert.deepEqual(ids,project.stages[0].exercises)
  await linked.selectOption(ids.at(-1))
  const data = menu('Набор данных')
  assert.deepEqual(await data.locator('option').evaluateAll(options=>options.map(o=>o.value)),['0','1','2'])
  await data.selectOption('1')
  assert.ok(await button(root,'Приложить результат').isDisabled())
  assert.equal(await output.locator('.results-table').count(),0)
  const viewport = page.viewportSize()
  await page.setViewportSize({width:320,height:680})
  try {
        assert.ok(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1),project.id)
    assert.deepEqual(await page.locator('.project-page,.project-work,.project-stage,.study-page').evaluateAll(elements=>
      elements.filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className)),[],project.id)
  } finally {await page.setViewportSize(viewport)}
  await Promise.all([page.waitForEvent('worker',{timeout:30000}),run()])
  await attach('Приложить результат','variant')
  await data.selectOption('2')
  assert.ok(await button(root,'Приложить результат').isDisabled())
  await mode.selectOption(current)
  assert.equal(await mode.inputValue(),current)
  assert.equal(await field.innerText(),sql)
  for (const kind of ['observation','variant','plan']) {
    assert.ok(await section.locator('.project-work > .project-evidence li[data-kind="'+kind+'"]').count(),project.id+' · '+kind)
  }
}
