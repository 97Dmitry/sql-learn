import assert from 'node:assert/strict'
import {launch,shot} from './app.mjs'
import {checkPlans} from './plans.mjs'

const button = (root,name) => root.getByRole('button',{name,exact:true})
async function submit(dialog,name) {
  const count=await dialog.locator('.plan-picker').first().locator('option').count()
  await button(dialog,name).click()
  return async () => {
    await dialog.locator('.plan-picker:first-child option, [role=alert]').last().waitFor({state:'attached',timeout:65000})
    await dialog.locator('.plans [role=status]').waitFor({state:'hidden',timeout:65000})
    assert.deepEqual(await dialog.getByRole('alert').allTextContents(),[])
    assert.ok(await dialog.locator('.plan-picker').first().locator('option').count()>count)
    await dialog.locator('.plan-node').first().waitFor()
  }
}

export async function planFlows() {
  await launch(async ({page})=>{
    const home=page.locator('.workbench')
    const modal=page.locator('dialog.query-plans')
    const click=name=>button(modal,name).click()
    const open=()=>button(home,'План запроса').click()
    const close=()=>click('Закрыть')
    const input=home.locator('.cm-content')
    const edit=async text=>{
      await input.focus()
      await page.keyboard.press('Control+a')
      await page.keyboard.insertText(text)
    }
    const original=await input.innerText()
    const viewport=page.viewportSize()
    await open()
    await checkPlans(page)
    await close()
    await page.setViewportSize(viewport)
    await page.reload()
    await page.locator('.results-table').first().waitFor({timeout:65000})
    assert.equal(await input.innerText(),original)
    await edit('SELECT 1; SELECT 2')
    await open()
    await click('Получить план')
    await modal.getByRole('alert').filter({hasText:/Выдели одну команду/}).waitFor()
    await close()
    await edit('EXPLAIN (ANALYZE, FORMAT JSON) SELECT 5 AS n')
    await open()
    await (await submit(modal,'Получить план'))()
    await modal.locator('.plan-info').getByText(/без выполнения/).waitFor()
    await click('Запустить EXPLAIN ANALYZE')
    await button(page.locator('.confirm'),'Отмена').click()
    assert.equal(await modal.locator('.plan-tree').count(),1)
    const wait=await submit(modal,'Запустить EXPLAIN ANALYZE')
    await button(page.locator('.confirm'),'Выполнить команду').click()
    await wait()
    await modal.locator('.plan-comparison').waitFor()
    await shot(page,'analyzed')
    await modal.getByRole('button',{name:'Запрос по шагам'}).first().click()
    const steps=page.locator('dialog.step-dialog')
    await steps.locator('[data-kind=select]').first().waitFor()
    assert.equal(await steps.locator('.step-records').count(),0)
    await button(steps,'Закрыть').click()
    await close()
    await edit('EXPLAIN (FORMAT JSON) SELECT n FROM generate_series(1,3) AS x(n) ORDER BY n')
    await page.keyboard.press('Control+Enter')
    await button(home,'Разобрать план').click()
    await modal.locator('.plan-node').filter({hasText:'Sort'}).first().waitFor()
    await close()
    console.log('Планы. Получение из результатов, импорт, две формы дерева, предупреждение перед ANALYZE и переход к шагам.')
  })
}
