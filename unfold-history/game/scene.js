import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCinematicRenderer } from './cinematic.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { surface, setTextureQuality } from './surfaces.js';
import { makeActor } from './actors.js';
import { createCombat } from './combat.js';
const V = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
let seed=326; const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const mat=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.88,...options});
function mesh(geo,material,parent,x=0,y=0,z=0){const m=new THREE.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;}
const box=(parent,material,w,h,d,x=0,y=0,z=0)=>mesh(new THREE.BoxGeometry(w,h,d),material,parent,x,y,z);
const cyl=(parent,material,top,bottom,h,x=0,y=0,z=0,n=24)=>mesh(new THREE.CylinderGeometry(top,bottom,h,n),material,parent,x,y,z);
const ball=(parent,material,x,y,z,sx,sy=sx,sz=sx)=>{const b=mesh(new THREE.SphereGeometry(1,20,14),material,parent,x,y,z);b.scale.set(sx,sy,sz);return b;};
function beam(parent,material,a,b,r=.08){const p=V(...a),q=V(...b);const m=cyl(parent,material,r,r,p.distanceTo(q));m.position.copy(p).add(q).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),q.sub(p).normalize());return m;}
function texture(kind){
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');
 if(kind==='wood'){
  ctx.fillStyle='#dadbd0';ctx.fillRect(0,0,512,512);
  for(let i=0;i<900;i++){let x=rand()*512;ctx.strokeStyle=`rgba(${rand()>.4?'41,57,48':'224,225,208'},${rand()*.14})`;ctx.lineWidth=.2+rand()*2;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+rand()*35,170,x-rand()*30,350,x,512);ctx.stroke();}
 }else if(kind==='cloth'){
  ctx.fillStyle='#e8e7db';ctx.fillRect(0,0,512,512);
  for(let i=0;i<512;i+=2){ctx.strokeStyle=i%4?'#fff1':'#253a3008';ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,512);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(512,i);ctx.stroke();}
  for(let i=0;i<3500;i++){ctx.fillStyle=`rgba(42,60,49,${rand()*.1})`;ctx.fillRect(rand()*512,rand()*512,rand()*7,rand()*4);}
 }else if(kind==='carpet'){
  ctx.fillStyle='#47382a';ctx.fillRect(0,0,512,512);
  for(let i=0;i<18;i++){ctx.strokeStyle=`rgba(160,126,77,${.012+i%4*.012})`;ctx.lineWidth=1+i%3;ctx.beginPath();ctx.moveTo(25+i%5,0);ctx.bezierCurveTo(20+i%6,160,40-i%7,330,23+i%5,512);ctx.stroke();ctx.beginPath();ctx.moveTo(485-i%5,0);ctx.bezierCurveTo(490-i%6,160,472+i%7,330,487-i%5,512);ctx.stroke();}
  for(let i=0;i<1200;i++){ctx.fillStyle='#c6a77c12';ctx.fillRect(rand()*512,rand()*512,1,rand()*17);}
 }else{
  ctx.fillStyle='#cdd1c4';ctx.fillRect(0,0,512,512);
  for(let i=0;i<18000;i++){ctx.fillStyle=`rgba(${rand()>.5?'31,48,40':'231,232,216'},${rand()*.12})`;ctx.fillRect(rand()*512,rand()*512,2+rand()*6,1+rand()*4);}
 }
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;return t;
}
function bannerTexture(text){const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#34100b';ctx.fillRect(0,0,256,512);ctx.strokeStyle='#c9a35a66';ctx.lineWidth=2;ctx.strokeRect(12,12,232,488);ctx.fillStyle='#c9a35a';ctx.font='160px "STKaiti", "KaiTi", "Songti SC", serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128,233);ctx.fillStyle='#a34332';ctx.fillRect(162,360,30,42);ctx.strokeStyle='#bd9e6d';ctx.lineWidth=2;ctx.strokeRect(167,365,20,32);for(let i=0;i<8000;i++){ctx.fillStyle=rand()>.5?'#0002':'#dca1';ctx.fillRect(rand()*256,rand()*512,1,2);}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function cloth(parent,material,width,height,x,y,z,ry=0){const g=new THREE.PlaneGeometry(width,height,72,20);const p=g.attributes.position;for(let i=0;i<p.count;i++){const px=p.getX(i),py=p.getY(i);p.setZ(i,Math.sin(px*5)*.025+Math.sin(px*1.5)*.06+Math.cos(py*.9)*.015);}g.computeVertexNormals();const m=mesh(g,material,parent,x,y,z);m.rotation.y=ry;return m;}
function bake(root){root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),batches=new Map(),old=[];root.traverse(m=>{if(!m.isMesh||Array.isArray(m.material))return;const geo=m.geometry.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld));if(!batches.has(m.material))batches.set(m.material,[]);batches.get(m.material).push(geo);old.push(m);});old.forEach(m=>{m.removeFromParent();m.geometry.dispose();});for(const [material,geos]of batches){const merged=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());if(merged)mesh(merged,material,root);}}
export function createWorld(canvas){
 if(innerWidth<760||matchMedia('(pointer: coarse)').matches)setTextureQuality('low');
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;renderer.outputColorSpace=THREE.SRGBColorSpace;
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x07090a);scene.fog=new THREE.FogExp2(0x0d1214,.04);
 const camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.08,140);camera.position.set(-1.8,2.2,8);camera.lookAt(0,1.5,-5);
 const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();const reflected=pmrem.fromScene(room,.06);scene.environment=reflected.texture;scene.environmentIntensity=.045;room.dispose();pmrem.dispose();
 const cinema=createCinematicRenderer(renderer,scene,camera);
 const environment=new THREE.Group();scene.add(environment);
 // Tiled PBR sets: albedo, tangent-space normal and roughness share one repeat.
 const pbr=(kind,rx,ry,normal=1,rough=true)=>{const s=surface(kind),c=t=>{const x=t.clone();x.repeat.set(rx,ry);x.wrapS=x.wrapT=THREE.RepeatWrapping;x.needsUpdate=true;return x;};return {map:c(s.map),normalMap:c(s.normal),normalScale:new THREE.Vector2(normal,normal),...(rough?{roughnessMap:c(s.roughness)}:{}),...(s.metalness?{metalnessMap:c(s.metalness)}:{})};};
 const rugTex=texture('carpet');rugTex.repeat.set(1,2);
 const wood=mat(0x7a5d42,{roughness:.74,...pbr('wood',1,4,1.2,false)}),blackWood=mat(0x2e241c,{roughness:.62,...pbr('lacquer',2,2,1,false)}),clothMat=mat(0x6a5e4c,{roughness:1,...pbr('cloth',10,3,.8),side:THREE.DoubleSide}),redCloth=mat(0x6a2418,{roughness:1,...pbr('cloth',10,3,.8),side:THREE.DoubleSide}),bronze=mat(0x8a7048,{roughness:.55,metalness:.85,...pbr('bronze',1,1,1,false)}),gold=mat(0xc9a35a,{metalness:.9,roughness:.32}),earth=mat(0x5a5446,{roughness:1,...pbr('stone',12,12)}),black=mat(0x121714),stone=mat(0x4f5047,{roughness:1,...pbr('stone',1,1,1.5)}),porcelain=mat(0x969680,{roughness:.33});
 box(environment,earth,90,.12,90,0,-.1,0);box(environment,blackWood,14.7,.16,19.4,0,0,-.6);
 // Raised planks, a woven aisle and the host's dais.
 for(let x=-7;x<7;x+=.58){const plank=box(environment,wood,.565,.065,18,x,.10,-.6);const uv=plank.geometry.attributes.uv,offset=rand()*3;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)+offset);}
 box(environment,mat(0x5a2618,{map:rugTex,roughness:.95}),3.1,.018,17,0,.13,-.5);box(environment,blackWood,7,.35,3.2,0,.26,-8.1);box(environment,mat(0x7a4a2a,{map:rugTex,roughness:.95}),5.8,.025,2.8,0,.45,-8.1);
 // Tent walls and draped canopy. The near entrance remains open.
 cloth(environment,clothMat,14.5,4.3,0,2.2,-10);
 const gable=new THREE.BufferGeometry();gable.setAttribute('position',new THREE.Float32BufferAttribute([-7.3,4.3,-10,7.3,4.3,-10,0,6.9,-10],3));gable.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,.5,1],2));gable.computeVertexNormals();gable.setIndex([0,1,2]);mesh(gable,clothMat,environment);
 for(const s of [-1,1]){cloth(environment,clothMat,18.5,4.4,s*7.2,2.3,-.6,s*-Math.PI/2);cloth(environment,redCloth,18.5,1.05,s*7.12,.6,-.6,s*-Math.PI/2);}
 for(const s of [-1,1]){const canopy=cloth(environment,clothMat,8.4,19.5,s*3.55,5.15,-.5);canopy.geometry.rotateX(-Math.PI/2);canopy.rotation.z=-s*.40;}
 beam(environment,blackWood,[0,6.5,9],[0,6.5,-10],.17);
 for(const z of [-8,-3,2,7]){
  beam(environment,wood,[-7.25,3.7,z],[0,6.5,z],.11);beam(environment,wood,[7.25,3.7,z],[0,6.5,z],.11);beam(environment,blackWood,[-7,3.75,z],[7,3.75,z],.055);
  for(const s of [-1,1]){cyl(environment,blackWood,.12,.15,4,s*5.8,2,z);cyl(environment,bronze,.165,.165,.12,s*5.8,.2,z);cyl(environment,bronze,.13,.13,.11,s*5.8,3.6,z);beam(environment,wood,[s*5.8,2.7,z],[s*4.9,3.8,z],.07);}
 }
 // Hanging red banners and heavy entrance curtains.
 const flagMat=mat(0xffffff,{map:bannerTexture('楚'),side:THREE.DoubleSide});
 cloth(environment,flagMat,2.2,3.9,0,3,-9.85);beam(environment,bronze,[-1.3,5.02,-9.7],[1.3,5.02,-9.7],.04);
 for(const s of [-1,1]){cloth(environment,redCloth,2.4,4.6,s*6,2.35,8.7);cloth(environment,flagMat,1.05,2.4,s*6.92,2.7,-4,s*-Math.PI/2);}
 // Side escape flap, deliberately a visible opening rather than a texture.
 cloth(environment,black,1.5,2.8,7.08,1.5,5.15,-Math.PI/2);const flap=cloth(environment,clothMat,1.3,3,6.85,1.6,5.85,-1.18);
 // Bamboo privacy screen beside the exit.
 for(let i=0;i<17;i++)cyl(environment,wood,.027,.027,2.1,4.8+i*.09,1.1,6.4,8);beam(environment,blackWood,[4.7,.25,6.4],[6.4,.25,6.4],.05);beam(environment,blackWood,[4.7,2.1,6.4],[6.4,2.1,6.4],.05);
 // Dining tables with lacquered trays, bronze vessels, fruit, bowls and scrolls.
 const tables=[];
 function goblet(x,z,y=.74){cyl(environment,bronze,.07,.08,.04,x,y-.09,z);cyl(environment,bronze,.025,.025,.10,x,y-.03,z);const cup=mesh(new THREE.LatheGeometry([new THREE.Vector2(.025,0),new THREE.Vector2(.09,.06),new THREE.Vector2(.105,.13),new THREE.Vector2(.09,.14),new THREE.Vector2(.075,.07)],24),bronze,environment,x,y,z);}
 function table(x,z,w=2.15,rotation=0){const group=new THREE.Group();environment.add(group);box(group,blackWood,w,.13,1.05,0,.62,0);box(group,bronze,w+.025,.025,1.075,0,.68,0);box(group,wood,w-.1,.018,.94,0,.698,0);for(const a of [-1,1])for(const b of [-1,1])box(group,blackWood,.09,.57,.09,a*(w/2-.17),.31,b*.36);group.position.set(x,0,z);group.rotation.y=rotation;tables.push({x,z,w:rotation?1.1:w,d:rotation?w:1.05});
  cyl(environment,bronze,.23,.2,.035,x,.72,z);for(let i=0;i<7;i++)ball(environment,mat(i%2?0x726f31:0x774c24),x+Math.sin(i*2.4)*.14,.77+(i===6?.08:0),z+Math.cos(i*2.4)*.12,.055);
  goblet(x+.65,z+.15);goblet(x-.65,z-.15);
  cyl(environment,porcelain,.14,.07,.12,x-.48,.78,z+.22);cyl(environment,mat(0x372517,{roughness:.15}),.117,.117,.005,x-.48,.84,z+.22);
  const pot=mesh(new THREE.LatheGeometry([new THREE.Vector2(.10,0),new THREE.Vector2(.19,.08),new THREE.Vector2(.18,.26),new THREE.Vector2(.08,.36),new THREE.Vector2(.09,.43)],24),bronze,environment,x+.4,.72,z-.25);const handle=mesh(new THREE.TorusGeometry(.12,.025,8,20),bronze,environment,x+.57,1,z-.25);handle.rotation.y=Math.PI/2;
 }
 for(const x of [-3.8,3.8])for(const z of [-4.1,-.1,3.8])table(x,z);
 table(0,-7.4,3.8);for(const s of [-1,1]){box(environment,blackWood,.13,1.4,.13,s*.65,1.15,-8.65);box(environment,blackWood,1.4,.65,.12,0,1.5,-8.67);ball(environment,gold,s*.65,1.9,-8.65,.10);}
 // Low stone footing, bronze studs and a few scattered objects keep the set grounded.
 for(const side of [-1,1]){
  for(let j=0;j<12;j++){const rock=mesh(new THREE.DodecahedronGeometry(.13+rand()*.16,0),stone,environment,side*(6.7+rand()*.3),.13,-8+rand()*16);rock.scale.set(1.4,.6,1);rock.rotation.y=rand()*6;}
  for(const z of [-8,-3,2,7]){for(let i=0;i<3;i++){const ring=mesh(new THREE.TorusGeometry(.133,.012,8,24),bronze,environment,side*5.8,.32+i*.075,z);ring.rotation.x=Math.PI/2;}for(let i=0;i<5;i++)ball(environment,bronze,side*5.8,3.3-i*.05,z+.13,.015);}
 }
 // Weapons at the entry and coils of rope.
 for(const s of [-1,1])for(let i=0;i<4;i++){let x=s*(5.5+i*.23);beam(environment,wood,[x,.15,7.9],[x-.13,3.3,7.9],.025);const blade=mesh(new THREE.ConeGeometry(.09,.45,4),mat(0x939a94,{metalness:.8,roughness:.3}),environment,x-.13,3.5,7.9);blade.scale.z=.3;}
 // Exterior visible through the open tent.
 // Successive ridgelines dissolve into mist, built as continuous terrain rather than cones.
 for(let layer=0;layer<4;layer++){
  const ridge=new THREE.PlaneGeometry(100,12,120,20);const p=ridge.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),t=(p.getY(i)+6)/12;const h=7+Math.sin(x*.13+layer)*4+Math.sin(x*.32+layer*2)*2+Math.sin(x*.79)*.55;p.setY(i,-1+t*h);p.setZ(i,Math.sin(x*.11+t)*2);}
  ridge.computeVertexNormals();mesh(ridge,mat([0x36433e,0x3d4b48,0x435152,0x495a5a][layer],{side:THREE.DoubleSide}),environment,0,0,23+layer*9);
 }
 for(const x of [-14,-9,10,16]){const t=mesh(new THREE.ConeGeometry(3.1,3.4,4),mat(0x5b6050),environment,x,1.7,17+rand()*5);t.rotation.y=Math.PI/4;}
 scene.add(new THREE.HemisphereLight(0x5f7f8e,0x140c07,.24));
 // Cold moonlight spills from the entrance; a second cold light behind the dais rims every silhouette.
 const moon=new THREE.DirectionalLight(0x8fb6d0,.32);moon.position.set(-5,10,17);scene.add(moon);
 const rim=new THREE.DirectionalLight(0x9cc4dc,1.6);rim.position.set(2,2.6,-16);scene.add(rim);
 // A narrow warm pool on the aisle and dais, the rest falls off into shadow.
 const key=new THREE.SpotLight(0xffb871,210,26,.62,.95,1.4);key.position.set(-1,5,-3);key.target.position.set(0,0,-5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0005;key.shadow.normalBias=.04;key.shadow.radius=4;key.shadow.blurSamples=16;scene.add(key,key.target);
 // Soft warm fill that travels with the camera, like a film key light on whoever you face.
 const faceLight=new THREE.PointLight(0xffc896,3.2,5.5,2);camera.add(faceLight);faceLight.position.set(-.9,.35,.4);scene.add(camera);
 const fires=[],flames=[],smoke=[];
 const smokeVertex=`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
 // Embers rising from each brazier.
 const embers=[],emberVertex=`attribute float seed;uniform float time,pixel;varying float vA;void main(){float life=fract(time*(.16+seed*.1)+seed*7.13);vec3 p=position;p.y+=life*3.6;p.x+=sin(time*1.7+seed*40.)*.18*life+sin(life*9.+seed*20.)*.06;p.z+=cos(time*1.3+seed*31.)*.18*life;vA=smoothstep(0.,.08,life)*(1.-life)*(.6+.4*sin(time*14.+seed*90.));vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=pixel*(1.3+seed*2.6)*(1.-life*.5)*(6./-mv.z);gl_Position=projectionMatrix*mv;}`;
 const emberFragment=`varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(vec3(1.,.42,.09)*3.2*a*vA,1.);}`;
 const smokeFragment=`varying vec2 vUv;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){vec2 p=vUv;float drift=sin(p.y*5.-time*.4)*.12;float width=.12+p.y*.33;float edge=exp(-pow((p.x-.5-drift)/width,2.)*3.);float cloud=n(vec2(p.x*5.,p.y*6.-time*.17))*.7+n(vec2(p.x*12.,p.y*14.-time*.25))*.3;float a=edge*sin(p.y*3.14159)*cloud*.085;gl_FragColor=vec4(.38,.43,.40,a);}`;

 const flameVertex=`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
 const flameFragment=`uniform float time; varying vec2 vUv; void main(){vec2 p=vUv;float sway=sin(p.y*9.-time*6.)*.10*p.y;float w=(1.-p.y)*.35+.02;float f=smoothstep(w,0.,abs(p.x-.5+sway));float a=f*sin(p.y*3.14159);vec3 c=mix(vec3(1.,.12,.01),vec3(1.,.8,.38),f*f*(1.-p.y));gl_FragColor=vec4(c*3.4,a*.9);}`;
 for(const [x,z]of [[-5.6,-6.5],[5.6,-6.5],[-5.6,5.5],[5.6,1.6]]){
  const height=1.55;cyl(environment,bronze,.07,.16,height,x,height/2,z);cyl(environment,bronze,.3,.13,.22,x,height,z);for(let i=0;i<5;i++){let a=i*Math.PI*2/5;beam(environment,blackWood,[x+Math.cos(a)*.16,height+.06,z+Math.sin(a)*.16],[x-Math.cos(a)*.12,height+.2,z-Math.sin(a)*.12],.04);}
  for(let i=0;i<3;i++){const flame=mesh(new THREE.PlaneGeometry(.44,.80),new THREE.ShaderMaterial({vertexShader:flameVertex,fragmentShader:flameFragment,uniforms:{time:{value:i}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}),scene,x,height+.5,z);flame.rotation.y=i*Math.PI/3;flame.castShadow=false;flames.push(flame);}
  const plume=mesh(new THREE.PlaneGeometry(1.6,2.4),new THREE.ShaderMaterial({vertexShader:smokeVertex,fragmentShader:smokeFragment,uniforms:{time:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide}),scene,x,3,z);plume.castShadow=false;smoke.push(plume);
  const light=new THREE.PointLight(0xff8a3c,42,11,1.7);light.position.set(x,height+.55,z);scene.add(light);fires.push(light);
  {const count=36,pos=new Float32Array(count*3),seeds=new Float32Array(count);for(let i=0;i<count;i++){pos[i*3]=x+(rand()-.5)*.3;pos[i*3+1]=height+.25;pos[i*3+2]=z+(rand()-.5)*.3;seeds[i]=rand();}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('seed',new THREE.BufferAttribute(seeds,1));const pts=new THREE.Points(g,new THREE.ShaderMaterial({vertexShader:emberVertex,fragmentShader:emberFragment,uniforms:{time:{value:0},pixel:{value:Math.min(devicePixelRatio,1.6)}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));pts.frustumCulled=false;scene.add(pts);embers.push(pts);}
 }

 // Volumetric light cones: open cylinders whose alpha fades at grazing angles so they read as god rays.
 const shafts=[],volumeVertex=`varying vec3 vN,vV;varying vec2 vUv;varying vec3 vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`;
 const volumeFragment=`uniform vec3 color;uniform float strength,time;varying vec3 vN,vV,vW;varying vec2 vUv;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){float facing=pow(abs(dot(normalize(vN),normalize(vV))),2.2);float along=smoothstep(0.,.25,vUv.y)*smoothstep(1.,.55,vUv.y);float motes=.65+.35*n(vec2(vUv.x*14.+time*.05,vUv.y*6.-time*.12))+.25*n(vW.xz*3.+time*.1);float ground=smoothstep(.05,1.6,vW.y);gl_FragColor=vec4(color*strength*facing*along*motes*ground,1.);}`;
 function godRay(x,y,z,radiusTop,radiusBottom,length,tiltX,tiltZ,color,strength){const g=new THREE.CylinderGeometry(radiusTop,radiusBottom,length,32,1,true);const m=new THREE.Mesh(g,new THREE.ShaderMaterial({vertexShader:volumeVertex,fragmentShader:volumeFragment,uniforms:{color:{value:new THREE.Color(color)},strength:{value:strength},time:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));m.position.set(x,y,z);m.rotation.set(tiltX,0,tiltZ);scene.add(m);shafts.push(m);return m;}
 // Moonlight leaking through the ridge seam and the open entrance; warm haze over the dais.
 godRay(-1.4,3.3,4.6,.35,1.5,6.8,-.38,-.45,0x6f9fc0,.085);
 godRay(1.6,3.4,.4,.25,1.15,6.6,-.3,.38,0x6f9fc0,.06);
 godRay(-.3,3.6,-3.4,.2,1.0,6.2,-.18,-.2,0x6f9fc0,.05);
 godRay(0,3.6,-7.4,.5,2.4,6.4,0,0,0xffa04a,.055);
 // Low ground mist drifting through the hall.
 const mists=[],mistFragment=`varying vec2 vUv;uniform float time,opacity;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){vec2 p=vUv*vec2(6.,8.);float c=n(p+vec2(time*.05,time*.02))*.6+n(p*2.3-vec2(time*.07,0.))*.4;float edge=smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x)*smoothstep(0.,.15,vUv.y)*smoothstep(1.,.85,vUv.y);gl_FragColor=vec4(vec3(.36,.40,.42),c*c*edge*opacity);}`;
 for(const [y,o]of [[.3,.11],[.65,.07],[1.1,.035]]){const m=mesh(new THREE.PlaneGeometry(15,20),new THREE.ShaderMaterial({vertexShader:smokeVertex,fragmentShader:mistFragment,uniforms:{time:{value:y*30},opacity:{value:o}},transparent:true,depthWrite:false}),scene,0,y,-.6);m.rotation.x=-Math.PI/2;m.castShadow=m.receiveShadow=false;mists.push(m);}
 bake(environment);

 const actors={};
 function actor(id,opts,x,z,ry=0){const a=makeActor(opts);a.userData.onStep=()=>api.onStep?.(camera.position.distanceTo(a.position));a.position.set(x,.13,z);a.rotation.y=ry;scene.add(a);actors[id]=a;return a;}
 actor('xiang',{name:'项羽',robeColor:0x1f1a14,seated:true,armor:true},0,-8.2);
 actor('fan',{name:'范增',robeColor:0x4a3b26,seated:true,old:true},3.8,-4.9,-.45);
 actor('bo',{name:'项伯',robeColor:0x2c3631,seated:true},-3.8,-4.9,.45);
 actor('zhang',{name:'张良',robeColor:0x2a3a37,beard:false},-4.3,4.7,.6);
 actor('guest',{name:'楚将',robeColor:0x26241f,seated:true,armor:true},3.8,-.9,-.45);
 actor('guest2',{name:'楚将',robeColor:0x3e2c1e,seated:true},-3.8,-.9,.45);
 actor('dancer',{name:'项庄',robeColor:0x4a1810,armor:true,beard:false},.6,-1.6);actors.dancer.visible=false;
 actor('guard',{name:'樊哙',robeColor:0x22261f,armor:true},1.2,3.5,-.45);
 actor('liu',{name:'刘邦',robeColor:0x3b1f17},0,7.3,Math.PI);actors.liu.visible=false;
 const soldiers=[0,1,2].map(i=>{const a=actor('soldier'+i,{name:'楚兵',robeColor:[0x2b2119,0x2a2a22,0x30231a][i],armor:true,beard:i!==1},0,14);a.visible=false;return a;});
 actors.guard.userData.arms[0].base.x=-.25;actors.guard.userData.arms[0].foreBase.x=-.8;
 const scabbard=new THREE.Group();actors.guard.userData.pelvis.add(scabbard);scabbard.position.set(-.25,.85,.06);scabbard.rotation.set(-.12,0,-.3);box(scabbard,blackWood,.07,.72,.045,0,-.26,0);box(scabbard,bronze,.2,.03,.06,0,.14,0);cyl(scabbard,blackWood,.025,.025,.16,0,.24,0);
 // Weapons carry base/tip markers for slash trails and a per-weapon emissive used as an attack tell.
 const bladeMat=()=>mat(0xb7bdb3,{metalness:.95,roughness:.24,emissive:0xff2a10,emissiveIntensity:0});
 function sword(a){const g=new THREE.Group();a.userData.arms[1].fore.add(g);g.position.set(0,-.37,0);const m=bladeMat();box(g,bronze,.25,.04,.06);box(g,m,.065,1.05,.022,0,-.55,0);const point=mesh(new THREE.ConeGeometry(.045,.14,4),m,g,0,-1.14,0);point.rotation.z=Math.PI;point.scale.z=.3;const base=new THREE.Object3D(),tip=new THREE.Object3D();base.position.y=-.22;tip.position.y=-1.2;g.add(base,tip);a.userData.weapon={group:g,material:m,base,tip};return g;}
 function halberd(a){const g=new THREE.Group();a.userData.arms[1].fore.add(g);g.position.set(0,-.36,0);const m=bladeMat();cyl(g,blackWood,.022,.022,2.5,0,-.55,0,8);const head=mesh(new THREE.ConeGeometry(.05,.34,4),m,g,0,-1.97,0);head.rotation.z=Math.PI;head.scale.z=.35;box(g,m,.28,.05,.014,.12,-1.72,0);cyl(g,bronze,.03,.03,.08,0,-1.78,0,8);const base=new THREE.Object3D(),tip=new THREE.Object3D();base.position.y=-1.1;tip.position.y=-2.12;g.add(base,tip);a.userData.weapon={group:g,material:m,base,tip};return g;}
 sword(actors.dancer);sword(actors.guard).visible=false;soldiers.forEach(halberd);
 {const shield=new THREE.Group();actors.guard.userData.arms[0].fore.add(shield);shield.position.set(-.07,-.2,.02);box(shield,mat(0x3a2418,{roughness:.8}),.035,.64,.44);box(shield,bronze,.045,.66,.03,0,0,.22);box(shield,bronze,.045,.66,.03,0,0,-.22);const boss=ball(shield,bronze,-.03,0,0,.07,.07,.07);boss.scale.x=.4;actors.guard.userData.shield=shield;shield.visible=false;}
 const jade=mesh(new THREE.TorusGeometry(.075,.018,10,24),mat(0xb8b58a,{roughness:.25}),actors.fan.userData.arms[1].fore,0,-.36,.015);
 const hotspots=[
  {id:'xiang',label:'项羽',position:V(0,2.3,-7.8),walk:V(0,1.7,-5.9),look:V(0,1.35,-8.2)},
  {id:'zhang',label:'张良',actor:'zhang',position:V(),look:V()},
  {id:'liu',label:'刘邦',actor:'liu',position:V(),look:V()},
  {id:'guard',label:'樊哙',actor:'guard',position:V(),look:V()},
  {id:'fan',label:'范增 · 观察',position:V(3.8,2.1,-4.9),walk:V(2.2,1.7,-3),look:V(3.8,1.3,-4.9),clue:'jade'},
  {id:'bo',label:'项伯 · 交谈',position:V(-3.8,2.1,-4.9),walk:V(-2.2,1.7,-3),look:V(-3.8,1.35,-4.9),clue:'ally'},
  {id:'cup',label:'酒案 · 察看',position:V(-3.8,1.2,3.8),walk:V(-2.4,1.7,3.7),look:V(-3.8,.85,3.8),clue:'signal'},
  {id:'exit',label:'侧门',position:V(6.8,2,5.2),walk:V(5.7,1.7,4.8),look:V(7,1.7,5.3),clue:'route'},
  {id:'dancer',label:'项庄 · 应对剑舞',actor:'dancer',position:V(),look:V()}
 ];
 function syncHotspots(){for(const h of hotspots){if(!h.actor)continue;const a=actors[h.actor];h.position.set(a.position.x,2.45,a.position.z);h.look.set(a.position.x,1.55,a.position.z);}}
 const particleCount=130,positions=new Float32Array(particleCount*3);for(let i=0;i<particleCount;i++){positions[i*3]=(rand()-.5)*14;positions[i*3+1]=rand()*5;positions[i*3+2]=(rand()-.5)*18;}const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(positions,3));const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xc9d2d0,size:.02,transparent:true,opacity:.28,depthWrite:false}));scene.add(dust);
 let holdLook=null,desat=0,running=false,chapter=0,travel=null,coverTime=0,motion=true,action=null,paused=false,speaker=null;let dragging=false,lastPointer={x:0,y:0};const keys=new Set();
 // Third-person control: one of three heroes, an orbit camera, plus talk and combat framings.
 const HEROES=['liu','zhang','guard'];
 let hero='liu',camYaw=0,camPitch=.2,camMode='follow',talkId=null,walk=null,hold=false,shake=0,faceTo=null;const camLook=V(0,1.5,0);
 const combat=createCombat({scene,collision,obstacles:()=>[actors.liu,actors.zhang].filter(a=>!a.userData.driven),events:(type,f,m)=>{shake=Math.max(shake,{hurt:.22,hit:.07,break:.16,down:.14,perfect:.05}[type]||0);cinema.pulse({hurt:.55,hit:.3,break:.8,down:.6,perfect:.45}[type]||0);api.onCombatEvent?.(type,f?.team);}});
 function routeTo(from,to){
  const cells=[],step=.4;for(let z=-6;z<=8;z+=step)for(let x=-6.4;x<=6.4;x+=step)if(!collision(x,z))cells.push(V(x,1.7,z));
  const key=p=>`${Math.round(p.x/step)},${Math.round(p.z/step)}`,grid=new Map(cells.map(p=>[key(p),p]));
  const nearest=p=>cells.reduce((a,b)=>a.distanceToSquared(p)<b.distanceToSquared(p)?a:b);
  const first=nearest(from),last=nearest(to),queue=[first],parents=new Map([[key(first),null]]);
  for(let i=0;i<queue.length;i++){const p=queue[i];if(key(p)===key(last))break;for(const [dx,dz]of [[step,0],[-step,0],[0,step],[0,-step]]){const q=grid.get(key(V(p.x+dx,1.7,p.z+dz)));if(q&&!parents.has(key(q))){parents.set(key(q),p);queue.push(q);}}}
  if(!parents.has(key(last)))return [from.clone(),to.clone()];
  const raw=[to.clone()];for(let p=last;p;p=parents.get(key(p)))raw.push(p);raw.push(from.clone());raw.reverse();
  const clear=(a,b)=>{const n=Math.ceil(a.distanceTo(b)/.12);for(let i=1;i<n;i++){const p=a.clone().lerp(b,i/n);if(collision(p.x,p.z))return false;}return true;};
  const path=[raw[0]];let current=0;while(current<raw.length-1){let next=current+1;for(let i=current+2;i<raw.length;i++){if(clear(raw[current],raw[i]))next=i;}path.push(raw[next]);current=next;}return path;
 }
 function setView(pos,look,duration=1.4,callback,walk=false){const target=camera.clone();target.position.copy(pos);target.lookAt(look);const path=walk?routeTo(camera.position,pos):[camera.position.clone(),pos.clone()];const lengths=path.slice(1).map((p,i)=>p.distanceTo(path[i]));travel={from:camera.position.clone(),to:pos.clone(),path,lengths,total:lengths.reduce((a,b)=>a+b,0),q0:camera.quaternion.clone(),q1:target.quaternion.clone(),t:0,duration:motion?duration:.1,callback};}
 function collision(x,z){if(x< -6.7||x>6.7||z< -6.1||z>8.2)return true;return tables.some(t=>Math.abs(x-t.x)<t.w/2+.22&&Math.abs(z-t.z)<t.d/2+.22);}
 function setView(pos,look,duration=1.4,callback){holdLook=look.clone();const target=camera.clone();target.position.copy(pos);target.lookAt(look);const path=[camera.position.clone(),pos.clone()];const lengths=[path[0].distanceTo(path[1])];travel={path,lengths,total:lengths[0],q0:camera.quaternion.clone(),q1:target.quaternion.clone(),t:0,duration:motion?duration:.1,callback};}
 const bodyBlocked=(self,x,z)=>[actors.liu,actors.zhang,actors.guard,actors.dancer,...soldiers].some(o=>o!==self&&o.visible&&Math.hypot(o.position.x-x,o.position.z-z)<.62);
 function inputVector(){const x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),z=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);if(!x&&!z)return null;const f=V(-Math.sin(camYaw),0,-Math.cos(camYaw)),r=V(Math.cos(camYaw),0,-Math.sin(camYaw));return r.multiplyScalar(x).addScaledVector(f,z).normalize();}
 function heroUpdate(dt){
  const a=actors[hero],d=a.userData,p=a.position;let dir=null,speed=0;
  if(walk){walk.time+=dt;const next=walk.path[walk.i];const to=V(next.x-p.x,0,next.z-p.z);if(to.length()<.12||walk.time>9){walk.i++;if(walk.i>=walk.path.length||walk.time>9){const cb=walk.callback;faceTo=walk.look;walk=null;cb?.();}}else{dir=to.normalize();speed=2.7;}}
  else{dir=inputVector();if(dir){speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?4.4:2.5;faceTo=null;}}
  if(dir){const nx=p.x+dir.x*speed*dt,nz=p.z+dir.z*speed*dt;if(!collision(nx,p.z)&&!bodyBlocked(a,nx,p.z))p.x=nx;if(!collision(p.x,nz)&&!bodyBlocked(a,p.x,nz))p.z=nz;a.rotation.y+=Math.atan2(Math.sin(Math.atan2(dir.x,dir.z)-a.rotation.y),Math.cos(Math.atan2(dir.x,dir.z)-a.rotation.y))*(1-Math.exp(-10*dt));}
  else if(faceTo){const goal=Math.atan2(faceTo.x-p.x,faceTo.z-p.z);a.rotation.y+=Math.atan2(Math.sin(goal-a.rotation.y),Math.cos(goal-a.rotation.y))*(1-Math.exp(-8*dt));}
  // Legs, arm swing and lean are produced by the gait pass from the actual displacement.
 }
 // Companions who walk over on their own, e.g. 张良 joining 刘邦 at the side door.
 const escorts=new Map();
 function escortUpdate(dt){
  for(const [id,w] of escorts){
   const a=actors[id],d=a.userData,p=a.position;w.time+=dt;let dir=null;
   if(w.i<w.path.length){const next=w.path[w.i],to=V(next.x-p.x,0,next.z-p.z);if(to.length()<.12)w.i++;else dir=to.normalize();}
   if(w.time>10&&w.i<w.path.length){const end=w.path[w.path.length-1];p.set(end.x,.13,end.z);w.i=w.path.length;dir=null;}
   if(dir){const s=3.1,nx=p.x+dir.x*s*dt,nz=p.z+dir.z*s*dt;if(!collision(nx,p.z)&&!bodyBlocked(a,nx,p.z))p.x=nx;if(!collision(p.x,nz)&&!bodyBlocked(a,p.x,nz))p.z=nz;
    a.rotation.y+=Math.atan2(Math.sin(Math.atan2(dir.x,dir.z)-a.rotation.y),Math.cos(Math.atan2(dir.x,dir.z)-a.rotation.y))*(1-Math.exp(-10*dt));
}
   else{const f=actors[w.face].position,goal=Math.atan2(f.x-p.x,f.z-p.z);a.rotation.y+=Math.atan2(Math.sin(goal-a.rotation.y),Math.cos(goal-a.rotation.y))*(1-Math.exp(-8*dt));
    if(w.resolve){const r=w.resolve;w.resolve=null;r();}if((w.settle+=dt)>1.2)escorts.delete(id);}
  }
 }
 function clampCamera(v){v.x=THREE.MathUtils.clamp(v.x,-6.6,6.6);v.z=THREE.MathUtils.clamp(v.z,-9.3,9.6);v.y=THREE.MathUtils.clamp(v.y,.45,3.5);return v;}
 function cameraUpdate(dt){
  const portrait=innerWidth<760&&innerHeight>innerWidth;let desired,look;
  if(camMode==='combat'&&combat.hero){
   const h=combat.hero.actor.position,t=combat.target?.actor.position;
   if(t){const toward=V(t.x-h.x,0,t.z-h.z).normalize(),side=V(-toward.z,0,toward.x);desired=V(h.x,0,h.z).addScaledVector(toward,portrait?-4.6:-3.6).addScaledVector(side,portrait?.6:1.15).setY(2.3);look=V(h.x,1.1,h.z).lerp(V(t.x,1.25,t.z),.5);}
   else{desired=V(h.x+Math.sin(camYaw)*3.4,2,h.z+Math.cos(camYaw)*3.4);look=V(h.x,1.2,h.z);}
  }else if(camMode==='talk'&&talkId){
   const spot=hotspots.find(h=>h.id===talkId),sp=spot.look,a=actors[hero].position,hp=V(a.x,1.58,a.z),away=hp.clone().sub(sp).setY(0).normalize(),side=V(-away.z,0,away.x);
   // Over-the-shoulder for people; a wider, higher view for objects so the hero does not fill the frame.
   desired=spot.actor||spot.id==='xiang'||spot.id==='bo'||spot.id==='fan'?hp.clone().addScaledVector(away,1.2).addScaledVector(side,.8).add(V(0,.16,0)):hp.clone().addScaledVector(away,1.5).addScaledVector(side,1.25).add(V(0,.55,0));look=sp.clone().lerp(hp,.12);if(portrait)look.y-=.45;
  }else{
   // Full-figure over-the-shoulder framing: the hero sits left of centre, feet in frame.
   const a=actors[hero].position,dist=portrait?4.8:4.1,right=V(Math.cos(camYaw),0,-Math.sin(camYaw)),head=V(a.x,1.3,a.z);
   desired=head.clone().add(V(Math.sin(camYaw)*Math.cos(camPitch)*dist,Math.sin(camPitch)*dist+.25,Math.cos(camYaw)*Math.cos(camPitch)*dist)).addScaledVector(right,portrait?.2:.75);look=head.clone().addScaledVector(right,portrait?.2:.75).add(V(0,.05,0));
  }
  clampCamera(desired);camera.position.lerp(desired,1-Math.exp(-(camMode==='combat'?7:6)*dt));camLook.lerp(look,1-Math.exp(-9*dt));camera.lookAt(camLook);
  if(camMode!=='follow'){const a=camMode==='combat'&&combat.hero?combat.hero.actor.position:actors[hero].position;camYaw=Math.atan2(camera.position.x-a.x,camera.position.z-a.z);}
  if(shake>0&&motion){camera.position.add(V((Math.random()-.5)*shake,(Math.random()-.5)*shake,(Math.random()-.5)*shake*.5));shake=Math.max(0,shake-dt*1.4);}
 }
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('pointerdown',e=>{if(!running||paused||hold)return;if(combat.active){combat.press(e.button===2?'heavy':'light');return;}dragging=true;lastPointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!dragging)return;const dx=e.clientX-lastPointer.x,dy=e.clientY-lastPointer.y;camYaw-=dx*.005;camPitch=THREE.MathUtils.clamp(camPitch+dy*.004,-.12,.75);lastPointer={x:e.clientX,y:e.clientY};});
 canvas.addEventListener('pointerup',()=>{dragging=false;});canvas.addEventListener('pointercancel',()=>{dragging=false;});
 // Anyone standing between the camera and the player dithers out instead of filling the frame.
 function setFade(a,f){const d=a.userData;if(Math.abs((d.fade??1)-f)<.004)return;
  if(!d.ownMaterials){d.ownMaterials=true;a.traverse(o=>{if(o.isMesh&&o.material&&!o.material.transparent)o.material=o.material.clone();});}
  const hashed=f<.985;a.traverse(o=>{if(!o.isMesh||!o.material)return;if(o.material.transparent){if(d.eyes.includes(o))o.visible=f>.6;return;}if(o.material.alphaHash!==hashed){o.material.alphaHash=hashed;o.material.needsUpdate=true;}o.material.opacity=hashed?f:1;});d.fade=f;}
 function occlusionUpdate(dt){
  const focus=camMode==='combat'&&combat.hero?combat.hero.actor:actors[hero],fp=focus.position,cam=camera.position,vx=fp.x-cam.x,vz=fp.z-cam.z,len=Math.hypot(vx,vz)||1;
  for(const a of Object.values(actors)){if(!a.visible)continue;const p=a.position;let goal=1;
   if(running&&a!==focus){const t=((p.x-cam.x)*vx+(p.z-cam.z)*vz)/len,perp=Math.abs((p.x-cam.x)*vz-(p.z-cam.z)*vx)/len;if(t>0&&t<len-.35&&perp<.55)goal=.22;}
   const near=Math.hypot(p.x-cam.x,p.z-cam.z);if(near<1.15)goal=Math.min(goal,THREE.MathUtils.clamp((near-.35)/.8,.06,1));
   const cur=a.userData.fade??1;setFade(a,cur+(goal-cur)*(1-Math.exp(-10*dt)));}
 }
 function focusUpdate(dt){
  if(camMode==='talk'&&talkId&&running&&!hold){const spot=hotspots.find(h=>h.id===talkId);cinema.focus(camera.position.distanceTo(spot.look),spot.actor||['xiang','bo','fan'].includes(spot.id)?.006:.004);}
  else if((hold||!running)&&holdLook&&running)cinema.focus(camera.position.distanceTo(holdLook),.0032);
  else cinema.focus(null);
  desat+=((combat.active&&combat.slowmo?.7:0)-desat)*(1-Math.exp(-8*dt));cinema.desaturate(desat);
 }
 const clock=new THREE.Timer();let time=0;
 function frame(){clock.update();if(document.hidden)return;const dt=Math.min(clock.getDelta(),.1);if(!paused)time+=dt;
  if(!paused){for(const plume of smoke){plume.material.uniforms.time.value=time;plume.rotation.y=Math.atan2(camera.position.x-plume.position.x,camera.position.z-plume.position.z);}for(let i=0;i<flames.length;i++){flames[i].material.uniforms.time.value=time+i;flames[i].scale.x=.93+Math.sin(time*7+i)*.09;}fires.forEach((l,i)=>l.intensity=42+Math.sin(time*4.3+i*1.7)*4+Math.sin(time*11.1+i)*2.2+Math.sin(time*23+i*3)*1.1);for(const e of embers)e.material.uniforms.time.value=time;for(const m of mists)m.material.uniforms.time.value=time;for(const s of shafts)s.material.uniforms.time.value=time;
   for(const [id,a]of Object.entries(actors)){if(!a.visible||a.userData.driven)continue;const d=a.userData;const blinkPhase=(time+d.phase)%5.7;const blink=blinkPhase<.14?Math.max(.06,Math.abs(blinkPhase-.07)/.07):1;for(const eye of d.eyes)eye.scale.y=blink*.68;a.position.y=.13+Math.sin(time*1.5+d.phase)*.006;const localCamera=a.worldToLocal(camera.position.clone());const glance=speaker===id?THREE.MathUtils.clamp(Math.atan2(localCamera.x,localCamera.z),-.55,.55):Math.sin(time*.25+d.phase)*.035;d.headPivot.rotation.y=THREE.MathUtils.lerp(d.headPivot.rotation.y,glance,.04);d.headPivot.rotation.x=Math.sin(time*.8+d.phase)*.012;d.body.rotation.z=Math.sin(time*.65+d.phase)*.008;d.sash.rotation.x=Math.sin(time*.8+d.phase)*.018;d.arms.forEach(({arm,fore,base,foreBase},i)=>{arm.rotation.x=base.x+Math.sin(time*.85+d.phase+i)*.017;arm.rotation.z=base.z+Math.sin(time*.55+d.phase)*.008;fore.rotation.x=foreBase.x+Math.sin(time*.85+d.phase+i-.5)*.022;});if(id==='fan'&&chapter>=1){d.arms[1].arm.rotation.x=-.7-Math.sin(time*.8)*.35;d.arms[1].fore.rotation.x=-.7;}}
   if(chapter===2&&!actors.dancer.userData.driven){const d=actors.dancer;d.position.x=.5+Math.sin(time*.8)*.75;d.position.z=-1.5+Math.sin(time*.4)*.5;d.rotation.y=Math.sin(time*.55)*.75;d.rotation.z=Math.sin(time*.65)*.035;d.userData.arms[1].arm.rotation.z=-1.1+Math.sin(time*1.1)*1.1;d.userData.arms[1].arm.rotation.x=-.8+Math.cos(time*.95)*.4;d.userData.arms[0].arm.rotation.z=.6+Math.sin(time*1.1)*.35;}
   if(action){action.t+=dt;if(action.type==='guard'){actors.guard.visible=true;actors.guard.position.z=THREE.MathUtils.lerp(8,1.4,Math.min(action.t/2,1));}if(action.type==='block'){actors.bo.position.x=THREE.MathUtils.lerp(-3.8,-.7,Math.min(action.t/2,1));actors.bo.position.z=THREE.MathUtils.lerp(-4.9,-.7,Math.min(action.t/2,1));}}
   for(let i=0;i<particleCount;i++){positions[i*3+1]+=.018*dt;if(positions[i*3+1]>5)positions[i*3+1]=.1;}dustGeo.attributes.position.needsUpdate=true;
   syncHotspots();
   if(combat.active){const dir=inputVector()||V();combat.setInput(dir.x,dir.z,keys.has('ShiftLeft')||keys.has('ShiftRight'));}
   combat.update(dt);
   if(running&&!combat.active&&!hold&&!travel){heroUpdate(dt);escortUpdate(dt);}
   // One gait pass per frame: legs follow wherever each actor actually went.
   for(const a of Object.values(actors)){if(!a.visible)continue;const d=a.userData,input=d.gaitInput;d.gaitInput=null;d.gait(input?.dt??dt,input||undefined);}
   if(travel){travel.t+=dt;const p=Math.min(1,travel.t/travel.duration),q=p*p*(3-2*p);let distance=q*travel.total;for(let i=0;i<travel.lengths.length;i++){const length=travel.lengths[i];if(distance<=length||i===travel.lengths.length-1){camera.position.lerpVectors(travel.path[i],travel.path[i+1],length?Math.min(distance/length,1):1);break;}distance-=length;}camera.quaternion.slerpQuaternions(travel.q0,travel.q1,q);if(p>=1){const cb=travel.callback;travel=null;cb?.();}}
   else if(running&&!hold)cameraUpdate(dt);
   else if(!running){if(motion)coverTime+=dt;camera.position.set(-1.3+Math.sin(coverTime*.07)*.4,1.95,7.6);camera.lookAt(1,1.55,-4.2);}
  }
  if(!paused){occlusionUpdate(dt);focusUpdate(dt);}
  cinema.render(time,dt);api.onFrame?.(dt);
 }
 function placeCast(){actors.liu.visible=true;actors.liu.position.set(0,.13,7.3);actors.liu.rotation.set(0,Math.PI,0);actors.zhang.position.set(-4.3,.13,4.7);actors.zhang.rotation.set(0,.6,0);actors.guard.visible=true;actors.guard.position.set(3.4,.13,7.9);actors.guard.rotation.set(0,Math.PI,0);actors.bo.position.set(-3.8,.13,-4.9);soldiers.forEach(s=>{s.visible=false;s.rotation.set(0,0,0);});actors.guard.userData.weapon.group.visible=false;actors.guard.userData.shield.visible=false;}
 function releaseCamera(){hold=false;camLook.copy(camera.position).add(camera.getWorldDirection(V()).multiplyScalar(3));}
 const api={scene,camera,renderer,hotspots,keys,onFrame:null,onCombatEvent:null,onStep:null,
  start(){running=true;action=null;combat.stop();walk=null;escorts.clear();hero='liu';camMode='follow';talkId=null;placeCast();camYaw=0;camPitch=.2;releaseCamera();},
  home(){running=false;travel=null;action=null;walk=null;escorts.clear();hold=false;combat.stop();placeCast();actors.liu.visible=false;actors.dancer.visible=false;actors.guard.position.set(1.2,.13,3.5);actors.guard.rotation.set(0,-.45,0);},
  setChapter(n){chapter=n;if(!actors.dancer.userData.driven){actors.dancer.visible=n===2;actors.dancer.rotation.set(0,0,0);actors.dancer.position.set(.6,.13,-1.6);}},
  get hero(){return hero;},
  switchHero(id){if(combat.active||walk||hold)return null;hero=id||HEROES[(HEROES.indexOf(hero)+1)%HEROES.length];faceTo=null;const a=actors[hero].position;camYaw=Math.atan2(camera.position.x-a.x,camera.position.z-a.z);return hero;},
  approach(id,callback){const h=hotspots.find(h=>h.id===id);if(!h)return;speaker=id;syncHotspots();const a=actors[hero];let dest=h.walk;
   if(h.actor){const o=actors[h.actor].position,away=V(a.position.x-o.x,0,a.position.z-o.z);if(away.lengthSq()<.01)away.set(0,0,1);dest=o.clone().addScaledVector(away.normalize(),1.3);}
   walk={path:routeTo(V(a.position.x,1.7,a.position.z),V(dest.x,1.7,dest.z)).slice(1),i:0,time:0,look:h.look,callback:()=>{faceTo=h.look;callback?.();}};if(!motion){const end=walk.path[walk.path.length-1];a.position.set(end.x,.13,end.z);walk.i=walk.path.length-1;}},
  converse(id){talkId=id;camMode=id?'talk':'follow';if(id){speaker=id;faceTo=hotspots.find(h=>h.id===id).look;}},
  // Send a companion to stand at (x,z) facing another actor; resolves on arrival.
  summon(id,x,z,face){const a=actors[id];return new Promise(resolve=>{const from=V(a.position.x,1.7,a.position.z);if(Math.hypot(a.position.x-x,a.position.z-z)<.4||!motion){a.position.set(x,.13,z);escorts.set(id,{path:[],i:0,time:0,stride:0,settle:0,face,resolve});return;}escorts.set(id,{path:routeTo(from,V(x,1.7,z)).slice(1),i:0,time:0,stride:0,settle:0,face,resolve});});},
  pause(v){paused=v;keys.clear();dragging=false;},
  setMotion(v){motion=v;},
  quality(v){const low=v==='low';renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:1.6));renderer.shadowMap.enabled=!low;cinema.quality(low);cinema.resize();scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});},
  act(n,index){hold=true;walk=null;action={type:n===2?(index===0||index===2?'guard':index===1?'block':'none'):'none',t:0};if(n===2)setView(V(-.8,1.8,3.3),V(0,1.4,-1),1.5);else if(n===3)setView(V(5.5,1.7,5),V(7,1.7,5.3),2);else setView(V(.8,1.8,-3.6),V(0,1.2,-8),1.4);},
  release(){releaseCamera();camMode='follow';action=null;},
  // Begin a real-time fight as 樊哙. Resolves true on victory.
  fight(spec){travel=null;walk=null;escorts.clear();action=null;hold=false;releaseCamera();camMode='combat';hero='guard';
   const g=actors.guard;g.visible=true;g.position.set(spec.hero[0],.13,spec.hero[1]);g.userData.weapon.group.visible=true;g.userData.shield.visible=true;
   actors.liu.position.set(-1.9,.13,5.8);actors.liu.rotation.set(0,Math.PI*.85,0);
   let si=0;const foes=spec.foes.map((kind,i)=>{const a=kind==='zhuang'?actors.dancer:soldiers[si++];a.visible=true;a.position.set(spec.at[i][0],.13,spec.at[i][1]);return {actor:a,kind,name:kind==='zhuang'?'项庄':'楚营甲士'};});
   return combat.start({heroActor:g,heroName:'樊哙',foes});},
  endFight(){combat.stop();soldiers.forEach(s=>{s.visible=false;s.rotation.set(0,0,0);});actors.guard.rotation.set(0,actors.guard.rotation.y,0);hero='liu';camMode='follow';const a=actors.liu.position;camYaw=Math.atan2(camera.position.x-a.x,camera.position.z-a.z);setTimeout(()=>{if(!combat.active)actors.guard.userData.weapon.group.visible=actors.guard.userData.shield.visible=false;},0);},
  combatKey(action){combat.press(action);},
  combatState(){return combat.active?combat.snapshot():null;},
  end(id){running=true;hold=true;chapter=4;combat.stop();actors.dancer.visible=false;if(id==='trapped')setView(V(0,1.7,1.5),V(0,1.4,-8),3);else setView(V(2,1.8,14),V(-8,2,27),3);},
  project(h){const p=h.position.clone().project(camera);const direction=h.position.clone().sub(camera.position);const a=actors[hero].position;return {x:(p.x*.5+.5)*innerWidth,y:(-.5*p.y+.5)*innerHeight,visible:p.z<1&&p.z>0&&Math.abs(p.x)<.94&&Math.abs(p.y)<.8,distance:direction.length(),reach:Math.hypot(h.position.x-a.x,h.position.z-a.z)};},
  isMoving(){return !!walk||!!travel;},
  dispose(){renderer.setAnimationLoop(null);renderer.dispose();cinema.dispose();reflected.dispose();}
 };
 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);cinema.resize();});
 renderer.setAnimationLoop(frame);return api;
}