// v0.19 강건성 훑기(헤드리스, QA): 캐릭터마다 봇이 아닌 "아무렇게나 누르는" 입력(멈춤·직진·원 그리기·등대로·떨림)으로 판을 끝까지 돌린다.
// 매 틱 불변식: 좌표·체력 NaN 없음 · 카드·상자 창은 하네스가 닫는다(창에 갇히지 않음, 상자는 일부러 안 눌러 저절로 받기도 본다) ·
// 나방 수 ≤ ENEMY_CAP(전체 ≤ ENEMY_CAP + 60) · 적 탄 ≤ SPINES.cap · 빛 방울 ≤ motes.cap · 하트·등대 불빛·빛·레벨 범위 · 시간 배율 0~1.
// 절반은 "죽지 않는" 판(하트·등대 불빛을 매 틱 채운다)이라 늦은 물결·중간 보스·보스전까지 간다.
// 기본은 가볍게(캐릭터마다 2판, 300초). 전체 훑기: ROBUST_SEEDS=10 ROBUST_SECONDS=480 node --test test/core/v019-robust.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, rerollCards, STEP } from '../../src/core/sim.js';
import { canReroll } from '../../src/core/lighthouse.js';
import { createRng } from '../../src/core/rng.js';
import { ENEMY_CAP, SPINES, ECONOMY } from '../../src/core/config.js';
import { LIGHT_LEVELS } from '../../src/core/items.js';

const EXP = { pio: null, daol: 'weaver', dodam: 'builder' };
const SEEDS = Math.max(1, Number(process.env.ROBUST_SEEDS) || 2);
const SECONDS = Math.max(30, Number(process.env.ROBUST_SECONDS) || 300);
const PHASES = new Set(['playing', 'cards', 'chest', 'dawn', 'fallen', 'ended']);
const STUCK_TICKS = ECONOMY.chest.autoClaim * 60 + 30; // 상자 저절로 받기(실제 8초)보다 오래 같은 창이면 갇힌 것
const finite = v => typeof v === 'number' && Number.isFinite(v);
const NON_MOTH_SLACK = 60;

// 아무렇게나 누르는 엄지: 0.3~1.6초마다 동작을 바꾼다(멈춤 20% · 직진 40% · 원 그리기 20% · 등대로 12% · 떨림 8%)
function randomThumb(rng) {
  let mode = 'still';
  let until = 0;
  let dir = { x: 0, y: 0 };
  let center = null;
  let spin = 1;
  return state => {
    const { player } = state;
    if (state.t >= until) {
      until = state.t + rng.range(0.3, 1.6);
      const roll = rng.next();
      mode = roll < 0.2 ? 'still' : roll < 0.6 ? 'dir' : roll < 0.8 ? 'circle' : roll < 0.92 ? 'home' : 'jitter';
      const a = rng.range(0, Math.PI * 2);
      dir = { x: Math.cos(a), y: Math.sin(a) };
      const r = rng.range(40, 120);
      center = { x: player.x + Math.cos(a) * r, y: player.y + Math.sin(a) * r, r };
      spin = rng.sign();
    }
    if (mode === 'still') return { x: 0, y: 0 };
    if (mode === 'dir') return dir;
    if (mode === 'jitter') { const a = rng.range(0, Math.PI * 2); return { x: Math.cos(a), y: Math.sin(a) }; }
    const tx = mode === 'home' ? state.lighthouse.x : center.x;
    const ty = mode === 'home' ? state.lighthouse.y : center.y;
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy) || 1;
    if (mode === 'home') return { x: dx / d, y: dy / d };
    // 원: 접선 + 반지름 맞추기
    const radial = Math.max(-1, Math.min(1, (d - center.r) / 30));
    const vx = (-dy / d) * spin + (dx / d) * radial;
    const vy = (dx / d) * spin + (dy / d) * radial;
    const v = Math.hypot(vx, vy) || 1;
    return { x: vx / v, y: vy / v };
  };
}

function checkItems(list, label, problems, t) {
  for (const item of list) {
    if (!finite(item.x) || !finite(item.y)) { problems.push(`${label} NaN t=${t.toFixed(1)}`); return; }
  }
}

// 한 판 훑기. 문제(문자열)와 요약을 돌려준다.
export function sweepRun(char, seed, { seconds = SECONDS, immortal = false } = {}) {
  const rng = createRng(seed * 7919 + 13);
  const state = startNight({ seed, firstNight: false, event: null, slot80: 'dodam', experiment: EXP[char] });
  const thumb = randomThumb(rng);
  const problems = [];
  const peak = { enemies: 0, moths: 0, shots: 0, motes: 0 };
  const seen = { boss: false, midboss: false, cards: 0, chests: 0, autoChests: 0, rerolls: 0 };
  let sameWindow = 0;
  let lastLight = 0;
  let skipChest = false;
  let guard = 0;
  while (state.phase !== 'ended' && state.t < seconds && guard++ < (seconds + 120) * 60) {
    if (immortal) {
      state.player.hearts = state.player.maxHearts;
      state.lighthouse.hp = state.lighthouse.maxHp;
    }
    if (state.phase === 'cards' || state.phase === 'chest') sameWindow++;
    else sameWindow = 0;
    if (sameWindow > STUCK_TICKS) { problems.push(`${state.phase} 창에 갇힘 t=${state.t.toFixed(1)}`); break; }
    if (state.phase === 'cards') {
      const offer = state.cards.offer;
      if (!offer || !offer.length) { problems.push(`빈 카드 창 t=${state.t.toFixed(1)}`); break; }
      if (canReroll(state) && rng.chance(0.2) && rerollCards(state)) seen.rerolls++;
      const pick = state.cards.offer[rng.int(0, state.cards.offer.length - 1)];
      if (!chooseCard(state, pick.id)) problems.push(`카드 고르기 실패 ${pick.id} t=${state.t.toFixed(1)}`);
      seen.cards++;
    } else if (state.phase === 'chest') {
      // 상자는 하나 건너 하나(첫 상자는 바로, 둘째는 기다림 …) 눌러 받지 않고 저절로 받기(실제 autoClaim초)를 기다린다
      if (sameWindow === 1) { seen.chests++; skipChest = seen.chests % 2 === 0; }
      if (!skipChest) claimChest(state);
    }
    stepNight(state, STEP, state.phase === 'playing' ? thumb(state) : { x: 0, y: 0 });
    for (const e of drainEvents(state)) {
      if (e.type === 'bossArrive') seen.boss = true;
      else if (e.type === 'midbossSpawn') seen.midboss = true;
      else if (e.type === 'chestClaimed' && e.auto) seen.autoChests++;
    }
    const t = state.t;
    if (!PHASES.has(state.phase)) problems.push(`알 수 없는 phase ${state.phase}`);
    if (!(state.timeScale >= 0 && state.timeScale <= 1)) problems.push(`timeScale ${state.timeScale} t=${t.toFixed(1)}`);
    let moths = 0;
    let motes = 0;
    for (const e of state.enemies) {
      if (e.kind === 'moth' && !e.elite) moths++;
      if (!finite(e.x) || !finite(e.y) || !finite(e.hp)) { problems.push(`적 ${e.kind} NaN t=${t.toFixed(1)}`); break; }
    }
    for (const p of state.pickups) {
      if (p.kind === 'mote') motes++;
      if (!finite(p.x) || !finite(p.y) || !finite(p.value || 0)) { problems.push(`땅 물건 ${p.kind} NaN t=${t.toFixed(1)}`); break; }
    }
    peak.enemies = Math.max(peak.enemies, state.enemies.length);
    peak.moths = Math.max(peak.moths, moths);
    peak.shots = Math.max(peak.shots, state.enemyShots.length);
    peak.motes = Math.max(peak.motes, motes);
    if (moths > ENEMY_CAP) problems.push(`나방 ${moths} > ${ENEMY_CAP} t=${t.toFixed(1)}`);
    // 나방이 아닌 적(빛갉이·밤송이·사과·애벌레·부엉이·우두머리·중간 보스·꼬리물이·재덩이)은 상한 위로 60까지(qa-explore 적 상한과 같은 기준)
    if (state.enemies.length > ENEMY_CAP + NON_MOTH_SLACK) problems.push(`적 ${state.enemies.length} > ${ENEMY_CAP}+${NON_MOTH_SLACK} t=${t.toFixed(1)}`);
    if (state.enemyShots.length > SPINES.cap) problems.push(`적 탄 ${state.enemyShots.length} > ${SPINES.cap} t=${t.toFixed(1)}`);
    if (motes > ECONOMY.motes.cap) problems.push(`빛 방울 ${motes} > ${ECONOMY.motes.cap} t=${t.toFixed(1)}`);
    const { player, lighthouse } = state;
    if (!finite(player.x) || !finite(player.y)) problems.push(`피오 NaN t=${t.toFixed(1)}`);
    if (!(player.hearts >= 0 && player.hearts <= player.maxHearts)) problems.push(`하트 ${player.hearts}/${player.maxHearts} t=${t.toFixed(1)}`);
    if (!(lighthouse.hp >= 0 && lighthouse.hp <= lighthouse.maxHp)) problems.push(`등대 불빛 ${lighthouse.hp}/${lighthouse.maxHp} t=${t.toFixed(1)}`);
    if (!finite(state.light) || state.light < lastLight) problems.push(`빛 ${lastLight} → ${state.light} t=${t.toFixed(1)}`);
    lastLight = state.light;
    if (state.level > LIGHT_LEVELS.length + 1) problems.push(`레벨 ${state.level} t=${t.toFixed(1)}`);
    if (guard % 30 === 0) {
      checkItems(state.line, '줄', problems, t);
      checkItems(state.lost, '길 잃은 주민', problems, t);
      checkItems(state.shots, '탄', problems, t);
      checkItems(state.enemyShots, '적 탄', problems, t);
      if (state.boss && (!finite(state.boss.x) || !finite(state.boss.y) || !finite(state.boss.hp))) problems.push(`보스 NaN t=${t.toFixed(1)}`);
      const mb = state.director.midboss;
      if (mb && !mb.dead && (!finite(mb.x) || !finite(mb.y) || !finite(mb.hp))) problems.push(`중간 보스 NaN t=${t.toFixed(1)}`);
      if (state.builds) for (const key of ['turrets', 'mines', 'totems', 'scarecrows']) checkItems(state.builds[key] || [], key, problems, t);
      if (state.thread) checkItems(state.thread.points, '빛실', problems, t);
    }
    if (problems.length > 5) break;
  }
  if (state.phase !== 'ended' && state.t < seconds - 1 && !problems.length) problems.push(`틱 한도에서 멈춤 t=${state.t.toFixed(1)} phase ${state.phase}`);
  return { problems, peak, seen, t: state.t, phase: state.phase, result: state.result, level: state.level };
}

test(`강건성 훑기: 캐릭터 3명 × ${SEEDS}시드(절반은 죽지 않는 판) × ${SECONDS}초, 아무렇게나 누르는 입력에도 NaN·갇힌 창·상한 넘침이 없다`, { timeout: 30 * 60 * 1000 }, () => {
  const report = [];
  const notes = [];
  for (const char of Object.keys(EXP)) {
    for (let i = 0; i < SEEDS; i++) {
      const seed = 5003 + i * 97;
      const immortal = i % 2 === 0;
      const r = sweepRun(char, seed, { immortal });
      report.push(...r.problems.map(p => `${char}/${seed}${immortal ? '(불사)' : ''}: ${p}`));
      notes.push(`${char}/${seed}${immortal ? '(불사)' : ''} ${r.result || r.phase} ${r.t.toFixed(0)}초 Lv${r.level} 적 최대 ${r.peak.enemies}(나방 ${r.peak.moths}) 적 탄 ${r.peak.shots} 빛 방울 ${r.peak.motes} 카드 ${r.seen.cards} 상자 ${r.seen.chests}(저절로 ${r.seen.autoChests}) 다시 뽑기 ${r.seen.rerolls}${r.seen.midboss ? ' 중간보스' : ''}${r.seen.boss ? ' 보스' : ''}`);
      if (immortal) assert.ok(r.t >= SECONDS - 1 || r.result === 'dawn', `${char}/${seed}: 죽지 않는 판은 끝까지 간다(${r.t.toFixed(0)}초)`);
    }
  }
  if (process.env.ROBUST_VERBOSE) console.log(notes.join('\n'));
  assert.deepEqual(report, []);
});
