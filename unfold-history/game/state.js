export const SAVE_KEY = 'unfold-history-3d-v1';
export const chapters = [
  { name:'赴宴', subtitle:'刀锋尚未出鞘', objective:'与张良交谈，摸清营帐里的局势。', target:'zhang', speaker:'张良', line:'项王的怒意还未消。入席之前，先看看谁在等你开口，谁在等你出错。', choices:[
    {label:'以礼入席', detail:'收起锋芒，先向项王谢罪。', risk:-12, poise:8, result:'你解下佩剑，将它交给帐外侍卫。项羽微微颔首，示意你入席。'},
    {label:'留意退路', detail:'让张良记住侧门的位置。', risk:5, poise:18, result:'你看了一眼侧门。张良会意，悄然站到了靠近出口的席位。'},
    {label:'据理而争', detail:'提醒众人：先入关中者为王。', risk:25, poise:-5, result:'话音未落，席间忽然安静。范增放下酒杯，直视着你。'}]},
  { name:'暗潮', subtitle:'酒未冷，杀意已至', objective:'走近项羽，回应他的试探。', target:'xiang', speaker:'项羽', line:'沛公先入关中，封了宫室，又守住关口。今日这一杯，是敬你，还是问你？', choices:[
    {label:'举杯谢罪', detail:'把守关归于误会，将功劳让出。', risk:-16, poise:8, result:'你双手举杯，解释守关只为防盗。项羽接过酒杯，紧绷的肩膀松了些。'},
    {label:'借项伯说情', detail:'提起昨夜的约定，请项伯作证。', requires:'ally', risk:-22, poise:15, result:'项伯起身替你说话。项羽看向叔父，终于将手从剑柄上移开。'},
    {label:'与项王对饮', detail:'用坦然压住疑虑，但不解释守关。', risk:12, poise:6, result:'你将杯中酒一饮而尽。项羽笑了，范增却接连举起腰间玉玦。'}]},
  { name:'剑影', subtitle:'项庄舞剑，意在沛公', objective:'项庄已入席。观察剑势，再靠近他应对。', target:'dancer', speaker:'项庄', line:'军中无以为乐，请以剑舞助兴。——剑锋绕过酒案，正朝你的席位逼来。', choices:[
    {label:'向张良递出暗号', detail:'按事先商定的动作，让樊哙入帐。', requires:'signal', risk:-12, poise:22, result:'你轻叩酒案。张良立即退向帐门，樊哙带剑拥盾，撞开帐幕闯了进来。', duel:'zhuang'},
    {label:'退到项伯身后', detail:'利用席间站位，避开剑锋。', risk:8, poise:8, result:'你借斟酒起身，退到项伯身后。项伯拔剑起舞，以身翼蔽。'},
    {label:'当面喝止项庄', detail:'揭破杀机，让全帐都听见。', risk:30, poise:-10, result:'你厉声喝止。项庄冷笑一声，剑锋直取你的咽喉——帐外，樊哙已拔剑冲入。', duel:'zhuangGuard'}]},
  { name:'归途', subtitle:'此刻不走，更待何时', objective:'找到侧门，决定如何离开鸿门。', target:'exit', speaker:'张良', escort:{actor:'zhang', at:[4.9,5.5]}, line:'大行不顾细谨，大礼不辞小让。车马太过显眼，侧门外的小路可以绕回霸上。', choices:[
    {label:'从侧门步行撤离', detail:'留下张良献礼，沿小路回营。', requires:'route', risk:-10, poise:20, result:'你掀起帐帘，踩进夜色。两名甲士察觉异动，提戟追来——樊哙转身，挡在侧门前。', duel:'rearguard'},
    {label:'借更衣暂离', detail:'先离开席位，再寻机会回营。', risk:8, poise:5, result:'你起身告退，借更衣走出营帐。范增一挥手，三名甲士悄然跟出——樊哙按剑迎上。', duel:'rearguardHeavy'},
    {label:'回席正式辞行', detail:'守住礼数，也把决定交还给项羽。', risk:28, poise:-10, result:'你转身重返席间。范增的目光越过酒案，帐门在你身后缓缓合拢。'}]}
];
export const clues = {
  ally:{title:'项伯的立场', body:'项伯曾受张良之恩，愿意在席间替你转圜。与他搭话，也许能多一分生机。'},
  signal:{title:'酒案上的暗号', body:'张良在酒案旁布下暗号：沛公轻叩酒案两次，他便到帐外唤樊哙入内。'},
  jade:{title:'三举玉玦', body:'范增反复举起玉玦示意。项羽佯作不见，但项庄已经按住剑柄。'},
  route:{title:'侧门与小路', body:'帐幕的侧门没有停放车马。绕过营火，沿山脚的小路可以返回霸上。'}
};
// Fights the player takes part in as 樊哙. Stakes are [risk, poise] deltas.
export const duels = {
  zhuang:{title:'闯帐', foes:['zhuang'], hero:[0,2.8], at:[[.6,-1.2]], boss:'项庄', epithet:'项王从弟 · 舞剑者', win:[-10,12], lose:[16,-10],
    winText:'项庄的剑被震脱，跌坐在席前。项羽按住剑柄，却大笑一声：「壮士！赐之卮酒。」', loseText:'樊哙被逼退到帐门。剑舞没有停下，席间的杀意又重了几分。'},
  zhuangGuard:{title:'喝止', foes:['zhuang','soldier'], hero:[0,2.8], at:[[.6,-1.2],[.9,7.4]], boss:'项庄', epithet:'项王从弟 · 舞剑者', win:[-12,14], lose:[20,-12],
    winText:'项庄与甲士先后倒地。满帐寂然，再无人敢轻易拔剑。', loseText:'樊哙寡不敌众。甲士封住帐门，项庄收剑回席，目光却一直停在你身上。'},
  rearguard:{title:'断后', foes:['soldier','soldier'], hero:[.2,1.6], at:[[-.9,7.2],[1,7.5]], boss:'楚营甲士', epithet:'追兵 · 二人', win:[-8,10], lose:[18,-8],
    winText:'两名甲士倒在帐前。樊哙收剑，追上了沛公的脚步。', loseText:'樊哙负伤，追兵的呼喝声一路跟到营门。'},
  rearguardHeavy:{title:'断后', foes:['soldier','soldier','soldier'], hero:[.2,1.6], at:[[-1.1,7.1],[.2,7.7],[1.3,7.2]], boss:'楚营甲士', epithet:'追兵 · 三人', win:[-14,14], lose:[22,-10],
    winText:'三名甲士被樊哙尽数击退，营中再无人敢追。', loseText:'樊哙被围在帐前，沛公只能独自奔向夜色。'}
};
export function freshState(){return {version:1,chapter:0,risk:38,poise:35,clues:[],decisions:[],bouts:[],complete:false};}
const clamp=v=>Math.max(0,Math.min(100,v));
// The most recent decision that started a fight not yet fought, if any.
export function pendingDuel(state){
  const chapter=state.decisions.length-1;if(chapter<0)return null;
  const id=chapters[chapter].choices[state.decisions[chapter]].duel;
  if(!id||(state.bouts||[]).some(b=>b.chapter===chapter))return null;
  return {chapter,id,...duels[id]};
}
export function settle(state,won){
  const pending=pendingDuel(state);if(!pending)return null;
  const [risk,poise]=won?pending.win:pending.lose;
  return {...state,risk:clamp(state.risk+risk),poise:clamp(state.poise+poise),bouts:[...(state.bouts||[]),{chapter:pending.chapter,won:!!won}]};
}
export function collect(state,id){if(!clues[id]||state.clues.includes(id))return state;return {...state,clues:[...state.clues,id]};}
export function choose(state,index){
  const choice=chapters[state.chapter]?.choices[index];
  if(state.complete||!choice||choice.requires&&!state.clues.includes(choice.requires))return null;
  if(pendingDuel(state))return null;
  return {...state,chapter:state.chapter+1,risk:clamp(state.risk+choice.risk),poise:clamp(state.poise+choice.poise),decisions:[...state.decisions,index],complete:state.chapter===3};
}
export function ending(state){
  if(state.risk>=78)return {id:'trapped',title:'困于鸿门',eyebrow:'一念之差',body:'帐门合上，甲士围住席位。你在这一场博弈中过早亮出了锋芒，回霸上的路已被截断。',note:'这是游戏推演的架空结局。试着收敛锋芒，并寻找项伯与张良的帮助。'};
  if(state.poise>=70&&state.risk<55)return {id:'escape',title:'脱身归汉',eyebrow:'来日，山河再见',body:'营火渐远，晨光尚未升起。你与随从沿小路奔向霸上，把一场未完的天下之争留在了身后。',note:'这一走向接近《史记·项羽本纪》中刘邦脱身、张良留谢的记载；对话与行动细节为游戏演绎。'};
  return {id:'narrow',title:'险渡一夜',eyebrow:'生门仅开一线',body:'你终于走出营帐。身后的追问声仍未停息，这一次能够回营，靠的是应变，也有几分侥幸。',note:'这是游戏推演的分支结局。多观察席间的人与物，会让下一次选择更从容。'};
}
export function validState(value){
  if(!value||value.version!==1||!Array.isArray(value.clues)||!value.clues.every(x=>Object.hasOwn(clues,x))||new Set(value.clues).size!==value.clues.length||!Array.isArray(value.decisions)||value.decisions.length>4)return false;
  const bouts=value.bouts??[];
  if(!Array.isArray(bouts)||!bouts.every(b=>b&&Number.isInteger(b.chapter)&&typeof b.won==='boolean'))return false;
  let replay={...freshState(),clues:value.clues};
  for(const index of value.decisions){
    if(!Number.isInteger(index))return false;replay=choose(replay,index);if(!replay)return false;
    const bout=bouts.find(b=>b.chapter===replay.decisions.length-1);
    if(bout){replay=settle(replay,bout.won);if(!replay)return false;}
  }
  if(replay.bouts.length!==bouts.length)return false;
  return ['chapter','risk','poise','complete'].every(key=>value[key]===replay[key]);
}

// Who may walk to what. Story decisions are 刘邦's alone; scouting a clue needs the right companion.
export const ACCESS={cup:{who:['zhang'],why:'酒案的暗号由张良布置'},exit:{who:['zhang','guard'],why:'侧门外的小路，要张良或樊哙去探'},bo:{who:['liu','zhang'],why:'项伯只肯对沛公或张良吐露心意'}};
export function access(hero,id,chapter){
  if(id===hero)return '这是你自己';
  const rule=ACCESS[id];
  // Companions may still scout an act's target (e.g. the side door) without making 刘邦's decision.
  if(chapters[chapter]?.target===id)return hero==='liu'||rule?.who.includes(hero)?null:'此事须沛公亲自应对 · 按 Q 切换为刘邦';return rule&&!rule.who.includes(hero)?`${rule.why} · 按 Q 切换`:null;
}
// A clue is only learned by someone allowed to scout it, even if 刘邦 later walks there for the story.
export const canScout=(hero,id)=>!ACCESS[id]||ACCESS[id].who.includes(hero);
