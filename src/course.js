// World distances in metres. Heading is clockwise from north (-Z).
const { sin, cos, atan2, hypot, PI, abs, min, max } = Math
export const clamp = (x,lo,hi) => min(hi,max(lo,x))
export const angle = a => atan2(sin(a),cos(a))

export const horses = [
  {name:'Apollo', breed:'Dutch Warmblood', coat:'bay', color:'#145953', speed:78, power:91, agility:84},
  {name:'Luna', breed:'Holsteiner', coat:'grey', color:'#285496', speed:71, power:99, agility:78},
  {name:'Ember', breed:'Selle Français', coat:'chestnut', color:'#144751', speed:98, power:78, agility:72},
  {name:'Onyx', breed:'Hanoverian', coat:'black', color:'#811f39', speed:85, power:73, agility:98},
  {name:'Solstice', breed:'Irish Sport Horse', coat:'palomino', color:'#30265c', speed:90, power:86, agility:76},
  {name:'Domino', breed:'Pinto Warmblood', coat:'pinto', color:'#813052', speed:74, power:85, agility:94},
  {name:'Saffron', breed:'Irish Sport Horse', coat:'buckskin', color:'#0b4e49', speed:89, power:96, agility:96, price:1000},
  {name:'Sterling', breed:'Belgian Warmblood', coat:'roan', coatLabel:'Blue roan', color:'#263973', speed:96, power:100, agility:93, price:2000},
  {name:'Regent', breed:'Oldenburg', coat:'seal', coatLabel:'Seal brown', color:'#761932', speed:100, power:100, agility:100, price:3000}
]
export const limit = 72
export const start = {x:-31,z:51,dir:0}

function post(x,z,degrees,height,spread=0) {
  const dir=degrees*PI/180
  return {x,z,dir,height,spread,dx:sin(dir),dz:-cos(dir)}
}

// Cubic arcs meet each fence head on. The turn to 11 is a rollback.
export const course = [
  post(-31,24,0,1.5), post(-31,-11,0,1.5,1.35),
  post(-20,-42,50,1.55), post(12,-47,105,1.5,1.6),
  post(31,-21,180,1.55), post(31,13,180,1.55,1.65),
  post(21,43,230,1.6), post(-9,44,310,1.5,1.65),
  post(-11,14,0,1.55), post(-11,-17,0,1.55,1.5),
  post(10,-17,180,1.6), post(10,13,180,1.6,1.75)
].map((p,i)=>({...p,number:i+1}))

export const lines=course.map((b,i)=>{
  const a=course[i-1]||start
  const handle=i===10 ? 25 : hypot(b.x-a.x,b.z-a.z)*.415
  const points=[]
  let length=0
  for(let j=0;j<=100;j++){
    const t=j/100,s=1-t
    const p=3*s*s*t*handle, q=3*s*t*t*handle, r=t*t*(3-2*t)
    const x=a.x*(1-r)+b.x*r+p*sin(a.dir)-q*b.dx
    const z=a.z*(1-r)+b.z*r-p*cos(a.dir)-q*b.dz
    const last=points[j-1]
    if(last){
      length+=hypot(x-last.x,z-last.z)
      last.dir=atan2(x-last.x,last.z-z)
    }
    points.push({x,z,dir:b.dir,d:length})
  }
  return {points,length}
})
export function atDistance(line,d) {
  let i=0
  while(i<100 && line.points[i].d<d) i++
  return line.points[i]
}
export function guidance(r) {
  const line=lines[Math.min(r.next,course.length-1)]
  let nearest=line.points[0],sq=Infinity
  for(const pt of line.points) {
    const n=(pt.x-r.x)**2+(pt.z-r.z)**2
    if(n<sq){sq=n;nearest=pt}
  }
  const aim=atDistance(line,nearest.d+clamp(r.speed*.93,4.6,7.1))
  return {nearest,aim,away:Math.sqrt(sq),heading:atan2(aim.x-r.x,r.z-aim.z)}
}

export function approach(r, f=course[r.next]) {
  if(!f) return null
  const x=f.x-r.x, z=f.z-r.z
  const distance=x*f.dx+z*f.dz
  const side=x*f.dz-z*f.dx
  const heading=angle(r.dir-f.dir)
  const cosine=cos(heading), slope=Math.tan(heading)
  // Project the chosen line through BOTH rails. At an angle, the horse
  // needs more of the opening and traverses it sideways across the spread.
  const offset=side+distance*slope
  const skew=abs(slope)*f.spread*.5
  const steep=abs(heading)>.74-.07*f.spread
  const cut=clamp((abs(heading)-.08)/.66,0,1)
  const room=2.10-.40/max(.25,cosine)-skew-.48*cut
  const aligned=!steep&&abs(offset)<=room

  // Distances are measured normal to the rail, including on a diagonal.
  // A longer stride moves the whole window back. Rushing, cutting the
  // corner or aiming near a wing progressively reduces the timing margin.
  const speed=r.speed, power=(r.horse.power-70)/30
  const forward=speed*cosine
  const pace=speed>11.05-1.35*cut**2-.20*f.spread ? 'Too fast'
    : forward<4.55-power*.28+f.spread*.51 ? 'Too slow' : ''
  const stride=clamp(.61*speed+.15*(speed-7.3),2.75,7.2)
  const fold=.89+f.spread*.5+max(0,forward)*.20
  const ideal=max(fold+.28,stride*cosine+f.spread*.14)
  const margin=1.38+.54*power-.11*f.spread-(f.height-1.50)
  const rhythm=clamp(1-(speed<7.3?.23:.08)*abs(speed-7.3),.45,1)
  const precision=(1-.57*cut)*(1-.25*cut*clamp(abs(offset)/max(room,.1),0,1))
  const tolerance=margin*rhythm*precision
  const early=ideal+tolerance, late=max(ideal-tolerance,fold)
  const ready=aligned && !pace && distance<=early && distance>=late
  return {distance,side,heading,cosine,offset,skew,steep,aligned,forward,ideal,early,late,pace,ready}
}

export function newRound(horse) {
  return {horse,...start,speed:0,turn:0,time:0,phase:0,next:0,rails:0,runouts:0,
    flight:null,air:0,altitude:0,done:false,recover:0,finish:0,lastJump:-2,touchdown:-2,scoredAt:0}
}
export const timeFaults = time => max(0,Math.ceil(time-limit))
export const faults = r => (r.rails+r.runouts)*4+timeFaults(r.time)

export function takeoff(r) {
  if(r.flight||r.done||r.finish||r.recover||r.time-r.lastJump<1.18) return false
  const a=approach(r)
  let error=a.steep?'Too steep':!a.aligned?'Off centre':a.pace
  if(!error) {
    if(a.distance>a.early) error='Too early'
    else if(a.distance<a.late) error='Too late'
  }
  if(error) {
    r.flight={elapsed:0,duration:1.1,number:r.next,error,peak:.88}
  } else {
    // A cue from farther out gives the horse time to gather before pushing
    // off. Centre the bascule over the fence, just ahead of the trailing feet.
    const {height,spread}=course[r.next]
    const crossing=spread/a.forward
    const apex=(a.distance+.12)/a.forward
    const gather=max(0,apex-.58-.14*crossing)
    const descent=.51+.56*crossing
    // Folded legs contribute to clearance. A wider oxer needs a longer
    // reach, with a little extra lift for a slow or oblique approach.
    const peak=height-.46+crossing*.54+(r.horse.power-70)*.0015
    r.flight={elapsed:0,duration:apex+descent,number:r.next,error,peak,gather,apex}
  }
  r.lastJump=r.time
  return true
}

// A busy browser can deliver a tap several frames after it was made.
// Commit on the displayed stride, then advance along that line to the
// current time. Never revise a scored fence or a player-initiated jump.
export function takeoffOnFrame(r, frame) {
  const delay=frame?r.time-frame.time:0
  if(delay<=0||delay>.3||frame.next!==r.next||r.recover||r.finish||r.done||
      (r.flight&&r.flight.error!=='No jump')) return takeoff(r)
  const attempt={...frame}
  if(!takeoff(attempt)) return false
  const neutral={x:0,y:0}
  for(let left=delay;left>0;left-=1/120) step(attempt,min(left,1/120),neutral)
  if(attempt.next!==r.next||attempt.recover) return takeoff(r)
  Object.assign(r,attempt,{time:r.time})
  return true
}

// A missed approach is reridden. Shortcuts cannot skip a fence.
export function returnToLine(r,emit,reason='Off course') {
  if(r.recover||r.finish||r.done) return
  r.runouts++
  r.recover=1.1
  r.speed=0
  r.turn=0
  r.flight=null
  r.altitude=r.air=0
  emit('miss',reason)
}
function stepFlight(r,dt,emit) {
  if(!r.flight) return
  const j=r.flight
  j.elapsed+=dt
  const t=j.error ? min(1,j.elapsed/j.duration) : j.elapsed<j.apex
    ? .5*max(0,j.elapsed-j.gather)/(j.apex-j.gather)
    : .5+.5*min(1,(j.elapsed-j.apex)/(j.duration-j.apex))
  r.air=t
  const push=min(1,t/.20)
  r.altitude=4*j.peak*t*(1-t)*push*push*(3-2*push)
  if(t>=1) {
    r.flight=null
    r.air=0
    r.touchdown=r.time+r.finish
    // Resume on the leading forefoot, regardless of the last stride before takeoff.
    r.phase=Math.floor(r.phase)+.344
    emit('land')
  }
}

// Fixed small steps keep plane crossings and jump contacts stable on slow devices.
export function step(r,dt,input,emit=()=>{}) {
  if(r.done) return
  if(r.finish) {
    r.finish+=dt
    if(!r.flight) r.speed=max(0,r.speed-3*dt)
    r.x+=sin(r.dir)*r.speed*dt
    r.z-=cos(r.dir)*r.speed*dt
    r.phase+=dt*r.speed/4.1
    stepFlight(r,dt,emit)
    if(r.finish>=1.5) {r.done=true;emit('end')}
    return
  }
  r.time+=dt
  if(r.recover>0) {
    if(r.recover>.62 && r.recover-dt<=.62) {
      const f=course[r.next]
      r.x=f.x-f.dx*15
      r.z=f.z-f.dz*15
      r.dir=f.dir
      emit('reset')
    }
    r.recover=max(0,r.recover-dt)
    return
  }
  const g=guidance(r),f=course[r.next],prev=approach(r)
  const steer=input.x, pace=input.y
  const gain=(r.horse.agility-70)/30
  const speed=(r.horse.speed-70)/30
  const canter=7.05+speed*.87
  const collected=5.55+speed*.36, gallop=9.65+speed
  const target=canter + pace*(pace>0?gallop-canter:canter-collected) - abs(steer)*.72
  const velocity=target>r.speed?4.8:6.1
  if(!r.flight) r.speed+=clamp(target-r.speed,-velocity*dt,velocity*dt)
  const error=angle(g.heading-r.dir)
  const rate=1.58+gain*.48-max(0,r.speed-7)*.11
  let turn=steer*rate
  // Keep the rider's chosen line when it already passes through the fence.
  // The blue arrows suggest a route but cannot pull a diagonal jump straight.
  const linedUp=prev.distance>0 && prev.distance<16 && prev.aligned
  if(!linedUp && abs(steer)<.16 && abs(error)<.60 && g.away<5.5) {
    turn+=clamp(error*2.6,-.21,.21)
  }
  if(r.flight) r.turn*=Math.exp(-dt*18)
  else {
    r.turn+=(turn-r.turn)*(1-Math.exp(-dt*12))
    r.dir=angle(r.dir+r.turn*dt)
  }
  r.x+=sin(r.dir)*r.speed*dt
  r.z-=cos(r.dir)*r.speed*dt
  r.phase+=dt*r.speed/(3.85+.10*(r.speed-4))
  stepFlight(r,dt,emit)
  const now=approach(r)
  // Commit once the forelegs reach the front rail.
  // Without a cue the horse still tries to scramble over the lower rails.
  // The rushed effort always knocks the top pole and costs four faults.
  if(!r.flight && now.distance<=1.52+f.spread*.5 && now.distance>.47+f.spread*.5 &&
      Math.abs(now.side)<1.95 && Math.abs(now.heading)<.7 && now.distance<=now.late-.42){
    r.flight={elapsed:0,duration:.77,number:r.next,peak:.88,
      error:r.time-r.lastJump<1.6?'Too early':'No jump'}
  }
  const contact=.47+f.spread*.5
  if(prev.distance>contact && now.distance<=contact && abs(now.side)<4.0){
    const offset=now.offset
    if(abs(offset)+now.skew>1.92 || abs(now.heading)>.87) {
      returnToLine(r,emit,'Run-out')
      return
    }
    let why=''
    if(!r.flight||r.flight.number!==r.next) why=r.time-r.lastJump<1.6?'Too early':'No jump'
    else why=r.flight.error
    if(!why&&!now.aligned) why=now.steep?'Too steep':'Off centre'
    if(why){r.rails++;emit('rail',why,r.next,offset/2)}
    else emit('clear',null,r.next,abs(now.heading))
    r.next++
    r.scoredAt=r.time
    if(r.next===course.length) r.finish=.001
    return
  }
  if(abs(r.x)>43.8 || abs(r.z)>62.8) returnToLine(r,emit,'Arena boundary')
  else if(g.away>14 || (g.nearest.d>lines[r.next].length-6 && now.distance<contact-.1))
    returnToLine(r,emit,'Missed fence')
  else if(r.time-r.scoredAt>1.1) {
    for(const other of course) {
      if(other===f) continue
      const x=other.x-r.x,z=other.z-r.z
      if(abs(x*other.dx+z*other.dz)<.9+other.spread/2 && abs(x*other.dz-z*other.dx)<3.1) {
        returnToLine(r,emit,'Wrong fence')
        return
      }
    }
  }
}

const entries=[
  ['Sofia Rossi','Valentino'],['James Hart','Redford'],['Amélie Laurent','Bijou'],
  ['Felix Müller','Carlito'],['Maya Lewis','Caspian'],['Tess de Vries','Jasper'],
  ['Eva Ruiz','Santana'],['Nora Walsh','Clifford'],['Jonas Berg','Viking'],
  ['Leo Costa','Cortado'],['Lily Evans','Magnolia']
]

export function standings(r,random=Math.random) {
  const board=entries.map(([rider,horse],i)=>{
    const time=Math.round((55.5+random()*9+i*.47)*100)/100
    const dropped=i<2?0:Math.floor(random()*3+i/6)
    return {rider,horse,time,faults:4*dropped+timeFaults(time)}
  })
  board.push({rider:'You',horse:r.horse.name,you:true,time:r.time,faults:faults(r)})
  return board.sort((a,b)=>a.faults-b.faults || a.time-b.time)
}
