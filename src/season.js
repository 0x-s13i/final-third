// A fictional run-in after matchday 34. United always occupy the left of
// the scoreboard (home), including the two trips away from Old Trafford.
export const START=30, TARGET=37
// IDs follow the practice menu. The league builds up to crosses (3)
// and breakaways (4), while 7–10 are the 1v1 and three supplied finishes.
export const fixtures=[
  {name:'Everton',code:'EVE',away:1,venue:'Old Trafford',
    types:[0,8,2,3,4],minutes:[48,56,68,79,89],
    story:'Everton took the lead before the break and silenced the Stretford End.'},
  {name:'Wolves',code:'WOL',away:1,venue:'Molineux',
    types:[5,4,9,3,2],minutes:[51,63,72,83,90],
    story:'Wolves have just scored on the counter, but United have a corner in front of the away end.'},
  {name:'Tottenham',code:'TOT',away:2,venue:'Tottenham Hotspur Stadium',
    types:[4,3,10,5,2],minutes:[46,54,65,77,88],
    story:'Two down at half-time, United catch Spurs high up the pitch straight from the restart.'},
  {name:'Newcastle',code:'NEW',away:2,venue:'Old Trafford',
    types:[1,2,7,4,0],minutes:[49,60,74,85,90],
    story:'Newcastle lead by two with just one half left to save United’s season.'}
]

// Scripted points and goal difference for matchdays 34–38. Brentford
// finish on 36 with a better GD than United can achieve on 36 points.
const rivals=[
  ['Fulham','FUL',[[35,-10],[36,-10],[36,-11],[39,-9],[40,-9]]],
  ['Brentford','BRE',[[33,-13],[33,-15],[34,-15],[35,-15],[36,-15]]],
  ['Nott’m Forest','NFO',[[32,-20],[33,-20],[33,-21],[33,-22],[36,-21]]],
  ['West Ham','WHU',[[31,-25],[31,-26],[34,-25],[34,-26],[35,-26]]]
]

export function newSeason(){
  return {round:0,index:0,home:0,retries:1,results:[]}
}

export function table({results}){
  // Only full-time results affect the standings, even during a replay.
  const rows=rivals.map(([name,code,days])=>{
    const [points,gd]=days[results.length]
    return {name,code,points,gd,united:false}
  })
  const united={name:'Manchester United',code:'MUN',united:true,points:START,gd:-24}
  for(const {home,away,points} of results){
    united.points+=points
    united.gd+=home-away
  }
  rows.push(united)
  // Rivals have more goals scored if tied with United on points and GD.
  return rows.sort((a,b)=>b.points-a.points||b.gd-a.gd||a.united-b.united)
    .map((row,index)=>({...row,position:16+index}))
}

export function seasonStatus(season){
  const {points,position}=table(season).find(row=>row.united)
  const needed=Math.max(0,TARGET-points)
  const remaining=fixtures.length-season.results.length
  const outcome=needed===0?'safe':needed>3*remaining?'down':'live'
  return {points,needed,remaining,position,outcome}
}

// The caller has applied the fifth shot, including any saved pending goal.
// Draws stand in league play. Never carry a pending shot into the next match.
export function finishMatch(season){
  if(seasonStatus(season).outcome!=='live')return season
  const {home,results}=season, {away}=fixtures[results.length]
  const points=home>away?3:home===away?1:0
  return {...newSeason(),round:results.length+1,results:[...results,{home,away,points}]}
}
