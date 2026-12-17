import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
})
const issues = []
const url = process.env.SURGE_URL || 'http://127.0.0.1:5173/'
const page = async (target = url) => {
  const p = await browser.newPage({ viewport: { width: 1360, height: 840 } })
  p.setDefaultTimeout(11000)
  p.on('pageerror', (e) => {
    issues.push(e)
    console.error(e)
  })
  p.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text().slice(0, 320))
  })
  await p.goto(target)
  if(target===url)await p.click('a[href="?strategy"]')
  await p.waitForSelector('#connection.ok')
  return p
}
const shot = async (p, id) => {
  if (process.env.SURGE_SCREENSHOTS)
    await p.screenshot({ path: '/private/tmp/surge-' + id + '.png' })
}
try {
  const a = await page()
  await shot(a, 'home')
  for (const [seat, kit] of [
    [0, 'Bastion'],
    [1, 'Bélier'],
    [2, 'Mistral'],
  ]) {
    await a.click('#choices .c' + seat)
    assert.ok((await a.textContent('#loadout')).includes(kit))
  }
  await a.click('#learn')
  await a.waitForSelector('#guide:visible')
  assert.match(await a.innerText('#guideCount'), /1 \/ 7/)
  const hover = async (selector, pattern) => {
    const rect = await a.locator(selector).first().boundingBox()
    assert.ok(rect)
    await a.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
    await a.waitForSelector('.contact:visible')
    assert.match(await a.innerText('.contact'), pattern)
  }
  await hover('.entity[data-kind=hq]', /QG · OCTOPUS/i)
  await shot(a, 'guide')
  await hover('.entity.enemy', /Ennemi/i)
  await hover('.deposit:not([hidden])', /Filon de métal/i)
  await a.click('#guideNext')
  await a.click('#guideNext')
  await a.waitForSelector('.contact', { state: 'hidden' })
  await a.setViewportSize({ width: 390, height: 844 })
  await shot(a, 'guide-phone')
  await a.setViewportSize({ width: 1360, height: 840 })
  await a.keyboard.press('Escape')
  await a.waitForSelector('#guide', { state: 'hidden' })
  await a.click('#help')
  assert.match(await a.innerText('#guideText'), /Planeur/)
  for (let i = 0; i < 4; i++) await a.click('#guideNext')
  await a.keyboard.press('F2')
  const trainingTarget = await a.locator('.entity.enemy').boundingBox()
  await a.mouse.click(trainingTarget.x + 1, trainingTarget.y + 1, {
    button: 'right',
  })
  await a.waitForSelector('.entity[data-kind=scout][data-mode=attack]')
  await a.click('#guideNext')
  await a.waitForSelector('#guide', { state: 'hidden' })
  await a.click('#hud .exit')
  await a.waitForSelector('#setup:visible')
  console.log('Tutoriel, survol et attaque en solo vérifiés')
  await a.click('#learn')
  await a.click('#guideClose')
  const drone = await a.locator('.entity.chosen').boundingBox()
  await a.mouse.dblclick(drone.x + 1, drone.y + 1)
  await a.waitForFunction(
    () => document.querySelectorAll('.entity.chosen').length === 3,
  )
  const baseSolo = await a.locator('.entity[data-kind=hq]').boundingBox()
  const areaSolo = await a.locator('#terrain').boundingBox()
  const zoomSolo = (areaSolo.width / 2 - baseSolo.x - 1) / (152.42 * 0.16)
  await a.click('.order[data-icon=plant]')
  for (const [x, y] of [
    [0, 22],
    [20, 22],
    [40, 22],
    [40, 0],
  ]) {
    await a.mouse.click(
      baseSolo.x + 1 + zoomSolo * x,
      baseSolo.y + 1 + (zoomSolo * (2 * y + 18)) / Math.sqrt(13),
    )
    await a.waitForSelector('.order.active[data-icon=plant]')
  }
  const plants = '.entity[data-kind=plant]'
  assert.equal(await a.locator(plants).count(), 4)
  assert.equal(await a.locator('.entity[data-mode=build]').count(), 3)
  await a.mouse.click(baseSolo.x, baseSolo.y, { button: 'right' })
  assert.equal(await a.locator('.order.active').count(), 0)
  await a.waitForFunction(() =>
    Array.from(document.querySelectorAll('.training')).some((el) =>
      el.textContent.includes('×3'),
    ),
  )
  await a.mouse.move(900, 510)
  await a.waitForTimeout(300)
  await shot(a, 'builders')
  await a.waitForFunction(
    () =>
      document.querySelectorAll('.entity[data-kind=plant][data-mode=idle]')
        .length === 4,
    undefined,
    { timeout: 22000 },
  )
  await a.click('#hud .exit')
  await a.waitForSelector('#setup:visible')
  console.log(
    'Pose en série, sortie au clic droit et construction à trois vérifiées',
  )
  await a.click('#create')
  await a.waitForSelector('#room:visible')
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
  await a.click('#start')
  for (const p of [a, b, c]) await p.waitForSelector('#hud:visible')
  await a.click('#help')
  assert.match(await a.innerText('#guideCount'), /1 \/ 7/)
  await a.click('#guideClose')
  const center = async (selector) => {
    const box = await a.locator(selector).first().boundingBox()
    assert.ok(box, selector)
    return [box.x + box.width / 2, box.y + box.height / 2]
  }
  const visibleOrders = () =>
    a
      .locator('#orders .order:visible')
      .evaluateAll((buttons) => buttons.map((button) => button.dataset.icon))
  assert.deepEqual(await visibleOrders(), [
    'factory',
    'plant',
    'tower',
    'assault',
    'stop',
  ])
  await a.keyboard.press('Escape')
  assert.deepEqual(await visibleOrders(), [])
  await a.mouse.click(
    ...(await center('.entity[data-kind=worker][data-mode=idle]')),
  )
  assert.deepEqual(await visibleOrders(), [
    'factory',
    'plant',
    'tower',
    'assault',
    'stop',
  ])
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
  assert.deepEqual(await visibleOrders(), ['assault', 'stop', 'patrol'])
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
  await shot(a, 'production')
  await a.mouse.click(...(await center(base)))
  await a.waitForFunction(() =>
    document.querySelector('#action').textContent.includes('QG'),
  )
  assert.deepEqual(await visibleOrders(), ['worker'])
  await a.click('.order:first-child', { clickCount: 2 })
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
  await a.mouse.click(tx, ty, { button: 'right' })
  await a.waitForSelector(target, { timeout: 42000 })
  await a.mouse.click(...(await center(target)), { button: 'right' })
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
  for (const p of [c, b, a]) {
    p.on('dialog', (d) => d.accept())
    await p.click('#hud .exit')
    await p.waitForSelector('#setup:visible')
  }
  assert.equal(issues.length, 0)
} finally {
  await browser.close()
}
