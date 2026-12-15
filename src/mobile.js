// The controls and menu use the same game commands as the keyboard.
export const mobile=matchMedia('(pointer: coarse)').matches||
  (navigator.maxTouchPoints>0&&matchMedia('(hover: none)').matches)
export const portrait=()=>mobile&&innerHeight>=innerWidth
const $=id=>document.getElementById(id)
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value}
const show=(id,on)=>$(id).hidden=!on

export function button(code,label){
  return '<button type="button" data-code="'+code+'">'+label+'</button>'
}
export function phoneMenu({survival,practice,sessionLevel,types,sound,cam}){
  const resume=button('Escape',practice?'Resume practice':'Resume match')
  const back=practice?button('KeyP',survival?'Play season':'Play cup'):survival?button('KeyB','League table'):''
  const display=document.fullscreenEnabled?button('KeyF',document.fullscreenElement?'Exit full screen':'Full screen'):''
  return '<div class="row"><h1>Match menu</h1>'+resume+'</div>'+
    '<div class="phoneMenuCols"><div><div class="caption">Match</div><div class="phoneGrid">'+back+
    button('KeyK',survival?'Switch to Cup':'United season')+
    button('KeyX','Level &nbsp; <em>'+sessionLevel+' ›</em>')+
    button('KeyC',cam?'Pitch camera':'TV camera')+
    button('KeyM',sound)+display+'</div></div>'+
    '<div><div class="caption">Practice</div><div class="phoneGrid">'+
    types.map((name,i)=>button('Digit'+(i+1),name)).join('')+'</div></div></div>'+
    '<div class="row phoneTips"><span>Move the stick to aim. Hold Shoot and release in green.<br>Move the stick again to curl left or right.</span>'+
    button('Digit7','Build-up')+button('KeyT','Tutorial')+'</div>'
}
export function installPhone(press,rotate){
  document.documentElement.classList.add('touch')
  text('duelInstruction','Tap once per green zone')
  document.querySelector('.quickGuide').textContent='Left stick to aim  ·  Hold Shoot and release in green'
  const table=$('survival')
  table.setAttribute('role','button')
  table.setAttribute('aria-label','View league table')
  table.dataset.code='KeyB'
  document.addEventListener('click',event=>{
    const el=event.target.closest('[data-code]')
    if(!el)return
    el.blur()
    press(el.dataset.code)
  })
  let upright
  function check(){
    const next=portrait()
    if(next===upright)return
    upright=next
    show('rotate',upright)
    rotate(upright)
  }
  window.addEventListener('resize',check)
  check()
}
export function phoneHud(s,{welcome,practice,retry,lessonReturn}){
  const {stage,lesson,pass,replay,c}=s
  const result=stage==='result',setup=stage==='setup',aim=stage==='aim'
  const duel=stage==='duel',spin=s.spin?.open&&!replay
  const incoming=stage==='serve'&&!pass.cut&&!pass.duelEligible
  const canFinish=incoming||aim
  const cut=aim&&c.type===4
  const route=stage==='build'&&s.build.mode==='choose'
  const ready=route||result||replay||duel&&s.duel.status==='playing'||setup||canFinish
  const hud=$('hud')
  hud.classList.toggle('intro',welcome)
  hud.classList.toggle('guided',!!lesson)
  hud.classList.toggle('inFlight',!!spin)
  hud.classList.toggle('delivery',setup)
  show('touchControls',!welcome)
  show('pauseTouch',!lesson&&!welcome)
  show('cameraTouch',!lesson&&!welcome)
  show('cuts',cut)
  show('extraActions',result)
  show('retryTouch',retry||!!lesson)
  show('replayTouch',result&&!!s.shot&&!lesson)
  text('retryTouch',lesson?'Repeat':practice?'Retry':'Retry · 1')
  const steering=!replay&&(spin||canFinish||setup||route)&&lesson?.step!==2
  $('steering').classList.toggle('dormant',!steering)
  text('stickCue',spin?'Curl':setup?'← Runner →':incoming?'Aim':'Aim')
  $('action').classList.toggle('dormant',!ready||lesson?.step===1)
  $('action').classList.toggle('tap',result||duel||replay)
  if(!duel)$('action').classList.remove('beat')
  if(!aim&&!setup)$('action').classList.remove('sweet')
  const back=lessonReturn?.fromMenu?'Menu':lessonReturn?.practice>=0?'Practice':''
  const label=result?(lesson?(back?'Back':'Play'):'Next'):replay?'End':duel?'Tap':setup?'Cross':pass?.loft?'Head':pass?'Volley':'Shoot'
  const cue=result?(lesson?back||'Continue':practice?'Setup':'Continue'):replay?'Replay':duel?'In green':s.storedCharge!=null?'Resume':'Hold'
  text('actLabel',label)
  text('actCue',cue)
  show('servePrompt',stage==='serve'&&!spin&&(incoming||pass.duelEligible))
  text('servePrompt',pass?.duelEligible?'Get ready to tap twice':'Hold to prepare your finish')
  text('curlPrompt',lesson?'Move stick right':'Move stick to curl')
  if(lesson){
    const [title,copy]=result?['Ready to play','Tap '+label+' to return, or Repeat to try again.']:
      lesson.step===1?['Aim around the wall','Move the stick left to the gold target.']:
      lesson.step===2?['Power your shot','Hold Shoot. Release when the meter turns green.']:
      ['Bend it back','Move the stick right to curl towards goal.']
    text('lessonTitle',title);text('lessonCopy',copy)
  }
}
