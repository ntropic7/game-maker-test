// v0.33 보스 특기: 같은 보스라도 단계마다 다르게 싸운다(수치 · 차례 config BOSS_SPECIAL, 공격의 모양 bossMoves.js). 설계 docs/design/afterlight-v033-road-and-bosses.md §2
// 오너 메모 #12 "같은보스여도 단계별 패턴이 달라야하고"
//   왕밤송이   2 세 번 이어 구르기 · 3 밤송이 비 · 4 그림자 구르기 · 5 세 겹 가시
//   왕거미     2 그네 타기 · 3 알 낳기 · 4 천장에서 덮치기 · 5 거미줄 감옥
//   장수풍뎅이 2 날갯바람 · 3 별똥별 줄 · 4 불길 돌진 · 5 뿔로 땅 치기
//   갯마을 보스 셋은 shoreSpecial.js
// 걷는 중에 차례가 오면(specialTry) 시작한다. 기본 공격을 바꿔 쓰는 것(구르기 · 가시 · 알 · 내려찍기 · 돌진)은 그 보스 파일이 hooks로 받아서 하고, 나머지는 여기서 한다(specialStep).
// 상태: b.spCd = 다음 특기까지 · b.spN = 쓴 횟수 · b.sp = { id, t, n, … }(하는 중) · b.steady = 특기를 쓰는 동안(기절에 끊기지 않는다) · b.state 'rain' | 'swing' | 'jail' | 'wings' | 'starCall' | 'horn'(그림이 자세로 쓴다)
// 사건: bossSpecial { id, kind, x, y } · windBlade { x, y, a, n } · 모양마다의 사건은 bossMoves.js · enemies.addHazard
import { BOSS_SPECIAL, SPINES } from './config.js';
import { clamp, lerp } from './math.js';
import { emit, newId } from './run.js';
import { stepInfo } from './difficulty.js';
import { addHazard } from './enemies.js';
import { addArc, addLane, addRing, arcAt, arcEase, bmAim, bmOwner, bmSet, clearMoves, warnMove } from './bossMoves.js';
import { SS_START, SS_STEP } from './shoreSpecial.js';

const BSP_TAU = Math.PI * 2;
const spKind = b => (b.kind === 'boss' ? b.type : b.kind);

// 이 보스가 이번에 쓸 특기. 5단계는 제 특기 사이사이에 앞 단계 것을 하나씩 끼운다
export function specialOf(state, b) {
  const list = BOSS_SPECIAL.byStep[spKind(b)];
  const step = stepInfo(state).n;
  if (!list || step < 2 || b.guest) return null;
  if (step < 5) return list[step - 2];
  const n = b.spN || 0;
  return n % 2 ? list[((n - 1) / 2) % 3] : list[3];
}

// 이 단계의 보스 이름: '푸른 왕밤송이'(1단계는 이름 그대로)
export const bossTitle = (step, name) => (BOSS_SPECIAL.title[step] ? `${BOSS_SPECIAL.title[step]} ${name}` : name);

// 다음 특기까지의 시간은 무엇을 하고 있든 흐른다(등장하는 동안은 빼고)
export function specialWait(b, dt, pace) {
  b.spCd = (b.spCd ?? BOSS_SPECIAL.first) - dt * pace;
}
// 폰 화면에 보이는 자리인가. 안 보이면 달려온다(bossStride = 지금 걷는 속도, 모든 단계). 서서 하는 기본 공격도 보일 때만 한다(여섯 보스 파일이 읽는다)
export const bossSeen = (state, b) => Math.abs(b.x - state.player.x) <= BOSS_SPECIAL.seen[0] && Math.abs(b.y - state.player.y) <= BOSS_SPECIAL.seen[1];
export const bossStride = (state, b, speed) => (bossSeen(state, b) ? speed : Math.max(speed, BOSS_SPECIAL.rush));
export const specialDue = (state, b) => b.spCd <= 0 && specialOf(state, b) !== null;
// 걷는 중에 차례가 됐고 화면에 보이면 시작한다(true). hooks = 그 보스 파일이 맡은 특기 { id: 수치 => 시작했나 }
export function specialTry(state, b, hooks = {}) {
  const id = specialOf(state, b);
  if (!id) return false;
  if (b.spCd > 0 || state.phase !== 'playing' || !bossSeen(state, b)) return false;
  if (hooks[id]) {
    if (!hooks[id](BOSS_SPECIAL[id])) {
      b.spCd = 0.5;
      return false;
    }
  } else {
    b.sp = { id, t: 0, n: 0 };
    SP_START[id](state, b, b.sp, BOSS_SPECIAL[id]);
  }
  b.spCd = BOSS_SPECIAL.every + (BOSS_SPECIAL[id].long || 0); // long = 오래 하는 특기 뒤에 더 쉬는 시간
  b.spN = (b.spN || 0) + 1;
  b.steady = true;
  emit(state, 'bossSpecial', { id, kind: spKind(b), x: b.x, y: b.y });
  return true;
}

// 하는 중이면 한 틱 진행하고 true. hold = 자리를 싸움터 안으로 되돌리는 함수(장수풍뎅이의 무대)
export function specialStep(state, b, dt, hold = null) {
  const { sp } = b;
  if (!sp) return false;
  sp.t += dt;
  b.timer = Math.max(0, b.timer - dt);
  if (SP_STEP[sp.id](state, b, sp, BOSS_SPECIAL[sp.id], dt)) {
    specialEnd(b);
    b.airborne = false;
    b.spDone = true; // 장수풍뎅이: 이 숨 고르기 뒤에는 돌진 차례를 처음부터 다시 세지 않는다
    bmSet(b, 'recover', BOSS_SPECIAL.rest);
  }
  if (hold) hold(b);
  return true;
}

// 등대 폭발 · 껍데기 경직으로 끊긴다: 아직 치지 않은 모양을 거두고 땅에 내려선다(보통 기절에는 끊기지 않는다: b.steady)
export function specialCancel(state, b) {
  if (!b.steady && !b.sp) return;
  clearMoves(state, bmOwner(b));
  b.steady = false;
  if (b.sp) b.airborne = false;
  b.sp = null;
}
// 특기를 다 썼다(hooks로 하는 특기는 그 보스 파일이 부른다)
export function specialEnd(b) {
  b.steady = false;
  b.sp = null;
}

// 그림자 둘이 피오를 지나는 다른 두 길로 함께 구른다(midboss.js가 저의 구르기와 함께 부른다)
export function castShadows(state, b, warn) {
  const spec = BOSS_SPECIAL.shadows;
  const { player } = state;
  const a = Math.atan2(b.dirY, b.dirX);
  for (const turn of [BSP_TAU / 3, -BSP_TAU / 3]) {
    const dir = a + turn;
    addLane(state, bmOwner(b), 'shadowRoll', player.x - Math.cos(dir) * spec.from, player.y - Math.sin(dir) * spec.from, dir, spec.len, spec.half, warn, spec.run);
  }
  warnMove(state, 'shadowRoll', player.x, player.y, warn);
}

const SP_START = Object.freeze({
  ...SS_START,
  burrRain(state, b, sp, spec) {
    bmSet(b, 'rain', spec.charge + spec.waves * spec.gap);
  },
  swing(state, b, sp, spec) {
    sp.side = b.x < state.player.x ? -1 : 1;
    b.airborne = true;
    aimSwing(state, b, sp, spec, spec.warn);
  },
  jail(state, b, sp, spec) {
    bmSet(b, 'jail', spec.first + spec.casts * spec.gap + spec.warn - spec.gap + 0.2);
  },
  wings(state, b, sp, spec) {
    sp.aim = bmAim(b, state.player);
    sp.fan = spec.blades; // 이번에 날릴 칼날 수. 방향(aim)은 쏘기 lock초 전에 굳는다: 그동안 빨간 줄이 보인다(moveFx.teleWings)
    sp.next = spec.warn;
    bmSet(b, 'wings', spec.warn + spec.blow);
    warnMove(state, 'blade', b.x, b.y, spec.warn);
  },
  starRows(state, b, sp, spec) {
    bmSet(b, 'starCall', spec.call + (spec.marches - 1) * spec.gap + spec.warn);
  },
  quake(state, b, sp, spec) {
    sp.gapAt = bmAim(b, state.player) + (state.rng.chance(0.5) ? 1 : -1) * state.rng.range(spec.turn[0], spec.turn[1]);
    bmSet(b, 'horn', spec.warn);
    castQuake(state, b, sp, spec, spec.warn);
  },
});

const SP_STEP = Object.freeze({
  ...SS_STEP,
  // 몸을 부풀렸다가 밤송이를 하늘로 뿜는다. 하나는 내가 가는 쪽, 나머지는 둘레에
  burrRain(state, b, sp, spec) {
    while (sp.n < spec.waves && sp.t >= spec.charge + sp.n * spec.gap) {
      const { player, world, rng } = state;
      const turn = rng.range(0, BSP_TAU);
      for (let i = 0; i < spec.count; i++) {
        const a = turn + (i / (spec.count - 1)) * BSP_TAU;
        const d = i ? rng.range(spec.near[0], spec.near[1]) : 0;
        const x = clamp(player.x + (i ? 0 : player.vx * 0.55) + Math.cos(a) * d, 40, world.width - 40);
        const y = clamp(player.y + (i ? 0 : player.vy * 0.55) + Math.sin(a) * d, 50, world.height - 40);
        addHazard(state, 'burrDrop', x, y, spec.r, spec.warn + i * 0.07, { owner: b.id, special: b.id, quiet: true, aim: (sp.n + i) % 2 ? Math.PI / 4 : 0, spines: spec.spines, speed: spec.speed, life: spec.life, x0: b.x, y0: b.y - 90 });
      }
      warnMove(state, 'burrDrop', player.x, player.y, spec.warn);
      emit(state, 'burrToss', { x: b.x, y: b.y - 90, n: spec.count });
      sp.n++;
    }
    return sp.t >= spec.charge + spec.waves * spec.gap;
  },
  // 줄에 매달려 화면을 가로지른다. 끝에 매달려 있는 동안 다음 길을 보여 주고 되돌아온다
  swing(state, b, sp, spec, dt) {
    const { arc } = sp;
    if (state.t < arc.go) {
      // 줄을 타고 올라가 출발할 자리로
      const k = clamp((state.t - arc.at) / Math.min(0.6, arc.go - arc.at), 0, 1);
      const s = k * k * (3 - 2 * k);
      arcAt(arc, 0, spSpot);
      b.x = lerp(sp.x0, spSpot.x, s);
      b.y = lerp(sp.y0, spSpot.y, s);
      sp.alt = lerp(sp.alt0, spec.high, s);
      return false;
    }
    b.airborne = false;
    if (state.t < arc.end) {
      const u = clamp((state.t - arc.go) / arc.run, 0, 1);
      arcAt(arc, u, spSpot);
      b.x = spSpot.x;
      b.y = spSpot.y;
      sp.alt = lerp(spec.low, spec.high, Math.abs(2 * arcEase(u) - 1) ** 1.6);
      return false;
    }
    if (sp.n < spec.times && state.phase === 'playing') {
      sp.side = -sp.side;
      b.airborne = true;
      aimSwing(state, b, sp, spec, spec.again);
      return false;
    }
    // 줄을 놓고 내려선다(맵 밖에서 끝났으면 안쪽으로)
    sp.alt = Math.max(0, sp.alt - 560 * dt);
    b.x += (clamp(b.x, b.radius, state.world.width - b.radius) - b.x) * Math.min(1, dt * 9);
    b.y += (clamp(b.y, b.radius, state.world.height - b.radius) - b.y) * Math.min(1, dt * 9);
    return sp.alt <= 0;
  },
  // 내 발밑을 가운데로 거미줄을 친다. 선 위에 서 있지 않으면 된다
  jail(state, b, sp, spec) {
    while (sp.n < spec.casts && sp.t >= spec.first + sp.n * spec.gap) {
      const { player, rng } = state;
      const turn = rng.range(0, Math.PI / spec.spokes);
      const arms = spec.spokes * 2;
      for (let i = 0; i < spec.spokes; i++) {
        const a = turn + (i / spec.spokes) * Math.PI;
        addLane(state, bmOwner(b), 'webSnap', player.x - Math.cos(a) * spec.len, player.y - Math.sin(a) * spec.len, a, spec.len * 2, spec.half, spec.warn);
      }
      for (let i = 0; i < arms; i++) {
        const a0 = turn + (i / arms) * BSP_TAU;
        const a1 = turn + ((i + 1) / arms) * BSP_TAU;
        const x0 = player.x + Math.cos(a0) * spec.ring;
        const y0 = player.y + Math.sin(a0) * spec.ring;
        const x1 = player.x + Math.cos(a1) * spec.ring;
        const y1 = player.y + Math.sin(a1) * spec.ring;
        addLane(state, bmOwner(b), 'webSnap', x0, y0, Math.atan2(y1 - y0, x1 - x0), Math.hypot(x1 - x0, y1 - y0), spec.half, spec.warn);
      }
      warnMove(state, 'webSnap', player.x, player.y, spec.warn);
      sp.n++;
    }
    return sp.t >= spec.first + (spec.casts - 1) * spec.gap + spec.warn + 0.15;
  },
  // 등껍질을 열고 날개를 친다. 나는 뒤로 밀리고, 칼날 부채가 이어서 날아온다(짝수 번은 사이를 메운다)
  wings(state, b, sp, spec, dt) {
    if (sp.t < spec.warn) return false;
    const { player, world } = state;
    const d = Math.hypot(player.x - b.x, player.y - b.y) || 1;
    const k = clamp((sp.t - spec.warn) / 0.4, 0, 1) * clamp((spec.warn + spec.blow - sp.t) / 0.4, 0, 1);
    sp.k = k;
    player.x = clamp(player.x + ((player.x - b.x) / d) * spec.push * k * dt, 20, world.width - 20);
    player.y = clamp(player.y + ((player.y - b.y) / d) * spec.push * k * dt, 30, world.height - 16);
    const more = sp.next < spec.warn + spec.blow - 0.3;
    if (sp.aim === null && more && sp.t >= sp.next - spec.lock) {
      sp.aim = bmAim(b, player);
      sp.fan = spec.blades + (sp.n % 2);
    }
    if (sp.t >= sp.next && more) {
      const { aim, fan: count } = sp;
      for (let i = 0; i < count; i++) {
        const a = aim + (i - (count - 1) / 2) * spec.spread;
        state.enemyShots.push({ id: newId(state), x: b.x + Math.cos(a) * 60, y: b.y - 20 + Math.sin(a) * 60, vx: Math.cos(a) * spec.speed, vy: Math.sin(a) * spec.speed, life: spec.life, r: spec.r, kind: 'blade', from: 'beetle' });
      }
      if (state.enemyShots.length > SPINES.cap) state.enemyShots.splice(0, state.enemyShots.length - SPINES.cap);
      emit(state, 'windBlade', { x: b.x, y: b.y, a: aim, n: count });
      sp.aim = null;
      sp.n++;
      sp.next += spec.every;
    }
    return sp.t >= spec.warn + spec.blow;
  },
  // 별이 세 줄로 나란히 걸어온다. 첫 줄은 보스 쪽에서, 둘째는 옆에서
  starRows(state, b, sp, spec) {
    while (sp.n < spec.marches && sp.t >= spec.call + sp.n * spec.gap) {
      const { player, world } = state;
      const a = bmAim(b, player) + (sp.n % 2 ? Math.PI / 2 : 0);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      for (let row = 0; row < spec.rows; row++) {
        const off = (row - (spec.rows - 1) / 2) * spec.apart;
        for (let i = 0; i < spec.count; i++) {
          const go = (i - (spec.count - 1) / 2) * spec.step;
          const x = player.x + dx * go - dy * off;
          const y = player.y + dy * go + dx * off;
          if (x < 20 || y < 30 || x > world.width - 20 || y > world.height - 20) continue;
          addHazard(state, 'starRow', x, y, spec.r, spec.warn + i * spec.lag, { special: bmOwner(b), quiet: true });
        }
      }
      warnMove(state, 'starRow', player.x, player.y, spec.warn);
      sp.n++;
    }
    return sp.t >= spec.call + (spec.marches - 1) * spec.gap + spec.warn;
  },
  // 뿔로 땅을 친다. 칠 때마다 땅이 고리로 갈라지며 퍼지고, 고리마다 틈의 자리가 옮겨 간다
  quake(state, b, sp, spec) {
    if (sp.n >= 1 && sp.n < spec.slams && sp.t >= spec.warn + (sp.n - 1) * spec.gap) {
      bmSet(b, 'horn', spec.gap);
      castQuake(state, b, sp, spec, spec.gap);
    }
    return sp.t >= spec.warn + (spec.slams - 1) * spec.gap + 0.1;
  },
});
const spSpot = { x: 0, y: 0 };

function castQuake(state, b, sp, spec, warn) {
  const gaps = Array.from({ length: spec.gaps }, (_, i) => sp.gapAt + (i / spec.gaps) * BSP_TAU);
  addRing(state, bmOwner(b), 'quake', b.x, b.y - 6, { r0: spec.r0, r1: spec.r1, speed: spec.speed, band: spec.band, gap: spec.gapHalf }, gaps, warn);
  warnMove(state, 'quake', b.x, b.y, warn);
  sp.gapAt += (state.rng.chance(0.5) ? 1 : -1) * state.rng.range(spec.turn[0], spec.turn[1]);
  sp.n++;
}

// 다음 그네의 길: 늘 지금 내 자리를 지난다. 축은 내 머리 위
function aimSwing(state, b, sp, spec, warn) {
  const { player, world } = state;
  const px = clamp(player.x, 120, world.width - 120);
  const mid = Math.PI / 2;
  sp.arc = addArc(state, bmOwner(b), 'queenSwing', px, player.y - spec.R, spec.R, mid - sp.side * spec.sweep, mid + sp.side * spec.sweep, spec.half, warn, spec.run);
  sp.x0 = b.x;
  sp.y0 = b.y;
  sp.alt0 = sp.alt || 0;
  sp.n++;
  bmSet(b, 'swing', warn + spec.run);
  warnMove(state, 'queenSwing', player.x, player.y, warn);
}
