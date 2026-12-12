// Model space is in metres. +Z is the approach side of the jump.
import * as THREE from 'three'

const PI = Math.PI
const ivory = 0xfff9df, gold = 0xf9bb48, ink = 0x142545
const designs = [
  // Main colour, trim, wing, filler, flowers
  [0xd52337, 0x871d32, 'arch', 'picket', 0xff4858],
  [0x2151b9, 0xffb834, 'diamond', 'cross', 0xffb824],
  [0x007258, 0xf0bd43, 'fan', 'garden', 0xff5578],
  [0xe96125, 0x12365d, 'tower', 'bridge', 0xff9c29],
  [0x0089a7, 0x055286, 'wave', 'wave', 0xff679c],
  [0x901637, 0xd1a23b, 'diamond', 'garden', 0xe92749],
  [0x7648bc, 0x3e276c, 'arch', 'bridge', 0xffb432],
  [0xf1ac1a, 0x153376, 'fan', 'cross', 0xff3f21],
  [0xe72d30, 0x00529f, 'tower', 'picket', 0xff5958],
  [0x14703e, 0xb88741, 'wave', 'wave', 0xfeda27],
  [0xdf4568, 0x8d2146, 'fan', 'garden', 0xff6b98],
  [0x172d56, 0xe0a03e, 'arch', 'cross', 0xff3145],
]

// Bake all parts of a rigid object into one mesh with painted wood grain.
// Even the flowers, numbers and flags use the same material.
const box = new THREE.BoxGeometry()
const ball = new THREE.IcosahedronGeometry(.5)
const bud = new THREE.OctahedronGeometry(.5)
const point = new THREE.ConeGeometry(.5, 1, 4, 1, false, PI / 4)
const cylinder = new THREE.CylinderGeometry(.5, .5, 1, 8)
const pole = new THREE.CylinderGeometry(.5, .5, 1, 12, 1, true)
const cap = new THREE.CircleGeometry(.5,12)
function paintedGrain(){
  const size=256, pixels=new Uint8Array(size*size*4)
  let seed=97
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const bend=Math.sin(x*PI/128)+.32*Math.sin(x*PI/32)
    const grain=Math.sin(y*PI*29/128+bend*1.7+Math.sin(y*PI/32)*4)
    const tone=Math.min(255,238+grain*8+random()*14-(random()<.005?random()*50:0))
    const i=(x+y*size)*4
    pixels[i]=pixels[i+1]=pixels[i+2]=tone
    pixels[i+3]=255
  }
  const texture=new THREE.DataTexture(pixels,size,size)
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.magFilter=THREE.LinearFilter
  texture.generateMipmaps=true
  texture.needsUpdate=true
  return texture
}
const paint = new THREE.MeshStandardMaterial({ vertexColors:true, map:paintedGrain(), roughness:.52 })
const shade = new THREE.MeshBasicMaterial({color: 0x101822, transparent: true, opacity: .23, depthWrite: false})
const color = new THREE.Color(), v = new THREE.Vector3(), transform = new THREE.Matrix4()
const rotation = new THREE.Quaternion(), origin = new THREE.Vector3(), scale = new THREE.Vector3()
const up = new THREE.Vector3(0, 1, 0), angles = new THREE.Euler()
const normalMatrix=new THREE.Matrix3(), nrm=new THREE.Vector3()

class Model {
  coords = []
  colors = []
  normals = []
  uvs = []
  part(geometry, tint, x,y,z, w,h,d, rz=0, rx=0, ry=0) {
    const {index, attributes:{position,normal}} = geometry
    const n = index ? index.count : position.count
    if (rz !== null) rotation.setFromEuler(angles.set(rx, ry, rz))
    transform.compose(origin.set(x,y,z), rotation, scale.set(w,h,d))
    normalMatrix.getNormalMatrix(transform)
    color.setHex(tint)
    for(let i=0; i<n; i++){
      const j=index?index.getX(i):i
      v.fromBufferAttribute(position,j).applyMatrix4(transform)
      nrm.fromBufferAttribute(normal,j).applyNormalMatrix(normalMatrix)
      this.normals.push(nrm.x,nrm.y,nrm.z)
      if(geometry===pole) this.uvs.push(v.x*.92,(v.y+v.z*.53)*2)
      else this.uvs.push(v.y+.25*v.z,(v.x+.41*v.z)*1.5)
      this.coords.push(v.x, v.y, v.z)
      this.colors.push(color.r, color.g, color.b)
    }
  }
  block(...args) { this.part(box, ...args) }
  beam(c, r, x1,y1,z1, x2,y2,z2, depth=r) {
    const len = v.set(x2-x1,y2-y1,z2-z1).length()
    rotation.setFromUnitVectors(up, v.normalize())
    this.part(box, c, (x1+x2)/2, (y1+y2)/2, (z1+z2)/2, r,len+.008,depth,null)
  }
  mesh(material = paint) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.coords,3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors,3))
    geometry.setAttribute('normal',new THREE.Float32BufferAttribute(this.normals,3))
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(this.uvs,2))
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = material === paint
    return mesh
  }
}

// Quarter/half-round trim, made of short wooden sections.
function arc(m, c, x,y,z, rx,ry, r,d, start=0, end=PI, n=10) {
  const dx = (end-start)/n
  for(let i=0;i<n;i++){
    const t = start+i*dx, u = t+dx
    m.beam(c, r, x+rx*Math.cos(t),y+ry*Math.sin(t),z, x+rx*Math.cos(u),y+ry*Math.sin(u),z,d)
  }
}

function garden(m, x, z, w, bloom, random) {
  m.block(0x384945,x,.105,z,w,.21,.4)
  m.block(0xa46a3a,x,.195,z,w+.03,.058,.43)
  m.block(0x5c382a,x,.046,z,w+.03,.051,.424)
  const count = Math.round(w * 5)
  for(let i=0; i<count; i++){
    const u = x + (i+.5-count*.5)*w/count
    const y = .27 + random()*.092
    m.part(ball, i%2 ? 0x477a28 : 0x326338, u,y,z, .40,.34,.48,random())
    m.part(bud, 0x79a33d, u+.06,y-.01,z+.16, .25,.23,.16,random()*.9-.45)
    for(let j=0; j<3; j++){
      const flowerX = u+random()*.21-.105
      const flowerY = y+.126+random()*.087
      const flowerZ = z+random()*.195-.042
      m.part(ball, (i*3+j)%5 ? bloom : ivory, flowerX,flowerY,flowerZ,.154,.138,.153,random()*1.8,.27)
      m.part(bud, gold, flowerX,flowerY+.045,flowerZ+.045,.066,.046,.066)
      m.part(bud, 0x6f982c,flowerX-.052,flowerY-.055,flowerZ,.076,.186,.072,.81)
    }
  }
}

const postX = 2.23
function post(m, x, z, h, primary, accent, flag) {
  const side = Math.sign(x)
  m.block(ink,x,.055,z,.36,.11,.82)
  m.block(primary,x,.152,z,.275,.15,.295)
  m.block(ivory,x,h/2,z,.16,h,.16)
  m.block(accent,x,.378,z,.19,.32,.19)
  m.block(primary,x,h-.23,z,.175,.325,.175)
  m.block(ivory,x,h-.03,z,.215,.072,.215)
  m.part(point, gold,x,h+.055,z,.297,.107,.297)
  if (!flag) return
  const top = h+.554
  m.part(cylinder,ink, x,h+.284,z, .026,.55,.026)
  m.part(ball,gold, x,top,z, .07,.07,.07)
  // Two folded panels give a flag a readable silhouette from shallow angles.
  const c = side === 1 ? 0xf31d2d : 0xffffff
  m.block(c,x+.125*side,top-.142,z+.041,.268,.232,.024,-.06*side,0,-.323*side)
  m.block(c,x+.338*side,top-.145,z+.056,.191,.224,.023,.038*side,0,.274*side)
}

function wing(m, s, z, primary, accent, design) {
  const x = 2.82*s, a = x-s*.454, b = x+s*.454
  m.block(primary,x,.21,z,1.072,.328,.185)
  m.block(ivory,x,.39,z,1.04,.076,.214)
  m.block(ink,x,.053,z,1.124,.106,.32)
  switch(design) {
    case 'arch': {
      for(const u of [a,b]){
        m.block(ivory,u,1.047,z,.116,1.275,.135)
        m.block(accent,u,.537,z,.143,.236,.147)
        m.block(primary,u,1.638,z,.157,.124,.174)
        m.part(ball,gold,u,1.777,z,.156,.17,.156)
      }
      arc(m, primary,x,1.51,z,.446,.36,.126,.138)
      m.block(primary,x,1.008,z,.768,.954,.088)
      const dark = primary===0x172d56 ? 0x0f2040 : accent
      m.part(cylinder,dark,x,1.225,z,.749,.109,.749,0,PI/2)
      // Horseshoe escutcheon.
      arc(m, gold, x,1.14,z,.246,.283,.079,.148,PI*.85,PI*2.15)
      for(const side of [-1,1]) m.block(gold,x+side*.22,1.28,z,.133,.072,.15)
      break
    }
    case 'diamond': {
      for(const u of [a,b]){
        m.block(primary,u,1.063,z,.138,1.284,.14)
        m.block(accent,u,1.624,z,.178,.111,.181)
        m.part(point,ivory,u,1.785,z,.24,.225,.24)
      }
      for(const d of [-1,1]) {
        for(const e of [-1,1]) m.beam(ivory,.09, x+.425*d,1.113,z, x,1.113+e*.668,z,.12)
      }
      m.block(primary,x,1.113,z,.416,.416,.104,PI/4)
      m.block(accent,x,1.113,z,.277,.277,.128,PI/4)
      m.block(ivory,x,1.113,z,.129,.129,.148,PI/4)
      break
    }
    case 'fan': {
      // The sunburst falls away from the inside post.
      for(let i=0; i<=6; i++){
        const t=(PI*.48)*i/6
        m.beam(i%2 ? ivory : primary,.093,a,.499,z, a+.962*Math.cos(t)*s,.499+1.362*Math.sin(t),z,.121)
      }
      arc(m, accent, a,.499,z, .956*s,1.36, .08,.152,0,PI/2)
      arc(m, ivory, a,.499,z, .802*s,1.13, .071,.14,0,PI/2)
      m.part(cylinder,accent,a,.499,z,.415,.166,.415,0,PI/2)
      break
    }
    case 'tower': {
      for(const u of [a,b]){
        m.block(ivory,u,1.035,z,.162,1.24,.18)
        m.block(accent,u,1.56,z,.254,.208,.22)
        m.block(ivory,u,1.654,z,.266,.076,.249)
        m.part(point,primary,u,1.804,z,.359,.277,.359)
        m.part(ball,gold,u,1.953,z,.078,.078,.078)
      }
      for(let i=0;i<4;i++) {
        const u=x+(i-1.5)*.174
        m.block(i%2 ? accent : primary,u,1.354,z,.17,.522,.106)
        m.block(i%2 ? accent : primary,u,1.093,z,.12,.122,.098,PI/4)
      }
      m.block(ivory,x,1.607,z,.764,.084,.137)
      for(let i=0; i<3; i++) m.block(primary,x+(i-1)*.262,1.703,z,.136,.112,.12)
      break
    }
    case 'wave': {
      for(let i=0; i<=8;i++) {
        const u=x+(i-4)*.109*s
        const y=1.703 - Math.sin(i*.57-.66)*.263
        m.block(i%2 ? primary : accent,u,.194+y/2,z,.094,y-.39,.129)
        m.block(ivory,u,y,z,.096,.165,.14)
        m.block(gold,u,y+.113,z,.095,.054,.137)
      }
      arc(m,ivory,x,.858,z,.472,.186,.079,.158,0,PI)
      arc(m,ivory,x,.663,z,.472,.186,.071,.158,0,PI)
      break
    }
  }
}

// Stripes are sleeve segments with caps at the two ends of the pole.
function rail(m,y,z,main,accent,pattern) {
  const c = main, a = accent, w = ivory
  const colors = [
    [c,w,c,w,c,w,c,w,c],
    [c,w,a,w,c,w,a,w,c,w,a,w,c],
    [w,c,a,c,w,c,a,c,w],
  ][pattern]
  const step = 4.266 / colors.length
  for (let i=0;i<colors.length;i++)
    m.part(pole,colors[i],(i+.5)*step-2.133,y,z, .114,step,.114,PI/2)
  for(const s of [-1,1]) m.part(cap, colors[0],2.133*s,y,z,.114,.114,1,0,0,PI/2*s)
}

function filler(m, z, c, a, design, bloom, random) {
  switch(design){
    case 'garden': {
      for(const x of [-1.4, 0, 1.4]) garden(m,x,z,1.36,bloom,random)
      break
    }
    case 'picket': {
      for(let i=-10;i<=10;i++){
        const x = i*.197, h = .472+.088*Math.cos(i*PI/5)
        m.block(ivory,x,h/2,z,.143,h,.088)
        m.part(point,c,x,h+.058,z,.202,.12,.125)
      }
      m.block(c,0,.183,z,4.221,.096,.116)
      break
    }
    case 'cross': {
      for(let i=-1; i<=1; i++){
        for(const d of [-1,1]) m.beam(c,.086,i*1.398+.68,.322+d*.235,z,i*1.398-.68,.322-d*.235,z,.062)
        m.block(a,i*1.398,.322,z,.18,.18,.098,PI/4)
        m.block(ivory,i*1.398,.322,z,.09,.09,.109,PI/4)
      }
      m.block(ivory,0,.086,z,4.221,.096,.118)
      m.block(c,0,.558,z,4.221,.108,.121)
      break
    }
    case 'bridge': {
      for(let i=0;i<5;i++){
        const x=(i-2)*.804
        arc(m,ivory,x,.142,z,.358,.348,.094,.18,0,PI,8)
        m.block(a,x,.49,z,.105,.115,.203)
      }
      for(let i=0; i<=5;i++) m.block(ivory,(i-2.5)*.804,.116,z,.208,.232,.204)
      m.block(c,0,.572,z,4.176,.092,.131)
      break
    }
    case 'wave': {
      for(let i=-2;i<=2;i++){
        const x=i*.811
        arc(m,ivory,x,.342,z,.405,.232,.092,.12,0,PI,8)
        arc(m,c,x,.206,z,.405,.207,.082,.11,0,PI,8)
      }
      m.block(a,0,.101,z,4.156,.168,.156)
      break
    }
  }
}

// Compact outline numerals keep the signs crisp at every resolution without
// texture uploads, font loading or extra draw calls per fence.
const glyphs = [
  ['20 50 72 78 5A 2A 08 02', '23 32 42 53 57 48 38 27'],
  ['03 00 60 63 43 4A 2A 08 06 28 23'],
  ['00 70 72 32 76 78 5A 2A 08 07 27 38 48 57 56 01'],
  ['00 50 72 74 65 76 78 5A 0A 08 48 57 46 26 24 44 53 42 02'],
  ['03 43 40 60 63 73 75 65 6A 3A 05', '25 47 45'],
  ['00 50 72 75 57 27 28 68 6A 0A 05 45 54 53 42 02'],
  ['20 50 72 75 57 37 26 27 38 68 6A 2A 08 02', '23 32 42 53 54 45 35 24'],
  ['0A 7A 78 30 10 48 08'],
  ['20 50 72 74 65 76 78 5A 2A 08 06 15 04 02','23 32 42 53 44 34', '27 36 46 57 48 38'],
  ['10 50 72 78 5A 2A 08 05 23 43 54 53 42 12', '26 35 45 56 57 48 38 27'],
].map(([outer,...holes])=>{
  const path = codes => codes.split(' ').map(([x,y])=>new THREE.Vector2(parseInt(x,16)-3.5,parseInt(y,16)-5))
  const shape = new THREE.Shape(path(outer))
  for(const hole of holes) shape.holes.push(new THREE.Path(path(hole)))
  return new THREE.ShapeGeometry(shape)
})

function numberPlate(m, number, z) {
  const x = 2.82, y = 1.974
  const digits = String(number)
  m.block(ink,x,y-.339,z-.068,.058,.422,.083)
  m.block(ivory,x,y,z,.675,.542,.073)
  m.block(ink,x,y,z,.631,.499,.082)
  for (let i=0; i<digits.length; i++){
    const u = x + (i-(digits.length-1)/2)*.263
    m.part(glyphs[digits[i]],0xffffff,u,y,z+.048,.034,.037,1)
    m.part(glyphs[digits[i]],0xffffff,2*x-u,y,z-.048,.034,.037,1,0,0,PI)
  }
}

// Each pole is a rigid rod with two ground contacts. Apply impulses at the
// ends independently so an off-centre hit produces a rocking, bouncing rail.
function looseRail(group, y, z, c, a, pattern) {
  const model = new Model()
  rail(model,0,0,c,a,pattern)
  const mesh = model.mesh()
  mesh.name = 'rail'
  group.add(mesh)
  const half = 2.133, radius = .057, inertia = half*half/3
  let elapsed, vy, vz, rollRate, yawRate
  function reset() {
    mesh.position.set(0,y,z)
    mesh.rotation.set(0,0,0,'YXZ')
    elapsed = null
  }
  reset()
  function knock(speed,side,delay) {
    if (elapsed !== null) return
    elapsed = -delay
    vy = -.7
    vz = -THREE.MathUtils.clamp(speed*.397,2.5,4.7)
    rollRate = -.15 - side*.91
    yawRate = .08 + side*.49
  }
  function update(dt) {
    if (elapsed === null || elapsed >= 2.6) return
    elapsed += dt
    if (elapsed <= 0) return
    let left = Math.min(dt,elapsed,.2)
    const p = mesh.position, r = mesh.rotation
    while (left > 0) {
      const t = Math.min(left,1/90)
      left -= t
      vy -= t*9.81
      p.y += t*vy
      p.z += t*vz
      r.z += t*rollRate
      r.y += t*yawRate
      for (const x of [-half,half]){
        const bottom = p.y + x*Math.sin(r.z) - radius
        if (bottom >= 0) continue
        p.y -= bottom
        const lever = x*Math.cos(r.z)
        const speed = vy+lever*rollRate
        if(speed < 0){
          const impulse = -(speed < -.3 ? 1.39 : 1)*speed/(1 + lever*lever/inertia)
          vy += impulse
          rollRate += impulse*lever/inertia
          vz *= .80
          yawRate *= .85
        }
      }
    }
    if (elapsed >= 2.6) {
      p.y = radius
      r.z = 0
    }
  }
  return { mesh, knock, update, reset }
}

export function createFence({number = 1, height = 1.55, spread = 0} = {}) {
  const group = new THREE.Group()
  group.name = 'Fence ' + number
  const [main, accent, style, base, bloom] = designs[(number-1)%designs.length]
  const model = new Model(), contact = new Model()
  let seed = number
  const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296)
  const front = spread*.5
  const top = height-.057
  const pattern = (number-1)%3
  const loose = []
  const lines = spread ? [front,-front] : [0]

  for (const z of lines){
    const approach = z === front
    for(const side of [-1,1]){
      const x = side*postX
      post(model,x,z,height+.385,main,accent,approach)
      for (const y of approach ? [top,top-.339,top-.666] : [top]){
        // Painted steel cups underneath the rails.
        model.block(ink,side*2.14,y-.065,z,.038,.174,.113)
        model.block(ink,side*2.084,y-.066,z,.112,.026,.136)
      }
      contact.block(0, x,.006,z,.452,.004,.918)
      if(approach) {
        wing(model,side,z,main,accent,style)
        garden(model,side*2.846,z+.362,1.16,bloom,random)
        contact.block(0,side*2.87,.006,z+.224,1.196,.004,.836)
      }
    }
    loose.push(looseRail(group,top,z,main,accent,pattern))
  }
  numberPlate(model,number,front+.125)
  filler(model,front,main,accent,base,bloom,random)
  rail(model,top-.339,front,main,accent,pattern)
  rail(model,top-.666,front,main,accent,pattern)
  rail(model,.069,front+.305,main,accent,pattern)
  contact.block(0,0,.006,front+.202,4.264,.004,.454)

  const body = model.mesh(), ao = contact.mesh(shade)
  group.add(body,ao)

  return {
    group,
    knock(speed, side=0){
      const offset = THREE.MathUtils.clamp(side,-1,1)
      loose[0].knock(speed,offset,0)
      loose[1]?.knock(speed,offset,spread/Math.max(4,speed))
    },
    update(dt){ for(const rail of loose) rail.update(dt) },
    reset(){ for(const rail of loose) rail.reset() },
    dispose(){
      for (const mesh of group.children) mesh.geometry.dispose()
      group.removeFromParent()
    },
  }
}
