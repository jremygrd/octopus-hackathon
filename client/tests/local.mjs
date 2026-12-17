import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL,
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const issues = []
const url = process.env.SURGE_URL || 'http://127.0.0.1:5173/'
const page = async (target = url + '?strategy') => {
  const p = await browser.newPage({
    locale: 'fr-FR',
    viewport: { width: 1360, height: 840 },
  })
  p.setDefaultTimeout(11000)
  p.on('pageerror', (e) => {
    issues.push(e)
    console.error(e)
  })
  p.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text().slice(0, 320))
  })
  p.on('response', (r) => {
    if (r.status() >= 500) issues.push([r.status(), r.url()])
  })
  await p.goto(target)
  await p.waitForSelector('#connection.ok')
  return p
}
const shot = async (p, id) => {
  if (process.env.SURGE_SCREENSHOTS)
    await p.screenshot({ path: '/private/tmp/surge-' + id + '.png' })
}
async function checkGoal(page) {
  const panel = await page.locator('#hud > #goal').boundingBox()
  assert.ok(panel && page.viewportSize().width - panel.x - panel.width <= 16)
  assert.ok(await page.isVisible('#goal #detail'))
  for (const selector of [
    '#top',
    '#controls',
    '#army',
    '#radar',
    '#production',
  ]) {
    const box = await page.locator(selector).boundingBox()
    if (!box) continue
    assert.ok(
      panel.x >= box.x + box.width ||
        panel.x + panel.width <= box.x ||
        panel.y >= box.y + box.height ||
        panel.y + panel.height <= box.y,
      'La consigne recouvre ' + selector,
    )
  }
}
try {
  const a = await page()
  await shot(a, 'home')
  assert.equal(await a.textContent('#brand'), 'Unplug your enemies')
  await a.click('#openRanks')
  await a.waitForFunction(
    () =>
      !document
        .querySelector('#rankingList')
        .textContent.includes('Chargement'),
  )
  assert.doesNotMatch(await a.innerText('#rankingList'), /indisponible/i)
  await shot(a, 'ranks')
  await a.keyboard.press('Escape')
  assert.equal(await a.locator('#lobby #language').count(), 0)
  await a.click('#lobbySettings')
  await a.selectOption('#settings #language', 'en')
  assert.equal(await a.textContent('#setup h2'), 'Choose your faction')
  assert.equal(await a.textContent('label[for=language]'), 'Language')
  await a.selectOption('#settings #language', 'fr')
  assert.equal(await a.textContent('#setup h2'), 'Choisis ta faction')
  assert.match(await a.innerText('#levels [aria-pressed=true]'), /facile/i)
  await a.click('#levels button:last-child')
  await shot(a, 'settings')
  await a.click('#settings .primary')
  for (const [seat, kit] of [
    [0, 'Bastion'],
    [1, 'Bélier'],
    [2, 'Mistral'],
  ]) {
    await a.click('#choices .c' + seat)
    assert.ok((await a.textContent('#loadout')).includes(kit))
  }
  const center = async (selector) => {
    const box = await a.locator(selector).first().boundingBox()
    assert.ok(box, selector)
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  const cursor = async (action, surface = '#terrain') => {
    const selector = surface + '[data-cursor="' + action + '"]'
    await a.waitForSelector(selector)
    const style = await a
      .locator(selector)
      .evaluate((el) => getComputedStyle(el).cursor)
    assert.match(style, /^url\("data:image\/svg\+xml,/)
  }
  const task = async (tip) =>
    a.waitForSelector('#app[data-tip="' + tip + '"]', { timeout: 24000 })
  const clickEntity = async (selector, button = 'left') =>
    a.mouse.click(...(await center(selector)), { button })
  const workerSolo = '.entity[data-kind=worker]'
  const targetSolo = '.entity.enemy[data-kind=hq]'
  const factorySolo = '.entity[data-kind=factory]'
  const placeSolo = async (x, y) => {
    const [ox, oy] = await center('#terrain')
    const [hx] = await center(targetSolo)
    const s = (hx - ox) / 31
    const px = ox + x * s,
      py = oy + (y * s * 2) / Math.sqrt(13)
    await a.mouse.move(px, py)
    await a.waitForSelector('.footprint:not(.blocked):visible')
    await cursor('build')
    await shot(a, 'blueprint')
    await a.mouse.click(px, py)
  }
  await a.click('#learn')
  await task('worker')
  await a.waitForTimeout(1200)
  assert.equal(await a.innerText('#clock'), '00:00')
  assert.equal(await a.locator('.order:visible').count(), 0)
  await checkGoal(a)
  await shot(a, 'intro')
  await a.setViewportSize({ width: 390, height: 844 })
  await checkGoal(a)
  await shot(a, 'intro-mobile')
  await a.setViewportSize({ width: 1360, height: 840 })
  await a.click('#hud .exit')
  await a.waitForSelector('#abandon[open]')
  await shot(a, 'abandon')
  await a.click('#stay')
  await task('worker')
  assert.equal(await a.locator('.deposit:visible').count(), 1)
  await a.click('#help')
  await a.waitForSelector('#guide[open]')
  await shot(a, 'memo')
  await a.click('#guideClose')
  await a.mouse.move(...(await center(workerSolo)))
  await cursor('select')
  assert.match(await a.innerText('.contact'), /Sélectionner/i)
  await clickEntity(workerSolo)
  await task('mine')
  await a.mouse.move(...(await center('.deposit:visible')))
  await a.waitForSelector('.contact:visible')
  assert.match(await a.innerText('.contact'), /Miner/i)
  await cursor('mine')
  await shot(a, 'lesson-mine')
  await clickEntity('.deposit:visible', 'right')
  await task('metal')
  await task('factory')
  await a.keyboard.press('1')
  await task('place')
  await a.mouse.move(...(await center('.entity[data-kind=hq]:not(.enemy)')))
  await a.waitForSelector('.footprint.blocked:visible')
  await cursor('blocked')
  await shot(a, 'invalid')
  await placeSolo(-13, -22)
  await task('site')
  await task('selectFactory')
  await clickEntity(factorySolo)
  await task('scout')
  await a.keyboard.press('4')
  await task('production')
  await task('army')
  await a.keyboard.press('F2')
  await task('enemy')
  await a.mouse.move(...(await center(targetSolo)))
  await cursor('attack')
  await clickEntity(targetSolo, 'right')
  await a.waitForFunction(
    () => Number(document.querySelector('.entity.enemy')?.dataset.hp) < 35,
  )
  await shot(a, 'lesson-raid')
  await a.waitForSelector('#result:visible', { timeout: 18000 })
  assert.match(await a.innerText('#win'), /Victoire/i)
  assert.equal(await a.locator('#podium:visible').count(), 0)
  await shot(a, 'win')
  await a.click('#nextLesson')
  await task('worker')
  await clickEntity(workerSolo)
  await task('plant')
  await checkGoal(a)
  await a.keyboard.press('2')
  await placeSolo(-14, -22)
  await task('tower')
  await a.keyboard.press('3')
  await placeSolo(-34, 25)
  await task('selectFactory')
  await clickEntity(factorySolo)
  await task('tank')
  await a.click('.order[data-icon=tank]')
  await task('army')
  await a.keyboard.press('F2')
  await a.keyboard.press('a')
  await a.mouse.move(...(await center('#terrain')))
  await cursor('attack')
  await clickEntity(targetSolo)
  await a.waitForSelector('#result:visible', { timeout: 21000 })
  assert.match(await a.innerText('#win'), /Victoire/i)
  await a.click('#result .exit')
  await a.waitForSelector('#setup:visible')
  console.log(
    'Deux missions interactives terminées, pause, aperçu et victoire vérifiés',
  )
  await a.click('#create')
  await a.waitForSelector('#room:visible')
  await a.waitForSelector('#roomLevel:visible')
  assert.match(await a.textContent('#roomLevel'), /Difficile/)
  const code = await a.innerText('#room')
  console.log('Salon', code)
  const b = await page(),
    c = await page(url + '?salon=' + code)
  await b.fill('#code', code)
  await b.click('#join')
  await b.waitForSelector('#message:visible')
  assert.match(await b.innerText('#message'), /prise/i)
  await b.click('#choices .c1')
  await b.click('#join')
  await b.waitForSelector('#room:visible')
  assert.equal(await c.inputValue('#code'), code)
  assert.equal(await c.getAttribute('#spin', 'aria-pressed'), 'true')
  await c.click('#join')
  await c.waitForSelector('#room:visible')
  await a.waitForFunction(
    () => !document.querySelector('#seats').innerText.includes('Disponible'),
  )
  console.log('3 factions synchronisées')
  await b.waitForFunction(() =>
    document.querySelector('#roomLevel').textContent.includes('Difficile'),
  )
  await b.click('#lobbySettings')
  assert.equal(await b.locator('#levels button:disabled').count(), 3)
  await b.keyboard.press('Escape')
  await a.click('#start')
  for (const p of [a, b, c]) await p.waitForSelector('#hud:visible')
  await b.click('#hudSettings')
  await a.click('#hudSettings')
  await a.click('#levels button:nth-child(2)')
  await b.waitForSelector('#levels button:nth-child(2)[aria-pressed=true]')
  await b.keyboard.press('Escape')
  await a.keyboard.press('Escape')
  console.log(
    'Niveau par défaut, choix de l’hôte et réglages synchronisés en partie',
  )
  await a.click('#help')
  await a.waitForSelector('#guide[open]')
  await a.click('#guideClose')
  await a.click('#hud .exit')
  await a.waitForSelector('#abandon[open]')
  await a.keyboard.press('Escape')
  await a.waitForSelector('#abandon', { state: 'hidden' })
  await a.click('#idle')
  await a.waitForSelector('.entity[data-kind=worker].chosen')
  await a.keyboard.press('Escape')
  await a.keyboard.press('o')
  await a.waitForSelector('.entity[data-kind=worker].chosen')
  await a.keyboard.press('Space')
  await a.waitForTimeout(150)
  const visibleOrders = () =>
    a
      .locator('#orders .order:visible')
      .evaluateAll((buttons) => buttons.map((button) => button.dataset.icon))
  assert.deepEqual(await visibleOrders(), ['factory', 'plant', 'tower'])
  await a.keyboard.press('Escape')
  const hqOrders = ['factory', 'plant', 'tower', 'worker']
  assert.deepEqual(await visibleOrders(), hqOrders)
  assert.match(await a.innerText('#action'), /QG/i)
  await shot(a, 'hq-default')
  await a.keyboard.press('Escape')
  await a.waitForSelector('#abandon[open]')
  await a.keyboard.press('Escape')
  await a.mouse.click(
    ...(await center('.entity[data-kind=worker][data-mode=idle]')),
  )
  assert.deepEqual(await visibleOrders(), ['factory', 'plant', 'tower'])
  const own = '.entity[data-team="2"]',
    scout = own + '[data-kind=scout]',
    factory = own + '[data-kind=factory]'
  const target = '.entity[data-team="1"][data-kind=hq]'
  for (const [client, kit] of [
    [a, 'Balise'],
    [b, 'Brasier'],
    [c, 'Dôme'],
  ]) {
    assert.ok(
      (await client.innerText('#orders'))
        .toLowerCase()
        .includes(kit.toLowerCase()),
    )
  }
  for (const [client, team] of [
    [a, 2],
    [b, 1],
    [c, 0],
  ]) {
    assert.equal(
      await client.locator('.entity:not([data-team="' + team + '"])').count(),
      0,
    )
    assert.equal(await client.locator('.deposit:visible').count(), 1)
  }
  const portraits = new Set()
  for (const client of [a, b, c]) {
    await client.waitForFunction(
      () => document.querySelector('#portrait').naturalWidth === 192,
    )
    portraits.add(await client.getAttribute('#portrait', 'src'))
  }
  assert.equal(portraits.size, 3)
  await shot(a, 'game')
  const hqB = await b.locator(target).boundingBox(),
    areaB = await b.locator('#terrain').boundingBox()
  const scaleB = (hqB.x + 1 - areaB.width / 2) / (152.42 * 0.16)
  await b.click('.order:nth-child(2)')
  await b.mouse.click(hqB.x + 1, hqB.y + 1 - scaleB * 7.76)
  await b.waitForSelector('.entity[data-kind=plant]')
  await b.mouse.click(hqB.x, hqB.y, { button: 'right' })
  await b.waitForFunction(() =>
    document
      .querySelector('.entity[data-kind=plant] .training')
      .textContent.includes('×1'),
  )
  await a.click('#sound')
  await a.waitForSelector('#sound[aria-pressed=true]')
  await a.waitForSelector('.float.delivery')
  await shot(a, 'delivery')
  await a.waitForSelector('.float.delivery', { state: 'detached' })
  await a.waitForTimeout(500)
  await shot(a, 'mining')
  assert.match(await a.innerText('#metal output'), /^\+[1-9]/)
  await b.waitForFunction(
    () => document.querySelector('#energy output').textContent === '+6/s',
  )
  await shot(b, 'refinery')
  await a.click('#sound')
  await a.waitForSelector('#sound[aria-pressed=false]')
  const [cx, cy] = await center('#terrain')
  const [mx, my] = await center('#minimap')
  const size = (await a.locator('#minimap').boundingBox()).width
  const base = own + '[data-kind=hq]'
  const [hx, hy] = await center(base)
  await a.mouse.move(cx, cy)
  await a.mouse.wheel(0, -195)
  await a.waitForFunction(
    ([selector, x]) =>
      document.querySelector(selector).getBoundingClientRect().x < x - 22,
    [base, hx],
  )
  const [zoomX] = await center(base)
  await a.mouse.down({ button: 'right' })
  await a.mouse.move(cx + 86, cy + 35, { steps: 5 })
  await a.mouse.up({ button: 'right' })
  await a.waitForFunction(
    ([selector, x]) =>
      document.querySelector(selector).getBoundingClientRect().x > x + 70,
    [base, zoomX],
  )
  await a.keyboard.press('Space')
  await a.waitForFunction(
    ([selector, x]) =>
      Math.abs(document.querySelector(selector).getBoundingClientRect().x - x) <
      3,
    [base, hx],
  )
  console.log('Vision séparée et panoramique vérifiés')
  const scale = (cx - hx) / (152.42 * 0.16)
  const buildX = hx + scale * 6,
    buildY = hy + scale * 17

  const worker = own + '[data-kind=worker][data-mode=idle]'
  const workerId = await a.locator(worker).first().getAttribute('data-id')
  const assigned = '.entity[data-id="' + workerId + '"]'
  await a.mouse.click(...(await center('[data-mine="2"]')), { button: 'right' })
  await a.waitForSelector(assigned + '[data-mode=mine]')
  await a.keyboard.press('s')
  await a.waitForSelector(assigned + '[data-mode=hold]')
  await a.click('.order:first-child')
  await a.mouse.move(...(await center('#terrain')))
  await shot(a, 'placement')
  await a.keyboard.press('Escape')
  const [x, y] = await center(scout)
  await a.mouse.move(x - 14, y - 14)
  await a.mouse.down()
  await a.mouse.move(x + 14, y + 14, { steps: 5 })
  await a.mouse.up()
  await a.waitForSelector(scout + '.chosen')
  assert.deepEqual(await visibleOrders(), ['patrol', 'stop'])
  await a.keyboard.press('1')
  assert.equal(await a.locator('.order.active').count(), 0)
  await a.click('.order[data-icon=patrol]')
  await a.waitForSelector(scout + '[data-mode=patrol]')
  await a.waitForSelector('.order.active[data-icon=patrol]')
  await shot(a, 'patrol')
  await a.keyboard.press('s')
  await a.waitForSelector(scout + '[data-mode=idle]')
  await a.keyboard.press('p')
  await a.waitForSelector(scout + '[data-mode=patrol]')
  console.log('Patrouille du QG via le HUD et le clavier vérifiée')

  await a.mouse.click(cx + 12, cy - 5, { button: 'right' })
  await a.waitForSelector(scout + '[data-mode=move]')
  await a.keyboard.press('s')
  await a.waitForSelector(scout + '[data-mode=idle]')
  await a.mouse.click(...(await center(assigned)))
  await a.click('.order:first-child')
  await a.mouse.click(buildX, buildY)
  await a.waitForSelector(factory + '[data-mode=site]')
  console.log('Sélection, déplacement libre, arrêt et chantier synchronisés')
  await a.reload()
  await a.waitForSelector('#hud:visible')
  assert.match(await a.innerText('#company'), /Octopus/i)
  await a.waitForSelector(factory + '[data-mode=idle]', { timeout: 32000 })
  await a.mouse.click(...(await center(factory)))
  await a.waitForFunction(() =>
    document.querySelector('#action').textContent.includes('Usine'),
  )
  await a.mouse.click(buildX + scale * 15, buildY, { button: 'right' })
  await a.waitForSelector('.flag:visible')
  assert.deepEqual(await visibleOrders(), ['scout', 'tank'])
  assert.equal(await a.innerText('.order:first-child .duration'), '4 s')
  await a.keyboard.press('1')
  assert.equal(await a.locator('.productionRow').count(), 0)
  await a.hover('.order[data-icon=tank]')
  await a.waitForSelector('#reason:visible')
  assert.match(await a.innerText('#reason'), /35 Vent/)
  await shot(a, 'shortage')
  await a.click('#chooseBuilder')
  assert.deepEqual(await visibleOrders(), ['factory', 'plant', 'tower'])
  await a.keyboard.press('Space')
  await a.waitForTimeout(100)
  await clickEntity(factory)
  await a.click('.order:first-child', { clickCount: 3 })
  await a.waitForFunction(
    () => document.querySelectorAll('#queueSlots li:not(.empty)').length === 3,
  )
  await a.waitForSelector(factory + ' .training:visible')
  assert.equal(await b.locator('.productionRow').count(), 0)
  await a.waitForFunction(() =>
    document.querySelector('#throughput').textContent.includes('15 unités/min'),
  )
  await a.waitForFunction(
    () => document.querySelector('#queueSlots img').naturalWidth === 192,
  )
  assert.equal(
    await a.getAttribute('.order:first-child img', 'src'),
    await a.getAttribute('#queueSlots img', 'src'),
  )
  await checkGoal(a)
  await shot(a, 'production')
  await a.mouse.click(...(await center(base)))
  await a.waitForFunction(() =>
    document.querySelector('#action').textContent.includes('QG'),
  )
  assert.deepEqual(await visibleOrders(), hqOrders)
  await a.click('.order[data-icon=worker]', { clickCount: 2 })
  await a.waitForFunction(
    () => document.querySelectorAll('.productionRow').length === 2,
  )
  await a.keyboard.press('F2')
  await a.waitForSelector('#queueDetail', { state: 'hidden' })
  assert.equal(await a.locator('.productionRow').count(), 2)
  const factoryId = await a.locator(factory).getAttribute('data-id')
  await a.click('.productionRow[data-id="' + factoryId + '"]')
  await a.waitForSelector('#queueDetail:visible')
  await shot(a, 'parallel')
  await a.setViewportSize({ width: 390, height: 844 })
  await checkGoal(a)
  await shot(a, 'queue-mobile')
  await a.setViewportSize({ width: 1360, height: 840 })
  await a.waitForFunction(
    (s) => document.querySelectorAll(s).length === 4,
    scout,
    { timeout: 21000 },
  )
  await a.waitForSelector('#production', { state: 'hidden' })
  await a.waitForSelector('#queueDetail', { state: 'hidden' })
  console.log('Production simultanée, suivi hors sélection et sorties vérifiés')
  const workers = own + '[data-kind=worker]'
  const available = workers + ':is([data-mode=idle],[data-mode=hold])'
  const idleCount = await a.locator(available).count()
  assert.ok(idleCount >= 2)
  assert.equal(await a.innerText('#idle b'), String(idleCount))
  await a.click('#idle')
  await a.locator(available + '.chosen').nth(idleCount - 1).waitFor()
  assert.equal(await a.locator('.entity.chosen').count(), idleCount)
  await a.keyboard.press('s')
  const stopped = workers + '[data-mode=hold]'
  await a.locator(stopped).nth(idleCount - 1).waitFor()
  await a.keyboard.press('Escape')
  await a.waitForSelector('.entity.chosen', { state: 'hidden' })
  await a.keyboard.press('o')
  await a.locator(stopped + '.chosen').nth(idleCount - 1).waitFor()
  assert.equal(await a.locator('.entity.chosen').count(), idleCount)
  assert.equal(await a.locator(workers + '[data-mode=mine]').count(), 2)
  console.log('Sélection collective au clic et avec O, mineurs préservés')
  if (process.env.SURGE_FINISH) {
    // Une escouade de quatre éclaireurs peut être repoussée par la défense du QG.
    await a.keyboard.press('Space')
    await a.waitForTimeout(500)
    await clickEntity(factory)
    await a.waitForSelector('.order[data-icon=scout]:visible')
    for (let i = 0; i < 5; i++) {
      await a.click('.order[data-icon=scout][aria-disabled=false]', {
        timeout: 30000,
      })
      await a.waitForTimeout(300)
    }
    await a.waitForFunction(
      (s) => document.querySelectorAll(s).length === 9,
      scout,
      { timeout: 32000 },
    )
  }
  await a.keyboard.press('F2')
  const tx = mx + (size * 152.42) / 512,
    ty = my + (size * 88) / 512
  await a.click('#sound')
  await a.mouse.move(mx, my)
  await a.mouse.down()
  await a.mouse.move(tx, ty, { steps: 5 })
  await a.mouse.up()
  await a.waitForFunction(
    ([selector, x]) =>
      document.querySelector(selector).getBoundingClientRect().x < x,
    [base, 0],
  )
  assert.equal(await a.locator(target).count(), 0)
  await cursor('attack', '#minimap')
  await a.mouse.click(tx, ty, { button: 'right' })
  await a.waitForSelector(target, { timeout: 42000 })
  await a.mouse.click(tx, ty, { button: 'right' })
  await b.waitForSelector(scout + '[data-mode=attack]', { timeout: 17000 })
  await b.waitForFunction(
    (s) => Number(document.querySelector(s).dataset.hp) < 950,
    target,
    { timeout: 23000 },
  )
  console.log(
    'Reconnexion, production et attaque du QG constatées chez l’adversaire',
  )
  await a.waitForSelector('.float.damage')
  await shot(a, 'raid')
  await a.setViewportSize({ width: 390, height: 844 })
  await shot(a, 'mobile')
  if (process.env.SURGE_FINISH) {
    await a.setViewportSize({ width: 1360, height: 840 })
    await a.keyboard.press('Space')
    await a.waitForTimeout(500)
    await clickEntity(factory)
    await a.click('.order[data-icon=scout]', { clickCount: 5 })
    await b.waitForSelector('#result:visible', { timeout: 85000 })
    assert.match(await b.innerText('#win'), /K.O./i)
    assert.ok(await c.isVisible('#hud'))
    await b.waitForSelector('#rankingSummary .mine')
    assert.equal(
      await b.innerText('#rankingSummary .mine td:nth-child(4)'),
      '1',
    )
    await shot(b, 'knockout')
    console.log('KO immédiat et défaite enregistrée avant la fin du match')
    await a.keyboard.press('F2')
    const north = my - (size * 176) / 512
    await a.mouse.click(mx, north, { button: 'right' })
    await a.waitForSelector('#result:visible', { timeout: 100000 })
    await a.waitForSelector('#rankingSummary .mine')
    assert.match(await a.innerText('#win'), /Victoire/i)
    assert.equal(
      await a.innerText('#rankingSummary .mine td:nth-child(3)'),
      '1',
    )
    await shot(a, 'victory-global')
    await a.click('#allRanks')
    await shot(a, 'global')
    await a.keyboard.press('Escape')
    console.log('Victoire et classement global vérifiés')
  }
  for (const p of [c, b, a]) {
    if (process.env.SURGE_FINISH) await p.click('#result .exit')
    else {
      await p.click('#hud .exit')
      await p.click('#leave')
    }
    await p.waitForSelector('#setup:visible')
  }
  await a.click('#openRanks')
  await a.waitForSelector('#rankingList .mine')
  assert.equal(await a.innerText('#rankingList .mine td:nth-child(4)'), '1')
  await shot(a, 'lobby-global')
  assert.equal(issues.length, 0)
} finally {
  await browser.close()
}
