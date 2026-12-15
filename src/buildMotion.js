// World space in metres. The player rig looks down its local negative Z axis.
import {blend,clamp,ease,point} from './football.js'
import {skillFrame} from './skillMotion.js'

const {PI,sin,cos,atan2,hypot,max,min,round}=Math
const tau=2*PI, radius=.112
const distance=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const face=(a,b)=>atan2(a.x-b.x,a.z-b.z)
const turn=(a,b,k)=>a+atan2(sin(b-a),cos(b-a))*k
const forward=p=>atan2(p.x,p.z)
const toe=(p,yaw,lead=.44)=>point(p.x+.15*cos(yaw)-lead*sin(yaw),radius,p.z-.15*sin(yaw)-lead*cos(yaw))

// Ease into and out of a run with a long constant-speed section. The gait
// follows distance covered so it doesn't keep sprinting at the receiving end.
function travel(u){
  const margin=.14
  const ramp=x=>x*x/(2*margin*(1-margin))
  return u<margin?ramp(u):u>1-margin?1-ramp(1-u):(u-margin*.5)/(1-margin)
}
function stance(p,carrier,defender){
  return defender?face(p,carrier):forward(p)
}

// Open the hips a little in the direction of travel while still watching
// the ball. Pass the remaining sideways motion to the feet in local space.
function jockey(pose,yaw,velocity){
  if(!velocity)return yaw
  const {x,z}=velocity
  const pace=clamp(hypot(x,z)/3)
  yaw-=.45*clamp((x*cos(yaw)-z*sin(yaw))/2.6,-1,1)
  const side=clamp((x*cos(yaw)-z*sin(yaw))/2.1,-1,1)
  const drive=clamp((-x*sin(yaw)-z*cos(yaw))/3,-1,1)
  pose.shuffle={side,drive,weight:1}
  pose.run=.71*pace
  pose.lean=.34*side
  return yaw
}

// Low through balls skip on the grass. A switch to the wing has a longer
// first hop. Each bounce loses height and settles before the first touch.
function skip(t,flight,kind){
  let air=min(flight*.64,kind==='switch'?1.95:kind==='wide'? .88:kind==='through'? .33:.25)
  for(let i=0;i<3;i++){
    if(t<=air)return 4.905*t*(air-t)
    t-=air
    air*=.36
  }
  return 0
}

// A recovery run can cross a successful pass or another player's line.
// Bend it round the near shoulder, always on the same side of the relative
// path, so the marker doesn't flip direction as the attacker passes him.
function cover(p,start,end,q,from,to,u,clearance){
  const gap=distance(p,q)
  if(gap>=clearance+4.4)return
  const dx=end.x-start.x-(to.x-from.x),dz=end.z-start.z-(to.z-from.z)
  const len=hypot(dx,dz)
  if(len<.05)return
  const side=(start.x-from.x)*dz-(start.z-from.z)*dx<0?-1:1
  const nx=side*dz/len,nz=-side*dx/len
  const shift=clamp(clearance-((p.x-q.x)*nx+(p.z-q.z)*nz),0,1.45)
  const weight=ease(min(u,1-u)/.12)*(1-ease((gap-clearance)/4.4))
  p.x+=shift*weight*nx
  p.z+=shift*weight*nz
}

export function buildFrame(b){
  const m=b.move,r=m?.route,carry=r?.kind==='dribble'
  const switching=r?.finish===1&&b.carrier!==0&&!m.intercept
  const from=b.attack[b.carrier],origin=toe(from,forward(from))
  const to=m?.attack[r.to],cut=m?.intercept
  const target=!m?origin:cut?point(cut.p.x,radius,cut.p.z):toe(to,forward(to))
  const t=m?clamp(m.t,0,m.duration):0
  const strike=m?min(.22,m.duration*.3):0
  const angle=face(origin,target)
  const plant=m&&!carry?point(origin.x-.15*cos(angle)+.44*sin(angle),0,origin.z+.15*sin(angle)+.44*cos(angle)):from
  let ball=origin,roll=0

  function actor(p,i,defender){
    const passer=!defender&&i===b.carrier&&!carry
    const dribbler=!defender&&i===b.carrier&&carry
    const intercept=defender&&i===cut?.actor
    let yaw=stance(p,from,defender)
    const cadence=defender?10.8:5.6
    const pose={ready:true,run:defender?0:.16,phase:b.elapsed*cadence+i*2.14}
    if(defender)yaw=jockey(pose,yaw,b.velocity?.[i])
    if(!m)return {p,yaw,pose}
    const dest=defender?m.defense[i]:m.attack[i]
    const end=intercept?face(dest,from):stance(dest,to,defender)
    let start=passer?plant:p
    const pressing=defender&&!cut&&distance(p,from)<2.5
    const delay=passer?strike:pressing?.18:0
    const burst=dribbler&&m.skillExit
    const d=distance(start,dest),speed=d/(m.duration-delay)
    const u=clamp((t-delay)/(m.duration-delay))
    const v=burst?u+clamp(5.4/speed-1,0,.85)*u*(1-u):travel(u)
    const run=clamp(min(burst?1:u,1-u)/.14)*clamp(burst?1:speed/4.5)
    let heading=face(start,dest)
    if(burst)yaw=heading
    if(passer){
      // The right instep meets the stationary ball at kick frame .58.
      const k=ease(t/strike)
      start=blend(from,plant,k)
      yaw=turn(yaw,angle,k)
      pose.kick=clamp(.58+(t-strike)*.58/strike)
    }
    const pos=blend(start,dest,v)
    // On a switch, loft the ball over No.10 and curve the passer's run
    // around him as they attack different posts.
    if(switching&&passer)pos.z-=.67*sin(PI*v)**2
    const entry=1-ease(u/.19)
    if(pose.shuffle){
      pose.shuffle.weight=entry
      pose.lean*=entry
    }
    pose.run=defender?max(entry*pose.run,run):.16+.84*run
    // A retreating marker can backpedal at jogging pace. Reserve a full
    // turn for sprints, otherwise defenders spin around on short passes.
    const retreat=defender&&speed<3.9&&cos(heading-yaw)<-.32
    if(retreat)heading+=PI
    pose.phase+=retreat?-2*cadence*t-d*v*.36:d*v*(defender?.36:1.28)
    if(dribbler&&d>.5){
      // Drop a shoulder, move half a step sideways, then cut back inside.
      const side=dest.x>p.x?1:-1
      const sway=side*.48*sin(tau*v)*sin(PI*v)
      pos.x+=sway*cos(heading)
      pos.z-=sway*sin(heading)
      heading-=side*.22*cos(tau*v)*sin(PI*v)
      pose.lean=-sway*.88
    }
    const steer=ease(u/(defender?.32:.2))*clamp(d/.85)
    yaw=turn(turn(yaw,heading,steer),end,ease((u-.7)/.3))
    if(dribbler){
      // Push with the right boot every full stride. The player closes on
      // the ball between touches, instead of sliding it along at one speed.
      const steps=round(d/3.4)*v,q=steps%1
      pose.phase=steps*tau
      const push=3.65*q*(1-q)**2
      ball=toe(pos,yaw,.44+.11*run+push)
      ball.y+=.055*max(0,sin(tau*q))
      if(cut&&!m.skillApproach)ball=blend(ball,target,ease((u-.8)/.2))
      roll=(d*v+push)/radius
    }else if(defender&&!cut){
      const runs=pressing&&r.kind==='pass'?b.attack:m.attack
      for(let j=0;j<attack.length;j++){
        cover(pos,p,dest,attack[j].p,b.attack[j],runs[j],u,pressing?.63:.79)
      }
      // A marker must go around the same shoulder of the dribbler and ball.
      if(!pressing||m.skillExit)cover(pos,p,dest,ball,carry?from:origin,carry?to:target,u,.74)
    }
    return {p:pos,yaw,pose}
  }

  if(m&&!carry){
    const flight=m.duration-strike,live=max(0,t-strike)
    const u=live/flight,v=u*(1+.17*(1-u))
    ball=blend(origin,target,v)
    ball.y+=skip(live,flight,switching?'switch':r.kind)
    roll=distance(origin,target)*v/radius
  }
  const attack=b.attack.map((p,i)=>actor(p,i,false))
  const defense=b.defense.map((p,i)=>actor(p,i,true))
  const frame={attack,defense,ball,roll}
  return b.skill?skillFrame(b,frame):frame
}
