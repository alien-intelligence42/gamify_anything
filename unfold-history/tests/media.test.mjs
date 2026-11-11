import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { BUNDLED_FILMS, BUNDLED_POSTERS } from '../dist/film-media.js';
import { filmClips } from '../dist/film-engine.js';
import { stories } from '../dist/stories.js';

test('every Hongmen story, consequence and ending has a bundled MP4',async()=>{
  const clips=filmClips(stories[0]);
  assert.equal(clips.length,19);
  for(const clip of clips){
    const media=BUNDLED_FILMS['hongmen/'+clip.id];
    assert.ok(media,`Missing ${clip.id}`);
    const file=await readFile(new URL('../dist/'+media.url,import.meta.url));
    assert.equal(file.toString('ascii',4,8),'ftyp');
    assert.ok(file.length>10000);
    assert.ok(media.duration>=5);
    assert.ok(media.captions.length>0);
    for(const cue of media.captions){assert.ok(cue.start>=0&&cue.end>cue.start&&cue.end<=media.duration);assert.ok(cue.text);}
  }
  assert.ok(BUNDLED_POSTERS.hongmen);
});

test('alternative choices reference distinct choreography and video files',()=>{
  for(let step=0;step<4;step++){
    const media=[0,1,2].map(choice=>BUNDLED_FILMS[`hongmen/outcome-${step}-${choice}`]);
    assert.equal(new Set(media.map(m=>m.url)).size,3);
    assert.equal(new Set(media.map(m=>m.choreography)).size,3);
  }
});
