import test from 'node:test';
import assert from 'node:assert/strict';
import {freshState,collect,choose,ending,validState,clues} from '../game/state.js';

test('3D story has reachable routes to all three endings',()=>{
 const outcomes=new Set();let routes=0;
 function visit(state){if(state.complete){assert.ok(validState(state));outcomes.add(ending(state).id);routes++;assert.equal(choose(state,0),null);return;}for(let i=0;i<3;i++){const next=choose(state,i);if(next)visit(next);}}
 visit({...freshState(),clues:Object.keys(clues)});
 assert.equal(routes,81);assert.deepEqual([...outcomes].sort(),['escape','narrow','trapped']);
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
