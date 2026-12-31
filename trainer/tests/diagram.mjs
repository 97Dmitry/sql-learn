import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const schema = JSON.parse(readFileSync(new URL('../schema.json', import.meta.url), 'utf8'))
const tables = async diagram => (await diagram.locator('.er-node').evaluateAll(nodes => nodes.map(n => n.dataset.table))).sort()

async function open(page) {
  await page.locator('.workbench [aria-label="ER-диаграмма"]').click()
  const diagram = page.getByRole('dialog', {name:'ER-диаграмма', exact:true})
  await diagram.locator('.er-node').first().waitFor()
  return diagram
}

async function replace(page, editor, code) {
  await editor.focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(code)
}

export async function checkDiagram(page) {
  const d = await open(page)
  const click = name => d.getByRole('button', {name, exact:true}).click()
  const nodes = d.locator('.er-node')
  assert.deepEqual(await tables(d), schema.map(t => 'academy.' + t.name).sort())
  assert.equal(await d.locator('.er-data').count(), 0)
  await nodes.first().focus()
  await page.keyboard.press('End')
  assert.equal(await nodes.last().getAttribute('aria-pressed'), 'true')
  await page.keyboard.press('Home')
  assert.equal(await nodes.first().getAttribute('aria-pressed'), 'true')
  const search = d.getByRole('textbox', {name:'Поиск по имени таблицы или столбца'})
  await search.fill('order_id')
  assert.deepEqual(await tables(d), schema.filter(t => t.columns.some(c => c.name.includes('order_id')))
    .map(t => 'academy.' + t.name).sort())
  await search.fill('orders')
  assert.deepEqual(await tables(d), ['academy.orders'])
  await click('Таблицы задания')
  await d.locator('[data-table="academy.products"]').waitFor()
  await click('Таблицы текущего SQL')
  assert.deepEqual(await tables(d), ['academy.products'])
  await click('Показать связанные таблицы')
  await click('academy.product_suppliers')
  assert.match(await d.locator('.er-key').first().innerText(), /product_id, supplier_id/)
  await d.locator('[data-target="academy.products"]').click()
  await click('Показать строки')
  await d.locator('.er-data tbody tr').first().waitFor()
  assert.equal(await d.locator('.er-data tbody tr').count(), schema.find(t => t.name === 'products').count)
  await page.keyboard.press('ArrowDown')
  assert.equal(await d.locator('.er-data tbody button').nth(1).getAttribute('aria-pressed'), 'true')
  await click('К схеме')
  await page.keyboard.press('Escape')
  await d.waitFor({state:'hidden'})
  console.log('ER-диаграмма: каталог, фильтры, соседние таблицы, составной ключ, строки и клавиатура.')
}

// Run only in the browser test's isolated PGlite sandbox.
export async function checkSandboxDiagram(page) {
  const editor = page.locator('.workbench .cm-content')
  const run = async (sql, marker) => {
    await replace(page, editor, sql)
    await page.keyboard.press('Control+Enter')
    await page.locator('.workbench .results-table').getByText(marker, {exact:true}).waitFor()
  }
  await run(`BEGIN;
CREATE TABLE sandbox.er_team (grp int, code text, PRIMARY KEY (grp, code));
CREATE TABLE sandbox.er_member (grp int, code text, member int PRIMARY KEY,
  FOREIGN KEY (grp, code) REFERENCES sandbox.er_team);
CREATE TABLE sandbox.er_other (grp int, code text);
CREATE VIEW sandbox.er_view AS SELECT 1 AS x;
INSERT INTO sandbox.er_team VALUES (1,'O''Neil'), (2,'O''Neil');
INSERT INTO sandbox.er_member VALUES (1,'O''Neil',4), (2,'O''Neil',5), (1,'O''Neil',6), (1,NULL,7);
INSERT INTO sandbox.er_member SELECT 2,'O''Neil',i FROM generate_series(8,111) i;
SELECT 'er-ready' AS state`, 'er-ready')
  const d = await open(page)
  assert.deepEqual((await tables(d)).filter(id => id.startsWith('sandbox.')),
    ['sandbox.er_member','sandbox.er_other','sandbox.er_team'])
  await d.getByRole('button', {name:'Редактировать SQL'}).click()
  const sql = d.locator('.cm-content')
  await replace(page, sql, 'WITH users AS (SELECT * FROM sandbox.er_team) SELECT * FROM users')
  await d.getByRole('button', {name:'Таблицы текущего SQL'}).click()
  assert.deepEqual(await tables(d), ['sandbox.er_team'])
  await replace(page, sql, 'SELECT * FROM (SELECT * FROM sandbox.er_member) AS orders')
  await d.locator('[data-table="sandbox.er_member"]').waitFor()
  assert.deepEqual(await tables(d), ['sandbox.er_member'])
  assert.equal(await d.locator('.er-link').count(), 1)
  await d.getByRole('button', {name:'Показать строки'}).click()
  const member = id => d.locator('.er-data tbody tr').filter({has:page.locator('td:last-child').getByText(id,{exact:true})})
  const parent = d.locator('[data-target="sandbox.er_team"]')
  const children = d.locator('[data-target="sandbox.er_member"]')
  const button = name => d.getByRole('button', {name, exact:true})
  const next = button('Следующая страница')
  const previous = button('Предыдущая страница')
  await button('Выбрать строку 1').waitFor()
  assert.equal(await d.locator('.er-data tbody tr').count(), 100)
  assert(await previous.isDisabled())
  await next.click()
  await button('Выбрать строку 101').waitFor()
  assert.equal(await d.locator('.er-data tbody tr').count(), 8)
  assert(await next.isDisabled())
  await member('109').click()
  await parent.click()
  await d.locator('.er-data[aria-label="sandbox.er_team"]').waitFor()
  assert.deepEqual(await d.locator('.er-data tbody td').allTextContents(), ['2', "O'Neil"])
  await children.click()
  await next.click()
  await button('Выбрать строку 101').waitFor()
  assert.deepEqual(await d.locator('.er-data tbody td:last-child').allTextContents(), ['107','108','109','110','111'])
  await previous.click()
  await member('5').waitFor()
  assert.equal(await member('4').count(), 0)
  await button('Назад').click()
  await d.locator('.er-data[aria-label="sandbox.er_team"]').waitFor()
  await button('Назад').click()
  await button('Выбрать строку 101').waitFor()
  assert.equal(await member('109').locator('button').getAttribute('aria-pressed'), 'true')
  await previous.click()
  await member('7').click()
  assert.equal(await parent.isDisabled(), true)
  assert.match(await parent.innerText(), /В ключе есть NULL/)
  await member('4').click()
  await parent.click()
  await d.locator('.er-data[aria-label="sandbox.er_team"]').waitFor()
  assert.deepEqual(await d.locator('.er-data tbody td').allTextContents(), ['1', "O'Neil"])
  await children.click()
  await d.locator('.er-data[aria-label="sandbox.er_member"]').waitFor()
  assert.deepEqual((await d.locator('.er-data tbody td:last-child').allTextContents()).sort(), ['4','6'])
  await d.getByRole('button', {name:'Назад', exact:true}).click()
  await d.locator('.er-data[aria-label="sandbox.er_team"]').waitFor()
  await page.keyboard.press('Escape')
  await d.waitFor({state:'hidden'})
  await run("ROLLBACK; SELECT 'er-clean' AS state", 'er-clean')
  const refreshed = await open(page)
  assert.deepEqual(await tables(refreshed), schema.map(t => 'academy.' + t.name).sort())
  await page.keyboard.press('Escape')
  await refreshed.waitFor({state:'hidden'})
  console.log('ER-диаграмма: SQL после правки, CTE, составной FK в обе стороны, NULL, изоляция представлений и откат.')
}
