import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import * as THREE from 'three';

// Project the eye patches onto the scan once at build time, not on the player's CPU.
export async function buildEyes(root){
 const bytes=await readFile(root+'game/assets/head/LeePerrySmith.glb');
 const sha256=createHash('sha256').update(bytes).update('eyes-v1-24x12').digest('hex');
 const path=root+'game/assets/head/eye-surface.json';
 try{const cached=JSON.parse(await readFile(path,'utf8'));if(cached.sha256===sha256)return;}catch{}
 const jsonLength=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonLength));const binaryStart=28+jsonLength;
 function accessor(id){const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView],offset=binaryStart+(view.byteOffset||0)+(a.byteOffset||0);const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];const type={5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];const raw=bytes.subarray(offset,offset+a.count*size*type.BYTES_PER_ELEMENT);return new type(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));}
 const primitive=gltf.meshes[0].primitives[0];const positions=accessor(primitive.attributes.POSITION),rawIndices=accessor(primitive.indices),indices=[];
 for(let i=0;i<rawIndices.length;i+=3){const ids=[rawIndices[i],rawIndices[i+1],rawIndices[i+2]];if(ids.every(n=>positions[n*3+1]>-.9))indices.push(...ids);}
 for(let i=0;i<positions.length;i+=3){positions[i]*=.054;positions[i+1]=(positions[i+1]-1.8)*.061;positions[i+2]=(positions[i+2]-.25)*.049;}
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeBoundingSphere();
 const target=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial());target.updateMatrixWorld(true);const ray=new THREE.Raycaster();
 const surfaces=[-.042,.0275].map(cx=>{
  const patch=new THREE.PlaneGeometry(.034,.015,24,12),p=patch.attributes.position;const values=[];
  for(let i=0;i<p.count;i++){ray.set(new THREE.Vector3(cx+p.getX(i),-.0045+p.getY(i),1),new THREE.Vector3(0,0,-1));const hit=ray.intersectObject(target)[0];if(!hit)throw new Error('Eye projection missed the head scan');values.push(Number(hit.point.z.toFixed(7)));}
  patch.dispose();return values;
 });
 await writeFile(path,JSON.stringify({sha256,surfaces})+'\n');geometry.dispose();target.material.dispose();
}
