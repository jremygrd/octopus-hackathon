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
  if (siege) assert.equal(await b.textContent('#clock'), 'Roses')
  const session = await b.context().newCDPSession(b)
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await b.setViewportSize(viewport)
    const points = await Promise.all(
      ['move', 'fire'].map(async (id, i) => {
        const box = await b.locator('#' + id).boundingBox()
        return {
          id: i + 1,
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
        }
      }),
    )
    const touch = (type, touchPoints) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints })
    await touch('touchStart', points)
    points[0].x += 30
    points[1].y -= 30
    await touch('touchMove', points)
    await b.waitForFunction(() =>
      ['move', 'fire'].every((id) =>
        document.getElementById(id).style.getPropertyValue('--x'),
      ),
    )
    await touch('touchEnd', [])
    await b.waitForFunction(() =>
      ['move', 'fire'].every(
        (id) => !document.getElementById(id).style.getPropertyValue('--x'),
      ),
    )
  }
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
