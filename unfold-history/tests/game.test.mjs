import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,collect,choose,ending,validState,clues,pendingDuel,settle,duels,chapters,access,canScout,ACCESS} from '../game/state.js';

test('3D story has reachable routes to all three endings, fights won or lost',()=>{
 const outcomes=new Set();let routes=0;
 function visit(state){
  if(pendingDuel(state)){visit(settle(state,true));visit(settle(state,false));return;}
  if(state.complete){assert.ok(validState(JSON.parse(JSON.stringify(state))));outcomes.add(ending(state).id);routes++;assert.equal(choose(state,0),null);return;}
  for(let i=0;i<3;i++){const next=choose(state,i);if(next)visit(next);}
 }
 visit({...freshState(),clues:Object.keys(clues)});
 // 3*3 * (2+1+2) * (2+2+1) branches once each duel splits into a win and a loss.
 assert.equal(routes,225);assert.deepEqual([...outcomes].sort(),['escape','narrow','trapped']);
});
test('a pending fight blocks the story until it is settled exactly once',()=>{
 let state=collect(freshState(),'signal');
 for(const i of [0,0])state=choose(state,i);
 state=choose(state,0);assert.equal(pendingDuel(state).id,'zhuang');assert.equal(choose(state,0),null);
 assert.ok(validState(state),'a save taken mid-fight can resume into the fight');
 const won=settle(state,true),lost=settle(state,false);
 assert.ok(won.risk<lost.risk&&won.poise>lost.poise);assert.equal(settle(won,true),null);assert.equal(pendingDuel(won),null);
 assert.ok(choose(won,1));assert.ok(validState(won));
 assert.equal(validState({...won,bouts:[{chapter:2,won:false}]}),false);
 assert.equal(validState({...won,bouts:[{chapter:0,won:true}]}),false);
 assert.equal(validState({...won,bouts:'x'}),false);
 for(const d of Object.values(duels))assert.ok(d.foes.length===d.at.length);
});
test('older saves without fight records still load',()=>{
 let state=choose(freshState(),0);const {bouts,...old}=state;assert.ok(validState(old));
});
test('discovered evidence unlocks actions and cannot be collected twice',()=>{
 let state=choose(freshState(),0);
 assert.equal(choose(state,1),null);
 state=collect(state,'ally');assert.ok(choose(state,1));assert.equal(collect(state,'ally'),state);assert.equal(collect(state,'bogus'),state);
 state=choose(state,1);assert.equal(choose(state,0),null);state=collect(state,'signal');assert.ok(choose(state,0));
});
test('a complete route without optional evidence remains playable',()=>{
 let state=freshState();for(const index of [0,0,1,1]){state=choose(state,index);assert.ok(state);}assert.ok(state.complete);assert.ok(validState(state));
});
test('resume validates replayed stats, chapter, choices and evidence',()=>{
 let state=freshState();state=collect(state,'route');state=choose(state,0);assert.ok(validState(JSON.parse(JSON.stringify(state))));
 for(const invalid of [null,{}, {...state,risk:99},{...state,chapter:4},{...state,complete:true},{...state,decisions:[9]},{...state,clues:['invalid']},{...state,clues:['route','route']},{...state,decisions:[0,1],chapter:2}])assert.equal(validState(invalid),false);
});

test('every act target is reachable by 刘邦, and every clue by someone',()=>{
 chapters.forEach((c,n)=>{assert.equal(access('liu',c.target,n),null,`第${n+1}幕 ${c.target}`);for(const h of ['zhang','guard'])if(h!==c.target&&!ACCESS[c.target]?.who.includes(h))assert.ok(access(h,c.target,n));});
 for(const id of ['bo','cup','fan','exit'])for(let n=0;n<4;n++)assert.ok(['liu','zhang','guard'].some(h=>access(h,id,n)===null&&canScout(h,id)),`${id} 第${n+1}幕`);
 assert.equal(canScout('liu','exit'),false);assert.ok(canScout('guard','exit'));assert.ok(Object.keys(ACCESS).length);
});
