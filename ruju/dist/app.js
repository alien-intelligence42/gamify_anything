import { stories, getScene } from './stories.js';
import { STAT_NAMES, createState, applyChoice, endingIndex, buildCustomStory, validState } from './engine.js';

const $ = s => document.querySelector(s);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let storageWarning = false;
function read(key, fallback) { try { return JSON.parse(localStorage.getItem('ruju-'+key)) ?? fallback; } catch { return fallback; } }
function write(key, value) { try { localStorage.setItem('ruju-'+key, JSON.stringify(value)); return true; } catch { if(!storageWarning){storageWarning=true;toast('浏览器存储不可用，本次进度仅在当前页面保留。');} return false; } }
const loadedCustom = read('scripts', []);
let customStories = Array.isArray(loadedCustom) ? loadedCustom.filter(s=>s && s.custom && typeof s.id==='string' && typeof s.title==='string' && typeof s.source==='string' && Array.isArray(s.roles) && s.roles.length && Array.isArray(s.chapters) && s.chapters.length===4 && s.chapters.every(c=>typeof c.narrative==='string' && Array.isArray(c.choices) && c.choices.length===3) && Array.isArray(s.endings) && s.endings.length===3) : [];
const loadedRecords = read('records', []);
let records = Array.isArray(loadedRecords) ? loadedRecords.filter(r=>r && typeof r.title==='string' && typeof r.role==='string' && r.ending && typeof r.ending.title==='string' && Array.isArray(r.log) && Array.isArray(r.stats)) : [];
let state = read('save', null);
let currentView = 'explore';
let currentFilter = '全部';
let selectedStory = null;
let selectedRole = 0;
let audioContext = null;
let audioNodes = [];
let soundEnabled = false;
let toastTimer;
const allStories = () => [...stories,...customStories];
const activeStory = () => allStories().find(s=>s.id===state?.storyId);
if (!validState(state, activeStory())) state = null;

function toast(message) {
  $('#toast').textContent = message;
  $('#toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>$('#toast').classList.remove('visible'),3500);
}
function updateCount() { $('#record-count').textContent = records.length; }
function setView(view) {
  currentView = view;
  document.body.classList.remove('playing');
  document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view===view));
  stopAudio();
  renderHome();
  window.scrollTo({top:0,behavior:'instant'});
}
const intro = (title, desc, label) => `<section class="intro"><div><div class="eyebrow">${label}</div><h1>${title}</h1></div><p class="intro-copy">${desc}</p></section>`;

function card(story) {
  return `<button class="story-card" data-action="select" data-id="${escape(story.id)}" aria-label="进入${escape(story.title)}，选择角色"><div class="card-art ${escape(story.tone)}"><span class="art-tag">${escape(story.category)}</span><span class="art-symbol" aria-hidden="true">${escape(story.symbol)}</span><span class="card-era">${escape(story.era)}</span></div><div class="card-body"><div class="card-title"><h3>${escape(story.title)}</h3><span aria-hidden="true">↗</span></div><p>${escape(story.description)}</p><div class="card-footer"><span>${story.roles.length} 个角色 · 4 幕故事</span><span class="difficulty">${story.custom?'◇':'◆'} ${escape(story.difficulty)}</span></div></div></button>`;
}
function renderHome() {
  updateCount();
  if(currentView==='explore') {
    const featured = stories[0];
    const cards = currentFilter==='全部' ? stories.slice(1) : stories.filter(s=>s.category===currentFilter);
    $('#main').innerHTML = `<div class="fade-in">${intro('读过的故事，<br>这一次，<em>亲自入局。</em>','把文字里的波澜，变成你眼前的世界。<br>成为故事中的人，让每一次选择都有回响。<span>一段文字 <b>→</b> 一个世界 <b>→</b> 你的故事</span>','EVERY STORY, A WORLD TO ENTER')}
      <section class="hero" aria-labelledby="featured-title"><div class="hero-image" aria-hidden="true"></div><div class="hero-content"><span class="pill"><i></i> 本期精选 · 历史现场</span><h2 id="featured-title">鸿门宴</h2><p class="hero-subtitle">一席酒宴，半步生死。</p><p class="hero-description">帐外，十万楚军。席间，剑影觥筹。<br>你是赴宴的刘邦，这杯酒，该如何饮下？</p><div class="hero-meta"><span>秦末 · 公元前 206 年</span><span>2 个角色视角</span><span>约 5 分钟</span></div><div class="hero-bottom"><button class="button light" data-action="select" data-id="${featured.id}">踏入鸿门 <span>↗</span></button><span>你的选择，另一个结局。</span></div></div><div class="vertical-poem" aria-hidden="true">项庄舞剑<br>意在沛公</div><div class="hero-number"><strong>01</strong> / 04 &nbsp; ———</div></section>
      ${state && !state.finished ? `<div class="saved-banner"><p><strong>还有一个故事，等你回来。</strong>${escape(activeStory().title)} · ${escape(activeStory().roles[state.role].name)} · 第 ${state.step+1} 幕</p><button class="text-button" data-action="resume">继续上次入局 →</button></div>`:''}
      <div class="section-heading"><h2>下一幕，去哪里？ <small>CHOOSE YOUR STORY</small></h2><div class="filters" role="group" aria-label="筛选剧本">${['全部','权谋博弈','危局求生','君臣抉择'].map(f=>`<button class="filter ${f===currentFilter?'active':''}" aria-pressed="${f===currentFilter}" data-action="filter" data-filter="${f}">${f}</button>`).join('')}</div></div>
      <div class="story-grid">${cards.map(card).join('')}</div>
      <section class="workshop-banner"><span class="workshop-icon" aria-hidden="true">卷</span><div><h3>你的文字，也可以成为一个世界。</h3><p>粘贴一段历史、小说或灵感，把旁观的故事变成亲历的冒险。</p></div><button class="button outline" data-action="create">以文字开局 <span>↗</span></button></section></div>`;
  } else if(currentView==='library') {
    $('#main').innerHTML=`<div class="fade-in">${intro('落笔成卷，<br><em>等你入局。</em>','每段文字都有成为世界的可能。<br>这里收着你创造的故事，随时可以重新出发。','YOUR STORIES, YOUR WORLDS')}${customStories.length?`<div class="section-heading"><h2>我的创作 <small>${customStories.length} STORIES</small></h2><button class="text-button" data-action="create">＋ 创建剧本</button></div><div class="story-grid">${customStories.map(s=>`<div class="custom-card-wrap">${card(s)}<button class="delete-script" data-action="delete" data-id="${escape(s.id)}" aria-label="删除${escape(s.title)}">删除</button></div>`).join('')}</div>`:`<div class="empty-state"><div class="empty-icon">卷</div><h2>留一页，给你的故事。</h2><p>从一段文字开始，设置角色与目标，就能得到四幕可玩的互动草稿。</p><button class="button dark" data-action="create">创作第一个剧本 ↗</button></div>`}</div>`;
  } else {
    $('#main').innerHTML=`<div class="fade-in">${intro('每次抉择，<br><em>都有回响。</em>','故事终有落幕，你走过的路值得留下。<br>重读每一个选择，也许会看见另一种可能。','A CHRONICLE OF YOUR CHOICES')}${records.length?`<div class="section-heading"><h2>走过的世界 <small>${records.length} JOURNEYS</small></h2><span class="text-button">仅保存在此浏览器</span></div><div class="record-list">${records.map((r,i)=>`<article class="record-card"><span class="record-mark">${escape(r.title.slice(0,1))}</span><div><h3>${escape(r.ending.title)}</h3><p>${escape(r.title)} · ${escape(r.role)} · ${new Date(r.date).toLocaleDateString('zh-CN')} · ${r.log.length} 次抉择</p></div><button class="text-button" data-action="record" data-index="${i}">翻阅手记 ↗</button></article>`).join('')}</div>`:`<div class="empty-state"><div class="empty-icon">迹</div><h2>还没有留下足迹。</h2><p>完成一段故事，你的结局与每一次抉择都会被记录在这里。</p><button class="button dark" data-action="explore">去探索剧本 ↗</button></div>`}</div>`;
  }
}

function openDialog(content) { $('#dialog').innerHTML=`<div class="dialog-inner">${content}</div>`; if(!$('#dialog').open) $('#dialog').showModal(); }
function dialogTop(title,desc='') { return `<div class="dialog-top"><div><h2 id="dialog-title">${title}</h2>${desc?`<p>${desc}</p>`:''}</div><button class="close" data-action="close" aria-label="关闭对话框">×</button></div>`; }
function openRoles(id) {
  selectedStory = allStories().find(s=>s.id===id);
  if(!selectedStory) return;
  selectedRole = 0;
  renderRoles();
}
function renderRoles() {
  const s=selectedStory;
  openDialog(`${dialogTop(`以谁之名，入${escape(s.title)}？`,`${escape(s.era)} · ${escape(s.location)}<br>同一场风云，不同的立场。选择你的角色。`)}<div class="role-grid">${s.roles.map((r,i)=>`<button class="role-option ${i===selectedRole?'selected':''}" data-action="role" data-role="${i}" aria-pressed="${i===selectedRole}"><span class="role-check">${i===selectedRole?'✓':'○'}</span><span class="role-avatar">${escape(r.name.slice(-1))}</span><h3>${escape(r.name)}</h3><span class="role-title">${escape(r.title)}</span><p>${escape(r.goal)}</p></button>`).join('')}</div><p class="form-note">${s.custom?'本地规则生成的互动草稿。原文按四幕呈现，选择与结局为通用叙事推演。':'四幕故事 · 三种结局 · 自动保存进度。<br>这里的选择可以改写故事；历史背景与虚构情节会在终幕注明。'}${state&&!state.finished?'<br>开始新故事将替换当前未完成的进度；已完成的手记会保留。':''}</p><div class="form-actions"><button class="button outline" data-action="close">再想一想</button><button class="button dark" data-action="start">以${escape(s.roles[selectedRole].name)}之名入局 →</button></div>`);
}
function openCreate() {
  openDialog(`${dialogTop('以文字，开一个世界。','把有画面感的文字放在这里。指定主角与目标，<br>将它转成四幕可玩的互动草稿。')}<form id="create-form"><label class="field"><span>剧本名称 <small>最多 30 字</small></span><input name="title" required maxlength="30" placeholder="例如：风雪夜归人" autocomplete="off"></label><label class="field"><span>故事原文 <small id="text-count">0 / 10,000</small></span><textarea name="text" required minlength="80" maxlength="10000" placeholder="粘贴一段历史、小说或你自己的故事……\n\n建议包含：谁，在什么地方，发生了什么，以及面临怎样的困境。（至少 80 字）"></textarea></label><div class="field-row"><label class="field"><span>我要扮演 <small>最多 16 字</small></span><input name="character" required maxlength="16" placeholder="例如：一名守城将领"></label><label class="field"><span>角色目标 <small>最多 80 字</small></span><input name="goal" required maxlength="80" placeholder="例如：在援军抵达前守住城门"></label></div><p class="form-note">本地规则生成 · 无需联网<br>原文会被分为四幕，配上围绕洞察、信任与主动权的通用选择；此版本尚未接入 AI 深度改编。文本只保存在你的浏览器里。</p><div id="form-error" role="alert"></div><div class="form-actions"><button type="button" class="button outline" data-action="close">取消</button><button type="submit" class="button dark">生成我的剧本 ↗</button></div></form>`);
}
function startGame() {
  state=createState(selectedStory,selectedRole);
  write('save',state);
  $('#dialog').close();
  renderGame();
  window.scrollTo({top:0,behavior:'instant'});
}
function gameTop(s) { return `<div class="game-topbar"><button class="back" data-action="leave">← 返回剧本</button><div class="game-title">${escape(s.title)}<small>${escape(s.era)}</small></div><div class="game-tools"><button data-action="sound" aria-pressed="${soundEnabled}" aria-label="${soundEnabled?'关闭':'开启'}环境音">${soundEnabled?'◉':'◎'} 环境音</button><button data-action="journal">手记 ↗</button></div></div>`; }
function renderGame() {
  const s=activeStory();
  if(!s || !validState(state,s)) {state=null;setView('explore');toast('未找到有效进度，请重新选择剧本。');return;}
  document.body.classList.add('playing');
  if(state.finished) {renderEnding();return;}
  const role=s.roles[state.role], scene=getScene(s,state.step,state.role), last=state.log.at(-1);
  $('#main').innerHTML=`${gameTop(s)}<div class="game-layout fade-in"><article class="scene-panel"><div class="scene-art ${escape(s.tone)}"><span class="scene-counter">幕 ${['一','二','三','四'][state.step]} / 四</span><span class="scene-location">${escape(scene.location)}</span><h1>${escape(scene.title)}</h1></div><div class="scene-content"><p class="chapter-label">${state.step===0?'故事，从这里开始':'命运，仍在你手中'} · ${escape(role.name)}视角</p>${state.step>0?`<p class="chapter-label">${state.stats[1]>=65?'你的诚意，让身边的人愿意继续与你同行。':state.stats[1]<35?'信任正在流失，周围的人开始与你保持距离。':'你与众人的关系，仍在微妙的试探之中。'}</p>`:''}<p class="narrative">${escape(scene.narrative)}</p>${scene.excerpt?`<details class="source-excerpt" open><summary>这一幕的原文</summary>${escape(scene.excerpt)}</details>`:''}<blockquote class="dialogue"><small>${escape(scene.speaker)}</small>“${escape(scene.dialogue)}”</blockquote>${state.pending?`<div class="effect-panel" aria-live="polite"><h3>你的选择，正在改变故事。</h3><p>${escape(last.outcome)}</p><div class="stat-changes">${last.effects.map((v,i)=>v?`<span class="${v<0?'negative':''}">${STAT_NAMES[i]} ${v>0?'+':''}${v}</span>`:'').join('')}</div><button class="button dark" data-action="next">${state.step===s.chapters.length-1?'落幕 · 查看你的结局':'继续 · '+escape(s.chapters[state.step+1].title)} →</button></div>`:`<div class="decision-prompt">此刻，你会如何选择？<span>按 1 / 2 / 3 快速选择</span></div><div class="choices">${scene.choices.map((c,i)=>{const locked=c.requires&&state.stats[c.requires[0]]<c.requires[1];return `<button class="choice" data-action="choose" data-choice="${i}" ${locked?'disabled':''}><span class="choice-number">${['壹','贰','叁'][i]}</span><span class="choice-text">${escape(c.text)}<span class="choice-hint">${locked?`需要${STAT_NAMES[c.requires[0]]} ${c.requires[1]} · 当前 ${state.stats[c.requires[0]]}`:choiceHint(c.effects)}</span></span><span class="choice-arrow">${locked?'◇':'→'}</span></button>`}).join('')}</div>`}</div></article><aside class="game-aside"><div class="identity-card"><div class="identity-heading"><span class="role-avatar">${escape(role.name.slice(-1))}</span><div><h2>${escape(role.name)}</h2><p>${escape(role.title)}</p></div></div><div class="goal"><small>此行所愿</small>${escape(role.goal)}</div></div><div class="stats"><h3>局中之势</h3>${state.stats.map((value,i)=>`<div class="stat"><div class="stat-label"><span>${STAT_NAMES[i]}</span><strong>${value} <span>/ 100</span></strong></div><div class="stat-bar" role="meter" aria-label="${STAT_NAMES[i]}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${value}"><div class="stat-fill" style="width:${value}%"></div></div></div>`).join('')}</div><div class="timeline"><h3>此局四幕</h3>${s.chapters.map((c,i)=>`<div class="timeline-item ${i<state.step?'done':i===state.step?'current':''}">${['壹','贰','叁','肆'][i]} &nbsp; ${escape(c.title)}</div>`).join('')}</div><p class="game-note">进度随每次选择自动保存。<br>历史为引，互动情节为文学演绎。${s.custom?'<br>此剧本为本地规则生成的互动草稿。':''}</p></aside></div>`;
}
function choiceHint(effects) {
  const hints = effects.map((v,i)=>v>0?`${STAT_NAMES[i]} ↑`:v<0?`${STAT_NAMES[i]} ↓`:null).filter(Boolean);
  return hints.join(' · ');
}
function choose(index) {
  if(!state || state.finished) return;
  const next=applyChoice(state,getScene(activeStory(),state.step,state.role),index);
  if(!next) return;
  state=next;
  write('save',state);
  renderGame();
  const effect=$('.effect-panel');
  effect?.scrollIntoView({behavior:'smooth',block:'nearest'});
  $('[data-action="next"]')?.focus({preventScroll:true});
}
function nextScene() {
  if(!state?.pending || state.finished) return;
  const s=activeStory();
  if(state.step===s.chapters.length-1) {
    state.finished=true;
    if(!records.some(r=>r.id===state.id)) {
      records.unshift({id:state.id,storyId:s.id,title:s.title,role:s.roles[state.role].name,roleIndex:state.role,stats:[...state.stats],log:[...state.log],ending:s.endings[endingIndex(state.stats)],date:Date.now()});
      records=records.slice(0,100);
      write('records',records);
    }
  } else { state.step++;state.pending=false; }
  write('save',state);
  renderGame();
  window.scrollTo({top:0,behavior:'instant'});
}
function renderEnding() {
  const s=activeStory(), ending=s.endings[endingIndex(state.stats)];
  $('#main').innerHTML=`${gameTop(s)}<section class="ending fade-in"><div class="ending-seal">${escape(ending.label.slice(0,2))}<br>${escape(ending.label.slice(2))}</div><div class="eyebrow">EVERY CHOICE LEAVES AN ECHO</div><h1>${escape(ending.title)}</h1><p class="ending-text">${escape(ending.text)}</p><div class="ending-stats">${state.stats.map((v,i)=>`<div><strong>${v}</strong><span>${STAT_NAMES[i]}</span></div>`).join('')}</div><div class="ending-actions"><button class="button dark" data-action="journal">回看这一路的选择 ↗</button><button class="button outline" data-action="replay">再入此局</button><button class="button outline" data-action="leave">探索新故事</button></div><p class="ending-note">这次入局已记入你的手记。<br>${escape(s.history)}${s.sourceUrl?` <a href="${escape(s.sourceUrl)}" target="_blank" rel="noopener noreferrer">了解历史背景 ↗</a>`:''}</p></section>`;
}
function journal(record) {
  const log=record?record.log:state?.log || [];
  openDialog(`${dialogTop(record?`${escape(record.title)} · ${escape(record.role)}`:'此行手记',record?`结局：${escape(record.ending.title)} · 每一个选择，都留下了回响。`:'记下你做过的选择，也记下世界给你的回应。')}${log.length?log.map((e,i)=>`<article class="journal-entry"><small>第 ${i+1} 幕 · ${escape(e.chapter)}</small><strong>${escape(e.choice)}</strong><p>${escape(e.outcome)}</p></article>`).join(''):'<p class="about-copy">还未落下第一笔。做出一次选择后，手记会从这里开始。</p>'}${record?`<div class="form-actions"><button class="button outline" data-action="export" data-id="${escape(record.id)}">导出手记 ↓</button><button class="button dark" data-action="close">合上手记</button></div>`:''}`);
}
function exportRecord(id) {
  const r=records.find(r=>r.id===id); if(!r)return;
  const content=`入局 · ${r.title}\n角色：${r.role}\n结局：${r.ending.title}\n\n${r.ending.text}\n\n${r.log.map((e,i)=>`第 ${i+1} 幕 · ${e.chapter}\n选择：${e.choice}\n回响：${e.outcome}`).join('\n\n')}\n\n历史为引，游戏情节为文学演绎。`;
  const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=`入局-${r.title.replace(/[\\/:*?"<>|]/g,'')}-手记.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function toggleSound() {
  if(soundEnabled){stopAudio();renderGame();return;}
  try {
    const AudioContext=window.AudioContext || window.webkitAudioContext;
    if(!AudioContext) throw new Error('unsupported');
    audioContext ||= new AudioContext();
    await audioContext.resume();
    const gain=audioContext.createGain();gain.gain.setValueAtTime(0,audioContext.currentTime);gain.gain.linearRampToValueAtTime(.025,audioContext.currentTime+1.5);gain.connect(audioContext.destination);
    audioNodes=[gain];
    [130.81,196,261.63].forEach((f,i)=>{const osc=audioContext.createOscillator();osc.type='sine';osc.frequency.value=f;const g=audioContext.createGain();g.gain.value=.3/(i+1);osc.connect(g);g.connect(gain);osc.start();audioNodes.push(osc,g);});
    soundEnabled=true;renderGame();
  } catch {toast('当前浏览器暂时无法播放环境音。');}
}
function stopAudio() {audioNodes.forEach(n=>{try{n.stop?.();n.disconnect();}catch{}});audioNodes=[];soundEnabled=false;}
document.addEventListener('visibilitychange',()=>{if(document.hidden && soundEnabled){stopAudio();if(document.body.classList.contains('playing'))renderGame();}});

document.addEventListener('click', e=>{
  const nav=e.target.closest('[data-view]');if(nav){setView(nav.dataset.view);return;}
  const home=e.target.closest('.brand,.footer-brand');if(home){e.preventDefault();setView('explore');return;}
  const button=e.target.closest('[data-action]');if(!button || button.disabled)return;
  const action=button.dataset.action;
  if(action==='close')$('#dialog').close();
  else if(action==='create')openCreate();
  else if(action==='select')openRoles(button.dataset.id);
  else if(action==='role'){selectedRole=Number(button.dataset.role);renderRoles();$(`[data-role="${selectedRole}"]`)?.focus();}
  else if(action==='start')startGame();
  else if(action==='filter'){currentFilter=button.dataset.filter;const y=window.scrollY;renderHome();window.scrollTo(0,y);$(`[data-filter="${currentFilter}"]`)?.focus({preventScroll:true});}
  else if(action==='resume'){renderGame();window.scrollTo(0,0);}
  else if(action==='leave')setView('explore');
  else if(action==='explore')setView('explore');
  else if(action==='choose')choose(Number(button.dataset.choice));
  else if(action==='next')nextScene();
  else if(action==='journal')journal();
  else if(action==='record')journal(records[Number(button.dataset.index)]);
  else if(action==='export')exportRecord(button.dataset.id);
  else if(action==='sound')toggleSound();
  else if(action==='replay')openRoles(state.storyId);
  else if(action==='delete'){
    const s=customStories.find(x=>x.id===button.dataset.id);if(!s)return;
    openDialog(`${dialogTop('删除这份剧本？')}<p class="about-copy">「${escape(s.title)}」的原文与剧本将从此浏览器删除。已经完成的手记会保留。</p><div class="form-actions"><button class="button outline" data-action="close">保留剧本</button><button class="button red" data-action="confirm-delete" data-id="${escape(s.id)}">删除剧本</button></div>`);
  } else if(action==='confirm-delete'){
    customStories=customStories.filter(s=>s.id!==button.dataset.id);write('scripts',customStories);
    if(state?.storyId===button.dataset.id){state=null;write('save',null);}
    $('#dialog').close();renderHome();toast('剧本已删除，入局手记仍然保留。');
  } else if(action==='about')openDialog(`${dialogTop('入局，让故事发生。','EVERY STORY, A WORLD TO ENTER')}<div class="about-copy"><p>我们相信，一段文字不只有一种读法。你可以进入它的世界，站在一个角色的位置，理解他的处境，再做出自己的选择。</p><p>四个内置剧本包含角色视角、四幕剧情、三项局势数值与三种结局。洞察可以解锁行动；信任与主动权一起影响终局。对白与分支均为文学演绎。</p><p>「文本工坊」使用本地规则，将原文分为四幕并添加通用互动选择，目前尚未接入 AI 深度改编。剧本、进度与手记保存在当前浏览器，不会跨设备同步。</p><p>四个历史入口：<a href="https://zh.wikipedia.org/wiki/%E9%B4%BB%E9%96%80%E5%AE%B4" target="_blank" rel="noopener noreferrer">鸿门宴</a>、<a href="https://chiculture.org.hk/sites/mainsite/files/2021-07/0108_tangtaizong_yuanwen_cn.pdf" target="_blank" rel="noopener noreferrer">玄武门之变</a>、<a href="https://zh.wikipedia.org/wiki/%E7%94%98%E9%9C%B2%E4%B9%8B%E8%AE%8A" target="_blank" rel="noopener noreferrer">甘露之变</a>、<a href="https://www.gushiwen.cn/shiwenv_bb85a0f9ed02.aspx" target="_blank" rel="noopener noreferrer">白帝城托孤</a>。</p></div>`);
});
document.addEventListener('input',e=>{if(e.target.matches('textarea[name="text"]'))$('#text-count').textContent=e.target.value.length.toLocaleString('en-US')+' / 10,000';});
document.addEventListener('submit',e=>{
  if(e.target.id!=='create-form')return;e.preventDefault();
  try {
    const fields=Object.fromEntries(new FormData(e.target));
    const s=buildCustomStory(fields);customStories.unshift(s);write('scripts',customStories);
    currentView='library';renderHome();document.querySelectorAll('[data-view]').forEach(el=>el.classList.toggle('active',el.dataset.view==='library'));
    openRoles(s.id);toast('四幕剧本已生成，选择角色即可入局。');
  } catch(error) {$('#form-error').textContent=error.message;$('#form-error').style.cssText='color:#a34432;font-size:12px;margin-top:12px';}
});
document.addEventListener('keydown',e=>{
  if($('#dialog').open || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || e.repeat)return;
  if(document.body.classList.contains('playing') && /^[123]$/.test(e.key) && !state?.pending){e.preventDefault();choose(Number(e.key)-1);}
});
$('#dialog').addEventListener('click',e=>{if(e.target===$('#dialog')){const r=$('#dialog').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('#dialog').close();}});
renderHome();
