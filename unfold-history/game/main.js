import { preparePortrait } from './portrait.js';
import { createWorld } from './scene.js';
import { SAVE_KEY, chapters, clues, freshState, collect, choose, ending, validState } from './state.js';
const $=id=>document.getElementById(id);
let world,state=freshState(),saved=null,playing=false,busy=false,dialogueMode=null,toastTimer,sound=null,dialogueFocus=null;
const modalOpen=()=>!!document.querySelector('dialog[open]');
function notify(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3300);}
function readSave(){try{const value=JSON.parse(localStorage.getItem(SAVE_KEY));return validState(value)?value:null;}catch{return null;}}
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));saved=state;}catch{saved=state;}}
function refreshCover(){saved=readSave()||saved;$('continue').hidden=!saved;$('continue').textContent=saved?.complete?'查看上次结局 →':'继续上次旅程 →';}
function renderHud(){const c=chapters[Math.min(state.chapter,3)];$('act-count').textContent=`第 ${['一','二','三','四'][Math.min(state.chapter,3)]} 幕 / ${c.subtitle}`;$('act-title').textContent=c.name;$('objective').textContent=c.objective;$('risk-label').textContent=state.risk>=70?'剑拔弩张':state.risk>=45?'杀机渐起':state.risk>=25?'暗流涌动':'暂得周旋';$('risk-fill').style.width=state.risk+'%';$('clue-count').textContent=`${state.clues.length} / 4`;document.querySelectorAll('.act-progress i').forEach((el,i)=>el.classList.toggle('done',i<=state.chapter));world.setChapter(state.chapter);}
function start(resume=false){state=resume&&saved?structuredClone(saved):freshState();playing=true;busy=false;document.body.classList.add('playing');document.body.classList.remove('cinematic');$('cover').hidden=true;$('ending').hidden=true;$('hud').hidden=false;closeDialogue();world.pause(false);world.start();renderHud();save();if(state.complete)showEnding();else{notify(resume?'旅程继续 · 进度已恢复':'拖动环顾四周，点击人物标记走近交谈');$('navigate').focus();}}
function home(){if(busy)return;playing=false;world.pause(false);world.home();closeDialogue();$('hud').hidden=true;$('ending').hidden=true;$('cover').hidden=false;document.body.classList.remove('playing','cinematic');refreshCover();$('start').focus();}
function openDialogue(speaker,line,context){dialogueFocus=document.activeElement;world.keys.clear();$('speaker').textContent=speaker;$('line').textContent=line;$('dialogue-context').textContent=context;$('choices').replaceChildren();$('dialogue').hidden=false;setTimeout(()=>$('close-dialogue').focus(),0);}
function closeDialogue(){const wasOpen=!$('dialogue').hidden;$('dialogue').hidden=true;dialogueMode=null;if(wasOpen&&dialogueFocus?.isConnected)dialogueFocus.focus();}
function collectClue(id){const next=collect(state,id);if(next!==state){state=next;save();renderHud();notify('手记已更新 · '+clues[id].title);}}
function visit(id){if(!playing||busy||state.complete||modalOpen()||!$('dialogue').hidden)return;busy=true;world.keys.clear();world.approach(id,()=>{busy=false;interact(id);});}
function interact(id){
 if(!playing||state.complete)return;
 const h=world.hotspots.find(h=>h.id===id);if(h.clue)collectClue(h.clue);
 const chapter=chapters[state.chapter];
 if(chapter.target===id){dialogueMode='decision';openDialogue(chapter.speaker,chapter.line,`第 ${['一','二','三','四'][state.chapter]} 幕 · ${chapter.name}`);dialogueMode='decision';chapter.choices.forEach((c,i)=>{const locked=c.requires&&!state.clues.includes(c.requires);const btn=document.createElement('button');btn.className='choice';btn.disabled=locked;btn.innerHTML=`<span class="number">0${i+1}</span><span><strong>${c.label}</strong><small>${locked?'尚未发现：'+clues[c.requires].title:c.detail}</small></span>`;btn.addEventListener('click',()=>decide(i));$('choices').append(btn);});
 }else{
  const observations={
   xiang:['项羽','项羽端坐主位。酒盏虽然举起，他的目光仍停在你身上。先与张良商量，再决定如何开口。'],
   zhang:['张良','帐内步步惊心。留心项伯的态度，也别忘了身边的酒案和侧门。有准备，才有转机。'],
   fan:['范增',clues.jade.body],bo:['项伯','「我与子房有旧。沛公若无反意，我愿替你说一句话。」项伯朝你略一点头。'],
   cup:['酒案',clues.signal.body],exit:['侧门',clues.route.body],dancer:['项庄','剑尖掠过烛光。项庄的脚步总在你与帐门之间游移。']
  };const [speaker,line]=observations[id];openDialogue(speaker,line,h.clue?'观察所得 · '+clues[h.clue].title:'席间片语');dialogueMode='observation';const btn=document.createElement('button');btn.className='choice';btn.innerHTML='<span class="number">↵</span><span><strong>记下，继续观察</strong><small>关闭对话，返回营帐</small></span>';btn.onclick=closeDialogue;$('choices').append(btn);
 }
}
async function decide(index){if(busy||dialogueMode!=='decision')return;const next=choose(state,index);if(!next)return;const previous=state.chapter,choice=chapters[previous].choices[index];closeDialogue();busy=true;document.body.classList.add('cinematic');world.keys.clear();world.act(previous,index);$('subtitle').textContent=choice.result;$('subtitle').hidden=false;
 // Commit immediately so leaving during a cinematic cannot duplicate a decision.
 state=next;save();await new Promise(r=>setTimeout(r,4200));$('subtitle').hidden=true;document.body.classList.remove('cinematic');busy=false;renderHud();if(state.complete)showEnding();else{notify(`第 ${['一','二','三','四'][state.chapter]} 幕 · ${chapters[state.chapter].name}`);$('navigate').focus();}}
function showEnding(){const result=ending(state);$('hud').hidden=true;$('ending').hidden=false;$('end-eyebrow').textContent=result.eyebrow;$('end-title').textContent=result.title;$('end-body').textContent=result.body;$('end-note').textContent=result.note;$('end-path').innerHTML=state.decisions.map((n,i)=>`<div><span>${chapters[i].name}</span>${chapters[i].choices[n].label}</div>`).join('');world.end(result.id);$('replay').focus();}
function openModal(id){
 if(busy)return;world.keys.clear();world.pause(true);$(id).showModal();
 if(id==='notebook'){
  $('notes-list').innerHTML=Object.entries(clues).map(([key,c],i)=>`<article class="note ${state.clues.includes(key)?'':'undiscovered'}"><h3>0${i+1} / ${state.clues.includes(key)?c.title:'尚未发现'}</h3><p>${state.clues.includes(key)?c.body:['与项伯交谈','看看张良身边的酒案','观察范增的动作','寻找营帐的另一条出路'][i]}</p><button class="text-btn" data-find="${['bo','cup','fan','exit'][i]}">前往附近 ↗</button></article>`).join('');
  $('notes-list').querySelectorAll('[data-find]').forEach(btn=>btn.onclick=()=>{$('notebook').close();world.pause(false);visit(btn.dataset.find);});
 }
}
function initAudio(){const AC=window.AudioContext||window.webkitAudioContext;if(!AC){notify('此浏览器无法播放环境音');return null;}const ctx=new AC();const master=ctx.createGain();master.gain.value=.11;master.connect(ctx.destination);const buffer=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);const data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+(Math.random()*2-1)*.03)/1.03;data[i]=last*3;}const noise=ctx.createBufferSource();noise.buffer=buffer;noise.loop=true;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=800;noise.connect(filter).connect(master);noise.start();for(const hz of [55,82.4,110.1]){const tone=ctx.createOscillator(),volume=ctx.createGain();tone.type='sine';tone.frequency.value=hz;volume.gain.value=.09;tone.connect(volume).connect(master);tone.start();}return {ctx,master,on:true};}
function bind(){
 $('start').onclick=()=>start();$('continue').onclick=()=>start(true);$('replay').onclick=()=>start();$('back-cover').onclick=home;
 document.querySelector('.brand').onclick=e=>{e.preventDefault();home();};$('return-home').onclick=()=>{$('preferences').close();home();};$('close-dialogue').onclick=closeDialogue;
 $('journal').onclick=()=>openModal('notebook');$('settings').onclick=()=>openModal('preferences');$('navigate').onclick=()=>visit(chapters[state.chapter]?.target);
 document.querySelectorAll('[data-close]').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('close',()=>world.pause(document.hidden));d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});});
 $('audio').onclick=async()=>{try{if(!sound)sound=initAudio();else{sound.on=!sound.on;if(sound.on)await sound.ctx.resume();sound.master.gain.setTargetAtTime(sound.on ? .11 : 0,sound.ctx.currentTime,.15);}if(!sound)return;await sound.ctx.resume();$('audio').innerHTML=`声 <span>${sound.on?'开':'关'}</span>`;$('audio').setAttribute('aria-pressed',String(sound.on));$('audio').setAttribute('aria-label',sound.on?'关闭环境音':'开启环境音');}catch{notify('声音未能启动，请再试一次');}};
 $('quality').onchange=()=>world.quality($('quality').value);$('motion').onchange=()=>world.setMotion($('motion').value!=='reduced');if(matchMedia('(prefers-reduced-motion: reduce)').matches){$('motion').value='reduced';world.setMotion(false);}
 const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
 addEventListener('keydown',e=>{if(e.target.matches('select,input,textarea'))return;if(e.code==='Escape'){if(modalOpen())return;if(!$('dialogue').hidden)closeDialogue();else openModal('preferences');return;}if(modalOpen()||!playing||busy||state.complete)return;if(dialogueMode==='decision'&&/^Digit[123]$/.test(e.code)){decide(+e.code.slice(-1)-1);return;}if(dialogueMode==='observation'&&e.code==='Enter'){closeDialogue();return;}if(!$('dialogue').hidden)return;if(movement.has(e.code)){e.preventDefault();world.keys.add(e.code);}if(e.code==='KeyJ')openModal('notebook');if(e.code==='KeyE'){const h=world.hotspots.filter(h=>h.id!=='dancer'||state.chapter===2).map(h=>({h,p:world.project(h)})).filter(x=>x.p.visible&&x.p.distance<5).sort((a,b)=>a.p.distance-b.p.distance)[0];if(h)visit(h.h.id);else notify('走近人物或物件，也可以点击「前往目标」');}});
 addEventListener('keyup',e=>world.keys.delete(e.code));addEventListener('blur',()=>world.keys.clear());
 document.querySelectorAll('[data-move]').forEach(btn=>{btn.onpointerdown=e=>{if(busy||!$('dialogue').hidden)return;e.preventDefault();btn.setPointerCapture(e.pointerId);world.keys.add(btn.dataset.move);};btn.onpointerup=btn.onpointercancel=()=>world.keys.delete(btn.dataset.move);});
 document.addEventListener('visibilitychange',()=>{world.pause(document.hidden||modalOpen());if(sound){if(document.hidden)sound.ctx.suspend();else if(sound.on)sound.ctx.resume();}});
}
function markers(){const nodes=new Map();for(const h of world.hotspots){const btn=document.createElement('button');btn.className='marker';btn.setAttribute('aria-label',h.label);btn.innerHTML=`<span class="diamond">◇</span><span class="marker-text">${h.label}</span>`;btn.onclick=()=>visit(h.id);$('markers').append(btn);nodes.set(h.id,btn);}
 world.onFrame=()=>{const active=playing&&!busy&&!state.complete&&$('dialogue').hidden&&!modalOpen();const target=chapters[state.chapter]?.target;for(const h of world.hotspots){const btn=nodes.get(h.id),p=world.project(h);const shown=active&&p.visible&&(h.id!=='dancer'||state.chapter===2);btn.hidden=!shown;if(!shown)continue;btn.style.left=p.x+'px';btn.style.top=p.y+'px';btn.classList.toggle('target',h.id===target);btn.classList.toggle('visited',!!h.clue&&state.clues.includes(h.clue));btn.classList.toggle('far',p.distance>8);btn.querySelector('.diamond').textContent=h.id===target?'◆':h.clue&&state.clues.includes(h.clue)?'✓':'◇';}};
}
async function boot(){try{await preparePortrait();world=createWorld($('world'));bind();markers();refreshCover();$('loading').hidden=true;document.documentElement.dataset.ready='true';}catch(error){console.error('Unable to initialize 3D scene',error);$('loading').hidden=true;$('unsupported').hidden=false;}

}
boot();
