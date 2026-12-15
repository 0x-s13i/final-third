const assert = require('node:assert/strict')
const play = require('./test-browser.cjs')
const followBuild = require('./test-buildup.cjs')

// Inputs are the chance, signed horizontal aim taps, charge frames, curl
// frames and vertical aim taps. A weak attempt lets us shape the league race.
// One draw, one win and one loss leave United needing a last-day victory.
const fixtures = [
  ['eve', 1, 1, [
    ['free kick', -53, 17, 12], ['cutback'], ['penalty'], ['cross'], ['breakaway']
  ]],
  ['wol', 1, 3, [
    ['corner'], ['breakaway'], ['one-two', 24, 12], ['cross'], ['penalty', 26, 17]
  ]],
  ['tot', 2, 0, [
    ['breakaway'], ['cross'], ['lofted pass'], ['corner'], ['penalty', 26, 17]
  ]],
  ['new', 2, 3, [
    ['volley', -31, 13, 0, 1], ['penalty', 26, 17], ['1v1'], ['breakaway'], ['free kick', -19, 17, 0, 11]
  ]]
]

async function run(page, {errors, advance, visible, shoot, curl, text, tap, score, isVisible, reload}) {
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('final-third.cup.v3')))
  const restore = async save => {
    await page.evaluate(data => localStorage.setItem('final-third.cup.v3', JSON.stringify(data)), save)
    await reload()
  }
  const progress = async points => {
    const hud = await text('#survival')
    assert.match(hud, new RegExp(points + '\\s*/\\s*37'), hud)
  }
  const league = async round => {
    assert.equal(await text('#league'), 'survival / ' + (round + 1) + ' of 4 / pro')
    assert.equal(await text('#team'), 'mun')
    assert.equal(await text('#opp'), fixtures[round][0])
  }
  assert.ok(await isVisible('#welcome'))
  assert.match(await text('#welcome'), /manchester united/)
  await tap('Enter')
  await league(0)
  await progress(30)
  assert.match(await text('#survival'), /20th/)
  await tap('b')
  const table = await text('#panel')
  assert.match(table, /manchester united/)
  assert.match(table, /newcastle/)
  await advance(10)
  await tap('Escape')
  assert.equal(await isVisible('#panel'), false)
  await score(0, 1)
  await tap('Escape')
  await tap('p')
  await league(0)
  await tap('Escape')
  await tap('k')
  assert.equal(await text('#team'), 'riv')
  await tap('k')
  await league(0)
  await tap('3')
  await tap('t')
  await tap('p')
  await league(0)
  assert.equal(await text('#chance'), 'chance 01 / 05')
  console.log('PASS — season opens in 20th, the table closes and P leaves nested practice and tutorial')

  let points = 30
  const results = []
  for (const [round, [opponent, away, earned, shots]] of fixtures.entries()) {
    let home = 0
    await league(round)
    await progress(points)
    assert.equal((await read()).season.retries, 1)
    for (const [index, [kind, x = 0, frames = 1, spin = 0, y = 0]] of shots.entries()) {
      await score(home, away)
      if (kind === '1v1') {
        assert.equal(await text('#type'), '1v1')
        await tap('Space')
        for (const beat of [1,2]) {
          await visible('#duelTrack.good')
          assert.equal(await text('#duelStatus'), beat+' / 2')
          await tap('Space')
        }
        await visible('#meter')
      }
      if (kind === 'cross' || kind === 'breakaway') {
        await followBuild(page, visible, kind)
        await visible('#meter')
        await score(home, away)
        assert.equal((await read()).season.index, index)
      }
      assert.equal(await text('#chance'), 'chance 0' + (index + 1) + ' / 05')
      if (round === 3 && index === 0) assert.match(await text('#stakes'), /3 goals to stay up/)
      await visible('#meter')
      assert.equal(await text('#type'), kind === '1v1' ? 'breakaway' : kind)
      if (round === 0 && index === 2) {
        await shoot(1)
        assert.notEqual(await text('#outcome'), 'goal!')
        await tap('r')
        const {season} = await read()
        assert.equal(season.retries, 0)
        assert.equal(season.pending, undefined)
        assert.equal(await text('#chance'), 'chance 03 / 05')
        await score(1, 1)
      }
      if (round === 3 && index === 4) {
        // Fork the actual saved final chance, playing both endings from 2–2.
        assert.match(await text('#stakes'), /only a win/)
        const checkpoint = await read()
        await shoot(1)
        assert.notEqual(await text('#outcome'), 'goal!')
        await tap('Enter')
        assert.match(await text('#panel h1'), /relegated/)
        assert.equal(await text('#panel .ourRow td:last-child'), '35')
        await reload()
        assert.match(await text('#panel h1'), /relegated/)
        assert.equal((await read()).season.results.length, 4)
        await tap('Enter')
        assert.ok(await isVisible('#welcome'))
        assert.deepEqual((await read()).season.results, [])
        await restore(checkpoint)
        await score(2, 2)
        await progress(34)
        console.log('PASS — a final draw means relegation, the result survives reload and Enter starts over')
      }
      await tap(x > 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(x))
      await tap('ArrowUp', y)
      await shoot(frames)
      if (spin) await curl(spin > 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(spin))
      const outcome = await text('#outcome')
      assert.equal(outcome === 'goal!', frames > 1, [opponent, kind, outcome].join(' / '))
      if (frames > 1) home++
      await score(home, away)
      if (round === 0 && index === 0) {
        await reload() // Consume exactly one pending goal. Do not replay the chance.
        await league(0)
        await score(1, 1)
        assert.equal(await text('#chance'), 'chance 02 / 05')
      } else {
        await tap('Space')
      }
    }
    points += earned
    results.push({home, away, points: earned})
    const heading = round === 3 ? /staying up/ : /full time/
    assert.match(await text('#panel h1'), heading)
    assert.equal(await text('#panel .ourRow td:last-child'), String(points))
    if (round === 0 || round === 3) {
      await reload()
      assert.match(await text('#panel h1'), heading)
    }
    assert.deepEqual((await read()).season.results, results)
    console.log('PASS —', opponent, home, '–', away, '+', earned, 'pts,', points, 'total')
    await tap('Enter')
    if (round === 0) {
      await tap('k')
      assert.equal(await text('#league'), 'cup / quarter-final / pro')
      assert.equal(await isVisible('#survival'), false)
      await reload()
      assert.equal(await text('#league'), 'cup / quarter-final / pro')
      await tap('k')
      assert.deepEqual((await read()).season.results, results)
    }
  }
  assert.ok(await isVisible('#welcome'))
  await tap('p')
  await league(0)
  await progress(30)
  await score(0, 1)
  assert.deepEqual((await read()).season.results, [])
  assert.equal((await read()).escapes, 1)
  console.log('PASS — 37 points secure survival, a new season starts with no results carried over')

  // Old Cup-only profiles may already have a shot pending when the new
  // story first loads. It belongs to the original tournament, exactly once.
  const legacy = {goals:7, cups:1, muted:true, tutorialOffered:true,
    cup:{round:1, index:1, home:1, retries:0, pending:1}}
  await page.evaluate(data => localStorage.setItem('final-third.cup.v3', JSON.stringify(data)), legacy)
  await page.goto(page.url() + '?upgrade')
  await advance(4)
  assert.ok(await isVisible('#welcome'))
  assert.deepEqual((await read()).cup, legacy.cup)
  await tap('k')
  assert.equal(await text('#league'), 'cup / semi-final / pro')
  await score(2, 2)
  assert.equal(await text('#chance'), 'chance 03 / 05')
  await reload()
  await score(2, 2)
  const migrated = await read()
  assert.equal(migrated.goals, legacy.goals)
  assert.equal(migrated.cups, legacy.cups)
  assert.equal(migrated.muted, true)
  assert.equal(migrated.cup.retries, 0)
  await tap('k')
  await league(0)
  await score(0, 1)
  await progress(30)
  assert.deepEqual(errors, [])
  console.log('PASS — existing Cup progress, statistics and sound settings survive the upgrade')
}

play(run).catch(error => { console.error(error); process.exitCode = 1 })
