const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const puppeteer = require('puppeteer-core')

const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to a Chromium browser executable first.')
const artifact = resolve(__dirname, 'dist/index.html')

// Tournament tests run the built page in an isolated browser. Both modes
// use the same keyboard inputs, frame timing, and visible scoreboard.
async function controls(page) {
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  // Keep drawing and physics together. Step to a visible UI cue so the
  // release does not depend on how fast a particular GPU renders frames.
  await page.evaluateOnNewDocument(() => {
    let callbacks = [], time
    window.requestAnimationFrame = f => callbacks.push(f)
    window.advance = n => {
      if(n===-1) time=performance.now() // Resync after shader compilation at boot.
      time ??= performance.now()
      for (let j=0; j<n; j++) {
        time += 50
        const batch = callbacks
        callbacks = []
        for (const f of batch) f(time)
      }
    }
  })
  const advance = n => page.evaluate(n => window.advance(n), n)
  const visible = selector => page.evaluate(sel => {
    for (let i = 0; i < 185; i++) {
      if (document.querySelector(sel)?.getClientRects().length) return
      window.advance(1)
    }
    throw new Error('Unreached UI state ' + sel + ' / ' + document.body.innerText)
  }, selector)
  const shoot = async frames => {
    await page.keyboard.down('Space')
    await advance(frames)
    if (frames>1) assert.equal(await text('#powerLabel'), 'release now', await text('#powerNum'))
    await page.keyboard.up('Space')
  }
  const curl = async (key,frames) => {
    assert.equal(await page.$eval('#flightCurl',el=>el.hidden),false)
    await page.keyboard.down(key)
    await advance(frames)
    assert.equal(await page.$eval('#flightCurl'+(key==='ArrowLeft'?'Left':'Right'),el=>el.classList.contains('active')),true)
    const fill = await page.$eval('#flightCurlFill', el => el.offsetWidth / el.parentElement.offsetWidth)
    if (frames === 12) assert.ok(fill >= .49, 'A sustained hold should reach full curl')
    if (frames === 6) assert.ok(fill > 0 && fill < .49, 'A shorter hold should allow partial curl')
    await page.keyboard.up(key)
  }
  const text = async selector => {
    await visible(selector)
    return page.$eval(selector, el => el.innerText.toLowerCase().trim().replace(/\s+/g, ' '))
  }
  const tap = async (key, count = 1) => {
    for (let i = 0; i < count; i++) await page.keyboard.press(key)
  }
  const score = async (home, away) => {
    assert.equal(await text('#home'), String(home))
    assert.equal(await text('#away'), String(away))
  }
  const isVisible = selector => page.$eval(selector, el => !!el.getClientRects().length)
  await page.setViewport({width:1024, height:640, deviceScaleFactor:1})
  const boot = async () => {
    await advance(2)
    await advance(-1)
    await advance(2)
    await page.evaluate(() => document.fonts.ready)
    assert.deepEqual(errors, [])
  }
  const reload = async () => { await page.reload(); await boot() }
  await page.goto(pathToFileURL(artifact).href)
  await boot()
  return {errors, advance, visible, shoot, curl, text, tap, score, isVisible, reload}
}

module.exports = async function play(run) {
  console.log('Artifact SHA-256', createHash('sha256').update(readFileSync(artifact)).digest('hex'))
  const browser = await puppeteer.launch({executablePath, headless:true, args:[
    '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []), '--ignore-gpu-blocklist',
    '--disable-dev-shm-usage', '--mute-audio'
  ]})
  try {
    const page = await browser.newPage()
    await run(page, await controls(page))
  }
  finally { await browser.close() }
}
