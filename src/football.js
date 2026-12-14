// Positions are in metres, with the goal mouth at z = 0.
export const types=['Free kick','Volley','Penalty','Cross','Breakaway','Corner']
export const rounds=['Quarter-final','Semi-final','Final']
export const schedule=[[0,1,2,3,4],[4,5,0,1,2],[3,0,4,5,1]]
export const opponents=['ALB','NTH','BAY']
export const mins=[[18,37,56,74,89],[9,31,50,78,90],[26,45,62,82,90]]
const {max,min,sin,cos,abs,hypot,sign,PI}=Math
export const clamp=(n,a=0,b=1)=>min(b,max(a,n))
export const ease=n=>clamp(n)**2*(3-2*clamp(n))
export const mix=(a,b,t)=>a+(b-a)*t
export const point=(x,y,z)=>({x,y,z})
export const blend=(a,b,t)=>point(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t))
export function makeChance(type,seed=0,round=0){
  let s=seed%2?-1:1,k=Math.floor(seed/2)%3
  let origin=point(-s*[4.8,8.2,2.5][k],.112,[21.4,22.8,25][k])
  let runners=[],defenders=[],wing=null
  let keeper=.86*s
  if(type===0){
    let t=9.15/origin.z,xc=mix(origin.x,-1.65*s,t)+(k===0?.39*s:0)
    for(let i=0,n=4+(k===2?1:0);i<n;i++){
      let dx=(i-(n-1)*.5)*.58
      defenders.push({x:xc+dx,z:origin.z-9.15+dx*(-origin.x-1.65*s)/origin.z,wall:true})
    }
    defenders.push({x:s*7.48,z:7.85},{x:-s*8.86,z:6.8},{x:s*3.9,z:11.5})
    runners=[point(s*3.68,0,9.06),point(-s*7.01,0,8.2)]
  }else if(type===2){
    origin=point(0,.112,11);keeper=[0,-.51,.37,.16,-.38,.57][seed%6]
  }else if(type===4){
    origin=point(s*(3.8+k),.112,14+k);keeper=origin.x*.26
    defenders=[{x:origin.x-2.85*s,z:14.8+k,chase:true},{x:origin.x+3.2*s,z:15+k,chase:true},{x:-5*s,z:9.2}]
    runners=[point(-s*6.8,0,11)]
  }else{
    wing=type===5?point(33.25*s,.112,.66):point((type===1?-1:1)*s*(19+k),.112,8.7+k)
    runners=[point([2.1,3.3,1.3][k]*s,0,[7.4,9.1,8.32][k]),point([-2.7,-3.2,-1.86][k]*s,0,[9.6,10.8,11.42][k])]
    defenders=[{x:s*4.8,z:6.2},{x:-s*.42,z:6.15},{x:-s*4.42,z:8.07},{x:s*7.1,z:11.93}]
    if(type===5||round>0)defenders.push({x:3.18*s,z:1.04,post:true})
    if(type===1){
      origin=point((k+1.84)*s,.74,13+k)
      runners=[point(-s*6.38,0,8.35)]
      defenders=[{x:s*4.7,z:10.9},{x:-s*2.65,z:8.65},{x:-s*7.55,z:7.87}]
      if(round>0||k>0)defenders.push({x:-s*1.36,z:5.5})
    }else origin=wing
    keeper=(type===5?-.41:.2)*s+(k-1)*.18
  }
  return {type,origin,wing,defenders,runners,keeper,s,seed,round,pass:type===3||type===5}
}
// First-order Magnus model in a vertical plane facing the goal. Lateral
// acceleration scales with speed squared and spin, with a linear loss as
// the ball slows. Each input changes acceleration only from that point on.
// Integrate analytically so replay, collisions and rendering use identical
// positions and velocities even with different frame rates.
export function sidespin(distance,seconds,bend=0,events=[],strength=1){
  const turns=events.slice()
  const speed=distance/seconds
  const initial=turns.reduce((s,e)=>s-e.delta,bend)
  // The time coordinate u is seconds / flight duration. The two integrals
  // cancel the denominator of v². Fast drives bend less at a fixed spin.
  const scale=.0115*distance*distance*strength*clamp(Math.sqrt(30/speed),.84,1.18)
  const fade=clamp(seconds*.36,.12,.48)
  const rate=2*PI*7.2*strength*seconds
  const response=(u,start)=>{
    const d=u-start
    return d*d*((1-fade*start)*.5-fade*d/6)
  }
  function lateral(u){
    if(u<=0)return 0
    let v=initial*response(u,0)
    for(const {from,delta} of turns){
      if(from>=u)break
      v+=delta*response(u,from)
    }
    return scale*v
  }
  function spinAt(u){
    let spin=initial
    for(const e of turns){
      if(e.from>u)break
      spin+=e.delta
    }
    return spin*(1-.10*clamp(u))
  }
  function rotationAt(u){
    if(u<=0)return 0
    let angle=initial*u*(1-.05*u)
    for(const {from,delta} of turns){
      if(from>=u)break
      angle+=delta*(u-from)*(1-.05*(u+from))
    }
    return rate*angle
  }
  return {lateral,spinAt,rotationAt,initial,full:scale*response(1,0)}
}
export function shotPath(c,a,aim,header=false){
  const {power,bend}=aim,dist=hypot(a.x-aim.x,a.z)
  const speed=header?9+power*16.8:12.6+power*27.9
  const T=dist/(speed*.951),drop=(power-.72)*(.96+dist*.096)*(header?.8:1)
  const line=point(aim.x,aim.y+drop,0)
  const height=(1.24*T*T+max(0,a.z-16)*.115)*(header?.76:1)
  // Long kicks get more time to bend. Limit their spin rate so the entire
  // arc stays playable even when a slower ball is hit from the widest spot.
  const strength=header?.15:.65*min(1,(24/dist)**2)
  const {lateral,spinAt,rotationAt}=sidespin(dist,T,bend,aim.turns,strength)
  function at(t){
    const p=blend(a,line,t)
    p.y+=4*height*t*(1-t)
    p.x+=lateral(t)
    if(p.y<.112)p.y=.112+abs(p.y-.112)*.18
    return p
  }
  const curl=lateral(1),b=point(line.x+curl,line.y,0)
  return {a,b,at,T,speed,power,bend,header,curl,spinAt,rotationAt,timing:aim.timingInfo}
}
export function wallLift(time){return max(0,sin(clamp((time-.07)/.56)*PI))*.36}
export function defPos(c,d,t){
  if(d.post)return point(d.x,0,d.z)
  if(d.wall)return point(d.x,wallLift(t),d.z)
  const time=clamp(t,0,.88)
  const chase=d.chase||false
  const close=c.wing?1.86:1.28
  const rx=c.shotX??0
  const step=clamp(rx-d.x,-1.6,1.6)*time*(chase?.94:.58)
  return point(d.x+step,0,d.z+(chase?-2.64:close)*time)
}
export function keeperPlan(c,shot){
  const {a,at,T,power}=shot
  const start=c.keeper,penalty=c.type===2,z=c.line??(penalty?.22:c.type===4?3.2:1.15)
  const contact=T*(1-z/a.z),p=at(contact/T),target=p.x-start
  const dir=sign(target)||1,diff=abs(target)
  // The keeper shifts while the player aims. The body needs time to change
  // direction. A last second feint or a swerving ball costs the keeper a step.
  const read=clamp((c.read||0)*dir/3,-1,1)
  const misread=max(0,-read)
  // Judge the actual deflection before the save rather than the raw input.
  const swerve=clamp(abs(shot.curl)*(contact/T)**2/1.55)
  const reaction=.132+.12*swerve+misread*.13-.067*max(0,read)
  let maxReach=clamp(.88+max(0,contact-reaction)*4.38,.88,2.97)
  // At eleven metres the keeper has already shifted in response to the aim.
  // Reward placement without giving the keeper a second full read in the dive.
  if(penalty)maxReach=2.04+.44*(1-power)-.12*swerve
  if(c.type===4)maxReach+=.14
  maxReach+=.081*c.round+(c.elite?.154:0)+(penalty?.07:.13)*read
  maxReach-=.22*(c.assist||0)
  // A slow scuffed shot gives time for extra footwork beyond a normal dive.
  maxReach+=clamp((.55-power)*2.25)*.94
  // From a distant free kick the keeper has time to push up off both feet.
  const high=clamp(2.52-(c.type===0?.11:.14)*diff+.045*c.round,.85,2.43)
  const reach=maxReach-abs(p.y-1)*.235-.09*swerve
  const save=diff<=reach&&p.y<=high
  const extension=min(diff,max(.2,reach)),end=start+dir*max(0,extension-1.18)
  const strength=clamp((extension-.24)/1.46)
  function pose(t){
    const span=clamp(contact-reaction+.12,.22,.47)
    const f=ease((t-contact+span)/span)
    const land=ease((t-contact)/.44)
    const y=(clamp(p.y-.93,-.59,.77)*f*(1-land)+sin(PI*f)*.2-.68*land)*strength*strength
    return {x:mix(start,end,f)+land*dir*strength*.37,y,z:z-.1*f,dive:-dir*strength*f,lean:-dir*.24*f}
  }
  return {z,contact,dir,save,pose}
}
export function resolve(c,shot){
  let {at,T}=shot,k=keeperPlan(c,shot)
  c.shotX=shot.a.x
  for(let i=1;i<=240;i++){
    let t=i/240,u=t*T,p=at(t)
    for(let d of c.defenders){
      let q=defPos(c,d,u)
      if(abs(q.z-p.z)<.24&&abs(p.x-q.x)<(d.wall?.34:.315)&&p.y>=q.y-.11&&p.y<q.y+1.9)
        return {type:'Blocked',t:u,p,k}
    }
    if(k.save&&u>=k.contact)return {type:'Saved',t:u,p,k}
  }
  let p=at(1),wide=abs(p.x)
  if(abs(wide-3.72)<.166&&p.y<=2.61)return {type:'Off the post',t:T,p,k}
  if(wide<=3.72&&abs(p.y-2.5)<.166)return {type:'Crossbar',t:T,p,k}
  if(wide>3.72)return {type:'Wide',t:T,p,k}
  if(p.y>2.5)return {type:'Over',t:T,p,k}
  return {type:'Goal',t:T+.112*T/shot.a.z,p:at(1+.112/shot.a.z),k}
}
export function rebound(shot,r,dt){
  let p={...r.p},type=r.type,x=sign(p.x)||1
  // Continue along the actual arrival tangent into the net or off the frame.
  const prior=shot.at(r.t/shot.T-.004)
  let vx=(p.x-prior.x)/(.004*shot.T)
  let vy=(p.y-prior.y)/(.004*shot.T)
  let vz=-shot.a.z/shot.T
  if(type==='Goal'){
    let netDist=1.97-.47*min(1,p.y/2.5),hit=netDist/-vz
    p.z=-.112+vz*min(dt,hit)
    if(dt>hit){
      const after=dt-hit
      const y=clamp(p.y+clamp(vy,-6,2)*hit-4.9*hit**2,.112,2.32)
      const edge=clamp(min(y,2.5-y,3.72-abs(clamp(p.x+vx*hit,-3.6,3.6)))/.34,.35,1)
      const impulse=.62*clamp(shot.speed/23,.55,1.28)*edge
      p.z+=-impulse*sin(min(after,.168)*18)*Math.exp(-after*5.7)+.81*(1-Math.exp(-2.42*max(0,after-.126)))
    }
    p.x=clamp(p.x+vx*(min(dt,hit)+min(.15,max(0,dt-hit))*.18),-3.6,3.6)
    vy=clamp(vy,-6,2)
  }else{
    if(type==='Blocked'||type==='Saved'){vx=x*(type==='Saved'?6:3);vz=type==='Saved'?3:6;vy=2}
    if(type==='Off the post'){vx=6*x;vz=9;vy=2}
    if(type==='Crossbar'){vz=6;vy=-8;vx*=.5}
    p.x+=vx*dt;p.z+=vz*dt
  }
  const fall=t=>p.y+vy*t-4.9*t*t
  let y=fall(dt)
  if(y<.112){
    let d=Math.sqrt(max(0,vy**2+19.6*(p.y-.112))),f=dt-(vy+d)/9.8
    y=.112+max(0,(d*.34-4.9*f)*f)
  }
  p.y=clamp(y,.112,type==='Goal'?2.32:40)
  return p
}
