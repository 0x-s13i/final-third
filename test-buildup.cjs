const assert = require('node:assert/strict')

const panel = '#buildPanel'
const phase = n => panel + '[data-state="choose"][data-phase="' + n + '"]'
const route = i => '#buildRoutes button:nth-child(' + (i + 1) + ')'
const keys = ['ArrowLeft', 'ArrowUp', 'ArrowRight']
const finishes = {volley: 1, cross: 3, breakaway: 4}

// Read the visible lanes as a player would, waiting for the selected runner
// to get clear. Game time only advances inside the existing frame helpers.
async function select(page, selector, touch) {
  const slot = await page.$eval(selector, el => [...el.parentElement.children].indexOf(el))
  assert.ok(keys[slot], 'Expected left, centre or right lane')
  if (touch) await touch(slot, route(slot))
  else await page.keyboard.press(keys[slot])
  assert.ok(await page.$eval(route(slot), el => el.classList.contains('selected')), selector)
}

async function followBuild(page, wait, finish, {select: touch, commit, opening} = {}) {
  await wait(phase(1))
  const count = Number(await page.$eval(panel, el => el.dataset.count))
  assert.ok(count === 2 || count === 3)
  for (let n = 1; n <= count; n++) {
    let lane = phase(n) + ' #buildRoutes button.open'
    if (n === 1 && opening) lane += '[data-kind="' + opening + '"]'
    if (n === count) lane += '[data-finish="' + finishes[finish] + '"]'
    await wait(lane)
    await select(page, lane, touch)
    if (commit) await commit()
    else await page.keyboard.press('Space')
    assert.equal(await page.$eval(panel, el => el.dataset.state), 'move')
  }
}
module.exports = followBuild

async function run(page, {errors, advance, visible, shoot, tap, text, score, isVisible, reload}) {
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('final-third.cup.v3')))
  await tap('Enter')
  await tap('7')
  await visible(phase(1))
  assert.match(await text('#league'), /training ground/)
  assert.equal(await isVisible('#meter'), false)
  assert.equal(await page.$$eval('#buildRoutes button', buttons => buttons.length), 3)
  await tap('ArrowUp')
  await visible('#result')
  assert.match(await text('#outcome'), /tackled|time up|intercepted/)
  await tap('r')
  for (const [opening, finish] of [['pass','cross'], ['dribble','volley']]) {
    await followBuild(page, visible, finish, {opening})
    await visible('#meter')
    assert.equal(await text('#type'), finish)
    assert.equal(await text('#powerNum'), '0%')
    assert.equal(await isVisible(panel), false)
    if (finish === 'cross') {
      await tap('ArrowRight')
      assert.match(await text('#delivery'), /far post.*volley/)
      await shoot(16)
      await visible('#meter')
      assert.equal(await text('#type'), 'volley')
    }
    await tap('ArrowRight', 29)
    await shoot(13)
    assert.equal(await text('#outcome'), 'goal!')
    await tap('n')
  }
  // From halfway, feed each winger and keep carrying on that flank. The
  // same player should be waiting for a manual delivery on the correct side.
  for (const wing of [0, 2]) {
    await tap('7')
    for (let n = 1; n <= 3; n++) {
      const lane = phase(n) + ' ' + route(wing) + '.open'
      await visible(lane)
      if (n > 1) assert.equal(await page.$eval(lane, el => el.dataset.kind), 'dribble')
      if (n === 3) assert.match(await text(lane), /down the line.*cross/)
      await tap(keys[wing])
      await tap('Space')
    }
    await visible('#meter')
    assert.equal(await text('#type'), 'cross')
    assert.equal(await text('#powerNum'), '0%')
    await tap(keys[2-wing])
    await tap('ArrowUp')
    assert.match(await text('#delivery'), /far post.*header/)
    await shoot(17)
    await visible('#meter')
    assert.equal(await text('#type'), 'header')
  }
  console.log('PASS — either winger can dribble down the line, aim a cross and deliver a far-post header')
  await tap('p')
  await score(0, 1)
  assert.equal((await read()).season.index, 0)
  console.log('PASS — build-up practice, timeout, retry, two different finishes and exit')

  // Reach the fourth chance through play, then interrupt the second phase.
  for (let n = 0; n < 3; n++) {
    await visible('#meter')
    await shoot(1)
    assert.notEqual(await text('#outcome'), 'goal!')
    await tap('Space')
  }
  await visible(phase(1))
  const before = await read()
  assert.equal(before.season.index, 3)
  await select(page, phase(1) + ' #buildRoutes button.open')
  await page.keyboard.down('Space')
  await advance(3)
  await page.keyboard.down('Space') // Auto-repeat must not start the next leg.
  await visible(phase(2))
  await page.keyboard.up('Space')
  await advance(3)
  const stamp = await text('#seconds')
  for (const [leave, resume] of [['Escape','Escape'], ['b','b'], ['3','p'], ['t','t'], ['k','k']]) {
    await tap(leave)
    assert.equal(await isVisible(panel), false, leave)
    await advance(9)
    await tap(resume)
    assert.ok(await isVisible(phase(2)), resume)
    assert.equal(await text('#seconds'), stamp)
  }
  assert.deepEqual((await read()).season, before.season)
  await reload()
  assert.ok(await isVisible(phase(1)))
  assert.deepEqual((await read()).season, before.season)
  console.log('PASS — phase survives pauses, training and competition switches. Reload restarts the same chance')

  const blocked = phase(1) + ' #buildRoutes button.closed:not([data-kind="dribble"])'
  await visible(blocked)
  await select(page, blocked)
  await tap('Enter')
  assert.equal(await text('#outcome'), 'intercepted')
  const lost = await read()
  assert.equal(lost.shots, before.shots)
  assert.deepEqual(lost.season, {...before.season, pending: 0})
  await tap('r')
  await visible(phase(1))
  assert.deepEqual((await read()).season, {...before.season, retries: 0})
  await followBuild(page, visible, 'breakaway')
  await visible('#meter')
  assert.equal(await text('#type'), 'breakaway')
  assert.equal(await text('#powerNum'), '0%')
  await tap('ArrowLeft', 29)
  await shoot(15)
  assert.equal(await text('#outcome'), 'goal!')
  await score(1, 1)
  await tap('v')
  assert.ok(await isVisible('#replay'))
  await visible('#outcome')
  assert.equal((await read()).shots, before.shots + 1)
  await reload()
  await score(1, 1)
  assert.ok(await isVisible(phase(1)))
  assert.equal((await read()).season.index, 4)
  assert.deepEqual(errors, [])
  console.log('PASS — a blocked lane costs one chance. The retry, goal, replay and reload count exactly once')
}

if (require.main === module) {
  require('./test-browser.cjs')(run).catch(error => { console.error(error); process.exitCode = 1 })
}
