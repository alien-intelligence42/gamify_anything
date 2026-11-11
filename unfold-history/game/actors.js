import * as THREE from 'three';
import { surface } from './surfaces.js';
import { portrait, makeEyes } from './portrait.js';
const v=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const ink=new THREE.MeshStandardMaterial({color:0x171b18,roughness:.92});
const skin=new THREE.MeshPhysicalMaterial({color:0x9c7458,roughness:.6,sheen:.6,sheenRoughness:.5,sheenColor:new THREE.Color(0x8a3a24)});
const collar=new THREE.MeshStandardMaterial({color:0x8f7a52,roughness:.7,metalness:.15});
function add(geo,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
function stroke(parent,points,width,material=ink){return add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>v(...p))),24,width,5,false),material,parent);}
function clothMaterial(color){const {map,height}=surface('cloth');// Silk/hemp sheen gives the backlit fabric a soft rim like heavy brocade.
 return new THREE.MeshPhysicalMaterial({color,map,bumpMap:height,bumpScale:.004,roughness:.85,sheen:1,sheenRoughness:.45,sheenColor:new THREE.Color(color).lerp(new THREE.Color(0xd8b07a),.45),side:THREE.DoubleSide});}
// Cross-sections are one continuous garment, with an asymmetric overlapping hem.
function garment(rings,folds=11){
 const profile=new THREE.CatmullRomCurve3(rings.map(([y,rx,rz])=>v(rx,y,rz)),false,'catmullrom',.18);rings=profile.getPoints(36).map(p=>[p.y,p.x,p.z]);
 const vertices=[],uv=[],indices=[],segments=64;
 rings.forEach(([y,rx,rz],j)=>{for(let i=0;i<=segments;i++){const a=i/segments*Math.PI*2;const lower=1-j/(rings.length-1);const fold=1+Math.sin(a*folds+j*.025)*(.012+lower*.035)+Math.sin(a*3+.4)*.025;vertices.push(Math.sin(a)*rx*fold,y+Math.cos(a*3)*lower*.014,Math.cos(a)*rz*fold);uv.push(i/segments,j/(rings.length-1));if(j&&i){const n=j*(segments+1)+i;indices.push(n,n-1,n-segments-1,n-1,n-segments-2,n-segments-1);}}});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
export function makeActor({name,robeColor=0x78897a,seated=false,beard=true,armor=false,old=false}){
 const root=new THREE.Group();root.name=name;
 const body=new THREE.Group();root.add(body);
 const fabric=clothMaterial(robeColor),lining=clothMaterial(0x6b5434),dark=clothMaterial(armor?0x16140f:0x1d1b16);
 const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;const shadowContext=shadowCanvas.getContext('2d'),shadowGradient=shadowContext.createRadialGradient(64,64,6,64,64,62);shadowGradient.addColorStop(0,'rgba(0,0,0,.48)');shadowGradient.addColorStop(.5,'rgba(0,0,0,.23)');shadowGradient.addColorStop(1,'rgba(0,0,0,0)');shadowContext.fillStyle=shadowGradient;shadowContext.fillRect(0,0,128,128);
 const contact=new THREE.Mesh(new THREE.PlaneGeometry(seated?1.25:.95,seated?.85:.65),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));contact.rotation.x=-Math.PI/2;contact.position.y=.012;root.add(contact);
 for(const side of [-1,1]){const shoe=add(new THREE.CapsuleGeometry(.052,.13,6,14),ink,body,side*.13,.055,.15);shoe.rotation.x=Math.PI/2;shoe.scale.x=1.15;}
 const waist=seated?.67:1.03,shoulder=waist+.49,head=shoulder+.235;
 const rings=seated?[[.04,.49,.31],[.15,.45,.33],[.30,.40,.31],[.48,.31,.23],[.67,.21,.14]]:[[.04,.36,.23],[.12,.355,.23],[.30,.32,.21],[.55,.28,.18],[.8,.245,.155],[1.03,.21,.14]];
 const robe=add(garment(rings),fabric,body);
 add(garment([[waist-.03,.22,.15],[waist+.12,.23,.15],[waist+.29,.25,.145],[waist+.42,.29,.13],[waist+.49,.25,.11],[waist+.55,.095,.075]],8),fabric,body);
 // Overlap, collar and long brushlike folds follow the body, not a rigid X plate.
 const wrap=stroke(body,[[-.085,waist+.54,.075],[-.08,waist+.43,.13],[.01,waist+.25,.155],[.13,waist+.05,.145]],.013,collar);
 stroke(body,[[.08,waist+.54,.075],[.085,waist+.42,.125],[.04,waist+.29,.153]],.011,lining);
 for(let i=0;i<7;i++){const x=(i-3)*.07;stroke(body,[[x*.5,waist-.07,.147],[x*.9,waist*.7,.18],[x*1.3,.3,.22],[x*1.4,.07,.218]],.0025,i%2?lining:dark);}
 const belt=add(new THREE.CylinderGeometry(.219,.226,.055,40),dark,body,0,waist,0);belt.scale.z=.69;
 const sash=add(garment([[.07,.038,.015],[.30,.044,.015],[.55,.033,.018],[waist,.04,.018]],5),dark,body,.09,0,.18);sash.rotation.z=-.08;
 add(new THREE.CylinderGeometry(.047,.054,.10,24),skin,body,0,shoulder+.075,0);
 add(new THREE.CylinderGeometry(.074,.085,.055,32),fabric,body,0,shoulder+.09,0);
 // Adult proportions: head height .27 m for a roughly 1.9 m standing figure.
 const portraitStart=body.children.length;
 const scannedHead=portrait(old,armor);scannedHead.position.y=head;body.add(scannedHead);
 const eyes=makeEyes(scannedHead,old,armor);for(const eye of eyes){eye.position.y+=head;body.add(eye);}
 const hairCap=add(new THREE.SphereGeometry(1,40,20,0,Math.PI*2,0,1.16),ink,body,0,head,0);hairCap.scale.set(.108,.145,.122);
 for(const sign of [-1,1])stroke(body,[[sign*.099,head+.067,.025],[sign*.101,head+.018,.013],[sign*.091,head-.045,.004]],.008);
 const bun=add(new THREE.SphereGeometry(1,24,16),ink,body,0,head+.15,-.032);bun.scale.set(.058,.059,.047);
 // Low cloth crown and a single hairpin, with no cylindrical top hat.
 const crown=add(new THREE.CylinderGeometry(.052,.065,.07,24),dark,body,0,head+.14,-.012);crown.scale.z=.75;
 stroke(body,[[-.13,head+.155,-.02],[.12,head+.17,-.018]],.004,collar);
 if(beard){
  const beardMat=new THREE.MeshStandardMaterial({color:old?0x73716a:0x29251f,roughness:1});
  for(let i=0;i<24;i++){const x=(i/23-.5)*.12,length=(old?.23:.11)*(1-Math.abs(x)*6);const curve=new THREE.CatmullRomCurve3([v(x,head-.083,.083),v(x*.8,head-.12,.092),v(x*.4,head-.09-length,.065)]);const g=new THREE.TubeGeometry(curve,10,.0011+(i%3)*.0002,4,false);add(g,beardMat,body);}
 }
 const headPivot=new THREE.Group();headPivot.position.y=head;const portraitParts=body.children.slice(portraitStart);for(const part of portraitParts){part.position.y-=head;headPivot.add(part);}body.add(headPivot);
 if(armor){
  add(garment([[waist+.07,.225,.16],[waist+.28,.25,.16],[waist+.43,.27,.145]],12),dark,body);
  const {map,height}=surface('bronze');const plateMat=new THREE.MeshStandardMaterial({color:0x6b5534,map,bumpMap:height,bumpScale:.002,metalness:.88,roughness:.38});
  const shape=new THREE.Shape();shape.moveTo(-.024,-.03);shape.lineTo(.024,-.03);shape.lineTo(.028,.027);shape.lineTo(-.028,.027);shape.closePath();
  const plateGeo=new THREE.ExtrudeGeometry(shape,{depth:.005,bevelEnabled:true,bevelSegments:1,steps:1,bevelSize:.002,bevelThickness:.002});
  const plates=new THREE.InstancedMesh(plateGeo,plateMat,56),dummy=new THREE.Object3D();let n=0;
  for(let row=0;row<7;row++)for(let col=0;col<8;col++){const x=(col-3.5)*.058;dummy.position.set(x,waist+.09+row*.046,.165-Math.pow(x/.3,2)*.045);dummy.rotation.set(.06,(col-3.5)*.10,0);dummy.updateMatrix();plates.setMatrixAt(n++,dummy.matrix);}
  plates.castShadow=true;plates.receiveShadow=true;body.add(plates);
  const clasp=add(new THREE.TorusGeometry(.039,.008,8,28),plateMat,body,.02,waist+.025,.18);clasp.rotation.z=.3;
 }
 // Long hanging sleeves overlap softly at the elbow. Hands are small and tapered.
 const arms=[];
 for(const sign of [-1,1]){
  const arm=new THREE.Group();arm.position.set(sign*.235,shoulder-.015,0);root.add(arm);
  const upper=new THREE.Bone(),fore=new THREE.Bone();fore.position.set(0,-.34,0);upper.add(fore);arm.add(upper);
  const sleeveGeometry=garment([[-.65,.076,.06],[-.58,.10,.078],[-.47,.13,.09],[-.34,.15,.10],[-.22,.14,.105],[-.10,.125,.10],[.01,.10,.075]],8);
  const skinIndices=[],skinWeights=[],vertices=sleeveGeometry.attributes.position;
  for(let i=0;i<vertices.count;i++){const t=THREE.MathUtils.smoothstep(-vertices.getY(i),.20,.48);skinIndices.push(0,1,0,0);skinWeights.push(1-t,t,0,0);}
  sleeveGeometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skinIndices,4));sleeveGeometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skinWeights,4));
  const sleeve=new THREE.SkinnedMesh(sleeveGeometry,fabric);arm.add(sleeve);root.updateMatrixWorld(true);sleeve.bind(new THREE.Skeleton([upper,fore]));sleeve.castShadow=true;sleeve.receiveShadow=true;
  const cuff=add(new THREE.CylinderGeometry(.082,.078,.038,32),lining,fore,0,-.292,0);cuff.scale.z=.78;
  const hand=add(new THREE.SphereGeometry(1,20,16),skin,fore,0,-.355,.006);hand.scale.set(.035,.062,.022);
  for(let f=0;f<3;f++)stroke(fore,[[-.019+f*.014,-.36,.027],[-.019+f*.014,-.399,.021]],.0009,ink);
  arm.rotation.z=sign*(seated?.37:.13);arm.rotation.x=seated?-.28:-.1;fore.rotation.x=seated?-.8:-.12;
  arms.push({arm,fore,s:sign,base:arm.rotation.clone(),foreBase:fore.rotation.clone()});
 }
 root.userData={arms,body,head,headPivot,eyes,baseY:0,seated,phase:robeColor%67/10,garment:robe,sash};return root;
}
