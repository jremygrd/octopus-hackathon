import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({
    locale: 'fr-FR',
    viewport: { width: 900, height: 660 },
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  const url = process.env.SURGE_URL || 'http://127.0.0.1:5173/'
  await page.goto(url + '?rush')
  await page.click('#bots')
  await page.waitForSelector('.briefing')
  assert.match(
    await page.locator('.briefing strong').innerText(),
    /dernier en vie/i,
  )
  await page.waitForFunction(() =>
    document.querySelector('#clock').textContent.includes('en vie'),
  )
  assert.equal(await page.textContent('#score'), '6 / 6')
  await page.waitForFunction(
    () => document.querySelector('#countdown').textContent === '5',
  )
  assert.equal(await page.isVisible('#pause'), false)
  await page.waitForSelector('#hint')
  assert.equal(await page.isVisible('#intro'), false)
  assert.match(await page.textContent('#goal'), /dernier en vie/i)
  await page.keyboard.down('s')
  await page.keyboard.press('ShiftLeft')
  await page.waitForSelector('#dash:disabled')
  await page.click('#ultimate')
  await page.waitForFunction(
    () => document.querySelector('#cost').textContent === '0/3',
  )
  await page.keyboard.up('s')
  await page.keyboard.press('Escape')
  await page.waitForSelector('#paused')
  await page.click('#restart')
  await page.waitForSelector('#paused', { state: 'hidden' })
  await page.click('#exit')
  await page.click('#siege')
  await page.selectOption('#size', '6')
  await page.click('#bots')
  await page.waitForSelector('#bar')
  assert.ok(page.url().includes('bots=6&siege'))
  assert.match(
    await page.locator('.briefing strong').innerText(),
    /QG ADVERSE/i,
  )
  await page.reload()
  await page.waitForFunction(() =>
    ['Bleus', 'Roses'].includes(document.querySelector('#clock').textContent),
  )
  await page.click('#pause')
  await page.click('#resume')
  assert.deepEqual(errors, [])
  console.log('Solo and Siege OK')
} finally {
  await browser.close()
}
