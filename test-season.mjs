import assert from 'node:assert/strict'
import {test} from 'node:test'
import {matchStakes} from './src/campaign.js'
import {types} from './src/football.js'
import {scenarioNames} from './src/scenarios.js'
import {START,TARGET,fixtures,newSeason,finishMatch,table,seasonStatus} from './src/season.js'

function play(...goals){
  return goals.reduce((season,home)=>finishMatch({...season,home}),newSeason())
}

test('United start bottom with seven points to find in four matches',()=>{
  const season=newSeason()
  assert.deepEqual(seasonStatus(season),{points:30,needed:7,remaining:4,position:20,outcome:'live'})
  assert.deepEqual(table(season).map(row=>[row.position,row.code,row.points]),[
    [16,'FUL',35],[17,'BRE',33],[18,'NFO',32],[19,'WHU',31],[20,'MUN',30]
  ])
  assert.equal(season.retries,1)
  assert.deepEqual(fixtures.map(f=>[f.code,f.away]),[['EVE',1],['WOL',1],['TOT',2],['NEW',2]])
  const names=[...types,'Build-up','1v1',...scenarioNames]
  for(const f of fixtures){
    assert.equal(new Set(f.types).size,5)
    assert.equal(f.types.length,5)
    assert.ok(f.types.every(type=>names[type]))
    assert.equal(f.minutes.length,5)
    assert.ok(f.minutes.every((m,i)=>m>(f.minutes[i-1]||45)&&m<=90))
  }
  const played=fixtures.flatMap(f=>f.types.map(i=>names[i]))
  assert.deepEqual(new Set(played),new Set([...types,'1v1',...scenarioNames]))
  assert.equal(played.filter(kind=>['Cross','Breakaway'].includes(kind)).length,7)
})

test('five chances settle the score, reset the retry and never carry a pending shot',()=>{
  const before={...newSeason(),home:1,retries:0,index:5,pending:1}
  assert.deepEqual(table(before),table(newSeason()))
  const next=finishMatch(Object.freeze(before))
  assert.deepEqual(next,{round:1,index:0,home:0,retries:1,results:[{home:1,away:1,points:1}]})
  assert.equal(before.results.length,0)
  assert.deepEqual(seasonStatus(next),{points:31,needed:6,remaining:3,position:19,outcome:'live'})
  assert.deepEqual(play(1,0,3).results.map(result=>result.points),[1,0,3])
})

test('the final day can call for a draw or a win, and a point can keep United up',()=>{
  assert.equal(seasonStatus(play(2,2,0)).needed,1)
  assert.equal(seasonStatus(play(2,2,0,2)).outcome,'safe')
  assert.equal(seasonStatus(play(2,2,0,1)).outcome,'down')
  assert.equal(seasonStatus(play(2,1,0)).needed,3)
  assert.equal(seasonStatus(play(2,1,0,2)).outcome,'down')
  assert.equal(seasonStatus(play(2,1,0,3)).outcome,'safe')
})

test('stop as soon as survival is clinched or impossible, including across a reload',()=>{
  const safe=play(2,2,2),down=play(0,0)
  assert.deepEqual(seasonStatus(safe),{points:37,needed:0,remaining:1,position:17,outcome:'safe'})
  assert.deepEqual(seasonStatus(down),{points:30,needed:7,remaining:2,position:20,outcome:'down'})
  for(const season of [safe,down]){
    const restored=JSON.parse(JSON.stringify(season))
    assert.deepEqual(finishMatch(restored),season)
    assert.deepEqual(seasonStatus(restored),seasonStatus(season))
  }
})

test('every possible scoreline supports the fixed safety target and early verdicts',()=>{
  let paths=0
  function check(results,verdict){
    const season={results},status=seasonStatus(season)
    const points=START+results.reduce((sum,r)=>sum+r.points,0)
    const final=results.length===fixtures.length
    assert.equal(status.points,points)
    assert.equal(status.remaining,fixtures.length-results.length)
    if(verdict)assert.equal(status.outcome,verdict)
    if(status.outcome!=='live'){
      assert.equal(status.position<=17,status.outcome==='safe')
      verdict=status.outcome
    }
    if(final){
      assert.equal(status.outcome,points>=TARGET?'safe':'down')
      assert.equal(status.position<=17,points>=TARGET)
      paths++
      return
    }
    // Explore even the unplayed matches to check that an early verdict
    // could never be reversed by the remaining results.
    const {away,types}=fixtures[results.length]
    for(let home=0;home<=types.length;home++){
      const points=home===away?1:home>away?3:0
      check([...results,{home,away,points}],verdict)
    }
  }
  check([])
  assert.equal(paths,1296)
})

test('live instructions distinguish clinching safety from needing a result to survive',()=>{
  const message=(season,score,used)=>matchStakes(seasonStatus(season),fixtures[season.round],score,used)
  const spurs=play(2,2),drawEnough=play(2,2,0),winOnly=play(2,1,0)
  assert.match(message(spurs,0,0),/2 goals to stay up/)
  assert.doesNotMatch(message(spurs,1,5),/going down/)
  assert.match(message(drawEnough,1,4),/1 goal to stay up/)
  assert.match(message(drawEnough,2,4),/draw keeps United up/)
  assert.match(message(drawEnough,2,5),/staying up/)
  assert.match(message(winOnly,0,0),/3 goals to stay up/)
  assert.match(message(winOnly,2,4),/Only a win/)
  assert.match(message(winOnly,2,5),/sends United down/)
  assert.match(message(winOnly,3,5),/staying up/)
})
