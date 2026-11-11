import { preparePortrait } from './portrait.js';
import { createWorld } from './scene.js';
import { SAVE_KEY, chapters, clues, freshState, collect, choose, ending, validState, pendingDuel, settle, ACCESS, access, canScout } from './state.js';
const $=id=>document.getElementById(id);
const NUM=['一','二','三','四'];
let world,state=freshState(),saved=null,playing=false,busy=false,fighting=false,boutAbort=null,dialogueMode=null,toastTimer,sound=null,dialogueFocus=null;
const modalOpen=()=>!!document.querySelector('dialog[open]');
const wait=ms=>new Promise(r=>setTimeout(r,ms));

// Who can do what. Decisions belong to 刘邦; some clues need a particular companion.
const HERO={liu:{name:'刘邦',role:'应对项羽与众人，作出抉择'},zhang:{name:'张良',role:'布置暗号，看清人心与退路'},guard:{name:'樊哙',role:'帐前护卫，危急时以武破局'}};

function notify(message){clearTimeout(toastTimer);$('toast').textContent=message;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3300);}
function readSave(){try{const value=JSON.parse(localStorage.getItem(SAVE_KEY));return validState(value)?value:null;}catch{return null;}}
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(state));saved=state;}catch{saved=state;}}
function refreshCover(){saved=readSave()||saved;$('continue').hidden=!saved;$('continue').textContent=saved?.complete&&!pendingDuel(saved)?'查看上次结局 →':'继续上次旅程 →';}
function renderHud(){const n=Math.min(state.chapter,3),c=chapters[n];$('act-count').textContent=`第 ${NUM[n]} 幕 / ${c.subtitle}`;$('act-title').textContent=c.name;$('objective').textContent=c.objective;$('risk-label').textContent=state.risk>=70?'剑拔弩张':state.risk>=45?'杀机渐起':state.risk>=25?'暗流涌动':'暂得周旋';$('risk-fill').style.width=state.risk+'%';$('clue-count').textContent=`${state.clues.length} / 4`;document.querySelectorAll('.act-progress i').forEach((el,i)=>el.classList.toggle('done',i<=state.chapter));world.setChapter(state.chapter);renderParty();}
function renderParty(){document.querySelectorAll('#party [data-hero]').forEach(b=>{b.classList.toggle('active',b.dataset.hero===world.hero);b.setAttribute('aria-pressed',String(b.dataset.hero===world.hero));});}
function switchHero(id){if(!playing||busy||fighting||!$('dialogue').hidden)return;if(id&&id===world.hero)return;const next=world.switchHero(id);if(!next)return;renderParty();notify(`操控：${HERO[next].name} · ${HERO[next].role}`);}

async function start(resume=false){
 boutAbort?.();state=resume&&saved?structuredClone(saved):freshState();state.bouts??=[];playing=true;busy=false;
 document.body.classList.add('playing');document.body.classList.remove('cinematic','fighting');$('cover').hidden=true;$('ending').hidden=true;$('hud').hidden=false;closeDialogue();world.pause(false);world.start();renderHud();save();
 if(pendingDuel(state)){busy=true;await wait(600);if(playing)await fightThrough();return;}
 if(state.complete)showEnding();else{notify(resume?'旅程继续 · 进度已恢复':'你是刘邦。按 Q 可切换为张良或樊哙');$('navigate').focus();}
}
function home(){if(busy&&!fighting)return;boutAbort?.();playing=false;busy=false;world.pause(false);world.home();closeDialogue();$('hud').hidden=true;$('ending').hidden=true;$('combat-hud').hidden=true;$('bout-result').hidden=true;$('bout-intro').hidden=true;$('cover').hidden=false;document.body.classList.remove('playing','cinematic','fighting');refreshCover();$('start').focus();}
function openDialogue(speaker,line,context,id){dialogueFocus=document.activeElement;world.keys.clear();$('speaker').textContent=speaker;$('line').textContent=line;$('dialogue-context').textContent=context;$('choices').replaceChildren();$('dialogue').hidden=false;world.converse(id);setTimeout(()=>$('close-dialogue').focus(),0);}
function closeDialogue(){const wasOpen=!$('dialogue').hidden;$('dialogue').hidden=true;dialogueMode=null;world?.converse(null);if(wasOpen&&dialogueFocus?.isConnected&&!dialogueFocus.closest('dialog:not([open])'))dialogueFocus.focus();}
function collectClue(id){const next=collect(state,id);if(next!==state){state=next;save();renderHud();notify('手记已更新 · '+clues[id].title);}}

// Gate an interaction by the current hero before walking over.
function blocked(id){return access(world.hero,id,state.chapter);}
function visit(id){
 if(!playing||busy||fighting||state.complete||modalOpen()||!$('dialogue').hidden)return;const why=blocked(id);if(why){notify(why);return;}
 busy=true;world.keys.clear();const c=chapters[state.chapter],escort=c.target===id&&world.hero==='liu'&&c.escort;
 // Both walkers must arrive before the scene opens, so the speaker is actually there.
 Promise.all([new Promise(r=>world.approach(id,r)),escort?world.summon(escort.actor,escort.at[0],escort.at[1],'liu'):null]).then(()=>{busy=false;interact(id);});
}
function interact(id){
 if(!playing||state.complete)return;
 const h=world.hotspots.find(h=>h.id===id);if(h.clue&&canScout(world.hero,id))collectClue(h.clue);
 const chapter=chapters[state.chapter];
 if(chapter.target===id&&world.hero==='liu'){openDialogue(chapter.speaker,chapter.line,`第 ${NUM[state.chapter]} 幕 · ${chapter.name}`,chapter.escort?.actor||id);dialogueMode='decision';chapter.choices.forEach((c,i)=>{const locked=c.requires&&!state.clues.includes(c.requires);const btn=document.createElement('button');btn.className='choice';btn.disabled=locked;btn.innerHTML=`<span class="number">0${i+1}</span><span><strong>${c.label}${c.duel?' <em>⚔ 战</em>':''}</strong><small>${locked?'尚未发现：'+clues[c.requires].title:c.detail}</small></span>`;btn.addEventListener('click',()=>decide(i));$('choices').append(btn);});return;}
 const hero=world.hero;
 const observations={
  xiang:['项羽','项羽端坐主位。酒盏虽然举起，他的目光仍停在帐中每一个人身上。'],
  zhang:['张良',hero==='guard'?'「樊将军，守在帐门。听见我出来唤你，便直闯进去，不必顾忌礼数。」':'帐内步步惊心。留心项伯的态度，也别忘了酒案和侧门。按 Q 可以由我亲自去布置。'],
  liu:['刘邦',hero==='guard'?'「樊哙，今日若有变，全仗你了。」沛公低声道，袖中的手握得发白。':'沛公按着酒盏，神色如常。只有你知道，他袖中的手心全是汗。'],
  guard:['樊哙','「帐里若有动静，我立刻闯进去。」樊哙握紧剑柄，盾牌靠在腿边。危急时按 Q 换我上阵。'],
  fan:['范增',clues.jade.body],
  bo:['项伯',hero==='zhang'?'「子房，昔日你救我一命。今夜，我替沛公说一句话。」':'「我与子房有旧。沛公若无反意，我愿替你说一句话。」项伯朝你略一点头。'],
  cup:['酒案',clues.signal.body],exit:['侧门',hero==='guard'?'樊哙在营外巡过：侧门外没有车马，绕过营火沿山脚的小路，可以直回霸上。':clues.route.body],
  dancer:['项庄','剑尖掠过烛光。项庄的脚步总在沛公与帐门之间游移。']
 };
 const [speaker,line]=observations[id];openDialogue(speaker,line,h.clue?'观察所得 · '+clues[h.clue].title:'席间片语',id);dialogueMode='observation';
 const btn=document.createElement('button');btn.className='choice';btn.innerHTML='<span class="number">↵</span><span><strong>记下，继续观察</strong><small>关闭对话，返回营帐</small></span>';btn.onclick=closeDialogue;$('choices').append(btn);
}
async function decide(index){
 if(busy||dialogueMode!=='decision')return;const next=choose(state,index);if(!next)return;const previous=state.chapter,choice=chapters[previous].choices[index];
 closeDialogue();busy=true;document.body.classList.add('cinematic');world.keys.clear();world.act(previous,index);$('subtitle').textContent=choice.result;$('subtitle').hidden=false;
 // Commit immediately so leaving during a cinematic cannot duplicate a decision.
 state=next;save();await wait(4200);if(!playing)return;$('subtitle').hidden=true;document.body.classList.remove('cinematic');
 if(pendingDuel(state)){await fightThrough();return;}
 world.release();busy=false;continueStory();
}
function continueStory(){renderHud();if(state.complete)showEnding();else{notify(`第 ${NUM[state.chapter]} 幕 · ${chapters[state.chapter].name}`);$('navigate').focus();}}

// One fight, retried until the player wins or accepts the loss.
async function fightThrough(){
 const duel=pendingDuel(state);if(!duel)return;busy=true;closeDialogue();
 let won=false;
 for(;;){
  const aborted=await new Promise(async resolve=>{
   boutAbort=()=>{boutAbort=null;fighting=false;world.endFight();document.body.classList.remove('fighting');resolve(true);};
   $('bout-title').textContent=`樊哙 · ${duel.title}`;$('bout-boss').textContent=duel.boss;$('bout-epithet').textContent=duel.epithet;$('bout-intro').hidden=false;
   fighting=true;document.body.classList.add('fighting');$('combat-hud').hidden=false;world.keys.clear();
   const result=world.fight(duel);sfx('drum');
   setTimeout(()=>$('bout-intro').hidden=true,2300);
   won=await result;if(!boutAbort)return;boutAbort=null;fighting=false;resolve(false);
  });
  if(aborted||!playing)return;
  $('combat-hud').hidden=true;$('bout-intro').hidden=true;
  const again=await showResult(won,duel);if(!playing)return;
  if(!again)break;
 }
 world.endFight();document.body.classList.remove('fighting');
 state=settle(state,won);save();world.release();busy=false;renderParty();continueStory();
}
function showResult(won,duel){
 $('bout-glyph').textContent=won?'胜':'败';$('bout-glyph').className='glyph '+(won?'win':'lose');$('bout-text').textContent=won?duel.winText:duel.loseText;
 $('bout-retry').hidden=won;$('bout-go').textContent=won?'继续 →':'接受结果，继续 →';$('bout-result').hidden=false;setTimeout(()=>(won?$('bout-go'):$('bout-retry')).focus(),50);
 return new Promise(resolve=>{$('bout-retry').onclick=()=>{$('bout-result').hidden=true;resolve(true);};$('bout-go').onclick=()=>{$('bout-result').hidden=true;resolve(false);};});
}

function showEnding(){const result=ending(state);$('hud').hidden=true;$('ending').hidden=false;$('end-eyebrow').textContent=result.eyebrow;$('end-title').textContent=result.title;$('end-body').textContent=result.body;$('end-note').textContent=result.note;$('end-path').innerHTML=state.decisions.map((n,i)=>{const bout=(state.bouts||[]).find(b=>b.chapter===i);return `<div><span>${chapters[i].name}</span>${chapters[i].choices[n].label}${bout?(bout.won?' · 樊哙得胜':' · 樊哙落败'):''}</div>`;}).join('');world.end(result.id);$('replay').focus();}
function openModal(id){
 if(busy&&!fighting)return;world.keys.clear();world.pause(true);$(id).showModal();
 if(id==='notebook'){
  $('notes-list').innerHTML=Object.entries(clues).map(([key,c],i)=>`<article class="note ${state.clues.includes(key)?'':'undiscovered'}"><h3>0${i+1} / ${state.clues.includes(key)?c.title:'尚未发现'}</h3><p>${state.clues.includes(key)?c.body:['以刘邦或张良与项伯交谈','以张良身份察看酒案','观察范增的动作','以张良或樊哙寻找另一条出路'][i]}</p><button class="text-btn" data-find="${['bo','cup','fan','exit'][i]}">前往附近 ↗</button></article>`).join('');
  $('notes-list').querySelectorAll('[data-find]').forEach(btn=>btn.onclick=()=>{$('notebook').close();world.pause(false);const id=btn.dataset.find,rule=ACCESS[id];if(rule&&!rule.who.includes(world.hero))switchHero(rule.who[0]);visit(id);});
 }
}

// Procedural sound: ambience plus combat cues, all synthesized.
function initAudio(){const AC=window.AudioContext||window.webkitAudioContext;if(!AC){notify('此浏览器无法播放环境音');return null;}const ctx=new AC();const master=ctx.createGain();master.gain.value=.11;master.connect(ctx.destination);const buffer=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate);const data=buffer.getChannelData(0);let last=0;for(let i=0;i<data.length;i++){last=(last+(Math.random()*2-1)*.03)/1.03;data[i]=last*3;}const noise=ctx.createBufferSource();noise.buffer=buffer;noise.loop=true;const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=800;noise.connect(filter).connect(master);noise.start();for(const hz of [55,82.4,110.1]){const tone=ctx.createOscillator(),volume=ctx.createGain();tone.type='sine';tone.frequency.value=hz;volume.gain.value=.09;tone.connect(volume).connect(master);tone.start();}
 const fx=ctx.createGain();fx.gain.value=.9;fx.connect(ctx.destination);
 const white=ctx.createBuffer(1,ctx.sampleRate*.6,ctx.sampleRate);const w=white.getChannelData(0);for(let i=0;i<w.length;i++)w[i]=Math.random()*2-1;
 return {ctx,master,fx,white,on:true};}
function sfx(type){
 if(!sound?.on)return;const {ctx,fx,white}=sound,t=ctx.currentTime;
 const env=(node,peak,dur,at=t)=>{const g=ctx.createGain();g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(peak,at+.005);g.gain.exponentialRampToValueAtTime(.0001,at+dur);node.connect(g).connect(fx);return g;};
 const hiss=(f0,f1,q,peak,dur)=>{const s=ctx.createBufferSource();s.buffer=white;const b=ctx.createBiquadFilter();b.type='bandpass';b.Q.value=q;b.frequency.setValueAtTime(f0,t);b.frequency.exponentialRampToValueAtTime(f1,t+dur);s.connect(b);env(b,peak,dur);s.start(t);s.stop(t+dur);};
 const tone=(hz,peak,dur,type='sine',to)=>{const o=ctx.createOscillator();o.type=type;o.frequency.setValueAtTime(hz,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+dur);env(o,peak,dur);o.start(t);o.stop(t+dur);};
 if(type==='swing')hiss(900,3200,1.4,.35,.16);
 else if(type==='dodge')hiss(500,1500,.8,.25,.22);
 else if(type==='hit'){tone(140,.7,.18,'triangle',50);hiss(2500,800,1,.4,.12);}
 else if(type==='hurt'){tone(90,.9,.3,'sawtooth',40);hiss(1200,300,.8,.4,.2);}
 else if(type==='break'||type==='perfect'){for(const hz of [1320,1780,2650])tone(hz,.18,1.1,'sine');tone(660,.25,.6,'triangle');}
 else if(type==='tell'||type==='tellBig')tone(type==='tellBig'?2400:1900,.07,.25,'sine',type==='tellBig'?3200:2100);
 else if(type==='down'||type==='drum'){tone(70,1,.7,'sine',38);hiss(300,90,.7,.35,.4);}
 else if(type==='focus'){tone(220,.4,.6,'sawtooth',440);hiss(400,4000,.6,.3,.5);}
}

function bind(){
 $('start').onclick=()=>start();$('continue').onclick=()=>start(true);$('replay').onclick=()=>start();$('back-cover').onclick=home;
 document.querySelector('.brand').onclick=e=>{e.preventDefault();home();};$('return-home').onclick=()=>{$('preferences').close();home();};$('close-dialogue').onclick=closeDialogue;
 $('journal').onclick=()=>openModal('notebook');$('settings').onclick=()=>openModal('preferences');
 $('navigate').onclick=()=>{const target=chapters[state.chapter]?.target;if(world.hero!=='liu')switchHero('liu');visit(target);};
 document.querySelectorAll('#party [data-hero]').forEach(b=>b.onclick=()=>switchHero(b.dataset.hero));
 document.querySelectorAll('[data-close]').forEach(btn=>btn.onclick=()=>btn.closest('dialog').close());document.querySelectorAll('dialog').forEach(d=>{d.addEventListener('close',()=>world.pause(document.hidden));d.addEventListener('click',e=>{if(e.target===d){const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();}});});
 $('audio').onclick=async()=>{try{if(!sound)sound=initAudio();else{sound.on=!sound.on;if(sound.on)await sound.ctx.resume();sound.master.gain.setTargetAtTime(sound.on ? .11 : 0,sound.ctx.currentTime,.15);}if(!sound)return;await sound.ctx.resume();$('audio').innerHTML=`声 <span>${sound.on?'开':'关'}</span>`;$('audio').setAttribute('aria-pressed',String(sound.on));$('audio').setAttribute('aria-label',sound.on?'关闭环境音':'开启环境音');}catch{notify('声音未能启动，请再试一次');}};
 $('quality').onchange=()=>world.quality($('quality').value);$('motion').onchange=()=>world.setMotion($('motion').value!=='reduced');if(matchMedia('(prefers-reduced-motion: reduce)').matches){$('motion').value='reduced';world.setMotion(false);}
 const movement=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight']);
 addEventListener('keydown',e=>{
  if(e.target.matches('select,input,textarea'))return;
  if(e.code==='Escape'){if(modalOpen())return;if(!$('dialogue').hidden)closeDialogue();else openModal('preferences');return;}
  if(modalOpen()||!playing)return;
  if(fighting){
   if(movement.has(e.code)){e.preventDefault();world.keys.add(e.code);return;}
   const act={KeyJ:'light',KeyK:'heavy',Space:'dodge',KeyL:'dodge',Tab:'target'}[e.code];if(act){e.preventDefault();if(!e.repeat)world.combatKey(act);}
   return;
  }
  if(busy||state.complete)return;
  if(dialogueMode==='decision'&&/^Digit[123]$/.test(e.code)){decide(+e.code.slice(-1)-1);return;}
  if(dialogueMode==='observation'&&e.code==='Enter'){e.preventDefault();closeDialogue();return;}
  if(!$('dialogue').hidden)return;
  if(movement.has(e.code)){e.preventDefault();world.keys.add(e.code);}
  if(e.code==='KeyQ'||e.code==='Tab'){e.preventDefault();switchHero();}
  if(e.code==='KeyJ')openModal('notebook');
  if(e.code==='KeyE'){const h=world.hotspots.filter(h=>shown(h)).map(h=>({h,p:world.project(h)})).filter(x=>x.p.reach<3).sort((a,b)=>a.p.reach-b.p.reach)[0];if(h)visit(h.h.id);else notify('走近人物或物件，也可以点击「前往目标」');}
 });
 addEventListener('keyup',e=>world.keys.delete(e.code));addEventListener('blur',()=>world.keys.clear());
 document.querySelectorAll('[data-move]').forEach(btn=>{btn.onpointerdown=e=>{if((busy&&!fighting)||!$('dialogue').hidden)return;e.preventDefault();btn.setPointerCapture(e.pointerId);world.keys.add(btn.dataset.move);};btn.onpointerup=btn.onpointercancel=()=>world.keys.delete(btn.dataset.move);});
 document.querySelectorAll('[data-act]').forEach(btn=>btn.onpointerdown=e=>{e.preventDefault();world.combatKey(btn.dataset.act);});
 document.addEventListener('visibilitychange',()=>{world.pause(document.hidden||modalOpen());if(sound){if(document.hidden)sound.ctx.suspend();else if(sound.on)sound.ctx.resume();}});
}
const shown=h=>h.id!==world.hero&&(h.id!=='dancer'||state.chapter===2)&&(h.id!=='liu'||playing);
function markers(){const nodes=new Map();for(const h of world.hotspots){const btn=document.createElement('button');btn.className='marker';btn.setAttribute('aria-label',h.label);btn.innerHTML=`<span class="diamond">◇</span><span class="marker-text">${h.label}</span>`;btn.onclick=()=>visit(h.id);$('markers').append(btn);nodes.set(h.id,btn);}
 let hpLag=1,bossLag=1,lastBoss=null;
 world.onCombatEvent=(type,team)=>{sfx(type);if(type==='hurt'){$('hurt').classList.remove('on');void $('hurt').offsetWidth;$('hurt').classList.add('on');}if(type==='perfect')notify('识破 · 气势 +1');if(type==='break'&&team==='foe')notify('破势！');if(type==='tired')notify('气力不济');};
 world.onFrame=()=>{
  const active=playing&&!busy&&!fighting&&!state.complete&&$('dialogue').hidden&&!modalOpen();const target=chapters[state.chapter]?.target;
  for(const h of world.hotspots){const btn=nodes.get(h.id),p=world.project(h);const show=active&&p.visible&&shown(h);btn.hidden=!show;if(!show)continue;btn.style.left=p.x+'px';btn.style.top=p.y+'px';btn.classList.toggle('target',h.id===target);btn.classList.toggle('visited',!!h.clue&&state.clues.includes(h.clue));btn.classList.toggle('far',p.distance>8);btn.classList.toggle('locked',!!blocked(h.id));btn.querySelector('.diamond').textContent=h.id===target?'◆':h.clue&&state.clues.includes(h.clue)?'✓':'◇';}
  const c=world.combatState();if(!c)return;
  hpLag=c.hp<hpLag?hpLag-(hpLag-c.hp)*.04:c.hp;$('hp').style.width=c.hp*100+'%';$('hp-lag').style.width=hpLag*100+'%';$('st').style.width=Math.max(0,c.stamina)*100+'%';
  document.querySelectorAll('.focus i').forEach((el,i)=>{const v=Math.max(0,Math.min(1,c.focus-i));el.style.setProperty('--fill',v);el.classList.toggle('full',v>=1);});
  $('boss').hidden=!c.boss;if(c.boss){if(lastBoss!==c.boss.name){lastBoss=c.boss.name;bossLag=c.boss.hp;}bossLag=c.boss.hp<bossLag?bossLag-(bossLag-c.boss.hp)*.035:c.boss.hp;$('boss-name').textContent=c.boss.name;$('boss-count').textContent=c.boss.count>1?`余 ${c.boss.count} 人`:'';$('boss-hp').style.width=c.boss.hp*100+'%';$('boss-lag').style.width=bossLag*100+'%';}
  document.body.classList.toggle('slowmo',c.slowmo);
 };
}
async function boot(){try{await preparePortrait();world=createWorld($('world'));bind();markers();refreshCover();$('loading').hidden=true;document.documentElement.dataset.ready='true';}catch(error){console.error('Unable to initialize 3D scene',error);$('loading').hidden=true;$('unsupported').hidden=false;}}
boot();
