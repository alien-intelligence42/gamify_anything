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
          if (d < m && d > 1e-6) { x = s.x + dx / d * m; z = s.z + dz / d * m; }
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
  // is the segment a→b blocked (for line of sight)? boxes only count if tall
  blocked(ax, az, bx, bz) {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      for (const s of this.near(x, z)) {
        if (s.off || s.low) continue;
        if (s.type === 'circle') { if (Math.hypot(x - s.x, z - s.z) < s.r) return true; }
        else {
          const c = Math.cos(s.rot || 0), sn = Math.sin(s.rot || 0);
          const lx = (x - s.x) * c - (z - s.z) * sn, lz = (x - s.x) * sn + (z - s.z) * c;
          if (Math.abs(lx) < s.hw && Math.abs(lz) < s.hd) return true;
        }
      }
    }
    return false;
  }
}
