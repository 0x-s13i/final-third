import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const {abs,sin,cos,PI,max,min,exp,hypot,sqrt}=Math
const V=(...a)=>new T.Vector3(...a)
const clamp=(n,a=0,b=1)=>min(b,max(a,n))
const W=3.72,H=2.50
const netDepth=y=>2.194-.47*clamp(y/H)

// One static draw call for the painted frame, net clips, anchors and tension cables.
function goalFrame(group,far){
  const pieces=[]
  const ivory=0xf4f7ff,bright=0xecf4ff,cable=0x98a8bc,socket=0x515e71
  function rod(a,b,r,col=bright,n=10,mitre=0){
    const d=b.clone().sub(a)
    const shape=new T.CylinderGeometry(r,r,d.length(),n,1,false)
    shape.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()))
    shape.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2)
    const pos=shape.attributes.position,color=new T.Color(col)
    const attr=new T.BufferAttribute(new Float32Array(pos.count*3),3)
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i)
      // Two cylindrical extrusions meet along a 45-degree weld.
      if(mitre===2)pos.setX(i,x+Math.sign(x)*(y-H))
      else if(mitre&&y>H/2)pos.setY(i,y+mitre*x-W)
      const mix=y<.06?.64:1
      attr.setXYZ(i,color.r*mix,color.g*mix,color.b*mix)
    }
    shape.setAttribute('color',attr)
    pieces.push(shape)
  }
  for(const s of [-1,1]){
    const x=s*W
    rod(V(x,-.02,0),V(x,H,0),.06,ivory,far?12:32,s)
    rod(V(x,.029,0),V(x,.029,-netDepth(0)),.027,bright,12)
    rod(V(x,.005,-netDepth(0)),V(x,.08,-netDepth(0)),.049,socket)
    rod(V(x,0,-3.16),V(x,2.96,-3.16),.026,cable)
    rod(V(x,.0,-3.16),V(x,.12,-3.16),.045,socket)
    rod(V(x,2.86,-3.16),V(x,2.93,-3.16),.034,bright)
    rod(V(x,2.91,-3.16),V(x,H,-netDepth(H)),.009,cable,7)
    rod(V(x,H,-.05),V(x,H,-netDepth(H)),.011,bright)
    rod(V(x,H,-netDepth(H)),V(x,.03,-netDepth(0)),.011,bright)
    rod(V(x,.04,-.056),V(x,H,-.056),.008,bright,6)
    if(!far){
      rod(V(x,.004,0),V(x,.034,0),.067,socket,24)
      for(let k=0;k<13;k++){
        const y=.068+k*.197
        rod(V(x,y,-.039),V(x,y,-.081),.011,cable,6)
      }
      for(let k=0;k<5;k++){
        const z=-.14-k*.488
        rod(V(x-.055,.024,z),V(x+.055,.024,z),.013,cable,6)
      }
    }
  }
  rod(V(-W,H,0),V(W,H,0),.06,ivory,far?12:32,2)
  rod(V(-W,H,-.056),V(W,H,-.056),.007,bright,6)
  rod(V(-W,.028,-netDepth(0)),V(W,.028,-netDepth(0)),.026,bright,10)
  for(let i=0;i<24;i++){
    const x=2*W*i/24-W
    const y=u=>H-.044*sin(PI*u/24)
    rod(V(x,y(i),-netDepth(H)),V(x+2*W/24,y(i+1),-netDepth(H)),.012,bright,6)
    if(far)continue
    rod(V(x+.08,H,-.04),V(x+.08,H,-.077),.011,cable,6)
    if(i%2===0){
      rod(V(x+.16,.037,-netDepth(0)-.036),V(x+.16,.037,-netDepth(0)+.036),.012,cable,6)
    }
  }
  const geometry=mergeGeometries(pieces)
  const frame=new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,roughness:.4,metalness:.05,emissive:0x171a20
  }))
  frame.castShadow=!far;frame.receiveShadow=true
  group.add(frame)
}

// Physical net coordinates and filtered hexagons keep the twine visible from
// long range. The two offset grids are the rows of a hexagonal lattice.
function hexNet(group,far){
  const coords=[],uv=[],ix=[],free=[]
  function panel(nx,ny,at){
    const start=coords.length/3
    for(let j=0;j<=ny;j++){
      for(let i=0;i<=nx;i++){
        const u=i/nx,v=j/ny
        const [x,y,z,s,t,m]=at(u,v)
        coords.push(x,y,z);uv.push(s,t);free.push(m)
        const k=start+j*(nx+1)+i
        if(i&&j)ix.push(k-nx-2,k-nx-1,k,k-nx-2,k,k-1)
      }
    }
  }
  const cols=far?24:82,rows=far?8:34
  const yTop=u=>H-.044*sin(PI*u)
  const hangingEdge=(u,v)=>clamp(min(2*W*u,2*W*(1-u),H*v,H*(1-v))/.22)
  panel(cols,rows,(u,v)=>{
    const y=.025+(yTop(u)-.025)*v
    return [W*(2*u-1),y,-netDepth(y),u*W*2,v*2.546,hangingEdge(u,v)]
  })
  panel(cols,rows,(u,v)=>{
    const y=H+v*(yTop(u)-H)-.058*sin(PI*v)*sin(PI*u)
    return [W*(2*u-1),y,-.055-v*(netDepth(yTop(u))-.055),u*W*2,v*1.67,hangingEdge(u,v)]
  })
  for(const side of [-1,1]){
    panel(rows,rows,(u,v)=>{
      const y=.025+(H-.025)*v
      return [side*(W+.035*sin(PI*u)*sin(PI*v)),y,-.055-u*(netDepth(y)-.055),
        u*1.92,v*2.5,clamp(min(1.9*u,1.9*(1-u),H*v,H*(1-v))/.22)]
    })
  }
  const geometry=new T.BufferGeometry()
  const pos=new T.Float32BufferAttribute(coords,3)
  geometry.setAttribute('position',pos)
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geometry.setIndex(ix)
  const pull=new T.Float32BufferAttribute(new Float32Array(coords.length/3),1)
  geometry.setAttribute('pull',pull)
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      attribute float pull;
      varying vec2 meters;
      varying float brightness;
      void main(){
        meters=uv;
        brightness=.67+.24*smoothstep(0.,1.6,position.y)+.04*cos(position.x*2.1+position.y*.66);
        brightness+=clamp(-1.1*pull,-.52,.28);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 meters;
      varying float brightness;
      void main(){
        // Net openings are approximately 124 mm across.
        const float r=.062;
        const vec2 tile=vec2(.124,.2147743);
        vec2 p=mod(meters,tile)-.5*tile;
        vec2 q=mod(meters+.5*tile,tile)-.5*tile;
        p=abs(dot(p,p)<dot(q,q)?p:q);
        vec2 diagonal=vec2(.5,.8660254);
        float d=dot(p,diagonal);
        float strand=max(0.,r-max(p.x,d));
        float pixel=max(.00005,max(length(dFdx(meters)),length(dFdy(meters))));
        float aa=clamp(pixel*.68,.001,.024);
        float knot=1.-smoothstep(.001,.007,abs(p.x-d));
        float radius=.00265+.00105*knot;
        float fiber=(1.-smoothstep(radius-aa,radius+aa,strand))*min(1.,radius*2.1/aa);
        fiber=mix(fiber,.092,smoothstep(.025,.086,pixel));
        float glint=.97+.03*sin((p.x+p.y)*1620.);
        gl_FragColor=vec4(vec3(.84,.93,1.)*brightness*glint,min(1.,fiber));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  })
  const mesh=new T.Mesh(geometry,mat)
  mesh.renderOrder=2
  group.add(mesh)
  if(far)return ()=>{}
  let moving=false
  return function shake(p,t=0,speed=23){
    if(!p||t<0||t>1.4){
      if(moving){
        pos.array.set(coords);pos.needsUpdate=true
        pull.array.fill(0);pull.needsUpdate=true;moving=false
      }
      return
    }
    moving=true
    const edge=clamp(min(p.y,H-p.y,W-abs(p.x))/.34,.35,1)
    const impulse=.62*clamp(speed/23,.55,1.28)*edge
    const centerZ=-netDepth(p.y)
    for(let i=0,k=0;i<coords.length;i+=3,k++){
      const dx=coords[i]-p.x,dy=coords[i+1]-p.y,dz=coords[i+2]-centerZ
      const d=sqrt(dx*dx+dy*dy+dz*dz)
      const phase=max(0,t-d*.069)
      // A pulse travels along the twine, tapering into the clipped perimeter.
      const wave=impulse*sin(phase*18)*exp(-phase*5.7-d*1.08)*free[k]
      pull.array[k]=wave
      pos.array[i]=coords[i]-.68*dx*wave
      pos.array[i+1]=coords[i+1]-.69*dy*wave
      pos.array[i+2]=coords[i+2]-wave
    }
    pos.needsUpdate=true;pull.needsUpdate=true
  }
}

export function makeGoal(scene,far=false){
  const group=new T.Group()
  scene.add(group)
  if(far){group.rotation.y=PI;group.position.z=105}
  goalFrame(group,far)
  return hexNet(group,far)
}

// Paint a conventional black and white panel layout in spherical coordinates.
// The panel edges are the nearest face-plane intersections of a truncated
// icosahedron. A second channel holds seam depth and pebbled leather relief.
function ballMaps(){
  const geo=new T.IcosahedronGeometry(1,0),attr=geo.attributes.position
  const rail=(sample,lo,hi,tolerance)=>clamp(.5+min(sample-lo,hi-sample)/tolerance)
  const normals=[]
  for(let i=0;i<attr.count;i+=3){
    const a=V().fromBufferAttribute(attr,i),b=V().fromBufferAttribute(attr,i+1),c=V().fromBufferAttribute(attr,i+2)
    for(const p of [a,b,c])if(!normals.some(q=>q.distanceTo(p)<.001))normals.push(p.clone().normalize())
    normals.push(a.add(b).add(c).normalize().multiplyScalar(1.0267))
  }
  geo.dispose()
  const w=1024,h=512,rgba=new Uint8Array(w*h*4),relief=new Uint8Array(w*h)
  let seed=132675
  const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const panels=normals.map(n=>{
    const t=V(0,1,0).cross(n).normalize(),s=V().crossVectors(t,n).normalize()
    return {t,s,pent:n.lengthSq()<1.02}
  })
  for(let j=0;j<h;j++){
    const ph=PI*(j+.5)/h,y=cos(ph),r=sin(ph)
    for(let i=0;i<w;i++){
      const th=2*PI*(i+.5)/w,x=-r*cos(th),z=r*sin(th)
      let mx=-10,second=-10,face=0
      for(let k=0;k<normals.length;k++){
        const n=normals[k],d=n.x*x+n.y*y+n.z*z
        if(d>mx){second=mx;mx=d;face=k}else if(d>second)second=d
      }
      const {pent,t,s}=panels[face]
      const a=t.x*x+t.y*y+t.z*z,b=s.x*x+s.y*y+s.z*z
      const gap=mx-second
      const scuff=sin(136*a+16*b+4*cos(58*b))*cos(106*b-7*a)
      const grain=noise()-.5
      const emboss=sin(a*461)*sin(b*512+a*182)
      let cr=244,cg=246,cb=242
      if(pent){
        cr=14;cg=20;cb=31
        const run=b-.27*a+.6*a*a
        if(gap<.018){cr=46;cg=59;cb=70}
        if(run>.095&&run<.184&&a>-.13){cr=24;cg=39;cb=55}
        // Soften the foil edges in panel space before the mipmaps are built.
        const chevron=b-abs(a)*.57
        const emblem=max(rail(chevron,-.042,-.012,.009),rail(chevron,-.094,-.069,.009))*clamp((.108-abs(a))/.007)
        const arc=rail(run,.075,.095,.008)*clamp((a+.159)/.042)*clamp((gap-.022)/.023)
        const gilt=max(emblem,arc,rail(gap,.024,.032,.005))
        cr+=(239-cr)*gilt;cg+=(209-cg)*gilt;cb+=(55-cb)*gilt
      }else if(gap<.012){
        cr=209;cg=215;cb=218
      }
      const seam=clamp((gap-.0018)/.005)
      const wear=scuff*4+grain*14+emboss*3
      const shade=.87+.13*clamp(gap/.013)
      const pixel=j*w+i,offset=4*pixel
      rgba[offset]=clamp(39+seam*(cr*shade+wear-39),0,255)
      rgba[offset+1]=clamp(43+seam*(cg*shade+wear-43),0,255)
      rgba[offset+2]=clamp(49+seam*(cb*shade+wear-49),0,255)
      rgba[offset+3]=255
      relief[pixel]=clamp(178*clamp(gap/.011)+22*grain+13*emboss+scuff*5,0,255)
    }
  }
  function tex(bytes,format){
    const m=new T.DataTexture(bytes,w,h,format)
    m.flipY=true;m.wrapS=T.RepeatWrapping;m.generateMipmaps=true
    m.magFilter=T.LinearFilter;m.minFilter=T.LinearMipmapLinearFilter
    m.anisotropy=4;m.needsUpdate=true
    return m
  }
  const map=tex(rgba,T.RGBAFormat)
  map.colorSpace=T.SRGBColorSpace
  return {map,bumpMap:tex(relief,T.RedFormat)}
}
export function football(scene){
  const ball=new T.Mesh(new T.SphereGeometry(.112,64,40),new T.MeshStandardMaterial({
    ...ballMaps(),roughness:.51,bumpScale:.00145,metalness:0,emissive:0x060708
  }))
  ball.castShadow=true;ball.receiveShadow=true;scene.add(ball)
  return ball
}
let spot
export function blob(scene,r=1){
  if(!spot){
    const c=document.createElement('canvas');c.width=c.height=128
    const g=c.getContext('2d'),rad=g.createRadialGradient(64,64,2,64,64,64)
    for(let [k,a] of [[0,.95],[.25,.7],[.55,.3],[1,0]])rad.addColorStop(k,'rgba(4,15,23,'+a+')')
    g.fillStyle=rad;g.fillRect(0,0,128,128);spot=new T.CanvasTexture(c)
  }
  let m=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,map:spot,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}))
  m.rotation.x=-PI/2;scene.add(m)
  return (p,offset=0)=>{
    m.visible=!!p
    if(p){
      let h=max(0,p.y-offset)
      m.position.set(p.x,.018,p.z)
      m.scale.set(r*(1+h*.55),r*(.74+h*.6),1)
      m.material.opacity=.76/(1+h*1.55)
    }
  }
}
