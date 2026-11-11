import test from 'node:test';
import assert from 'node:assert/strict';
import { stories } from '../dist/stories.js';
import { filmClips,startFilm,filmClipId,finishClip,decideFilm,validFilm } from '../dist/film-engine.js';
test('each screenplay has 19 uniquely named real-video slots',()=>{
  for(const s of stories){const clips=filmClips(s);assert.equal(clips.length,19);assert.equal(new Set(clips.map(c=>c.id)).size,19);assert.ok(clips.every(c=>c.text.length));}
});
test('choices require finishing a scene and play distinct consequence videos',()=>{
  const s=stories[0], initial=startFilm(s);
  assert.equal(decideFilm(initial,s,0),null);
  const decision=finishClip(initial,s);
  assert.equal(decision.decision,true);
  for(let i=0;i<3;i++){
    const branch=decideFilm(decision,s,i);
    assert.equal(filmClipId(branch),`outcome-0-${i}`);
    assert.equal(decideFilm(branch,s,0),null);
    const next=finishClip(branch,s);
    assert.equal(filmClipId(next),'scene-1');assert.equal(next.decision,false);
    assert.ok(validFilm(next,s));
  }
});
test('complete film reaches ending footage before showing completion',()=>{
  const s=stories[0];let film=startFilm(s);
  for(let step=0;step<4;step++){
    assert.equal(filmClipId(film),`scene-${step}`);
    film=finishClip(film,s);film=decideFilm(film,s,0);
    assert.ok(validFilm(film,s));film=finishClip(film,s);
  }
  assert.equal(film.phase,'ending');assert.equal(film.complete,false);assert.ok(validFilm(film,s));
  film=finishClip(film,s);assert.equal(film.complete,true);assert.equal(film.game.log.length,4);
});
test('video save validation rejects malformed roles, steps, and timestamps',()=>{
  const s=stories[0], film=startFilm(s);assert.ok(validFilm(film,s));
  assert.equal(validFilm({...film,time:-1},s),false);
  assert.equal(validFilm({...film,game:{...film.game,step:99}},s),false);
  assert.equal(validFilm({...film,phase:'outcome',choice:9},s),false);
});
