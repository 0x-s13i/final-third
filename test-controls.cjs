const assert = require('node:assert/strict')
const play = require('./test-browser.cjs')

async function run(page, {advance, errors, isVisible, tap, text, visible}) {
  const {mouse, keyboard} = page
  const pitch = {x: 490, y: 382}
  const clickPitch = () => mouse.click(pitch.x, pitch.y)
  const hold = async (key, frames) => {
    await keyboard.down(key)
    await advance(frames)
    await keyboard.up(key)
  }
  const charge = async frames => {
    await mouse.down()
    await advance(frames)
    await mouse.up()
  }
  // Read the actual ring on the guide canvas, independent of the game state.
  // The shared browser fixture uses one backing pixel per CSS pixel.
  const reticle = async () => {
    await advance(1)
    return page.$eval('#aids', canvas => {
      const {width, height} = canvas
      const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data
      let x = 0, y = 0, count = 0
      for (let i = 0; i < rgba.length; i += 4) {
        // Only the green aiming ring has a high green channel and low blue.
        if (rgba[i + 3] > 140 && rgba[i + 1] > 210 && rgba[i + 2] < 130) {
          x += (i / 4) % width
          y += Math.floor(i / 4 / width)
          count++
        }
      }
      if (!count) throw new Error('No green reticle visible')
      return {x: Math.round(x / count + .5), y: Math.round(y / count + .5)}
    })
  }
  const near = (a, b) => assert.ok(Math.hypot(a.x-b.x, a.y-b.y) <= 2,
    'Expected ring at ' + JSON.stringify(b) + ', saw ' + JSON.stringify(a))

  await page.click('#kickOff')
  const initial = await text('#seconds')
  for (const value of ['false','true']) {
    await page.click('#soundSwitch')
    await advance(6)
    assert.equal(await page.$eval('#soundSwitch', el => el.getAttribute('aria-pressed')), value)
    assert.equal(await text('#seconds'), initial)
    assert.equal(await text('#powerNum'), '0%')
  }
  await tap('Escape')
  const row = () => text('#panel .menurow.active')
  const first = await row()
  await tap('d')
  const second = await row()
  assert.notEqual(first, second)
  for (const [key, expected] of [['a',first],['s',second],['w',first]]) {
    await tap(key)
    assert.equal(await row(), expected)
  }
  await tap('Escape')
  assert.equal(await text('#powerNum'), '0%')
  console.log('PASS — HUD clicks leave the shot untouched and WASD navigates the match menu')

  await tap('t')
  await hold('a', 34)
  assert.equal(await text('#lessonStep'), '2 / 3')
  await mouse.move(pitch.x, pitch.y)
  await charge(18)
  assert.equal(await text('#lessonStep'), '3 / 3')
  await tap('d')
  assert.equal(await text('#outcome'), 'goal!')
  await clickPitch()
  assert.equal(await isVisible('#tutorial'), false)
  assert.equal(await text('#chance'), 'chance 01 / 05')
  console.log('PASS — A to aim, mouse to strike, D to curl and click to complete the tutorial')

  await tap('3')
  const center = await reticle()
  await tap('d', 7)
  await tap('w', 3)
  const aimed = await reticle()
  assert.ok(aimed.x > center.x + 20 && aimed.y < center.y - 5)
  await tap('a', 7)
  await tap('s', 3)
  near(await reticle(), center)
  await tap('ArrowRight', 7)
  await tap('ArrowUp', 3)
  near(await reticle(), aimed)

  // Pressing the second physical key must not add a nudge or double speed.
  // Releasing either key must leave the other one in control.
  await tap('3')
  await hold('ArrowLeft', 11)
  const left = await reticle()
  for (const [one,two] of [['a','ArrowLeft'],['ArrowLeft','a']]) {
    await tap('3')
    await keyboard.down(one)
    await advance(3)
    await keyboard.down(two)
    await advance(3)
    await keyboard.up(one)
    await advance(5)
    await keyboard.up(two)
    near(await reticle(), left)
    await advance(5)
    near(await reticle(), left)
  }
  console.log('PASS — arrows and WASD share both axes, including overlapping physical keys')

  await tap('3')
  await tap('c')
  const tv = await reticle()
  await mouse.move(tv.x + 34, tv.y - 13)
  near(await reticle(), {x: tv.x + 34, y: tv.y - 13})
  await tap('c')
  await advance(1)
  const target = {x: center.x + 177, y: center.y - 21}
  await mouse.move(center.x - 110, center.y + 12)
  near(await reticle(), {x: center.x - 110, y: center.y + 12})
  await mouse.down()
  await advance(4)
  await tap('Space')
  assert.ok(await isVisible('#meter'), 'A stray Space release fired a mouse charge')
  await mouse.move(target.x, target.y)
  near(await reticle(), target)
  await advance(12)
  assert.equal(await text('#powerLabel'), 'release now')
  await mouse.up()
  assert.ok(await isVisible('#flightCurl'))
  assert.equal(await text('#outcome'), 'goal!')
  await clickPitch()
  assert.equal(await text('#type'), 'penalty')
  assert.equal(await text('#powerNum'), '0%')
  console.log('PASS — the reticle follows the mouse during charge, scores a penalty and advances')

  await tap('5')
  await hold('a', 12)
  const cut = await reticle()
  await tap('5')
  await hold('ArrowLeft', 12)
  const aim = await reticle()
  assert.ok(Math.abs(cut.x-center.x) < 10 && aim.x < cut.x - 50)
  await charge(15)
  await keyboard.down('d')
  await advance(5)
  assert.ok(await isVisible('#flightCurlRight.active'))
  assert.ok(await page.$eval('#flightCurlFill', el => parseFloat(el.style.width) > 0))
  await keyboard.up('d')
  console.log('PASS — A cuts on a breakaway, arrows aim independently and D bends the shot')

  await tap('7')
  const slot = () => page.$eval('#buildRoutes button.selected', el => [...el.parentNode.children].indexOf(el))
  for (const [key, i] of [['a',0],['d',2],['w',1]]) {
    await tap(key)
    assert.equal(await slot(), i)
  }
  await advance(1)
  await mouse.move(164, 254) // Left arrow on the pitch in the opening camera.
  assert.equal(await slot(), 0)
  const right = '#buildRoutes button:nth-child(3).open'
  await visible(right)
  await page.hover(right)
  assert.equal(await slot(), 2)
  await page.click(right)
  assert.equal(await page.$eval('#buildPanel', el => el.dataset.state), 'move')
  await visible('#buildPanel[data-phase="2"][data-state="choose"] #buildRoutes button:nth-child(3).open')
  await mouse.move(pitch.x, pitch.y)
  await tap('d')
  await clickPitch()
  await visible('#buildPanel[data-phase="3"][data-state="choose"]')
  console.log('PASS — hovering and clicking a lane, then selecting with D and clicking the pitch')

  await tap('4')
  await advance(1)
  await mouse.move(333, 190) // The far runner's shirt in practice cross 1.
  assert.match(await text('#delivery'), /far post/)
  await mouse.move(pitch.x, pitch.y)
  await tap('4')
  for (const [key, delivery] of [['a',/far post.*volley/],['w',/far post.*header/],
      ['d',/near post.*header/],['s',/near post.*volley/]]) {
    await tap(key)
    assert.match(await text('#delivery'), delivery)
  }
  await mouse.down()
  await advance(8)
  assert.equal(await page.$('#meter.good'), null)
  await mouse.up()
  await visible('#duelTrack.good')
  assert.equal(await text('#duelName'), 'cross duel')
  assert.equal(await text('#duelKind'), 'volley')
  await mouse.down()
  assert.equal(await text('#duelStatus'), '2 / 2')
  await visible('#duelTrack.good')
  await mouse.up()
  assert.equal(await page.$eval('#duel', el => el.dataset.state), 'playing')
  await clickPitch()
  await visible('#duel[data-state="won"]')
  await visible('#meter')
  assert.equal(await text('#type'), 'volley')
  assert.equal(await text('#powerNum'), '0%')
  await tap('a', 22)
  await charge(13)
  assert.equal(await text('#outcome'), 'goal!')
  console.log('PASS — a slightly short mouse cross, two separate timed clicks and a volley')

  await tap('3')
  await mouse.down()
  await advance(7)
  const held = await text('#powerNum')
  assert.ok(parseInt(held) > 0)
  // Headless tabs may all retain focus. Focusing a second browsing context
  // inside the page produces an actual window blur even on those browsers.
  await page.evaluate(() => {
    const other = document.createElement('iframe')
    document.body.appendChild(other)
    other.contentWindow.focus()
    other.remove()
    window.focus()
  })
  await mouse.up()
  assert.ok(await isVisible('#panel'))
  await advance(30)
  await tap('Escape')
  assert.equal(await text('#powerNum'), held)
  await keyboard.down('Space')
  await advance(5)
  await mouse.down()
  await mouse.up()
  assert.ok(await isVisible('#meter'), 'A stray mouse release fired a keyboard charge')
  await advance(5)
  assert.equal(await text('#powerLabel'), 'release now')
  await keyboard.up('Space')
  assert.ok(await isVisible('#flightCurl'))
  assert.deepEqual(errors, [])
  console.log('PASS — blur parks a mouse charge and Space resumes it without an accidental shot')
}

play(run).catch(error => { console.error(error); process.exitCode = 1 })
