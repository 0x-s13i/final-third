import {activeDuel} from './beats.js'
import {bindDesktop,strikeKey} from './desktop.js'
import {scenarioNames,createScenario} from './scenarios.js'
import {newBuild,newOneOnOne,playRoute,advanceBuild} from './buildup.js'
import {bindTouch} from './touch.js'
import {mobile,portrait,phoneMenu,installPhone,phoneHud,button} from './mobile.js'
import {fixtures,newSeason,finishMatch,seasonStatus,TARGET} from './season.js'
import {seasonPanel,matchStakes} from './campaign.js'
import {createView} from './render.js'
import {createSound} from './sound.js'
import {types,rounds,mins,schedule,opponents,shotPath,resolve,clamp} from './football.js'
import {startDuel,tapDuel,advanceDuel} from './duel.js'
import {beginCurl,turn,stepCurl} from './spin.js'
import {levels,setLevel,createPlay,advancePlay,preview,deliver,receivePass,timing,takeShot} from './play.js'
const $=id=>document.getElementById(id),text=(id,value)=>{let node=$(id);if(node.textContent!==String(value))node.textContent=value}
const show=(id,value)=>$(id).hidden=!value
const {min,max,abs,round,hypot}=Math
const sound=createSound()
const storeKey='final-third.cup.v3'
const newCup=(round=0)=>({round,index:0,home:0,retries:1})
let career={mode:'season',season:newSeason(),goals:0,shots:0,assists:0,cups:0,best:0,streak:0,cup:newCup(),muted:false,habit:0}
try{let d=JSON.parse(localStorage.getItem(storeKey));if(d&&d.cup&&d.cup.round>=0&&d.cup.round<3)Object.assign(career,d)}catch{}
// Difficulty is session-only. Discard both legacy difficulty fields on load.
let sessionLevel='Pro'
delete career.elite
delete career.level
function save(){try{localStorage.setItem(storeKey,JSON.stringify(career))}catch{}}
// Keep the old Cup save intact when an existing player starts the story.
let survival=career.mode!=='cup'
let match=survival?career.season:career.cup,practice=-1,seed=0,s,cam=0,menu=false,selected=0,post=null,notice,view,prior=0
career.cup.retries??=1
let otherMatch=null
let suspendedMatch=null,lessonReturn=null,welcome=false
let touch,desktop
let letters=false,mouse=false
const held=new Map()
const arrow=['ArrowRight','ArrowLeft','ArrowUp','ArrowDown']
const drills=[...types,'Build-up','1v1',...scenarioNames]
const drillKeys=['1','2','3','4','5','6','7','8','9','0','L']
const drillCodes=drillKeys.map(key=>(key==='L'?'Key':'Digit')+key)
const buildDrill=types.length,skillDrill=buildDrill+1,firstScenario=skillDrill+1
const tutorialRow=drills.length+2,levelRow=tutorialRow+1,competitionRow=levelRow+1
const allowed=[...arrow,'KeyA','KeyD','KeyW','KeyS','Space','Enter','NumpadEnter','KeyM','KeyR','KeyN','KeyC','KeyV','KeyX','KeyF','KeyH','KeyT','KeyP','KeyK','KeyB','Escape',...drillCodes]
const canRetry=()=>isPractice()||match.retries>0
const pad=n=>String(n).padStart(2,'0')
const isPractice=()=>practice>=0
const fixture=()=>fixtures[min(match.round,fixtures.length-1)]
const typeNow=()=>isPractice()?practice:survival?fixture().types[match.index]:match.index===5?2:schedule[match.round][match.index]
const playLabel=()=>survival?'Play season':'Play cup'
function dress(){
  s.c.season=survival
  s.c.opponent=survival?fixture().code:null
}
const homeNow=()=>match.home+Number(!isPractice()&&s.counted&&s.r?.type==='Goal')
function hint(keys,desc){
  if(mobile&&post){
    if(post.table&&keys==='B')return ''
    const code=keys==='Esc'?'Escape':keys.length===1?'Key'+keys:keys
    return button(code,desc)
  }
  const index='→←↑↓'.indexOf(keys)
  const action=index>=0?arrow[index]:keys==='Esc'?'Escape':keys.length===1?'Key'+keys:keys
  const clickable=!mobile&&(post||action==='Escape'||keys.length===1||keys==='Space'&&(s?.stage==='result'||s?.replay))
  const caps=keys.split(' ').map(key=>{
    let direction='←→↑↓'.includes(key)
    let code=direction?arrow['→←↑↓'.indexOf(key)]:key==='Space'?'Space':key==='Enter'?'Enter':key==='Esc'?'Escape':'Key'+key
    if(direction&&letters&&!(s?.stage==='aim'&&s.c.type===4&&'←→'.includes(key))){
      key='ADWS'['←→↑↓'.indexOf(key)]
      direction=false
    }
    if(key==='Space'&&mouse&&!post){
      return '<kbd data-k="MouseLeft" class="space">CLICK</kbd>'
    }
    return '<kbd data-k="'+code+'" class="'+(direction?'arrow':key==='Space'||key==='Enter'?'space':'')+'">'+key.toUpperCase()+'</kbd>'
  }).join('')
  if(clickable)return '<button type="button" class="hint" data-control="'+action+'">'+caps+'<span>'+desc+'</span></button>'
  return '<div class="hint">'+caps+'<label>'+desc+'</label></div>'
}
function message(t){
  clearTimeout(notice);text('toast',t);show('toast',true)
  notice=setTimeout(()=>show('toast',false),1350)
}
function setup(type=typeNow(),variation=isPractice()?seed:survival?match.round:(match.round+career.cups*2+(match.index===5?1:0))%6,finish=null){
  desktop?.reset()
  held.clear()
  const build=!finish&&(type===skillDrill||type===buildDrill||(!isPractice()&&survival&&(type===3||type===4)))
  const round=isPractice()?0:min(2,match.round)
  s=type>=firstScenario?createScenario(type-firstScenario,variation,round,sessionLevel,career.habit):
    createPlay(build?4:type,variation,round,sessionLevel,career.habit,finish?.extra)
  if(build){
    s.build=type===skillDrill?newOneOnOne(variation,sessionLevel):newBuild(variation,type===4?1:0,sessionLevel)
    s.stage='build'
    s.active=true
  }
  s.fromBuild=build||!!finish
  s.buildWing=finish?.move.route.to
  dress()
  s.cam=cam
  if(type===4||s.c.pass)s.active=true
  show('toast',false)
  refresh()
}
// The invitation, drills and guided shot never replace a saved match.
function dismissWelcome(){
  if(!welcome)return
  welcome=false
  held.clear()
  refresh()
}
function startLesson(){
  dismissWelcome()
  if(!lessonReturn){
    const fromMenu=menu
    if(menu)closeMenu()
    parkCharge()
    lessonReturn={s,practice,seed,cam,fromMenu,selected}
  }
  practice=0;seed=0;cam=0
  held.clear();show('toast',false)
  s=createPlay(0,0,0,sessionLevel,0)
  dress()
  s.cam=0
  s.lesson={step:1,target:{x:-4.84,y:1.55,z:0}}
  refresh()
}
function finishLesson(restoreMenu=true){
  touch?.reset()
  desktop?.reset()
  const previous=lessonReturn
  s=previous.s;practice=previous.practice;seed=previous.seed;cam=previous.cam
  lessonReturn=null
  held.clear();show('toast',false)
  refresh()
  if(restoreMenu&&previous.fromMenu)openMenu(previous.selected)
}
function playMatch(){
  dismissWelcome()
  if(s.lesson)finishLesson(false)
  if(post)closePost()
  if(isPractice())pick(1)
  else if(menu)closeMenu()
}
function coach(title,copy){
  text('lessonTitle',title)
  text('lessonCopy',copy)
}
function lessonHud(){
  const step=s.lesson.step,complete=s.stage==='result'
  const resume=lessonReturn.fromMenu?'Back to menu':lessonReturn.practice>=0?'Resume practice':playLabel()
  show('tutorial',complete||s.stage==='aim'||!!s.spin?.open)
  text('lessonExitText',lessonReturn.fromMenu||lessonReturn.practice>=0?'Back':'Exit')
  text('lessonStep',complete?'Complete':step+' / 3')
  Array.from($('lessonProgress').children).forEach((el,i)=>{
    el.className=complete||i<step-1?'done':i===step-1?'active':''
  })
  if(complete){
    coach('Ready to play','Press P to return to your match. After releasing in green, hold A or D for a stronger bend.')
  }else if(step===1){
    coach('Aim around the wall',mouse?'Point at the gold target just outside the left post.':'Hold A or ←, or point the mouse at the gold target outside the left post.')
  }else if(step===2){
    coach('Power your shot','Hold the left mouse button or Space. Release in green to shoot.')
  }else{
    coach('Bend it back','Press D or → to curl towards goal. The kick will wait for you.')
  }
  $('hints').innerHTML=complete?hint('Space',resume)+hint('R','Repeat lesson'):
    step===1?hint('← →','Aim')+hint('↑ ↓','Height'):hint('Space','Hold · release in green')
  text('rightHints',complete?'No chance used':'No timer · No chance used')
}
function lessonAim(){
  const {aim,lesson}=s,{target}=lesson
  if(aim.x>target.x+.19){
    if(lesson.matchHeight){lesson.matchHeight=false;lessonHud();styleKeys()}
    return
  }
  aim.x=target.x
  if(abs(aim.y-target.y)>.17){
    lesson.matchHeight=true
    coach('Match the height',mouse?'Move the pointer onto the gold target.':(mobile?'Move the stick ':'Hold ')+(aim.y>target.y?'↓':'↑')+' to bring the white ring onto the gold target.')
    return
  }
  aim.y=target.y
  lesson.step=2;held.clear();show('toast',false);sound.play('tick')
  // Allow overlapping keys. A player can start holding Space during aim.
  if(lesson.charging){
    s.trigger=lesson.charging;s.charge=0
    held.set(s.trigger,0)
  }
  refresh()
}
function duelHud(){
  const skill=s.build?.skill,d=skill||s.duel,live=d.status==='playing',won=d.status==='won'
  $('duel').dataset.state=d.status
  text('duelTitle',skill?
    (live?(d.hits?'Push past':'Sell the fake'):won?'You’re through!':'Tackled'):
    live?(d.hits?'Break free':'Hold your ground'):won?'You’re free!':'Marked out')
  if(mobile){
    $('action').classList.toggle('beat',live&&d.good)
    $('action').classList.toggle('dormant',!live)
  }
  text('duelName',skill?'1v1':s.c.type===5?'Corner duel':'Cross duel')
  text('duelKind',skill?skill.kind:s.pass.loft?'Header':'Volley')
  text('duelStatus',Math.min(2,d.hits+1)+' / 2')
  $('duelTrack').classList.toggle('good',live&&d.good)
  $('duelSweet').style.left=(d.center-d.radius)*100+'%'
  $('duelSweet').style.width=d.radius*200+'%'
  $('duelCursor').style.left=d.phase*100+'%'
  text('duelCue',d.good?'Tap now':d.hits?'One more':'First tap')
  show('duelPlay',live)
  show('duelFeedback',!live)
  if(!live)text('duelFeedback',won?(skill?'Defender beaten':s.pass.loft?'Get ready to head it':'Get ready to volley'):(d.early?'Too early':'Too late'))
}
function refresh(){
  const {stage,c,pass,r}=s,pr=isPractice(),start=stage==='setup',aim=stage==='aim',finished=stage==='result'
  const skill=stage==='build'&&s.build.mode==='skill'
  const building=stage==='build'&&!skill
  const golden=match.index===5
  const score=pr?Number(s.counted&&r?.type==='Goal'):homeNow()
  const game=survival&&fixture(), inLeague=survival&&!pr
  const opponent=game?game.code:pr?'ALB':opponents[match.round]
  $('hud').classList.toggle('united',survival)
  $('hud').dataset.opponent=opponent
  text('team',survival?'MUN':'RIV')
  text('home',score);text('away',pr?0:game?game.away:match.round+1);text('opp',opponent)
  text('minute',pr?'∞':golden?'PK':(game?game.minutes:mins[match.round])[match.index]+'′')
  const competition=inLeague?'Survival  /  '+(match.round+1)+' of '+fixtures.length:'Cup  /  '+rounds[match.round]
  text('league',(s.lesson?'Guided kick':pr?'Training ground':competition)+'  /  '+c.level)
  text('exitLabel',playLabel())
  show('survival',inLeague)
  if(inLeague){
    const status=seasonStatus(match)
    text('place',status.position+'th')
    text('points',status.points+' / '+TARGET+' pts')
    text('stakes',matchStakes(status,game,score,match.index+Number(!!s.counted)))
    show('stakes',!welcome)
  }
  text('chance',s.lesson?'Tutorial':pr?'Practice   /   '+pad(practice+1):golden?'Deciding penalty':'Chance  '+pad(match.index+1)+'  /  05')
  text('type',s.scenario?s.scenario.name:start?types[c.type]:stage==='serve'?'Incoming':pass?(pass.loft?'Header':'Volley'):types[c.type])
  text('metres',round(start?pass.range:hypot(s.a.z,s.a.x))+' m')
  show('mode',aim||start||stage==='serve'||building&&s.build.mode==='choose')
  show('buildPanel',building)
  $('hud').classList.toggle('building',building)
  show('welcome',welcome)
  $('field').classList.toggle('aiming',aim&&!welcome)
  show('cupExit',pr)
  show('targetPanel',start);show('meter',!welcome&&(start||aim&&s.lesson?.step!==1))
  updateCurlHud()
  show('clock',!welcome&&!s.lesson&&(aim||start))
  show('tutorial',false)
  text('curlPrompt',s.lesson?'D or → to curl':letters?'A / D to curl':'Tap to curl')
  show('result',finished);show('replay',s.replay)
  if(finished){
    let good=r.type==='Goal'
    text('outcome',good?'Goal!':r.type)
    $('outcome').style.color=good?'var(--green)':'white'
    let tip=s.loss?s.loss.tip:good?s.scenario?s.scenario.name:s.shot.header?'Header':pass?'Volley':abs(s.shot.bend)>.35?'Curling finish':abs(r.p.x)>2.5&&r.p.y>1.5?'Top corner':types[c.type]:
      ({Blocked:c.type===0?'Aim past the wall, then curl back in':'Shoot before the block',Saved:'Try the other side or curl after shooting',Over:'Lower your aim',Wide:abs(s.shot?.bend||0)>.55?'Full curl can go wide · Try a light tap':'Bring it inside the post',Crossbar:'Aim under the bar','Off the post':'Aim a little further in'})[r.type]
    if(!good&&s.shot&&s.shot.timing.label!=='Clean strike')tip=s.shot.timing.label+' · Release in green'
    text('summary',s.loss?tip:round(s.shot.speed*3.6)+' km/h   ·   '+tip)
  }
  show('duel',skill||stage==='duel')
  if(skill||stage==='duel')duelHud()
  show('footer',!skill&&!welcome&&!s.spin?.open&&!['action','loss','duel'].includes(stage)||s.replay)
  const shoot=hint('Space',s.charge>=0?'Release in green':s.storedCharge!=null?'Hold to resume charge':start?'Hold to cross · release in green':'Hold · release in green')
  const hints=aim?(mouse?hint('Mouse','Aim at goal'):hint('← →','Initial aim')+hint('↑ ↓','Height'))+(c.type===4?hint('A D','Cut'):'')+shoot:
    start?hint('← →','Runner')+hint('↑','Header')+hint('↓','Volley')+shoot:
    stage==='serve'?(pass.duelEligible?hint('Space',(c.type===5?'Corner':'Cross')+' duel · One tap per green zone'):pass.cut?'':hint('Space','Hold to prepare your finish')):
    s.replay?hint('Space','End replay'):
    hint('Space',pr?'New setup':match.index>=4?'Continue':'Next chance')+
      (canRetry()?hint('R',pr?'Retry':'Retry · 1 left'):'')+(s.shot?hint('V','Replay'):'')
  $('hints').innerHTML=hints
  $('rightHints').innerHTML=(aim&&c.type===0?hint('T','Tutorial'):'')+((aim||start)?hint('X','Difficulty'):'')+hint('C','Camera')+hint('Esc','Menu')
  if(building){
    text('type',s.build.title)
    show('clock',s.build.mode==='choose')
    text('clockCaption','Decide')
    show('footer',s.build.mode==='choose')
    $('hints').innerHTML=hint('← ↑ →','Choose a lane')+hint('Space',mouse?'Play lane':'Tap to play')
    $('rightHints').innerHTML=hint('C','Camera')+hint('Esc','Menu')
  }
  if(s.lesson)lessonHud()
  if(mobile)phoneHud(s,{welcome,practice:pr,retry:canRetry(),lessonReturn})
  if(building)buildHud()
  styleKeys()
  gauges()
}
const choices=Array.from($('buildRoutes').children)
function chooseLane(index){
  if(s.stage!=='build'||s.build.mode!=='choose')return
  if(s.build.selected!==index)sound.play('tick')
  s.build.selected=index
  buildHud()
}
choices.forEach((el,index)=>{
  if(!mobile)el.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse'&&!menu&&!post&&!welcome){
      inputDevice('mouse')
      chooseLane(index)
    }
  })
  el.addEventListener('click',event=>{
    el.blur()
    if(menu||post||welcome||s.stage!=='build'||s.build.mode!=='choose')return
    sound.unlock()
    chooseLane(index)
    // Touch has a separate action button. A mouse click plays the card.
    if(!mobile&&event.pointerType!=='touch')press('MouseLeft')
  })
})
function buildHud(){
  const b=s.build,panel=$('buildPanel'),playing=b.mode==='move'
  if(panel.dataset.state!==b.mode)panel.dataset.state=b.mode
  if(panel.dataset.phase!==String(b.phase+1))panel.dataset.phase=b.phase+1
  if(panel.dataset.count!==String(b.count))panel.dataset.count=b.count
  text('buildCount',b.isolation?'1v1':'Phase '+(b.phase+1)+' / '+b.count)
  text('metres',round(hypot(b.attack[b.carrier].x,b.attack[b.carrier].z))+' m')
  if(playing){
    const r=b.move.route
    if(b.move.skillApproach){
      text('buildCall','1v1')
      text('buildNote','Get ready · Two taps in green')
      return
    }
    text('buildCall',b.move.skillExit?'Past the defender':b.move.intercept?'Under pressure':r.name)
    const action=b.move.intercept?'':r.finish===3?'Prepare to cross':r.finish===1?'Prepare to volley':r.finish===4?'Prepare to shoot':''
    text('buildNote',action+(b.extra?' · +'+b.extra.toFixed(1)+'s to finish':''))
    return
  }
  const left=b.total-b.age
  text('seconds',left.toFixed(1))
  $('clock').classList.toggle('urgent',left<1.5)
  $('clockFill').style.transform='scaleX('+left/b.total+')'
  const current=b.routes[b.selected]
  const skill=!current.open&&current.kind==='dribble'
  const type=skill?'Skill':current.kind==='dribble'?'Dribble':'Pass'
  text('buildHelp',skill?(mobile?'Tap Skill to beat the marker':'Take him on · Two timed taps'):
    current.open?(mobile?'Choose a lane · Tap '+type:'Choose an open lane'):'Marked · Wait or switch')
  $('buildHelp').classList.toggle('warn',!current.open&&!skill)
  $('buildHelp').classList.toggle('skill',skill)
  if(mobile){
    text('actLabel',type)
    text('actCue','Tap')
    text('stickCue','Choose')
  }
  b.routes.forEach((r,i)=>{
    const el=choices[i],selected=i===b.selected
    const trick=!r.open&&r.kind==='dribble'
    const cls=(r.open?'open':trick?'closed trick':'closed')+(selected?' selected':'')
    if(el.className!==cls)el.className=cls
    if(el.dataset.kind!==r.kind)el.dataset.kind=r.kind
    const finish=String(r.finish??'')
    if(el.dataset.finish!==finish)el.dataset.finish=finish
    if(el.getAttribute('aria-pressed')!==String(selected))el.setAttribute('aria-pressed',String(selected))
    text('move'+i,r.name)
    text('zone'+i,trick?'1v1 · Skill':r.open?(r.finish===3?'Cross':r.finish===4?'Shoot':r.finish===1?'Volley':'Open'):'Marked')
  })
}
function stepBuild(dt){
  const b=s.build,before=b.total-b.age,m=b.move
  const t=m?.t,good=b.skill?.good
  const change=advanceBuild(b,dt)
  if(m&&t<.22&&m.t>=.22)sound.play('kick',m.route.kind==='dribble'?.2:.52)
  if(change==='lost'){
    lose(b.lost,b.tip)
  }else if(change==='finish'){
    touch?.reset()
    setup(m.route.finish,m.route.finishSeed,b)
    sound.play('confirm')
  }else if(change){
    if(change==='phase'){setLevel(s,sessionLevel);sound.play('confirm')}
    if(change==='skill'){held.clear();sound.play('tick')}
    if(change==='burst')sound.play('kick',.4)
    refresh()
  }else if(b.mode==='skill'){
    if(!good&&b.skill.good)sound.play('tick')
    duelHud()
  }else if(b.mode==='choose'){
    if(before>1.5&&b.total-b.age<=1.5)sound.play('tick')
    buildHud()
  }
}
function styleKeys(){
  document.querySelectorAll('kbd[data-k]').forEach(n=>n.classList.toggle('down',held.has(n.dataset.k)))
}
function gauges(){
  if(s.stage!=='aim'&&s.stage!=='setup')return
  const cross=s.stage==='setup',charging=s.charge>=0
  const {center,radius,duration}=timing(s)
  const power=clamp((s.storedCharge??s.charge)/duration)
  const left=s.total-s.age
  const clean=power>=center-radius&&power<=center+radius
  text('clockCaption',cross?'Cross':s.c.wing?'Finish':s.c.type===4?'Break':'Shoot')
  text('seconds',left.toFixed(1))
  $('clock').classList.toggle('urgent',left<1.5)
  $('clockFill').style.transform='scaleX('+(left/s.total)+')'
  text('powerNum',round(100*power)+'%')
  text('powerLabel',charging?(clean?'Release now':power>center?'Too much':'Charging'):cross?'Cross power':'Shot power')
  $('sweet').style.left=(center-radius)*100+'%'
  $('sweet').style.width=radius*200+'%'
  $('needle').style.left=round(1000*power)/10+'%'
  $('powerBar').style.width=power*100+'%'
  if(s.lesson&&clean)coach(mobile?'Release Shoot now':s.trigger==='MouseLeft'?'Release the mouse now':'Release Space now','This practice meter waits for you. In a match it keeps moving.')
  if(mobile){
    $('action').classList.toggle('sweet',clean&&charging)
    text('actCue',charging?(clean?'Release':power>center?'High':'Hold'):s.storedCharge!=null?'Resume':'Hold')
  }
  $('meter').classList.toggle('hot',power>center+radius)
  $('meter').classList.toggle('good',clean)
  if(cross){
    let marked=!!s.pass.cut
    text('delivery',(s.receiver?'Far post':'Near post')+(s.loft?' · Header':' · Volley'))
    text('lane',s.pass.duelEligible?'Marked · Duel':marked?'Marked':'Open')
    $('lane').classList.toggle('marked',marked)
    text('metres',round(s.pass.range)+' m')
  }else if(s.c.type===4)text('metres',round(hypot(s.a.z,s.a.x))+' m')
}
function updateCurlHud(){
  const spin=s.spin
  show('flightCurl',!!spin?.open&&!s.replay)
  if(!spin?.open||s.replay)return
  const value=spin.amount*50
  $('flightCurlFill').style.left=(50+min(0,value))+'%'
  $('flightCurlFill').style.width=abs(value)+'%'
  $('flightCurlTime').style.transform='scaleX('+clamp(1-spin.age/spin.total)+')'
  $('flightCurlLeft').classList.toggle('active',held.has('ArrowLeft'))
  $('flightCurlRight').classList.toggle('active',held.has('ArrowRight'))
}
function endCurl(){
  if(!s.spin)return
  s.spin.open=false
  if(s.lesson)show('tutorial',false)
  if(mobile&&s.stage==='action')$('steering').classList.add('dormant')
  held.delete('ArrowLeft')
  held.delete('ArrowRight')
  updateCurlHud()
}
// The lesson continues after a single directional press. In the match,
// how long the player holds the key controls the amount of bend.
function lessonCurl(){
  if(s.lesson.curlStarted)return
  s.lesson.curlStarted=true
  turn(s,.20)
  show('tutorial',false)
  text('curlPrompt','Curling right')
  updateCurlHud()
}
function flightStep(dt){
  const direction=s.lesson?1:Number(held.has('ArrowRight'))-Number(held.has('ArrowLeft'))
  const result=stepCurl(s,dt,direction)
  if(!s.spin.open){
    endCurl()
    if(s.stage==='serve')refresh()
  }else updateCurlHud()
  return result
}
function strike(){
  desktop.reset()
  const power=clamp(s.charge/timing(s).duration)
  if(s.stage==='setup'){
    deliver(s,power)
    held.clear();beginCurl(s);sound.play('confirm');refresh();return
  }
  const aim=takeShot(s,power)
  s.charge=-1
  s.shot=shotPath(s.c,s.a,aim,!!s.pass?.loft)
  s.r=resolve(s.c,s.shot)
  held.clear();beginCurl(s,aim)
  animateShot(false)
  if(s.lesson?.rightDown)lessonCurl()
}
function lose(type,tip,cut=null){
  endCurl()
  s.charge=-1;held.clear();s.stage='loss'
  s.loss={type,tip,cut,time:0};s.r={type}
  s.counted=true;career.streak=0
  if(!isPractice())match.pending=0
  save()
  sound.play(cut?.actor!=null||s.build?'block':'miss')
  refresh()
}
function timeout(){
  if(s.stage==='setup')lose('Time up','Release the cross before time runs out')
  else if(s.c.wing)lose('Missed ball','Start charging as the ball arrives')
  else if(s.c.type===4)lose('Tackled','Cut with A or D and shoot earlier')
  else lose('Time up','Release your shot before the clock expires')
}
function animateShot(replay){
  s.stage='action';s.t=-s.wind;s.replay=replay;refresh()
}
function countResult(){
  if(!s.counted){
    let good=s.r.type==='Goal'
    s.counted=true
    if(!s.lesson){
      if(!isPractice())match.pending=Number(good)
      career.shots++
      career.habit=clamp(career.habit*.57+.43*Math.sign(s.shot.b.x),-1,1)
      if(good){career.goals++;career.streak++;career.best=max(career.best,career.streak);if(s.c.pass)career.assists++}
      else career.streak=0
      save()
    }
    let hit=s.r.type
    if(hit==='Off the post'||hit==='Crossbar')sound.play('post')
    if(hit==='Blocked')sound.play('block')
    if(hit==='Saved')sound.play('save')
    if(good){
      sound.play('net');sound.play('goal')
      $('home').parentElement.animate([{background:'#d1ff47'},{background:'#fff'}],{duration:1050})
    }else if(hit!=='Saved')sound.play('miss')
  }
}
function result(){
  s.stage='result';s.t=s.r.t+1.6;s.replay=false;s.celebration=0;refresh()
  if(s.lesson&&!career.tutorialDone){career.tutorialDone=true;save()}
}
function retry(){
  if(!isPractice()){
    if(s.stage!=='result'||!canRetry()){message(canRetry()?'Retry after this chance':'No retries left this match');return}
    match.retries--;delete match.pending;save()
  }
  if(s.fromBuild||s.scenario){setup();return}
  const saved=s.aim,pass=s.pass,seed=s.c.seed,finishedMove=s.shot
  setup(s.c.type,seed)
  if(finishedMove||!s.c.wing){
    s.aim={...saved,power:0};s.retry=true
  }
  if(s.c.pass&&pass){s.loft=pass.loft;s.receiver=pass.receiver;preview(s)}
  refresh()
}
function next(){
  if(isPractice()){seed=(seed+1)%6;setup();return}
  delete match.pending
  match.home=homeNow()
  match.index++
  if(survival&&match.index===5){
    career.season=match=finishMatch(match)
    career.matchReport=true
    if(seasonStatus(match).outcome==='safe')career.escapes=(career.escapes||0)+1
    post={report:true}
    sound.play('whistle')
    save();showPost();return
  }
  if(match.index===5&&match.home===match.round+1){
    setup()
    message('One penalty to win it');save();return
  }
  if(match.index>4){
    let won=match.home>match.round+1
    post={won,round:match.round,score:match.home,trophy:won&&match.round===2}
    if(post.trophy)career.cups++
    career.cup=match=newCup(won?(match.round+1)%3:match.round)
    sound.play('whistle')
    showPost();save();return
  }
  setup();save()
}
function showPost(){
  touch?.reset()
  desktop?.reset()
  show('overlay',true);show('hud',false)
  if(post.table||post.report){
    $('panel').className='campaign'
    $('panel').innerHTML=seasonPanel(match,post.report,homeNow(),hint,soundLabel())
    return
  }
  $('panel').className='post'
  let title=post.trophy?'Cup winners!':post.won?'Through to the '+rounds[post.round+1]:'Full time'
  const trophy=post.trophy?'<svg width="92" height="86" viewBox="0 0 100 92" fill="none" stroke="#fbe48a" stroke-width="5" stroke-linejoin="round"><path d="M29 19H12Q12 46 35 46M71 19H88Q88 46 65 46M50 56V75M29 80H71"/><path fill="#db9d33" d="M26 10H74Q74 59 50 59Q26 59 26 10Z"/><path stroke="none" fill="#fff8bb" d="M50 19L54 29H65L56 35L60 46L50 39L40 46L44 35L35 29H46Z"/></svg>':''
  $('panel').innerHTML=trophy+'<div class="caption">'+rounds[post.round]+'</div><h1>'+title+'</h1><div class="row"><h2>RIV</h2><em class="num">'+post.score+' – '+(post.round+1)+'</em><h2>'+opponents[post.round]+'</h2></div><p>'+(post.trophy?'You won all three matches. Cups won · '+career.cups:post.won?'Get ready for the next round.':'Try this round again. You need '+(post.round+2)+' goals to go through.')+'</p><div class="bar">'+hint('Space',post.trophy?'New cup':post.won?'Next match':'Retry match')+hint('Esc','Menu')+hint('M',soundLabel())+'</div>'
}
function closePost(){
  const {table,report}=post
  post=null;held.clear();show('overlay',false);show('hud',true)
  if(table){refresh();return}
  if(report){
    delete career.matchReport
    if(seasonStatus(match).outcome!=='live'){
      career.season=match=newSeason()
      welcome=true
    }
    save()
  }
  setup()
}
function showTable(){
  if(menu)closeMenu()
  parkCharge();held.clear()
  post={table:true}
  showPost()
}
// A result is saved at the instant the ball crosses the line. Consume it
// once on return so refreshing a replay cannot add a goal or lose points.
function loadMatch(){
  setup()
  if(survival&&(career.matchReport||seasonStatus(match).outcome!=='live')){
    post={report:true};showPost()
  }else if(match.pending!=null){
    match.home+=match.pending
    next()
  }
}
function switchCompetition(){
  dismissWelcome()
  if(s.lesson)finishLesson(false)
  if(isPractice())pick(1)
  else if(menu)closeMenu()
  parkCharge();held.clear()
  const previous=otherMatch
  otherMatch={s,post}
  survival=!survival
  career.mode=survival?'season':'cup'
  match=career[career.mode]
  post=null
  show('overlay',false);show('hud',true)
  if(previous){
    s=previous.s;post=previous.post
    s.cam=cam;setLevel(s,sessionLevel)
    if(post)showPost()
    else refresh()
  }else loadMatch()
  save()
  if(!post)message(survival?(mobile?'The Great Escape':'The Great Escape · B for table'):mobile?'Cup run':'Cup run · K for United')
}
function parkCharge(){
  touch?.reset()
  desktop?.reset()
  if(s.charge<0)return
  s.storedCharge=s.charge
  s.charge=-1
}
function openMenu(row=isPractice()?1:0){
  if(post)closePost()
  menu=true;held.clear()
  parkCharge()
  selected=row
  show('overlay',true);show('hud',false);$('panel').className=''
  paintMenu()
}
function paintMenu(){
  if(mobile){
    $('panel').className='phoneMenu'
    $('panel').innerHTML=phoneMenu({survival,practice:isPractice(),sessionLevel,types:drills,drillCodes,sound:soundLabel(),cam})
    return
  }
  const mode=survival?'Season':'Cup'
  const rows=[isPractice()?'Resume practice':'Resume',isPractice()?'Return to '+mode.toLowerCase():survival?'League table':'Cup run',...drills,'Tutorial','Difficulty',survival?'Switch to Cup':'The Great Escape']
  const stat=(q,name)=>q+' '+name+(q===1?'':'s')
  const labels=['Esc',isPractice()?'P':survival?'B':rounds[match.round],...drillKeys,'T','‹  '+sessionLevel+'  ›   ·   X','K']
  const items=rows.map((title,i)=>'<button type="button" data-row="'+i+'" class="menurow '+(i===selected?'active':'')+'"><span>'+title+'</span><span>'+labels[i]+'</span></button>')
  const body=items.slice(0,2).join('')+'<div class="practiceTitle caption">Practice</div><div class="practiceList">'+items.slice(2,levelRow).join('')+'</div>'+items.slice(levelRow).join('')
  const keys=[['WASD / Arrows','Aim or pick a runner'],['Mouse','Point at goal to aim'],['Click / Space','Hold and release in green'],['A D / ← →','Curl after release'],['R   /   N','Retry / next practice setup'],['C   /   V','Camera / replay after shot'],['T   /   F','Tutorial / fullscreen'],['M',soundLabel()+' · Press M to '+(career.muted?'unmute':'mute')]]
  let how=[
    'Point at goal or use the keys. Hold the left mouse button or Space for power. Release in green, then tap A or D for curl.',
    survival?'You need 37 points for safety. Win three points or draw for one. Press B to see the table and remaining fixtures. Each match gives you five attacks and a single retry.':'Press P to go straight back to your cup. Five attacks per round. A tie goes to a deciding penalty. You get one retry per match and unlimited practice.',
    'Aim just past the wall. Release Space in green, then press the arrow towards goal. Tap for a little bend or hold for more.',
    'The incoming ball keeps moving. Aim and release before the finish clock runs out.',
    'The keeper reads your body. Start towards one corner and switch while charging.',
    'Choose a runner. W sets a header, S a volley. A close cross can start a duel. Click or tap Space once in each green zone.',
    'Cut left or right with A and D. Aim independently with the mouse or arrows. After you shoot, A and D curl the ball.',
    'Hit a marked runner in the box to start a duel. Tap Space or Enter once in each green zone to break free, then charge your finish.',
    'Click an open lane, or use A W D and tap Space. Run down either wing to cross, or set up a volley from a teammate’s delivery.',
    'Pick the blue dribble lane. Tap once in green to sell the fake and again to go past the defender. Aim and charge your shot.',
    'Arrive late as your teammate pulls the ball back from the byline. Aim across the keeper and hit it first time.',
    'Play off the winger and break through the middle. Hold as the return ball arrives, then release in green.',
    'Run behind the last defender. Catch the dropping pass on the volley before the keeper can close you down.',
    'Learn how to aim, power and curl a free kick. Press T to leave at any time.',
    ({Normal:'Normal gives you a longer clock and a wider green band.',Pro:'Pro gives you time to aim. Release in green for a clean strike.',Elite:'Elite has the shortest clocks, tightest timing and strongest keepers.'})[sessionLevel] + ' Use ← → to switch. Each launch starts on Pro.',
    survival?'Play the original knockout tournament with Riverton. Your United season will be saved.':'Take over Manchester United for the last four league matches. Your Cup run will be saved.'
  ][selected]
  $('panel').innerHTML='<div class="row"><h1>Match menu</h1><div class="wordmark">Final&nbsp;<em>Third</em></div></div><div class="cols"><div><div class="caption">Match</div>'+body+'</div><div><div class="caption">Keyboard &amp; mouse</div>'+keys.map(k=>'<div class="keyline"><b>'+k[0]+'</b><span>'+k[1]+'</span></div>').join('')+'<p>'+how+'</p></div></div><div class="row bottom"><div class="bar">'+hint('← ↑ ↓ →','Choose')+hint('Enter',selected===levelRow?'Resume':'Play')+'</div><div>'+stat(career.goals,'goal')+' &nbsp; · &nbsp; '+stat(career.assists,'assist')+' &nbsp; · &nbsp; '+(survival?stat(career.escapes||0,'escape'):stat(career.cups,'cup'))+'</div></div>'
}
if(!mobile){
  document.addEventListener('click',event=>{
    const row=event.target.closest('[data-row]')
    if(row&&menu){
      row.blur()
      const index=Number(row.dataset.row)
      if(index===levelRow){selected=index;difficulty()}
      else pick(index)
      return
    }
    const button=event.target.closest('[data-control]')
    if(button){
      button.blur()
      const k=button.dataset.control
      press(k)
      if(arrow.includes(k))release(k)
    }
  })
}
function closeMenu(){
  menu=false;held.clear();show('overlay',false);show('hud',true);refresh()
}
function difficulty(direction=1){
  sessionLevel=levels[(levels.indexOf(sessionLevel)+direction+levels.length)%levels.length]
  const changed=setLevel(s,sessionLevel)
  if(suspendedMatch)setLevel(suspendedMatch,sessionLevel)
  sound.play('tick')
  if(menu)paintMenu()
  else {
    refresh()
    message(sessionLevel+(changed?' difficulty':' · Next chance'))
  }
}
function pick(i){
  if(i===tutorialRow){startLesson();return}
  closeMenu()
  if(i===0||i===levelRow)return
  if(i===competitionRow){switchCompetition();return}
  if(i===1){
    if(!isPractice()){if(survival)showTable();return}
    practice=-1
    if(suspendedMatch){
      s=suspendedMatch;suspendedMatch=null
      s.cam=cam;held.clear();refresh()
    }else setup()
  }else{
    if(!isPractice()){
      parkCharge()
      suspendedMatch=s
    }
    practice=i-2;seed=0;setup()
  }
  sound.play('confirm')
}
function change(k,d){
  let aim=s.aim
  if(s.stage==='setup'){
    if(d>0)return
    if(k==='ArrowRight'||k==='ArrowLeft'){
      let wing=s.c.s
      s.receiver=k==='ArrowRight'?(wing===1?0:1):(wing===1?1:0)
    }else if(k==='ArrowUp'||k==='ArrowDown')s.loft=k==='ArrowUp'
    else return
    preview(s);refresh();sound.play('tick');return
  }
  if(s.stage!=='aim'&&s.stage!=='setup')return
  if(k==='ArrowRight'||k==='ArrowLeft'){
    const limit=s.c.type===0?7:5.1
    aim.x=clamp(aim.x+(k==='ArrowRight'?1:-1)*(d?5.15*d:.115),-limit,limit)
  }
  if(k==='ArrowUp'||k==='ArrowDown')aim.y=clamp(aim.y+(k==='ArrowUp'?1:-1)*(d?2.08*d:.07),.115,3.85)
}
function inputChange(k,d){
  if((k==='KeyA'||k==='KeyD')&&s.c.type===4&&s.stage==='aim'){
    const dir=k==='KeyA'?-1:1
    s.cut=clamp(s.cut+dir*(d?3.9*d:.18),-4.2,4.2)
    s.direction=dir
    s.move=.84
    s.c.cut=s.cut
  }else {
    change(k,d)
    if(s.lesson?.step===1)lessonAim()
  }
}
// The most recent directional keys determine which keycaps to show.
// A mouse can work alongside either set without changing the bindings.
function inputDevice(device){
  const useMouse=s.charge>=0?s.trigger==='MouseLeft':
    device==='mouse'||(mouse&&device!=='keyboard')
  const useLetters=device==='letters'||(device!=='arrows'&&letters)
  if(useMouse===mouse&&useLetters===letters)return
  mouse=useMouse;letters=useLetters
  $('hud').classList.toggle('letters',letters)
  if(!menu&&!post&&!welcome)refresh()
}
function pointAt(x,y){
  if(s.stage==='build'&&s.build.mode==='choose'){
    const lane=view.laneAt(x,y)
    if(lane>=0){inputDevice('mouse');chooseLane(lane)}
    return
  }
  if(s.stage==='setup'){
    const runner=view.runnerAt(x,y)
    if(runner>=0&&runner!==s.receiver){
      inputDevice('mouse')
      change((runner===0)===(s.c.s===1)?'ArrowRight':'ArrowLeft',0)
    }
    return
  }
  if(s.stage!=='aim'||s.lesson&&s.lesson.step!==1)return
  const target=view.goalAt(x,y)
  const limit=s.c.type===0?7:5.1
  // Leave the clock and aim alone when moving to a button or the meter.
  if(!target||abs(target.x)>limit+.65||target.y<-.5||target.y>4.5)return
  inputDevice('mouse')
  s.aim.x=clamp(target.x,-limit,limit)
  s.aim.y=clamp(target.y,.115,3.85)
  s.active=true
  if(s.lesson)lessonAim()
  gauges()
}
function soundLabel(){return career.muted?'Sound off':'Sound on'}
function syncSound(){
  sound.mute(career.muted||document.hidden||portrait())
  text('soundState',soundLabel())
  $('soundSwitch').setAttribute('aria-pressed',String(!career.muted))
  $('soundSwitch').title=career.muted?'Unmute game sound (M)':'Mute game sound (M)'
}
function toggleSound(){
  career.muted=!career.muted
  syncSound()
  if(!career.muted)sound.unlock()
  save()
  if(menu)paintMenu()
  else if(post)showPost()
  else message(soundLabel())
}
$('soundSwitch').addEventListener('click',()=>{
  $('soundSwitch').blur()
  toggleSound()
})
for(const [id,action] of [['kickOff',playMatch],['tryBuild',()=>press('Digit7')],['learnKick',startLesson],['cupExit',playMatch],['lessonSkip',finishLesson]]){
  $(id).addEventListener('click',()=>{
    $(id).blur()
    sound.unlock()
    action()
  })
}
function press(k,target){
  if(!view||portrait()||held.has(k))return
  const go=strikeKey(k)
  if(go&&target instanceof HTMLButtonElement){target.click();return}
  if(k==='KeyM'){$('soundSwitch').blur();toggleSound();return}
  sound.unlock()
  if(k==='KeyF'){
    try{(document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>message('Fullscreen unavailable'))}catch{message('Use the browser fullscreen command')}
    return
  }
  // Navigation is available at every step, even while waiting for curl,
  // in fullscreen where Esc may be consumed, and on the result screen.
  if(k==='KeyK'){switchCompetition();return}
  if(post?.report){
    if(go||k==='KeyP')closePost()
    return
  }
  if(post?.table){
    if(go||['Escape','KeyP','KeyB','KeyH'].includes(k))closePost()
    return
  }
  if(k==='KeyB'&&survival&&!isPractice()){showTable();return}
  if(k==='KeyP'){playMatch();return}
  if(k==='KeyT'&&!post){
    if(s.lesson)finishLesson()
    else startLesson()
    return
  }
  if(welcome){
    dismissWelcome()
    if(go||k==='Escape')return
  }
  const drill=drillCodes.indexOf(k)
  if(drill!==-1){
    if(s.lesson)finishLesson(false)
    if(post)closePost()
    pick(drill+2);return
  }
  if(k==='Escape'||k==='KeyH'){
    if(s.lesson){
      if(k==='Escape'){finishLesson();return}
      finishLesson(false)
    }
    if(menu)closeMenu()
    else openMenu()
    return
  }
  if(s.lesson){
    if(s.stage==='result'&&go){finishLesson();return}
    if(k==='KeyR'&&s.stage==='result'){startLesson();return}
    if(s.lesson.step===1&&!arrow.includes(k)){
      if(go){s.lesson.charging=k;message('Aim at the gold target first')}
      return
    }
    if(s.lesson.step===2&&!go){
      if(k==='ArrowRight')s.lesson.rightDown=true
      return
    }
    if(s.lesson.step===3){
      if(s.spin?.open&&k==='ArrowRight'){held.set(k,0);lessonCurl()}
      else if(s.spin?.open&&!s.lesson.curlStarted)message('Press → to curl or P to return')
      return
    }
  }
  if(post){if(go)closePost();return}
  if(menu){
    if(mobile&&k==='KeyC'){cam=1-cam;s.cam=cam;paintMenu();return}
    if(k==='KeyX'||selected===levelRow&&['ArrowRight','ArrowLeft'].includes(k)){selected=levelRow;difficulty(k==='ArrowLeft'?-1:1);return}
    if(arrow.includes(k)){
      const delta=k==='ArrowUp'||k==='ArrowLeft'?-1:1
      if(selected>=2&&selected<levelRow&&(k==='ArrowUp'||k==='ArrowDown')){
        selected=clamp(selected+delta*2,1,levelRow)
      }else selected=(selected+delta+competitionRow+1)%(competitionRow+1)
      paintMenu()
      $('panel').querySelector('.menurow.active').scrollIntoView({block:'nearest'})
      sound.play('tick')
    }
    if(go)pick(selected)
    return
  }
  const duel=activeDuel(s)
  if(duel){
    if(go&&duel.status==='playing'){
      tapDuel(duel)
      sound.play(duel.status==='lost'?'tick':'confirm')
      duelHud()
    }
    return
  }
  if(s.stage==='build'&&(go||arrow.includes(k))){
    if(s.build.mode==='choose'){
      if(go){playRoute(s.build);held.clear();refresh()}
      else chooseLane(k==='ArrowLeft'?0:k==='ArrowRight'?2:1)
    }
    return
  }
  if(k==='KeyX'){difficulty();return}
  if(k==='KeyC'){cam=1-cam;s.cam=cam;message(cam?'Broadcast camera':'Pitch camera');return}
  if(k==='KeyR'){retry();return}
  if(k==='KeyN'&&isPractice()){next();return}
  if(k==='KeyV'&&s.stage==='result'&&s.shot){animateShot(true);return}
  if(s.replay&&go){result();return}
  if(s.stage==='result'){if(go)next();return}
  if(s.spin?.open&&!s.replay&&(k==='ArrowLeft'||k==='ArrowRight')){
    held.set(k,0)
    turn(s,k==='ArrowLeft'?-.20:.20)
    updateCurlHud()
    return
  }
  if(s.stage==='serve'&&!s.pass.cut){
    if(go||arrow.includes(k))held.set(k,0)
    styleKeys()
    return
  }
  if(s.stage!=='aim'&&s.stage!=='setup')return
  if(!go&&!arrow.includes(k)&&!['KeyA','KeyD'].includes(k))return
  if((k==='KeyA'||k==='KeyD')&&s.c.type!==4)return
  s.active=true
  held.set(k,0)
  if(go){
    if(s.charge<0){s.charge=s.storedCharge??0;delete s.storedCharge;s.trigger=k;refresh()}
  }else {inputChange(k,0);gauges()}
  styleKeys()
}
function release(k){
  if(!s)return
  if(s.lesson){
    if(k===s.lesson.charging)s.lesson.charging=null
    if(k==='ArrowRight')s.lesson.rightDown=false
  }
  held.delete(k);styleKeys()
  if(s.spin?.open)updateCurlHud()
  if(k===s.trigger&&s.charge>=0&&!menu&&!post&&(s.stage==='aim'||s.stage==='setup')){
    if(s.lesson){
      const {center,radius,duration}=timing(s)
      if(s.charge<(center-radius)*duration){
        s.charge=-1;refresh()
        coach('A little early',mobile?'Hold Shoot a bit longer and release in green.':'Hold a bit longer. Let go when the meter turns green.')
        return
      }
      // Keep the demonstration repeatable for any clean release.
      s.charge=center*duration
      s.lesson.step=3
    }
    strike()
  }
}
function step(dt){
  if(s.stage==='result'){s.celebration+=dt;return}
  if(s.stage==='build'){stepBuild(dt);return}
  s.move=max(0,s.move-dt*5.3)
  if(s.stage==='aim'||s.stage==='setup'){
    for(let [k,time] of held){
      held.set(k,time+dt)
      if(time>.1)inputChange(k,dt*(touch?.rate(k)??1))
    }
    const before=s.total-s.age
    if(!s.lesson)advancePlay(s,dt)
    if(s.c.wing&&s.stage==='aim')s.pt=s.pass.duration-.17+.138*s.c.pressure
    if(s.charge>=0){
      const meter=timing(s),opening=(meter.center-meter.radius)*meter.duration
      if(s.charge<opening&&s.charge+dt>=opening)sound.play('tick')
      s.charge+=dt
      if(s.lesson)s.charge=min(s.charge,meter.center*meter.duration)
    }
    if(before>1.5&&s.total-s.age<=1.5)sound.play('tick')
    if(s.age>=s.total){timeout();return}
    if(s.charge>timing(s).duration+.06){strike();return}
    if(s.active)gauges()
  }else if(s.stage==='duel'){
    const green=s.duel.good
    advanceDuel(s,dt)
    if(s.duel){
      if(s.duel.good&&!green)sound.play('tick')
      duelHud()
    }else refresh()
  }else if(s.stage==='serve'){
    const last=s.pt
    s.pt=s.spin?.open?flightStep(dt):s.pt+dt*(s.pt>0?.95:1)
    if(last<0&&s.pt>=0)sound.play('kick',s.pass.power)
    if(last<s.pass.returnTime&&s.pt>=s.pass.returnTime)sound.play('kick',.46)
    if(s.pass.duelEligible&&!s.spin?.open&&s.pt>=s.pass.duration*.56){
      held.clear();startDuel(s);refresh();return
    }
    if(s.pass.cut){
      let hit=s.pass.cut
      if(s.pt>=s.pass.duration*hit.u){
        s.pt=s.pass.duration*hit.u
        lose(hit.type,s.pass.duelLost?'Tap once in each green zone to break free':hit.type==='Too much curl'?'Use less curl on the delivery':hit.actor==null?'Release the cross in green':hit.actor===-1?'Bend it away from the keeper':'Switch runner or change the delivery',hit)
      }
    }else if(s.pt>=s.pass.duration-.17){
      if(s.spin?.open)endCurl()
      receivePass(s)
      setLevel(s,sessionLevel)
      for(let key of held.keys()){
        if(strikeKey(key)){
          if(s.charge<0){s.charge=0;s.trigger=key}
        }
        else inputChange(key,0)
      }
      refresh()
    }
  }else if(s.stage==='loss'){
    s.loss.time+=dt
    if(s.loss.time>1.16){s.stage='result';s.celebration=0;refresh()}
  }else if(s.stage==='action'){
    if(s.lesson&&!s.lesson.curlStarted)return
    let last=s.t
    const slow=s.replay?.5:s.t>s.r.t-.105&&s.t<s.r.t+.22?.63:1
    s.t=s.spin?.open&&!s.replay?flightStep(dt):s.t+dt*slow
    if(last<0&&s.t>=0)sound.play('kick',s.shot.header?.49:clamp(s.shot.power+.16))
    if(s.t>=s.r.t&&!s.counted){endCurl();countResult();refresh()}
    if(s.t>=s.r.t+1.08)result()
  }
}
function frame(now){
  const elapsed=now-prior
  // Limit idle redraws on high-refresh-rate displays without slowing gameplay.
  const idle=!held.size&&(!s.active&&['aim','setup'].includes(s.stage)||s.stage==='result')
  if(elapsed>=(idle?22:0)&&!document.hidden&&!menu&&!post&&!portrait()){
    const dt=clamp(elapsed*.001,0,.074);prior=now
    if(!welcome)step(dt)
    touch?.sync()
    view.draw(s,dt)
  }else if(menu||post||portrait())prior=now
  requestAnimationFrame(frame)
}
desktop=bindDesktop({mobile,allowed,press,release,cancel:interrupt,point:pointAt,input:inputDevice,
  state:()=>({
    ready:!!view,
    playing:!!view&&!welcome&&!menu&&!post&&!portrait(),
    cut:!menu&&!post&&!welcome&&s?.stage==='aim'&&s.c.type===4
  })
})
function interrupt(){
  touch?.reset()
  desktop?.reset()
  held.clear()
  if(!s)return
  if(s.lesson){
    s.lesson.charging=null;s.lesson.rightDown=false
    if(s.charge>=0){s.charge=-1;refresh()}
    styleKeys();return
  }
  if(!menu&&!post&&(s.stage==='build'||s.spin?.open||s.stage==='serve'||s.stage==='duel'||s.active&&['aim','setup'].includes(s.stage)))openMenu()
  parkCharge()
  styleKeys()
}
window.addEventListener('blur',interrupt)
document.addEventListener('visibilitychange',()=>{
  if(mobile&&document.hidden)interrupt()
  syncSound()
  prior=performance.now()
})
if(mobile){
  // Some mobile browsers only grant media activation at the end of a tap.
  window.addEventListener('pointerup',()=>sound.unlock(),{once:true})
  touch=bindTouch({press,release,cancel:interrupt,state:()=>({
    stage:s?.stage,choosing:s?.build?.mode==='choose',type:s?.c.type,spin:!!s?.spin?.open&&!s.replay,
    lesson:s?.lesson?.step||0,duel:activeDuel(s)?.status==='playing',
    blocked:!s||welcome||menu||!!post||portrait()
  })})
  installPhone(press,upright=>{
    if(upright)interrupt()
    syncSound()
    prior=performance.now()
  })
  document.addEventListener('fullscreenchange',()=>{if(menu)paintMenu()})
}
window.addEventListener('pagehide',e=>{if(!e.persisted)sound.destroy()})
function boot(){
  view=createView(mobile);syncSound();loadMatch()
  if(survival&&!career.seasonIntroduced&&!post){
    // Even returning Cup players get the story once. A reload always
    // bypasses onboarding, including when the browser blocks storage.
    welcome=!match.index&&!match.round&&performance.getEntriesByType('navigation')[0]?.type!=='reload'
    career.seasonIntroduced=true
    career.tutorialOffered=true
    save()
    refresh()
  }
  view.draw(s,0)
  show('loading',false)
  prior=performance.now();requestAnimationFrame(frame)
}
requestAnimationFrame(()=>requestAnimationFrame(boot))
