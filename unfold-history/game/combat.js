import * as THREE from 'three';

// Real-time melee: light combo, charged heavy, dodge with invulnerability frames,
// perfect-dodge slow motion, stamina, focus finisher, poise breaks and enemy tells.
const { clamp, lerp } = THREE.MathUtils;
const ease = t => t * t * (3 - 2 * t);
const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Times in seconds. range/arc describe the hit cone in front of the attacker.
export const MOVES = {
  light1: { wind: .14, strike: .11, recover: .24, damage: 11, range: 1.6, arc: 1.15, lunge: 2.4, stamina: 11, poise: 14, pose: 'slashR', chain: 'light2' },
  light2: { wind: .12, strike: .11, recover: .26, damage: 13, range: 1.6, arc: 1.15, lunge: 2.6, stamina: 11, poise: 16, pose: 'slashL', chain: 'light3' },
  light3: { wind: .2, strike: .13, recover: .4, damage: 20, range: 1.8, arc: .8, lunge: 4.2, stamina: 15, poise: 30, pose: 'thrust' },
  heavy: { wind: .48, strike: .15, recover: .5, damage: 30, range: 1.9, arc: 1.05, lunge: 3, stamina: 28, poise: 65, pose: 'chop' },
  finisher: { wind: .55, strike: .2, recover: .6, damage: 34, range: 2.1, arc: 1.4, lunge: 3.6, stamina: 10, poise: 999, pose: 'chop' },
  zhuangA: { wind: .52, strike: .13, recover: .28, damage: 13, range: 1.75, arc: 1.05, lunge: 3.2, pose: 'slashR', chain: 'zhuangB' },
  zhuangB: { wind: .26, strike: .13, recover: .32, damage: 14, range: 1.75, arc: 1.05, lunge: 3.2, pose: 'slashL', chain: 'zhuangC', chance: .55 },
  zhuangC: { wind: .38, strike: .14, recover: .75, damage: 18, range: 1.9, arc: .9, lunge: 4, pose: 'chop' },
  zhuangLunge: { wind: .78, strike: .16, recover: .8, damage: 22, range: 2.6, arc: .5, lunge: 9, pose: 'thrust', big: true },
  soldierThrust: { wind: .7, strike: .15, recover: .8, damage: 14, range: 2.4, arc: .55, lunge: 2.6, pose: 'thrust' },
  soldierSweep: { wind: .85, strike: .18, recover: .85, damage: 17, range: 2.3, arc: 1.7, lunge: 1.2, pose: 'slashR', big: true }
};

// Sword-arm targets: ax raises the arm forward, az swings it outward, fx bends the forearm.
const READY = { ax: -.55, az: .25, fx: -.85, twist: 0 };
const POSES = {
  slashR: { wind: { ax: -1.25, az: 1.4, fx: -.55, twist: .55 }, hit: { ax: -1.35, az: -1.05, fx: -.2, twist: -.6 } },
  slashL: { wind: { ax: -1.45, az: -1.15, fx: -.45, twist: -.6 }, hit: { ax: -1.2, az: 1.25, fx: -.3, twist: .65 } },
  thrust: { wind: { ax: -.35, az: .4, fx: -1.95, twist: .45 }, hit: { ax: -1.55, az: .05, fx: -.05, twist: -.3 } },
  chop: { wind: { ax: -2.95, az: .2, fx: -.55, twist: .15 }, hit: { ax: -.65, az: .05, fx: -.25, twist: 0 } }
};
const mixPose = (a, b, t) => ({ ax: lerp(a.ax, b.ax, t), az: lerp(a.az, b.az, t), fx: lerp(a.fx, b.fx, t), twist: lerp(a.twist, b.twist, t) });

const KINDS = {
  hero: { hp: 130, poise: 80, speed: 3.3 },
  zhuang: { hp: 230, poise: 75, speed: 2.6, keep: 1.45, moves: [['zhuangA', 3], ['zhuangLunge', 1]], cool: [.7, 1.5] },
  soldier: { hp: 85, poise: 40, speed: 2.1, keep: 1.95, moves: [['soldierThrust', 3], ['soldierSweep', 1]], cool: [1.4, 2.6] }
};

function makeTrail(scene, color) {
  const N = 20, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), alpha = new Float32Array(N * 2), idx = [];
  for (let i = 0; i < N - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { color: { value: new THREE.Color(color) } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float alpha;varying float vA;void main(){vA=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 color;varying float vA;void main(){gl_FragColor=vec4(color*vA*vA*.95,1.);}'
  }));
  mesh.frustumCulled = false; scene.add(mesh);
  const samples = [], life = .15;
  return {
    mesh,
    update(dt, base, tip, on) {
      for (const s of samples) s.age += dt;
      while (samples.length && samples[samples.length - 1].age > life) samples.pop();
      if (on) samples.unshift({ b: base.clone(), t: tip.clone(), age: 0 });
      if (samples.length > N) samples.length = N;
      for (let i = 0; i < N; i++) {
        const s = samples[Math.min(i, samples.length - 1)], a = s && i < samples.length ? 1 - s.age / life : 0;
        if (s) { s.b.toArray(pos, i * 6); s.t.toArray(pos, i * 6 + 3); }
        alpha[i * 2] = a * .25; alpha[i * 2 + 1] = a;
      }
      g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    },
    clear() { samples.length = 0; alpha.fill(0); g.attributes.alpha.needsUpdate = true; }
  };
}

function makeSparks(scene) {
  const N = 160, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), vel = [], life = new Float32Array(N);
  for (let i = 0; i < N; i++) { vel.push(new THREE.Vector3()); pos[i * 3 + 1] = -50; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
    vertexShader: 'attribute float size;varying vec3 vC;void main(){vC=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*(300./-mv.z);gl_Position=projectionMatrix*mv;}',
    fragmentShader: 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(vC*smoothstep(.5,0.,d),1.);}'
  }));
  points.frustumCulled = false; scene.add(points);
  let next = 0;
  return {
    burst(at, color, count = 24, force = 4) {
      const c = new THREE.Color(color);
      for (let k = 0; k < count; k++) {
        const i = next++ % N; life[i] = .35 + Math.random() * .35;
        pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z;
        vel[i].set(Math.random() - .5, Math.random() * .9 - .1, Math.random() - .5).normalize().multiplyScalar(force * (.4 + Math.random()));
        col[i * 3] = c.r * 3; col[i * 3 + 1] = c.g * 3; col[i * 3 + 2] = c.b * 3; size[i] = .025 + Math.random() * .035;
      }
    },
    update(dt) {
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue; life[i] -= dt;
        vel[i].y -= 9 * dt; vel[i].multiplyScalar(1 - 2.5 * dt);
        pos[i * 3] += vel[i].x * dt; pos[i * 3 + 1] += vel[i].y * dt; pos[i * 3 + 2] += vel[i].z * dt;
        const f = Math.max(0, life[i]) / .7; size[i] *= .985;
        if (life[i] <= 0) pos[i * 3 + 1] = -50;
        col[i * 3] *= .97 + f * .02; col[i * 3 + 1] *= .94; col[i * 3 + 2] *= .9;
      }
      for (const k of ['position', 'color', 'size']) g.attributes[k].needsUpdate = true;
    }
  };
}

export function createCombat({ scene, collision, obstacles, events = () => {} }) {
  const sparks = makeSparks(scene);
  let fighters = [], hero = null, active = false, ended = false, endTimer = 0, onEnd = null;
  let hitstop = 0, slowmo = 0, target = null, token = null, input = { x: 0, z: 0, run: false }, queued = null;
  const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3();

  function fighter(actor, kind, team, name) {
    const k = KINDS[kind], f = {
      actor, kind, team, name, hp: k.hp, maxHp: k.hp, poise: k.poise, maxPoise: k.poise, stamina: 100, focus: 0,
      state: 'idle', t: 0, move: null, hitSet: new Set(), facing: actor.rotation.y, vel: new THREE.Vector3(), restAt: 0,
      cool: 1 + Math.random(), strafe: Math.random() < .5 ? 1 : -1, strafeT: 0, walk: 0, lastHurt: 9,
      trail: actor.userData.weapon ? makeTrail(scene, team === 'hero' ? 0xffd38a : 0xff6a3a) : null
    };
    actor.rotation.order = 'YXZ'; actor.userData.driven = true; return f;
  }

  function start({ heroActor, heroName, foes }) {
    stop();
    hero = fighter(heroActor, 'hero', 'hero', heroName);
    fighters = [hero, ...foes.map(f => fighter(f.actor, f.kind, 'foe', f.name))];
    for (const f of fighters) { f.actor.visible = true; f.actor.rotation.x = 0; f.actor.position.y = .13; }
    for (const f of fighters) if (f.team === 'foe') f.facing = angleTo(f.actor.position, hero.actor.position);
    hero.facing = angleTo(hero.actor.position, fighters[1].actor.position);
    active = true; ended = false; endTimer = 0; hitstop = 0; slowmo = 0; token = null; queued = null; target = fighters[1];
    return new Promise(resolve => { onEnd = resolve; });
  }

  function stop() {
    for (const f of fighters) { f.trail?.clear(); f.trail?.mesh.removeFromParent(); f.actor.userData.driven = false; f.actor.rotation.x = 0; f.actor.rotation.z = 0; f.actor.userData.body.rotation.y = 0; }
    fighters = []; hero = null; active = false; onEnd = null;
  }

  const alive = () => fighters.filter(f => f.team === 'foe' && f.state !== 'dead');

  function begin(f, name) {
    const m = MOVES[name];
    if (f.team === 'hero') { if (f.stamina <= 0) { events('tired'); return false; } f.stamina -= m.stamina; f.restAt = .55; }
    f.state = 'attack'; f.move = m; f.moveName = name; f.t = 0; f.hitSet.clear(); f.chained = false;
    const foe = f.team === 'hero' ? (target && target.state !== 'dead' && f.actor.position.distanceTo(target.actor.position) < 4 ? target : null) : hero;
    if (foe) f.facing = angleTo(f.actor.position, foe.actor.position);
    if (f.team === 'foe') events(m.big ? 'tellBig' : 'tell', f);
    else events('swing', f);
    return true;
  }

  function press(action) {
    if (!active || ended || !hero || hero.state === 'dead') return;
    if (action === 'target') { const list = alive(); if (list.length) target = list[(list.indexOf(target) + 1) % list.length]; return; }
    const busy = hero.state === 'attack' || hero.state === 'dodge' || hero.state === 'hurt' || hero.state === 'stagger';
    if (busy) { queued = { action, t: .35 }; return; }
    act(action);
  }

  function act(action) {
    if (action === 'light') begin(hero, 'light1');
    else if (action === 'heavy') {
      if (hero.focus >= 1) { const pips = Math.floor(hero.focus); hero.focus -= pips; hero.finisherPips = pips; begin(hero, 'finisher'); events('focus', hero); }
      else begin(hero, 'heavy');
    } else if (action === 'dodge') {
      if (hero.stamina < 8) { events('tired'); return; }
      hero.stamina -= 22; hero.restAt = .6; hero.state = 'dodge'; hero.t = 0;
      const dir = new THREE.Vector3(input.x, 0, input.z);
      if (dir.lengthSq() < .01) dir.set(-Math.sin(hero.facing), 0, -Math.cos(hero.facing));
      hero.dodgeDir = dir.normalize(); events('dodge', hero);
    }
  }

  function chest(f, out) { return out.copy(f.actor.position).setY(1.25); }

  function tryHits(f) {
    const m = f.move, targets = f.team === 'hero' ? alive() : [hero];
    for (const other of targets) {
      if (f.hitSet.has(other) || other.state === 'dead') continue;
      const d = f.actor.position.distanceTo(other.actor.position);
      const off = Math.abs(wrap(angleTo(f.actor.position, other.actor.position) - f.facing));
      if (d > m.range + .25 || off > m.arc) continue;
      f.hitSet.add(other);
      if (other.team === 'hero' && other.state === 'dodge' && other.t < .34) {
        if (other.t < .2 && !other.perfect) { other.perfect = true; slowmo = .9; other.focus = Math.min(3, other.focus + 1); events('perfect', other); sparks.burst(chest(other, tmpA), 0xbfe3ff, 30, 3); }
        continue;
      }
      land(f, other, m);
    }
  }

  function land(attacker, victim, m) {
    let dmg = m.damage;
    if (attacker.moveName === 'finisher') dmg += 22 * (attacker.finisherPips || 1);
    victim.hp = Math.max(0, victim.hp - dmg); victim.lastHurt = 0;
    const at = chest(victim, tmpA).lerp(chest(attacker, tmpB), .3);
    const heroHit = victim.team === 'hero';
    sparks.burst(at, heroHit ? 0xff4422 : 0xffb35a, heroHit ? 18 : 26 + (m.poise > 50 ? 20 : 0), heroHit ? 3 : 4.5);
    hitstop = m.poise > 50 ? .11 : .065;
    const push = new THREE.Vector3(Math.sin(attacker.facing), 0, Math.cos(attacker.facing)).multiplyScalar(m.poise > 50 ? 4 : 2.2);
    victim.vel.copy(push);
    if (attacker.team === 'hero') attacker.focus = Math.min(3, attacker.focus + dmg / 75);
    if (victim.hp <= 0) { victim.state = 'dead'; victim.t = 0; victim.trail?.clear(); if (token === victim) token = null; events('down', victim); if (target === victim) target = alive()[0] || null; return; }
    victim.poise -= m.poise;
    if (victim.poise <= 0) { victim.poise = victim.maxPoise; victim.state = 'stagger'; victim.t = 0; if (token === victim) token = null; events('break', victim); }
    else if (victim.state !== 'attack' || heroHit) { victim.state = 'hurt'; victim.t = 0; if (token === victim) token = null; }
    events(heroHit ? 'hurt' : 'hit', victim, m);
  }

  function steer(f, dir, speed, dt) {
    const p = f.actor.position, nx = p.x + dir.x * speed * dt, nz = p.z + dir.z * speed * dt;
    if (!collision(nx, p.z)) p.x = nx; if (!collision(p.x, nz)) p.z = nz;
  }

  function separate() {
    const bodies = [...fighters.filter(f => f.state !== 'dead').map(f => f.actor), ...obstacles().filter(a => a.visible)];
    for (const f of fighters) {
      if (f.state === 'dead') continue; const p = f.actor.position;
      for (const o of bodies) {
        if (o === f.actor) continue; const dx = p.x - o.position.x, dz = p.z - o.position.z, d = Math.hypot(dx, dz);
        if (d > 0 && d < .72) { const k = (.72 - d) / d * .5; const nx = p.x + dx * k, nz = p.z + dz * k; if (!collision(nx, nz)) { p.x = nx; p.z = nz; } }
      }
    }
  }

  function think(f, dt) {
    const k = KINDS[f.kind], p = f.actor.position, hp = hero.actor.position, d = p.distanceTo(hp);
    f.facing = lerpAngle(f.facing, angleTo(p, hp), 1 - Math.exp(-6 * dt));
    const toward = new THREE.Vector3(hp.x - p.x, 0, hp.z - p.z).normalize();
    f.cool -= dt; f.strafeT -= dt; if (f.strafeT <= 0) { f.strafeT = .8 + Math.random() * 1.4; if (Math.random() < .5) f.strafe *= -1; }
    let moving = 0;
    if (d > k.keep + .7) { steer(f, toward, k.speed * (d > 4 ? 1.3 : 1), dt); moving = 1; }
    else if (d < k.keep - .4) { steer(f, toward.clone().negate(), k.speed * .6, dt); moving = .6; }
    else { steer(f, new THREE.Vector3(-toward.z, 0, toward.x).multiplyScalar(f.strafe), k.speed * .45, dt); moving = .45; }
    f.walk += dt * moving * 9;
    if (f.cool <= 0 && (!token || token === f) && d < k.keep + 1.3 && hero.state !== 'dead') {
      const pool = k.moves.flatMap(([n, w]) => Array(w).fill(n)); const pick = d > 2.1 && k.moves.some(([n]) => MOVES[n].range > 2.4) ? k.moves.find(([n]) => MOVES[n].range > 2.4)[0] : pool[Math.floor(Math.random() * pool.length)];
      token = f; begin(f, pick); f.cool = lerp(k.cool[0], k.cool[1], Math.random());
    }
  }

  function lerpAngle(a, b, t) { return a + wrap(b - a) * t; }

  function advance(f, dt) {
    f.t += dt; f.lastHurt += dt;
    const p = f.actor.position;
    f.vel.multiplyScalar(Math.exp(-7 * dt)); if (f.vel.lengthSq() > .001) steer(f, f.vel.clone().normalize(), f.vel.length(), dt);
    if (f.state === 'attack') {
      const m = f.move, end = m.wind + m.strike + m.recover;
      if (f.t > m.wind * .6 && f.t < m.wind + m.strike) steer(f, new THREE.Vector3(Math.sin(f.facing), 0, Math.cos(f.facing)), m.lunge * (f.t < m.wind ? .4 : 1), dt);
      if (f.t >= m.wind && f.t <= m.wind + m.strike) tryHits(f);
      // Chain the next hit of a combo: hero by buffered input, foes by their pattern.
      if (f.team === 'hero' && m.chain && queued?.action === 'light' && f.t > m.wind + m.strike && !f.chained) { f.chained = true; queued = null; begin(f, m.chain); return; }
      if (f.team === 'foe' && m.chain && !f.chained && f.t > m.wind + m.strike + .05) { f.chained = true; if (Math.random() < (MOVES[m.chain].chance ?? 1)) { begin(f, m.chain); return; } }
      if (f.t >= end) { f.state = 'idle'; f.move = null; if (token === f) token = null; }
    } else if (f.state === 'dodge') {
      const k = 1 - f.t / .5; steer(f, f.dodgeDir, 9 * Math.pow(Math.max(0, k), 1.6), dt);
      if (f.t >= .5) { f.state = 'idle'; f.perfect = false; }
    } else if (f.state === 'hurt') { if (f.t >= .38) f.state = 'idle'; }
    else if (f.state === 'stagger') { if (f.t >= 1.05) f.state = 'idle'; }
    else if (f.state === 'dead') { /* pose handles the fall */ }
    else if (f.team === 'foe') think(f, dt);
    p.y = .13;
  }

  function heroControl(dt) {
    const h = hero, move = new THREE.Vector3(input.x, 0, input.z);
    h.restAt -= dt; if (h.restAt <= 0) h.stamina = Math.min(100, h.stamina + 38 * dt);
    if (queued) { queued.t -= dt; if (queued.t <= 0) queued = null; }
    if (h.state === 'idle' && queued) { const q = queued; queued = null; act(q.action); }
    if (h.state !== 'idle') return;
    if (target?.state === 'dead') target = alive()[0] || null;
    const len = move.length();
    if (len > .01) { move.divideScalar(len); steer(h, move, input.run ? 4.6 : 3.3, dt); h.walk += dt * (input.run ? 13 : 10); }
    const facingGoal = target && h.actor.position.distanceTo(target.actor.position) < 7 ? angleTo(h.actor.position, target.actor.position) : len > .01 ? Math.atan2(move.x, move.z) : h.facing;
    h.facing = lerpAngle(h.facing, facingGoal, 1 - Math.exp(-12 * dt));
    h.moving = len > .01;
  }

  function pose(f, dt) {
    const a = f.actor, d = a.userData, sword = d.arms[1], off = d.arms[0];
    let p = READY, lean = 0, crouch = .18, lunge = 0, twist = 0;
    if (f.state === 'attack') {
      const m = f.move, P = POSES[m.pose];
      if (f.t < m.wind) p = mixPose(READY, P.wind, ease(f.t / m.wind));
      else if (f.t < m.wind + m.strike) p = mixPose(P.wind, P.hit, ease((f.t - m.wind) / m.strike));
      else p = mixPose(P.hit, READY, ease(clamp((f.t - m.wind - m.strike) / m.recover, 0, 1)));
      const committed = f.t > m.wind * .5 && f.t < m.wind + m.strike * 2;
      lean = committed ? .2 : .05; lunge = committed ? 1 : .35; crouch = m.pose === 'chop' && committed ? .45 : .25; twist = p.twist;
      // A slow red glint along the blade warns of every enemy strike.
      if (d.weapon?.material && f.team === 'foe') d.weapon.material.emissiveIntensity = f.t < m.wind ? (m.big ? 5 : 2.4) * ease(f.t / m.wind) : 0;
    } else if (d.weapon?.material) d.weapon.material.emissiveIntensity = 0;
    if (f.state === 'dodge') { const k = Math.sin(Math.min(1, f.t / .5) * Math.PI); lean = .5 * k; crouch = .18 + .5 * k; }
    if (f.state === 'hurt') { lean = -.28 * Math.sin(Math.min(1, f.t / .38) * Math.PI); crouch = .3; }
    if (f.state === 'stagger') { const k = Math.sin(Math.min(1, f.t / 1.05) * Math.PI); lean = -.35 * k; crouch = .18 + .45 * k; p = { ax: -.1, az: .9, fx: -.2, twist: 0 }; }
    const s = sword.s;
    sword.arm.rotation.x = lerp(sword.arm.rotation.x, p.ax, 1 - Math.exp(-30 * dt));
    sword.arm.rotation.z = lerp(sword.arm.rotation.z, p.az * s, 1 - Math.exp(-30 * dt));
    sword.fore.rotation.x = lerp(sword.fore.rotation.x, p.fx, 1 - Math.exp(-30 * dt));
    const sway = Math.sin(f.walk) * .25;
    off.arm.rotation.x = lerp(off.arm.rotation.x, d.shield ? -.95 : -.35 + sway, 1 - Math.exp(-12 * dt));
    off.arm.rotation.z = lerp(off.arm.rotation.z, d.shield ? -.55 * off.s : .2 * off.s, 1 - Math.exp(-12 * dt));
    off.fore.rotation.x = lerp(off.fore.rotation.x, d.shield ? -1.05 : -.6, 1 - Math.exp(-12 * dt));
    if (f.state === 'dead') {
      // Knees buckle first, then the body topples.
      const k = ease(Math.min(1, f.t / .75)), fall = ease(clamp((f.t - .2) / .6, 0, 1)); a.rotation.x = -1.4 * fall; a.position.y = .13 + .06 * fall; crouch = .7 * k; lean = .3 * k;
      sword.arm.rotation.z = lerp(sword.arm.rotation.z, 1.4 * s, .1); off.arm.rotation.z = lerp(off.arm.rotation.z, 1.2 * off.s, .1);
    } else {
      a.rotation.x = 0; a.position.y = .13;
    }
    d.gaitInput = { dt, crouch, lunge, lean, twist: twist * .35, armSwing: false };
    a.rotation.y = f.facing + twist * .45; a.rotation.z = 0;
    d.headPivot.rotation.y = lerp(d.headPivot.rotation.y, -twist * .3, .2);
    if (f.trail && d.weapon) {
      d.weapon.base.getWorldPosition(tmpA); d.weapon.tip.getWorldPosition(tmpB);
      const swinging = f.state === 'attack' && f.t > f.move.wind * .7 && f.t < f.move.wind + f.move.strike + .06;
      f.trail.update(dt, tmpA, tmpB, swinging);
    }
  }

  function update(dt) {
    sparks.update(dt);
    if (!active || !hero) return;
    let scale = 1; if (hitstop > 0) { hitstop -= dt; scale = .04; }
    const foeScale = slowmo > 0 ? .22 : 1; if (slowmo > 0) slowmo -= dt;
    if (!ended) heroControl(dt * scale);
    for (const f of fighters) { advance(f, dt * scale * (f.team === 'foe' ? foeScale : 1)); }
    separate();
    for (const f of fighters) pose(f, dt * scale * (f.team === 'foe' ? foeScale : 1));
    if (!ended) {
      if (hero.state === 'dead') { ended = 'lose'; endTimer = 1.8; events('lose'); }
      else if (!alive().length) { ended = 'win'; endTimer = 1.6; events('win'); }
    } else if ((endTimer -= dt) <= 0 && onEnd) { const cb = onEnd; onEnd = null; active = false; cb(ended === 'win'); }
  }

  return {
    start, stop, press, update,
    setInput(x, z, run) { input.x = x; input.z = z; input.run = run; },
    get active() { return active; },
    get hero() { return hero; },
    get target() { return target && target.state !== 'dead' ? target : alive()[0] || null; },
    get slowmo() { return slowmo > 0; },
    snapshot() {
      if (!hero) return null; const t = this.target, foes = alive();
      return { hp: hero.hp / hero.maxHp, stamina: hero.stamina / 100, focus: hero.focus, name: hero.name,
        boss: t ? { name: t.name, hp: t.hp / t.maxHp, count: foes.length } : null, slowmo: slowmo > 0, ended };
    }
  };
}
