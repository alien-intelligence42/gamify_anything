// Playable adaptations of pinned OSWorld tasks. See data/OSWORLD-SOURCES.md.
// This module never reads real files or changes the host browser's preferences.
import levels from './data/osworld.json' with { type: 'json' };

export const OS_LEVELS = levels;
const ROOT = '/Desktop';
const clone = (value) => structuredClone(value);
const basename = (path) => path.slice(path.lastIndexOf('/') + 1);
const parent = (path) => path.slice(0, path.lastIndexOf('/'));
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function initialState(level) {
  const files = { [ROOT]: { type: 'directory', identity: 'desktop' } };
  const directory = (path) => {
    if (files[path]) return;
    directory(parent(path));
    files[path] = { type: 'directory', identity: `directory:${path}` };
  };
  if (level.kind === 'rename') {
    for (const name of ['todo_list_Jan_1', 'Documents', 'Downloads']) directory(`${ROOT}/${name}`);
  }
  if (level.kind === 'copy') {
    directory(`${ROOT}/cpjpg`);
    for (const fixture of level.fixtures) {
      const path = fixture.path.replace('/home/user/Desktop', ROOT);
      directory(parent(path));
      files[path] = { type: 'file', identity: `fixture:${path}`, content: `simulated-image:${basename(path)}` };
    }
  }
  return {
    levelId: level.id, kind: level.kind, window: null, files, location: ROOT,
    selected: [], clipboard: null, rename: null, status: '工作区已就绪。点击应用开始操作。',
    browser: { page: 'newtab', menu: false, engine: 'Google', draftEngine: 'Google', engineDialog: false, query: '', lastSearch: null },
  };
}

/** Pure in-memory state machine, shared by the UI and regression tests. */
export function createDesktopModel(level) {
  if (!OS_LEVELS.some((item) => item.id === level?.id && item.kind === level.kind)) throw new Error('Unknown OSWorld level');
  let state = initialState(level);
  const original = clone(state.files);
  const visible = () => Object.keys(state.files).filter((path) => parent(path) === state.location);
  const say = (message) => { state.status = message; };
  const closeModal = () => { state.rename = null; state.browser.engineDialog = false; };
  function dispatch(action) {
    const { type } = action;
    if (type === 'open-app') {
      if (!['files', 'browser'].includes(action.app)) return;
      state.window = action.app; closeModal();
      say(action.app === 'files' ? '文件管理器已打开。' : '浏览器已打开。');
    } else if (type === 'close-app') {
      state.window = null; closeModal(); state.browser.menu = false;
    } else if (type === 'navigate') {
      if (state.files[action.path]?.type !== 'directory') return;
      state.location = action.path; state.selected = []; state.rename = null;
      say(`${action.path.replace(ROOT, '桌面')} · ${visible().length} 个项目`);
    } else if (type === 'select') {
      if (!visible().includes(action.path)) return;
      state.selected = state.selected.includes(action.path) ? state.selected.filter((p) => p !== action.path) : [...state.selected, action.path];
      say(`已选择 ${state.selected.length} 个项目。`);
    } else if (type === 'select-all') {
      state.selected = state.selected.length === visible().length ? [] : visible();
      say(`已选择 ${state.selected.length} 个项目。`);
    } else if (type === 'copy' || type === 'cut') {
      if (!state.selected.length) { say('先选择要操作的文件。'); return; }
      if (state.selected.some((p) => state.files[p]?.type !== 'file')) { say('请打开文件夹，再选择里面的文件。'); return; }
      state.clipboard = { mode: type, entries: state.selected.map((path) => ({ path, file: clone(state.files[path]) })) };
      say(`${state.selected.length} 个文件已${type === 'copy' ? '复制' : '剪切'}，前往目标文件夹后粘贴。`);
    } else if (type === 'paste') {
      if (!state.clipboard?.entries.length) { say('剪贴板为空。请先复制文件。'); return; }
      const targets = state.clipboard.entries.map(({ path }) => `${state.location}/${basename(path)}`);
      if (targets.some((path) => state.files[path])) { say('目标位置已有同名项目。请先移除重复文件或选择其他文件夹。'); return; }
      for (const [index, entry] of state.clipboard.entries.entries()) {
        state.files[targets[index]] = clone(entry.file);
        if (state.clipboard.mode === 'cut') delete state.files[entry.path];
      }
      state.selected = targets;
      say(`已粘贴 ${targets.length} 个文件。`);
      if (state.clipboard.mode === 'cut') state.clipboard = null;
    } else if (type === 'delete') {
      if (!state.selected.length) { say('先选择要移除的文件。'); return; }
      if (state.selected.some((p) => state.files[p]?.type !== 'file')) { say('此工作区只允许移除文件。'); return; }
      for (const path of state.selected) delete state.files[path];
      say(`已移除 ${state.selected.length} 个文件。`); state.selected = [];
    } else if (type === 'begin-rename') {
      if (state.selected.length !== 1) { say('请只选择一个项目再重命名。'); return; }
      state.rename = { path: state.selected[0], value: basename(state.selected[0]) };
    } else if (type === 'rename-input') {
      if (state.rename) state.rename.value = String(action.value);
    } else if (type === 'save-rename') {
      if (!state.rename) return;
      const { path, value } = state.rename;
      if (!value || value === '.' || value === '..' || /[/\\\0]/.test(value)) { say('请输入有效名称，不能包含斜杠。'); return; }
      const destination = `${parent(path)}/${value}`;
      if (destination !== path && state.files[destination]) { say('此位置已有同名项目。'); return; }
      const descendants = Object.keys(state.files).filter((p) => p === path || p.startsWith(`${path}/`));
      const moved = descendants.map((p) => [destination + p.slice(path.length), state.files[p]]);
      for (const p of descendants) delete state.files[p];
      for (const [p, file] of moved) state.files[p] = file;
      state.selected = [destination]; state.rename = null; say(`名称已保存为 ${value}。`);
    } else if (type === 'browser-menu') {
      state.browser.menu = !state.browser.menu;
    } else if (type === 'browser-page') {
      if (!['newtab', 'settings', 'search-engine'].includes(action.page)) return;
      state.browser.page = action.page; state.browser.menu = false; state.browser.engineDialog = false;
    } else if (type === 'change-engine') {
      state.browser.engineDialog = true; state.browser.draftEngine = state.browser.engine;
    } else if (type === 'engine-input') {
      if (state.browser.engineDialog && ['Google', 'Bing', 'DuckDuckGo', 'Yahoo'].includes(action.value)) state.browser.draftEngine = action.value;
    } else if (type === 'save-engine') {
      if (!state.browser.engineDialog) return;
      state.browser.engine = state.browser.draftEngine; state.browser.engineDialog = false;
      say(`默认搜索引擎已保存为 ${state.browser.engine}。`);
    } else if (type === 'search-input') {
      state.browser.query = String(action.value);
    } else if (type === 'search') {
      if (!state.browser.query.trim()) { say('请输入搜索内容。'); return; }
      state.browser.lastSearch = { engine: state.browser.engine, query: state.browser.query.trim() };
      say(`已使用 ${state.browser.engine} 搜索。此处为本地演示结果。`);
    } else if (type === 'cancel') {
      closeModal(); state.browser.menu = false;
    }
  }
  function check() {
    if (level.kind === 'search') return state.browser.engine === 'Bing'
      ? { correct: true, message: '默认搜索引擎已保存为 Bing。重新打开浏览器后设置仍然有效。' }
      : { correct: false, message: state.browser.engineDialog && state.browser.draftEngine === 'Bing' ? '已经选中 Bing，还需要保存更改。' : '浏览器的默认搜索引擎还不是 Bing。' };
    if (level.kind === 'rename') {
      const oldPath = `${ROOT}/todo_list_Jan_1`, newPath = `${ROOT}/todo_list_Jan_2`;
      const correct = !state.files[oldPath] && state.files[newPath]?.identity === original[oldPath].identity && state.files[newPath]?.type === 'directory';
      return { correct, message: correct ? '原文件夹已成功改名，目录身份保留。' : '还没有把原文件夹的名称保存为 todo_list_Jan_2。' };
    }
    const sourcePaths = Object.keys(original).filter((p) => original[p].type === 'file' && p.endsWith('.jpg'));
    const targetPaths = Object.keys(state.files).filter((p) => parent(p) === `${ROOT}/cpjpg`);
    const originalsIntact = sourcePaths.every((p) => state.files[p]?.identity === original[p].identity && state.files[p]?.content === original[p].content);
    if (!originalsIntact) return { correct: false, message: '需要复制照片并保留原件。部分原文件已被移动或移除。' };
    const copied = sourcePaths.filter((p) => {
      const file = state.files[`${ROOT}/cpjpg/${basename(p)}`];
      return file?.type === 'file' && file.identity === original[p].identity && file.content === original[p].content;
    }).length;
    const extras = targetPaths.filter((p) => !sourcePaths.some((source) => basename(source) === basename(p)));
    if (extras.length) return { correct: false, message: 'cpjpg 中混入了其他项目。请只保留从 photos 复制的 JPG 文件。' };
    return { correct: copied === sourcePaths.length, message: copied === sourcePaths.length ? `全部 ${copied} 张 JPG 已复制到 cpjpg，原件完整保留。` : `cpjpg 已有 ${copied}/${sourcePaths.length} 张所需 JPG。继续检查 photos 的子文件夹。` };
  }
  return { dispatch, check, getState: () => clone(state), reset: () => { state = initialState(level); } };
}

const folderIcon = '<svg viewBox="0 0 48 40" aria-hidden="true"><path fill="#e5ad51" d="M3 8a4 4 0 0 1 4-4h12l5 5h17a4 4 0 0 1 4 4v21H3Z"/><path fill="#f2c56f" d="M3 15h42v19a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/></svg>';
const imageIcon = '<svg viewBox="0 0 48 40" aria-hidden="true"><rect x="3" y="2" width="42" height="36" rx="4" fill="#d1e7ed"/><circle cx="34" cy="12" r="5" fill="#efbc68"/><path d="m3 33 13-18 12 12 6-7 11 15v3H3Z" fill="#5e8f82"/></svg>';

/** Mount one isolated task. The caller owns progress and the submit/check button. */
export function mountDesktop(container, level, { onChange = () => {} } = {}) {
  const model = createDesktopModel(level);
  const root = document.createElement('section');
  root.className = 'desktop-sim'; root.setAttribute('aria-label', 'OSWorld 模拟桌面');
  container.append(root);
  let destroyed = false;
  const button = (label, action, extra = '') => `<button type="button" data-action="${action}" ${extra}>${label}</button>`;
  const announce = () => onChange(model.getState());
  function filesView(state) {
    const entries = Object.keys(state.files).filter((p) => parent(p) === state.location).sort((a, b) => (state.files[a].type === 'directory' ? 0 : 1) - (state.files[b].type === 'directory' ? 0 : 1) || a.localeCompare(b));
    const crumbs = state.location.split('/').filter(Boolean);
    return `<div class="desktop-sim-filebar">${button('↑ 上一级', 'up', state.location === ROOT ? 'disabled' : '')}<nav aria-label="文件位置">${crumbs.map((part, i) => button(esc(i ? part : '桌面'), 'navigate', `data-path="/${esc(crumbs.slice(0, i + 1).join('/'))}"`)).join('<span aria-hidden="true">/</span>')}</nav></div>
      <div class="desktop-sim-toolbar" role="group" aria-label="文件操作">${button('全选', 'select-all')}${button('复制', 'copy', state.selected.length ? '' : 'disabled')}${button('剪切', 'cut', state.selected.length ? '' : 'disabled')}${button('粘贴', 'paste', state.clipboard ? '' : 'disabled')}${button('重命名', 'begin-rename', state.selected.length === 1 ? '' : 'disabled')}${button('移除', 'delete', state.selected.length ? '' : 'disabled')}</div>
      <div class="desktop-sim-filebody"><aside aria-label="常用位置">${button('▣ 桌面', 'navigate', `data-path="${ROOT}"`)}${level.kind === 'copy' ? `${button('▰ photos', 'navigate', `data-path="${ROOT}/photos"`)}${button('▰ cpjpg', 'navigate', `data-path="${ROOT}/cpjpg"`)}` : ''}<small>工作区<br>仅当前关卡</small></aside>
      <div class="desktop-sim-filelist" tabindex="-1" aria-label="文件列表">${entries.length ? entries.map((path) => `<div class="desktop-sim-file ${state.selected.includes(path) ? 'is-selected' : ''}"><input type="checkbox" data-select="${esc(path)}" aria-label="选择 ${esc(basename(path))}" ${state.selected.includes(path) ? 'checked' : ''}><span class="desktop-sim-fileicon">${state.files[path].type === 'directory' ? folderIcon : imageIcon}</span>${state.files[path].type === 'directory' ? button(esc(basename(path)), 'navigate', `data-path="${esc(path)}" title="打开 ${esc(basename(path))}"`) : `<span class="desktop-sim-filename" title="${esc(basename(path))}">${esc(basename(path))}</span>`}<small>${state.files[path].type === 'directory' ? '文件夹' : path.endsWith('.jpg') ? 'JPG 图像' : 'PNG 图像'}</small></div>`).join('') : '<div class="desktop-sim-empty">这个文件夹是空的<span>可将剪贴板里的文件粘贴到这里</span></div>'}</div></div>
      <div class="desktop-sim-windowfoot"><span>${entries.length} 个项目 · 已选择 ${state.selected.length} 项</span><span>${state.clipboard ? `剪贴板：${state.clipboard.entries.length} 个文件` : '剪贴板为空'}</span></div>`;
  }
  function browserView(state) {
    const b = state.browser;
    return `<div class="desktop-sim-browserbar">${button('⌂', 'browser-page', 'data-page="newtab" aria-label="浏览器主页"')}<div class="desktop-sim-address">${b.page === 'newtab' ? '新标签页' : `chrome://settings${b.page === 'search-engine' ? '/search' : ''}`}</div>${button('⋮', 'browser-menu', `aria-label="浏览器菜单" aria-expanded="${b.menu}"`)}</div>
      ${b.menu ? `<div class="desktop-sim-menu">${button('设置', 'browser-page', 'data-page="settings"')}${button('新标签页', 'browser-page', 'data-page="newtab"')}</div>` : ''}
      <div class="desktop-sim-browserbody">${b.page === 'newtab' ? `<div class="desktop-sim-searchlogo">${esc(b.engine)}<small>搜索从这里开始</small></div><form data-form="search" class="desktop-sim-searchform"><input data-input="search" aria-label="搜索内容" placeholder="搜索或输入内容" value="${esc(b.query)}"><button type="submit">搜索</button></form>${b.lastSearch ? `<div class="desktop-sim-searchresult"><strong>${esc(b.lastSearch.engine)} · 搜索预览</strong><p>${esc(b.lastSearch.query)}</p><small>本地演示，不连接网络</small></div>` : '<p class="desktop-sim-browserhint">通过右上角菜单管理浏览器设置</p>'}` : `<div class="desktop-sim-settingsnav">${button('设置', 'browser-page', 'data-page="settings"')}${button('搜索引擎', 'browser-page', 'data-page="search-engine"')}</div><div class="desktop-sim-settings"><h3>${b.page === 'settings' ? '设置' : '搜索引擎'}</h3>${b.page === 'settings' ? `<p>按你的习惯设置浏览器。</p>${button('<span>搜索引擎</span><span aria-hidden="true">›</span>', 'browser-page', 'data-page="search-engine" class="desktop-sim-settingrow"')}<p class="desktop-sim-muted">默认浏览器 · 外观 · 隐私和安全</p>` : `<p>在地址栏中搜索时使用的搜索引擎</p><div class="desktop-sim-enginecurrent"><span class="desktop-sim-enginebadge">${esc(b.engine[0])}</span><strong>${esc(b.engine)}</strong>${button('更改', 'change-engine')}</div><p class="desktop-sim-muted">此设置会应用于之后的搜索。</p>`}</div>`}</div>`;
  }
  function render(focusSelector) {
    if (destroyed) return;
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    const focusData = focused ? { ...focused.dataset } : null;
    const state = model.getState();
    root.innerHTML = `<div class="desktop-sim-top"><span>WORKSPACE <b>03</b></span><span>本地模拟桌面 <i aria-hidden="true"></i></span></div>
      <div class="desktop-sim-desk">${state.window ? `<div class="desktop-sim-window"><header><span class="desktop-sim-windowdot" aria-hidden="true"></span><strong>${state.window === 'files' ? '文件' : '浏览器'}</strong>${button('×', 'close-app', 'aria-label="关闭应用"')}</header>${state.window === 'files' ? filesView(state) : browserView(state)}</div>` : `<div class="desktop-sim-launcher"><div class="desktop-sim-wallpaper" aria-hidden="true"><span></span><span></span><span></span></div><p>你的工作台，准备就绪。</p>${button(`${folderIcon}<span>文件</span>`, 'open-files', 'aria-label="打开文件管理器"')}${button('<span class="desktop-sim-appbrowser" aria-hidden="true">◎</span><span>浏览器</span>', 'open-browser', 'aria-label="打开浏览器"')}</div>`}</div>
      <div class="desktop-sim-dock" aria-label="应用切换">${button('▰ 文件', 'open-files', `aria-pressed="${state.window === 'files'}"`)}${button('◎ 浏览器', 'open-browser', `aria-pressed="${state.window === 'browser'}"`)}<span>OSWorld · 改编任务</span></div>
      <p class="desktop-sim-status" role="status" aria-live="polite">${esc(state.status)}</p>
      ${state.rename ? `<div class="desktop-sim-modalshade"><form class="desktop-sim-dialog" role="dialog" aria-modal="true" aria-label="重命名" data-form="rename"><h3>重命名</h3><label>新名称<input data-input="rename" aria-label="新名称" value="${esc(state.rename.value)}" autocomplete="off" spellcheck="false"></label><p>${esc(state.status)}</p><footer>${button('取消', 'cancel')}<button type="submit" class="desktop-sim-primary">保存名称</button></footer></form></div>` : ''}
      ${state.browser.engineDialog ? `<div class="desktop-sim-modalshade"><form class="desktop-sim-dialog" role="dialog" aria-modal="true" aria-label="选择搜索引擎" data-form="engine"><h3>选择搜索引擎</h3><p>选择用于地址栏搜索的默认引擎。</p>${['Google', 'Bing', 'DuckDuckGo', 'Yahoo'].map((engine) => `<label class="desktop-sim-engineradio"><input type="radio" name="desktop-engine" value="${engine}" data-input="engine" ${state.browser.draftEngine === engine ? 'checked' : ''}><span>${engine}</span></label>`).join('')}<footer>${button('取消', 'cancel')}<button type="submit" class="desktop-sim-primary">设为默认</button></footer></form></div>` : ''}`;
    if (focusSelector) root.querySelector(focusSelector)?.focus();
    else if (focusData) {
      const candidates = [...root.querySelectorAll('button,input')];
      const match = candidates.find((element) => Object.keys(focusData).length && Object.entries(focusData).every(([key, value]) => element.dataset[key] === value));
      match?.focus();
    }
  }
  function act(action, focusSelector) {
    const before = model.getState();
    model.dispatch(action);
    if (!focusSelector) {
      if (action.type === 'navigate') focusSelector = '.desktop-sim-filelist';
      else if (action.type === 'save-rename' || (action.type === 'cancel' && before.rename)) focusSelector = model.getState().rename ? '[data-input="rename"]' : '[data-action="begin-rename"]';
      else if (action.type === 'save-engine' || (action.type === 'cancel' && before.browser.engineDialog)) focusSelector = '[data-action="change-engine"]';
      else if (action.type === 'cancel' && before.browser.menu) focusSelector = '[data-action="browser-menu"]';
    }
    render(focusSelector); announce();
  }
  function click(event) {
    const target = event.target.closest('[data-action]');
    if (!target || !root.contains(target)) return;
    const type = target.dataset.action;
    if (type === 'open-files' || type === 'open-browser') act({ type: 'open-app', app: type.slice(5) }, '.desktop-sim-window header button');
    else if (type === 'up') act({ type: 'navigate', path: parent(model.getState().location) });
    else act({ type, path: target.dataset.path, page: target.dataset.page }, type === 'begin-rename' ? '[data-input="rename"]' : type === 'change-engine' ? '.desktop-sim-dialog input:checked' : undefined);
  }
  function input(event) {
    const target = event.target;
    if (target.dataset.input === 'rename') { model.dispatch({ type: 'rename-input', value: target.value }); announce(); }
    if (target.dataset.input === 'search') { model.dispatch({ type: 'search-input', value: target.value }); announce(); }
  }
  function change(event) {
    const target = event.target;
    if (target.dataset.select) act({ type: 'select', path: target.dataset.select });
    if (target.dataset.input === 'engine') { model.dispatch({ type: 'engine-input', value: target.value }); announce(); }
  }
  function submit(event) {
    const kind = event.target.dataset.form;
    if (!kind) return;
    event.preventDefault(); act({ type: { rename: 'save-rename', engine: 'save-engine', search: 'search' }[kind] });
  }
  function keydown(event) {
    const modal = root.querySelector('[role="dialog"]');
    if (modal && event.key === 'Tab') {
      const items = [...modal.querySelectorAll('input,button')].filter((e) => !e.disabled && (e.type !== 'radio' || e.checked));
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    if (event.key === 'Escape') { event.preventDefault(); act({ type: 'cancel' }); }
    if (modal || event.target.matches('textarea,input:not([type="checkbox"]):not([type="radio"])')) return;
    const state = model.getState();
    if (state.window !== 'files') return;
    if (event.key === 'F2') { event.preventDefault(); act({ type: 'begin-rename' }, '[data-input="rename"]'); }
    if (event.ctrlKey || event.metaKey) {
      const type = { c: 'copy', x: 'cut', v: 'paste', a: 'select-all' }[event.key.toLowerCase()];
      if (type) { event.preventDefault(); act({ type }); }
    }
  }
  root.addEventListener('click', click); root.addEventListener('input', input); root.addEventListener('change', change);
  root.addEventListener('submit', submit); root.addEventListener('keydown', keydown);
  render();
  return {
    check: model.check, getState: model.getState,
    reset() { model.reset(); render(); announce(); },
    destroy() { destroyed = true; root.remove(); },
  };
}
