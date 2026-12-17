import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL,
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--use-angle=swiftshader',
    '--disable-gpu-vsync',
  ],
})
const issues = []
const url = process.env.SURGE_URL || 'http://127.0.0.1:5173/'
const page = async (target = url) => {
  const p = await browser.newPage({
    hasTouch: target !== url,
    viewport: { width: 900, height: 660 },
  })
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => {
    issues.push(e)
    console.error(e)
  })
  p.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text().slice(0, 320))
  })
  await p.goto(target)
  if (target === url) await p.click('#launch .rush-link')
  await p.waitForSelector('#connection.ok')
  return p
}
try {
  const a = await page()
  const siege = !!process.env.SIEGE
  if (siege) await a.click('#siege')
  await a.waitForSelector('#qr', { state: 'attached' })
  await a.fill('#nick', 'Jeremy')
  await a.click('#create')
  await a.waitForSelector('#qr')
  const b = await page(a.url())
  await b.setViewportSize({ width: 390, height: 844 })
  await b.fill('#nick', 'Louis')
  await b.click('#join')
  await a.waitForFunction(() =>
    document.querySelector('#count').textContent.startsWith('2'),
  )
  await a.click('#start')
  await b.waitForSelector('#bar')
  await b.waitForSelector('#move')
  await b.tap('#fire')
  await b.keyboard.down('d')
  await b.waitForTimeout(1300)
  await b.keyboard.up('d')
  console.log(
    await b.locator('#hint').textContent(),
    await a.locator('#top').textContent(),
  )
  await b.reload()
  await b.waitForSelector('#bar')
  await b.click('#exit')
  if (siege) await a.waitForSelector('#winner')
  else
    await a.waitForFunction(() =>
      document.querySelector('#top').textContent.includes('/ 1'),
    )
  await a.click(siege ? '#again' : '#exit')
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
