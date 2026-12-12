// State for the three escape-room routes. Public clues are adapted from the
// pinned GSM8K / ARC / OSWorld records; solutions remain in the source datasets.
// This is a local game model, not an OSWorld or AI benchmark evaluation.
import mathData from './data/gsm8k.json' with { type: 'json' };
import arcData from './data/arc.json' with { type: 'json' };
import osData from './data/osworld.json' with { type: 'json' };
import { judgeGrid, judgeNumber } from './logic.js';

const clone = (value) => structuredClone(value);
const CLUES = [
  { title: '升降桥 · 配重记录', unit: '个配重', lines: [
    '前一批入库了 48 个配重。',
    '后一批的数量是前一批的一半。',
    '把两批的合计数量拨入控制器，再启动升降桥。',
  ] },
  { title: '升降桥 · 供电记录', unit: '单位电量', lines: [
    '备用电源每小时消耗 12 单位电量。',
    '设备已经连续运转了 50 分钟。',
    '需要补回这段时间消耗的电量。把数值拨入控制器。',
  ] },
  { title: '升降桥 · 压力预算', unit: '单位压力', lines: [
    '开启升降桥需要 100 单位压力，主罐已有所需压力的一半。',
    '辅助罐提供 15 单位，备用罐提供辅助罐的两倍。',
    '还缺多少压力？把缺少的数值拨入控制器。',
  ] },
];

function freezeTree(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeTree(child);
    Object.freeze(value);
  }
  return value;
}

function protectClues(state) {
  freezeTree(state.clue); freezeTree(state.arcClue); freezeTree(state.sources);
  return state;
}

function sourceFor(level, dataset, family) {
  return {
    family, id: level.id, sourceId: level.sourceId || level.source.id,
    url: level.source.url,
    revision: level.source.revision || dataset.source.commit,
    license: level.source.license || dataset.source.license,
    adapted: true,
  };
}

/** One route contains one task from each dataset. No hidden answers in state. */
export function createEscapeState(run = 0) {
  if (!Number.isInteger(run) || run < 0 || run >= 3) throw new RangeError('Escape run must be 0, 1 or 2.');
  const math = mathData.levels[run], arc = arcData.levels[run], os = osData[run];
  return protectClues({
    run, phase: 'power', fuse: 'floor', digits: [0, 0], bridge: false,
    arcGrid: clone(arc.test[0].input), arcSolved: false, terminal: false, door: false, won: false,
    clue: { ...clone(CLUES[run]), adapted: true, notice: '基于 GSM8K 公开题目的情境改编；保留原题数值与运算关系。' },
    arcClue: {
      train: clone(arc.train),
      // Training outputs are visible evidence; test outputs are only read by transmit.
      test: arc.test.map(({ input }) => ({ input: clone(input) })),
    },
    sources: {
      math: sourceFor(math, mathData, 'GSM8K'),
      arc: sourceFor(arc, arcData, 'ARC-AGI-1'),
      os: sourceFor(os, {}, 'OSWorld'),
    },
  });
}

const isColor = (value) => Number.isInteger(value) && value >= 0 && value <= 9;
const validIndex = (value, size) => Number.isInteger(value) && value >= 0 && value < size;
const validGrid = (grid) => Array.isArray(grid) && grid.length === 3
  && grid.every((row) => Array.isArray(row) && row.length === 3 && row.every(isColor));
const wrap10 = (value) => ((value % 10) + 10) % 10;

/**
 * Actions: pickup, install, dial {index:0|1, delta:integer}, launch,
 * paint {index:0..8,color:0..9}, rotate {index:0..8,direction:1|-1}, transmit,
 * terminal-check {result:{correct:boolean}}, exit.
 * A miss changes no state; the host may display a brief alarm and retry at once.
 * The host supplies terminal-check only from the active desktop model's check().
 */
export function transition(state, action) {
  const blocked = () => ({ state, event: 'blocked' });
  const miss = () => ({ state, event: 'miss' });
  if (!state || !Number.isInteger(state.run) || state.run < 0 || state.run >= 3 || !action || typeof action.type !== 'string' || state.won) return blocked();
  const powered = state.fuse === 'installed';
  const atBallast = state.phase === 'ballast' && powered && state.bridge === false;
  const atSignal = state.phase === 'signal' && powered && state.bridge === true && state.arcSolved === false;
  const atTerminal = state.phase === 'terminal' && powered && state.bridge === true && state.arcSolved === true && state.terminal === true && state.door === false;
  const accept = (event, changes) => ({ state: protectClues(Object.assign(clone(state), changes)), event });
  switch (action.type) {
    case 'pickup':
      return state.phase === 'power' && state.fuse === 'floor' ? accept('pickup', { fuse: 'held' }) : blocked();
    case 'install':
      return state.phase === 'power' && state.fuse === 'held' ? accept('install', { fuse: 'installed', phase: 'ballast' }) : blocked();
    case 'dial': {
      if (!atBallast || !validIndex(action.index, 2) || !Number.isSafeInteger(action.delta)
        || !Array.isArray(state.digits) || state.digits.length !== 2 || !state.digits.every(isColor)) return blocked();
      const digits = [...state.digits]; digits[action.index] = wrap10(digits[action.index] + action.delta % 10);
      return accept('dial', { digits });
    }
    case 'launch': {
      if (!atBallast || !Array.isArray(state.digits) || state.digits.length !== 2 || !state.digits.every(isColor)) return blocked();
      const number = state.digits[0] * 10 + state.digits[1];
      return judgeNumber(number, mathData.levels[state.run].answer) ? accept('bridge', { bridge: true, phase: 'signal' }) : miss();
    }
    case 'paint':
    case 'rotate': {
      if (!atSignal || !validIndex(action.index, 9) || !validGrid(state.arcGrid)) return blocked();
      const row = Math.floor(action.index / 3), column = action.index % 3;
      let color;
      if (action.type === 'paint') {
        if (!isColor(action.color)) return blocked();
        color = action.color;
      } else {
        const direction = action.direction ?? 1;
        if (direction !== 1 && direction !== -1) return blocked();
        color = wrap10(state.arcGrid[row][column] + direction);
      }
      const arcGrid = clone(state.arcGrid); arcGrid[row][column] = color;
      return accept('paint', { arcGrid });
    }
    case 'transmit':
      if (!atSignal) return blocked();
      return judgeGrid(state.arcGrid, arcData.levels[state.run].test[0].output)
        ? accept('arc', { arcSolved: true, terminal: true, phase: 'terminal' }) : miss();
    case 'terminal-check':
      if (!atTerminal) return blocked();
      return action.result?.correct === true ? accept('door', { door: true, phase: 'escape' }) : miss();
    case 'exit':
      return state.phase === 'escape' && powered && state.bridge === true && state.arcSolved === true && state.terminal === true && state.door === true
        ? accept('win', { won: true, phase: 'won' }) : blocked();
    default:
      return blocked();
  }
}
