// Проверяем поставку через её интерфейс. Профиль и сервер создаёт tests/app.mjs.
import assert from 'node:assert/strict'
import {launch, shot} from './app.mjs'

// Контроль конкретных пар на однотонном фоне. Не считать аудитом всей страницы.
async function contrast(locator, pseudo = null) {
  const ratio = await locator.evaluate((element, pseudo) => {
    const light = color => {
      const rgb = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(color)
      if (!rgb) throw Error('Ожидался непрозрачный цвет sRGB: ' + color)
      const [r,g,b] = rgb.slice(1).map(n => n / 255).map(x =>
        x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const foreground = light(getComputedStyle(element, pseudo).color)
    for (let p = element; p; p = p.parentElement) {
      const style = getComputedStyle(p)
      if (style.opacity !== '1' || style.backgroundImage !== 'none') break
      if (style.backgroundColor === 'rgba(0, 0, 0, 0)') continue
      const background = light(style.backgroundColor)
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
    }
    throw Error('Для проверки нужен сплошной фон')
  }, pseudo)
  assert.ok(ratio >= 4.5, `${locator} ${pseudo ?? ''}: ${ratio.toFixed(2)}:1`)
}

await launch(async ({page, errors}) => {
  const find = selector => page.locator(selector)
  const button = name => page.getByRole('button', {name, exact:true})
  const click = name => button(name).click()
  const key = name => page.keyboard.press(name)
  const focused = async locator => assert.ok(await locator.evaluate(e => document.activeElement === e), `Фокус: ${locator}`)
  const editor = find('.workbench .cm-content')
  const ready = () => find('.connection .dot.ok').waitFor({timeout:65000})
  const saved = () => find('.saved').getByText('Сохранено', {exact:true}).waitFor({state:'attached'})
  const type = async sql => {
    await editor.click()
    await key('Control+a')
    await page.keyboard.insertText(sql)
  }
  const query = find('.search-body input[role=combobox]')
  const chosen = find('.search-list [role=option][aria-selected=true]')
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') {
      await click('Включить тёмную тему')
      await find('html[data-theme=dark]').waitFor()
    }
    await page.mouse.move(1, 1)
    await contrast(find('.results-table thead th').first())
    await contrast(find('.results-table tbody th button').first())
    await click('Сравнить запросы')
    await contrast(find('.compare-intro strong'))
    await contrast(find('.variant-head strong').first())
    await key('Escape')
    await click('ER-диаграмма')
    await find('.er-node').first().waitFor()
    await contrast(find('.er-node[aria-pressed=true] b').first())
    await key('Escape')
    await editor.focus()
    await key('Control+k')
    await focused(query)
    await contrast(query, '::placeholder')
    await query.fill('03.02')
    assert.equal(await chosen.locator('small').innerText(), 'Урок 03.02')
    await contrast(chosen.locator('small'))
    await key('Escape')
    await focused(editor)
  }
  await click('Включить светлую тему')
  await editor.focus()
  await key('Escape')
  await key('Tab')
  await focused(find('.workbench .btn.execute'))
  await key('Control+k')
  const options = find('.search-list [role=option]')
  await query.fill('счет')
  const matches = await options.allInnerTexts()
  assert.ok(matches.length > 1)
  await query.fill('счёт')
  assert.deepEqual(await options.allInnerTexts(), matches)
  await key('ArrowDown')
  assert.equal(await query.getAttribute('aria-activedescendant'), await options.nth(1).getAttribute('id'))
  await key('ArrowUp')
  assert.equal(await chosen.getAttribute('id'), await options.first().getAttribute('id'))
  await focused(query)
  await query.fill('краткий конспект 02.03')
  assert.equal(await chosen.locator('b').innerText(), 'Краткий конспект')
  await query.fill('15.08.01')
  assert.equal(await chosen.locator('small').innerText(), 'Практика 15.08.01')
  await query.fill('15.08')
  assert.equal(await chosen.locator('small').innerText(), 'Урок 15.08')
  await key('Enter')
  await find('.reader .modal-head').getByText(/Урок 15\.08/).waitFor()
  await key('Escape')

  await click('Поиск по курсу')
  await query.fill('нетТакогоЗапроса999')
  assert.equal(await query.getAttribute('aria-expanded'), 'false')
  assert.equal(await query.getAttribute('aria-activedescendant'), null)
  await click('Очистить поиск')
  await focused(query)
  await click('Указатель конструкций SQL')
  const article = find('.reading-main article')
  const link = article.getByRole('link', {name:'07.03 · Список с начала истории', exact:true})
  await link.focus()
  const position = () => article.evaluate(el => el.scrollTop)
  const before = await position()
  assert.ok(before > 0)
  await key('Enter')
  await focused(article.getByRole('heading', {name:'Список с начала истории', exact:true}))
  await click('К предыдущему материалу')
  await focused(link)
  assert.equal(await position(), before)
  await key('Escape')

  for (const [title, name] of [
    ['Выбор столбцов: SELECT и FROM', 'инструкции запуска'],
    ['Учебные стенды PostgreSQL 18', 'инструкция'],
  ]) {
    await key('Control+k')
    await query.fill(title)
    await options.getByText(title, {exact:true}).click()
    const setup = article.getByRole('link', {name, exact:true})
    await setup.focus()
    const top = await position()
    await setup.click()
    await article.getByRole('heading', {name:'PostgreSQL и pgAdmin из репозитория', exact:true}).waitFor()
    await focused(article.getByRole('heading', {name:'Запуск', exact:true}))
    // Запрос для проверки подключения имеет смысл только на отдельном стенде.
    assert.equal(await article.getByRole('button', {name:'В редактор', exact:true}).count(), 0)
    await click('К предыдущему материалу')
    await focused(setup)
    assert.equal(await position(), top)
    await key('Escape')
  }

  await click('Все задания')
  for (const text of ['7', '07', '№ 07', ' 07 ', '01.01.01.07']) {
    await find('.tasks-modal input').fill(text)
    assert.deepEqual(await find('.task-row > span:first-child').allInnerTexts(), ['07'])
  }
  await key('Escape')
  await click('Поиск по курсу')
  await query.fill(' 07.03.01.01 ')
  assert.equal(await chosen.locator('small').innerText(), 'Задание 07.03.01.01')
  await key('Enter')
  await focused(find('.instruction h1').filter({hasText:'07.03.01.01'}))
  await type("SELECT n, NULL, 'NULL', '', '''''' FROM generate_series(1,500) n")
  await key('Control+Enter')
  const rows = find('.results-table tbody tr')
  await rows.nth(499).waitFor()
  assert.match(await find('.result-foot[role=status]').innerText(), /500/)
  assert.deepEqual(await rows.first().locator('td').evaluateAll(cells => cells.map(c => c.getAttribute('aria-label'))),
    [null, 'NULL: значение отсутствует', 'Текст: NULL', 'Пустая строка', "Текст: ''"])
  const tabbable = find('.results-table button[tabindex="0"]')
  await tabbable.focus()
  for (const [action, n] of [['ArrowDown',2], ['End',500], ['ArrowUp',499], ['Home',1], ['End',500]]) {
    await key(action)
    await focused(tabbable)
    assert.equal(await tabbable.getAttribute('aria-label'), `Открыть строку ${n}`)
  }
  await key('Enter')
  assert.equal(await find('.row-detail code').first().innerText(), '500')
  await key('Escape')
  await focused(tabbable)
  await key('Tab')
  assert.equal(await find('.results-table :focus').count(), 0)
  await type('SELECT 1/0')
  await key('Control+Enter')
  assert.match(await find('.sql-error[role=alert]').innerText(), /SQLSTATE 22012/)
  await saved()

  // Кратковременная ошибка записи профиля. Конфликт двух вкладок проверяет ui.mjs.
  const failures = []
  page.on('response', r => {
    if (r.status() === 503) failures.push(new URL(r.url()).pathname)
  })
  const draft = 'SELECT 42 AS retry_draft'
  await page.route('**/api/save', r => r.fulfill({status:503, json:{error:'Профиль временно недоступен'}}))
  await type(draft)
  await find('.save-error[role=alert]').getByText('Профиль временно недоступен').waitFor()
  await shot(page, 'save-retry')
  await page.unroute('**/api/save')
  await click('Повторить')
  await saved()
  await find('.save-error').waitFor({state:'hidden'})

  // Последовательный отказ каталога и самого worker. После перезапуска нужен
  // сохранённый текст без повторного выполнения пользовательского SQL.
  await page.route('**/bundle/course.json', r => r.fulfill({status:503, body:''}), {times:1})
  await page.reload()
  assert.match(await find('.boot [role=alert]').innerText(), /HTTP 503/)
  await page.route('**/assets/postgres.worker*.js', r => r.fulfill({contentType:'text/javascript',
    body:"postMessage({fatal:'Проверка отказа PGlite'})"}), {times:1})
  await click('Повторить')
  await find('.connection .bad').waitFor()
  assert.match(await find('.output [role=alert]').innerText(), /Проверка отказа PGlite/)
  assert.equal(await editor.innerText(), draft)
  await click('Настройки базы')
  await find('.preferences').waitFor()
  await key('Escape')
  await find('.preferences').waitFor({state:'hidden'})

  // Из примера можно восстановить тот же движок, не закрывая ни один из редакторов.
  await key('Control+k')
  await click('Указатель конструкций SQL')
  await link.click()
  await article.getByRole('button', {name:'В редактор', exact:true}).first().click()
  const example = find('.experiment .cm-content')
  await example.click()
  await key('Control+a')
  await page.keyboard.insertText('SELECT 91 AS example_draft')
  await find('.experiment').getByRole('button', {name:'Настройки базы'}).click()
  await click('Перезапустить')
  await ready()
  assert.equal(await example.innerText(), 'SELECT 91 AS example_draft')
  assert.equal(await rows.count(), 0)
  await key('Escape')
  await click('Закрыть пример')
  await find('.experiment').waitFor({state:'hidden'})
  await key('Escape')
  await find('.reader').waitFor({state:'hidden'})
  assert.equal(await editor.innerText(), draft)
  assert.equal(await rows.count(), 0)
  await editor.focus()
  await key('Control+Enter')
  assert.equal(await rows.first().locator('td').innerText(), '42')
  assert.deepEqual(failures, ['/api/save', '/bundle/course.json'])
  // Некоторые версии Chromium дублируют эти два отказа в консоли.
  assert.ok(errors.length <= failures.length)
  for (const error of errors) assert.match(error, /^Failed to load resource: .*status of 503\b/)
  errors.splice(0, failures.length)
  console.log('Поиск, клавиатура, возврат к материалу, две темы и восстановление после отказов: OK')
})
