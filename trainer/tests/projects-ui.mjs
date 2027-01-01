import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {launch, shot} from './app.mjs'
import {checkProjectEditor} from './project-editor.mjs'

const button = (root,name) => root.getByRole('button',{name,exact:true})

// Exercise the project UI only in launch()'s temporary profile. The samples
// describe control cases. They are never presented as live lab measurements.
export async function projectFlows() {
  const {projects} = JSON.parse(readFileSync(new URL('../public/bundle/course.json',import.meta.url),'utf8'))
  assert.ok(projects.length >= 8)
  const defended = []
  const blocked = []
  let stages = 0, checks = 0
  await launch(async ({page,start}) => {
    const route = page.locator('.route-page')
    const picker = route.locator('.route-picker')
    const view = page.locator('.project-page[data-project]')
    const note = view.locator('textarea[aria-label="Заметки к этапу"]')
    const material = view.locator('textarea[aria-label="Материал для защиты"]')
    const at = (project,stage) => page.locator('.project-page[data-project="'+project.id+'"][data-stage="'+stage+'"]').waitFor()
    const open = async project => {
      await button(page,'Все проекты').click()
      await button(page,project.title).click()
    }

    await button(page,'Прогресс').click()
    for (const project of projects) {
      const local = project.environment === 'local'
      const context = local ? 'Контрольный пример.' : 'Только контрольный пример. Опыт на стенде не проводился.'
      const versions = []
      await button(page.locator('.study-tabs'),'Маршрут').click()
      await picker.getByLabel('Тип цели',{exact:true}).selectOption('project')
      await picker.getByLabel('Цель обучения',{exact:true}).selectOption(project.id)
      await button(picker,'Выбрать цель').click()
      await route.locator('.route-summary[data-type="project"][data-goal="'+project.id+'"]').waitFor()
      await button(route.locator('.route-resume'),'К проекту').click()

      for (const [i,stage] of project.stages.entries()) {
        await at(project,stage.id)
        const links = view.locator('.project-links')
        assert.equal(await links.locator('button').count(),
          stage.skills.length+stage.materials.length+stage.labs.length+stage.exercises.length,project.id+'/'+stage.id)
        if (!i) {
          if (project===projects[0]) {
            await view.locator('header').scrollIntoViewIfNeeded()
            await shot(page,'project-stage')
          }
          await checkProjectEditor(page,project)
        }
        const metric = project.metrics[i % project.metrics.length]
        const {input,expected,incorrect} = metric.sample
        const draft = [stage.title,context,input,metric.method].join('\n')
        await note.fill(draft)

        if (project === projects[0] && i === 1) {
          // A different project can be opened without changing the saved goal.
          const other = projects[1]
          await open(other)
          await at(other,other.stages[0].id)
          assert.equal(await note.inputValue(),'')
          await open(project)
          await at(project,stage.id)
          assert.equal(await note.inputValue(),draft)
        }

        const text = [context,input,'Правильный ответ — '+expected+'.',
          'Ошибочный ответ — '+incorrect+'.',metric.error].join('\n')
        const evidence = view.locator('.project-work > .project-evidence li[data-kind]')
        const before = await evidence.count()
        await material.fill(text)
        await button(view,'Приложить материал').click()
        await evidence.nth(before).waitFor({state:'attached'})
        assert.equal(await evidence.count(),before+1,project.id+'/'+stage.id)
        assert.equal(await evidence.last().locator('pre').textContent(),text)
        await button(view,'Завершить этап').click()
        await view.locator('.project-stages button[aria-pressed=true] [aria-label="Готово"]').waitFor()
        const saved = view.locator('.project-work > details > details').first()
        const number = (await saved.locator('p.sub').textContent()).match(/Версия №(\d+)/)
        assert.ok(number,stage.id)
        assert.equal(await saved.locator('.project-note').textContent(),draft)
        assert.equal(await saved.locator('.project-evidence li').last().locator('pre').textContent(),text)
        versions.push({id:stage.id,at:Number(number[1]),note:draft,text})
        await button(view,i+1 === project.stages.length ? 'К защите' : 'Следующий этап').click()
        stages++
      }

      await at(project,'defense')
      assert.equal(await view.locator('.project-stages [aria-label="Готово"]').count(),project.stages.length,project.id)
      const defend = button(view,'Завершить защиту')
      const summary = project.metrics.map(m => [m.title,m.sample.input,m.sample.expected,m.method].join('\n'))
      await view.getByLabel('Текст защиты',{exact:true}).fill([context,...summary].join('\n\n'))
      for (const metric of project.metrics) {
        const {expected,incorrect} = metric.sample
        const id = project.id+'/'+metric.id
        assert.notEqual(expected,incorrect,id)
        const answer = view.getByLabel('Ответ · '+metric.title,{exact:true})
        const check = '.metric-check[data-id="'+metric.id+'"]'
        await answer.fill(incorrect)
        await view.locator(check+'[data-result="wrong"]').waitFor()
        assert.ok((await view.locator(check+' [role="status"]').textContent()).includes(metric.error),id)
        assert.ok(await defend.isDisabled(),id+' · ошибка в контрольном примере')
        await answer.fill(expected)
        await view.locator(check+'[data-result="correct"]').waitFor()
        checks++
      }
      assert.equal(await view.locator('.metric-check[data-result="correct"]').count(),project.metrics.length,project.id)
      if (local) {
        await defend.click()
        await view.locator('.project-defended').waitFor()
        defended.push(project.id)
      } else {
        assert.ok(await defend.isDisabled(),project.id+' · нет опыта на стенде')
        assert.match(await view.locator('.project-work .warn-text').innerText(),
          project.environment==='sessions' ? /журнал/ : /план PostgreSQL/)
        assert.equal(await view.locator('.project-defended').count(),0,project.id)
        blocked.push(project.id)
      }
      const download = page.waitForEvent('download')
      await button(view,'Скачать материалы защиты').click()
      const record = JSON.parse(readFileSync(await (await download).path(),'utf8'))
      assert.equal(record.project,project.id)
      assert.equal(!!record.defended,local)
      assert.deepEqual(record.metrics.map(m=>[m.id,m.answer]),project.metrics.map(m=>[m.id,m.sample.expected]))
      assert.deepEqual(record.stages.map(({id,version})=>({
        id,at:version.at,note:version.note,text:version.evidence.at(-1).text,
      })),versions)
      if (project === projects[0] || project === projects.at(-1)) await shot(page,'defense-'+project.id)
      if (project === projects[0]) {
        await button(page,'Вернуться к черновику').click()
        await page.waitForFunction(()=>document.querySelector('.saved')?.textContent.includes('Сохранено'))
        await page.goto(await start())
        await page.locator('.results-table').first().waitFor({timeout:65000})
        await button(page,'Прогресс').click()
        await button(page.locator('.study-tabs'),'Проекты').click()
        await button(page,project.title).click()
        await at(project,'defense')
        await view.locator('.project-defended').waitFor()
        assert.equal(await view.locator('.metric-check[data-result="correct"]').count(),project.metrics.length)
        await view.locator('.project-stages button').first().click()
        await at(project,project.stages[0].id)
        assert.equal(await note.inputValue(),versions[0].note)
        const sql = view.locator('.project-editor .cm-content')
        await sql.focus()
        await page.keyboard.press('Control+a')
        await page.keyboard.insertText('SELECT 88')
        assert.equal(await view.locator('.project-work > .project-evidence li').count(),0)
        const history = view.locator('.project-work > details')
        await history.locator(':scope > summary').click()
        const previous = history.locator('details').first()
        await previous.locator('summary').first().click()
        await button(previous,'Восстановить версию').click()
        await button(page.locator('.confirm'),'Восстановить').click()
        assert.equal(await sql.innerText(),'SELECT 42 AS checked')
        assert.equal(await view.locator('.project-work > .project-evidence li').count(),4)
        await button(view,'Защита проекта').click()
        assert.equal(await view.locator('.project-defended').count(),0)
        assert.ok(await defend.isDisabled())
      }
    }
    await button(page,'Прогресс').click()
    assert.match(await page.locator('.metrics').innerText(),/Зачёты Codex\s+0/)
    // Exercise the real Go persistence boundary, with this temporary profile only.
    const settings = page.locator('.preferences')
    const backup = async () => {
      const file = page.waitForEvent('download')
      await button(settings,'Скачать копию').click()
      const path = await (await file).path()
      return {path,data:JSON.parse(readFileSync(path,'utf8'))}
    }
    await button(page,'Настройки').click()
    const saved = await backup()
    assert.equal(Object.keys(saved.data.learning.projects).length,projects.length)
    await button(settings,'Сбросить прогресс').click()
    await settings.getByRole('radio',{name:'Весь курс'}).check()
    assert.match(await settings.innerText(),/все проекты, версии решений и материалы защиты/)
    await button(settings,'Сбросить').click()
    await button(page.locator('.confirm'),'Удалить прогресс').click()
    await settings.waitFor({state:'hidden'})
    await button(page,'Настройки').click()
    assert.equal((await backup()).data.learning,undefined)
    await settings.getByLabel('Файл профиля').setInputFiles(saved.path)
    await button(page.locator('.confirm'),'Заменить профиль').click()
    await settings.waitFor({state:'hidden'})
    await button(page,'Настройки').click()
    assert.deepEqual((await backup()).data.learning,saved.data.learning)
  })
  assert.equal(stages,projects.flatMap(p=>p.stages).length)
  assert.equal(checks,projects.flatMap(p=>p.metrics).length)
  assert.deepEqual(defended,projects.filter(p=>p.environment==='local').map(p=>p.id))
  assert.deepEqual(blocked,projects.filter(p=>p.environment!=='local').map(p=>p.id))
  assert.ok(defended.length>=3 && blocked.length>=5)
  console.log('Проекты. Этапов — %d, показателей — %d. Локальных защит — %d, без стенда остались открытыми — %d.',
    stages,checks,defended.length,blocked.length)
}
