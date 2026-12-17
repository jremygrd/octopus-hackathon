import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
})
try {
  const page = await browser.newPage({
    locale: 'fr-FR',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  const errors = []
  page.on('pageerror', (e) => errors.push(e))
  const url = process.env.SURGE_URL || 'http://127.0.0.1:5173/'
  await page.goto(url)
  const pink = 'rgb(240, 80, 248)'
  const logoColor = (selector) =>
    page.locator(selector + ' h1 span').evaluate((r) => getComputedStyle(r).color)
  assert.equal(await logoColor('#launch'), pink)
  await page.selectOption('#launch #language', 'en')
  await page.tap('a[href="?strategy"]')
  await page.waitForSelector('#connection.ok')
  assert.equal(await page.textContent('#setup h2'), 'Choose your faction')
  for (const selector of ['#wheel b', '#choices button']) {
    assert.deepEqual(await page.locator(selector).allTextContents(), ['PDF', 'TATOL', 'Octopus'])
  }
  assert.equal(await logoColor('header'), pink)
  await page.tap('#setup .rush-link')
  await page.tap('a[href="?rush"]')
  await page.waitForSelector('#connection.ok')
  assert.equal(await page.inputValue('#connection #language'), 'en')
  await page.selectOption('#connection #language', 'fr')
  assert.equal(await logoColor('header'), pink)
  await page.tap('#siege')
  await page.tap('#watchDemo')
  await page.waitForSelector('#caption:not(:empty)')
  await page.tap('#skipDemo')
  await page.tap('#setup .rush-link')
  await page.waitForSelector('#launch')
  assert.equal(await page.inputValue('#language'), 'fr')
  await page.goto(url + '?intro')
  await page.waitForSelector('.intro .skip')
  assert.equal(await logoColor('.intro'), pink)
  await page.keyboard.press('Escape')
  await page.waitForSelector('.intro', { state: 'detached' })
  await page.waitForSelector('#setup #choices')
  assert.deepEqual(errors, [])
  console.log('Mode selection, language, strategy intro and Rush demo OK')
} finally {
  await browser.close()
}
