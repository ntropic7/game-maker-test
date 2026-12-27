// v0.33 갯마을 보스의 단계 특기(수치 · 차례 config BOSS_SPECIAL, 공격의 모양 bossMoves.js). bossSpecial.js가 과수원 것과 한 표로 합쳐 부른다.
//   왕집게  2 집게 휘두르기 · 3 거품 담장 · 4 모래 속으로(shoreBoss.js) · 5 집게 던지기
//   왕문어  2 다리 휩쓸기 · 3 위장 습격 · 4 먹물 어둠 · 5 소용돌이
//   이무기  2 몸으로 에워싸기 · 3 번개 · 4 물기둥 · 5 여의주 빛줄기
// 상태: b.state 'sweep' | 'foam' | 'hurl' | 'clock' | 'ambush' | 'ink' | 'whirl' | 'wrap' | 'thunder' | 'spoutCall' | 'beams' · b.sp = { id, t, n, … }
// 사건: inkScreen { x, y, dur } · octoHide { x, y } · octoBurst { x, y } · 모양마다의 사건은 bossMoves.js · enemies.addHazard
import { clamp } from './math.js';
import { emit } from './run.js';
import { addHazard } from './enemies.js';
import { addArc, addCone, addLane, addMover, addRing, bmAim, bmHops, bmOwner, bmSet, warnMove } from './bossMoves.js';

const SS_TAU = Math.PI * 2;
const ssSign = state => (state.rng.chance(0.5) ? 1 : -1);
const ssMark = (state, b, kind, x, y, r, warn) => addHazard(state, kind, x, y, r, warn, { special: bmOwner(b), quiet: true });
// 끌어당기기(소용돌이): 맵 밖으로는 안 간다
function ssPull(state, b, speed, dt) {
  const { player, world } = state;
  const d = Math.hypot(player.x - b.x, player.y - b.y) || 1;
  player.x = clamp(player.x - ((player.x - b.x) / d) * speed * dt, 20, world.width - 20);
  player.y = clamp(player.y - ((player.y - b.y) / d) * speed * dt, 30, world.height - 16);
}

// 왼쪽 · 오른쪽을 번갈아 쓸고 마지막에 앞쪽을 다 쓴다. swing = 그림이 읽는 집게의 움직임
function castSweep(state, b, sp, spec) {
  const last = sp.n === spec.casts - 1;
  const { half, r1, warn } = last ? spec.last : spec;
  const a = bmAim(b, state.player) + (last ? 0 : sp.side * spec.off);
  addCone(state, bmOwner(b), 'clawSweep', b.x, b.y, a, half, spec.r0, r1, warn);
  warnMove(state, 'clawSweep', b.x, b.y, warn);
  sp.swing = { a, half, side: sp.side, at: state.t, go: state.t + warn };
  sp.side = -sp.side;
  sp.n++;
}
// 타원의 한쪽 끝(각 π)이 보스, 다른 끝(각 0)이 내 자리 조금 너머다
function castHurl(state, b, sp, spec, warn) {
  const { player } = state;
  const a = bmAim(b, player);
  const d = clamp(Math.hypot(player.x - b.x, player.y - b.y) + spec.past, spec.min, spec.max);
  sp.arc = addArc(state, bmOwner(b), 'claw', b.x + (Math.cos(a) * d) / 2, b.y + (Math.sin(a) * d) / 2, d / 2, Math.PI, Math.PI + sp.dir * SS_TAU, spec.half, warn, spec.run, { R2: spec.wide[sp.n % 2], rot: a });
  sp.dir = -sp.dir;
  sp.n++;
  bmSet(b, 'hurl', warn + spec.run);
  warnMove(state, 'claw', b.x, b.y, warn);
}
function castWrap(state, b, sp, spec, warn) {
  const { player } = state;
  sp.ring = addRing(state, bmOwner(b), 'wrap', player.x, player.y, spec, [state.rng.range(0, SS_TAU)], warn, spec.turn * ssSign(state));
  sp.crushAt = sp.ring.end - 0.95;
  sp.n++;
  bmSet(b, 'wrap', warn + (spec.r1 - spec.r0) / spec.speed);
  warnMove(state, 'wrap', player.x, player.y, warn);
}
// 나란한 빛줄기: 가운데 것이 내 자리를 지난다
function castBeams(state, b, spec, a, apart, count) {
  const { player } = state;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  for (let i = 0; i < count; i++) {
    const off = (i - (count - 1) / 2) * apart;
    addLane(state, bmOwner(b), 'beam', player.x - dy * off - (dx * spec.len) / 2, player.y + dx * off - (dy * spec.len) / 2, a, spec.len, spec.half, spec.warn);
  }
}

export const SS_START = Object.freeze({
  sweep(state, b, sp, spec) {
    sp.side = ssSign(state);
    bmSet(b, 'sweep', (spec.casts - 1) * spec.gap + spec.last.warn);
  },
  foam(state, b, sp, spec) {
    sp.side = ssSign(state);
    bmSet(b, 'foam', spec.charge + spec.rows * spec.gap);
  },
  hurl(state, b, sp, spec) {
    sp.dir = ssSign(state);
    castHurl(state, b, sp, spec, spec.warn);
  },
  clock(state, b, sp, spec) {
    // 내 뒤쪽에서 시작해 나를 지나 한 바퀴
    sp.dir = ssSign(state);
    sp.from = bmAim(b, state.player) - sp.dir * spec.behind;
    for (let i = 0; i < spec.cones; i++) addCone(state, bmOwner(b), 'armClock', b.x, b.y, sp.from + (sp.dir * i * SS_TAU) / spec.cones, spec.half, spec.r0, spec.r1, spec.warn + i * spec.gap);
    bmSet(b, 'clock', spec.warn + spec.cones * spec.gap);
    warnMove(state, 'armClock', b.x, b.y, spec.warn);
  },
  ambush(state, b, sp, spec) {
    sp.turn = state.rng.range(0, Math.PI / 2);
    sp.left = bmHops(b, spec);
    sp.mode = 'hide';
    sp.wait = spec.fade;
    b.airborne = true;
    bmSet(b, 'ambush', sp.left * (spec.fade + spec.warn + spec.stay));
    emit(state, 'octoHide', { x: b.x, y: b.y, id: b.id });
  },
  inkstorm(state, b, sp, spec) {
    bmSet(b, 'ink', spec.charge + spec.waves * spec.gap);
  },
  whirl(state, b, sp, spec) {
    sp.dir = ssSign(state);
    // 처음에는 두 다리의 한가운데에 내가 있다
    const from = bmAim(b, state.player) + Math.PI / spec.arms;
    for (let i = 0; i < spec.arms; i++) addLane(state, bmOwner(b), 'armWhirl', b.x, b.y, from + (i / spec.arms) * SS_TAU, spec.len, spec.half, spec.warn, spec.run, { spin: sp.dir * spec.spin, r0: spec.r0 });
    bmSet(b, 'whirl', spec.warn + spec.run);
    warnMove(state, 'armWhirl', b.x, b.y, spec.warn);
  },
  wrap(state, b, sp, spec) {
    b.airborne = true;
    castWrap(state, b, sp, spec, spec.warn);
  },
  thunder(state, b, sp, spec) {
    bmSet(b, 'thunder', spec.call + spec.volleys * spec.gap);
  },
  spouts(state, b, sp, spec) {
    bmSet(b, 'spoutCall', spec.call + spec.warn);
  },
  beams(state, b, sp, spec) {
    bmSet(b, 'beams', spec.call + (spec.volleys - 1) * spec.gap + spec.warn);
  },
});

export const SS_STEP = Object.freeze({
  sweep(state, b, sp, spec) {
    while (sp.n < spec.casts && sp.t >= sp.n * spec.gap) castSweep(state, b, sp, spec);
    return sp.t >= (spec.casts - 1) * spec.gap + spec.last.warn + 0.3;
  },
  // 거품이 줄지어 흘러온다. 빈 데는 한 번은 왼쪽, 한 번은 오른쪽
  foam(state, b, sp, spec) {
    while (sp.n < spec.rows && sp.t >= spec.charge + sp.n * spec.gap) {
      const a = bmAim(b, state.player);
      const mid = (spec.count - 1) / 2;
      sp.side = -sp.side;
      const hole = Math.round(mid + sp.side * state.rng.range(0.9, mid - 1) - (spec.hole - 1) / 2);
      for (let i = 0; i < spec.count; i++) {
        if (i >= hole && i < hole + spec.hole) continue;
        const off = (i - mid) * spec.step;
        addMover(state, bmOwner(b), 'bubble', b.x + Math.cos(a) * 46 - Math.sin(a) * off, b.y + Math.sin(a) * 46 + Math.cos(a) * off, a, spec.speed, spec.r, spec.warn, spec.life);
      }
      warnMove(state, 'bubble', b.x, b.y, spec.warn);
      sp.n++;
    }
    return sp.t >= spec.charge + spec.rows * spec.gap;
  },
  hurl(state, b, sp, spec) {
    if (state.t < sp.arc.end) return false;
    if (sp.n >= spec.throws || state.phase !== 'playing') return true;
    castHurl(state, b, sp, spec, spec.again);
    return false;
  },
  clock: (state, b, sp, spec) => sp.t >= spec.warn + (spec.cones - 1) * spec.gap + 0.3,
  // 사라졌다가(그동안은 맞지 않는다) 발밑에서 솟으며 네 방향을 친다. 방향은 번번이 반 칸 돈다
  ambush(state, b, sp, spec, dt) {
    sp.wait -= dt;
    if (sp.wait > 0) return false;
    if (sp.mode === 'hide') {
      const { player, world } = state;
      b.x = clamp(player.x, b.radius, world.width - b.radius);
      b.y = clamp(player.y, b.radius + 30, world.height - b.radius);
      ssMark(state, b, 'ambush', b.x, b.y, spec.r, spec.warn);
      for (let i = 0; i < spec.arms; i++) addLane(state, bmOwner(b), 'armSlap', b.x, b.y, sp.turn + (i / spec.arms) * SS_TAU, spec.len, spec.half, spec.warn);
      warnMove(state, 'ambush', b.x, b.y, spec.warn);
      sp.mode = 'rise';
      sp.wait = spec.warn;
    } else if (sp.mode === 'rise') {
      b.airborne = false;
      sp.mode = 'up';
      sp.wait = spec.stay;
      emit(state, 'octoBurst', { x: b.x, y: b.y, id: b.id });
    } else {
      sp.left -= 1;
      if (sp.left <= 0 || state.phase !== 'playing') return true;
      sp.turn += Math.PI / 4;
      sp.mode = 'hide';
      sp.wait = spec.fade;
      b.airborne = true;
      emit(state, 'octoHide', { x: b.x, y: b.y, id: b.id });
    }
    return false;
  },
  // 먹물로 화면을 가리고(그림만 가린다), 다리가 줄지어 땅을 뚫으며 달려온다
  inkstorm(state, b, sp, spec) {
    if (!sp.ink && sp.t >= spec.charge) {
      sp.ink = true;
      emit(state, 'inkScreen', { x: b.x, y: b.y, dur: spec.dark });
    }
    while (sp.n < spec.waves && sp.t >= spec.charge + sp.n * spec.gap) {
      const { world, player } = state;
      const aim = bmAim(b, player);
      const rows = spec.fan[sp.n];
      for (let row = 0; row < rows; row++) {
        const a = aim + (row - (rows - 1) / 2) * spec.spread;
        for (let i = 0; i < spec.count; i++) {
          const x = b.x + Math.cos(a) * (spec.first + i * spec.step);
          const y = b.y + Math.sin(a) * (spec.first + i * spec.step);
          if (x > 20 && y > 30 && x < world.width - 20 && y < world.height - 20) ssMark(state, b, 'armRise', x, y, spec.r, spec.warn + i * spec.lag);
        }
      }
      warnMove(state, 'armRise', player.x, player.y, spec.warn);
      sp.n++;
    }
    return sp.t >= spec.charge + (spec.waves - 1) * spec.gap + spec.warn + spec.count * spec.lag;
  },
  whirl(state, b, sp, spec, dt) {
    sp.k = clamp((sp.t - spec.warn) / 0.6, 0, 1) * clamp((spec.warn + spec.run - sp.t) / 0.5, 0, 1);
    if (sp.k > 0) ssPull(state, b, spec.pull * sp.k, dt);
    return sp.t >= spec.warn + spec.run;
  },
  // 몸이 나를 둥글게 에워싸고 좁혀 온다. 머리와 꼬리 사이가 열려 있다(도는 쪽 끝이 머리).
  // 솟아 나온 몸은 어디를 맞혀도 맞는다: b.x, b.y = 나와 가장 가까운 몸통(틈 쪽에 있으면 틈의 가까운 끝)
  wrap(state, b, sp, spec, dt) {
    const { ring } = sp;
    const { player } = state;
    b.airborne = !ring.on;
    if (ring.on) for (const enemy of state.enemies) {
      // 몸에 걸린 작은 몹은 바깥으로 밀려난다
      if (enemy.dead || enemy.midboss) continue;
      const d = Math.hypot(enemy.x - ring.x, enemy.y - ring.y) || 1;
      if (Math.abs(d - ring.r) > ring.band / 2 + enemy.radius * 0.7) continue;
      const step = (d > ring.r - ring.band * 0.3 ? 300 : -160) * dt;
      enemy.x += ((enemy.x - ring.x) / d) * step;
      enemy.y += ((enemy.y - ring.y) / d) * step;
    }
    let a = player.x === ring.x && player.y === ring.y ? ring.gaps[0] + Math.PI : Math.atan2(player.y - ring.y, player.x - ring.x);
    const off = Math.atan2(Math.sin(a - ring.gaps[0]), Math.cos(a - ring.gaps[0]));
    if (Math.abs(off) < ring.gap) a = ring.gaps[0] + (off < 0 ? -ring.gap : ring.gap);
    b.x = ring.x + Math.cos(a) * ring.r;
    b.y = ring.y + Math.sin(a) * ring.r;
    if (sp.crushAt && state.t >= sp.crushAt) {
      sp.crushAt = 0;
      ssMark(state, b, 'crush', ring.x, ring.y, spec.crush, ring.end - state.t);
    }
    if (state.t < ring.end) return false;
    if (sp.n < spec.rings && state.phase === 'playing') {
      castWrap(state, b, sp, spec, spec.again);
      return false;
    }
    b.airborne = false;
    b.x = ring.x;
    b.y = ring.y;
    return true;
  },
  thunder(state, b, sp, spec) {
    const total = spec.volleys * spec.chain;
    while (sp.n < total && sp.t >= spec.call + Math.floor(sp.n / spec.chain) * spec.gap + (sp.n % spec.chain) * spec.lag) {
      const { player, world } = state;
      const lead = sp.n % 2 ? spec.lead : 0;
      ssMark(state, b, 'bolt', clamp(player.x + player.vx * lead, 20, world.width - 20), clamp(player.y + player.vy * lead, 30, world.height - 20), spec.r, spec.warn);
      if (sp.n % spec.chain === 0) warnMove(state, 'bolt', player.x, player.y, spec.warn);
      sp.n++;
    }
    return sp.t >= spec.call + (spec.volleys - 1) * spec.gap + (spec.chain - 1) * spec.lag + spec.warn + 0.1;
  },
  // 물기둥이 떠도는 동안에도 이무기는 제 공격을 한다
  spouts(state, b, sp, spec) {
    if (!sp.n && sp.t >= spec.call) {
      const { player } = state;
      const turn = bmAim(player, b);
      sp.n = spec.count;
      for (let i = 0; i < spec.count; i++) {
        const a = turn + ((i + 0.5) / spec.count) * SS_TAU;
        addMover(state, bmOwner(b), 'spout', player.x + Math.cos(a) * spec.from, player.y + Math.sin(a) * spec.from, a + Math.PI + 0.7, spec.speed, spec.r, spec.warn, spec.life, spec.seek);
      }
      warnMove(state, 'spout', player.x, player.y, spec.warn);
    }
    return sp.t >= spec.call + spec.warn;
  },
  // 가로 · 세로 · 빗금, 마지막은 격자
  beams(state, b, sp, spec) {
    while (sp.n < spec.volleys && sp.t >= spec.call + sp.n * spec.gap) {
      if (sp.n < 3) castBeams(state, b, spec, [0, Math.PI / 2, Math.PI / 4][sp.n], spec.apart, spec.count);
      else for (const a of [0, Math.PI / 2]) castBeams(state, b, spec, a, spec.apart * 1.35, 4);
      warnMove(state, 'beam', state.player.x, state.player.y, spec.warn);
      sp.n++;
    }
    return sp.t >= spec.call + (spec.volleys - 1) * spec.gap + spec.warn + 0.2;
  },
});
