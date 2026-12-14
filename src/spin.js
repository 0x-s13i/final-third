// Arrows aim before the release. A fresh press during the run-up or early
// flight bends the shot. Each entry records only the change in spin, so a
// new input cannot move the part of the ball's path already travelled.
import {clamp,shotPath,resolve} from './football.js'
import {crossPlan} from './play.js'

const afterContact={Normal:.55,Pro:.43,Elite:.34}

export function beginCurl(s,aim=null){
  const pass=!aim
  const run=pass?-s.pt:s.wind
  const after=afterContact[s.c.level]??afterContact.Pro
  const flight=pass?s.pass.duration:s.shot.T
  s.spin={pass,aim,turns:[],amount:0,flight,run,after,total:run+after,age:0,
    // Slow down only the opening metres. The ball accelerates back to
    // regular match time before reaching the wall or the goalkeeper.
    travel:Math.min(flight*(pass?.16:.21),after*.50),open:true}
}

export function turn(s,amount){
  const spin=s.spin
  if(!spin?.open||s.replay||s.counted)return
  const next=clamp(spin.amount+amount,-1,1)
  const delta=next-spin.amount
  if(!delta)return
  const from=(spin.pass?s.pt:s.t)/spin.flight
  // At either touchline the camera faces infield, so screen-right on
  // the right flank bends towards the goal line, and vice versa.
  const sign=spin.pass?-s.c.s:1
  if(from>0)spin.turns.push({from,delta:sign*delta})
  spin.amount=next
  if(spin.pass){
    s.pass=crossPlan({...s,stage:'setup',passBend:next*sign,turns:spin.turns},s.pass.power)
    s.a=s.pass.b
  }else{
    const kick={...spin.aim,bend:next,turns:spin.turns}
    s.shot=shotPath(s.c,s.a,kick,!!s.pass?.loft)
    s.r=resolve(s.c,s.shot)
  }
}

export function stepCurl(s,dt,direction){
  const spin=s.spin
  const remaining=spin.total-spin.age
  const used=Math.min(dt,remaining)
  if(direction)turn(s,direction*used*(spin.pass?1.76:1.45))
  spin.age+=used
  if(remaining<=dt+1e-9)spin.open=false
  if(spin.age<spin.run)return spin.age-spin.run
  // Ramp back up to match speed without a jump at the end of control.
  const p=clamp((spin.age-spin.run)/spin.after)
  const speed=spin.pass?.95:1
  const mean=spin.travel/spin.after
  const ramp=Math.min(.34,1.35*mean)
  const base=(mean-speed*ramp/2)/(1-ramp/2)
  const tail=Math.max(0,p-1+ramp)
  return spin.after*(base*p+(speed-base)*tail*tail/(2*ramp))+(dt-used)*speed
}
