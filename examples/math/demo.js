import { createEngine, createSceneData } from '../../engine/index.js';
import { createStage, escape } from '../../engine/browser/index.js';

const sceneData = createSceneData({
  places: ['moon'], heroes: ['rover'], weather: ['stars'], characters: [], props: ['charger'],
});
const sceneFor = (story, index) => story.nodes[index].scene;
const engine = createEngine({ artworks: ['math'], defaultArt: 'math', sceneData, sceneFor });
const moon = { place: 'moon', hero: 'rover', weather: 'stars', targets: [] };
const goal = '开动小车，去补给站领取刚好够用的电量。';
const answers = [
  { expression: '3×4+2', name: '14 格', to: 1 },
  { expression: '3×4−2', name: '10 格', to: 2 },
];
const story = engine.validatePack({
  type: 'story', art: 'math', title: '月面补给站', role: '补给车', description: goal, goal,
  nodes: [
    {
      title: '还要领几格电？', text: '3 座信标各需 4 格电，车里已有 2 格。开到电池旁，领取剩下的电量。',
      scene: { ...moon, targets: answers.map(({ name }) => ({ kind: 'charger', name })) },
      choices: answers.map(({ expression, name, to }) => ({
        label: `领取 ${expression} = ${name}`, effect: `补给车领到了 ${name}电。`, to,
      })),
    },
    { title: '多领了 4 格', text: '14 + 2 = 16，比需要的 12 格多了。车里已有的电也能用，试试减法。', choices: [], scene: moon },
    { title: '三座信标都亮了！', text: '3 × 4 − 2 = 10。新领的 10 格加上车里的 2 格，一格也没浪费。', choices: [], scene: moon },
  ],
});

function actor() {
  return `<svg viewBox="0 0 90 120" fill="#eef9ff" stroke="#172342" stroke-width="4">
    <path d="M36 39 24 15"/><circle cx="24" cy="12" r="8" fill="#ffbd62"/>
    <rect x="19" y="59" width="52" height="37" rx="14" fill="#ffc15f"/>
    <rect x="5" y="29" width="80" height="49" rx="22"/>
    <rect x="19" y="37" width="59" height="33" rx="16" fill="#172342"/>
    <path stroke="#83f6d9" stroke-linecap="round" stroke-width="7" d="M41 49v9m20-9v9"/>
    <rect x="6" y="89" width="78" height="28" rx="14" fill="#677496"/>
    <circle cx="22" cy="103" r="9"/><circle cx="68" cy="103" r="9"/>
  </svg>`;
}

function drawTarget({ index }) {
  const sprite = `<svg viewBox="0 0 100 100">
    <path fill="#bbcfea" stroke="#142142" stroke-width="5" d="M35 8h30v9h31v80H4V17h31z"/>
    <rect x="8" y="22" width="84" height="46" rx="5" fill="#142142"/>
    <text x="50" y="53" text-anchor="middle" font-family="sans-serif" font-size="24" fill="#83f6d9">${escape(answers[index].expression)}</text>
    <path stroke="#278987" stroke-width="12" stroke-dasharray="14 4" d="M15 81h70"/>
  </svg>`;
  return { sprite, person: false };
}

const root = document.querySelector('main');
const game = engine.restore(story);
let dispose;
function render() {
  dispose?.();
  const { node, at } = engine.current(game);
  root.innerHTML = `<section class="stage${at === 2 ? ' lit' : ''}">
    <header aria-live="polite"><small>${escape(story.title)}</small>
      <h1>${escape(node.title)}</h1><p>${escape(node.text)}</p></header>
    </section>
    <div class="controls"></div>`;
  dispose = createStage(root, {
    scene: node.scene, node, actor, drawTarget,
    pick(index) { if (engine.choose(game, index, 'math')) render(); },
  });
  if (!node.choices.length) {
    const dock = root.querySelector('.controls');
    dock.innerHTML = '<button>再玩一次</button>';
    dock.querySelector('button').onclick = () => { engine.rewind(game); render(); };
  }
}
render();
