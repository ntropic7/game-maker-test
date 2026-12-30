// v0.35 항해하는 밤의 한 틱. 등대를 오가는 밤(sim.stepNight)과 하는 일이 달라 순서를 따로 둔다: 막 · 떼 · 사건 · 물때 · 습격 · 맡기기가 없고
// 길(voyageRoute.js) → 적 → 배(voyage.js) → 보스(voyageBoss.js) → 무기의 차례로 돈다. 무기와 카드 창은 두 밤이 같은 것을 쓴다.
import { updatePlayer } from './player.js';
import { recordTrail, updateLine } from './line.js';
import { mothUnit, updateEnemies, updateHazards, settleEnemyDeaths } from './enemies.js';
import { updateFiring, updateShots, updateTailLantern, updateCannon, updateComet, updateTwinCannon } from './combat.js';
import { startDawn, updateLighthouse } from './lighthouse.js';
import { updateMoves } from './bossMoves.js';
import { updateThread } from './thread.js';
import { updatePractice } from './practice.js';
import { updatePioWeapons } from './weapons.js';
import { updateBuilder } from './builder.js';
import { updatePickups } from './pickups.js';
import { updateFlares } from './flare.js';
import { updateMeet } from './meet.js';
import { updateEmbers } from './emberRun.js';
import { updateForms } from './evoForms.js';
import { updateTools } from './tools.js';
import { updateElements } from './elements.js';
import { smashElement } from './traits.js';
import { setupVoyage, updateVoyage, voyAfterDeaths } from './voyage.js';
import { setupRoute, updateRoute, voyageOver } from './voyageRoute.js';
import { updateVoyBoss } from './voyageBoss.js';
import { updateWater } from './voyageWater.js';
import { partsOnRam, partsThorn, updateParts } from './voyageParts.js';

// 판을 열 때(sim.startNight)
export function startVoyage(state) {
  setupVoyage(state);
  if (!state.voyage) return;
  setupRoute(state);
  state.voyage.onRam.push(partsOnRam, (st, foe) => smashElement(st, foe, mothUnit(st))); // 배의 장비 · 진화한 무기의 속성
  state.voyage.onBump = partsThorn;
}

// 도담이 세운 것은 배에 매달려 함께 간다(바다에 두고 가면 8초 만에 화면 밖이다)
function voyTow(state, dt) {
  const { builds, voyage } = state;
  if (!builds) return;
  for (const list of [builds.turrets, builds.mines, builds.totems, builds.scarecrows, builds.fires, builds.afterBursts]) for (const item of list) item.y += voyage.vy * dt;
}

export function stepVoyage(state, dt, scaled, input) {
  updatePlayer(state, scaled, input);
  recordTrail(state);
  if (state.thread) updateThread(state, scaled);
  updateLine(state, scaled);
  voyTow(state, scaled);
  updateRoute(state, scaled);
  updateEnemies(state, scaled);
  updateWater(state, scaled);
  updateVoyage(state, scaled);
  updateParts(state, scaled);
  updateVoyBoss(state, scaled);
  updateMoves(state);
  updateFiring(state, scaled);
  updatePioWeapons(state, scaled);
  if (state.builds) updateBuilder(state, scaled, input);
  updateShots(state, scaled);
  updateTools(state, scaled);
  updateElements(state, scaled);
  updateForms(state, scaled);
  updateEmbers(state, scaled);
  updateTailLantern(state, scaled);
  updateComet(state, scaled);
  updateCannon(state, scaled);
  updateTwinCannon(state, scaled);
  updateHazards(state, scaled);
  if (state.experiment) updatePractice(state);
  updateLighthouse(state, scaled);
  updatePickups(state, scaled);
  updateFlares(state);
  voyAfterDeaths(state);
  settleEnemyDeaths(state);
  if (state.enemies.some(enemy => enemy.dead)) state.enemies = state.enemies.filter(enemy => !enemy.dead);
  state.combo.timer = Math.max(0, state.combo.timer - scaled);
  if (state.bubbles.length) state.bubbles = state.bubbles.filter(bubble => bubble.until > state.t);
  updateMeet(state);
  if (voyageOver(state) && state.phase === 'playing') startDawn(state);
  if (state.phase === 'dawn') state.result = 'dawn';
}
