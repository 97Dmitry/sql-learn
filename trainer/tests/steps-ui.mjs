import assert from 'node:assert/strict'
import {launch,shot} from './app.mjs'

async function planPair(page,root,label) {
  const d=page.locator('dialog.query-plans')
  await button(root,label?.replace('Шаги','План') ?? 'План запроса').click()
  for (const n of [1,2]) {
    const field=d.getByLabel('План в формате JSON')
    if (!await field.isVisible()) await button(d,'Вставить JSON').click()
    const result={'Node Type':'Result','Plan Rows':n}
    await field.fill(JSON.stringify([{Plan:n===1 ? result : {'Node Type':'Limit',Plans:[result]}}]))
    await button(d,'Добавить план').click()
    await field.waitFor({state:'hidden'})
  }
  await d.locator('.plan-comparison').waitFor()
  await close(d)
}

const matrix = 'WITH RECURSIVE seq(k) AS ( SELECT 1 UNION ALL SELECT k+1 FROM seq WHERE k<3 ), limited AS ( SELECT DISTINCT n FROM (VALUES (1),(2),(2),(NULL)) v(n) ORDER BY n LIMIT 2 ), counts AS ( SELECT s.k, count(*) AS hits FROM seq s JOIN LATERAL (SELECT n FROM limited WHERE n=s.k) t ON true WHERE EXISTS (SELECT 1 FROM limited l WHERE l.n=s.k) GROUP BY s.k HAVING count(*)>0 ), totals AS ( SELECT DISTINCT ON (k) k, sum(hits) OVER (ORDER BY k ROWS BETWEEN 1 PRECEDING AND CURRENT ROW) AS n FROM counts ORDER BY k ) SELECT k+42 AS marker FROM totals UNION SELECT 2 INTERSECT SELECT 2 EXCEPT SELECT 0 ORDER BY marker OFFSET 1 FETCH FIRST 2 ROWS ONLY'
const kinds = ['cte','recursive','values','from','join','lateral','subquery','where','group','aggregate','having','window','frame',
  'select','distinct','distinctOn','union','intersect','except','order','offset','limit','fetch']
const button = (root,name) => root.getByRole('button',{name,exact:true})
const modal = page => page.locator('dialog.step-dialog')
const sql = 'SELECT n FROM (VALUES (1),(2),(2),(NULL)) AS v(n) WHERE n > 1 ORDER BY n'
async function close(d) {
  await button(d,'Закрыть').click()
  await d.waitFor({state:'hidden'})
}
async function inspect(d) {
  await d.locator('.step-nav button, .step-warning').first().waitFor({timeout:20000})
  const error = await d.locator('.step-warning').allTextContents()
  assert.equal(error.filter(s => !s.includes('текст изменился')).length,0,error.join('; '))
  assert.equal(await d.locator('.step-records').count(),0)
}
export async function renderSteps(page,root,label='Разобрать по шагам',snapshot=false,value) {
  const d=modal(page)
  await button(root,label).click()
  await inspect(d)
  if (snapshot) await shot(page,'before-run')
  await button(d,'Показать строки').click()
  await d.locator('.step-records, [role=alert]').first().waitFor({timeout:65000})
  assert.deepEqual(await d.locator('[role=alert]').allTextContents(),[])
  if (value!==undefined) {
    const nav = d.locator('.step-nav button')
    assert.deepEqual(new Set(await nav.evaluateAll(steps=>steps.map(s=>s.dataset.kind))),new Set(kinds))
    await nav.last().click()
    assert.deepEqual(await d.locator('.step-records').last().locator('tbody td').allTextContents(),[String(value+1),String(value+2)])
  }
  if (snapshot) await shot(page,'steps')
  await close(d)
}

// Use only the synthetic query below. Never execute an imported draft.
let marker=41
export async function editSteps(page,root,label) {
  const box=root.locator('.cm-content')
  const original=await box.locator('.cm-placeholder').count() ? '' : await box.innerText()
  const replace=async text=>{
    await box.focus()
    await page.keyboard.press('Control+a')
    if (text) await page.keyboard.insertText(text)
    else await page.keyboard.press('Backspace')
  }
  for (let i=0;i<2;i++) {
    const text=matrix.replace('k+42','k+'+(++marker))
    await replace(text)
    assert.equal((await box.innerText()).trim(),text)
    await renderSteps(page,root,label,false,marker)
  }
  await replace(original)
  await planPair(page,root,label)
}

export async function stepFlows() {
  await launch(async ({page}) => {
    const home = page.locator('.workbench')
    const input = home.locator('.cm-content')
    const d = modal(page)
    const open = () => button(home,'Разобрать по шагам').click()
    const edit = async text => {
      await input.focus()
      await page.keyboard.press('Control+a')
      await page.keyboard.insertText(text)
    }
    const original = await input.innerText()
    const workers=[]
    page.on('worker',worker => workers.push(worker))
    await button(home,'К шагам').click()
    await inspect(d)
    assert.equal(workers.length,0)
    await close(d)
    assert.equal(await input.innerText(),original)
    await edit(sql)
    await renderSteps(page,home,undefined,true)
    await open()
    const step = kind => d.locator('[data-kind="'+kind+'"]').last().click()
    await step('where')
    await d.getByText('Сохранённые таблицы',{exact:false}).waitFor()
    const tables=d.locator('.step-records')
    assert.equal(await tables.count(),2)
    assert.equal(await tables.first().locator('tbody tr').count(),4)
    assert.equal(await tables.last().locator('tbody tr').count(),2)
    assert.deepEqual((await d.locator('.step-records').first().locator('[data-truth]').allTextContents()).sort(),['FALSE','NULL','TRUE','TRUE'])
    const rows=tables.last().locator('tbody tr')
    assert.notEqual(await rows.first().getAttribute('data-row'),await rows.last().getAttribute('data-row'))
    await rows.first().locator('button').click()
    const origin=d.locator('.row-origin')
    await origin.getByText(/Исходные строки/).waitFor()
    await shot(page,'where')
    await origin.locator('div').filter({hasText:'Исходные строки'}).locator('button').first().click()
    await origin.getByText(/Куда попала строка/).waitFor()
    await step('where')
    await d.getByLabel('Только исключённые на входе').check()
    assert.equal(await tables.first().locator('tbody tr').count(),2)
    await step('order')
    await d.getByLabel('Сравнить с',{exact:false}).first().selectOption({index:1})
    await d.locator('.difference').waitFor()
    assert.equal(workers.length,0)
    await d.getByLabel('Данные для разбора').selectOption('1')
    await button(d,'Показать строки').click()
    await d.getByText(/Получены таблицы · Повторы и границы/).waitFor({timeout:65000})
    const after=workers.length
    assert.equal(after,1)
    await d.getByLabel('Сохранённые результаты шагов').selectOption('1')
    await d.locator('.step-records').last().waitFor()
    await d.getByLabel('Сохранённые результаты шагов').selectOption('0')
    assert.equal(workers.length,after)
    const viewport=page.viewportSize()
    await page.setViewportSize({width:320,height:680})
    assert.ok(await d.evaluate(el => el.scrollWidth<=el.clientWidth+1))
    await shot(page,'phone')
    await page.setViewportSize(viewport)
    await close(d)
    await edit(sql.replace('> 1','> 2'))
    await open()
    await d.getByText(/После запуска текст изменился/).waitFor()
    await inspect(d)
    await button(d,'Показать строки').click()
    await step('order')
    await d.locator('.step-records').last().getByText(/нет строк/).waitFor()
    await close(d)
    await edit("SELECT '😀', ;")
    await open()
    await d.getByRole('alert').getByText(/Ошибка в позиции/).waitFor()
    await button(d,'К месту ошибки').click()
    await d.waitFor({state:'hidden'})
    for (const text of ['SELECT random()', 'SELECT * FROM academy.users FOR UPDATE','SELECT 1 INTO x']) {
      await edit(text)
      await open()
      await d.locator('.step-warning').first().waitFor()
      assert.ok(await button(d,'Показать строки').isDisabled())
      await close(d)
    }
    await edit('SELECT 9; SELECT 51 AS example')
    await page.keyboard.press('Shift+Home')
    await open()
    await inspect(d)
    await d.getByLabel('Область разбора').selectOption('all')
    await d.getByLabel('Команда для разбора').selectOption('1')
    await button(d,'Показать строки').click()
    await d.locator('.step-table td').getByText('51').waitFor()
    await close(d)
    assert.equal(workers.length,after)
    console.log('Логические шаги. Происхождение, отбор, повторы, другой набор, правка, выбор команды и отказ от запуска.')
  })
}
