import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeChance, shotPath, resolve, rebound, rounds, schedule, types } from './src/football.js'

const [FREE, VOLLEY, PENALTY, CROSS, BREAKAWAY, CORNER] = [0, 1, 2, 3, 4, 5]
const aim = (x, y, bend = 0, power = .72) => ({ x, y, bend, power })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} should be close to ${b}`)

function checkBall(p) {
  assert.ok([p.x, p.y, p.z].every(Number.isFinite))
  assert.ok(p.y >= .112 - 1e-8, 'Ball went through the pitch')
}

import {startDuel,tapDuel,advanceDuel} from './src/duel.js'
import {beginCurl,turn,stepCurl} from './src/spin.js'
import {levels,setLevel,createPlay,preview,deliver,receivePass,advancePlay,timing,takeShot,beatMarker} from './src/play.js'
// Simulate a player aiming, optionally cutting, then releasing once.
// Crosses use an independent power input and can fail before the shot.
export function attempt(type,seed,{round=0,level='Pro',away=0,x=3,y=1.2,bend=0,time=1.4,cut=0,adjust=0,power,receiver=0,loft=type===5,curve=0,serviceTime=1.15,passPower}={}){
  let s=createPlay(type,seed,round,level)
  if(s.c.pass){
    s.receiver=receiver;s.loft=loft;s.passBend=curve;s.active=true
    advancePlay(s,serviceTime);deliver(s,passPower??timing(s).center)
    if(s.pass.cut)return {type:s.pass.cut.type,s}
  }
  if(s.pass)receivePass(s)
  s.active=true
  if(away)x=-Math.sign(s.c.start||1)*away
  Object.assign(s.aim,{x,y,bend})
  for(let i=0;i<35;i++){
    // Signed hold time for A or D immediately before a breakaway strike.
    const held=(i+1)*time/35-(time-Math.abs(cut))
    if(type===BREAKAWAY && cut && held>0){
      s.direction=Math.sign(cut)
      s.cut=s.c.cut=s.direction*Math.min(4.2,.18+3.9*Math.max(0,held-.1))
      s.move=.84
    }
    advancePlay(s,time/35)
  }
  const shot=shotPath(s.c,s.a,takeShot(s,power??timing(s).center+adjust),s.loft)
  return {...resolve(s.c,shot),s,shot}
}
function canScore(type, seed, cfg) {
  const runs = type===BREAKAWAY
    ? [{},{time:1.05,cut:-.65},{time:1.05,cut:.65},{time:1.65,cut:-.85},{time:1.65,cut:.85}]
    : [CROSS,CORNER].includes(type)
      ? [1.15,2.38,.96,1.64,3.15].map(serviceTime=>({serviceTime}))
      : [{}]
  // Hit an incoming ball first time when waiting lets the marker close down.
  if([VOLLEY,CROSS,CORNER].includes(type))runs.push(...runs.map(run=>({...run,time:.74})))
  for (const run of runs) {
    for (const curve of ([CROSS,CORNER].includes(type)?[0, .75, -.64, -1, 1]:[0])) {
      for (const bend of [0,-1,1,-.74,.74,-.376,.376]) {
        for (const x of (type===FREE?[-4.84,4.84,-5.1,5.1,-3.3,3.3,-2.6,2.6,-1,1]:[-3.3,3.3,-2.6,2.6,-3.45,3.45])) {
          for (const y of [1.9,.57,1.25,2.18,2.28]) {
            const r = attempt(type,seed,{...cfg,...run,curve,bend,x,y})
            if (!r.shot) break
            if (r.type !== 'Goal') continue
            const line=r.shot.at(1)
            assert.ok(Math.abs(line.x) < 3.66 && line.y < 2.44)
            assert.ok(r.p.z <= -.112 + 1e-8, 'Goal given before the whole ball crossed the line')
            return true
          }
        }
      }
    }
  }
  return false
}

for (const level of levels) {
  test(level + ' gives a scoring route for all 36 practice setups', () => {
    for (const type of [FREE, VOLLEY, PENALTY, CROSS, BREAKAWAY, CORNER]) {
      for (let seed = 0; seed < 6; seed++) {
        const label = level+' '+types[type]+' setup '+seed
        if (type === CROSS || type === CORNER) {
          for (const receiver of [0,1]) {
            for (const loft of [false,true]) {
              assert.ok(canScore(type,seed,{level,receiver,loft}),label+' runner '+receiver+' header '+loft)
            }
          }
        } else assert.ok(canScore(type,seed,{level}), label)
      }
    }
  })
  for (const [round, name] of rounds.entries()) {
    test(level + ' ' + name + ' can be won outright and on the deciding penalty', () => {
      assert.equal(schedule[round].length,5)
      for (const type of schedule[round]) {
        assert.ok(canScore(type,round,{round,level}),types[type]+' unwinnable')
      }
      assert.ok(canScore(PENALTY,round+1,{round,level}))
    })
  }
}

test('Aiming away and tapping is ineffective, clean strikes still need placement', () => {
  let tap=0,clean=0
  for(let type=0;type<6;type++) for(let seed=0;seed<6;seed++) {
    for(const away of [2.65,3,3.35]) for(const y of [1.2,1.95]) {
      if(attempt(type,seed,{away,y,power:.08}).type==='Goal') tap++
      if(attempt(type,seed,{away,y}).type==='Goal') clean++
    }
  }
  console.log('216 attempts per group. Weak shots scored',tap,'and on-time shots scored',clean)
  assert.equal(tap,0)
  assert.ok(clean>0 && clean<108)
})

test('A clean free kick tops 110 km/h, timing errors and pressure change the outcome', () => {
  const clean=attempt(FREE,0,{x:-4.84,y:1.55,bend:1})
  assert.equal(clean.type,'Goal')
  assert.ok(clean.shot.speed*3.6 > 110)
  const hard=attempt(FREE,0,{x:-4.84,y:1.55,bend:1,power:1})
  assert.notEqual(hard.type,'Goal')
  const late=attempt(FREE,0,{x:-4.84,y:1.55,bend:1,time:7.6})
  assert.ok(late.shot.speed<clean.shot.speed)
  const elite=createPlay(FREE,0,0,true)
  assert.ok(elite.total<clean.s.total && timing(elite).radius<timing(clean.s).radius)
})

test('Pro gives penalties a wider release window than free kicks and rewards precise curl',()=>{
  for(const kind of [FREE,VOLLEY,PENALTY,CROSS,BREAKAWAY,CORNER]){
    const s=createPlay(kind,0)
    if(kind===VOLLEY)receivePass(s)
    const {radius,duration}=timing(s)
    const window=2*radius*duration
    const [lo,hi]=kind===FREE?[.20,.22]:kind===PENALTY?[.33,.35]:[.28,.32]
    assert.ok(window>=lo&&window<=hi,types[kind])
  }
  for(const seed of [0,1])for(const power of [.69,.74,.79]){
    const bend=seed?-1:1
    for(const target of [4.76,4.84,4.92]){
      const result=attempt(FREE,seed,{x:-target*bend,y:1.55,bend,time:2.5,power})
      assert.equal(result.type,'Goal')
    }
    const tooWide=attempt(FREE,seed,{x:-5.5*bend,y:1.55,bend,time:2.5,power})
    assert.ok(['Wide','Off the post'].includes(tooWide.type))
  }
})

test('The keeper covers a repeated free-kick target without moving the ball',()=>{
  const kick=habit=>{
    const s=createPlay(FREE,0,0,'Pro',habit)
    s.active=true
    for(let i=0;i<88;i++){
      s.aim.x=Math.max(-4.84,1.25-i*.025*5.15)
      advancePlay(s,.025)
    }
    s.aim.bend=1
    const shot=shotPath(s.c,s.a,takeShot(s,.74))
    return {end:shot.b,keeper:s.c.keeper,outcome:resolve(s.c,shot).type}
  }
  const fresh=kick(0),repeated=kick(-.8)
  assert.equal(fresh.outcome,'Goal')
  assert.equal(repeated.outcome,'Saved')
  assert.ok(repeated.keeper<fresh.keeper-.4)
  assert.deepEqual(fresh.end,repeated.end)
})

test('Low penalties towards the corners work without a feint while central strikes and taps stay saveable',()=>{
  for(const power of [.57,.68,.74,.80]){
    let goals=0
    for(let seed=0;seed<6;seed++)for(const side of [-1,1]){
      for(const x of [2.65,2.95,3.25]){
        if(attempt(PENALTY,seed,{x:x*side,y:.55,power}).type==='Goal')goals++
      }
      assert.equal(attempt(PENALTY,seed,{x:.6*side,y:.55,power}).type,'Saved')
      assert.equal(attempt(PENALTY,seed,{x:3.25*side,y:.55,power:.08}).type,'Saved')
    }
    assert.ok(goals>=24&&goals<36,'Unexpected penalty conversion at '+power+': '+goals+'/36')
  }
})

test('A late feint fools a keeper who follows the first target', () => {
  const penalty=x=>{
    const s=createPlay(PENALTY,0)
    s.active=true
    s.aim.x=x
    for(let n=0;n<22;n++)advancePlay(s,.05)
    s.aim.x=2.35
    for(let n=0;n<3;n++)advancePlay(s,.05)
    return resolve(s.c,shotPath(s.c,s.a,takeShot(s,timing(s).center))).type
  }
  assert.equal(penalty(2.35),'Saved')
  assert.equal(penalty(-2.35),'Goal')
})

test('Timing and curl decide whether the cross reaches a runner, a marker or the keeper', () => {
  const deliverAt=(time,loft=false,curve=0,passPower)=>attempt(CROSS,0,{serviceTime:time,loft,curve,passPower}).s.pass.cut?.type
  assert.equal(deliverAt(.75),undefined)
  assert.equal(deliverAt(1.25),'Intercepted')
  assert.equal(deliverAt(1.25,true),'Headed clear')
  assert.equal(deliverAt(2.8,true,-1),'Claimed')
  assert.equal(deliverAt(.75,false,0,.08),'Short cross')
  assert.equal(deliverAt(2.8,false,0,1),'Overhit cross')
})

test('Loft, curl and runner selection change a delivery in flight', () => {
  for(const type of [CROSS,CORNER]) for(const receiver of [0,1]) {
    const pass=(loft,passBend=0)=>{
      const s=createPlay(type,0)
      Object.assign(s,{loft,receiver,passBend})
      preview(s)
      return s.pass
    }
    const driven=pass(false),high=pass(true),curled=pass(true,1)
    assert.ok(high.at(.5).y>driven.at(.5).y && high.duration>driven.duration)
    assert.ok(Math.abs(curled.at(.5).z-high.at(.5).z)>.18)
    assert.ok(driven.at(1).y<1 && high.at(1).y>1.6)
    for(const path of [driven,high,curled]) {
      near(path.at(1).x,path.runner(receiver,1).x)
      assert.ok(Math.abs(path.at(1).z-path.runner(receiver,1).z)<1.23)
      for(let j=0;j<=40;j++)checkBall(path.at(j/40))
    }
  }
})

test('Both posts, crossbar, misses, keeper, wall and goals have distinct outcomes and valid rebounds', () => {
  for (const [type, target, expected] of [
    [FREE, aim(-2.5, 1.5), 'Blocked'],
    [PENALTY, aim(0, 1.2), 'Saved'],
    [PENALTY, aim(-3.72, 1.2), 'Off the post'],
    [PENALTY, aim(3.72, 1.2), 'Off the post'],
    [PENALTY, aim(3, 2.5), 'Crossbar'],
    [PENALTY, aim(4.5, 1.2), 'Wide'],
    [PENALTY, aim(3, 3.3), 'Over'],
    [FREE, aim(-4.84, 1.55, 1), 'Goal']
  ]) {
    const c = makeChance(type)
    const shot = shotPath(c, c.origin, target)
    const outcome = resolve(c, shot)
    assert.equal(outcome.type, expected)
    assert.ok(outcome.t > 0)
    if (expected === 'Blocked' || expected === 'Saved') assert.ok(outcome.t < shot.T)
    checkBall(outcome.p)
    for (const dt of [0, .03, .1, .4, 1, 1.6]) {
      const p = rebound(shot, outcome, dt)
      checkBall(p)
      if (expected === 'Goal') assert.ok(p.z < 0, 'Ball escaped through the goal mouth')
      if (expected === 'Off the post') assert.ok(p.z >= 0, 'Post deflected the shot into the net')
    }
  }
})

test('Higher power increases pace and lifts the finish, including an overhit shot', () => {
  const c = makeChance(PENALTY)
  const [soft, tap, hard] = [.36, .72, 1].map(power => shotPath(c, c.origin, aim(-3, 2.18, 0, power)))
  assert.ok(soft.speed < tap.speed && tap.speed < hard.speed)
  assert.ok(soft.T > tap.T && tap.T > hard.T)
  assert.ok(soft.at(1).y < tap.at(1).y && tap.at(1).y < hard.at(1).y)
  assert.equal(resolve(c, tap).type, 'Goal')
  assert.equal(resolve(c, hard).type, 'Over')
})

test('Spin deflects the finish in the chosen direction and leaves the vertical path alone', () => {
  const c = makeChance(FREE)
  const [left, straight, right] = [-.7, 0, .7].map(bend => shotPath(c, c.origin, aim(-2.5, 1.5, bend)))
  assert.ok(left.at(.5).x < straight.at(.5).x && straight.at(.5).x < right.at(.5).x)
  for (const path of [left, straight, right]) {
    near(path.at(1).x, path.b.x)
    near(path.at(.4).y,straight.at(.4).y)
    const direction=Math.sign(path.bend)
    let previous=0, velocity=0
    for(let j=1;j<=50;j++){
      const diff=direction*(path.at(j/50).x-straight.at(j/50).x)
      assert.ok(diff-previous>=velocity-1e-8,'Lateral motion changed direction')
      velocity=diff-previous
      previous=diff
    }
    if(direction)assert.ok(previous>1&&previous<2.5)
    near(path.at(1).y, 1.5)
    for (let i = 0; i <= 40; i++) checkBall(path.at(i / 40))
  }
})

test('Clock, green band and curl time decrease by level without resetting progress',()=>{
  const s=createPlay(FREE,0,0,'Pro')
  s.active=true
  advancePlay(s,s.total*.25)
  s.charge=.49*timing(s).duration
  let seconds=Infinity,green=Infinity,window=Infinity
  for(const level of levels){
    setLevel(s,level)
    near(s.age/s.total,.25)
    const meter=timing(s)
    near(s.charge/meter.duration,.49)
    const shot=takeShot(s,meter.center)
    s.shot=shotPath(s.c,s.a,shot)
    beginCurl(s,shot)
    assert.ok(s.total<seconds && meter.radius*meter.duration<green && s.spin.total<window)
    seconds=s.total
    green=meter.radius*meter.duration
    window=s.spin.total
  }
})

test('Early flight curl can bring a wide shot back in without jumping position or velocity',()=>{
  for(const seed of [0,1]){
    const s=createPlay(FREE,seed,0,'Pro')
    const dir=seed?-1:1
    s.aim.x=-dir*4.47
    const shot=takeShot(s,timing(s).center)
    s.shot=shotPath(s.c,s.a,shot)
    s.r=resolve(s.c,s.shot)
    s.t=-s.wind
    beginCurl(s,shot)
    assert.equal(s.r.type,'Wide')
    s.t=stepCurl(s,.8,0)
    assert.ok(s.t>0)
    const u=s.t/s.shot.T, history=s.shot.at(u)
    const before=s.shot
    turn(s,.2*dir)
    for(let i=0;i<20;i++)s.t=stepCurl(s,.33/20,dir)
    near(s.shot.at(u).x,history.x)
    near(s.shot.at(u).y,history.y)
    assert.equal(s.r.type,'Goal')
    assert.ok(s.shot.curl*dir>.85&&s.shot.curl*dir<1)
    assert.ok(s.shot.spinAt(.5)*dir>.60)
    near(before.rotationAt(u),s.shot.rotationAt(u))
    near(before.at(u-.02).x,s.shot.at(u-.02).x)
    const h=1e-5
    const dv=s.shot.at(u+h).x-2*history.x+before.at(u-h).x
    assert.ok(Math.abs(dv/h)<.001,'Ball velocity jumped')

    assert.equal(s.spin.open,false)
    const finished=s.shot
    turn(s,-dir)
    assert.equal(s.shot,finished)
  }
})

test('The opening kick on either side needs a deliberate hold to reach full curl',()=>{
  for(const seed of [0,1]){
    const s=createPlay(FREE,seed)
    const dir=s.c.s
    s.active=true
    s.aim.x-=dir*53*.115
    for(let i=0;i<50;i++)advancePlay(s,.05)
    const kick=takeShot(s,17*.05/timing(s).duration)
    s.shot=shotPath(s.c,s.a,kick)
    s.t=-s.wind
    beginCurl(s,kick)
    turn(s,.2*dir)
    assert.notEqual(s.r.type,'Goal')
    for(let i=0;i<9;i++)s.t=stepCurl(s,.05,dir)
    assert.ok(s.spin.amount*dir<.9)
    for(let i=0;i<3;i++)s.t=stepCurl(s,.05,dir)
    near(s.spin.amount*dir,1)
    assert.equal(s.r.type,'Goal')
  }
})

test('Cross curl follows screen direction on each touchline and can change the delivery point',()=>{
  for(const seed of [0,1]){
    const s=createPlay(CROSS,seed,0,'Pro')
    deliver(s,timing(s).center)
    beginCurl(s)
    s.pt=stepCurl(s,.8,0)
    const target=s.pass.b,half=s.pass.at(.5),u=s.pt/s.pass.duration,here=s.pass.at(u)
    turn(s,.64)
    near(s.pass.at(u).z,here.z)
    assert.ok((s.pass.at(1).z-target.z)*s.c.s<-.25)
    assert.ok((s.pass.at(.5).z-half.z)*s.c.s<0)
  }
})

test('Long free kicks curl more than penalties, headers and late spin',()=>{
  const deflection=(type,header=false,from=0)=>{
    const c=makeChance(type)
    const kick={...aim(0,1.5,1),turns:from?[{from,delta:1}]:[]}
    return shotPath(c,c.origin,kick,header).curl
  }
  const long=deflection(FREE),short=deflection(PENALTY)
  assert.ok(long>1.5&&long<1.75)
  assert.ok(short<.5&&short>.35)
  assert.ok(deflection(PENALTY,true)<short*.3)
  assert.ok(deflection(FREE,false,.19)<long*.75)
  const deep=makeChance(FREE,4)
  const widest=shotPath(deep,deep.origin,aim(7,1.55,1))
  assert.ok(widest.curl>long&&widest.curl<2.1)
  const c=makeChance(FREE)
  assert.equal(resolve(c,shotPath(c,c.origin,aim(-4.84,1.55))).type,'Wide')
  assert.equal(resolve(c,shotPath(c,c.origin,aim(-4.84,1.55,1))).type,'Goal')
})

test('Three levels and Pro as the default',()=>{
  assert.deepEqual(levels,['Normal','Pro','Elite'])
  assert.equal(createPlay(FREE,0).c.level,'Pro')
})

test('Both corner runners can beat their marker for headers and volleys on every setup',()=>{
  for(const level of levels)for(let seed=0;seed<6;seed++)for(let round=0;round<3;round++){
    for(const receiver of [0,1])for(const loft of [false,true]){
      const s=createPlay(CORNER,seed,round,level)
      Object.assign(s,{receiver,loft,active:true})
      const {center,duration}=timing(s)
      // Allow the runner time to reach a marked position before delivery.
      advancePlay(s,center*duration)
      while(!s.pass.duelEligible&&s.age<s.total)advancePlay(s,.1)
      const label=[level,seed,round,receiver,loft?'header':'volley'].join(' / ')
      assert.ok(s.age<s.total,label)
      deliver(s,timing(s).center)
      const pass=s.pass
      assert.equal(pass.duelEligible,true,label)
      assert.equal(pass.cut.actor,receiver)
      assert.ok(pass.cut.u>=.8)
      assert.equal(pass.cut.type,loft?'Headed clear':'Intercepted')
      const marked=pass.back
      startDuel(s)
      const dt=1/[15,24,30,60,90,120][seed]
      for(let frame=0;frame<5/dt&&s.stage==='duel';frame++){
        advanceDuel(s,dt)
        if(s.duel?.good&&s.duel.phase>=s.duel.center)tapDuel(s.duel)
      }
      assert.equal(s.stage,'serve',label)
      const win=s.pt/pass.duration
      assert.ok(win>.56&&win<=.771)
      assert.equal(pass.cut,null)
      assert.equal(pass.duelEligible,false)
      assert.equal(beatMarker(s),false,'Cannot win the same corner twice')
      // Preserve the run until the duel and match its animation on exit.
      for(const u of [0,.56])assert.deepEqual(pass.back(receiver,u),marked(receiver,u))
      assert.deepEqual(pass.back(receiver,win),pass.trail)
      for(let i=0;i<s.c.backs.length;i++)if(i!==receiver){
        assert.deepEqual(pass.back(i,1),marked(i,1))
      }
      const received=pass.back(receiver,1)
      assert.ok(received.z>pass.b.z+.5,label)
      const handoff=pass.back(receiver,1-.17/pass.duration)
      near(handoff.x,received.x)
      near(handoff.z,received.z)
      receivePass(s)
      assert.equal(s.stage,'aim')
      near(s.c.backs[receiver].x,received.x)
      near(s.c.defenders[receiver].z,received.z)
      advancePlay(s,.6)
      assert.ok(s.c.defenders[receiver].z>s.a.z)
    }
  }
})

test('Winning a marker cannot rescue a wayward corner, another interception or a keeper claim',()=>{
  for(const [type,opts,actor] of [
    [CROSS,{serviceTime:1.25},0],
    [CORNER,{serviceTime:.85,loft:false,passPower:.825},0], // Beyond the runner
    [CORNER,{serviceTime:1.95,loft:false},2], // Covering defender
    [CORNER,{serviceTime:.95,receiver:1,loft:false},0], // Wrong marker
    [CORNER,{serviceTime:1.45,loft:false,curve:-1},0], // Keeper behind the marker
    [CORNER,{serviceTime:1.75,loft:false,curve:-1},-1], // Keeper claims it directly
    [CORNER,{serviceTime:.95,receiver:1,loft:true},undefined] // Open lane
  ]){
    const {s}=attempt(type,0,opts)
    const {cut}=s.pass
    assert.equal(cut?.actor,actor)
    assert.equal(s.pass.duelEligible,false)
    s.pt=s.pass.duration*.65
    assert.equal(beatMarker(s),false)
    assert.equal(s.pass.cut,cut)
  }
})

test('A wrong second tap or a missed second beat preserves the original clearance',()=>{
  for(const doubleTap of [false,true]){
    const s=createPlay(CORNER,0)
    s.active=true
    advancePlay(s,.85)
    deliver(s,timing(s).center)
    const pass=s.pass,cut=pass.cut
    assert.ok(pass.duelEligible)
    startDuel(s)
    for(let i=0;i<120&&!s.duel.good;i++)advanceDuel(s,1/60)
    tapDuel(s.duel)
    assert.equal(s.duel.hits,1)
    if(doubleTap)tapDuel(s.duel)
    for(let i=0;i<140&&s.duel;i++)advanceDuel(s,1/60)
    assert.equal(s.stage,'serve')
    assert.equal(pass.duelLost,true)
    assert.equal(pass.duelEligible,false)
    assert.equal(pass.cut,cut)
    assert.ok(s.pt<cut.u*pass.duration)
  }
})
