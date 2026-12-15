const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const puppeteer = require('puppeteer-core')
const followBuild = require('./test-buildup.cjs')

const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to a Chromium browser executable first.')
const artifact = pathToFileURL(resolve(__dirname, 'dist/index.html')).href
const phone = (width, height) => ({
  width, height, deviceScaleFactor: 2, hasTouch: true, isMobile: true, isLandscape: width > height
})

async function run(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport(phone(390, 844))
  // Only the frame clock is controlled. Preserve compositor frames for
  // viewport changes and use Chromium's own touch dispatch and hit testing.
  await page.evaluateOnNewDocument(() => {
    const nativeFrame = requestAnimationFrame.bind(window)
    window.paint = () => new Promise(done => nativeFrame(() => nativeFrame(done)))
    let queue = [], now
    window.requestAnimationFrame = fn => queue.push(fn)
    window.advance = count => {
      if (count === 0) now = performance.now()
      now ??= performance.now()
      for (let i = 0; i < count; i++) {
        const current = queue
        queue = []
        now += 50
        for (const fn of current) fn(now)
      }
    }
  })
  const advance = n => page.evaluate(n => window.advance(n), n)
  const visible = selector => page.evaluate(sel => !!document.querySelector(sel)?.getClientRects().length, selector)
  const text = selector => page.$eval(selector, el => el.textContent.trim().replace(/\s+/g, ' ').toLowerCase())
  const waitFor = selector => page.evaluate(sel => {
    for (let i = 0; i < 160; i++) {
      if (document.querySelector(sel)?.getClientRects().length) return
      window.advance(1)
    }
    throw new Error('Unreached ' + sel + ' / ' + document.body.innerText)
  }, selector)
  const rotate = async (w, h) => {
    await page.setViewport(phone(w, h))
    await page.evaluate(() => window.paint())
    await advance(2)
    assert.equal(await visible('#rotate'), w < h, 'Unexpected rotation prompt at ' + w + '×' + h)
    assert.deepEqual(errors, [])
  }
  // Touch the actual centre of each visible control. No programmatic
  // clicks, scrolling to targets, synthetic DOM events or keyboard fallback.
  const target = async selector => {
    const point = await page.$eval(selector, el => {
      const b = el.getBoundingClientRect()
      const x = Math.round(b.left + b.width / 2), y = Math.round(b.top + b.height / 2)
      const size = Math.min(b.width, b.height)
      const offsets = el.id === 'stick' ? [[0,0],[-1,0],[1,0],[0,-1],[0,1]] : [[0,0]]
      for (const [dx, dy] of offsets) {
        const top = document.elementFromPoint(x + dx * size * .35, y + dy * size * .35)
        if (!el.contains(top)) return {x, y, dx, dy, cover: top?.id}
      }
      return {x, y, size, hit: true}
    })
    assert.ok(point.hit, selector + ' not reachable at ' + JSON.stringify(point))
    return point
  }
  const start = async selector => {
    const {x, y} = await target(selector)
    return page.touchscreen.touchStart(x, y)
  }
  const tap = async selector => (await start(selector)).end()
  const joystick = async () => {
    const {x, y, size} = await target('#stick')
    const finger = await page.touchscreen.touchStart(x, y)
    return {
      move: (dx, dy = 0) => finger.move(x + dx * size * .35, y + dy * size * .35),
      end: () => finger.end()
    }
  }
  const hold = async frames => {
    const finger = await start('#action')
    await advance(frames)
    assert.ok(await visible('#meter.good'), await text('#powerNum'))
    await finger.end()
  }
  const menu = code => tap('#panel [data-code="' + code + '"]')
  const save = () => page.evaluate(() => JSON.parse(localStorage.getItem('final-third.cup.v3')))

  const boot = async () => {
    await advance(2)
    await advance(0)
    await advance(2)
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(errors, [])
  }

  await page.goto(artifact)
  await boot()
  assert.ok(await visible('#rotate'))
  await rotate(844, 390)
  await target('#kickOff')
  await tap('#learnKick')
  const lesson = await joystick()
  await lesson.move(-1)
  await advance(34)
  await lesson.end()
  assert.equal(await text('#lessonStep'), '2 / 3')
  await hold(27)
  assert.equal(await text('#lessonStep'), '3 / 3')
  const bend = await joystick()
  await bend.move(1)
  await bend.end()
  await waitFor('#result')
  assert.equal(await text('#outcome'), 'goal!')
  await tap('#action')
  assert.equal(await visible('#tutorial'), false)
  assert.equal(await text('#home'), '0')
  assert.equal((await save()).shots, 0)
  console.log('PASS — portrait prompt, rotation, touch tutorial and return to the untouched season')

  await tap('#soundSwitch')
  assert.equal(await page.$eval('#soundSwitch', el => el.getAttribute('aria-pressed')), 'false')
  await tap('#cameraTouch')
  assert.match(await text('#toast'), /broadcast camera/)
  await tap('#cameraTouch')
  await tap('#survival')
  assert.ok(await visible('#panel .ourRow'))
  await tap('#panel .bar button:first-child')
  assert.equal(await visible('#panel'), false)
  await tap('#pauseTouch')
  await menu('KeyX')
  assert.match(await text('#panel'), /elite/)
  await menu('KeyX')
  await menu('KeyX')
  await menu('Escape')
  assert.match(await text('#league'), /pro/)
  console.log('PASS — sound, table, pause, difficulty and resume respond to touch')

  // Aim and charge with independent CDP touch handles. Leave the first
  // finger down as the second lifts. Old aim must not silently add spin.
  assert.equal(await text('#actLabel'), 'shoot')
  const stick = await joystick()
  await stick.move(-1)
  await advance(9)
  await hold(17)
  await advance(1)
  assert.ok(await visible('#flightCurl'))
  const spin = () => page.$eval('#flightCurlFill', el => parseFloat(el.style.width))
  assert.equal(await spin(), 0)
  await stick.move(0)
  await stick.move(1)
  await advance(12)
  assert.ok(await spin() >= 49)
  await stick.end()
  await waitFor('#result')
  assert.equal(await text('#outcome'), 'goal!')
  assert.equal(await text('#home'), '1')
  assert.equal(await text('#actLabel'), 'next')
  await tap('#replayTouch')
  await waitFor('#result')
  assert.equal((await save()).shots, 1)
  await tap('#action')
  assert.equal(await text('#chance'), 'chance 02 / 05')
  assert.equal((await save()).season.home, 1)
  console.log('PASS — two independent thumbs, deliberate curl, goal, replay and next chance')

  await tap('#pauseTouch')
  await menu('Digit3')
  assert.equal(await text('#type'), 'penalty')
  await target('#stick')
  const charging = await start('#action')
  await advance(8)
  const power = await text('#powerNum')
  assert.ok(parseInt(power) > 0)
  await rotate(375, 667)
  await charging.end()
  await advance(140)
  await rotate(667, 375)
  await menu('Escape')
  assert.equal(await text('#powerNum'), power)
  assert.equal((await save()).shots, 1)
  await hold(9)
  await waitFor('#result')
  assert.equal((await save()).shots, 2)
  await tap('#retryTouch')
  assert.equal(await text('#powerNum'), '0%')
  await tap('#cupExit')
  assert.equal(await text('#home'), '1')
  assert.equal(await text('#chance'), 'chance 02 / 05')
  console.log('PASS — rotating parks a charge without shooting, then practice retry and exit preserve the match')

  await tap('#pauseTouch')
  await menu('Digit6')
  assert.equal(await text('#type'), 'corner')
  const delivery = await joystick()
  await delivery.move(0, 1)
  await delivery.end()
  assert.match(await text('#delivery'), /volley/)
  assert.equal(await text('#actLabel'), 'cross')
  await hold(16)
  await waitFor('#duelTrack.good')
  assert.equal(await text('#actLabel'), 'tap')
  await tap('#action')
  await advance(1)
  assert.equal(await text('#duelStatus'), '2 / 2')
  await waitFor('#duelTrack.good')
  await tap('#action')
  await waitFor('#meter')
  assert.equal(await text('#type'), 'volley')
  assert.equal(await text('#actLabel'), 'volley')
  await hold(13)
  await waitFor('#result')
  await tap('#cupExit')
  assert.equal(await text('#home'), '1')
  assert.equal(await text('#chance'), 'chance 02 / 05')
  assert.deepEqual(errors, [])
  console.log('PASS — stick delivery, corner duel rhythm, volley and return to season on a small phone')

  // Keep the first finger held into the second window. A second physical
  // tap is needed, and neither tap should start charging the breakaway.
  await tap('#pauseTouch')
  await menu('Digit8')
  await waitFor('#buildRoutes button.selected.closed[data-kind="dribble"]')
  assert.equal(await text('#actLabel'), 'skill')
  await tap('#action')
  await waitFor('#duelTrack.good')
  assert.equal(await text('#duelName'), '1v1')
  assert.equal(await text('#actLabel'), 'tap')
  assert.equal(await text('#duelStatus'), '1 / 2')
  assert.equal(await visible('#buildPanel'), false)
  const firstBeat = await start('#action')
  await waitFor('#duelTrack.good')
  assert.equal(await text('#duelStatus'), '2 / 2')
  assert.equal(await text('#duelTitle'), 'push past')
  await firstBeat.end()
  await tap('#action')
  await waitFor('#meter')
  assert.equal(await text('#type'), 'breakaway')
  assert.equal(await text('#powerNum'), '0%')
  await tap('#cutR')
  await hold(15)
  await waitFor('#result')
  await tap('#cupExit')
  assert.equal(await text('#chance'), 'chance 02 / 05')
  assert.equal(await text('#home'), '1')
  console.log('PASS — touch skill needs two independent taps and leads to a playable breakaway')

  // Carry along the same touchline, deliberately hit a slightly short
  // cross, then fight for a header using only the two thumb controls.
  await tap('#pauseTouch')
  await menu('Digit7')
  for(let phase=1;phase<=3;phase++){
    const lane='#buildPanel[data-phase="'+phase+'"][data-state="choose"] #buildRoutes button:last-child.open'
    await waitFor(lane)
    await tap(lane)
    await tap('#action')
  }
  await waitFor('#targetPanel')
  const loft=await joystick()
  await loft.move(0,-1)
  await loft.end()
  assert.match(await text('#delivery'), /near post.*header/)
  const short=await start('#action')
  await advance(9)
  assert.equal(await visible('#meter.good'),false)
  await short.end()
  for(const beat of [1,2]){
    await waitFor('#duelTrack.good')
    assert.equal(await text('#duelName'),'cross duel')
    assert.equal(await text('#duelStatus'), beat+' / 2')
    await tap('#action')
  }
  await waitFor('#meter')
  assert.equal(await text('#actLabel'),'head')
  await hold(11)
  await waitFor('#result')
  await tap('#cupExit')
  assert.equal(await text('#chance'), 'chance 02 / 05')
  console.log('PASS — dribble down the line, recover a short manual cross and head it on touch')

  await tap('#pauseTouch')
  await menu('Digit7')
  await target('#stick')
  await target('#action')
  assert.ok(await visible('#buildPanel'))
  const heldStick = await joystick()
  await heldStick.move(1, -.66)
  const selectedLane = () => page.$eval('#buildRoutes button.selected', el => el.firstElementChild.textContent)
  assert.equal(await selectedLane(), '→')
  await waitFor('#buildRoutes button.selected.open')
  await tap('#action')
  await waitFor('#buildPanel[data-phase="2"][data-state="choose"]')
  assert.equal(await selectedLane(), '→')
  await heldStick.move(.32, -1)
  assert.equal(await selectedLane(), '↑')
  await heldStick.end()
  await tap('#cupExit')
  assert.equal(await text('#chance'), 'chance 02 / 05')

  // Accept weak efforts for a 1–1 finish and exercise every chance type.
  for (const chance of ['cutback', 'penalty', 'cross', 'breakaway']) {
    if (chance === 'cross' || chance === 'breakaway') {
      await followBuild(page, waitFor, chance, {
        select: async (slot, route) => {
          if (chance === 'cross') return tap(route)
          const stick = await joystick()
          // Move away from the default centre before choosing the run.
          await stick.move(slot === 0 ? 1 : -1)
          await stick.move(slot - 1, slot === 1 ? -1 : 0)
          await stick.end()
        },
        commit: () => tap('#action')
      })
    }
    await waitFor('#meter')
    assert.equal(await text('#type'), chance)
    if (chance === 'breakaway') {
      await tap('#cutL')
      await tap('#cutR')
    }
    const finger = await start('#action')
    await advance(1)
    await finger.end()
    await waitFor('#result')
    assert.notEqual(await text('#outcome'), 'goal!')
    await tap('#action')
  }
  // Simulate a landscape phone with the browser toolbars expanded.
  await rotate(844, 265)
  assert.equal(await text('#panel h1'), 'full time')
  assert.equal(await text('.ourRow td:last-child'), '31')
  await tap('#panel .bar button:first-child')
  assert.equal(await text('#opp'), 'wol')
  await tap('#pauseTouch')
  await menu('KeyK')
  assert.equal(await text('#team'), 'riv')
  await tap('#pauseTouch')
  await menu('KeyK')
  assert.equal(await text('#opp'), 'wol')
  await page.reload()
  await boot()
  assert.equal(await text('#opp'), 'wol')
  assert.equal(await text('#points'), '31 / 37 pts')
  assert.equal(await page.$eval('#soundSwitch', el => el.getAttribute('aria-pressed')), 'false')
  await target('#stick')
  await target('#action')
  console.log('PASS — full match, touch and stick build-ups, breakaway cuts, report, Cup switch and saved season on landscape reload')

  // The expanded practice menu must keep the last row within thumb reach
  // with browser toolbars taking up a large part of the screen.
  const season = (await save()).season
  for (const [key, name, action] of [
    ['Digit9', 'cutback', 'shoot'],
    ['Digit0', 'one-two', 'shoot'],
    ['KeyL', 'lofted pass', 'volley']
  ]) {
    await tap('#pauseTouch')
    await menu(key)
    await waitFor('#meter')
    assert.equal(await text('#type'), name)
    assert.equal(await text('#actLabel'), action)
    await hold(13)
    await waitFor('#result')
    await tap('#cupExit')
    assert.deepEqual((await save()).season, season)
  }
  assert.deepEqual(errors, [])
  console.log('PASS — cutback, one-two and lofted pass from the touch menu on a short landscape screen')
}

;(async () => {
  const browser = await puppeteer.launch({executablePath, headless: true, args: [
    '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
    '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--mute-audio'
  ]})
  try { await run(await browser.newPage()) }
  finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
