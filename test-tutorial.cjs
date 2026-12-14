const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const puppeteer = require('puppeteer-core')

const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to a Chromium browser executable first.')
const artifact = pathToFileURL(resolve(__dirname, 'dist/index.html')).href

async function run(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({width:1024, height:640, deviceScaleFactor:1})
  // Advance the actual animation and physics together, in 50 ms frames.
  // The test uses keyboard events and the visible HUD throughout the lesson.
  await page.evaluateOnNewDocument(() => {
    let queue = [], now
    window.requestAnimationFrame = fn => queue.push(fn)
    window.advance = count => {
      if(count<0)now=performance.now()
      now ??= performance.now()
      for (let i = 0; i < count; i++) {
        const batch = queue
        queue = []
        now += 50
        for (const fn of batch) fn(now)
      }
    }
  })
  const advance = count => page.evaluate(n => window.advance(n), count)
  const tap = key => page.keyboard.press(key)
  const hold = async (key, frames) => {
    await page.keyboard.down(key)
    await advance(frames)
    await page.keyboard.up(key)
  }
  const visible = selector => page.$eval(selector, el => el.getClientRects().length > 0)
  const text = selector => page.$eval(selector, el => el.innerText.trim().replace(/\s+/g, ' ').toLowerCase())
  const boot = async () => {
    await advance(2)
    await advance(-1)
    await advance(2)
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(errors, [])
  }
  const lesson = async n => {
    assert.ok(await visible('#tutorial'), 'Expected the tutorial at step ' + n)
    assert.equal(await text('#lessonStep'), n + ' / 3')
    assert.ok(await visible('#cupExit'))
    assert.equal(await visible('#clock'), false)
    assert.equal(await visible('#result'), false)
  }
  const season = async () => {
    assert.equal(await visible('#tutorial'), false)
    assert.equal(await visible('#welcome'), false)
    assert.equal(await visible('#cupExit'), false)
    assert.ok(await visible('#clock'))
    assert.equal(await text('#league'), 'survival / 1 of 4 / pro')
    assert.equal(await text('#chance'), 'chance 01 / 05')
    assert.equal(await text('#type'), 'free kick')
    assert.equal(await text('#home'), '0')
    assert.equal(await text('#away'), '1')
  }
  const checkStats = async () => {
    await tap('Escape')
    assert.ok(await visible('#panel'))
    const stats = await text('#panel')
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('final-third.cup.v3')).cups), 0)
    for (const stat of ['goals', 'assists', 'escapes']) {
      assert.match(stats, new RegExp('\\b0 ' + stat + '\\b'), stats)
    }
    await tap('Escape')
  }

  await page.goto(artifact)
  await boot()
  assert.ok(await visible('#welcome'))
  assert.equal(await visible('#tutorial'), false)
  await advance(12)
  await tap('t')
  await lesson(1)
  await hold('ArrowLeft', 34)
  await lesson(2)
  await page.reload()
  await boot()
  await season()
  console.log('PASS — first visit offers a choice and reloading an unfinished lesson returns to the season')

  await tap('t')
  await lesson(1)
  await tap('ArrowLeft')
  await tap('Space')
  assert.equal(await visible('#flightCurl'), false, 'Space shot before the aim was set')
  await advance(250) // 12.5 seconds exceeds even the longest normal free-kick clock.
  await lesson(1)
  await hold('ArrowLeft', 33)
  await lesson(2)
  await hold('Space', 2)
  await lesson(2)
  assert.equal(await visible('#flightCurl'), false)
  await page.keyboard.down('Space')
  await advance(30)
  await lesson(2)
  assert.ok(await visible('#powerLabel'))
  assert.equal(await text('#powerLabel'), 'release now')
  await page.keyboard.up('Space')
  await lesson(3)
  assert.ok(await visible('#flightCurl'))
  const spinMeter = () => page.evaluate(() => [
    document.querySelector('#flightCurlTime').style.transform,
    document.querySelector('#flightCurlFill').style.width
  ])
  const waiting = await spinMeter()
  await advance(42) // Longer than the usual window for applying curl.
  await lesson(3)
  assert.deepEqual(await spinMeter(), waiting, 'The curl window ran down before input')
  await tap('ArrowRight') // A short press should not freeze the guided run-up.
  await page.evaluate(() => {
    for (let i = 0; i < 150; i++) {
      if (document.querySelector('#result').getClientRects().length) return
      window.advance(1)
    }
    throw new Error('Tutorial did not finish. ' + document.body.innerText)
  })
  assert.equal(await text('#outcome'), 'goal!')
  await tap('Space')
  await season()
  await checkStats()
  console.log('PASS — aim without a deadline, retry an early release, then curl and score')

  await page.reload()
  await boot()
  await season()
  await checkStats()
  console.log('PASS — lesson completion survives reload and leaves the season and career untouched')

  // Overlap both key transitions as players commonly do at full speed.
  await tap('t')
  await page.keyboard.down('ArrowLeft')
  await advance(21)
  await page.keyboard.down('Space')
  await advance(13)
  await page.keyboard.up('ArrowLeft')
  await lesson(2)
  assert.ok(parseInt(await text('#powerNum'))>0)
  await advance(24)
  await page.keyboard.down('ArrowRight')
  await page.keyboard.up('Space')
  await page.keyboard.up('ArrowRight')
  await advance(80)
  assert.ok(await visible('#result'))
  assert.equal(await text('#outcome'),'goal!')
  await tap('p')
  await season()
  console.log('PASS — overlapping aim, charge and curl keys still completes the guided shot')

  await tap('t')
  await tap('t')
  await season()
  await tap('t')
  await page.click('#lessonSkip')
  await season()
  await tap('Escape')
  await tap('t')
  await lesson(1)
  await tap('Escape')
  assert.ok(await visible('#panel'))
  await tap('Escape')
  await season()
  await tap('t')
  await tap('h')
  assert.ok(await visible('#panel'))
  await tap('p')
  await season()
  console.log('PASS — T toggles, Exit works, and returning to the menu preserves pause')

  // Start each clock first so accidentally reloading the chance is detectable.
  for (const practice of [false, true]) {
    if (practice) await tap('3')
    const initialTime = Number(await text('#seconds'))
    await hold('ArrowLeft', 10)
    const remaining = Number(await text('#seconds'))
    assert.ok(remaining < initialTime && remaining > 0)
    await tap('t')
    await lesson(1)
    await advance(30)
    await tap('Escape')
    assert.ok(await visible('#clock'))
    assert.equal(await visible('#tutorial'), false)
    if (practice) {
      assert.equal(await text('#league'), 'training ground / pro')
      assert.equal(await text('#chance'), 'practice / 03')
      assert.equal(await text('#type'), 'penalty')
    } else await season()
    assert.equal(Number(await text('#seconds')), remaining)
    await advance(5)
    assert.ok(Number(await text('#seconds')) < remaining, 'Clock failed to resume')
  }
  console.log('PASS — T and Escape preserve both season and practice clocks')
  await tap('t')
  await hold('ArrowLeft', 33)
  await page.keyboard.down('Space')
  await advance(9)
  await tap('p')
  await page.keyboard.up('Space')
  await season()
  assert.equal(await text('#powerNum'), '0%')
  await tap('t')
  await tap('3')
  assert.equal(await visible('#tutorial'), false)
  assert.equal(await text('#type'),'penalty')
  await page.click('#cupExit')
  await season()
  await tap('6')
  await tap('Escape')
  await tap('Enter')
  await season()
  await tap('t')
  await hold('ArrowLeft', 33)
  await hold('Space', 30)
  await lesson(3)
  await tap('p')
  await season()
  await checkStats()
  console.log('PASS — direct season exits work from practice, the charge, and the waiting curl')

  // A guest whose browser rejects all storage can escape by refreshing too.
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage blocked')}})
  })
  await page.goto(artifact+'?guest')
  await boot()
  assert.ok(await visible('#welcome'))
  await page.click('#learnKick')
  await lesson(1)
  await page.reload()
  await boot()
  await season()
  assert.deepEqual(errors, [])
  console.log('PASS — blocked storage does not trap a guest in the tutorial')
}

;(async () => {
  const browser = await puppeteer.launch({executablePath, headless:true, args:[
    '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
    '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--mute-audio'
  ]})
  try { await run(await browser.newPage()) }
  finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
