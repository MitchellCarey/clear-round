import * as T from 'three'
import {lines, atDistance} from './course.js'

const {sin,cos,PI,floor,abs} = Math
const {clamp,smoothstep} = T.MathUtils

function tile(map) {
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=4
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return map
}

// A band-limited rake pattern, washed out in patches by previous riders.
// Mipmapping the grooves keeps the surface from shimmering at low viewing angles.
function grooming(rand) {
  const n=512
  const data=new Uint8Array(n*n)
  const tines=Array.from({length:80},()=>.24+.76*rand())
  for(let j=0;j<n;j++) {
    const y=j*2*PI/n
    const drift=.26*sin(2*y)+.19*cos(3*y)+.10*sin(6*y)
    for(let i=0;i<n;i++) {
      const x=i*2*PI/n
      const u=x*80+drift+.16*sin(4*x+y)+.88*(rand()-.5)
      const wear=clamp(.58+.37*cos(x*3+y)+.27*sin(6*x-2*y),0,1)
      const tine=tines[floor((u+PI)/(2*PI)+80)%80]
      const relief=(sin(u)+.36*sin(2*u+.3))*tine*wear
      const tracks=sin(2*x+drift*.03)+.42*cos(x*4-.28)*sin(y)
      data[j*n+i]=clamp(128+relief*70+tracks*13+80*(rand()-.5),0,255)
    }
  }
  return tile(new T.DataTexture(data,n,n,T.RedFormat))
}

function footing(rand) {
  const geo=new T.PlaneGeometry(93,131,93,131)
  const p=geo.attributes.position,uv=geo.attributes.uv
  const colors=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i)
    const edge=Math.min(46-abs(x),65-abs(y))
    const value=.84+.044*sin(.48*x+.35*y)+.045*cos(.25*x-.5*y)
      +.034*sin(1.54*x+.61*y)+.04*cos(.61*x-.94*y)+rand()*.085
      -.17*(1-smoothstep(edge,0,4))
    colors.push(value,value,value*1.05)
    // Bend the grooming passes and break up the source tile's alignment.
    uv.setXY(i,(x+.24*sin(.25*y)+.11*sin(.44*x+.17*y))/3,(y+.16*sin(.76*x))/3)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.rotateX(-PI/2)
  const fallback=tile(new T.DataTexture(new Uint8Array([212,177,138,255]),1,1))
  fallback.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshLambertMaterial({map:fallback,vertexColors:true})
  new T.TextureLoader().load('./footing.jpg',photo=>{
    photo.colorSpace=T.SRGBColorSpace
    mat.map=tile(photo)
    fallback.dispose()
  })
  const harrow=grooming(rand)
  mat.onBeforeCompile=shader=>{
    shader.uniforms.harrow={value:harrow}
    shader.fragmentShader='uniform sampler2D harrow;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      vec3 grains=texture2D(map,vMapUv).rgb;
      vec3 churn=texture2D(map,mat2(.31,.18,-.18,.31)*vMapUv).rgb;
      float grooves=texture2D(harrow,vMapUv*vec2(.58,.29)).r;
      diffuseColor.rgb*=mix(grains,churn,.28)*(.72+.56*grooves);
    `)
  }
  const floor=new T.Mesh(geo,mat)
  floor.receiveShadow=true
  floor.name='Groomed sand'
  return floor
}

// A sunlit lip around each depression, with the open ends of the shoe
// towards the heel. The diffuse sand stays visible through every print.
function imprint(rand) {
  const n=96, pixels=new Uint8Array(n*n*4)
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const x=(i/n-.5)*3.25,y=(j/n-.55)*3.8
    const s=x*(1+.12*y)
    const d=Math.hypot(s,y)+.035*cos(11*x+3*y)+.019*sin(9*y-12*x)+.15*(rand()-.5)
    const toe=smoothstep(y+.28*abs(x),-.81,-.28)
    const divot=(1-smoothstep(d,.6,1.06))*.24
    const groove=(1-smoothstep(abs(d-.83),.05,.22))*toe*.4
    const lip=(1-smoothstep(abs(d-1.08),.02,.25))*.69
    const relief=divot+groove+lip*clamp(.74*s-.4*y,-.72,.76)
    const k=(j*n+i)*4
    pixels[k]=relief>0?80:255
    pixels[k+1]=relief>0?47:233
    pixels[k+2]=relief>0?23:183
    pixels[k+3]=Math.min(255,abs(relief)*(160+135*rand()))
  }
  const map=tile(new T.DataTexture(pixels,n,n))
  map.colorSpace=T.SRGBColorSpace
  return map
}

function hoofprints(scene,rand){
  const map=imprint(rand)
  const plane=new T.PlaneGeometry(.30,.39).rotateX(-PI/2)
  const stamp=new T.Object3D()
  function patch(capacity,opacity) {
    const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity})
    const mesh=new T.InstancedMesh(plane,mat,capacity)
    mesh.count=0
    mesh.frustumCulled=false
    mesh.name='Hoofprints'
    scene.add(mesh)
    return mesh
  }
  function put(mesh,i,x,z,dir) {
    stamp.position.set(x,.005,z)
    stamp.rotation.y=-dir+.28*(rand()-.5)
    stamp.scale.set(.78+.32*rand(),1,.73+.47*rand())
    stamp.updateMatrix()
    mesh.setMatrixAt(i,stamp.matrix)
  }
  const old=patch(1600,.51)
  for(const route of lines) for(let lane=-1;lane<=1;lane++) {
    const offset=rand()*2*PI
    for(let d=2+rand();d<route.length-2;d+=.75+.46*rand()) {
      if(rand()<.12) continue
      const p=atDistance(route,d)
      const bend=smoothstep(Math.min(d,route.length-d),2,12)
      const x=lane*(.52+bend*1.13)+(.28+.84*bend)*sin(d*.32+offset)+(rand()-.5)*.72
      put(old,old.count++,p.x+cos(p.dir)*x,p.z+sin(p.dir)*x,p.dir)
    }
  }
  // Earlier warmup tracks gently following the long sides of the arena.
  for(const side of [-1,1]) for(let z=-58;z<59;z+=.7+rand()*.5) {
    const x=side*(42+1.23*sin(.19*z)+rand()*.6)
    put(old,old.count++,x,z,side<0?PI:0)
  }
  const fresh=patch(512,.93)
  let next=0
  fresh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return {
    add(x,z,dir) {
      put(fresh,next,x,z,dir)
      next=(next+1)%fresh.instanceMatrix.count
      fresh.count=Math.min(fresh.count+1,fresh.instanceMatrix.count)
      fresh.instanceMatrix.needsUpdate=true
    },
    reset(){fresh.count=0;next=0}
  }
}

function dustCloud(rand) {
  const n=64, pixels=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    const x=i%n/n-.5,y=floor(i/n)/n-.5
    const d=Math.hypot(x,y)+.016*sin(24*x+14*y)+.023*cos(28*y-17*x)
    const weight=1-smoothstep(d,.04,.45)
    pixels.set([255,236,198,weight*weight*(196+rand()*59)],i*4)
  }
  const map=tile(new T.DataTexture(pixels,n,n))
  map.colorSpace=T.SRGBColorSpace
  return map
}

function spray(scene,rand) {
  const opacity=new T.InstancedBufferAttribute(new Float32Array(32*4).fill(1),4)
  const plane=new T.PlaneGeometry(1,1)
  plane.setAttribute('color',opacity)
  const dust=new T.InstancedMesh(plane,new T.MeshBasicMaterial({
    map:dustCloud(rand),vertexColors:true,opacity:.43,side:T.DoubleSide,transparent:true,depthWrite:false
  }),32)
  const grains=new T.InstancedMesh(new T.IcosahedronGeometry(.011),new T.MeshLambertMaterial(),80)
  for(const m of [dust,grains]) {
    m.count=0
    m.frustumCulled=false
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(m)
  }
  for(let i=0;i<80;i++) grains.setColorAt(i,new T.Color([0x976c40,0xdeb274,0xb98d5d,0xf4daaa][i%4]))
  const puff=new T.Object3D(),live=[]
  return {
    kick(x,z,dir,speed,landing) {
      const n=landing?15:6
      for(let i=0;i<n;i++){
        const fine=i%4===0
        const f=(.11+rand()*.32)*speed
        const a=(rand()-.5)*2.75
        live.push({x,y:.035,z,dir,age:0,fine,
          vx:cos(dir)*a-sin(dir)*f,vz:sin(dir)*a+cos(dir)*f,
          vy:(fine?.4+rand()*.36:.95+rand()*1.32)*(landing?1.35:1),
          size:.5+rand()*.75})
      }
    },
    advance(dt) {
      dust.count=grains.count=0
      for(let i=live.length-1;i>=0;i--) {
        const b=live[i],m=b.fine?dust:grains
        b.age+=dt
        b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt
        if(b.fine) {
          b.vx*=Math.exp(-dt*5);b.vz*=Math.exp(-dt*5)
          b.vy*=Math.exp(-dt*1.6)
        } else b.vy-=9.81*dt
        if(b.y<0||b.age>=.64){live.splice(i,1);continue}
        if(m.count===m.instanceMatrix.count) continue
        const t=b.age/.64
        puff.position.set(b.x,b.y,b.z)
        if(b.fine){
          puff.rotation.set(-.42,-b.dir,0,'YXZ')
          const size=b.size*(.4+1.1*t)
          puff.scale.set(size,size*.65,1)
          opacity.setW(m.count,(1-t)**1.7)
        }else{
          puff.rotation.set(b.age*7,b.vy*4,b.vx)
          puff.scale.set(b.size,b.size*.72,b.size*1.32)
        }
        puff.updateMatrix()
        m.setMatrixAt(m.count++,puff.matrix)
      }
      if(dust.count) opacity.needsUpdate=true
      if(dust.count) dust.instanceMatrix.needsUpdate=true
      if(grains.count) grains.instanceMatrix.needsUpdate=true
    },
    reset(){live.length=dust.count=grains.count=0}
  }
}

export function createSand(scene) {
  let seed=738
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  scene.add(footing(rand))
  const marks=hoofprints(scene,rand),cloud=spray(scene,rand)
  let current=null,phase=0,air=false
  // Three canter beats, including the diagonal pair on beat two.
  const stride=[[0,-.16,.43],[.172,.16,.43],[.172,-.17,-.84],[.344,.17,-.84]]
  return (r,dt)=>{
    if(current!==r) {
      marks.reset();cloud.reset()
      current=r;phase=r?.phase??0;air=false
    }
    if(!r) return
    if(!r.flight && !r.recover && r.speed>1) {
      const c=cos(r.dir),s=sin(r.dir)
      for(const [delay,u,v] of stride) {
        if(air ? v>0 : floor(phase-delay)===floor(r.phase-delay)) continue
        const x=r.x+c*u-s*v,z=r.z+s*u+c*v
        marks.add(x,z,r.dir)
        cloud.kick(x,z,r.dir,r.speed,air)
      }
    }
    phase=r.phase
    air=!!r.flight
    cloud.advance(dt)
  }
}
