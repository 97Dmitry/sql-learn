import assert from 'node:assert/strict'
import {shot} from './app.mjs'

// Run on a fresh warmup. Only execute the literal queries below.
export async function checkComparison(page) {
  const source = page.locator('.workbench .cm-content')
  const rows = page.locator('.results-table tbody tr')
  const original = await source.innerText()
  const result = await rows.allTextContents()
  const viewport = page.viewportSize()
  const dialog = page.locator('dialog.comparison')
  const button = name => page.getByRole('button', {name, exact: true})
  const editor = side => dialog.locator(`.cm-content[aria-label="Вариант ${side}"]`)
  const output = side => dialog.locator('.output').nth(side - 1)
  const diff = dialog.locator('.difference')
  const press = key => page.keyboard.press(key)
  const edit = async (side, sql) => {
    await editor(side).focus()
    await press('Control+a')
    await page.keyboard.insertText(sql)
  }
  const execute = async (side, sql, selection = false) => {
    await edit(side, sql)
    if (selection) await press('Shift+Home')
    await press('Control+Enter')
    const fragment = selection ? sql.split('\n').at(-1) : sql
    await output(side).locator('.compare-origin').getByText(fragment, {exact: true}).waitFor({state: 'attached'})
    if (selection) await output(side).getByText('Выделенный фрагмент').waitFor()
  }
  const compare = async title => {
    await button('Различия').click()
    await diff.locator('.difference-status').waitFor()
    assert.equal(await diff.locator('.difference-status').innerText(), title)
  }
  const checkFirst = async () => {
    await button('К первому различию').press('Enter')
    assert.ok(await diff.locator('[data-change]').first().evaluate(el => el === document.activeElement))
  }
  const checkWidth = async () => {
    assert.deepEqual(await dialog.locator('.compare-body, .difference, .run-bar, .compare-tabs, .output')
      .evaluateAll(items => items.filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 2).map(el => el.className)), [])
  }
  const close = async () => {
    await button('Результаты').focus()
    await press('Escape')
    await button('Закрыть сравнение').click()
    await dialog.waitFor({state:'hidden'})
    assert.equal(await source.innerText(), original)
    assert.deepEqual(await rows.allTextContents(), result)
  }

  await button('Сравнить запросы').click()
  assert.equal(await editor(1).innerText(), original)
  assert.equal(await editor(2).innerText(), original)
  assert.deepEqual(await output(1).locator('tbody tr').allTextContents(), result)
  await button('Различия').click()
  await dialog.getByText('Сначала выполни вариант 2.').waitFor()
  await button('К результатам').click()

  const query = "SELECT * FROM (VALUES (7, 1, 9007199254740992, NULL), (7, 2, 0, '')) t(id, pos, amount, memo) ORDER BY pos;"
  await execute(1, query)
  await button('Скопировать в вариант 2').click()
  await button('Заменить').click()
  assert.equal(await editor(2).innerText(), query)
  await button('Выполнить вариант 2').click()
  await output(2).locator('tbody tr').nth(1).waitFor()
  await compare('Результаты совпадают')

  await edit(2, query.replace(';', ' DESC;'))
  await output(2).getByText('После запуска текст изменён').waitFor()
  await button('Различия').click()
  await dialog.getByText('Текст варианта 2 изменился после запуска.').waitFor()
  await button('Выполнить вариант 2').click()
  await output(2).locator('tbody tr:first-child td:nth-child(3)').filter({hasText:/^2$/}).waitFor()
  await compare('Различается только порядок')
  assert.equal(await diff.locator('.difference-entry').count(), 2)
  await checkFirst()

  const changed = query.replace('0992, NULL', "0993, ''")
  await execute(2, changed)
  await compare('Строки различаются')
  assert.match(await diff.innerText(), /Добавлено 1 · Убрано 1/)
  await diff.locator('.difference-keys summary').press('Enter')
  await diff.getByRole('checkbox', {name:'1. id'}).press('Space')
  await diff.getByText(/У нескольких строк одинаковый ключ/).waitFor()
  assert.equal(await diff.getByText('Повтор ключа').count(), 3)
  await diff.getByRole('checkbox', {name:'2. pos'}).press('Space')
  assert.equal(await diff.getByText(/У нескольких строк одинаковый ключ/).count(), 0)
  assert.deepEqual(await diff.locator('.difference-field code').allInnerTexts(), [
    '3. amount', "1 · '9007199254740992'", "2 · '9007199254740993'",
    '4. memo', '1 · NULL', "2 · ''",
  ])
  await checkFirst()
  await checkWidth()
  await shot(page, 'compare-key')
  await page.setViewportSize({width:320, height:680})
  await checkWidth()
  await checkFirst()
  await shot(page, 'compare-narrow')
  await button('Результаты').click()
  await button('Различия').click()
  assert.equal(await diff.getByRole('checkbox', {name:'2. pos'}).isChecked(), true)
  await button('Результаты').click()
  for (const side of [1, 2]) {
    await button('Вариант ' + side).click()
    assert.equal(await editor(side).innerText(), side === 1 ? query : changed)
    assert.ok(await editor(3 - side).isHidden())
    assert.equal(await output(side).locator('tbody tr:first-child td:last-child').innerText(), side === 1 ? 'NULL' : "''")
    await checkWidth()
  }
  await page.setViewportSize(viewport)

  // Error offset is relative to the selected fragment. Verify both the
  // destination editor and the caret after the non-BMP character.
  await execute(2, "SELECT 0;\nSELECT '💡', missing_field;", true)
  await output(2).getByText('SQLSTATE 42703').waitFor()
  assert.match(await output(2).locator('.compare-origin p').textContent(), /Начало выделения в строке 2$/)
  await button('Различия').click()
  await dialog.getByText('Не удалось выполнить вариант 2.').waitFor()
  await button('К результатам').click()
  await button('К месту ошибки').click()
  assert.ok(await editor(2).evaluate(el => el === document.activeElement))
  assert.equal(await editor(2).locator('.cm-line').last().evaluate(line => {
    const range = document.getSelection().getRangeAt(0).cloneRange()
    range.setEnd(line, line.childNodes.length)
    return range.toString()
  }), 'missing_field;')
  await execute(2, 'SELECT 0;\nSELECT 9 AS n;', true)
  assert.deepEqual(await output(2).locator('tbody td').allInnerTexts(), ['9'])
  assert.equal(await output(1).locator('tbody tr').count(), 2)
  await close()

  await button('Включить тёмную тему').click()
  await page.locator('html[data-theme=dark]').waitFor()
  await button('Сравнить запросы').click()
  for (const side of [1, 2]) await execute(side, 'SELECT 1 AS n WHERE false;')
  await compare('Результаты совпадают')
  await execute(1, 'SELECT 1 AS n;')
  await execute(2, 'SELECT 1 AS n FROM generate_series(1, 2);')
  await compare('Строки различаются')
  assert.match(await diff.innerText(), /Добавлено 1 · Убрано 0/)
  assert.match(await diff.innerText(), /×2/)
  await execute(2, 'SELECT generate_series(1, 27) AS n;')
  await compare('Строки различаются')
  await diff.getByRole('button', {name:/Показать ещё/}).click()
  assert.equal(await diff.locator('.difference-entry').count(), 26)
  await execute(2, "SELECT '1'::text AS label;")
  await compare('Нельзя сравнить строки')
  assert.match(await diff.innerText(), /Типы столбцов с одинаковым порядковым номером различаются/)
  assert.match(await diff.innerText(), /n · integer[\s\S]+label · text/)
  await checkFirst()
  await checkWidth()
  await execute(2, 'SELECT 1::bigint AS n;')
  await compare('Нельзя сравнить строки')
  assert.match(await diff.innerText(), /Типы столбцов с одинаковым порядковым номером различаются/)
  assert.match(await diff.innerText(), /n · integer[\s\S]+n · bigint/)
  await execute(2, 'SELECT 1 AS n, 2 AS m;')
  await compare('Нельзя сравнить строки')
  assert.match(await diff.innerText(), /Запросы возвращают разное число столбцов/)
  await execute(2, 'SELECT generate_series(1, 501) AS n;')
  await compare('Нельзя сравнить строки')
  assert.match(await diff.innerText(), /Тренажёр показал только часть данных/)
  await close()
  await button('Включить светлую тему').click()
  await page.locator('html[data-theme=light]').waitFor()
}
