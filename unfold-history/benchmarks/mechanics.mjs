// Deterministic behavioral probes against the real mechanics modules. Browser-only
// rendering, audio output and device listeners are replaced at their boundaries.
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { Vector3 } from 'three';
import { Collision } from '../src/world/collide.js';
import { Player } from '../src/game/player.js';
import { Input } from '../src/game/input.js';
import { Patrols } from '../src/game/stealth.js';
import { GateFight } from '../src/game/combat.js';

const round = (v) => Number(v.toFixed(5));
const spread = (values) => Math.max(...values) - Math.min(...values);
function tick(seconds, hz, update) {
  const schedule = Array.isArray(hz) ? hz : [1 / hz];
  let elapsed = 0, i = 0;
  while (elapsed < seconds - 1e-9) {
    const dt = Math.min(schedule[i++ % schedule.length], seconds - elapsed);
    elapsed += dt;
    update(dt, elapsed);
  }
}

function actor(x = 0, z = 0) {
  return {
    pos: new Vector3(x, 0, z), yaw: 0, radius: 0.32, phase: 0, speed: 0, crouchW: 0, fall: 0,
    play(name, options) { this.action = { name, ...options }; },
    stop() { this.action = null; },
    turnTo(yaw) { this.yaw = yaw; },
    face(target) { this.yaw = Math.atan2(target.x - this.pos.x, target.z - this.pos.z); },
    walkTo(points) { this.path = points; },
  };
}

function input() {
  // Use real action/axis logic without installing browser event listeners.
  const i = Object.create(Input.prototype);
  Object.assign(i, { down: new Set(), edges: new Set(), stick: { x: 0, y: 0 }, enabled: true, stamps: {} });
  return i;
}

function controlled(collision = new Collision()) {
  const i = input(), a = actor();
  const rig = { yaw: Math.PI, follow() {}, forward: (v) => v.set(0, 0, 1) };
  const p = new Player(i, rig, collision);
  p.control(a); p.enabled = true;
  return { player: p, actor: a, input: i };
}

function sight({ x = 0, z = 8.5, crouch = 0, fires = [], shapes = [] } = {}) {
  const guard = actor(), hero = actor(x, z);
  hero.crouchW = crouch;
  // Keep a stationary watcher: these probes measure perception, not route animation.
  guard.path = [[0, 0]];
  const collision = new Collision(shapes);
  let alarms = 0, now = 0, spottedAt = null;
  const patrol = new Patrols({
    patrols: [{ actor: guard, route: [[0, 0], [0, 1]] }],
    player: { actor: hero, rig: { yaw: Math.PI } }, collision, fires,
    ui: { stealthStats() {} }, audio: { alarm() { alarms++; } },
  });
  patrol.spotted = () => { spottedAt ??= now; };
  return { patrol, hero, collision, get alarms() { return alarms; }, get spottedAt() { return spottedAt; },
    advance(seconds, hz = 60) { tick(seconds, hz, (dt) => { now += dt; patrol.update(dt); }); },
  };
}

function fightFixture() {
  const hero = actor(-13.95, -0.85), guards = [actor(-15.1, -0.85), actor(-15.1, 0.85)];
  hero.yaw = -Math.PI / 2; guards.forEach((a) => { a.yaw = Math.PI / 2; });
  const i = input(); let now = 0, warningAt = null, hurtAt = null;
  const impacts = [];
  const fight = new GateFight({
    hero, guards, input: i, cinematic: true, holdDown: true,
    rig: { shake: 0, forward: (v) => v.set(-1, 0, 0) },
    ui: { combatStats() {}, combatMsg() {} },
    audio: { tell() { warningAt ??= now; }, impact(kind) { if (kind === 'flesh') hurtAt ??= now; }, whoosh() {}, thud() {}, armor() {} },
    door: { x: -26, z: 0 }, goal: () => false,
    onImpact: (event) => impacts.push({ kind: event.kind, at: now, opened: event.opened }),
  });
  return { fight, hero, input: i, impacts, get warningAt() { return warningAt; }, get hurtAt() { return hurtAt; },
    update(dt, time) { now = time; fight.update(dt, dt); i.endFrame(); },
  };
}

function result(metrics, checks, explanation) {
  const failures = checks.filter(([ok]) => !ok).map(([, reason]) => reason);
  return { status: failures.length ? 'fail' : 'pass', metrics, details: failures.length ? `${explanation} Failed: ${failures.join('; ')}` : explanation };
}

const definitions = [
  ['controls.timestep', 'Movement remains stable across frame rates and a jittering frame schedule', () => {
    const rates = [30, 60, 120, [1 / 20, 1 / 120, 1 / 60, 1 / 90]];
    const samples = rates.map((rate) => {
      const c = controlled(); c.input.down.add('up'); c.input.down.add('sprint');
      tick(4, rate, (dt) => c.player.update(dt));
      const runningDistance = c.actor.pos.z;
      c.input.down.clear(); tick(0.6, rate, (dt) => c.player.update(dt));
      return { hz: Array.isArray(rate) ? 'jitter-20-to-120' : rate, metres: round(runningDistance), stoppingMetres: round(c.actor.pos.z - runningDistance) };
    });
    const distanceSpread = spread(samples.map((s) => s.metres));
    const stopSpread = spread(samples.map((s) => s.stoppingMetres));
    return result({ samples, distanceSpreadMetres: round(distanceSpread), stoppingSpreadMetres: round(stopSpread), distanceToleranceMetres: 0.12, stoppingToleranceMetres: 0.12 }, [
      [samples.every((s) => s.metres > 14 && s.metres < 16), '4s of sprint must move approximately 15m'],
      [distanceSpread <= 0.12, 'frame scheduling changes running distance by over 12cm'],
      [stopSpread <= 0.12, 'frame scheduling changes stopping distance by over 12cm'],
    ], 'Run 4s, then release movement for 0.6s; compare physical displacement, not frame counts.');
  }],
  ['controls.intent', 'Diagonal, analog and paused movement obey player intent', () => {
    const run = (keys, stick = { x: 0, y: 0 }) => {
      const c = controlled(); keys.forEach((key) => c.input.down.add(key)); c.input.stick = stick;
      tick(2, 60, (dt) => c.player.update(dt)); return { c, distance: c.actor.pos.length() };
    };
    const straight = run(['up']), diagonal = run(['up', 'right']), analog = run([], { x: 0, y: -0.5 });
    straight.c.player.enabled = false; const stoppedAt = straight.c.actor.pos.clone();
    tick(1, 60, (dt) => straight.c.player.update(dt));
    const pausedDisplacement = straight.c.actor.pos.distanceTo(stoppedAt);
    const diagonalRatio = diagonal.distance / straight.distance, analogRatio = analog.distance / straight.distance;
    return result({ diagonalRatio: round(diagonalRatio), analogRatio: round(analogRatio), pausedDisplacementMetres: round(pausedDisplacement) }, [
      [Math.abs(diagonalRatio - 1) < 0.001, 'diagonal input grants extra speed'],
      [Math.abs(analogRatio - 0.5) < 0.01, 'half-stick input does not produce half movement'],
      [pausedDisplacement === 0, 'disabled player changes world position'],
    ], 'Uses Input.axis and Player.update together; pause must freeze displacement even with held input.');
  }],
  ['collision.movement', 'Solid walls stop approach, allow sliding, and release when opened', () => {
    const wall = { type: 'box', x: 0, z: 2, hw: 3, hd: 0.12 };
    const c = controlled(new Collision([wall])); c.input.down.add('up');
    tick(3, 60, (dt) => c.player.update(dt)); const blockedZ = c.actor.pos.z;
    c.input.down.add('right'); tick(1, 60, (dt) => c.player.update(dt));
    const slideX = c.actor.pos.x, slideZ = c.actor.pos.z;
    wall.off = true; c.input.down.delete('right'); tick(2, 60, (dt) => c.player.update(dt));
    return result({ blockedZ: round(blockedZ), slideX: round(slideX), slideZ: round(slideZ), openedZ: round(c.actor.pos.z) }, [
      [blockedZ <= 1.57, 'actor crosses a closed wall'],
      [Math.abs(slideX) > 0.9 && slideZ <= 1.57, 'actor cannot slide along the closed wall'],
      [c.actor.pos.z > 3, 'opening the wall does not release movement'],
    ], 'A real controller approaches and slides against a wall; toggling the same collider off must reopen the route.');
  }],
  ['collision.overlap', 'Spawn overlap resolves safely, including an exact circle-center overlap', () => {
    const circle = new Collision([{ type: 'circle', x: 4, z: -3, r: 0.6 }]);
    const atCenter = circle.resolve(4, -3, 0.32);
    const nearCenter = circle.resolve(4.001, -3, 0.32);
    const box = { type: 'box', x: -8, z: 8, hw: 0.5, hd: 2, rot: Math.PI / 4 };
    const fromBox = new Collision([box]).resolve(box.x, box.z, 0.32);
    const exactClearance = Math.hypot(atCenter.x - 4, atCenter.z + 3);
    const nearClearance = Math.hypot(nearCenter.x - 4, nearCenter.z + 3);
    return result({ exactCircleClearanceMetres: round(exactClearance), nearbyCircleClearanceMetres: round(nearClearance), rotatedBoxEscapeMetres: round(Math.hypot(fromBox.x - box.x, fromBox.z - box.z)) }, [
      [Object.values(atCenter).every(Number.isFinite), 'exact overlap produces nonfinite coordinates'],
      [exactClearance >= 0.919, 'an actor spawned at a circle center remains embedded'],
      [nearClearance >= 0.919, 'a near-center overlap remains embedded'],
      [Math.hypot(fromBox.x - box.x, fromBox.z - box.z) >= 0.819, 'actor remains inside a rotated box'],
    ], 'Overlapping spawn or collision corrections must eject the actor rather than leave it trapped.');
  }],
  ['collision.sight', 'Thin, rotated and grid-boundary barriers occlude sight; low/open cover does not', () => {
    const probes = [
      { name: 'thin-canvas', shape: { type: 'box', x: 2.35, z: 0, hw: 0.05, hd: 2 }, line: [0, 0, 5, 0], expected: true },
      { name: 'rotated-wall', shape: { type: 'box', x: 0, z: 0, hw: 2, hd: 0.2, rot: Math.PI / 4 }, line: [-3, -3, 3, 3], expected: true },
      { name: 'grid-boundary', shape: { type: 'box', x: 8, z: 8, hw: 0.3, hd: 2 }, line: [5, 8, 11, 8], expected: true },
      { name: 'low-cover', shape: { type: 'box', x: 2.35, z: 0, hw: 0.3, hd: 2, low: true }, line: [0, 0, 5, 0], expected: false },
      { name: 'opened-wall', shape: { type: 'box', x: 2.35, z: 0, hw: 0.3, hd: 2, off: true }, line: [0, 0, 5, 0], expected: false },
    ].map((p) => ({ name: p.name, expected: p.expected, blocked: new Collision([p.shape]).blocked(...p.line) }));
    return result({ probes }, probes.map((p) => [p.blocked === p.expected, `${p.name} has incorrect visibility`]), 'Tests geometric visibility across actual thin canvas, rotated walls and spatial-grid boundaries.');
  }],
  ['stealth.exposure', 'Crouching, firelight and watcher orientation change detection', () => {
    const standing = sight(), crouching = sight({ crouch: 1 }), behind = sight({ z: -8.5 });
    const firelit = sight({ crouch: 1, fires: [{ pos: new Vector3(0, 0, 8.5), kind: 'brazier' }] });
    for (const s of [standing, crouching, behind, firelit]) s.advance(3);
    return result({ standingAlarms: standing.alarms, crouchingAlarms: crouching.alarms, behindAlarms: behind.alarms, firelitCrouchingAlarms: firelit.alarms }, [
      [standing.alarms === 1, 'standing in front of a watcher is not detected'],
      [crouching.alarms === 0, 'crouching in darkness fails to hide at this distance'],
      [behind.alarms === 0, 'a distant player behind the watcher is detected'],
      [firelit.alarms === 1, 'brazier light fails to expose a crouching player'],
    ], 'Same 8.5m separation and 3s observation; only stance, light or facing changes.');
  }],
  ['stealth.cover', 'Opaque cover prevents detection and lets suspicion decay', () => {
    const wall = { type: 'box', x: 0, z: 4, hw: 3, hd: 0.4 };
    const covered = sight({ shapes: [wall] }); covered.advance(4);
    const retreat = sight(); retreat.advance(0.3); const initialLevel = retreat.patrol.list[0].level;
    retreat.collision.insert({ ...wall }); retreat.advance(2);
    return result({ coveredAlarms: covered.alarms, initialSuspicion: round(initialLevel), finalSuspicion: round(retreat.patrol.list[0].level), retreatAlarms: retreat.alarms }, [
      [covered.alarms === 0, 'watcher detects through an opaque tent'],
      [initialLevel > 0, 'visible exposure did not establish suspicion'],
      [retreat.patrol.list[0].level === 0 && retreat.alarms === 0, 'retreating behind cover fails to clear suspicion'],
    ], 'A visible player gains suspicion, then newly inserted opaque cover must stop sight and allow recovery.');
  }],
  ['stealth.timestep', 'Detection timing is stable at 30, 60 and 120Hz', () => {
    const samples = [30, 60, 120].map((hz) => {
      const s = sight({ z: 6 }); s.advance(3, hz);
      return { hz, spottedSeconds: s.spottedAt === null ? null : round(s.spottedAt), alarms: s.alarms };
    });
    const times = samples.map((s) => s.spottedSeconds).filter((v) => v !== null);
    return result({ samples, spreadSeconds: times.length ? round(spread(times)) : null, toleranceSeconds: 0.05 }, [
      [samples.every((s) => s.alarms === 1 && s.spottedSeconds !== null), 'detection must fire exactly once at each frame rate'],
      [times.length === 3 && spread(times) <= 0.05, 'detection timing drifts by more than 50ms'],
    ], 'Stationary watcher and target; latency variation is limited to roughly one 30Hz frame.');
  }],
  ['combat.readability', 'A warning gives a consistent reaction window and only one guard attacks at once', () => {
    const samples = [30, 60, 120].map((hz) => {
      const e = fightFixture(); let simultaneous = 0;
      tick(3, hz, (dt, time) => {
        e.update(dt, time);
        simultaneous = Math.max(simultaneous, e.fight.guards.filter((g) => ['windup', 'attack'].includes(g.state)).length);
      });
      return { hz, warningSeconds: e.warningAt === null ? null : round(e.warningAt), reactionWindowSeconds: e.warningAt !== null && e.hurtAt !== null ? round(e.hurtAt - e.warningAt) : null, maxSimultaneousAttackers: simultaneous };
    });
    const windows = samples.map((s) => s.reactionWindowSeconds).filter((v) => v !== null);
    return result({ samples, windowSpreadSeconds: windows.length ? round(spread(windows)) : null, minimumReactionSeconds: 0.75, maximumReactionSeconds: 1.0 }, [
      [windows.length === 3 && windows.every((v) => v >= 0.75 && v <= 1), 'a warning does not leave 0.75–1.0s to react'],
      [windows.length === 3 && spread(windows) <= 0.06, 'reaction windows differ by over 60ms across frame rates'],
      [samples.every((s) => s.maxSimultaneousAttackers === 1), 'multiple cinematic guards attack simultaneously'],
    ], 'Measure actual warning-to-first-damage latency with no player response.');
  }],
  ['combat.response', 'A timely player shield input beats the thrust at every tested frame rate', () => {
    const samples = [30, 60, 120].map((hz) => {
      const e = fightFixture(); let pressed = false;
      tick(2.5, hz, (dt, time) => {
        if (!pressed && e.warningAt !== null && time >= e.warningAt + 0.18) { e.input.edges.add('bash'); pressed = true; }
        e.update(dt, time);
      });
      return { hz, pressed, firstGuardDown: e.fight.guards[0].state === 'down', health: round(e.fight.hp), shieldContacts: e.impacts.filter((i) => i.kind === 'bash').length };
    });
    return result({ samples, reactionDelaySeconds: 0.18 }, [
      [samples.every((s) => s.pressed && s.firstGuardDown), 'a timely shield input fails to stop the first attacker'],
      [samples.every((s) => s.health === 1 && s.shieldContacts === 1), 'the successful response still takes damage or duplicates contact'],
    ], 'Feed a real bash input 180ms after the warning; do not directly mark the guard defeated.');
  }],
];

export function runMechanicsBenchmarks() {
  const started = performance.now();
  const cases = definitions.map(([id, title, run]) => {
    try { return { id, title, ...run() }; }
    catch (error) { return { id, title, status: 'fail', metrics: {}, details: `${error.name}: ${error.message}` }; }
  });
  return { cases, durationMs: round(performance.now() - started) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = runMechanicsBenchmarks();
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.cases.some((c) => c.status === 'fail') ? 1 : 0;
}
