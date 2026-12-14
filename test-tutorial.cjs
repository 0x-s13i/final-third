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
    await advance(4)
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(errors, [])
  }
  const lesson = async n => {
    assert.ok(await visible('#tutorial'), 'Expected the tutorial at step ' + n)
    assert.equal(await text('#lessonStep'), n + ' / 3')
    assert.equal(await visible('#clock'), false)
    assert.equal(await visible('#result'), false)
  }
  const cup = async () => {
    assert.equal(await visible('#tutorial'), false)
    assert.ok(await visible('#clock'))
    assert.equal(await text('#league'), 'cup / quarter-final / pro')
    assert.equal(await text('#chance'), 'chance 01 / 05')
    assert.equal(await text('#type'), 'free kick')
    assert.equal(await text('#home'), '0')
    assert.equal(await text('#away'), '1')
  }
  const checkStats = async () => {
    await tap('Escape')
    assert.ok(await visible('#panel'))
    const stats = await text('#panel')
    for (const stat of ['goals', 'assists', 'cups']) {
      assert.match(stats, new RegExp('\\b0 ' + stat + '\\b'), stats)
    }
    await tap('Escape')
  }

  await page.goto(artifact)
  await boot()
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
  await hold('ArrowRight', 12)
  await page.evaluate(() => {
    for (let i = 0; i < 150; i++) {
      if (document.querySelector('#result').getClientRects().length) return
      window.advance(1)
    }
    throw new Error('Tutorial did not finish. ' + document.body.innerText)
  })
  assert.equal(await text('#outcome'), 'goal!')
  await tap('Space')
  await cup()
  await checkStats()
  console.log('PASS — aim without a deadline, retry an early release, then curl and score')

  await page.reload()
  await boot()
  await cup()
  await checkStats()
  console.log('PASS — lesson completion survives reload and leaves the cup and career untouched')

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
    } else await cup()
    assert.equal(Number(await text('#seconds')), remaining)
    await advance(5)
    assert.ok(Number(await text('#seconds')) < remaining, 'Clock failed to resume')
  }
  assert.deepEqual(errors, [])
  console.log('PASS — T and Escape preserve both cup and practice clocks')
}

;(async () => {
  const browser = await puppeteer.launch({executablePath, headless:true, args:[
    '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
    '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--mute-audio'
  ]})
  try { await run(await browser.newPage()) }
  finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
