import {clamp} from './football.js'
import {beatMarker} from './play.js'
import {newBeats,advanceBeats} from './beats.js'
export {tapDuel} from './beats.js'

export function startDuel(s){
  s.stage='duel'
  s.pt=s.pass.duration*.56
  s.duel=newBeats(s.c.level)
}
export function advanceDuel(s,dt){
  const d=s.duel
  advanceBeats(d,dt)
  // Run the flight in slow motion. Return before the earliest possible
  // clearance, so a lost duel still plays out at the actual contact point.
  s.pt=s.pass.duration*(.56+.21*clamp(d.age/3.15))
  if(d.elapsed>=.58){
    if(d.status==='won')beatMarker(s)
    else{
      s.pass.duelEligible=false
      s.pass.duelLost=true
    }
    s.duel=null
    s.stage='serve'
  }
}
