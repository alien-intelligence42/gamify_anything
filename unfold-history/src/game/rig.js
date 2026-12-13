// Camera: an over-the-shoulder follow rig for play, and authored shots for the story.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3();
const ease = (t) => t * t * (3 - 2 * t);

export class Rig {
  constructor(camera, collision, heightAt) {
    this.camera = camera;
    this.collision = collision;
    this.heightAt = heightAt;
    this.yaw = Math.PI;       // camera orbit angle (0: camera south of target looking north)
    this.pitch = 0.12;
    this.dist = 3.3;
    this.distWant = 3.3;
    this.shoulder = 0.48;
    this.height = 1.55;
    this.target = null;       // actor
    this.mode = 'follow';
    this.shot = null;
    this.shake = 0;
    this.fov = 52;
    this.fovWant = this.followFov ?? 52;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.indoor = (x, z) => false;
  }

  // facing direction of the camera on the ground (for camera-relative movement)
  forward(out = new THREE.Vector3()) { return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); }

  setBehind(actor, pitch = 0.12) { this.yaw = actor.yaw + Math.PI; this.pitch = pitch; }

  // authored shot: from → to over dur seconds; positions and look targets are Vector3 or functions
  cut(pos, look, { fov = 45, dur = 0, to = null, lookTo = null, ease: e = true, portrait = null } = {}) {
    this.mode = 'shot';
    this.shot = { pos: pos.clone(), look: look.clone(), to: to?.clone() ?? null, lookTo: lookTo?.clone() ?? null, t: 0, dur, e, fov, portrait };
    this.fovWant = fov;
    if (!this.blend) this.fov = fov;
  }
  // a smooth move from wherever the camera is now
  glide(pos, look, { fov = 45, dur = 1.5 } = {}) {
    this.mode = 'shot';
    this.shot = { pos: this.camera.position.clone(), look: this.look.clone(), to: pos.clone(), lookTo: look.clone(), t: 0, dur, e: true };
    this.fovWant = fov;
  }
  follow(actor, { snap = false } = {}) {
    this.target = actor;
    this.mode = 'follow';
    this.shot = null;
    this.fovWant = this.followFov ?? 52;
    if (snap) this.snap = true;
  }

  update(dt, lookInput) {
    const cam = this.camera;
    const narrow = 1 - THREE.MathUtils.smoothstep(cam.aspect, 0.48, 1.22);
    if (this.mode === 'follow' && this.target) {
      if (lookInput) {
        this.yaw -= lookInput.x * 0.0024;
        this.pitch = THREE.MathUtils.clamp(this.pitch + lookInput.y * 0.0022, -0.55, 0.85);
      }
      const a = this.target;
      const inside = this.indoor(a.pos.x, a.pos.z);
      const want = this.distWant * (inside ? 0.88 : 1) * (1 + narrow * 0.23);
      this.dist = this.snap ? want : THREE.MathUtils.damp(this.dist, want, 5, dt);
      this.fovWant = (this.followFov ?? 52) + narrow * 14;
      const crouch = a.crouchW ?? 0;
      const pivot = _v.copy(a.pos).add(_w.set(0, this.height - crouch * 0.35 + (a.sitW ?? 0) * -0.5, 0));
      // shoulder offset to the right of the view
      const right = _w.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      pivot.addScaledVector(right, this.shoulder * (1 - narrow * 0.45));
      const dir = _dir.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
      // keep the boom out of walls: march along it in the ground plane
      let d = this.dist;
      if (this.collision) {
        const steps = 10;
        for (let i = 1; i <= steps; i++) {
          const t = (i / steps) * this.dist;
          const x = pivot.x + dir.x * t, z = pivot.z + dir.z * t;
          if (this.collision.blocked(pivot.x, pivot.z, x, z)) { d = Math.max(0.6, t - 0.35); break; }
        }
      }
      this.dShown = this.dShown === undefined || this.snap ? d : (d < this.dShown ? d : this.dShown + (d - this.dShown) * Math.min(1, dt * 3));
      const p = _w.copy(pivot).addScaledVector(dir, this.dShown);
      const gy = this.heightAt(p.x, p.z) + 0.35;
      if (p.y < gy) p.y = gy;
      if (inside) p.y = Math.min(p.y, 6.5);
      if (this.snap) { this.pos.copy(p); this.look.copy(pivot); this.fov = this.fovWant; this.snap = false; }
      else {
        this.pos.lerp(p, 1 - Math.exp(-dt * 16));
        this.look.lerp(pivot, 1 - Math.exp(-dt * 18));
      }
      // look a little past the pivot so the character sits low-left of centre
      cam.position.copy(this.pos);
      cam.lookAt(_v.copy(this.look).addScaledVector(dir, -2).add(_w.set(0, -0.1, 0)));
    } else if (this.shot) {
      const s = this.shot;
      s.t += dt;
      const k = s.dur > 0 ? Math.min(1, s.t / s.dur) : 1;
      const e = s.e ? ease(k) : k;
      const p = s.to ? _v.copy(s.pos).lerp(s.to, e) : _v.copy(s.pos);
      const l = s.lookTo ? _w.copy(s.look).lerp(s.lookTo, e) : _w.copy(s.look);
      if (s.portrait) {
        p.lerp(s.portrait.pos, narrow);
        l.lerp(s.portrait.look, narrow);
        this.fov = this.fovWant = THREE.MathUtils.lerp(s.fov, s.portrait.fov, narrow);
      }
      cam.position.copy(p);
      this.look.copy(l);
      this.pos.copy(p);
      cam.lookAt(l);
    }
    this.fov += (this.fovWant - this.fov) * Math.min(1, dt * 3);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    if (this.shake > 0) {
      const s = this.shake * 0.04;
      cam.position.add(_v.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s));
      cam.rotateZ((Math.random() - 0.5) * this.shake * 0.01);
      this.shake = Math.max(0, this.shake - dt * 3);
    }
  }
}
