import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { GateFight } from '../src/game/combat.js';

// Rendering and input devices are replaced at their boundaries. These tests run the
// real combat update, contact, knockdown, and completion logic without a WebGL context.
function actor(x, z) {
  return {
    pos: new Vector3(x, 0, z), yaw: -Math.PI / 2, radius: 0.32, fall: 0,
    play(name, options) { this.action = { name, ...options }; },
    stop() { this.action = null; },
    turnTo(yaw) { this.yaw = yaw; },
  };
}

function encounter({ positions = [[-15.1, -0.85], [-15.1, 0.85]], goal = () => false, holdDown = true } = {}) {
  const hero = actor(-13.9, -0.85);
  const guards = positions.map(([x, z]) => actor(x, z));
  const events = [], sounds = [], keys = new Set();
  let opens = 0;
  const fight = new GateFight({
    hero, guards, cinematic: true, holdDown, goal, door: { x: -26, z: 0 },
    input: { pressed: (key) => keys.has(key), axis: () => ({ x: 0, y: 0 }) },
    rig: { shake: 0, forward: (v) => v.set(-1, 0, 0) },
    ui: { combatStats() {}, combatMsg() {} },
    audio: { impact() {}, armor() {}, tell() {}, whoosh() {}, thud() { sounds.push('landing'); } },
    onImpact: (event) => events.push(event),
    onGateOpen: () => opens++,
  });
  const advance = (seconds) => {
    for (let elapsed = 0; elapsed < seconds - 1e-8; elapsed += 0.02) fight.update(0.02, 0.02);
  };
  const knockDown = (index) => {
    const target = fight.guards[index];
    // A guard has committed to a thrust; the player's shield catches the open body.
    target.state = 'windup';
    hero.pos.copy(target.a.pos).add(new Vector3(1.05, 0, 0));
    hero.yaw = -Math.PI / 2;
    assert.equal(fight.resolveHeroHit('bash'), true);
  };
  return { fight, hero, guards, events, sounds, keys, advance, knockDown, get opens() { return opens; } };
}

test('walking around the gate cannot win while either gate guard is standing', () => {
  const e = encounter({ goal: (x, z) => x < -23.8 && Math.abs(z) < 3 });
  e.hero.pos.set(-25, 0, 0);
  e.advance(0.1);
  assert.equal(e.fight.done, null, 'reaching the tent alone must not finish the encounter');
  e.knockDown(0);
  e.hero.pos.set(-25, 0, 0);
  e.advance(0.1);
  assert.equal(e.fight.done, null, 'the other gate guard still bars entry');
  e.knockDown(1);
  e.hero.pos.set(-25, 0, 0);
  e.advance(0.1);
  assert.equal(e.fight.done?.won, true);
  assert.equal(e.opens, 1);
});

test('a shield blow contacts the nearest body without striking through it', () => {
  const e = encounter({ positions: [[-15.1, 0], [-15.4, 0]] });
  e.fight.guards.forEach((g) => { g.state = 'windup'; });
  e.knockDown(0);
  const contacts = e.events.filter((event) => event.kind === 'bash');
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].target, e.guards[0]);
  assert.equal(e.fight.guards[0].state, 'down');
  assert.notEqual(e.fight.guards[1].state, 'down');
});

test('overlapping actors produce finite recoil and positions', () => {
  const e = encounter({ positions: [[-15.1, 0]] });
  e.fight.guards[0].state = 'windup';
  e.hero.pos.copy(e.guards[0].pos);
  assert.equal(e.fight.resolveHeroHit('bash'), true);
  e.advance(1);
  for (const a of [e.hero, ...e.guards]) {
    assert.ok(a.pos.toArray().every(Number.isFinite), 'a zero-distance impact must not corrupt world coordinates');
  }
  assert.equal(e.events.filter((event) => event.kind === 'ground').length, 1);
});

test('ground contact happens after the fall, and the opened gate is announced once', () => {
  const e = encounter();
  e.knockDown(0);
  e.knockDown(1);
  assert.equal(e.sounds.length, 0, 'body impact must not sound while the guard is still upright');
  e.advance(0.2);
  assert.equal(e.events.filter((event) => event.kind === 'ground').length, 0);
  e.advance(1);
  assert.equal(e.events.filter((event) => event.kind === 'ground').length, 2);
  assert.equal(e.sounds.length, 2);
  assert.equal(e.opens, 1);
  e.advance(2);
  assert.equal(e.sounds.length, 2, 'settled bodies must not repeatedly emit landing effects');
  assert.equal(e.opens, 1);
});

test('short encounters keep downed guards down while the original encounter can recover', () => {
  const held = encounter({ positions: [[-15.1, 0]], holdDown: true });
  held.knockDown(0);
  held.hero.pos.set(-25, 0, 0);
  held.advance(16);
  assert.equal(held.guards[0].fall, 1);
  assert.equal(held.fight.gateShut, false);

  const recovering = encounter({ positions: [[-15.1, 0]], holdDown: false });
  recovering.knockDown(0);
  recovering.hero.pos.set(-25, 0, 0);
  recovering.advance(16);
  assert.equal(recovering.guards[0].fall, 0);
  assert.equal(recovering.fight.gateShut, true);
});

test('holding movement during a shield blow cannot slide the planted actor sideways', () => {
  const e = encounter({ positions: [[-15.1, 0]] });
  e.hero.pos.set(-13.9, 0, 0);
  e.keys.add('bash');
  e.advance(0.02);
  e.keys.clear();
  // The player controller runs before combat and may still have residual input velocity.
  e.hero.pos.z += 0.5;
  e.advance(0.1);
  assert.ok(Math.abs(e.hero.pos.z) < 0.001);
  assert.ok(e.hero.pos.distanceTo(new Vector3(-13.9, 0, 0)) < 0.1);
});
