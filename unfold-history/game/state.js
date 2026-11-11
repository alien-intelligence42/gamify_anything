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
    {label:'向张良递出暗号', detail:'按事先商定的动作，让樊哙入帐。', requires:'signal', risk:-12, poise:22, result:'你轻叩酒案。张良立即退向帐门，樊哙闯入，剑舞被迫停下。'},
    {label:'退到项伯身后', detail:'利用席间站位，避开剑锋。', risk:8, poise:8, result:'你借斟酒起身，退到项伯身后。项伯拔剑起舞，以身翼蔽。'},
    {label:'当面喝止项庄', detail:'揭破杀机，让全帐都听见。', risk:30, poise:-10, result:'你厉声喝止。项庄停剑，帐外侍卫握紧长戟；退路变得更窄了。'}]},
  { name:'归途', subtitle:'此刻不走，更待何时', objective:'找到侧门，决定如何离开鸿门。', target:'exit', speaker:'张良', line:'大行不顾细谨，大礼不辞小让。车马太过显眼，侧门外的小路可以绕回霸上。', choices:[
    {label:'从侧门步行撤离', detail:'留下张良献礼，沿小路回营。', requires:'route', risk:-10, poise:20, result:'你掀起帐帘，踩进夜色。身后杯盏声仍在，前方的小路通向霸上。'},
    {label:'借更衣暂离', detail:'先离开席位，再寻机会回营。', risk:8, poise:5, result:'你起身告退，借更衣走出营帐。守卫看了你一眼，没有立刻上前。'},
    {label:'回席正式辞行', detail:'守住礼数，也把决定交还给项羽。', risk:28, poise:-10, result:'你转身重返席间。范增的目光越过酒案，帐门在你身后缓缓合拢。'}]}
];
export const clues = {
  ally:{title:'项伯的立场', body:'项伯曾受张良之恩，愿意在席间替你转圜。与他搭话，也许能多一分生机。'},
  signal:{title:'酒案上的暗号', body:'张良低声与你约定：轻叩酒案两次，他便到帐外唤樊哙入内。'},
  jade:{title:'三举玉玦', body:'范增反复举起玉玦示意。项羽佯作不见，但项庄已经按住剑柄。'},
  route:{title:'侧门与小路', body:'帐幕的侧门没有停放车马。绕过营火，沿山脚的小路可以返回霸上。'}
};
export function freshState(){return {version:1,chapter:0,risk:38,poise:35,clues:[],decisions:[],complete:false};}
export function collect(state,id){if(!clues[id]||state.clues.includes(id))return state;return {...state,clues:[...state.clues,id]};}
export function choose(state,index){
  const choice=chapters[state.chapter]?.choices[index];
  if(state.complete||!choice||choice.requires&&!state.clues.includes(choice.requires))return null;
  return {...state,chapter:state.chapter+1,risk:Math.max(0,Math.min(100,state.risk+choice.risk)),poise:Math.max(0,Math.min(100,state.poise+choice.poise)),decisions:[...state.decisions,index],complete:state.chapter===3};
}
export function ending(state){
  if(state.risk>=78)return {id:'trapped',title:'困于鸿门',eyebrow:'一念之差',body:'帐门合上，甲士围住席位。你在这一场博弈中过早亮出了锋芒，回霸上的路已被截断。',note:'这是游戏推演的架空结局。试着收敛锋芒，并寻找项伯与张良的帮助。'};
  if(state.poise>=70&&state.risk<55)return {id:'escape',title:'脱身归汉',eyebrow:'来日，山河再见',body:'营火渐远，晨光尚未升起。你与随从沿小路奔向霸上，把一场未完的天下之争留在了身后。',note:'这一走向接近《史记·项羽本纪》中刘邦脱身、张良留谢的记载；对话与行动细节为游戏演绎。'};
  return {id:'narrow',title:'险渡一夜',eyebrow:'生门仅开一线',body:'你终于走出营帐。身后的追问声仍未停息，这一次能够回营，靠的是应变，也有几分侥幸。',note:'这是游戏推演的分支结局。多观察席间的人与物，会让下一次选择更从容。'};
}
export function validState(value){
  if(!value||value.version!==1||!Array.isArray(value.clues)||!value.clues.every(x=>Object.hasOwn(clues,x))||new Set(value.clues).size!==value.clues.length||!Array.isArray(value.decisions)||value.decisions.length>4)return false;
  let replay={...freshState(),clues:value.clues};
  for(const index of value.decisions){if(!Number.isInteger(index))return false;replay=choose(replay,index);if(!replay)return false;}
  return ['chapter','risk','poise','complete'].every(key=>value[key]===replay[key]);
}
