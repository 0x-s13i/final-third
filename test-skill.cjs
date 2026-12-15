const assert = require('node:assert/strict')
const play = require('./test-browser.cjs')

const choose = n => '#buildPanel[data-state="choose"][data-phase="' + n + '"]'
const dribble = '#buildRoutes button.closed[data-kind="dribble"]'
const green = '#duelTrack.good'
const duel = state => '#duel[data-state="' + state + '"]'

async function run(page, {errors, advance, visible, shoot, tap, text, isVisible, reload}) {
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('final-third.cup.v3')))
  const meterPosition = () => page.$eval('#duelCursor', el => el.style.left)
  const start = async () => {
    await visible(choose(1) + ' ' + dribble + '.selected')
    await tap('Space')
    await visible(duel('playing'))
    assert.equal(await text('#duelName'), '1v1')
    assert.match(await text('#duelKind'), /step.over|body feint/)
    assert.equal(await text('#duelTitle'), 'sell the fake')
    assert.equal(await text('#duelStatus'), '1 / 2')
    assert.equal(await isVisible('#buildPanel'), false)
    assert.equal(await isVisible('#meter'), false)
  }

  await tap('8')
  const before = await saved()
  // Both the first feint and the second touch must be timed. A mistimed
  // beat or waiting out a window ends the attack without recording a shot.
  for (const failure of ['early', 'late', 'missed second tap']) {
    await start()
    if (failure === 'early') {
      assert.equal(await page.$(green), null)
      await tap('Enter')
    }
    if (failure === 'missed second tap') {
      await visible(green)
      await tap('Space')
      assert.equal(await text('#duelStatus'), '2 / 2')
    }
    await visible(duel('lost'))
    assert.equal(await text('#duelTitle'), 'tackled')
    assert.equal(await text('#duelFeedback'), failure === 'early' ? 'too early' : 'too late')
    assert.equal(await text('#outcome'), 'tackled')
    assert.equal(await isVisible('#duel'), false)
    assert.equal((await saved()).shots, before.shots)
    await tap('r')
  }
  console.log('PASS — early, late and missed second beats all lose possession. Retry resets the dribble')

  await start()
  await visible(green)
  const cursor = await meterPosition()
  await tap('Escape')
  await advance(90)
  assert.ok(await isVisible('#panel'))
  await tap('Escape')
  assert.equal(await meterPosition(), cursor)
  assert.ok(await isVisible(green))
  await page.keyboard.down('Space')
  assert.equal(await text('#duelTitle'), 'push past')
  await visible(green)
  // Holding the first tap must not count as a second tap on key repeat.
  await page.keyboard.down('Space')
  await advance(1)
  assert.equal(await text('#duelStatus'), '2 / 2')
  assert.ok(await isVisible(duel('playing')))
  await page.keyboard.up('Space')
  await tap('Enter')
  await visible(duel('won'))
  await visible('#meter')
  assert.equal(await text('#type'), 'breakaway')
  assert.equal(await text('#powerNum'), '0%')
  assert.equal(await isVisible('#duel'), false)
  await tap('ArrowLeft', 29)
  await shoot(15)
  assert.equal(await text('#outcome'), 'goal!')
  assert.equal((await saved()).shots, before.shots + 1)
  assert.deepEqual((await saved()).season, before.season)
  console.log('PASS — pause preserves a green window. Two real taps beat the defender for a breakaway goal')

  // Begin in normal build-up, beat a marker on the wing with two clicks,
  // then carry the ball into a manual cross on the same side.
  await tap('7')
  const right = '#buildRoutes button:last-child'
  await visible(choose(1) + ' ' + right + '.open')
  await page.click(right)
  await visible(choose(2) + ' ' + right + '.closed[data-kind="dribble"]')
  await page.click(right)
  await visible(duel('playing'))
  assert.equal(await text('#duelName'), '1v1')
  for (const beat of [1, 2]) {
    await visible(green)
    assert.equal(await text('#duelStatus'), beat + ' / 2')
    await page.mouse.click(490, 382)
  }
  await visible(duel('won'))
  await visible(choose(3) + ' ' + right + '.open[data-kind="dribble"]')
  await page.click(right)
  await visible('#targetPanel')
  assert.equal(await text('#type'), 'cross')
  assert.equal(await text('#powerNum'), '0%')
  console.log('PASS — clicking a marked wing dribble unlocks the next phase and an open run to cross')

  await tap('7')
  const pass = choose(1) + ' #buildRoutes button.closed[data-kind="pass"]'
  await visible(pass)
  await page.click(pass)
  await visible('#duel:not([hidden]), #result:not([hidden])')
  assert.equal(await isVisible('#duel'), false)
  assert.equal(await text('#outcome'), 'intercepted')
  await tap('8')
  await start()
  await visible(green)
  await reload()
  assert.equal(await isVisible('#duel'), false)
  assert.equal(await isVisible('#buildPanel'), false)
  assert.equal(await text('#chance'), 'chance 01 / 05')
  assert.deepEqual((await saved()).season, before.season)
  console.log('PASS — blocked passes are intercepted. Reload during a skill returns to the untouched season')

  // At Everton's fourth attack take the central dribble every time.
  // A failed move costs one whole chance. A retry rewinds to midfield.
  for (let i = 0; i < 3; i++) {
    await visible('#meter')
    await shoot(1)
    await visible('#result')
    await tap('Space')
  }
  const match = await saved()
  assert.equal(match.season.index, 3)
  await start()
  await tap('Space')
  assert.equal(await text('#outcome'), 'tackled')
  const lost = await saved()
  assert.equal(lost.shots, match.shots)
  assert.deepEqual(lost.season, {...match.season, pending: 0})
  await tap('r')
  const moves = new Set()
  for (let n = 1; n <= 3; n++) {
    await visible(choose(n) + ' ' + dribble + '.selected')
    await tap('Space')
    await visible(duel('playing'))
    moves.add(await text('#duelKind'))
    await visible(green)
    await tap('Space')
    await visible(green)
    await tap('Space')
    await visible(duel('won'))
  }
  assert.equal(moves.size, 2)
  await visible('#meter')
  assert.equal(await text('#type'), 'breakaway')
  await tap('ArrowLeft', 29)
  await shoot(15)
  assert.equal(await text('#outcome'), 'goal!')
  const won = await saved()
  assert.equal(won.shots, match.shots + 1)
  assert.deepEqual(won.season, {...match.season, retries: 0, pending: 1})
  assert.deepEqual(errors, [])
  console.log('PASS — a league retry chains three dribble duels into one goal and costs one retry')
}

play(run).catch(error => { console.error(error); process.exitCode = 1 })
