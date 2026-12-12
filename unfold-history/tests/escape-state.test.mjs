import test from 'node:test';
import assert from 'node:assert/strict';
import { createEscapeState, transition } from '../src/trials/escape-state.js';
import { createDesktopModel, OS_LEVELS } from '../src/trials/desktop.js';
import mathData from '../src/trials/data/gsm8k.json' with { type: 'json' };
import arcData from '../src/trials/data/arc.json' with { type: 'json' };

const step = (state, action, event) => {
  const before = structuredClone(state);
  const result = transition(state, action);
  assert.deepEqual(state, before, 'transition must not mutate its input');
  if (event) assert.equal(result.event, event);
  return result.state;
};
const power = (state) => step(step(state, { type: 'pickup' }, 'pickup'), { type: 'install' }, 'install');
const solveMath = (state) => {
  const digits = mathData.levels[state.run].answer.padStart(2, '0').split('').map(Number);
  for (let index = 0; index < 2; index++) state = step(state, { type: 'dial', index, delta: digits[index] - state.digits[index] }, 'dial');
  return step(state, { type: 'launch' }, 'bridge');
};
const solveArc = (state) => {
  const expected = arcData.levels[state.run].test[0].output;
  for (let index = 0; index < 9; index++) state = step(state, { type: 'paint', index, color: expected[Math.floor(index / 3)][index % 3] }, 'paint');
  return step(state, { type: 'transmit' }, 'arc');
};
function solveDesktop(run) {
  const level = OS_LEVELS[run], desktop = createDesktopModel(level), doIt = desktop.dispatch;
  if (level.kind === 'rename') {
    doIt({ type: 'select', path: '/Desktop/todo_list_Jan_1' }); doIt({ type: 'begin-rename' });
    doIt({ type: 'rename-input', value: 'todo_list_Jan_2' }); doIt({ type: 'save-rename' });
  } else if (level.kind === 'search') {
    doIt({ type: 'change-engine' }); doIt({ type: 'engine-input', value: 'Bing' }); doIt({ type: 'save-engine' });
  } else {
    for (const fixture of level.fixtures.filter(({ path }) => path.endsWith('.jpg'))) {
      const path = fixture.path.replace('/home/user/Desktop', '/Desktop');
      doIt({ type: 'navigate', path: path.slice(0, path.lastIndexOf('/')) }); doIt({ type: 'select', path }); doIt({ type: 'copy' });
      doIt({ type: 'navigate', path: '/Desktop/cpjpg' }); doIt({ type: 'paste' });
    }
  }
  return desktop.check();
}

test('three routes expose complete evidence and distinct provenance, never test solutions', () => {
  const ids = [];
  for (let run = 0; run < 3; run++) {
    const state = createEscapeState(run);
    assert.equal(state.phase, 'power'); assert.equal(state.fuse, 'floor');
    assert.deepEqual(state.digits, [0, 0]);
    assert.deepEqual(state.arcGrid, arcData.levels[run].test[0].input);
    assert.deepEqual(state.arcClue.train, arcData.levels[run].train);
    assert.deepEqual(state.arcClue.test, arcData.levels[run].test.map(({ input }) => ({ input })));
    assert.equal(state.clue.adapted, true); assert.match(state.clue.notice, /GSM8K/);
    assert.ok(Object.isFrozen(state.clue)); assert.ok(Object.isFrozen(state.clue.lines));
    for (const source of Object.values(state.sources)) { ids.push(source.id); assert.ok(source.url.includes(source.revision)); assert.ok(source.license); }
    const serialized = JSON.stringify(state);
    assert.ok(!serialized.includes('"answer"')); assert.ok(!serialized.includes('"solution"'));
    assert.deepEqual(JSON.parse(serialized), state);
  }
  assert.equal(new Set(ids).size, 9);
  for (const run of [-1, 3, 0.5, '0', NaN]) assert.throws(() => createEscapeState(run), RangeError);
});

test('out-of-order interactions cannot bypass power, bridge, signal, desktop or physical exit', () => {
  const initial = createEscapeState();
  for (const action of [{ type: 'install' }, { type: 'dial', index: 0, delta: 7 }, { type: 'launch' }, { type: 'paint', index: 0, color: 9 }, { type: 'rotate', index: 0 }, { type: 'transmit' }, { type: 'terminal-check', result: { correct: true } }, { type: 'exit' }]) {
    assert.equal(step(initial, action, 'blocked'), initial);
  }
  let state = power(initial);
  step(state, { type: 'pickup' }, 'blocked'); step(state, { type: 'install' }, 'blocked');
  step(state, { type: 'terminal-check', result: { correct: true } }, 'blocked'); step(state, { type: 'exit' }, 'blocked');
  state = solveMath(state);
  step(state, { type: 'dial', index: 0, delta: 1 }, 'blocked'); step(state, { type: 'terminal-check', result: { correct: true } }, 'blocked');
  state = solveArc(state);
  step(state, { type: 'exit' }, 'blocked'); step(state, { type: 'paint', index: 0, color: 0 }, 'blocked');
  assert.equal(state.door, false); assert.equal(state.won, false);
});

test('every route is solvable using its real dataset answers and real desktop state', () => {
  for (let run = 0; run < 3; run++) {
    let state = solveArc(solveMath(power(createEscapeState(run))));
    assert.equal(state.phase, 'terminal'); assert.equal(state.terminal, true);
    const blank = createDesktopModel(OS_LEVELS[run]);
    step(state, { type: 'terminal-check', result: blank.check() }, 'miss');
    const result = solveDesktop(run); assert.equal(result.correct, true);
    state = step(state, { type: 'terminal-check', result }, 'door');
    assert.equal(state.phase, 'escape'); assert.equal(state.door, true); assert.equal(state.won, false);
    state = step(state, { type: 'exit' }, 'win');
    assert.equal(state.phase, 'won'); assert.equal(state.won, true);
    assert.equal(step(state, { type: 'exit' }, 'blocked'), state, 'win fires once');
  }
});

test('wrong math and one wrong ARC tile cannot open gates, and unlimited retries preserve resources', () => {
  for (let run = 0; run < 3; run++) {
    let state = power(createEscapeState(run));
    for (let i = 0; i < 20; i++) assert.equal(step(state, { type: 'launch' }, 'miss'), state);
    assert.equal(state.fuse, 'installed'); assert.equal(state.phase, 'ballast');
    state = solveMath(state);
    const answer = arcData.levels[run].test[0].output.flat();
    for (let index = 0; index < 9; index++) state = step(state, { type: 'paint', index, color: answer[index] }, 'paint');
    state = step(state, { type: 'rotate', index: 4 }, 'paint');
    for (let i = 0; i < 20; i++) assert.equal(step(state, { type: 'transmit' }, 'miss'), state);
    assert.equal(state.bridge, true); assert.equal(state.terminal, false);
    state = step(state, { type: 'rotate', index: 4, direction: -1 }, 'paint');
    state = step(state, { type: 'transmit' }, 'arc');
    assert.equal(state.phase, 'terminal');
    for (const result of [{ correct: false }, { correct: 'true' }, {}, null]) assert.equal(step(state, { type: 'terminal-check', result }, 'miss'), state);
    state = step(state, { type: 'terminal-check', result: solveDesktop(run) }, 'door');
    assert.equal(step(state, { type: 'exit' }, 'win').won, true);
  }
});

test('two decimal dials wrap independently, including the 05 answer', () => {
  let state = power(createEscapeState(2));
  state = step(state, { type: 'dial', index: 0, delta: -1 }, 'dial'); assert.deepEqual(state.digits, [9, 0]);
  state = step(state, { type: 'dial', index: 0, delta: 1 }, 'dial'); assert.deepEqual(state.digits, [0, 0]);
  state = step(state, { type: 'dial', index: 1, delta: 15 }, 'dial'); assert.deepEqual(state.digits, [0, 5]);
  assert.equal(step(state, { type: 'launch' }, 'bridge').bridge, true);
  for (const action of [{ type: 'dial', index: 2, delta: 1 }, { type: 'dial', index: -1, delta: 1 }, { type: 'dial', index: 0, delta: 0.5 }, { type: 'dial', index: 0, delta: Infinity }]) step(state, action, 'blocked');
});

test('mechanical tile rotation reaches all ten colors and rejects malformed indices or colors', () => {
  let state = solveMath(power(createEscapeState(0)));
  state = step(state, { type: 'paint', index: 8, color: 0 }, 'paint');
  const colors = new Set();
  for (let i = 0; i < 10; i++) { colors.add(state.arcGrid[2][2]); state = step(state, { type: 'rotate', index: 8 }, 'paint'); }
  assert.equal(colors.size, 10); assert.equal(state.arcGrid[2][2], 0);
  state = step(state, { type: 'rotate', index: 8, direction: -1 }, 'paint'); assert.equal(state.arcGrid[2][2], 9);
  for (const action of [{ type: 'paint', index: 9, color: 1 }, { type: 'paint', index: -1, color: 1 }, { type: 'paint', index: 1.5, color: 1 }, { type: 'paint', index: 0, color: 10 }, { type: 'paint', index: 0, color: -1 }, { type: 'paint', index: 0, color: '1' }, { type: 'rotate', index: 0, direction: 0 }, { type: 'rotate', index: 0, direction: 2 }]) assert.equal(step(state, action, 'blocked'), state);
});

test('serialized sessions resume without leaking mutations between routes or clue grids', () => {
  let state = solveMath(power(createEscapeState(1)));
  state = JSON.parse(JSON.stringify(state));
  const untouched = createEscapeState(1);
  const original = state.arcGrid[0][0];
  const changed = step(state, { type: 'rotate', index: 0 }, 'paint');
  assert.equal(state.arcGrid[0][0], original);
  assert.equal(untouched.arcGrid[0][0], original);
  assert.deepEqual(changed.arcClue.test[0].input, arcData.levels[1].test[0].input);
  assert.ok(Object.isFrozen(changed.arcClue.train));
  assert.equal(step(solveArc(changed), { type: 'terminal-check', result: solveDesktop(1) }, 'door').door, true);
});
