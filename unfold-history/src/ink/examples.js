import wanbi from '../../games/wanbi/game.json' with { type: 'json' };
import taoyuan from '../../games/taoyuan/game.json' with { type: 'json' };
import fogLetter from '../../games/fog-letter/game.json' with { type: 'json' };

// The workshop and the published games share the same scenes and choices.
export const examples = [wanbi, taoyuan, fogLetter].map(({ source, art, title, role, goal, nodes }) => ({
  source, art, story: { title, role, goal, nodes },
}));
