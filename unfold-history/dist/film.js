import { stories, getScene } from './stories.js';
import { STAT_NAMES, endingIndex } from './engine.js';
import { filmClips, startFilm, filmClipId, finishClip, decideFilm, validFilm } from './film-engine.js';
import { getFilmAsset, putFilmAsset } from './film-store.js';
import { BUNDLED_FILMS, BUNDLED_POSTERS } from './film-media.js';

const film$ = selector => document.querySelector(selector);
const filmEscape = text => String(text??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let selectedFilm=stories[0];
let session=null;
let screen='home';
let viewEpoch=0;
let activeURL=null;
let importingClip=null;
let subtitles=true;
let volume=.7;
let toastTimeout;
let lastSaveSecond=-1;
const readyClips=new Map();
try { const saved=JSON.parse(localStorage.getItem('ruju-film-save')); const s=stories.find(s=>s.id===saved?.game?.storyId); if(validFilm(saved,s)){session=saved;selectedFilm=s;} }catch{}
function saveFilm() {try{localStorage.setItem('ruju-film-save',JSON.stringify(session));}catch{}}
function filmToast(text) {film$('.film-toast').textContent=text;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>film$('.film-toast').textContent='',4500);}
function assetKey(story,id){return story.id+'/'+id;}
function hasBuiltInFilm(story){return filmClips(story).every(c=>BUNDLED_FILMS[assetKey(story,c.id)]);}
async function scanAssets(story){const result=await Promise.all(filmClips(story).map(async c=>[c.id,!!(await getFilmAsset(assetKey(story,c.id)))]));readyClips.set(story.id,new Set(result.filter(([,ready])=>ready).map(([id])=>id)));}
function stopFilm(){viewEpoch++;const v=film$('#scene-video');if(v){v.pause();v.removeAttribute('src');v.load();}if(activeURL){URL.revokeObjectURL(activeURL);activeURL=null;}}
function leaveFilm(){if(session&&!session.decision&&!session.complete){const v=film$('#scene-video');if(v&&!v.ended&&Number.isFinite(v.currentTime))session.time=v.currentTime;saveFilm();}stopFilm();screen='home';renderFilmHome();}
function renderFilmHome(){
  screen='home';
  const s=selectedFilm, clips=filmClips(s), ready=readyClips.get(s.id)||new Set(), canStart=ready.has('scene-0');
  film$('#film-app').innerHTML=`<div class="film-home"><header class="film-header"><div class="film-brand">开卷<small>unfold:history</small></div><span>展开历史 · 决定下一幕</span><button data-film-action="studio">制作工作台 ↗</button></header><section class="film-hero"><div class="hero-copy"><div class="kicker">历史互动电影 · ${filmEscape(s.era)}</div><h1>${filmEscape(s.title)}</h1><p>${filmEscape(s.subtitle)}</p><div class="film-meta"><span>扮演 ${filmEscape(s.roles[0].name)}</span><span>4 幕剧情</span><span>3 种结局</span><span>视频分支叙事</span></div><div class="hero-actions"><button class="primary" data-film-action="start" ${canStart?'':'disabled'}>▶ 开始电影</button>${session?.game.storyId===s.id&&!session.complete?'<button class="quiet" data-film-action="resume">继续上次观看 →</button>':''}<button class="quiet" data-film-action="studio">${canStart?'管理影片':'准备影片素材'} ↗</button></div><div class="film-status">${ready.size===clips.length?(hasBuiltInFilm(s)?'内置 19 段代码生成的动画视频 · 合成旁白。点击即可播放，无需账号或外部服务。':'全部镜头已就绪。视频将在关键时刻暂停，由你决定故事的走向。'):`影片制作中 · ${ready.size} / ${clips.length} 段视频已就绪。${canStart?'可预览已有镜头；遇到缺失的后续影片会暂停。':'当前还没有开场视频，尚不能开始观看。'}<br>制作工作台支持导入视频与导出分镜单，也可以用项目内的渲染程序制作片段。`}</div></div></section><div class="film-list">${stories.map(story=>`<button class="film-card ${story.id===s.id?'selected':''}" data-film-action="select" data-id="${story.id}" aria-pressed="${story.id===s.id}"><small>${filmEscape(story.era)}</small><h2>${filmEscape(story.title)}</h2><p>${readyClips.get(story.id)?.size||0} / ${filmClips(story).length} 段视频 · ${(readyClips.get(story.id)?.size||0)===filmClips(story).length?'影片就绪':'待制作'}</p></button>`).join('')}</div><footer class="film-footer"><p>视频播放 → 关键抉择 → 分支影片 → 你的结局</p><p>无需登录 · 程序动画 · 历史背景，虚构演绎</p></footer></div>`;
  if(BUNDLED_POSTERS[s.id])film$('.film-hero').style.backgroundImage=`linear-gradient(90deg,#101710f0,#10171065),url("${BUNDLED_POSTERS[s.id]}")`;
}
function modalHeader(title,description){return `<div class="modal-head"><div><h2 id="modal-title">${title}</h2><p>${description}</p></div><button data-film-action="close" aria-label="关闭">×</button></div>`;}
function showFilmModal(html){const d=film$('#film-dialog');d.innerHTML=html;if(!d.open)d.showModal();}
async function openStudio(){
  film$('#scene-video')?.pause();
  const s=selectedFilm;await scanAssets(s);const ready=readyClips.get(s.id);
  showFilmModal(`${modalHeader(`${filmEscape(s.title)} · 制作工作台`,'把生成或拍摄好的视频放进对应镜头。播放器会按你的选择切换片段。')}<p class="studio-note">${hasBuiltInFilm(s)?'已内置完整的程序动画：场景、人物动作与镜头由代码绘制，合成旁白与环境声随视频播放。':'这部影片的动画尚待制作。可用本地渲染程序制作对应片段，也可以导入已有视频。'}<br>无需视频生成服务或账号。导入的 MP4 / WebM 可替换对应片段，仅保存在当前浏览器。</p><div class="studio-actions"><button class="primary" data-film-action="export-plan">下载视频制作分镜单 ↓</button><button class="quiet" data-film-action="preview" ${ready.has('scene-0')?'':'disabled'}>预览已导入影片</button></div>${filmClips(s).map(c=>`<div class="asset-row"><div><h3>${filmEscape(c.label)}</h3><small class="${ready.has(c.id)?'loaded':''}">${ready.has(c.id)?'● 已导入':'○ 待制作'} · ${c.id}.mp4</small></div><button data-film-action="import" data-clip="${c.id}">${ready.has(c.id)?'替换视频':'导入视频'}</button></div>`).join('')}`);
}
function exportFilmPlan(){
  const s=selectedFilm;
  const plan={brand:'开卷',product:'unfold:history',title:s.title,format:'16:9, 1280×720, MP4 H.264 + AAC',status:hasBuiltInFilm(s)?'procedural_animation_ready':'awaiting_animation',role:s.roles[0].name,visualDirection:'剪纸／皮影风格的程序动画。场景、人物、动作与镜头由代码逐帧绘制，旁白与字幕分轨制作，保持角色服饰和场景空间一致。',clips:filmClips(s).map(c=>({id:c.id,filename:c.id+'.mp4',label:c.label,durationSeconds:c.kind==='scene'?15:c.kind==='ending'?12:8,prompt:`${s.era}，${s.location}。玩家扮演${s.roles[0].name}。${c.text}${c.dialogue?' 对白内容：'+c.dialogue:''}。以角色关节动画、场景走位与镜头移动表现事件，最后保留稳定画面便于分支切换。`,next:c.kind==='scene'?s.chapters[c.step].choices.map((choice,i)=>({choice:choice.text,clip:`outcome-${c.step}-${i}`,effects:choice.effects,requires:choice.requires||null})):c.kind==='outcome'?(c.step===3?'按局势数值选择 ending-0 / ending-1 / ending-2':`scene-${c.step+1}`):null}))};
  const url=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='unfold-history-'+s.id+'-video-production.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function beginFilm(){session=startFilm(selectedFilm);saveFilm();film$('#film-dialog').close();renderFilmPlayer();}
async function renderFilmPlayer(){
  stopFilm();screen='player';const epoch=viewEpoch;
  if(!validFilm(session,selectedFilm)){leaveFilm();filmToast('观看进度无效，请重新开始。');return;}
  const s=selectedFilm, id=filmClipId(session), clip=filmClips(s).find(c=>c.id===id);
  film$('#film-app').innerHTML=`<section class="stage"><video id="scene-video" playsinline preload="auto" aria-label="${filmEscape(clip.label)}"></video><div class="cinema-progress"></div><header class="stage-top"><button data-film-action="home">← 返回</button><h1>${filmEscape(s.title)}<small>${filmEscape(clip.label)}</small></h1><div class="stage-tools"><button data-film-action="subtitles" aria-pressed="${subtitles}">字幕 ${subtitles?'开':'关'}</button><button data-film-action="journal">手记</button></div></header><div class="subtitle" aria-live="off"></div><div class="video-state" role="status"><p>正在读取影片…</p></div><div class="decision" hidden></div><footer class="stage-bottom"><div class="playback"><button data-film-action="play" disabled aria-label="播放或暂停">▶</button><time id="video-time">00:00 / 00:00</time><input id="video-seek" type="range" min="0" max="1000" value="0" aria-label="视频播放进度"><button data-film-action="mute" aria-label="静音或恢复声音">声音</button><input id="video-volume" class="audio-level" type="range" min="0" max="1" step="0.05" value="${volume}" aria-label="音量"><button data-film-action="skip" disabled aria-label="跳过当前片段">跳过</button><button data-film-action="fullscreen" aria-label="全屏播放">全屏</button></div></footer></section>`;
  const video=film$('#scene-video');video.volume=volume;
  let clipCaptions=null;
  video.addEventListener('loadedmetadata',()=>{
    if(epoch!==viewEpoch)return;
    film$('[data-film-action="play"]').disabled=false;
    film$('[data-film-action="skip"]').disabled=false;
    if(session.time>0&&!session.decision&&!session.complete)video.currentTime=Math.min(session.time,Math.max(0,video.duration-.1));
    if(session.decision||session.complete){video.currentTime=Math.max(0,video.duration-.05);showFilmDecision();}
    else {film$('.video-state').innerHTML='';requestFilmPlayback();}
  });
  video.addEventListener('timeupdate',()=>{
    if(epoch!==viewEpoch)return;
    const duration=Number.isFinite(video.duration)?video.duration:0;
    film$('#video-time').textContent=filmTime(video.currentTime)+' / '+filmTime(duration);
    film$('#video-seek').value=duration?Math.round(video.currentTime/duration*1000):0;
    film$('.cinema-progress').style.width=(duration?video.currentTime/duration*100:0)+'%';
    const cues=clip.kind==='scene'?[...clip.text.split(/[。\n]+/).filter(Boolean),clip.dialogue]:clip.text.split(/[。\n]+/).filter(Boolean);
    const cue=clipCaptions?clipCaptions.find(c=>video.currentTime>=c.start&&video.currentTime<c.end)?.text:cues[Math.min(cues.length-1,Math.floor(video.currentTime/(duration||1)*cues.length))];
    film$('.subtitle').innerHTML=subtitles&&!session.decision&&!session.complete&&cue?`<span>${filmEscape(cue)}</span>`:'';
    if(!session.decision&&!session.complete){session.time=video.currentTime;const second=Math.floor(video.currentTime);if(second!==lastSaveSecond){lastSaveSecond=second;saveFilm();}}
  });
  video.addEventListener('play',()=>{if(epoch!==viewEpoch)return;film$('[data-film-action="play"]').textContent='Ⅱ';film$('.video-state').innerHTML='';});
  video.addEventListener('pause',()=>{if(epoch!==viewEpoch)return;film$('[data-film-action="play"]').textContent='▶';});
  video.addEventListener('ended',()=>{if(epoch===viewEpoch)advanceFilm();});
  video.addEventListener('error',()=>{if(epoch===viewEpoch)showMissingFilm(clip,'这段视频无法解码。请换用浏览器支持的 MP4（H.264）或 WebM。');});
  const asset=await getFilmAsset(assetKey(s,id));
  if(epoch!==viewEpoch)return;
  if(!asset?.blob&&!asset?.url){showMissingFilm(clip,'对应的剧情视频还未制作或导入。');return;}
  clipCaptions=asset.captions||null;
  if(asset.blob){activeURL=URL.createObjectURL(asset.blob);video.src=activeURL;}else video.src=asset.url;
  video.load();
}
function showMissingFilm(clip,message){film$('.video-state').innerHTML=`<span class="kicker">视频素材未就绪</span><h2>${filmEscape(clip.label)}</h2><p>${filmEscape(message)}<br>进度已保留，导入对应镜头后可以继续。</p><button class="primary" data-film-action="studio">前往制作工作台</button>`;film$('[data-film-action="skip"]').disabled=true;film$('[data-film-action="play"]').disabled=true;}
async function requestFilmPlayback(){const video=film$('#scene-video');if(!video?.src||session?.decision||session?.complete)return;try{await video.play();}catch{if(video===film$('#scene-video'))film$('.video-state').innerHTML='<button class="primary" data-film-action="play">▶ 点击播放影片</button>';}}
function advanceFilm(){
  if(session.decision||session.complete)return;
  const previousPhase=session.phase;
  session=finishClip(session,selectedFilm);saveFilm();
  if(previousPhase==='scene'||previousPhase==='ending')showFilmDecision();else renderFilmPlayer();
}
function showFilmDecision(){
  film$('.video-state').innerHTML='';film$('.subtitle').innerHTML='';const decision=film$('.decision');decision.hidden=false;
  film$('[data-film-action="skip"]').disabled=true;film$('[data-film-action="play"]').disabled=true;
  if(session.complete){const ending=selectedFilm.endings[endingIndex(session.game.stats)];decision.innerHTML=`<p>故事落幕 · 你的结局</p><h2>${filmEscape(ending.title)}</h2><div class="ending-buttons"><button class="primary" data-film-action="journal">回看选择</button><button class="quiet" data-film-action="start">重新开始</button><button class="quiet" data-film-action="home">返回片库</button></div>`;return;}
  const scene=getScene(selectedFilm,session.game.step,0);
  decision.innerHTML=`<p>第 ${session.game.step+1} 幕 · 命运的分岔</p><h2>此刻，你会如何选择？</h2><div class="film-choices">${scene.choices.map((choice,i)=>{const locked=choice.requires&&session.game.stats[choice.requires[0]]<choice.requires[1];return `<button class="film-choice" data-film-action="choose" data-choice="${i}" ${locked?'disabled':''}><b>${i+1}</b><span>${filmEscape(choice.text)}<small>${locked?`需要${STAT_NAMES[choice.requires[0]]} ${choice.requires[1]}，当前 ${session.game.stats[choice.requires[0]]}`:'选择后播放对应后续'}</small></span></button>`}).join('')}</div>`;
  decision.querySelector('button:not(:disabled)')?.focus();
}
function filmTime(value){if(!Number.isFinite(value))return '00:00';return String(Math.floor(value/60)).padStart(2,'0')+':'+String(Math.floor(value%60)).padStart(2,'0');}
function chooseFilm(index){const next=decideFilm(session,selectedFilm,index);if(!next)return;session=next;saveFilm();renderFilmPlayer();}
function openFilmJournal(){film$('#scene-video')?.pause();showFilmModal(`${modalHeader('你走过的镜头','每一个选择都会切换到对应的后续影片。')}${session?.game.log.length?session.game.log.map((e,i)=>`<article class="journal-item"><small>第 ${i+1} 幕 · ${filmEscape(e.chapter)}</small><strong>${filmEscape(e.choice)}</strong><p>${filmEscape(e.outcome)}</p></article>`).join(''):'<p class="studio-note">还未做出第一个选择。</p>'}`);}
async function validateVideo(file){
  if(file.size>500*1024*1024)throw new Error('单个片段请控制在 500 MB 以内。');
  if(!/\.(mp4|webm|mov)$/i.test(file.name))throw new Error('请选择 MP4、WebM 或 MOV 视频文件。');
  const url=URL.createObjectURL(file), video=document.createElement('video');
  try{return await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('无法读取视频，请检查文件格式。')),12000);video.onloadedmetadata=()=>{clearTimeout(timer);Number.isFinite(video.duration)&&video.duration>0&&video.videoWidth>0?resolve(video.duration):reject(new Error('文件中没有有效的视频画面。'));};video.onerror=()=>{clearTimeout(timer);reject(new Error('此浏览器无法解码该视频，请转为 H.264 MP4 或 WebM。'));};video.preload='metadata';video.src=url;});}finally{video.removeAttribute('src');video.load();URL.revokeObjectURL(url);}
}
film$('#video-input').addEventListener('change',async e=>{
  const file=e.target.files[0], target=importingClip;e.target.value='';if(!file||!target)return;
  try{const duration=await validateVideo(file);const persisted=await putFilmAsset(target.story.id+'/'+target.id,{blob:file,name:file.name,duration});await scanAssets(target.story);filmToast(persisted?'视频已保存到此浏览器。':'浏览器存储不可用，视频仅在本次页面会话中保留。');if(screen==='home')renderFilmHome();await openStudio();}catch(error){filmToast(error.message);}
});
document.addEventListener('click',async e=>{
  const button=e.target.closest('[data-film-action]');if(!button||button.disabled)return;const action=button.dataset.filmAction;
  if(action==='select'){selectedFilm=stories.find(s=>s.id===button.dataset.id);renderFilmHome();}
  else if(action==='studio')openStudio();
  else if(action==='close'){film$('#film-dialog').close();if(screen==='player'){if(!film$('#scene-video')?.src)renderFilmPlayer();else requestFilmPlayback();}}
  else if(action==='start'||action==='preview'){if(session&&!session.complete&&session.game.storyId===selectedFilm.id&&action==='preview'){film$('#film-dialog').close();renderFilmPlayer();}else beginFilm();}
  else if(action==='resume')renderFilmPlayer();
  else if(action==='home')leaveFilm();
  else if(action==='export-plan')exportFilmPlan();
  else if(action==='import'){importingClip={story:selectedFilm,id:button.dataset.clip};film$('#video-input').click();}
  else if(action==='choose')chooseFilm(Number(button.dataset.choice));
  else if(action==='play'){const video=film$('#scene-video');video?.paused?requestFilmPlayback():video?.pause();}
  else if(action==='skip'){film$('#scene-video').pause();advanceFilm();}
  else if(action==='subtitles'){subtitles=!subtitles;button.textContent='字幕 '+(subtitles?'开':'关');button.setAttribute('aria-pressed',subtitles);if(!subtitles)film$('.subtitle').innerHTML='';}
  else if(action==='mute'){const video=film$('#scene-video');video.muted=!video.muted;button.textContent=video.muted?'静音':'声音';}
  else if(action==='fullscreen'){try{if(document.fullscreenElement)await document.exitFullscreen();else await film$('.stage').requestFullscreen();}catch{filmToast('当前浏览器不支持页面全屏。');}}
  else if(action==='journal')openFilmJournal();
});
document.addEventListener('input',e=>{const video=film$('#scene-video');if(e.target.id==='video-seek'&&Number.isFinite(video?.duration)&&!session.decision&&!session.complete)video.currentTime=Number(e.target.value)/1000*video.duration;else if(e.target.id==='video-volume'&&video){volume=Number(e.target.value);video.volume=volume;}});
document.addEventListener('keydown',e=>{if(screen!=='player'||film$('#film-dialog').open||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;if(/^[123]$/.test(e.key)&&session.decision&&!session.complete){e.preventDefault();chooseFilm(Number(e.key)-1);}else if(e.code==='Space'&&!session.decision&&!session.complete){e.preventDefault();film$('[data-film-action="play"]')?.click();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){film$('#scene-video')?.pause();saveFilm();}});
window.addEventListener('pagehide',saveFilm);
Promise.all(stories.map(scanAssets)).then(()=>{if(screen==='home')renderFilmHome();});
renderFilmHome();
