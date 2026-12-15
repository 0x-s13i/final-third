import {clamp} from './football.js'

// The two taps are separate timed presses. The first beat is deliberately
// longer, giving the player a moment to read the cutaway before the tussle.
const tempos={
  Normal:{duration:[1.86,1.39],width:[.59,.51]},
  Pro:   {duration:[1.58,1.14],width:[.46,.40]},
  Elite: {duration:[1.31,.98],width:[.33,.29]}
}
function nextBeat(d){
  const {duration,width}=tempos[d.level]
  d.duration=duration[d.hits]
  // A shoulder drop is a quicker sell and a later second touch.
  const feint=d.kind==='Body feint'
  d.center=d.hits===0?(feint?.58:.71):(feint?.71:.62)
  d.radius=width[d.hits]/(2*d.duration)
  d.beat=d.hits===0?-.25:0
  d.phase=0
  d.good=false
}
// A lost dribble keeps its last pose for the result screen. Only accept
// more input while the actual challenge is on screen.
export function activeDuel(s){
  if(s?.stage==='duel')return s.duel
  if(s?.stage==='build'&&s.build.mode==='skill')return s.build.skill
  return null
}

export function newBeats(level,kind){
  const d={level,kind,hits:0,age:0,status:'playing',elapsed:0}
  nextBeat(d)
  return d
}
export function tapDuel(d){
  if(d.status!=='playing')return
  if(!d.good){d.status='lost';d.early=true;return}
  d.hits++
  if(d.hits===2)d.status='won'
  else {d.firstAt=d.age;nextBeat(d)}
}
export function advanceBeats(d,dt){
  d.age+=dt
  if(d.status==='playing'){
    d.beat+=dt
    d.phase=clamp(d.beat/d.duration)
    d.good=Math.abs(d.phase-d.center)<=d.radius
    if(d.phase>d.center+d.radius)d.status='lost'
  }else d.elapsed+=dt
}
