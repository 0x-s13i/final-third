// All build-up positions are in the same field metres as the finishes.
// The three lanes lead to the striker, an overlapping winger or an early
// delivery from the opposite wing. Ownership persists from pass to pass.
import {point,blend,clamp,ease,makeChance} from './football.js'

const {min,max,hypot,cos,PI}=Math
const spot=(x,z)=>point(x,0,z)
const distance=(p,q)=>hypot(p.x-q.x,p.z-q.z)
const seconds={Normal:7.8,Pro:6.3,Elite:4.8}
const period={Normal:5.7,Pro:4.7,Elite:3.9}
const lanes=[1,0,2]
const behind=(p,z)=>spot(p.x,p.z+z)

export function newBuild(seed=0,variant=0,level='Pro'){
  const side=seed%2?-1:1
  const style=(seed+variant)%3
  const depths=[[52.5,40.5,27.5],[41.5,26.5],[48,37,25]][style]
  const carrier=[0,1,2][style]
  const line=depths[0]
  const base=[spot(-side*2,line-5),spot(-side*11,line-4),spot(side*11,line-6)]
  base[carrier]=spot([0,-7,8][style]*side,line)
  const b={seed,side,depths,style,level,variant,count:depths.length,phase:0,elapsed:0,room:0,
    title:['Counterattack','Quick break','Wing play'][style]}
  startPhase(b,base,carrier,null)
  return b
}

function startPhase(b,base,carrier,previous){
  b.base=base
  b.carrier=carrier
  b.previous=previous
  b.selected=1
  b.age=0
  b.beat=0
  b.velocity=null
  b.mode='choose'
  b.move=null
  b.slots=[0,1,2,3,4]
  b.total=seconds[b.level]+(b.phase===0?.65:0)
  b.press=(b.seed*2+b.variant+b.phase+carrier*2)%3
  b.routes=lanes.map(to=>option(b,to))
  if(b.side<0)b.routes.reverse()
  updatePositions(b)
}

function option(b,to){
  const last=b.phase===b.count-1,carry=b.carrier===to
  let p,finish=null
  const sign=to===0?0:to===1?-b.side:b.side
  if(last){
    finish=[4,1,3][to]
    const chance=makeChance(finish,b.seed)
    const receiver=chance.wing||chance.origin
    p=spot(receiver.x,receiver.z)
  }else{
    const z=b.depths[b.phase+1]
    const pull=clamp(b.base[b.carrier].x*.22,-3,3)
    p=spot(sign*(b.phase===0&&b.count===3?11:14)+pull,z+(to?1.3:-1.25))
  }
  const kind=carry?'dribble':to===0?'through':last||b.carrier!==0?'wide':'pass'
  let name
  if(last)name=to===0?(carry?'Dribble':'Through ball'):to===1?'Early cross':carry?'Down the line':'Overlap'
  else if(carry)name='Dribble'
  else if(b.previous===to)name='Return pass'
  else if(kind==='wide')name='Switch play'
  else if(!to)name='Through ball'
  else name=b.phase===0?'Pass':'Overlap'
  return {p,to,kind,name,finish}
}

// Each marker shuttles across the path to the receiver. A marker who can
// reach the ball before it crosses his line can take it. The same distance
// controls the indicator and the actual contact, with no random outcome.
function updatePositions(b){
  const {age,carrier,routes,level,slots}=b
  const progress=age/b.total
  b.attack=b.base.map((p,i)=>behind(p,-progress*(i===carrier?1.9:3.1)))
  const from=b.attack[carrier]
  b.defense=[]
  for(let i=0;i<routes.length;i++){
    const r=routes[i],d=distance(from,r.p)
    const carry=r.kind==='dribble'
    const line=blend(from,r.p,carry?.63:.71)
    const swing=(b.style===2?-1:1)*b.beat+(i-b.press)/3
    const gap=.32+2.1*(1-cos(2*PI*swing))
    const sign=i===0?-1:i===2?1:b.side
    const reach=(carry?1.48:1.16)+min(.6,d*.022)+(level==='Normal'?-.24:level==='Elite'?.24:0)
    const marker=spot(line.x+sign*gap*(from.z-r.p.z)/d,line.z+sign*gap*(r.p.x-from.x)/d)
    r.blocker=slots[i]
    r.contact=line
    r.quality=clamp((distance(marker,line)-reach)/2.3)
    r.open=r.quality>0
    b.defense[r.blocker]=marker
  }
  // A fourth man presses from behind, another holds the last line.
  const close=1-ease(progress)
  b.defense[slots[3]]=spot(from.x+b.side*(.66+3.4*close),from.z+.5+4.9*close)
  b.defense[slots[4]]=spot(-b.side*4+from.x*.12,b.depths[b.phase+1]?b.depths[b.phase+1]-6:7)
}

export function setBuildLevel(b,level){
  if(!b||b.mode!=='choose'||level===b.level)return false
  const remaining=1-b.age/b.total
  b.level=level
  b.total=seconds[level]+(b.phase===0?.65:0)
  b.age=(1-remaining)*b.total
  updatePositions(b)
  return true
}

// Reassign cover duties by minimum running distance instead of swapping
// players' positions when possession moves from one wing to the other.
function matchMarkers(old,targets){
  let order
  let best=Infinity
  const slots=[]
  function visit(mask,cost){
    if(cost>=best)return
    if(slots.length===5){best=cost;order=slots.slice();return}
    const target=targets[slots.length]
    for(let i=0;i<5;i++){
      if(mask&(1<<i))continue
      slots.push(i)
      visit(mask|(1<<i),cost+distance(old[i],target)**2)
      slots.pop()
    }
  }
  visit(0,0)
  return order
}

function teammates(b,route){
  const z=b.depths[b.phase+1]
  if(z!=null){
    const out=[]
    for(const r of b.routes)out[r.to]=r===route?r.p:behind(r.p,r.to===0?-2.7:-1.2)
    return out
  }
  // Arrive at exactly the location of the existing delivery or shot.
  const {side,seed}=b
  const box=[spot(side*2,13+Math.floor(seed/2)),spot(-side*6.8,11),spot(side*9,15)]
  box[route.to]=route.p
  return box
}

export function playRoute(b,timeout=false){
  if(b.mode!=='choose')return
  const from=b.attack[b.carrier]
  const route=timeout?{kind:'dribble',name:'Tackled',to:b.carrier,p:from,contact:spot(from.x+b.side*.79,from.z-.2),blocker:b.slots[3],open:false}:b.routes[b.selected]
  const intercept=route.open?null:{actor:route.blocker,p:route.contact}
  const target=intercept?.p||route.p
  const dribble=route.kind==='dribble'
  const length=distance(from,target)
  let duration=dribble?.12+length/6.45:.24+length/(length>23?17:14.5)
  let attack,defense,next=null
  if(intercept){
    duration=max(.53,duration)
    const fraction=clamp(duration*.42,0,.55)
    attack=b.attack.map((p,i)=>behind(p,-fraction*3))
    defense=b.defense.map(p=>behind(p,-fraction))
    defense[intercept.actor]=target
    if(dribble)attack[b.carrier]=blend(from,target,clamp(1-1.04/length))
    b.lost=dribble?'Tackled':'Intercepted'
    b.tip=timeout?'Move the ball before the press arrives':'Choose an open lane or wait for the marker to move'
  }else{
    // Quick, well-separated exchanges leave the last defender less
    // time to recover. Carry the earned space into the finishing clock.
    b.room+=route.quality*(1-b.age/b.total)
    attack=teammates(b,route)
    if(route.finish==null){
      next={...b,phase:b.phase+1}
      startPhase(next,attack,route.to,b.carrier)
      next.slots=matchMarkers(b.defense,next.defense)
      updatePositions(next)
      defense=next.defense
    }else{
      b.extra=Math.round(8*b.room/b.count)/10
      const chance=makeChance(route.finish,b.seed)
      defense=b.defense.map((p,i)=>{
        const mark=chance.defenders[i]
        return mark?spot(mark.x,mark.z):behind(p,-2.7)
      })
      const order=matchMarkers(b.defense,defense)
      defense=order.map((_,i)=>defense[order.indexOf(i)])
    }
    // Give off-ball runners enough time to get ahead of the pass.
    for(let i=0;i<3;i++)duration=max(duration,distance(b.attack[i],attack[i])/8.8+(i===b.carrier&&!dribble?.23:0))
    for(let i=0;i<5;i++)duration=max(duration,distance(b.defense[i],defense[i])/9.5)
  }
  b.move={route,t:0,duration,attack,defense,intercept,next}
  b.mode='move'
}

export function advanceBuild(b,dt){
  if(b.mode==='dead'||b.mode==='done')return
  b.elapsed+=dt
  if(b.mode==='choose'){
    const prior=b.defense
    b.age=min(b.total,b.age+dt)
    b.beat+=dt/period[b.level]
    updatePositions(b)
    if(dt>0)b.velocity=b.defense.map((p,i)=>({x:(p.x-prior[i].x)/dt,z:(p.z-prior[i].z)/dt}))
    if(b.age>=b.total){playRoute(b,true);return 'move'}
    return
  }
  const m=b.move
  m.t=min(m.duration,m.t+dt)
  if(m.t<m.duration)return
  if(m.intercept){b.mode='dead';return 'lost'}
  if(!m.next){b.mode='done';return 'finish'}
  const elapsed=b.elapsed
  Object.assign(b,m.next,{elapsed})
  return 'phase'
}
