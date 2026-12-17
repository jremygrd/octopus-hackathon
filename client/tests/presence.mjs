import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

// Test local du dernier départ. La première sortie est explicite, la seconde
// correspond à un onglet fermé. Le lobby reste ouvert sur la même identité.
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL,
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const context = await browser.newContext({
    locale: 'fr-FR',
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  })
  async function lobby() {
    const p = await context.newPage()
    p.setDefaultTimeout(15000)
    await p.goto(
      (process.env.SURGE_URL || 'http://127.0.0.1:5173/') + '?strategy',
    )
    await p.waitForSelector('#connection.ok')
    return p
  }
  async function start(p) {
    await p.tap('#create')
    await p.waitForSelector('#room:visible')
    const code = await p.innerText('#room')
    await p.tap('#start')
    await p.waitForSelector('#hud:visible')
    return code
  }
  async function verifyClosed(p, code) {
    await p.fill('#code', code)
    await p.tap('#join')
    await p.waitForSelector('#message:visible')
    assert.match(await p.innerText('#message'), /introuvable/i)
  }
  const a = await lobby()
  const first = await start(a)
  assert.equal(await a.locator('.entity.chosen').count(), 0)
  await a.tap('.order[data-icon=worker]')
  await a.waitForSelector('#queueSlots li:not(.empty)')
  await a.reload()
  await a.waitForSelector('#hud:visible')
  await a.waitForFunction(
    () => document.querySelectorAll('.entity[data-kind=worker]').length === 4,
  )
  await a.tap('#timebar .exit')
  await a.tap('#leave')
  await a.waitForSelector('#setup:visible')
  await verifyClosed(a, first)
  const second = await start(a)
  await a.close()
  const b = await lobby()
  await b.waitForTimeout(16500)
  await verifyClosed(b, second)
  await b.tap('#openRanks')
  await b.waitForSelector('#rankingList .mine')
  assert.equal(await b.innerText('#rankingList .mine td:nth-child(4)'), '2')
  console.log(
    'Recrutement tactile depuis le QG, reprise, sortie et expiration du dernier onglet vérifiés',
  )
} finally {
  await browser.close()
}
