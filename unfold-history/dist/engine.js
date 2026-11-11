export const STAT_NAMES = ['洞察', '信任', '主动权'];
export function applyChoice(state, scene, index) {
  const choice = scene.choices[index];
  if (!choice || state.pending || state.finished) return null;
  if (choice.requires && state.stats[choice.requires[0]] < choice.requires[1]) return null;
  const stats = state.stats.map((value, i) => Math.max(0, Math.min(100, value + choice.effects[i])));
  const entry = { chapter: scene.title, choice: choice.text, outcome: choice.outcome, effects: stats.map((value,i)=>value-state.stats[i]) };
  return { ...state, stats, log: [...state.log, entry], pending: true };
}
export function endingIndex(stats) {
  const total = stats.reduce((a,b)=>a+b,0);
  return total >= 215 && Math.min(...stats) >= 45 ? 0 : total >= 145 ? 1 : 2;
}
export function createState(story, role = 0) {
  return { id: globalThis.crypto?.randomUUID?.() || String(Date.now()), storyId: story.id, role, step: 0, stats: [...story.roles[role].stats], log: [], pending: false, finished: false };
}
export function validState(state, story) {
  return !!(state && story && typeof state.id === 'string' && Number.isInteger(state.role) && story.roles[state.role] && Number.isInteger(state.step) && state.step >= 0 && state.step < story.chapters.length && Array.isArray(state.stats) && state.stats.length === 3 && state.stats.every(v=>Number.isFinite(v) && v>=0 && v<=100) && Array.isArray(state.log) && state.log.length === state.step + (state.pending ? 1 : 0) && state.log.every(e=>e && typeof e.chapter==='string' && typeof e.choice==='string' && typeof e.outcome==='string' && Array.isArray(e.effects) && e.effects.length===3 && e.effects.every(Number.isFinite)) && typeof state.pending === 'boolean' && typeof state.finished === 'boolean' && (!state.finished || (state.pending && state.step===story.chapters.length-1)));
}
export function buildCustomStory({title, text, character, goal}) {
  text = text.trim(); title = title.trim(); character = character.trim(); goal = goal.trim();
  if (text.length < 80 || text.length > 10000) throw new Error('请提供 80—10,000 字的文本，让故事有足够的情境。');
  if (!title || title.length > 30 || !character || character.length > 16 || !goal || goal.length > 80) throw new Error('请填写剧本名称、角色和目标，并遵守字数限制。');
  const sentences = text.match(/[^。！？!?\n]+[。！？!?]?/g)?.map(x=>x.trim()).filter(Boolean) || [text];
  // Split long sentences as well, so every chapter has a distinct excerpt.
  const units = sentences.flatMap(s=>s.length>180 ? s.match(/[\s\S]{1,180}/g) : [s]);
  let excerpts;
  if (units.length >= 4) excerpts = Array.from({length:4},(_,i)=>units.slice(Math.floor(i*units.length/4),Math.floor((i+1)*units.length/4)).join(''));
  else excerpts = Array.from({length:4},(_,i)=>text.slice(Math.floor(i*text.length/4),Math.floor((i+1)*text.length/4)));
  const titles = ['故事的入口','风向渐变','关键抉择','落笔之时'];
  const prompts = [
    `你以${character}的身份进入了这段故事。眼前的线索还不完整，想要「${goal}」，第一步从何处开始？`,
    `事态向前推进，新的信息与你此前的判断发生碰撞。作为${character}，你需要决定如何回应。`,
    `目标「${goal}」近在眼前，但代价开始显现。旁观的余地越来越小，你必须表明立场。`,
    `故事走到最后一个关口。原文写下了它的走向，现在轮到${character}为自己的行动作出交代。`
  ];
  const optionSets = [
    [['仔细观察，厘清人物与利害',[20,0,0],'你暂缓表态，理清了各方的利害。你对原文中的局势有了更完整的把握。'],['与身边的人交换看法',[5,20,-5],'你的坦诚换来回应，但公开意图也让其他人知道了你的方向。'],['立即行动，争取先机',[-10,-5,20],'你率先采取行动，取得了主动权；尚未核实的信息仍是隐患。']],
    [['核对线索，再调整计划',[20,-5,5],'你把新线索与此前的判断对照，修正了一处疏漏。有人认为你过于谨慎。'],['说明目标，争取同行者',[0,20,5],'你明确说出了自己的目标。一位原本观望的人愿意暂时与你同行。'],['隐瞒顾虑，坚持原定计划',[-10,-10,20],'你推动计划继续前进，但未被讨论的顾虑留在了众人心中。']],
    [['用掌握的线索说服对方',[5,15,15],'你把前后的线索连在一起。清晰的解释让局面重新出现转机。',[0,65]],['以退为进，保留余地',[10,10,-5],'你选择承担眼前的损失，换得重新商议的空间。'],['不惜代价，把握此刻的机会',[-15,-20,25],'你强行推动了自己的选择。进展加快了，信任却随之流失。']],
    [['留下记录，公开你的判断',[10,10,5],'你将依据与选择一并留下。无论结果如何，他人都能理解你的来路。'],['与同行者共同承担结果',[0,20,0],'你没有独揽功劳，也没有推卸代价。彼此的承诺成为故事最后的落点。'],['把一切押在最后一次行动上',[-20,-15,25],'你押上了最后的筹码。局面被迅速推动，但许多关系已难以挽回。']]
  ];
  return {
    id:'custom-'+(globalThis.crypto?.randomUUID?.() || Date.now()), title, custom:true, source:text,
    era:'你的世界', year:'原创剧本', category:'自由叙事', tone:'ink', symbol:character.slice(0,1), difficulty:'自由',
    subtitle:goal, description:text.slice(0,48)+(text.length>48?'…':''), location:title,
    roles:[{name:character,title:'故事的亲历者',goal,stats:[50,50,50]}],
    chapters:titles.map((name,i)=>({title:name,location:title,narrative:prompts[i],excerpt:excerpts[i],speaker:'你的心声',dialogue:`我的目标是${goal}。这一次，我愿意为怎样的选择负责？`,choices:optionSets[i].map(([label,effects,outcome,requires])=>({text:label,effects,outcome,requires}))})),
    endings:[
      {title:'自成一章',label:'从容破局',text:`你以${character}的身份走完了这段故事。在洞察、信任与行动之间，你找到了自己的平衡。关于「${goal}」，你留下了一条有准备、也有人同行的路径。`},
      {title:'未完的余响',label:'得失之间',text:`你为「${goal}」作出了努力，也留下了代价。有些选择让你接近目标，有些让你重新理解它。这段故事的余响，仍将跟随${character}。`},
      {title:'另一种领悟',label:'风雨之后',text:`局势没有完全朝你的预期发展。${character}在急切与迟疑之间错过了一些机会；重读原文，你也许会找到通往「${goal}」的另一种选择。`}
    ], history:'本剧本根据你提供的原文分段，以本地规则生成通用决策与结局；不代表原文必然发生的事件。'
  };
}
