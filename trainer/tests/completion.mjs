import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {launch} from './app.mjs'

// A new local profile, including on disk. No queries from this test are run.
await launch(async ({page, start}) => {
  const editor = page.locator('.workbench .cm-content')
  const menu = page.locator('.cm-tooltip-autocomplete')
  const selected = menu.locator('li[aria-selected=true] .cm-completionLabel')
  const key = name => page.keyboard.press(name)
  const click = name => page.getByRole('button', {name, exact:true}).click()
  const saved = () => page.locator('.saved').getByText('Сохранено', {exact:true}).waitFor({state:'attached'})
  const reset = page.getByRole('button', {name:/^Сбросить рейтинг подсказок/})
  async function restart() {
    await saved()
    await page.goto(await start())
    await page.locator('.connection .dot.ok').waitFor({timeout:65000})
  }
  async function write(text) {
    await editor.focus()
    await key('Control+a')
    await page.keyboard.insertText(text)
  }
  async function suggest(prefix, {auto = false, tail = ''} = {}) {
    await menu.waitFor({state:'hidden'})
    if (auto) {
      await editor.focus()
      await key('Control+a')
      await page.keyboard.type(prefix)
    } else {
      await write(prefix + tail)
      for (let i = 0; i < tail.length; i++) await key('ArrowLeft')
      await key('Control+Space')
    }
    await selected.waitFor()
    return selected.textContent()
  }
  async function first(prefix, label, options) {
    assert.equal(await suggest(prefix, options), label, prefix)
    await key('Escape')
  }
  async function pick(prefix, label, action, options) {
    assert.equal(await suggest(prefix, options), label, prefix)
    if (action === 'click') await selected.click()
    else await key(action)
    await menu.waitFor({state:'hidden'})
    assert.ok((await editor.innerText()).endsWith(label), `Не вставлено: ${label}`)
  }
  async function backup() {
    const downloading = page.waitForEvent('download')
    await click('Скачать копию')
    return JSON.parse(await readFile(await (await downloading).path(), 'utf8'))
  }

  const cold = await suggest('s', {auto:true})
  await key('Escape')
  await write('SELECT SELECT SELECT')
  await pick('SELE', 'SELECT', 'Tab')
  await key('Control+z')
  await pick('s', 'SELECT', 'Enter', {auto:true})
  await pick('S', 'SELECT', 'click', {auto:true})
  await first('SeL', 'SELECT')
  await first('SELECT 1; /* next */ s', 'SELECT')
  await first('SELECT * FROM S', 'suppliers')
  await first('SELECT * FROM /* source */ S', 'suppliers')
  const tail = ' FROM products AS p'
  await first('SELECT s', 'search_tags', {tail})
  await suggest('SELECT p.s', {tail})
  assert.deepEqual(await menu.locator('.cm-completionLabel').allTextContents(), ['search_tags','sku','status'])
  await key('Escape')
  await pick('SELECT * FROM users AS local_alias WHERE local_ali', 'local_alias', 'Tab')
  console.log('Tab, Enter и мышь. Оба регистра, приоритет таблицы и полей, область псевдонима.')

  await pick('SELECT * FROM products p WHERE p.stat', 'status', 'Enter')
  await first('SELECT s', 'status', {tail})
  // Products is the warm-up table. It must not override an explicit FROM in a
  // different statement, even if the name appears in a string or comment.
  await first("SELECT * FROM products; SELECT 'products', /* products */ s", 'supplier_id', {tail:' FROM suppliers'})
  await first('SELECT * FROM ', 'products')
  await pick('SELECT date_tru', 'date_trunc', 'Tab')
  await first('SELECT date_', 'date_trunc')
  await pick('SELECT date_bi', 'date_bin', 'Enter')
  await pick('SELECT date_bi', 'date_bin', 'click')
  await first('SELECT date_', 'date_bin')
  await first('SELECT date', 'DATE')
  await pick('SELECT * FROM academy.product_v', 'product_variants', 'Tab')
  await first('SELECT * FROM pr', 'product_variants')
  await pick('SELECT * FROM users u WHERE u.emaiL_C', 'email_confirmed_at', 'Tab')
  await first('SELECT * FROM users u WHERE u.e', 'email_confirmed_at')
  await pick('SELECT * FROM users u WHERE u.user_', 'user_id', 'Tab')
  await pick('SELECT * FROM orders o WHERE o.user_', 'user_id', 'Enter')
  await write('-- Сохранённый черновик')
  await restart()
  assert.equal(await editor.innerText(), '-- Сохранённый черновик')
  await first('s', 'SELECT', {auto:true})
  await first('SELECT date_', 'date_bin')
  await first('SELECT * FROM pr', 'product_variants')
  await first('SELECT * FROM users u WHERE u.e', 'email_confirmed_at')
  console.log('После перезапуска сохранены частоты всех четырёх категорий. Точное совпадение выше частого префикса.')

  await click('Настройки')
  await page.getByRole('combobox', {name:'Отступ', exact:true}).selectOption('2')
  const original = await backup()
  assert.equal(original.settings.indent, 2)
  assert.deepEqual(original.settings.completionCounts, {
    'keyword:select': 3, 'function:date_trunc': 1, 'function:date_bin': 2,
    'table:academy.product_variants': 1, 'column:academy.users.email_confirmed_at': 1,
    'column:academy.products.status': 1,
    'column:academy.users.user_id': 1, 'column:academy.orders.user_id': 1,
  })
  await reset.click()
  await click('Отмена')
  assert.deepEqual(await backup(), original)
  await reset.click()
  await click('Сбросить рейтинг')
  assert.ok(await reset.isDisabled())
  const cleared = structuredClone(original)
  delete cleared.settings.completionCounts
  assert.deepEqual(await backup(), cleared)
  await key('Escape')
  await restart()
  await first('s', cold, {auto:true})
  await click('Настройки')
  await page.getByLabel('Файл профиля').setInputFiles({
    name:'backup.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(original)),
  })
  await click('Заменить профиль')
  await page.locator('.preferences').waitFor({state:'detached'})
  await first('s', 'SELECT', {auto:true})
  console.log('Сброс, отмена и восстановление из копии. Ручной ввод, отмена ввода и псевдонимы не добавляют выборов.')

  // Manual completion in an example shares the ranking, without modifying the task.
  await click('Настройки')
  await page.getByRole('checkbox', {name:'Автоподсказки при вводе'}).uncheck()
  await key('Escape')
  await key('Control+k')
  await click('Указатель конструкций SQL')
  const article = page.locator('.reading-main article')
  await article.getByRole('link', {name:'07.03 · Список с начала истории', exact:true}).click()
  await article.getByRole('button', {name:'В редактор', exact:true}).first().click()
  const example = page.locator('.experiment .cm-content')
  await example.focus()
  await key('Control+a')
  await page.keyboard.insertText('s')
  await key('Control+Space')
  assert.equal(await selected.textContent(), 'SELECT')
  await key('Tab')
  assert.equal(await example.innerText(), 'SELECT')
  await page.locator('.experiment').getByRole('button', {name:'Закрыть', exact:true}).click()
  await click('Закрыть пример')
  await page.locator('.experiment').waitFor({state:'hidden'})
  await key('Escape')
  assert.equal(await editor.innerText(), 's')
  await click('Настройки')
  const updated = await backup()
  assert.equal(updated.settings.suggest, false)
  assert.equal(updated.settings.completionCounts['keyword:select'], 4)
  await key('Escape')
  await first('s', 'SELECT')
  console.log('Рейтинг общий для задания и примера. Ctrl+Пробел работает при отключённом автопоказе.')
})
