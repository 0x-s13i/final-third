import * as T from 'three';
import {grassFile} from './stadiumGrass.js';

// Every round uses the same stadium, including the wear marks on the grass.
function randomGenerator(seed) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
}
function paint(w,h,fn) {
  const c=document.createElement('canvas');
  c.width=w; c.height=h;
  fn(c.getContext('2d'),w,h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

// The flat field and the small blades share the same world-space turf and paint.
// Blade roots stay anchored to a repeating patch around the moving camera.
function pitch(scene,mobile) {
  const random=randomGenerator(1735);
  const grain=paint(768,768,(c,w,h)=>{
    const buf=c.createImageData(w,h);
    for(let i=0;i<w*h;i++) {
      buf.data[4*i]=random()*255;
      buf.data[4*i+1]=random()*255;
      buf.data[4*i+2]=random()*255;
      buf.data[4*i+3]=255;
    }
    c.putImageData(buf,0,0);
    for(let i=0;i<52000;i++){
      const x=random()*w,y=random()*h;
      c.strokeStyle=random()<.54?'rgba(20,43,28,.56)':'rgba(223,251,177,.58)';
      c.beginPath();c.moveTo(x,y);c.lineTo(x+random()*4-2,y+1+random()*6);c.stroke();
    }
  });
  grain.wrapS=grain.wrapT=T.RepeatWrapping; grain.anisotropy=mobile?2:8;
  grain.colorSpace=T.NoColorSpace;
  // Tileable Grass 005 material by ambientCG, CC0. See stadiumGrass.js.
  // The first frame can render while the embedded WebP is decoding.
  const fallback=new T.DataTexture(new Uint8Array([87,115,39,255]),1,1);
  fallback.needsUpdate=true;
  const textureUniform={value:fallback};
  new T.TextureLoader().load(grassFile,t=>{
    t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=mobile?2:8;
    textureUniform.value=t;fallback.dispose();
  });
  const surface=(blades=false)=>{
    const mat=new T.MeshLambertMaterial({side:blades?T.DoubleSide:T.FrontSide});
    mat.customProgramCacheKey=()=>blades?'cut-blades':'lawn';
    mat.onBeforeCompile=shader=>{
      shader.uniforms.turf={value:grain};
      shader.uniforms.clipped=textureUniform;
      const common='varying vec2 lawnPos;varying float sparkle;';
      const bladeTransform=`
        vec2 eye=cameraPosition.xz-vec2(viewMatrix[0][2],viewMatrix[2][2])*6.8;
        vec2 root=clump.xy+12.*floor((eye-clump.xy+6.)/12.);
        lawnPos=root;
        float r=length(eye-root);
        float nearField=1.-smoothstep(2.39,5.94,r);
        transformed.xz+=root;
        transformed.y=position.y*nearField-.0015;
        sparkle=mix(1.,clump.z*clamp(.51+position.y*26.,.51,1.39),nearField);
      `;
      shader.vertexShader=common+(blades?'attribute vec3 clump;':'')+'\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n'+(blades?bladeTransform:
          'lawnPos=vec2(position.x,52.5-position.y);sparkle=1.;'));
      // Keep the diffuse response of both sides of a grass blade consistent.
      if(blades)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal=normalize(vNormal);');
      shader.fragmentShader=common+`
        uniform sampler2D turf;
        uniform sampler2D clipped;
        float whiteLine(float d,float width) {
          float aa=max(.004,.61*fwidth(d));
          return 1.-smoothstep(width-aa,width+aa,abs(d));
        }
        float boxLine(vec2 p,vec2 corner) {
          return whiteLine(max(p.x-corner.x,p.y-corner.y),.057);
        }
      `+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 p=lawnPos;
        vec3 n=texture2D(turf,p/4.75).rgb-.5;
        vec3 flecks=texture2D(turf,p/18.5).rgb-.5;
        vec3 wornPatch=texture2D(turf,p/196.).rgb-.5;
        vec3 coarse=texture2D(turf,p/948.).rgb-.5;
        vec2 v=vec2(abs(p.x),52.5-abs(p.y-52.5));
        vec2 q=v+.023*n.gb+.004*flecks.xy;
        vec3 fiber=texture2D(clipped,p*.235+.02*coarse.rg).rgb-vec3(.36,.46,.15);
        vec3 straw=texture2D(clipped,vec2(-p.y,p.x)*.084+.037*coarse.bg).rgb-vec3(.36,.46,.15);
        float mottling=.42*n.r+.20*n.g+.13*flecks.g+.14*wornPatch.r+.13*coarse.g;
        float grain=.37*fiber.r+.63*fiber.g;
        mottling+=3.32*grain+1.28*straw.g;
        // Foot traffic in the six-yard box and around the penalty spot.
        float penalty=length(q-vec2(0.,11.));
        float worn=(1.-smoothstep(0.,1.1,length(vec2(q.x*.245,q.y*.308))))*.87;
        worn+=.37*(1.-smoothstep(.05,.79,penalty))+.065*(1.-smoothstep(0.,11.,penalty));
        worn=clamp(worn*(1.+.68*wornPatch.b+.55*flecks.r),0.,1.);
        float boundary=min(34.-q.x,q.y);
        float edge=smoothstep(-4.7,3.,boundary)*(.49+.51*(1.-smoothstep(21.,38.,q.x)));
        float stripes=sin(.5711986*(v.y+.035*coarse.b+.01*flecks.b));
        float checker=sin(.54*p.x+1.9);
        float blades=.89+.268*smoothstep(-.026,.026,stripes)+.022*stripes+.097*smoothstep(-.025,.025,checker);
        blades+=.017*sin(4.1*v.y+.24*coarse.b)+.009*cos(8.2*v.y);
        float glints=pow(max(0.,n.b*1.65+flecks.r*.86+.04),3.);
        vec3 grass=mix(vec3(.037,.151,.034),vec3(.113,.115,.046),worn);
        grass*=vec3(1.05,1.,1.)*(.47+.53*edge)*blades*(1.+mottling);
        grass.r+=.018*wornPatch.b+.008*coarse.g+.153*(fiber.r-fiber.g);
        grass.b+=.009*straw.r;
        float nearPost=length(vec2(q.x-3.72,q.y));
        grass*=.43+.57*smoothstep(.019,.48,nearPost);
        grass*=1.-.17*(1.-smoothstep(.015,.177,abs(q.x-3.72)))*(1.-smoothstep(1.,2.19,-q.y))*step(q.y,0.);
        grass*=1.-.18*(1.-smoothstep(.02,.12,abs(q.y+2.15)))*step(q.x,3.72);
        grass+=vec3(.025,.034,.012)*glints;
        grass+=vec3(.001,.008,.026)*(1.-smoothstep(-4.4,-1.,boundary));
        float mark=boxLine(vec2(q.x,-q.y),vec2(34.,0.));
        mark=max(mark,boxLine(q,vec2(20.16,16.5))*step(0.,q.y));
        mark=max(mark,boxLine(q,vec2(9.16,5.5))*step(0.,q.y));
        mark=max(mark,whiteLine(penalty-9.15,.057)*step(16.5,q.y));
        mark=max(mark,whiteLine(penalty,.111));
        mark=max(mark,whiteLine(q.y-52.5,.057)*step(q.x,34.));
        float mid=length(q-vec2(0.,52.5));
        mark=max(mark,max(whiteLine(mid-9.15,.057),whiteLine(mid,.111)));
        mark=max(mark,whiteLine(length(q-vec2(34.,0.))-1.,.057)*step(0.,boundary));
        grass=mix(grass,vec3(.575,.628,.568)*(.4+.6*edge)*(.91+.53*n.r+.24*flecks.g-.17*worn+1.43*grain),mark);
        diffuseColor.rgb=max(vec3(0.),grass)*sparkle;
      `);
    };
    return mat;
  };
  const field=new T.Mesh(new T.PlaneGeometry(200,230),surface());
  field.position.set(0,0,52.5);field.rotation.x=-Math.PI*.5;
  field.receiveShadow=true;
  scene.add(field);
  // Keep the turf texture and line work. Most individual blades cover a
  // fraction of one pixel at phone resolution.
  const count=mobile?22000:145000;
  const positions=new Float32Array(count*9),normals=new Float32Array(count*9),roots=new Float32Array(count*9);
  for(let i=0;i<count;i++){
    const x=(random()-.5)*12,z=(random()-.5)*12;
    const l=.012+.024*random(),w=.0028+random()*.0043;
    const az=random()*6.28,a=Math.sin(az)*w,b=Math.cos(az)*w;
    const dx=random()*.021-.01,dz=random()*.02-.008,color=.78+random()*1.23;
    positions.set([-a,0,-b, a,0,b,dx,l,dz],i*9);
    for(let j=0;j<3;j++){
      normals.set([-.18+random()*.36,1,-.09+random()*.18],i*9+j*3);
      roots.set([x,z,color],i*9+j*3);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.BufferAttribute(normals,3));
  geo.setAttribute('clump',new T.BufferAttribute(roots,3));
  const tuft=new T.Mesh(geo,surface(true));
  tuft.frustumCulled=false;tuft.receiveShadow=true;
  scene.add(tuft);
}

function lighting(scene,mobile) {
  scene.background=new T.Color(0x101933);
  scene.fog=new T.FogExp2(0x243651,.0061);
  const banks=[];
  // Two banks of lamps produce opposing, overlapping soft shadows on the turf.
  function flood(rgb,power,x,y,z,res){
    const light=new T.DirectionalLight(rgb,power);
    light.position.set(x,y,z+13);
    light.target.position.set(0,0,13);
    light.castShadow=res>0;
    const sh=light.shadow;
    sh.mapSize.set(res,res);
    Object.assign(sh.camera,{near:3,far:94,left:-34,right:34,bottom:-27,top:27});
    sh.camera.updateProjectionMatrix();
    sh.bias=-.00012;
    sh.normalBias=.012;
    scene.add(light,light.target);
    banks.push({light,z});
  }
  flood(0xfffaec,2.88,-29,29,17,mobile?1024:2048);
  flood(0xd9edff,2.31,22,24,-31,mobile?0:1536);
  const fill=new T.DirectionalLight(0xcaddfc,.71);
  fill.position.set(25,7,18);
  const rim=new T.DirectionalLight(0xe0f8ff,.76);
  rim.position.set(-5,6,-27);
  scene.add(new T.HemisphereLight(0xdbeafa,0xa89d78,.78),fill,rim);
  const sky=new T.Mesh(new T.SphereGeometry(174,32,20),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:`varying vec3 direction; void main(){
      direction=position;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      gl_Position.z=gl_Position.w*.999995;
    }`,
    fragmentShader:`varying vec3 direction;void main(){
      vec3 d=normalize(direction);
      float k=smoothstep(-.15,.7,d.y);
      vec3 sky=mix(vec3(.049,.105,.24),vec3(.004,.009,.039),k);
      sky+=vec3(.29,.12,.072)*pow(max(0.,dot(d,normalize(vec3(-.8,.1,.3)))),8.);
      gl_FragColor=vec4(sky,1.);
      #include <colorspace_fragment>
    }`
  }));
  sky.position.z=52.5;
  sky.renderOrder=-1;
  scene.add(sky);
  // Move the finite shadow cameras upfield without changing light
  // directions. Keep them fixed during each play to avoid shimmering.
  let current=13;
  return midfield=>{
    const center=midfield?33:13;
    if(current===center)return;
    current=center;
    for(const {light,z} of banks){
      light.position.z=z+center;
      light.target.position.z=center;
    }
  };
}

// One bay is the distance between two staircases. Corners fan out as
// terraces rise, so the spectator spacing stays consistent in every row.
function point(s,d,y) {
  s=((s%34)+34)%34;
  const sign=s<17?1:-1;
  s%=17;
  // Set the perimeter boards back into the corners for the taker's run-up.
  if(d<=-2.2) d+=1.58*Math.max(0, Math.min(1,s-4,8-s), Math.min(1,s-14),1-s);
  let x,z;
  if(s<5){x=-27+s*10.8;z=-59.5-d;}
  else if(s<7){
    let a=(s-5)*Math.PI/4;
    x=27+(12+d)*Math.sin(a); z=-47.5-(12+d)*Math.cos(a);
  } else if(s<15){x=39+d;z=-47.5+(s-7)*95/8;}
  else{
    let a=(s-15)*Math.PI/4;
    x=27+(12+d)*Math.cos(a);z=47.5+(12+d)*Math.sin(a);
  }
  return [x*sign,y,52.5+z*sign];
}
const palette=new Map();
function rgb(color) {
  if(!palette.has(color))palette.set(color,new T.Color(color).toArray());
  return palette.get(color);
}
function batch(textured=false,animated=false) {
  const pos=[],indices=[],colors=[],uv=[],waves=[];
  function quad(a,b,c,d,color,shade=color,rect=[0,0,1,1],wave=null) {
    let n=pos.length/3;
    pos.push(...a,...b,...c,...d);
    indices.push(n,n+1,n+2,n,n+2,n+3);
    let col=rgb(color),top=rgb(shade);
    colors.push(...col,...col,...top,...top);
    if(textured){
      let [x,y,X,Y]=rect;
      uv.push(x,y,X,y,X,Y,x,Y);
    }
    if(animated) waves.push(0,0,0,0,...wave,...wave);
  }
  function panel(s,t,d,y,D,Y,color,shade=color,rect,wave){
    quad(point(s,d,y),point(t,d,y),point(t,D,Y),point(s,D,Y),color,shade,rect,wave);
  }
  function addTo(scene,options={},castShadow=false) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    if(textured) geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    if(animated) geo.setAttribute('wave',new T.Float32BufferAttribute(waves,2));
    geo.setIndex(indices);
    const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,...options});
    const mesh=new T.Mesh(geo,mat);
    mesh.castShadow=castShadow;
    scene.add(mesh);
    return mat;
  }
  return {quad,panel,addTo};
}

function standsTexture() {
  const rand=randomGenerator(72);
  const skins=['#ffc6a0','#bd8055','#854933','#cc8a58','#edb391','#fcd4ae','#553426'];
  const hair=['#211a19','#151322','#43241c','#311b19','#6a422d','#b19567','#191620'];
  const kits=['#ed3748','#d7dbe8','#8c2334','#405c7f','#7393c9','#d7daec','#bf1436','#3c5374','#e22b40','#69819c','#364e69','#e8e9ee','#bc202d','#21283c','#506599','#f2474f'];
  const pick=a=>a[Math.floor(rand()*a.length)];
  return paint(1024,2048,(c)=>{
    c.lineCap='round';
    function oval(x,y,w,h,col){
      c.fillStyle=col;c.beginPath(); c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
    }
    function stroke(x,y,X,Y,r,col){
      c.strokeStyle=col;c.lineWidth=r;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
    }
    for(let i=0;i<256;i++) {
      c.save();c.translate((i%16)*64+32,(i>>4)*128);
      let skin=pick(skins),top=i<64?pick(['#bb1c2d','#d22e42','#d83237','#8d1226','#ffc6a8']):pick(kits);
      let bob=rand()*8, raised=rand()<.19;
      c.translate(rand()*4-2,bob);
      for(let k of [-1,1]){
        stroke(k*7,82,k*10,123-bob,13,'#141825');
        const y=raised?16+12*rand():80+rand()*17;
        stroke(k*12,57,k*23,y,8,skin);
        stroke(k*12,57,k*19,57+(y-57)*.48,11,top);
        oval(k*23,y,4,5,skin);
      }
      oval(0,60,16,11,top);
      c.fillStyle=top;c.fillRect(-14,57,28,32);
      c.fillStyle='rgba(4,6,26,.34)';c.fillRect(7,58,7,31);
      stroke(-11,55,-6,84,3,'rgba(255,255,255,.18)');
      if(rand()<.4){
        c.fillStyle=rand()<.5?'#f7faff':'#bb1328';
        c.fillRect(-13,62,27,5);
      }
      oval(0,49,5,7,skin); oval(0,41,8,10,skin);
      oval(1,35,8,6,pick(hair));
      oval(6,41,2,5,'rgba(40,13,8,.48)');
      for(let x of [-3,3])oval(x,42,1.6,.82,'rgba(24,19,20,.76)');
      oval(0,47,2.4,1.22,'rgba(71,24,17,.66)');
      c.fillStyle='rgba(255,226,218,.52)';
      c.fillRect(-7,39,1.3,5);
      if(raised && rand()<.45) {
        stroke(-24,21,24,21,8,'#cb172c');
        for(let x=-20;x<24;x+=10) {
          c.fillStyle='#fcf7e9'; c.fillRect(x,17,4,8);
        }
      }
      c.restore();
    }
  });
}

function boardArtwork(ctx,w,h,opponent) {
    const brands=[
      ['#063c9b','#8af7ff','VELOCITY   ✦   VELOCITY'],
      ['#121627','#f8fbff','FINAL  THIRD'],
      ['#bf112f','#fff9dc','STRATA    / /    SPORT'],
      ['#def1ff','#132239','N O R T H   +   S T A R'],
      ['#101d36','#206784','◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆'],
      ['#101d36','#39608c','/    /    /    /    /    /    /    /    /    /    /    /    /    /'],
    ];
    if(opponent){
      const home=opponent==='WOL'?['#ffc426','#1b1720','WOLVERHAMPTON']:
        opponent==='TOT'?['#172448','#fafaff','TOTTENHAM']:
        ['#c81228','#fffdf7','MANCHESTER UNITED'];
      brands[0]=['#0d1222','#fff6e8','THE GREAT ESCAPE'];
      brands[2]=home;
      brands[4]=[home[0],home[1],'◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆    ◆'];
    }
    brands.forEach(([bg,fg,name],idx)=>{
      const y=idx*128;
      ctx.fillStyle=bg; ctx.fillRect(0,y,w,128);
      ctx.save();ctx.translate(w/2,y+67);ctx.scale(1.3,1);
      ctx.fillStyle=fg;ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font='italic 900 94px Arial';
      ctx.shadowColor=fg;ctx.shadowBlur=2;
      ctx.fillText(name,0,0,1400);
      ctx.restore();
      if(idx===1) for(const x of [250,1620]){
        for(let i=0;i<3;i++){
          const a=x+i*56;
          ctx.fillStyle=i===2?'#f54153':'#f5fffa';
          ctx.beginPath();ctx.moveTo(a,y+103);ctx.lineTo(a+38,y+26);
          ctx.lineTo(a+77,y+26);ctx.lineTo(a+39,y+103);ctx.fill();
        }
      }
    });
    ctx.fillStyle='rgba(18,23,43,.18)';
    for(let y=0;y<h;y+=4)ctx.fillRect(0,y,w,1);
    for(let x=0;x<w;x+=5)ctx.fillRect(x,0,1,h);
}

// A pool of long-lens photographers on the goal line, stewards and TV crews.
// All of the components bake into a single mesh to keep the draw count low.
function mediaPool(scene){
  const random=randomGenerator(64835);
  const positions=[],normals=[],colors=[],indices=[];
  const box=new T.BoxGeometry(1,1,1);
  const ball=new T.SphereGeometry(1,8,6);
  const cylinder=new T.CylinderGeometry(1,1,1,9);
  const up=new T.Vector3(0,1,0),v=new T.Vector3(),basis=new T.Matrix4();
  const rot=new T.Quaternion(),scale=new T.Vector3(),origin=new T.Vector3(),normal=new T.Matrix3();
  const vector=(x,y,z)=>new T.Vector3(x,y,z);
  function frame(p,yaw){
    basis.makeRotationY(yaw);
    basis.setPosition(...p);
  }
  function shape(g,x,y,z,w,h,d,col,axis=up){
    const m=new T.Matrix4().compose(origin.set(x,y,z),rot.setFromUnitVectors(up,axis),scale.set(w,h,d)).premultiply(basis);
    normal.getNormalMatrix(m);
    const base=positions.length/3,c=rgb(col);
    for(let i=0;i<g.attributes.position.count;i++){
      v.fromBufferAttribute(g.attributes.position,i).applyMatrix4(m);
      positions.push(v.x,v.y,v.z);
      v.fromBufferAttribute(g.attributes.normal,i).applyMatrix3(normal).normalize();
      normals.push(v.x,v.y,v.z);
      colors.push(...c);
    }
    for(const n of g.index.array)indices.push(base+n);
  }
  function link(a,b,r,color){
    const axis=vector(...b).sub(vector(...a));
    shape(cylinder,...a.map((q,i)=>(q+b[i])*.5),r,axis.length(),r,color,axis.normalize());
  }
  const black=0x171b26,gray=0x313c4d,metal=0x657183,shoe=0x161725;
  function person(s,press=false){
    const [x,y,z]=point(s,-1.14,0);
    const azimuth=Math.atan2(-x,11-z);
    frame([x,y,z],azimuth+(press?(random()-.5)*.41:Math.PI+(random()-.5)*.54));
    const jacket=press?[0x91a7c1,0x476e98,0x74678e][Math.floor(random()*3)]:random()<.34?0xfa7034:0xe0ed31;
    const skin=[0xc58552,0xf5b386,0x864a33,0xab7954][Math.floor(random()*4)];
    const hair=[0x2d201a,0x1b171a,0x241715,0x71503d][Math.floor(random()*4)];
    const h=(press?1.33:1.65)+(random()-.5)*.16;
    const z0=press?.11:0;
    shape(ball,0,h, z0,.094,.126,.11,skin);
    shape(ball,0,h+.048,z0-.021,.103,.101,.113,hair);
    if(!press){
      shape(ball,0,h+.069,z0+.014,.118,.093,.119,black);
      shape(ball,0,h+.061,z0+.121,.122,.01,.085,black);
      for(let a of [-1,1])shape(ball,.041*a,h+.019,z0+.105,.018,.009,.008,hair);
      shape(ball,0,h-.009,z0+.102,.016,.035,.024,skin);
    }
    link([0,h-.19,z0],[0,h-.065,z0],.062,skin);
    shape(ball,0,h-.3,0,.245,.129,.126,gray);
    shape(ball,0,h-.494,0,.222,.354,.146,jacket);
    shape(box,0,h-.464,0,.349,.452,.207,jacket);
    shape(box,0,h-.504,0,.423,.039,.269,0xd9dee0);
    shape(box,0,h-.618,0,.393,.033,.261,0xd9dee0);
    shape(box,0,h-.36,-.119,.191,.073,.034,black);
    shape(box,0,h-.36,-.138,.148,.022,.008,0xe4e4e7);
    const leg=h-.76;
    for(let a of [-1,1]){
      link([a*.096,leg,0],[a*.105,.064,.026],.096,gray);
      shape(box,a*.113,.053,.071,.132,.113,.234,shoe);
      const elbow=[a*.235,h-.443,press?.203:.035],wrist=[a*.134,h-(press?.084:.687),press?.319:.204];
      link([a*.187,h-.267,.037],elbow,.075,gray);
      link(elbow,wrist,.059,black);
      shape(ball,...wrist,.056,.076,.061,skin);
      if(press){
        shape(ball,a*.093,h+.004,z0,.035,.059,.047,black);
        link([a*.096,h+.024,z0],[a*.06,h+.154,z0],.009,black);
      }
    }
    if(!press)return;
    shape(box,0,h,z0+.168,.219,.16,.152,black);
    shape(box,0,h+.088,z0+.169,.085,.041,.063,gray);
    link([0,h,z0+.236],[0,h,z0+.551],.084,0xbec6d0);
    for(const n of [.271,.315,.425,.438,.513,.553])link([0,h,z0+n],[0,h,z0+n+.018],.088,black);
    link([0,h,z0+.514],[0,h,z0+.655],.103,gray);
    link([0,h,z0+.647],[0,h,z0+.659],.099,black);
    link([0,h,z0+.65],[0,h,z0+.664],.068,0x192e47);
    shape(ball,-.026,h+.032,z0+.666,.018,.008,.007,0xafd5fd);
    link([0,h-.06,z0+.37],[0,.025,z0+.426],.019,black);
  }
  function camera(x,z,h){
    frame([x,0,z],Math.atan2(-x,12-z));
    for(let a=0;a<6.26;a+=2.094395){
      const b=[.34*Math.sin(a),.038,.34*Math.cos(a)];
      link([0,h-.087,0],b,.019,metal);
      shape(ball,...b,.046,.035,.047,shoe);
      link([0,h*.25,0],[b[0]*.71,h*.25,b[2]*.71],.012,gray);
    }
    shape(box,0,h-.11,0,.22,.113,.163,black);
    shape(box,0,h,-.019,.302,.208,.425,gray);
    shape(box,0,h+.047,.231,.236,.219,.174,black);
    shape(box,0,h+.047,.317,.21,.191,.025,0x141620);
    link([0,h+.047,.334],[0,h+.047,.352],.077,0x1a3547);
    shape(ball,.024,h+.079,.352,.015,.009,.007,0x9ed1ff);
    shape(box,0,h+.13,-.044,.086,.058,.058,0xbe262a);
    for(let i=-1;i<=1;i+=2)shape(box,i*.153,h+.008,.019,.009,.066,.138,metal);
  }
  for(const s of [.4,1.13,1.39,2.068,2.93,3.7,4.15,4.76,8.1,10.3,12.4,14.9,20.6,26.3,28.24,30.58,33.7])person(s);
  for(const s of [.57,.635,1.67,1.74,1.81,2.16,2.234,2.79,3.18,3.248,3.3,3.47,4.62,4.7,7.3,9.6,14.2,30.26])person(s,true);
  for(const sign of [-1,1]){
    camera(sign*5.14,-3.49,.48);
    camera(sign*7.13,-3.63,.284);
    camera(sign*12.47,-5.42,1.28);
    camera(sign*19.33,-5.29,1.62);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  const mat=new T.MeshLambertMaterial({vertexColors:true,color:0xced4de});
  const mesh=new T.Mesh(geo,mat);
  mesh.receiveShadow=true;mesh.castShadow=true;
  scene.add(mesh);
}


// Shared colour for the home end. In away fixtures keep the travelling
// supporters in red above the far corner. The atlas includes skin and hair,
// so only the saturated reds of the original shirts and scarves change.
const homeEnd=`
  uniform vec4 homeDye;
  vec3 homeShirt(vec3 c){
    float red=step(max(c.g,c.b)*3.5+.04,c.r)*step(c.g*.7,c.b);
    return mix(c,homeDye.rgb*c.r,red*homeDye.a);
  }
`;
// The first rows nearest the pitch have full volumes and articulated arms.
// One indexed body is shared across the entire crowd, culled in blocks of seats.
function supporters(scene,clock,homeDye) {
  const vertices=[],indices=[],shading=[];
  // Each cross-section gives height, half width, depth, lateral offset,
  // forward offset and the amount of overhead light that reaches it.
  function section(n,id,joint,rings) {
    for(let r=0;r<rings.length;r++){
      const [y,w,d,x,z,shade]=rings[r],base=vertices.length/3;
      for(let j=0;j<n;j++){
        const a=j*6.283185/n,u=Math.sin(a),v=Math.cos(a);
        vertices.push(x+w*u,y,z+d*v);
        shading.push(id,joint,shade*(.69+.19*v-.16*u+.19*Math.abs(u)));
        if(r===0)continue;
        const i=base+j,k=base+(j+1)%n;
        indices.push(i-n,k-n,k,i-n,k,i);
      }
    }
  }
  for(let sign of [-1,1]){
    section(4,0,0,[[.16,.054,.084,sign*.112,0,.31],[.91,.112,.134,sign*.088,0,.7]]);
    section(5,1,sign,[[.95,.056,.06,sign*.245,.095,.28],[1.17,.067,.072,sign*.244,.018,.54],
      [1.401,.078,.077,sign*.211,.016,1.08],[1.448,.027,.054,sign*.187,.008,1.64]]);
    section(4,2,sign,[[.877,.047,.04,sign*.24,.127,.46],[.95,.05,.04,sign*.245,.107,.53],[1.08,.047,.049,sign*.25,.053,.63]]);
  }
  section(8,1,0,[[.787,.187,.102,0,0,.46],[.994,.175,.122,0,.006,.63],[1.266,.201,.126,0,.007,.95],
    [1.401,.219,.103,0,.012,1.16],[1.47,.105,.089,0,.021,1.74],[1.48,.05,.062,0,.024,.67]]);
  section(6,2,0,[[1.445,.073,.061,0,.026,.58],[1.56,.066,.074,0,.048,.49]]);
  section(8,2,0,[[1.495,.047,.065,0,.068,.44],[1.564,.09,.099,0,.058,.83],[1.613,.094,.103,0,.046,1.04],
    [1.645,.092,.104,0,.042,.80],[1.674,.086,.101,0,.041,1.41],[1.712,.074,.085,0,.04,1.57]]);
  section(8,3,0,[[1.605,.084,.067,0,-.017,.63],[1.688,.101,.114,0,.036,1.12],[1.744,.081,.087,0,.035,1.75],
    [1.763,0,0,0,.035,2.44]]);
  const body=new T.Float32BufferAttribute(vertices,3),values=new T.Float32BufferAttribute(shading,3);
  const index=new T.Uint16BufferAttribute(indices,1);
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{elapsed:clock,homeDye},
    vertexShader:homeEnd+`
      uniform float elapsed;
      attribute vec3 shading;
      attribute vec4 seat;
      attribute vec4 shirt;
      attribute vec4 complexion;
      attribute vec4 hair;
      varying vec3 reflectance;
      void main(){
        vec3 p=position;
        float seed=hair.a,wave=sin(elapsed*(1.4+.33*seed)+seed*4.);
        float energy=smoothstep(.22,.7,shirt.a);
        float shade=shading.z;
        if(shading.y!=0.){
          float pitch=shirt.a+.38*energy*cos(seed*8.+shading.y)+wave*.088+energy*.31*sin(elapsed*3.94+seed+shading.y);
          mat2 arm=mat2(cos(pitch),-sin(pitch),sin(pitch),cos(pitch));
          p.yz=arm*(p.yz-vec2(1.39,.012))+vec2(1.39,.012);
          p.x+=shading.y*energy*max(0.,1.17-position.y)*(.42+.37*sin(seed*12.5));
          shade*=1.+energy;
        }
        float depth=clamp((p.y-.86)*1.4,0.,1.);
        p.y*=complexion.a;
        p.x*=1.2-.28*complexion.a+.17*cos(seed*3.);
        p.x+=depth*.039*sin(seed+elapsed*1.39);
        p.y+=depth*(.026+energy*.069)*wave;
        p.z+=depth*(.076+.042*wave);
        mat2 rot=mat2(cos(seat.w),-sin(seat.w),sin(seat.w),cos(seat.w));
        p.xz=rot*p.xz+seat.xz;
        p.y+=seat.y;
        vec3 dye=shading.x<.5?vec3(.018,.025,.057):shading.x<1.5?shirt.rgb:shading.x<2.5?complexion.rgb:hair.rgb;
        if(shading.x==1.&&!(seat.z>110.&&seat.x>0.))dye=homeShirt(dye);
        float zone=cos(p.x*.47+p.z*.26)*.16+.79+sin(p.z*.43-p.y*.71)*.17;
        // A camera phone or a sponsor panel lights the occasional coat.
        float fleck=clamp(.69+.5*cos(seed*13.)+.19*sin(seed*2.8),.34,1.4);
        float amb=.144*zone*fleck;
        float upper=smoothstep(1.621,1.76,position.y);
        reflectance=vec3(.0018,.0047,.011)+dye*amb*shade*vec3(.87,.96,1.21)+vec3(.004,.008,.017)*upper;
        reflectance+=vec3(.003,.007,.019)*smoothstep(1.39,1.46,position.y)*step(shading.x,1.01);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec3 reflectance;
      void main(){
        gl_FragColor=vec4(reflectance,1.);
        #include <colorspace_fragment>
      }
    `
  });
  const rows=new Map(),random=randomGenerator(7730);
  const pigment=a=>rgb(a[Math.floor(random()*a.length)]);
  const home=[0xd9192d,0x9d1627,0xf34845,0xed102b,0xc03442,0xab2a32,0x901123];
  const shirts=[0x122238,0x23324c,0x2a4466,0x182239,0x17223c,0x34455d,0x141c2a,0x626577,0x27487d,
    0x253453,0xfdedde,0xf9eef1,0xb7bbc5,0x335baa,0x1a2860,0xa71432,0x991e33,0xab252c,0xcd3f2c];
  const skin=[0x925f46,0xb97955,0xd99167,0xf7b587,0xefac7d,0x834023,0xffccaa,0x985845,0xfa9762,0xf6c7a7];
  const hair=[0x0b0806,0x1a1920,0x30201c,0x161318,0x643d28,0xb89162,0x0b1018,0x25180d,0x1d1013];
  function seat(bay,s,d,y,redBlock){
    if(!rows.has(bay))rows.set(bay,{seat:[],shirt:[],hair:[],complexion:[]});
    const row=rows.get(bay),p=point(s,d,y),t=point(s+.001,d,y);
    const yaw=-Math.atan2(t[2]-p[2],t[0]-p[0])+(random()-.5)*.81;
    row.seat.push(...p,yaw);
    const raised=random();
    const arm=raised<.16?2.92+random()*.34:raised<.31?.53+random():random()*.36;
    row.shirt.push(...pigment(redBlock&&random()<.43?home:shirts),arm);
    row.hair.push(...pigment(random()<.048?home:hair),random()*6.283);
    row.complexion.push(...pigment(skin),.83+random()*.194);
  }
  function finish(){
    for(const row of rows.values()){
      const geo=new T.InstancedBufferGeometry();
      geo.setIndex(index);
      geo.setAttribute('position',body);geo.setAttribute('shading',values);
      geo.instanceCount=row.seat.length/4;
      for(const key of Object.keys(row))geo.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(row[key]),4));
      const box=new T.Box3();
      for(let n=0;n<row.seat.length;n+=4)box.expandByPoint(new T.Vector3(...row.seat.slice(n,n+3)));
      box.expandByScalar(2.5);
      geo.boundingSphere=box.getBoundingSphere(new T.Sphere());
      scene.add(new T.Mesh(geo,mat));
    }
  }
  return {seat,finish};
}

function stadiumBowl(scene,clock,homeDye,mobile) {
  const fans=supporters(scene,clock,homeDye);
  const rand=randomGenerator(8367);
  const structure=batch(),ads=batch(true),crowd=batch(true,true),effects=batch(true),flashes=batch(true);
  const {panel,quad}=structure;
  const lightTexture=paint(128,128,(ctx)=>{
    const gradient=ctx.createRadialGradient(64,64,0,64,64,64);
    gradient.addColorStop(0,'rgba(245,255,255,.96)');
    gradient.addColorStop(.12,'rgba(182,235,255,.57)');
    gradient.addColorStop(.33,'rgba(95,161,244,.27)');
    gradient.addColorStop(.7,'rgba(50,116,208,.09)');
    gradient.addColorStop(1,'rgba(40,107,208,0)');
    ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  });
  const grays=[0x494a59,0x343e51,0x556178,0x373f53,0x485363];
  const shades=[0x737b8c,0x868998,0xa39eae,0x747884,0x7e8491,0x98929c,0x62697a];
  const sectionLight=[0xa6b1bc,0x9ea1bf,0x8994a6,0xa8b2c3,0x76849a];
  const beam=(s,d,y,D,Y,w,col)=>{
    quad(point(s,d,y),point(s,D,Y),point(s,D,Y+w),point(s,d,y+w),col);
  };
  for(let i=0;i<34;i++){
    const bay=i%17,curve=(bay>=5&&bay<7)||bay>=15;
    const width=d=>curve?(12+d)*Math.PI/4:bay<5?10.8:11.875;
    const redBlock=(i<=2||i>30||i===8||i===9||i===13||i===19||i===26);
    const adChoice=[0,2,1,0,2,3,1,4,1,0,2,5,4,0,2,1,3][bay];
    const insert=(s,t,d,y,h,id)=>{
      ads.panel(s,t,d,y,d,y+h,0xffffff,0xffffff,[0,1-(id+1)/6+.002,1,1-id/6-.002]);
    };
    const steps=curve?8:1;
    for(let seg=0;seg<steps;seg++){
      const a=i+seg/steps,b=i+(seg+1)/steps;
      panel(a,b,-2.65,0,-2.65,1.06,0x081627);
      panel(a,b,-2.65,1.06,-2.22,1.06,0x2b3948);
      panel(a,b,-2.65,.006,-2.96,.006,0x0c1b20,0x1a3028);
      if(bay!==2) ads.panel(a,b,-2.67,.067,-2.67,1.01,0xd9e4ff,0xeff6ff,[seg/steps,1-(adChoice+1)/6+.002,(seg+1)/steps,1-adChoice/6-.002]);
      else {
        panel(a,b,-2.67,.067,-2.67,1.01,0x081830,0x153261);
        for(let k of [.12,.88])for(let l=-1;l<=1;l++) {
          const u=a+k+l*.03;
          quad(point(u-.023,-2.68,.32),point(u,-2.68,.32),
            point(u+.023,-2.68,.77),point(u,-2.68,.77),
            l===1?0xe33346:0xa3c5df);
        }
      }
      panel(a,b,-.05,0,-.05,1.69,0x030715,0x17243b);
      // Safety rail, mesh behind it and a row of narrow, vented panel bays.
      panel(a,b,-.112,1.87,-.112,1.898,0x41536b,0xa8b2c2);
      panel(a,b,-.113,2.08,-.113,2.122,0x516079,0xcbd1d5);
      panel(a,b,-2.679,.048,-2.679,.072,0x262e35);
      panel(a,b,-2.68,1.009,-2.68,1.048,0x1a2029,0x323c49);
      const bays=curve?2:12;
      for(let i=0;i<bays;i++){
        let s=a+(b-a)*i/bays;
        panel(s,s+.00084,-2.681,.06,-2.681,1.017,0x0b1423);
        panel(s,s+.003,-.088,.722,-.088,1.55,0x1b2636);
        panel(s+.003,s+.004,-.092,.83,-.092,1.55,0x2b3b49);
        if(i%2===0){
          panel(s,s+.005,-.119,1.67,-.119,2.122,0x8090a0);
          panel(s+.005,s+.006,-.119,1.67,-.119,2.122,0x25334b);
        }
      }
      panel(a,b,-.08,1.69,-.08,1.75,0xb6c3d7);
      panel(a,b,-.07,1.55,-.07,1.58,0x697686);
      panel(a,b,11.8,7.42,11.8,9.89,0x141723);
      panel(a,b,8.75,7.84,11.85,8.2,0x182131,0x060a14);
      panel(a,b,8.75,7.84,8.75,8.04,0x7d8998);
      panel(a,b,8.75,8.04,8.75,8.9,0x111c2e);
      panel(a,b,8.75,8.89,8.75,8.945,0xc2eafd);
      panel(a,b,9.5,8.9,9.5,10.81,0x141828,0x253753);
      panel(a,b,8.25,10.33,9.5,10.49,0x0c1627);
      panel(a,b,8.25,10.33,8.25,10.89,0x334359,0x526580);
      panel(a,b,8.25,10.87,8.25,10.96,0x98a7b9);
      panel(a,b,8.25,11.34,8.25,11.385,0x9499ae);
      panel(a,b,26.5,20.9,26.5,26.5,0x080b14,0x1f2b42);
      panel(a,b,-4,21.55,27.5,25.55,0x374765,0x111a2b);
      panel(a,b,-4,21.55,-4,22.23,0x121c33,0x55617a);
      panel(a,b,-4,22.23,-4,22.29,0xa8bad5);
      for(let k=0;k<10;k++){
        const d=-3+k*3,y=21.3+4*(d+4)/31.5;
        panel(a,b,d,y,d,y+.24,0x0c172b,0x233249);
      }
      panel(a,b,.25,19.35,.25,19.57,0x101b2d);
      panel(a,b,1,20.54,1,20.95,0x182638);
      panel(a,b,11,20.6,11,20.83,0x162238);
    }
    const div=curve?2:1;
    for(let b=0;b<div;b++) insert(i+b/div+.005,i+(b+1)/div-.005,8.70,8.06,.80,(i+b)%2===0?4:5);
    for(let j=0;j<8;j++){
      const a=i+j/8;
      const suite=rand()<.7?0x614d49:0x294361;
      panel(a+.005,a+.12,9.45,9.05,9.45,10.3,0x1b2737,suite);
      panel(a+.017,a+.11,9.43,10.1,9.43,10.19,rand()>.4?0xc5e2ff:0xffdeb1);
      panel(a,a+.009,9.4,8.96,9.4,10.32,0x192034);
      panel(a,a+.005,8.24,10.9,8.24,11.38,0x617287);
      panel(a,a+.006,-.12,1.58,-.12,1.76,0x798497);
    }
    for(let b=0;b<4;b++){
      let a=i+.125+b*.25;
      panel(a-.062,a+.062,8.57,7.84,8.57,7.916,0xd1edff);
      effects.panel(a-.31,a+.31,8.36,5.3,8.36,10.4,0x8da0bc);
    }
    // Auxiliary lights under the executive boxes above each stairway.
    const lampSize=1.25/width(8.25);
    panel(i-lampSize,i+lampSize,8.16,7.07,8.32,7.87,0x12203a,0x39516c);
    for(let r=0;r<2;r++)for(let k=0;k<8;k++){
      const s=i+lampSize*(-.944+.238*k);
      const y=7.165+.312*r;
      panel(s,s+.209*lampSize,8.1,y,8.15,y+.248,0xe2efff,0xffffff);
    }
    for(let x of [-.51,.51]){
      const mid=i+x*lampSize;
      effects.panel(mid-.22,mid+.22,8.04,5.28,8.04,9.69,0x91a5c3);
    }
    effects.panel(i-.69,i+.69,8.01,1.01,8.01,14.02,0x869cba);
    effects.panel(i-.55,i+.55,7.99,6.88,7.99,8.02,0x5b7191);
    for(let j=0;j<3;j++){
      const s=i+j/3;
      beam(s,-4,21,26,24.86,.52,0x111b30);
      beam(s,-3.6,21.1,19,19.96,.26,0x081223);
      beam(s,19,19.96,27,24.1,.32,0x0a1427);
      for(let n=0;n<6;n++){
        let d=3*n;
        beam(s,d,21.-d*.045,d+2.7,21.6+d*.125,.13,0x081222);
        beam(s,d+2.7,21.6+d*.125,d+3,21.-(d+3)*.045,.10,0x162237);
      }
    }
    // Suspended banks of lamps and blue atmospheric scattering.
    for(let b=0;b<2;b++) {
      const a=i+.25+.5*b;
      panel(a-.178,a+.178,.08,19.23,.83,20.92,0x142535);
      for(let r=0;r<4;r++) for(let c=0;c<9;c++){
        const start=a-.165+c*.037;
        panel(start,start+.031,.06+.18*r,19.34+.38*r,.18+.18*r,19.65+.38*r,
          rand()<.18?0xb5cbf7:0xffffff,0xffffff);
      }
      effects.panel(a-.8,a+.8,-.25,12.1,-.25,28.1,0xffffff);
      effects.panel(a-.35,a+.35,-.43,16.8,-.43,23.4,0xffffff);
    }

    for(let tier=0;tier<2;tier++){
      const count=tier?22:16,base=tier?8.63:.43,h=tier?10.8:1.25,rise=tier?.485:.396;
      for(let row=0;row<count;row++){
        const d=base+.793*row,y=h+rise*row,w=width(d);
        const exit=i%2===1 && row<5;
        const gap=(exit?1.33:.645)/w;
        const treads=curve?5:1;
        for(let sub=0;sub<treads;sub++){
          const a=i+sub/treads,b=i+(sub+1)/treads;
          panel(a,b,d,y,d+.79,y+rise,0x0f192a,0x263141);
        }
        const offst=.68/w;
        panel(i-offst,i+offst,d-.1,y,d+.42,y,0x485268);
        panel(i-offst,i+offst,d+.41,y,d+.41,y+rise*.5,0x313747);
        panel(i-offst,i+offst,d+.41,y+rise*.5,d+.79,y+rise*.5,0x4d5769);
        panel(i-offst,i+offst,d+.79,y+rise*.5,d+.79,y+rise,0x2c394c);
        panel(i-offst,i+offst,d-.1,y,d-.1,y+.046,0x928872);
        if(row%3===0)panel(i-.003,i+.003,d,y,d,y+.91,0x8794a0);
        beam(i,d,y+.89,d+.8,y+rise+.89,.034,0xc5bdad);
        const slots=Math.round(w/.545),lum=sectionLight[i%5];
        for(let k=0;k<slots;k++){
          const s=i+(k+.5+(rand()-.5)*.34)/slots;
          if(s<i+gap||s>i+1-((row<5&&i%2===0)?1.33:.65)/w)continue;
          const size=.434/w;
          let id=(redBlock&&rand()<.57?0:64)+Math.floor(rand()*(redBlock?64:192));
          const x=(id%16)/16,v=1-(id>>4)/16;
          const lower=y-.025,upper=y+1.52+rand()*.255;
          const tint=rand()<.35?lum:shades[Math.floor(rand()*shades.length)];
          const offset=d+.2+rand()*.17;
          const sway=rand()<.08?.145:.019+rand()*.046;
          if(!tier&&row<(mobile?2:10)&&(i<11||i>27)){
            fans.seat(i,s,offset,lower,redBlock);
          }else crowd.panel(s-size,s+size,offset,lower,offset,upper,grays[Math.floor(rand()*grays.length)],tint,
            [x+.0005,v-.062,x+.062,v-.0004],[sway,rand()*6.28]);
          if(rand()<.034){
            const half=.653/w;
            flashes.panel(s-half,s+half,offset-.29,upper-.83,offset-.29,upper+.476,0xd5eaff);
          }
        }
      }
      if(i%2===1){
        const a=i-1.22/width(base),b=i+1.22/width(base);
        panel(a,b,base-.08,h-.12,base-.08,h+2.05,0x131625,0x060e1b);
        panel(a,b,base-.1,h+2.05,base-.1,h+2.24,0x3b4c61);
        panel(i-.03,i+.03,base-.12,h+1.72,base-.12,h+1.93,0x46cead);
      }
    }
  }
  fans.finish();
  structure.addTo(scene);
  mediaPool(scene);
  const board=paint(2048,768,boardArtwork);board.anisotropy=4;
  const led=ads.addTo(scene,{map:board});
  led.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 led=vMapUv*vec2(366.,197.);
      float fade=1.-smoothstep(.55,2.,max(fwidth(led.x),fwidth(led.y)));
      float pixels=smoothstep(.07,.49,length(fract(led)-.5));
      float rolloff=.85+.13*sin(vMapUv.y*37.696-2.);
      diffuseColor.rgb*=rolloff*(1.-pixels*fade*.29);
      diffuseColor.rgb+=vec3(.009,.012,.026);
    `);
  };
  const audience=crowd.addTo(scene,{map:standsTexture(),alphaTest:.32});
  audience.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock;
    shader.uniforms.homeDye=homeDye;
    shader.vertexShader='attribute vec2 wave; uniform float elapsed; varying float awayEnd;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      awayEnd=step(110.,position.z)*step(0.,position.x);
      float sideLight=sin(position.x*.85+position.y*.37+position.z*.4)*.16;
      float overhead=.69+.18*cos(position.y*.83)+sideLight;
      vColor.rgb*=vec3(.74,.89,1.07)*overhead*.59;
      transformed.y+=wave.x*sin(wave.y+elapsed*(3.5+wave.y*.4));
      transformed.x+=wave.x*cos(wave.y+elapsed*3.8)*.68;`);
    shader.fragmentShader=homeEnd+'varying float awayEnd;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 supporter=texture2D(map,vMapUv,.94);
      supporter.rgb=mix(homeShirt(supporter.rgb),supporter.rgb,awayEnd);
      diffuseColor*=supporter;
      diffuseColor.rgb+=vec3(.002,.004,.013);`);
  };
  const flare=flashes.addTo(scene,{map:lightTexture,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,forceSinglePass:true});
  flare.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock;
    shader.vertexShader='uniform float elapsed;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float id=floor(float(gl_VertexID)/4.);
      float phase=fract(sin(id*7.941)*165.7);
      float b=fract(phase+elapsed*(.039+.18*fract(id*.436)));
      float flash=1.-smoothstep(.002,.014,min(b,1.-b));
      vColor.rgb*=flash*1.9;
    `);
  };
  effects.addTo(scene,{map:lightTexture,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false,forceSinglePass:true});
  let fixture=null;
  return opponent=>{
    if(opponent===fixture)return;
    fixture=opponent;
    if(opponent==='WOL')homeDye.value.set(1.19,.57,.025,1);
    else if(opponent==='TOT')homeDye.value.set(.97,1.,1.06,1);
    else homeDye.value.set(0,0,0,0);
    const c=board.image;
    boardArtwork(c.getContext('2d'),c.width,c.height,opponent);
    board.needsUpdate=true;
  };
}

// The four corner pennants and the flags in the home end share a fabric
// mesh and a light wind. Each pole is fixed while the free edge ripples.
function flags(scene,clock,homeDye) {
  const poles=batch(),pos=[],indices=[],colors=[],wave=[];
  function flag(x,y,z,angle,height,w,h,style) {
    const dirX=Math.cos(angle),dirZ=Math.sin(angle);
    const r=style===0?.017:.024;
    poles.quad([x-r,y,z],[x+r,y,z],[x+r,y+height,z],[x-r,y+height,z],0xbfbeb6,0xe7ecf6);
    poles.quad([x,y,z-r],[x,y,z+r],[x,y+height,z+r],[x,y+height,z-r],0x6c7891,0xacbacc);
    const phase=(x*2.5+z*4.22)%6.28;
    for(let i=0;i<24;i++)for(let j=0;j<8;j++){
      const n=pos.length/3;
      indices.push(n,n+1,n+2,n,n+2,n+3);
      let cloth;
      if(style===0)cloth=(j<4)===(i<12)?0xffde29:0xef5b28;
      else if(style===1)cloth=(Math.floor(i/4)+Math.floor(j/2))%2?0xc82138:0xe3d8ca;
      else if(style===2)cloth=(j===3||j===4)?0xdecba3:0xb3182c;
      else cloth=i>7&&i<16?0xc41c34:0x9d1127;
      for(const [u,v] of [[i,j],[i+1,j],[i+1,j+1],[i,j+1]]){
        pos.push(x+dirX*w*u/24,y+height-h*v/8,z+dirZ*w*u/24);
        wave.push(u/24,v/8,phase,w);
        colors.push(...rgb(cloth));
      }
    }
  }
  for(const x of [-34,34])for(const z of [0,105])
    flag(x,0,z,x>0?.35:2.8,1.55,.52,.345,0);
  for(const [s,d,sty,ang] of [[.85,6,2,.2],[1.42,3,1,.38],[1.74,8,3,-.29],
    [2.58,7,2,.43],[3.19,4,3,.12],[4.15,6,1,-.23],[4.61,3,2,.14],
    [6.1,7,3,.75],[8.44,7,1,1.38],[9.35,5,2,1.75],[13.54,3,1,1.86],
    [15.73,4,2,2.42],[17.22,5,2,3.1],[19.27,3,1,3.32],[20.62,6,2,2.81],
    [22.4,8,3,3.68],[28.6,3,2,4.61],[31.3,7,1,4.95],[33.4,6,3,5.91]]){
    flag(...point(s,d,2.05+d*.5),ang,1.85,1.75,1.05,sty);
    flag(...point(s+.26,d+10,11.58+d*.605),ang,2.5,2.5,1.42,(sty%3)+1);
  }
  poles.addTo(scene,{},true);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setAttribute('cloth',new T.Float32BufferAttribute(wave,4));
  g.setIndex(indices);
  const fabric=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  fabric.onBeforeCompile=shader=>{
    shader.uniforms.elapsed=clock;
    shader.uniforms.homeDye=homeDye;
    shader.vertexShader=homeEnd+'attribute vec4 cloth; uniform float elapsed;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      if(homeDye.a>.5&&cloth.w>1.&&!(position.z>110.&&position.x>0.)){
        vColor.rgb=vColor.g>.12?vec3(.012,.022,.055):homeShirt(vColor.rgb);
      }
      float curl=cloth.x*8.+cloth.y*.43+cloth.z-elapsed*3.04;
      float breeze=sin(curl)*cloth.x*cloth.w;
      transformed.y+=breeze*.059-.136*cloth.x*cloth.w;
      transformed.x+=breeze*.051;
      transformed.z+=breeze*.111;
      vColor.rgb*=(.68+.23*cos(curl))*(cloth.w<1.?1.7:.68);`);
  };
  scene.add(new T.Mesh(g,fabric));
}

export function createStadium(scene,renderer,mobile=false) {
  const clock={value:0},homeDye={value:new T.Vector4(0,0,0,0)};
  const shadows=lighting(scene,mobile);
  pitch(scene,mobile);
  const setFixture=stadiumBowl(scene,clock,homeDye,mobile);
  flags(scene,clock,homeDye);
  return {update(time,opponent,midfield=false){clock.value=time;setFixture(opponent);shadows(midfield);}};
}
