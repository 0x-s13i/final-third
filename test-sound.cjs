const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const puppeteer = require('puppeteer-core')

const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to a Chromium browser executable first.')

async function run(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.setViewport({width:1120, height:700})
  await page.evaluateOnNewDocument(() => {
    const connect = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (dest, ...args) {
      if (dest instanceof AudioDestinationNode) {
        window.probe = this.context.createAnalyser()
        connect.call(this, window.probe)
      }
      return connect.call(this, dest, ...args)
    }
  })
  async function check(enabled) {
    const label = await page.$eval('#soundState', el => el.textContent.trim())
    assert.equal(label, enabled ? 'Sound on' : 'Sound off')
    await page.waitForFunction(() => window.probe?.context.state === 'running', {timeout:5000})
    // Under GPU load the audio thread can start late. Wait for actual audio
    // samples to clear the gain ramp and analyser, not a wall-clock timeout.
    const start = await page.evaluate(() => window.probe.context.currentTime)
    await page.waitForFunction(t => window.probe.context.currentTime >= t + .45,
      { timeout: 6000, polling: 50 }, start)
    const peak = await page.evaluate(() => {
      const samples = new Float32Array(window.probe.fftSize)
      window.probe.getFloatTimeDomainData(samples)
      return samples.reduce((max, x) => Math.max(max, Math.abs(x)), 0)
    })
    console.log(label, 'peak', peak)
    assert.ok(enabled ? peak > .001 : peak < .00001, label + ' had peak ' + peak)
  }
  async function start(enabled) {
    await page.waitForSelector('#loading[hidden]')
    await page.keyboard.press('ArrowRight')
    await check(enabled)
  }
  await page.goto(pathToFileURL(resolve(__dirname, 'dist/index.html')).href)
  await start(true)
  await page.keyboard.press('Escape') // Skip the guided kick before the menu checks.
  await page.keyboard.press('m')
  await check(false)
  await page.reload()
  await start(false)
  await page.keyboard.press('m')
  await check(true)
  await page.reload()
  await start(true)
  await page.click('#soundSwitch')
  await check(false)
  await page.keyboard.press('Escape')
  await page.keyboard.press('m')
  await check(true)
  await page.keyboard.press('Escape')
  await page.click('#soundSwitch')
  await check(false)
  await page.keyboard.press('m')
  await check(true)
  assert.deepEqual(errors, [])
  console.log('PASS — audio output, sound label and preferences after reload')
}

;(async () => {
  const browser = await puppeteer.launch({executablePath, headless:true, args:[
    '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []), '--ignore-gpu-blocklist',
    '--disable-dev-shm-usage', '--mute-audio'
  ]})
  try { await run(await browser.newPage()) }
  finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
