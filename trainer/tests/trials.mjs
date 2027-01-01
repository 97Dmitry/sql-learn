import assert from 'node:assert/strict'
import {editSteps} from './steps-ui.mjs'
import {launch,shot} from './app.mjs'

const button = (root,name) => root.getByRole('button',{name,exact:true})
const panel = page => page.locator('dialog.trials')
const code = root => root.locator('.cm-content')
async function edit(page,root,sql) {
  await code(root).focus()
  await page.keyboard.press('Control+a')
  await page.keyboard.insertText(sql)
}
async function open(page) {
  await page.locator('.result-tabs').getByText('Проверка',{exact:true}).click()
  await button(page,'Проверить на разных данных').click()
  await panel(page).waitFor()
}
async function close(page,changed=false) {
  await button(panel(page),'Закрыть').click()
  if (changed) await button(page.locator('.confirm'),'Закрыть проверку').click()
  await panel(page).waitFor({state:'hidden'})
}

export async function personalTrials(page,execute=false,mixed=false) {
  await open(page)
  const d=panel(page)
  assert.ok(await d.locator('.trial-list strong').count() >= 1)
  if (mixed) {
    assert.equal(await d.locator('.trial-list strong').count(),3)
    await d.locator('.trial-list button').nth(3).click()
    assert.equal(await d.locator('textarea').count(),1)
    await d.locator('.trial-list button').last().click()
    assert.equal(await d.locator('textarea').count(),5)
    await d.locator('.trial-list button').first().click()
  }
  await button(d,'Контрольный запрос').waitFor()
  if (execute) {
    await editSteps(page,d)
    await edit(page,d,'SELECT 42 AS value, 0 AS other')
    await button(d,'Контрольный запрос').click()
    await editSteps(page,d)
    await edit(page,d,'SELECT 6 * 7 AS value, 0 AS other')
    await button(d,'Выполнить оба запроса').click()
    await d.locator('.trial-verdict [data-state=match]').waitFor({timeout:65000})
    await button(d,'Сравнить с контрольным запросом').click()
    await d.getByText('Результаты совпадают').waitFor()
  }
  await close(page,execute)
  await page.locator('.result-tabs').getByText(/^Результат/).click()
}

export async function trialFlows() {
  await launch(async ({page})=>{
    const d=panel(page)
    const home=page.locator('.workbench')
    const original=await code(home).innerText()
    const run=()=>button(d,'Выполнить и проверить').click()
    const state=s=>d.locator('.trial-verdict [data-state='+s+']').waitFor({timeout:65000})
    const choose=async (module,practice,n)=>{
      await button(page,'Все задания').click()
      await page.locator('[aria-label="Модуль"]').selectOption(module)
      await page.locator('[aria-label="Урок и практика"]').selectOption(practice)
      await page.locator('.task-list>div>.task-row').nth(n-1).click()
      await open(page)
    }

    await open(page)
    const workers=[]
    page.on('worker',worker=>workers.push(worker))
    await button(d,'Сверить готовый результат').click()
    await state('mismatch')
    assert.equal(workers.length,0)
    assert.match(await d.locator('.trial-verdict').innerText(),/Проверь строку №/)
    await edit(page,d,"SELECT current_user, current_setting('transaction_read_only'), count(*) FROM academy.users")
    await button(d,'Все три набора').click()
    await d.locator('.trial-list [data-state=mismatch]').nth(2).waitFor({timeout:65000})
    assert.equal(await d.locator('.cm-tooltip-autocomplete').count(),0)
    for (const [j,count] of [15,17,16].entries()) {
      await d.locator('.trial-list button').nth(j).click()
      assert.deepEqual(await d.locator('tbody td').allInnerTexts(),['sql_student','on',String(count)])
    }
    await button(d,'Сравнить с исходным набором').click()
    await d.getByText('Строки различаются',{exact:true}).waitFor()
    await shot(page,'trials-compare')
    const viewport=page.viewportSize()
    await page.setViewportSize({width:320,height:680})
    assert.equal(await d.evaluate(el => el.scrollWidth <= el.clientWidth+1),true)
    await shot(page,'trials-mobile')
    await page.setViewportSize(viewport)
    await edit(page,d,'SELECT missing_name')
    await run()
    await state('error')
    assert.match(await d.locator('.trial-verdict').innerText(),/42703/)
    await edit(page,d,'SELECT 123 AS value')
    await run()
    await button(d,'Отменить проверку').click()
    await d.getByText('Запрос ещё не проверен.').waitFor()
    await run()
    await edit(page,d,'SELECT 124 AS value')
    await d.getByText('Запрос ещё не проверен.').waitFor()
    await run()
    await state('mismatch')
    assert.deepEqual(await d.locator('tbody td').allInnerTexts(),['124'])
    await close(page,true)
    assert.equal(await code(home).innerText(),original)
    await page.locator('.result-tabs').getByText(/^Результат/).click()
    assert.equal(await home.locator('tbody tr').count(),5)

    await edit(page,home,original + '\n-- второй запуск')
    await open(page)
    assert.equal(await d.locator('[data-state]').count(),0)
    await button(d,'Все три набора').click()
    await d.locator('.trial-list [data-state=mismatch]').nth(2).waitFor({timeout:65000})
    await close(page)
    await page.locator('.trials-summary').getByText(/Осталось проверок — 0 из 3\./).waitFor()
    assert.equal(await button(page,'Начать практику').count(),0)

    await choose('01','01.01.01',13)
    assert.equal(await button(d,'Все три набора').count(),0)
    await edit(page,d,'SELECT 351 AS sample')
    await d.locator('.trial-list button').nth(1).click()
    assert.doesNotMatch(await code(d).innerText(),/351/)
    await edit(page,d,'SELECT 352 AS sample')
    await d.locator('.trial-list button').first().click()
    assert.match(await code(d).innerText(),/351/)
    await close(page,true)
    assert.doesNotMatch(await code(home).innerText(),/351|352/)

    await choose('08','08.01.01',1)
    const fields=d.locator('textarea')
    assert.equal(await fields.count(),5)
    assert.ok(await button(d,'Сохранить наблюдение').isDisabled())
    for (let i=0;i<5;i++) await fields.nth(i).fill('Наблюдение '+(i+1))
    await fields.nth(2).fill('SQLSTATE 23505')
    await fields.nth(3).fill('23503')
    await d.getByText('Наблюдение расходится с прогнозом.').waitFor()
    assert.ok(await button(d,'Сохранить наблюдение').isDisabled())
    await button(d,'Отметить расхождение').click()
    await d.locator('.trial-list [data-state=mismatch]').waitFor()
    await close(page)
    await open(page)
    await d.locator('.trial-list button').first().click()
    assert.equal(await fields.last().inputValue(),'Наблюдение 5')
    await shot(page,'trials-notes')
    await close(page)

    await choose('11','11.02.01',4)
    await edit(page,d,'SELECT count(*) FROM sandbox.events')
    await run()
    await state('mismatch')
    assert.deepEqual(await d.locator('tbody td').allInnerTexts(),['200000'])
    await close(page,true)
    console.log('Проверка по частям. Изоляция, готовый результат, три входа, смена текста, повтор, отмена, наблюдения и 200 000 событий.')
  })
}
