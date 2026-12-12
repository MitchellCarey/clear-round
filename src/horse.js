// All measurements are metres. Model and rig are made together in the standing pose.
// Each loft section carries its joint weights, so all the parts can share a single draw.
import {
  Bone, BufferGeometry, Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Float32BufferAttribute, Group, MathUtils, MeshStandardMaterial,
  Skeleton, SkinnedMesh, Sphere, Uint16BufferAttribute, Vector3
} from 'three';

const coats = {
  bay:      {body:0x8c3f20, dark:0x4e241c, shine:0xbd6027, points:0x301f22, hair:0x241b20, glint:0x533129, nose:0x403033, blaze:1, socks:[0,.32,.21,0]},
  chestnut: {body:0xb85226, dark:0x83361b, shine:0xe9853c, points:0xa64a23, hair:0x863919, glint:0xe68a44, nose:0x673c31, blaze:2, socks:[.29,.24,.4,.37]},
  grey:     {body:0xdde1e3, dark:0x848da0, shine:0xfffcf5, points:0x617184, hair:0x9696a4, glint:0xf2eee4, nose:0x5a606d, blaze:0, socks:[.19,0,0,.24]},
  black:    {body:0x33303b, dark:0x17151e, shine:0x50495a, points:0x191721, hair:0x161420, glint:0x3d3a49, nose:0x312c36, blaze:3, socks:[0,0,.2,0]},
  palomino: {body:0xe1a556, dark:0x9a5c32, shine:0xffcc70, points:0xb78854, hair:0xf1d8aa, glint:0xfffae0, nose:0x664745, blaze:2, socks:[.23,0,.33,.24]},
  buckskin: {body:0xc8965b, dark:0x704c32, shine:0xe5b881, points:0x251c1e, hair:0x181415, glint:0x392525, nose:0x42332e, blaze:4, socks:[0,.14,0,0]},
  roan:     {body:0xa3a7b1, dark:0x353041, shine:0xced5da, points:0x211d2b, hair:0x16151d, glint:0x484359, nose:0x302d38, blaze:5, socks:[.27,0,.14,.38]},
  seal:     {body:0x4a2921, dark:0x271819, shine:0x7d422a, points:0x1d1717, hair:0x161313, glint:0x412b24, nose:0x392326, blaze:6, socks:[.29,.19,.31,.29]},
  pinto:    {body:0x46353b, dark:0x221b23, shine:0x634c42, points:0x241e26, hair:0x211a20, glint:0x55433e, nose:0x645050, blaze:2, socks:[.38,.32,.47,.19]}
};
const leather=0x291c1c, trim=0x643d28, piping=0xbf8751, brass=0xf6bd56, steel=0xd1d1ce;
const white=0xfff4df, boot=0x1a1821, navy=0x1c2b49, jet=0x10101b;
const {sin,cos,PI,atan2}=Math, TAU=2*PI, rad=PI/180, {lerp,smoothstep}=MathUtils;
const vec=(x=0,y=0,z=0)=>new Vector3(x,y,z);

const mix=(a,b,t)=>new Color(a).lerp(new Color(b),t);
const shade=(a,t)=>new Color(a).multiplyScalar(t);
const X=vec(1,0,0), Z=vec(0,0,1);
const sides=[-1,1];

// Merge the lighting across overlapping muscles in the bind pose. A small
// sagittal texture gives greys and piebalds markings that follow the skin.
function finishCoat(geo,material,skin,face,fibres,C,tack) {
  const {position,color,surface}=geo.attributes;
  // The two sides of the croup meet in a shallow furrow running into the
  // dock. Shape both the barrel and the animated thighs in the same space.
  for(const i of skin) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const rump=smoothstep(z,.46,.87)*smoothstep(y,.84,1.23);
    const centre=Math.exp(-x*x/.005);
    const thigh=Math.exp(-((y-1.122)**2/.041+(z-.73-.6*(y-1.122))**2/.0042));
    const hamstring=Math.exp(-((y-1.15)**2/.055+(z-.843-.45*(y-1.15))**2/.006));
    const shoulder=Math.exp(-((y-1.291)**2/.056+(z+.59-.52*(y-1.291))**2/.006));
    const chest=(1-smoothstep(z,-.739,-.62))*(1-smoothstep(y,1.21,1.48));
    const dip=Math.exp(-((y-1.19)**2/.043+(z+.532-.53*(y-1.19))**2/.0024));
    const glute=smoothstep(z,.49,.7)*smoothstep(y,1.365,1.58);
    position.setX(i,x*(1+.058*shoulder-.047*dip+.036*hamstring-.05*thigh));
    position.setZ(i,z+(.019-.086*centre)*rump+(.041*centre-.022)*chest);
    position.setY(i,y+(.013-.021*centre)*glute-.038*hamstring);
  }
  geo.computeVertexNormals();
  const {normal}=geo.attributes;
  const original=normal.array.slice();
  const uv=new Float32Array(position.count*2);
  const dark=new Color(C.dark),base=new Color(C.body),shine=new Color(C.shine);
  const p=vec(),n=vec(),q=vec(),c=new Color(),qColor=new Color();
  // Bind vertices occupy a narrow ribbon. Sort it once along the back
  // so neighbouring muscle sections can be blended in a local window.
  skin.sort((a,b)=>position.getZ(a)-position.getZ(b));
  // A ridge is a rounded band along a sloping muscle. Accumulate the
  // surface gradient for lighting and a softer tint for the recesses.
  let first=0, tint;
  function ridge(y,z,slope,length,width,lift) {
    const h=(p.y-y)/length, d=(p.z-z-slope*(p.y-y))/width;
    const weight=lift*Math.exp(-h*h-d*d);
    n.z+=weight*d;
    n.y+=weight*(h*width/length-slope*d);
    tint+=weight*(lift>0?.32:.65);
  }
  for(const i of skin) {
    p.fromBufferAttribute(position,i);
    n.set(0,0,0);
    const radius=.054+.052*smoothstep(p.y,.64,1.13);
    while(position.getZ(skin[first])<p.z-.123) first++;
    for(let k=first;k<skin.length && position.getZ(skin[k])<p.z+.123;k++) {
      const j=skin[k];
      q.fromBufferAttribute(position,j);
      const d=q.distanceToSquared(p);
      if(d<radius*radius) n.addScaledVector(q.fromArray(original,j*3),(radius*radius-d)**2);
    }
    n.normalize();
    tint=1;
    const side=smoothstep(Math.abs(n.x),.17,.86);
    if(p.z<0) {
      ridge(1.30,-.604,.57,.218,.087,.56*side);
      ridge(1.186,-.541,.64,.181,.044,-.48*side);
      ridge(1.113,-.482,-.27,.173,.072,.51*side);
      ridge(.86,-.56,.16,.11,.044,.49*side);
      ridge(1.299,-.731,.44,.14,.04,-.35*side);
      ridge(1.573,-.798,-.61,.28,.034,-.39*side);
      ridge(1.731,-.812,-.82,.234,.077,.48*side);
      ridge(1.66,-.681,-.79,.214,.048,-.24*side);
      // Pectorals meet in a vertical cleft below the base of the neck.
      const cleft=Math.exp(-((p.y-1.154)**2/.037+p.x*p.x/.004))*(1-smoothstep(p.z,-.785,-.69));
      n.x-=.83*cleft*p.x/.064;
      tint-=.51*cleft;
    } else {
      ridge(1.36,.604,.17,.202,.124,.53*side);
      ridge(1.164,.463,.47,.185,.054,-.44*side);
      ridge(1.091,.704,.52,.204,.046,-.54*side);
      ridge(1.14,.834,.42,.205,.077,.48*side);
      ridge(.828,.503,-.92,.142,.089,.52*side);
      ridge(1.092,.323,.27,.173,.087,-.27*side);
      const rump=smoothstep(p.z,.71,.957);
      const groove=Math.exp(-p.x*p.x/.006)*rump;
      const h=p.y-1.227, d=Math.abs(p.x)-.18-.38*h;
      const tendon=Math.exp(-(h*h/.065+d*d/.0019))*rump;
      n.x-=.45*groove*p.x/.073+.56*tendon*Math.sign(p.x)*d/.044;
      n.y+=.23*tendon*d/.044;
      tint-=.58*groove+.24*tendon;
    }
    n.normalize().toArray(normal.array,i*3);
    const warmth=.5+.5*sin(9*p.y-3*p.z);
    const brightness=smoothstep(p.y,.82,1.48)*(.34+.66*warmth);
    c.copy(base).lerp(dark,1-smoothstep(p.y,.74,1.28)).lerp(shine,.42*brightness);
    const back=smoothstep(p.y,1.32,1.61);
    c.lerp(dark,.52*back+.13*(1-side));
    // Hair is shorter and slicker over convex areas of the shoulder
    // and hindquarters than on the underside of the belly.
    surface.setX(i,.554-.128*smoothstep(p.y,.75,1.48)-.15*(tint-1));
    qColor.fromBufferAttribute(color,i);
    if(C===coats.pinto) {
      // The dark piebald markings run continuously down to the pastern.
      // Paint the independent white socks over that constant ground colour.
      c.set(white);
      if(p.y<.56) c.setRGB(qColor.r/base.r,qColor.g/base.g,qColor.b/base.b);
    } else c.lerp(qColor,1-smoothstep(p.y,.66,.91));
    const occlusion=1-.34*(1-smoothstep(Math.abs(p.x),.02,.186))*(1-smoothstep(p.y,.92,1.28));
    const underPad=tack?smoothstep(p.z,-.427,-.343)*(1-smoothstep(p.z,.442,.548))*smoothstep(p.y,1.107,1.244):0;
    const underMane=(p.x<0?.54:.23)*smoothstep(p.y+.8*p.z,.994,1.131)*(1-smoothstep(p.z,-.526,-.27));
    const underTail=Math.exp(-((p.y-1.339)**2/.04+p.x*p.x/.017))*smoothstep(p.z,.766,.898);
    c.multiplyScalar((1+Math.min(0,n.y*.48))*occlusion*tint*(1-.48*underPad)*(1-.55*underTail)*(1-underMane));
    c.toArray(color.array,i*3);
    const wrap=.51*Math.abs(p.x)*smoothstep(p.z,.72,.99);
    uv[i*2]=.14+.86*(p.z+1.12-wrap)/2.2;
    // Clamp below the knee so interpolation never samples the hair strip.
    uv[i*2+1]=Math.max(p.y,.36)/2.2;
  }
  for(const i of face){
    p.fromBufferAttribute(position,i);
    // The left atlas strip has no body markings.
    uv[i*2]=.01+(p.z+1.52)*.20;
    uv[i*2+1]=p.y/2.2;
    if(C===coats.roan) {
      c.fromBufferAttribute(color,i).lerp(dark,.91);
      c.toArray(color.array,i*3);
    }
  }
  let seed=13021;
  function next(){ seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; }
  const size=512, pixels=new Uint8Array(size*size*4);
  // Reserve the lowest rows of the atlas for narrow, longitudinal
  // highlights on hair. These make strands visible in the saddle camera.
  for(const [index,u,v] of fibres) {
    uv[2*index]=u;
    uv[2*index+1]=v;
  }
  const strands=Array.from({length:size+10},()=>.17+.83*next()**1.48);
  const patch=(y,z,a,b,ry,rz)=>((y-a)/ry)**2+((z-b)/rz)**2;
  for(let v=0;v<size;v++) for(let u=0;u<size;u++) {
    const y=v*2.2/size, z=(u/size-.14)*2.2/.86-1.12;
    const i=(u+size*v)*4;
    if(v<68) {
      const strand=strands[Math.floor(u+4+1.13*sin(v*.113+u*.043)+.34*cos(v*.12-u*.31))];
      const value=strand*(.86+.14*sin(u*.53+v*.09));
      c.setRGB(value,value,value);
    } else if(u<68 && v<320) {
      // Diamond stitching for the numnah, below the face markings.
      const a=Math.abs(sin((u+v*.5)*PI/6.7)), b=Math.abs(sin((u-v*.5)*PI/6.7));
      const seam=Math.min(a,b), thread=.42+.56*smoothstep(seam,.03,.58);
      c.setRGB(thread,thread,thread);
    } else if(C===coats.pinto && u/size>=.14) {
      const f=y+.032*sin(19*z+9*y)+.015*sin(30*y-16*z);
      const g=z+.027*cos(15*y+2*z)+.019*cos(21*y+36*z);
      const d=Math.min(patch(f,g,1.41,-.034,.72,.368),patch(f,g,1.53,-.752,.209,.30),
        patch(f,g,1.39,.74,.183,.131),patch(f,g,.88,.723,.255,.26),
        patch(f,g,1.18,-.523,.082,.061));
      const mask=smoothstep(d,.94,1.02);
      c.set(0xffffff).lerp(base,mask);
    } else if(C===coats.grey) {
      const a=cos(66*y+1.8*cos(23*z)+.86*sin(34*y-28*z));
      const b=cos(62*z+1.7*sin(21*y)+1.2*sin(36*y+13*z));
      const depth=smoothstep(z,-.95,.14)*smoothstep(y,.79,1.08)*(1-smoothstep(y,1.34,1.64));
      const fleck=1-depth*(.28-.27*smoothstep(a+b,-.7,1.76));
      c.setRGB(fleck,fleck,fleck);
    } else if(C===coats.roan && u/size>=.14) {
      const speck=next()**1.45;
      const depth=smoothstep(z,-1.0,-.52)*smoothstep(y,.54,1.07);
      const tone=lerp(1,lerp(.24,.36+.64*speck,depth),smoothstep(y,.4,.56));
      c.setRGB(tone,tone,tone);
    } else {
      // Subtle dapple under the short coat. Break up the pattern in both
      // directions so it doesn't read as a grid over the flank.
      const h=y+.013*cos(38*z-9*y), w=z+.018*sin(44*y+12*z);
      const spots=sin(112*h+1.7*cos(52*w))+cos(97*w+sin(64*h));
      const grain=.86+.05*sin(y*15+cos(z*16))*cos(z*9-y*7)
        +.12*smoothstep(spots,-.31,1.94)*smoothstep(z,-.81,.14)*smoothstep(y,.82,1.14);
      c.setRGB(grain,grain,grain);
    }
    const fibre=.79+.21*next();
    c.multiplyScalar(fibre);
    if(u<8&&v<8) c.setRGB(1,1,1);
    pixels[i]=Math.min(255,Math.round(c.r*255));
    pixels[i+1]=Math.min(255,Math.round(c.g*255));
    pixels[i+2]=Math.min(255,Math.round(c.b*255));
    pixels[i+3]=(u<8&&v<8)?128:Math.round((fibre-.79)*1214);
  }
  const map=new DataTexture(pixels,size,size);
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  material.map=map;
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
}

// Roughness, metalness and grazing-angle sheen. Keep all the finishes in
// one skinned mesh, so polished bits don't require their own draw calls.
const surfaces={
  leather:[.48,.01,.08], cloth:[.79,0,.3], matte:[.68,0,.04],
  skin:[.63,0,.12], hair:[.43,0,.59], eye:[.2,0,.13],
  coat:[.46,0,.77], metal:[.29,.64,.03]
};

function equestrianMaterial(){
  const material=new MeshStandardMaterial({vertexColors:true});
  material.onBeforeCompile=shader=>{
    const varying='varying vec3 vSurface;\n';
    shader.vertexShader=varying+'attribute vec3 surface;\n'+shader.vertexShader
      .replace('#include <color_vertex>','#include <color_vertex>\nvSurface = surface;');
    shader.fragmentShader=varying+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        // The alpha channel stores fine variation in the coat's gloss.
        float roughnessFactor = vSurface.x + (sampledDiffuseColor.a - .5) * .154;
        diffuseColor.a = 1.0;
      `)
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = vSurface.y;')
      .replace('#include <opaque_fragment>',`
        // Soft light from the sky grazes the guard hairs. A broader
        // reflection also gives the stirrups a bright and a dark edge.
        vec3 up = viewMatrix[1].xyz;
        float rim = 1.0 - saturate(dot(geometryViewDir, normal));
        float sky = saturate(.55 + .56 * dot(normal, up));
        vec3 sheen = mix(vec3(.73,.49,.33),vec3(.82,.91,1.0),sky);
        outgoingLight += sheen * (rim*rim + .11) * sky * vSurface.z * .14;
        float horizon = dot(reflect(-geometryViewDir, normal), up);
        outgoingLight += mix(vec3(.18,.12,.08),vec3(.76,.85,1.0),smoothstep(-.17,.26,horizon))
                       * diffuseColor.rgb * vSurface.y;
        #include <opaque_fragment>
      `);
  };
  return material;
}

function sculpt(C,tack) {
  const skin=[],face=[],fibres=[];
  const finishData=[];
  let finishType=surfaces.leather;
  function surface(kind='leather'){finishType=surfaces[kind];}
  let locks=false;
  function hairRegion(enabled){locks=enabled;}
  let facial=false;
  function faceRegion(enabled){facial=enabled;}
  let marking=false;
  function coatRegion(enabled) { marking=enabled; }
  const positions=[],colors=[],weights=[],joints=[],indices=[],bones=[];
  function bone(name, parent, x,y,z) {
    const b=new Bone();
    b.name=name;
    b.rest=vec(x,y,z);
    b.position.copy(b.rest);
    if(parent) {
      parent.add(b);
      b.position.sub(parent.rest);
    }
    b.i=bones.length;
    bones.push(b);
    return b;
  }
  function point(v,c,b) {
    if(marking) skin.push(positions.length/3);
    if(facial) face.push(positions.length/3);
    const finish=locks===true?surfaces.hair:(locks||facial||marking)?surfaces.coat:finishType;
    finishData.push(finish[0],finish[1],finish[2]);
    positions.push(v.x,v.y,v.z);
    c.toArray(colors,colors.length);
    if(Array.isArray(b)) {
      joints.push(b[0].i,b[1].i,0,0);
      weights.push(1-b[2],b[2],0,0);
    } else {
      joints.push(b.i,0,0,0);
      weights.push(1,0,0,0);
    }
  }
  // Rings follow an arbitrary centreline. Optional cross-section pitch makes the
  // anatomical profiles independent of the spine and jaw centreline directions.
  function loft(rows, colour, joint, count=12, mode='y', style) {
    const start=positions.length/3;
    const centres=rows.map(r=>vec(...r.slice(0,3)));
    let axis=X;
    for(let i=0;i<rows.length;i++) {
      const [,,,w,d=w,c=colour,b=joint,pitch=0]=rows[i];
      const first=positions.length/3;
      let t,u;
      if(mode==='path') {
        const f=centres[Math.min(i+1,rows.length-1)].clone().sub(centres[Math.max(0,i-1)]).normalize();
        if(Math.abs(axis.dot(f))>.995) axis=Z;
        t=axis.clone().addScaledVector(f,-axis.dot(f)).normalize();
        axis=t;
        u=f.cross(t);
      } else {
        t=X;
        u=mode==='z'?vec(0,1,0):vec(0,sin(pitch),-cos(pitch));
      }
      for(let j=0;j<count;j++) {
        const a=j*TAU/count;
        const p=centres[i].clone().addScaledVector(t,sin(a)*w).addScaledVector(u,cos(a)*d);
        const color=new Color(c);
        style?.(p,color,i,j,sin(a),cos(a));
        if(locks) {
          const shift=.23*sin(start*.853);
          fibres.push([positions.length/3,.5+shift+(locks===2?.215:.038)*sin(a+.72),.014+.1*i/(rows.length-1)]);
        }
        point(p,color,b);
        if(i>0) {
          const k=first+j, next=first+(j+1)%count;
          indices.push(k-count,k,next,k-count,next,next-count);
        }
      }
    }
    const end=positions.length/3-count;
    for(let j=1;j<count-1;j++) {
      indices.push(start,start+j,start+j+1,end,end+j+1,end+j);
    }
  }
  function oval(p,rx,ry,rz,c,b,n=10,steps=6,angle=0) {
    const data=[];
    for(let i=0;i<=steps;i++) {
      const a=(i/steps-.5)*PI, h=ry*sin(a), r=Math.max(.025,cos(a));
      data.push([p[0],p[1]+h*cos(angle),p[2]+h*sin(angle),rx*r,rz*r,c,b,angle]);
    }
    loft(data,c,b,n);
  }
  function cord(points,r,c,b,n=6) {
    loft(points.map(pt=>[...pt.slice(0,3),pt[3]??r,pt[4]??pt[3]??r,pt[5]??c,pt[6]??b]),c,b,n,'path');
  }
  function ring(p,r,t,c,b,n=12) {
    const path=[];
    for(let j=0;j<=n;j++) path.push([p[0],p[1]+r*sin(TAU*j/n),p[2]+r*cos(TAU*j/n)]);
    cord(path,t,c,b,5);
  }
  function sheet(rows,cols,sample,joint) {
    for(let i=0;i<=rows;i++) for(let j=0;j<=cols;j++) {
      const k=positions.length/3;
      const [p,c,texcoord]=sample(i/rows,j/cols);
      if(texcoord) fibres.push([k,...texcoord]);
      point(vec(...p),new Color(c),joint);
      if(i>0 && j>0) indices.push(k-cols-2,k,k-cols-1,k-cols-2,k-1,k);
    }
  }
  function finish() {
    const geo=new BufferGeometry();
    geo.setIndex(indices);
    geo.setAttribute('position',new Float32BufferAttribute(positions,3));
    geo.setAttribute('color',new Float32BufferAttribute(colors,3));
    geo.setAttribute('skinIndex',new Uint16BufferAttribute(joints,4));
    geo.setAttribute('skinWeight',new Float32BufferAttribute(weights,4));
    geo.setAttribute('surface',new Float32BufferAttribute(finishData,3));
    const material=equestrianMaterial();
    finishCoat(geo,material,skin,face,fibres,C,tack);
    const mesh=new SkinnedMesh(geo,material);
    mesh.name='Sport horse';
    mesh.add(bones[0]);
    mesh.bind(new Skeleton(bones));
    mesh.boundingSphere=new Sphere(vec(0,1.34,0),2.5);
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  return {loft,oval,cord,bone,finish,ring,sheet,coatRegion,faceRegion,hairRegion,surface};
}

function buildBody(model,C,spine,neck,pov) {
  const {loft,cord}=model;
  const {body,hair,glint}=C;
  model.coatRegion(true);
  // Barrel, withers, flanks and croup
  const barrel=[
    [-.854,1.29,1.15,.081],[-.809,1.41,1.035,.18],[-.727,1.50,.975,.246],
    [-.59,1.577,.932,.28],[-.47,1.643,.899,.296],[-.39,1.658,.886,.294],
    [-.25,1.604,.866,.312],[-.09,1.565,.848,.333],[.10,1.56,.848,.343],
    [.27,1.578,.877,.326],[.404,1.595,.956,.292],[.54,1.618,1.041,.31],
    [.686,1.61,1.107,.321],[.808,1.569,1.186,.269],[.875,1.528,1.24,.209],
    [.931,1.46,1.312,.127],[.942,1.414,1.385,.042]
  ];
  loft(profile(barrel).map(([z,top,bottom,r])=>[0,(top+bottom)/2,z,r,(top-bottom)/2]),body,spine,36,'z',
    (v,c,i,j,s,t)=>{
      v.x*=1-.135*t-.13*t*t;
      if(i<=12) v.x*=1-.155*t;
      v.x*=1+.23*t*smoothstep(v.z,.47,.665);
    });
  const crest=[
    [1.037,-.733,1.60,-.227,.14,.06],[1.068,-.785,1.631,-.356,.194,.15],
    [1.142,-.827,1.702,-.492,.198,.32],[1.246,-.862,1.797,-.577,.19,.51],
    [1.396,-.859,1.885,-.65,.168,.73],[1.524,-.881,1.963,-.729,.145,.90],
    [1.63,-.97,2.023,-.81,.132,1],[1.725,-1.008,2.056,-.896,.112,1],
    [1.82,-1.045,2.073,-.969,.10,1],[1.90,-1.061,2.045,-1.05,.078,1]
  ];
  loft(profile(crest).map(([lo,f,hi,r,w,k])=>[0,(lo+hi)/2,(f+r)/2,w,Math.hypot(hi-lo,r-f)/2,body,[spine,neck,k],atan2(lo-hi,r-f)]),body,neck,28,'y',
    (v,c,i,j,s,t)=>{
      v.x*=1+.18*t-.215*t*t;
    });
  model.coatRegion(false);
  // The mane follows the upper line of the neck. Stagger locks and lay
  // finer strands over them so they also read well between the ears.
  model.hairRegion(true);
  const crestline=profile(crest.slice(1),5);
  cord(crestline.map(([lo,f,hi,r,w,k])=>[0,hi-.012,r,.044,.043,hair,[spine,neck,k]]),.035,hair,neck,10);
  for(let j=1;j<crestline.length;j++) {
    const [,,hi,r,w,k]=crestline[j];
    const side=-1;
    const tilt=.5+.5*sin(7.83*j);
    const length=(.165+.034*tilt+.013*sin(j*.54))*smoothstep(j,0,9)+.025;
    const spread=.107+.047*tilt+.026*sin(j*.37);
    const lock=mix(hair,glint,.095+.42*tilt);
    const angle=.006*sin(9.7*j);
    const line=profile([[0,hi-.024,r-.014,.018,.021],
      [side*.015,hi+.023+angle,r,.017,.027],
      [side*.05,hi+.018+angle,r+.038,.017,.026],
      [side*.081,hi-.016,r+spread*.55,.014,.028],
      [side*(.026+w*.71),hi-length*.54,r+spread*.89,.013,.019],
      [side*(.016+w*.96),hi-length*.83,r+spread,.006,.011],
      [side*w*1.08,hi-length,r+spread+.028*tilt,.00035,.0006]]);
    const strands=line.map(([x,y,z,h,b],i)=>[x,y,z,h,b,shade(lock,.84+.27*sin(i*.68)),
      [spine,neck,Math.max(0,k-.018*i)]]);
    cord(strands,.026,hair,neck,5);
    const wisp=strands.slice(1).map(([x,y,z,h,b,col,joint],i)=>
      [x+side*h*1.05,y+b*.76-.006*cos(i+j),z+.011*sin(j),.0024-i*.00019,.002,mix(hair,glint,.68*tilt),joint]);
    cord(wisp,.002,hair,neck,4);
    if(!pov || j<4) continue;
    // The close camera can resolve fine fibres sweeping back from the
    // poll. The spine and neck share their weights through the crest.
    const base=[spine,neck,k];
    const tip=[spine,neck,Math.max(0,k-.105)];
    for(let n=0;n<7;n++) {
      const f=j*31.8+n*5.53;
      const u=.5+.5*cos(f);
      const sweep=sin(f*1.36);
      const flick=.009*cos(f*.74);
      const radius=n<3?.0023:.0045;
      const tone=mix(hair,glint,.1+.41*u);
      const y=hi+.036+flick;
      const path=[
        [sweep*.014,hi-.003,r-.01,.003,.006,tone,base],
        [sweep*.021,y,r+.014,radius,.006,tone,base],
        [sweep*.028+flick,y+.012,r+.057,radius,.005,tone,base],
        [sweep*.045+.006,y+.003,r+.089,radius,.005,tone,tip],
        [sweep*.075,hi-.016+flick,r+.153,.001,.001,tone,tip]
      ];
      cord(path,radius,tone,neck,4);
    }
  }
  model.hairRegion(false);
}

// Monotone axial samples with a cubic curvature between the landmarks.
function profile(source,divisions=2) {
  const last=source.length-1, rows=[];
  for(let i=0;i<last;i++) {
    const a=source[Math.max(0,i-1)], b=source[i], c=source[i+1], d=source[Math.min(last,i+2)];
    rows.push(b);
    for(let j=1;j<divisions;j++) {
      const t=j/divisions;
      rows.push(b.map((x,k)=>x+.5*t*(c[k]-a[k]+t*(2*a[k]-5*x+4*c[k]-d[k]+t*(3*(x-c[k])+d[k]-a[k])))));
    }
  }
  rows.push(source[last]);
  return rows;
}

// Both the bridle and the moving reins use the same bit in head space.
const bitCentre=[.112,1.613,-1.29];
const bitRadius=.032;

function buildHead(model,C,H,ears,tack) {
  const {loft,oval,cord,ring,bone}=model;
  const {body,dark,shine,hair,glint,nose,blaze}=C;
  const eyeY=1.939, eyeZ=-1.19;
  const eyelids=bone('Eyelids',H,0,eyeY-.005,eyeZ);
  const lashes=bone('Upper lids',H,0,eyeY,eyeZ);
  const muzzle=bone('Nostrils',H,0,1.673,-1.405);
  const fringe=bone('Forelock',H,0,2.062,-1.125);
  // Cross sections through the chin, nasal bones, cheek, eye and poll.
  // At the jaw the caudal side drops below the straight nasal profile.
  const chin=.48;
  const face=profile([
    [1.568,-1.343,.022,.024], [1.573,-1.341,.048,.051],
    [1.585,-1.337,.073,.079], [1.604,-1.33,.094,.098],
    [1.63,-1.322,.105,.109], [1.655,-1.313,.102,.107],
    [1.684,-1.299,.096,.103], [1.715,-1.28,.09,.104],
    [1.744,-1.255,.094,.113], [1.77,-1.224,.106,.13],
    [1.796,-1.189,.122,.15], [1.82,-1.154,.138,.169],
    [1.845,-1.126,.148,.181], [1.874,-1.105,.152,.18],
    [1.909,-1.094,.151,.17], [1.949,-1.081,.142,.159],
    [1.983,-1.071,.131,.144], [2.019,-1.059,.115,.121],
    [2.051,-1.046,.09,.087], [2.07,-1.041,.058,.052],
    [2.075,-1.039,.032,.021]
  ]);
  const marking=[
    [],
    [[1.634,0],[1.647,.014],[1.704,.01],[1.82,.007],[1.94,.016],[1.992,.033],[2.017,.021],[2.032,0]],
    [[1.599,0],[1.624,.023],[1.674,.032],[1.772,.015],[1.87,.019],[1.949,.035],[1.985,.051],[2.065,.015],[2.077,0]],
    [[1.937,0],[1.972,.021],[1.995,.013],[2.013,0]],
    [[1.97,0],[1.99,.019],[2.021,.006],[2.047,0]],
    [[1.761,0],[1.818,.005],[1.932,.004],[1.962,.013],[1.985,.007],[2.022,0]],
    [[1.599,0],[1.634,.023],[1.674,.032],[1.79,.027],[1.85,.021],[1.91,.038],[1.98,.054],[2.033,.04],[2.07,.009]]
  ][blaze];
  function contour(y,z,c,t) {
    const cheek=Math.exp(-((y-1.82)**2/.005+(z+1.084)**2/.007));
    const crest=Math.exp(-((y-1.872)**2/.005+(z+1.18-1.07*(y-1.872))**2/.0015));
    const canal=Math.exp(-((y-1.818)**2/.006+(z+1.179-.95*(y-1.818))**2/.0019));
    const brow=Math.exp(-((y-eyeY-.043)**2/.00086+(z-eyeZ-.006)**2/.003));
    const eye=Math.exp(-((y-eyeY)**2/.0021+(z-eyeZ)**2/.0037));
    if(c) {
      c.lerp(new Color(dark),.24*(1-t)+.41*canal);
      c.lerp(new Color(shine),Math.max(0,t)*.12+.22*cheek+.15*brow+.14*crest);
      c.lerp(new Color(nose),.83*eye);
    }
    return 1+.118*cheek-.055*canal+.086*brow+.042*crest-.038*eye;
  }
  const faceRows=face.map(([y,z,w,d])=>[0,y,z,w,d,body,H,chin]);
  model.faceRegion(true);
  loft(faceRows,body,H,48,'y',(v,c,i,j,s,t)=>{
    v.x*=contour(v.y,v.z,c,t);
    // A round angle of the jaw and an unbroken taper into the chin.
    if(t<0) v.y-=.049*Math.exp(-((i-22)**2)/24)*(-t);
    const mouth=1-smoothstep(face[i][0]-.01*t,1.619,1.755);
    const velvet=mix(nose,0xba8070,.055+.09*smoothstep(t,.42,1));
    c.lerp(velvet,mouth);
    const lip=Math.exp(-((v.y-1.61+.26*(v.z+1.372))**2/.00012));
    c.multiplyScalar((1+(.1*cos(t*3)-.14)*(1-t*t))*(1-.43*lip));
  });
  model.faceRegion(false);
  // A gently asymmetric star or blaze, fitted to the curve of the nose.
  if(blaze) {
    const rows=[];
    for(const [y,z,w,d] of face){
      const front=y+d*sin(chin);
      const k=marking.findIndex(([h])=>h>front);
      if(k<1) continue;
      const [h1,w1]=marking[k-1],[h2,w2]=marking[k];
      const radius=lerp(w1,w2,(front-h1)/(h2-h1));
      rows.push([y,z,w,d,radius]);
    }
    for(const i of [0,rows.length-1]) rows[i][4]*=.18;
    model.sheet(rows.length-1,10,(t,u)=>{
      const [y,z,w,d,radius]=rows[Math.round((rows.length-1)*t)];
      const x=(u*2-1)*radius*(1+.063*cos(y*178))+.002*cos(y*84)+.004*sin(y*35);
      const height=d*Math.sqrt(Math.max(.01,1-(x/w)**2))+.002;
      return [[x,y+height*sin(chin),z-height*cos(chin)],mix(white,0xb3937e,.11*(1-t))];
    },H);
  }
  // Intersect the tilted face sections with the eye surface. This keeps
  // the lids flush with the brow even when seen from the opposite side.
  const slope=Math.tan(chin);
  function socket(y,z) {
    const h=y+slope*z;
    const k=face.findIndex(([cy,cz])=>cy+slope*cz>=h);
    const [y0,z0,w0,d0]=face[k-1], [y1,z1,w1,d1]=face[k];
    const f=(h-y0-slope*z0)/(y1-y0+slope*(z1-z0));
    const t=(lerp(z0,z1,f)-z)/(lerp(d0,d1,f)*cos(chin));
    return lerp(w0,w1,f)*Math.sqrt(Math.max(0,1-t*t))*contour(y,z);
  }
  for(const s of sides) {
    const eyePoint=(u,v)=>{
      const span=1-u*u;
      const y=eyeY-.007*u+(.022+.002*v)*v*span**.57;
      const z=eyeZ+.029*u;
      const x=socket(y,z)+.001+span*(.0018+.008*(1-v*v));
      return [s*x,y,z];
    };
    model.surface('eye');
    model.sheet(14,22,(t,f)=>{
      const u=s*(2*f-1), v=2*t-1;
      const iris=mix(0x382019,0xa6622c,smoothstep(-v,-.07,.67));
      iris.multiplyScalar(.9+.19*sin(atan2(v,u)*24));
      iris.lerp(new Color(0x0b0709),1-smoothstep((u+.07)**2*2.75+v*v*5.4,.76,1.1));
      iris.lerp(new Color(0x48667b),smoothstep(v,.12,.75)*(1-u*u)*.72);
      return [eyePoint(u,v),iris.lerp(new Color(0x120b0f),smoothstep(Math.hypot(u*1.3,v),.76,1.05))];
    },eyelids);
    model.surface('skin');
    for(const lid of sides) {
      cord(Array.from({length:17},(_,j)=>{
        const u=j/8-1;
        return [...eyePoint(u,lid),.002+(lid>0?.0025:.0015)*(1-u*u)];
      }),.003,lid>0?jet:mix(nose,jet,.48),lid>0?lashes:eyelids,6);
    }
    oval(eyePoint(-.30,.36),.0035,.0032,.0046,0xfff8f5,eyelids,10,5);
    oval(eyePoint(-.072,.25),.0017,.0015,.0018,0xc7eaff,eyelids,7,4);
    for(let j=0;j<9;j++) {
      const [x,y,z]=eyePoint(.75-.16*j,1);
      const reach=.012+.003*cos(j*1.7);
      cord([[x,y,z,.0011],[x+s*.007,y+.002,z+.001,.001],
        [x+s*reach,y+.006,z+.004-.0007*j,.00014]],.001,jet,lashes,4);
    }
    // Sample the sloping muzzle rings at a given height so the lip line,
    // whiskers and soft edges of the nostrils lie directly against the face.
    function muzzlePoint(a,y,offset=0) {
      const t=cos(a), h=t*sin(chin);
      const row=face.findIndex(([cy,,,r])=>cy+r*h>=y);
      const [y0,z0,w0,r0]=face[row-1], [y1,z1,w1,r1]=face[row];
      const f=(y-y0-r0*h)/(y1-y0+(r1-r0)*h);
      return [s*(lerp(w0,w1,f)+offset)*sin(a),y,lerp(z0,z1,f)-t*(lerp(r0,r1,f)*cos(chin)+offset)];
    }
    const alar=(u,v,flare=0)=>{
      const w=.218*(1+.42*flare)*u*Math.sqrt(Math.max(0,1-v*v));
      const a=.823+w+.104*v;
      return muzzlePoint(a,1.673+(.024+.011*flare)*v,.0055-.009*flare);
    };
    model.sheet(3,28,(t,f)=>{
      const a=s*TAU*f;
      return [alar(Math.sign(sin(a)),cos(a),t),mix(nose,0xb48274,.09+.07*t)];
    },muzzle);
    model.sheet(12,7,(t,u)=>[alar(s*(2*u-1),2*t-1),mix(0x100c0d,nose,.38*(1-t))],muzzle);
    for(const rim of sides) {
      const arc=Array.from({length:13},(_,j)=>{
        const v=j/6-1, [x,y,z]=alar(rim,v);
        return [x-s*.001,y,z+.001,.0016+(.0025+.001*rim)*(1-v*v)];
      });
      cord(arc,.004,mix(nose,0xbb8579,rim>0?.13:.04),muzzle,7);
    }
    const lipHeight=a=>1.619-.01*sin(a)**2+.014*smoothstep(a,1.19,1.96);
    cord(Array.from({length:18},(_,i)=>{
      const a=1.97*i/17;
      return [...muzzlePoint(a,lipHeight(a),.0005),.0023-.0017*smoothstep(a,1.61,1.97)];
    }),.002,mix(nose,jet,.81),H,6);
    for(let j=0;j<10;j++){
      const a=.29+1.08*j/9;
      const [x,y,z]=muzzlePoint(a,lipHeight(a)+.009+.003*sin(j*3.7));
      cord([[x,y,z,.00048],[x+s*.007*sin(a),y-.003,z-.007*cos(a),.00036],
        [x+s*.013*sin(a),y-.01+.005*sin(6.93*j),z-.017*cos(a),.00008]],.0004,mix(hair,nose,.7),H,3);
    }
    model.surface();
    // Hollow tipped ears with lighter rims. They can rotate independently.
    const ear=ears[(s+1)/2];
    const earColor=C===coats.roan?dark:body;
    model.hairRegion(2);
    loft(profile([[s*.065,2.019,-1.035,.033,.042],[s*.074,2.072,-1.035,.033,.036],
      [s*.085,2.107,-1.047,.042,.036],[s*.098,2.142,-1.065,.039,.029],
      [s*.105,2.174,-1.079,.028,.02],[s*.104,2.197,-1.083,.013,.011],
      [s*.102,2.205,-1.084,.003,.003]]),dark,ear,22,'y',(v,c,i,j,a,t)=>{
        const rim=smoothstep(i,1,4)*(1-smoothstep(i,8,11));
        const cup=smoothstep(t,.19,.84)*rim;
        v.z+=.032*cup;
        v.x+=s*.005*t*rim;
        c.lerp(new Color(earColor),.63*(1-smoothstep(i,2,10))+.1*(1-t));
        c.lerp(new Color(hair),.79*smoothstep(i,8,12)+.27*cup);
        c.lerp(new Color(0xce8868),.61*cup*(1-cup*.49));
        if(t>.26&&t<.76)c.lerp(new Color(shine),.45*rim);
        const edge=1-smoothstep(Math.abs(t),.08,.54);
        c.lerp(new Color(hair),edge*.63+.29*smoothstep(i,6,11));
        if(t<0)c.multiplyScalar(1.22+.09*Math.sin(a*6));
      });
    model.hairRegion(false);
    for(let j=0;j<14;j++) {
      const f=j/13, root=.119+.013*sin(2.65*f)+.005*f;
      const x=s*root, y=2.102+.065*f, z=-1.045-.032*f;
      const cream=mix(hair,shine,.26+.12*sin(j*4.5));
      cord([[x-s*.008,y-.008,z,.0009],[x+s*.001,y,z-.006,.00058],
        [x+s*.002,y+.004+.003*sin(j*1.5),z-.008,.00012]],.001,hair,ear,3);
      cord([[x-s*.007,y-.008,z-.005,.00085],[x-s*.012,y-.004,z-.014,.00057],
        [x-s*(.019+.004*sin(8*j)),y+.003*sin(5.78*j),z-.015,.00012]],.001,cream,ear,3);
    }
    if(!tack) continue;
    const bit=[s*bitCentre[0],bitCentre[1],bitCentre[2]];
    model.surface('metal');
    ring(bit,bitRadius,.0045,steel,H,24);
    cord([[s*.077,1.589,-1.31],[s*.112,1.613,-1.322]],.005,steel,H);
    model.surface();
    const sidepiece=[[s*.108,1.643,-1.287],[s*.099,1.706,-1.264],
      [s*.11,1.769,-1.19],[s*.163,1.837,-1.117],[s*.151,1.946,-1.078],
      [s*.112,2.018,-1.012],[s*.085,2.063,-.98],[0,2.079,-.98]];
    const fitted=profile(sidepiece,4);
    cord(fitted,.008,leather,H,8);
    cord(fitted.map(([x,y,z])=>[x+s*.007,y,z+.003]),.00125,trim,H,5);
    cord(profile([[s*.145,1.952,-1.07],[s*.154,1.864,-1.031],[s*.15,1.808,-1.026],
      [s*.133,1.755,-1.028],[s*.101,1.715,-1.037],[s*.053,1.695,-1.048],
      [0,1.69,-1.052]],3),.007,leather,H,6);
    const brow=profile([[s*.141,1.967,-1.064],[s*.134,1.99,-1.124],[s*.11,2.014,-1.18],
      [s*.072,2.034,-1.2],[0,2.04,-1.212]],3);
    cord(brow,.01,leather,H,8);
    model.surface('metal');
    cord(brow.map(([x,y,z])=>[x*1.041,y,z-.007]),.003,brass,H,6);
    for(const [x,y,z] of [sidepiece[2],sidepiece[4],sidepiece[1]]) {
      oval([x,y,z],.011,.013,.011,brass,H,10,6);
      oval([x+s*.01,y,z],.004,.007,.006,trim,H,8,4);
    }
    model.surface();
  }
  if(tack) {
    loft([[0,1.689,-1.296,.101,.108,leather,H,chin],[0,1.694,-1.293,.102,.109,trim,H,chin],
      [0,1.714,-1.282,.099,.107,leather,H,chin],[0,1.718,-1.28,.097,.106,leather,H,chin]],leather,H,36);
    for(const offset of [0,.016]) loft([[0,1.695+offset,-1.293+offset*.55,.103-.145*offset,.11-.09*offset,piping,H,chin],
      [0,1.698+offset,-1.291+offset*.55,.103-.145*offset,.11-.09*offset,piping,H,chin]],piping,H,32);
  }
  model.hairRegion(true);
  oval([0,2.059,-1.038],.049,.031,.065,hair,H,14,7);
  for(let j=-6;j<=6;j++) {
    const f=j/6, dx=.014*sin(j*10.19), c=mix(hair,glint,.27+.25*cos(j*4.32));
    const arc=profile([[f*.029,2.069,-1.006,.015,.02],[f*.034,2.084+dx*.58,-1.081,.013,.019],
      [f*.044,2.084+dx*.54,-1.152,.012,.015],[f*.046+.014,2.073+dx*.32,-1.191,.01,.014],
      [f*.05+.009,2.042+dx*.4,-1.219,.009,.011],
      [f*.048-.008+dx*.54,2.001+.017*f+dx,-1.246+.01*f,.006,.007],
      [f*.042-.019+dx,1.96+.02*f+dx,-1.268+.009*f,.0006,.001]]);
    cord(arc,.01,c,fringe,6);
    const q=sin(j*2.49), tint=mix(hair,glint,.18+.14*q);
    cord([[f*.025,2.067,-1.017,.005],[f*.034,2.095,-1.031,.0032],
      [f*.042+dx,2.099+.01*q,-1.071,.0024],
      [f*.049+dx,2.092+.009*q,-1.125,.0012],[f*.047,2.078,-1.168,.00015]],.002,tint,fringe,4);
    cord(arc.slice(5).map(([x,y,z,w,d],i)=>[x+.006*sin(i*.57+j),y-.002*i,z-d,.00155-.000195*i]),.001,tint,fringe,3);
  }
  model.hairRegion(false);
  return function expression({time=0,speed=0,phase=0}={},stable) {
    // A short downstroke and a longer reopening. Both eyes blink together.
    const elapsed=(time+.31*blaze)%11.6;
    const since=elapsed-(elapsed<5.64?2.68:elapsed<9.95?5.64:9.95);
    const blink=smoothstep(since,0,.084)*(1-smoothstep(since,.099,.243));
    eyelids.scale.y=1-.975*blink;
    eyelids.rotation.x=.23*blink;
    lashes.scale.y=1-.68*blink;
    lashes.scale.x=1+.079*blink;
    lashes.rotation.x=.17*blink;
    lashes.position.y=lashes.rest.y-H.rest.y-.011*blink;
    const canter=smoothstep(speed,1,7);
    const breath=.5+.5*lerp(sin(time*2.07),cos(TAU*phase),canter);
    muzzle.scale.x=1+.023*breath+.018*canter;
    muzzle.scale.y=1+.062*breath+.048*canter;
    fringe.rotation.x=.024*sin(time*1.4)+.061*canter*sin(TAU*phase);
    fringe.rotation.z=.041*sin(time*1.78)+.025*canter*cos(TAU*phase);
    ears[0].rotation.y=.087*sin(time*.86);
    ears[1].rotation.y=.126*cos(time*1.12);
    // At rest glance towards the stable camera. The bit follows the head.
    if(stable) H.rotation.y+=(1-canter)*(.075+.047*cos(.69*time+.41*blaze));
  };
}

function buildLeg(model,C,spine,s,hind,sock,tack) {
  const {bone,loft,oval}=model;
  const {body,dark,points,shine}=C;
  const x=(hind?.153:.148)*s;
  const upper=bone(hind?'Hip':'Elbow',spine,x,hind?1.337:1.10,hind?.6:-.5);
  const stifle=hind?bone('Stifle',upper,x,.90,.406):upper;
  const cannon=bone(hind?'Hock':'Knee',stifle,x,hind?.578:.555,hind?.741:-.592);
  const foot=bone('Fetlock',cannon,x,.196,hind?.696:-.54);
  const legShade=(p,c,i,j,a,t)=>{
    c.multiplyScalar(1+.18*a*s);
    if(t<0) c.multiplyScalar(1+.27*t);
    if(p.y<.84) {
      // Narrow the channel along the flexor tendons and round the cannon.
      const furrow=Math.exp(-((t+.39)**2)/.047);
      p.x-=.005*a*furrow;
      c.multiplyScalar(1-.22*furrow);
    }
  };
  model.coatRegion(true);
  if(hind) {
    const quarter=profile([
      [.839,.424,.062,.085,0],[.897,.442,.101,.141,0],
      [.961,.525,.124,.212,.01],[1.059,.602,.143,.267,.08],
      [1.178,.638,.164,.303,.33],[1.298,.641,.184,.321,.68],
      [1.407,.626,.181,.314,.93],[1.50,.617,.147,.254,1],
      [1.563,.613,.103,.172,1],[1.602,.607,.056,.088,1]
    ]);
    loft(quarter.map(([y,z,w,d,k])=>[x,y,z,w,d,body,[upper,spine,MathUtils.clamp(k,0,1)]]),
      body,upper,22,'y',(p,c,i,j,a,t)=>{
        p.x=x+(p.x-x)*(1-.075*t-.108*t*t);
        p.z-=.028*t*(1-t*t);
        // Sweep the point of the hip back under the saddle pad.
        p.z+=.096*smoothstep(p.y,1.27,1.49)*smoothstep(t,.16,.8);
        legShade(p,c,i,j,a,t);
      });
    loft([[x,.477,.729,.031,.041,points,cannon],[x,.513,.734,.04,.052,points,[stifle,cannon,.91]],
      [x,.551,.737,.048,.061,points,[stifle,cannon,.69]],[x,.593,.742,.056,.077,points,[stifle,cannon,.31]],
      [x,.626,.743,.053,.087,mix(dark,points,.75)],[x,.645,.731,.049,.092,mix(dark,points,.66)],
      [x,.668,.708,.049,.091,mix(dark,points,.5)],[x,.697,.682,.054,.106,dark],
      [x,.754,.628,.066,.126,dark],[x,.803,.565,.084,.156,body],
      [x,.866,.512,.102,.179,body],[x,.914,.488,.106,.171,body],
      [x,1.011,.498,.071,.101,body]],body,stifle,16,'y',legShade);
  } else {
    loft([[x,.47,-.581,.03,.039,points,cannon],[x,.493,-.583,.038,.05,points,[upper,cannon,.94]],
      [x,.522,-.589,.048,.058,points,[upper,cannon,.79]],
      [x,.548,-.592,.057,.068,points,[upper,cannon,.5]],[x,.581,-.59,.056,.066,points,[upper,cannon,.21]],
      [x,.631,-.58,.045,.054,mix(points,dark,.39)],[x,.689,-.563,.049,.063,dark],
      [x,.78,-.538,.062,.086,dark],[x,.872,-.507,.081,.107,mix(dark,body,.57)],
      [x,.949,-.498,.097,.116,body],[x,1.005,-.506,.11,.139,body,[upper,spine,.06]],
      [x,1.079,-.541,.132,.164,body,[upper,spine,.25]],
      [x,1.167,-.579,.149,.218,body,[upper,spine,.63]],
      [x,1.242,-.591,.148,.222,body,[upper,spine,.91]],
      [x,1.325,-.554,.14,.208,body,spine],[x,1.412,-.505,.128,.177,body,spine],
      [x*.941,1.489,-.477,.11,.139,body,spine],
      [x*.716,1.554,-.413,.071,.081,body,spine]],body,upper,18,'y',legShade);
  }
  const z=foot.rest.z, shaft=(y)=>lerp(z,cannon.rest.z,(y-.196)/(cannon.rest.y-.196));
  const rows=[.14,.177,.208,.246,.3,.363,.431,.492,cannon.rest.y,cannon.rest.y+.043];
  const radii=[.029,.047,.051,.038,.032,.031,.033,.037,.046,.027];
  loft(rows.map((y,i)=>[x,y,shaft(y),radii[i],radii[i]*1.33]),points,cannon,14,'y',
    (p,c,i,j,a,t)=>{
      if(sock) c.lerp(new Color(white),1-smoothstep(p.y+.034*a*t,sock-.009,sock+.009));
      legShade(p,c,i,j,a,t);
    });
  model.coatRegion(false);
  const lower=sock?white:points;
  loft([[x,.061,z-.082,.041,.049],[x,.107,z-.053,.061,.067],
    [x,.146,z-.037,.049,.057],[x,.186,z,.048,.066],
    [x,.224,z+.004,.039,.045],[x,.244,z,.021,.032]],lower,foot,14,'y',legShade);
  const hoof=sock?0x8d7766:0x342a2b;
  loft([[x,.006,z-.092,.071,.09,0x383036],[x,.017,z-.095,.074,.093,0x544c49],
    [x,.027,z-.095,.074,.093,hoof],[x,.086,z-.07,.064,.075,hoof],
    [x,.099,z-.065,.061,.069,shade(hoof,.63)],[x,.109,z-.061,.06,.068,lower],
    [x,.119,z-.057,.051,.06,lower]],hoof,foot,20,'y',(p,c,i,j,a,t)=>{
      if(i>2) p.y+=.014*t;
      c.multiplyScalar(.94+.11*cos(8*j)+.1*a*s);
    });
  // The open heels of the shoe are visible as the hind feet fold up.
  model.surface('metal');
  model.cord(Array.from({length:19},(_,i)=>{
    const a=(i-9)*.276;
    return [x+.059*sin(a),.008,z-.092-.075*cos(a)];
  }),.007,0x938982,foot,5);
  model.surface();
  if(tack) {
    const h=hind?.34:.451;
    const guard=shade(leather,.8), binding=shade(trim,.58);
    loft([[x,.188,shaft(.188),.053,.066,binding],[x,.201,shaft(.201),.061,.074,guard],
      [x,.236,shaft(.236),.057,.07,guard],[x,.271,shaft(.271),.049,.061],
      [x,h-.018,shaft(h-.018),.047,.062],[x,h,shaft(h),.048,.064,binding]],boot,cannon,14);
    for(const y of [h-.047,hind?.217:.249]) {
      const w=y<.25?.06:.052;
      loft([[x,y,shaft(y),w,.073,binding],[x,y+.005,shaft(y+.005),w+.002,.074,leather],
        [x,y+.027,shaft(y+.027),w,.072,leather],[x,y+.031,shaft(y+.031),w,.071,binding]],leather,cannon,12);
      model.surface('metal');
      oval([x+s*w,y+.014,shaft(y)],.005,.007,.009,brass,cannon,6,3);
      model.surface();
    }
  }
  return {s,hind,upper,stifle,cannon,foot};
}

function buildTail(model,C,spine) {
  const {bone,cord}=model;
  const path=[[1.496,.826,.036],[1.451,.974,.069],[1.312,1.069,.078],
    [1.107,1.116,.083],[.885,1.144,.093],[.667,1.156,.113],[.455,1.171,.113],[.305,1.211,.088]];
  let parent=spine;
  const tail=path.map(([y,z])=>parent=bone('Tail',parent,0,y,z));
  // In-between rings share the adjacent bones. Locks fan out below the
  // dock and taper separately, with a few loose hairs breaking the edge.
  const samples=profile(path,2);
  const weights=samples.map((_,i)=>i%2?[tail[(i-1)/2],tail[(i+1)/2],.5]:tail[i/2]);
  model.hairRegion(true);
  const locks=16;
  for(let j=0;j<=locks;j++) {
    const a=j*TAU/locks, twist=.194*cos(j*3.71);
    const color=mix(C.hair,C.glint,j===0?0:.22+.20*cos(j*7.84));
    const strand=samples.map(([y,z,w],i)=>{
      const t=i/(samples.length-1);
      const angle=a+twist*sin(9*t+a)+.21*sin(6*t);
      const spread=j===0?0:w*(.68+(.25+.21*cos(7*j))*t*t);
      const wave=.023*t*sin(12*t+j*1.46);
      const r=w*(j===0?.805:.283+.054*sin(i*.7+j))*(1-.98*smoothstep(t,.71,1));
      const x=spread*sin(angle)+wave+.013*sin(8*t);
      const depth=spread*cos(angle);
      const drop=(j===0?.038:.082*sin(4.3*j)-.025)*t**3;
      const col=shade(color,.98+.25*cos(11*t+a));
      return [x,y+drop+depth*(1-smoothstep(t,0,.22)),z+depth*.78+wave,r,.87*r,col,weights[i]];
    });
    cord(strand,.043,color,spine,j===0?8:5);
    if(!j) continue;
    for(const k of sides) {
      const phase=a+.38*k;
      const filament=strand.map(([x,y,z,r,h,c,b],i)=>{
        const t=i/(samples.length-1);
        const fine=.0033*(1-t*t)+.00029;
        const drift=t*.022*sin(12*t+j*k);
        return [x+(r+.009)*sin(phase)+drift,y+t*t*.054*sin(j*k),
          z+(r+.009)*cos(phase)-drift,fine,fine,mix(c,C.glint,.32+.16*k),b];
      });
      cord(filament,.003,color,spine,3);
    }
  }
  model.hairRegion(false);
  return tail;
}

export function createHorse(coat='bay',{rider=true,tack=true,accent='#164b48',pov=false}={}) {
  const C=coats[coat]??coats.bay;
  const model=sculpt(C,tack), {bone}=model;
  const group=new Group();
  const spine=bone('Spine',null,0,1.22,0);
  const neck=bone('Neck',spine,0,1.36,-.55);
  const head=bone('Head',neck,0,1.925,-1.065);
  const ears=sides.map(s=>bone('Ear',head,.073*s,2.04,-1.036));
  buildBody(model,C,spine,neck,pov);
  const expression=buildHead(model,C,head,ears,tack);
  const legs=[0,1,2,3].map(i=>buildLeg(model,C,spine,sides[i%2],i>1,C.socks[i],tack));
  const tail=buildTail(model,C,spine);
  if (tack) saddle(model,spine,accent);
  const person=rider?riderModel(model,spine,accent):null;
  if(tack) reins(model,head,spine,person,pov);
  const horse=model.finish();
  for(const ear of ears) ear.scale.set(.91,.84,.9);
  group.add(horse);
  const pose=animator({spine,neck,head,ears,legs,tail,person});
  function update(state) {
    pose(state);
    expression(state,!rider&&!pov);
  }
  update();
  function dispose() {
    horse.geometry.dispose();
    horse.material.map?.dispose();
    horse.material.dispose();
    horse.skeleton.dispose();
    group.remove(horse);
  }
  return {group,legs,update,dispose};
}

function saddle(model,spine,accent) {
  const {loft,cord,oval,sheet}=model;
  const pad=mix(accent,white,.015);
  function surface(t,z,h=0) {
    const w=.351-.176*z*z, r=.375-.122*Math.max(0,z-.16);
    const top=1.568+.192*z*z+.66*Math.max(0,-z-.15)**2;
    return [(w*(1-.11*cos(t)-.128*cos(t)**2)+h)*sin(t),top-r+(r+h-.4*Math.max(0,-cos(t))*Math.max(0,-z-.17))*cos(t),z];
  }
  function edge(u,v,h=0) {
    const t=1.65*(u*2-1);
    const cut=.035*Math.max(0,Math.abs(t)-1.3)/.35;
    return surface(t,lerp(-.277+cut,.47-cut,v)+.034*cos(t*2),h+.024);
  }
  model.surface('cloth');
  sheet(18,30,(v,u)=>{
    const t=Math.abs(2*u-1);
    const col=shade(pad,.68+.68*smoothstep(t,.55,.91)+.27*smoothstep(v,.61,.92));
    return [edge(u,v),col,[.009+.109*v,.15+.45*u]];
  },spine);
  const border=[];
  for(let i=0;i<=24;i++) border.push(edge(i/24,0,.002));
  for(let i=1;i<=16;i++) border.push(edge(1,i/16,.002));
  for(let i=23;i>=0;i--) border.push(edge(i/24,1,.002));
  for(let i=15;i>=0;i--) border.push(edge(0,i/16,.002));
  cord(border,.011,shade(pad,.47),spine,6);
  cord(border.map(([x,y,z])=>[x*1.026,y+.004,z]),.0048,white,spine,5);
  model.surface();
  sheet(4,26,(v,u)=>[surface((u*2-1)*PI,-.349+v*.109,.032),leather],spine);
  const girth=(z)=>Array.from({length:29},(_,i)=>surface(PI*(i/14-1),z,.035));
  cord(girth(-.349),.008,trim,spine);
  cord(girth(-.24),.009,trim,spine);
  for(const s of sides) {
    // Embroidered horseshoe crest stitched into the lower rear corner.
    model.surface('cloth');
    const badge=(a,b,h)=>edge(.5+s*(.398+a*.062),.805+b*.087,h);
    for(const [h,r,c] of [[.003,.007,shade(pad,.5)],[.009,.0038,piping]]) {
      cord(Array.from({length:29},(_,i)=>badge(cos(i*TAU/28),sin(i*TAU/28),h)),r,c,spine,4);
    }
    cord(Array.from({length:17},(_,i)=>{
      const a=(i-8)*.262;
      return badge(.58*cos(a),.51*sin(a),.008);
    }),.007,white,spine,5);
    model.surface();
    loft([[s*.355,1.219,-.068,.017,.099],[s*.364,1.289,-.081,.044,.208],
      [s*.338,1.38,-.106,.058,.228],[s*.278,1.495,-.095,.073,.22],
      [s*.18,1.59,-.049,.081,.217],[s*.099,1.621,.016,.083,.178]],leather,spine,16);
    cord([[s*.38,1.292,-.23,.014],[s*.361,1.375,-.264,.048],
      [s*.293,1.498,-.234,.056],[s*.202,1.582,-.19,.019]],.042,trim,spine,8);
    cord(profile([[s*.396,1.254,.085],[s*.412,1.287,-.117],[s*.401,1.383,-.151],
      [s*.374,1.452,-.168],[s*.345,1.505,-.144],[s*.256,1.564,-.128]]),.004,trim,spine);
    const strap=profile([[s*.253,1.56,.019],[s*.352,1.466,.005],[s*.41,1.324,-.024],
      [s*.396,1.236,-.073],[s*.375,1.135,-.146],[s*.389,1.031,-.194]]);
    cord(strap.map(([x,y,z])=>[x,y,z,.008,.016]),.014,leather,spine,8);
    cord(strap.map(([x,y,z])=>[x+s*.007,y,z+.01]),.0016,trim,spine,4);
    model.surface('metal');
    oval([s*.366,1.494,-.04],.006,.012,.012,brass,spine,8,5);
    cord(profile([[s*.39,1.034,-.188],[s*.444,.987,-.192],[s*.455,.913,-.194],
      [s*.441,.904,-.194],[s*.342,.904,-.194],[s*.331,.917,-.194],[s*.34,.981,-.192],
      [s*.39,1.034,-.188]]),.008,steel,spine,6);
    model.surface('matte');
    cord([[s*.338,.913,-.194],[s*.448,.913,-.194]],.011,boot,spine,5);
    model.surface();
  }
  loft([[-.0,1.633,-.251,.097,.041],[0,1.592,-.157,.158,.068],
    [0,1.58,-.013,.18,.063],[0,1.59,.159,.208,.065],[0,1.64,.241,.192,.062],
    [0,1.669,.285,.141,.041]],leather,spine,18,'z');
  cord([[-.18,1.608,.174],[-.175,1.657,.228],[-.117,1.683,.276],[0,1.694,.302],
    [.117,1.683,.276],[.175,1.657,.228],[.18,1.608,.174]],.012,piping,spine);
}

function riderModel(model,spine,accent) {
  const {bone,loft,oval,cord,surface}=model;
  const torso=bone('Rider',spine,0,1.697,.052);
  const helmet=bone('Helmet',torso,0,2.217,.012);
  const pelvis=bone('Pelvis',spine,0,1.697,.052);
  const forearms=[],skin=0xd89b7a,breeches=0xebe9e2;
  const coat=mix(0x1d293f,accent,.075),seam=shade(coat,.41);
  const edge=shade(coat,1.52), gold=0xcbac79,clothWhite=0xf6f5ee;
  const under=0x211a1a, hair=0x482922;
  surface('cloth');
  // A continuous seat carries the rising hips between the trouser legs.
  loft([[0,1.613,.056,.099,.071],[0,1.625,.063,.14,.095],
    [0,1.655,.061,.173,.12],[0,1.702,.054,.184,.127],
    [0,1.742,.052,.158,.105],[0,1.773,.049,.133,.09]],
    breeches,pelvis,20,'y',(p,c,i,j,a,b)=>{
      c.multiplyScalar((.56+.18*a*a)*(.95-.2*b));
    });
  // Shape the back around the shoulder blades. Taper the waist and flare
  // the two vents over the saddle. Keep the skirt tied to the pelvis.
  const jacket=[
    [1.662,.079,.185,.135,0],[1.681,.078,.184,.136,0],[1.746,.062,.168,.124,.14],
    [1.782,.056,.149,.111,.31],[1.809,.052,.145,.11,.55],[1.838,.048,.137,.104,.78],
    [1.851,.049,.14,.107,.88],[1.886,.044,.128,.098,.98],[1.911,.039,.131,.102,1],
    [1.936,.034,.137,.106,1],[1.974,.023,.145,.115,1],[2.02,.005,.151,.132,1],
    [2.055,.006,.156,.129,1],[2.094,.013,.166,.117,1],[2.131,.018,.178,.1,1],
    [2.151,.022,.165,.084,1],[2.176,.021,.112,.072,1],[2.192,.022,.072,.065,1]
  ];
  const panels=jacket.map(([y,z,w,d,k])=>[0,y,z,w,d,coat,[pelvis,torso,k]]);
  loft(panels,coat,torso,32,'y',(p,c,i,j,a,b)=>{
    const back=Math.max(0,-b), front=Math.max(0,b);
    p.y+=Math.max(0,1-i/3)*(.138*front+.058*a*a);
    const vent=i<4&&(j===13||j===19), dart=j===16||j===13||j===19;
    const crease=.005*sin(6*a+2*i)*smoothstep(i,2,5)*(1-smoothstep(i,9,14));
    p.z+=crease*back+(vent?-.02:dart?-.0025:0);
    p.z+=back*.012*(1-Math.abs(a))*smoothstep(i,7,12);
    c.multiplyScalar((vent?.31:dart?.62:1)*(1+crease*51-.37*a*a-.29*(1-smoothstep(i,0,5))));
    if(front>(i===11?.99:.94)&&i>=11) c.set(clothWhite);
  });
  for(const s of sides) {
    const line=panels.slice(1,15).map(([x,y,z,w,d,c,b],i)=>{
      const a=.52+.095*smoothstep(i,3,12);
      return [s*w*a,y+(i===0?.011:0),z+d*Math.sqrt(1-a*a)+.002,.002,.002,seam,b];
    });
    cord(line,.002,seam,torso,4);
    // Lapel, flapped pocket and waist tab
    cord([[s*.092,2.175,-.039,.012],[s*.082,2.126,-.078,.017],
      [s*.066,2.098,-.099,.023],[s*.069,2.091,-.1,.016],
      [s*.044,2.045,-.115,.018],[s*.012,1.985,-.094,.006]],.015,edge,torso,7);
    cord([[s*.082,1.821,-.033,.006],[s*.114,1.82,-.015,.012],
      [s*.141,1.81,.032,.009]],.009,edge,[pelvis,torso,.52],6);
    oval([s*.078,1.817,.144],.009,.009,.007,gold,[pelvis,torso,.61],8,4);
  }
  for(let i=0;i<4;i++) {
    const y=[1.847,1.895,1.94,1.983][i], z=[-.058,-.056,-.071,-.097][i];
    oval([.001,y,z],.0075,.0075,.006,gold,[pelvis,torso,Math.min(1,.85+.15*i)],7,4);
  }
  loft([[0,2.112,-.033,.052,.071],[0,2.179,.009,.073,.075],
    [0,2.207,.012,.068,.068],[0,2.224,.011,.062,.067]],clothWhite,torso,16);
  loft([[0,2.147,.033,.125,.075],[0,2.183,.034,.096,.076],
    [0,2.196,.031,.082,.072]],navy,torso,20);
  loft([[0,2.19,.032,.09,.074],[0,2.195,.032,.086,.074]],shade(gold,.68),torso,20);

  // Sculpt the jaw, cheekbones, nasal bridge and brow ridges as one surface.
  surface('skin');
  loft([[0,2.175,.019,.055,.052,skin,torso],[0,2.215,.013,.055,.056,skin,[torso,helmet,.29]],
    [0,2.247,.007,.053,.054],[0,2.276,.002,.049,.054],[0,2.302,-.005,.064,.071]],shade(skin,.84),helmet,16);
  const face=[
    [2.26,-.066,.022,.027],[2.27,-.048,.039,.054],[2.285,-.032,.056,.071],
    [2.294,-.028,.061,.075],[2.302,-.025,.064,.077],[2.313,-.023,.067,.078],
    [2.324,-.02,.071,.082],[2.336,-.018,.074,.081],[2.349,-.015,.076,.078],
    [2.363,-.013,.078,.087],[2.389,-.009,.078,.09],[2.429,.002,.075,.08]
  ];
  loft(face.map(([y,z,w,d])=>[0,y,z,w,d]),skin,helmet,24,'y',(p,c,i,j,a,b)=>{
    if(b>0) {
      p.z-=.023*a*a*b;
      if(i===5||i===6) p.z-=.004*b;
      if(i===7||i===8) c.multiplyScalar(.85);
      p.y+=(1-b)*.02*(1-smoothstep(i,3,8));
    }
    c.multiplyScalar(.92-.24*smoothstep(i,8,10));
  });
  loft([[0,2.308,-.101,.008,.006],[0,2.313,-.109,.014,.01],
    [0,2.319,-.111,.011,.013],[0,2.343,-.098,.006,.011],
    [0,2.362,-.093,.009,.007]],skin,helmet,10);
  oval([0,2.293,-.103],.019,.0045,.004,0x98594f,helmet,9,4);
  cord([[-.018,2.294,-.101],[0,2.292,-.107],[.018,2.294,-.101]],.0011,0x713832,helmet,4);
  for(const s of sides) {
    oval([s*.011,2.312,-.114],.004,.002,.004,0x72352c,helmet,6,4);
    oval([s*.075,2.33,.003],.011,.026,.014,skin,helmet,9,6);
    oval([s*.083,2.334,.001],.004,.014,.008,0xa16053,helmet,6,4);
    oval([s*.082,2.312,-.003],.004,.004,.004,gold,helmet,6,4);
    oval([s*.032,2.347,-.092],.012,.0045,.004,0xceaea1,helmet,8,4);
    oval([s*.031,2.347,-.095],.004,.004,.0025,0x322828,helmet,7,4);
    cord([[s*.018,2.345,-.094],[s*.031,2.351,-.097],[s*.043,2.349,-.093],
      [s*.05,2.35,-.09]],.0015,under,helmet,4);
    cord([[s*.015,2.357,-.099,.002],[s*.035,2.362,-.098,.003],
      [s*.055,2.357,-.088,.0008]],.002,hair,helmet,4);
  }
  // Swept hair above the nape, tucked into a pinned coil.
  model.hairRegion(true);
  loft([[0,2.253,.069,.04,.033],[0,2.275,.063,.063,.05],
    [0,2.323,.04,.082,.074],[0,2.37,.021,.09,.093],[0,2.423,.014,.083,.082]],hair,helmet,20);
  oval([0,2.274,.117],.061,.042,.044,under,helmet,16,9);
  for(let j=0;j<13;j++) {
    const a=j*TAU/13;
    const coil=[];
    for(let k=0;k<8;k++) {
      const t=k/7, w=a+.94*t, r=sin(t*2.1+.35);
      coil.push([.06*r*cos(w),2.274+.041*r*sin(w),.12+.037*cos(t*2.1+.35),
        .009+.005*t]);
    }
    cord(coil,.012,j%3===0?0x663e2b:hair,helmet,5);
  }
  for(const s of sides) for(let j=0;j<5;j++) {
    const a=j*.296;
    const x=s*cos(a), z=sin(a);
    cord([[.087*x,2.37,.031+z*.08,.012],[.084*x,2.33,.042+z*.07,.011],
      [.064*x,2.291,.069+z*.046,.009],[.031*x,2.267,.112,.005]],
      .009,j%2?0x653927:hair,helmet,5);
  }
  model.hairRegion(false);
  surface('leather');
  for(const s of sides) {
    cord([[s*.092,2.379,-.032],[s*.083,2.316,-.024],[s*.067,2.287,-.026],
      [s*.035,2.262,-.04],[0,2.252,-.046]],.006,boot,helmet,6);
    cord([[s*.083,2.363,.063],[s*.081,2.322,.028],[s*.077,2.304,-.024]],.005,boot,helmet,5);
  }
  // Vented shell with a swept brim and a dipped rear edge.
  const shell=profile([[0,2.36,.006,.101,.12],[0,2.379,.007,.11,.126],
    [0,2.404,.008,.112,.125],[0,2.443,.01,.104,.11],[0,2.473,.013,.085,.089],
    [0,2.495,.011,.056,.057],[0,2.504,.011,.023,.025],[0,2.506,.011,.005,.004]]);
  function slope(p,c,i,j,a,b) {
    p.y+=.022*b*(1-smoothstep(p.y,2.36,2.495));
  }
  surface('matte');
  loft(shell,jet,helmet,32,'y',(p,c,i,j,a,b)=>{
    slope(p,c,i,j,a,b);
    if(Math.abs(a)<.33) c.set(0x292936);
    if(i>2&&i<10&&Math.abs(a)>.1&&Math.abs(a)<.25) c.set(0x080812);
  });
  loft([[0,2.356,.006,.101,.119],[0,2.365,.007,.106,.123]],boot,helmet,28,'y',slope);
  loft([[0,2.372,.007,.11,.126],[0,2.375,.007,.11,.127]],gold,helmet,28,'y',slope);
  oval([0,2.376,-.099],.111,.009,.094,jet,helmet,22,6,-.19);
  oval([0,2.374,.132],.01,.009,.004,gold,helmet,9,5);

  for(const s of sides) {
    surface('cloth');
    const leg=[[1.269,-.224,.398,.05,.063,0],[1.313,-.235,.403,.063,.07,0],
      [1.33,-.24,.402,.067,.074,0],[1.347,-.242,.4,.065,.073,0],
      [1.361,-.244,.399,.07,.079,0],[1.393,-.241,.39,.073,.086,.04],
      [1.425,-.23,.379,.076,.096,.12],[1.459,-.211,.364,.08,.11,.22],
      [1.51,-.167,.332,.089,.121,.43],[1.58,-.098,.277,.101,.132,.65],
      [1.628,-.05,.227,.111,.133,.83],[1.66,-.01,.18,.114,.128,.94],
      [1.698,.031,.141,.114,.114,1],[1.729,.046,.119,.092,.098,1],
      [1.749,.05,.106,.062,.076,1]];
    loft(leg.map(([y,z,x,w,d,k])=>[s*x,y,z,w,d,breeches,[spine,pelvis,k]]),
      breeches,pelvis,16,'y',(p,c,i,j,a,b)=>{
        const outside=s*a;
        c.multiplyScalar(.71+.29*outside-.27*smoothstep(i,10,14));
        if(i===3||outside>.99) c.multiplyScalar(.86);
        if(i===3||i===4) p.y+=.017*b;
      });
    surface('leather');
    const calf=[[.931,-.078,.389,.041,.055],[.981,-.088,.391,.05,.056],
      [1.005,-.095,.391,.046,.054],[1.017,-.098,.393,.051,.057],
      [1.031,-.109,.395,.05,.055],[1.092,-.14,.402,.055,.063],
      [1.157,-.165,.41,.062,.072],[1.212,-.195,.415,.065,.079],
      [1.268,-.216,.413,.063,.075],[1.287,-.224,.408,.066,.075],
      [1.327,-.236,.405,.07,.079]];
    loft(calf.map(([y,z,x,w,d],i)=>[x*s,y,z,w,d,i>8?0x26232c:boot]),boot,spine,16,'y',
      (p,c,i,j,a,b)=>{
        p.y+=.022*s*a*smoothstep(i,7,10);
        if(i===8||j===8) c.multiplyScalar(.36);
      });
    oval([s*.474,1.331,-.23],.005,.007,.007,gold,spine,6,4);
    loft([[s*.391,.881,-.131,.051,.126],[s*.391,.9,-.137,.054,.133],
      [s*.391,.937,-.136,.055,.134],[s*.391,.958,-.122,.054,.108],
      [s*.391,.978,-.103,.051,.081],[s*.391,1.004,-.095,.045,.052]],boot,spine,16,'y',
      (p,c,i,j,a,b)=>{p.y+=.019*b;if(i===0)c.set(jet);});
    loft([[s*.391,.843,-.062,.043,.04],[s*.391,.885,-.064,.05,.054]],jet,spine,12);
    cord([[s*.444,.935,-.089],[s*.433,.93,-.022],[s*.396,.929,-.008],
      [s*.388,.94,.032]],.006,steel,spine,5);

    // Relaxed shoulder seam, shaped upper arm and gathered elbow.
    const arm=bone('Arm',torso,s*.162,2.109,.024);
    const hand=bone('Forearm',arm,s*.2,1.839,.002);
    forearms.push({arm,hand,s});
    surface('cloth');
    const sleeve=[[1.797,.004,.199,.028,.029],[1.817,.002,.202,.046,.044],
      [1.843,.004,.202,.05,.049],[1.869,.003,.202,.048,.047],
      [1.879,.005,.201,.054,.052],[1.898,.002,.199,.051,.051],
      [1.962,.001,.193,.056,.062],[2.026,.005,.184,.061,.068],
      [2.088,.016,.172,.065,.07],[2.119,.02,.163,.061,.065],
      [2.139,.022,.153,.049,.053],[2.149,.022,.14,.03,.035]];
    loft(sleeve.map(([y,z,x,w,d],i)=>[s*x,y,z,w,d,coat,[arm,torso,smoothstep(i,8,12)]]),
      coat,arm,16,'y',(p,c,i,j,a,b)=>{
        if(i<6)p.y+=.012*s*a;
        c.multiplyScalar((i===3||i===5?.74:1)*(.82+.18*s*a));
      });
    cord([[s*.2,1.842,.037,.032],[s*.2,1.839,.007,.05],
      [s*.202,1.835,-.037,.054],[s*.199,1.827,-.09,.052],
      [s*.188,1.82,-.14,.047],[s*.169,1.805,-.222,.039],
      [s*.165,1.802,-.249,.04]],.046,coat,hand,14);
    cord([[s*.165,1.802,-.248],[s*.162,1.8,-.262]],.035,clothWhite,hand,12);
    for(let k=0;k<3;k++) oval([s*(.202+k*.005),1.803,-.227+.017*k],
      .004,.005,.005,gold,hand,6,4);
    surface('leather');
    oval([s*.157,1.804,-.294],.032,.045,.053,boot,hand,12,7,.41);
    for(let k=0;k<4;k++) {
      const y=1.828-.014*k,z=-.328+.005*k;
      cord([[s*.173,y,z+.018,.011],[s*.162,y,z-.015,.011],
        [s*.139,y-.005,z-.01,.009],[s*.133,y-.006,z+.012,.008]],.01,boot,hand,6);
    }
    cord([[s*.15,1.835,-.287,.017],[s*.139,1.836,-.311,.014],
      [s*.137,1.822,-.331,.009]],.013,0x302934,hand,7);
  }
  surface();
  return {torso,helmet,forearms,pelvis};
}

function reins(model,head,spine,rider,pov) {
  // Compute the two endpoints in the horse's frame, so the reins stay
  // taut between the bit and glove when rider and neck rotate separately.
  function anchor(joint,x,y,z) {
    const pivot=model.bone('Rein',spine,x,y,z);
    const offset=vec(x,y,z).sub(joint.rest);
    function follow(){
      const v=pivot.position.copy(offset);
      for(let b=joint;b!==spine;b=b.parent) v.applyQuaternion(b.quaternion).add(b.position);
    }
    return {pivot,follow};
  }
  const [width,y,z]=bitCentre;
  const bitY=y-.004, bitZ=z+bitRadius-.002;
  for(const s of sides) {
    if(rider) {
      const arm=rider.forearms[(s+1)/2];
      const bit=anchor(head,s*width,bitY,bitZ);
      const grip=anchor(arm.hand,s*.147,1.813,-.322);
      arm.follow=()=>{bit.follow(); grip.follow();};
      const path=[];
      for(let k=0;k<=8;k++) {
        const t=k/8, curve=sin(t*PI);
        path.push([s*(lerp(width,.147,t)+.094*curve),lerp(bitY,1.813,t)-.032*curve,
          lerp(bitZ,-.322,t),.005,.008,leather,[bit.pivot,grip.pivot,t]]);
      }
      model.cord(path,.006,leather,spine,6);
      continue;
    }
    const to=spine;
    const path=[[s*width,bitY,bitZ,.006,.008,leather,head],
      [s*.141,1.597,-1.117,.006,.008,leather,[head,to,.16]],
      [s*.172,1.607,-.971,.006,.008,leather,[head,to,.36]],
      [s*.218,1.642,-.775,.006,.008,leather,[head,to,.55]],
      [s*.221,1.703,-.586,.006,.008,leather,[head,to,.74]],
      [s*.211,1.756,-.439,.006,.008,leather,[head,to,.9]]];
    if(pov) {
      for(let i=1;i<path.length;i++) {
        path[i][0]+=s*i*.011;
        path[i][1]+=i*.032;
      }
      path.push([s*.221,1.948,-.302,.008,.011,leather,to],[s*.213,1.906,-.127,.007,.01,leather,to]);
    } else path.push([s*.130,1.725,-.396],[0,1.695,-.365]);
    model.cord(path,.007,leather,to,8);
  }
}

// Absolute sagittal segment angles in degrees. The outside hind and leading
// foreleg surround the diagonal pair for the three distinct beats of a canter.
const canterFore=[
  [30,30,3],[7,5,0],[-17,-20,-8],[-29,-44,-55],[-22,-75,-97],
  [8,-77,-103],[36,-53,-91],[50,-18,-54],[49,15,-18],[42,32,5]
];
const canterHind=[
  [48,-24,21,3],[27,-40,7,0],[9,-51,-10,-7],[-5,-56,-27,-52],[-3,-65,-39,-80],
  [20,-77,-36,-84],[44,-74,-16,-68],[61,-52,7,-39],[67,-33,24,-9],[61,-20,30,3]
];
// The forearms come up first. The hocks trail the push off the ground,
// flex under the body as they cross the rail, then follow the front feet.
const jumpFore=[
  [17,-9,-24],[48,-44,-78],[72,-63,-107],[76,-63,-113],[77,-58,-111],
  [76,-56,-108],[70,-47,-95],[57,-24,-71],[46,4,-38],[36,17,-12],[25,17,0]
];
const jumpHind=[
  [39,-40,6,0],[10,-44,-17,-29],[-9,-55,-40,-64],[-4,-70,-53,-81],
  [16,-80,-57,-93],[36,-81,-49,-88],[52,-80,-37,-81],[63,-83,-27,-89],
  [61,-78,-15,-77],[47,-58,-4,-44],[34,-40,6,-9]
];

function sample(track,t,column,loop) {
  const n=track.length;
  const f=t*(loop?n:n-1);
  const i=Math.min(n-1,Math.floor(f)), k=f-i;
  const a=track[loop?(i+n-1)%n:Math.max(0,i-1)][column];
  const b=track[i][column];
  const c=track[loop?(i+1)%n:Math.min(i+1,n-1)][column];
  const d=track[loop?(i+2)%n:Math.min(i+2,n-1)][column];
  return b+.5*k*(c-a+k*(2*a-5*b+4*c-d+k*(3*(b-c)+d-a)));
}
function angleOf(a,b) {
  return atan2(a.z-b.z,a.y-b.y)/rad;
}
function prepareLeg(leg) {
  const {hind,upper,stifle,cannon,foot}=leg;
  const bones=hind?[upper,stifle,cannon,foot]:[upper,cannon,foot];
  const neutral=bones.map((b,i)=>i===bones.length-1?0:angleOf(b.rest,bones[i+1].rest));
  const running=hind?canterHind:canterFore;
  const jumping=hind?jumpHind:jumpFore;
  const delay=(leg.s>0?.172:0)+(hind?0:.172);
  // A relaxed, slightly open stance keeps the pairs of legs distinct in profile.
  const idle=neutral.map((angle,i)=>angle+(i===bones.length-1?0:leg.s*(hind?1.6:4.2)));
  const {y:uy,z:uz}=upper.position;
  return function move(phase,stride,gait,progress,air,pitch,roll,lift,altitude) {
    const p=phase-delay-Math.floor(phase-delay);
    const stance=p>.62?p-1:p;
    const planted=1-smoothstep(Math.abs(stance-.115),.115,.218);
    // Extend a longer stride at the gallop. In collection the forearms
    // lift more and the hocks gather under the belly sooner.
    const extension=MathUtils.clamp((stride-4.18)/.27,-1,1);
    const lengthen=extension*(hind?3:5)*cos(TAU*(p-.89));
    const fold=extension*(1-smoothstep(Math.abs(p-.63),0,.24));
    const lead=leg.s>0?6*(1-smoothstep(Math.abs(stance),.05,.23)):0;
    // Keep a small lead in the air too, particularly as the forelegs reach out.
    const reach=hind?.028:.013+.036*smoothstep(progress,.52,.79);
    const t=MathUtils.clamp(progress-leg.s*reach,0,1);
    let y=uy,z=uz,offset=0;
    for(let i=0;i<bones.length;i++) {
      const bend=hind?(i===1?-5:0):(i===0?-4:6);
      const angle=sample(running,p,i,true)+(i<bones.length-1?lead+lengthen+bend*fold:0);
      const a=lerp(idle[i],angle,gait);
      const pose=air?lerp(a,sample(jumping,t,i,false),air):a;
      const delta=(pose-neutral[i])*rad;
      bones[i].rotation.x=delta-offset;
      offset=delta;
      if(i<bones.length-1) {
        const next=bones[i+1].position;
        const c=cos(delta),s=sin(delta);
        y+=next.y*c-next.z*s;
        z+=next.y*s+next.z*c;
      }
    }
    // Follow a fixed patch of sand during stance. Allow the shoulder and hip
    // to slide against the barrel as the hoof rocks from heel to toe.
    const cp=cos(pitch),sp=sin(pitch),cr=cos(roll),sr=sin(roll);
    const c=cos(offset),s=sin(offset);
    y=(y-.195*c+.092*s)*cr+upper.position.x*sr;
    z-=.195*s+.092*c;
    // Project the shoe's oval onto the sand, including bank on tight turns.
    const radius=Math.sqrt((.087*(sp*c+cp*cr*s))**2+(.066*cp*sr)**2);
    const clearance=1.22+lift+y*cp-z*sp-radius;
    // Ease into the plant as the hoof retracts, before locking its
    // position on the ground for the weighted part of the stride.
    const plant=stance<0?.029*Math.tanh(stance/.029):stance;
    const track=(hind?.61:-.60)+stride*(plant-.115)-leg.s*.03;
    const glide=MathUtils.clamp(track-(y*sp+z*cp),-.16,.16)*gait*planted;
    // Take the load gradually through the shoulder and hip. Smooth the
    // minimum height of the swinging toe to avoid a jerk near the sand.
    const margin=clearance-.049*gait;
    const swing=.5*(Math.hypot(margin,.034*gait)-margin);
    const weight=1-smoothstep(Math.abs(stance-.115),.115,.257);
    let rise=lerp(swing,-clearance,weight)*(1-air);
    // Let the hind feet bear the weight until push-off, instead of lifting
    // all four shoes with the body when the rider first asks for the jump.
    if(altitude>0 && progress<.17) {
      const support=hind?smoothstep(progress,.014,.067)*(1-smoothstep(progress,.094,.137)):0;
      const gap=clearance+rise+altitude;
      rise-=Math.min(0,gap)+support*MathUtils.clamp(gap,0,.105);
    }
    upper.position.z=uz+glide*cp*(1-air)-rise*sp;
    upper.position.y=uy+(rise*cp+glide*sp*(1-air))/cr;
  };
}

function animator({spine,neck,head,ears,legs,tail,person}) {
  const legPoses=legs.map(prepareLeg);
  return function update({time=0,speed=0,phase=time*speed/4.2,jump=0,airborne=false,
    duration=1.22,descent=duration/2,altitude=0,landing=0,lean=0}={}) {
    const t=airborne?MathUtils.clamp(jump,0,1):0;
    const air=smoothstep(t,0,.15)*smoothstep(1-t,0,.11), arc=sin(PI*t);
    const gallop=smoothstep(speed,0,3.5), gait=gallop*(1-air);
    // Meet the same leading forefoot as stepFlight on landing, regardless of
    // where in the canter the player took off. Both tracks are airborne at t=.5.
    const stride=3.85+.10*(speed-4);
    const cycle=t>.5?.344-2*(1-t)*speed*descent/stride:phase;
    const a=cycle*TAU, breath=sin(2.07*time);
    const pitch=-.061*gait*cos(a-1.89)+.283*sin(TAU*t)*(1+.19*cos(PI*t))-.036*landing;
    const roll=MathUtils.clamp(lean,-.25,.25)+.021*gait*sin(a-.58);
    const lift=gait*(.058*cos(a-5.12)-.013)-.046*landing;
    spine.position.y=1.22+lift;
    spine.rotation.set(pitch,0,roll);
    // Neck reaches over the rail and rises again to balance the descent.
    const stretch=smoothstep(t,.07,.50)*smoothstep(1-t,.04,.46);
    const nod=.073*gait*cos(a-.42)+.013*breath;
    const balance=.055*gait*MathUtils.clamp((7.4-speed)/2.5,-1,1);
    neck.rotation.set(nod+balance-.39*stretch-.23*pitch-.04*landing,
      .39*roll,.017*cos(.96*time));
    // Flex at the poll when collected, releasing the nose as the horse
    // reaches forward at speed or stretches across a fence.
    const flex=(.312-.113*gallop+.56*balance)*(1-stretch);
    head.position.z=head.rest.z-neck.rest.z-.126*flex;
    head.rotation.set(-flex-.5*nod-.047*gait*sin(a-.25)-.012*breath+.265*stretch+.104*arc,
      .023*sin(1.34*time)+.145*(1-gallop)*cos(.82*time)+.26*roll,.016*sin(time));
    for(let i=0;i<ears.length;i++) {
      const twitch=Math.max(0,sin(time*2.71+i*1.28))**12;
      ears[i].rotation.x=.27*flex+.18*twitch+.094*cos(a+.22*i)*gait;
      ears[i].rotation.z=(i===0?1:-1)*.16*twitch;
    }
    for(const pose of legPoses) pose(cycle,stride,gallop,t,air,pitch,roll,lift,altitude);
    for(let i=0;i<tail.length;i++) {
      const b=a-i*.59;
      const plume=sin(3.83*time-i*.57)*(.026+.038*Math.max(0,cos(time*.97)));
      const trail=sin(PI*MathUtils.clamp((t-.025*i)/(1-.025*i),0,1));
      tail[i].rotation.x=-(i===0?.35:i===1?.14:-.039)*gallop
        -(i===0?.27:i===1?.09:-.03)*trail+.043*sin(b)*gait+.013*sin(time*2-i*.67);
      tail[i].rotation.z=plume+.035*cos(b)*gait-.24*roll;
    }
    if(!person) return;
    const {torso,helmet,forearms,pelvis}=person;
    // Rise out of the saddle and release the reins along the crest. Bring
    // the shoulders back before touchdown while keeping the eyes up.
    const fold=smoothstep(t,.025,.435)*smoothstep(1-t,.015,.49);
    const drive=smoothstep(speed,5.4,10)*(1-air);
    torso.position.y=.477+(.024+.025*drive)*gait*(.5+.5*cos(a-2.9))+.076*arc;
    torso.position.z=.052+.021*gait*cos(a-.14)-.057*fold-.017*drive;
    pelvis.position.copy(torso.position);
    torso.rotation.x=-.094-.116*gallop-.158*drive-.075*gait*cos(a-.91)-.789*fold-.6*pitch+.012*breath-.055*landing;
    pelvis.rotation.x=torso.rotation.x*.22;
    torso.rotation.z=-.43*roll;
    torso.rotation.y=.38*roll;
    helmet.rotation.x=-torso.rotation.x-.91*pitch-.071-.062*fold;
    helmet.rotation.y=1.07*roll;
    helmet.rotation.z=-.29*roll;
    const release=smoothstep(t,.05,.39)*smoothstep(1-t,.08,.41);
    for(const {arm,hand,s,follow} of forearms) {
      arm.rotation.x=.25+.075*gallop+.125*drive+.094*gait*cos(a-1.4)+.83*fold+.145*arc+.296*release-.32*s*roll;
      hand.rotation.x=-.15-.077*gallop-.095*gait*cos(a-1.55)-.148*fold+.2*s*roll;
      follow?.();
    }
  };
}
