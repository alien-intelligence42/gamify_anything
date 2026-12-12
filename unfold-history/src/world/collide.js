// Ground-plane collision: the player and NPCs are circles; the world is circles and (rotated) boxes.
export class Collision {
  constructor(shapes = []) {
    this.shapes = shapes;
    this.cell = 8;
    this.grid = new Map();
    for (const s of shapes) this.insert(s);
  }
  insert(s) {
    const ext = s.type === 'circle' ? s.r : Math.hypot(s.hw, s.hd);
    const c = this.cell;
    for (let gx = Math.floor((s.x - ext) / c); gx <= Math.floor((s.x + ext) / c); gx++)
      for (let gz = Math.floor((s.z - ext) / c); gz <= Math.floor((s.z + ext) / c); gz++) {
        const k = gx * 73856093 ^ gz * 19349663;
        if (!this.grid.has(k)) this.grid.set(k, []);
        this.grid.get(k).push(s);
      }
  }
  near(x, z) {
    const c = this.cell, out = new Set();
    for (let gx = Math.floor(x / c) - 1; gx <= Math.floor(x / c) + 1; gx++)
      for (let gz = Math.floor(z / c) - 1; gz <= Math.floor(z / c) + 1; gz++) {
        const a = this.grid.get(gx * 73856093 ^ gz * 19349663);
        if (a) for (const s of a) out.add(s);
      }
    return out;
  }
  // push a circle (x, z, r) out of everything; returns corrected {x, z}
  resolve(x, z, r, extra = []) {
    for (let iter = 0; iter < 3; iter++) {
      for (const s of [...this.near(x, z), ...extra]) {
        if (s.off) continue;
        if (s.type === 'circle') {
          const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), m = s.r + r;
          if (d < m) {
            // A coincident spawn has no separating normal. Pick a stable direction
            // rather than leaving the actor embedded or dividing by zero.
            if (d > 1e-9) { x = s.x + dx / d * m; z = s.z + dz / d * m; }
            else { x = s.x + m; z = s.z; }
          }
        } else {
          const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0);
          // into box space
          let lx = (x - s.x) * c - (z - s.z) * sn, lz = (x - s.x) * sn + (z - s.z) * c;
          const px = Math.max(-s.hw, Math.min(s.hw, lx)), pz = Math.max(-s.hd, Math.min(s.hd, lz));
          let dx = lx - px, dz = lz - pz, d = Math.hypot(dx, dz);
          if (d < r) {
            if (d < 1e-6) { // centre inside: push out along the shallow axis
              const ox = s.hw - Math.abs(lx), oz = s.hd - Math.abs(lz);
              if (ox < oz) lx = Math.sign(lx || 1) * (s.hw + r); else lz = Math.sign(lz || 1) * (s.hd + r);
            } else { lx = px + dx / d * r; lz = pz + dz / d * r; }
            x = s.x + lx * c + lz * sn; z = s.z - lx * sn + lz * c;
          }
        }
      }
    }
    return { x, z };
  }
  // Sight is blocked by a positive-length intersection with a tall obstacle's
  // interior. Merely touching an edge, a tangent, or an outside endpoint is clear.
  blocked(ax, az, bx, bz) {
    const dx = bx - ax, dz = bz - az, lengthSq = dx * dx + dz * dz;
    if (lengthSq < 1e-16) return false;
    // Grid sampling only gathers candidates. Exact intersections below prevent thin
    // canvas or angled fences from disappearing between sample points.
    const candidates = new Set(), steps = Math.max(1, Math.ceil(Math.sqrt(lengthSq) / this.cell));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      for (const s of this.near(ax + dx * t, az + dz * t)) candidates.add(s);
    }
    for (const s of candidates) {
      if (s.off || s.low) continue;
      if (s.type === 'circle') {
        const ox = ax - s.x, oz = az - s.z;
        const centerT = -(ox * dx + oz * dz) / lengthSq;
        const lineX = ox + dx * centerT, lineZ = oz + dz * centerT;
        const depthSq = s.r * s.r - lineX * lineX - lineZ * lineZ;
        if (depthSq <= 1e-12) continue; // a tangent has no occluding interior
        const halfT = Math.sqrt(depthSq / lengthSq);
        if (Math.min(1, centerT + halfT) - Math.max(0, centerT - halfT) > 1e-10) return true;
      } else {
        const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0);
        const ox = (ax - s.x) * c - (az - s.z) * sn;
        const oz = (ax - s.x) * sn + (az - s.z) * c;
        const vx = dx * c - dz * sn, vz = dx * sn + dz * c;
        let enter = 0, leave = 1, clear = false;
        for (const [origin, direction, half] of [[ox, vx, s.hw], [oz, vz, s.hd]]) {
          if (Math.abs(direction) < 1e-12) {
            if (origin <= -half + 1e-10 || origin >= half - 1e-10) { clear = true; break; }
          } else {
            const a = (-half - origin) / direction, b = (half - origin) / direction;
            enter = Math.max(enter, Math.min(a, b));
            leave = Math.min(leave, Math.max(a, b));
            if (leave - enter <= 1e-10) { clear = true; break; }
          }
        }
        if (!clear && leave - enter > 1e-10) return true;
      }
    }
    return false;
  }
}
