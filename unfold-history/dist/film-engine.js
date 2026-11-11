import { createState, applyChoice, endingIndex } from './engine.js';
import { getScene } from './stories.js';

export function filmClips(story) {
  return [
    ...story.chapters.flatMap((scene, step) => [
      {id:`scene-${step}`, label:`第 ${step+1} 幕 · ${scene.title}`, kind:'scene', step, text:scene.narrative, dialogue:scene.dialogue},
      ...scene.choices.map((choice,index)=>({id:`outcome-${step}-${index}`,label:`${step+1}.${index+1} · ${choice.text}`,kind:'outcome',step,choice:index,text:choice.outcome}))
    ]),
    ...story.endings.map((ending,index)=>({id:`ending-${index}`,label:`结局 · ${ending.title}`,kind:'ending',ending:index,text:ending.text}))
  ];
}
export function startFilm(story) {
  return {game:createState(story,0),phase:'scene',choice:null,decision:false,time:0,complete:false};
}
export function filmClipId(film) {
  if(film.phase==='ending')return `ending-${endingIndex(film.game.stats)}`;
  if(film.phase==='outcome')return `outcome-${film.game.step}-${film.choice}`;
  return `scene-${film.game.step}`;
}
export function finishClip(film,story) {
  if(film.phase==='scene')return {...film,decision:true,time:0};
  if(film.phase==='ending')return {...film,complete:true,time:0};
  if(film.game.step===story.chapters.length-1)return {...film,phase:'ending',game:{...film.game,finished:true},time:0};
  return {...film,phase:'scene',choice:null,decision:false,time:0,game:{...film.game,step:film.game.step+1,pending:false}};
}
export function decideFilm(film,story,index) {
  if(film.phase!=='scene'||!film.decision||film.complete)return null;
  const game=applyChoice(film.game,getScene(story,film.game.step,0),index);
  return game?{...film,game,choice:index,phase:'outcome',decision:false,time:0}:null;
}
export function validFilm(film,story) {
  if(!film||!story||!film.game||!['scene','outcome','ending'].includes(film.phase))return false;
  const game=film.game;
  if(game.storyId!==story.id||game.role!==0||!Number.isInteger(game.step)||game.step<0||game.step>=story.chapters.length)return false;
  if(!Array.isArray(game.stats)||game.stats.length!==3||!game.stats.every(n=>Number.isFinite(n)&&n>=0&&n<=100))return false;
  if(!Array.isArray(game.log)||game.log.length!==(game.step+(film.phase==='scene'?0:1)))return false;
  if(film.phase==='outcome'&&(!Number.isInteger(film.choice)||film.choice<0||film.choice>2))return false;
  return Number.isFinite(film.time)&&film.time>=0&&typeof film.decision==='boolean'&&typeof film.complete==='boolean';
}
