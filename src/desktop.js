// Keep a key's meaning until it is released. A/D steer the striker during
// a breakaway, but they may be pressed again to bend his departing shot.
const aliases={KeyA:'ArrowLeft',KeyD:'ArrowRight',KeyW:'ArrowUp',KeyS:'ArrowDown',NumpadEnter:'Enter'}
export const strikeKey=k=>k==='Space'||k==='Enter'||k==='MouseLeft'

export function bindDesktop({mobile,allowed,state,press,release,cancel,point,input}){
  const keys=new Map(),pitch=document.getElementById('field')
  let pointer=null
  function reset(){
    keys.clear()
    if(pointer==null)return
    const id=pointer
    pointer=null
    if(pitch.hasPointerCapture(id))pitch.releasePointerCapture(id)
  }
  window.addEventListener('keydown',event=>{
    const code=event.code
    if(!allowed.includes(code)||event.metaKey||event.ctrlKey||event.altKey||!state().ready)return
    event.preventDefault()
    if(event.repeat||keys.has(code))return
    const cut=state().cut&&(code==='KeyA'||code==='KeyD')
    const k=cut?code:aliases[code]||code
    const duplicate=[...keys.values()].includes(k)
    keys.set(code,k)
    if(duplicate)return
    if(!mobile){
      if(code.startsWith('Arrow'))input('arrows')
      else if(aliases[code]&&code!=='NumpadEnter')input('letters')
      else if(strikeKey(k))input('keyboard')
    }
    press(k,event.target)
  })
  window.addEventListener('keyup',event=>{
    const k=keys.get(event.code)
    if(!k)return
    keys.delete(event.code)
    if(![...keys.values()].includes(k))release(k)
  })
  if(mobile)return {reset}

  // Only the playing surface takes a strike. Menu buttons, the speaker
  // and the lane cards have their own clicks, never a hidden shot below.
  pitch.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch'||!state().playing||event.buttons>1)return
    point(event.clientX,event.clientY)
  })
  pitch.addEventListener('pointerdown',event=>{
    if(event.ctrlKey||event.metaKey||event.altKey||event.button!==0||pointer!=null||event.pointerType==='touch'||!state().playing)return
    event.preventDefault()
    pointer=event.pointerId
    pitch.setPointerCapture(pointer)
    input('mouse')
    press('MouseLeft')
  })
  pitch.addEventListener('pointerup',event=>{
    if(event.pointerId!==pointer||event.button!==0)return
    pointer=null
    release('MouseLeft')
  })
  function abort(event){
    if(event.pointerId!==pointer)return
    pointer=null
    cancel()
  }
  pitch.addEventListener('pointercancel',abort)
  pitch.addEventListener('lostpointercapture',abort)
  return {reset}
}
