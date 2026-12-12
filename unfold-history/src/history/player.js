import { createReader, setupChrome } from '@gamify/engine/browser';
import stageStyle from '@gamify/engine/browser/stage.css';
import actorStyle from './actors.css';
import { engine } from './runtime.js';
import { actor, drawTarget } from './visuals.js';

// One presentation for the studio, offline edition and published games.
export function createHistoryPlayer(app) {
  const style = document.createElement('style');
  style.textContent = actorStyle + stageStyle;
  document.head.append(style);
  const chrome = setupChrome(app, { soundKey: 'kaijuan-sound' });
  const reader = createReader(app, chrome, { engine, actor, drawTarget, brand: '开卷' });
  return { chrome, reader };
}
