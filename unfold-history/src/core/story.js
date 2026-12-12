import { sceneData } from './scene.js';

// Every edge points forward. Min/max depth and reachability can therefore be
// checked in one pass, even when two branches rejoin later in the story.
export const MAX_SOURCE = 10000;

// Model and generated stories have a fixed play-length contract. Handwritten
// games can be shorter, longer or use a single action for transitions.
export function validateStory(story, { authored = false } = {}) {
  function check(ok) {
    if (!ok) throw new Error(authored ? '无效的剧情图，请检查字段、选项和节点可达性。' : '故事结构不完整，请重新生成。');
  }
  const line = (value, max) => check(typeof value === 'string' && value.trim() && value.length <= max);
  line(story?.title, 24);
  line(story.role, 20);
  line(story.goal, 80);
  const { nodes } = story;
  check(Array.isArray(nodes) && nodes.length >= (authored ? 2 : 6) && nodes.length <= (authored ? 1000 : 36));
  const min = Array(nodes.length).fill(Infinity), max = Array(nodes.length).fill(0);
  min[0] = 0;
  let endings = 0;
  for (const [i, node] of nodes.entries()) {
    check(Number.isFinite(min[i]) && (authored || max[i] <= 6));
    line(node?.title, 24);
    line(node.text, 360);
    const { choices } = node;
    check(Array.isArray(choices) && choices.length <= 3 && (authored || choices.length !== 1));
    if (node.scene !== undefined) check(sceneData(node.scene, choices.length));
    if (!choices.length) {
      check(authored || min[i] >= 3);
      endings++;
    }
    const seen = new Set(), labels = new Set();
    for (const choice of choices) {
      line(choice?.label, 50);
      line(choice.effect, 120);
      const { to } = choice;
      check(Number.isInteger(to) && to > i && to < nodes.length && !seen.has(to) && !labels.has(choice.label.trim()));
      seen.add(to);
      labels.add(choice.label.trim());
      min[to] = Math.min(min[i] + 1, min[to]);
      max[to] = Math.max(max[i] + 1, max[to]);
    }
  }
  check(endings >= (authored ? 1 : 3));
  return story;
}

// Store only the indices of chosen actions. Replaying them also reconstructs
// each prior scene, its immediate consequence, and the current ending.
export function follow(story, path) {
  let at = 0;
  const steps = [];
  for (const i of path) {
    const node = story.nodes[at];
    const action = Number.isInteger(i) && node.choices[i];
    if (!action) throw new Error('存档中的选择无效。');
    steps.push({ node, action });
    at = action.to;
  }
  return { at, node: story.nodes[at], steps };
}
