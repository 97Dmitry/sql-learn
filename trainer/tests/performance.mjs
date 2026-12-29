// Измеряем в одном браузере и на одной машине. Порогов для CI здесь нет.
import assert from 'node:assert/strict'
import {launch} from './app.mjs'

await launch(async ({page}) => {
  const editor = page.locator('.workbench .cm-content')
  const startup = await page.evaluate(() => Math.round(performance.now()))
  console.log(`Chromium ${page.context().browser().version()}, до разминки: ${startup} мс`)
  const rate = process.argv.includes('--slow-cpu') ? 4 : 1
  if (rate > 1) {
    const devtools = await page.context().newCDPSession(page)
    await devtools.send('Emulation.setCPUThrottlingRate', {rate})
  }
  console.log(`Коэффициент замедления CPU: ${rate}`)
  for (const size of [5, 500]) {
    const columns = Array.from({length: 12}, (_, i) => `n + ${i} AS c${i}`)
    await editor.click()
    await page.keyboard.press('Control+a')
    await page.keyboard.insertText(`SELECT ${columns.join(', ')} FROM generate_series(1, ${size}) AS n\n-- `)
    await page.keyboard.press('Control+Enter')
    await page.waitForFunction(n => document.querySelectorAll('.results-table td').length === n * 12, size)
    await page.evaluate(() => document.fonts.ready.then(() => true))
    await page.keyboard.press('Control+End')
    const timings = []
    for (let i = 0; i < 24; i++) {
      await page.evaluate(() => {
        window.inputToFrame = new Promise(resolve => {
          document.addEventListener('keydown', () => {
            const start = performance.now()
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)))
          }, {capture: true, once: true})
        })
      })
      await page.keyboard.press('x')
      timings.push(await page.evaluate(() => window.inputToFrame))
    }
    assert.ok((await editor.innerText()).endsWith('x'.repeat(timings.length)))
    const samples = timings.slice(3).sort((a, b) => a - b)
    console.log(`${size} × 12, keydown → второй кадр, n=${samples.length}: ` +
      `медиана ${samples[10].toFixed(1)} мс, p90 ${samples[18].toFixed(1)} мс`)
  }
})
