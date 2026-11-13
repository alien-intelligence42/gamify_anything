import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newState, choose, optionsFor, addClue, dancePass, fightResult, spotted, endingOf, grade,
  serialize, deserialize, CHOICES, CLUES, ENDINGS, MAX_DANGER,
} from '../src/story/state.js';

const SEQ = ['opening', 'jue1', 'jue2', 'jue3', 'speech', 'depart'];
const clueSets = [[], ['xiangbo'], ['caowushang'], ['xiangbo', 'plot', 'caowushang', 'postern']];

function* paths(s, i = 0) {
  if (i === SEQ.length) { yield s; return; }
  for (const o of optionsFor(s, SEQ[i])) yield* paths(choose(s, SEQ[i], o.id), i + 1);
}

test('every path through every choice ends in a defined ending', () => {
  let n = 0;
  const seen = new Set();
  for (const clues of clueSets) {
    let s0 = newState();
    for (const c of clues) s0 = addClue(s0, c);
    for (const s of paths(s0)) {
      for (const evade of [true, false]) {
        let t = s;
        for (let k = 0; k < 3; k++) t = dancePass(t, evade);
        t = fightResult(t, { won: true, time: evade ? 20 : 70 });
        for (const spots of [0, 1, 3]) {
          let u = t;
          for (let k = 0; k < spots; k++) u = spotted(u);
          const e = endingOf(u);
          assert.ok(ENDINGS[e], `ending ${e}`);
          assert.ok(u.danger >= 0 && u.danger <= MAX_DANGER);
          if (u.danger >= MAX_DANGER || spots >= 3) assert.equal(e, 'captured');
          seen.add(e);
          assert.ok(['甲', '乙', '丙', '—'].includes(grade(u)));
          n++;
        }
      }
    }
  }
  assert.ok(n > 1000, `explored ${n} paths`);
  assert.deepEqual([...seen].sort(), ['captured', 'escape', 'narrow']);
});

test('the historical path escapes cleanly with a top grade', () => {
  let s = newState();
  for (const c of Object.keys(CLUES)) s = addClue(s, c);
  s = choose(s, 'opening', 'humble');
  s = choose(s, 'jue1', 'praise');
  s = choose(s, 'jue2', 'kin');
  s = choose(s, 'jue3', 'pour');
  for (let k = 0; k < 3; k++) s = dancePass(s, true);
  s = fightResult(s, { won: true, time: 25 });
  s = choose(s, 'speech', 'history');
  s = choose(s, 'depart', 'go');
  assert.equal(endingOf(s), 'escape');
  assert.equal(grade(s), '甲');
});

test('clue-gated options are hidden until the clue is found', () => {
  const s = newState();
  assert.ok(!optionsFor(s, 'opening').some((o) => o.id === 'informer'));
  assert.ok(optionsFor(addClue(s, 'caowushang'), 'opening').some((o) => o.id === 'informer'));
  assert.throws(() => choose(s, 'opening', 'informer'));
  // a gated option with a fallback stays visible but misfires without the clue
  const kin = choose(s, 'jue2', 'kin');
  const kinWith = choose(addClue(s, 'xiangbo'), 'jue2', 'kin');
  assert.ok(kin.danger > s.danger && kinWith.danger < s.danger);
});

test('reckless choices can end the feast early', () => {
  let s = newState();
  s = choose(s, 'opening', 'claim');
  s = choose(s, 'jue1', 'question');
  s = choose(s, 'jue2', 'leave');
  assert.equal(s.captured, true);
  assert.equal(endingOf(s), 'captured');
});

test('losing the gate fight costs danger, retries are counted', () => {
  let s = newState();
  const d0 = s.danger;
  s = fightResult(s, { won: false, time: 30 });
  assert.equal(s.fight.tries, 1);
  assert.ok(s.danger > d0);
  s = fightResult(s, { won: true, time: 20 });
  assert.equal(s.fight.won, true);
  assert.equal(s.fight.tries, 2);
});

test('saves round-trip and reject garbage', () => {
  let s = addClue(newState(), 'plot');
  s = choose(s, 'opening', 'humble');
  const back = deserialize(serialize(s));
  assert.deepEqual(back.clues, ['plot']);
  assert.equal(back.picks.opening, 'humble');
  assert.equal(deserialize('{"v":1}'), null);
  assert.equal(deserialize('not json'), null);
  assert.deepEqual(deserialize(JSON.stringify({ ...s, clues: ['plot', 'bogus'] })).clues, ['plot']);
});

test('every option has text and a label', () => {
  for (const [id, c] of Object.entries(CHOICES)) {
    assert.ok(c.prompt, id);
    for (const o of c.options) assert.ok(o.label && o.text, `${id}/${o.id}`);
  }
});
