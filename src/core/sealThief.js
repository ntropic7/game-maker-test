// v0.21 3차 보강 D2 「득템은 등대까지」 긴장(Core-M, 설계 §5.1): 봉인 도둑 부엉이.
// QA 2차 측정에서 봉인을 채 가는 판이 0%였다. 상자가 피오 줄 안에 있으면 부엉이가 다가오다 맞아 쓰러져, 지켜 가는 긴장이 없었다.
// - 봉인 상자가 줄에 서면(sealJoin) META.seal.thief.delay초 뒤, 피오에게서 가장 먼 가장자리 밖에 도둑 부엉이가 count[막]마리 나온다
//   (1막 1 · 2막 1 · 3막 2). 나오는 순간 경고 한 줄(GROWTH_COPY.seal.thief, 주인공 줄 by[char].thief 먼저)과 사건 sealThief.
// - 상자 하나에 perBox번까지 부르고, 이미 그 상자를 노리는 도둑이 살아 있으면 다시 부르지 않는다.
// - 도둑은 ENEMIES.owl과 같은 몸에 속도 ×speed · 체력 ×hp, 표시 enemy.thief = true · enemy.thiefFor = 상자 id.
//   그 상자(없으면 다른 봉인)만 노리고 봉인만 챈다. reach 안에 들면 예고(그림자 원 0.9초)를 시작하고, 예고 동안 원이 상자를 따라간다
//   (움직이는 줄에서도 채 간다: 막으려면 예고 동안 쏘아 떨구거나 등대에 맡긴다). 채 가면 기존 둥지 규칙(25초, loot.nestDrop)을 따르고,
//   상자를 든 부엉이는 무거워 느리게 난다(META.seal.carryScale). 노릴 봉인이 없어지면(맡김·둥지·새벽) 가장 가까운 가장자리로 떠난다
//   (enemies.updateOwl 'leave', 사건 thiefLeave, 보상 없음).
// - 등대 곁에서 쓰러뜨린 보스의 상자는 등대에서 META.seal.minFromLighthouse까지 튀어 나가 떨어진다(loot.sealDropSpot): 지켜 갈 길이 생긴다.
// - 막 숨 고르기(D5) 동안은 새 적이 나오지 않으므로 쉼표가 끝날 때까지 기다렸다 부른다.
// 봉인 상자는 성장 판(state.meta)에만 있으므로 옛 판·테스트에는 아무 일도 없다(난수도 쓰지 않는다).
// 사건: sealThief {x, y, count, edge: 'left'|'right'|'top'|'bottom', weapon, ids} (그림·소리: 가장자리 표시·경고음, 도둑은 기존 부엉이 그림·사건)
import { META } from './config.js';
import { emit } from './run.js';
import { clamp } from './math.js';
import { spawnEnemy } from './enemies.js';
import { actBreakOn } from './director.js';
import { metaSay } from './meta.js';
import { GROWTH_COPY } from './growthCopy.js';

// 그 상자를 노리는 도둑이 살아 있나
export function sealThiefAlive(state, box) {
  for (const enemy of state.enemies) if (!enemy.dead && enemy.thief && enemy.thiefFor === box.id) return true;
  return false;
}

// 매 틱(sim.stepNight, 진행자 다음): 줄에 선 봉인 상자마다 도둑 예정 시각을 잡고, 때가 되면 부른다.
export function updateSealThieves(state) {
  if (!state.meta || state.phase !== 'playing') return;
  const spec = META.seal.thief;
  for (const box of state.line) {
    if (!box.seal || box.thiefAt !== undefined || (box.thiefWaves || 0) >= spec.perBox || sealThiefAlive(state, box)) continue;
    box.thiefAt = state.t + state.rng.range(spec.delay[0], spec.delay[1]);
  }
  if (actBreakOn(state)) return; // 쉼표 동안 새 적 없음(D5): 끝나면 곧바로 부른다
  for (const list of [state.line, state.lost]) {
    for (const box of list) {
      if (!box.seal || box.thiefAt === undefined || state.t < box.thiefAt) continue;
      box.thiefAt = undefined;
      // 그사이 둥지로 갔거나(다른 부엉이) 이 상자를 노리는 도둑이 이미 있으면 부르지 않는다
      if (box.nest || sealThiefAlive(state, box)) continue;
      box.thiefWaves = (box.thiefWaves || 0) + 1;
      summonSealThieves(state, box);
    }
  }
}

// 피오에게서 가장 먼 가장자리 밖에 도둑 부엉이를 부른다. 부른 부엉이 목록을 돌려준다.
export function summonSealThieves(state, box) {
  const spec = META.seal.thief;
  const act = Math.max(1, Math.min(spec.count.length - 1, state.act || 1));
  const count = spec.count[act] || 0;
  if (count <= 0) return [];
  const { player, world } = state;
  const edges = [
    { id: 'left', d: player.x },
    { id: 'right', d: world.width - player.x },
    { id: 'top', d: player.y },
    { id: 'bottom', d: world.height - player.y },
  ];
  let edge = edges[0];
  for (const item of edges) if (item.d > edge.d) edge = item;
  const owls = [];
  for (let i = 0; i < count; i++) {
    const shift = (i - (count - 1) / 2) * spec.spread;
    const side = edge.id === 'left' || edge.id === 'right';
    const x = side ? (edge.id === 'left' ? -spec.outset : world.width + spec.outset) : clamp(player.x + shift, 60, world.width - 60);
    const y = side ? clamp(player.y + shift, 60, world.height - 60) : (edge.id === 'top' ? -spec.outset : world.height + spec.outset);
    const owl = spawnEnemy(state, 'owl', x, y, { thief: true, thiefFor: box.id });
    if (!owl) continue;
    owl.speed *= spec.speed;
    owl.hp *= spec.hp;
    owl.maxHp = owl.hp;
    owls.push(owl);
  }
  if (!owls.length) return owls;
  emit(state, 'sealThief', { x: owls[0].x, y: owls[0].y, count: owls.length, edge: edge.id, weapon: box.seal, ids: owls.map(owl => owl.id) });
  metaSay(state, GROWTH_COPY.seal.by, 'thief', state.night.looks ? GROWTH_COPY.seal.thiefShore : GROWTH_COPY.seal.thief, 2.6, 'danger');
  return owls;
}
