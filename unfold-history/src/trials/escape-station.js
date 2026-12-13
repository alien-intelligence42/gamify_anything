import * as THREE from 'three';

const TAU = Math.PI * 2;

// Decorative geometry never enters the navigation or interaction lists.
// Batch the repeat fittings by shape and material, including their colours.
export function dressStation({ scene, resources, geometry, material, basic, random, glass }) {
  const metal = material({ metalness: .46, roughness: .46 });
  const enamel = material({ metalness: .14, roughness: .68 });
  const light = basic({ toneMapped: false });
  const iron = 0x253944, trim = 0x678188, black = 0x101e27, ochre = 0xc88b3b, red = 0x904330;
  const batches = new Map(), transform = new THREE.Object3D();
  const block = geometry(new THREE.BoxGeometry());
  const pipe = geometry(new THREE.CylinderGeometry(.5,.5,1,16));
  const rock = geometry(new THREE.DodecahedronGeometry(.5));
  function part(shape, surface, color, x,y,z, w,h,d, ax=0,ay=0,az=0) {
    if (!batches.has(shape)) batches.set(shape, new Map());
    const bySurface = batches.get(shape);
    if (!bySurface.has(surface)) bySurface.set(surface, []);
    transform.position.set(x,y,z); transform.scale.set(w,h,d);
    transform.rotation.set(ax,ay,az); transform.updateMatrix();
    bySurface.get(surface).push([transform.matrix.clone(), color]);
  }
  const bar = (color,x,y,z,w,h,d,az=0,surface=metal) => part(block,surface,color,x,y,z,w,h,d,0,0,az);
  const tube = (color,x,y,z,diameter,h,ax=0,az=0,surface=metal) => part(pipe,surface,color,x,y,z,diameter,h,diameter,ax,0,az);
  const lit = (color,x,y,z,w,h,d) => bar(color,x,y,z,w,h,d,0,light);
  function paint(w,h,draw) {
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    draw(canvas.getContext('2d'), w,h);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    resources.textures.add(map);
    return map;
  }
  const halo = paint(128,128, ctx => {
    const g = ctx.createRadialGradient(64,64,0,64,64,64);
    for (const [t,a] of [[0,1],[.06,.78],[.19,.38],[.48,.1],[1,0]]) g.addColorStop(t,`rgba(255,255,255,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0,0,128,128);
  });
  function glow(x,y,z,w,h,color,opacity) {
    const surface = new THREE.SpriteMaterial({ map:halo, color, opacity, transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, toneMapped:false });
    resources.materials.add(surface);
    const sprite = new THREE.Sprite(surface);
    sprite.renderOrder = 2; sprite.position.set(x,y,z); sprite.scale.set(w,h,1); scene.add(sprite);
    return sprite;
  }

  // Rain clinging to the glazing catches light along its lower edge.
  glass.map = paint(1024,1024, ctx => {
    ctx.fillStyle = '#223640'; ctx.fillRect(0,0,1024,1024);
    for (let i=0;i<2600;i++) {
      const x = random()*1024, y = random()*1024, r = .35+random()**4*2.7;
      if (i%16 === 0) {
        ctx.strokeStyle = '#badde244'; ctx.lineWidth = r*.47;
        ctx.beginPath(); ctx.moveTo(x,y); ctx.quadraticCurveTo(x-3,y-12,x+8,y-20-random()*120); ctx.stroke();
      }
      ctx.fillStyle = '#09161d'; ctx.beginPath(); ctx.ellipse(x,y,r,r*1.4,0,0,TAU); ctx.fill();
      ctx.fillStyle = '#e1faff'; ctx.fillRect(x-r*.7,y+r*.6,r*1.4,r*.6);
    }
  });
  glass.map.wrapS = THREE.RepeatWrapping; glass.map.repeat.x = 3.5;
  glass.color.set(0xffffff); glass.emissive.set(0xb0d6f4); glass.emissiveMap = glass.map;
  glass.opacity = .23;

  // Offshore signal light, built in the same world as the two rooms. A
  // narrow lantern gallery and keeper's hut break up the rocks at sea level.
  for (const side of [-1,1]) {
    for (let i=0;i<26;i++) {
      const t = random()*TAU, radius = random()*5.5;
      const y = -1.65 - radius*.29;
      part(rock,enamel, i%3===1 ? 0x253a45 : 0x152b35,side*22+Math.sin(t)*radius,y,-6+Math.cos(t)*radius, 2+random()*3, 2+random()*3, 2+random()*2, t,.5,t);
    }
  }
  tube(iron,22,-.25,-6,3.1,1.45);
  for (const [y,h,color] of [[1.45,2.2,0xebe6d9],[3.18,1.3,red],[4.52,1.4,0xebe6d9]]) {
    const shape = geometry(new THREE.CylinderGeometry(1.15-(y+h/2)*.088,1.15-(y-h/2)*.088,h,24));
    part(shape,enamel,color,22,y,-6,1,1,1);
  }
  for (const [y,w,h] of [[5.28,2.41,.22],[6.8,1.94,.11],[7.51,.09,1.2]]) tube(iron,22,y,-6,w,h);
  for (let i=0;i<12;i++) {
    const a = TAU*i/12, x = Math.cos(a), z = Math.sin(a);
    tube(black,22+1.12*x,5.7,-6+1.12*z,.045,.64);
    if (i%2===0) tube(black,22+.66*x,6.05,-6+.66*z,.066,1.35);
  }
  const railing = geometry(new THREE.TorusGeometry(1.12,.029,5,24));
  part(railing,metal,iron,22,6.01,-6,1,1,1,Math.PI/2);
  part(geometry(new THREE.ConeGeometry(.98,.63,16)),enamel,red,22,7.13,-6,1,1,1);
  tube(0xffedba,22,6.05,-6,1.21,1.25,0,0,light);
  const flare = glow(21.03,6.05,-5.3,11,9,0xff8016,.87);
  glow(20.94,6.05,-5.26,4.7,4.2,0xffcb69,1);
  glow(21.27,6.05,-5.46,13,.33,0xffca62,.68);
  // A soft, tapered beam sweeps through the sea mist. Its plane is rooted at
  // the lantern so window frames and the tower occlude it naturally.
  const shaft = paint(256,128,ctx => {
    for (let i=0;i<256;i++) {
      const t = i/256, h = 10+53*t;
      const line = ctx.createLinearGradient(0,64-h,0,64+h);
      for (const [stop,a] of [[0,0],[.19,.36],[.5,.67],[.81,.36],[1,0]]) line.addColorStop(stop,`rgba(255,210,136,${a*(1-t)**1.75})`);
      ctx.fillStyle = line; ctx.fillRect(i,0,1,128);
    }
  });
  const beam = new THREE.Mesh(geometry(new THREE.PlaneGeometry(21,4.4).translate(10.5,0,0)),
    basic({ map:shaft, transparent:true, side:THREE.DoubleSide, blending:THREE.AdditiveBlending, depthWrite:false, toneMapped:false }));
  beam.position.set(21.38,6.12,-5.58);
  beam.rotation.order = 'YXZ'; beam.rotation.z = -.045; beam.renderOrder = 1;
  scene.add(beam);
  lit(0xff5c32,22,8.16,-6,.16,.16,.16);
  glow(21.9,8.18,-5.91,1.33,1.33,0xff3311,.69);
  glow(19.95,1.13,-3.95,3.2,1.93,0xff9317,.39);
  bar(iron,21,.82,-3.84,1.86,1.6,2.35);
  bar(black,21,1.69,-3.84,2.11,.19,2.6);
  for (const z of [-4.47,-3.95,-3.43]) lit(0xffb546,20.06,1.13,z,.04,.35,.29);
  for (const [x,z] of [[-22,-6],[15,-26],[-34,8]]) {
    tube(black,x,2.3,z,.17,12);
    for (let i=0;i<5;i++) bar(iron,x,2+i*1.3,z,2.3-i*.26,.08,.09);
    lit(0xff5428,x,8.36,z,.19,.18,.19);
    glow(x,8.44,z,1.6,1.6,0xff4114,.79);
  }

  // The deck finish, drainage slots, seams and faded paint share one atlas.
  // Put the contact shading under the machines into that atlas as well.
  const sheet = geometry(new THREE.PlaneGeometry());
  function deck(z,length,contacts) {
    const map = paint(1024,1024,ctx => {
      for (let y=0;y<1024;y+=128) for (let x=0;x<1024;x+=128) {
        ctx.fillStyle = '#131f27'; ctx.fillRect(x,y,128,128);
        ctx.fillStyle = '#789298'; ctx.fillRect(x+2,y+2,125,125);
        ctx.fillStyle = ['#465a62','#42565e','#485b61','#435963'][Math.floor(random()*4)];
        ctx.fillRect(x+3,y+3,124,124);
        for (const i of [8,120]) for (const j of [8,120]) {
          ctx.fillStyle = '#273942'; ctx.beginPath(); ctx.arc(x+i,y+j,2,0,TAU); ctx.fill();
          ctx.fillStyle = '#8da1a6'; ctx.fillRect(x+i-1,y+j,2,1.4);
        }
      }
      for (const x of [93,892]) {
        ctx.fillStyle = '#24363e'; ctx.fillRect(x,0,39,1024);
        for (let i=0;i<1024;i+=8) {
          ctx.fillStyle = '#0a1820'; ctx.fillRect(x+4,i,31,5);
          ctx.fillStyle = '#819296'; ctx.fillRect(x+4,i+5,31,1);
        }
      }
      ctx.fillStyle = '#f3bf62ba';
      for (const x of [393,623]) {
        ctx.fillRect(x,0,7,1024);
        for (let y=8;y<1000;y+=38) ctx.fillRect(x===393?x-9:x+12,y,4,25);
      }
      for (const y of [88,140,586,638]) {
        ctx.beginPath();
        for (const [a,b] of [[0,0],[42,24],[42,38],[0,14],[-42,38],[-42,24]]) ctx.lineTo(512+a,y+b);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#e8dfbcc0'; ctx.font = 'bold 23px monospace'; ctx.textAlign = 'center';
      ctx.fillText(z>0 ? '外 桥  /  LINK' : '撤 离  /  EXIT',512,222);
      for (let i=0;i<12000;i++) {
        ctx.fillStyle = i%2 ? '#e1faff15' : '#08172026';
        ctx.fillRect(random()*1024,random()*1024,random()**5*21+1,1.4);
      }
      for (const [x,depth,w,h] of contacts) {
        ctx.save(); ctx.translate(512+x*114,512+(depth-z)*1024/length);
        ctx.scale(w*114,h*114);
        const g = ctx.createRadialGradient(0,0,.08,0,0,1);
        g.addColorStop(0,'#00080df2'); g.addColorStop(.56,'#000a1288'); g.addColorStop(1,'#00080d00');
        ctx.fillStyle = g; ctx.fillRect(-1,-1,2,2); ctx.restore();
      }
    });
    const surface = material({ map, roughness:.32, metalness:.42, bumpMap:map, bumpScale:.094 });
    const panel = new THREE.Mesh(sheet,surface);
    panel.position.set(0,-.014,z); panel.rotation.x = -Math.PI/2;
    panel.scale.set(8.91,length,1); panel.receiveShadow = true;
    scene.add(panel);
  }
  deck(4.65,9.3,[[-2.2,5.5,1.95,.99],[-2.8,1.3,1.16,.78],[2.4,1.3,1.53,1],[3.55,8.8,1.1,.86]]);
  deck(-10,9.8,[[-2.1,-10.7,2.5,.77],[2.8,-11.1,1.65,1.22]]);

  // A fixed wall plan gives players a landmark when they turn around.
  const plan = paint(1024,600,ctx => {
    ctx.fillStyle = '#122831'; ctx.fillRect(0,0,1024,600);
    ctx.strokeStyle = '#a7d8df10';
    for (let x=0;x<1024;x+=24) for (let y=0;y<600;y+=24) ctx.strokeRect(x,y,24,24);
    ctx.strokeStyle = '#7196a0'; ctx.lineWidth = 2; ctx.strokeRect(20,20,984,560);
    ctx.fillStyle = '#def2ee'; ctx.font = '600 39px sans-serif'; ctx.fillText('海上中继站',62,89);
    ctx.fillStyle = '#86babd'; ctx.font = '22px monospace'; ctx.fillText('NORTH RELAY    /    DECK PLAN',575,85);
    ctx.fillRect(62,116,896,2);
    ctx.fillStyle = '#1b4452'; ctx.strokeStyle = '#b7dedd'; ctx.lineWidth = 3;
    for (const y of [189,371]) { ctx.fillRect(103,y,250,128); ctx.strokeRect(103,y,250,128); }
    ctx.strokeRect(200,317,56,54); ctx.strokeRect(200,146,56,43);
    ctx.fillStyle = '#ffc077'; ctx.fillRect(225,160,5,317);
    ctx.beginPath(); ctx.moveTo(228,148); ctx.lineTo(241,173); ctx.lineTo(215,173); ctx.fill();
    ctx.textAlign = 'center'; ctx.font = 'bold 24px monospace';
    for (const [text,x,y] of [['01',153,412],['02',303,412],['03',153,248],['04',303,248],['05',302,162]]) {
      ctx.fillStyle = '#bdedeb'; ctx.fillRect(x-27,y-20,54,40);
      ctx.fillStyle = '#0c2f3e'; ctx.fillText(text,x,y+8);
    }
    ctx.fillStyle = '#ffc077'; ctx.font = '23px sans-serif'; ctx.fillText('值班室',228,545);
    ctx.textAlign = 'left';
    ['应急供电','外桥配平','信号译码','控制终端','撤离码头'].forEach((name,i) => {
      const y = 190+i*75;
      ctx.fillStyle = '#93c9d6'; ctx.font = '26px monospace'; ctx.fillText('0'+(i+1),467,y);
      ctx.fillStyle = '#e7efe9'; ctx.font = 'bold 32px sans-serif'; ctx.fillText(name,545,y+2);
      ctx.fillStyle = '#8ab7b9'; ctx.font = '22px monospace'; ctx.fillText(['POWER','BALLAST','SIGNAL','TERMINAL','EXIT'][i],790,y);
    });
    ctx.fillStyle = '#ffc077'; ctx.fillRect(468,530,482,6);
  });
  const diagram = new THREE.Mesh(sheet,basic({ map:plan, toneMapped:false }));
  diagram.scale.set(1.88,1.102,1); diagram.position.set(0,1.68,9.22);
  diagram.rotation.y = Math.PI; scene.add(diagram);
  bar(iron,0,1.68,9.263,1.99,1.2,.078);
  bar(iron,0,2.36,9.22,2.1,.1,.14);
  lit(0xb2ebfc,0,2.337,9.138,1.86,.034,.029);
  glow(0,2.331,9.127,2.5,.24,0x83dfff,.52);
  for (const y of [.2,.46,3.15,3.59]) tube(y===.46 ? ochre : trim,0,y,9.21,.098,8.7,0,Math.PI/2);
  for (const x of [-3,-1.35,1.35,3]) bar(iron,x,2.25,9.212,.123,4.45,.137);
  for (let i=0;i<8;i++) bar(black,3.55,1.2+i*.085,8.517,.86,.028,.025);

  // Window reveals, sill conduits and suspended light bars.
  for (const [z,l] of [[4.65,9.45],[-10,9.92]]) {
    for (const side of [-1,1]) {
      bar(iron,side*4.39,.57,z,.36,.12,l);
      bar(trim,side*4.235,.628,z,.07,.02,l);
      bar(0x36636c,side*4.399,.31,z,.025,.44,l,0,enamel);
      bar(black,side*4.36,.07,z,.12,.14,l);
      for (const y of [.27,3.72,3.99]) {
        tube(y===3.72 ? ochre : trim,side*4.3,y,z,y<1 ? .078 : .13,l,Math.PI/2);
        for (let i=-2;i<=2;i++) tube(iron,side*4.3,y,z+i*2.24,.17,.115,Math.PI/2);
      }
      for (let i=-1;i<=1;i++) {
        const depth = z+i*2.39;
        bar(iron,side*4.25,3.81,depth,.19,1.35,.18);
        bar(iron,side*4.154,3.42,depth,.123,1.17,.131,side*.525);
        bar(iron,side*4.249,.41,depth,.24,.76,.16);
        bar(ochre,side*4.114,.55,depth,.04,.095,.18);
      }
      for (const x of [2.88,3.14]) tube(iron,side*x,4.16,z,.095,l,Math.PI/2);
      for (const depth of [z-2.48,z+2.48]) {
        if (side>0) bar(iron,0,4.29,depth,8.65,.11,.16);
        bar(black,side*1.62,4.12,depth,1.91,.11,.29);
        lit(0xb7ecff,side*1.62,4.057,depth,1.76,.026,.21);
        glow(side*1.62,4.02,depth,2.7,.91,0x64cfff,.33);
      }
    }
  }
  for (const [x,z] of [[-3.8,5.6],[3.8,2],[-3.8,-8],[3.8,-12]]) {
    bar(iron,x,3.92,z,.072,1,.065);
    bar(iron,x,3.48,z,.56,.04,.29);
    for (const dx of [-.085,0,.085]) bar(iron,x+dx,3.32,z+.165,.012,.19,.013);
    glow(x,3.33,z+.21,1.46,1.25,0xffa447,.72);
  }

  // Segmented bulkheads, bridge rail markers, and colour-coded services.
  for (const depth of [.18,-4.9,-14.855]) {
    for (const side of [-1,1]) {
      const x = side*2.92;
      bar(0x1d434f,x,.86,depth+.022,2.95,1.74,.045,0,enamel);
      bar(trim,x,1.76,depth+.036,2.95,.027,.045);
      bar(ochre,x,1.87,depth+.029,2.95,.052,.047);
      bar(black,x,.12,depth+.052,2.95,.21,.097);
      for (let i=0;i<3;i++) {
        const cx = side*(3.86+i*.165);
        tube([trim,red,iron][i],cx,2.16,depth+.15,.116,4.25);
        for (const y of [.59,2.31,3.44]) tube(iron,cx,y,depth+.15,.17,.1);
      }
      bar(iron,side*1.51,1.65,depth+.107,.148,3.3,.21);
      for (let j=0;j<5;j++) bar(black,side*1.377,.28+j*.195,depth+.08,.19,.089,.02,side*.56);
      lit(0xf7e3b1,side*1.508,2.25,depth+.217,.044,1.18,.017);
      bar(iron,side*1.76,3.61,depth+.13,.113,.939,.115,side*-.68);
      for (let j=0;j<5;j++) bar(black,side*2.68,3.3+j*.084,depth+.061,1.15,.047,.116);
      for (let j=0;j<2;j++) tube(j?iron:trim,side*2.76,4+j*.23,depth+.13,.13,3.25,0,Math.PI/2);
    }
    bar(iron,0,3.62,depth+.032,2.75,.59,.13);
    bar(black,0,3.94,depth+.184,2.7,.111,.37);
    lit(0xc2f3ff,0,3.875,depth+.233,2.4,.035,.24);
    glow(0,3.85,depth+.4,3.35,.56,0x66daff,.41);
  }

  // A lined cradle makes the loose fuse visible on the near bench.
  bar(iron,-2,.976,5.64,.94,.06,.47);
  bar(black,-2,1.011,5.64,.86,.015,.416);
  for (const side of [-1,1]) {
    bar(ochre,-2+side*.385,1.043,5.64,.042,.079,.417);
    bar(ochre,-2,1.033,5.64+side*.22,.93,.053,.041);
    bar(iron,-2.2+side*1.08,.095,5.5,.13,.155,.9);
  }
  for (const x of [-3.01,-2.72,-2.43]) {
    bar(iron,x,.461,5.55,.249,.34,.59);
    bar(ochre,x,.502,5.85,.14,.064,.01);
  }
  bar(trim,-2.95,1.171,5.38,.62,.059,.46);
  bar(black,-2.95,1.139,5.615,.107,.112,.041);
  for (const x of [-2.37,-1.63]) {
    lit(0xffce6c,x,1.09,5.64,.057,.015,.405);
    glow(x,1.102,5.69,.58,.36,0xffb747,.46);
  }
  for (const [x,y,z,w,h] of [[-2.8,1.5,1.556,.463,.776],[2.4,1.39,1.578,.76,.949],[-2.1,2.02,-10.59,1.643,1.31]]) {
    for (const side of [-1,1]) {
      const sx = x+side*w;
      bar(trim,sx,y,z-.009,.022,2*h,.018);
      for (const sy of [y-h,y,y+h]) tube(0xbec7c5,sx,sy,z,.039,.023,Math.PI/2);
      bar(iron,sx,.115,z-.39,.2,.21,.5);
      bar(iron,sx,.42,z-.39,.119,.63,.3);
      bar(ochre,sx,.23,z-.39,.124,.065,.311);
      const cx = x+side*w*.63;
      tube(side>0 ? ochre : trim,cx,3.19,z-.52,.109,2.4);
      for (const cy of [2.53,3.12,3.9]) tube(iron,cx,cy,z-.52,.145,.1);
      bar(iron,cx,4.32,z-.52,.26,.29,.28);
    }
    bar(iron,x,y+h+.18,z-.387,w*1.86,.15,.32);
    for (let i=-4;i<=4;i++) bar(black,x+i*w*.163,y+h+.18,z-.219,.104,.073,.018);
    bar(iron,x,y-h-.116,z-.27,w*2.04,.128,.39);
    bar(ochre,x,y-h-.112,z-.069,w*1.93,.046,.016);
  }
  for (let j=0;j<3;j++) bar(black,-2.8,1.129+j*.055,1.549,.627,.026,.015);
  for (const x of [-3.04,-2.56]) for (const y of [1.467,1.653]) {
    tube(ochre,x,y,1.719,.079,.044,Math.PI/2);
    tube(black,x,y,1.742,.031,.012,Math.PI/2);
  }
  bar(black,2.4,.92,1.59,.899,.397,.048);
  for (const x of [1.91,2.89]) bar(trim,x,.92,1.63,.042,.354,.098);
  for (const x of [3.4,3.74]) bar(iron,x,1.54,1.466,.049,1.19,.092);
  for (const side of [-1,1]) {
    bar(iron,side*1.32,.45,-18,.045,.046,5.6);
    for (const z of [-15.4,-17,-18.6,-20.6]) lit(0xf9c075,side*1.32,1.136,z,.079,.049,.184);
  }
  glow(3.56,1.82,-11.15,1.23,1.12,0xffad55,.78);

  // Stern of the rescue launch seen through the open exit.
  for (let i=0;i<17;i++) bar(iron,0,-.005,-15.25-.32*i,2.51,.018,.017);
  for (const x of [-.584,0,.584]) {
    bar(iron,x,1.121,-21.968,.53,.481,.041);
    lit(0xf3b867,x,1.121,-21.941,.47,.42,.018);
    bar(iron,x,1.121,-21.923,.027,.417,.022);
  }
  for (const side of [-1,1]) {
    bar(ochre,side*1.22,-.001,-17.92,.066,.019,5.57);
    bar(black,side*1.281,.17,-22.71,.19,.38,4.2);
    for (const z of [-21,-21.65,-22.3]) tube(trim,side*1.25,.565,z,.039,.52);
    tube(trim,side*1.25,.83,-21.665,.041,1.42,Math.PI/2);
    lit(side>0 ? 0x95f3c5 : 0xf74c33,side*.97,1.636,-22.1,.118,.094,.12);
    bar(0xf8d599,.55+side*.216,.542,-21.848,.088,.081,.028);
  }
  tube(trim,0,2.16,-22.14,.093,.68,0,Math.PI/2);
  tube(iron,.7,2.04,-22.23,.025,.89,0,-.32);
  glow(0,1.15,-21.83,3.27,1.48,0xff9638,.45);
  glow(0,2.56,-22.04,1.55,1.49,0x60ffd4,.72);

  for (const [shape, surfaces] of batches) for (const [surface,items] of surfaces) {
    const mesh = new THREE.InstancedMesh(shape,surface,items.length);
    items.forEach(([matrix,color],i) => { mesh.setMatrixAt(i,matrix); mesh.setColorAt(i,new THREE.Color(color)); });
    mesh.receiveShadow = true;
    scene.add(mesh); resources.instances.add(mesh);
  }
  return time => {
    const angle = Math.sin(time*.56);
    beam.rotation.y = 2.26 + angle*.94;
    flare.material.opacity = .81 + .17*angle;
  };
}
