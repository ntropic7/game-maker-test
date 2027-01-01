// v0.38 갯마을 한 틱. 과수원(sim.stepNight)과 같은 규칙 파일을 쓰되 다섯이 다르다: 막 · 떼 · 사건표 자리에 바닷길(voyageRoute.js),
// 단계 규칙 자리에 물과 하늘(voyageWater.js)과 바다의 밤(voyageNight.js)이 돌고, 등대 불빛과 거북(voyage.js) · 거북의 장비(voyageParts.js) · 바다의 보스(voyageBoss.js)가 더 있다.
// 줄 · 맡기기 · 대폭발 · 등대 체력 · 무기와 카드는 과수원의 것을 그대로 부른다.
import { updatePlayer } from './player.js';
import { recordTrail, updateLine, updateLost } from './line.js';
import { updateEnemies, updateHazards, settleEnemyDeaths } from './enemies.js';
import { updateFiring, updateShots, updateTailLantern, updateCannon, updateComet, updateTwinCannon } from './combat.js';
import { startDawn, updateLighthouse } from './lighthouse.js';
import { updateBeacon } from './beacon.js';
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
import { setupVoyage, updateVoyage, voyJoin, voySpin, voyTow } from './voyage.js';
import { settleFoes } from './voyageFoes.js';
import { setupRoute, updateRoute, voyageOver } from './voyageRoute.js';
import { settleVoyBoss, updateVoyBoss, voyBossBurst } from './voyageBoss.js';
import { updateWater } from './voyageWater.js';
import { updateNight } from './voyageNight.js';
import { partsOnBank, updateParts } from './voyageParts.js';

// 판을 열 때(sim.startNight)
export function startVoyage(state) {
  setupVoyage(state);
  if (state.voyage) setupRoute(state);
}

// 등대가 한 일(맡기기 시작 · 터짐)을 보고 불빛 · 북 · 폭탄이 뒤따른다. 이번 틱에 새로 난 사건만 읽는다
function vsAnswer(state, from) {
  const { events } = state;
  for (let i = from; i < events.length; i++) {
    const event = events[i];
    if (event.type === 'bankStart') voySpin(state);
    else if (event.type === 'bankResult' && event.charged) {
      if (event.tier === 'gold' || event.tier === 'dazzling') voySpin(state, true); // 대폭발 뒤에는 불빛이 잠깐 굵고 뜨겁다
      voyBossBurst(state);
      partsOnBank(state);
    }
  }
}

export function stepVoyage(state, dt, scaled, input) {
  updatePlayer(state, scaled, input);
  recordTrail(state);
  if (state.thread) updateThread(state, scaled);
  updateLine(state, scaled);
  voyTow(state);
  voyJoin(state);
  updateLost(state, scaled);
  updateRoute(state, scaled);
  updateEnemies(state, scaled);
  updateWater(state, scaled);
  updateNight(state, scaled);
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
  const mark = state.events.length;
  updateLighthouse(state, scaled);
  vsAnswer(state, mark);
  updateBeacon(state, scaled);
  updatePickups(state, scaled);
  updateFlares(state);
  settleFoes(state, scaled);
  settleVoyBoss(state);
  settleEnemyDeaths(state);
  if (state.enemies.some(enemy => enemy.dead)) state.enemies = state.enemies.filter(enemy => !enemy.dead);
  state.combo.timer = Math.max(0, state.combo.timer - scaled);
  if (state.bubbles.length) state.bubbles = state.bubbles.filter(bubble => bubble.until > state.t);
  updateMeet(state);
  if (voyageOver(state) && state.phase === 'playing') startDawn(state);
  if (state.phase === 'dawn') state.result = 'dawn';
}
