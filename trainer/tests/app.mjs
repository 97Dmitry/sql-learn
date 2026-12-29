import assert from 'node:assert/strict'
import {execFileSync, spawn} from 'node:child_process'
import {mkdtemp, rm, mkdir} from 'node:fs/promises'
import {existsSync, readFileSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {chromium} from 'playwright-core'

const windows = process.platform === 'win32'
const binary = path.resolve(process.env.TRAINER_BIN || `bin/sql-learn${windows ? '.exe' : ''}`)
const chromiumPath = process.env.CHROMIUM || ['/usr/bin/chromium', '/usr/sbin/chromium', '/usr/bin/google-chrome'].find(existsSync)
const output = process.env.SCREENSHOTS
export const shot = async (page, name) => {
  if (!output) return
  await mkdir(output, {recursive: true})
  await page.screenshot({path: path.join(output, name + '.png'), animations: 'disabled'})
}

// Only compare the README text. The test supplies the reviewed SQL to execute.
export function checkDemoSQL(sql) {
  for (const name of ['README.md', 'README.en.md']) {
    const doc = readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n')
    assert.ok(doc.includes('```sql\n' + sql + '\n```'), `Сверьте SQL демонстрации с ${name}`)
  }
}

export async function launch(test, {fake = false, labFolder} = {}) {
  // The Docker test's Go harness needs the resource journal for cleanup.
  // mkdir (without recursive) fails if any directory already exists there.
  if (labFolder) await mkdir(labFolder, {mode:0o700})
  const tmp = labFolder || await mkdtemp(path.join(os.tmpdir(), 'sql-learn-test-'))
  const codex = path.join(tmp, fake ? 'app-server-fixture' + (windows ? '.exe' : '') : 'missing')
  let server, browser
  const errors = []
  const stop = async () => {
    if (server?.pid && server.exitCode === null && !server.signalCode) {
      const exit = once(server, 'exit')
      server.kill('SIGTERM')
      await exit
    }
  }
  const start = async () => {
    await stop()
    // Never reuse real profiles, connect to an external database or invoke a
    // model in the browser suite. The fake transport is tested separately.
    server = spawn(binary, ['-data', tmp, '-no-browser', '-codex', codex], {stdio: ['ignore', 'pipe', 'inherit']})
    const timer = setTimeout(() => server.kill('SIGKILL'), 20000)
    try {
      const lines = createInterface({input: server.stdout})
      for await (const line of lines) {
        if (/^http:\/\/127\.0\.0\.1:\d+\/#key=[0-9a-f]{64}$/.test(line)) return line
      }
    } finally {
      clearTimeout(timer)
    }
    throw Error('Сервер не запустился')
  }
  try {
    if (!existsSync(binary)) throw Error(`Сначала собери тренажёр: ${binary}`)
    if (fake) execFileSync('go', ['test', '-c', '-o', codex, './internal/codex'], {stdio: 'inherit'})
    const url = await start()
    browser = await chromium.launch({executablePath: chromiumPath, headless: true})
    const context = await browser.newContext({viewport: {width: 1440, height: 940}, locale: 'ru-RU'})
    const page = await context.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror', error => errors.push(String(error)))
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(msg.text().replace(/#key=\w+/g, '#key=…').replace(/base64,[^']+/g, 'base64,…'))
    })
    try {
      await page.goto(url)
      await page.waitForSelector('.results-table, .connection .bad, .boot button', {timeout: 65000})
      await shot(page, 'work')
      if (!await page.locator('.results-table').count()) {
        throw Error('Нет результата разминки: ' + (await page.locator('body').innerText()).slice(-800))
      }
      await test({page, start, errors, url})
      if (errors.length) throw Error(errors.join('\n'))
    } catch (e) {
      await shot(page, 'failed')
      console.error(errors)
      throw e
    }
  } finally {
    await browser?.close()
    await stop()
    if (!labFolder) await rm(tmp, {recursive: true, force: true})
  }
}
