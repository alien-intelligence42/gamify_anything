import test from 'node:test';
import assert from 'node:assert/strict';
import { Collision } from '../src/world/collide.js';

test('a thin wall blocks a long or very short crossing without depending on sample spacing', () => {
  const c = new Collision([{ type: 'box', x: 2.35, z: 0, hw: 0.05, hd: 2 }]);
  assert.equal(c.blocked(0, 0, 5, 0), true);
  assert.equal(c.blocked(2.2, 0, 2.5, 0), true);
  assert.equal(c.blocked(2.5, 0, 2.2, 0), true);
});

test('box visibility treats edge contact as clear and interior travel as blocked', () => {
  const c = new Collision([{ type: 'box', x: 0, z: 0, hw: 1, hd: 1 }]);
  assert.equal(c.blocked(-2, 1, 2, 1), false, 'a ray along the boundary does not cross the interior');
  assert.equal(c.blocked(-2, 0, -1, 0), false, 'ending at the outside wall surface is clear');
  assert.equal(c.blocked(-1, 0, -2, 0), false, 'departing away from the surface is clear');
  assert.equal(c.blocked(-1, 0, 0, 0), true, 'traveling inward from the surface is blocked');
  assert.equal(c.blocked(0, 0, 2, 0), true, 'a ray beginning inside is blocked');
  assert.equal(c.blocked(0, 0, 0, 0), false, 'a zero-length segment has no visibility span');
});

test('circle visibility rejects exact tangents but catches short interior crossings', () => {
  const c = new Collision([{ type: 'circle', x: 0, z: 0, r: 1 }]);
  assert.equal(c.blocked(-2, 1, 2, 1), false);
  assert.equal(c.blocked(-2, 0.999, 2, 0.999), true);
  assert.equal(c.blocked(-2, 0, -1, 0), false);
  assert.equal(c.blocked(-1, 0, -2, 0), false);
  assert.equal(c.blocked(-1, 0, -0.9, 0), true);
});

test('rotated walls and dynamically inserted cover participate in visibility', () => {
  const c = new Collision();
  assert.equal(c.blocked(-3, -3, 3, 3), false);
  const cover = { type: 'box', x: 0, z: 0, hw: 2, hd: 0.2, rot: Math.PI / 4 };
  c.insert(cover);
  assert.equal(c.blocked(-3, -3, 3, 3), true);
  cover.low = true;
  assert.equal(c.blocked(-3, -3, 3, 3), false);
  cover.low = false; cover.off = true;
  assert.equal(c.blocked(-3, -3, 3, 3), false);
});

test('a coincident circle overlap resolves once to a stable outside point', () => {
  const c = new Collision([{ type: 'circle', x: 4, z: -3, r: 0.6 }]);
  const once = c.resolve(4, -3, 0.32);
  const twice = c.resolve(once.x, once.z, 0.32);
  assert.ok(Math.hypot(once.x - 4, once.z + 3) >= 0.92 - 1e-9);
  assert.deepEqual(twice, once);
});
