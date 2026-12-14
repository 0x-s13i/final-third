const between = (lo, hi) => lo + Math.random() * (hi - lo)

// A distant stand is a mass of overlapping vowels. Give each frequency band
// its own rise and fall, then overlap the ends of the recording for a clean loop.
function makeStand(ctx) {
  const rate = 12000, length = 11 * rate, overlap = rate / 2
  const samples = new Float32Array(length + overlap)
  for (const [hz, q, amount] of [
    [137, 2, .42], [226, 4, .85], [315, 5, .92], [461, 3, .66],
    [655, 5, .78], [870, 4, .56], [1170, 5, .39], [1610, 3, .22], [2450, 3, .12]
  ]) {
    const w = 2 * Math.PI * hz / rate, a = Math.sin(w) / (2 * q)
    const b0 = a / (1 + a), a1 = 2 * Math.cos(w) / (1 + a), a2 = (1 - a) / (1 + a)
    const scale = .1 * amount / Math.sqrt(b0)
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, amp = 1, delta = 0, left = 0
    for (let i = 0; i < samples.length; i++) {
      if (left <= 0) {
        left = Math.floor(rate * between(.11, .92))
        delta = (between(.36, 1.48) - amp) / left
      }
      amp += delta
      left--
      const x = 2 * Math.random() - 1
      const y = (x - x2) * b0 + y1 * a1 - y2 * a2
      x2 = x1
      x1 = x
      y2 = y1
      y1 = y
      samples[i] += y * amp * scale
    }
  }
  for (let i = 0; i < overlap; i++) {
    const mix = i / overlap * Math.PI / 2
    samples[i] = samples[i] * Math.sin(mix) + samples[length + i] * Math.cos(mix)
  }
  // A handful of groups emerge above the general murmur. Vary the pitch,
  // vowel harmonics, onset and length separately for every voice.
  const wave = Float32Array.from({length: 2048}, (_, i) => Math.sin(i * Math.PI / 1024))
  for (let beat = 0; beat < length; beat += Math.floor(rate * between(.45, 1.25))) {
    const register = between(201, 384), duration = between(.33, 1.15)
    for (let j = 0; j < 13; j++) {
      const start = beat + Math.floor(rate * between(0, .24))
      const n = Math.floor(rate * duration * between(.54, 1.22))
      const pitch = wave.length * register * between(.74, 1.29) / rate
      const bend = between(-.31, .07), volume = between(.013, .044)
      const third = between(.22, .85)
      let phase = 0
      for (let i = 0; i < n; i++) {
        const u = i / n
        phase += pitch * (.85 + .15 * Math.min(1, u * 4) + bend * u + between(-.09, .09))
        const voice = .68 * wave[phase & 2047] + wave[(2 * phase) & 2047] + third * wave[(3 * phase) & 2047]
        const level = Math.min(1, u * 8) * (1 - u * u)
        samples[(start + i) % length] += voice * level * volume
      }
    }
  }
  const buffer = ctx.createBuffer(2, length, rate)
  buffer.getChannelData(0).set(samples.subarray(0, length))
  const right = buffer.getChannelData(1)
  for (let i = 0; i < length; i++) right[i] = samples[(i + 52812) % length]
  return buffer
}

function makeReflections(ctx) {
  const rate = ctx.sampleRate, impulse = ctx.createBuffer(2, Math.floor(1.35 * rate), rate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    let low = 0
    for (let i = Math.floor(rate * .067); i < data.length; i++) {
      const time = i / rate - .067
      low = low * .68 + between(-.32, .32)
      data[i] = low * Math.min(1, time * 26) * Math.exp(-time * 4.8) * 5 / Math.sqrt(rate)
    }
    for (const t of [.083, .139, .235]) {
      data[Math.round((t + between(0, .015)) * rate)] += .16 * Math.exp(-t * 6)
    }
  }
  return impulse
}

export function createSound() {
  let ctx, master, field, crowd, noise
  let muted = false, closed = false

  function gain(out, level) {
    const g = ctx.createGain()
    g.gain.value = level
    g.connect(out)
    return g
  }

  function initialize() {
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.value = -7
    compressor.knee.value = 5
    compressor.ratio.value = 6
    compressor.attack.value = .003
    compressor.release.value = .12
    compressor.connect(ctx.destination)
    master = gain(compressor, muted ? 0 : 1)
    field = gain(master, .89)
    const reverb = ctx.createConvolver()
    reverb.normalize = false
    reverb.buffer = makeReflections(ctx)
    reverb.connect(master)
    field.connect(reverb)
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.5), ctx.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = between(-1, 1)
    crowd = makeStand(ctx)
    const bed = gain(master, 0)
    const now = ctx.currentTime
    bed.gain.setTargetAtTime(.125, now, .38)
    for (const [rate, offset] of [[.87, 0], [1.024, 2.5]]) {
      const source = ctx.createBufferSource()
      source.buffer = crowd
      source.loop = true
      source.playbackRate.value = rate
      source.connect(bed)
      source.start(now, offset)
    }
  }

  function unlock() {
    if (closed) return
    if (!ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Audio) return
      try {
        ctx = new Audio({latencyHint: 'interactive'})
        initialize()
      } catch {
        destroy()
        return
      }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {})
  }

  function mute(value) {
    muted = Boolean(value)
    if (master) master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, .012)
  }

  function envelope(out, at, volume, attack, length) {
    const g = gain(out, 0)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(volume, at + attack)
    g.gain.exponentialRampToValueAtTime(.00001, at + length)
    return g
  }

  function tone(at, hz, endHz, volume, length, attack = .001, out = field) {
    const osc = ctx.createOscillator()
    osc.frequency.setValueAtTime(hz, at)
    osc.frequency.exponentialRampToValueAtTime(endHz, at + length * .32)
    osc.connect(envelope(out, at, volume, attack, length))
    osc.start(at)
    osc.stop(at + length)
  }

  function rustle(at, hz, q, volume, length, attack = .001) {
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter()
    src.buffer = noise
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = q
    src.connect(filter)
    filter.connect(envelope(field, at, volume, attack, length))
    src.start(at, between(0, .65), length)
  }

  function contact(at, strength, pitch) {
    tone(at, 175 * pitch, 86 * pitch, .36 * strength, .175)
    tone(at, 318 * pitch, 188 * pitch, .21 * strength, .096)
    rustle(at, 396, .86, .62 * strength, .126)
    rustle(at, 1540, .84, .46 * strength, .068)
    rustle(at, 3480, 1.3, .24 * strength, .029)
  }

  function whistle(at, pitch, volume, length) {
    for (const base of [2960, 3001, 3314]) {
      const osc = ctx.createOscillator()
      const freq = base * pitch
      osc.frequency.setValueAtTime(freq * .94, at)
      osc.frequency.exponentialRampToValueAtTime(freq, at + .026)
      osc.frequency.linearRampToValueAtTime(freq * 1.008, at + length * .76)
      osc.frequency.exponentialRampToValueAtTime(freq * .96, at + length)
      const g = gain(field, 0)
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(volume, at + .023)
      g.gain.linearRampToValueAtTime(volume * .72, at + length * .76)
      g.gain.linearRampToValueAtTime(0, at + length)
      osc.connect(g)
      osc.start(at)
      osc.stop(at + length)
    }
  }

  function react(at, goal, volume) {
    const length = goal ? 4.25 : 1.85
    for (const pitch of [.87, 1.05, 1.22]) {
      const src = ctx.createBufferSource(), g = gain(master, 0)
      const t = at + between(.045, .18)
      src.buffer = crowd
      src.loop = true
      src.playbackRate.setValueAtTime(pitch, t)
      src.playbackRate.linearRampToValueAtTime(pitch * 1.19, t + .27)
      src.playbackRate.exponentialRampToValueAtTime(pitch * (goal ? 1.04 : .68), t + length * .64)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(volume, t + (goal ? .38 : .22))
      g.gain.linearRampToValueAtTime(volume * .68, t + length * .39)
      g.gain.exponentialRampToValueAtTime(.001, t + length)
      src.connect(g)
      src.start(t, between(0, crowd.duration))
      src.stop(t + length)
    }
    if (goal) {
      for (let i = 0; i < 26; i++) {
        rustle(at + between(.31, 2.55), between(950, 3200), 1.4, between(.035, .125), .086)
      }
      whistle(at + .7, .85, .006, .26)
      whistle(at + 1.66, 1.12, .004, .46)
    }
  }

  function play(name, value = 1) {
    if (!ctx || muted || closed) return
    const at = ctx.currentTime
    switch (name) {
      case 'kick':
        contact(at, .4 + .6 * Math.max(.2, Math.min(1, value)), between(.94, 1.06))
        if(value>.66){
          tone(at, 127, 56, .26*value, .226)
          rustle(at+.026, 515, .92, .23*value, .182, .012)
        }
        break
      case 'block':
        contact(at, .62, .77)
        break
      case 'post':
        contact(at, .46, 1.25)
        for (const [freq, level, duration] of [
          [411, .105, .91], [708, .103, .74], [1267, .09, .52], [2329, .049, .29]
        ]) tone(at, freq, freq * .999, level, duration)
        break
      case 'net':
        rustle(at, 705, .68, .37, .29, .013)
        for (let i = 0; i < 13; i++) {
          rustle(at + i * .014, between(1440, 3700), 1, .135 * (1 - i / 14), .051)
        }
        break
      case 'goal':
        react(at, true, .67)
        break
      case 'save':
        contact(at, .48, .86)
        rustle(at + .024, 970, .75, .38, .155)
        react(at, false, .4)
        break
      case 'miss':
        react(at, false, .32)
        break
      case 'whistle':
        whistle(at, 1, .022, .322)
        break
      case 'confirm':
        tone(at, 534, 523, .067, .13, .003, master)
        tone(at + .068, 792, 784, .05, .18, .003, master)
        break
      case 'tick':
        tone(at, 857, 620, .04, .046, .002, master)
        break
    }
  }

  function destroy() {
    closed = true
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {})
    ctx = master = field = noise = crowd = null
  }

  return { unlock, mute, play, destroy }
}
