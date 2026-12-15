import assert from 'node:assert/strict'
import {test} from 'node:test'
import {tapDuel} from './src/beats.js'
import {advanceBuild,newBuild,newOneOnOne,playRoute,setBuildLevel} from './src/buildup.js'
import {buildFrame} from './src/buildMotion.js'
import {createPlay,levels,receivePass,setLevel} from './src/play.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
function sameSpot(a,b){
  near(a.x,b.x)
  near(a.z,b.z)
}

test('Practice starts on halfway and alternates sides with three different openings',()=>{
  const b=newBuild()
  assert.equal(b.base[b.carrier].z,52.5)
  assert.deepEqual(b.routes.map(r=>r.kind),['pass','dribble','pass'])
  for(let i=0;i<3;i++){
    const a=newBuild(i),mirror=newBuild(i+3)
    assert.equal(a.count,[3,2,3][i])
    assert.equal(a.style,mirror.style)
    assert.equal(a.carrier,mirror.carrier)
    assert.equal(a.side,-mirror.side)
    assert.notEqual(a.style,newBuild(i,1).style)
  }
})

test('All 756 routes lead to playable finishes and carry the ball continuously across decisions',()=>{
  const count={1:0,3:0,4:0}
  function visit(start){
    for(const index of [0,1,2]){
      const b=structuredClone(start)
      const r=b.routes[index]
      assert.equal(r.kind==='dribble',r.to===b.carrier)
      for(let t=0;!r.open&&t<55;t++)advanceBuild(b,.04)
      assert.ok(r.open,'A chosen lane must open in time')
      b.selected=index
      playRoute(b)
      const m=b.move
      assert.equal(m.intercept,null)
      const arrival=buildFrame({...b,move:{...m,t:m.duration}})
      for(let step=1;step<=5;step++){
        assert.equal(advanceBuild(b,m.duration/6),undefined)
        const {attack,defense,ball}=buildFrame(b)
        for(const actor of [...attack,...defense])assert.ok(Number.isFinite(actor.p.x+actor.p.z+actor.yaw))
        assert.ok(Number.isFinite(ball.x+ball.z)&&ball.y>.10)
      }
      const outcome=advanceBuild(b,m.duration/6+.001)
      if(r.finish){
        assert.equal(outcome,'finish')
        assert.equal(advanceBuild(b,.1),undefined)
        assert.ok(b.extra>=0&&b.extra<=.8)
        const {c,stage}=createPlay(r.finish,r.finishSeed,0,b.level)
        sameSpot(arrival.attack[r.to].p,c.wing||c.origin)
        if(r.to){
          assert.equal(Math.sign(c.wing.x),index===0?-1:1)
          if(r.to===b.carrier){
            assert.equal(r.name,'Down the line')
            assert.equal(r.finish,3)
            assert.equal(stage,'setup')
          }else if(r.finish===1){
            assert.equal(r.name,'Set up volley')
            assert.equal(stage,'serve')
          }
        }
        count[r.finish]++
      }else{
        assert.equal(outcome,'phase')
        assert.equal(b.carrier,r.to)
        const next=buildFrame(b)
        sameSpot(arrival.ball,next.ball)
        for(const side of ['attack','defense']){
          next[side].forEach((actor,i)=>sameSpot(actor.p,arrival[side][i].p))
        }
        visit(b)
      }
    }
  }
  for(const level of levels)for(const variant of [0,1])for(let seed=0;seed<6;seed++){
    visit(newBuild(seed,variant,level))
  }
  assert.deepEqual(count,{1:252,3:252,4:252})
})

test('Staying wide on either wing gives the same player full control of the cross',()=>{
  for(let seed=0;seed<6;seed++)for(const side of [-1,1]){
    const b=newBuild(seed)
    while(b.mode==='choose'){
      b.selected=side<0?0:2
      const lane=b.routes[b.selected]
      while(!lane.open&&b.age<3)advanceBuild(b,.05)
      assert.ok(lane.open)
      if(b.phase>0)assert.equal(lane.kind,'dribble')
      playRoute(b)
      advanceBuild(b,b.move.duration)
    }
    const r=b.move.route
    assert.equal(r.to,b.carrier)
    assert.equal(r.name,'Down the line')
    const cross=createPlay(r.finish,r.finishSeed)
    assert.equal(cross.stage,'setup')
    assert.equal(cross.c.s,side)
    assert.equal(cross.c.runners.length,2)
    sameSpot(cross.pass.a,r.p)
  }
})

test('Defenders leave a way through, punish marked runs and tackle on timeout',()=>{
  const outcomes=new Set()
  for(const level of levels)for(let seed=0;seed<6;seed++){
    const b=newBuild(seed,0,level)
    b.selected=b.routes.findIndex(r=>!r.open)
    playRoute(b)
    const m=b.move
    assert.ok(m.intercept)
    playRoute(b)
    assert.equal(b.move,m)
    if(m.route.kind==='dribble'){
      assert.equal(advanceBuild(b,m.duration),'skill')
      advanceBuild(b,3)
      assert.equal(b.skill.status,'lost')
      assert.equal(advanceBuild(b,.75),'lost')
    }else{
      assert.equal(advanceBuild(b,m.duration),'lost')
      const frame=buildFrame(b)
      sameSpot(frame.ball,frame.defense[m.intercept.actor].p)
    }
    assert.equal(advanceBuild(b,.1),undefined)
    outcomes.add(b.lost)

    const idle=newBuild(seed,0,level)
    while(idle.age+.05<idle.total){
      assert.ok(idle.routes.some(r=>r.open))
      advanceBuild(idle,.05)
    }
    assert.equal(advanceBuild(idle,.06),'move')
    assert.equal(advanceBuild(idle,1),'lost')
    assert.equal(idle.lost,'Tackled')
  }
  assert.deepEqual(outcomes,new Set(['Tackled','Intercepted']))
})

test('Changing level preserves the clock fraction, positions and any pass in flight',()=>{
  const b=newBuild()
  advanceBuild(b,1.53)
  const share=b.age/b.total,defense=b.defense
  setBuildLevel(b,'Elite')
  near(b.age/b.total,share)
  b.defense.forEach((p,i)=>sameSpot(p,defense[i]))
  b.selected=b.routes.findIndex(r=>r.open)
  playRoute(b)
  advanceBuild(b,.4)
  const moving=buildFrame(b)
  setLevel({stage:'build',build:b,c:{}},'Normal')
  assert.deepEqual(buildFrame(b),moving)
  assert.equal(advanceBuild(b,b.move.duration),'phase')
  assert.equal(b.level,'Normal')
})

test('Clean exchanges earn time only for the final strike',()=>{
  function run(delay){
    const b=newBuild()
    while(b.mode==='choose'){
      advanceBuild(b,delay*b.total)
      const best=Math.max(...b.routes.map(r=>r.quality))
      b.selected=b.routes.findIndex(r=>r.quality===best)
      playRoute(b)
      advanceBuild(b,b.move.duration)
    }
    return b.extra
  }
  const extra=run(0)
  assert.ok(extra>run(.9))
  for(const finish of [1,3,4]){
    const standard=createPlay(finish,0),earned=createPlay(finish,0,0,'Pro',0,extra)
    if(finish!==4){
      near(standard.total,earned.total)
      receivePass(standard)
      receivePass(earned)
    }
    near(earned.total-standard.total,extra)
  }
})


test('A clean 1v1 keeps the original runner, ball and selected finish across both camera cuts',()=>{
  for(const level of levels)for(let seed=0;seed<6;seed++){
    const b=newOneOnOne(seed,level)
    const r=b.routes[b.selected],from=b.carrier
    assert.equal(r.kind,'dribble')
    assert.ok(!r.open)
    playRoute(b)
    const m=b.move,approach=buildFrame({...b,move:{...m,t:m.duration}})
    assert.equal(advanceBuild(b,m.duration),'skill')
    sameSpot(buildFrame(b).ball,approach.ball)
    const d=b.skill
    assert.equal(d.actor,r.blocker)
    for(const beat of [1,2]){
      while(!d.good&&d.status==='playing')advanceBuild(b,1/24)
      assert.equal(d.good,true)
      tapDuel(d)
      assert.equal(d.hits,beat)
    }
    assert.equal(d.status,'won')
    const trick=buildFrame({...b,skill:{...d,elapsed:.72,age:d.age+.72}})
    assert.equal(advanceBuild(b,.72),'burst')
    assert.equal(b.skill,null)
    assert.equal(b.move.intercept,null)
    assert.equal(b.carrier,from)
    assert.equal(b.move.route,r)
    assert.equal(b.move.route.finish,4)
    const exit=buildFrame(b)
    sameSpot(exit.ball,trick.ball)
    for(const group of ['attack','defense'])exit[group].forEach((p,i)=>sameSpot(p.p,trick[group][i].p))
    assert.equal(advanceBuild(b,b.move.duration),'finish')
    assert.equal(advanceBuild(b,.5),undefined)
    assert.ok(b.extra>0&&b.extra<=.8)
  }
})

test('Marked dribbles can chain across phases without spending a second chance',()=>{
  const outcomes=new Set(),moves=new Set()
  for(const level of levels)for(let seed=0;seed<6;seed++)for(const variant of [0,1]){
    const b=newBuild(seed,variant,level)
    for(let n=0;n<b.count;n++){
      b.selected=b.routes.findIndex(r=>r.kind==='dribble')
      const route=b.routes[b.selected]
      while(route.open&&b.age<b.total-.1)advanceBuild(b,.04)
      assert.ok(!route.open)
      playRoute(b)
      assert.equal(advanceBuild(b,b.move.duration),'skill')
      const d=b.skill
      moves.add(d.kind)
      const dt=1/[15,24,30,60,90,120][seed]
      while(d.status==='playing'){
        advanceBuild(b,dt)
        if(d.good)tapDuel(d)
      }
      assert.equal(d.status,'won')
      assert.equal(advanceBuild(b,.75),'burst')
      const result=advanceBuild(b,b.move.duration)
      assert.equal(result,n+1===b.count?'finish':'phase')
      if(result==='phase')assert.equal(b.carrier,route.to)
      else outcomes.add(route.finish)
    }
  }
  assert.deepEqual(moves,new Set(['Step-over','Body feint']))
  assert.deepEqual(outcomes,new Set([4,3]))
})

test('A missed second beat and a late decision cannot restart a take-on',()=>{
  for(const level of levels){
    const b=newOneOnOne(0,level)
    while(b.age+.1<b.total){
      advanceBuild(b,.04)
      assert.ok(b.routes.some(r=>r.open))
    }
    assert.equal(advanceBuild(b,.2),'move')
    assert.equal(advanceBuild(b,1),'lost')
    assert.equal(b.skill,null)

    const attempt=newOneOnOne(1,level)
    playRoute(attempt)
    advanceBuild(attempt,attempt.move.duration)
    const d=attempt.skill
    while(!d.good)advanceBuild(attempt,.03)
    tapDuel(d)
    tapDuel(d)
    assert.equal(d.status,'lost')
    assert.ok(d.early)
    assert.equal(advanceBuild(attempt,1),'lost')
    assert.equal(attempt.lost,'Tackled')
    assert.equal(advanceBuild(attempt,1),undefined)
  }
})
