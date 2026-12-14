import * as T from 'three'

// Lens pass. The depth test keeps the pitch, goal and players in sharp focus
// while softening spectators farther back. HUD and aiming aids bypass this pass.
export function lensPass(renderer,camera,mobile=false){
  const stage=new T.Scene(),orth=new T.OrthographicCamera(-1,1,1,-1,0,1)
  // A single-sample depth texture avoids a large multisample resolve on
  // phone GPUs. Keep the same blur radius and glow with half as many taps.
  const taps=mobile?6:12
  const target=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1),samples:mobile?0:Math.min(4,renderer.capabilities.maxSamples)})
  const uniforms={picture:{value:target.texture},zMap:{value:target.depthTexture},resolution:{value:new T.Vector2()},range:{value:18},clip:{value:new T.Vector2(camera.near,camera.far)},speed:{value:0}}
  const mat=new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 tex;
      void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D picture,zMap;
      uniform vec2 resolution,clip;
      uniform float range,speed;
      varying vec2 tex;
      void main(){
        float depth=texture2D(zMap,tex).r;
        float z=clip.x*clip.y/(clip.y-depth*(clip.y-clip.x));
        vec3 original=texture2D(picture,tex).rgb;
        vec3 col=original;
        float blur=smoothstep(range+.2,range+13.,z);
        vec2 delta=tex-.5;
        float radial=dot(delta,delta);
        float size=(2.1*blur+speed*radial*3.)*resolution.y/850.;
        if(size>.13){
          vec3 halo=vec3(0.);
          vec3 sum=original;
          vec2 off=vec2(0.,1.);
          mat2 rot=mat2(-.7374,-.67549,.67549,-.7374);
          for(int i=1;i<=${taps};i++){
            off=rot*off;
            vec2 stepUV=off*sqrt(float(i)/${taps}.)*size/resolution;
            vec3 tap=texture2D(picture,tex+stepUV).rgb;
            sum+=tap;
            halo+=max(vec3(0.),tap-.66);
          }
          col=sum/${taps+1}.+halo*${mobile?.082:.041};
        }
        // Split tone, protect the white goal, keep the darkest kit folds visible.
        float lum=dot(col,vec3(.213,.715,.072));
        col=mix(vec3(lum),col,1.036);
        col*=mix(vec3(.94,.995,1.07),vec3(1.055,1.012,.96),smoothstep(.0,.56,lum));
        col*=1.045-.24*radial;
        col=clamp(col*1.025-.002,0.,1.);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  })
  stage.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
  const size=new T.Vector2()
  return function draw(scene,focus,speed=0){
    renderer.getDrawingBufferSize(size)
    if(target.width!==size.x||target.height!==size.y){
      target.setSize(size.x,size.y)
      uniforms.resolution.value.copy(size)
    }
    uniforms.range.value=focus
    uniforms.speed.value=speed
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(stage,orth)
  }
}
