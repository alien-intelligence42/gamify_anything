import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCinematicRenderer } from './cinematic.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { surface } from './surfaces.js';
import { makeActor } from './actors.js';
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
function bannerTexture(text){const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#4c2920';ctx.fillRect(0,0,256,512);ctx.strokeStyle='#b6965955';ctx.lineWidth=2;ctx.strokeRect(12,12,232,488);ctx.fillStyle='#bd9e6d';ctx.font='160px "STKaiti", "KaiTi", "Songti SC", serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,128,233);ctx.fillStyle='#a34332';ctx.fillRect(162,360,30,42);ctx.strokeStyle='#bd9e6d';ctx.lineWidth=2;ctx.strokeRect(167,365,20,32);for(let i=0;i<8000;i++){ctx.fillStyle=rand()>.5?'#0002':'#dca1';ctx.fillRect(rand()*256,rand()*512,1,2);}const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;}
function cloth(parent,material,width,height,x,y,z,ry=0){const g=new THREE.PlaneGeometry(width,height,72,20);const p=g.attributes.position;for(let i=0;i<p.count;i++){const px=p.getX(i),py=p.getY(i);p.setZ(i,Math.sin(px*5)*.025+Math.sin(px*1.5)*.06+Math.cos(py*.9)*.015);}g.computeVertexNormals();const m=mesh(g,material,parent,x,y,z);m.rotation.y=ry;return m;}
function bake(root){root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),batches=new Map(),old=[];root.traverse(m=>{if(!m.isMesh||Array.isArray(m.material))return;const geo=m.geometry.clone().applyMatrix4(inverse.clone().multiply(m.matrixWorld));if(!batches.has(m.material))batches.set(m.material,[]);batches.get(m.material).push(geo);old.push(m);});old.forEach(m=>{m.removeFromParent();m.geometry.dispose();});for(const [material,geos]of batches){const merged=mergeGeometries(geos,false);geos.forEach(g=>g.dispose());if(merged)mesh(merged,material,root);}}
export function createWorld(canvas){
 const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;renderer.outputColorSpace=THREE.SRGBColorSpace;
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x152023);scene.fog=new THREE.FogExp2(0x152023,.027);
 const camera=new THREE.PerspectiveCamera(50,innerWidth/innerHeight,.08,140);camera.position.set(-1.8,2.2,8);camera.lookAt(0,1.5,-5);
 const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();const reflected=pmrem.fromScene(room,.06);scene.environment=reflected.texture;scene.environmentIntensity=.18;room.dispose();pmrem.dispose();
 const cinema=createCinematicRenderer(renderer,scene,camera);
 const environment=new THREE.Group();scene.add(environment);
 const woodTex=surface('wood').map,clothTex=surface('cloth').map.clone(),floorTex=surface('stone').map,rugTex=texture('carpet');woodTex.repeat.set(3,2);clothTex.repeat.set(24,12);floorTex.repeat.set(9,12);rugTex.repeat.set(1,2);
 const clothBump=surface('cloth').height.clone();clothBump.repeat.copy(clothTex.repeat);
 const wood=mat(0x77614b,{map:woodTex,bumpMap:surface('wood').height,bumpScale:.025}),blackWood=mat(0x3c3b30,{map:woodTex,bumpMap:surface('wood').height,bumpScale:.018}),clothMat=mat(0x827762,{map:clothTex,bumpMap:clothBump,bumpScale:.004,side:THREE.DoubleSide}),redCloth=mat(0x472c25,{map:clothTex,bumpMap:clothBump,bumpScale:.004,side:THREE.DoubleSide}),bronze=mat(0x8d7751,{map:surface('bronze').map,bumpMap:surface('bronze').height,bumpScale:.006,metalness:.8,roughness:.52}),gold=mat(0xb49a64,{metalness:.8,roughness:.44}),earth=mat(0x6c6b59,{map:floorTex,bumpMap:surface('stone').height,bumpScale:.04}),black=mat(0x121714),stone=mat(0x65685b),porcelain=mat(0x969680,{roughness:.33});
 box(environment,earth,90,.12,90,0,-.1,0);box(environment,blackWood,14.7,.16,19.4,0,0,-.6);
 // Raised planks, a woven aisle and the host's dais.
 for(let x=-7;x<7;x+=.58){const plank=box(environment,wood,.565,.065,18,x,.10,-.6);const uv=plank.geometry.attributes.uv,offset=rand()*3;for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)+offset);}
 box(environment,mat(0xffffff,{map:rugTex}),3.1,.018,17,0,.13,-.5);box(environment,blackWood,7,.35,3.2,0,.26,-8.1);box(environment,mat(0x877354,{map:rugTex}),5.8,.025,2.8,0,.45,-8.1);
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
 scene.add(new THREE.HemisphereLight(0x9ebfc8,0x221b13,.7));
 const moon=new THREE.DirectionalLight(0x9fc9db,1.8);moon.position.set(-5,10,17);scene.add(moon);
 const key=new THREE.SpotLight(0xffcc91,135,30,.95,.8,1.3);key.position.set(-1,5,-3);key.target.position.set(0,0,-5);key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.bias=-.0005;key.shadow.normalBias=.04;scene.add(key,key.target);
 const fires=[],flames=[],smoke=[];
 const smokeVertex=`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
 const smokeFragment=`varying vec2 vUv;uniform float time;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}void main(){vec2 p=vUv;float drift=sin(p.y*5.-time*.4)*.12;float width=.12+p.y*.33;float edge=exp(-pow((p.x-.5-drift)/width,2.)*3.);float cloud=n(vec2(p.x*5.,p.y*6.-time*.17))*.7+n(vec2(p.x*12.,p.y*14.-time*.25))*.3;float a=edge*sin(p.y*3.14159)*cloud*.085;gl_FragColor=vec4(.38,.43,.40,a);}`;

 const flameVertex=`varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
 const flameFragment=`uniform float time; varying vec2 vUv; void main(){vec2 p=vUv;float sway=sin(p.y*9.-time*6.)*.10*p.y;float w=(1.-p.y)*.35+.02;float f=smoothstep(w,0.,abs(p.x-.5+sway));float a=f*sin(p.y*3.14159);vec3 c=mix(vec3(1.,.16,.025),vec3(1.,.86,.42),f*f*(1.-p.y));gl_FragColor=vec4(c*2.5,a*.85);}`;
 for(const [x,z]of [[-5.6,-6.5],[5.6,-6.5],[-5.6,5.5],[5.6,1.6]]){
  const height=1.55;cyl(environment,bronze,.07,.16,height,x,height/2,z);cyl(environment,bronze,.3,.13,.22,x,height,z);for(let i=0;i<5;i++){let a=i*Math.PI*2/5;beam(environment,blackWood,[x+Math.cos(a)*.16,height+.06,z+Math.sin(a)*.16],[x-Math.cos(a)*.12,height+.2,z-Math.sin(a)*.12],.04);}
  for(let i=0;i<3;i++){const flame=mesh(new THREE.PlaneGeometry(.44,.80),new THREE.ShaderMaterial({vertexShader:flameVertex,fragmentShader:flameFragment,uniforms:{time:{value:i}},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}),scene,x,height+.5,z);flame.rotation.y=i*Math.PI/3;flame.castShadow=false;flames.push(flame);}
  const plume=mesh(new THREE.PlaneGeometry(1.6,2.4),new THREE.ShaderMaterial({vertexShader:smokeVertex,fragmentShader:smokeFragment,uniforms:{time:{value:0}},transparent:true,depthWrite:false,side:THREE.DoubleSide}),scene,x,3,z);plume.castShadow=false;smoke.push(plume);
  const light=new THREE.PointLight(0xffac62,30,13,1.6);light.position.set(x,height+.55,z);scene.add(light);fires.push(light);
 }
 const shaft=mesh(new THREE.PlaneGeometry(3.8,7.5),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,vertexShader:smokeVertex,fragmentShader:`varying vec2 vUv;void main(){float w=exp(-pow((vUv.x-.5)*4.,2.));float a=w*pow(sin(vUv.y*3.14159),2.)*.025;gl_FragColor=vec4(.35,.52,.6,a);}`}),scene,-1.8,3.4,4.4);shaft.rotation.set(-.45,0,-.52);shaft.castShadow=false;
 bake(environment);
 const actors={};
 function actor(id,opts,x,z,ry=0){const a=makeActor(opts);a.position.set(x,.13,z);a.rotation.y=ry;scene.add(a);actors[id]=a;return a;}
 actor('xiang',{name:'项羽',robeColor:0x443e30,seated:true,armor:true},0,-8.2);
 actor('fan',{name:'范增',robeColor:0x5c594c,seated:true,old:true},3.8,-4.9,-.45);
 actor('bo',{name:'项伯',robeColor:0x454e43,seated:true},-3.8,-4.9,.45);
 actor('zhang',{name:'张良',robeColor:0x45534b,beard:false},-4.3,4.7,.6);
 actor('guest',{name:'楚将',robeColor:0x3b4036,seated:true,armor:true},3.8,-.9,-.45);
 actor('guest2',{name:'楚将',robeColor:0x5a5040,seated:true},-3.8,-.9,.45);
 actor('dancer',{name:'项庄',robeColor:0x4a362c,armor:true,beard:false},.6,-1.6);actors.dancer.visible=false;
 actor('guard',{name:'樊哙',robeColor:0x343e34,armor:true},1.2,3.5,-.45);
 actors.guard.userData.arms[0].base.x=-.25;actors.guard.userData.arms[0].foreBase.x=-.8;
 const scabbard=new THREE.Group();actors.guard.add(scabbard);scabbard.position.set(-.25,.85,.06);scabbard.rotation.set(-.12,0,-.3);box(scabbard,blackWood,.07,.72,.045,0,-.26,0);box(scabbard,bronze,.2,.03,.06,0,.14,0);cyl(scabbard,blackWood,.025,.025,.16,0,.24,0);

 const swordGroup=new THREE.Group();actors.dancer.userData.arms[1].fore.add(swordGroup);swordGroup.position.set(0,-.37,0);const swordMat=mat(0xb7bdb3,{metalness:.95,roughness:.24});box(swordGroup,bronze,.25,.04,.06);box(swordGroup,swordMat,.065,1.05,.022,0,-.55,0);const point=mesh(new THREE.ConeGeometry(.045,.14,4),swordMat,swordGroup,0,-1.14,0);point.rotation.z=Math.PI;point.scale.z=.3;
 const jade=mesh(new THREE.TorusGeometry(.075,.018,10,24),mat(0xb8b58a,{roughness:.25}),actors.fan.userData.arms[1].fore,0,-.36,.015);
 const hotspots=[
  {id:'xiang',label:'项羽',position:V(0,2.3,-7.8),walk:V(0,1.7,-5.9),look:V(0,1.35,-8.2)},
  {id:'zhang',label:'张良',position:V(-4.3,2.45,4.7),walk:V(-1.9,1.7,6.1),look:V(-4.3,1.55,4.7)},
  {id:'fan',label:'范增 · 观察',position:V(3.8,2.1,-4.9),walk:V(2.2,1.7,-3),look:V(3.8,1.3,-4.9),clue:'jade'},
  {id:'bo',label:'项伯 · 交谈',position:V(-3.8,2.1,-4.9),walk:V(-2.2,1.7,-3),look:V(-3.8,1.35,-4.9),clue:'ally'},
  {id:'cup',label:'酒案 · 察看',position:V(-3.8,1.2,3.8),walk:V(-2.4,1.7,3.7),look:V(-3.8,.85,3.8),clue:'signal'},
  {id:'exit',label:'侧门',position:V(6.8,2,5.2),walk:V(5.7,1.7,4.8),look:V(7,1.7,5.3),clue:'route'},
  {id:'dancer',label:'项庄 · 应对剑舞',position:V(.6,2.4,-1.6),walk:V(0,1.7,1.5),look:V(.6,1.5,-1.6)}
 ];
 const particleCount=130,positions=new Float32Array(particleCount*3);for(let i=0;i<particleCount;i++){positions[i*3]=(rand()-.5)*14;positions[i*3+1]=rand()*5;positions[i*3+2]=(rand()-.5)*18;}const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(positions,3));const dust=new THREE.Points(dustGeo,new THREE.PointsMaterial({color:0xf0d09c,size:.025,transparent:true,opacity:.43,depthWrite:false}));scene.add(dust);
 let running=false,chapter=0,travel=null,coverTime=0,motion=true,action=null,paused=false,speaker=null;let yaw=0,pitch=0,dragging=false,dragged=false,lastPointer={x:0,y:0};const keys=new Set();
 const euler=new THREE.Euler(0,0,0,'YXZ');function syncAngles(){euler.setFromQuaternion(camera.quaternion);yaw=euler.y;pitch=euler.x;}syncAngles();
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
 function move(dt){let x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),z=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0);if(!x&&!z)return;if(travel)travel=null;const len=Math.hypot(x,z),speed=2.6*dt/len;const dx=(x*Math.cos(yaw)-z*Math.sin(yaw))*speed,dz=(-x*Math.sin(yaw)-z*Math.cos(yaw))*speed;if(!collision(camera.position.x+dx,camera.position.z))camera.position.x+=dx;if(!collision(camera.position.x,camera.position.z+dz))camera.position.z+=dz;camera.position.y=1.7+(motion?Math.sin(performance.now()*.009)*.015:0);}
 const onPointerDown=e=>{if(!running||paused||travel)return;dragging=true;dragged=false;lastPointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);};canvas.addEventListener('pointerdown',onPointerDown);
 canvas.addEventListener('pointermove',e=>{if(!dragging)return;const dx=e.clientX-lastPointer.x,dy=e.clientY-lastPointer.y;if(Math.abs(dx)+Math.abs(dy)>2)dragged=true;yaw-=dx*.003;pitch=THREE.MathUtils.clamp(pitch-dy*.003,-.65,.65);camera.quaternion.setFromEuler(euler.set(pitch,yaw,0));lastPointer={x:e.clientX,y:e.clientY};});canvas.addEventListener('pointerup',()=>{dragging=false;});canvas.addEventListener('pointercancel',()=>{dragging=false;});
 const clock=new THREE.Timer();let time=0;
 function frame(){clock.update();if(document.hidden)return;const dt=Math.min(clock.getDelta(),.1);if(!paused)time+=dt;
  if(!paused){for(const plume of smoke){plume.material.uniforms.time.value=time;plume.rotation.y=Math.atan2(camera.position.x-plume.position.x,camera.position.z-plume.position.z);}for(let i=0;i<flames.length;i++){flames[i].material.uniforms.time.value=time+i;flames[i].scale.x=.93+Math.sin(time*7+i)*.09;}fires.forEach((l,i)=>l.intensity=30+Math.sin(time*4+i)*2+Math.sin(time*7)*1.2);
   for(const [id,a]of Object.entries(actors)){if(!a.visible)continue;const d=a.userData;const blinkPhase=(time+d.phase)%5.7;const blink=blinkPhase<.14?Math.max(.06,Math.abs(blinkPhase-.07)/.07):1;for(const eye of d.eyes)eye.scale.y=blink*.68;a.position.y=.13+Math.sin(time*1.5+d.phase)*.006;const localCamera=a.worldToLocal(camera.position.clone());const glance=speaker===id?THREE.MathUtils.clamp(Math.atan2(localCamera.x,localCamera.z),-.55,.55):Math.sin(time*.25+d.phase)*.035;d.headPivot.rotation.y=THREE.MathUtils.lerp(d.headPivot.rotation.y,glance,.04);d.headPivot.rotation.x=Math.sin(time*.8+d.phase)*.012;d.body.rotation.z=Math.sin(time*.65+d.phase)*.008;d.sash.rotation.x=Math.sin(time*.8+d.phase)*.018;d.arms.forEach(({arm,fore,base,foreBase},i)=>{arm.rotation.x=base.x+Math.sin(time*.85+d.phase+i)*.017;arm.rotation.z=base.z+Math.sin(time*.55+d.phase)*.008;fore.rotation.x=foreBase.x+Math.sin(time*.85+d.phase+i-.5)*.022;});if(id==='fan'&&chapter>=1){d.arms[1].arm.rotation.x=-.7-Math.sin(time*.8)*.35;d.arms[1].fore.rotation.x=-.7;}}
   if(chapter===2){const d=actors.dancer;d.position.x=.5+Math.sin(time*.8)*.75;d.position.z=-1.5+Math.sin(time*.4)*.5;d.rotation.y=Math.sin(time*.55)*.75;d.rotation.z=Math.sin(time*.65)*.035;d.userData.arms[1].arm.rotation.z=-1.1+Math.sin(time*1.1)*1.1;d.userData.arms[1].arm.rotation.x=-.8+Math.cos(time*.95)*.4;d.userData.arms[0].arm.rotation.z=.6+Math.sin(time*1.1)*.35;hotspots.find(h=>h.id==='dancer').position.set(d.position.x,2.5,d.position.z);}
   if(action){action.t+=dt;if(action.type==='guard'){actors.guard.visible=true;actors.guard.position.z=THREE.MathUtils.lerp(8,1.4,Math.min(action.t/2,1));actors.guard.position.y=.13+(action.t<2?Math.abs(Math.sin(action.t*8))*.025:0);actors.guard.userData.arms.forEach(({arm},i)=>arm.rotation.x=Math.sin(action.t*7+i*Math.PI)*.5);}if(action.type==='block'){actors.bo.position.x=THREE.MathUtils.lerp(-3.8,-.7,Math.min(action.t/2,1));actors.bo.position.z=THREE.MathUtils.lerp(-4.9,-.7,Math.min(action.t/2,1));}}
   for(let i=0;i<particleCount;i++){positions[i*3+1]+=.018*dt;if(positions[i*3+1]>5)positions[i*3+1]=.1;}dustGeo.attributes.position.needsUpdate=true;
   if(travel){travel.t+=dt;const p=Math.min(1,travel.t/travel.duration),q=p*p*(3-2*p);let distance=q*travel.total;for(let i=0;i<travel.lengths.length;i++){const length=travel.lengths[i];if(distance<=length||i===travel.lengths.length-1){camera.position.lerpVectors(travel.path[i],travel.path[i+1],length?Math.min(distance/length,1):1);break;}distance-=length;}camera.quaternion.slerpQuaternions(travel.q0,travel.q1,q);syncAngles();if(p>=1){const cb=travel.callback;travel=null;cb?.();}}
   else if(running)move(dt);else{if(motion)coverTime+=dt;camera.position.set(-1.3+Math.sin(coverTime*.07)*.4,1.95,7.6);camera.lookAt(1,1.55,-4.2);syncAngles();}
  }
  cinema.render();api.onFrame?.(dt);
 }
 const api={scene,camera,renderer,hotspots,keys,onFrame:null,
  start(){running=true;action=null;actors.bo.position.set(-3.8,.13,-4.9);actors.guard.visible=false;actors.guard.position.set(0,.13,10);actors.guard.rotation.y=Math.PI;setView(V(0,1.7,7.7),V(-.6,1.6,-4),1.7);},
  home(){running=false;travel=null;action=null;actors.dancer.visible=false;actors.guard.visible=true;actors.guard.position.set(1.2,.13,3.5);actors.guard.rotation.y=-.45;},
  setChapter(n){chapter=n;actors.dancer.visible=n===2;},
  approach(id,callback){const h=hotspots.find(h=>h.id===id);if(h){speaker=id;const look=h.look.clone();if(innerWidth<760&&innerHeight>innerWidth)look.y-=.45;setView(h.walk,look,1.5,callback,true);};},
  pause(v){paused=v;keys.clear();dragging=false;},
  setMotion(v){motion=v;},
  quality(v){const low=v==='low';renderer.setPixelRatio(Math.min(devicePixelRatio,low?1:1.6));renderer.shadowMap.enabled=!low;cinema.quality(low);cinema.resize();scene.traverse(o=>{if(o.material)o.material.needsUpdate=true;});},
  act(n,index){action={type:n===2?(index===0?'guard':index===1?'block':'none'):'none',t:0};if(n===2)setView(V(-.8,1.8,3.3),V(0,1.4,-1),1.5);else if(n===3)setView(V(5.5,1.7,5),V(7,1.7,5.3),2);else setView(V(.8,1.8,-3.6),V(0,1.2,-8),1.4);},
  end(id){running=true;chapter=4;actors.dancer.visible=false;if(id==='trapped')setView(V(0,1.7,1.5),V(0,1.4,-8),3);else setView(V(2,1.8,14),V(-8,2,27),3);},
  project(h){const p=h.position.clone().project(camera);const direction=h.position.clone().sub(camera.position);return {x:(p.x*.5+.5)*innerWidth,y:(-.5*p.y+.5)*innerHeight,visible:p.z<1&&p.z>0&&Math.abs(p.x)<.94&&Math.abs(p.y)<.8,distance:direction.length()};},
  isMoving(){return !!travel;},
  dispose(){renderer.setAnimationLoop(null);renderer.dispose();cinema.dispose();reflected.dispose();}
 };
 addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);cinema.resize();});
 renderer.setAnimationLoop(frame);return api;
}
