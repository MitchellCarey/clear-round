import * as T from 'three'
import {createVenue} from './venue.js'
import {createSand} from './sand.js'
import {createHorse} from './horse.js'
import {createFence} from './fences.js'
import {course, lines, angle, clamp, atDistance, guidance, approach} from './course.js'

const {sin,cos,PI} = Math
const up=new T.Vector3(0,1,0)
const look=new T.Vector3()
const target=new T.Vector3()

function stadium(scene) {
  // The painted horizon is raised behind the ridges of the physical landscape.
  const sky=new T.SphereGeometry(490,96,48)
  const uv=sky.attributes.uv
  for(let i=0;i<uv.count;i++){
    const u=uv.getX(i), v=uv.getY(i)
    uv.setXY(i,2-2*u+.06*sin(2*PI*u),.17+(v-.5)*3.85+.025*cos(6*PI*u))
  }
  const panorama=new T.TextureLoader().load('./peaks.jpg',()=>{dome.visible=true})
  panorama.colorSpace=T.SRGBColorSpace
  panorama.wrapS=T.MirroredRepeatWrapping
  const dome=new T.Mesh(sky,new T.MeshBasicMaterial({map:panorama,side:T.BackSide,fog:false,depthWrite:false}))
  dome.visible=false
  dome.renderOrder=-100
  scene.add(dome)
  const sun=new T.DirectionalLight(0xffedcf,2.36)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.bias=-.00022
  sun.shadow.normalBias=.018
  sun.shadow.radius=2
  const sc=sun.shadow.camera
  sc.near=20; sc.far=145
  scene.add(sun,sun.target,new T.HemisphereLight(0xe3efff,0xd8b790,1.52))
  scene.fog=new T.FogExp2(0xc2dcf2,.005)
  scene.background=new T.Color(0x90c9f3)
  const rim=new T.DirectionalLight(0xffdfaf,.58)
  rim.position.set(6,3,-9)
  scene.add(rim)
  const venue=createVenue(scene)
  return (time,camera,x,z,dir,stable)=>{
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
    dome.position.copy(camera.position)
    venue.update(time,camera)
  }
}

// Soft occlusion under the barrel and each shoe. Follow the animated
// fetlocks so a tucked hoof loses contact with the sand as it rises.
function makeShadow(scene){
  const el=document.createElement('canvas')
  el.width=el.height=128
  const c=el.getContext('2d'),grad=c.createRadialGradient(64,64,0,64,64,64)
  grad.addColorStop(0,'#351f13')
  grad.addColorStop(.55,'#351f138f')
  grad.addColorStop(1,'#351f1300')
  c.fillStyle=grad;c.fillRect(0,0,128,128)
  const geo=new T.PlaneGeometry(1,1).rotateX(-PI/2)
  const opacity=new T.InstancedBufferAttribute(new Float32Array(5*4).fill(1),4)
  geo.setAttribute('color',opacity)
  const shadows=new T.InstancedMesh(geo,new T.MeshBasicMaterial({
    transparent:true,map:new T.CanvasTexture(el),vertexColors:true,depthWrite:false
  }),5)
  shadows.frustumCulled=false
  shadows.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(shadows)
  const spot=new T.Object3D()
  function place(width,depth,alpha) {
    spot.position.y=.012
    spot.scale.set(width,1,depth)
    spot.updateMatrix()
    opacity.setW(shadows.count,alpha)
    shadows.setMatrixAt(shadows.count++,spot.matrix)
  }
  return horse=>{
    shadows.count=0
    spot.rotation.y=horse.group.rotation.y
    spot.position.copy(horse.group.position)
    place(1.75,3.65,.39/(1+2.5*spot.position.y))
    if(horse.group.position.y<.65) {
      for(const {foot} of horse.legs) {
        foot.localToWorld(spot.position.set(0,-.19,-.092))
        const height=Math.max(0,spot.position.y)
        if(height<.36) place(.32+height,.38+height,.68*(1-height/.36)**3)
      }
    }
    opacity.needsUpdate=shadows.instanceMatrix.needsUpdate=true
  }
}

function makeRoute(scene) {
  // Blue chevrons suggest the normal course. The last one follows the
  // actual stride and heading, including when cutting across an oxer.
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([
    -.84,0,.26,0,0,-.42,.84,0,.26,.84,0,.65,0,0,.04,-.84,0,.65
  ],3))
  geo.setIndex([0,1,4,4,5,0,1,2,3,3,4,1])
  const dummy=new T.Object3D()
  const takeoff=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,depthWrite:false}))
  takeoff.scale.setScalar(1.32)
  takeoff.renderOrder=2
  scene.add(takeoff)
  const trails=lines.map(line=>{
    const steps=Math.floor((line.length-8.5)/2.9)
    const mat=new T.MeshBasicMaterial({color:0x285873,side:T.DoubleSide,transparent:true,opacity:.84,depthWrite:false})
    const mesh=new T.InstancedMesh(geo,mat,steps)
    for(let i=0;i<steps;i++) {
      const d=line.length-8.5-i*2.9
      const p=atDistance(line,d)
      dummy.position.set(p.x,.042,p.z)
      dummy.rotation.y=-p.dir
      dummy.updateMatrix()
      mesh.setMatrixAt(i,dummy.matrix)
    }
    mesh.renderOrder=1
    mesh.visible=false
    scene.add(mesh)
    return mesh
  })
  return (r,time)=>{
    const n=r?.next
    takeoff.visible=false
    trails.forEach((m,i)=>{
      m.visible=i===n||i===n+1
      if(!m.visible) return
      m.material.opacity=i===n?.83+.12*sin(time*4):.31
      m.count=m.instanceMatrix.count
      if(i!==n) return
      const f=course[n],a=approach(r)
      const remaining=lines[n].length-guidance(r).nearest.d
      m.count=clamp(Math.ceil((remaining-8.5)/2.9)+1,0,m.count)
      if(remaining<1.8||r.flight?.number===n) return
      takeoff.visible=true
      if(a.aligned&&remaining<16){
        const reach=(a.distance-a.ideal)/a.cosine
        takeoff.position.set(r.x+sin(r.dir)*reach,.045,r.z-cos(r.dir)*reach)
        takeoff.rotation.y=-r.dir
      }else{
        takeoff.position.set(f.x-f.dx*a.ideal,.045,f.z-f.dz*a.ideal)
        takeoff.rotation.y=-f.dir
      }
      takeoff.material.color.setHex(a.ready?0x3beb91:remaining<16&&(!a.aligned||a.pace)?0x285873:0xff8414)
      takeoff.material.opacity=m.material.opacity
    })
  }
}

export function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.12,570)
  const ground=stadium(scene),route=makeRoute(scene),sand=createSand(scene),shadow=makeShadow(scene)
  const fences=course.map(p=>{
    const fence=createFence(p)
    fence.group.position.set(p.x,0,p.z)
    fence.group.rotation.y=-p.dir
    scene.add(fence.group)
    return fence
  })
  let horse,backup,saddle=false,dir=0,width,height,follow=6,scale=1,stable=true
  const marker={x:0,y:0,edge:0}
  function resize(){
    width=canvas.clientWidth
    height=canvas.clientHeight
    camera.aspect=width/height
    camera.clearViewOffset()
    const dpr=Math.min(Math.max(1,Math.min(devicePixelRatio,2)*(stable?1:scale)),Math.sqrt(2100000/(width*height)))
    renderer.setPixelRatio(dpr)
    renderer.setSize(width,height,false)
    camera.updateProjectionMatrix()
  }
  function select(data,rider=false,firstPerson=false) {
    backup?.dispose()
    backup=null
    saddle=firstPerson
    if(horse) {scene.remove(horse.group);horse.dispose()}
    stable=!rider
    horse=createHorse(data.coat,{rider:rider&&!saddle,pov:rider&&saddle,accent:data.color})
    scene.add(horse.group)
    fences.forEach(f=>{f.group.visible=rider;f.reset()})
    dir=0;follow=6
    resize()
  }
  // Swapping the rendered rig keeps fence positions, penalties and jump phase intact.
  function setSaddle(enabled,data) {
    if(stable||enabled===saddle) return
    backup??=createHorse(data.coat,{rider:!enabled,pov:enabled,accent:data.color})
    scene.remove(horse.group)
    const previous=horse
    horse=backup
    backup=previous
    saddle=enabled
    scene.add(horse.group)
  }
  let zoom=0,zoomTarget=0
  function closeUp(enabled,instant=false) {
    zoomTarget=enabled?1:0
    if(instant) zoom=zoomTarget
  }
  function portrait(time,dt) {
    const tall=width/height<1.13
    const x=-15,z=-42
    horse.group.position.set(x,0,z)
    horse.group.rotation.y=1.88
    horse.update({time,speed:0})
    // Ease from the conformation view into a three-quarter portrait. Keep
    // the camera steady so the horse can turn, blink and breathe freely.
    zoom+=clamp(zoomTarget-zoom,-dt*2.3,dt*2.3)
    const blend=zoom*zoom*(3-2*zoom)
    camera.position.set(x-2.56*blend,1.48+.32*blend,z+5.8-3.25*blend)
    camera.lookAt(x-1.08*blend,1.18+.65*blend,z+.35*blend)
    const fieldHeight=tall?Math.max(4.85,4.25*height/width):Math.max(3.72,7.5*height/width)
    const closeHeight=tall?Math.max(2.58,1.32*height/width):Math.max(1.44,2.5*height/width)
    camera.fov=2*Math.atan(T.MathUtils.lerp(fieldHeight/11.6,closeHeight/5.3,blend))*180/PI
    camera.setViewOffset(width,height,tall?0:-width*.185,tall?height*.155:0,width,height)
    ground(time,camera,x,z,-horse.group.rotation.y,true)
  }
  function ride(r,time,dt,snap) {
    const {x,z,speed,altitude:y}=r
    horse.group.position.set(x,y,z)
    horse.group.rotation.y=-r.dir
    const landing=sin(PI*clamp((r.time+r.finish-r.touchdown)/.29,0,1))**2
    horse.update({time,speed,phase:r.phase,jump:r.air,airborne:r.air>0,altitude:y,landing,
      descent:r.flight?.apex?r.flight.duration-r.flight.apex:undefined,
      duration:r.flight?.duration,lean:-r.turn*.122})
    const tall=width<height
    const aim=guidance(r)
    const bend=clamp(angle(aim.heading-r.dir),-.6,.6)
    const wanted=r.dir+bend*(r.finish?0:saddle?.12:.22)
    dir=snap?wanted:dir+angle(wanted-dir)*(1-Math.exp(-dt*(saddle?16:9)))
    const stride=sin(r.phase*2*PI)*(r.air?0:speed/7)
    const arc=sin(PI*r.air)
    // Ease around the quarter during the jump, keeping the obstacle in view.
    // Continue the same motion through the finish instead of snapping back.
    const swing=(tall?.16:.26)*arc**2
    const finish=1-Math.exp(-1.45*r.finish)
    const rotation=saddle?dir:dir-.18-swing-(.8-swing)*finish
    const forwardX=sin(rotation),forwardZ=-cos(rotation)
    camera.clearViewOffset()
    camera.up.copy(up)
    if(saddle){
      // Set the eye just above the neck. The rider rises with the withers,
      // folds forward over the crest, and keeps looking down the line.
      const tilt=sin(2*PI*r.air)
      const eye=2.68+y*.93+stride*.038+.1*tilt-.05*landing
      const lean=.046*r.turn
      const ahead=.06*arc-.05
      camera.position.set(x+ahead*sin(r.dir)+lean*cos(r.dir),eye,z-ahead*cos(r.dir)+lean*sin(r.dir))
      const pitch=(tall?.16:.13)+.073*arc-.044*tilt+.005*stride
      look.set(camera.position.x+forwardX*10,eye-10*Math.tan(pitch),camera.position.z+forwardZ*10)
      camera.fov=(tall?77:58)+clamp(speed-6,0,5)*.8
      camera.lookAt(look)
      camera.rotateZ(-.016*r.turn)
    }else{
      const length=(tall?4.95:5.73)+.075*speed
      follow+=(length-follow)*(snap?1:1-Math.exp(-4*dt))
      // Keep a low sightline over the rails so the gap below the trailing
      // hooves stays visible, particularly above the second rail of an oxer.
      camera.position.set(x-forwardX*follow,(tall?3.78:3.54)-.22*arc**2+stride*.03,z-forwardZ*follow)
      camera.fov=(tall?68:52)+clamp(speed-6.5,0,4)*1.25
      const aimDir=rotation+.08-.16*(arc**2+(1-arc**2)*finish)
      look.set(x+sin(aimDir)*3.4,(tall?.92:1.04)+y*.48+stride*.016,z-cos(aimDir)*3.4)
      camera.lookAt(look)
    }
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    ground(time,camera,x,z,dir,false)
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
      fence.group.visible=saddle||!(behind>3.7 && behind<follow+2.5 && Math.abs((p.x-x)*cos(rotation)+(p.z-z)*sin(rotation))<4.1)
    }
  }
  function draw(time,dt,r,snap=false) {
    if(stable) portrait(time,dt)
    else ride(r,time,dt,snap)
    shadow(horse)
    route(stable?null:r,time)
    sand(stable?null:r,dt)
    renderer.render(scene,camera)
    return marker
  }
  return {select,setSaddle,closeUp,resize,draw,knock:(i,speed,side)=>fences[i].knock(speed,side),
    quality:value=>{scale=value;resize()}}
}
