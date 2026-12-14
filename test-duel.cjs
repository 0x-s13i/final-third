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
  // Step the real match in 50 ms frames. Only visible HUD cues drive the inputs.
  await page.evaluateOnNewDocument(() => {
    let queue = [], time
    window.requestAnimationFrame = fn => queue.push(fn)
    window.advance = count => {
      time ??= performance.now()
      for (let i = 0; i < count; i++) {
        const batch = queue
        queue = []
        time += 50
        for (const fn of batch) fn(time)
      }
      if (count === 0) time = performance.now() // Resync after shader compilation.
    }
  })
  const advance = count => page.evaluate(n => window.advance(n), count)
  const tap = key => page.keyboard.press(key)
  const visible = selector => page.evaluate(sel => !!document.querySelector(sel)?.getClientRects().length, selector)
  const text = selector => page.$eval(selector, node => node.innerText.trim().replace(/\s+/g, ' ').toLowerCase())
  const waitFor = (selector, expected) => page.evaluate(([sel, value]) => {
    for (let i = 0; i < 160; i++) {
      const node = Array.from(document.querySelectorAll(sel)).find(el => el.getClientRects().length)
      if (node && (!value || node.innerText.trim().toLowerCase() === value)) return
      window.advance(1)
    }
    throw new Error('Did not reach ' + sel + ' ' + (value || '') + ' / ' + document.body.innerText)
  }, [selector, expected])
  const boot = async () => {
    await advance(2)
    await advance(0)
    await advance(2)
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(errors, [])
  }
  const charge = async frames => {
    await page.keyboard.down('Space')
    await advance(frames)
    assert.equal(await text('#powerLabel'), 'release now')
    await page.keyboard.up('Space')
  }
  const markedCorner = async kind => {
    await tap('6')
    assert.equal(await text('#league'), 'training ground / pro')
    assert.equal(await text('#type'), 'corner')
    if (kind === 'volley') await tap('ArrowDown')
    await charge(kind === 'volley' ? 16 : 17)
    await waitFor('#duel')
    assert.equal(await text('#duelStatus'), '1 / 2')
    assert.equal(await text('#duelKind'), kind)
    assert.equal(await text('#duelTitle'), 'hold your ground')
    assert.equal(await visible('#meter'), false)
  }
  const win = async kind => {
    await markedCorner(kind)
    await waitFor('#duelTrack.good')
    if (kind === 'header') {
      await tap('Escape')
      assert.ok(await visible('#panel'))
      await advance(100)
      await tap('Escape')
      assert.ok(await visible('#duel'))
      assert.equal(await text('#duelStatus'), '1 / 2')
      assert.ok(await visible('#duelTrack.good'), 'The timing window advanced while paused')
    }
    await page.keyboard.down('Space')
    await waitFor('#duelStatus', '2 / 2')
    assert.equal(await text('#duelTitle'), 'break free')
    await waitFor('#duelTrack.good')
    // Puppeteer marks a second keydown on an already held key as auto-repeat.
    await page.keyboard.down('Space')
    await advance(1)
    assert.equal(await text('#duelStatus'), '2 / 2')
    assert.notEqual(await text('#duelTitle'), 'you’re free!')
    await page.keyboard.up('Space')
    assert.ok(await visible('#duelTrack.good'))
    await tap('Enter')
    await waitFor('#duelTitle', 'you’re free!')
    await advance(10)
    assert.ok(await visible('#duel'))
    await waitFor('#meter')
    assert.equal(await visible('#duel'), false)
    assert.equal(await text('#type'), kind)
    assert.equal(await text('#powerNum'), '0%')
    assert.ok(await visible('#clock'))
    for (let i = 0; i < 18; i++) await tap('ArrowLeft')
    await charge(kind === 'header' ? 11 : 13)
    await waitFor('#result')
    assert.equal(await text('#outcome'), 'goal!')
    assert.equal(await text('#home'), '1')
    console.log('PASS — two timed inputs free the runner for a ' + kind)
  }
  const lose = async (kind, early) => {
    await markedCorner(kind)
    if (early) {
      assert.equal(await visible('#duelTrack.good'), false)
      await tap('Space')
    }
    await waitFor('#duelTitle', 'marked out')
    assert.equal(await text('#duelFeedback'), early ? 'too early' : 'too late')
    await waitFor('#result')
    assert.equal(await visible('#duel'), false)
    assert.equal(await text('#outcome'), kind === 'header' ? 'headed clear' : 'intercepted')
    assert.equal(await text('#home'), '0')
    console.log('PASS — ' + (early ? 'early input' : 'timeout') + ' loses the ' + kind + ' duel')
  }

  await page.goto(artifact)
  await boot()
  if (await visible('#tutorial')) await tap('Escape')
  await win('header')
  await win('volley')
  await lose('header', true)
  await lose('volley', false)

  // The far runner is open on a lofted corner. The driven version is cut
  // out by the near defender before the selected runner can contest it.
  await tap('6')
  await tap('ArrowLeft')
  await charge(19)
  await waitFor('#meter, #duel, #result')
  assert.ok(await visible('#meter'))
  assert.equal(await text('#type'), 'header')
  await tap('6')
  await tap('ArrowLeft')
  await tap('ArrowDown')
  await charge(19)
  await waitFor('#meter, #duel, #result')
  assert.ok(await visible('#result'))
  assert.equal(await text('#outcome'), 'headed clear')
  console.log('PASS — open runs and earlier clearances bypass the duel')

  await markedCorner('header')
  await page.reload()
  await boot()
  assert.equal(await visible('#duel'), false)
  assert.equal(await visible('#tutorial'), false)
  assert.equal(await text('#league'), 'cup / quarter-final / pro')
  assert.equal(await text('#chance'), 'chance 01 / 05')
  assert.equal(await text('#home'), '0')
  assert.deepEqual(errors, [])
  console.log('PASS — pause preserves the duel, auto-repeat cannot win, reload restores the untouched cup')
}

;(async () => {
  const browser = await puppeteer.launch({executablePath, headless:true, args:[
    '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []),
    '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--mute-audio'
  ]})
  try { await run(await browser.newPage()) }
  finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
