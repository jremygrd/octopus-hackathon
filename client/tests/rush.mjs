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
    locale: 'fr-FR',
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
  assert.equal(await b.locator('#gear').count(), 0)
  await b.click('#join')
  await a.waitForFunction(() =>
    document.querySelector('#count').textContent.startsWith('2'),
  )
  await b.waitForSelector('#joined')
  for (const player of [a, b]) {
    assert.equal(await player.locator('#pickupList > div').count(), 4)
    assert.match(
      await player.innerText('#guideGoal'),
      siege ? /QG adverse/i : /dernier en vie/i,
    )
    assert.match(await player.innerText('#dashTip'), /5\s+s/)
  }
  assert.equal(await b.isVisible('#qr'), false)
  assert.match(await b.innerText('#joinedText'), /Louis/i)
  assert.match(await b.innerText('#wait'), /Jeremy/)
  await a.click('#start')
  await b.waitForSelector('#bar')
  await b.waitForSelector('#move')
  if (siege)
    assert.notEqual(
      await b.textContent('#clock'),
      await a.textContent('#clock'),
    )
  assert.equal(await b.textContent('#fire'), 'TIRER')
  const session = await b.context().newCDPSession(b)
  for (const viewport of [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
  ]) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      ...viewport,
      mobile: true,
      deviceScaleFactor: 1,
      screenOrientation:
        viewport.width > viewport.height
          ? { type: 'landscapePrimary', angle: 90 }
          : { type: 'portraitPrimary', angle: 0 },
    })
    await b.waitForFunction(
      (width) => window.innerWidth === width,
      viewport.width,
    )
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
    if (viewport.width === 390) {
      const stick = { ...points[0], y: points[0].y + 28 }
      const u = await b.locator('#ultimate').boundingBox()
      await touch('touchStart', [stick])
      await b.waitForFunction(
        () =>
          parseFloat(
            document.querySelector('#move').style.getPropertyValue('--y'),
          ) > 0,
      )
      await touch('touchStart', [
        stick,
        { id: 2, x: u.x + u.width / 2, y: u.y + u.height / 2 },
      ])
      await b.waitForFunction(
        () => document.querySelector('#cost').textContent === '0/3',
      )
      assert.ok(await b.locator('#ultimate').isDisabled())
      await touch('touchEnd', [])
      await b.waitForSelector('#ultimate:enabled')
    }
    await touch('touchStart', points)
    points[0].x += 30
    points[1].y -= 30
    await touch('touchMove', points)
    await b.waitForFunction(
      () =>
        document.querySelector('#move').style.getPropertyValue('--x') &&
        document.querySelector('#fire').classList.contains('pressed'),
    )
    assert.equal(
      await b
        .locator('#fire')
        .evaluate((el) => el.style.getPropertyValue('--x')),
      '',
    )
    await touch('touchEnd', [])
    await b.waitForFunction(
      () =>
        !document.querySelector('#move').style.getPropertyValue('--x') &&
        !document.querySelector('#fire').classList.contains('pressed'),
    )
  }
  console.log(
    await b.locator('#hint').textContent(),
    await a.locator('#top').textContent(),
  )
  await b.reload()
  await b.waitForSelector('#bar')
  await b.click('#exit')
  await a.waitForSelector('#winner')
  const sameRoom = a.url()
  await a.click('#rematch')
  await a.waitForSelector('#qr')
  assert.equal(a.url(), sameRoom)
  assert.equal(await a.isDisabled('#start'), true)
  await a.click('#back')
  assert.deepEqual(issues, [])
} finally {
  await browser.close()
}
