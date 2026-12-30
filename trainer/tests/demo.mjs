// Повторяем путь из README в собранном приложении. Используется только
// временный профиль из launch(), без импорта ответов и подключения к Docker.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {checkDemoSQL, launch, shot} from './app.mjs'

const key = 'course/module-03/lesson-03-cardinality/lecture/02-double-count.md:1'
const examples = JSON.parse(execFileSync('python3', ['../scripts/check-lecture-examples.py', '--json'], {encoding:'utf8'}))
const lecture = examples.find(([id]) => id === key)
assert.ok(lecture, 'Проверьте пример 03.03 и список разрешённых выборок')
assert.equal(lecture[2], '240 │ 40')
const control = `SELECT count(*) AS bills, sum(amount) AS total
FROM (VALUES (1,40),(2,40)) AS bill(id,amount);`
checkDemoSQL(control)

await launch(async ({page}) => {
  const button = name => page.getByRole('button', {name, exact:true})
  const press = key => page.keyboard.press(key)
  const snapshot = async name => {
    if (!process.env.SCREENSHOTS) return
    await page.mouse.move(1, 1)
    await page.evaluate(() => document.fonts.ready.then(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())))))
    await shot(page, name)
  }
  await page.setViewportSize({width:1240, height:820})
  await page.emulateMedia({reducedMotion:'reduce'})
  const editor = page.locator('.workbench .cm-content')
  const draft = await editor.innerText()
  const warmup = page.locator('.workbench .results-table tbody tr')
  assert.match(draft, /price < 100/)
  assert.equal(await warmup.count(), 5)
  const rows = await warmup.allTextContents()
  await snapshot('trainer-light')
  await button('Включить тёмную тему').click()
  await page.locator('html[data-theme=dark]').waitFor()
  await snapshot('trainer-dark')
  await button('Включить светлую тему').click()

  await press('Control+k')
  const title = 'Как JOIN влияет на сумму'
  await page.getByRole('combobox', {name:'Поиск по курсу'}).fill('03.03')
  const lesson = page.getByRole('option').getByText('Урок 03.03', {exact:true})
  await lesson.waitFor()
  await snapshot('join-search')
  await lesson.click()
  const chapter = page.locator('.reading aside .chapter-list button').nth(2)
  assert.ok((await chapter.innerText()).includes(title))
  await chapter.click()
  const article = page.locator('.reading-main article')
  await article.getByRole('heading', {name:title, exact:true}).waitFor()
  await snapshot('join-lecture')
  await article.getByRole('button', {name:'В редактор', exact:true}).first().click()
  const example = page.locator('.experiment .cm-content')
  const cells = page.locator('.experiment .results-table tbody td')
  // Нельзя выполнять произвольный фрагмент Markdown, даже если заголовок совпал.
  assert.equal((await example.innerText()).trim(), lecture[1])
  await example.focus()
  await press('Control+Enter')
  await cells.first().waitFor()
  assert.deepEqual(await cells.allInnerTexts(), ['240', '40'])
  await snapshot('join-totals')

  // Независимый контроль на тех же двух счетах до размножения строк.
  await press('Control+a')
  await page.keyboard.insertText(control)
  await press('Control+Enter')
  await cells.filter({hasText:/^80$/}).waitFor()
  assert.deepEqual(await cells.allInnerTexts(), ['2', '80'])
  await snapshot('join-control')
  await page.locator('.experiment').getByRole('button', {name:'Закрыть', exact:true}).click()
  await button('Закрыть пример').click()
  await page.locator('.experiment').waitFor({state:'hidden'})
  await press('Escape')
  await page.locator('.reader').waitFor({state:'hidden'})
  assert.equal(await editor.innerText(), draft)
  assert.deepEqual(await warmup.allTextContents(), rows)
  console.log('03.03: 240 и 40 после соединения; два счёта, сумма 80. Разминка не изменилась.')
})
