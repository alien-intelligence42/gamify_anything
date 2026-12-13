// All portrait surfaces share a skull profile, so ink lines, eyelids and hair
// follow the face when seen in profile. Coordinates are relative to the skull.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const C = colour => new THREE.Color(colour);
const shade = (c, n) => c.clone().multiplyScalar(n);
const smooth = THREE.MathUtils.smoothstep;
const mix = THREE.MathUtils.lerp;
const { sin, cos, abs, sqrt, PI } = Math;
const bell = (x, w) => Math.exp(-((x/w) ** 2));

export function portrait(s, Builder, head, bone) {
  const centre = head.clone().add(V(0,.071,.017));
  const parts = { skin:new Builder(), hair:new Builder(), eyes:new Builder(), hat:new Builder() };
  const { skin, hair, eyes, hat } = parts;
  const boneWeight = [[bone,1]];
  const blink = [], talk = [], flutter = [];
  const fan = s.id === 'fankuai', king = s.id === 'xiangyu';
  const strong = fan || king, detail = strong || s.silk;
  const bold = fan ? .8 : king ? .6 : s.jaw ?? .45;
  const beard = king ? 0 : s.beard;
  const scholar = s.id === 'zhangliang';
  const face = C(s.skin), rosy = C('#ba5f49'), crease = shade(face,.48);
  const black = C('#100f1a'), locks = C(s.hair ?? '#17131a').lerp(C('#151923'), s.id === 'fanzeng' ? .12 : .73);
  const shine = C(s.id === 'fanzeng' ? '#fff1d1' : '#3c3e47');
  const gold = C(s.piping ?? '#af804e'), red = C(fan ? '#d4442e' : '#812e26');
  const navy = C('#202538');
  // Sample one parametric patch into an existing draw call. Only the eye
  // and lip strokes carry the two expression targets, as relative deltas.
  function patch(b, cols, rows, point) {
    const base = b.count;
    for (let j=0; j<=rows; j++) for (let i=0; i<=cols; i++) {
      const u=i/cols, v=j/rows;
      const [x,y,z,c,close=0,open=0] = point(u,v,i,j);
      b.vert(V(x,y,z).add(centre), centre, [u,v], c, boneWeight);
      if (b === eyes) { blink.push(0,close,0); talk.push(0,open,0); }
      if (b === hat && fan) flutter.push(close, open, -0.45 * abs(close));
      const a = base+j*(cols+1)+i;
      if (j && i) b.idx.push(a-cols-2,a-cols-1,a, a-cols-2,a,a-1);
    }
  }

  // Height, half-width and frontal depth. A broader chin and a lower brow
  // give the two leads a different silhouette from the younger courtiers.
  const profile = [
    [-.093,.002,.061],[-.092,.010,.067],[-.089,.017+.004*bold,.070],
    [-.081,.029+.006*bold,.073],[-.069,.042+.007*bold,.075],
    [-.05,.054+.006*bold,.077],[-.031,.062+.004*bold,.079],[-.015,.067+.003*bold,.080],
    [.005,.069,.078],[.025,.070,.081],[.055,.068,.078],[.078,.057,.062],
    [.099,.035,.032],[.11,.001,.001],
  ];
  function section(y) {
    for (let i=1;i<profile.length;i++) {
      const [h,w,z]=profile[i], [h0,w0,z0]=profile[i-1];
      if (y <= h) {
        const t = Math.max(0,(y-h0)/(h-h0));
        return [mix(w0,w,t),mix(z0,z,t)];
      }
    }
    return [.001,.001];
  }
  function depth(x,y) {
    const [w,z]=section(y), r=x/w, ax=abs(x);
    const oval = sqrt(Math.max(0,1-r*r)) * (1+.34*r*r);
    const bridge = bell(x,.009)*bell(y+.003,.030)*.009;
    const tip = bell(x,fan ? .012 : .010)*bell(y+.026,.010)*.010;
    const wing = bell(ax-.009,.005)*bell(y+.026,.005)*.003;
    const cheek = bell(ax-.039,.018)*bell(y+.017,.014)*.0016;
    const lips = bell(x,.017)*bell(y+.052,.008)*.002;
    const chin=.054*smooth(-y,.056,.094);
    return chin+(z-chin)*oval + (s.nose ?? 1)*(bridge+tip+wing) + cheek + lips;
  }
  patch(skin,detail?76:48,detail?48:31,(u,v)=>{
    const t=(u-.5)*2*PI, y=mix(-.093,.11,v), [w]=section(y);
    const x=w*sin(t), ax=abs(x);
    const z=cos(t)>=0 ? depth(x,y) : .054*smooth(-y,.056,.094)+.092*cos(t)*sqrt(Math.max(.01,1-(y/.113)**2))*smooth(y,-.093,-.036);
    const c=shade(face, .88+.12*cos(t));
    c.lerp(rosy,.30*bell(ax-.045,.021)*bell(y+.018,.016));
    c.lerp(crease,.22*bell(ax-.031,.018)*bell(y-.013,.012));
    c.lerp(crease,.22*bell(x,.012)*bell(y+.031,.004));
    if (s.stubble || beard) {
      const line = (fan ? .058 : .068) - .026*smooth(ax,.035,.068);
      const shadow = smooth(-y,line,line+.015)*(1-bell(x,.024)*bell(y+.05,.014));
      c.lerp(locks,(beard ? .92 : .28)*shadow*smooth(cos(t),-.18,.2));
    }
    return [x,y,z,c];
  });

  const skinCount=skin.count;
  for (const d of [-1,1]) {
    // A tapered brush stroke for each brow. Deliberate tilt and a clipped
    // upper iris keep the gaze directed even at a distance.
    patch(hair,12,2,(u,v)=>{
      const x=d*((king ? .009 : .011)+u*.043);
      const slope=king ? .010 : fan ? .009 : scholar ? -.004 : .0025;
      const pressure=sin(PI*u)**.67*(1.24-.85*u);
      const y=(strong ? .015 : .021)+slope*u+.0042*sin(PI*u)+(.5-v)*(.0005+(.0038+bold*.005)*pressure);
      return [x,y,depth(x,y)+.0014,shade(locks,.62+.77*v+.68*(1-u)**5)];
    });
    const lid = u => {
      const x=d*(.012+.036*u), arch=sin(u*PI)**.82;
      const y=.001+(strong ? .0054 : .0038)*u+.00065*arch;
      return [x,y,arch*(strong ? .0047 : .0058)];
    };
    patch(eyes,detail?30:20,10,(u,v)=>{
      const [x,y,h]=lid(u), dy=(v*2-1)*h;
      const dx=abs(x)-.029, r=Math.hypot(dx,dy-.0012);
      const c=C('#f0e3d4').lerp(black,1-smooth(r,.0072,.0082));
      c.lerp(C('#904920'),(1-smooth(r,.0053,.0065))*(1-v));
      c.lerp(black,1-smooth(r,.0032,.0041));
      if (Math.hypot(x-d*.029+.0021,dy-.0017)<.0016) c.copy(C('#fff9dc'));
      return [x,y+dy,depth(x,y+dy)+.0012+.00045*sin(u*PI),shade(c,1-.29*v),-dy];
    });
    for (const upper of [true,false]) patch(eyes,16,1,(u,v)=>{
      const [x,y,h]=lid(u);
      const weight=(upper ? .0031 : .00068)*(.18+.82*sin(u*PI))*(.7+.7*u);
      const edge=(upper?1:-1)*(h-.00035);
      return [x,y+edge+(upper?1:-1)*weight*v,depth(x,y+edge)+.00215,upper?black:C('#985c48'),-edge];
    });
    // Carry the dark upper lid beyond the corner with a tapered flick.
    patch(eyes,8,1,(u,v)=>{
      const [x,y,h]=lid(.82+.18*u);
      const px=x+d*.005*u, py=y+h+.004*u*u+.002*v*(1-u);
      return [px,py,depth(px,py)+.0023,black,-h-.002*u];
    });
    patch(skin,8,1,(u,v)=>{
      const x=d*(.004+.007*u),y=-.030+.0009*sin(u*PI)+v*.001*sin(u*PI);
      return [x,y,depth(x,y)+.001,shade(crease,.62)];
    });
    patch(skin,12,1,(u,v)=>{
      const x=d*(.018+.029*u),y=.007+.004*sin(u*PI)+.002*u+v*.001*sin(PI*u);
      return [x,y,depth(x,y)+.001,shade(face,.54+.27*v)];
    });
    patch(skin,16,8,(u,v)=>{
      const t=2*PI*u, r=v;
      return [d*(.072+.009*r*cos(t)+.004*r*sin(t)),.023*r*sin(t)-.009,
        .014+.009*sin(PI*r),shade(face,.48+.54*sin(PI*r*.7))];
    });
  }
  patch(eyes,22,4,(u,v)=>{
    const x=(u-.5)*(fan ? .043 : .037), arch=sin(PI*u);
    const y=-.052+arch*(king || scholar ? .0014 : -.0008)+(.5-v)*(.0003+.00135*arch);
    const c=v===1 ? C('#bc674f') : C('#602830');
    return [x,y,depth(x,y)+.0014,c,0,-v*.007*arch];
  });
  patch(eyes,16,2,(u,v)=>{
    const x=(u-.5)*.029, arch=sin(PI*u);
    const y=-.053+arch*(king || scholar ? .0014 : -.0008)-.0026*v*arch;
    return [x,y,depth(x,y)+.0012,shade(C('#d38b72'),1.1-.31*v),0,-.007*arch];
  });

  // Hair is gathered in sculpted ridges. Its edge climbs the temples and
  // dips at the centre of the forehead, leaving the ears uncovered.
  function scalp(t,v) {
    const a=abs(t), line=.053-.007*bell(t,.28)-.045*smooth(a,.68,1.37)-.086*smooth(a,1.33,2.38);
    const y=mix(line,.128,v);
    const r=sqrt(Math.max(.002,1-((y-.016)/.113)**2));
    const ridge=sin(t*20+v*4)+.38*sin(t*42-v*3);
    const cover = s.hat==='helmet' ? .86 : s.hat==='ze' ? .98 : 1;
    const radius=r*(1.014+.019*ridge)*cover;
    const temple = scholar ? .005*bell(a-.67,.22)*(1-v) : 0;
    return [.081*radius*sin(t),s.hat==='helmet' && y>0 ? y*.82 : y,.098*radius*cos(t)-.008+temple, locks.clone().lerp(shine,.18+.16*ridge)];
  }
  patch(hair,detail?96:48,detail?13:10,(u,v)=>scalp((u-.5)*2*PI,v));
  // The hair breaks into tapered locks along the nape instead of a straight hem.
  if (detail) for (let i=-6;i<=6;i++) patch(hair,4,6,(u,v)=>{
    const t=PI+i*.153+(u-.5)*.29*(1-v);
    const [x,y,z,c]=scalp(t,.31*(1-v));
    return [x*(1-.22*v*v),y-.009*v*v*(1+.6*cos(i*2)),z-.003-.005*sin(PI*v),shade(c,.49+.59*sin(PI*u))];
  });
  for(const d of [-1,1]) {
    for(let i=0;i<3;i++) patch(hair,4,8,(u,v)=>{
      const start=.63+.29*i, t=d*(start+(.43-.13*i)*v+(u-.5)*.31*(1-v));
      const [x,y,z,c]=scalp(t,.48*(1-v));
      const drop=(scholar ? [.024,.049,.089] : [.017,.034,.049])[i]*v*v;
      const lift=smooth(v,.48,.83);
      return [x*(.96+.10*lift),y-drop,z-.008+.022*lift,shade(c,.5+sin(PI*u))];
    });
  }
  if (scholar) {
    // Part the fringe off centre and sweep it across the forehead.
    for (let i=0;i<3;i++) patch(hair,5,12,(u,v)=>{
      const t=-.23+.12*i+1.22*v+(u-.5)*.49*(1-v);
      const [x,y,z,c]=scalp(t,.65*(1-v));
      return [x*1.04,y-.024*sin(PI*v)-.011*v,z+.007+.006*sin(PI*v),shade(c,.67+.76*sin(PI*u))];
    });
  }
  // Tapered, interleaved locks follow the jaw. Short stubble, Fan Kuai's
  // flaring beard and the elder's long whiskers have distinct outlines.
  if (beard) {
    const length=fan ? .026 : beard;
    const count=fan ? 17 : 11;
    for(let i=0;i<count;i++) {
      const t=i/(count-1)*2-1;
      const x0=t*(fan ? .055 : .046), y0=-.069+(fan ? .027 : .018)*t*t;
      const reach=length*(1-.64*t*t)*(.88+.11*cos(i*2.3));
      patch(hair,5,7,(u,v)=>{
        const x=x0*(1-v*v*(fan ? .28 : .75))+(u-.5)*.019*(1-v**4)+.002*sin(i*2.1)*v;
        const y=y0-v*(.029+reach)+.005*abs(u-.5);
        const z=mix(depth(x0,y0)-.005,.067+length*.16-.024*t*t,v)+.008*sin(PI*v)+.005*sin(PI*u);
        const c=locks.clone().lerp(shine,.25*(1+sin(i*1.7))*(1-v));
        return [x,y,z,shade(c,.54+.64*sin(PI*u))];
      });
    }
    for(const d of [-1,1]) patch(hair,5,14,(u,v)=>{
      const x=d*(.0009+.036*v), y=-.042-.012*v*v+.001*sin(2*PI*v)+(.5-u)*.006*(1-v*v);
      const z=depth(x,y)+.0012+.0015*sin(PI*u)+.001*v;
      return [x,y,z,shade(locks,.6+.7*sin(PI*u))];
    });
  }

  // A wrapped topknot and a pair of silk tails break up the silhouette
  // above the collar. All the cloth is bound to the existing head bone.
  if (s.hat==='ze' || s.hat==='wuguan') {
    patch(hat,64,7,(u,v,i,j)=>{
      const t=(u-.5)*PI*2, tilt=sin(t+.3)*(fan ? .006 : .001);
      const y=.047+.029*v+tilt-.019*smooth(abs(t),1,2.5);
      const r=(1+.012*sin(PI*v*3))*sqrt(1-((y-.016)/.119)**2);
      const c=s.hat==='ze'?red:navy;
      return [.090*r*sin(t),y,.106*r*cos(t)-.008,j===1||j===6?gold:shade(c,.73+.3*sin(PI*v*3))];
    });
    if (fan) patch(hat,24,9,(u,v)=>{
      const t=2*PI*u, r=sin(PI*v)**.6;
      return [.026*r*sin(t),.014+.046*v,-.112+.015*r*cos(t),shade(red,.8+.27*cos(4*t))];
    });
    // Both tails stream to the left under the same wind as the camp pennants.
    if (fan) for (const d of [-1,1]) patch(hat,8,20,(u,v,i)=>{
      const wave = 2.4*PI*v + d*.58;
      const width = (.039 + d*.006) * (1 - .42*v*v);
      const x = d*.009 + (.16 + d*.028)*v + .036*sin(wave)*v + (u-.5)*width;
      const y = .041 - (.17 - d*.047)*v + .032*sin(2*PI*v)*v + (u-.5)*v*width;
      const z = -.106 - .076*v - .043*v*v + .018*sin(wave) + .006*sin(2*PI*u);
      const edge = i===0||i===8;
      const c = edge ? shade(red,.37) : shade(red,.84+.3*sin(2*PI*u)+.15*cos(wave));
      return [x,y,z,c, (.17-.022*d)*v*v, (.117+.08*cos(wave))*v*v];
    });
  }
  if (s.hat==='ze') {
    patch(hair,36,12,(u,v)=>{
      const t=u*2*PI, r=sin(PI*v)**.68*(1+.08*cos(9*t));
      return [.043*r*sin(t),.103+v*.071,.043*r*cos(t)-.027-.009*v,shade(locks,1.7+.7*cos(9*t))];
    });
    patch(hat,32,3,(u,v,i,j)=>[.039*sin(u*2*PI),.113+.014*v,.039*cos(u*2*PI)-.029,j===1?gold:red]);
  } else if (s.hat==='wuguan' || s.hat==='helmet') {
    const helmet=s.hat==='helmet';
    patch(hat,64,12,(u,v,i,j)=>{
      const t=(u-.5)*2*PI, r=(1-v**2)**.56;
      const y=(helmet ? .024 : .073)+v*(helmet ? .114 : .082)-.017*smooth(abs(t),1,1.8)*(1-v);
      const c=j===1||i%8===0 ? gold : helmet ? C('#4b5863') : navy;
      return [(helmet ? .09 : .082)*r*sin(t),y,(helmet ? .107 : .095)*r*cos(t)-.01-v*.021,c];
    });
    if (s.plume) {
      // A small gilt brow ornament and a swept crest, seen both head-on
      // across the banquet table and in profile during the dance.
      patch(hat, 12, 8, (u,v,i,j) => {
        const span = 1 - abs(2*v - 1);
        const edge = abs(2*u - 1);
        return [(2*u-1)*.024*span,.036+.069*v,.093+.009*(1-edge)*span-.016*v,
          j < 2 || j > 6 || i < 2 || i > 10 ? gold : red];
      });
      for (let k = -3; k <= 3; k++) patch(hat, 8, 24, (u,v,i,j) => {
        const width = .022 * sin(PI*v)**.6 * (j%5===2 ? .88 : 1);
        const x = k*.013 + (.074+k*.011)*v*v + (2*u-1)*width;
        const y = .116 + (.142-.017*abs(k))*sin(v*2.45) - .019*abs(2*u-1);
        const z = -.012 - .207*v*v + .01*sin(u*PI) + .005*k;
        const dye = shade(red, (1 - abs(k)*.17) * (.8 + sin(u*PI)*.6));
        return [x,y,z, i===4 && v<.78 ? gold : dye];
      });
    }
  } else {
    const tall=s.hat==='liu';
    patch(hat,48,13,(u,v,i,j)=>{
      const t=u*PI*2, r=(1-.20*v)*(1-v**16);
      const y=.071+v*(tall ? .123 : .093)+.015*cos(t)*v;
      return [r*.076*sin(t),y,-.007-.031*v+.089*r*cos(t),j===1||j===11||i%12===0 ? gold : navy];
    });
    if (scholar) {
      // Jade tablet on the front of the cap, held by a horizontal gilt pin.
      patch(hat,10,12,(u,v,i,j)=>{
        const edge = abs(2*u-1), span = 1-abs(2*v-1);
        const c = i===0||i===10||j===0||j===12 ? gold : C('#53978b');
        return [(2*u-1)*.016*span,.072+.062*v,.086-.029*v+.007*span*(1-edge),shade(c,1.32-.6*edge)];
      });
      patch(hat,32,10,(u,v)=>{
        const r=.0024+.0038*bell(abs(u-.5)-.466,.029);
        return [(u-.5)*.202,.104+r*sin(2*PI*v),-.023+r*cos(2*PI*v),gold];
      });
    }
  }
  const out=Object.fromEntries(Object.entries(parts).map(([name,b])=>[name,b.geometry()]));
  // Use a broader wash of light across the cheeks than on the nose and lips.
  const { position, normal }=out.skin.attributes;
  const n=V(0,0,0), p=V(0,0,0);
  for (let i=0;i<skinCount;i++) {
    p.fromBufferAttribute(position,i).sub(centre);
    const softness=.49+.37*smooth(abs(p.x),.007,.024);
    p.set(p.x*1.1,p.y*.56,p.z).normalize();
    n.fromBufferAttribute(normal,i).lerp(p,softness).normalize();
    normal.setXYZ(i,n.x,n.y,n.z);
  }
  out.eyes.morphTargetsRelative=true;
  out.eyes.morphAttributes.position=[blink,talk].map(d=>new THREE.Float32BufferAttribute(d,3));
  if (fan) {
    out.hat.morphTargetsRelative = true;
    out.hat.morphAttributes.position = [new THREE.Float32BufferAttribute(flutter,3)];
  }
  return out;
}
