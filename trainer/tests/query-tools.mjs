import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {editSteps} from './steps-ui.mjs'
import {launch} from './app.mjs'

const course = JSON.parse(readFileSync(new URL('../public/bundle/course.json', import.meta.url), 'utf8'))
const tables = course.tables.map(t => 'academy.' + t.name).sort()
const button = (root, name) => root.getByRole('button', {name, exact:true})

// Enter both tools, including from an empty or imported draft. Only the
// reviewed query below is executed. Do not copy the student's SQL into a run.
export async function checkTools(page, selector = '.workbench') {
  const parent = page.locator(selector)
  const before = await parent.locator('.cm-content').innerText()
  await editSteps(page,parent)
  await button(parent, 'Сравнить запросы').click()
  const modal = page.locator('dialog.comparison')
  for (const i of [1,2]) {
    const input = modal.locator(`[aria-label="Вариант ${i}"]`)
    await input.focus()
    await page.keyboard.press('Control+a')
    await editSteps(page,modal.locator('.code-area').nth(i-1),'Шаги варианта '+i)
    await input.focus()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText('SELECT current_user AS role, 9007199254740993 AS id')
    await page.keyboard.press('Control+Enter')
    await modal.locator('.output').nth(i-1).getByText('9007199254740993', {exact:true}).waitFor()
  }
  await button(modal, 'Различия').click()
  await modal.locator('.difference-status').filter({hasText:'Результаты совпадают'}).waitFor()
  await button(modal, 'Закрыть').click()
  await button(page.locator('.confirm'), 'Закрыть сравнение').click()
  await button(parent, 'ER-диаграмма').click()
  const diagram = page.locator('dialog.er-diagram')
  await diagram.locator('.er-node').first().waitFor()
  assert.deepEqual((await diagram.locator('.er-node').evaluateAll(nodes => nodes.map(n => n.dataset.table))).sort(), tables)
  await button(diagram,'Редактировать SQL').click()
  await editSteps(page,diagram.locator('.er-editor'),'Шаги в диаграмме')
  await button(diagram, 'Закрыть').click()
  assert.equal(await parent.locator('.cm-content').innerText(), before)
}

export async function sandbox(page) {
  await page.locator('.connection').click()
  await button(page, 'Включить песочницу').click()
  await button(page.locator('.confirm'), 'Включить').click()
  await page.locator('.connection .waiting').waitFor({timeout:65000})
}

// Numbering must survive eviction of old grids. The sequence also proves
// that selecting a grid or switching to the report never re-executes SQL.
export async function checkCommands(page) {
  const parent = page.locator('.workbench')
  await button(parent, 'Сравнить запросы').click()
  const modal = page.locator('dialog.comparison')
  async function run(side, sql, value) {
    const input = modal.locator(`[aria-label="Вариант ${side}"]`)
    await input.focus()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(sql)
    await page.keyboard.press('Control+Enter')
    await modal.locator('.output').nth(side-1).getByRole('cell', {name:value, exact:true}).waitFor()
  }
  await run(1, "BEGIN; CREATE SEQUENCE sandbox.seq; SELECT nextval('sandbox.seq') AS value;" +
    "SELECT 12 AS value;".repeat(28) + "SELECT 34 AS value;", '34')
  const select = modal.locator('select[aria-label="Результат команды"]')
  const labels = await select.locator('option').allTextContents()
  assert.equal(labels.length, 30)
  assert.match(labels[0], /^3\./)
  assert.match(labels.at(-1), /^32\./)
  await select.selectOption('0')
  await run(2, 'SELECT 1::bigint AS value;', '1')
  for (const i of [1,2]) {
    await button(modal, 'ER-диаграмма варианта ' + i).click()
    await page.locator('.er-diagram .er-node').first().waitFor()
    await page.keyboard.press('Escape')
    await page.locator('.er-diagram').waitFor({state:'hidden'})
    assert.ok(await modal.isVisible())
    assert.equal(await page.locator('.confirm').count(), 0)
    await button(modal, 'Различия').click()
    assert.equal(await modal.locator('.difference-status').innerText(), 'Результаты совпадают')
    await button(modal, 'Результаты').click()
  }
  await run(2, "SELECT nextval('sandbox.seq') AS value;", '2')
  await run(2, "ROLLBACK; SELECT to_regclass('sandbox.seq') IS NULL AS gone;", 't')
  await modal.locator('.code-area').nth(1).getByRole('button', {name:'В редактор'}).click()
  await button(page.locator('.confirm'), 'Отмена').click()
  assert.doesNotMatch(await parent.locator('.cm-content').innerText(), /sandbox\.seq/)
  await run(1, 'SELECT 11991;', '11991')
  await modal.locator('.code-area').first().getByRole('button', {name:'В редактор'}).click()
  await button(page.locator('.confirm'), 'Перенести').click()
  await button(modal, 'Закрыть').click()
  await button(page.locator('.confirm'), 'Закрыть сравнение').click()
  assert.equal(await parent.locator('.cm-content').innerText(), 'SELECT 11991;')
  assert.equal(await parent.locator('.output tbody').getByText('11991').count(), 0)
  console.log('Песочница. Сеанс, границы транзакции, выбор команды, отсутствие повтора и явный перенос в черновик.')
}

export async function checkCatalog() {
  const tasks = course.modules.flatMap(m => m.lessons.flatMap(l =>
    l.practices.flatMap(p => p.tasks.map((t, i) => [m.id, p.id, i, t.id]))))
  const map = JSON.parse(readFileSync(new URL('../skills/map.json',import.meta.url),'utf8'))
  assert.deepEqual(course.skills.map(s => s.id),Object.keys(map))
  for (const {id,description,requires,tasks,practice,control,chapter} of course.skills) {
    assert.deepEqual({description,requires,tasks,practice,control},map[id],id)
    assert.ok(course.docs[chapter],chapter)
  }
  assert.deepEqual(new Set(course.skills.flatMap(s=>s.tasks)),new Set(['warmup',...tasks.map(t=>t[3])]))
  const checked = JSON.parse(readFileSync(new URL('../variants/coverage.json',import.meta.url),'utf8'))
  const plans = [['warmup',course.warmupPlan], ...course.modules.flatMap(m => m.lessons.flatMap(l =>
    l.practices.flatMap(p => p.tasks.map(t => [t.id,t.trials]))))]
  assert.deepEqual(plans.map(([id]) => id),Object.keys(checked))
  for (const [id,plan] of plans) {
    assert.deepEqual([plan.version,plan.parts.map(p=>p.label)],checked[id],id)
    for (const part of plan.parts) {
      assert.equal(part.inputs.length,part.kind === 'rows' ? 3 : 2,id)
      for (const [i,test] of part.inputs.entries()) {
        assert.ok(test.instruction.trim() && part.criteria.trim(),id)
        if (part.kind === 'rows') assert.ok(test.rules.length || !i && part.adapt,id)
      }
    }
  }
  const examples = Object.entries(course.docs).flatMap(([path, body]) => {
    const sql = [...body.matchAll(/^```sql[ \t]*\n([\s\S]*?)\n```/gim)].map(m => m[1])
    return sql.length ? [[path, sql]] : []
  })
  const expected = ['warmup', ...tasks.map(t => t[3]), ...examples.flatMap(([p, sql]) => sql.map((_, i) => p + ':' + (i+1)))]
  assert.equal(new Set(expected).size, expected.length)
  await launch(async ({page}) => {
    // Add a test-only table of contents for direct access to every original
    // document, including .sql attachments. Keep the actual modules, tasks,
    // Markdown, reader, editor and database unmodified. Never execute a block.
    const shipped = await page.evaluate(async () => (await fetch('/bundle/course.json')).json())
    assert.deepEqual(shipped, course, 'Исполняемый файл отстаёт от каталога курса')
    await page.route('**/bundle/course.json', route => route.fulfill({json: {...shipped, guides: examples.map(([p]) => p)}}))
    await page.reload()
    await page.locator('.connection .ok').waitFor({timeout:65000})
    for (const mode of ['чтение', 'песочница']) {
      if (mode === 'песочница') await sandbox(page)
      const actual = await page.evaluate(async ({tasks, examples}) => {
        const get = selector => document.querySelector(selector)
        const click = async el => {el.click(); await Promise.resolve()}
        const select = async (label, value) => {
          const menu = get(`.tasks-modal [aria-label="${label}"]`)
          if (menu.value !== value) {
            menu.value = value
            menu.dispatchEvent(new Event('change', {bubbles:true}))
            await Promise.resolve()
          }
        }
        const tools = {'Сравнить запросы': [], 'ER-диаграмма': [], 'Разобрать по шагам': [], 'План запроса': []}
        function inspect(parent, id) {
          const root = get(parent)
          if (!root?.querySelector('.cm-content')) throw Error('Нет редактора ' + id)
          for (const name in tools) {
            const control = root.querySelector(`.file-bar button[aria-label="${name}"]`)
            if (control && !control.disabled && control.getClientRects().length) tools[name].push(id)
          }
        }
        for (const [module, practice, i, id] of [[tasks[0][0], tasks[0][1], -1, 'warmup'], ...tasks]) {
          await click(get('.task-menu'))
          await select('Модуль', module)
          await select('Урок и практика', practice)
          await click(i === -1 ? get('.task-list>.task-row') : document.querySelectorAll('.task-list>div>.task-row')[i])
          const filename = get('.workbench .filename').textContent
          if (filename !== (i < 0 ? 'запрос' : id) + '.sql') throw Error(id + ' → ' + filename)
          inspect('.workbench', id)
          if (!get('.task-skills')?.getClientRects().length) throw Error('Нет ссылки на карту ' + id)
          await click([...document.querySelectorAll('.result-tabs button')].find(b => b.textContent === 'Проверка'))
          if (get('.trials-summary')?.dataset.task !== id || !get('.trials-summary button')) throw Error('Нет проверки ' + id)
          if (!get('.study-rating summary')) throw Error('Нет повторения ' + id)
          if (i === 0) await new Promise(resolve => setTimeout(resolve, 0))
        }
        await click([...document.querySelectorAll('.top-nav button')].find(b => b.textContent === 'Справочник'))
        for (const [n, [path, sql]] of examples.entries()) {
          await click(document.querySelectorAll('.guides button')[n])
          const snippets = [...document.querySelectorAll('.reading-main .snippet')].filter(el => el.querySelector('.bare'))
          if (snippets.length !== sql.length) throw Error(path + ' · блоков ' + snippets.length + ' / ' + sql.length)
          for (const [i, snippet] of snippets.entries()) {
            const key = path + ':' + (i+1)
            if (snippet.querySelector('pre').textContent !== sql[i]) throw Error(key + ' · изменился текст')
            await click(snippet.querySelector('.bare'))
            inspect('.experiment', key)
            if (!sql[i].startsWith(get('.experiment .cm-line').textContent)) throw Error(key + ' · неверный черновик')
            await click(get('.experiment [aria-label="Закрыть"]'))
          }
          await click(get('.reader [aria-label="Закрыть"]'))
          if (n % 10 === 0) await new Promise(resolve => setTimeout(resolve, 0))
        }
        await click(get('.top-nav button'))
        return tools
      }, {tasks, examples})
      for (const [name, ids] of Object.entries(actual)) {
        assert.deepEqual(ids, expected, name + ' · ' + mode)
        console.log(`${name} · ${mode} · разминка, заданий ${tasks.length}, SQL-блоков ${expected.length - tasks.length - 1}, пропусков 0.`)
      }
    }
  })
}
