// v0.38 바다의 보스 셋(무쇠집게 · 대왕문어 · 이무기). 등대의 불을 노리고 거북의 앞을 막아선다.
//   저마다 등대를 치는 공격이 하나씩 있다: 무쇠집게는 등딱지를 움켜쥐고(grip), 대왕문어는 다리로 등대를 감고(wrap), 이무기는 등불을 물러 내리꽂힌다(lunge).
//   힘을 모으는 동안 그 몸(집게 · 다리 · 머리)이 금빛으로 빛난다. 그동안 세게 때리면 끊기고, 등대를 터뜨려도 떨어져 나간다. 못 끊어도 이길 수 있다.
//   나를 치는 공격은 모두 빨간 예고가 먼저 온다. 공격의 모양은 bossMoves.js(띠 · 고리 · 부채꼴)와 enemies.addHazard(둥근 자리). 그림은 render/voyageBossFx.js.
// 상태(boss.state): 'enter' 솟는다 · 'walk' 겨눈다 · 'reel' 끊겨서 젖혀졌다 · 그 밖은 공격마다(VB_MOVES의 이름 그대로)
// 사건: voyBossPart { x, y, id, kind, dur } · voyBossCut { x, y, id, kind } · voyBossBite { x, y, kind } · voyBossDown { x, y, kind, last } · voySurge { x, y }
import { SEA_HOME, VOYAGE_BOSS, VOYAGE_PRESS } from './voyageTable.js';
import { SHELL_X, SHELL_Y, shellPoint } from './voyageHull.js';
import { voyLight, voyNote, voyPeople, voyShock, voySpawn } from './voyage.js';
import { voyBall, voyEnter, voyLead } from './voyageFoes.js';
import { addHazard, spawnEnemy, syncMidboss } from './enemies.js';
import { addCone, addLane, addRing, bmSet, clearMoves, warnMove } from './bossMoves.js';
import { damageEnemy } from './damage.js';
import { damageLighthouse } from './beacon.js';
import { hurtPlayer } from './player.js';
import { emit } from './run.js';
import { deepScale, stepInfo } from './difficulty.js';
import { bossTitle } from './bossSpecial.js';
import { midbossName } from './midboss.js';
import { clamp, damp } from './math.js';


export function voyBossSpawn(state, kind) {
  const spec = VOYAGE_BOSS[kind];
  const { voyage, director, stats } = state;
  const hp = spec.hp * deepScale(state, 'bossHp');
  const { n } = stepInfo(state);
  const { x } = SEA_HOME;
  const y = SEA_HOME.y + spec.y;
  const name = bossTitle(n, midbossName(kind));
  const boss = spawnEnemy(state, kind, x, y, {
    midboss: true, voyBoss: true, look: n, name, hp, maxHp: hp, soakCap: spec.soak, radius: spec.radius, artSize: spec.size, state: 'enter', timer: spec.enter, timerMax: spec.enter, phase2: false,
    bx: 0, by: spec.y, deckAt: 0, move: null, airborne: false, part: [], arms: [], extraAt: state.t + 4, swimAt: state.t + 6, aimX: x, aimY: y, aim: Math.PI / 2, armX: x, armY: y, facing: 1, sea: true,
  });
  director.midboss = boss;
  director.actBossRef = boss;
  state.actBoss = { act: state.act, kind, id: boss.id, spawnAt: state.t, enrageAt: state.t + spec.enrage * VOYAGE_PRESS.rage[n - 1], enraged: false };
  if (state.act === 1) stats.midbossAt = state.t;
  if (state.act === 3) stats.bossAt = state.t;
  stats.midbosses.push({ id: boss.id, kind, at: Math.round(state.t * 10) / 10, defeatedAt: null });
  voyage.boss = boss;
  syncMidboss(state);
  voyNote(state, kind);
  emit(state, 'midbossSpawn', { x, y, id: boss.id, hp, name, kind, sea: true, last: state.act === 3 });
  return boss;
}

const vbQuick = boss => (boss.enraged ? 1.28 : boss.phase2 ? 1.12 : 1);
const vbMore = (state, from) => (state.step >= from ? 1 : 0);
const vbFree = state => state.phase === 'playing';
const vbHurt = state => VOYAGE_PRESS.hurt[state.step - 1];

// ── 등대를 치는 몸(금빛) ── 무기가 저절로 겨누는 적이다. 쓰러뜨리면 그 공격이 끊긴다
function vbPart(state, boss, kind, x, y, dur, weak, extra = {}) {
  const hp = boss.maxHp * weak;
  const part = voySpawn(state, kind, x, y, { hp, maxHp: hp, bossPart: boss.id, open: state.t + dur, soft: true, moored: false, ...extra });
  boss.part.push(part);
  emit(state, 'voyBossPart', { x, y, id: part.id, kind, dur });
  return part;
}
function vbDropParts(state, boss) {
  for (const part of boss.part) if (!part.dead) { part.dead = true; part.dissolved = true; }
  boss.part.length = 0;
  state.voyage.beam.wrap = 0;
}
// 끊겼다: 보스가 크게 휘청인다
function vbCut(state, boss, stun, share = 0.02) {
  vbDropParts(state, boss);
  clearMoves(state, boss.id);
  boss.sp = null;
  boss.arms.length = 0;
  boss.lane = null;
  boss.airborne = false;
  state.voyage.cuts = (state.voyage.cuts || 0) + 1;
  voyNote(state, `cut ${boss.kind}`);
  emit(state, 'voyBossCut', { x: boss.x, y: boss.y, id: boss.id, kind: boss.kind });
  state.hitStop = Math.max(state.hitStop, 0.1);
  bmSet(boss, 'reel', stun);
  damageEnemy(state, boss, boss.maxHp * share, 'burst', 0, 0, 0);
}
const vbPartsLeft = boss => boss.part.reduce((n, part) => n + (part.dead ? 0 : 1), 0);
function vbBite(state, boss, amount) {
  state.voyage.bites = (state.voyage.bites || 0) + 1;
  damageLighthouse(state, amount * vbHurt(state), boss.kind);
  emit(state, 'voyBossBite', { x: SEA_HOME.x, y: SEA_HOME.y, kind: boss.kind, id: boss.id });
}
// 등대가 터지면 등대에 붙은 것이 모두 떨어져 나간다(voyageStep이 맡기기 결과를 보고 부른다)
export function voyBossBurst(state) {
  const boss = state.director.midboss;
  if (!boss || boss.dead || !boss.voyBoss) return;
  if (boss.part.length || boss.state === 'lungeAim') vbCut(state, boss, VOYAGE_BOSS[boss.kind][boss.move]?.stun || 2, 0.03);
}

// 물마루 한 줄: 구멍 하나로 빠져나가거나 거북 뒤에 숨는다
function vbSurge(state, boss, spec, hole) {
  const y = SEA_HOME.y + boss.by + 40;
  for (let x = -330; x <= 330; x += spec.step) {
    if (Math.abs(SEA_HOME.x + x - hole) < spec.hole / 2) continue;
    voyBall(state, SEA_HOME.x + x, y, Math.PI / 2, spec.speed, { r: 13, kind: 'surge', life: 6 });
  }
  emit(state, 'voySurge', { x: boss.x, y, hole });
}
// 구멍은 거북이 막지 않는 양옆에 난다
const vbHole = state => SEA_HOME.x + state.rng.sign() * state.rng.range(150, 225);

// ── 공격 ── step이 true면 끝났다
const VB_MOVES = {
  // 무쇠집게: 큰 집게로 등딱지를 움켜쥔다
  grip: {
    start(state, boss, spec) {
      const { grip } = spec;
      const side = state.rng.sign();
      const dur = grip.warn / vbQuick(boss);
      boss.gripSide = side;
      boss.armX = SEA_HOME.x + side * 64;
      boss.armY = SEA_HOME.y - 52;
      bmSet(boss, 'gripAim', dur);
      vbPart(state, boss, 'claw', boss.armX, boss.armY, dur + grip.hold, grip.weak);
      emit(state, 'voyGripAim', { x: boss.armX, y: boss.armY, dur, id: boss.id });
    },
    step(state, boss, spec) {
      const { grip } = spec;
      if (!vbPartsLeft(boss)) { vbCut(state, boss, grip.stun); return false; }
      if (boss.timer > 0) {
        if (boss.state !== 'grip' || state.t < boss.next) return false;
        boss.next = state.t + 0.5;
        vbBite(state, boss, grip.bite * 0.5);
        return false;
      }
      if (boss.state === 'gripAim') {
        bmSet(boss, 'grip', grip.hold);
        boss.next = state.t + 0.5;
        vbBite(state, boss, grip.bite);
        return false;
      }
      vbDropParts(state, boss);
      return true;
    },
  },
  // 대왕문어: 다리가 솟아 등대를 감는다. 감긴 만큼 불빛이 어두워진다
  wrap: {
    start(state, boss, spec) {
      const { wrap } = spec;
      const n = wrap.n + (boss.phase2 ? 1 : 0) + vbMore(state, 4);
      const dur = wrap.warn / vbQuick(boss);
      const turn = state.rng.range(0, Math.PI * 2);
      boss.arms.length = 0;
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * Math.PI * 2;
        const at = shellPoint({ x: 0, y: 0 }, a, 16);
        const part = vbPart(state, boss, 'arm', at.x, at.y, dur + wrap.hold, wrap.weak, { a });
        boss.arms.push({ x: at.x, y: at.y, a, at: state.t, go: state.t + dur, end: state.t + dur + wrap.hold, part, hug: true, seed: i });
      }
      bmSet(boss, 'hugAim', dur);
      emit(state, 'voyWrapAim', { x: SHELL_X, y: SHELL_Y, dur, n, id: boss.id });
    },
    step(state, boss, spec) {
      const { wrap } = spec;
      const left = vbPartsLeft(boss);
      for (const arm of boss.arms) if (arm.part && arm.part.dead && !arm.cut) arm.cut = state.t;
      if (!left) { vbCut(state, boss, wrap.stun); return false; }
      if (boss.state === 'hugAim') {
        if (boss.timer > 0) return false;
        bmSet(boss, 'hug', wrap.hold);
        boss.next = state.t;
      }
      state.voyage.beam.wrap = left;
      if (state.t >= boss.next) {
        boss.next = state.t + 0.8;
        vbBite(state, boss, wrap.bite * left);
      }
      if (boss.timer > 0) return false;
      vbDropParts(state, boss);
      boss.arms.length = 0;
      return true;
    },
  },
  // 이무기: 옆에서 고개를 치켜들었다가 등불을 물러 내리꽂힌다. 그 길에 있으면 나도 다친다
  lunge: {
    start(state, boss, spec) {
      boss.left = (boss.phase2 ? 2 : 1) + vbMore(state, 4);
      vbAimLunge(state, boss, spec.lunge, spec.lunge.warn);
    },
    step(state, boss, spec) {
      const { lunge } = spec;
      if (boss.state === 'lungeAim') {
        if (boss.weakHp - boss.hp >= boss.maxHp * lunge.weak) { vbCut(state, boss, lunge.stun, 0.01); return false; }
        if (boss.timer > 0) return false;
        bmSet(boss, 'lunge', 0.42);
        boss.fromX = boss.x;
        boss.fromY = boss.y;
        emit(state, 'voyLunge', { x: boss.x, y: boss.y, id: boss.id });
        return false;
      }
      if (boss.state === 'lunge') {
        const k = clamp(1 - boss.timer / 0.42, 0, 1);
        boss.x = boss.fromX + (SEA_HOME.x - boss.fromX) * 0.72 * k * k;
        boss.y = boss.fromY + (SEA_HOME.y - 60 - boss.fromY) * 0.72 * k * k;
        if (boss.timer > 0) return false;
        vbBite(state, boss, lunge.bite);
        boss.left -= 1;
        bmSet(boss, 'lungeBack', 0.7);
        return false;
      }
      const k = clamp(1 - boss.timer / 0.7, 0, 1);
      boss.x = damp(boss.x, boss.fromX, 4 * k + 1, 1 / 60);
      boss.y = damp(boss.y, boss.fromY, 4 * k + 1, 1 / 60);
      if (boss.timer > 0) return false;
      if (boss.left > 0 && vbFree(state)) { vbAimLunge(state, boss, lunge, lunge.again); return false; }
      return true;
    },
  },
  // 집게를 치켜들었다가 내 자리에 내리꽂는다
  slam: {
    start(state, boss, spec) {
      boss.left = (boss.phase2 ? 2 : 1) + vbMore(state, 4);
      vbRaise(state, boss, spec.slam, spec.slam.warn);
    },
    step(state, boss, spec) {
      if (boss.timer > 0) return false;
      if (boss.state === 'clawUp') {
        boss.left -= 1;
        if (boss.left > 0 && vbFree(state)) vbRaise(state, boss, spec.slam, spec.slam.again);
        else bmSet(boss, 'stuck', spec.slam.stuck);
        return false;
      }
      return true;
    },
  },
  // 큰 집게를 옆으로 휘두른다: 반대쪽이나 먼 쪽으로 피한다
  sweep: {
    start(state, boss, spec) {
      boss.left = 1 + (boss.phase2 ? 1 : 0);
      boss.swingSide = state.player.x < boss.x ? 1 : -1; // 1 = 왼쪽 아래부터
      vbAimSweep(state, boss, spec.sweep, spec.sweep.warn);
    },
    step(state, boss, spec) {
      if (boss.timer > 0) return false;
      boss.left -= 1;
      if (boss.left > 0 && vbFree(state)) {
        boss.swingSide = -boss.swingSide;
        vbAimSweep(state, boss, spec.sweep, spec.sweep.again);
        return false;
      }
      return true;
    },
  },
  // 등에 진 난파선에서 바위를 집어 던진다
  barrels: {
    start(state, boss, spec) {
      const { warn, n, every, r } = spec.barrels;
      const count = n + (boss.phase2 ? 2 : 0) + vbMore(state, 3) * 2;
      for (let i = 0; i < count; i++) {
        const at = i ? { x: state.player.x + state.rng.range(-130, 130), y: state.player.y + state.rng.range(-120, 120) } : voyLead(state, warn, 0.4);
        addHazard(state, 'mortar', at.x, at.y, r, warn + i * every, { special: boss.id, quiet: true, barrel: true, fromX: boss.x + state.rng.range(-40, 40), fromY: boss.y - 170 });
      }
      bmSet(boss, 'foam', warn + count * every);
      warnMove(state, 'mortar', state.player.x, state.player.y, warn);
      emit(state, 'voyFire', { x: boss.x, y: boss.y - 170, a: -Math.PI / 2, big: true, mortar: true });
    },
    step: (state, boss) => boss.timer <= 0,
  },
  surge: {
    start(state, boss, spec) {
      boss.left = (boss.phase2 ? 3 : 2) + vbMore(state, 3);
      boss.hole = vbHole(state);
      bmSet(boss, boss.kind === 'imugi' ? 'spoutCall' : 'foam', spec.surge.warn);
      if (boss.kind === 'imugi') boss.sp = { t: 0 };
      warnMove(state, 'surge', boss.x, boss.y, spec.surge.warn);
    },
    step(state, boss, spec, dt) {
      if (boss.sp) boss.sp.t += dt;
      if (boss.timer > 0) return false;
      if (boss.left <= 0) { boss.sp = null; return true; }
      vbSurge(state, boss, spec.surge, boss.hole);
      boss.left -= 1;
      boss.hole = vbHole(state);
      boss.timer = boss.left > 0 ? spec.surge.gap : 0.5;
      return false;
    },
  },
  // 물속으로 잠겨 화면 옆에서 솟아, 내 앞을 통째로 밀고 지나간다
  dash: {
    start(state, boss, spec) {
      bmSet(boss, 'sink', spec.dash.sink);
      boss.airborne = true;
      boss.left = 1 + vbMore(state, 4);
      emit(state, 'voyDive', { x: boss.x, y: boss.y, kind: boss.kind });
    },
    step(state, boss, spec, dt) {
      const { dash } = spec;
      if (boss.state === 'sink') {
        if (boss.timer > 0) return false;
        vbAimDash(state, boss, dash);
      } else if (boss.state === 'dashAim') {
        if (state.t < boss.lane.go) return false;
        boss.airborne = false;
        bmSet(boss, 'dash', dash.run);
        emit(state, 'crabDash', { x: boss.x, y: boss.y, id: boss.id });
      } else if (boss.state === 'dash') {
        const k = clamp((state.t - boss.lane.go) / dash.run, 0, 1);
        boss.x = boss.lane.x + boss.lane.dx * boss.lane.len * k;
        boss.y = boss.lane.y;
        if (k < 1) return false;
        boss.left -= 1;
        boss.airborne = true;
        if (boss.left > 0 && vbFree(state)) { vbAimDash(state, boss, dash); return false; }
        boss.lane = null;
        bmSet(boss, 'rise', dash.back);
        boss.x = SEA_HOME.x + boss.bx;
        boss.y = SEA_HOME.y + spec.y;
        emit(state, 'voyDive', { x: boss.x, y: boss.y, kind: boss.kind, up: true });
      } else if (boss.timer <= 0) {
        boss.airborne = false;
        return true;
      }
      return false;
    },
  },

  // 다리가 화면 옆에서 솟아 물을 내려친다. 친 다리는 잠시 물에 붙어 있다
  slap: {
    start(state, boss, spec) {
      const { slap } = spec;
      const n = slap.n + (boss.phase2 ? 1 : 0) + vbMore(state, 4);
      const go = state.t + slap.warn / vbQuick(boss);
      boss.arms.length = 0;
      const at = voyLead(state, slap.warn, 0.35);
      const from = state.rng.chance(0.5) ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const side = (i % 2 ? -1 : 1) * from;
        const row = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * slap.apart;
        const y = clamp(at.y + row, SEA_HOME.y - 260, SEA_HOME.y + 330);
        const x = SEA_HOME.x - side * 330;
        const a = Math.atan2(clamp((at.y - y) * 0.35, -60, 60) + state.rng.range(-40, 40), side * 300);
        const arm = { x, y, a, len: slap.len, half: slap.half, at: state.t, go, end: go + slap.stay, cut: 0, seed: i };
        boss.arms.push(arm);
        addLane(state, boss.id, 'armSlap', x, y, a, slap.len, slap.half, go - state.t);
      }
      bmSet(boss, 'slap', go - state.t);
      warnMove(state, 'armSlap', at.x, at.y, go - state.t);
    },
    step(state, boss, spec) {
      if (boss.timer > 0) return false;
      if (boss.state === 'slap') {
        bmSet(boss, 'hold', spec.slap.stay);
        return false;
      }
      boss.arms.length = 0;
      return true;
    },
  },
  // 발밑에서 다리가 차례로 솟는다: 멈추지 않고 달려야 한다
  pillars: {
    start(state, boss, spec) {
      boss.left = spec.pillars.n + (boss.phase2 ? 2 : 0) + vbMore(state, 3);
      boss.next = 0;
      bmSet(boss, 'rise', boss.left * spec.pillars.every + spec.pillars.warn);
      warnMove(state, 'armRise', state.player.x, state.player.y, spec.pillars.warn);
    },
    step(state, boss, spec, dt) {
      boss.next -= dt;
      if (boss.left > 0 && boss.next <= 0 && vbFree(state)) {
        boss.next = spec.pillars.every;
        boss.left -= 1;
        const at = voyLead(state, spec.pillars.warn, 0.55);
        addHazard(state, 'armRise', at.x, at.y, spec.pillars.r, spec.pillars.warn, { special: boss.id, quiet: true });
      }
      return boss.timer <= 0;
    },
  },
  // 먹물로 화면을 가리고 새끼 문어를 푼다
  ink: {
    start(state, boss, spec) {
      emit(state, 'inkScreen', { x: boss.x, y: boss.y, dur: spec.ink.dur });
      const n = spec.ink.squids + (boss.phase2 ? 2 : 0);
      for (let i = 0; i < n; i++) voySpawn(state, 'octo', boss.x + (i - (n - 1) / 2) * 62, boss.y + 80, { side: i % 2 ? 1 : -1, tough: 0.6, fireAt: state.t + 1.4 + i * 0.3 });
      bmSet(boss, 'ink', 1.1);
      boss.sp = { t: 0 };
    },
    step(state, boss, spec, dt) {
      boss.sp.t += dt;
      if (boss.timer > 0) return false;
      boss.sp = null;
      return true;
    },
  },
  // 거북 밑으로 잠겨 들어 다리를 뻗고 돌린다: 다리와 함께 거북 둘레를 돈다
  spin: {
    start(state, boss, spec) {
      bmSet(boss, 'sink', spec.spin.sink);
      boss.airborne = true;
      emit(state, 'voyDive', { x: boss.x, y: boss.y, kind: boss.kind });
    },
    step(state, boss, spec, dt) {
      const { spin } = spec;
      if (boss.timer > 0) return false;
      if (boss.state === 'sink') {
        boss.x = SHELL_X;
        boss.y = SHELL_Y;
        const dir = state.rng.sign();
        const n = spin.arms + vbMore(state, 4);
        const a0 = Math.atan2(state.player.y - boss.y, state.player.x - boss.x) + Math.PI / n;
        for (let i = 0; i < n; i++) addLane(state, boss.id, 'armWhirl', boss.x, boss.y, a0 + (i / n) * Math.PI * 2, spin.r + spin.len, spin.half, spin.warn, spin.time, { spin: dir * spin.turn * (boss.phase2 ? 1.2 : 1), r0: 70 });
        boss.sp = { t: 0, dir, k: 0 };
        bmSet(boss, 'under', spin.warn);
        warnMove(state, 'armWhirl', boss.x, boss.y, spin.warn);
      } else if (boss.state === 'under') {
        bmSet(boss, 'whirl', spin.time);
        emit(state, 'voyDive', { x: boss.x, y: boss.y, kind: boss.kind, up: true });
      } else if (boss.state === 'whirl') {
        boss.sp = null;
        boss.x = SEA_HOME.x + boss.bx;
        boss.y = SEA_HOME.y + spec.y;
        bmSet(boss, 'rise2', spin.back);
      } else {
        boss.airborne = false;
        return true;
      }
      return false;
    },
  },

  // 긴 몸이 거북 밑을 지나 바다를 가로지른다. 다 지나가면 잠깐 고개를 떨군다
  pass: {
    start(state, boss, spec) {
      bmSet(boss, 'sink', spec.pass.sink);
      boss.airborne = true;
      boss.left = (boss.phase2 ? 2 : 1) + vbMore(state, 3);
      boss.lane = null;
      emit(state, 'imugiSink', { x: boss.x, y: boss.y });
    },
    step(state, boss, spec) {
      const { pass } = spec;
      if (boss.state === 'sink') {
        if (boss.timer <= 0) vbAimPass(state, boss, pass, pass.warn);
      } else if (boss.state === 'passAim') {
        if (state.t < boss.lane.go) return false;
        boss.airborne = false;
        bmSet(boss, 'pass', boss.lane.end - state.t);
        emit(state, 'imugiPass', { x: boss.x, y: boss.y, a: boss.lane.a });
      } else if (boss.state === 'pass') {
        // 어디를 맞혀도 맞는다: boss.x, y는 나와 가장 가까운 몸통
        const { lane } = boss;
        const at = Math.min(lane.pos, lane.len);
        const tail = clamp(lane.pos - lane.tail, 0, at);
        const near = clamp((state.player.x - lane.x) * lane.dx + (state.player.y - lane.y) * lane.dy, tail, at);
        boss.x = lane.x + lane.dx * near;
        boss.y = lane.y + lane.dy * near;
        if (state.t < lane.end) return false;
        boss.left -= 1;
        boss.airborne = true;
        if (boss.left > 0 && vbFree(state)) { vbAimPass(state, boss, pass, pass.again); return false; }
        boss.lane = null;
        vbDizzy(state, boss, pass.stun);
      } else if (boss.state === 'stun') {
        return boss.timer <= 0;
      }
      return false;
    },
  },
  spit: {
    start(state, boss, spec) {
      boss.left = spec.spit.waves + (boss.phase2 ? 1 : 0) + vbMore(state, 3);
      boss.spits = boss.left;
      boss.aim = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
      bmSet(boss, 'spit', spec.spit.warn);
      emit(state, 'imugiSpitAim', { x: boss.x, y: boss.y, a: boss.aim, dur: spec.spit.warn });
    },
    step(state, boss, spec) {
      if (boss.timer > 0) return false;
      const { spit } = spec;
      const n = spit.n + ((boss.spits - boss.left) % 2) + vbMore(state, 4) * 2;
      for (let i = 0; i < n; i++) voyBall(state, boss.x + Math.cos(boss.aim) * 60, boss.y - 20 + Math.sin(boss.aim) * 40, boss.aim + (i - (n - 1) / 2) * spit.spread, spit.speed, { r: 11, kind: 'water' });
      emit(state, 'imugiSpit', { x: boss.x, y: boss.y, a: boss.aim, n });
      boss.left -= 1;
      if (boss.left <= 0) return true;
      boss.aim = Math.atan2(state.player.y - boss.y, state.player.x - boss.x);
      bmSet(boss, 'spit', spit.gap);
      return false;
    },
  },
  // 벼락: 내 자리와 둘레에 차례로 떨어진다
  thunder: {
    start(state, boss, spec) {
      boss.left = spec.thunder.waves + (boss.phase2 ? 1 : 0) + vbMore(state, 3);
      boss.next = 0.25;
      boss.sp = { t: 0 };
      bmSet(boss, 'thunder', boss.left * spec.thunder.gap + 0.7);
    },
    step(state, boss, spec, dt) {
      const { warn, gap, n, r, near } = spec.thunder;
      boss.sp.t += dt;
      boss.next -= dt;
      if (boss.left > 0 && boss.next <= 0 && vbFree(state)) {
        boss.left -= 1;
        boss.next = gap;
        const at = voyLead(state, warn, 0.5);
        const turn = state.rng.range(0, Math.PI * 2);
        for (let i = 0; i <= n; i++) {
          const a = turn + (i / n) * Math.PI * 2;
          const d = i ? near * state.rng.range(0.85, 1.35) : 0;
          addHazard(state, 'bolt', at.x + Math.cos(a) * d, at.y + Math.sin(a) * d, r, warn, { special: boss.id, quiet: true });
        }
        warnMove(state, 'bolt', at.x, at.y, warn);
      }
      if (boss.timer > 0) return false;
      boss.sp = null;
      return true;
    },
  },
  // 몸으로 거북을 통째로 감아 조인다: 도는 틈으로 빠져나간다. 다 조이면 등대가 삐걱거린다
  coil: {
    start(state, boss, spec) {
      const { coil } = spec;
      const { player } = state;
      const x = SHELL_X;
      const y = SHELL_Y;
      const gap = Math.atan2(player.y - y, player.x - x) + state.rng.sign() * state.rng.range(1.4, 2.4);
      const ring = addRing(state, boss.id, 'coil', x, y, coil, [gap], coil.warn, state.rng.sign() * coil.turn * (boss.phase2 ? 1.25 : 1));
      boss.sp = { t: 0, ring };
      boss.airborne = true;
      boss.x = x;
      boss.y = y;
      bmSet(boss, 'coil', ring.end - state.t);
      warnMove(state, 'coil', x, y, coil.warn);
    },
    step(state, boss, spec, dt) {
      if (boss.state === 'coil') {
        const { ring } = boss.sp;
        boss.sp.t += dt;
        if (ring.on) {
          boss.airborne = false;
          const a = Math.atan2(state.player.y - ring.y, state.player.x - ring.x);
          boss.x = ring.x + Math.cos(a) * ring.r;
          boss.y = ring.y + Math.sin(a) * ring.r;
        }
        if (boss.timer > 0) return false;
        // 다 조였다: 가운데가 터진다
        emit(state, 'hazardImpact', { kind: 'crush', x: ring.x, y: ring.y, r: ring.r1 });
        if (vbFree(state) && Math.hypot(state.player.x - ring.x, state.player.y - ring.y) < ring.r1) hurtPlayer(state, 'coil');
        vbBite(state, boss, 2);
        boss.sp = null;
        vbDizzy(state, boss, spec.coil.dizzy);
        return false;
      }
      return boss.timer <= 0;
    },
  },
  // 여의주 빛줄기 둘이 양쪽에서 모여든다: 머리 바로 아래만 안전하다
  beams: {
    start(state, boss, spec) {
      const { beams } = spec;
      boss.sp = { t: 0 };
      boss.bx = clamp(state.player.x - SEA_HOME.x, -140, 140) * 0.6;
      boss.hold = true;
      const rate = (beams.from - beams.to) / Math.max(0.1, beams.time - 0.25);
      for (const side of [-1, 1]) addLane(state, boss.id, 'beam', boss.x, boss.y - 30, Math.PI / 2 + side * beams.from, beams.len, beams.half, beams.warn, beams.time, { spin: -side * rate, r0: 40 });
      bmSet(boss, 'beams', beams.warn + beams.time);
      warnMove(state, 'beam', boss.x, boss.y, beams.warn);
    },
    step(state, boss, spec, dt) {
      boss.sp.t += dt;
      if (boss.timer > 0) return false;
      boss.sp = null;
      boss.hold = false;
      return true;
    },
  },
};

function vbAimLunge(state, boss, lunge, warn) {
  const dur = warn / vbQuick(boss);
  const a = -Math.PI / 2 + state.rng.sign() * state.rng.range(0.5, 1.25);
  boss.x = SEA_HOME.x + Math.cos(a) * 262;
  boss.y = SEA_HOME.y + Math.sin(a) * 300;
  boss.airborne = false;
  boss.facing = SEA_HOME.x > boss.x ? 1 : -1;
  boss.aim = Math.atan2(SEA_HOME.y - 40 - boss.y, SEA_HOME.x - boss.x);
  boss.weakHp = boss.hp;
  boss.weakMax = boss.maxHp * lunge.weak;
  boss.lane = addLane(state, boss.id, 'imugiLunge', boss.x, boss.y, boss.aim, Math.hypot(SEA_HOME.x - boss.x, SEA_HOME.y - 40 - boss.y) - 70, 40, dur, 0);
  bmSet(boss, 'lungeAim', dur);
  emit(state, 'voyLungeAim', { x: boss.x, y: boss.y, dur, id: boss.id });
}
function vbRaise(state, boss, slam, warn) {
  const at = voyLead(state, warn, slam.lead);
  const dx = at.x - boss.x;
  const dy = at.y - boss.y;
  const d = Math.hypot(dx, dy) || 1;
  const reach = Math.min(slam.reach, d);
  boss.aim = Math.atan2(dy, dx);
  boss.armX = boss.x + (dx / d) * reach;
  boss.armY = boss.y + (dy / d) * reach;
  boss.facing = dx > 0 ? 1 : -1;
  const dur = warn / vbQuick(boss);
  bmSet(boss, 'clawUp', dur);
  addHazard(state, 'clawSlam', boss.armX, boss.armY, slam.r, dur, { special: boss.id });
  emit(state, 'crabClaw', { x: boss.x, y: boss.y, tx: boss.armX, ty: boss.armY, dur, id: boss.id });
}
function vbAimSweep(state, boss, sweep, warn) {
  const dur = warn / vbQuick(boss);
  const a = Math.PI / 2 + boss.swingSide * 0.52;
  addCone(state, boss.id, 'clawSweep', boss.x, boss.y - 10, a, sweep.half, 0, sweep.r, dur);
  boss.sp = { swing: { a, half: sweep.half, side: -boss.swingSide, at: state.t, go: state.t + dur } };
  bmSet(boss, 'sweep', dur + 0.36);
  warnMove(state, 'clawSweep', boss.x, boss.y, dur);
}
function vbAimDash(state, boss, dash) {
  const side = state.player.x > SEA_HOME.x ? 1 : -1; // 먼 쪽에서 온다
  let y = clamp(voyLead(state, dash.warn, 0.4).y, SEA_HOME.y - 250, SEA_HOME.y + 270);
  if (Math.abs(y - SHELL_Y) < 158) y = SHELL_Y + (y < SHELL_Y ? -158 : 158); // 거북은 비켜 지나간다
  boss.lane = addLane(state, boss.id, 'crabDash', SEA_HOME.x - side * 400, y, side > 0 ? 0 : Math.PI, 800, dash.half, dash.warn, dash.run);
  boss.aim = boss.lane.a;
  boss.x = boss.lane.x;
  boss.y = y;
  bmSet(boss, 'dashAim', dash.warn);
  warnMove(state, 'crabDash', SEA_HOME.x, y, dash.warn);
}
function vbAimPass(state, boss, pass, warn) {
  const { player, rng } = state;
  const last = boss.lane;
  const a = last ? last.a + rng.sign() * rng.range(1.0, 1.7) : rng.range(0.15, 0.9) * rng.sign() + (rng.chance(0.5) ? Math.PI : 0);
  boss.lane = addLane(state, boss.id, 'imugiPass', player.x - Math.cos(a) * pass.from, player.y - Math.sin(a) * pass.from, a, pass.len, pass.half, warn, pass.run, { tail: pass.tail });
  boss.x = boss.lane.x;
  boss.y = boss.lane.y;
  bmSet(boss, 'passAim', warn);
  warnMove(state, 'imugiPass', player.x, player.y, warn);
}
// 고개를 떨군다: 겨누지 않는 틈
function vbDizzy(state, boss, time) {
  boss.x = clamp(state.player.x + state.rng.range(-60, 60), SEA_HOME.x - 150, SEA_HOME.x + 150);
  boss.y = SEA_HOME.y - 250;
  boss.airborne = false;
  bmSet(boss, 'stun', time);
  emit(state, 'imugiSurface', { x: boss.x, y: boss.y });
}

// 싸우는 동안에도 바다는 비지 않는다(작은 떼는 voyageRoute.vrBossFry): 센 적 · 떠내려오는 사람(사람을 올려 터뜨리면 등대에 붙은 것이 떨어진다)
const VB_GUESTS = Object.freeze({ 1: ['crab', 'star', 'puffer'], 2: ['eel', 'shark', 'octo'], 3: ['eel', 'shark', 'star'] });
function vbExtras(state, boss) {
  const { rng } = state;
  if (state.t >= boss.extraAt) {
    boss.extraAt = state.t + rng.range(6, 8) / VOYAGE_PRESS.acts[state.act - 1];
    const list = VB_GUESTS[state.act];
    const a = rng.range(0, 1) * Math.PI; // 아래쪽 반에서: 위는 보스의 자리다
    const kind = list[rng.int(0, list.length - 1)];
    for (let i = 0; i < 2; i++) voyEnter(state, kind, a, { shift: (i - 0.5) * 60 });
  }
  if (state.t >= boss.swimAt) {
    boss.swimAt = state.t + rng.range(7.5, 9.5);
    voyPeople(state, SEA_HOME.x + rng.sign() * rng.range(130, 240), SEA_HOME.y - 330 + rng.range(-30, 60), 5, 40);
  }
}

// 몸에 닿으면 다친다(밀리지 않는다)
function vbTouch(state, boss) {
  const { player } = state;
  if (boss.airborne || boss.state === 'enter' || boss.state === 'pass' || boss.state === 'dash' || boss.state === 'coil' || boss.state === 'reel') return; // 달리는 몸은 그 띠가 맞힌다
  const spec = VOYAGE_BOSS[boss.kind];
  if (Math.hypot(player.x - boss.x, (player.y - boss.y) / 0.8) < spec.touch * 0.86) hurtPlayer(state, boss.kind);
}

// 쓰러졌다(상자를 놓는 settleEnemyDeaths보다 먼저 부른다)
export function settleVoyBoss(state) {
  const boss = state.voyage.boss;
  if (!boss || !boss.dead || boss.downed) return;
  boss.downed = true;
  const last = state.act === 3;
  vbDropParts(state, boss);
  clearMoves(state, boss.id);
  state.enemyShots.length = 0;
  state.hazards.length = 0;
  state.hitStop = Math.max(state.hitStop, 0.24);
  state.voyage.safeUntil = state.t + 2.4;
  boss.x = clamp(boss.x, SEA_HOME.x - 170, SEA_HOME.x + 170);
  boss.y = clamp(boss.y, SEA_HOME.y - 330, SEA_HOME.y + 120);
  if (last) boss.dissolved = true; // 마지막 보스는 상자를 남기지 않는다: 새벽이 온다
  voyNote(state, `down ${boss.kind}`);
  emit(state, 'voyBossDown', { x: boss.x, y: boss.y, id: boss.id, kind: boss.kind, look: boss.look, last });
  voyShock(state, SEA_HOME.x, SEA_HOME.y, 700, 9, 260, 'shock', boss);
  voyLight(state, boss.x, boss.y, 90);
  voyPeople(state, boss.x, boss.y + 40, last ? 4 : 8, 60);
  if (last) {
    const record = state.stats.midbosses.find(item => item.id === boss.id);
    if (record) record.defeatedAt = Math.round(state.t * 10) / 10;
    emit(state, 'bossDefeated', { x: boss.x, y: boss.y });
  }
}

export function updateVoyBoss(state, dt) {
  const boss = state.director.midboss;
  if (!boss || boss.dead || !boss.voyBoss) return;
  const spec = VOYAGE_BOSS[boss.kind];
  boss.kvx = boss.kvy = 0;
  if (!boss.phase2 && boss.hp <= boss.maxHp * 0.5) {
    boss.phase2 = true;
    boss.deckAt = 0;
    emit(state, 'midbossPhase2', { x: boss.x, y: boss.y, id: boss.id, kind: boss.kind });
  }
  // 기절 · 얼음 · 잠은 멈추지 않고 느려지게만 한다
  const held = boss.stun > 0 || boss.sleep > 0 || boss.frozenUntil > state.t;
  if (boss.stun > 0) boss.stun -= dt;
  if (boss.sleep > 0) boss.sleep -= dt;
  if (boss.frozenUntil > state.t + 1.2) boss.frozenUntil = state.t + 1.2;
  boss.timer -= dt * (held && boss.state === 'walk' ? 0.45 : 1);
  if (boss.state === 'enter') {
    boss.x = SEA_HOME.x;
    boss.y = SEA_HOME.y + spec.y;
    if (boss.timer <= 0) bmSet(boss, 'walk', 0.7);
    return vbHold(boss);
  }
  vbExtras(state, boss);
  if (boss.state === 'reel') {
    if (boss.timer <= 0) bmSet(boss, 'walk', spec.gap / vbQuick(boss));
  } else if (boss.state === 'walk') {
    if (boss.timer <= 0 && vbFree(state)) {
      const deck = boss.phase2 ? spec.deck2 : spec.deck;
      boss.move = deck[boss.deckAt % deck.length];
      boss.deckAt += 1;
      VB_MOVES[boss.move].start(state, boss, spec);
    }
  } else if (VB_MOVES[boss.move].step(state, boss, spec, dt)) {
    boss.sp = null;
    bmSet(boss, 'walk', spec.gap / vbQuick(boss));
  }
  // 자리: 거북의 앞에서 천천히 좌우로 움직인다. 크게 움직이는 공격 동안은 그 공격이 자리를 정한다
  if (boss.state === 'walk' || boss.state === 'recover' || (boss.state === 'reel' && boss.kind !== 'imugi')) {
    const want = Math.sin(state.t * 0.52 + boss.id) * spec.sway + clamp(state.player.x - SEA_HOME.x, -80, 80) * 0.4;
    boss.bx = damp(boss.bx, want, 1.4, dt);
    boss.x = damp(boss.x, SEA_HOME.x + boss.bx, 3, dt);
    boss.y = damp(boss.y, SEA_HOME.y + spec.y, 3, dt);
    boss.facing = state.player.x > boss.x ? 1 : -1;
  }
  vbTouch(state, boss);
  vbHold(boss);
}
// 바깥에서 민 자리를 되돌리는 거울(syncMidboss)이 읽는다
function vbHold(boss) {
  boss.holdX = boss.x;
  boss.holdY = boss.y;
}
