// Procedural squad. The shirt, limbs and face share a skeleton and a single draw call.
// Coordinates in metres. +X is a player's right, -Z is the direction of attack.
import * as T from 'three'
import {boots} from './playerBoots.js'
import {anatomy} from './playerAnatomy.js'

const PI=Math.PI, TAU=2*PI,{sin,cos,abs,max,min}=Math
const clamp=x=>min(1,max(0,x))
function smooth(t){t=clamp(t);return t*t*(3-2*t)}
function mix(a,b,t){return a+(b-a)*t}
const colors={
  // Shirt, panels, side seams, braid, print, shorts, socks.
  attacker:['#ed192f','#aa081d','#70051a','#ffcf6b','#fffdf2','#fffdf5','#c40c26'],
  defender:['#132953','#0b1a39','#07142b','#52defb','#f5faff','#102341','#142349'],
  keeper:['#ffda16','#eba407','#99470c','#38332a','#27222a','#25262b','#ffd225'],
  MUN:['#ed132d','#b40922','#20151d','#faf6e9','#fffdfa','#fffdf9','#13141d'],
  EVE:['#1952d7','#1138ac','#071d6a','#e9edff','#ffffff','#f8faff','#f4f6ff'],
  WOL:['#ffbc11','#ec9213','#1d1610','#191822','#10141d','#1c1b23','#f7a70d'],
  TOT:['#ffffff','#e6eafb','#0c1843','#222753','#111c44','#131f46','#fdfdfc'],
  NEW:['#151720','#050711','#0b0e15','#8cd2ef','#fffefd','#151522','#11131b'],
  green:['#51ff99','#1fc479','#0c6045','#14352a','#0b2b22','#153831','#1fea8d']
}

function paintKit(c,team,role,name,number){
  const ctx=c.getContext('2d'),[primary,shade,dark,trim,ink,shorts]=colors[team]
  const united=team==='MUN'
  const rect=(x,y,w,h,f)=>{ctx.fillStyle=f;ctx.fillRect(x,y,w,h)}
  function polygon(fill,...pts){ctx.beginPath();for(let i=0;i<pts.length;i+=2)ctx.lineTo(pts[i],pts[i+1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
  function shield(x,y,s){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s)
    if(united){
      // Original interlocking monogram on an enamel shield.
      polygon('#271321',-36,-33,0,-29,36,-33,33,9,25,24,0,41,-25,24,-33,9)
      polygon('#ffcc50',-33,-30,0,-26,33,-30,30,9,22,22,0,37,-22,22,-30,9)
      polygon('#a40a1d',-29,-26,0,-22,29,-26,26,8,19,19,0,32,-19,19,-26,8)
      polygon('#ffde75',-22,6,-22,-18,-14,-18,0,-6,14,-18,22,-18,22,6,15,6,15,-9,0,4,-15,-9,-15,6)
      polygon('#fff9df',-12,-2,-6,3,-6,13,0,17,6,13,6,3,12,-2,12,16,0,24,-12,16)
      ctx.restore()
      return
    }
    polygon(trim,-31,-28,0,-33,31,-28,29,9,21,24,0,37,-21,24,-29,9)
    polygon(dark,-25,-23,0,-27,25,-23,23,8,16,20,0,31,-16,20,-23,8)
    polygon(team==='WOL'||team==='TOT'||team==='green'?primary:ink,-20,-15,-14,6,-8,-2,0,15,8,-2,14,6,20,-15,11,-6,0,-18,-11,-6)
    polygon(trim,-8,15,0,20,8,15,0,26)
    for(let i=-1;i<=1;i++){let X=i*18,Y=-45+abs(i)*4;polygon(trim,X,Y-7,X+2,Y-2,X+7,Y-2,X+3,Y+1,X+5,Y+6,X,Y+3,X-5,Y+6,X-3,Y+1,X-7,Y-2,X-2,Y-2)}
    ctx.restore()
  }
  function mark(x,y,s,f){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s)
    polygon(f,-24,14,-7,-14,1,-14,-7,3,13,-14,24,-14,7,14,-1,14,6,1,-10,14)
    ctx.restore()
  }
  rect(0,0,1024,1024,'white')
  const grad=ctx.createLinearGradient(0,0,0,585)
  grad.addColorStop(0,shade);grad.addColorStop(.26,primary);grad.addColorStop(.61,primary);grad.addColorStop(1,shade)
  rect(0,0,1024,585,grad)
  // Subtle jacquard chevrons, ventilated side panels and contrast piping.
  ctx.globalAlpha=.085
  for(let center of [256,768]){
    for(let side of [-1,1])for(let y=-80;y<510;y+=44)
      polygon(shade,center,y+90,center+side*211,y,center+side*211,y+19,center,y+111)
  }
  ctx.globalAlpha=1
  if(team==='NEW'){
    for(const x of [0,512,1024]){
      for(const side of [-1,1])rect(x+side*123-33,0,66,580,'#fbfbfb')
    }
    for(const x of [256,768])rect(x-35,0,70,580,'#fbfbfb')
    // Leave the shirt number legible on a solid back panel.
    rect(89,70,334,391,primary)
  }
  for(let center of [0,512,1024]){
    polygon(shade,center-133,0,center+133,0,center+83,169,center+62,319,center+96,585,center-96,585,center-62,319,center-83,169)
    polygon(dark,center-65,80,center+65,80,center+38,257,center+52,577,center-52,577,center-38,257)
    for(let side of [-1,1]){
      polygon(trim,center+side*85,170,center+side*68,312,center+side*102,570,center+side*96,570,center+side*62,316)
      polygon(trim,center+side*78,0,center+side*180,0,center+side*172,18,center+side*93,27)
    }
  }
  // Shoulder insert, dual heat-sealed tapes, woven striping and hem label.
  for(const x of [0,512,1024]){
    for(const s of [-1,1]){
      polygon(dark,x,0,x+138*s,0,x+93*s,119,x+60*s,143,x+34*s,183,x,186)
      polygon(trim,x+145*s,0,x+151*s,0,x+80*s,128,x+63*s,145)
      polygon(trim,x+159*s,0,x+162*s,0,x+108*s,91,x+95*s,102)
      rect(x+104*s,113,1,403,'rgba(255,250,227,.22)')
    }
  }
  for(let i=0;i<1024;i+=26){
    rect(i,111,2.4,442,'rgba(18,5,13,.118)')
    rect(i+2,111,1.6,442,'rgba(255,247,216,.085)')
  }
  rect(0,561,1024,6,dark);rect(0,570,1024,3,trim)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.lineJoin='round'
  const digits=String(number)
  function numbers(x,y,w,h,out=true){
    ctx.save();ctx.translate(x,y)
    ctx.font='900 200px "Arial Black", "Helvetica Neue", Arial, sans-serif'
    // Square-ended athletic numerals, keyed outline around both glyphs.
    const widths=Array.from(digits).map(s=>ctx.measureText(s).width)
    const track=-5, width=widths.reduce((a,b)=>a+b)+track*(digits.length-1)
    ctx.scale(w/width,h/141)
    let left=-width/2
    for(let i=0;i<digits.length;i++){
      const pos=left+widths[i]/2-(digits[i]==='1'?5:0)
      if(out){
        ctx.strokeStyle=dark;ctx.lineWidth=7;ctx.strokeText(digits[i],pos,1)
        ctx.strokeStyle=trim;ctx.lineWidth=4;ctx.strokeText(digits[i],pos,1)
      }
      ctx.fillStyle=ink;ctx.fillText(digits[i],pos,1)
      if(out){ctx.strokeStyle=dark;ctx.lineWidth=1.5;ctx.strokeText(digits[i],pos,1)}
      left+=widths[i]+track
    }
    ctx.restore()
  }
  numbers(248,302,Math.min(260,134*digits.length),227)
  if(number===10&&role==='attacker'){
    ctx.save();ctx.globalAlpha=.79
    mark(198,386,.23,dark);mark(311,390,.23,dark)
    ctx.restore()
  }
  const label=String(name).toUpperCase().slice(0,12)
  ctx.fillStyle=ink;ctx.font='900 58px "Arial Black","Helvetica Neue",Arial,sans-serif'
  const step=Math.min(38,271/label.length)
  for(let i=0;i<label.length;i++){
    const offset=(i-(label.length-1)*.5)*step
    ctx.save();ctx.translate(256+offset,118+offset*offset*.00082);ctx.rotate(offset*.00176)
    ctx.fillText(label[i],0,0,step*.95);ctx.restore()
  }
  if(united)shield(256,54,.64)
  else mark(256,57,.78,trim)
  mark(667,151,1.04,ink);shield(870,154,.94)
  if(united){
    ctx.fillStyle=ink
    ctx.font='900 56px "Arial Black",Arial,sans-serif'
    ctx.fillText('UNITED',768,241,265)
    rect(700,276,136,4,'#ffcc50')
  }else numbers(768,246,60*digits.length,88,team==='NEW')
  // Sleeve band. Shorts are wrapped independently around each leg.
  rect(0,592,1024,172,primary)
  rect(0,592,1024,20,shade)
  rect(0,721,1024,40,shade);rect(0,732,1024,8,trim);rect(0,742,1024,8,dark);rect(0,750,1024,4,trim)
  for(let x of [0,512,1024]){
    rect(x-50,592,100,130,shade)
    for(let q of [-1,1])rect(x+q*47-7,592,14,130,trim)
    if(united)shield(x,658,.87)
    else{
      rect(x-35,628,70,61,team===role?ink:'#fbfbfe');rect(x-35,630,70,5,trim)
      mark(x,659,1,dark)
    }
  }
  rect(0,768,1024,241,shorts)
  for(let x of [0,512,796]){
    polygon(shade,x-47,768,x+47,768,x+13,917,x+31,1009,x-31,1009,x-13,917)
    rect(x-4,768,8,232,trim)
  }
  rect(0,988,1024,6,shade);rect(0,995,1024,4,trim)
  ctx.save();ctx.translate(910,922);ctx.scale(.81,1)
  ctx.fillStyle=role==='attacker'||team==='EVE'?shade:'#f6f7ff'
  ctx.font='900 84px "Arial Black","Helvetica Neue",Arial,sans-serif';ctx.fillText(digits,0,0)
  ctx.restore()
  ctx.save();ctx.scale(.5,1);shield(768,920,1.15);ctx.restore()
  if(role==='attacker'&&number===10){
    rect(88,627,128,78,'#ffcf54')
    ctx.fillStyle='#241a1c';ctx.font='900 64px Arial,sans-serif'
    ctx.fillText('C',152,669)
  }
  // Warp and weft of fabric
  for(let x=0;x<1024;x+=4){rect(x,0,1,1007,'rgba(0,0,0,.046)');rect(x+1,0,1,1007,'rgba(255,255,255,.04)')}
  for(let y=0;y<1007;y+=4)rect(0,y,1024,1,'rgba(0,0,0,.035)')
  rect(0,1010,1024,14,'#fff')
}

export function createPlayer({role='attacker',number=10,name='SILVA',skin,hair,variant=0,mobile=false}={}){
  const keeper=role==='keeper', striker=role==='attacker'
  // On phones keep the same anatomy, skeleton and every clothing seam,
  // reducing only the subdivisions between them. The foreground striker
  // retains a denser silhouette and a full-resolution kit.
  const lead=striker&&number===10
  const id=abs(Math.round(variant))%64
  const [primary,shade,dark,trim,ink,shorts,socks]=colors[role]
  // The two markers often share the foreground with their opposite numbers.
  // Give each a distinct profile, complexion and hair silhouette.
  if(role==='defender'&&number===4){skin??=0xd9986b;hair??=0x995727}
  if(role==='defender'&&number===8){skin??=0x995634;hair??=0x1e1412}
  skin=skin??[0xb67048,0x82462b,0xdf9767,0x59321f,0xb16a43,0xe4a276,0x683922,0x8c5635][id%8]
  hair=hair??[0x201414,0x161115,0x533123,0x1b1412,0x201517,0x3a2419,0x161315,0x130f11][id%8]
  const boot=striker?['#b8ff2e','#ffab08','#f7f6ef'][id%3]:['#effafc','#ff6124','#dbed29','#1d1a23'][id%4]
  const root=new T.Group(),bones=[],sides=[-1,1]
  let seed=3277+id*9301
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  function joint(parent,x,y,z=0){
    const b=new T.Bone()
    b.position.set(x,y,z);b.idx=bones.length;bones.push(b)
    if(parent)parent.add(b)
    b.rotation.order='ZXY'
    return b
  }
  const hips=joint(null,0,.985),trunk=joint(hips,0,.095),head=joint(trunk,0,.462)
  const limbs=sides.map(s=>{
    const thigh=joint(hips,s*.098,0),shin=joint(thigh,0,-.45),foot=joint(shin,0,-.44)
    const upper=joint(trunk,s*.204,.39),lower=joint(upper,0,-.301),hand=joint(lower,0,-.25)
    const grip=keeper?null:joint(hand,-s*.018,-.087)
    const tips=keeper?null:joint(grip,-s*.01,-.025)
    const thumb=keeper?null:joint(hand,-s*.012,-.044,-.025)
    return {s,thigh,shin,foot,upper,lower,hand,grip,tips,thumb}
  })
  const positions=[],weights=[],indices=[],coords=[],rgb=[],faces=[],seams=[],surface=[]
  // Keep the untextured collar, cuffs, boot accents and socks in sync with
  // the shirt. Record just those vertices and their baked shading once.
  const kitVertices=colors[role].map(()=>[])
  const sockRed=new T.Color(socks).r
  let materialId=0
  const tint=new T.Color()
  // Rows describe elliptical cross sections [height, half width, half depth, depth offset, horizontal offset, ambient multiplier].
  function shell(n,rows,paint,bone,uv=null,adjust=null){
    if(mobile&&n>10)n=max(8,4*Math.round(n*(lead?.62:.45)/4))
    const base=positions.length/3
    for(let j=0;j<rows.length;j++){
      const [height,w,d=w,dz=0,dx=0,ao=1]=rows[j], start=positions.length/3
      for(let i=0;i<=n;i++){
        const u=i/n,a=(u-.25)*TAU, X=sin(a),Z=cos(a)
        const p={x:dx+X*w,y:height,z:dz+Z*d,m:ao,c:typeof paint==='function'?paint(u,j,X,Z):paint}
        if(adjust)adjust(p,a,u,j,X,Z)
        const bind=typeof bone==='function'?bone(p.y,j,p):bone
        if(Array.isArray(bind)){
          const [b1,b2,t]=bind
          indices.push(b1.idx,b2.idx,0,0);weights.push(1-t,t,0,0)
        }else{indices.push(bind.idx,0,0,0);weights.push(1,0,0,0)}
        const light=max(.014,p.m)
        if(!uv&&materialId===0){
          const slot=colors[role].indexOf(p.c)
          if(slot>=0)kitVertices[slot].push(rgb.length/3,light)
          // The two raised panels of sock yarn are pre-tinted in boots().
          else if(p.c.isColor)kitVertices[6].push(rgb.length/3,light*p.c.r/sockRed)
        }
        tint.set(p.c).multiplyScalar(light)
        surface.push(materialId);rgb.push(tint.r,tint.g,tint.b);positions.push(p.x,p.y,p.z)
        if(uv)coords.push(...uv(u,height,j,p))
        else coords.push(.5,.006)
        if(i<n&&j>0){
          const k=start+i,l=k-n-1
          faces.push(l,l+1,k, l+1,k+1,k)
        }
      }
      seams.push(start,start+n)
    }
    const end=base+(rows.length-1)*(n+1)
    for(let i=1;i<n-1;i++)faces.push(base,base+i+1,base+i,end,end+i,end+i+1)
  }
  function oval(b,x,y,z,w,h,d,c,l=10,r=7,m=1,adjust=null){
    const rows=[]
    for(let i=0;i<=r;i++){
      const a=(i/r-.5)*PI,scale=max(.001,cos(a))
      rows.push([y+h*sin(a),w*scale,d*scale,z,x,m*(.88+.12*sin(a))])
    }
    shell(l,rows,c,b,null,adjust)
  }
  function band(b,x,z,y,w,d,h,c,n=18){
    shell(n,[[y-h/2,w,d,z,x,.84],[y+h/2,w,d,z,x]],c,b)
  }
  const jerseyBind=y=>[hips,trunk,smooth((y-.98)/.19)]
  const jerseyUV=(u,y)=>[u,1-(6+565*(1.536-y)/.594)/1024]
  function refine(rows,samples){
    if(mobile)samples=lead?2:1
    const out=[]
    for(let i=0;i<rows.length-1;i++){
      const a=rows[i],b=rows[i+1]
      for(let k=0;k<samples;k++){
        const t=k/samples
        out.push(Array.from({length:6},(_,j)=>mix(a[j]??(j===5?1:0),b[j]??(j===5?1:0),t)))
      }
    }
    return [...out,rows[rows.length-1]]
  }
  // Athletic tapered torso. Asymmetric wrinkles gather at the waistband.
  shell(striker?84:52,refine([
    [.942,.189,.12,.003,0,.56],[.949,.198,.127,.003,0,.9],[.964,.198,.128,.002],
    [.977,.19,.119,.004],[.995,.185,.117,.004],[1.014,.177,.113,.004],[1.032,.175,.113,.003],
    [1.051,.172,.111,.002],[1.074,.169,.106,.003],[1.104,.166,.105,.003],[1.14,.168,.102],
    [1.19,.169,.105],[1.24,.178,.11],[1.29,.189,.119,-.002],[1.338,.196,.124,-.002],
    [1.374,.202,.128,-.004],[1.4,.204,.125,-.002],[1.435,.209,.112,.002],
    [1.46,.218,.104,.002],[1.483,.214,.096,.002],[1.504,.195,.086,.002],
    [1.522,.163,.079,.001],[1.536,.118,.074],[1.548,.075,.069]
  ],striker?4:2),0xffffff,jerseyBind,jerseyUV,(p,a,u,j,x,z)=>{
    const h=p.y,low=smooth((1.23-h)/.225),top=smooth((h-1.325)/.132)
    const absx=abs(x)
    const waist=low*smooth((h-.938)/.039)
    const side=smooth((absx-.24)/.71)
    const load=1.4*sin(10*a+17*h)+.73*sin(6*a+46*h)
    const cross=sin(105*h+6*x+load)*.47+.53*cos(144*h-4*x+sin(6*a+29*h)*1.5)
    const drift=sin(a*17+9*h)+.45*sin(a*21-23*h)
    const blade=sin(57*h+6*absx+sin(8*a+h*16)*1.4)
    const tension=sin(84*h-9*absx+sin(14*a+12*h)*1.6)
    // Stretch from the armholes, drape over the lats and bunching over shorts.
    const shoulderPull=side*smooth((h-1.16)/.159)*(1-smooth((h-1.468)/.061))
    const relief=waist*(.0056*cross+.0016*drift)+.0011*drift+
       shoulderPull*(.0028*blade+.0019*tension)+side*.0011*tension
    p.x+=x*relief
    p.z+=z*relief
    p.y+=.006*low*sin(a*4+1.3)+.003*cos(a*2)-.004*top*absx
    const hollow=(z>0?1:0)*Math.exp(-x*x*48)*smooth((h-1.19)/.11)
    p.z+=z*top*(.008*absx-.004*hollow)
    p.m*=1+relief*19-.26*absx**8-.115*hollow-.1*waist
    p.m*=1-.28*side*smooth((1.475-h)/.13)*smooth((h-1.166)/.092)
    if(h>1.52&&z<0)p.y-=.008*z*z
  })
  // Crew neck and piping.
  shell(36,[[1.527,.093,.078],[1.541,.097,.082],[1.546,.093,.08],[1.552,.084,.076],[1.553,.073,.072]],
    (u,j)=>j===2||j===3?trim:dark,trunk,null,(p,a,u,j,x,z)=>{p.y-=z<0?.014*z*z:.003})
  // Pelvis hidden behind hem and shorts.
  shell(24,[[.825,.04,.038,.005,0,.56],[.856,.096,.078,.007,0,.74],[.902,.134,.097,.004],[.967,.154,.097,.003,0,.84]],shorts,hips)
  // Male head and hands from the same topology, sculpted and reweighted for
  // the outfield skeleton. Vertex AO retains the tiny creases at game distance.
  const skinTone=new T.Color(skin),hairTone=new T.Color(hair)
  const blendA=[.26,.72,.06,1,.16,.02,.81][id%7],blendB=[.16,.01,.03,0,.85,.16,.06][id%7]
  const faceWidth=1+sin(id*2.406)*.042
  const repeat=(v)=>v-Math.floor(v)
  const g=x=>Math.exp(-x*x)
  function model(part,s,morph){
    const base=positions.length/3,{p:verts,f,ao}=part
    for(let i=0;i<verts.length;i+=3){
      const at=i=>verts[i]/16000+(part.a?(part.a[i]*blendA+part.b[i]*blendB)/6400:0)
      const p={x:at(i),y:at(i+1),z:at(i+2),m:ao[i/3]/230}
      tint.copy(skinTone)
      const [a,b,amount]=morph(p,tint)
      indices.push(a.idx,b.idx,0,0);weights.push(1-amount,amount,0,0)
      tint.multiplyScalar(p.m)
      surface.push(materialId);rgb.push(tint.r,tint.g,tint.b);positions.push(p.x*s,p.y,p.z);coords.push(.5,.006)
    }
    for(let i=0;i<f.length;i+=4){
      const a=base+f[i],b=base+f[i+1],c=base+f[i+2],d=base+f[i+3]
      if(s>0)faces.push(a,c,b,a,d,c)
      else faces.push(a,b,c,a,c,d)
    }
  }
  const lip=new T.Color(skin).multiply(new T.Color(.81,.49,.54))
  const stubble=id===12?.56:id===11?.82:[.71,.17,.5,.24,.12,.02,.79][id%7]
  materialId=1
  model(anatomy.head,1,(p,color)=>{
    const {y,z}=p,side=abs(p.x),face=clamp((-z-.008)*22)
    const neck=1-smooth((y-1.553)/.063)
    p.x*=mix(faceWidth,1.02,neck)
    p.z*=1-.15*neck
    if(y<1.58){
      p.m*=.44+.5*smooth((y-1.511)/.078)
      p.x*=1-.38*smooth((1.562-y)/.056)
      const radial=Math.hypot(p.x/.074,p.z/.067)
      const scale=1-smooth((1.592-y)/.039)*max(0,1-1/max(radial,.01))
      p.x*=scale;p.z*=scale
    }
    const cheeks=g((side-.047)/.026)*g((y-1.655)/.025)*face
    color.r*=1+.11*cheeks;color.g*=1-.08*cheeks
    const eyes=g((side-.032)/.023)*g((y-1.688)/.013)*face
    const lowerLid=g((side-.032)/.018)*g((y-1.677)/.006)*face
    p.m*=1-.34*eyes-.14*lowerLid
    const mouth=g((y-1.62)/.009)*g(side/.022)*smooth((-z-.085)/.021)
    color.lerp(lip,mouth)
    p.m*=1-.17*mouth
    const beard=smooth((1.632+.031*smooth((side-.025)/.043)-y)/.026)*face
    const moustache=g((y-1.635)/.0065)*g(side/.023)*face
    const sideburn=g((side-.064)/.013)*smooth((1.703-y)/.03)*face
    color.lerp(hairTone,clamp(beard*(.64+.44*random())+moustache+sideburn*.68)*stubble)
    // Tapered fade over the ears and through the nape.
    const edge=1.62+.032*smooth((.067-z)/.083)+.071*smooth((.006-z)/.072)
    const buzz=smooth((y-edge-.001)/.064)*(1-smooth((side-.072)/.01)*smooth((1.723-y)/.02))
    color.lerp(hairTone,clamp(buzz*(.97+random()*.11)))
    p.m*=.967+.064*random()
    return [trunk,head,smooth((y-1.5)/.094)]
  })
  for(const s of sides){
    const x=s*.0307*faceWidth
    materialId=4
    oval(head,x,1.688,-.0802,.0154,.0089,.0154,0xdfc4ab,16,10,.47)
    oval(head,x,1.689,-.094,.0067,.0059,.0021,0x26191a,14,6)
    oval(head,x,1.689,-.0954,.0036,.0033,.0012,0x0e1011,12,5)
    oval(head,x+.0016,1.691,-.0966,.00085,.00086,.00086,0xfffafa,6,4)
    oval(head,s*.034*faceWidth,1.702,-.098,.0225,.0035,.0033,hair,20,6,.88,p=>{
      const k=(p.x*s/faceWidth-.034)/.0225
      p.z+=.007*k+.0025*k*k;p.y+=.0022*k-.0036*k*k;p.m*=.9+.2*random()
    })
  }
  // Hair follows the skull in narrow, irregular rows. Sideburns are faded
  // into the skin and the top alternates between coils, sweeps and close crops.
  materialId=2
  const style=id%7,curly=style===1||style===3||style===6
  const lift=[.012,.004,.002,.022,.001,.016,.008][style]
  const waves=style===5?-1:1
  const haircut=(u,q)=>{
    const a=(u-.25)*TAU,s=sin(a),c=cos(a),fore=smooth((.52-c)/1.24)
    const edge=1.672+.02*smooth((.75-c)/.79)+.045*smooth((.15-c)/.78)-.012*Number(style===2)*smooth(.5-c)
    const start=1.751-edge
    const angle=PI*.5*clamp((q-.34)/.66)
    const ridge=sin(27*a+4*sin(q*8)+.61*sin(q*23))
    const frizz=sin(75*a+sin(q*28)*2)*cos(19*q+14*a)
    const t=sin(angle),r=cos(angle)
    const shell=smooth(q/.27)
    let x=s*(.077-.018*(1-shell))*r
    let z=c*(.102-.032*(1-shell))*r-.005
    const width=.94+.059*shell+lift*(curly?2:1)*smooth((q-.15)/.32)
    const sweep=sin(41*a+sin(12*a)+sin(5*q)*6+cos(12*q+1.3*a))
    const push=curly?.0042*ridge+.0031*frizz:.0016*sweep+.00065*ridge+.0008*frizz
    x*=faceWidth*width
    z*=width*.98
    x+=s*push*r+.016*waves*t*t*(1-Number(curly))
    z+=c*push*r-.008*t
    const rise=t*(.056+lift)+push*t*r+(1-Number(curly))*(-.012*s*waves+.007*fore)*r*t
    const neck=1-smooth((.064-c)/.29)
    const y=edge+start*smooth(q/.46)+rise+.003*r*sin(7*a+q*3)-.009*neck*(1-shell)
    return {x,y,z,shade:(.56+.46*shell+.16*ridge+.14*frizz+.23*t)*(.82+.29*random()),a}
  }
  const rings=Array.from({length:mobile?14:striker?40:25},(_,i)=>[i*.001,.001])
  shell(striker?92:60,rings,hair,head,null,(p,a,u,j)=>{
    const q=j/(rings.length-1),h=haircut(u,q)
    p.x=h.x;p.y=h.y;p.z=h.z;p.m=h.shade
    if(style===6){
      p.x*=.99
      p.y+=.01*smooth((p.y-1.73)/.036)
    }
    if(style===5)p.z-=.013*smooth((p.y-1.737)/.045)
    if(id===12){
      const tip=smooth((p.y-1.745)/.065)
      p.y+=.012*tip;p.x-=.012*tip
      p.m*=1+tip*(.68+.54*sin(a*38+q*16))
    }
    if(style===1)p.y-=.005*smooth((p.y-1.73)/.055)

  })
  // Individual broken-up locks provide a natural silhouette at the edges.
  const locks=style===3?(mobile?52:striker?190:132):0
  for(let n=0;n<locks;n++){
    const u=repeat(.61803399*n),q=.4+.53*random(),h=haircut(u,q)
    const rad=.007+.004*random()
    const y=rad
    const d=rad
    oval(head,h.x*.97,h.y-.004,h.z*.97,rad,y,d,hair,6,4,.7+.83*random(),p=>{
      const t=(p.y-h.y)/y
      p.x+=.003*cos(t*3)+.001*t
    })
  }
  materialId=0
  for(const {s,thigh,shin,foot,upper,lower,hand,grip:knuckles,tips,thumb:digit} of limbs){
    const x=.098*s,ax=s*.204
    const kitBind=(y,j,p)=>[hips,thigh,smooth((.966-y)/.111)*mix(1,smooth(abs(p.x)*15),smooth((y-.79)/.08))]
    const shortUV=(u,y)=>[s===1?(573+446*u)/1024:.5*u,1-(772+227*(.996-y)/.286)/1024]
    // Loose shorts, side gusset with a small raised seam.
    shell(striker?52:32,refine([
      [.71,.086,.099,0,x,.76],[.715,.089,.101,0,x,.99],[.724,.089,.101,0,x],
      [.745,.087,.099,0,x],[.787,.089,.101,0,x],[.82,.092,.108,.001,x],
      [.859,.097,.111,.004,x*.97],[.888,.098,.113,.007,x*.93],[.921,.097,.11,.007,x*.88],
      [.944,.095,.104,.006,x*.85],[.96,.084,.096,.003,x*.84],[.974,.077,.081,.003,x*.84]
    ],striker?4:2),0xffffff,kitBind,shortUV,(p,a,u,j,X,Z)=>{
      const f=.009*sin(a*8+p.y*14)+.014*sin(a*5-p.y*24)
      p.z+=.003*cos(a*7-p.y*16)
      p.x+=X*f*.087
      p.y+=.013*X*s+.005*Z+f*.12
      p.m*=1+f*5-.21*clamp(.9-X*s*2)*clamp(.72-abs(Z))-.19*clamp((p.y-.86)*12)
      // Blend each trouser leg into a shared waistband. The inside seams
      // converge at the pelvis and retain matching skinning weights.
      const hip=smooth((p.y-.766)/.111),t=Math.acos(Math.min(1,s*X))/PI
      const arc=Math.min(1,t/.813)*PI*.5
      const width=.19-.011*smooth((p.y-.904)/.067)
      const depth=.118-.006*smooth((p.y-.918)/.056)+.005*Z
      const crease=.002*sin(11*a+p.y*63)+.001*cos(6*a-p.y*19)
      const x2=s*(width*cos(arc)-.006*smooth((t-.63)/.19))
      const z2=Math.sign(Z)*sin(arc)*(depth+crease)*clamp((1-t)/.1875)+.002
      p.x=mix(p.x,x2,hip);p.z=mix(p.z,z2,hip)
      p.m*=1-.265*smooth((t-.645)/.32)-.14*smooth((p.y-.904)/.06)
      const pleat=sin(a*13+sin(a*4+20*p.y)*1.1+p.y*13)+.45*cos(21*a-p.y*18)
      const crease2=Math.pow(max(0,sin(69*(p.y+.048*s*X)+1.9*sin(8*a+p.y*12))),3)*smooth((p.y-.75)/.08)
      const puckering=.0021*pleat+.0038*crease2
      p.z+=Z*puckering;p.x+=X*puckering
      p.m*=1+.042*pleat+.088*crease2-.18*smooth((p.y-.893)/.054)
      if(Z>0)p.m*=.95
    })
    materialId=3
    model(anatomy.leg,s,(p,color)=>{
      const sh=smooth((.604-p.y)/.141),cuff=smooth((.55-p.y)/.083)
      p.x=.098+(.006*smooth((p.y-.54)/.125))+(p.x-.098)*(1.02-.17*cuff-.15*smooth((p.y-.703)/.071))
      p.z-=.027*cuff+.005
      p.z*=1.05-.17*cuff-.24*smooth((p.y-.679)/.083)
      p.x=mix(p.x,.098+(p.x-.098)*.74,smooth((p.y-.674)/.084))
      p.m*=1-.52*smooth((p.y-.61)/.109)-.13*cuff-.19*clamp((.077-p.x)*24)
      color.g*=.97
      return [thigh,shin,sh]
    })
    materialId=0
    boots({shell,band,oval,x,s,shin,foot,boot,socks,trim,shade,dark,ink,keeper,striker,number,id,primary})
    // Upper arm follows shoulder rotation. Forearm tapers into taped wrist.
    if(!keeper){
      materialId=(s===1&&striker&&number===10)?5:3
      model(anatomy.arm,s,(p,color)=>{
        const handWeight=smooth((.954-p.y)/.067)
        const wrist=smooth((p.y-.88)/.07)
        const upperWeight=smooth((p.y-1.1)/.134)
        const width=mix(.91,1.21,wrist)*(1-.15*smooth((p.y-1.25)/.081))
        p.x=ax*s+(p.x-.204)*width
        p.x+=.0016*g((p.y-1.1)/.056)
        p.z*=width
        p.z+=.011*upperWeight
        p.z*=1-.12*smooth((p.y-1.241)/.063)
        if(p.y<.917){
          const fingers=smooth((.834-p.y)/.099)
          const thumb=smooth((-p.z-.039)/.028)*smooth((p.y-.793)/.027)
          p.x+=.026*thumb-.014*fingers
          p.z*=1-.205*handWeight-.23*fingers-.12*thumb
          p.y+=.025*fingers-.009*thumb
          color.r*=1+.076*handWeight
          if(thumb>.08&&p.z<-.036)return [hand,digit,smooth((-p.z-.036)/.016)]
          if(p.y<.85){
            if(p.y<.818)return [knuckles,tips,smooth((.818-p.y)/.026)]
            return [hand,knuckles,smooth((.85-p.y)/.032)]
          }
        }
        p.m*=.985+.03*random()-.31*smooth((p.y-1.231)/.062)
        return handWeight?[lower,hand,handWeight]:[lower,upper,upperWeight]
      })
      materialId=0
    }else{
      const armBind=y=>[upper,lower,smooth((1.237-y)/.126)]
      shell(18,[
      [.896,.029,.032,.001,ax],[.922,.029,.033,.002,ax],[.95,.03,.034,.001,ax],
      [.981,.031,.036,.001,ax],[1.02,.034,.04,0,ax],[1.067,.039,.043,-.001,ax],
      [1.105,.043,.047,.001,ax],[1.14,.043,.046,.004,ax],[1.168,.04,.042,.008,ax],
      [1.19,.04,.043,.004,ax],[1.228,.043,.048,.002,ax],[1.26,.048,.054,.001,ax],
      [1.308,.052,.059,.001,ax,.76],[1.351,.056,.061,.002,ax,.6],[1.419,.058,.063,.002,ax]
    ],primary,armBind,null,(p,a,u,j,X,Z)=>{if(s*X<0)p.m*=.8;if(j===8)p.m*=.88})
    }
    shell(striker?40:28,refine([
      [1.288,.058,.065,0,ax,.75],[1.296,.059,.066,0,ax],[1.329,.059,.065,0,ax],
      [1.365,.06,.068,0,ax],[1.421,.068,.081,0,ax],[1.456,.071,.084,.002,ax-.002*s],
      [1.475,.071,.083,.002,ax-.007*s],[1.49,.064,.075,.002,ax-.011*s],[1.504,.051,.064,.002,ax-.014*s],
      [1.514,.029,.044,.002,ax-.021*s],[1.517,.006,.011,.002,ax-.031*s]
    ],striker?3:2),0xffffff,(y,j,p)=>[trunk,upper,.25+.75*max(smooth((1.538-y)/.122),smooth((abs(p.x)-.165)/.095))],
    (u,y)=>[(striker&&number===10&&u>.065&&u<.226?.26:u),1-(595+(1.542-y)*641)/1024],(p,a,u,j,X,Z)=>{
      const cap=smooth((p.y-1.35)/.12)
      p.y+=.007*s*X*(1.-cap)-.33*cap*(s*p.x-.179)
      const fold=(.0026*sin(a*6+p.y*28)+.0016*sin(a*14-p.y*25))*(1.-.87*smooth((p.y-1.454)/.048))
      p.x+=fold*X;p.z+=fold*Z;p.m+=fold*13
      p.m*=.98+.047*sin(a*6+p.y*18)-.24*clamp(-X*s)
    })
    if(striker&&number===10&&s===-1){
      band(upper,ax,0,1.363,.066,.076,.068,0x5c1815,28)
      band(upper,ax,0,1.363,.067,.077,.058,0xffcf54,28)
      shell(24,[[1.335,.068,.078,0,ax],[1.39,.068,.078,0,ax]],0xffffff,upper,
        (u,h,j)=>[(152+min(1,max(-1,(u-.19)*9))*56)/1024,1-(j?632:701)/1024])
    }
    if(keeper||s===-1||id%3===1){
      band(lower,ax,0,.953,.034,.038,.05,keeper?dark:'#fcfcf7')
      band(lower,ax,0,.977,.034,.038,.006,keeper?ink:'#e1e4e4')
      band(lower,ax,0,.935,.034,.038,.005,keeper?trim:'#e6e6e6')
    }
    if(!keeper)continue
    const palm=0xf9ffff,glove=1.4
    const strap=0x202633,grip=0xf1fdff
    // Padded latex keeper gloves with individual finger spines and cuff tape.
    shell(20,[
      [.813,.018,.041,-.008,ax],[.828,.031,.059,-.006,ax],[.849,.039,.064,-.006,ax],
      [.876,.038,.057,-.005,ax],[.899,.034,.047,-.005,ax],[.915,.031,.041,-.003,ax],
      [.933,.034,.04,-.001,ax],[.944,.033,.039,0,ax]
    ],(u,j,X,Z)=>j>=5?(j===6?trim:strap):s*X<0?palm:strap,hand)
    for(let j=0;j<4;j++){
      const X=ax-s*.004,z=(j-1.5)*.02*glove-.005,dy=[.006,0,.006,.016][j]
      const push=(j-1.5)*.004
      shell(10,[
        [.764+dy,.006,.007,z+push,X-s*.017,.72],[.771+dy,.012,.013,z+push,X-s*.012],
        [.791+dy,.013,.014,z+push*.51,X-s*.008],[.799+dy,.013,.015,z+push*.44,X-s*.006],
        [.816+dy,.014,.015,z,X],[.841,.017,.016,z,X]
      ],(u,k,x)=>x*s<.5?grip:k===3?primary:strap,hand)
      oval(hand,ax+.032*s,.861+2*dy,z,.007,.029,.008,primary,8,6)
    }
    oval(hand,ax-s*.023,.854,-.056,.017,.056,.018,grip,14,9,.94,
      p=>{p.x+=s*(p.y-.863)*.24;p.z+=(p.y-.867)*.5})
  }
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geom.setAttribute('surface',new T.Uint8BufferAttribute(surface,1))
  geom.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geom.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
  geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  geom.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  geom.setIndex(faces);geom.computeVertexNormals()
  const normals=geom.attributes.normal,N=new T.Vector3(),Q=new T.Vector3()
  for(let i=0;i<seams.length;i+=2){
    const a=seams[i],b=seams[i+1]
    N.fromBufferAttribute(normals,a).add(Q.fromBufferAttribute(normals,b)).normalize()
    normals.setXYZ(a,N.x,N.y,N.z);normals.setXYZ(b,N.x,N.y,N.z)
  }
  // Repaint in place when changing teams so an entire season still uses
  // one skinned mesh and a single texture per visible player.
  const c=document.createElement('canvas')
  c.width=c.height=mobile&&!lead?512:1024
  if(c.width!==1024)c.getContext('2d').scale(c.width/1024,c.height/1024)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=mobile?2:8;map.wrapS=T.RepeatWrapping
  const mat=new T.MeshStandardMaterial({vertexColors:true,map,roughness:.82})
  let currentTeam
  function setKit(team=role){
    if(currentTeam===team)return
    const label=team==='MUN'&&number===10?'VALE':name
    paintKit(c,team,role,label,number)
    map.needsUpdate=true
    const attr=geom.attributes.color
    kitVertices.forEach((points,slot)=>{
      tint.set(colors[team][slot])
      for(let i=0;i<points.length;i+=2){
        const m=points[i+1]
        attr.setXYZ(points[i],tint.r*m,tint.g*m,tint.b*m)
      }
    })
    attr.needsUpdate=true
    currentTeam=team
  }
  // Rest-space shading keeps the stubble, skin and textile weave attached to
  // the rig even through large twists. No changes to the scene lights needed.
  mat.onBeforeCompile=shader=>{
    const varying='varying vec3 vSkinPos; varying float vSurface;\n'
    shader.vertexShader=varying+'attribute float surface;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSkinPos=position;vSurface=surface;`)
    shader.fragmentShader=varying+`
      float fibreNoise(vec3 p){
        p=fract(p*.11369);p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 v=vSkinPos;float grain=fibreNoise(floor(v*1274.))-.5;
      float pore=fibreNoise(floor(v*233.))-.5;
      float fabric=1.-step(.5,vSurface);
      float hair=1.-step(.5,abs(vSurface-2.));
      float skin=1.-fabric-hair;
      if(vSurface>.5&&vSurface<1.5){
        float fade=smoothstep(1.614,1.707,v.y);
        float back=smoothstep(.005,.055,v.z);
        float ears=smoothstep(.065,.078,abs(v.x))*(1.-smoothstep(1.672,1.709,v.y));
        float tapered=back*fade*(1.-ears);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.011,.008,.008),.78*tapered);
        diffuseColor.rgb*=1.+(.05+.66*tapered)*grain;
        float jaw=(1.-smoothstep(1.627,1.642,v.y))*smoothstep(1.57,1.595,v.y)*(1.-smoothstep(-.07,-.025,v.z));
        diffuseColor.rgb*=1.+.37*jaw*(grain-.42);
      }
      float sweep=sin((v.y+v.x*.65-v.z*.35)*2137.+sin(v.x*305.)*6.+sin(v.z*71.)*5.);
      float weave=sin(v.y*1208.)*sin(v.x*1263.);
      if(vSurface>4.5){
        // Two bands of blackwork wrap the captain's right forearm.
        float k=v.y+.0016*sin((v.x+v.z)*28.);
        float jerseyRing=abs(k-1.077);
        float thinLine=abs(jerseyRing-.021);
        float mark=1.-smoothstep(.012,.013,jerseyRing);
        mark+=1.-smoothstep(.0017,.0027,thinLine);
        float slash=abs(sin(18.*atan(v.x-.204,v.z)+k*118.));
        float tattoo=mark*(.77+grain*.065-.17*(1.-smoothstep(.0,.28,slash)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.016,.013,.014),tattoo);
      }
      diffuseColor.rgb*=1.+fabric*(.064*grain+.03*weave)+skin*(.057*grain+.04*pore)+hair*(.65*grain+.46*pore+.22*sweep);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=.65*hair+.78*fabric+.5*skin;
    `).replace('#include <opaque_fragment>',`
      float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      outgoingLight+=vec3(.11,.16,.23)*edge*max(.04,normal.y*.7+.37)*(.63+hair);
      #include <opaque_fragment>
    `)
  }
  const body=new T.SkinnedMesh(geom,mat)
  body.add(hips);body.castShadow=true;body.receiveShadow=true
  body.frustumCulled=mobile
  // A conservative bound encloses every tracked run and goalkeeper dive,
  // without a per-frame rescan of the skin to cull off-camera players.
  if(mobile)body.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),keeper?3.2:2)
  body.bind(new T.Skeleton(bones))
  root.add(body)

  // Solve ankle targets in hip space to keep studs grounded through the approach,
  // support phase, strike and recovery. Ankles counter-rotate at contact.
  function plant({thigh,shin,foot},lateral,forward,drop,pitch,toeOut){
    const plane=Math.hypot(drop,lateral),r=min(.88999,max(.09,Math.hypot(plane,forward)))
    const roll=Math.atan2(lateral,drop)
    const flex=-Math.acos((r*r-.45*.45-.44*.44)/(.9*.44))
    const swing=Math.atan2(forward,plane)+Math.acos((r*r+.45*.45-.44*.44)/(.9*r))
    thigh.rotation.set(swing,0,roll)
    shin.rotation.set(flex,0,0)
    foot.rotation.set(pitch-flex-swing,toeOut,-roll*.93)
  }
  const strike=[
    // time, hips, ankle forward / height / sideways, ankle pitch, chest lean / open / roll, arms spread
    [0,   .915, .29,.12,.05, .10, -.22,-.12, .02, .43,.34],
    [.16, .881, .07,.10,.05,-.05, -.28,-.25, .06, .83,.43],
    [.32, .926,-.53,.25,.11,-.78, -.22,-.48, .15,1.12,.58],
    [.43, .944,-.70,.55,.16,-1.07,-.14,-.51, .19,1.44,.48],
    [.51, .921,-.38,.31,.14,-.87, -.19,-.25, .21,1.55,.46],
    [.58, .915, .21,.116,.105,-.23,-.29, .03,.22,1.51,.53],
    [.66, .948, .64,.399,.092,-.22,-.30, .29,.19,1.29,.66],
    [.74, .952, .77,.596,.031,-.14,-.30, .42,.13, .94,.69],
    [.84, .919, .61,.313,-.035,-.23,-.31, .33,.11, .63,.73],
    [.94, .88,  .42,.11,.018,-.01,-.25, .18,.05, .43,.40],
    [1,   .927, .26,.098,.047,.02, -.19, .07,.02, .32,.26]
  ]
  const highStrike=[
    [0,   .916, .07,.109,.055,.03,-.18,-.1,.02,.46,.44],
    [.22, .888,-.18,.15,.143,-.28,-.14,-.21,.18,.91,.48],
    [.39, .893,-.52,.57,.35,-.88,.05,-.37,.28,1.26,.66],
    [.49, .879,-.18,.65,.41,-.96,.08,-.29,.27,1.33,.82],
    [.58, .916, .63,.813,.202,-.36,.12,.10,.31,1.39,1.08],
    [.66, .933, .79,1.10,.087,-.12,.13,.3,.29,1.29,.96],
    [.75, .952, .76,1.05,-.01,-.07,.08,.39,.23,1.12,.89],
    [.88, .932, .59,.45,.013,-.17,-.12,.21,.14,.91,.69],
    [1,   .916, .21,.098,.043,.03,-.21,.07,.06,.46,.31]
  ]
  const motion=new Float64Array(11)
  function sample(sequence,t){
    let i=1
    while(i<sequence.length-1&&sequence[i][0]<t)i++
    const a=sequence[max(0,i-2)],b=sequence[i-1],c=sequence[i],d=sequence[min(i+1,sequence.length-1)]
    const duration=c[0]-b[0],v=(t-b[0])/duration
    for(let j=1;j<c.length;j++){
      const m0=duration*(c[j]-a[j])/(c[0]-a[0]),m1=duration*(d[j]-b[j])/(d[0]-b[0])
      motion[j]=mix(b[j],c[j],smooth(v))+v*(1-v)*((1-v)*m0-v*m1)
    }
  }
  const posture=sin(id*4.33+.8),build=cos(id*1.8)
  if(!striker&&!keeper)body.scale.set(1+.045*posture,1+.021*build,1+.035*posture)
  // The hands meet the shot in the chest's frame, after accounting for
  // the keeper's yaw, translation and roll. The glove centre is 8 cm beyond
  // the wrist. Leave a little elbow flex even at maximum reach.
  const target=new T.Vector3(),inv=new T.Quaternion()
  const aim=new T.Vector3(),pole=new T.Vector3()
  const X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3()
  const frame=new T.Matrix4(),rotation=new T.Quaternion()
  function saveArm(leg,sign,weight,land){
    const {s,upper,lower,hand}=leg,lead=s===sign
    const x=target.x*s-.204+.079, y=target.y-.39
    // The off hand reaches across in front of the chest, never through
    // the head. Sweep the arms forward on take-off instead of windmilling.
    const overhead=smooth((y-.095)/.37)
    const inward=smooth((.04-x)/.29)
    const forward=max(.11,min(.34,-target.z+.05))+inward*(.37-.31*overhead)
    const reach=min(.825,max(-.74,y))
    const side=min(1.125,max(-.44+.28*overhead,x))
    aim.set(side*s,reach,-forward)
    aim.lerp(X.set(s*(lead?-.072:-.34),lead?.61:.34,lead?-.14:-.388),land)
    // Guide elbow out and back and solve the shoulder in this plane.
    // The rest chain points down (-Y), positive flexion points forward (-Z).
    const a=.301,b=.33
    // Interpolate the glove path, not a pair of potentially antipodal
    // shoulder quaternions. The elbow plane follows the reaching hand.
    X.set(0,-b,0).applyQuaternion(lower.quaternion)
    X.y-=a
    X.applyQuaternion(upper.quaternion)
    const loft=sin(PI*weight)
    aim.lerp(X,1-weight)
    aim.z-=loft*(lead?.18:.295)
    aim.x+=s*loft*.034
    const radius=lead?.629:.624,length=max(.41,aim.length())
    const r=length>.567? .567+(radius-.567)*Math.tanh((length-.567)/(radius-.567)):length
    const flex=Math.acos((r*r-a*a-b*b)/(2*a*b))
    const sweep=Math.atan2(b*sin(flex),a+b*cos(flex))
    aim.normalize()
    pole.set(0,0,1).applyQuaternion(upper.quaternion)
    pole.lerp(X.set(s*.87,-.27,mix(.85,.085,inward)),weight)
    pole.addScaledVector(aim,-pole.dot(aim)).normalize()
    Y.copy(aim).multiplyScalar(-cos(sweep)).addScaledVector(pole,-sin(sweep))
    X.crossVectors(Y,pole).normalize()
    Z.crossVectors(X,Y)
    rotation.setFromRotationMatrix(frame.makeBasis(X,Y,Z))
    upper.quaternion.slerp(rotation,smooth(weight/.22))
    lower.rotation.set(mix(lower.rotation.x,flex,weight),0,lower.rotation.z*(1-weight))
    // Turn the broad, padded face of each glove towards the shot.
    const spin=-s*(.5+.64*mix(overhead,.6,land))
    hand.rotation.set(mix(hand.rotation.x,-.065,weight),mix(hand.rotation.y,spin,weight),mix(hand.rotation.z,-s*.065,weight))
  }
  function pose({time=0,run=0,phase=0,kick=0,volley=false,header=false,jump=0,dive=0,wall=false,ready=false,celebrate=0,celebrationTime=celebrate*1.1,despair=0,lean=0,landing=0,saveHeight=1,saveTarget=null,saveReach=0,catchBall=0,reachUp=0,duel=null,shuffle=null,skill=null}={}){
    kick=clamp(kick);run=clamp(run);jump=clamp(jump)
    const K=smooth(kick/.13)*smooth((1-kick)/.081),extension=clamp(abs(dive)),sign=dive>0?1:-1
    const land=clamp(landing)*smooth((extension-.15)/.31),D=mix(extension,1,land)
    const t=time+id*1.1784,breath=sin(t*2.72),quiet=sin(t*1.82+.1)
    const idle=(1-D)*(1-K)*(1-run)*(1-jump),rock=sin(t*1.03+.58)
    const poised=idle*Number(striker&&!ready)*(1-celebrate)*(1-despair)
    const windup=smooth(kick/.39)*smooth((.60-kick)/.22),follow=smooth((kick-.38)/.21)*smooth((1-kick)/.27)
    const save=keeper?(1-D)*(1-run*.7):0
    // The scorer braces, drives one fist up and pulls it back towards
    // the shoulder. The opposite arm and torso counterbalance the motion.
    const hero=id%2?-1:1
    const age=celebrationTime
    const thrust=smooth((age-.28)/.41)
    const pull=smooth((age-.72)/.29)
    const settle=smooth((age-1.14)/.75)
    const cheer=celebrate*(thrust-.83*pull+.24*settle)
    const marking=!wall&&!keeper&&ready?1-run*.86:0
    const bounce=run*(.033*cos(phase*2)-.075)
    let height=.961+.0027*breath+bounce-poised*(.018+.008*rock)-(wall?.016+.011*posture:0)-save*.145-marking*.06
    let chestX=-.092-.019*breath-poised*(.035+.035*rock)-run*.19-save*.24-marking*.11-despair*.17
    let chestY=(striker?-.186-.034*rock:.06*posture)+.026*quiet-run*.21*cos(phase)
    let chestZ=.014+.035*posture+.025*rock+.007*poised-.073*run*sin(phase)-.16*lean
    let lookX=.008+.021*sin(t*.81)-despair*.66+celebrate*.28
    let lookY=.074*sin(t*1.55)-.088*poised+lean*.21+.064*posture+(striker?-.081:.032)*idle
    if(striker)lookX-=idle*(.081+.185*smooth((cos(1.16*t+2.91)-.61)/.39))
    if(K>0){
      if(header){
        height=mix(height,.923-.075*windup,K)
        chestX=mix(chestX,.19*windup-.288*follow,K)
        chestZ*=1-K;chestY*=1-K;lookX-=.15*follow
      }else{
        sample(volley?highStrike:strike,kick)
        height=mix(height,motion[1],K)
        chestX=mix(chestX,motion[6],K);chestY=mix(chestY,motion[7],K)
        chestZ=mix(chestZ,motion[8],K)
        lookX-=.31*K*(1-smooth((kick-.52)/.26))
      }
    }
    if(celebrate){
      height+=celebrate*(-.052+.071*thrust-.065*pull+.047*settle)
      chestX=mix(chestX,-.21+.36*thrust-.24*pull+.078*settle+.012*breath,celebrate)
      chestY=mix(chestY,hero*(-.15+.39*thrust-.52*pull+.11*settle+.014*quiet),celebrate)
      chestZ=mix(chestZ,hero*(.01+.132*thrust-.22*pull+.038*settle),celebrate)
      lookX=mix(lookX,.14+.22*thrust-.42*pull+.26*settle,celebrate)
      lookY+=hero*celebrate*(.12-.34*thrust+.27*pull)
    }
    if(duel){
      // Staggered plant, shoulder contact, eyes on the incoming delivery.
      const {brace,side,pressure,step,roll,watch,rise}=duel
      height=mix(height,.854-.039*pressure+.018*cos(2*step)+.005*roll,brace)
      chestX=mix(chestX,-.28-.121*pressure-.097*roll,brace)
      chestY=mix(chestY,side*((striker?-.24:.27)+.12*cos(step)-.17*roll),brace)
      chestZ=mix(chestZ,-side*(.113+.096*pressure+.245*roll),brace)
      lookY=mix(lookY,watch+.07*side*sin(step*.53),1-.45*duel.release)
      lookX=mix(lookX,rise+.022*sin(step*.72),1-.45*duel.release)
    }
    if(skill){
      const {drop,weight,lean:tilt}=skill
      // Load the supporting leg, then drop the shoulder on the fake.
      height=mix(height,.879-.064*drop,weight)
      chestX=mix(chestX,-.22-.15*drop,weight)
      chestZ=mix(chestZ,-.34*tilt,weight)
      chestY=mix(chestY,.162*tilt,weight)
      lookX=mix(lookX,-.18-.096*drop,weight)
      lookY=mix(lookY,-.215*tilt,weight)
    }
    if(catchBall){
      height=mix(height,.925,catchBall)
      chestX=mix(chestX,-.055,catchBall)
      chestY*=1-catchBall;chestZ*=1-catchBall
      lookX=mix(lookX,.44*reachUp-.29,catchBall)
    }
    if(jump>0&&!K)height=mix(height,.973,jump)
    // Rise from the crouch on high shots and recover to a balanced stance
    // after a central stop. A diving save follows its own landing instead.
    const gather=keeper?max(saveReach,extension)*(1-.94*(landing-land)):0
    if(gather){
      const near=1-smooth((D-.2)/.63)
      const scoop=smooth((.93-saveHeight)/.66)
      height-=.29*gather*near*scoop
      chestX-=.34*gather*near*scoop
      const rise=gather*smooth((saveHeight-1.34)/.63)
      height+=rise*min(.43,.19+.62*max(0,saveHeight-2.01)+.53*D*D)
      chestX=mix(chestX,.017,rise)
    }
    hips.position.y=mix(mix(height,.96,D),.231-root.position.y,land)
    hips.position.x=idle*(.014*rock-.012*posture)+poised*(-.024+.016*rock)
    hips.position.x+=sign*.083*gather*(1-land)*smooth(extension/.21)-hero*.045*cheer
    const tilt=D*1.51
    hips.rotation.set(0,0,-sign*tilt)
    trunk.rotation.set(mix(chestX,-.072-.171*land,D),chestY*(1-D)+sign*.32*land,mix(chestZ,-.021*sign,D))
    head.rotation.set(mix(lookX-chestX*.79,.081,D),mix(lookY-chestY*.86,.01,D),mix(-chestZ*.72,-.11*sign,D))
    if(gather){
      if(saveTarget)target.copy(saveTarget).sub(root.position).applyQuaternion(inv.copy(root.quaternion).invert())
      else target.set(sign*min(1.18,.24+extension*1.46),saveHeight-root.position.y,-.11)
      target.sub(hips.position).applyQuaternion(inv.copy(hips.quaternion).invert())
      target.sub(trunk.position).applyQuaternion(inv.copy(trunk.quaternion).invert())
    }
    for(const leg of limbs){
      const {s,thigh,shin,foot,upper,lower,hand}=leg
      const wave=s*cos(phase),lift=max(0,-s*sin(phase)),drive=max(0,s*sin(phase))
      const shift=(striker?.143:.048+.032*posture)*s
      let lateral=s*(.083+.003*quiet+save*.178+marking*.11-(wall?.022+.019*posture:0))-hips.position.x
      let forward=-shift+.014*quiet
      let ankle=.096, pitch=0, toe=-s*(.144+.075*s)
      lateral=mix(lateral,s*.012,run);forward=mix(forward,.365*wave-.15*lift,run)
      ankle+=run*(.016+.29*lift**1.8+.058*max(0,-wave)*(1-drive))
      pitch+=run*(.08*wave-.44*lift-.115*max(0,-wave));toe*=1-.74*run
      if(shuffle?.weight){
        // Jockey laterally in midfield. The planted boot slides back in
        // hip space while the other foot lifts to take the next step.
        const {side,drive:advance,weight}=shuffle
        lateral=mix(lateral,s*.164+.19*side*wave,weight)
        forward=mix(forward,.271*advance*wave-.056*run*lift,weight)
        ankle=mix(ankle,.096+.149*run*lift,weight)
        pitch=mix(pitch,-.21*run*lift,weight)
      }
      if(duel){
        const {brace,side,step}=duel,inside=s===side
        const load=sin(step)*s
        lateral=mix(lateral,s*(inside?.068:.185),brace)
        forward=mix(forward,(inside?.134:-.136)+.057*cos(step)*s,brace)
        ankle+=.036*max(0,load)*brace
        pitch-=.16*max(0,load)*brace
      }
      if((!K||header)&&jump){
        forward=mix(forward,wall?-.096:-.24+.14*s,jump);ankle+=jump*(wall?.058:.166+.06*s)
        pitch-=.48*jump
      }
      if(K&&!header){
        if(s===1){
          forward=mix(forward,motion[2],K);ankle=mix(ankle,motion[3],K)
          lateral=mix(lateral,motion[4],K);pitch=mix(pitch,motion[5],K)
          toe=mix(toe,.075+.14*windup,K)
        }else{
          const settle=smooth((kick-.68)/.28)
          forward=mix(forward,.025-.112*settle,K);ankle=mix(ankle,.096+.062*settle,K)
          lateral=mix(lateral,-.039,K);pitch=mix(pitch,-.36*settle,K)
          toe=mix(toe,.095,K)
        }
      }
      if(skill){
        const {feet,weight}=skill,aim=feet[s===skill.side?0:1]
        lateral=mix(lateral,aim.x-hips.position.x-s*.098,weight)
        forward=mix(forward,aim.f,weight)
        ankle=mix(ankle,aim.y,weight)
        pitch=mix(pitch,.12*(aim.y-.096),weight)
        toe=mix(toe,-s*.095,weight)
      }
      plant(leg,lateral,forward,height-ankle,pitch,toe)
      if(D>0){
        const trailing=s===sign
        thigh.rotation.x=mix(thigh.rotation.x,trailing?.22:.59,D)+(trailing?.53:.24)*sin(PI*D)+land*(trailing?.12:.52)
        thigh.rotation.z=mix(thigh.rotation.z,s*(trailing?.041-.074*land:.28-.29*land),D)-sign*.21*sin(PI*D)
        shin.rotation.x=mix(shin.rotation.x,trailing?-.31:-1.01,D)-(trailing?.73:.36)*sin(PI*D)-land*(trailing?.25:.41)
        foot.rotation.x=mix(foot.rotation.x,-.38,D);foot.rotation.z*=1-D
      }
      let ax=-.233+.052*quiet*s+.105*s*posture+.055*s*rock,az=.14+.022*sin(t*2.3+s),ay=-s*.13
      let bend=.461+.062*quiet+.11*s,across=-.122,turn=.041
      // The elbow follows its opposite knee. A small phase lag keeps the
      // forearm relaxed through the turns at either end of the stride.
      const swing=s*cos(phase-.16)
      ax=mix(ax,-.316-.704*swing,run)
      az=mix(az,.18+.064*swing,run)
      ay=mix(ay,s*(.109-.125*swing),run)
      bend=mix(bend,1.31-.27*s*cos(phase-.32),run)
      across*=1-run
      turn+=run*.066
      if(wall){
        ax=.118+.055*build+.047*s;az=.077+.022*posture;bend=.58+.082*posture+.085*s;across=-.688;ay=.12*s;turn=-.188
        az+=.065*jump;bend+=.082*jump
      }else if(keeper){
        ax=mix(ax,.034,save);az=mix(az,.576+.056*quiet,save)
        bend=mix(bend,.712,save);across=mix(across,.264,save);turn=.104
        // Meet the ball with open gloves, then fold the elbows into the chest.
        if(catchBall){
          ax=mix(ax,.31+2.02*reachUp,catchBall)
          az=mix(az,.13-.06*reachUp,catchBall)
          ay*=1-catchBall
          bend=mix(bend,1.79-1.34*reachUp,catchBall)
          across=mix(across,-.405+.125*reachUp,catchBall)
          turn=mix(turn,-.18,catchBall)
        }
      }else if(marking){
        az+=marking*.242;ax-=.073*marking;bend+=.23*marking
      }
      if(K){
        const left=s<0
        // Reach out on the plant side, sweep back through contact and
        // let the forearm follow the shoulder as the foot drops.
        const spread=header?.69+.31*windup+.11*jump:motion[left?9:10]*(left?.82:.88)
        const swing=header?.31*windup-.34*follow:left?.36*windup-.41*follow:-.51*windup+.21*follow
        const open=header?.86+.13*jump:left?.56-.21*windup+.20*follow:.87-.31*windup-.13*follow
        az=mix(az,spread,K);ax=mix(ax,swing-.13,K)
        ay=mix(ay,s*(left?-.21:.14),K)
        bend=mix(bend,open,K)
        across=mix(across,-.067,K)
      }
      if(skill){
        const {drop,weight,lean:tilt}=skill
        ax=mix(ax,-.146-s*.49*tilt,weight)
        az=mix(az,.36+.26*drop-s*.117*tilt,weight)
        ay=mix(ay,s*.19,weight)
        bend=mix(bend,.72+s*.18*tilt,weight)
      }
      if(duel){
        // The runner gets a forearm in front. The marker's adjacent arm
        // stays behind, so the elbows never hinge through one another.
        const {side,brace,roll,pressure,step}=duel,inside=s===side
        const drive=sin(step)*.19+roll*.28
        ax=mix(ax,inside?(striker?.61:-.74)+drive:-.36-drive,brace)
        az=mix(az,inside?(striker?.39:.17):.53+.23*pressure-.11*roll,brace)
        ay=mix(ay,s*(inside?-.24:.11),brace)
        bend=mix(bend,inside?(striker?1.31:1.02):1.32+.24*cos(step),brace)
        across=mix(across,inside?.13:-.24,brace)
        turn+=.03*brace
      }
      if(celebrate){
        const high=s===hero
        const raise=high?thrust:0
        const drive=high?pull:0
        const up=high?.11+.36*raise-.32*drive:-.35+.31*thrust-.46*pull+.28*settle
        const out=high?.3+2.23*raise-1.76*drive+.29*settle:.42+.62*thrust-.74*pull+.12*settle
        // Rotate the elbow axis out as the shoulder elevates. The wrist
        // follows the forearm and the fingers close into a fist.
        const roll=high?.06-.85*raise-.19*drive:-.13
        ax=mix(ax,up+.014*breath,celebrate)
        az=mix(az,out+.018*quiet,celebrate)
        ay=mix(ay,s*roll,celebrate)
        bend=mix(bend,high?1.72-1.33*raise+1.66*drive-.21*settle:.96-.48*thrust+.83*pull-.39*settle,celebrate)
        across*=1-celebrate
        turn=mix(turn,-.017,celebrate)
      }else if(despair){
        ax=mix(ax,-.11,despair);az=mix(az,.16,despair)
        bend=mix(bend,.26,despair);across=mix(across,-.124,despair)
      }
      upper.rotation.set(ax,ay,az*s);lower.rotation.set(bend,0,across*s)
      hand.rotation.set(.026+.025*quiet,(.13+.1*rock)*s,s*turn)
      if(gather)saveArm(leg,sign,smooth(gather/.87),land)
      if(leg.grip){
        const close=mix(.055+.706*run+.087*marking+(duel?.24*duel.brace:0),hero===s?1:.91,celebrate)
        leg.thumb.rotation.x=-.52*close
        leg.thumb.rotation.y=-s*.54*close
        hand.rotation.y-=s*mix(.57*run+(duel?.48*duel.brace:0),s===hero?.95:.38,celebrate)
        hand.rotation.z+=s*(.15*celebrate+.11*run)
        leg.grip.rotation.z=-s*1.19*close
        leg.tips.rotation.z=-s*1.58*close
        leg.tips.scale.set(1,1-.23*close,1-.06*close)
      }
    }
  }
  pose()
  function gloves(){
    const hands=limbs.map(arm=>arm.hand.localToWorld(new T.Vector3(0,-.08,0)))
    return hands[0].lerp(hands[1],.5)
  }
  return {root,pose,gloves,setKit}
}
