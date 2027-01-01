import assert from 'node:assert/strict'
import {shot} from './app.mjs'

// Start with an empty Plans dialog. Nothing in this test should request SQL.
export async function checkPlans(page) {
  const view = page.locator('.plans:visible')
  const button = name => view.getByRole('button', {name, exact: true})
  const plan = side => view.getByRole('combobox', {name: 'План ' + side})
  const nodes = side => view.locator('.plan-tree').nth(side - 1).locator('.plan-node')
  const analysis = view.locator('.plan-comparison')
  const details = view.locator('.plan-details')
  const width = async () => {
    const bad = await view.locator('.plan-tree,.plan-comparison,.plan-columns,.plan-details,.plan-node,.plan-pane')
      .evaluateAll(items => items.filter(x => x.scrollWidth > x.clientWidth + 2).map(x => x.className))
    assert.deepEqual(bad, [])
    assert.ok(await view.evaluate(x => x.scrollWidth <= x.clientWidth + 2))
  }
  const insert = async (raw, info = false) => {
    const input = view.getByRole('textbox', {name: 'План в формате JSON'})
    if (!await input.isVisible()) await button('Вставить JSON').press('Enter')
    await input.fill(raw)
    if (info) {
      await view.locator('.plan-import summary').press('Space')
      await view.getByLabel('Источник', {exact: true}).fill('План из лаборатории')
      await view.getByLabel('Условия запуска').fill('Индекс создан')
      await view.getByLabel('Версия сервера').fill('PostgreSQL 18.2')
      await view.getByLabel('Текст запроса', {exact: true}).fill('SELECT 1')
    }
    await button('Добавить план').click()
    await input.waitFor({state: 'hidden'})
  }
  const viewport = page.viewportSize()
  await view.waitFor()
  const scan = {'Node Type': 'Seq Scan', 'Relation Name': 'orders', 'Plan Rows': 2}
  const tree = {Plan: { 'Node Type': 'Append', Plans: [scan, scan] }}
  const raw = JSON.stringify([tree])
  await insert(raw, true)
  assert.equal(await nodes(1).count(), 3)
  assert.match(await view.innerText(), /PostgreSQL 18\.2/)
  assert.match(await view.innerText(), /Индекс создан/)
  assert.match(await view.innerText(), /План из лаборатории/)
  assert.match(await details.innerText(), /Нет данных о запусках/)
  assert.equal(await view.locator('.plan-raw pre').textContent(), raw)
  await width()

  const other = JSON.stringify([{Plan: {
    'Node Type': 'Gather Merge', 'Parallel Aware': true, 'Workers Planned': 2, 'Workers Launched': 1,
    'Unknown': '<i>Текст</i>', 'Plan Rows': 3, 'Actual Loops': 1, 'Actual Rows': 2, Plans: [
      {...scan, 'Node Type': 'Index Scan', 'Plan Rows': 4, 'Actual Loops': 0, 'Actual Rows': 0},
      {...scan, 'Actual Loops': 1, 'Actual Rows': 0, 'Actual Total Time': 0},
      {'Node Type': 'New operation', 'Shared Hit Blocks': 7, 'Actual Loops': 3, 'Actual Rows': 1,
        Workers: [{'Worker Number': 0, 'Actual Rows': 1, 'Actual Loops': 1}]},
    ],
  }, 'Execution Time': 0.1}])
  await insert(other)
  assert.equal(await nodes(2).count(), 4)
  assert.match(await nodes(2).nth(1).innerText(), /не выполнялся/)
  assert.match(await nodes(2).nth(2).innerText(), /вернул 0 строк/)
  assert.match(await analysis.innerText(), /Несколько узлов/)
  await details.nth(1).getByText('Все поля узла', {exact:true}).press('Enter')
  await details.nth(1).locator('pre').waitFor()
  assert.match(await details.nth(1).innerText(), /<i>Текст<\/i>/)
  assert.equal(await details.nth(1).locator('i').count(), 0)
  await nodes(2).nth(3).press('Space')
  assert.match(await details.nth(1).innerText(), /нет описания этой операции/)
  assert.equal(await details.nth(1).locator('dl div').filter({hasText:'Общие · из кеша'}).locator('dd').innerText(), '7')
  await details.nth(1).getByText(/Рабочие процессы ·/).press('Enter')
  assert.match(await details.nth(1).locator('.plan-worker').innerText(), /Рабочий процесс №0/)
  await nodes(1).nth(1).press('Enter')
  await nodes(2).nth(1).press('Enter')
  await button('Сопоставить узлы').press('Enter')
  assert.match(await analysis.innerText(), /Сопоставлены вручную/)
  const diff = analysis.locator('.plan-fields:visible tbody tr').filter({hasText:'Plan Rows'})
  assert.deepEqual(await diff.locator('td').allTextContents(), ['2', '4', '+2'])
  await width()
  await analysis.scrollIntoViewIfNeeded()
  await shot(page, 'plan-pair')
  await page.setViewportSize({width:320, height:680})
  await width()
  await shot(page, 'plan-narrow')
  await page.setViewportSize(viewport)

  const broken = '[{"Plan":{"Node Type": "Limit", "Plans":['
  await insert(broken)
  assert.match(await view.getByRole('alert').innerText(), /полный вывод EXPLAIN/)
  assert.equal(await view.locator('.plan-raw[open] pre').textContent(), broken)
  assert.equal(await analysis.count(), 0)
  await plan(2).selectOption('1')
  assert.match(await analysis.innerText(), /Пар узлов · 1/)
  await plan(1).selectOption('1')
  assert.equal(await plan(2).inputValue(), '0')
  assert.match(await analysis.innerText(), /Сопоставлены вручную/)
  assert.deepEqual(await diff.locator('td').allTextContents(), ['4', '2', '-2'])
  await button('Сбросить ручной выбор').press('Enter')
  assert.match(await analysis.innerText(), /Пар узлов · 0/)
  await plan(2).selectOption('-1')
  assert.equal(await analysis.count(), 0)
  await insert(JSON.stringify([{Plan: {'Node Type': 'Limit', Plans: [JSON.parse(other)[0].Plan]}}]))
  assert.match(await analysis.innerText(), /Положение изменилось/)
  await analysis.locator('.plan-summary summary').press('Space')
  assert.match(await analysis.innerText(), /Без пары в плане 1/)
  await analysis.locator('.plan-pair').last().press('Enter')
  assert.equal(await nodes(1).last().getAttribute('aria-pressed'), 'true')
  await width()
}
