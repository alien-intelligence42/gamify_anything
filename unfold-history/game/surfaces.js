import * as THREE from 'three';
let seed=29591;
function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
const cache=new Map();
export function surface(kind){
 if(cache.has(kind))return cache.get(kind);
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');
 ctx.fillStyle=kind==='bronze'?'#8d927e':kind==='wood'?'#8f8270':kind==='stone'?'#848a84':'#c0baab';ctx.fillRect(0,0,512,512);
 for(let i=0;i<14000;i++){const x=random()*512,y=random()*512;ctx.fillStyle=random()>.5?'#1b20151c':'#ede9d51a';ctx.fillRect(x,y,1+random()*3,1+random()*3);}
 if(kind==='cloth'){
  for(let i=0;i<512;i+=2){ctx.fillStyle=i%4?'#eee4cf17':'#181e1333';ctx.fillRect(i,0,1,512);ctx.fillRect(0,i,512,1);}
  for(let i=0;i<80;i++){ctx.strokeStyle='#34382d12';ctx.lineWidth=3+random()*9;ctx.beginPath();const x=random()*512;ctx.moveTo(x,0);ctx.bezierCurveTo(x+20,120,x-10,360,x,512);ctx.stroke();}
 }else if(kind==='wood'){
  for(let i=0;i<650;i++){const x=random()*512;ctx.strokeStyle=random()>.5?'#22221b35':'#d0b99519';ctx.lineWidth=random()*2+.4;ctx.beginPath();ctx.moveTo(x,0);ctx.bezierCurveTo(x+Math.sin(x)*15,170,x-Math.cos(x)*10,330,x+3,512);ctx.stroke();}
  for(let i=0;i<14;i++){ctx.strokeStyle='#181b1366';ctx.lineWidth=.5;const x=random()*512,y=random()*512;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*8,y+20+random()*120);ctx.stroke();}
 }else if(kind==='bronze'){
  for(let i=0;i<180;i++){const x=random()*512,y=random()*512,r=4+random()*30;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'#305c4960');g.addColorStop(1,'#305c4900');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}
  for(let i=0;i<130;i++){ctx.strokeStyle='#dac59a55';ctx.lineWidth=.5;const x=random()*512,y=random()*512;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+random()*22,y+random()*5);ctx.stroke();}
 }else{
  for(let i=0;i<80;i++){const x=random()*512,y=random()*512,r=random()*45+5;const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'#18201928');g.addColorStop(1,'#18201900');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}
 }
 const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4;
 const height=new THREE.CanvasTexture(c);height.wrapS=height.wrapT=THREE.RepeatWrapping;cache.set(kind,{map,height});return cache.get(kind);
}
