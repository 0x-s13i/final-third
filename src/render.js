import * as T from 'three'
import {lensPass} from './lens.js'
import {createStadium} from './stadium.js'
import {createPlayer} from './players.js'
import {createAttackView} from './attackView.js'
import {makeGoal, football, blob} from './objects.js'
import {shotPath,point,blend,mix,clamp,ease,rebound,defPos} from './football.js'
const {min,max,abs,cos,sin,hypot,atan2,PI}=Math
const local=(p,ang,x,y,z)=>point(p.x+x*cos(ang)+z*sin(ang),p.y+y,p.z-x*sin(ang)+z*cos(ang))
const face=(a,b)=>atan2(a.x-b.x,a.z-b.z)
const v=p=>new T.Vector3(p.x,p.y,p.z)
const origin=point(0,0,0)
function contact(a,yaw,air,head){
  const p=local(a,yaw,head?0:air?-.3:-.2,0,head?.25:air?.75:.34);p.y=0;return p
}
// Frame the supply and then settle behind No.10 before the finish clock
// starts. The square pass needs room for both legs of the move, the chip
// needs headroom, and the cutback starts almost parallel to the goal line.
function serviceCamera(s,p,u,endCam,endFocus,fov){
  const {a,b,layoff}=s.pass
  const side=s.c.s
  const cutback=s.scenario.index===0
  const start=layoff?point(a.x+3.64*side,8.08,a.z+13.8):
    cutback?point(a.x+7.52*side,6.54,a.z+11.8):point(a.x+2.79*side,5.14,a.z+11.17)
  const aim=blend(a,layoff||b,layoff?.41:cutback?.19:.19)
  aim.y=.22
  const t=layoff?ease((u-.42)/.58):ease(u),arc=sin(PI*u)**2
  const cam=blend(start,endCam,t)
  cam.y+=arc*(layoff?2.65:cutback?3.9:2.28)
  cam.z+=arc*(layoff?1.65:cutback?9.7:8.9)
  const look=layoff?blend(b,layoff,.44):blend(p,b,cutback?.32:.29)
  const goal=blend(cam,endFocus,layoff?.3:cutback?.4:.19)
  const pan=layoff?.68:cutback?.45:.72
  const focus=blend(blend(aim,look,ease(u/.37)),goal,ease((u-pan)/(1-pan)))
  return {cam,focus,camFov:mix(layoff?46:43,fov,cutback?t:ease((u-.5)/.5))+arc*7}
}

// The same No.10 who played the first leg makes a curved run around the
// marking defender and reaches the same plant position as an ordinary shot.
function serviceRun(s,time,u,end,yaw){
  const {a,layoff,run,duration}=s.pass
  const side=s.c.s,finishAngle=yaw-.22*side
  const origin=layoff?contact(a,face(a,layoff),false,false):run
  const first=face(origin,layoff||end)
  const wind=clamp((time+.6)/.53)
  const start=layoff?local(origin,first,-.51*(1-wind),0,1.17*(1-wind)):origin
  const path=clamp((u-(layoff?.048:0))/(layoff?.952:1))
  const pos=blend(start,end,mix(path,ease(path),.34))
  pos.y=0
  pos.x+=side*(layoff?.76:-.42)*sin(PI*path)**2
  const heading=face(origin,end)
  const facing=layoff?mix(first,heading,ease(u/.36)):heading
  const angle=mix(facing,finishAngle,ease((u-.53)/.47))
  const kick=layoff?clamp(.58+time/.42):0
  const sprint=ease(u/.13)*ease((1-u)/.15)
  const stride=layoff?max(.78*sin(PI*wind),sprint):max(.21*(1-u),.91*sprint)
  const cycles=(duration-.17)*(layoff?2.14:1.83)
  const phase=(1-.17/duration)*10.4-.7-(1-u)*cycles*2*PI
  return {pos,angle,kick,stride,phase}
}
// A pitch-side insert while the corner is airborne. Stage the challenge in
// the runner's frame so the two wings and both posts work identically.
function cornerDuel(s,pp,p){
  const {pass,duel:d,c}=s
  const {hits,age,phase,elapsed,status}=d
  const wing=c.s,yaw=-wing*.52,mark=pass.receiver
  const won=status==='won',playing=status==='playing'
  const outcome=playing?0:won?1:-1
  const first=hits?ease(playing?phase/.21:1):0
  const shoulder=hits===1?sin(PI*clamp((phase+elapsed)/.31)):0
  const escape=playing?0:ease(elapsed/.56)
  const contact=playing?0:sin(PI*clamp(elapsed/.29))
  const pressure=.5+.5*sin(age*6.25-.7)
  const push=sin(age*4.74)*.043+first*.082+shoulder*.049
  const split=.329-.004*pressure+.052*shoulder+.105*contact
  const anchor=local(pass.runEnd[mark],yaw,.31*wing,0,.99-.33*clamp((pp-.56)/.21))
  function role(attacking){
    const side=attacking?wing:-wing,leads=attacking===won
    const sign=attacking?1:-1
    const gain=sign*(first*.157+shoulder*.079+.45*escape*outcome)
    const step=age*(attacking?7.2:6.66)+(attacking?1.16:3.53)
    let pos=local(anchor,yaw,wing*push-side*split,0,.041*sin(step)-gain-.18*escape)
    // The winner accelerates past the near shoulder. The beaten player
    // plants, checks the stride and turns to give chase.
    if(outcome&&leads){
      const to=won?pass.runEnd[mark]:pass.back(mark,pp)
      pos=blend(pos,to,ease((elapsed-.16)/.46))
      pos.y=0
    }
    if(won&&!attacking&&pass.trail)pos=blend(pos,pass.trail,ease((elapsed-.16)/.39))
    const release=playing?0:ease(elapsed/(leads?.39:.51))
    const drive=leads?release:.48*ease((elapsed-.17)/.44)
    const angle=yaw+side*(.094+.062*sin(step*.57))+
      release*(leads?-.19*wing:-side*.31)
    const ballAngle=face(pos,p)-angle
    return {pos,angle,pose:{
      ready:true,run:playing?0:drive,phase:step+sign*escape*1.55,
      duel:{side,pressure,step,release,brace:1-release,
        roll:sign*shoulder+contact*sign*outcome,
        watch:clamp(atan2(sin(ballAngle),cos(ballAngle)),-.94,.94),
        rise:clamp((p.y-1.55)*.105,.035,.28)}
    }}
  }
  const attack=role(true),defend=role(false)
  // Track at eye level on a shallow arc. Leave the bottom quarter below
  // the studs for the timing controls, including during the break.
  const centre=blend(attack.pos,defend.pos,.5-outcome*.18*escape)
  const orbit=yaw+wing*(.17-.29*ease(age/2.7))
  const shake=shoulder+.78*contact
  const cam=local(centre,orbit,0,1.15+.063*cos(age*1.22)+.027*shake,-4.64+.18*ease(age/2.72)-.58*escape)
  const focus=point(centre.x,.525+.018*shake,centre.z)
  return {attack,defend,cam,focus,mark}
}
export function createView(mobile=false){
  const canvas=document.getElementById('field'),aids=document.getElementById('aids'),g=aids.getContext('2d')
  const renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFSoftShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,innerWidth/innerHeight,.07,300)
  const compose=lensPass(renderer,camera,mobile)
  const ground=createStadium(scene,renderer,mobile)
  const net=makeGoal(scene);makeGoal(scene,true)
  const ball=football(scene),shadow=blob(scene,.45)
  let opponent
  function person(role,number,name,variant){
    let o=createPlayer({role,number,name,variant,mobile})
    scene.add(o.root)
    o.shadow=blob(scene,role==='keeper'?1.34:1.13)
    o.at=(p,ang,prefs={})=>{
      o.root.visible=!!p
      if(!p){o.shadow(null);return}
      const team=role==='attacker'?'MUN':role==='defender'?opponent:opponent==='WOL'?'green':'keeper'
      o.setKit(opponent?team:role)
      o.root.position.copy(p)
      o.root.rotation.y=ang
      o.shadow(p)
      o.pose({time:clock,...prefs})
    }
    return o
  }
  const squad=[person('attacker',10,'SILVA',0),person('attacker',9,'COSTA',3),person('attacker',7,'JAMES',2)]
  // In the league the No.10 always makes the selected run. The winger
  // delivers from the flag, while the other forward takes the spare lane.
  const near=[squad[2],squad[0],squad[1]],far=[squad[2],squad[1],squad[0]]
  const early=[squad[0],squad[2],squad[1]]
  const nearNine=[squad[1],squad[0],squad[2]],farNine=[squad[1],squad[2],squad[0]]
  function lineup(s){
    const {c,pass,buildWing}=s
    if(s.fromBuild&&c.type===1)return buildWing===1?early:squad
    if(!c.pass||(!c.season&&!s.fromBuild))return squad
    if(buildWing===1)return pass.receiver?farNine:nearNine
    return pass.receiver?far:near
  }
  const defense=[4,8,5,3,6,11,15,22].map((n,i)=>person('defender',n,['RIOS','ADAMS','CARR','LEE','YOUNG','DEAN','REIS','WILSON'][i],i===0?12:i===1?11:(i+1)%7))
  const keeper=person('keeper',1,'SANTOS',6)
  let clock=0,w,h,dpr
  // Render the aiming reticle and guides separately at up to 2× scale.
  // Limit only the 3D buffer on high-density phone screens.
  const pixels=mobile?980000:2680000
  function resize(){
    w=innerWidth;h=innerHeight;dpr=min(2,devicePixelRatio)
    renderer.setPixelRatio(min(dpr,Math.sqrt(pixels/(w*h))))
    renderer.setSize(w,h,false)
    camera.aspect=w/h
    aids.width=Math.round(w*dpr);aids.height=Math.round(h*dpr);g.setTransform(dpr,0,0,dpr,0,0)
  }
  resize()
  // The live camera follows the axis between the spot and the centre of the goal.
  function lens(s,p,progress,t,duel){
    const {a,c,pass}=s
    let focus=point(0,1.22,0)
    let aimAngle=face(a,origin)
    let air=!!pass,side=s.cam===1
    // Keep the camera on the ball while spin can still change a block into a goal.
    const decision=s.shot?ease((t/s.shot.T-.17)/.16):0
    const trackTime=s.shot?mix(s.shot.T,s.r.t,decision):0
    let follow=s.shot?ease((t+.045)/(trackTime+.155)):0
    let camFov=side?39:33

    let adjust=hypot(a.x,a.z)<12?1.02:1
    // Leave clear space above the kicker for the aiming reticle.
    let high=air?2.08:c.type===0?2.14:1.79
    let dist=air?7.93:c.type===0?7.61:7.24
    let cam=local(point(a.x,0,a.z),aimAngle,0,high,dist*adjust)
    let depth=hypot(cam.x,cam.z)
    focus.y=cam.y-depth*Math.tan(air?.129:.115)
    if(side){
      cam=local(point(a.x,0,a.z),aimAngle,-6.45,9.1,13.4)
      focus=point(a.x*.6,0,a.z*.66)
    }
    if(!side&&c.type===4){
      cam.x+=s.direction*s.move*.26
      cam.y+=sin(s.age*7)*.036
    }
    if(s.scenario&&progress<1){
      const view=serviceCamera(s,p,progress,cam,focus,camFov)
      cam=view.cam;focus=view.focus;camFov=view.camFov
    }else if(pass&&progress<1){
      let q=1-ease(progress)
      let wing=pass.a,aim=point(0,0,7.5),ang=face(wing,aim)
      let startCam=local(point(wing.x,0,wing.z),ang,0,c.type===5?3.25:2.65,c.type===5?7.95:8.35)
      if(c.type===5){startCam.z+=2.95;startCam.y-=.67;startCam.x-=c.s*2.11}
      const startLook=blend(wing,aim,c.type===5?.32:.56)
      startLook.y=c.type===5?-1.49:-.69
      cam=blend(cam,startCam,q)
      // Rise behind the cross. Keep the ball in frame as the camera turns
      // from the sideline to the runner's shooting direction.
      const arc=sin(progress*PI)**2
      cam.y+=arc*(c.type===5?5.7:3.5)
      cam.z+=arc*4
      const followBall=ease(progress/.28)*ease((1-progress)/.26)
      focus=blend(blend(focus,startLook,q),p,followBall)
      camFov=mix(camFov,c.type===5?42:36,q)+arc*6
    }
    if(s.shot){
      const {shot,r}=s
      const after=max(0,t-r.t)
      const impact=ease(after/.64),gain=clamp(shot.speed/34)
      const run=ease(1+t/s.wind)
      if(s.replay){
        // Touchline replay. Pan from the boot to the keeper as the ball crosses the area.
        const sideSign=Math.sign(r.p.x)||1
        const pan=ease(clamp((t+.085)/(r.t+.2)))
        const ballLook=blend(a,r.p,pan)
        cam=point(-sideSign*(8.2+3.1*(1-pan)),2.15+2.1*(1-pan),a.z*.78*(1-pan)+2.65+impact)
        focus=point(ballLook.x*.88,mix(1.15,clamp(p.y,.8,2.1),.47),ballLook.z)
        camFov=37+9*sin(pan*PI)-4*impact
      }else{
        // Accelerate from a low over-the-shoulder dolly into a rising track.
        // Move across the line of the kick on bend, then settle at the net.
        if(!side){
          cam=local(cam,aimAngle,-.32*run,.12*run,-.87*run)
          camFov-=1.62*run
        }
        const block=r.type==='Blocked',goal=r.type==='Goal'
        // Follow the ball first. A late change to the predicted impact point
        // must not snap the camera across the pitch or forward to a block.
        const liveBend=shot.spinAt(clamp(t/shot.T))
        const aimX=clamp(mix(p.x,r.p.x,decision),-3.6,3.6)
        const sideSign=clamp(aimX/1.2,-1,1)
        let end=point(aimX*.32-sideSign*1.05+sideSign*impact*1.55,3.01-impact*.65,9.65-impact*(goal?2.28:.87))
        if(block)end=blend(end,point(s.a.x*.64,4.55,max(9.7,r.p.z+7.8)),decision)
        if(side)end=point(-6.2+1.9*impact,6.8-1.08*impact,11.45-impact)
        cam=blend(cam,end,follow)
        const loft=sin(PI*follow)
        cam.y+=loft*(side?.41:c.type===0?1.78:1.06)
        cam.x+=loft*(side?.5:1.1*liveBend-.55*sideSign)
        let centre=t>=r.t?r.p:p
        const tx=clamp(centre.x*.78,-4.1,4.1)
        let target=point(tx,clamp(.57+centre.y*.49,.65,2.54),block?mix(1.17,r.p.z,decision):1.17)
        if(goal)target=blend(target,point(aimX*.78,.85,-.54),impact)
        if(!goal&&!block)target.x=mix(tx,clamp(tx,-2.25,2.25),decision)
        focus=blend(focus,target,follow)
        camFov=mix(camFov,side?34:37-(goal?2.1:1)*impact,follow)+loft*2.25
        if(t>0){
          let kick=sin(t*71)*Math.exp(-t*18)*gain
          cam.y+=.071*kick
          camFov+=1.29*gain*Math.exp(-t*9)
        }
      }
    }
    if(s.loss&&s.loss.cut){
      const f=ease(s.loss.time/.49)
      const hit=s.loss.cut.p
      cam=blend(cam,point(hit.x+c.s*4.5,3.1,hit.z+6.4),f)
      focus=blend(focus,point(hit.x,1.17,hit.z),f)
    }
    if(s.stage==='result'&&s.r.type==='Goal'){
      // Cut back to the scorer with the goal still visible in the background.
      const finish=local(point(a.x,0,a.z),aimAngle,0,0,-.12)
      const side=a.x<0?-1:1
      const tracking=1-Math.exp(-s.celebration*.9)
      cam=local(finish,aimAngle,side*(2.48+tracking*.95),1.48+.36*tracking,4.96+tracking*.65)
      focus=blend(finish,point(0,1.1,0),.35)
      focus.y=1.12
      camFov=31.5
    }
    if(duel){cam=duel.cam;focus=duel.focus;camFov=34.5}
    let ratio=Math.max(1,(duel?.8:1.3)/camera.aspect)
    // Widen slightly as the pass arrives so a high cross clears the
    // scoreboard and both wings stay visible on narrower phones.
    const receiving=mobile&&c.pass&&!side&&!duel&&!s.loss&&!s.replay&&t<0?
      ease((progress-.66)/.24)*ease(-t/s.wind):0
    ratio+=receiving*max(.19,2.03/camera.aspect-1)
    camera.fov=2*Math.atan(Math.tan(camFov*PI/360)*ratio)*180/PI
    camera.position.copy(cam)
    camera.lookAt(v(focus))
    if(mobile){
      // Move away from the kicking thumb on both corners. Keep the ball
      // above the power meter through the camera push-in at boot contact.
      const offX=c.type===5&&!duel?c.s*.106*h*(1-ease(progress)):0
      const run=s.shot&&!s.replay&&s.stage==='action'?ease(1+t/s.wind)*(1-follow):0
      const offY=h*((side ? .044 : .066)*run-(pass?.loft ? .115 : .025)*receiving)
      camera.setViewOffset(w,h,offX,offY,w,h)
    }else camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
  }
  function screen(p){
    let vec=v(p).project(camera)
    return {x:(1+vec.x)*w/2,y:(1-vec.y)*h/2,z:vec.z}
  }
  // Unproject the pointer onto the face of the goal (z = 0). The TV
  // camera is oblique, so scaling by viewport width alone misses the posts.
  const ray=new T.Raycaster(),goal=new T.Plane(new T.Vector3(0,0,1),0)
  const runnerSpots=[]
  function goalAt(x,y){
    ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera)
    return ray.ray.intersectPlane(goal,new T.Vector3())
  }
  function runnerAt(x,y){
    let closest=-1,dist=Infinity
    runnerSpots.forEach(({top,foot},i)=>{
      const length=max(foot.y-top.y,12)
      const t=clamp((y-top.y)/length)
      const gap=hypot(x-mix(top.x,foot.x,t),y-mix(top.y,foot.y,t))
      if(gap<dist&&gap<max(18,.29*length)){closest=i;dist=gap}
    })
    return closest
  }
  const lime='#d1ff47'
  function dot(p,r,color){
    if(p.z>1||p.z<0)return
    g.fillStyle=color;g.beginPath();g.arc(p.x,p.y,r,0,2*PI);g.fill()
  }
  function guide(path,s,passMode){
    const size=clamp(h/820,.68,2)
    g.save()
    g.shadowColor='#081020bf';g.shadowBlur=3*size
    const dest=screen(path.at(1)),start=screen(path.at(0))
    let last=start
    // Uniform screen-space dot spacing keeps the far half of the arc legible.
    const list=[];let length=0
    for(let n=0;n<=120;n++){
      const p=screen(path.at(n/120))
      const step=hypot(p.x-last.x,p.y-last.y)
      length+=step;list.push({p,length});last=p
    }
    let spacing=clamp(length/21,9*size,21*size)
    let rad=size*(15.4+sin(clock*3)*.65)
    for(let l=length-rad-9*size;l>(passMode?18:25)*size;l-=spacing){
      let idx=list.findIndex(k=>k.length>=l)
      if(idx<1)continue
      let a=list[idx-1],b=list[idx],t=(l-a.length)/(b.length-a.length)
      let r=l/length
      if(!passMode&&r>(s.c.elite?.29:.62))continue
      const alpha=passMode?.87:clamp(1-r*1.3,.23,.98)
      dot(blend(a.p,b.p,t),size*(3.3-1.5*r),'rgba(255,255,255,'+alpha+')')
    }
    // Mark the intended starting line, outside the wall, for the guided kick.
    if(s.lesson?.step===1){
      const target=screen(s.lesson.target),gold='#ffdd78'
      g.strokeStyle=gold;g.lineWidth=2.5*size
      g.beginPath();g.arc(target.x,target.y,(22+2*sin(clock*4))*size,0,2*PI);g.stroke()
      dot(target,4*size,gold)
      if(dest.x-target.x>82*size){
        const x=target.x+(40+3*sin(clock*4))*size
        g.beginPath();g.moveTo(x+7*size,target.y-7*size)
        g.lineTo(x,target.y);g.lineTo(x+7*size,target.y+7*size);g.stroke()
      }
    }
    g.translate(dest.x,dest.y)
    let col=s.lesson?(s.lesson.step===1?'#ffffff':lime):passMode?path.cut?'#ffad64':lime:abs(path.b.x)<3.58&&path.at(1).y<2.34?lime:'#ff976f'
    g.strokeStyle=col;g.lineWidth=2.4*size;g.beginPath();g.arc(0,0,rad*.7,0,PI*2);g.stroke()
    g.fillStyle=col+'38';g.fill()
    g.beginPath()
    for(let i=0;i<4;i++){
      let a=PI*i*.5;g.moveTo(cos(a)*rad*.88,sin(a)*rad*.88);g.lineTo(cos(a)*rad*1.28,sin(a)*rad*1.28)
    }
    g.stroke();dot({x:0,y:0},2.4*size,'white')
    g.restore()
  }
  const buildup=createAttackView({camera,scene,compose,screen,g,squad,defense,keeper,ball,shadow,net,mobile})
  function draw(s,dt){
    if(innerWidth!==w||innerHeight!==h)resize()
    clock+=dt
    let {c,pass,shot,r,a}=s
    opponent=c.season?(c.opponent||'EVE'):null
    ground.update(clock,opponent,!!s.build)
    if(s.build)return buildup.draw(s,dt,w,h)
    buildup.hide()
    if(pass?.cut)a={...pass.runEnd[pass.receiver],y:pass.loft?1.86:.74}
    let t=shot?s.t:-s.wind
    const failure=s.loss
    const cut=failure?.cut,lossTime=failure?.time||0
    let incoming=s.stage==='duel'||s.stage==='serve'||s.stage==='setup'||!!cut||failure?.type==='Time up'&&c.pass
    let passTime=!pass?0:s.pt+clamp((t+s.wind)/s.wind)*(pass.duration-s.pt)
    const pp=pass?clamp(passTime/pass.duration):0,air=!!pass,head=air&&pass.loft
    let shooter=c.pass?pass.receiver+1:0,passer=c.pass?0:2
    // Keep the delivering winger on his own touchline across the camera cut.
    const players=lineup(s)
    const runT=clamp((t+s.wind)/(s.wind-.13))
    let made=r&&r.type==='Goal',elapsed=shot?t-r.t:-1
    // Let the scorer begin the fist pump as the camera cuts back. Teammates
    // react earlier at slightly different times while the ball hits the net.
    const celebrationTime=s.stage==='result'?1.08+s.celebration:max(0,elapsed)
    let reaction=ease(((failure?lossTime:elapsed)-.13)/.42)
    let p=shot&&t>=0?elapsed>=0?rebound(shot,r,elapsed):shot.at(t/shot.T):air?pass.at(pp):{...a}
    if(cut){
      const f=lossTime
      if(cut.actor===-1)p=blend(cut.p,point(pass.keeper(cut.u).x,1.26,pass.keeper(cut.u).z+.29),ease(f/.32))
      else if(cut.actor!=null)p=point(cut.p.x+c.s*5.2*f,max(.112,cut.p.y+4.7*f-4.9*f*f),cut.p.z+5.72*f)
      else p=point(cut.p.x-c.s*6.8*f,max(.112,cut.p.y-1.62*f-4.9*f*f),cut.p.z+f)
    }else if(failure?.type==='Missed ball'&&s.scenario){
      const lead=pass.at(.98),travel=lossTime/(.02*pass.duration)
      p=point(a.x+(a.x-lead.x)*travel,max(.112,a.y-4.9*lossTime**2),a.z+(a.z-lead.z)*travel)
    }else if(failure?.type==='Missed ball')p=point(a.x-Math.sign(pass.a.x)*lossTime*9,max(.112,a.y-4.9*lossTime**2),a.z-.77*lossTime)
    else if(failure?.type==='Tackled')p=point(a.x+4.5*c.s*lossTime,.112+.22*abs(sin(lossTime*10))*Math.exp(-2*lossTime),a.z-.48*lossTime)
    let progress=air?clamp(passTime/(pass.duration-.17)):1
    if(cut)progress=min(.93,progress)
    const duel=s.stage==='duel'?cornerDuel(s,pp,p):null
    lens(s,p,progress,t,duel)
    const hit=made&&elapsed>=0
    let flytime=hit?(1.97-.47*min(1,r.p.y/2.5))*shot.T/shot.a.z:0
    net(hit?rebound(shot,r,flytime):null,elapsed-flytime,shot?.speed||0)
    ball.position.copy(p)
    // Preserve the incoming orientation through contact. All angles come
    // from simulation time so the same flight also spins correctly in replay.
    const baseRoll=pass?pp*14:c.type===4?s.cut*7+s.age*9.62:0
    let roll=baseRoll,sideSpin=pass?.rotationAt?c.s*pass.rotationAt(pp):baseRoll*.09
    if(shot&&t>0){
      // On a goal the net absorbs spin after the ball crosses the line.
      const missed=r.type==='Wide'||r.type==='Over'
      const stop=r.t+(made?flytime:missed?.7:0)
      const live=min(t,stop),tail=(1-Math.exp(-max(0,t-stop)*8))/8
      roll+=(live+tail)*shot.speed*.89
      const u=min(1,live/shot.T)
      const angle=shot.rotationAt(u)
      sideSpin-=angle
      if(tail>0||live>shot.T){
        const rate=(angle-shot.rotationAt(max(0,u-.01)))/(.01*shot.T)
        sideSpin-=rate*(max(0,live-shot.T)+tail)
      }
    }
    ball.rotation.set(.34-roll,-.28+sideSpin,.4+roll*.26,'YXZ')
    shadow(p,.112)
    let yaw=face(a,origin)
    let aimYaw=face(a,shot?shot.at(.01):point(s.aim.x+s.aim.bend*a.z*.2,0,0))
    const kickAngle=yaw+Math.atan2(sin(aimYaw-yaw),cos(aimYaw-yaw))*.72
    const reset=local(point(a.x,0,a.z),yaw,c.type===4?-.36:-1.065,0,c.type===4?.83:1.47)
    const volley=air&&!head&&s.scenario?.finish!=='Shot'
    const plant=contact(a,kickAngle,volley,head)
    const startRun=c.pass?pass.runner(pass.receiver,0):point(a.x,0,a.z+1.74)
    const runPos=air?blend(startRun,local(plant,yaw,-.35,0,.55),progress):reset
    let posePos=blend(runPos,plant,runT**1.32)
    if(head)posePos.y=.23*max(0,sin(PI*clamp((t+.235)/.47)))
    let kick=clamp(.58+t/.59)
    const motion=sin(runT*PI)
    if(t>0)posePos=local(posePos,kickAngle,-.04*ease(t/.4),0,-.42*ease(t/.43))
    let stance=face(runPos,plant)*.52+yaw*.48
    if(air)stance=yaw-.22*c.s
    let stride=air&&passTime>0?clamp((1-progress)*5)*.65:0
    if(c.type===4&&s.active&&!failure)stride=.7*(1-runT)
    if(c.pass&&incoming&&passTime<=0&&s.active)stride=.21
    const service=s.scenario&&incoming?serviceRun(s,passTime,progress,local(plant,yaw,-.35,0,.55),yaw):null
    if(service)players[shooter].at(service.pos,service.angle,{
      run:service.stride,phase:service.phase,kick:service.kick,ready:true})
    else if(duel)players[shooter].at(duel.attack.pos,duel.attack.angle,duel.attack.pose)
    else players[shooter].at(posePos,mix(stance,kickAngle,ease(runT)),{
      run:max(stride,.83*motion,s.move*(1-runT)),phase:air?pp*10.4+runT*3-.7+s.age*1.21:runT*6.08-.48+s.cut*3.33+(c.type===4?s.age*6.1:0),
      ready:(air||c.type===4)&&!shot,lean:s.direction*s.move*.58,
      kick,volley,header:head,jump:posePos.y/.23,celebrationTime:max(0,celebrationTime-.86)*.84,celebrate:made?reaction:0,despair:made?0:reaction})
    if(air){
      const sender=pass.layoff||pass.a,sendTime=passTime-(pass.returnTime||0)
      let angle=face(sender,pass.b)
      let pos=contact(sender,angle,false,false),behind=local(point(sender.x,0,sender.z),angle,c.type===5?-1.64*c.s:-1.04,0,c.type===5?1.01:1.48)
      let run=clamp((sendTime+.73)/.59)
      players[passer].at(blend(behind,pos,run**1.3),angle+.25*(1-run),{kick:clamp(.58+sendTime/.58),phase:run*6.1-.48,run:.83*sin(run*PI),celebrationTime,celebrate:made?reaction:0})
    }
    for(let i=1;i<3;i++){
      if(i===shooter||air&&i===passer)continue
      let p=c.runners[i-1]
      if(!p){players[i].at(null);continue}
      let advance=clamp(t+.3,0,1.6)
      let pt=(c.pass||s.scenario)&&incoming?pass.runner(i-1,pp):point(p.x,0,p.z+1.74*(air?1-progress:0)-1.78*advance)
      players[i].at(pt,face(pt,origin),{phase:(advance+progress)*6.1+(incoming?s.age*3.17:0)+(duel?s.duel.age*2.8:0),run:duel?.34:min(.75,(advance>0||air&&progress<1&&passTime>0)?.68:incoming&&s.active?.34:0)*(1-reaction),celebrationTime:max(0,celebrationTime-i*.14),celebrate:made?reaction:0})
    }
    defense.forEach((actor,i)=>{
      if(duel&&i===duel.mark){
        actor.at(duel.defend.pos,duel.defend.angle,duel.defend.pose)
        return
      }
      const d=c.defenders[i]
      if(!d){actor.at(null);return}
      let pt=incoming?pass.back(i,pp):defPos(c,d,min(1.15,t))
      let dir=face(pt,a)
      if(air)dir=PI+clamp((a.x-pt.x)*.13,-.7,.7)
      if(c.type===4&&d.chase)dir=face(pt,origin)
      if(d.wall)dir=yaw+PI
      if(failure&&pt.y>0)pt.y*=1-ease(lossTime/.26)
      const intercept=cut&&cut.actor===i
      const step=d.wall||d.post?0:t>0?.46:incoming?(passTime>0?.48:s.active?.28:.04):c.type===4&&s.active?.82:s.active&&c.wing?.34:.07
      const challenge=intercept?clamp(.58+lossTime/.57):failure?.type==='Tackled'&&i===0?clamp(.5+lossTime/.57):0
      actor.at(pt,dir,{wall:d.wall,ready:!d.wall,jump:clamp(pt.y/.4),run:step*(1-reaction),phase:s.age*(c.type===4?6.3:3.31)+t*8.7+i*1.2+pp*6.7,
        kick:challenge,header:intercept&&cut.p.y>1.4,volley:intercept&&cut.p.y> .66,despair:made?reaction*.88:0})
    })
    const dive=shot&&r.type!=='Blocked'
    let save=dive?r.k.pose(t):incoming?pass.keeper(pp):{x:c.keeper+(s.active?0:.11*sin(clock*2.1)),y:0,z:c.line,dive:0,lean:s.active?clamp(-c.read*.16,-.58,.58):.35*sin(clock*2.1)}
    const claim=incoming&&pass.cut?.actor===-1?pass.cut:null
    const catchTime=claim?lossTime+min(0,passTime-pass.duration*claim.u):-5
    const catchBall=ease((catchTime+.25)/.24)
    const reachUp=claim?clamp((claim.p.y-1.2)/.95)*(1-ease((catchTime-.04)/.39)):0
    const sprint=air&&incoming&&!cut&&passTime>0?sin(pp*PI)*clamp((pass.keeper(1).z-1.1)/4):0
    let keeperYaw=PI+yaw*.55
    if(claim){
      const approach=ease((catchTime+.41)/.4)
      const direction=face(pass.keeper(claim.u),claim.p)
      keeperYaw+=atan2(sin(direction-keeperYaw),cos(direction-keeperYaw))*approach
      save.x=mix(save.x,claim.p.x+.394*sin(direction),approach)
      save.z=mix(save.z,claim.p.z+.394*cos(direction),approach)
      save.y=.286*reachUp*max(0,cos(clamp(catchTime/.34,-1,1)*PI*.5))
    }
    const saveTarget=dive?shot.at(r.k.contact/shot.T):null
    keeper.at(save,keeperYaw,{ready:true,catchBall,reachUp,saveTarget,
      saveReach:dive?ease((t-r.k.contact+.31)/.31):0,run:sprint*.78,phase:passTime*10,jump:claim?save.y/.29:0,dive:save.dive||0,lean:save.lean||0,landing:dive?ease((t-r.k.contact)/.44):0,saveHeight:saveTarget?.y??1})
    if(claim&&catchTime>-.05){
      const caught=ball.position.lerp(keeper.gloves(),ease((catchTime+.05)/.1))
      shadow(caught,.112)
    }
    let sharp=hypot(camera.position.x,camera.position.z)+1.25
    if(s.stage==='result'&&made)sharp=8.4
    if(s.replay)sharp=max(sharp,v(p).distanceTo(camera.position)+1.3)
    if(incoming)sharp=max(sharp,v(pass.b).distanceTo(camera.position)+1.3)
    if(duel)sharp=v(duel.cam).distanceTo(v(duel.focus))+.34
    compose(scene,sharp,shot&&t>.01&&t<r.t?1:0)
    g.clearRect(0,0,w,h)
    if(s.stage==='aim')guide(shotPath(c,a,{...s.aim,power:.72},head),s,false)
    if(s.stage==='setup'){
      guide(pass,s,true)
      // A chevron above each runner identifies who will meet the cross.
      for(let i=1;i<=2;i++){
        const pp=players[i].root.position
        const at=screen(point(pp.x,2.1+.03*sin(clock*5),pp.z))
        runnerSpots[i-1]={top:at,foot:screen(pp)}
        let active=i===shooter,d=clamp(h/85,7,18)*(active?1:.8)
        g.save();g.translate(at.x,at.y);g.shadowColor='#001227';g.shadowBlur=3
        g.fillStyle=active?(pass.cut?'#ffad64':lime):'#ffffffb9'
        g.beginPath();g.moveTo(-d,-d*.73);g.lineTo(0,-d*.28);g.lineTo(d,-d*.73)
        g.lineTo(d,-d*.23);g.lineTo(0,d*.33);g.lineTo(-d,-d*.23);g.fill();g.restore()
      }
    }
    if(s.stage==='serve'&&pp>.05&&pp<.97){
      for(let j=1;j<=18;j++){
        const u=pp-.003*j
        if(u>0)dot(screen(pass.at(u)),clamp(h/190,2,7)*(1-j/20),'rgba(250,253,255,'+.16*(1-j/19)+')')
      }
    }
    if(!air&&t>0&&t<.5){
      // Individual tufts kicked up by the boot, falling under gravity.
      for(let i=0;i<26;i++){
        const lift=(.85+1.44*abs(sin(i*3.82)))*t-4.905*t*t
        if(lift<0)continue
        const q=screen(local(a,kickAngle,sin(i*27.32)*(.045+1.62*t),lift-.08,-t*(1.9+.88*cos(i*3))))
        if(q.z>1)continue
        g.save();g.translate(q.x,q.y);g.rotate(i+t*11)
        g.fillStyle=i%3?'#669441':'#3f6226';g.globalAlpha=.82*(1-t*1.85)
        g.fillRect(0,0,h*.0018,h*(.002+i%4*.0008));g.restore()
      }
    }
    if(t>0&&elapsed<.045){
      let size=h/820
      for(let i=1;i<=19;i++){
        let u=t-.0036*i
        if(u<0||u>r.t)continue
        let q=screen(shot.at(u/shot.T))
        dot(q,Math.max(1.2,6*size*(1-i/22)),'rgba(255,255,251,'+.15*(1-i/20)+')')
      }
    }
  }
  return {draw,renderer,goalAt,runnerAt,laneAt:buildup.laneAt}
}
