import * as T from 'three'
import {createVenue} from './venue.js'
import {createHorse} from './horse.js'
import {createFence} from './fences.js'
import {course, lines, angle, clamp, atDistance, guidance} from './course.js'

const {sin,cos,PI} = Math
const up=new T.Vector3(0,1,0)
const look=new T.Vector3()
const target=new T.Vector3()

function stadium(scene) {
  // The painted horizon is raised behind the ridges of the physical landscape.
  const sky=new T.SphereGeometry(490,64,32)
  const uv=sky.attributes.uv
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,1.25-uv.getX(i),.429+(uv.getY(i)-.5)*1.18)
  }
  const panorama=new T.TextureLoader().load('./sky.jpg',()=>{dome.visible=true})
  panorama.colorSpace=T.SRGBColorSpace
  panorama.wrapS=T.RepeatWrapping
  const dome=new T.Mesh(sky,new T.MeshBasicMaterial({map:panorama,side:T.BackSide,fog:false,depthWrite:false}))
  dome.visible=false
  dome.renderOrder=-100
  scene.add(dome)
  const sun=new T.DirectionalLight(0xffedcc,2.1)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.bias=-.00022
  sun.shadow.normalBias=.018
  sun.shadow.radius=2
  const sc=sun.shadow.camera
  sc.near=20; sc.far=145
  scene.add(sun,sun.target,new T.HemisphereLight(0xfff8e9,0xa0a1b8,1.65))
  scene.fog=new T.FogExp2(0xc2dcf2,.0042)
  scene.background=new T.Color(0x90c9f3)
  const rim=new T.DirectionalLight(0xffdfaf,.75)
  rim.position.set(6,3,-9)
  scene.add(rim)
  const venue=createVenue(scene)
  const grass=makeTurf()
  scene.add(grass)
  const shade=makeShadow()
  scene.add(shade)
  return (time,camera,x,z,dir,y,stable)=>{
    const size=stable?5:19
    if(sc.top!==size) {
      sc.top=sc.right=size
      sc.bottom=sc.left=-size
      sc.updateProjectionMatrix()
    }
    const aimX=x+(stable?0:sin(dir)*9)
    const aimZ=z-(stable?0:cos(dir)*9)
    sun.target.position.set(aimX,0,aimZ)
    sun.position.set(aimX-48,65,aimZ+30)
    shade.position.set(x,.012,z)
    shade.rotation.y=-dir
    shade.material.opacity=.41/(1+y*2.5)
    dome.position.copy(camera.position)
    venue.update(time,camera)
  }
}

function makeTurf(){
  // Two scales of seeded turf detail and alternating mowing passes.
  let seed=7421
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='#90ad4b'
  ctx.fillRect(0,0,512,512)
  for(let j=0;j<1000;j++){
    ctx.fillStyle=rand()>.45?'#fff5c008':'#1a471308'
    ctx.beginPath()
    ctx.ellipse(rand()*512,rand()*512,rand()*24,rand()*12,0,0,2*PI)
    ctx.fill()
  }
  for(let j=0;j<64000;j++){
    const x=rand()*512,y=rand()*512
    ctx.strokeStyle=rand()>.55?'#f0ef9e4a':'#28472d38'
    ctx.lineWidth=.6+rand()
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand()*4-2,y-rand()*4);ctx.stroke()
  }
  const map=new T.CanvasTexture(canvas)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.repeat.set(24,34)
  map.anisotropy=4
  map.colorSpace=T.SRGBColorSpace
  const geo=new T.PlaneGeometry(93,131,152,212)
  const coords=geo.attributes.position
  const colors=[]
  for(let i=0;i<coords.count;i++){
    const x=coords.getX(i),z=coords.getY(i)
    const m=.81+Math.sign(sin(x*.49))*.037+Math.sign(cos(z*.49))*.016
              +.05*cos(x*.21+z*.17)+.023*cos(z*1.7-x*.43)+rand()*.035
    colors.push(m*.95,m,m*.95)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.rotateX(-PI/2)
  const field=new T.Mesh(geo,new T.MeshLambertMaterial({map,vertexColors:true}))
  field.receiveShadow=true
  return field
}

function makeShadow(){
  const el=document.createElement('canvas')
  el.width=el.height=128
  const c=el.getContext('2d'),grad=c.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#16240e')
  grad.addColorStop(.55,'#16240e8f')
  grad.addColorStop(1,'#16240e00')
  c.fillStyle=grad;c.fillRect(0,0,128,128)
  const geo=new T.PlaneGeometry(1.75,3.65).rotateX(-PI/2)
  return new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,map:new T.CanvasTexture(el),depthWrite:false}))
}

function makeRoute(scene) {
  // Repeating V's lie on the actual course line. Gold marks the take-off area.
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    -.84,0,.26,0,0,-.42,.84,0,.26,.84,0,.65,0,0,.04,-.84,0,.65
  ],3))
  geo.setIndex([0,1,4,4,5,0,1,2,3,3,4,1])
  const dummy=new T.Object3D()
  const trails=lines.map(line=>{
    const steps=Math.floor((line.length-4)/2.9)
    const mat=new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true,opacity:.84,depthWrite:false})
    const mesh=new T.InstancedMesh(geo,mat,steps)
    for(let i=0;i<steps;i++) {
      const d=line.length-3.6-i*2.9
      const p=atDistance(line,d)
      dummy.position.set(p.x,.042,p.z)
      dummy.rotation.y=-p.dir
      dummy.scale.setScalar(i===0?1.27:1)
      dummy.updateMatrix()
      mesh.setMatrixAt(i,dummy.matrix)
      mesh.setColorAt(i,new T.Color(i===0?0xffb51d:0xfff9e8))
    }
    mesh.renderOrder=1
    mesh.visible=false
    scene.add(mesh)
    return mesh
  })
  return (r,time)=>{
    const n=r?.next
    trails.forEach((m,i)=>{
      m.visible=i===n||i===n+1
      if(!m.visible) return
      m.material.opacity=i===n?.83+.12*sin(time*4):.31
      m.count=i===n ? clamp(Math.ceil((lines[n].length-guidance(r).nearest.d-3.6)/2.9)+1,0,m.instanceMatrix.count) : m.instanceMatrix.count
    })
  }
}

function clods(scene) {
  const m=new T.InstancedMesh(new T.TetrahedronGeometry(.037),new T.MeshLambertMaterial(),50)
  m.frustumCulled=false
  const bits=[],temp=new T.Object3D()
  let lastPhase=0
  const rand=Math.random
  for(let i=0;i<50;i++) {
    m.setColorAt(i,new T.Color([0x4d6831,0x658539,0xae9a55,0xdec780,0x573e26][i%5]))
  }
  m.count=0
  scene.add(m)
  return (r,dt)=>{
    if(!r){bits.length=0;m.count=0;lastPhase=0;return}
    if(Math.floor(r.phase*3)!==lastPhase && r.speed>2 && !r.flight) {
      lastPhase=Math.floor(r.phase*3)
      for(let i=0;i<(r.speed>7?7:4);i++){
        const x=(rand()-.5)*.56,z=.95+rand()*.23
        bits.push({x:r.x+cos(r.dir)*x-sin(r.dir)*z,y:.06,z:r.z+sin(r.dir)*x+cos(r.dir)*z,
          a:rand()*3-1.5,b:rand()*2.5,c:rand()*3-1.5,size:.4+.9*rand()})
      }
    }
    for(let i=bits.length-1;i>=0;i--){
      const b=bits[i]
      b.x+=dt*b.a;b.y+=dt*b.b;b.z+=dt*b.c;b.b-=dt*10
      if(b.y<0) bits.splice(i,1)
    }
    m.count=Math.min(50,bits.length)
    for(let i=0;i<m.count;i++){
      const b=bits[i]
      temp.position.set(b.x,b.y,b.z)
      temp.rotation.set(b.a*2,b.b*4,b.c)
      temp.scale.set(b.size,b.size*.6,b.size*1.6)
      temp.updateMatrix()
      m.setMatrixAt(i,temp.matrix)
    }
    m.instanceMatrix.needsUpdate=true
  }
}

export function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.12,570)
  const ground=stadium(scene),route=makeRoute(scene),debris=clods(scene)
  const fences=course.map(p=>{
    const fence=createFence(p)
    fence.group.position.set(p.x,0,p.z)
    fence.group.rotation.y=-p.dir
    scene.add(fence.group)
    return fence
  })
  let horse,dir=0,width,height,follow=6,scale=1,stable=true
  const marker={x:0,y:0,edge:0}
  function resize(){
    width=canvas.clientWidth
    height=canvas.clientHeight
    camera.aspect=width/height
    camera.clearViewOffset()
    const dpr=Math.min(devicePixelRatio,2,Math.sqrt(2100000/(width*height)))*scale
    renderer.setPixelRatio(dpr)
    renderer.setSize(width,height,false)
    camera.updateProjectionMatrix()
  }
  function select(data,rider=false) {
    if(horse) {scene.remove(horse.group);horse.dispose()}
    stable=!rider
    horse=createHorse(data.coat,{rider,accent:data.color})
    scene.add(horse.group)
    fences.forEach(f=>{f.group.visible=rider;f.reset()})
    dir=0;follow=6
    resize()
  }
  function portrait(time) {
    const tall=width/height<1.13
    const x=-15,z=-42
    horse.group.position.set(x,0,z)
    horse.group.rotation.y=1.88+Math.sin(time*.34)*.08
    horse.update({time,speed:0})
    camera.position.set(x,1.48,z+5.8)
    camera.lookAt(x,1.18,z)
    const fieldHeight=tall?Math.max(4.85,4.25*height/width):Math.max(3.72,7.5*height/width)
    camera.fov=2*Math.atan(fieldHeight/11.6)*180/PI
    camera.setViewOffset(width,height,tall?0:-width*.185,tall?height*.155:0,width,height)
    ground(time,camera,x,z,-horse.group.rotation.y,0,true)
  }
  function ride(r,time,dt,snap) {
    const {x,z,speed,altitude:y}=r
    horse.group.position.set(x,y,z)
    horse.group.rotation.y=-r.dir
    horse.update({time,speed,phase:r.phase,jump:r.air,airborne:!!r.flight,lean:-r.turn*.122})
    const tall=width<height
    const aim=guidance(r)
    const wanted=r.dir+clamp(angle(aim.heading-r.dir),-.6,.6)*(r.finish?0:.22)
    dir=snap?wanted:dir+angle(wanted-dir)*(1-Math.exp(-dt*9))
    const length=(tall?5.1:6.15)+.085*speed
    follow+=(length-follow)*(snap?1:1-Math.exp(-4*dt))
    const offset=r.finish?-.92*(1-Math.exp(-1.5*r.finish)):-.23*sin(PI*r.air)**2
    const rotation=dir+offset
    const bounce=Math.sin(r.phase*2*PI)*.036*(r.flight?0:speed/7)
    camera.position.set(x-sin(rotation)*follow,(tall?4.05:3.84)+y*.4+bounce,z+cos(rotation)*follow)
    camera.fov=(tall?66:49)+clamp(speed-6.5,0,4)*1.25
    camera.clearViewOffset()
    camera.updateProjectionMatrix()
    look.set(x+sin(rotation)*3.4,(tall?.96:1.1)+y*.29+bounce*.45,z-cos(rotation)*3.4)
    camera.up.copy(up)
    camera.lookAt(look)
    camera.updateMatrixWorld()
    ground(time,camera,x,z,dir,y,false)
    const f=course[r.next]
    if(f) {
      // Point at the nearest top rail, even when another fence lines up behind it.
      target.set(f.x-f.dx*f.spread*.5,f.height+.035,f.z-f.dz*f.spread*.5).project(camera)
      marker.edge=target.z>1||Math.abs(target.x)>.85 ? Math.sign(angle(Math.atan2(f.x-x,z-f.z)-dir)) : 0
      marker.x=marker.edge?(marker.edge>0?width-36:36):clamp((target.x+1)*width*.5,34,width-34)
      marker.y=marker.edge?height*.46:clamp((1-target.y)*height*.5-14+sin(time*3.3)*1.6,72,height*.61)
    }
    for(const fence of fences) {
      fence.update(dt)
      // Avoid a wing blocking the chase camera just after landing.
      const p=fence.group.position
      const behind=(x-p.x)*sin(rotation)-(z-p.z)*cos(rotation)
      fence.group.visible=!(behind>3.7 && behind<follow+2.5 && Math.abs((p.x-x)*cos(rotation)+(p.z-z)*sin(rotation))<4.1)
    }
  }
  function draw(time,dt,r,snap=false) {
    if(stable) portrait(time)
    else ride(r,time,dt,snap)
    route(stable?null:r,time)
    debris(stable?null:r,dt)
    renderer.render(scene,camera)
    return marker
  }
  return {select,resize,draw,knock:(i,speed,side)=>fences[i].knock(speed,side),
    quality:value=>{scale=value;resize()}}
}
