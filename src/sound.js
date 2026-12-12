// A small sample-free Web Audio sound set. All sounds share the mute bus.
let ctx, bus, noise, muted=false
try { muted=localStorage.getItem('cr.muted')==='1' } catch {}
export const isMuted=()=>muted
export function unlock() {
  if(!window.AudioContext) return
  if(!ctx) {
    ctx=new AudioContext()
    bus=ctx.createGain()
    bus.gain.value=muted?0:.65
    bus.connect(ctx.destination)
    noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
    const data=noise.getChannelData(0)
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
  }
  if(ctx.state==='suspended') ctx.resume().catch(()=>{})
}
export function mute(){
  muted=!muted
  if(bus) bus.gain.setTargetAtTime(muted?0:.65,ctx.currentTime,.01)
  try {localStorage.setItem('cr.muted',muted?'1':'0')} catch {}
}
function voice(freq,to,length,level,delay=0,filter=false,attack=.004) {
  if(!ctx||muted) return
  const now=ctx.currentTime+delay
  const envelope=ctx.createGain()
  envelope.gain.setValueAtTime(.0001,now)
  envelope.gain.exponentialRampToValueAtTime(level,now+attack)
  envelope.gain.exponentialRampToValueAtTime(.0001,now+length)
  envelope.connect(bus)
  const src=filter?ctx.createBufferSource():ctx.createOscillator()
  if(filter){
    src.buffer=noise
    const bp=ctx.createBiquadFilter()
    bp.type='bandpass'
    bp.frequency.setValueAtTime(freq,now)
    bp.frequency.exponentialRampToValueAtTime(to,now+length)
    bp.Q.value=1.4
    src.connect(bp).connect(envelope)
    src.start(now,Math.random()*.24)
  }else{
    src.frequency.setValueAtTime(freq,now)
    src.frequency.exponentialRampToValueAtTime(to,now+length)
    src.connect(envelope)
    src.start(now)
  }
  src.stop(now+length)
}
function hoof(strength,delay=0) {
  const base=132+Math.random()*35
  voice(base,58,.143,.28*strength,delay)
  voice(700,310,.16,.37*strength,delay,true)
  voice(2420,590,.145,.11*strength,delay+.018,true)
}
export function play(id) {
  if(!ctx||muted) return
  switch(id){
    case 'tap':voice(570,820,.11,.065);break
    case 'jump':hoof(1.2);voice(1450,350,.75,.1,.05,true,.13);break
    case 'land':hoof(1.2);hoof(.88,.078);break
    case 'rail':
      for(const [t,f] of [[0,670],[.28,510],[.49,340],[.61,460]]){
        voice(f,f*.75,.29,.13,t)
        voice(1650,900,.225,.32,t,true)
      }
      break
    case 'miss':voice(285,133,.4,.1);break
    case 'clear':voice(830,830,.32,.053);voice(1245,1245,.38,.07,.08);break
    case 'tick':voice(530,530,.25,.1);break
    case 'go':voice(795,795,.67,.1);voice(1590,1590,.77,.05);break
    case 'end':
      for(let j=0;j<42;j++) voice(1400+Math.random()*1250,500,.2,.065,Math.random()*1.6,true)
      ;[392,494,587,784].forEach((f,i)=>voice(f,f,.85,.12,i*.11))
      break
  }
}
export function footfalls(from,to){
  for(const [offset,volume] of [[0,.75],[.172,.55],[.344,.82]]){
    if(Math.floor(from-offset)!==Math.floor(to-offset)) hoof(volume)
  }
}
