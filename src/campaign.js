import {fixtures,seasonStatus,table,TARGET,START} from './season.js'

const pts=n=>n+(n===1?' point':' points')
const left=n=>n+(n===1?' game':' games')

// Live score, not banked points. This also covers the last chance and a
// possible retry, before the player accepts the score at full time.
export function matchStakes({needed,remaining},game,score,used){
  const deficit=game.away-score
  const minimum=needed-3*(remaining-1)
  const draw=minimum===1||needed===1
  if(used>=game.types.length){
    if(deficit>0)return minimum>0?'United are going down':'Defeat  ·  0 points'
    if(!deficit&&minimum>1)return 'A draw sends United down'
    if(deficit<=0&&needed<=(deficit<0?3:1))return 'United are staying up!'
    return deficit<0?'Victory  ·  +3 points':'Draw  ·  +1 point'
  }
  if(deficit<0)return needed<=3?'Staying up as it stands':'Leading  ·  +3 as it stands'
  if(!deficit){
    if(needed===1)return 'This draw keeps United up'
    if(minimum>1)return remaining===1?'Only a win keeps United up':'Only a win keeps United alive'
    if(needed<=3)return 'One more goal for safety'
    return 'Level  ·  +1 as it stands'
  }
  if(minimum>1||draw){
    const goals=deficit+(draw?0:1)
    return goals+(goals===1?' goal':' goals')+' to '+(remaining===1||needed===1?'stay up':'stay alive')
  }
  if(used===4&&deficit===1)return 'Last chance to rescue a point'
  return pts(needed)+' needed from '+remaining+(remaining===1?' match':' matches')
}

function briefing({outcome,points,needed,remaining},match){
  if(outcome==='safe'){
    if(remaining)return 'Safe with a game to spare. The travelling end at Spurs is still singing. United will play Premier League football next season.'
    const last=match.results[match.results.length-1]
    return last.points===1?'The final whistle goes at Old Trafford. That equaliser was enough. Manchester United stay in the Premier League.':
      'The Stretford End erupts. United were bottom with four to play. You’ve kept them in the Premier League.'
  }
  if(outcome==='down'){
    if(remaining)return 'Even a perfect finish would leave United on '+(points+remaining*3)+' points. The fight for survival is over.'
    if(points===TARGET-1)return 'Level with Brentford on points, beaten on goal difference. Manchester United drop to the Championship.'
    return 'The whistle goes at Old Trafford. United finish '+pts(needed)+' short and drop to the Championship.'
  }
  const game=fixtures[match.round]
  const demand=needed-3*(remaining-1)
  let target=pts(needed)+' from '+left(remaining)+' will keep United up.'
  if(demand>1)target=remaining===1?'Win this match to stay up. Anything less means relegation.':'United must win here to stay in the race.'
  else if(demand===1)target=remaining===1?'A draw will keep United up.':'United need at least a draw here.'
  else if(needed<=3)target='A win here guarantees safety.'
  return game.story+' '+target
}

export function seasonPanel(match,report,score,hint,sound){
  const status=seasonStatus(match)
  const {position,points,remaining,needed,outcome}=status
  const over=outcome!=='live', last=match.results[match.round-1]
  const game=fixtures[report?match.round-1:match.round]
  const title=!report?'The Great Escape':over?(outcome==='safe'?'Staying up!':'Relegated'):'Full time'
  const headline=report?'MUN  '+last.home+' – '+last.away+'  '+game.code:game.venue
  const result=report?['Defeat','Draw','','Win'][last.points]+'  ·  +'+pts(last.points):'Match '+(match.round+1)+' of 4'
  const standings=table(match)
  const rows=standings.map(team=>
    '<tr class="'+(team.united?'ourRow':'')+'"><td>'+team.position+'</td><th scope="row">'+team.name+'</th><td>'+team.gd+'</td><td>'+team.points+'</td></tr>').join('')
  const games=fixtures.map((f,i)=>{
    const r=match.results[i],active=!over&&i===match.round
    const tag=r?['L','D','','W'][r.points]:active?(report?'Next':'Live'):''
    const goals=r?r.home+' – '+r.away:active&&!report?score+' – '+f.away:'—'
    return '<div class="fixture '+(active?'upNext':'')+'"><span>'+(35+i)+'</span><b>'+f.name+' <small>'+(f.venue==='Old Trafford'?'H':'A')+'</small></b><span>'+goals+'</span><strong class="form '+tag+'">'+tag+'</strong></div>'
  }).join('')
  const hook=over?(outcome==='safe'?'Safety secured':'Season over'):report?'Up next  /  '+fixtures[match.round].venue:'Relegation watch'
  const line=standings.find(team=>team.position===17)
  const race=line.united?'United sit just above the drop zone.':line.name+' hold 17th on '+line.points+' points.'
  const text=report?briefing(status,match):race+' '+(match.index===0&&match.pending==null?game.story:
    matchStakes(status,game,score,match.index+Number(match.pending!=null))+'.')
  const action=over?'New season':report?'Next match':'Resume'
  return '<div class="row mast"><div><div class="caption">Manchester United &nbsp; / &nbsp; Matchday '+(34+match.round+Number(!report))+'</div><h1>'+title+'</h1></div>'+
    '<div class="scoreline"><h2>'+headline+'</h2><span>'+result+'</span></div></div>'+
    '<div class="seasonSummary"><b>'+position+'th</b><span>'+points+' / '+TARGET+' pts</span><div class="runMeter"><i style="width:'+Math.min(100,(points-START)*100/(TARGET-START))+'%"></i></div><span>'+(over?(outcome==='down'?pts(needed)+' short':'Safe'):pts(needed)+' to safety')+'</span></div>'+
    '<div class="cols"><div><div class="caption">Standings after '+(34+match.round)+' games</div>'+
    '<table><thead><tr><th>#</th><th>Club</th><th>GD</th><th>Pts</th></tr></thead><tbody>'+rows+'</tbody></table></div>'+
    '<div><div class="caption">The run-in</div><div class="fixtures">'+games+'</div></div></div>'+
    '<div class="nextStory"><div class="caption">'+hook+'</div><p>'+text+'</p></div>'+
    '<div class="bar">'+hint('Enter',action)+(report?hint('K','Cup run'):hint('B','Close table'))+hint('M',sound)+'</div>'
}
