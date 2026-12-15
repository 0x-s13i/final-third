import {blend,clamp,ease,point,mix} from './football.js'
import {createPlay} from './play.js'

export const scenarioNames=['Cutback','One-two','Lofted pass']
const {hypot,sin,PI}=Math
const distance=(p,q)=>hypot(p.x-q.x,p.z-q.z)

// A firm pass on turf slows between contacts. Let the first skip die out
// before the receiver strikes, keeping the ball at boot height.
function alongGrass(a,b,u,seconds){
  const p=blend(a,b,u*(1+.14*(1-u)))
  const t=u*seconds
  if(t<.21)p.y+=4.905*t*(.21-t)
  else if(t<.29)p.y+=4.905*(t-.21)*(.29-t)
  return p
}

export function createScenario(index,seed=0,round=0,level='Pro',habit=0,finishTime=0){
  const s=createPlay(1,seed,round,level,habit,finishTime)
  const {c}=s,side=c.s,k=Math.floor(seed/2)%3
  const spot=(x,z,y=0)=>point(side*x,y,z)
  const ball=(x,z)=>spot(x,z,.112)
  // Mark both ends of each run. They also define the exact positions
  // inherited by the shot collision model at the moment play slows down.
  let a,b,layoff,run,decoy,markers,keeper
  if(index===0){
    // The near-post run pulls a defender deep. Fire the ball back towards
    // the penalty spot while the keeper shuffles across from the near post.
    const x=[.85,-2.65,3.3][k],z=[11.3,10.65,12.6][k]
    a=ball(13.8+k,1.95+.38*k)
    b=ball(x,z)
    run=spot(x-1.65,z+5.2)
    decoy=[spot(6.2,6.1),spot(3.8,3.2)]
    markers=[
      [spot(x-3.8,z-2.3),spot(x-2.4,z-1.34)],
      [spot(6.4,4.74),spot(4.96,2.97)],
      [spot(2.8,6.24),spot(1.2,5.15)],
      [spot(-7.54,5.1),spot(-5.88,5.16)]
    ]
    keeper=[spot(2.55,.99),spot(1.14+.13*x,1.73)]
  }else if(index===1){
    // No.10 feeds the wall player then bursts around the central marker
    // and onto a first-time return pass through the gap.
    const x=[1.46,2.56,.54][k],z=[11.8,13.6,10.48][k]
    a=ball(-2.68,z+7.96)
    layoff=ball(8.35+.4*k,z+4.2)
    b=ball(x,z)
    run=a
    decoy=[spot(-7.63,z+3.5),spot(-5.45,z-3.24)]
    markers=[
      [spot(-3.63,z+4.65),spot(x-2.52,z+1.03)],
      [spot(3.82,z+1.54),spot(5.92,z+1.11)],
      [spot(-4.84,z-1.31),spot(-3.74,z-3.8)],
      [spot(8.17,z-.35),spot(7.14,z-2.47)]
    ]
    keeper=[spot(-.48,.94),spot(.86,2.44)]
  }else{
    // A clipped pass clears a jumping centre back. The keeper leaves his
    // line as the striker races between the two defenders for the volley.
    const x=[-2.74,1.84,-3.74][k],z=[11.2,12.9,10.34][k]
    a=ball([7.54,10.42,5.23][k],28.62+k*.67)
    b=spot(x,z,.78)
    run=spot(x-1.7,z+8.47)
    decoy=[spot(9.45,z+7.47),spot(6.54,z-1.16)]
    const mid=mix(a.x*side,x,.52)
    markers=[
      [spot(mid-1.58,mix(a.z,z,.52)+1.1),spot(mid+1.68,mix(a.z,z,.52)-1.6)],
      [spot(x-4.3,z+7.69),spot(x-2.18,z+1.05)],
      [spot(x+3.28,z+6.18),spot(x+2.52,z+.85)],
      [spot(10.84,z+5.65),spot(8.26,z+.34)]
    ]
    keeper=[spot(.42,1.51),spot(x*.32,3.34)]
  }
  const first=layoff?distance(a,layoff)/13.48:0
  const last=distance(layoff||a,b)/[16.4,12.62,13.28][index]
  const duration=first+last
  // Control transfers to the shooter for the last fraction of flight,
  // so all defenders and the keeper must finish their runs by this point.
  const travel=u=>ease(u*duration/(duration-.17))
  const onRun=([start,end],u)=>blend(start,end,travel(u))
  const pass={
    a,b,loft:false,receiver:0,bend:0,duration,cut:null,power:[.58,.44,.74][index],
    run,layoff,returnTime:first||undefined,
    at(u){
      if(layoff&&u*duration<first)return alongGrass(a,layoff,u*duration/first,first)
      const t=clamp((u*duration-first)/last)
      if(index!==2)return alongGrass(layoff||a,b,t,last)
      const p=blend(a,b,t)
      p.y+=4.905*last**2*t*(1-t)
      return p
    },
    back(i,u){
      const p=onRun(markers[i],u)
      if(index===2&&i===0)p.y=.45*sin(PI*clamp((u-.34)/.35))
      return p
    },
    runner(i,u){return onRun(decoy,u)},
    keeper(u){return onRun(keeper,u)}
  }
  s.scenario={index,name:scenarioNames[index],finish:index===2?'Volley':'Shot',
    clock:[3.18,2.96,2.82][index],power:[.69,.63,.65][index]}
  c.wing=a;c.origin=b;c.runners=[decoy[1]]
  c.defenders=markers.map(([p])=>p)
  c.backs=c.defenders.map(d=>({...d}))
  c.start=c.keeper=keeper[0].x
  c.line=keeper[0].z
  s.pass=pass;s.a=b;s.pt=-.6
  return s
}
