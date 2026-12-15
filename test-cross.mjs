import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve,shotPath} from './src/football.js'
import {advancePlay,beatMarker,createPlay,crossPlan,deliver,levels,receivePass,takeShot,timing} from './src/play.js'
import {startDuel,tapDuel,advanceDuel} from './src/duel.js'

const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)

function tussle(s,dt,win=true){
  startDuel(s)
  for(let i=0;i<5/dt&&s.duel;i++){
    advanceDuel(s,dt)
    if(win&&s.duel?.good&&s.duel.phase>=s.duel.center)tapDuel(s.duel)
  }
  assert.equal(s.stage,'serve')
  assert.equal(s.pass.duelEligible,false)
  assert.equal(beatMarker(s),false)
}

test('Marked, slightly short and slightly long crosses can be won on both wings at either post',()=>{
  for(const level of levels)for(let seed=0;seed<6;seed++)for(let round=0;round<3;round++){
    for(const receiver of [0,1])for(const loft of [false,true])for(const direction of [-1,0,1]){
      const s=createPlay(3,seed,round,level,0,.5)
      Object.assign(s,{receiver,loft,active:true,fromBuild:true})
      const {center,radius,duration}=timing(s)
      const power=center+direction*(radius+.025)
      advancePlay(s,power*duration)
      while(!crossPlan(s,power).duelEligible&&s.age<s.total)advancePlay(s,.15)
      assert.ok(s.age<s.total,[level,seed,round,receiver,loft,direction].join('/'))
      deliver(s,power)
      const pass=s.pass
      assert.equal(pass.cut.actor,receiver)
      assert.ok(pass.cut.u>=.8)
      assert.equal(pass.cut.type,loft?'Headed clear':'Intercepted')
      assert.equal(pass.quality.label,['Underhit','Clean strike','Overhit'][direction+1])
      const landing=pass.at(1)
      assert.ok(distance(landing,pass.runner(receiver,1))<1e-7)
      tussle(s,1/[15,24,30,60,90,120][seed])
      assert.equal(pass.cut,null)
      assert.ok(pass.markerBeaten)
      assert.ok(s.pt<=pass.duration-.17)
      assert.deepEqual(pass.back(receiver,s.pt/pass.duration),pass.trail)
      receivePass(s)
      assert.equal(s.stage,'aim')
      assert.ok(distance(s.a,landing)<1e-7)
      assert.equal(s.a.y,loft?1.86:.74)
      assert.ok(s.c.backs[receiver].z>s.a.z)
    }
  }
})

test('A runner can recover a cross outside normal reach, lose the duel or finish it first time',()=>{
  for(const frames of [8,9,17,18])for(const win of [false,true]){
    const s=createPlay(3,0)
    s.loft=frames===9||frames===18
    s.active=true
    advancePlay(s,frames*.05)
    const onTime=s.pass
    deliver(s,frames*.05/timing(s).duration)
    const {pass}=s,cut=pass.cut
    assert.ok(distance(onTime.b,pass.b)>1.23)
    assert.ok(pass.duelEligible)
    assert.deepEqual(pass.runner(0,0),onTime.runner(0,0))
    assert.deepEqual(pass.back(0,.16),onTime.back(0,.16))
    tussle(s,.05,win)
    if(!win){
      assert.equal(pass.cut,cut)
      assert.equal(pass.duelLost,true)
      assert.ok(s.pt<pass.duration*cut.u)
      continue
    }
    receivePass(s)
    s.aim.x=-3
    advancePlay(s,s.loft?.55:.65)
    const shot=shotPath(s.c,s.a,takeShot(s,timing(s).center),s.loft)
    assert.equal(resolve(s.c,shot).type,'Goal')
  }
})

test('Open runs, stray deliveries and additional defenders bypass the cross duel',()=>{
  for(const [age,power,loft,passBend,receiver,seed,actor] of [
    [.75,.52,false,0,0,0,undefined], // Open runner
    [.65,.52,false,0,0,0,2],         // Cover in front of the target
    [3.55,.65,false,0,1,2,0],        // Wrong marker
    [2.8,.566,true,-1,0,0,-1],       // Keeper
    [2.45,.69,false,-1,0,0,0],       // Keeper covers behind the marker
    [.75,.08,false,0,0,0,null],
    [2.8,1,false,0,0,0,null]
  ]){
    const s=createPlay(3,seed)
    Object.assign(s,{receiver,loft,passBend,active:true})
    advancePlay(s,age)
    deliver(s,power)
    assert.equal(s.pass.cut?.actor,actor)
    assert.equal(s.pass.duelEligible,false)
    s.pt=s.pass.duration*.65
    assert.equal(beatMarker(s),false)
  }
})
