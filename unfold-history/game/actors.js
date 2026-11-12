import * as THREE from 'three';
import { surface } from './surfaces.js';
import { portrait, makeEyes } from './portrait.js';
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const { clamp, smoothstep } = THREE.MathUtils;
const ink=new THREE.MeshStandardMaterial({color:0x171b18,roughness:.92});
const skin=new THREE.MeshPhysicalMaterial({color:0x9c7458,roughness:.6,sheen:.6,sheenRoughness:.5,sheenColor:new THREE.Color(0x8a3a24)});
const collar=new THREE.MeshStandardMaterial({color:0x8f7a52,roughness:.7,metalness:.15});
const lacquer=new THREE.MeshPhysicalMaterial({color:0x0c0b0a,roughness:.35,clearcoat:.6,clearcoatRoughness:.35});
const jadeMat=new THREE.MeshPhysicalMaterial({color:0x9fb08a,roughness:.18,transmission:.2,thickness:.02});
function add(geo,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function stroke(parent,points,width,material=ink){return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>v(...p))),24,width,5,false),material,parent);}
function clothMaterial(color){const s=surface('cloth');// Silk/hemp sheen gives the backlit fabric a soft rim like heavy brocade.
 return new THREE.MeshPhysicalMaterial({color,map:s.map,...(s.normal?{normalMap:s.normal,normalScale:new THREE.Vector2(.35,.35)}:{bumpMap:s.height,bumpScale:.004}),roughness:.85,sheen:1,sheenRoughness:.45,sheenColor:new THREE.Color(color).lerp(new THREE.Color(0xd8b07a),.45),side:THREE.DoubleSide});}
// Cross-sections are one continuous garment, with an asymmetric overlapping hem.
function garment(rings,folds=11){
 const profile=new THREE.CatmullRomCurve3(rings.map(([y,rx,rz])=>v(rx,y,rz)),false,'catmullrom',.18);rings=profile.getPoints(36).map(p=>[p.y,p.x,p.z]);
 const vertices=[],uv=[],indices=[],radii=[],segments=64;
 rings.forEach(([y,rx,rz],j)=>{for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2;const lower=1-j/(rings.length-1);const fold=1+Math.sin(a*folds+j*.025)*(.012+lower*.035)+Math.sin(a*3+.4)*.025;vertices.push(Math.sin(a)*rx*fold,y+Math.cos(a*3)*lower*.014,Math.cos(a)*rz*fold);radii.push(rx);uv.push(i/segments,j/(rings.length-1));if(j&&i){const n=j*(segments+1)+i;indices.push(n,n-1,n-segments-1,n-1,n-segments-2,n-segments-1);}}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.userData.radii=radii;return g;
}
// Han shoe with an upturned toe, or a soldier's wrapped boot.
function shoe(parent,boot){
 const sole=add(new THREE.CapsuleGeometry(.05,.15,6,14),boot?ink:lacquer,parent,0,-.035,.05);sole.rotation.x=Math.PI/2;sole.scale.set(1.1,1,.62);
 if(boot){const shaft=add(new THREE.CylinderGeometry(.062,.056,.2,16),ink,parent,0,.06,0);shaft.scale.z=.9;}
 else{const toe=add(new THREE.TorusGeometry(.028,.009,6,12,Math.PI),collar,parent,0,-.012,.15);toe.rotation.y=Math.PI/2;}
}
// Hands: palm, thumb and a bundle of fingers in a relaxed curl.
function hand(parent,y){
 const palm=add(new THREE.CapsuleGeometry(.03,.045,4,10),skin,parent,0,y,.004);palm.scale.set(1,1,.55);
 const thumb=add(new THREE.CapsuleGeometry(.011,.035,4,8),skin,parent,.026,y+.004,.02);thumb.rotation.set(.5,0,-.5);
 for(let f=0;f<4;f++){const finger=add(new THREE.CapsuleGeometry(.0085,.04,4,6),skin,parent,-.021+f*.014,y-.058,.006+Math.abs(f-1.5)*.002);finger.rotation.x=.35;}
}

const LT=.45,LS=.42;// thigh and shin lengths (m)
// Procedural locomotion. Reads how far the actor really moved this frame, so feet stay locked
// to the floor whether it is walked by the player, an escort path, a cinematic slide or combat.
function makeGait(root,parts){
 const {pelvis,legs,skirt,arms,body,long}=parts;
 const g={phase:0,k:0,sx:0,svx:0,sz:0,svz:0,last:null,yaw:null,crouch:0,lunge:0,lean:0,time:Math.random()*9};
 return function gait(dt,{crouch=0,lunge=0,lean=0,twist=0,armSwing=true}={}){
  if(dt<=0)return;const p=root.position,ry=root.rotation.y;
  let dist=0,fwd=0,side=0;
  if(g.last){const dx=p.x-g.last.x,dz=p.z-g.last.z;dist=Math.hypot(dx,dz);if(dist>.6)dist=0;else if(dist>1e-5){fwd=(dx*Math.sin(ry)+dz*Math.cos(ry))/dist;side=(dx*Math.cos(ry)-dz*Math.sin(ry))/dist;}}
  g.last?g.last.copy(p):g.last=p.clone();
  const yawRate=g.yaw===null?0:Math.atan2(Math.sin(ry-g.yaw),Math.cos(ry-g.yaw))/dt;g.yaw=ry;g.time+=dt;
  const speed=dist/dt,target=Math.min(speed/2.6,1.8);g.k+=(target-g.k)*(1-Math.exp(-9*dt));
  const k=Math.min(g.k,1),run=clamp((g.k-1)/.7,0,1),ease=1-Math.exp(-12*dt);
  g.crouch+=(crouch-g.crouch)*ease;g.lunge+=(lunge-g.lunge)*ease;g.lean+=(lean-g.lean)*ease;
  // Long robes shorten the stride; armoured knee-length tunics allow a full one.
  const A=(long?.27:.36)*k+(long?.1:.2)*run,cycle=Math.max(.45,4*(LT+LS)*Math.sin(Math.max(A,.12)));
  const before=Math.floor(g.phase/Math.PI);g.phase+=dist/cycle*Math.PI*2;if(Math.floor(g.phase/Math.PI)!==before&&k>.2)root.userData.onStep?.();
  const vertical=[];
  legs.forEach(({thigh,shin,foot},i)=>{
   const ph=g.phase+(i?Math.PI:0),sw=Math.sin(ph),lift=Math.max(0,Math.cos(ph)*(fwd<0?-1:1)),lead=i===0;
   const swing=sw*A,shift=k<.05?Math.sin(g.time*.45)*.025*(i?1:-1):0;
   const tx=-swing*fwd-g.crouch*.55+(lead?-g.lunge*.55:g.lunge*.38)+shift;
   const tz=(i?1:-1)*(.035+g.crouch*.06)+swing*side*.55;
   const knee=lift*(.5+.55*run)*k+.05+g.crouch*1.05+(lead?g.lunge*.55:g.lunge*.12);
   thigh.rotation.set(tx,0,tz);shin.rotation.x=knee;
   foot.rotation.x=-(tx+knee)*.9+(sw*fwd<-.6?(-sw*fwd-.6)*.6*k:0);
   vertical.push((LT*Math.cos(tx)+LS*Math.cos(tx+knee))*Math.cos(tz));
  });
  // Ground the stance leg so neither foot sinks or floats.
  pelvis.position.y=Math.max(...vertical)-(LT+LS)+run*.03*Math.abs(Math.sin(g.phase));
  pelvis.rotation.y=Math.sin(g.phase)*.09*k*(fwd<0?-1:1);pelvis.rotation.z=Math.cos(g.phase)*.025*k;
  body.rotation.x=g.lean+.05*k*fwd+.11*run+g.crouch*.25+g.lunge*.12;
  body.rotation.y=-Math.sin(g.phase)*.12*k+twist;
  if(armSwing)arms.forEach(({arm,fore},i)=>{arm.rotation.x+=Math.sin(g.phase)*(i?-1:1)*(.34+.25*run)*k*fwd;fore.rotation.x-=(.12+.45*run)*k;});
  // The skirt trails motion and swings out on turns, on a damped spring.
  if(skirt){const tx=(.07*k+.1*run)*Math.max(fwd,-.4)+g.crouch*.12,tz=clamp(-yawRate*.035,-.25,.25)+side*-.06*k;
   g.svx+=(tx-g.sx)*70*dt;g.svz+=(tz-g.sz)*55*dt;const damp=Math.exp(-7*dt);g.svx*=damp;g.svz*=damp;g.sx+=g.svx*dt;g.sz+=g.svz*dt;skirt.rotation.set(g.sx,0,g.sz);}
 };
}

export function makeActor({name,robeColor=0x78897a,seated=false,beard=true,armor=false,old=false}){
 const root=new THREE.Group();root.name=name;
 const pelvis=new THREE.Group();root.add(pelvis);
 const waist=seated?.67:1.03,shoulder=waist+.49,head=shoulder+.235,hipY=LT+LS+.08;
 // Upper body pivots at the waist so leaning bends the spine rather than tipping the whole figure.
 const body=new THREE.Group();body.position.y=waist;pelvis.add(body);
 const inner=new THREE.Group();inner.position.y=-waist;body.add(inner);
 const fabric=clothMaterial(robeColor),lining=clothMaterial(0x6b5434),dark=clothMaterial(armor?0x16140f:0x1d1b16);
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;const shadowContext=shadowCanvas.getContext('2d'),shadowGradient=shadowContext.createRadialGradient(64,64,6,64,64,62);shadowGradient.addColorStop(0,'rgba(0,0,0,.48)');shadowGradient.addColorStop(.5,'rgba(0,0,0,.23)');shadowGradient.addColorStop(1,'rgba(0,0,0,0)');shadowContext.fillStyle=shadowGradient;shadowContext.fillRect(0,0,128,128);
 const contact=new THREE.Mesh(new THREE.PlaneGeometry(seated?1.25:.95,seated?.85:.65),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));contact.rotation.x=-Math.PI/2;contact.position.y=.012;root.add(contact);

 let legs=null,skirtBone=null,robe;
 if(seated){
  // Kneeling on the mat (跽坐): a broad static skirt over folded legs.
  for(const side of [-1,1]){const sole=add(new THREE.CapsuleGeometry(.05,.13,6,14),ink,pelvis,side*.13,.055,-.22);sole.rotation.x=Math.PI/2;}
  robe=add(garment([[.04,.49,.31],[.15,.45,.33],[.30,.40,.31],[.48,.31,.23],[.67,.21,.14]]),fabric,pelvis);
 }else{
  // A real leg chain: hips → thigh → shin → foot for each side, plus a skirt bone for secondary motion.
  const hips=new THREE.Bone();hips.position.y=hipY;skirtBone=new THREE.Bone();hips.add(skirtBone);
  const bones=[hips];legs=[-1,1].map(side=>{const thigh=new THREE.Bone(),shin=new THREE.Bone(),foot=new THREE.Bone();thigh.position.set(side*.1,0,0);shin.position.y=-LT;foot.position.y=-LS;hips.add(thigh);thigh.add(shin);shin.add(foot);bones.push(thigh);return {thigh,shin,foot,side};});
  bones.push(skirtBone);pelvis.add(hips);
  for(const {thigh,shin,foot} of legs){
   // Trousers, wrapped shins for soldiers, and shoes. Mostly hidden; they show through the stride.
   const t=add(new THREE.CapsuleGeometry(armor?.072:.068,LT-.08,4,12),dark,thigh,0,-LT/2,0);t.scale.z=.95;
   add(new THREE.SphereGeometry(armor?.064:.058,12,10),dark,shin);
   const s=add(new THREE.CapsuleGeometry(armor?.058:.05,LS-.1,4,12),armor?lining:dark,shin,0,-LS/2,0);s.scale.z=.9;
   if(armor)for(let w=0;w<5;w++){const wrap=add(new THREE.TorusGeometry(.06,.006,5,16),dark,shin,0,-.1-w*.06,0);wrap.rotation.x=Math.PI/2+.15;}
   shoe(foot,armor);
  }
  const hem=armor?.42:.09;
  const rings=armor?[[hem,.33,.25],[hem+.08,.32,.24],[.62,.29,.21],[.82,.255,.17],[waist,.215,.145]]:[[hem,.37,.25],[.16,.36,.245],[.32,.32,.215],[.55,.28,.18],[.8,.245,.155],[waist,.21,.14]];
  const geo=garment(rings),pos=geo.attributes.position,radii=geo.userData.radii,indices=[],weights=[];
  // Each skirt vertex follows the thigh on its side, blending to the hips at the waist.
  for(let i=0;i<pos.count;i++){
   const y=pos.getY(i),s=clamp(pos.getX(i)/radii[i],-1,1),leg=1-smoothstep(y,hipY-.55,hipY-.02),left=clamp(.5-s*.9,0,1);
   indices.push(0,1,2,3);weights.push(1-leg,leg*.78*left,leg*.78*(1-left),leg*.22);
  }
  geo.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(indices,4));geo.setAttribute('skinWeight',new THREE.Float32BufferAttribute(weights,4));
  robe=new THREE.SkinnedMesh(geo,fabric);robe.castShadow=robe.receiveShadow=true;pelvis.add(robe);root.updateMatrixWorld(true);
  robe.bind(new THREE.Skeleton([hips,legs[0].thigh,legs[1].thigh,skirtBone]));
  for(let i=0;i<7;i++){const x=(i-3)*.07;stroke(inner,[[x*.5,waist-.07,.147],[x*.9,waist*.85,.17]],.0025,i%2?lining:dark);}
 }
 add(garment([[waist-.03,.22,.15],[waist+.12,.23,.15],[waist+.29,.25,.145],[waist+.42,.29,.13],[waist+.49,.25,.11],[waist+.55,.095,.075]],8),fabric,inner);
 // Overlap, collar and long brushlike folds follow the body, not a rigid X plate.
 stroke(inner,[[-.085,waist+.54,.075],[-.08,waist+.43,.13],[.01,waist+.25,.155],[.13,waist+.05,.145]],.013,collar);
 stroke(inner,[[.08,waist+.54,.075],[.085,waist+.42,.125],[.04,waist+.29,.153]],.011,lining);
 const belt=add(new THREE.CylinderGeometry(.219,.226,.055,40),dark,inner,0,waist,0);belt.scale.z=.69;
 const sash=add(garment(seated?[[.07,.038,.015],[.30,.044,.015],[.55,.033,.018],[waist,.04,.018]]:[[waist-.62,.038,.015],[waist-.42,.044,.015],[waist-.2,.033,.018],[waist,.04,.018]],5),dark,inner,.09,0,.18);sash.rotation.z=-.08;
 // A jade pendant (佩) hangs from the sash of every unarmoured man.
 if(!armor&&!seated){const pendant=add(new THREE.TorusGeometry(.03,.009,8,20),jadeMat,inner,-.11,waist-.22,.16);stroke(inner,[[-.1,waist-.02,.16],[-.11,waist-.19,.165]],.002,collar);pendant.rotation.y=.2;}
 add(new THREE.CylinderGeometry(.047,.054,.10,24),skin,inner,0,shoulder+.075,0);
 add(new THREE.CylinderGeometry(.074,.085,.055,32),fabric,inner,0,shoulder+.09,0);
 // Adult proportions: head height .27 m for a roughly 1.9 m standing figure.
 const headPivot=new THREE.Group();headPivot.position.y=head;inner.add(headPivot);
 headPivot.add(portrait(old,armor));const eyes=makeEyes(null,old,armor);for(const eye of eyes)headPivot.add(eye);
 const hairCap=add(new THREE.SphereGeometry(1,40,20,0,Math.PI*2,0,1.16),ink,headPivot);hairCap.scale.set(.108,.145,.122);
 for(const sign of [-1,1])stroke(headPivot,[[sign*.099,.067,.025],[sign*.101,.018,.013],[sign*.091,-.045,.004]],.008);
 if(armor){
  // Soldiers wear the topknot tilted to the right, as on the terracotta warriors, tied with a red cord.
  const bun=add(new THREE.SphereGeometry(1,24,16),ink,headPivot,.045,.15,-.025);bun.scale.set(.05,.052,.045);
  stroke(headPivot,[[.01,.14,-.06],[.05,.19,-.03],[.08,.15,.0]],.006,new THREE.MeshStandardMaterial({color:0x6a1a10,roughness:.8}));
 }else{
  const bun=add(new THREE.SphereGeometry(1,24,16),ink,headPivot,0,.15,-.032);bun.scale.set(.058,.059,.047);
  // Lacquered gauze crown (冠) with a tall board for the lord of Pei, a low one for others.
  const tall=name==='刘邦';const crown=add(new THREE.BoxGeometry(tall?.032:.06,tall?.13:.07,tall?.13:.09),lacquer,headPivot,0,tall?.19:.15,tall?-.03:-.012);crown.rotation.x=tall?-.2:0;
  stroke(headPivot,[[-.13,.155,-.02],[.12,.17,-.018]],.004,collar);
  for(const sign of [-1,1])stroke(headPivot,[[sign*.05,.12,.0],[sign*.085,.0,.05],[sign*.06,-.12,.08]],.0025,ink);
 }
 if(beard){
  const beardMat=new THREE.MeshStandardMaterial({color:old?0x73716a:0x29251f,roughness:1}),fierce=name==='樊哙';
  for(let i=0;i<(fierce?44:24);i++){const x=(i/(fierce?43:23)-.5)*(fierce?.17:.12),length=(old?.23:fierce?.16:.11)*(1-Math.abs(x)*(fierce?4.2:6));const curve=new THREE.CatmullRomCurve3([v(x,-.083+(fierce?Math.abs(x)*.5:0),.083-Math.abs(x)*.2),v(x*.85,-.12,.092),v(x*.4+(fierce?Math.sin(i)*.012:0),-.09-length,.065)]);add(new THREE.TubeGeometry(curve,10,.0011+(i%3)*.0002+(fierce?.0006:0),4,false),beardMat,headPivot);}
 }
 if(armor){
  add(garment([[waist+.07,.225,.16],[waist+.28,.25,.16],[waist+.43,.27,.145]],12),dark,inner);
  const b=surface('bronze');const plateMat=new THREE.MeshStandardMaterial({color:0x6b5534,map:b.map,...(b.normal?{normalMap:b.normal,roughnessMap:b.roughness}:{bumpMap:b.height,bumpScale:.002}),metalness:.88,roughness:.42});
  const shape=new THREE.Shape();shape.moveTo(-.024,-.03);shape.lineTo(.024,-.03);shape.lineTo(.028,.027);shape.lineTo(-.028,.027);shape.closePath();
  const plateGeo=new THREE.ExtrudeGeometry(shape,{depth:.005,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.002,bevelThickness:.002});
  // Lamellar cuirass front and back, plus shoulder guards, laced with red cord.
  const plates=new THREE.InstancedMesh(plateGeo,plateMat,148),dummy=new THREE.Object3D();let n=0;
  for(const face of [1,-1])for(let row=0;row<7;row++)for(let col=0;col<8;col++){const x=(col-3.5)*.058;dummy.position.set(x,waist+.09+row*.046,face*(.165-Math.pow(x/.3,2)*.045));dummy.rotation.set(face*.06,(col-3.5)*.10+(face<0?Math.PI:0),0);dummy.updateMatrix();plates.setMatrixAt(n++,dummy.matrix);}
  for(const sign of [-1,1])for(let row=0;row<3;row++)for(let col=0;col<6;col++){const a=(col-2.5)*.32;dummy.position.set(sign*(.25+row*.012),waist+.44-row*.05,Math.sin(a)*.1);dummy.rotation.set(0,sign*Math.PI/2+a*.9,sign*.35);dummy.updateMatrix();plates.setMatrixAt(n++,dummy.matrix);}
  plates.count=n;plates.castShadow=true;plates.receiveShadow=true;inner.add(plates);
  const cord=new THREE.MeshStandardMaterial({color:0x5a1a12,roughness:.85});for(let row=0;row<7;row++)add(new THREE.BoxGeometry(.47,.006,.008),cord,inner,0,waist+.075+row*.046,.172-.012);
  const clasp=add(new THREE.TorusGeometry(.039,.008,8,28),plateMat,inner,.02,waist+.025,.18);clasp.rotation.z=.3;
 }
 // Long hanging sleeves overlap softly at the elbow.
 const arms=[];
 for(const sign of [-1,1]){
  const arm=new THREE.Group();arm.position.set(sign*.235,shoulder-.015,0);inner.add(arm);
  const upper=new THREE.Bone(),fore=new THREE.Bone();fore.position.set(0,-.34,0);upper.add(fore);arm.add(upper);
  const sleeveGeometry=garment([[-.65,.076,.06],[-.58,.10,.078],[-.47,.13,.09],[-.34,.15,.10],[-.22,.14,.105],[-.10,.125,.10],[.01,.10,.075]],8);
  const skinIndices=[],skinWeights=[],vertices=sleeveGeometry.attributes.position;
  for(let i=0;i<vertices.count;i++){const t=smoothstep(-vertices.getY(i),.20,.48);skinIndices.push(0,1,0,0);skinWeights.push(1-t,t,0,0);}
  sleeveGeometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndices,4));sleeveGeometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeights,4));
  const sleeve=new THREE.SkinnedMesh(sleeveGeometry,fabric);arm.add(sleeve);root.updateMatrixWorld(true);sleeve.bind(new THREE.Skeleton([upper,fore]));sleeve.castShadow=true;sleeve.receiveShadow=true;
  const cuff=add(new THREE.CylinderGeometry(.082,.078,.038,32),lining,fore,0,-.292,0);cuff.scale.z=.78;
  if(armor){const bracer=add(new THREE.CylinderGeometry(.052,.046,.16,16),new THREE.MeshStandardMaterial({color:0x2a1d14,roughness:.7}),fore,0,-.22,0);bracer.scale.z=.85;}
  hand(fore,-.345);
  arm.rotation.z=sign*(seated?.37:.13);arm.rotation.x=seated?-.28:-.1;fore.rotation.x=seated?-.8:-.12;
  arms.push({arm,fore,s:sign,base:arm.rotation.clone(),foreBase:fore.rotation.clone()});
 }
 const parts={pelvis,legs,skirt:skirtBone,arms,body,long:!armor};
 root.userData={arms,body,pelvis,legs,head,headPivot,eyes,baseY:0,seated,phase:robeColor%67/10,garment:robe,sash,gait:legs?makeGait(root,parts):()=>{},gaitInput:null};return root;
}
