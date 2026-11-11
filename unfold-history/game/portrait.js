import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import headBytes from './assets/head/LeePerrySmith.glb';
import colorUrl from './assets/head/Map-COL.jpg';
import normalUrl from './assets/head/normal.jpg';
import eyeSurface from './assets/head/eye-surface.json';
let geometry,colorMap,normalMap;
// Infinite head scan by Lee Perry-Smith, CC BY 3.0. See assets/head/LICENSE.txt.
export async function preparePortrait(){
 const loader=new THREE.TextureLoader();
 const [gltf,color,normal]=await Promise.all([new GLTFLoader().parseAsync(headBytes.buffer.slice(headBytes.byteOffset,headBytes.byteOffset+headBytes.byteLength),''),loader.loadAsync(colorUrl),loader.loadAsync(normalUrl)]);
 const source=gltf.scene.children[0].geometry;geometry=source.clone();const p=geometry.attributes.position;
 const indices=[];for(let i=0;i<geometry.index.count;i+=3){const a=geometry.index.getX(i),b=geometry.index.getX(i+1),c=geometry.index.getX(i+2);if(p.getY(a)>-.9&&p.getY(b)>-.9&&p.getY(c)>-.9)indices.push(a,b,c);}geometry.setIndex(indices);
 for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i)*.054,(p.getY(i)-1.8)*.061,(p.getZ(i)-.25)*.049);
 geometry.computeVertexNormals();geometry.computeBoundingSphere();colorMap=color;colorMap.colorSpace=THREE.SRGBColorSpace;normalMap=normal;
 colorMap.anisotropy=4;normalMap.anisotropy=4;
}
export function portrait(old,armored){
 const g=geometry.clone();g.scale(armored?1.04:old?.95:1,old?1.035:1,1);
 const material=new THREE.MeshPhysicalMaterial({color:old?0xb59a80:0xc29a7c,map:colorMap,normalMap,normalScale:new THREE.Vector2(.9,.9),roughness:old?.7:.58,metalness:0,clearcoat:.08,clearcoatRoughness:.6,sheen:.5,sheenRoughness:.5,sheenColor:new THREE.Color(0x9a4a30)});
 const mesh=new THREE.Mesh(g,material);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}

let eyesMap;const eyeTemplates=new Map();
export function makeEyes(head,old,armored){
 const key=String(old)+String(armored);if(eyeTemplates.has(key))return eyeTemplates.get(key).map(eye=>eye.clone());
 if(!eyesMap){
  const c=document.createElement('canvas');c.width=256;c.height=128;const ctx=c.getContext('2d');
  ctx.beginPath();ctx.moveTo(8,68);ctx.bezierCurveTo(60,5,180,8,248,68);ctx.bezierCurveTo(184,108,64,112,8,68);ctx.closePath();ctx.save();ctx.clip();
  const base=ctx.createRadialGradient(128,60,12,128,64,125);base.addColorStop(0,'#aca293');base.addColorStop(1,'#6b5a4b');ctx.fillStyle=base;ctx.fillRect(0,0,256,128);
  const iris=ctx.createRadialGradient(128,60,5,128,60,40);iris.addColorStop(0,'#1a1b16');iris.addColorStop(.46,'#34362b');iris.addColorStop(.8,'#55513b');iris.addColorStop(1,'#282d25');ctx.fillStyle=iris;ctx.beginPath();ctx.arc(128,60,40,0,Math.PI*2);ctx.fill();
  for(let i=0;i<70;i++){const a=i*Math.PI*2/70;ctx.strokeStyle=i%2?'#b5a67c22':'#151d1933';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(128+Math.cos(a)*18,60+Math.sin(a)*18);ctx.lineTo(128+Math.cos(a)*37,60+Math.sin(a)*37);ctx.stroke();}
  ctx.fillStyle='#101612';ctx.beginPath();ctx.arc(128,60,16,0,Math.PI*2);ctx.fill();ctx.restore();
  ctx.strokeStyle='#33281f';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(8,68);ctx.bezierCurveTo(60,5,180,8,248,68);ctx.stroke();ctx.strokeStyle='#6f4e3c';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(248,68);ctx.bezierCurveTo(184,108,64,112,8,68);ctx.stroke();
  eyesMap=new THREE.CanvasTexture(c);eyesMap.colorSpace=THREE.SRGBColorSpace;
 }
 const sx=armored?1.04:old?.95:1,sy=old?1.035:1;
 const eyes=[-.042,.0275].map((cx,eyeIndex)=>{
  cx*=sx;const cy=-.0045*sy;const g=new THREE.PlaneGeometry(.034*sx,.015*sy,24,12);const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setZ(i,eyeSurface.surfaces[eyeIndex][i]+.0008);
  g.computeVertexNormals();const eye=new THREE.Mesh(g,new THREE.MeshPhysicalMaterial({color:0x9b8d75,map:eyesMap,transparent:true,depthWrite:false,roughness:.62,clearcoat:.06,clearcoatRoughness:.5}));eye.position.set(cx,cy,0);return eye;
 });
 eyeTemplates.set(key,eyes.map(eye=>eye.clone()));return eyes;
}
