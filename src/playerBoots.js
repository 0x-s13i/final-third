// A single skinned draw call includes the knitted socks, tape, upper, studs
// and laces. Measurements are in metres. The toe points along -Z.
import {Color} from 'three'
const {abs,max,min,cos,sin,exp,sign,pow}=Math
const clamp=t=>max(0,min(1,t))
const bell=t=>exp(-t*t)
const signedPow=(v,e)=>sign(v)*pow(abs(v),e)
const tint=(color,n)=>new Color(color).multiplyScalar(n)

export function boots({shell,x,s,shin,foot,boot,socks,trim,shade,dark,ink,keeper,striker,number,id}) {
  const lead=striker && number===10
  const detail=lead?48:28
  const chalk=0xeef2ec, carbon=0x141b28
  // Calf cross sections. The rear of the sock is fuller than the shin.
  const shape=[
    [.074,.031,.037,.002,.42],[.102,.034,.041,.002,.6],
    [.117,.035,.042,.002,.76],[.127,.036,.043,.002],
    [.135,.034,.042,.002,.76],[.142,.036,.043,.002],[.148,.034,.042,.002,.84],
    [.16,.035,.042,.002],[.173,.034,.041,.002],[.186,.036,.043,.002,.92],
    [.194,.036,.043,.002],[.2,.035,.042,.002,.77],[.207,.036,.043,.002],
    [.217,.035,.043,.003,.86],[.231,.036,.045,.004],
    [.252,.038,.048,.005],[.271,.041,.05,.007],[.293,.044,.054,.008],
    [.319,.047,.056,.01],[.343,.051,.059,.012],[.367,.054,.062,.014],
    [.385,.055,.064,.014],[.402,.056,.063,.012],[.418,.054,.062,.009],
    [.424,.053,.061,.008,.8],[.429,.055,.063,.008],[.433,.055,.063,.008],
    [.435,.055,.063,.008],[.44,.055,.063,.007],[.442,.055,.063,.007],
    [.449,.055,.062,.006],[.45,.055,.062,.006],[.455,.055,.062,.006],
    [.457,.055,.062,.006],[.469,.054,.061,.005],[.472,.054,.061,.005],
    [.474,.051,.057,.005,.67]
  ]
  const knit=tint(socks,.73), thread=tint(socks,1.23)
  const calf=(u,j,X,Z)=>{
    if(j>24) {
      if([27,28,31,32].includes(j))return trim
      return j===25||j===35?socks:shade
    }
    if(Z>.84&&j>=16&&j<=23)return knit
    if(X*s>.93&&j>16&&j<23)return thread
    return socks
  }
  shell(detail,shape.map(([y,r,d,z,m])=>[y,r,d,z,x,m]),calf,shin,null,(p,a,u,j,X,Z)=>{
    const y=p.y,side=X*s
    if(y>.395){const expand=clamp((y-.395)/.04);p.x+=.0032*X*expand;p.z+=.002*Z*expand}
    const flex=bell((y-.36)/.055)
    const bulge=side<0?bell((y-.346)/.053):bell((y-.377)/.047)
    const rib=cos(a*detail/2)
    const shift=.0016*flex*s
    p.x+=shift+X*.0022*bulge
    if(y>.145&&y<.19){p.x=x+.94*(p.x-x);p.z*=.95}
    p.z+=Z<0?-bell(X*3.7)*.003*flex:(.004*bulge-.0028*bell(X*6)*flex)*Z
    p.m*=.968+.04*rib+(Z<0?.09:0)*flex-.16*max(0,Z)*bell(X*5.7)*flex
    if(y<.235){
      const wave=cos(a*3+y*260+s)+.4*cos(6*a-y*420)
      p.z+=.0012*Z*wave;p.x+=.001*X*wave
      p.y+=.0022*sin(3*a+24*y)
      p.m*=.92+wave*.1
    } else if(y>.418){
      p.y+=.0011*X+.0012*Z
      p.z+=rib*Z*.00028
    }
  })
  // Overlapping grip tape. Small diagonal creases follow the ankle.
  if(!keeper&&(lead||id%3!==1)){
    const wraps=[[.146,.035,.043,.7],[.149,.037,.045,.92],[.153,.037,.045,1],
      [.163,.036,.044,.94],[.165,.036,.044,.8],[.167,.037,.045,.96],
      [.176,.037,.045,.91],[.18,.038,.046,1],[.185,.037,.045,.86]]
    shell(24,wraps.map(([y,w,d,f])=>[y,w,d,.002,x,f]),id%2===0?chalk:shade,
      shin,null,(p,a,u,j,X,Z)=>{
        p.y+=.003*s*X+.0018*Z+.0012*cos(3*a+j*.4)
        p.m*=.945+.06*cos(4*a+j*1.2)
      })
  }
  // Athletic chevron stitched into the back of the calf.
  for(let i=0;i<2;i++){
    const y=.38-.013*i
    const widths=[-.019,-.014,-.007,0,.007,.014,.019]
    shell(6,widths.map(dx=>[dx,.001,.001]),i?chalk:trim,shin,null,
      (p,a,u,j,X,Z)=>{
        const dx=widths[j],edge=abs(dx/.019)
        p.x=x+dx+.0016*s
        p.y=y+.009*edge+.004*Z
        p.z=.0828-.00045*i-.0024*bell(dx/.011)-.0029*edge*edge+.00075*X
      })
  }

  // The last is narrower at the arch and tapers at the heel counter.
  // Each section defines depth, width, sole height, vamp height, lateral offset.
  const last=[
    [-.209,.008,.035,.042,-.012],[-.206,.022,.031,.048,-.012],
    [-.199,.033,.024,.055,-.011],[-.188,.043,.018,.061,-.008],
    [-.173,.049,.014,.065,-.006],[-.154,.052,.013,.069,-.003],
    [-.132,.052,.013,.073,0],[-.111,.051,.013,.078,.002],
    [-.093,.049,.015,.085,.004],[-.077,.046,.017,.094,.005],
    [-.059,.043,.019,.105,.005],[-.041,.041,.017,.115,.004],
    [-.02,.041,.014,.12,.002],[0,.041,.013,.117,0],
    [.022,.04,.013,.116,-.001],[.043,.038,.013,.123,-.001],
    [.052,.035,.015,.122,-.001],[.061,.03,.018,.119,-.001],
    [.066,.022,.022,.111,-.001],[.07,.013,.031,.101,-.001],
    [.071,.004,.045,.092,-.001]
  ]
  function at(z){
    let j=1
    while(j<last.length-1&&z>last[j][0])j++
    const a=last[j-1],b=last[j],t=clamp((z-a[0])/(b[0]-a[0]))
    return a.map((n,i)=>n+(b[i]-n)*t)
  }
  const sole=lead?0x182221:carbon
  const accent=lead?0xff7242:trim
  const dims=last.map(([z,w])=>[z,w,.01,0,x])
  // Turn the default vertical section shell about X. Superellipse sections
  // give each shoe a flat planted sole and a curved, raised toe.
  const upper=(u,j,X,Z)=>{
    if(j>=18&&Z<.28)return carbon
    if(Z>.64)return sole
    if(j>=15&&Z<-.24)return carbon
    return boot
  }
  shell(lead?28:18,dims,upper,foot,null,(p,a,u,j,X,Z)=>{
    const [z,w,lo,hi,c]=last[j]
    const ride=Z<0?.64:.36
    p.z=z
    p.x=x+s*c+w*signedPow(X,ride)
    p.y=lo+(hi-lo)*(.5-.5*signedPow(Z,ride))
    p.m*=.76-.25*Z+.064*sin(a*14+j*.4)
    if(j>3&&j<=10)p.m*=.968+.065*cos(3*j+a*5)
    if(j>15)p.m*=.82
  })
  shell(lead?20:12,dims,sole,foot,null,(p,a,u,j,X,Z)=>{
    const [z,w,lo,hi,c]=last[j]
    p.z=z;p.x=x+s*c+(w*.947+.0001)*signedPow(X,.6)
    p.y=lo+.0038-.005*signedPow(Z,.43)
  })

  // Heel counter and angular contrasting inlays sweep towards the forefoot.
  // Draw directly over the upper by projecting each strip through its profile.
  function inlay(signSide,z0,z1,low,high,col){
    const N=lead?14:8,section=[]
    for(let i=0;i<=N;i++)section.push([i/N,.001,.001,0,x])
    shell(6,section,col,foot,null,(p,a,u,j,X,Z)=>{
      const t=j/N
      const z=z0+(z1-z0)*t,[,w,lo,hi,c]=at(z)
      const f=low(t)+(high(t)-low(t))*(.5-.5*Z)
      const e=f>.5?.64:.36
      const edge=pow(max(.0001,1-pow(abs(1-2*f),2/e)),e/2)
      p.x=x+s*c+signSide*(w*edge+.00085+X*.00068)
      p.z=z;p.y=lo+(hi-lo)*f
    })
  }
  for(const side of [-1,1]){
    inlay(side,-.167,.044,t=>.28-.11*sin(Math.PI*t)+.04*t,t=>.30+.1*t+.018*t*t,carbon)
    inlay(side,-.093,.043,t=>.44+.16*t,t=>.45+.287*t,carbon)
    if(lead){
      inlay(side,-.142,-.025,t=>.58-.22*t,t=>.615-.22*t,carbon)
      inlay(side,-.125,-.037,t=>.7-.21*t,t=>.73-.21*t,carbon)
    }
  }
  // Each moulded stud has a coloured tip and a darker tapered base.
  for(const side of [-1,1]){
    for(let z of [-.176,-.144,-.111,-.082,-.009,.036]){
      const [,w,lo,,c]=at(z),xx=x+s*c+side*.57*w
      const heel=z>-.036, tip=heel?.008:.007
      shell(lead?7:5,[
        [max(0,lo-.014),tip,.007,z,xx,.82],[lo-.009,tip,.008,z,xx],
        [lo+.001,tip+.003,.011,z,xx,.8],[lo+.006,tip+.005,.013,z,xx]
      ],(u,j)=>j<2?accent:carbon,foot)
    }
  }
  // Knit collar, tongue, crisscrossed heel-lock lacing and bonded tab.
  shell(22,[[.089,.037,.057,.002,x,.51],[.108,.039,.055,.002,x,.92],
    [.116,.039,.052,.003,x],[.121,.036,.049,.002,x]],carbon,foot,null,
    (p,a,u,j,X,Z)=>{p.y+=.009*abs(Z)-.008*abs(X)})
  shell(12,[[.038,.005,.003,.067,x],[.067,.006,.003,.071,x],
    [.09,.007,.003,.071,x],[.114,.007,.003,.064,x],[.130,.007,.003,.056,x]],
    (u,j)=>j===1||j===2?accent:carbon,foot)
  if(lead||striker){
    for(let j=0;j<5;j++){
      let z0=-.13+.016*j
      for(let side of [-1,1]){
        const strip=[[0,.001,.001],[.5,.001,.001],[1,.001,.001]]
        shell(6,strip,lead?0x243128:chalk,foot,null,(p,a,u,k,X,Z)=>{
          const t=k/2,z=z0+t*.014,[,w,lo,hi,c]=at(z)
          p.x=x+s*c+side*(.021-.042*t)
          p.y=hi+.0019-.0026*abs(2*t-1)+X*.00165
          p.z=z+Z*.0017
        })
      }
    }
  }
}
