// Third-person control of whoever the story hands you (刘邦 or 樊哙).
import * as THREE from 'three';

const _f = new THREE.Vector3();

export class Player {
  constructor(input, rig, collision) {
    this.input = input;
    this.rig = rig;
    this.collision = collision;
    this.actor = null;
    this.vel = new THREE.Vector3();
    this.enabled = false;
    this.speeds = { walk: 1.7, run: 3.9, crouch: 1.05 };
    this.crouch = false;
    this.allowRun = true;
    this.allowCrouch = false;
    this.extraColliders = [];
    this.bounds = null; // optional {x0,x1,z0,z1} clamp
    this.footstep = null;
    this.stepPhase = 0;
  }

  control(actor) {
    this.actor = actor;
    actor.path = null;
    this.vel.set(0, 0, 0);
    this.rig.follow(actor);
  }

  update(dt) {
    const a = this.actor;
    if (!a) return;
    if (!this.enabled) { this.vel.multiplyScalar(Math.exp(-dt * 8)); return; }
    const inp = this.input;
    if (this.allowCrouch && inp.pressed('crouch')) this.crouch = !this.crouch;
    if (!this.allowCrouch) this.crouch = false;
    a.stance = this.crouch ? 'crouch' : 'stand';
    const ax = inp.axis();
    const fwd = this.rig.forward(_f);
    const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    const want = new THREE.Vector3().addScaledVector(fwd, ax.y).addScaledVector(right, ax.x);
    const sprint = this.allowRun && inp.held('sprint') && !this.crouch;
    const sp = (this.crouch ? this.speeds.crouch : sprint ? this.speeds.run : this.speeds.walk) * ax.mag * (this.motionScale ?? 1);
    if (want.lengthSq() > 1e-4) want.normalize().multiplyScalar(sp);
    const acc = want.lengthSq() > 0 ? 10 : 12;
    // Integrate the acceleration response over the whole step. Using the final
    // velocity for every frame made stopping distance change with refresh rate.
    const decay = Math.exp(-acc * dt), response = (1 - decay) / acc;
    const nx = a.pos.x + want.x * dt + (this.vel.x - want.x) * response;
    const nz = a.pos.z + want.z * dt + (this.vel.z - want.z) * response;
    this.vel.x = want.x + (this.vel.x - want.x) * decay;
    this.vel.z = want.z + (this.vel.z - want.z) * decay;
    const r = this.collision.resolve(nx, nz, a.radius, this.extraColliders);
    let x = r.x, z = r.z;
    if (this.bounds) { x = THREE.MathUtils.clamp(x, this.bounds.x0, this.bounds.x1); z = THREE.MathUtils.clamp(z, this.bounds.z0, this.bounds.z1); }
    a.pos.x = x; a.pos.z = z;
    const spd = Math.hypot(this.vel.x, this.vel.z);
    if (spd > 0.3 && !this.faceLock) a.turnTo(Math.atan2(this.vel.x, this.vel.z), dt, sprint ? 9 : 7);
    if (this.faceLock) a.turnTo(this.faceLock(), dt, 10);
    // footsteps from the gait phase
    if (this.footstep && spd > 0.4) {
      const ph = Math.floor(a.phase / Math.PI);
      if (ph !== this.stepPhase) { this.stepPhase = ph; this.footstep(a, spd); }
    }
  }
}
