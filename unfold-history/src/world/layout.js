// Camp plan for Hongmen (metres; +x east, +z south, y up). Everything that places things in the
// world reads from here: terrain mask, colliders, props, NPC routes, story locations.
//
//   east road ──► east gate (x 78) ─ avenue (z 0) ─ plaza ─ inner gate (x -14) ─ great tent (x -40)
//   south postern (x -52, z 58) ─► gully ─► Lishan path (the escape)

export const CAMP = { x0: -78, x1: 78, z0: -58, z1: 58 };

export const GREAT_TENT = { x: -40, z: 0, w: 28, d: 19, ridge: 8.6, eave: 3.4, door: 7 }; // door faces +x
export const INNER = { x0: -60, x1: -16, z0: -18, z1: 18, gateX: -16, gateW: 5 };   // fenced compound round the tent
export const EAST_GATE = { x: 78, z: 0, w: 7 };
export const POSTERN = { x: -52, z: 58, w: 3 };
export const WICKET = { x: -45.9, z: 18 };          // gap in the compound's south fence
export const PLAZA = { x0: -16, x1: 22, z0: -14, z1: 14 };

export const SPAWN = { x: 124, z: 1.5, yaw: -Math.PI / 2 };   // facing west, toward the camp and the sun

// soldier tents: rows north and south of the avenue
export const TENTS = (() => {
  const list = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let x = -68; x <= 66; x += 11.5) {
    for (const side of [-1, 1]) {
      for (let k = 0; k < 4; k++) {
        const z = side * (22 + k * 10);
        if (x < -10 && Math.abs(z) < 26) continue;              // inner compound and its margin
        if (x > -18 && x < 26 && Math.abs(z) < 20) continue;     // plaza
        if (x < -40 && z > 44) continue;                          // keep the postern lane open
        if (rnd() < 0.12) continue;
        list.push({ x: x + (rnd() - 0.5) * 1.6, z: z + (rnd() - 0.5) * 1.2, rot: (rnd() - 0.5) * 0.08 + (side < 0 ? 0 : Math.PI), w: 4.2 + rnd() * 0.6, d: 5.2 + rnd() * 0.8, h: 2.6 + rnd() * 0.3, seed: rnd() });
      }
    }
  }
  return list;
})();

// trampled paths (polylines with widths) — the mud is churned and puddled along them
export const PATHS = [
  { w: 6, pts: [[170, 2], [124, 1.5], [96, 0], [78, 0], [22, 0]] },
  { w: 4.5, pts: [[-16, 0], [-26, 0], [-31, 0]] },
  { w: 3, pts: [[22, 0], [24, -40], [26, -52]] },
  { w: 3, pts: [[18, 0], [16, 40], [14, 52]] },
  { w: 2.4, pts: [[-26, 2], [-30, 22], [-44, 34], [-50, 50], [-52, 58], [-55, 74], [-62, 96], [-70, 128]] },
  { w: 2.5, pts: [[60, -6], [60, -50]] },
  { w: 2.5, pts: [[-6, 14], [-8, 46]] },
];

export const BRAZIERS = [
  [70, -6], [70, 6], [14, -9], [14, 9], [-10, -12], [-10, 12], [-24, -6], [-24, 6], [40, -5], [40, 5],
  [-30, 30], [-46, 44], [30, 30], [-2, -36], [48, 38],
];
