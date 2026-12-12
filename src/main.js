import './style.css'
import {horses,course,limit,newRound,approach,step,takeoffOnFrame,faults,timeFaults,standings,clamp} from './course.js'
import {unlock,isMuted,mute,play,footfalls} from './sound.js'
import {createStable,money,prize} from './stable.js'

const el=id=>document.getElementById(id)
const show=(id,on)=>{el(id).hidden=!on}
const write=(node,value)=>{if(node.textContent!==String(value)) node.textContent=value}
const screens=['home','stable','ride','results','paused']
const keys=new Set()
const approachFrames=[]
const stick={x:0,y:0}
const career=createStable()
let view,round,screen='home',index=career.mount,clock=0,prev=0,count=0,snap=true
let stickID=null,gestureX=0,lastCall=0,feedbackTime=0,reveal=true,frames=0,elapsed=0
const modulePromise=import('./scene.js')
const marker=el('marker'),timer=el('timer'),cue=el('cue'),jumpBtn=el('jump')
const stickEl=el('steer'),knob=el('knob'),button=el('choose')
const countLabel=el('count').querySelector('b')
const manual=el('manual')
const isTouch=matchMedia('(pointer:coarse)').matches
const stats={speed:'Speed',power:'Jump',agility:'Agility'}
el('stats').innerHTML=Object.entries(stats).map(([k,label])=>
  '<div class="stat">'+label+'<div class="bar"><i id="bar-'+k+'"></i></div><span id="num-'+k+'"></span></div>'
).join('')
function mode(next) {
  screen=next
  approachFrames.length=0
  document.body.dataset.screen=screen
  screens.forEach(id=>show(id,id===next||id==='ride'&&next==='paused'))
  el('ride').inert=next==='paused'
  release()
  prev=0
  snap=true
}
function onResize(){
  view?.resize()
  snap=true
  if(screen==='stable') view?.draw(clock,0)
  if(screen==='ride'||screen==='paused'||screen==='results'){
    const marker=view.draw(clock,0,round,true)
    if(screen==='ride') updateHUD(marker)
  }
}
window.addEventListener('resize',onResize)
document.addEventListener('contextmenu',e=>e.preventDefault())
document.addEventListener('pointerdown',unlock,{once:true})

function toggleIcon(id,icon,label){
  el(id).querySelector('use').setAttribute('href','#'+icon)
  el(id).setAttribute('aria-label',label)
}
function soundIcon(){
  toggleIcon('sound',isMuted()?'mute':'loud',isMuted()?'Enable sound':'Mute sound')
}
soundIcon()
el('sound').onclick=()=>{unlock();mute();play('tap');soundIcon()}
if(document.fullscreenEnabled){
  show('full',true)
  el('full').onclick=async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{show('full',false)}
  }
  document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement
    toggleIcon('full',full?'contract':'expand',full?'Exit full screen':'Full screen')
    onResize()
  })
}
document.querySelectorAll('.help').forEach(b=>b.onclick=()=>{play('tap');manual.showModal()})
el('gotIt').onclick=el('dismiss').onclick=()=>{manual.close();play('tap')}

function updatePurchase(horse,unlocked=false){
  const owned=career.owns(horse)
  write(el('balance'),money(career.balance))
  show('start',owned)
  show('buy',!owned)
  show('entry',owned&&!unlocked)
  show('purchase',!owned||unlocked)
  if(!owned){
    const short=horse.price-career.balance
    el('buy').disabled=short>0
    write(el('buy').querySelector('span'),'Unlock for '+money(horse.price))
    write(el('purchase'),short>0?money(short)+' more needed · '+money(prize)+' per win':'You have '+money(career.balance)+' in prize money')
  }else if(unlocked) {
    write(el('purchase'),horse.name+' is yours'+(career.persistent?'!':' for this session'))
  }
  el('dots').innerHTML=horses.map((h,j)=>
    '<i class="'+(j===index?'active ':'')+(career.owns(h)?'':'locked')+'"></i>'
  ).join('')
}
function select(i) {
  index=(i+horses.length)%horses.length
  const data=horses[index]
  view.select(data)
  write(el('name'),data.name)
  write(el('breed'),data.breed+' · '+(data.coatLabel||data.coat[0].toUpperCase()+data.coat.slice(1)))
  for(const k of Object.keys(stats)) {
    el('bar-'+k).style.transform='scaleX('+data[k]/100+')'
    write(el('num-'+k),data[k])
  }
  updatePurchase(data)
  view.draw(clock,0)
  play('tap')
}
function stable(){
  mode('stable')
  el('inspect').setAttribute('aria-pressed','false')
  view.closeUp(false,true)
  select(index)
}
function prizeHorse(){
  const next=horses.findIndex(h=>!career.owns(h))
  index=next<0?horses.findIndex(h=>h.price):next
  stable()
}
el('wallet').onclick=el('shop').onclick=prizeHorse
el('buy').onclick=()=>{
  const horse=horses[index]
  const unlocked=career.buy(horse)
  updatePurchase(horse,unlocked)
  if(unlocked) play('clear')
}
button.onclick=async()=>{
  unlock()
  button.disabled=true
  write(button.querySelector('span'),'Loading arena')
  try {
    const {createView}=await modulePromise
    view??=createView(el('arena'))
    stable()
  }catch(e) {
    console.error(e)
    show('error',true)
  }finally{
    button.disabled=false
    write(button.querySelector('span'),'Choose horse')
  }
}
el('arena').addEventListener('webglcontextlost',()=>{pause();show('error',true)})
el('back').onclick=()=>{play('tap');mode('home')}
el('prevHorse').onclick=()=>select(index-1)
el('nextHorse').onclick=()=>select(index+1)
el('inspect').onclick=()=>{
  const close=el('inspect').getAttribute('aria-pressed')!=='true'
  el('inspect').setAttribute('aria-pressed',String(close))
  view.closeUp(close,matchMedia('(prefers-reduced-motion: reduce)').matches)
  play('tap')
}
el('horseArea').onpointerdown=e=>{gestureX=e.clientX}
el('horseArea').onpointerup=e=>{
  if(e.target.closest('button')) return
  const dx=e.clientX-gestureX
  if(Math.abs(dx)>45) select(index-Math.sign(dx))
  else if(Math.abs(dx)<12) el('inspect').click()
}
document.querySelectorAll('.change').forEach(b=>b.onclick=stable)

function begin(){
  if(!career.choose(horses[index])) return
  unlock()
  mode('ride')
  round=newRound(horses[index])
  view.select(round.horse,true,career.saddle)
  cameraLabel()
  count=3
  lastCall=0
  feedbackTime=0
  el('count').querySelector('span').textContent=isTouch?'↑ Faster   ↓ Slower   ·   Jump on green':'Arrow keys to ride · Space to jump on green'
  show('prompt',false)
  show('count',true)
  reveal=true
  frames=elapsed=0
  updateHUD(view.draw(clock,0,round,true))
  countdown(0)
}
el('start').onclick=el('again').onclick=el('restart').onclick=begin
function cameraLabel(){
  const label=career.saddle?'Switch to chase camera':'Switch to rider view'
  el('cameraMode').setAttribute('aria-label',label)
  el('cameraMode').title=label
}
function changeCamera(){
  if(screen!=='ride') return
  career.setCamera(!career.saddle)
  view.setSaddle(career.saddle,round.horse)
  snap=true
  cameraLabel()
  play('tap')
}
el('cameraMode').onclick=changeCamera
function pause(){
  if(screen==='ride'&&!round.done) mode('paused')
}
el('pauseRide').onclick=pause
el('resume').onclick=()=>{mode('ride');play('tap')}
window.addEventListener('blur',pause)
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()})
function countdown(dt) {
  count=Math.max(0,count-dt)
  const n=Math.ceil(count)
  if(n!==lastCall){
    lastCall=n
    write(countLabel,n||'Go!')
    play(n?'tick':'go')
    if(!n) el('count').querySelector('span').hidden=true
    else el('count').querySelector('span').hidden=false
  }
}

function jump(e) {
  if(screen!=='ride'||count>0) return
  const stamp=e.timeStamp
  let frame
  for(let i=approachFrames.length-1;i>=0;i--) {
    if(approachFrames[i].stamp<=stamp) {frame=approachFrames[i].state;break}
  }
  if(takeoffOnFrame(round,frame)){
    approachFrames.length=0
    play('jump')
  }
}
jumpBtn.onpointerdown=e=>{e.preventDefault();jump(e)}
jumpBtn.onclick=e=>{if(e.detail===0) jump(e)}
function release(){
  keys.clear()
  stickID=null
  stick.x=stick.y=0
  knob.style.transform=''
}
function move(e){
  if(stickID!==e.pointerId) return
  const b=stickEl.getBoundingClientRect()
  const radius=b.width*.345
  const dx=(e.clientX-b.left-b.width/2)/radius,dy=(e.clientY-b.top-b.height/2)/radius
  const scale=Math.max(1,Math.hypot(dx,dy))
  knob.style.transform='translate('+dx*radius/scale+'px,'+dy*radius/scale+'px)'
  const axis=(a,dead)=>Math.sign(a)*clamp((Math.abs(a)-dead)/(1-dead),0,1)
  stick.x=axis(dx/scale,.13)
  stick.y=-axis(dy/scale,.115)
}
stickEl.onpointerdown=e=>{
  e.preventDefault()
  stickID=e.pointerId
  stickEl.setPointerCapture(stickID)
  move(e)
}
stickEl.onpointermove=move
stickEl.onlostpointercapture=stickEl.onpointercancel=stickEl.onpointerup=e=>{
  if(e.pointerId===stickID) release()
}
const controls=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyA','KeyD','KeyW','KeyS','Space']
document.addEventListener('keydown',e=>{
  if(manual.open) return
  if(e.code==='KeyC'&&!e.repeat) changeCamera()
  if(e.code==='Escape'&&!e.repeat){
    if(screen==='paused') el('resume').click()
    else if(screen==='stable') el('back').click()
    else pause()
    return
  }
  if(screen==='stable'&&!e.repeat) {
    if(e.code==='ArrowLeft') select(index-1)
    if(e.code==='ArrowRight') select(index+1)
  }
  if(screen!=='ride'||!controls.includes(e.code)) return
  e.preventDefault()
  if(e.code==='Space'&&!e.repeat) jump(e)
  keys.add(e.code)
})
document.addEventListener('keyup',e=>keys.delete(e.code))
const down=(a,b)=>Number(keys.has(a)||keys.has(b))
function inputs(){
  return {x:stick.x||down('ArrowRight','KeyD')-down('ArrowLeft','KeyA'),
    y:stick.y||down('ArrowUp','KeyW')-down('ArrowDown','KeyS')}
}
function notify(text,bad=false) {
  const msg=el('feedback')
  write(msg,text)
  msg.className=bad?'fault':''
  show('prompt',true)
  void msg.offsetWidth
  msg.classList.add('pop')
  feedbackTime=clock+(bad?1.5:1.05)
}

function event(type,reason,num,side){
  play(type)
  if(type==='land') return
  if(type==='clear') notify(side>=.28?'Clear · '+Math.round(side*180/Math.PI)+'°':'Clear!')
  if(type==='miss'||type==='rail') {
    if(type==='rail') view.knock(num,round.speed,side)
    notify(reason+'  +4',true)
  }
  if(type==='reset') snap=true
}

function updateHUD(pos){
  const r=round
  write(el('number'),Math.min(12,r.next+1))
  write(timer,r.time.toFixed(1))
  timer.classList.toggle('bad',r.time>limit)
  write(el('penalty'),faults(r))
  el('penalty').classList.toggle('bad',faults(r)>0)
  write(el('speed'),Math.round(r.speed*3.6))
  const pace=inputs().y
  stickEl.classList.toggle('forward',pace>0)
  stickEl.classList.toggle('back',pace<0)
  show('prompt',feedbackTime>clock)
  show('count',count>0||r.time<.62)
  const f=course[r.next]
  const a=approach(r)
  const active=!!a&&count===0&&!r.recover
  const ready=active&&a.ready&&!r.flight
  jumpBtn.classList.toggle('ready',!!ready)
  jumpBtn.classList.toggle('air',!!r.flight)
  show('marker',active&&(!r.flight||a.distance>9)&&r.time-r.scoredAt>.63)
  if(!a) {show('cue',false);return}
  marker.style.transform='translate3d('+pos.x+'px,'+pos.y+'px,0) translate(-50%,-100%)'
  marker.classList.toggle('edge',!!pos.edge)
  marker.classList.toggle('reverse',pos.edge<0)
  write(marker.querySelector('b'),r.next+1)
  const dist=a.aligned&&a.distance>0?a.distance/a.cosine:Math.hypot(f.x-r.x,f.z-r.z)
  write(marker.querySelector('span'),dist.toFixed(dist<10?1:0)+' m')
  const visible=active&&!r.flight&&dist<=15
  cue.hidden=!visible
  if(visible){
    const call=el('callout')
    const warning=a.steep?'Too steep':!a.aligned?'Line up':a.pace||(a.distance<a.late?'Too late':'')
    write(call,ready?'Jump now':warning||'Jump at '+(a.ideal/a.cosine).toFixed(1)+' m')
    call.className=ready?'good':warning?'bad':''
    const band=cue.querySelector('i')
    band.hidden=!a.aligned||!!a.pace
    if(!band.hidden){
      band.style.left=(1-a.early/(15*a.cosine))*100+'%'
      band.style.width=(a.early-a.late)/(15*a.cosine)*100+'%'
    }
    cue.querySelector('em').style.left=clamp(1-dist/15,0,1)*100+'%'
    // Pointer and keyboard timestamps use this same monotonic clock.
    const stamp=performance.now()
    while(approachFrames.length && stamp-approachFrames[0].stamp>400) approachFrames.shift()
    approachFrames.push({stamp,state:{...r}})
  }
}
function result(){
  const board=standings(round)
  const place=board.findIndex(entry=>entry.you)+1
  const won=career.award(round,place)
  const offer=horses.some(h=>!career.owns(h)&&h.price<=career.balance)
  const balance='Balance '+money(career.balance)
  write(el('reward').querySelector('span'),(won?'+'+money(won)+' won':'First prize '+money(prize))+' · '+balance+(career.persistent?'':' (session only)'))
  show('shop',offer)
  document.querySelector('#results .change').hidden=offer
  const rank=place+({1:'st',2:'nd',3:'rd'}[place]||'th')
  write(el('resultTitle'),place===1?'Grand Prix winner':!faults(round)?'Clear round!':'Round complete')
  write(el('resultLine'),rank+' of '+board.length+'  ·  '+round.time.toFixed(2)+'s  ·  '+faults(round)+' faults')
  write(el('detail'),round.rails+' rails down  ·  '+round.runouts+' missed  ·  '+timeFaults(round.time)+' time faults')
  el('rankings').innerHTML=board.map((entry,i)=>
    '<tr class="'+(entry.you?'you':'')+'"><td>'+(i+1)+'</td><td>'+entry.rider+'</td><td>'+entry.horse+'</td><td>'+entry.faults+'</td><td>'+entry.time.toFixed(2)+'</td></tr>'
  ).join('')
  mode('results')
  const table=document.querySelector('.tableWrap')
  table.scrollTop=0
  const row=table.querySelector('.you')
  if(row.offsetTop+row.offsetHeight>table.clientHeight) row.scrollIntoView({block:'center'})
}

function frame(now) {
  requestAnimationFrame(frame)
  if(screen!=='stable'&&screen!=='ride') return
  const dt=prev?clamp((now-prev)/1000,0,.12):0
  prev=now
  clock+=dt
  if(screen==='stable'){
    view.draw(clock,dt)
    return
  }
  if(count>0) countdown(dt)
  else {
    const input=inputs(),old=round.phase,wasAirborne=round.air>0
    let left=dt
    while(left>0) {
      const slice=Math.min(left,1/120)
      step(round,slice,input,event)
      left-=slice
    }
    if(!wasAirborne&&!round.air&&round.speed>1.5) footfalls(old,round.phase)
  }
  const pos=view.draw(clock,dt,round,snap)
  snap=false
  updateHUD(pos)
  if(round.done) {result();return}
  if(reveal&&dt>0) {
    frames++
    elapsed+=dt
    if(elapsed>2.35){
      if(frames/elapsed<33) view.quality(.74)
      reveal=false
    }
  }
}
requestAnimationFrame(frame)
