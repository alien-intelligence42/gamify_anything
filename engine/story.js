// Save only action indices. Replay reconstructs each prior node, its
// immediate consequence, and the current node.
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

export function createStories(artworks, defaultArt, sceneData) {
  // Generated stories have bounded routes. Handwritten games can be shorter,
  // longer, or use single-action transitions.
  function validateStory(story, { authored = false } = {}) {
    function check(ok) {
      if (!ok) throw new Error(authored ? '无效的剧情图，请检查字段、选项和节点可达性。' : '故事结构不完整，请重新生成。');
    }
    const line = (value, max) => check(typeof value === 'string' && value.trim() && value.length <= max);
    line(story?.title, 24);
    line(story.role, 20);
    line(story.goal, 80);
    const { nodes } = story;
    check(Array.isArray(nodes) && nodes.length >= (authored ? 2 : 6) && nodes.length <= (authored ? 1000 : 36));
    // Forward edges let us check reachability and both depth extremes in a
    // single pass, even when branches rejoin at different depths.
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

  // Retain only playable fields. Never spread source text, drafts, or progress
  // into a published graph.
  function graph({ title, role, goal, nodes }) {
    return { title, role, goal, nodes: nodes.map(({ title, text, choices, scene }) => ({
      title, text, choices: choices.map(({ label, effect, to }) => ({ label, effect, to })),
      ...(scene === undefined ? {} : { scene: sceneData(scene, choices.length) }),
    })) };
  }

  function checkArt(art) {
    if (!artworks.includes(art)) throw Error('art 应为以下值之一 ' + artworks.join('、'));
  }

  function storyPack(story, art = defaultArt, options) {
    checkArt(art);
    validateStory(story, options);
    return { type: 'story', description: story.goal, art, ...graph(story) };
  }

  function validatePack(pack) {
    if (!pack || !['story', 'custom'].includes(pack.type)) throw Error('type 应为 story 或 custom');
    for (const [key, max] of [['title', 24], ['description', 100]]) {
      if (typeof pack[key] !== 'string' || !pack[key].trim() || pack[key].length > max) {
        throw Error(`${key} 应为 1 到 ${max} 字的文本`);
      }
    }
    checkArt(pack.art);
    if (pack.order !== undefined && !Number.isSafeInteger(pack.order)) throw Error('order 应为整数');
    if (pack.type === 'story') validateStory(pack, { authored: true });
    return pack;
  }

  return { validateStory, graph, storyPack, validatePack };
}
