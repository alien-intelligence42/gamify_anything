import test from 'node:test';
import assert from 'node:assert/strict';
import { adapt, analyze } from '../src/ink/adapt.js';
import { examples } from '../src/ink/examples.js';
import { MAX_SOURCE, follow, validateStory } from '../src/history/runtime.js';

// Explore paths, not just distinct nodes. A scene reached by two different
// routes must replay both sets of choices and their immediate consequences.
function playAll(story) {
  const visited = new Set(), endings = new Set();
  function visit(at, path) {
    const { node, steps } = follow(story, path);
    assert.equal(node, story.nodes[at]);
    assert.equal(steps.length, path.length);
    assert.ok(path.length <= 6);
    visited.add(at);
    if (!node.choices.length) {
      assert.ok(path.length >= 3);
      endings.add(node.text);
      return;
    }
    assert.ok([2, 3].includes(node.choices.length));
    assert.equal(new Set(node.choices.map(c => c.to)).size, node.choices.length);
    node.choices.forEach((choice, index) => {
      assert.ok(choice.to > at && choice.to < story.nodes.length);
      assert.ok(choice.label.trim() && choice.effect.trim());
      visit(choice.to, [...path, index]);
    });
  }
  visit(0, []);
  assert.equal(visited.size, story.nodes.length);
  assert.ok(endings.size >= 3);
  return endings.size;
}

test('arbitrary short text, symbols, prose and non-Chinese text lead to playable stories', () => {
  for (const raw of ['风', '123', '🌿', '！？', '月落乌啼霜满天，江枫渔火对愁眠。', 'Alice found a key. She walked home.', '<b>字面内容</b>']) {
    const story = adapt(raw);
    assert.ok(story.nodes[0].text.includes(analyze(raw).opening));
    assert.doesNotMatch(JSON.stringify(story), /undefined|\[object Object\]/);
    playAll(story);
  }
});

test('empty and oversized input is rejected, but a full-length manuscript keeps readable Unicode excerpts', () => {
  for (const raw of ['', ' \n\t　', '夜'.repeat(MAX_SOURCE + 1)]) assert.throws(() => adapt(raw));
  const start = '雨'.repeat(53) + '🌧️天。';
  const rest = '中篇藏着一个谜。尾声只剩回音。';
  const raw = start + '雾'.repeat(MAX_SOURCE - start.length - rest.length) + rest;
  assert.equal(raw.length, MAX_SOURCE);
  const facts = analyze(raw);
  assert.ok(facts.opening.length <= 55);
  assert.ok(facts.middle.endsWith('…'));
  assert.equal(facts.closing, '尾声只剩回音。');
  const story = adapt(raw);
  // Unicode mode matches only lone surrogates, leaving valid emoji intact.
  for (const { text } of story.nodes) assert.doesNotMatch(text, /[\uD800-\uDFFF]/u);
  assert.ok(story.nodes.some(node => node.text.includes(facts.closing)));
  playAll(story);
});

test('title, explicit role and deadline take precedence over inferred settings', () => {
  const raw = '# 旧约\r\n角色：星河\r\n项羽答应三日内送来一枚玉佩。第二天风雪封路。天亮时渡船来了。';
  const facts = analyze(raw);
  assert.equal(facts.kind, 'pledge');
  assert.equal(facts.time, '三日内');
  assert.equal(facts.other, '项羽');
  const story = adapt(raw);
  assert.equal(story.title, '旧约');
  assert.equal(story.role, '星河');
  assert.match(story.goal, /玉佩/);
  assert.match(story.nodes[0].text, /三日内/);
  for (const part of [facts.opening, facts.middle, facts.closing]) {
    assert.ok(part && story.nodes.some(node => node.text.includes(part)));
  }
  const assigned = adapt('《另一封信》\n扮演：阿玲\n刘备请诸葛亮出山。');
  assert.equal(assigned.role, '阿玲');
  assert.equal(assigned.title, '另一封信');
  assert.equal(adapt('主角:宋月\n夜雨初歇。').role, '宋月');
  playAll(story);
});

test('names, places and items affect the playable choices and goals', () => {
  for (const [raw, role, place, item] of [
    ['邮差小舟在海岛寻找失去的钥匙。', '小舟', '海岛', '钥匙'],
    ['顾小白在图书馆寻找铜像。', '顾小白', '图书馆', '铜像'],
    ['一个名叫沐言的孩子在古城发现了怀表。', '沐言', '古城', '怀表'],
    ['机器人在空间站寻找氧气。', '机器人', '空间站', '氧气'],
  ]) {
    const facts = analyze(raw);
    assert.deepEqual([facts.role, facts.place, facts.item], [role, place, item]);
    const story = adapt(raw);
    assert.equal(story.role, role);
    assert.ok(story.goal.includes(item));
    assert.ok(story.nodes[0].choices.some(c => c.label.includes(item)));
    playAll(story);
  }
});

test('the three edited examples match by title or whitespace-normalized source, but edits are respected', () => {
  assert.deepEqual(examples.map(e => e.story.title), ['完璧归赵', '桃花源记', '雾海来信']);
  for (const { source, story } of examples) {
    assert.deepEqual(adapt(story.title), story);
    assert.deepEqual(adapt(source.replaceAll('。', '。\n ')), story);
    assert.notDeepEqual(adapt(source + '这一晚发生了一件意外。'), story);
    assert.equal(playAll(story), 8);
  }
});

test('allusions and descriptions select historical roles and distinct dilemmas', () => {
  for (const [raw, title, role, guest] of [
    ['刘备前去拜访诸葛亮。', '三顾茅庐', '刘备', '诸葛亮'],
    ['廉颇决定向蔺相如道歉。', '负荆请罪', '廉颇', '蔺相如'],
    ['项庄舞剑', '鸿门宴', '刘邦', '项羽'],
    ['草船借箭', '草船借箭', '诸葛亮', '周瑜'],
  ]) {
    const story = adapt(raw);
    assert.equal(story.title, title);
    assert.equal(story.role, role);
    assert.ok(story.nodes.some(n => n.text.includes(guest)));
    playAll(story);
  }
  const custom = adapt('伯牙想去拜访钟子期。');
  assert.equal(custom.role, '伯牙');
  assert.match(custom.goal, /钟子期/);
});

test('saved choice indices replay the route, allow a different ending and reject broken paths', () => {
  const story = adapt('三顾茅庐');
  assert.deepEqual(follow(story, []), { at: 0, node: story.nodes[0], steps: [] });
  const path = [1, 0, 1];
  const result = follow(story, path);
  assert.equal(result.node.choices.length, 0);
  assert.deepEqual(result.steps.map(({ node, action }) => node.choices.indexOf(action)), path);
  assert.equal(result.steps.at(-1).action.to, result.at);
  assert.deepEqual(follow(adapt('三顾茅庐'), JSON.parse(JSON.stringify(path))), result);
  const alternate = follow(story, [1, 0, 0]);
  assert.deepEqual(alternate.steps.slice(0, 2), result.steps.slice(0, 2));
  assert.notEqual(alternate.at, result.at);
  for (const broken of [[-1], [2], [0, 0.5], [null], ['0'], [...path, 0]]) {
    assert.throws(() => follow(story, broken), /选择无效/);
  }
});

// Every decision layer fans out to the same two scenes. This keeps all nodes
// reachable and isolates the path length and ending count in validation tests.
function layered(depth, endings = 3) {
  const count = 2 * depth - 1;
  const nodes = Array.from({ length: count + endings }, (_, i) => {
    const level = Math.ceil(i / 2);
    const next = 2 * level + 1;
    const width = i >= count ? 0 : level === depth - 1 ? endings : 2;
    const choices = Array.from({ length: width }, (_, j) => ({ label: '选' + j, effect: '到达' + (next + j), to: next + j }));
    return { title: '场景' + i, text: '第' + i + '幕', choices };
  });
  return { title: '合流', role: '旅人', goal: '回家', nodes };
}

test('all paths must take three to six decisions, including shortcuts and detours before a merge', () => {
  for (const depth of [3, 6]) playAll(validateStory(layered(depth)));
  for (const story of [layered(2), layered(7), layered(3, 2)]) assert.throws(() => validateStory(story));
  for (const depth of [3, 7]) {
    const story = layered(depth);
    story.nodes[0].choices.push({ label: '跳过一幕', effect: '走捷径', to: 3 });
    assert.throws(() => validateStory(story));
  }
});

test('story validation rejects malformed fields, duplicate actions, cycles, missing and orphaned nodes', () => {
  for (const mutate of [
    s => { s.title = ' '; },
    s => { s.role = '名'.repeat(21); },
    s => { s.goal = null; },
    s => { s.nodes[0].text = '字'.repeat(361); },
    s => { s.nodes[0].choices.pop(); },
    s => { s.nodes[0].choices[0].effect = ''; },
    s => { s.nodes[0].choices[0].label = ' 选1 '; },
    s => { s.nodes[0].choices[0].to = 2; },
    s => { s.nodes[1].choices[0].to = 0; },
    s => { s.nodes[1].choices[0].to = 1; },
    s => { s.nodes[1].choices[0].to = 3.5; },
    s => { s.nodes[1].choices[0].to = s.nodes.length; },
    s => { s.nodes.push({ title: '孤岛', text: '永远到不了。', choices: [] }); },
  ]) {
    const story = layered(3);
    mutate(story);
    assert.throws(() => validateStory(story), /故事结构不完整/, String(mutate));
  }
});

test('the offline variants bind actions and roles to the source and handle long deadlines', () => {
  const variants = [
    ['愚公移山', '愚公', /运土/],
    ['王羲之为了练好书法，每天都在池塘边练字。', '王羲之', /字帖/],
    ['宋人有耕者，田中有株。兔走触株，折颈而死。', '农夫', /树桩/],
    ['一位工匠决定修复老钟。', '工匠', /钟停/],
    ['秦王听说和氏璧在赵国。蔺相如带璧入秦，完璧归赵。', '蔺相如', /献璧/],
    ['曹操设宴款待刘备。', '刘备', /关印/],
    ['守塔人林岚在海岛发现一枚钥匙。', '林岚', /钥匙/],
  ];
  for (const [input, role, option] of variants) {
    const story = adapt(input);
    assert.equal(story.role, role);
    assert.ok(story.nodes[0].choices.some(c => option.test(c.label)));
    playAll(story);
  }
  for (const input of ['《 》\n春天', '孔融让梨', '一'.repeat(9000) + '天内', '角色：阿南\n三顾茅庐']) playAll(adapt(input));
  assert.equal(adapt('# 《夜色》\n角色：杨楠\n歌声响起。').title, '夜色');
  assert.equal(analyze('小明带上小狗，走过沙漠寻找泉水。').item, '泉水');
});
