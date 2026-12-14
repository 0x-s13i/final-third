const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const puppeteer = require('puppeteer-core')

const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to a Chromium browser executable first.')
const artifact = resolve(__dirname, 'dist/index.html')

// Inputs are aim taps (x, y), signed frames of left/right curl,
// then 50 ms frames holding Space. Curl is applied only AFTER Space is up.
// On crosses the last two fields set delivery charge and wait before charging.
// Force four weak shots in the first round to test the deciding penalty.
const matches = [
  ['quarter-final', 'alb', [
    ['free kick',-53,0,12,17], ['volley',-18,1,0,1], ['penalty',-22,0,0,1],
    ['cross',-18,1,0,1,13,3], ['breakaway',-22,0,0,1], ['penalty',26,0,0,17]
  ]],
  ['semi-final', 'nth', [
    ['breakaway',-22,0,-6,15], ['corner',18,-1,0,11,17,0], ['free kick',53,0,-12,17],
    ['volley',-31,1,0,13], ['penalty',26,0,0,17]
  ]],
  ['final', 'bay', [
    ['cross',-18,1,0,13,13,6], ['free kick',19,11,0,17], ['breakaway',25,0,6,15],
    ['corner',-25,10,0,11,17,0], ['volley',31,1,0,13]
  ]]
]

async function run(page) {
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
  await page.goto(pathToFileURL(artifact).href)
  await advance(2)
  await advance(-1)
  await advance(2)
  await page.evaluate(() => document.fonts.ready)
  assert.ok(await isVisible('#welcome'), 'A fresh player should see the welcome screen')
  assert.equal(await isVisible('#tutorial'), false)
  await tap('Escape')
  assert.equal(await isVisible('#welcome'), false)
  assert.equal(await isVisible('#tutorial'), false)
  assert.match(await text('#league'),/pro$/)
  assert.equal(await text('#seconds'),'9.7')
  await tap('x')
  assert.match(await text('#league'),/elite$/)
  await tap('x')
  assert.match(await text('#league'),/normal$/)
  assert.equal(await text('#seconds'),'11.7')
  await tap('x')
  assert.match(await text('#league'),/pro$/)
  const releaseWindow = () => page.$eval('#sweet', el => el.offsetWidth / el.parentElement.offsetWidth)
  const openingWindow = await releaseWindow()
  assert.ok(openingWindow > 0, 'The free kick should show a release window')
  let goals = 0, assists = 0
  for (const [round, [name, opponent, shots]] of matches.entries()) {
    let home = 0
    const away = round + 1
    for (const [index, [kind, taps, height, curlStrength, frames, service, delay]] of shots.entries()) {
      assert.equal(await text('#league'), 'cup / ' + name + ' / pro')
      assert.equal(await text('#opp'), opponent)
      await score(home, away)
      if (index < 5) {
        assert.equal(await text('#chance'), 'chance 0' + (index + 1) + ' / 05')
      } else {
        assert.equal(home, away)
        assert.equal(await text('#chance'), 'deciding penalty')
        assert.equal(await text('#minute'), 'pk')
      }
      const crossing = kind === 'cross' || kind === 'corner'
      if (kind !== 'volley') assert.equal(await text('#type'), kind)
      if (crossing) {
        await visible('#targetPanel')
        // Select the delivery first so the runners move during the delay.
        await tap(kind === 'corner' ? 'ArrowUp' : 'ArrowDown')
        await advance(delay)
        await shoot(service)
      }
      await visible('#meter')
      assert.equal(await text('#type'), crossing ? (kind === 'corner' ? 'header' : 'volley') : kind)
      if (round === 0 && kind === 'penalty') {
        assert.ok(await releaseWindow() > openingWindow, 'Penalties should allow a wider release window than free kicks')
      }
      await tap(taps > 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(taps))
      await tap(height > 0 ? 'ArrowUp' : 'ArrowDown', Math.abs(height))
      await shoot(frames)
      if (curlStrength) {
        await curl(curlStrength>0?'ArrowRight':'ArrowLeft',Math.abs(curlStrength))
      }
      const result = await text('#outcome')
      console.log(name, index + 1, kind, result, await text('#home'), '–', await text('#away'))
      assert.equal(result === 'goal!', frames > 1, name + ' / ' + kind + ' unexpectedly gave ' + result)
      if (frames > 1) {
        home++
        goals++
        if (crossing) assists++
      }
      await score(home, away)
      if (round === 0 && index === 2) {
        await tap('v')
        assert.equal(await text('#replay'), 'replay')
        await score(home, away)
        assert.equal(await text('#outcome'), result)
        await score(home, away)
        await tap('Escape')
        assert.match(await text('#panel'), /\b1 goals?\b/)
        await tap('Escape')
        console.log('Replay finished with one goal on the scoreboard and in career statistics')
      }
      await tap('Space')
    }
    const stage = round < 2 ? 'through to the ' + matches[round+1][0] : 'cup winners!'
    assert.equal(await text('#panel h1'), stage)
    assert.equal(await text('#panel .num'), home + ' – ' + away)
    console.log(stage)
    await tap('Space')
  }
  await score(0, 1)
  assert.equal(await text('#league'), 'cup / quarter-final / pro')
  assert.equal(await text('#chance'), 'chance 01 / 05')
  await tap('Escape')
  const stats = await text('#panel')
  assert.ok(stats.includes(goals + ' goals') && stats.includes(assists + ' assists') && /\b1 cups?\b/.test(stats), stats)
  // Play under the clock in practice. Check a resumed charge and the new
  // defensive outcomes, using the same keyboard controls a player uses.
  await tap('1')
  await tap('a')
  await advance(10)
  assert.equal(await text('#seconds'),'9.7')
  await page.keyboard.down('Space')
  await advance(9)
  await tap('Escape')
  await page.keyboard.up('Space')
  await advance(14)
  await tap('Escape')
  assert.equal(await text('#powerNum'),'39%')
  await shoot(8)
  assert.equal(await text('#outcome'),'blocked')
  await tap('4')
  await tap('ArrowUp')
  await advance(42)
  await shoot(14)
  await curl('ArrowRight',10)
  assert.equal(await text('#outcome'),'claimed')
  await tap('6')
  await shoot(17)
  assert.equal(await text('#duelStatus'), '1 / 2')
  assert.equal(await text('#duelFeedback'), 'too late')
  assert.equal(await text('#outcome'),'headed clear')
  await tap('4')
  await tap('ArrowDown')
  await advance(12)
  await shoot(13)
  assert.equal(await text('#outcome'),'intercepted')
  await tap('2')
  assert.equal(await text('#outcome'),'missed ball')
  await tap('5')
  assert.equal(await text('#outcome'),'tackled')
  await tap('Escape')
  await tap('x')
  await tap('3')
  assert.match(await text('#league'),/elite/)
  assert.equal(await text('#seconds'),'4.3')
  await page.reload()
  await advance(2)
  await advance(-1)
  await advance(2)
  assert.equal(await isVisible('#welcome'), false, 'The dismissed welcome should stay hidden after reload')
  assert.equal(await isVisible('#tutorial'), false, 'Reload should return directly to the cup')
  assert.match(await text('#league'),/pro$/)
  await tap('Escape')
  await tap('ArrowUp')
  await tap('ArrowLeft')
  await tap('Enter')
  assert.match(await text('#league'),/normal$/)
  await tap('x')
  await tap('1')
  assert.equal(await text('#seconds'),'9.7')
  await tap('ArrowLeft',49)
  await shoot(16)
  assert.equal(await text('#outcome'),'wide')
  await tap('r')
  await shoot(16)
  await advance(16) // 0.8 s after release. Already in flight, past the 0.7 s run-up.
  await curl('ArrowRight',6)
  assert.equal(await text('#outcome'),'goal!')
  assert.match(await text('#summary'),/curling finish/)
  await tap('v')
  assert.equal(await page.$eval('#flightCurl',el=>el.hidden),true)
  await tap('ArrowRight')
  assert.equal(await text('#outcome'),'goal!')
  assert.equal(await text('#home'),'1')
  await tap('1')
  await tap('n') // mirrored wall, test the other direction
  await tap('ArrowRight',49)
  await shoot(16)
  await advance(16)
  await curl('ArrowLeft',6)
  assert.equal(await text('#outcome'),'goal!')
  console.log('PASS — both arrow directions in flight, no curl on replay, three levels and Pro on reload')
  console.log('PASS — frozen clock, charge resume, keeper claim, defensive clearances, timeouts and Elite')
  assert.deepEqual(errors, [])
  console.log('PASS — 16 shots, one deciding penalty, one full replay,', goals, 'goals,', assists, 'assists, one cup and a fresh quarter-final')
}

;(async () => {
  console.log('Artifact SHA-256', createHash('sha256').update(readFileSync(artifact)).digest('hex'))
  const browser = await puppeteer.launch({executablePath, headless:true, args:[
    '--enable-gpu', ...(process.platform === 'darwin' ? ['--use-gl=angle', '--use-angle=metal'] : []), '--ignore-gpu-blocklist',
    '--disable-dev-shm-usage', '--mute-audio'
  ]})
  try { await run(await browser.newPage()) }
  finally { await browser.close() }
})().catch(error => { console.error(error); process.exitCode = 1 })
