import { BUNDLED_FILMS } from './film-media.js';

const filmMemory = new Map();
let filmDB;
export async function openFilmDB() {
  if(filmDB)return filmDB;
  filmDB=new Promise((resolve,reject)=>{
    const request=indexedDB.open('ruju-film-assets',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('clips');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return filmDB;
}
export async function getFilmAsset(key) {
  if(filmMemory.has(key))return filmMemory.get(key);
  try {
    const db=await openFilmDB();
    const uploaded = await new Promise((resolve,reject)=>{const request=db.transaction('clips').objectStore('clips').get(key);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
    return uploaded || BUNDLED_FILMS[key];
  } catch{return BUNDLED_FILMS[key];}
}
export async function putFilmAsset(key,asset) {
  filmMemory.set(key,asset);
  try {
    const db=await openFilmDB();
    await new Promise((resolve,reject)=>{const tx=db.transaction('clips','readwrite');tx.objectStore('clips').put(asset,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
    return true;
  }catch{return false;}
}
