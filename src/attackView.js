import * as T from 'three'
import {point,mix,clamp,ease} from './football.js'
import {buildFrame} from './buildMotion.js'

const {max,min,hypot,sin,cos,atan,atan2,PI}=Math
const lime='#d1ff47', orange='#ff996a', dark='#08162b'
const cyan='#85e5ff'
const shade=(route,selected)=>route.open?(selected?lime:'#ffffff'):route.kind==='dribble'?cyan:orange

// Keep the carrier in the near third, with the runners beyond him. Fit
// *all* three destinations before the player picks one. Reading different
// passing lanes shouldn't whip the camera around.
function framing(b,side,aspect){
  const a=b.attack[b.carrier]
  const flank=atan2(a.x,max(26,a.z))
  // Open on a diagonal, then straighten a little as the supporting
  // players fall behind. Keep the camera infield near the touchline.
  const angle=b.phase===0?.3:.16
  const yaw=side?.23*flank-angle*clamp(1-Math.abs(a.x)/15):.47*flank
  const fx=sin(yaw),fz=cos(yaw)
  const rise=side?.73:.45
  const tangent=(side?.39:.407)*max(1,1.66/aspect)
  const tilt=atan(rise)-atan(.35*tangent)
  const c=cos(tilt),s=sin(tilt),depth=c+rise*s

  // The projected ground plane is a trapezoid. Each target defines a
  // minimum and maximum lateral camera shift for any given distance.
  // Solve the tightest fit that still keeps the carrier clear of thumbs.
  const spread=.82*tangent*aspect,top=-.33*tangent
  let left=0,right=0,back=side?16:12
  for(const {p,to} of b.routes){
    for(const spot of [p,b.attack[to]]){
      const dx=spot.x-a.x,dz=spot.z-a.z
      const across=fz*dx-fx*dz,ahead=-dx*fx-dz*fz
      const padding=spot===p?0:1.65
      left=min(left,across+spread*c*ahead+padding)
      right=max(right,across-spread*c*ahead-padding)
      back=max(back,ahead*(s+top*c)/(rise*c-s-top*depth))
    }
  }
  back=max(back,.5*(right-left)/(spread*depth),max(-left,right)/(1.5*spread*depth))
  const width=spread*depth*back
  const pan=clamp((right+left)*.28,right-width,left+width)
  return {x:a.x+pan*fz+fx*back,y:back*rise,z:a.z-pan*fx+fz*back,yaw,tilt,fov:atan(tangent)*360/PI}
}

function composition(b,side,aspect){
  const start=framing(b,side,aspect),m=b.move
  if(!m)return start
  const to=m.intercept?.p||m.attack[m.route.to]
  // By the time the pass arrives the new lanes should already fit. The
  // last touch gets a closer tracking shot before cutting to the finish.
  const yaw=atan2(to.x,to.z)*.56
  const back=side?13:9
  const end=m.next?framing(m.next,side,aspect):{
    x:to.x+sin(yaw)*back,y:(side?.73:.45)*back,z:to.z+cos(yaw)*back,yaw
  }
  const phase=clamp(m.t/m.duration)
  const u=m.route.kind==='dribble'?mix(phase,ease(phase),.5):phase
  for(const key of ['x','y','z','yaw'])start[key]=mix(start[key],end[key],u)
  return start
}

// The close-up looks across the lane from the side of the escape.
// Keep the ball and both sets of studs above the two-tap control.
function duelCamera(b,frame,aspect,mobile){
  const {actor,yaw,side,age,drive,recovery}=frame.skill
  const a=frame.attack[b.carrier].p,d=frame.defense[actor].p
  const centre={
    x:mix(a.x,d.x,.41-drive*.13),z:mix(a.z,d.z,.41-drive*.13)
  }
  centre.x=mix(centre.x,frame.ball.x,.28*recovery)
  centre.z=mix(centre.z,frame.ball.z,.28*recovery)
  const angle=yaw-side*(1.89-.21*ease(age/2.6)-.24*drive)
  const rise=1.22-.13*ease(age/2.6)+.12*drive
  const back=(mobile?6.04:5.48)-.24*ease(age/2.4)+.55*drive+.33*recovery
  const target=mobile?.36:.54
  return {x:centre.x+sin(angle)*back,y:rise,z:centre.z+cos(angle)*back,
    yaw:angle,tilt:atan((rise-target)/back),fov:35*max(1,1.12/aspect)}
}

// Ground markers participate in the scene depth test. Legs and the ball
// pass over the ring instead of disappearing behind an overlay.
function rings(scene){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d'),halo=g.createRadialGradient(64,64,0,64,64,64)
  for(const [r,a] of [[0,.02],[.54,.10],[.65,.3],[.7,1],[.765,1],[.78,.33],[1,0]]){
    halo.addColorStop(r,'rgba(255,255,255,'+a+')')
  }
  g.fillStyle=halo;g.fillRect(0,0,128,128)
  const map=new T.CanvasTexture(c),shape=new T.PlaneGeometry(1,1)
  return Array.from({length:4},()=>{
    const ring=new T.Mesh(shape,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
    ring.rotation.x=-PI/2
    scene.add(ring)
    return (p,size,color,opacity=1)=>{
      ring.visible=!!p
      if(!p)return
      ring.position.set(p.x,.032,p.z)
      ring.scale.setScalar(size)
      ring.material.color.set(color)
      ring.material.opacity=opacity
    }
  })
}

function guide(g,start,head,end,r,color,active,blocked){
  const dx=end.x-start.x,dy=end.y-start.y,d=hypot(dx,dy)
  if(d<r*3)return
  // Keep the carrier's silhouette clear when a lane points upfield.
  const inner=min(hypot(head.x-start.x,head.y-start.y)+r*.45,r*1.6*d/max(Math.abs(dx),.01))
  const cross=min(d-r*.68,max(inner+r*.45,d*.53))
  g.save()
  g.translate(start.x,start.y)
  g.rotate(atan2(dy,dx))
  g.fillStyle=color
  const spacing=active?r*.72:r*.9
  const radius=active?r*.14:r*.105
  g.beginPath()
  for(let i=d-r;i>max(inner,r*1.18);i-=spacing){
    if(blocked&&Math.abs(i-cross)<r*.8)continue
    g.moveTo(i+radius,0)
    g.arc(i,0,radius,0,PI*2)
  }
  g.globalAlpha=active?1:.8
  g.fill()
  if(blocked){
    g.translate(cross,0)
    g.rotate(-atan2(dy,dx))
    g.globalAlpha=1
    g.beginPath();g.arc(0,0,r*.6,0,2*PI)
    g.fillStyle=dark;g.fill()
    if(color===cyan){
      g.scale(r,r);g.fillStyle=color
      g.beginPath();g.moveTo(.24,-.46);g.lineTo(-.32,.04);g.lineTo(-.06,.04)
      g.lineTo(-.2,.46);g.lineTo(.32,-.09);g.lineTo(.08,-.09);g.fill()
    }else{
      const s=r*.23
      g.beginPath();g.moveTo(-s,-s);g.lineTo(s,s);g.moveTo(-s,s);g.lineTo(s,-s)
      g.lineWidth=r*.15;g.strokeStyle=color;g.stroke()
    }
  }
  g.restore()
}

function marker(g,p,r,i,color,active){
  g.save()
  g.translate(p.x,p.y)
  g.fillStyle=active?color:dark
  g.strokeStyle=active?dark:color
  g.lineWidth=r*.105
  g.beginPath();g.arc(0,0,r,0,2*PI);g.fill();g.stroke()
  g.beginPath();g.moveTo(-.33*r,1.22*r);g.lineTo(.33*r,1.22*r);g.lineTo(0,1.55*r)
  g.closePath();g.fillStyle=color;g.fill()
  g.shadowBlur=0
  g.rotate((i-1)*PI*.5)
  g.lineWidth=r*.162
  g.lineCap='round';g.lineJoin='round'
  g.beginPath();g.moveTo(-.46*r,-.02*r);g.lineTo(0,-.5*r);g.lineTo(.46*r,-.02*r)
  g.moveTo(0,-.5*r);g.lineTo(0,.52*r);g.stroke()
  g.restore()
}

export function createAttackView({camera,scene,compose,screen,g,squad,defense,keeper,ball,shadow,net,mobile}){
  let tracking,previous,indicators
  const markers=[]
  function hide(){
    if(!previous)return
    previous=null
    for(const ring of indicators)ring(null)
  }
  function lineup(actors,poses,lead,foreground){
    actors.forEach((actor,i)=>{
      const player=poses[i]
      // Omit incidental players between the sideline lens and the duel.
      const blocked=player&&foreground&&i!==lead&&hypot(player.p.x-foreground.x,player.p.z-foreground.z)<6.25
      if(player&&!blocked)actor.at(player.p,player.yaw,player.pose)
      else actor.at(null)
    })
  }
  function draw(s,dt,w,h){
    const b=s.build,frame=buildFrame(b),m=b.move,p=frame.ball
    const deciding=b.mode==='choose'
    const next=frame.skill?duelCamera(b,frame,w/h,mobile):composition(b,s.cam,w/h)
    if(previous!==b||next.fov!==tracking.fov){
      tracking=next
      previous=b
      camera.clearViewOffset()
      net(null,0,0)
    }
    if(frame.skill)tracking=next
    else{
      const follow=1-Math.exp(-dt*11)
      for(const key of ['x','y','z','yaw'])tracking[key]=mix(tracking[key],next[key],follow)
    }
    const {x,y,z,yaw,tilt,fov}=tracking
    camera.position.set(x,y,z)
    camera.rotation.set(-tilt,yaw,0,'YXZ')
    camera.fov=fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    lineup(squad,frame.attack,b.carrier,frame.skill?.foreground)
    lineup(defense,frame.defense,frame.skill?.actor,frame.skill?.foreground)
    const keeperPos=point(clamp(p.x*.12,-1.45,1.45),0,1.2+clamp((p.z-12)/17)*1.98)
    keeper.at(keeperPos,atan2(keeperPos.x-p.x,keeperPos.z-p.z),{ready:true,lean:.12*sin(b.elapsed*2)})
    ball.position.copy(p)
    const angle=m?atan2(b.attack[b.carrier].x-p.x,b.attack[b.carrier].z-p.z):0
    ball.rotation.set(.34-frame.roll,-.28+angle,.4,'YXZ')
    shadow(p,.112)

    indicators??=rings(scene)
    const pulse=sin(b.elapsed*5)
    const focus=m&&!m.intercept&&m.t>m.duration*.68?m.route.to:b.carrier
    const alpha=m?.intercept?1-ease(m.t/.45):
      m&&m.route.to!==b.carrier?max(1-ease(m.t/.45),ease((m.t/m.duration-.68)/.32)):1
    indicators[0](b.mode!=='dead'&&frame.attack[focus].p,2.15+.07*pulse,lime,alpha)
    b.routes.forEach((route,i)=>{
      const active=i===b.selected
      indicators[i+1](deciding&&route.p,active?2.46:1.86,shade(route,active),active?.96:.7)
    })
    compose(scene,hypot(x-p.x,y,z-p.z)+(frame.skill?.68:16))
    g.clearRect(0,0,w,h)
    const radius=clamp(h*.020,11,27)
    if(!deciding){
      if(m&&m.route.to!==b.carrier&&!m.intercept){
        const runner=frame.attack[m.route.to].p
        const mark=screen(point(runner.x,2.16,runner.z))
        g.save()
        g.translate(mark.x,mark.y)
        g.globalAlpha=ease(m.t/.3)*(1-ease((m.t/m.duration-.8)/.2))
        g.beginPath()
        g.moveTo(-radius*.54,-radius*.55);g.lineTo(radius*.54,-radius*.55);g.lineTo(0,0);g.closePath()
        g.strokeStyle=dark;g.lineWidth=radius*.13;g.stroke()
        g.fillStyle=lime;g.fill()
        g.restore()
      }
      return
    }
    const carrier=frame.attack[b.carrier].p
    const start=screen(p),head=screen(point(carrier.x,1.8,carrier.z))
    g.save()
    g.shadowColor='#021228df';g.shadowBlur=3
    b.routes.forEach((route,i)=>{
      guide(g,start,head,screen(route.p),radius,shade(route,i===b.selected),i===b.selected,!route.open)
    })
    b.routes.forEach((route,i)=>{
      const active=i===b.selected,r=radius*(active?1.12:1)
      const target=screen(route.p)
      const edge=target.x<w*.38||target.x>w*.72
      const margin=h*(mobile&&edge?.32:.235)
      target.y=max(margin,target.y-r*2.65)
      markers[i]={x:target.x,y:target.y,r:Math.max(21,r*1.6)}
      marker(g,target,r,i,shade(route,active),active)
    })
    g.restore()
  }
  function laneAt(x,y){
    return markers.findIndex(p=>hypot(x-p.x,y-p.y)<=p.r)
  }
  return {draw,hide,laneAt}
}
