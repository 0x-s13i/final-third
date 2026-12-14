import {clamp} from './football.js'
import {beatMarker} from './play.js'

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
  d.center=d.hits===0?.71:.62
  d.radius=width[d.hits]/(2*d.duration)
  d.beat=d.hits===0?-.25:0
  d.phase=0
  d.good=false
}
export function startDuel(s){
  s.stage='duel'
  s.pt=s.pass.duration*.56
  s.duel={level:s.c.level,hits:0,age:0,status:'playing',elapsed:0}
  nextBeat(s.duel)
}
export function tapDuel(d){
  if(d.status!=='playing')return
  if(!d.good){d.status='lost';d.early=true;return}
  d.hits++
  if(d.hits===2)d.status='won'
  else nextBeat(d)
}
export function advanceDuel(s,dt){
  const d=s.duel
  d.age+=dt
  // Run the flight in slow motion. Return before the earliest possible
  // clearance, so a lost duel still plays out at the actual contact point.
  s.pt=s.pass.duration*(.56+.21*clamp(d.age/3.15))
  if(d.status==='playing'){
    d.beat+=dt
    d.phase=clamp(d.beat/d.duration)
    d.good=Math.abs(d.phase-d.center)<=d.radius
    if(d.phase>d.center+d.radius)d.status='lost'
  }else{
    d.elapsed+=dt
    if(d.elapsed<.58)return
    if(d.status==='won')beatMarker(s)
    else{
      s.pass.duelEligible=false
      s.pass.duelLost=true
    }
    s.duel=null
    s.stage='serve'
  }
}
