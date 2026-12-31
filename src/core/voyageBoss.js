// v0.35 바다의 보스 셋(무쇠집게 · 대왕문어 · 이무기). 화면 위쪽을 채우는 큰 몸이 창과 함께 버티고 서고, 나는 그 아래 물에서 피하며 쏜다.
//   금빛 약속은 보스에게도 같다: 크게 치고 나면 집게 · 다리 · 머리가 물에 박혀 금빛으로 빛난다 → 들이받으면 크게 깎인다(안 들이받아도 이긴다).
//   체력이 다하면 몸 전체가 금빛으로 부서지고, 뱃머리로 마지막 한 방을 먹인다(놓쳐도 잠시 뒤 스스로 쓰러진다).
// 공격의 모양은 bossMoves.js(띠 · 고리 · 부채꼴)와 enemies.addHazard(둥근 자리)를 그대로 쓴다. 그림은 render/voyageBossFx.js.
// 상태(boss.state): 'enter' 솟는다 · 'walk' 겨눈다 · 'reel' 들이받혀 젖혀졌다 · 'broken' 금빛으로 부서졌다 · 그 밖은 공격마다(MOVES의 이름 그대로)
// 사건: voyBossPart { x, y, id, kind, dur } · voyBossRam { x, y, id, kind } · voyBossBreak { x, y, kind } · voyBossSmash { x, y, kind, last } · voySurge { x, y }
import { VOYAGE, VOYAGE_BOSS, VOYAGE_PRESS } from './voyageTable.js';
import { voyGap, voyShip } from './voyageHull.js';
import { voyLight, voyNote, voyPeople, voyShock, voySpawn, voyVolley } from './voyage.js';
import { voyBall, voyLead, voySchool, voyShipIn } from './voyageFoes.js';
import { addHazard, spawnEnemy, syncMidboss } from './enemies.js';
import { addCone, addLane, addRing, bmSet, clearMoves, warnMove } from './bossMoves.js';
import { damageEnemy, killEnemy } from './damage.js';
import { hurtPlayer } from './player.js';
import { emit } from './run.js';
import { deepScale, stepInfo } from './difficulty.js';
import { bossTitle } from './bossSpecial.js';
import { midbossName } from './midboss.js';
import { clamp, damp } from './math.js';

const VB_BREAK = 7; // 금빛으로 부서진 채 뱃머리를 기다리는 시간
const VB_HULL = 0.012; // 이만큼 남으면 부서진다(그 아래로는 탄이 깎지 못한다)

export function voyBossSpawn(state, kind) {
  const spec = VOYAGE_BOSS[kind];
  const { voyage, director, stats } = state;
  const hp = spec.hp * deepScale(state, 'bossHp');
  const { n } = stepInfo(state);
  const x = voyage.cam.x;
  const y = voyage.cam.y + spec.y;
  const name = bossTitle(n, midbossName(kind));
  const boss = spawnEnemy(state, kind, x, y, {
    midboss: true, voyBoss: true, look: n, name, hp, maxHp: hp, hull: hp * VB_HULL, soakCap: spec.soak, radius: spec.radius, artSize: spec.size, state: 'enter', timer: spec.enter, timerMax: spec.enter, phase2: false,
    bx: 0, by: spec.y, deckAt: 0, move: null, airborne: false, part: [], arms: [], extraAt: state.t + 4, fryAt: state.t + 3, swimAt: state.t + 9, dirX: 0, dirY: 1, aimX: x, aimY: y, aim: Math.PI / 2, armX: x, armY: y, facing: 1, sea: true,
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

// 금빛으로 빛나는 몸(집게 · 다리): 들이받으면 보스가 크게 깎이고 젖혀진다
function vbGold(state, boss, kind, x, y, dur, extra = {}) {
  const part = voySpawn(state, kind, x, y, { airborne: true, ramOpen: state.t + dur, moored: false, bossPart: boss.id, onSmash: vbRammed, ...extra });
  boss.part.push(part);
  emit(state, 'voyBossPart', { x, y, id: part.id, kind, dur });
  return part;
}
function vbDropParts(state, boss) {
  for (const part of boss.part) if (!part.dead) { part.dead = true; part.dissolved = true; }
  boss.part.length = 0;
}
function vbRammed(state, part) {
  const boss = state.director.midboss;
  if (!boss || boss.dead || boss.id !== part.bossPart) return;
  const spec = VOYAGE_BOSS[boss.kind];
  voyNote(state, `hit ${part.kind}`);
  emit(state, 'voyBossRam', { x: part.x, y: part.y, id: boss.id, kind: boss.kind });
  state.voyage.rammed[part.kind] = true;
  damageEnemy(state, boss, boss.maxHp * spec.ram, 'burst', 0, 0, 0);
  if (part.arm) part.arm.cut = state.t;
  if (boss.kind === 'kingCrab' && !boss.cracked) { vbDropParts(state, boss); clearMoves(state, boss.id); bmSet(boss, 'reel', 1.25); }
}

// 물마루 한 줄: 구멍 하나로 빠져나간다
function vbSurge(state, boss, spec, hole) {
  const { cam } = state.voyage;
  const y = cam.y + boss.by + 40;
  for (let x = -VOYAGE.view.w - 20; x <= VOYAGE.view.w + 20; x += spec.step) {
    if (Math.abs(cam.x + x - hole) < spec.hole / 2) continue;
    voyBall(state, cam.x + x, y, Math.PI / 2, spec.speed, { r: 13, kind: 'surge', life: 6 });
  }
  emit(state, 'voySurge', { x: boss.x, y, hole });
}
const vbHole = (state, spread) => clamp(state.player.x + state.rng.range(-spread, spread), state.voyage.cam.x - 190, state.voyage.cam.x + 190);

// ── 공격 ── start가 false면 이번엔 건너뛴다. step이 true면 끝났다
const VB_MOVES = {
  // 집게를 치켜들었다가 내리꽂는다. 다 치고 나면 집게가 물 밑 바위에 박힌다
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
        else {
          bmSet(boss, 'stuck', spec.slam.stuck);
          vbGold(state, boss, 'claw', boss.armX, boss.armY, spec.slam.stuck);
        }
        return false;
      }
      vbDropParts(state, boss);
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
  // 등에 진 난파선에서 술통이 쏟아진다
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
      boss.hole = vbHole(state, 110);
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
      boss.hole = vbHole(state, 150);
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
      const { cam } = state.voyage;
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
        boss.x = cam.x + boss.bx;
        boss.y = cam.y + spec.y;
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
      const { cam } = state.voyage;
      const n = slap.n + (boss.phase2 ? 1 : 0) + vbMore(state, 4);
      const go = state.t + slap.warn / vbQuick(boss);
      boss.arms.length = 0;
      const at = voyLead(state, slap.warn, 0.35);
      const from = state.rng.chance(0.5) ? 1 : -1;
      for (let i = 0; i < n; i++) {
        const side = (i % 2 ? -1 : 1) * from;
        const row = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * slap.apart;
        const y = clamp(at.y + row, cam.y - 150, cam.y + 370);
        const x = cam.x - side * 292;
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
        for (const arm of boss.arms) {
          const mid = arm.len * 0.5;
          vbGold(state, boss, 'arm', arm.x + Math.cos(arm.a) * mid, arm.y + Math.sin(arm.a) * mid, spec.slap.stay, { turn: arm.a + Math.PI / 2, arm });
        }
        bmSet(boss, 'hold', spec.slap.stay);
        return false;
      }
      vbDropParts(state, boss);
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
      for (let i = 0; i < n; i++) spawnEnemy(state, 'spider', boss.x + (i - (n - 1) / 2) * 52, boss.y + 70, { voy: 'octo', look: 'octo', ph: i / n, born: state.t, scripted: true });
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
  // 잠겼다가 화면 한가운데로 솟아 다리를 돌린다: 다리와 함께 둘레를 돈다
  spin: {
    start(state, boss, spec) {
      bmSet(boss, 'sink', spec.spin.sink);
      boss.airborne = true;
      emit(state, 'voyDive', { x: boss.x, y: boss.y, kind: boss.kind });
    },
    step(state, boss, spec, dt) {
      const { spin } = spec;
      const { cam } = state.voyage;
      if (boss.timer > 0) return false;
      if (boss.state === 'sink') {
        boss.x = cam.x;
        boss.y = cam.y + 10;
        addHazard(state, 'ambush', boss.x, boss.y, spin.r, spin.warn, { special: boss.id });
        bmSet(boss, 'under', spin.warn);
      } else if (boss.state === 'under') {
        boss.airborne = false;
        const dir = state.rng.sign();
        const n = spin.arms + vbMore(state, 4);
        const a0 = Math.atan2(state.player.y - boss.y, state.player.x - boss.x) + Math.PI / n;
        for (let i = 0; i < n; i++) addLane(state, boss.id, 'armWhirl', boss.x, boss.y, a0 + (i / n) * Math.PI * 2, spin.len, spin.half, 0.9, spin.time, { spin: dir * spin.turn * (boss.phase2 ? 1.2 : 1), r0: spin.from });
        boss.sp = { t: 0, dir, k: 0 };
        bmSet(boss, 'whirl', 0.9 + spin.time);
        emit(state, 'voyDive', { x: boss.x, y: boss.y, kind: boss.kind, up: true });
      } else if (boss.state === 'whirl') {
        bmSet(boss, 'sink2', 0.55);
        boss.airborne = true;
        boss.sp = null;
      } else if (boss.state === 'sink2') {
        boss.x = cam.x + boss.bx;
        boss.y = cam.y + spec.y;
        bmSet(boss, 'rise2', spin.back);
      } else {
        boss.airborne = false;
        return true;
      }
      return false;
    },
  },

  // 긴 몸이 바다를 가로지른다. 다 지나가면 머리가 물 위로 떨어져 정신을 못 차린다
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
      const { cam } = state.voyage;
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
        if (boss.timer > 0) return false;
        boss.ramOpen = 0;
        return true;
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
  // 몸으로 배를 에워싸고 조인다: 도는 틈으로 빠져나간다. 놓치고 나면 어지러워한다
  coil: {
    start(state, boss, spec) {
      const { coil } = spec;
      const { cam } = state.voyage;
      const { player } = state;
      const x = clamp(player.x, cam.x - 40, cam.x + 40);
      const y = clamp(player.y, cam.y - 60, cam.y + 170);
      const gap = Math.atan2(player.y - y, player.x - x) + state.rng.sign() * state.rng.range(1.4, 2.4);
      const ring = addRing(state, boss.id, 'wrap', x, y, coil, [gap], coil.warn, state.rng.sign() * coil.turn * (boss.phase2 ? 1.25 : 1));
      boss.sp = { t: 0, ring };
      boss.airborne = true;
      boss.x = x;
      boss.y = y;
      bmSet(boss, 'wrap', ring.end - state.t);
      warnMove(state, 'wrap', x, y, coil.warn);
    },
    step(state, boss, spec, dt) {
      if (boss.state === 'wrap') {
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
        if (vbFree(state) && Math.hypot(state.player.x - ring.x, state.player.y - ring.y) < ring.r1) hurtPlayer(state, 'wrap');
        boss.sp = null;
        vbDizzy(state, boss, spec.coil.dizzy);
        return false;
      }
      if (boss.timer > 0) return false;
      boss.ramOpen = 0;
      return true;
    },
  },
  // 여의주 빛줄기 둘이 양쪽에서 모여든다: 머리 바로 아래만 안전하다
  beams: {
    start(state, boss, spec) {
      const { beams } = spec;
      boss.sp = { t: 0 };
      boss.bx = clamp(state.player.x - state.voyage.cam.x, -120, 120) * 0.5;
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
  const { cam } = state.voyage;
  const side = state.player.x > cam.x ? 1 : -1; // 먼 쪽에서 온다
  const y = clamp(voyLead(state, dash.warn, 0.4).y, cam.y - 60, cam.y + 300);
  boss.lane = addLane(state, boss.id, 'crabDash', cam.x - side * 400, y, side > 0 ? 0 : Math.PI, 800, dash.half, dash.warn, dash.run);
  boss.aim = boss.lane.a;
  boss.x = boss.lane.x;
  boss.y = y;
  bmSet(boss, 'dashAim', dash.warn);
  warnMove(state, 'crabDash', cam.x, y, dash.warn);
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
// 머리가 내 앞 물 위로 떨어져 어지러워한다: 머리째 금빛이다
function vbDizzy(state, boss, time) {
  const { cam } = state.voyage;
  boss.x = clamp(state.player.x + state.rng.range(-60, 60), cam.x - 130, cam.x + 130);
  boss.y = clamp(state.player.y - 215, cam.y - 190, cam.y + 40);
  boss.airborne = false;
  boss.ramOpen = state.t + time;
  boss.ramOnce = false;
  bmSet(boss, 'stun', time);
  emit(state, 'imugiSurface', { x: boss.x, y: boss.y });
  emit(state, 'voyBossPart', { x: boss.x, y: boss.y, id: boss.id, kind: 'head', dur: time });
}

// 싸우는 동안에도 바다는 비지 않는다: 화약선 · 쪽배 · 작은 떼 · 떠내려온 사람
function vbExtras(state, boss) {
  const { rng, voyage } = state;
  const { cam } = voyage;
  if (state.t >= boss.extraAt) {
    boss.extraAt = state.t + rng.range(6.5, 8.5) / (state.act >= 2 ? 1.2 : 1);
    const s = rng.sign();
    if (rng.chance(0.5)) voySpawn(state, 'powder', cam.x + s * 292, cam.y + rng.range(-200, -40), { turn: -s * 1.4, side: -s });
    else voyShipIn(state, 'sloop', s * 300, { y: rng.range(-140, 60), side: -s, turn: -s * 1.4 });
  }
  if (state.t >= boss.fryAt) {
    boss.fryAt = state.t + rng.range(3.4, 4.8);
    const s = rng.sign();
    voySchool(state, { n: 8 + state.act * 2, shape: rng.chance(0.5) ? 'vee' : 'snake', x: s * 340, y: rng.range(-60, 260), from: -s * (Math.PI / 2 - 0.2), speed: 132, home: 24 });
  }
  if (state.t >= boss.swimAt) {
    boss.swimAt = state.t + rng.range(11, 14);
    voyPeople(state, cam.x + rng.range(-190, 190), cam.y + rng.range(20, 240), 3, 'float', 26);
  }
}

function vbTouch(state, boss) {
  const { voyage, player } = state;
  if (boss.airborne && !boss.cracked) return;
  if (boss.state === 'enter' || boss.state === 'pass' || boss.state === 'dash' || boss.state === 'wrap') return; // 달리는 몸은 그 띠가 맞힌다
  const spec = VOYAGE_BOSS[boss.kind];
  if (boss.cracked) {
    if (voyGap(state, boss) <= 0) vbSmash(state, boss);
    return;
  }
  const dx = player.x - boss.x;
  const dy = (player.y - boss.y) / 0.8;
  const d = Math.hypot(dx, dy) || 1;
  if (boss.ramOpen > state.t) {
    // 어지러운 머리(이무기): 부서지지 않고 크게 깎인 다음 물러난다
    if (voyGap(state, boss) > 0) return;
    boss.ramOpen = 0;
    voyage.lunge = null;
    voyage.lungeAt = state.t + 0.5;
    voyage.safeUntil = state.t + 1;
    voyage.pushY = 260;
    voyage.pushX = (dx / d) * 160;
    voyage.rams += 1;
    voyage.rammed.head = true;
    voyage.galeUntil = state.t + VOYAGE.ram.gale;
    state.hitStop = Math.max(state.hitStop, 0.11);
    voyNote(state, 'hit head');
    emit(state, 'voyBossRam', { x: (player.x + boss.x) / 2, y: (player.y + boss.y) / 2, id: boss.id, kind: boss.kind });
    damageEnemy(state, boss, boss.maxHp * spec.ram * 1.5, 'burst', 0, 0, 0);
    voyShock(state, boss.x, boss.y, 170, 8, 220, 'shock', boss);
    voyLight(state, boss.x, boss.y + 30, 16);
    voyVolley(state, true);
    if (!boss.cracked) bmSet(boss, 'stun', 0.8);
    return;
  }
  const room = spec.touch * 0.9 + voyShip(state).half * 0.7;
  if (d > room) return;
  player.x += (dx / d) * (room - d);
  player.y += (dy / d) * (room - d) * 0.8;
  voyage.pushX = (dx / d) * 240;
  voyage.pushY = (dy / d) * 200;
  if (state.t >= voyage.safeUntil) hurtPlayer(state, boss.kind);
}

// 체력이 다했다: 온몸에 금이 가고 금빛이 새어 나온다
function vbBreak(state, boss) {
  vbDropParts(state, boss);
  clearMoves(state, boss.id);
  boss.arms.length = 0;
  boss.lane = null;
  boss.sp = null;
  boss.hold = false;
  boss.cracked = true;
  boss.airborne = true;
  boss.ramOpen = 0;
  boss.sinkAt = Infinity;
  bmSet(boss, 'broken', VB_BREAK);
  const { cam } = state.voyage;
  // 화면 밖이나 물속에서 부서졌으면 앞으로 데려온다
  boss.fromX = clamp(boss.x, cam.x - 150, cam.x + 150);
  boss.x = boss.fromX;
  boss.y = clamp(boss.y, cam.y - 230, cam.y + 40);
  state.enemyShots.length = 0;
  state.hazards.length = 0;
  state.hitStop = Math.max(state.hitStop, 0.16);
  voyNote(state, `broke ${boss.kind}`);
  emit(state, 'voyBossBreak', { x: boss.x, y: boss.y, id: boss.id, kind: boss.kind, last: state.act === 3 });
}
function vbSmash(state, boss) {
  if (boss.dead) return;
  const { voyage, player } = state;
  const last = state.act === 3;
  voyage.lunge = null;
  voyage.lungeAt = state.t + 1;
  voyage.safeUntil = state.t + 2.4;
  voyage.rams += 1;
  voyage.galeUntil = state.t + 2.6;
  state.hitStop = Math.max(state.hitStop, 0.24);
  voyNote(state, `down ${boss.kind}`);
  emit(state, 'voyBossSmash', { x: boss.x, y: boss.y, px: player.x, py: player.y, id: boss.id, kind: boss.kind, look: boss.look, last });
  boss.airborne = false;
  boss.hull = 0;
  if (last) boss.dissolved = true; // 마지막 보스는 상자를 남기지 않는다: 새벽이 온다
  killEnemy(state, boss, 'ram');
  voyShock(state, boss.x, boss.y, 620, 60, 260, 'shock', boss);
  voyLight(state, boss.x, boss.y, 90);
  voyPeople(state, boss.x, boss.y, last ? 12 : 8, 'toss');
  voyVolley(state, true);
  if (last) {
    const record = state.stats.midbosses.find(item => item.id === boss.id);
    if (record) record.defeatedAt = Math.round(state.t * 10) / 10;
    emit(state, 'bossDefeated', { x: boss.x, y: boss.y });
  }
}

export function updateVoyBoss(state, dt) {
  const boss = state.director.midboss;
  if (!boss || boss.dead || !boss.voyBoss) return;
  const { cam } = state.voyage;
  const spec = VOYAGE_BOSS[boss.kind];
  boss.kvx = boss.kvy = 0;
  if (!boss.cracked && boss.hp <= boss.hull + 0.01) vbBreak(state, boss);
  if (boss.cracked) {
    boss.timer -= dt;
    boss.y = damp(boss.y, cam.y - 96, 0.9, dt);
    if (boss.timer <= 0) vbSmash(state, boss);
    else vbTouch(state, boss);
    return vbHold(boss);
  }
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
    boss.x = cam.x;
    boss.y = cam.y + spec.y;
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
  // 자리: 위쪽에서 천천히 좌우로 움직인다. 크게 움직이는 공격 동안은 그 공격이 자리를 정한다
  const own = boss.state === 'walk' || boss.state === 'recover';
  if (own) {
    const want = Math.sin(state.t * 0.52 + boss.id) * spec.sway + clamp(state.player.x - cam.x, -80, 80) * 0.5;
    boss.bx = damp(boss.bx, want, 1.4, dt);
    boss.x = damp(boss.x, cam.x + boss.bx, 3, dt);
    boss.y = damp(boss.y, cam.y + spec.y, 3, dt);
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
