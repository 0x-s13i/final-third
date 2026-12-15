import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve,shotPath} from './src/football.js'
import {advancePlay,levels,receivePass,setLevel,takeShot,timing} from './src/play.js'
import {createScenario,scenarioNames} from './src/scenarios.js'

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
function same(a,b){
  for(const key of ['x','y','z'])near(a[key],b[key])
}

test('A byline pass, two ground passes and a chip have distinct, unobstructed paths',()=>{
  assert.deepEqual(scenarioNames,['Cutback','One-two','Lofted pass'])
  for(let seed=0;seed<6;seed++){
    const [cut,one,chip]=scenarioNames.map((_,i)=>createScenario(i,seed).pass)
    assert.ok(cut.a.z<3&&cut.b.z>10)
    assert.ok(one.returnTime>0&&one.returnTime<one.duration)
    same(one.at(one.returnTime/one.duration),one.layoff)
    assert.ok((one.layoff.x-one.a.x)*(one.b.x-one.layoff.x)<0)
    assert.ok(one.a.z>one.layoff.z&&one.layoff.z>one.b.z)
    assert.ok(chip.back(0,.5).y>.35)
    assert.ok(chip.at(.5).y>chip.back(0,.5).y+2)
    assert.ok(chip.keeper(1).z>3)
    for(const pass of [cut,one,chip]){
      same(pass.at(0),pass.a)
      same(pass.at(1),pass.b)
      for(let n=0;n<=160;n++){
        const u=n/160,p=pass.at(u)
        assert.ok(p.y>=.11199)
        if(pass!==chip)assert.ok(p.y<.18)
        for(let i=0;i<4;i++){
          const d=pass.back(i,u)
          assert.ok(p.y>d.y+2||Math.hypot(p.x-d.x,p.z-d.z)>.57)
        }
      }
    }
  }
})

test('Goalkeeper, decoy and all defenders reach the shot setup continuously',()=>{
  for(let i=0;i<scenarioNames.length;i++)for(let seed=0;seed<6;seed++){
    const s=createScenario(i,seed),{pass}=s
    assert.equal(s.stage,'serve')
    assert.equal(s.active,false)
    const atHandoff=1-.17/pass.duration
    receivePass(s)
    assert.equal(s.stage,'aim')
    assert.ok(s.active)
    assert.equal(s.charge,-1)
    same(s.a,pass.b)
    same(pass.runner(0,atHandoff),s.c.runners[0])
    s.c.defenders.forEach((d,j)=>same(d,pass.back(j,atHandoff)))
    const keeper=pass.keeper(atHandoff)
    near(keeper.x,s.c.keeper)
    near(keeper.z,s.c.line)
    near(s.total,[3.18,2.96,2.82][i]*1.24)
    near(timing(s).center,[.69,.63,.65][i])
    advancePlay(s,s.total*.4)
    setLevel(s,'Elite')
    near(s.age/s.total,.4)
  }
})

test('Every scenario can be scored or defended across all 162 combinations of setup, level and round',()=>{
  for(let i=0;i<scenarioNames.length;i++)for(let seed=0;seed<6;seed++){
    for(const level of levels)for(let round=0;round<3;round++){
      const s=createScenario(i,seed,round,level)
      receivePass(s)
      const {center,duration}=timing(s)
      advancePlay(s,center*duration)
      const outcomes=new Set()
      for(let step=-10;step<=10;step++){
        s.aim.x=step*.33
        const shot=shotPath(s.c,s.a,takeShot(s,center))
        outcomes.add(resolve(s.c,shot).type)
      }
      assert.ok(outcomes.has('Goal'),[i,seed,level,round].join('/'))
      assert.ok(outcomes.has('Saved')||outcomes.has('Blocked'))
    }
  }
})
