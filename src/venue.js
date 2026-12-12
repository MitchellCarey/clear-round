import * as THREE from 'three'

const TAU = Math.PI * 2
const { sin, cos } = Math
const ivory = 0xfff7e5
const chalk = 0xfffef6
const gold = 0xe8ad47
const slate = 0x435275
const deep = 0x243256
const pine = 0x15534e
const leaf = 0x528433
const soil = 0x75513b

// Work in metres, using +Z as the front of each stand, building or tree.
// Each static section becomes one draw call with no per-prop scene nodes.
class Section {
  positions = []
  colors = []
  colorsByHex = new Map()

  constructor(shadowMap) {
    this.shadowMap = shadowMap
    this.at(0, 0, 0)
  }

  at(x, y, z, heading = 0, scale = 1) {
    this.x = x
    this.y = y
    this.z = z
    this.c = cos(heading)*scale
    this.s = sin(heading)*scale
    this.scale = scale
  }

  shadow(x,z,w,d,height=0,intensity=.58) {
    const u = this.x+x*this.c+z*this.s + height*.74
    const v = this.z+z*this.c-x*this.s - height*.46
    if (Math.abs(this.s)>.5) this.shadowMap(u,v,d,w,intensity)
    else this.shadowMap(u,v,w,d,intensity)
  }

  rgb(hex, gain = 1) {
    if (typeof hex !== 'number') return gain===1 ? hex : hex.clone().multiplyScalar(gain)
    let color = this.colorsByHex.get(hex)
    if (!color) {
      color = new THREE.Color(hex)
      this.colorsByHex.set(hex, color)
    }
    return gain === 1 ? color : color.clone().multiplyScalar(gain)
  }

  point([x, y, z], color) {
    this.positions.push(this.x + x * this.c + z * this.s, this.y + y * this.scale, this.z + z * this.c - x * this.s)
    const { r, g, b } = this.rgb(color)
    this.colors.push(r, g, b)
  }

  tri(a, b, c, color, cb = color, cc = color) {
    this.point(a, color)
    this.point(b, cb)
    this.point(c, cc)
  }

  quad(a, b, c, d, color, top = color) {
    this.tri(a, b, c, color, color, top)
    this.tri(c, d, a, top, top, color)
  }

  panel(x, y, z, w, h, color) {
    this.quad([x - w/2, y, z], [x + w/2, y, z], [x + w/2, y + h, z], [x - w/2, y + h, z], color)
  }

  // Heights are measured from the base. An optional taper creates hipped roofs.
  block(x, y, z, w, h, d, color, wt = w, dt = d, bottom = false) {
    const a = [x-w/2, y, z+d/2], b = [x+w/2, y, z+d/2]
    const c = [x+w/2, y, z-d/2], e = [x-w/2, y, z-d/2]
    const A = [x-wt/2, y+h, z+dt/2], B = [x+wt/2, y+h, z+dt/2]
    const C = [x+wt/2, y+h, z-dt/2], E = [x-wt/2, y+h, z-dt/2]
    this.quad(a,b,B,A,color)
    this.quad(b,c,C,B,color)
    this.quad(c,e,E,C,color)
    this.quad(e,a,A,E,color)
    if (wt && dt) this.quad(A,B,C,E,color)
    if (bottom) this.quad(e,c,b,a,color)
  }

  ring(x, y, z, rx, rz, n, phase = 0) {
    return Array.from({length:n}, (_,i) => [x+rx*sin(TAU*i/n+phase), y, z+rz*cos(TAU*i/n+phase)])
  }

  bridge(a,b,color,top = color) {
    for (let i=0; i<a.length; i++) {
      const j = (i+1)%a.length
      this.quad(a[i],a[j],b[j],b[i],color,top)
    }
  }

  cap(ring, center, color, tip = color) {
    for (let i=0; i<ring.length; i++) this.tri(ring[i],ring[(i+1)%ring.length],center,color,color,tip)
  }

  // Small faceted masses of foliage with deep undersides and sunlit tips.
  crown(x,y,z,w,h,d,color,n = 6) {
    const shade = this.rgb(color,0.47)
    const ring = this.ring(x,y-h*0.07,z,w,d,n,x)
    const high = this.ring(x-w*.13,y+h*.6,z,w*.72,d*.72,n,x+.4)
    this.cap([...ring].reverse(),[x,y-h,z],shade,this.rgb(color,.18))
    this.bridge(ring,high,shade,color)
    this.cap(high,[x+w*.08,y+h,z],color,this.rgb(color,1.4))
  }

  mesh(material, name) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions,3))
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors,3))
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, material)
    mesh.name = name
    return mesh
  }
}

// Bake soft tree and building shadows into one small map, instead of adding
// the entire estate to the moving horse's shadow pass.
function makePasture(scene,random) {
  const side = 512, span = 306
  const data = new Uint8Array(side*side*4).fill(255)
  const map = new THREE.DataTexture(data,side,side)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const surface = new Section()
  hills(surface,random)
  const mesh = surface.mesh(new THREE.MeshLambertMaterial({map,vertexColors:true}),'Pasture')
  const uv = []
  for(let i = 0; i<surface.positions.length; i+=3) {
    uv.push(.5+surface.positions[i]/span,.5+surface.positions[i+2]/span)
  }
  mesh.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  scene.add(mesh)
  return (x,z,w,d,amount) => {
    const cx = (.5+x/span)*side
    const cy = (.5+z/span)*side
    const rx = w*side/span+1
    const ry = d*side/span+1
    const xe = Math.min(side-1,cx+rx)
    const ye = Math.min(side-1,cy+ry)
    for(let j=Math.max(0,Math.floor(cy-ry));j<=ye;j++) {
      for(let i=Math.max(0,Math.floor(cx-rx));i<=xe;i++) {
        const edge = 1-((i-cx)/rx)**2-((j-cy)/ry)**2
        if(edge<=0)continue
        const k = (j*side+i)*4
        const a = amount*Math.min(1,edge*2.6)
        data[k] = Math.min(data[k],255-252*a)
        data[k+1] = Math.min(data[k+1],255-225*a)
        data[k+2] = Math.min(data[k+2],255-128*a)
      }
    }
  }
}

function meadow(x,z) {
  const inland = Math.max(Math.abs(x)-58,Math.abs(z)-74,0)
  const start = Math.min(1,inland/25)
  const pasture = Math.max(0,Math.min(1,(-z-78)/17)) * Math.max(0,1-(x/62)**2)
  return start * (-5.3*pasture + inland*.13 + 3.8 + 2.1*sin(x*.069+z*.038)+1.6*sin(z*.121-x*.043))
}

function hills(s,random) {
  // The field starts just under the edge of the grass arena. The first three
  // rings stay level for the promenade, tents and grandstands.
  const n = 128
  const rings = [0,5,12,20,29,41,55,77,103,135,171]
  const colors = [0x588842,0x68a947,0x9fc761,0x69aa4a,0x97ca59,0x68ab51,0x579c5b,0x3a8465,0x256172,0x214d61,0x38546f]
  let last
  rings.forEach((offset,j) => {
    const ring = []
    for(let i=0;i<n;i++) {
      const a = i*TAU/n
      const ex = Math.sign(sin(a))*Math.min(1,Math.abs(sin(a))*Math.SQRT2)
      const ez = Math.sign(cos(a))*Math.min(1,Math.abs(cos(a))*Math.SQRT2)
      const jitter = j > 3 ? (random()-.5)*Math.min(22,offset*.32) : 0
      const x = 45.75*ex + sin(a)*(offset+jitter)
      const z = 64.75*ez + cos(a)*(offset+jitter)
      const rise = Math.max(0,offset-64)
      const y = meadow(x,z)-.025 + rise*(.02+.051*sin(a*11+j*.54)+.031*cos(a*21-j))
      ring.push({p:[x,y,z],c:s.rgb(colors[j],.92+.08*sin(a*13+j*1.5)+.11*random())})
    }
    if (last) for (let i=0;i<n;i++) {
      const k = (i+1)%n
      const a=last[i], b=last[k], c=ring[k], d=ring[i]
      s.tri(a.p,c.p,b.p,a.c,c.c,b.c)
      s.tri(a.p,d.p,c.p,a.c,d.c,c.c)
    }
    last = ring
  })
}

function mountains(s, random) {
  // Several offset, broken ridgelines, lower across the chateau vista.
  const n = 184
  let last
  for (let j=0;j<=5;j++) {
    const ring = []
    for (let i=0;i<n;i++) {
      const a = (i + .8*(random()-.5))*TAU/n
      const radius = 162 + j*21 + random()*13
      const t = j/5
      const north = Math.max(0,-cos(a))**18
      const height = 29 - north*16 + 7*sin(7*a) + 6*cos(19*a+.8) + 3*sin(37*a) + 3*random()
      const y = t*height + 7*sin(a*8+j/3) + 4*cos(a*35+j*.4) + 3*random() + t*random()*2
      ring.push({p:[radius*sin(a), y, radius*cos(a)],c:j<2?0x1a4563:j<4?0x2c4e76:0x496486})
    }
    if(last) for(let i=0;i<n;i++) {
      const k = (i+1)%n
      const a=last[i], b=last[k], c=ring[k], d=ring[i]
      s.tri(a.p,c.p,b.p,a.c,c.c,b.c)
      s.tri(a.p,d.p,c.p,a.c,d.c,c.c)
    }
    last = ring
  }
}

function oak(s,x,y,z,h,random) {
  const c = [0x80b749,0x8cbc47,0x9dbc4d,0x52aa4d,0x70b95a][Math.floor(random()*5)]
  const w = h*(.32+random()*.15)
  s.shadow(x,z,w*.74,w*.5,.32,.67)
  s.shadow(x,z,w*1.25,w*1.16,h*.61)
  s.block(x,y-1,z,h*.077,h*.79,h*.081,soil,h*.051,h*.048)
  for(const side of [-1,1]) {
    const joint=s.ring(x,y+h*.29,z,.035*h,.031*h,4)
    const end=s.ring(x+side*w*.59,y+h*.562,z+w*.29,.019*h,.022*h,4)
    s.bridge(joint,end,soil)
  }
  s.crown(x,y+h*.72,z,w*.92,h*.35,w*.82,c,7)
  s.crown(x+w*.63,y+h*.61,z+w*.31,w*.6,h*.25,w*.6,s.rgb(c,.91),5)
  s.crown(x-w*.57,y+h*.54,z+w*.29,w*.7,h*.23,w*.63,s.rgb(c,.83),5)
  s.crown(x-w*.54,y+h*.78,z+w*.32,w*.52,h*.177,w*.49,s.rgb(c,1.07),5)
  s.crown(x+w*.04,y+h*.665,z+w*.61,w*.58,h*.21,w*.41,s.rgb(c,.95),5)
}

function poplar(s,x,y,z,h,random) {
  const c = [0x749e3e,0x51913b,0x406b35,0x4f893d][Math.floor(random()*4)]
  const w = h*(.09 + random()*.036)
  s.shadow(x,z,w*1.35,w*1.45,0,.69)
  s.shadow(x,z,w*1.6,w*1.9,h*.25)
  s.shadow(x,z,w*1.54,w*1.73,h*.47)
  s.block(x,y-1.12,z,.25,h*.38,.23,soil)
  const a=s.ring(x,y+h*.21,z,w*.81,w*.83,6,z)
  const b=s.ring(x,y+h*.48,z,w,w,6,z+.45)
  const d=s.ring(x-.08,y+h*.82,z,w*.61,w*.59,6,z+.8)
  s.bridge(a,b,s.rgb(c,.38),s.rgb(c,.76))
  s.bridge(b,d,s.rgb(c,.76),c)
  s.cap(d,[x,y+h,z],c,s.rgb(c,1.2))
  s.cap(a.reverse(),[x,y+h*.12,z],s.rgb(c,.38))
}

function distantWoods(s,random) {
  // Broad drives of trees separated by open pasture.
  for(let i=0;i<420;i++) {
    const a = (i+random())*TAU/420
    const r = 96 + 95*random() + 18*cos(a*9)
    const x = sin(a)*r, z = cos(a)*r
    const y = meadow(x,z)-1.8
    if((z < -65 && z > -137 && x> -40 && x<35) || y<.1) continue
    const h = 5+random()*8
    const color = [0x2b6549,0x508344,0x4f7d36,0x31684c,0x447335][Math.floor(random()*5)]
    const w = h*(.15+random()*.11)
    s.shadow(x,z,w*1.35,w*1.48,h*.19)
    for(let j=0;j<3;j++) {
      const r = w*(1-j*.16)
      const ring = s.ring(x,y+h*(.28+j*.18),z,r,r,5,a+j)
      s.cap(ring,[x,y+h*(.71+j*.15),z],s.rgb(color,.56+.21*j),s.rgb(color,1.14))
      if(j===0) s.cap(ring.reverse(),[x,y-2,z],color,s.rgb(color,.18))
    }
  }
}

function chateau(s) {
  s.at(2.4,5.21,-124,-.15,.824)
  s.shadow(0,0,19,8)
  const butter = 0xffdcad
  const window = (x,y,z,w,h) => {
    s.panel(x,y-.12,z,w+.24,h+.29,ivory)
    s.panel(x,y,z+.025,w,h,deep)
    s.panel(x,y,z+.035,.062,h,0xcecbc2)
    s.panel(x,y+h*.63,z+.04,w,.065,0xcecbc2)
  }
  const dormer = (x,y,z) => {
    s.block(x,y,z,.93,1,.85,ivory)
    s.block(x,y+1,z,1.2,.45,1,slate,.08,.4)
    s.panel(x,y+.14,z+.44,.56,.78,0x303544)
  }

  s.block(0,-3,0,30,3.35,11,0xdec7a6)
  s.block(0,0,0,24,7.2,6,butter)
  s.block(0,.23,0,24,.55,6.22,ivory)
  s.block(0,3.65,0,24,.2,6.22,ivory)
  s.block(0,7.02,0,24,.33,6.25,ivory)
  s.block(0,7.35,0,24,2.7,6.78,slate,21,3)
  for(const side of [-1,1]) {
    for(let i=0;i<3;i++) {
      const u = (3.75+i*1.92)*side
      window(u,1.12,3.04,.89,2.04)
      window(u,4.42,3.04,.86,1.89)
      dormer(u,7.42,2.77)
    }
    s.block(7*side,9.5,-.1,.9,1.72,.73,butter)
    s.block(7*side,11.15,-.1,1.06,.18,.95,ivory)

    const x = side*11.24
    s.block(x,0,0,5.2,9.5,7,butter)
    for(const y of [.18,3.55,6.54,9.29]) s.block(x,y,0,5.5,.26,7.34,ivory)
    for(const dx of [-2.38,2.38]) s.block(x+dx,0,3.5,.44,9.5,.17,ivory)
    s.block(x,9.51,0,5.87,3.4,7.62,slate,2.98,3.76)
    s.block(x,12.91,0,3.12,.16,3.85,deep)
    s.block(x,13.03,0,.11,1,.11,gold)
    s.crown(x,14.1,0,.18,.31,.18,gold,5)
    for(const dx of [-.96,.96]) {
      for(const y of [1.02,4.22,7.2]) window(x+dx,y,3.53,.94,1.76)
      dormer(x+dx,9.71,3.35)
    }
  }
  s.block(0,0,3,5.8,8.2,1.5,ivory)
  s.block(0,8.2,3,6.15,1.9,1.78,slate,.04,1.43)
  s.tri([-2.96,8,3.9],[2.96,8,3.9],[0,9.98,3.9],ivory)
  s.block(0,7.88,3.6,6.12,.31,1.2,butter)
  s.panel(0,.26,3.79,4.7,3.4,deep)
  for(const x of [-1.72,0,1.72]) window(x,4.51,3.8,1.1,2.21)
  for(const x of [-2.58,-.81,.81,2.58]) s.block(x,0,4.01,.3,3.85,.34,ivory)
  s.block(0,3.83,3.97,5.94,.31,1.07,chalk)
  for (const side of [-1,1]) for (let i = 0;i<4;i++) {
    const x = side*(15.4+i*2.87)
    s.block(x,-1.3,0,2.6,1.91,1.18,0x396733)
    s.crown(x,1.1,0,.83,1.37,.83,0x5d8c33)
  }
}

function lodge(s,x,z,rot) {
  s.at(x,meadow(x,z),z,rot)
  s.shadow(0,0,6,5,.4)
  s.block(0,-4,0,8,8.8,5.1,0xffe3b4)
  s.block(0,4.8,0,8.9,2.47,6,0xb65637,7.8,.15)
  s.block(-2.5,5,0,.8,2.81,.76,0xffe5b6)
  for(const dx of [-3,-1,1,3]) {
    s.panel(dx,2.58,2.57,1.17,1.52,0x234c46)
    s.panel(dx,.48,2.58,1.17,1.52,0x234c46)
    s.panel(dx,2.52,2.6,1.37,.12,ivory)
  }
  s.block(0,2.292,2.56,7.82,.28,.68,soil)
  for(const side of [-1,1]) {
    for(const dz of [-1,1]) {
      s.block(side*4,2.56,dz,.12,1.58,.84,deep)
      s.block(side*4,.48,dz,.12,1.58,.84,deep)
    }
  }
}

function estate(s,random) {
  mountains(s,random)
  distantWoods(s,random)
  for(const [x,z,rot] of [[-55,-104,.66],[-66,-112,.5],[81,-8,-1.45],[97,1,-1],[14,110,3.14],[-6,112,3.65],[-100,45,1.9]]) lodge(s,x,z,rot)
  chateau(s)
  s.at(0,0,0)
  for (const [x,z,h] of [[-36,-88,10],[-39,-82,11],[-13.5,-111,5.6],[-11.9,-109,6.3],[26,-106,10],[29,-105,12],[32,-110,7.8]]) {
    poplar(s,x,meadow(x,z)-.72,z,h,random)
  }
  for(let i=0;i<21;i++) {
    const x = i*2.8-37
    const z = -100+4.3*sin(i*.19)
    const w = 1.8+.66*sin(i*2)
    const h = 1.3+.34*cos(i*1.74)
    if(i>11 && i<14) continue
    s.crown(x,meadow(x,z),z,w,h,w,0x4a862a)
    s.shadow(x,z,w,w)
  }
  for(const [x,z,h] of [[-40,-84,9],[-45,-89,12],[-33,-109,5.65],[-15,-110,4.1],[24,-92,7.42],[19,-96,5],[35,-102,11],[13,-106,4]]) {
    oak(s,x,meadow(x,z)-.6,z,h,random)
  }
}

const coats = [0xffedd4,0xf5ead5,0x7874a4,0x3b90b8,0x366588,0xe38048,0xffebbf,0x8fbd9b,0xc34f51,0xffcf66,0x336975,0xf98b8c]
const faces = [0xd49d78,0xf0bf98,0x8f5c42,0xf4c79a,0xc07d4f]
const hair = [0x31251f,0x936044,0x5e3d2f,0xc3915e]

function fan(s,x,y,z,random,shade = 1) {
  const pick = palette => s.rgb(palette[Math.floor(random()*palette.length)],shade)
  const top = y+.438 + random()*.18
  const coat = pick(coats)
  s.block(x,y,z,.43,top-y-.12,.27,coat,.49,.31)
  // The arms and lap are only visible from the front rows.
  for(const hand of [-1,1]) {
    const u=x+hand*.218
    s.quad([u-.063,y+.065,z+.19],[u+.063,y+.065,z+.19],[u+.046,top-.105,z+.117],[u-.046,top-.105,z+.117],coat,coat.clone().multiplyScalar(.76))
  }
  s.block(x,top-.12,z,.49,.145,.31,coat,.25,.23)
  const skin = pick(faces)
  const chin=s.ring(x,top+.037,z+.021,.103,.102,5)
  const brow=s.ring(x,top+.21,z,.14,.137,5)
  s.bridge(chin,brow,skin)
  if(random()<.28) {
    s.block(x,top+.219,z,.43,.047,.43,pick([ivory,ivory,0xffd495,slate]))
    s.block(x,top+.26,z,.28,.107,.28,ivory,.22,.21)
  } else {
    const tint = pick(hair)
    const hairline=s.ring(x,top+.191,z-.018,.157,.159,5)
    const crown=s.ring(x+.024,top+.289,z-.021,.117,.121,5)
    s.bridge(hairline,crown,tint)
    s.cap(crown,[x,top+.32,z],tint)
    s.cap(hairline.reverse(),[x,top-.014,z-.109],tint)
  }
}

function pavilion(s,x,w,y,z,height,trim,flags) {
  const front = z+3.51
  const roof = y+height
  for(const side of [-1,1]) {
    for (const row of [-1,1]) s.block(x+side*(w/2-.23),y,z+row*3.15,.104,height,.104,ivory)
  }
  // A folded canvas marquee, contrasting valance and a gold finial.
  s.block(x,roof-.32,z,w,.4,7,ivory,w,7,true)
  s.block(x,roof-.44,z,w+.012,.16,7.012,trim)
  s.block(x,roof,z,w,.78,7,ivory,w*.47,3.12)
  s.block(x,roof+.78,z,w*.47,1.57,3.12,chalk,.11,.11)
  s.block(x,roof+2.31,z,.083,.94,.083,gold)
  for(let i=0;i<9;i++) {
    const u = x-w/2+w*i/9
    s.tri([u,roof-.31,front],[u+w/18,roof-.56,front],[u+w/9,roof-.31,front],ivory)
  }
  flags.push([x,roof+3.22,z,trim,1.56])
}

function gallery(s,x,count,trim,random,flags) {
  const span = count*9
  // Seating rises back in five terraces. A central aisle and the end caps
  // break up the crowd, keeping the field of spectators legible at distance.
  s.shadow(x,-6,span*.66,6.1,1,.74)
  s.block(x,-.01,-6,span,.75,6.7,deep)
  s.block(x,0,-8.4,span,3.23,1.1,trim)
  for(const side of [-1,1]) {
    s.block(x+side*(span/2-.11),.18,-6,.2,2.1,6.7,trim)
    s.block(x+side*(span/2-.11),2.28,-6,.25,.13,6.7,ivory)
  }
  for (let row=0;row<5;row++) {
    const z = -3.3-row*1.04
    const y = .47+row*.51
    s.block(x,y,z-.31,span-.28,.6,1.2,row%2?0x756856:0x8e816a)
    for (let i=0;i<count*12;i++) {
      if(i%12===0 || random()<.13) continue
      fan(s,x-span/2+i*.75+random()*.14,y+.57,z,random,row>1?.82:1)
    }
  }
  for (let i=0;i<count;i++) {
    const u=x-span/2+i*9+4.5
    pavilion(s,u,8.99,.4,-6,5.5,trim,flags)
    s.block(u,.14,-2.56,8.93,1.22,.23,trim)
    for (const side of [-1,1]) s.block(u+side*4.41,0,-2.54,.19,1.72,.32,ivory)
    s.block(u,1.38,-2.52,8.91,.08,.32,ivory)
    s.panel(u,1.1,-2.435,8.68,.046,gold)
    s.panel(u,.36,-2.435,8.68,.046,gold)
    for(const offset of [-.45,0,.45]) {
      const cx=u+offset, r=offset===0?.28:.17
      s.quad([cx-r,.735,-2.43],[cx,.735-r,-2.43],[cx+r,.735,-2.43],[cx,.735+r,-2.43],gold)
    }
  }
}

function flowerBed(s,x,w,random) {
  const flower = [0xff636d,0xffc037,0xe34764,0xfaf1ed,0xcb77c3][Math.floor(random()*5)]
  s.shadow(x,-.85,w*.6,.75,.24,.65)
  s.block(x,0,-.85,w,.26,.88,soil)
  s.block(x,.21,-.86,w,.5,.86,0x376b31,w-.14,.72)
  for(let i=0;i<w*2.8;i++) {
    const xx=x-w/2+.16+i*.34
    const y=.77+random()*.17
    s.crown(xx,y,-.77,.3,.24,.34,leaf,4)
    for(const side of [-1,1]) {
      const u=xx+side*.13
      const tint = random()>.85?ivory:flower
      const petal=s.ring(u,y+.148,-.63,.155,.134,5,y)
      s.cap(petal,[u,y+.31,-.65],tint)
      s.cap(petal.reverse(),[u,y+.04,-.66],tint)
    }
  }
}

function perimeter(s,width,random) {
  for(const y of [.44,.92]) s.block(0,y,0,width,.128,.089,chalk,width,.089,true)
  const count = Math.round(width/3.18)
  for(let i=0;i<count;i++) {
    const x=i*width/count-width/2
    s.block(x,-.05,0,.175,1.25,.175,ivory)
    s.block(x,1.2,0,.197,.096,.197,chalk,.072,.072)
  }
  // Leave the central stretch behind the horse portrait uncluttered.
  for(let x=-width/2+5;x<width/2-3;x+=9.42) {
    const planting = s.z===-65 && x > -24 && x< -20 ? x-4.1 : x
    flowerBed(s,planting,3.57,random)
  }
}

function flagCloth(flags,random) {
  const s = new Section()
  const weights = []
  for(const [x,y,z,color,width] of flags) {
    const h=width*.54
    const phase = random()*TAU
    let a=[x,y-h,z], b=[x,y,z]
    for(let i=1;i<=9;i++) {
      const u = i/9
      const c = [x+u*width*.87,y-h*(.98-u*.24),z-u*width*.49]
      const d = [c[0],y-h*(u*.24),c[2]]
      s.quad(a,c,d,b,i===8 ? gold : color)
      for(const w of [i-1,i,i,i,i-1,i-1]) weights.push(w/9,phase)
      a=c
      b=d
    }
  }
  const clock = {value:0}
  const mat = new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide})
  mat.onBeforeCompile = shader => {
    shader.uniforms.venueTime = clock
    shader.vertexShader = 'attribute vec2 flutter; uniform float venueTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float angle = flutter.x*6. - venueTime*4.8 + flutter.y;
      transformed.z += flutter.x * (sin(angle)*.183 + cos(angle*1.75)*.074);
      transformed.y += flutter.x * (.061*sin(angle*.7)-.11);
    `)
  }
  const mesh = s.mesh(mat,'Silk pennants')
  mesh.geometry.setAttribute('flutter',new THREE.Float32BufferAttribute(weights,2))
  return { mesh, clock }
}

const sides = [
  [0,-65,0,92],
  [46,0,-Math.PI/2,130],
  [0,65,Math.PI,92],
  [-46,0,Math.PI/2,130]
]

function promenade(scene,mat,shadow,index,random) {
  const s = new Section(shadow)
  const flags = []
  const [x,z,angle,width] = sides[index]
  s.at(x,0,z,angle)
  perimeter(s,width,random)
  // Keep the big spectator batches separate so Three can cull entire
  // grandstands as the rider turns, even when the rail is visible.
  const stands = index===0 ? [[31,2,pine]] :
    index===2 ? [[0,4,deep]] : [[-25,3,deep],[20,4,pine]]
  for(const [u,count,tint] of stands) {
    const stand = new Section(shadow)
    stand.at(x,0,z,angle)
    gallery(stand,u,count,tint,random,flags)
    scene.add(stand.mesh(mat,'Grandstand'))
  }
  const trees=index===0 ? [-43,-39,-35,17,21,32,43] :
    index===2 ? [-43,-39,-34,-30,-26,-21,21,28,34,38,42] :
      [-60,-56,-51,-48,-42,-38,-31,-15,-10,-6,-2,4,22,37,43,46,52,57,62]
  for(const [i,u] of trees.entries()) {
    const tree = i%5 < 2 ? poplar : oak
    const dz = i%4===1 ? -11 : -15-random()*5
    const h = tree===poplar?11+6*random():8+6*random()
    tree(s,u,-.65,dz,h,random)
  }
  for (const u of [-width/2+2,width/2-2]) {
    s.block(u,0,-1.7,.077,6.31,.077,ivory)
    s.block(u,6.31,-1.7,.12,.14,.12,gold)
    flags.push([u,6.28,-1.7,pine,2.3])
  }
  scene.add(s.mesh(mat,'Promenade '+index))
  // Convert local pole heads to world space, so the wind is consistent.
  return flags.map(([u,y,v,c,w])=>[x+u*s.c+v*s.s,y,z+v*s.c-u*s.s,c,w])
}

export function createVenue(scene) {
  let seed = 19272
  const random = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
    return seed/4294967296
  }
  const mat = new THREE.MeshLambertMaterial({vertexColors:true})
  const shadow = makePasture(scene,random)
  const back = new Section(shadow)
  estate(back,random)
  scene.add(back.mesh(mat,'Alpine estate'))
  const flags = []
  for(let i=0;i<sides.length;i++) {
    flags.push(...promenade(scene,mat,shadow,i,random))
  }
  const {mesh,clock} = flagCloth(flags,random)
  scene.add(mesh)
  return {
    update(timeInSeconds) {
      clock.value = timeInSeconds
    }
  }
}
