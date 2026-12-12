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
function finishCoat(geo,material,skin,face,fibres,C) {
  const {normal,position,color}=geo.attributes;
  const original=normal.array.slice();
  const uv=new Float32Array(position.count*2);
  const dark=new Color(C.dark),base=new Color(C.body),shine=new Color(C.shine);
  const p=vec(),n=vec(),q=vec(),c=new Color(),qColor=new Color();
  // Bind vertices occupy a narrow ribbon. Sort it once along the back
  // so neighbouring muscle sections can be blended in a local window.
  skin.sort((a,b)=>position.getZ(a)-position.getZ(b));
  let first=0;
  for(const i of skin) {
    p.fromBufferAttribute(position,i);
    n.set(0,0,0);
    while(position.getZ(skin[first])<p.z-.135) first++;
    for(let k=first;k<skin.length && position.getZ(skin[k])<p.z+.135;k++) {
      const j=skin[k];
      q.fromBufferAttribute(position,j);
      const d=q.distanceToSquared(p);
      if(d<.018) n.addScaledVector(q.fromArray(original,j*3),(.018-d)**2);
    }
    n.normalize();
    // Two faint hollows define the shoulder blade and the hamstring.
    const scapula=Math.exp(-((p.y-1.24)**2/.078+(p.z+.51-.46*(p.y-1.24))**2/.0038));
    const haunch=Math.exp(-((p.y-1.23)**2/.071+(p.z-.682-.38*(p.y-1.23))**2/.003));
    const throat=Math.exp(-((p.y-1.643)**2/.096+(p.z+.822+.53*(p.y-1.643))**2/.0016));
    n.z-=.17*scapula-.18*haunch-.12*throat;
    n.normalize().toArray(normal.array,i*3);
    const warmth=.5+.5*sin(5.5*p.y-2*p.z);
    const brightness=smoothstep(p.y,.82,1.48)*(.55+.45*warmth);
    c.copy(base).lerp(dark,1-smoothstep(p.y,.63,1.23)).lerp(shine,.4*brightness);
    if(C===coats.pinto) c.set(white);
    const fill=C===coats.pinto?smoothstep(p.y,.57,.66):smoothstep(p.y,.66,.91);
    c.lerp(qColor.fromBufferAttribute(color,i),1-fill);
    c.multiplyScalar(1+Math.min(0,n.y*.33)-.1*scapula-.07*haunch-.11*throat);
    c.toArray(color.array,i*3);
    uv[i*2]=.14+.86*(p.z+1.12)/2.2;
    uv[i*2+1]=p.y/2.2;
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
  const strands=Array.from({length:size+10},()=>.38+.62*next());
  const patch=(y,z,a,b,ry,rz)=>((y-a)/ry)**2+((z-b)/rz)**2;
  for(let v=0;v<size;v++) for(let u=0;u<size;u++) {
    const y=v*2.2/size, z=(u/size-.14)*2.2/.86-1.12;
    const i=(u+size*v)*4;
    if(v<68) {
      const strand=strands[Math.floor(u+4+1.5*sin(v*.136+u*.043)+.58*cos(v*.12-u*.31))];
      c.setRGB(strand,strand,strand);
    } else if(C===coats.pinto && u/size>=.14) {
      const f=y+.032*sin(19*z+9*y)+.015*sin(30*y-16*z);
      const g=z+.027*cos(15*y+2*z)+.019*cos(21*y+36*z);
      const d=Math.min(patch(f,g,1.41,-.034,.72,.368),patch(f,g,1.53,-.752,.209,.30),
        patch(f,g,1.39,.74,.183,.131),patch(f,g,.88,.723,.255,.26),
        patch(f,g,1.18,-.523,.082,.061));
      const mask=smoothstep(d,.94,1.02)*smoothstep(y,.54,.66);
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
      const tone=lerp(.24,.36+.64*speck,depth);
      c.setRGB(tone,tone,tone);
    } else {
      const grain=.95+.03*sin(y*15+cos(z*16))*cos(z*9-y*7);
      c.setRGB(grain,grain,grain);
    }
    const fibre=.84+.16*next();
    c.multiplyScalar(fibre);
    if(u<8&&v<8) c.setRGB(1,1,1);
    pixels[i]=Math.round(c.r*255);
    pixels[i+1]=Math.round(c.g*255);
    pixels[i+2]=Math.round(c.b*255);
    pixels[i+3]=255;
  }
  const map=new DataTexture(pixels,size,size);
  map.generateMipmaps=true;
  map.minFilter=LinearMipmapLinearFilter;
  map.magFilter=LinearFilter;
  map.needsUpdate=true;
  material.map=map;
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
}

function sculpt(C) {
  const skin=[],face=[],fibres=[];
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
        if(locks) fibres.push([positions.length/3,.5+(locks===2?.215:.082)*sin(a+.72),.014+.1*i/(rows.length-1)]);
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
      const [p,c]=sample(i/rows,j/cols);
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
    geo.computeVertexNormals();
    const material=new MeshStandardMaterial({vertexColors:true,roughness:.47});
    finishCoat(geo,material,skin,face,fibres,C);
    const mesh=new SkinnedMesh(geo,material);
    mesh.name='Sport horse';
    mesh.add(bones[0]);
    mesh.bind(new Skeleton(bones));
    mesh.boundingSphere=new Sphere(vec(0,1.34,0),2.5);
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  }
  return {loft,oval,cord,bone,finish,ring,sheet,coatRegion,faceRegion,hairRegion};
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
    [.27,1.578,.873,.326],[.404,1.595,.918,.302],[.54,1.619,.957,.32],
    [.686,1.61,1.018,.317],[.821,1.567,1.066,.271],[.91,1.491,1.13,.209],
    [.969,1.393,1.208,.117],[.971,1.327,1.298,.039]
  ];
  loft(profile(barrel).map(([z,top,bottom,r])=>[0,(top+bottom)/2,z,r,(top-bottom)/2]),body,spine,30,'z',
    (v,c,i,j,s,t)=>{
      v.x*=1-.135*t-.13*t*t;
      if(i<=12) v.x*=1-.155*t;
    });
  const crest=[
    [1.037,-.744,1.60,-.227,.204,.06],[1.06,-.80,1.631,-.356,.23,.15],
    [1.119,-.847,1.702,-.492,.222,.32],[1.246,-.884,1.797,-.577,.199,.51],
    [1.396,-.89,1.885,-.65,.173,.73],[1.524,-.923,1.963,-.729,.147,.90],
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
    const length=(.12+.094*tilt)*smoothstep(j,0,9)+.034;
    const spread=.087+.058*tilt;
    const lock=mix(hair,glint,.07+.17*tilt);
    const angle=.006*sin(9.7*j);
    const line=profile([[0,hi-.024,r-.014,.018,.021],
      [side*.015,hi+.023+angle,r,.017,.027],
      [side*.05,hi+.018+angle,r+.038,.017,.026],
      [side*.081,hi-.016,r+spread*.55,.014,.028],
      [side*w*.74,hi-length*.54,r+spread*.89,.013,.019],
      [side*w*1.04,hi-length,r+spread,.0008,.002]]);
    const strands=line.map(([x,y,z,h,b],i)=>[x,y,z,h,b,shade(lock,.84+.27*sin(i*.68)),
      [spine,neck,Math.max(0,k-.018*i)]]);
    cord(strands,.026,hair,neck,6);
    const wisp=strands.slice(1).map(([x,y,z,h,b,col,joint],i)=>
      [x+side*h*1.05,y+b*.76-.006*cos(i+j),z+.011*sin(j),.0024-i*.00022,.003,mix(hair,glint,.42*tilt),joint]);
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

function buildHead(model,C,H,ears,tack) {
  const {loft,oval,cord,ring}=model;
  const {body,dark,shine,hair,glint,nose,blaze}=C;
  // Cross sections through the chin, nasal bones, cheek, eye and poll.
  // At the jaw the caudal side drops below the straight nasal profile.
  const chin=.48;
  const face=profile([
    [1.502,-1.373,.029,.028], [1.509,-1.374,.055,.058],
    [1.522,-1.368,.079,.082], [1.548,-1.362,.092,.098],
    [1.576,-1.354,.099,.11], [1.603,-1.343,.096,.108],
    [1.637,-1.329,.089,.099], [1.683,-1.305,.083,.097],
    [1.72,-1.28,.084,.099], [1.752,-1.246,.092,.115],
    [1.783,-1.191,.113,.15], [1.811,-1.148,.131,.173],
    [1.84,-1.117,.144,.184], [1.874,-1.101,.147,.18],
    [1.909,-1.093,.141,.163], [1.949,-1.081,.129,.15],
    [1.983,-1.071,.115,.136], [2.019,-1.059,.106,.119],
    [2.051,-1.046,.09,.087], [2.07,-1.041,.058,.052],
    [2.075,-1.039,.032,.021]
  ]);
  const marking=[
    [],
    [[1.59,0],[1.603,.014],[1.66,.01],[1.82,.007],[1.94,.016],[1.992,.033],[2.017,.021],[2.032,0]],
    [[1.555,0],[1.58,.023],[1.63,.032],[1.734,.015],[1.87,.019],[1.949,.035],[1.985,.051],[2.065,.015],[2.077,0]],
    [[1.937,0],[1.972,.021],[1.995,.013],[2.013,0]],
    [[1.97,0],[1.99,.019],[2.021,.006],[2.047,0]],
    [[1.761,0],[1.818,.005],[1.932,.004],[1.962,.013],[1.985,.007],[2.022,0]],
    [[1.555,0],[1.59,.023],[1.63,.032],[1.76,.027],[1.85,.021],[1.91,.038],[1.98,.054],[2.033,.04],[2.07,.009]]
  ][blaze];
  const faceRows=face.map(([y,z,w,d])=>[0,y,z,w,d,body,H,chin]);
  model.faceRegion(true);
  loft(faceRows,body,H,48,'y',(v,c,i,j,s,t)=>{
    const cheek=Math.exp(-((v.y-1.782)**2/.012+(v.z+1.078)**2/.006));
    const canal=Math.exp(-((v.y-1.868)**2/.003+(v.z+1.208)**2/.002));
    const brow=Math.exp(-((v.y-1.961)**2/.001+(v.z+1.184)**2/.003));
    v.x*=1+.071*cheek-.094*canal+.078*brow;
    if(t<0) v.y-=.054*smoothstep(i,17,24)*(1-smoothstep(i,25,31))*(-t);
    c.lerp(new Color(dark),.25*(1-t)+.16*canal);
    c.lerp(new Color(shine),Math.max(0,t)*.11+.17*cheek+.14*brow);
    const mouth=1-smoothstep(face[i][0]-.01*t,1.58,1.73);
    c.lerp(new Color(nose),mouth);
    c.multiplyScalar(1+(.1*cos(t*3)-.14)*(1-t*t));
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
    model.sheet(rows.length-1,10,(t,u)=>{
      const [y,z,w,d,radius]=rows[Math.round((rows.length-1)*t)];
      const x=(u*2-1)*radius+.003*cos(y*84)+.005*sin(y*35);
      const height=d*Math.sqrt(Math.max(.01,1-(x/w)**2))+.002;
      return [[x,y+height*sin(chin),z-height*cos(chin)],mix(white,0xb3937e,.11*(1-t))];
    },H);
  }
  for(const s of sides) {
    // Small, dark almond eyes. A ruddy iris rim echoes the directional catchlight.
    const orbit=mix(body,dark,C===coats.roan?.91:.39);
    oval([s*.102,1.932,-1.184],.029,.035,.05,orbit,H,18,9,.22);
    oval([s*.124,1.934,-1.19],.014,.024,.034,0x261923,H,16,9,.28);
    oval([s*.13,1.933,-1.195],.011,.019,.026,0x693819,H,15,8,.17);
    oval([s*.133,1.935,-1.197],.01,.014,.024,0x140e14,H,16,8,.16);
    oval([s*.142,1.941,-1.204],.0025,.0035,.005,0xfff8f5,H,8,4);
    oval([s*.142,1.939,-1.196],.001,.0019,.0015,0xadd5ff,H,6,4);
    cord([[s*.125,1.94,-1.154,.003],[s*.134,1.952,-1.171,.005],
      [s*.135,1.955,-1.19,.005],[s*.13,1.951,-1.21,.005],[s*.115,1.934,-1.226,.0025]],.004,jet,H,8);
    cord([[s*.122,1.94,-1.154,.003],[s*.136,1.923,-1.181,.004],
      [s*.13,1.915,-1.199,.004],[s*.115,1.918,-1.22,.001]],.003,orbit,H,6);
    for(let j=0;j<5;j++) {
      const x=.128+.007*sin(.66*j);
      cord([[s*x,1.951,-1.165-j*.01,.0018],[s*(x+.008),1.955,-1.167-j*.01,.001],
        [s*(x+.013),1.957,-1.169-j*.01,.0002]],.001,jet,H,4);
    }
    // A soft muzzle with a curved alar rim around the nostril and parted lips.
    oval([s*.070,1.613,-1.414],.026,.038,.035,shade(nose,.81),H,15,9,.46);
    oval([s*.08,1.617,-1.426],.015,.027,.021,0x0d090b,H,14,8,.39);
    cord([[s*.083,1.588,-1.423,.002],[s*.096,1.602,-1.417,.005],
      [s*.097,1.623,-1.419,.006],[s*.089,1.642,-1.425,.006],
      [s*.079,1.644,-1.439,.005],[s*.065,1.63,-1.45,.003]],.004,shade(nose,1.4),H,7);
    cord([[s*.074,1.536,-1.329,.002],[s*.094,1.541,-1.349,.003],
      [s*.086,1.551,-1.4,.003],[s*.064,1.566,-1.432,.0025],
      [s*.037,1.573,-1.442,.0025],[0,1.574,-1.45,.002]],.003,jet,H,6);
    // Hollow tipped ears with lighter rims. They can rotate independently.
    const ear=ears[(s+1)/2];
    const earColor=C===coats.roan?dark:body;
    model.hairRegion(2);
    loft(profile([[s*.065,2.019,-1.035,.033,.042],[s*.076,2.072,-1.035,.031,.035],
      [s*.084,2.111,-1.047,.039,.038],[s*.098,2.146,-1.065,.038,.029],
      [s*.108,2.188,-1.082,.024,.019],[s*.11,2.214,-1.084,.01,.009],
      [s*.109,2.224,-1.085,.002,.003]]),dark,ear,22,'y',(v,c,i,j,a,t)=>{
        const rim=smoothstep(i,2,4)*(1-smoothstep(i,9,11));
        const cup=smoothstep(t,.28,.81)*rim;
        v.z+=.033*cup;
        v.x+=s*.01*t*rim;
        c.lerp(new Color(earColor),.58*(1-smoothstep(i,2,10))+.09*(1-t));
        c.lerp(new Color(hair),.9*smoothstep(i,8,12)+.4*cup);
        c.lerp(new Color(0xcf9880),.4*cup*(1-cup*.65));
        if(t>.38&&t<.75)c.lerp(new Color(shine),.34*rim);
        const edge=1-smoothstep(Math.abs(t),.08,.54);
        c.lerp(new Color(hair),edge*.63+.29*smoothstep(i,6,11));
        if(t<0)c.multiplyScalar(1.22+.09*Math.sin(a*6));
      });
    model.hairRegion(false);
    for(let j=0;j<11;j++) {
      const f=j/10;
      const x=s*(.115+.014*sin(PI*f)+.011*sin(PI*f*1.27)), y=2.116+.094*f, z=-1.049-.038*f;
      cord([[x-s*.009,y-.012,z,.001],[x,y,z,.00075],
        [x-.001*s,y+.008+.003*sin(j*1.5),z-.002,.00015]],.001,hair,ear,3);
    }
    if(!tack) continue;
    const bit=[s*.112,1.569,-1.309];
    ring(bit,.032,.0045,brass,H,24);
    cord([[s*.077,1.545,-1.329],[s*.112,1.569,-1.341]],.005,steel,H);
    const sidepiece=[[s*.108,1.599,-1.306],[s*.099,1.675,-1.27],
      [s*.121,1.769,-1.19],[s*.151,1.847,-1.105],[s*.14,1.946,-1.078],
      [s*.112,2.018,-1.012],[s*.085,2.063,-.98],[0,2.079,-.98]];
    cord(profile(sidepiece),.009,leather,H,8);
    cord(profile(sidepiece).map(([x,y,z])=>[x+s*.007,y,z+.003]),.00145,trim,H,5);
    cord(profile([[s*.135,1.952,-1.07],[s*.161,1.84,-1.03],[s*.138,1.756,-1.024],
      [s*.104,1.711,-.998],[0,1.695,-1.005]]),.007,leather,H,6);
    const brow=profile([[s*.135,1.967,-1.064],[s*.127,1.99,-1.124],[s*.103,2.014,-1.18],
      [s*.068,2.034,-1.196],[0,2.04,-1.207]],3);
    cord(brow,.01,leather,H,8);
    cord(brow.map(([x,y,z])=>[x*1.041,y,z-.007]),.003,brass,H,6);
    for(const [x,y,z] of [sidepiece[2],sidepiece[4],sidepiece[1]]) {
      oval([x,y,z],.011,.013,.011,brass,H,10,6);
      oval([x+s*.01,y,z],.004,.007,.006,trim,H,8,4);
    }
  }
  if(tack) {
    loft([[0,1.645,-1.328,.095,.106,leather,H,.5],[0,1.65,-1.325,.095,.107,trim,H,.5],
      [0,1.67,-1.314,.094,.105,leather,H,.5],[0,1.674,-1.312,.092,.104,leather,H,.5]],leather,H,36);
    for(const offset of [0,.016]) loft([[0,1.651+offset,-1.325+offset*.5,.096,.108,piping,H,.5],
      [0,1.654+offset,-1.323+offset*.5,.096,.108,piping,H,.5]],piping,H,32);
  }
  model.hairRegion(true);
  oval([0,2.059,-1.038],.049,.031,.065,hair,H,14,7);
  for(let j=-6;j<=6;j++) {
    const f=j/6, dx=.012*sin(j*11.73), c=mix(hair,glint,.11+.096*cos(j*4.32));
    const arc=profile([[f*.029,2.069,-1.006,.015,.02],[f*.034,2.084+dx*.58,-1.081,.013,.019],
      [f*.044,2.084+dx*.54,-1.152,.012,.015],[f*.047+.018,2.073+dx*.32,-1.191,.01,.014],
      [f*.04+.032,2.042+dx*.4,-1.221,.006,.009],
      [f*.035+.039+dx,1.986+.039*f+dx,-1.243-.013*f,.0007,.001]]);
    cord(arc,.01,c,H,6);
    const q=sin(j*2.49), tint=mix(hair,glint,.18+.14*q);
    cord([[f*.025,2.067,-1.017,.005],[f*.034,2.095,-1.031,.0032],
      [f*.042+dx,2.099+.01*q,-1.071,.0024],
      [f*.049+dx,2.092+.009*q,-1.125,.0012],[f*.047,2.078,-1.168,.00015]],.002,tint,H,4);
  }
  model.hairRegion(false);
}

function buildLeg(model,C,spine,s,hind,sock,tack) {
  const {bone,loft,oval}=model;
  const {body,dark,points,shine}=C;
  const x=(hind?.175:.17)*s;
  const upper=bone(hind?'Hip':'Elbow',spine,x,hind?1.337:1.10,hind?.6:-.5);
  const stifle=hind?bone('Stifle',upper,x,.90,.406):upper;
  const cannon=bone(hind?'Hock':'Knee',stifle,x,hind?.578:.555,hind?.741:-.592);
  const foot=bone('Fetlock',cannon,x,.196,hind?.696:-.54);
  const legShade=(p,c,i,j,a,t)=>{
    c.multiplyScalar(1+.14*a*s);
    if(t<0) c.multiplyScalar(1+.17*t);
  };
  model.coatRegion(true);
  if(hind) {
    loft([
      [x,.83,.424,.069,.085,dark,upper],[x,.904,.433,.10,.142,body,upper],
      [x,.983,.53,.112,.22,body,upper],[x,1.089,.624,.136,.269,body,[upper,spine,.075]],
      [x*.965,1.204,.644,.151,.306,body,[upper,spine,.31]],
      [x*.924,1.325,.636,.163,.322,body,[upper,spine,.77]],
      [x*.874,1.433,.632,.153,.29,body,spine],
      [x*.824,1.527,.627,.107,.212,body,spine],
      [x*.76,1.587,.609,.049,.106,shine,spine]
    ],body,upper,16,'y',legShade);
    loft([[x,.505,.745,.038,.054,points],[x,.565,.745,.056,.081,points],
      [x,.647,.721,.056,.098,mix(dark,points,.5)],[x,.729,.646,.065,.13,dark],
      [x,.83,.523,.085,.18,body],[x,.914,.488,.103,.171,body],
      [x,1.011,.498,.071,.101,body]],body,stifle,12,'y',legShade);
  } else {
    loft([[x,.493,-.583,.04,.044,points],[x,.534,-.592,.054,.061,points],
      [x,.591,-.587,.055,.068,points],[x,.675,-.567,.052,.066,mix(points,dark,.47)],
      [x,.78,-.538,.067,.086,dark],[x,.872,-.507,.082,.105,mix(dark,body,.57)],
      [x,.949,-.498,.09,.118,body],[x,1.059,-.529,.114,.171,body,[upper,spine,.21]],
      [x*.92,1.179,-.565,.136,.222,body,[upper,spine,.7]],
      [x*.87,1.29,-.579,.133,.232,body,spine],
      [x*.803,1.395,-.524,.106,.217,body,spine],
      [x*.621,1.52,-.487,.073,.127,body,spine],
      [x*.512,1.559,-.427,.048,.081,body,spine]],body,upper,14,'y',legShade);
  }
  model.coatRegion(false);
  const z=foot.rest.z, shaft=(y)=>lerp(z,cannon.rest.z,(y-.196)/(cannon.rest.y-.196));
  const rows=[.14,.177,.208,.246,.3,.363,.431,.492,cannon.rest.y,cannon.rest.y+.043];
  const radii=[.03,.05,.048,.038,.034,.035,.036,.04,.045,.03];
  loft(rows.map((y,i)=>[x,y,shaft(y),radii[i],radii[i]*1.33]),points,cannon,14,'y',
    (p,c,i,j,a,t)=>{ if(p.y+.034*a*t<sock) c.set(white); legShade(p,c,i,j,a,t); });
  const lower=sock?white:points;
  loft([[x,.061,z-.082,.041,.049],[x,.107,z-.053,.061,.067],
    [x,.146,z-.037,.049,.057],[x,.186,z,.048,.066],
    [x,.224,z+.004,.039,.045],[x,.244,z,.021,.032]],lower,foot,14,'y',legShade);
  const hoof=sock?0x8d7766:0x342a2b;
  loft([[x,.006,z-.092,.073,.09,0x383036],[x,.017,z-.095,.077,.093,0x544c49],
    [x,.027,z-.095,.077,.093,hoof],[x,.094,z-.067,.064,.073,hoof],
    [x,.108,z-.061,.059,.068,shade(hoof,.7)],[x,.12,z-.057,.051,.06,lower]],hoof,foot,18);
  if(tack) {
    const h=hind?.34:.451;
    loft([[x,.207,shaft(.207),.057,.068],[x,.265,shaft(.265),.049,.056],
      [x,h,shaft(h),.046,.059]],boot,cannon,10);
    for(const y of [h-.038,hind?.229:.26]) {
      loft([[x,y,shaft(y),.057,.071,leather],[x,y+.024,shaft(y+.024),.055,.069,trim]],leather,cannon,10);
      oval([x+s*.055,y+.012,shaft(y)],.005,.007,.012,brass,cannon,6,3);
    }
  }
  return {s,hind,upper,stifle,cannon,foot};
}

function buildTail(model,C,spine) {
  const {bone,cord}=model;
  const path=[[1.458,.886,.039],[1.42,.985,.069],[1.28,1.076,.09],
    [1.08,1.131,.093],[.86,1.145,.117],[.64,1.169,.12],[.439,1.216,.092],[.267,1.278,.029]];
  let parent=spine;
  const tail=path.map(([y,z])=>parent=bone('Tail',parent,0,y,z));
  model.hairRegion(true);
  for(let j=0;j<9;j++) {
    const a=j*TAU/8;
    const color=mix(C.hair,C.glint,j===8?0:.16+.15*cos(a*3));
    const strand=path.map(([y,z,w],i)=>{
      const x=j===8?0:w*.58*sin(a+cos(i*1.07));
      const r=j===8?w*.72:w*(.44+.073*sin(i+j*3));
      const drop=j===8?.037:(.109*sin(7*j));
      const p=j===8?0:w*.61*cos(a+cos(i*1.07));
      return [x+.021*sin(1.4*i),y+drop*(i/7)**3,z+p,r,r,shade(color,1+.21*cos(i*.83+a)),tail[i]];
    });
    cord(strand,.043,color,spine,8);
    if(j===8) continue;
    for(let k=1;k<=3;k++) {
      const phase=a+.48*(k-2);
      const filament=strand.map(([x,y,z,r,h,c,b],i)=>{
        const taper=(i/7)**2;
        const fine=.006*(1-taper)+.001;
        return [x+1.04*r*sin(phase)+taper*.013*cos(k+i),y+taper*.055*sin(j*k),
          z+1.04*r*cos(phase)+taper*.038*sin(j+k),fine,fine,mix(c,C.glint,.093*k),b];
      });
      cord(filament,.005,color,spine,4);
    }
  }
  model.hairRegion(false);
  return tail;
}

export function createHorse(coat='bay',{rider=true,tack=true,accent='#164b48',pov=false}={}) {
  const C=coats[coat]??coats.bay;
  const model=sculpt(C), {bone}=model;
  const group=new Group();
  const spine=bone('Spine',null,0,1.22,0);
  const neck=bone('Neck',spine,0,1.36,-.55);
  const head=bone('Head',neck,0,1.925,-1.065);
  const ears=sides.map(s=>bone('Ear',head,.073*s,2.04,-1.036));
  buildBody(model,C,spine,neck,pov);
  buildHead(model,C,head,ears,tack);
  const legs=[0,1,2,3].map(i=>buildLeg(model,C,spine,sides[i%2],i>1,C.socks[i],tack));
  const tail=buildTail(model,C,spine);
  if (tack) saddle(model,spine,accent);
  const person=rider?riderModel(model,spine,accent):null;
  if(tack) reins(model,head,spine,person,pov);
  const horse=model.finish();
  group.add(horse);
  const update=animator({spine,neck,head,ears,legs,tail,person});
  update();
  function dispose() {
    horse.geometry.dispose();
    horse.material.map?.dispose();
    horse.material.dispose();
    horse.skeleton.dispose();
    group.remove(horse);
  }
  return {group,update,dispose};
}

function saddle(model,spine,accent) {
  const {loft,cord,oval,sheet}=model;
  const pad=mix(accent,white,.006);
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
  sheet(15,22,(v,u)=>[edge(u,v),pad],spine);
  const border=[];
  for(let i=0;i<=24;i++) border.push(edge(i/24,0,.002));
  for(let i=1;i<=16;i++) border.push(edge(1,i/16,.002));
  for(let i=23;i>=0;i--) border.push(edge(i/24,1,.002));
  for(let i=15;i>=0;i--) border.push(edge(0,i/16,.002));
  cord(border,.009,white,spine,6);
  sheet(4,26,(v,u)=>[surface((u*2-1)*PI,-.349+v*.109,.032),leather],spine);
  const girth=(z)=>Array.from({length:29},(_,i)=>surface(PI*(i/14-1),z,.035));
  cord(girth(-.349),.008,trim,spine);
  cord(girth(-.24),.009,trim,spine);
  for(const s of sides) {
    const x=s*.38;
    // Shield patch with brass stripe, quilted lower border and hand-stitched skirt
    for(let j=0;j<7;j++) {
      const u=s>0?.924:.076;
      const a=.11+.12*j;
      cord([edge(u,a-.045,.003),edge(u+.039*s,a,.003),edge(u,a+.045,.003)],.0027,mix(pad,white,.19),spine,4);
    }
    oval([x*.951,1.317,.307],.012,.079,.079,brass,spine,14,8);
    oval([x*.965,1.317,.307],.012,.067,.067,white,spine,14,8);
    cord([[x*.996,1.36,.307],[x*.996,1.317,.282],
      [x*.996,1.274,.307],[x*.996,1.317,.332],[x*.996,1.36,.307]],.009,pad,spine,5);
    loft([[s*.355,1.219,-.068,.017,.099],[s*.364,1.289,-.081,.044,.208],
      [s*.338,1.38,-.106,.058,.228],[s*.278,1.495,-.095,.073,.22],
      [s*.18,1.59,-.049,.081,.217],[s*.099,1.621,.016,.083,.178]],leather,spine,16);
    cord([[s*.38,1.292,-.23,.014],[s*.361,1.375,-.264,.048],
      [s*.293,1.498,-.234,.056],[s*.202,1.582,-.19,.019]],.042,trim,spine,8);
    cord(profile([[s*.396,1.254,.085],[s*.412,1.287,-.117],[s*.401,1.383,-.151],
      [s*.374,1.452,-.168],[s*.345,1.505,-.144],[s*.256,1.564,-.128]]),.004,trim,spine);
    cord(profile([[s*.253,1.56,.019],[s*.352,1.466,.005],[s*.41,1.324,-.024],
      [s*.396,1.236,-.073],[s*.375,1.135,-.146],[s*.389,1.031,-.194]]),.014,leather,spine,8);
    cord([[s*.38,1.034,-.194],[s*.441,.987,-.195],[s*.458,.904,-.196],
      [s*.332,.904,-.196],[s*.328,.981,-.196],[s*.38,1.034,-.194]],.009,steel,spine,6);
  }
  loft([[-.0,1.633,-.251,.097,.041],[0,1.592,-.157,.158,.068],
    [0,1.58,-.013,.18,.063],[0,1.59,.159,.208,.065],[0,1.64,.241,.192,.062],
    [0,1.669,.285,.141,.041]],leather,spine,18,'z');
  cord([[-.18,1.608,.174],[-.175,1.657,.228],[-.117,1.683,.276],[0,1.694,.302],
    [.117,1.683,.276],[.175,1.657,.228],[.18,1.608,.174]],.012,piping,spine);
}

function riderModel(model,spine,accent) {
  const {bone,loft,oval,cord}=model;
  const torso=bone('Rider',spine,0,1.697,.052);
  const helmet=bone('Helmet',torso,0,2.205,.016);
  const pelvis=bone('Pelvis',spine,0,1.697,.052);
  const forearms=[],skin=0xde926e, breeches=0xf5efe5;
  const coat=mix(navy,accent,.22);
  // Hip, fitted jacket and notched lapels
  oval([0,1.7,.049],.159,.105,.148,coat,pelvis,14,8);
  loft([[0,1.645,.064,.207,.171,coat,pelvis],[0,1.73,.058,.202,.159,coat,[pelvis,torso,.31]],
    [0,1.833,.046,.153,.127],[0,1.899,.042,.14,.115],
    [0,2.02,.018,.156,.136],[0,2.113,.019,.182,.124],
    [0,2.153,.023,.183,.098],[0,2.18,.024,.106,.085],
    [0,2.19,.024,.076,.067]],coat,torso,16);
  loft([[0,2.019,-.107,.005,.009],[0,2.146,-.081,.068,.031],
    [0,2.19,.026,.078,.087],[0,2.223,.024,.073,.076]],white,torso,12);
  loft([[0,2.17,.028,.111,.092],[0,2.2,.035,.089,.083],
    [0,2.214,.038,.081,.076]],navy,torso);
  for(const s of sides) {
    cord([[s*.093,2.164,-.046,.019],[s*.073,2.12,-.101,.028],[s*.032,2.018,-.12,.012],
      [0,1.983,-.114,.003]],.017,shade(coat,1.45),torso,6);
    cord([[s*.047,1.723,.183,.004],[s*.069,1.773,.171,.006],
      [s*.081,1.901,.14,.005],[s*.119,2.125,.112,.003]],.004,shade(coat,.41),torso,5);
    oval([s*.104,1.799,.141],.009,.009,.007,brass,torso,6,4);
  }
  for(let i=1;i<4;i++) oval([0,1.823+i*.057,-.074-i*.011],.008,.008,.007,brass,torso,6,4);
  // Embroidered horseshoe on the upper back
  cord([[-.048,2.085,.139],[-.053,2.05,.142],[-.047,2.012,.144],[-.025,1.993,.146],
    [0,1.988,.148],[.025,1.993,.146],[.047,2.012,.144],[.053,2.05,.142],[.048,2.085,.139]],.009,brass,torso,6);
  for(const s of sides) oval([s*.048,2.085,.137],.015,.008,.01,brass,torso,7,4);
  // Collar, face, tucked hair and chin strap
  oval([0,2.235,.013],.063,.092,.07,skin,helmet,10,7);
  loft([[0,2.248,-.042,.05,.061],[0,2.279,-.021,.082,.088],
    [0,2.32,-.018,.1,.103],[0,2.394,-.008,.103,.105],[0,2.42,.008,.09,.078]],skin,helmet,14);
  oval([0,2.335,.058],.105,.107,.089,0x492723,helmet,13,8);
  oval([0,2.267,.131],.071,.068,.061,0x35212b,helmet,11,7);
  oval([0,2.311,-.117],.019,.022,.022,skin,helmet,7,4);
  for(const s of sides) {
    oval([s*.042,2.336,-.111],.014,.007,.006,jet,helmet,6,4);
    cord([[s*.101,2.392,-.04],[s*.095,2.303,-.023],[s*.045,2.245,-.042],
      [0,2.241,-.051]],.009,boot,helmet,5);
    cord([[s*.087,2.356,.074],[s*.095,2.303,-.023]],.008,boot,helmet,5);
    oval([s*.101,2.323,.0],.014,.029,.019,skin,helmet,7,4);
    oval([s*.113,2.3,.0],.008,.008,.008,brass,helmet,6,4);
  }
  const rim=[0,2.366,.009,.126,.14];
  loft([rim,[0,2.383,.008,.131,.146],[0,2.421,.01,.129,.14],[0,2.467,.013,.111,.12],
    [0,2.496,.012,.085,.09],[0,2.516,.011,.051,.049],[0,2.525,.009,.019,.018]],jet,helmet,18);
  loft([[0,2.382,.008,.132,.147],[0,2.39,.008,.132,.147]],brass,helmet,18);
  oval([0,2.37,-.111],.121,.014,.104,jet,helmet,14,5,-.169);
  cord([[0,2.393,-.141],[0,2.49,-.084],[0,2.526,.008],[0,2.49,.112],[0,2.394,.156]],.008,shade(navy,1.34),helmet);
  oval([0,2.411,.153],.015,.016,.006,brass,helmet,7,4);
  // Short stirrups place the heels down and the calves against the barrel.
  for(const s of sides) {
    const transition=[spine,pelvis,.53];
    loft([[s*.376,1.27,-.246,.064,.064,breeches,spine],
      [s*.383,1.34,-.25,.082,.094,breeches,spine],[s*.374,1.409,-.236,.091,.106,breeches,spine],
      [s*.324,1.514,-.155,.125,.141,breeches,transition],[s*.238,1.638,-.023,.134,.143,breeches,pelvis],
      [s*.115,1.712,.038,.102,.106,breeches,pelvis],[s*.093,1.753,.033,.064,.073,breeches,pelvis]],breeches,pelvis,12);
    loft([[s*.389,.93,-.072,.049,.073],[s*.394,1.029,-.111,.054,.068],
      [s*.411,1.148,-.174,.062,.076],[s*.419,1.228,-.208,.074,.083],
      [s*.411,1.286,-.23,.071,.072],[s*.404,1.321,-.235,.07,.074]],boot,spine,12);
    loft([[s*.41,1.265,-.221,.075,.081],[s*.404,1.317,-.236,.074,.08]],leather,spine,12);
    oval([s*.481,1.296,-.229],.006,.009,.009,brass,spine,6,4);
    oval([s*.392,.94,-.139],.061,.063,.144,boot,spine,11,6,-.159);
    oval([s*.392,.895,-.086],.055,.03,.052,jet,spine,8,4);
    cord([[s*.45,.956,-.089],[s*.396,.949,-.006],[s*.39,.963,.029]],.008,steel,spine,6);
    // Articulated elbow and hand. Rein vertices are skinned to the hand at this end.
    const arm=bone('Arm',torso,s*.179,2.117,.026);
    const hand=bone('Forearm',arm,s*.221,1.857,-.004);
    forearms.push({arm,hand});
    cord([[s*.129,2.121,.022,.039],[s*.173,2.11,.018,.075],
      [s*.203,2.01,.004,.066],[s*.221,1.86,-.004,.054],
      [s*.214,1.816,-.009,.029]],.06,coat,arm,10);
    cord([[s*.214,1.866,.016,.039],[s*.221,1.857,-.004,.056],
      [s*.212,1.833,-.091,.052],[s*.169,1.806,-.251,.036]],.053,coat,hand,10);
    cord([[s*.169,1.806,-.249],[s*.165,1.802,-.267]],.037,white,hand,9);
    oval([s*.157,1.809,-.304],.043,.047,.061,boot,hand,10,6,.41);
  }
  return {torso,helmet,forearms,pelvis};
}

function reins(model,head,spine,rider,pov) {
  for(const s of sides) {
    const to=rider?rider.forearms[(s+1)/2].hand:spine;
    const path=[[s*.112,1.565,-1.279,.006,.008,leather,head],
      [s*.141,1.564,-1.131,.006,.008,leather,[head,to,.16]],
      [s*.172,1.59,-.971,.006,.008,leather,[head,to,.36]],
      [s*.218,1.642,-.775,.006,.008,leather,[head,to,.55]],
      [s*.221,1.703,-.586,.006,.008,leather,[head,to,.74]],
      [s*.211,1.756,-.439,.006,.008,leather,[head,to,.9]]];
    if(rider) {
      path[3][0]=s*.234;
      path[4][0]=s*.244;
      path[5][6]=[head,to,.95];
      path.push([s*.162,1.809,-.302,.007,.009,leather,to]);
    }
    else if(pov) {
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
  [22,18,6],[7,4,1],[-15,-18,-6],[-27,-41,-55],[-22,-69,-91],
  [7,-82,-106],[34,-63,-98],[47,-24,-65],[45,12,-26],[36,26,3]
];
const canterHind=[
  [44,-28,16,-2],[29,-42,8,0],[10,-53,-5,-9],[-4,-59,-23,-41],[-7,-63,-39,-69],
  [9,-69,-41,-85],[31,-66,-26,-68],[48,-55,-4,-42],[55,-36,14,-19],[52,-25,20,-9]
];
const jumpFore=[
  [14,7,2],[46,-26,-54],[77,-68,-106],[85,-74,-123],[88,-77,-124],
  [80,-79,-121],[73,-70,-100],[58,-44,-70],[48,-3,-34],[42,17,-11],[28,16,1]
];
const jumpHind=[
  [33,-36,8,0],[5,-49,-13,-17],[-8,-62,-38,-60],[-11,-75,-61,-87],
  [0,-84,-70,-104],[22,-88,-68,-97],[38,-81,-61,-93],[49,-73,-51,-85],
  [57,-68,-46,-76],[49,-52,-9,-27],[39,-36,14,-5]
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
  return function move(phase,gait,progress,air,pitch,roll,lift) {
    const p=phase-delay-Math.floor(phase-delay);
    let offset=0;
    let y=1.22+lift+uy*cos(pitch)-upper.position.z*sin(pitch)+upper.position.x*sin(roll);
    for(let i=0;i<bones.length;i++) {
      const a=lerp(idle[i],sample(running,p,i,true),gait);
      const delta=(lerp(a,sample(jumping,progress,i,false),air)-neutral[i])*rad;
      bones[i].rotation.x=delta-offset;
      offset=delta;
      if(i<bones.length-1) {
        const next=bones[i+1].position;
        y+=next.y*cos(pitch+delta)-next.z*sin(pitch+delta);
      }
    }
    // Match the toe/heel contact to the surface through stance and toe-off.
    const footX=pitch+offset;
    y-=.19*cos(footX)-.092*sin(footX)+.089*Math.abs(sin(footX));
    const stance=p>.62?p-1:p;
    const planted=1-smoothstep(Math.abs(stance-.12),.122,.2);
    const glide=gait*(1-air)*planted*(stance-.121)*(hind?.88:1.21);
    upper.position.z=uz+glide;
    y-=glide*sin(pitch);
    const minimum=.056*gait*(1-planted);
    upper.position.y=uy-Math.min(y*planted,y-minimum)*(1-air);
  };
}

function animator({spine,neck,head,ears,legs,tail,person}) {
  const legPoses=legs.map(prepareLeg);
  return function update({time=0,speed=0,phase=time*speed/4.2,jump=0,airborne=false,lean=0}={}) {
    const t=airborne?MathUtils.clamp(jump,0,1):0;
    const air=smoothstep(t,0,.13)*smoothstep(1-t,0,.15), arc=sin(PI*t);
    const gallop=smoothstep(speed,0,3.5), gait=gallop*(1-air);
    const a=phase*TAU, breath=sin(2.07*time);
    const pitch=-.053*gait*cos(a-1.12)+.33*sin(TAU*t);
    const roll=MathUtils.clamp(lean,-.25,.25)+.015*gait*sin(a);
    const lift=gait*(.063*cos(a-5.28)-.013);
    spine.position.y=1.22+lift;
    spine.rotation.set(pitch,0,roll);
    neck.rotation.set(.046*gait*cos(a-.8)+.019*breath-.27*arc,-.32*roll,.017*cos(.96*time));
    head.rotation.set(-.042*gait*sin(a)-.025*breath+.39*arc,
      .048*sin(1.34*time)+.13*(1-gallop)*cos(.82*time),.019*sin(time));
    for(let i=0;i<ears.length;i++) {
      const twitch=Math.max(0,sin(time*2.71+i*1.28))**12;
      ears[i].rotation.x=.18*twitch+.094*cos(a+.22*i)*gait;
      ears[i].rotation.z=(i===0?1:-1)*.16*twitch;
    }
    for(const pose of legPoses) pose(phase,gallop,t,air,pitch,roll,lift);
    for(let i=0;i<tail.length;i++) {
      const b=a-i*.59;
      const plume=sin(3.83*time-i*.57)*(.026+.038*Math.max(0,cos(time*.97)));
      tail[i].rotation.x=-(i===0?.36:i===1?.15:-.039)*gallop
        -(i===0?.52:i===1?.22:-.038)*arc+.049*sin(b)*gait+.013*sin(time*2-i*.67);
      tail[i].rotation.z=plume+.032*cos(.5*b)*gait-.29*roll;
    }
    if(!person) return;
    const {torso,helmet,forearms,pelvis}=person;
    const fold=arc**.8;
    torso.position.y=.477+.046*gait*(.5+.5*cos(a-2.9))+.099*fold;
    torso.position.z=.052+.034*gait*cos(a-.14)+.018*fold;
    pelvis.position.copy(torso.position);
    torso.rotation.x=-.135-.149*gallop-.1*gait*cos(a-.91)-.78*fold-.33*pitch+.012*breath;
    pelvis.rotation.x=torso.rotation.x*.103;
    helmet.rotation.x=-torso.rotation.x-.82*pitch-.09;
    helmet.rotation.y=-.65*roll;
    for(const {arm,hand} of forearms) {
      arm.rotation.x=.27+.13*gallop+.16*gait*cos(a-1.4)+.78*fold;
      hand.rotation.x=-.15-.11*gallop-.17*gait*cos(a-1.55)-.08*fold;
    }
  };
}
