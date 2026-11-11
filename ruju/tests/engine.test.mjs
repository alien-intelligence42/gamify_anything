import test from 'node:test';
import assert from 'node:assert/strict';
import { stories, getScene } from '../dist/stories.js';
import { applyChoice, createState, endingIndex, buildCustomStory, validState } from '../dist/engine.js';

test('all 8 roles have playable complete routes to all 3 endings',()=>{
  for(const story of stories) for(let role=0;role<story.roles.length;role++) {
    const endings=new Set();
    function walk(state) {
      assert.ok(validState(state,story));
      const scene=getScene(story,state.step,role);
      assert.ok(scene.narrative && scene.dialogue && scene.choices.length===3);
      for(let choice=0;choice<3;choice++) {
        const next=applyChoice(state,scene,choice);
        if(!next)continue;
        assert.ok(next.stats.every(n=>n>=0&&n<=100));
        assert.equal(next.log.length,state.step+1);
        assert.ok(validState(next,story));
        if(state.step===story.chapters.length-1)endings.add(endingIndex(next.stats));
        else walk({...next,step:next.step+1,pending:false});
      }
    }
    walk(createState(story,role));
    assert.deepEqual([...endings].sort(),[0,1,2],`${story.title}/${story.roles[role].name} has unreachable endings`);
  }
});
test('choices cannot be applied twice or bypass insight requirements',()=>{
  const state=createState(stories[0]);
  const scene=getScene(stories[0],0,0);
  const next=applyChoice(state,scene,0);
  assert.equal(applyChoice(next,scene,0),null);
  assert.equal(state.log.length,0);
  assert.equal(applyChoice({...state,step:2},getScene(stories[0],2,0),0),null);
  assert.equal(applyChoice(state,scene,99),null);
});
test('custom stories retain all source content and use the supplied identity',()=>{
  const text='深夜的城门外传来急促的马蹄声。守城将领接到消息，援军要到明日清晨才能抵达。他望着疲惫的士兵，知道这一夜不能再靠空洞的承诺度过。粮仓里的粮食已经不多，城内的人仍在等候新的安排。一位陌生使者忽然来到营前，带来一封没有署名的信。将领必须查清来人的意图，再决定是否打开城门。';
  const story=buildCustomStory({title:'风雪守城',text,character:'守城将领',goal:'守住城门'});
  assert.equal(story.chapters.length,4);
  assert.equal(story.source,text);
  assert.equal(story.chapters.map(c=>c.excerpt).join(''),text);
  assert.ok(story.chapters[0].narrative.includes('守城将领'));
  assert.ok(story.roles[0].goal.includes('守住城门'));
  assert.ok(validState(createState(story),story));
});
test('single-paragraph input produces four different excerpts and validates length',()=>{
  const text='甲'.repeat(100)+'乙'.repeat(100)+'丙'.repeat(100)+'丁'.repeat(100);
  const story=buildCustomStory({title:'长夜',text,character:'旅人',goal:'回家'});
  assert.equal(story.chapters.map(c=>c.excerpt).join(''),text);
  assert.equal(new Set(story.chapters.map(c=>c.excerpt)).size,4);
  assert.throws(()=>buildCustomStory({title:'短文',text:'太短',character:'旅人',goal:'回家'}));
  assert.throws(()=>buildCustomStory({title:'',text,character:'旅人',goal:'回家'}));
});
test('invalid save data is rejected',()=>{
  const state=createState(stories[0]);
  assert.equal(validState({...state,stats:[NaN,50,50]},stories[0]),false);
  assert.equal(validState({...state,role:10},stories[0]),false);
  assert.equal(validState({...state,step:20},stories[0]),false);
  assert.equal(validState({...state,log:[{}]},stories[0]),false);
  assert.equal(validState(null,stories[0]),false);
});
