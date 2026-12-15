import {setBuildLevel} from './buildup.js'
// All positions are in field metres. No random dice rolls for hits or misses.
// Player position, the timing of the kick and defensive movement determine contact.
import { clamp,blend,ease,mix,point,makeChance,sidespin } from './football.js'
const {min,max,abs,hypot,sin,cos,sign,PI}=Math
export const levels=['Normal','Pro','Elite']
function applyLevel(c,level){
  c.level=levels.includes(level)?level:level===true?'Elite':'Pro'
  c.elite=c.level==='Elite'
  c.assist=c.level==='Normal'?.5:c.level==='Pro'?.38:0
}
// Preserve elapsed fractions. Changing the setting cannot reset a clock,
// cancel a shot, spend a retry or change a ball already in motion.
export function setLevel(s,level){
  if(s.stage==='build'){
    applyLevel(s.c,level)
    setBuildLevel(s.build.move?.next||s.build,s.c.level)
    return true
  }
  if(s.stage!=='aim'&&s.stage!=='setup'&&!(s.stage==='serve'&&!s.c.pass))return false
  if(s.c.level===level)return true
  const progress=s.age/s.total
  const duration=timing(s).duration
  applyLevel(s.c,level)
  s.total=clockDuration(s)
  s.age=progress*s.total
  const scale=timing(s).duration/duration
  if(s.charge>=0)s.charge*=scale
  if(s.storedCharge!=null)s.storedCharge*=scale
  if(s.stage==='setup')preview(s)
  return true
}
export function createPlay(type,variation,round=0,level='Pro',habit=0,finishTime=0){
  const c=makeChance(type,variation,round)
  c.finishTime=finishTime
  applyLevel(c,level)
  c.start=c.keeper;c.read=0;c.habit=habit;c.pressure=0
  c.line=type===2?.22:type===4?2.35:1.15
  c.backs=c.defenders.map(d=>({...d}))
  const s={c,stage:c.pass?'setup':type===1?'serve':'aim',a:{...c.origin},cut:0,move:0,direction:0,pt:type===1?-.45:-.72,
    pass:null,shot:null,r:null,wind:c.pass||type===1?.38:type===4?.39:.7,t:0,receiver:0,loft:type===5,passBend:0,
    aim:{x:type===0?1.25*c.s:0,y:type===0?1.55:1.22,bend:0,power:0},
    replay:false,charge:-1,counted:false,active:false,age:0,total:0,loss:null}
  resetClock(s)
  if(c.pass||type===1)preview(s)
  return s
}
function clockDuration(s){
  let {c}=s,air=s.stage==='aim'&&c.wing
  const scale=c.elite?.79:c.level==='Pro'?1.24:1.5
  return (air?(s.scenario?.clock??(s.loft?2.78:3.02)):[7.8,3.02,5.4,5.1,4.45,5.4][c.type])*scale*(1-.05*c.round)+(s.stage==='aim'?c.finishTime:0)
}
export function resetClock(s){
  s.age=0
  s.total=clockDuration(s)
  s.active=s.stage==='aim'&&!!s.c.wing
  s.charge=-1
  s.c.pressure=0
}
export function timing(s){
  const {c,stage,loft,receiver}=s
  const serve=stage==='setup'
  let center=serve?(c.type===5?.665:.52)+receiver*.13+(loft?.046:0):
    c.wing?(s.scenario?.power??(loft?.55:.66)):c.type===2?.735:c.type===4?.67-.10*c.pressure:.74+.012*(s.a.z-21.4)
  let radius=(serve?.093:c.wing?.092:.088)*(c.elite?.65:1)*(1-.07*c.round)*(1-max(0,c.pressure-.6)*.42)
  // Leave room beyond green for a genuine overhit, even on a long corner.
  if(c.assist){
    // Pro puts precision into a set-piece strike, while the penalty taker
    // has extra time to place the ball without a last-second feint.
    const proBonus=serve?.032:c.wing?.053:c.type===0?.005:c.type===2?.061:.04
    radius+=c.level==='Pro'?proBonus:.134*c.assist
    center=min(center,.93-radius)
  }
  const duration=(serve?1.12:c.wing?.92:1.06)*(c.elite?.91:1+.20*c.assist)
  return {center,radius,duration}
}
export function release(s,power){
  const {center,radius}=timing(s)
  const miss=(power-center)/radius
  const clean=s.c.assist?power>=center-radius&&power<=center+radius:abs(miss)<=1
  const error=s.c.assist ? power-clamp(power,center-radius,center+radius)
    : sign(miss)*max(0,abs(miss)-.68)*radius
  const label=clean?'Clean strike':miss>1?'Overhit':'Underhit'
  return {power,miss,error,center,radius,label}
}
// Two attackers make different runs. The marker at each post steps into the
// path for a short interval, then has to turn and recover as his runner breaks.
export function crossPlan(s,power){
  const {c,age,receiver,loft,passBend:bend}=s
  const a=c.wing,side=c.s,corner=c.type===5
  const phase=age*2.16*(1-.42*c.assist)+c.seed*1.47+(.18*c.round)+(corner?1.28:0)
  const lane=i=>phase+i*3.09
  const runs=c.runners.map((p,i)=>point(p.x+side*.64*cos(lane(i)*.9),0,p.z+.87*sin(lane(i)*.79)))
  const target=runs[receiver]
  const quality=release(s,power)
  const range=hypot(target.x-a.x,target.z-a.z)
  const bias=clamp(quality.error*(1.61-.52*c.assist),-.78,.52)
  const b=blend(a,target,1+bias)
  b.y=loft?1.86:.74
  let length=hypot(a.x-b.x,a.z-b.z)
  const duration=clamp(length/((loft?15.4:19.2)*(.74+.37*power)),.52,2.37)
  const h=(loft?2.38:.92)+(range-16)*(loft?.056:.031)
  // A crosser can open their hips during the run-up to lead the runner.
  // Late spin has no such adjustment. A delivery can drift out of reach.
  const spin=sidespin(length,duration,bend,s.turns,loft?.86:.72)
  const lead=.90*spin.full*spin.initial
  const line={...b}
  b.z+=spin.lateral(1)-lead
  const at=u=>{
    let p=blend(a,line,u)
    p.y=max(.112,p.y+4*h*u*(1-u))
    p.z+=spin.lateral(u)-lead*u
    return p
  }
  const runEnd=runs.slice()
  function runner(i,u){
    const dest=runs[i],p=point(dest.x+side*.74,0,dest.z+2.27+i*.28)
    return blend(p,runEnd[i],ease(u))
  }
  // A mistimed cross gives the marker a chance to close down a stretching
  // runner. Read the ball after the curl window, then race to the drop.
  // Both the adjustment and the defender's recovery are limited in metres.
  const miss=hypot(b.x-target.x,b.z-target.z)
  const stretch=!corner&&abs(quality.miss)>1&&miss<=min(2.12,duration*2.48)
  const contest=stretch?at(1-(loft?.28:.63)/length):null
  const recovery=stretch?duration*2.32*ease(miss/1.4):0
  // The same defender motion feeds both the rendered scene and contact test.
  function back(i,u){
    let q=c.backs[i]
    if(q.post)return {...q,y:0}
    if(i<2){
      let m=runs[i],unmarked=(1+cos(lane(i)))*.5
      let laneGap=-.23+.42*c.assist+unmarked*(c.elite?1.63:2.04+.56*c.assist)
      // Stay goal-side of the runner, step onto the ball's line.
      let offset=side*(loft?.77:1.47)
      const dz=(a.z-m.z)*(abs(offset)/max(1,abs(a.x-m.x)))
      let x=m.x+offset+side*(1-ease(u))*.87
      let z=m.z+dz-laneGap-.65*(1-ease(u))
      if(i===receiver&&contest){
        const close=min(1,recovery/max(.01,hypot(contest.x-x,contest.z-z)))*ease((u-.24)/.71)
        x=mix(x,contest.x,close)
        z=mix(z,contest.z,close)
      }
      const jump=loft?.43*max(0,sin(PI*clamp((u-.79)/.315))):0
      return point(x,jump,z)
    }
    if(i===2){
      // Shield the central channel, but leave space behind the cover.
      return point(side*(6.65+1.08*sin(phase*.87)),0,(corner?4.69:8.03)+1.56*cos(phase*.98+.5)+u*.32)
    }
    return point(side*(9.7+1.2*cos(phase*.7)),0,(corner?8.4:12)+1.06*sin(phase)-1.12*u)
  }
  const keeper=u=>{
    const comesOut=clamp(-bend*1.75+(corner?.17:0),0,1)*(1-.24*c.assist)
    return point(mix(c.start+.62*side,clamp(target.x,-1.7,1.7)*.72+side*.46,ease(u)),0,1.1+ease(u)*(.32+4.9*comesOut))
  }
  const bad=miss>1.23
  const reach=.46+c.round*.036+(c.elite?.08:-.06*c.assist)
  function firstContact(start=1,skip=-1){
    for(let i=start;i<=160;i++){
      const u=i/160,p=at(u)
      for(let j=0;j<c.backs.length;j++){
        if(j===skip)continue
        const q=back(j,u)
        if(hypot(p.x-q.x,p.z-q.z)<reach&&p.y<1.93+q.y&&p.y>q.y-.12){
          return {u,p,actor:j,type:p.y>1.4?'Headed clear':'Intercepted'}
        }
      }
      const k=keeper(u)
      if(p.y<2.24&&hypot(k.x-p.x,k.z-p.z)<1.16)return {u,p,actor:-1,type:'Claimed'}
    }
    return null
  }
  let cut=firstContact()
  // The runner can only beat their own marker. Check the rest of the flight
  // from that same instant in case the keeper or another defender can cover.
  const duelEligible=(!bad||stretch)&&cut?.actor===receiver&&cut.u>=.80&&
    !firstContact(Math.round(cut.u*160),receiver)
  // Move the meeting point, never the ball. The close-up and the next
  // touch use the same location even when the runner has to change stride.
  if(duelEligible&&!corner)runEnd[receiver]=point(b.x,0,b.z)
  if(!cut&&bad)cut={u:1,p:b,actor:null,type:abs(bias)*range<=1.23?'Too much curl':bias<0?'Short cross':'Overhit cross'}
  // Shared with the duel animation so the player's feet remain planted
  // when the camera returns to the incoming ball.
  const trail=duelEligible?point(b.x+.68*side,0,b.z+.98):null
  return {a,b,at,duration,loft,bend,receiver,power,quality,cut,duelEligible,trail,back,runner,keeper,runEnd,range,rotationAt:spin.rotationAt}
}
export function beatMarker(s){
  const {pass}=s
  if(!pass?.duelEligible||!pass.cut)return false
  const start=.56,end=s.pt/pass.duration
  if(end<=start||end>=.80)return false
  const marked=pass.back
  pass.back=(i,u)=>{
    const p=marked(i,u)
    if(i!==pass.receiver||u<=start)return p
    if(u>=end)return pass.trail
    return blend(p,pass.trail,ease((u-start)/(end-start)))
  }
  pass.cut=null
  pass.duelEligible=false
  pass.markerBeaten=true
  return true
}
function service(s){
  let {c}=s,a=c.wing,b=c.origin
  const duration=hypot(b.x-a.x,b.z-a.z)/17.8
  return {a,b,loft:false,receiver:0,bend:0,duration,cut:null,power:.76,
    at(u){let p=blend(a,b,u);p.y+=6.1*u*(1-u);return p},
    back(i,u){let d=c.backs[i];return {...d,y:0,z:d.z+1.48*(1-u)}},
    runner(i,u){let p=c.runners[i];return point(p.x,0,p.z+1.75*(1-u))},
    keeper(u){return point(c.start,0,1.15)}}
}
export function preview(s){
  if(s.c.pass){
    const center=timing(s).center
    s.pass=crossPlan(s,center)
    s.a=s.pass.b
  }else {s.pass=service(s);s.a=s.c.origin}
}
export function deliver(s,power){
  s.pass=crossPlan(s,power);s.a=s.pass.b
  s.pt=-.64;s.charge=-1;s.stage='serve'
}
export function receivePass(s){
  const {c,pass}=s
  s.pt=pass.duration-.17;s.stage='aim'
  s.a={...pass.b}
  c.backs=c.backs.map((d,i)=>({...pass.back(i,1),post:d.post,y:0}))
  c.defenders=c.backs.map(x=>({...x}))
  if(c.pass)c.runners=pass.runEnd
  const k=pass.keeper(1)
  c.start=c.keeper=k.x;c.line=c.initialLine=min(k.z,s.a.z-1.36)
  if(!s.retry){s.aim.y=s.loft?1.28:1.16;s.aim.x=-sign(s.a.x)*.38}
  s.aim.power=0
  resetClock(s)
}
export function advancePlay(s,dt){
  const {c}=s
  if(!s.active)return
  s.age=min(s.total,s.age+dt)
  const f=c.pressure=clamp(s.age/s.total)
  if(s.stage==='setup'){preview(s);return}
  const cut=s.cut,speed=1-.42*c.assist
  if(c.type===4){
    // Accelerate into space. The chase converges on the most recent line,
    // so a late cut can send the defender past the striker.
    const z=c.origin.z-5.4*f-.08*abs(cut)
    s.a=point(c.origin.x*(1-.43*f)+cut,.112+.042*abs(sin(s.age*6.1)),z)
    c.trail=mix(c.trail||0,cut,1-Math.exp(-dt*2.04*speed))
    c.line=2.35+2.58*ease(f)*(1-.52*c.assist)
  }
  if(c.wing)c.line=mix(c.initialLine,2.72-.94*c.assist,ease(f))
  // Read where the player has been looking, with enough lag for a feint.
  c.read=mix(c.read,s.aim.x*(1-.64*c.assist),1-Math.exp(-dt*2.38*speed))
  const shape=c.type===4?s.a.x*c.line/s.a.z:c.type===0?c.start*.85:c.start*.76
  // The keeper has more time on a free kick to set up on the side the
  // striker has favoured. The visible starting position does the work.
  const watch=c.type===2?.285:c.type===0?.24:.218
  const history=c.type===0?.82:.22
  const target=shape+watch*c.read+.22*speed*sin(3.4*s.age*speed+c.seed)+history*speed*c.habit
  c.keeper=mix(c.keeper,clamp(target,-2.81,2.81),1-Math.exp(-dt*4.85*speed))
  c.defenders=c.backs.map((d,i)=>{
    if(d.post)return d
    if(d.wall)return {...d,x:d.x+.063*sin(s.age*1.69*speed)+.021*clamp(c.read,-3,3)}
    if(c.type===4&&d.chase){
      const dir=i===0?-c.s:c.s
      return {...d,x:c.origin.x*(1-.43*f)+(c.trail||0)+dir*mix(3.04,.18,f**1.4),z:s.a.z+mix(1,-.26,f)}
    }
    if(c.wing){
      let nearest=c.pass?i===s.receiver:i===0
      const chase=(nearest?.91:.52)*ease(f)*(1-.38*c.assist)
      // A beaten marker recovers from the runner's shoulder.
      const dest=nearest&&s.pass.markerBeaten
        ? point(s.a.x+.68*c.s,0,s.a.z+.12)
        : point(s.a.x+(nearest?.16:0),0,s.a.z-(nearest?.42:2.1))
      return {...d,...blend({...d,y:0},dest,chase)}
    }
    return {...d,x:d.x+.47*sin(1.82*s.age*speed+i),z:d.z+.28*cos(s.age*2.16*speed+i)}
  })
}
export function takeShot(s,power){
  const timingInfo=release(s,power)
  const {c}=s
  const rush=clamp((c.pressure-.62)/.38)*(1-.88*c.assist)
  const isAir=!!c.wing
  // A late strike under pressure loses pace. A weak contact drags the
  // ball towards the middle, overstriking opens the foot and lifts it.
  // Normal and Pro help keep clean shots inside the chosen post.
  // Blend the assistance out as the player moves further away from that band.
  const assist=c.assist*(1-ease(abs(timingInfo.error)/.14))
  const error=timingInfo.error*(1-.45*assist)
  const weak=clamp(-error*2.85),hard=clamp(error*4.25)
  const side=sign(s.aim.x)||c.s
  const aimX=s.aim.x-side*assist*clamp((abs(s.aim.x)-3.32)*.78,0,.34)
  const aimY=s.aim.y-assist*clamp((s.aim.y-2.13)*.78,0,.29)
  const x=aimX*(1-.52*weak)+side*(1.47*hard+.38*rush)+.22*s.move*s.direction*(1-assist)
  const y=aimY*(1-.43*weak)+1.85*hard+.42*rush
  const pace=mix(power-timingInfo.center,error,assist)
  const speed=clamp(.72+pace*1.12-.145*rush-(isAir?.035:0)*(1-assist),.04,1)
  s.aim.power=power
  return {x,y,power:speed,bend:s.aim.bend*(1-.58*weak),timingInfo}
}
