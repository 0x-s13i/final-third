// Each thumb owns its control until lift, even if it moves off the button.
// Reuse the keyboard handlers so timing, aiming limits and duels stay identical.
export function bindTouch({press,release,cancel,state}){
  const stick=document.getElementById('stick'),nub=document.getElementById('nub')
  const active=new Map()
  let pad=null

  function phase(s){
    if(s.stage==='build')return s.choosing?'route':'wait'
    if(s.spin)return 'curl'
    if(s.lesson===2)return 'lesson'
    if(s.stage==='setup')return 'delivery'
    if(s.stage==='serve'||s.stage==='aim')return 'aim'
    return 'wait'
  }
  function stop(axis){
    const code=axis.held
    axis.held=null
    if(code)release(code)
  }
  function sync(){
    if(!active.size)return
    const s=state()
    if(s.blocked){reset();return}
    if(!pad)return
    const mode=phase(s)
    if(mode===pad.mode)return
    pad.mode=mode
    // Keep the physical direction latched. A stick already pushed left
    // when the shot leaves cannot add left curl until it returns to centre.
    stop(pad.x);stop(pad.y)
    if(mode==='route'&&pad.lane)press(pad.lane)
  }
  function axisInput(axis,value,other,negative,positive){
    // Hysteresis near centre and diagonals keeps a small wobble from
    // counting as several taps or changing both runner and delivery.
    const engaged=axis.direction&&Math.sign(value)===axis.direction
    const threshold=Math.max(engaged ? .09 : .15,Math.abs(other)*(engaged ? .32 : .48))
    const direction=Math.abs(value)>=threshold?Math.sign(value):0
    // Full speed at 60% throw. Keep the ratio between axes on a diagonal
    // so a shallow upward drag changes height more slowly than direction.
    axis.speed=Math.abs(value)/Math.max(.6,Math.abs(value),Math.abs(other))
    if(direction===axis.direction)return
    axis.direction=direction
    stop(axis)
    if(!direction||pad.mode==='wait'||(pad.mode==='curl'&&axis===pad.y))return
    const code=direction<0?negative:positive
    // The demonstration accepts a rightward flick just before release.
    if(pad.mode==='lesson'&&code!=='ArrowRight')return
    axis.held=code
    press(axis.held)
  }
  function move(e){
    const {cx,cy,radius,travel}=pad
    const x=(e.clientX-cx)/radius,y=(e.clientY-cy)/radius
    const length=Math.hypot(x,y)
    const scale=Math.min(radius,travel/(length||1))
    nub.style.transform='translate('+(x*scale)+'px,'+(y*scale)+'px)'
    // Use one direction at a time for the three lanes. Keep a little
    // tolerance at the diagonals so a wobble cannot override a wing pass.
    if(state().stage==='build'){
      const vertical=Math.abs(y)>Math.abs(x)*(pad.lane==='ArrowUp'?.88:1.12)
      const lane=length<.18?null:vertical?'ArrowUp':x<0?'ArrowLeft':'ArrowRight'
      if(pad.lane!==lane&&lane&&pad.mode==='route')press(lane)
      pad.lane=lane
      return
    }
    axisInput(pad.x,x,y,'ArrowLeft','ArrowRight')
    if(pad)axisInput(pad.y,y,x,'ArrowUp','ArrowDown')
  }
  function rate(code){
    if(pad?.mode==='aim'){
      if(pad.x.held===code)return pad.x.speed
      if(pad.y.held===code)return pad.y.speed
    }
    return 1
  }

  function down(e,el,code){
    if(e.button!==0||state().blocked||active.has(e.pointerId))return
    for(const contact of active.values())if(contact.el===el)return
    e.preventDefault()
    active.set(e.pointerId,{el,code})
    try{el.setPointerCapture(e.pointerId)}catch{} // Window listeners still track that thumb.
    el.classList.add('pressed')
    if(el===stick){
      const box=stick.getBoundingClientRect(),radius=Math.min(box.width,box.height)/2
      pad={cx:box.left+box.width/2,cy:box.top+box.height/2,radius,
        travel:Math.max(0,radius-nub.offsetWidth/2),mode:phase(state()),
        x:{direction:0},y:{direction:0}}
      move(e)
    }else press(code)
    sync()
  }
  function finish(id,aborted){
    const {el,code}=active.get(id)
    active.delete(id)
    el.classList.remove('pressed')
    if(el===stick){
      stop(pad.x);stop(pad.y)
      pad=null
      nub.style.transform=''
    }else if(!aborted||code!=='Space')release(code)
    if(el.hasPointerCapture(id))el.releasePointerCapture(id)
  }
  function reset(){
    // Space-up commits a shot. On interruption main parks the charge
    // instead, so unwinding captured pointers must never send that event.
    for(const id of active.keys())finish(id,true)
  }
  function interrupt(e){
    if(!active.has(e.pointerId))return
    reset()
    cancel()
  }
  for(const [id,code] of [['stick',null],['action','Space'],['cutL','KeyA'],['cutR','KeyD']]){
    const el=document.getElementById(id)
    el.addEventListener('contextmenu',e=>e.preventDefault())
    el.addEventListener('pointerdown',e=>down(e,el,code))
    el.addEventListener('lostpointercapture',e=>{
      if(e.target===el&&active.get(e.pointerId)?.el===el)interrupt(e)
    })
  }
  window.addEventListener('pointermove',e=>{
    if(active.get(e.pointerId)?.el!==stick)return
    sync()
    if(pad)move(e)
  })
  window.addEventListener('pointerup',e=>{
    if(!active.has(e.pointerId))return
    finish(e.pointerId,state().blocked)
    sync()
  })
  window.addEventListener('pointercancel',interrupt)
  return {sync,reset,rate}
}
