// Assembles Hongmen: terrain, camp, tents, flora and effects.
import * as THREE from 'three';
import { createGround, createRanges, heightAt } from './terrain.js';
import { materials } from './mats.js';
import { buildCamp } from './camp.js';
import { buildSoldierTents, buildGreatTent, greatTentColliders } from './tents.js';
import { buildFlora } from './flora.js';
import { buildHall } from './hall.js';
import { Effects } from './fx.js';
import { Collision } from './collide.js';

export function buildWorld(stage, { quality = 'high' } = {}) {
  const { scene, renderer } = stage;
  const M = materials(renderer);
  scene.add(createGround());
  scene.add(createRanges());
  const camp = buildCamp(M);
  scene.add(camp.root);
  scene.add(buildSoldierTents(M));
  const tent = buildGreatTent(M);
  scene.add(tent);
  const hall = buildHall(M);
  scene.add(hall.root);
  scene.add(buildFlora(M, { grass: quality === 'high' ? 7000 : 2500 }));
  const fires = [...camp.fires, ...hall.fires];
  const fx = new Effects(scene, fires, { lights: quality === 'high' ? 6 : 4, rain: quality === 'high' ? 9000 : 4000 });
  stage.pipeline.fxHidden.push(...fx.hidden);
  const collision = new Collision([...camp.colliders, ...greatTentColliders(), ...hall.colliders]);
  return { M, camp, tent, hall, fx, collision, heightAt, fires };
}
