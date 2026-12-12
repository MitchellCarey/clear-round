import * as THREE from 'three'

const TAU = Math.PI * 2
const { sin, cos } = Math
const ivory = 0xfff7e5
const chalk = 0xfffef6
const gold = 0xe8ad47
const slate = 0x435275
const deep = 0x243256
const pine = 0x15534e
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

  tree(kind,x,y,z,w,h,color) {
    this.shadowMap.tree(kind,this.x+x*this.c+z*this.s,this.y+y*this.scale,
      this.z+z*this.c-x*this.s,w*this.scale,h*this.scale,color)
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

  // Finials at the tops of the towers.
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
  // Variation in grass strength and density breaks up the distant pasture.
  for(let j=0;j<side;j++) for(let i=0;i<side;i++){
    const k=(j*side+i)*4
    const q=sin(.11*i+.31*j)*sin(.059*j-.018*i)
    const shade=203+32*random()+17*q+8*sin(.069*i+.08*j)
    data[k]=shade
    data[k+1]=shade*.95+6
    data[k+2]=shade*.79+37
  }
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
  // The field starts just under the edge of the sand arena. The first three
  // rings stay level for the promenade, tents and grandstands.
  const n = 128
  const rings = [0,5,12,20,29,41,55,77,103,135,171]
  const colors = [0x4f7136,0x608237,0x87a64d,0x738b3a,0x8a9e49,0x60823c,0x557743,0x486244,0x3e5c58,0x284251,0x354057]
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
  const n = 372
  let last
  for (let j=0;j<=5;j++) {
    const ring = []
    for (let i=0;i<n;i++) {
      const a = (i + .55*(random()-.5))*TAU/n
      const radius = 162 + j*21 + random()*13
      const t = j/5
      const north = Math.max(0,-cos(a))**18
      const height = 24 - north*12 + 7*sin(7*a) + 6*cos(19*a+.8) + 3*sin(37*a) + 3*random()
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

// Distant trees use upright, camera-facing cutouts with individual branches
// and sunlit clusters. Bake the variations once into a small texture atlas.
function treeLine(scene) {
  const width=1024, height=512
  const atlas=new Uint8Array(width*height*4)
  let seed=42719
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  // Sprays are built up from the shadowed twigs out to the upper leaflets.
  function fleck(x,y,r,h,red,green,blue) {
    const xl=Math.max(0,Math.round(x-r)), xr=Math.min(width-1,Math.round(x+r))
    const yl=Math.max(0,Math.round(y-h)), yr=Math.min(height-1,Math.round(y+h))
    for(let j=yl;j<=yr;j++)for(let i=xl;i<=xr;i++) {
      if(((x-i)/r)**2+((y-j)/h)**2>1) continue
      const ix=(j*width+i)*4
      const k=.83+.26*rand()+.12*(j-y)/h
      atlas[ix]=Math.min(255,k*red)
      atlas[ix+1]=Math.min(255,k*green)
      atlas[ix+2]=Math.min(255,k*blue)
      atlas[ix+3]=255
    }
  }
  function twig(ax,ay,bx,by,r,gain) {
    const count=Math.ceil(Math.hypot(ax-bx,ay-by))
    for(let j=0;j<count;j++) {
      const t=j/count
      const dx=(1-t)*ax+t*bx+.24*sin(t*10)
      const dy=(1-t)*ay+t*by
      const size=r*(1-t*.65)+.25
      fleck(dx,dy,size,size,78*gain,61*gain,48*gain)
    }
  }
  // Patches of foliage have soft internal shading and broken edges.
  function spray(x,y,w,h,gain,evergreen=false) {
    const red=evergreen?50:97, green=evergreen?83:119, blue=evergreen?63:49
    fleck(x,y,w*.77,h*.73,red*gain*.59,green*gain*.66,blue*gain*.8)
    const count=Math.round(w*h*.92)
    for(let j=0;j<count;j++){
      const a=rand()*TAU, d=Math.sqrt(rand())
      const dx=cos(a)*d,dy=sin(a)*d
      const light=(.88+.38*(dy-dx*.65)+.78*(rand()-.42))*gain
      const size=rand()*1.1+.82
      fleck(x+w*dx,y+h*dy,size,evergreen?size*1.7:size*.82,
        red*light,green*light,blue*(light*.5+.55))
    }
  }

  // Broad deciduous trees in the foreground. Paint branches in depth order.
  for(let variant=0;variant<3;variant++){
    const x=128+variant*256, skew=rand()*13-6
    const clusters=[]
    twig(x,4,x+skew,162,8,.84)
    for(let j=0;j<38;j++) {
      const a=j*2.4, level=.5+.5*sin(a)
      const dx=cos(a)*80*(.32+.68*rand())
      const y=92+117*level+rand()*11
      const u=x+skew+dx, v=45+level*65
      twig(x+skew*.5,v,x+dx*.5,y*.81,3.3,.68)
      twig(x+dx*.5,y*.81,u,y,1.65,.92)
      clusters.push([u,y,level])
    }
    clusters.push([x+skew,151,.57],[x-15+skew,139,.55],[x+31,158,.62])
    for(const [u,y,l] of clusters){
      const light=.64+l*.47+(x-u)*.0022+rand()*.19
      for(let j=0;j<11;j++) {
        const a=rand()*TAU,d=rand()*20
        spray(u+cos(a)*d,y+sin(a)*d,10+rand()*12,9+rand()*11,light*(.63+j*.061))
      }
    }
  }
  for(let v=0;v<2;v++){
    const x=832+128*v
    twig(x,3,x,234,4,.82)
    for(let j=0;j<128;j++){
      const f=j/129, dx=sin(j*5)*(1-f**2)*34
      const y=35+f*203
      spray(x+dx,y,8+12*(1-f),13+rand()*10,.64+f*.43-dx*.008+rand()*.12)
    }
  }
  // Irregular conifer boughs, alternating shortened branches and longer ones.
  for(let v=0;v<4;v++){
    const x=64+128*v
    twig(x,266,x,502,4,.75)
    for(let j=0;j<33;j++){
      const f=j/33,h=301+f*204
      for(let sign=-1;sign<=1;sign+=2) {
        const span=(1-f)**.82*((v%2?29:32)+rand()*24)*(j%3===0?.62:1)
        const drop=span*(.3+.28*rand())
        const turn=rand()*5
        const light=.54+f*.31+rand()*.19-sign*.08
        for(let k=0;k<=span;k++){
          const a=k/span
          const u=x+k*sign
          const y=h-drop*a**.71+turn*a*a
          const b=(1-.69*a)*(1-f*.56)
          spray(u,y,1.5+rand()+b*4,2+rand()*4+b*6,light+a*.16,true)
        }
      }
    }
  }
  // Low shrubs in the château garden.
  for(let v=0;v<2;v++) {
    const x=640+256*v
    for(let i=0;i<180;i++) {
      const d=(rand()-.5)*205
      const t=i/180
      spray(x+d,282+(.2+.8*Math.sqrt(1-d*d/11200))*119*t,13+rand()*10,13+rand()*12,.56+.53*t)
    }
  }

  // Keep a transparent gutter where the two rows meet, including in mip levels.
  atlas.fill(0,252*width*4,260*width*4)
  const map=new THREE.DataTexture(atlas,width,height)
  map.colorSpace=THREE.SRGBColorSpace
  map.generateMipmaps=true
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearMipmapLinearFilter
  map.needsUpdate=true
  const xyz=[],uv=[],colors=[],offsets=[]
  function add(kind,x,y,z,w,h,tint) {
    const oak=kind===0,fir=kind===2,shrub=kind===3
    const sx=oak||shrub?256:128
    const startX=(oak?0:fir?0:shrub?512:768)+sx*Math.floor(rand()*(oak?3:fir?4:2))
    const startY=fir||shrub?256:0
    const flip=rand()>.5
    const color=new THREE.Color(tint).multiplyScalar(.90+rand()*.24)
    for(const [u,v] of [[0,0],[1,0],[1,1],[1,1],[0,1],[0,0]]) {
      xyz.push(x,y+v*h,z)
      offsets.push(w*(u-.5))
      colors.push(color.r,color.g,color.b)
      uv.push((startX+2+(flip?1-u:u)*(sx-4))/width,(startY+1+v*(shrub?184:254))/height)
    }
  }
  function finish() {
    const geo=new THREE.BufferGeometry()
    geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3))
    geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
    geo.setAttribute('branch',new THREE.Float32BufferAttribute(offsets,1))
    const mat=new THREE.MeshBasicMaterial({map,vertexColors:true,alphaTest:.34})
    mat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float branch;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 ray = cameraPosition - transformed;
        transformed.xz += branch * normalize(vec2(ray.z,-ray.x));
      `)
    }
    const mesh=new THREE.Mesh(geo,mat)
    mesh.name='Alpine woodlands'
    scene.add(mesh)
  }
  return {add,finish}
}

function oak(s,x,y,z,h,random) {
  const w=h*(.82+random()*.38)
  const tint=[0xd3e5ee,0xe3e5d7,0xa9d9d4,0xf1dfc1,0xc3d5d1][Math.floor(random()*5)]
  s.shadow(x,z,w*.38,w*.34,.32,.55)
  s.shadow(x,z,w*.54,w*.48,h*.61)
  s.tree(0,x,y-.65,z,w,h+.65,tint)
  s.tree(3,x+w*.08,y-.42,z+.4,w*.45,h*.22,0xbad3cc)
}

function poplar(s,x,y,z,h,random) {
  const w=h*(.22+random()*.105)
  s.shadow(x,z,w*.62,w*.65,0,.69)
  s.shadow(x,z,w*.68,w*.78,h*.25)
  s.shadow(x,z,w*.62,w*.77,h*.47)
  s.tree(1,x,y,z,w,h,random()<.5?0xcae6ca:0xdfe9cf)
}

function distantWoods(s,random) {
  // Cluster trees in groves, leaving open lanes through to the distant peaks.
  for(let i=0;i<265;i++) {
    const a=(i+random())*TAU/265
    const r=94+114*random()+12*cos(a*9)
    const count=3+Math.floor(random()*9)
    const width=8+random()*16
    for(let j=0;j<count;j++){
      const x=sin(a)*r + (random()-.5)*width
      const z=cos(a)*r + (random()-.5)*width
      const y=meadow(x,z)-2.9
      if(z < -65 && z > -143 && x > -40 && x < 35 || y<-.5) continue
      const h=4.5+random()*9
      const w=h*(.40+random()*.36)
      if(j%4===0) s.shadow(x,z,w,w,h*.19)
      s.tree(2,x,y,z,w,h,random()<.5?0xe0eeed:0xaabeca)
    }
  }
}

function chateau(s) {
  s.at(2.4,5.21,-124,-.15,.824)
  s.shadow(0,0,19,8)
  const butter = 0xe8d1ae
  const window = (x,y,z,w,h) => {
    const color=sin(x*33+y*11)>.66?0x506371:0x334758
    s.panel(x,y-.2,z,w+.32,h+.41,0xb89f85)
    s.panel(x,y-.12,z+.011,w+.24,h+.29,ivory)
    s.quad([x-w*.5,y,z+.025],[x+w*.5,y,z+.025],[x+w*.5,y+h,z+.025],[x-w*.5,y+h,z+.025],
      0x101c2b,color)
    s.block(x,y-.132,z+.038,w+.3,.1,.173,ivory)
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
    s.panel(x,9.015,3.512,5.19,.266,0xb49678)
    s.block(x,9.51,0,5.87,3.4,7.62,slate,2.98,3.76)
    for(const side of [-1,1]) for(let row=0;row<15;row++){
      s.panel(x+side*2.342,row*.599+.2,3.61,.524,.307,0xddd0c0)
    }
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
  s.block(0,4.68,4.32,5.94,.085,.096,slate)
  for(let u=-2.83;u<2.91;u+=.21) s.block(u,4.13,4.32,.067,.56,.069,slate)
  for(let i=0;i<5;i++) s.block(0,-.75+.18*i,4.86-i*.28,5.92,.19,1.76,0xd6c4a7)
  for (const side of [-1,1]) for (let i = 0;i<4;i++) {
    const x = side*(15.4+i*2.87)
    s.block(x,-1.3,0,2.6,1.41,1.18,0x274032)
    s.tree(3,x,-1.3,.75,4.3,3.7,0xe8f4df)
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
  s.block(0,4.45,2.56,7.99,.305,.15,0xaf8a61)
  s.block(0,3.225,2.87,7.74,.095,.093,0x693b23)
  for(let i=0;i<30;i++) s.block(i*.256-3.72,2.57,2.87,.114,.695,.086,0x78482b)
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
    s.tree(3,x,meadow(x,z)-1.3,z,w*2.7,h+1.5,0xd9eedb)
    s.shadow(x,z,w,w)
  }
  for(const [x,z,h] of [[-40,-84,9],[-45,-89,12],[-33,-109,5.65],[-15,-110,4.1],[24,-92,7.42],[19,-96,5],[35,-102,11],[13,-106,4]]) {
    oak(s,x,meadow(x,z)-.6,z,h,random)
  }
}

const coats = [0xfff5e5,0xfffdf5,0x34303d,0xdab493,0x6c87ae,0xe54c27,0xf7f8f3,0x6a8b7f,0xa41531,0xffe4a8,0x155784,0x293756,0xc5dceb,0xf3efea,0xb17d6c]
const faces = [0xd49d78,0xf0bf98,0x8f5c42,0xf4c79a,0xc07d4f]
const hair = [0x31251f,0x936044,0x5e3d2f,0xc3915e]

function fan(s,x,y,z,random,shade=1) {
  const pick=palette=>s.rgb(palette[Math.floor(random()*palette.length)],shade)
  const coat=pick(coats), top=y+.46+random()*.21
  const skin=pick(faces), hairTone=pick(hair)
  const left=random()*.11-.055
  const shoulder=top-.11
  const chest=s.ring(x,y,z,.211,.139,6)
  const arms=s.ring(x+left,shoulder,z,.265,.148,6)
  const neck=s.ring(x+left,top,z,.102,.112,6)
  s.bridge(chest,arms,s.rgb(coat,.33),coat)
  s.bridge(arms,neck,coat,s.rgb(coat,1.28))
  const u=x+left
  // A sliver of collar and the shadow of the chin.
  s.tri([u-.087,top,z+.111],[u,top-.13,z+.158],[u+.087,top,z+.111],s.rgb(skin,.53))
  for(const side of [-1,1]) {
    const ax=u+side*.22
    const hand=x+side*.076
    s.quad([ax-.047,y+.126,z+.17],[ax+.047,y+.126,z+.17],[ax+.023,shoulder,z+.08],[ax-.023,shoulder,z+.08],s.rgb(coat,.46),coat)
    const y2=y+.19+random()*.16
    const wrist=random()<.29?skin:coat
    s.quad([ax,y+.107,z+.18],[ax,y+.194,z+.18],[hand,y2+.074,z+.221],[hand,y2,z+.221],wrist,s.rgb(wrist,1.3))
  }
  const dx=u+(random()-.5)*.068
  const chin=s.ring(dx,top+.018,z+.059,.078,.086,6)
  const cheek=s.ring(dx,top+.126,z+.044,.118,.125,6)
  const brow=s.ring(dx,top+.207,z+.022,.117,.123,6)
  s.bridge(chin,cheek,s.rgb(skin,.58),skin)
  s.bridge(cheek,brow,skin,s.rgb(skin,.74))
  if(random()<.45) {
    s.panel(dx,top+.139,z+.176,.151,.015,0x24212a)
    for(const side of [-1,1]) s.panel(dx+side*.057,top+.109,z+.173,.076,.041,0x262124)
  } else {
    s.panel(dx,top+.078,z+.162,.028,.046,skin)
  }
  if(random()<.28) {
    const felt=pick([ivory,ivory,0xffd495,slate])
    const brim=s.ring(dx,top+.205,z,.196,.203,8)
    const crown=s.ring(dx,top+.224,z,.124,.132,8)
    const band=s.ring(dx,top+.298,z,.094,.104,8)
    s.bridge(brim,crown,felt)
    s.bridge(crown,band,s.rgb(felt,.73),felt)
    s.cap(band,[dx,top+.312,z],felt)
  } else {
    const hairline=s.ring(dx,top+.18,z+.01,.139,.147,6)
    const crown=s.ring(dx+.015,top+.263,z-.02,.098,.106,6)
    s.bridge(hairline,crown,hairTone,s.rgb(hairTone,1.37))
    s.cap(crown,[dx,top+.288,z],hairTone)
    s.cap(hairline.reverse(),[dx,top+(random()<.3?-.12:.032),z-.108],hairTone)
  }
}

function pavilion(s,x,w,y,z,height,trim,flags) {
  const roof = y+height
  for(const side of [-1,1]) {
    for (const row of [-1,1]) s.block(x+side*(w/2-.23),y,z+row*3.15,.104,height,.104,ivory)
  }
  // Scalloped valances and subtle seams between canvas roof panels.
  const peak=[x,roof+2.34,z]
  const corners=[[x-w*.5,z+3.5],[x+w*.5,z+3.5],[x+w*.5,z-3.5],[x-w*.5,z-3.5]]
  const canvas=s.rgb(0xfff9ed)
  for(let i=0;i<4;i++){
    const [ax,az]=corners[i], [bx,bz]=corners[(i+1)%4]
    let last
    for(let j=0;j<=18;j++){
      const t=j/18
      const curve=sin(t*Math.PI)
      const u=ax+(bx-ax)*t, v=az+(bz-az)*t
      const flap=.12*sin(t*Math.PI*9)**2
      const edge=[u,roof-.063*curve,v]
      const mid=[x+(u-x)*.48,roof+.8-.095*curve,z+(v-z)*.48]
      const band=[u,roof-.32-.063*curve,v]
      const end=[u,roof-.41-.063*curve-flap,v]
      const seam=j%3?.98:.87
      if(last){
        s.quad(last.edge,edge,mid,last.mid,s.rgb(canvas,.94*seam),s.rgb(canvas,seam))
        s.tri(last.mid,mid,peak,s.rgb(canvas,seam),s.rgb(canvas,seam),chalk)
        s.quad(last.band,band,edge,last.edge,ivory,s.rgb(ivory,.82))
        s.quad(last.end,end,band,last.band,trim)
      }
      last={edge,mid,band,end}
    }
  }
  s.block(x,roof-.16,z,w-.06,.08,6.92,s.rgb(0xe7dac0,.75),w-.06,6.92,true)
  s.block(x,roof+2.31,z,.083,.94,.083,gold)
  s.block(x,roof+3.25,z,.145,.12,.145,gold,.046,.046)
  flags.push([x,roof+3.22,z,trim,1.56])
}

function gallery(s,x,count,trim,random,flags) {
  const span = count*9
  // Seating rises back in five terraces. A central aisle and the end caps
  // break up the crowd, keeping the field of spectators legible at distance.
  s.shadow(x,-6,span*.66,6.1,1,.74)
  s.block(x,-.01,-6,span,.75,6.7,deep)
  s.block(x,0,-8.4,span,3.23,1.1,trim)
  s.block(x,3.22,-8.42,span,1.29,.14,s.rgb(trim,.39))
  s.block(x,4.51,-8.42,span,.088,.18,ivory)
  for(const side of [-1,1]) {
    s.block(x+side*(span/2-.11),.18,-6,.2,2.1,6.7,trim)
    s.block(x+side*(span/2-.11),2.28,-6,.25,.13,6.7,ivory)
  }
  for (let row=0;row<5;row++) {
    const z = -3.3-row*1.04
    const y = .47+row*.51
    s.block(x,y,z-.31,span-.28,.6,1.2,row%2?0x453931:0x554942)
    for (let i=0;i<count*12;i++) {
      if(i%12===0 || random()<.09) continue
      fan(s,x-span/2+i*.75+random()*.14,y+.57,z,random,(.99-row*.09)*(.9+random()*.24))
    }
  }
  for (let i=0;i<count;i++) {
    const u=x-span/2+i*9+4.5
    pavilion(s,u,8.99,.4,-6,5.5,trim,flags)
    s.block(u,.14,-2.56,8.93,1.22,.23,trim)
    for (const side of [-1,1]) s.block(u+side*4.41,0,-2.54,.19,1.72,.32,ivory)
    s.block(u,1.38,-2.52,8.91,.08,.32,ivory)
    s.block(u,1.725,-2.54,8.92,.059,.075,ivory)
    for(const dx of [-2.24,0,2.24])s.block(u+dx,1.43,-2.54,.056,.314,.057,ivory)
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
  s.block(x,.2,-.84,w+.074,.083,.93,0x95674b)
  s.block(x,.29,-.86,w,.29,.71,0x324d26,w-.14,.58)
  for(let i=0;i<5;i++) {
    s.tree(3,x+(i-2)*.69,.235,-.63,1.11,.71+.13*sin(i),0xbee5a0)
  }
  for(let i=0;i<33;i++) {
    const u=x-w*.465+i*.10,v=-.51-random()*.16
    const y=.73+random()*.21
    const h=random()*.046+.047
    const tint=random()>.88?ivory:flower
    const petal=s.ring(u,y,v,h,h,5,y)
    for(let j=0;j<5;j++){
      petal[j][1]+=random()*.041
    }
    s.cap(petal,[u,y+h*.45,v],tint,s.rgb(tint,1.3))
    s.cap(petal.reverse(),[u,y-h,v],tint,s.rgb(tint,.5))
  }
}

function perimeter(s,width,random) {
  for(const y of [.44,.92]) {
    s.block(0,y,0,width,.128,.089,chalk,width,.089,true)
    s.panel(0,y,.046,width,.022,0xddd9ca)
  }
  const count = Math.round(width/3.18)
  for(let i=0;i<count;i++) {
    const x=i*width/count-width/2
    s.block(x,-.05,0,.175,1.25,.175,ivory)
    s.block(x,1.18,0,.19,.053,.19,0xe0d1b6)
    s.block(x,1.23,0,.222,.098,.222,chalk,.072,.072)
    for(const y of [.50,.99]) s.panel(x,y,.089,.028,.028,0x94a0a1)
    s.shadow(x,0,.33,.3,.2,.6)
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
  const forest = treeLine(scene)
  shadow.tree = forest.add
  const back = new Section(shadow)
  estate(back,random)
  scene.add(back.mesh(mat,'Alpine estate'))
  const flags = []
  for(let i=0;i<sides.length;i++) {
    flags.push(...promenade(scene,mat,shadow,i,random))
  }
  forest.finish()
  const {mesh,clock} = flagCloth(flags,random)
  scene.add(mesh)
  return {
    update(timeInSeconds) {
      clock.value = timeInSeconds
    }
  }
}
