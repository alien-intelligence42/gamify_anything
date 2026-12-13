import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { Actor } from '../src/actors/actor.js';
import { CAST } from '../src/actors/cast.js';
import { Rig } from '../src/game/rig.js';

test('all costumes and face shapes have valid geometry, including expression targets', () => {
  for (const spec of Object.values(CAST)) {
    const { meshes } = new Actor(spec).body;
    for (const { geometry } of meshes) {
      const { position, normal } = geometry.attributes;
      assert.ok(position.count > 0, spec.id);
      for (const attr of [position, normal, ...(geometry.morphAttributes.position ?? [])]) {
        assert.equal(attr.count, position.count, spec.id);
        assert.ok(attr.array.every(Number.isFinite), spec.id);
      }
      if (geometry.index) assert.ok(geometry.index.array.every(i => i < position.count), spec.id);
    }
  }
});

test('characters sharing a model can blink and speak independently', () => {
  const a = new Actor(CAST.fankuai).body;
  const b = new Actor(CAST.fankuai).body;
  const face = body => body.meshes.find(mesh => mesh.morphTargetInfluences?.length === 2);
  assert.equal(face(a).geometry, face(b).geometry);
  const [blink, speech] = face(a).geometry.morphAttributes.position;
  assert.ok(blink.array.some(Boolean) && speech.array.some(Boolean));
  assert.notDeepEqual(blink.array, speech.array);
  a.setExpression(1, 0.5);
  assert.deepEqual(face(a).morphTargetInfluences, [1, 0.5]);
  assert.deepEqual(face(b).morphTargetInfluences, [0, 0]);
});

test('the legs keep alternating at full crouch', () => {
  const actor = new Actor(CAST.liubang);
  actor.stance = 'crouch';
  actor.crouchW = 1;
  actor.phase = 0;
  const separation = [];
  for (let i = 0; i < 90; i++) {
    actor.pos.z += 1 / 60;
    actor.update(1 / 60);
    actor.group.updateMatrixWorld(true);
    const foot = side => new Vector3().setFromMatrixPosition(actor.bones['foot' + side].matrixWorld);
    separation.push(foot('L').z - foot('R').z);
  }
  assert.ok(Math.min(...separation) < -0.2 && Math.max(...separation) > 0.2);
});

test('the follow camera fits the full player on desktop and portrait screens', () => {
  for (const aspect of [1280 / 800, 390 / 844]) {
    const camera = new PerspectiveCamera(52, aspect, 0.08, 4000);
    const rig = new Rig(camera, null, () => 0);
    const actor = { pos: new Vector3(), yaw: 0 };
    rig.setBehind(actor, 0.1);
    rig.distWant = 3.05;
    rig.followFov = 51;
    rig.height = 1.42;
    rig.shoulder = 0.55;
    rig.follow(actor, { snap: true });
    rig.update(1 / 60);
    camera.updateMatrixWorld();
    for (const x of [-0.29, 0.29]) {
      for (const y of [0, 1.95]) {
        const p = new Vector3(x, y, 0).project(camera);
        assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && Math.abs(p.z) < 1, String(aspect));
      }
    }
  }
});
