import {point,blend,clamp,ease,mix} from './football.js'

const {PI,sin,cos,atan2,hypot}=Math
const face=(a,b)=>atan2(a.x-b.x,a.z-b.z)
const turn=(a,b,k)=>a+atan2(sin(b-a),cos(b-a))*k
const burst={x:-1.16,f:2.34},trail={x:.37,f:1.45}

function challenge(b){
  const {move:m,carrier,skill:{side,actor}}=b
  const from=m.attack[carrier],to=m.defense[actor]
  const yaw=face(from,to),c=cos(yaw),s=sin(yaw)
  // Positive across points toward the fake. Positive ahead is goalward.
  const spot=(across,ahead,h=0)=>point(from.x+c*side*across-s*ahead,h,from.z-s*side*across-c*ahead)
  return {spot,yaw}
}

// Use the same landing positions to restart normal play after the cut.
export function skillExit(b){
  const {move:m,carrier,skill:{actor}}=b
  const {spot}=challenge(b)
  const attack=m.attack.slice(),defense=m.defense.slice()
  attack[carrier]=spot(burst.x,burst.f)
  defense[actor]=spot(trail.x,trail.f)
  return {attack,defense}
}

// Convert planted ankles on the grass to the actor's own hip frame as
// the pelvis shifts and turns. The defender faces the opposite direction.
function pose(actor,side,yaw,x,f,weight,drop,lean,boots,facing=1){
  const angle=actor.yaw-yaw
  const feet=boots.map(([ax,af,y])=>{
    const dx=(ax-x)*side,df=af-f
    return {x:dx*cos(angle)+df*sin(angle),f:df*cos(angle)-dx*sin(angle),y}
  })
  actor.pose.skill={side:side*facing,feet,weight,drop,lean:side*facing*lean}
}

export function skillFrame(b,frame){
  const {move:m,skill:d,carrier}=b
  const {age,elapsed:t,side,actor}=d
  const {spot,yaw}=challenge(b)
  const a=frame.attack[carrier],def=frame.defense[actor]
  const won=d.status==='won',lost=d.status==='lost',step=d.kind==='Step-over'
  const ready=ease(age/.34)
  // The first tap is the start of the fake. The defender reacts a beat
  // later, committing their weight to the wrong foot.
  const clock=d.firstAt==null?0:age-d.firstAt
  const fake=ease(clock/(step?.48:.36)),bite=ease((clock-.14)/.42)
  const load=ease((fake-.28)/.72)
  const bounce=.5+.5*sin(age*6.3)
  const sway=.031*sin(age*4.1)
  let ax=mix(sway,step?.15:.24,load),af=.023*ready+.062*load
  let dx=.043*sin(age*5.2)+.18*bite,df=1.65-.064*ready-.16*bite
  let hip=.12*load,guard=-.12*bite
  let lean=load*.87+sway*4,pressure=bite*.54
  let drop=.19+bounce*.13+load*.54,crouch=.27+.45*bite
  let bx=.022*fake,bf=.42+.034*ready+.028*load
  let lift=0
  // Circle a boot over the ball, or sell the body feint with a much
  // wider plant and a low shoulder. Keep the support foot on its studs.
  const sweep=sin(PI*fake)
  const plant=step?[.18+.30*fake-.29*sweep,-.05+.274*fake+.238*sweep,.096+.296*sweep]:
    [.19+.39*fake,-.05+.208*fake,.096+.087*sweep]
  const touch=[-.185,.036,.096]
  const block=[.235+.305*bite,1.54-.31*bite,.096+.087*sin(PI*bite)]
  const poke=[-.192,1.65,.096]
  const drive=won?ease((t-.21)/.22):0,turnBack=won?ease((t-.25)/.42):0
  if(won){
    // Push the ball with the outside of the other boot. It rolls faster
    // than the runner for the first stride before he catches up.
    const reach=ease(t/.16),stepOut=ease((t-.16)/.255)
    const push=ease((t-.148)/.36),stride=clamp((t-.10)/.62)
    ax=mix(ax,burst.x,ease((t-.075)/.54))
    af=mix(af,burst.f,stride**1.63)
    lean=mix(lean,-1,ease(t/.25))
    hip-=.29*stepOut
    touch[0]+=.337*ease(t/.095)-.83*stepOut
    touch[1]+=.27*ease((t-.055)/.105)+.51*stepOut
    touch[2]+=.106*sin(PI*reach)+.04*sin(PI*stepOut)
    bx=mix(bx,-1.31,push)
    bf+=(af-.085)*ease((t-.148)/.08)+.44*sin(PI*clamp((t-.148)/.572))
    lift=.056*sin(PI*push)
    const lunge=ease(t/.235)
    dx=mix(dx+.25*lunge,trail.x,turnBack)
    df=mix(df-.218*lunge,trail.f,turnBack)
    block[0]+=.15*lunge;block[1]-=.316*lunge
    block[2]+=.095*sin(PI*lunge)
    poke[0]+=.212*lunge;poke[1]-=.122*lunge
    poke[2]+=.082*sin(PI*lunge)
    pressure+=.32*lunge
    crouch+=.27*lunge
  }else if(lost){
    // The defender plants square and nicks the ball diagonally away.
    // Stop the attacker's stride, leaving the loose ball in view.
    const lunge=ease(t/.29),recoil=ease((t-.25)/.36),away=clamp((t-.261)/.459)
    dx=mix(dx,.12,lunge);df=mix(df,1.07,lunge)
    guard*=1-lunge
    poke[0]=mix(poke[0],.027,lunge)
    poke[1]=mix(poke[1],bf+.296-.125*recoil,lunge)
    poke[2]+=.108*sin(PI*lunge)
    block[1]=mix(block[1],1.34,lunge)
    ax+=.086*recoil;af-=.236*recoil
    touch[1]-=.31*recoil;touch[2]+=.13*sin(PI*recoil)
    bx-=1.35*away*(1.26-.26*away)
    bf-=.43*away;lift=.072*sin(PI*away)
    crouch+=.28*lunge
    lean-=.54*recoil
    drop+=.12*recoil
  }

  const end=spot(burst.x,burst.f)
  const sprint=face(end,m.route.p)
  a.p=spot(ax,af)
  a.yaw=turn(turn(a.yaw,yaw-side*hip,ready),sprint,drive)
  a.pose.run=mix(.16,1,drive)
  a.pose.phase=2*PI*(af-burst.f)/3.4
  pose(a,side,yaw,ax,af,ready*(1-drive),drop,lean,[plant,touch])
  def.p=spot(dx,df)
  def.yaw=turn(yaw+PI-side*guard,face(def.p,a.p),turnBack)
  def.pose.run=.51*sin(PI*turnBack)
  pose(def,side,yaw,dx,df,ready*(1-turnBack),crouch,pressure,[block,poke],-1)

  const release=won?ease((t-.46)/.26):0
  const toe=point(end.x+.15*cos(sprint)-.55*sin(sprint),.112,end.z-.15*sin(sprint)-.55*cos(sprint))
  const ball=blend(spot(bx,bf,.112+lift),toe,release)
  frame.ball=blend(frame.ball,ball,ready)
  frame.roll+=ready*hypot(bx,bf-.42)/.112
  frame.skill={side,yaw,age,actor,drive,recovery:lost?ease(t/.72):0,
    // Fixed throughout the shot so a background runner cannot pop in as
    // the lens pans. Keep the near side of the sideline view unobstructed.
    foreground:spot(-5.7,.75)}
  return frame
}
