// v0.37 과수원의 떼(수치와 까닭은 swarmRule.js). director.updateDirector가 매 틱 부른다.
// - 밑바닥 수: 둘레의 나방이 floor보다 적으면 한 덩이(pack)씩 채운다. 잡는 만큼 다시 온다
// - 모양: SWARM_SCENES의 때가 되면 쐐기 · 줄 · 벽 · 소용돌이로 온다. 사건 swarmScene { kind, x, y, count }(소리)
// - 집으로: 주민을 데리고 불이 찬 등대로 다가가면 벌레가 불빛으로 함께 몰려든다. 사건 swarmHome { x, y, count }
// - 막마다 나방의 빛깔이 다르다(enemies.spawnEnemy의 tint, 그림 render/mobArt.js MB_MOTH)
import { PLAYER } from './config.js';
import { emit } from './run.js';
import { spawnEnemy } from './enemies.js';
import { SWARM, swarmAt, swarmCounts } from './swarmRule.js';

// 이 판에 떼를 켠다(setupNight). 옛 규칙 판 · 바다 · 실험 판에는 없다. 판의 난수는 쓰지 않는다(떼를 멈춘 시험의 씨앗이 바뀌지 않게)
export function setupSwarm(state) {
  state.swarm = state.draft && !state.voyage && state.night.beats ? { light: 0, wait: 0, turn: ((state.seed || 1) * 2.39996) % (Math.PI * 2), hx: 0, hy: 0, look: 0, homeAt: 0, scene: 0, waves: [] } : null;
}

const swMoth = (state, x, y, extra) => spawnEnemy(state, 'moth', x, y, extra);
const swInside = (state, x, y) => x > -30 && x < state.world.width + 30 && y > -30 && y < state.world.height + 30;

// 화면 밖 타원의 한 자리. 맵 밖이면 조금씩 돌려 맵 안에 드는 쪽을 찾는다(맵 끝에 붙어 서면 안쪽에서만 온다)
function swSpot(state, angle) {
  const { player, rng } = state;
  const a = SWARM.outX[0] + (SWARM.outX[1] - SWARM.outX[0]) * rng.range(0, 1);
  const b = SWARM.outY[0] + (SWARM.outY[1] - SWARM.outY[0]) * rng.range(0, 1);
  for (let i = 0; i < 12; i++) {
    const t = angle + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.52;
    const x = player.x + Math.cos(t) * a;
    const y = player.y + Math.sin(t) * b;
    if (swInside(state, x, y)) return { x, y };
  }
  return null;
}

// 다음 덩이가 나올 자리: 걷는 중이면 거의 가는 쪽 앞에서, 서 있으면 둘레를 돌아가며
function swNext(state) {
  const { swarm, rng } = state;
  swarm.turn += 2.39996; // 황금각: 이어 오는 덩이가 둘레에 고루 돌아가며 온다
  const walk = Math.hypot(swarm.hx, swarm.hy);
  return swSpot(state, walk > 0.45 && rng.chance(SWARM.ahead) ? Math.atan2(swarm.hy, swarm.hx) + rng.range(-1, 1) * SWARM.spread : swarm.turn);
}
const swRing = i => (i ? 19 * Math.sqrt(i) + 4 : 0); // 덩이 안의 자리(해바라기 씨처럼 고르게)

// 주민을 데리고 불이 찬 등대로 다가가는 중이면 등대 너머와 양옆에서 벌레가 불빛으로 날아든다(닿는 순간 함께 터진다)
function swHome(state) {
  const { swarm, player, lighthouse, rng, t } = state;
  const home = SWARM.home;
  const n = state.line.length;
  if (t < swarm.homeAt || n < home.line || lighthouse.charge < home.charge || lighthouse.pending) return;
  const dx = lighthouse.x - player.x;
  const dy = lighthouse.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d > home.from || d < 110 || (swarm.hx * dx + swarm.hy * dy) / d < 0.35) return;
  swarm.homeAt = t + home.every;
  const [young, old] = home.grow;
  const count = Math.round(Math.min(home.max, (home.base + home.per * n) * (young + (old - young) * Math.min(1, t / 440))) * (SWARM.who[state.experiment] ?? 1));
  const toward = Math.atan2(dy, dx);
  let born = 0;
  for (let k = 0; k < home.packs; k++) {
    const a = toward + ((k + 0.5) / home.packs - 0.5) * 2 * home.side + rng.range(-0.15, 0.15);
    const r = rng.range(home.out[0], home.out[1]);
    const x = lighthouse.x + Math.cos(a) * r;
    const y = lighthouse.y + Math.sin(a) * r;
    for (let i = k; i < count; i += home.packs) {
      const at = i * 2.39996;
      const near = home.ring[0] + (home.ring[1] - home.ring[0]) * ((i * 0.618) % 1);
      const ta = a + (((i * 0.381) % 1) - 0.5) * 0.9;
      if (swMoth(state, x + Math.cos(at) * swRing(Math.floor(i / home.packs)), y + Math.sin(at) * swRing(Math.floor(i / home.packs)), { path: { kind: 'home', t0: t, last: 4, until: t + 4, x: lighthouse.x + Math.cos(ta) * near, y: lighthouse.y + Math.sin(ta) * near, speed: home.speed * rng.range(0.9, 1.1) } })) born++;
    }
  }
  if (born) emit(state, 'swarmHome', { x: lighthouse.x, y: lighthouse.y, count: born });
}

// rate = 이 순간 예전 규칙이 1초에 내보내던 나방 수(director.mothRate): 빛 방울은 그만큼만 쌓인다
export function updateSwarm(state, dt, rate) {
  const { swarm, player, t } = state;
  swarm.light = Math.min(SWARM.lightBank, swarm.light + rate * SWARM.light * dt);
  const ease = Math.min(1, dt * 3);
  swarm.hx += (player.vx / PLAYER.speed - swarm.hx) * ease;
  swarm.hy += (player.vy / PLAYER.speed - swarm.hy) * ease;
  for (let i = swarm.waves.length - 1; i >= 0; i--) {
    if (t < swarm.waves[i].at) continue;
    const [wave] = swarm.waves.splice(i, 1);
    swShape(state, wave);
  }
  swarm.wait -= dt;
  if (t < swarm.look) return;
  swarm.look = t + 0.12;
  swHome(state);
  const pack = Math.max(1, Math.round(swarmAt(SWARM.pack, t)));
  let near = 0;
  let spot = null; // 처진 나방 한 덩이가 함께 돌아 나올 자리
  let moved = 0;
  for (const enemy of state.enemies) {
    if (!swarmCounts(enemy)) continue;
    if (Math.abs(enemy.x - player.x) < SWARM.nearX && Math.abs(enemy.y - player.y) < SWARM.nearY) {
      near++;
      enemy.late = 0;
      continue;
    }
    if (enemy.path || enemy.streamUntil > t || enemy.retreatUntil > t || enemy.flare) continue;
    if (!enemy.late) enemy.late = t;
    else if (t - enemy.late > SWARM.late && moved < pack) {
      if (!spot) spot = swNext(state);
      if (!spot) break;
      const a = moved * 2.39996;
      enemy.x = spot.x + Math.cos(a) * swRing(moved);
      enemy.y = spot.y + Math.sin(a) * swRing(moved);
      enemy.px = enemy.x; // 그림이 옛 자리에서 끌려오지 않게(interp.js)
      enemy.py = enemy.y;
      enemy.kvx = enemy.kvy = 0;
      enemy.late = 0;
      moved++;
      near++;
    }
  }
  if (swarm.wait > 0 || moved) return;
  const who = SWARM.who[state.experiment] ?? 1;
  const floor = swarmAt(SWARM.floor, t) * SWARM.step[(state.step || 1) - 1] * who * (state.actBoss || state.boss ? SWARM.boss : 1);
  const lack = Math.floor(floor - near);
  if (lack < Math.min(pack * 0.6, floor * 0.4)) return;
  spot = swNext(state);
  if (!spot) return;
  const n = Math.min(lack, pack);
  swarm.wait = n / (swarmAt(SWARM.fill, t) * who);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996;
    const r = swRing(i) + state.rng.range(0, 5);
    swMoth(state, spot.x + Math.cos(a) * r, spot.y + Math.sin(a) * r);
  }
}

// 장면 하나를 연다. 여러 번 오는 것(times · cross)은 사이를 두고 이어 보낸다
export function startSwarmScene(state, scene) {
  const { swarm, rng } = state;
  swarm.wait = Math.max(swarm.wait, 2.4); // 모양이 또렷이 보이게 둘레를 채우는 일은 잠깐 쉰다
  const base = rng.int(0, 3) * (Math.PI / 2);
  const times = scene.kind === 'cross' ? 4 : scene.times || 1;
  for (let i = 0; i < times; i++) swarm.waves.push({ kind: scene.kind === 'cross' ? 'flock' : scene.kind, n: scene.n, at: state.t + i * (scene.kind === 'cross' ? 1.5 : 2.6), a: base + (scene.kind === 'cross' ? i * (Math.PI / 2) : i * Math.PI), first: i === 0, name: scene.kind });
}

// 진행 방향(dx, dy)으로 가로지르는 떼의 들머리: 피오를 지나가게 뒤쪽 화면 밖에서 시작한다. 맵 밖이면 방향을 돌린다
function swEntry(state, angle, out) {
  const { player } = state;
  for (let i = 0; i < 8; i++) {
    const a = angle + (i * Math.PI) / 4;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const far = Math.abs(dx) * 390 + Math.abs(dy) * 500 + out;
    const x = player.x - dx * far;
    const y = player.y - dy * far;
    if (swInside(state, x, y)) return { x, y, dx, dy, far };
  }
  return null;
}

function swShape(state, { kind, n, a, first, name }) {
  const { player, t, rng } = state;
  let count = 0;
  const put = (x, y, extra) => { if (swMoth(state, x, y, extra)) count++; };
  if (kind === 'spiral') {
    // 세 갈래로 둘레를 돌며 좁혀 온다. 맵 밖에 놓인 것은 안쪽으로 물려 놓는다
    const turn = rng.chance(0.5) ? 1 : -1;
    const arms = 3;
    for (let i = 0; i < n; i++) {
      const arm = i % arms;
      const k = Math.floor(i / arms);
      const at = a + (arm / arms) * Math.PI * 2 - turn * k * 0.13;
      const r = 1 + k * 0.035;
      put(player.x + Math.cos(at) * 385 * r, player.y + Math.sin(at) * 470 * r, { path: { kind: 'spiral', t0: t, last: 9, until: t + 9, turn, speed: 150, inward: 34, near: 84, far: 300 } });
    }
  } else {
    const at = swEntry(state, a, 30);
    if (!at) return;
    const { x, y, dx, dy, far } = at;
    const nx = -dy;
    const ny = dx;
    if (kind === 'snake') {
      const speed = 150;
      const gap = 21; // 마디 사이
      const freq = 1.9;
      const until = t + (far * 2 + n * gap) / speed + 1;
      for (let i = 0; i < n; i++) {
        // 뒤 마디는 앞 마디가 지난 자리를 그대로 지난다: 한참 뒤에서 출발한 것처럼 늦춘 만큼 위상을 물린다
        const lag = ((i * gap) / speed) * freq;
        const side = -Math.sin(lag) * 74;
        put(x - dx * i * gap + nx * side, y - dy * i * gap + ny * side, { path: { kind: 'snake', t0: t, last: 30, until, dx, dy, speed, amp: 74, freq, lag } });
      }
    } else if (kind === 'wall') {
      // 화면보다 넓은 벽 두 줄. 가운데에서 조금 비낀 곳에 틈이 하나 있다
      const speed = 104;
      const wide = 30;
      const hole = rng.int(-3, 3);
      const until = t + (far * 2 + 40) / speed;
      const half = (n - 1) / 2;
      for (let i = 0; i < n; i++) {
        const slot = i - half;
        if (Math.abs(slot - hole) < 1.6) continue;
        for (const row of [0, 1]) put(x + nx * slot * wide - dx * row * 24, y + ny * slot * wide - dy * row * 24, { streamUntil: until, streamVx: dx * speed, streamVy: dy * speed });
      }
    } else {
      // 쐐기: 앞이 뾰족한 기러기 줄 두 겹. 양쪽에서 오는 것(pincer)은 마주 보는 쐐기 둘
      const speed = kind === 'pincer' ? 128 : 142;
      const wedge = (sx, sy, ux, uy) => {
        const until = t + (far * 1.9) / speed;
        for (let i = 0; i < n; i++) {
          const k = Math.ceil(i / 2);
          const side = (i % 2 ? 1 : -1) * k * 23;
          for (const row of [0, 1]) put(sx - ux * (k * 25 + row * 30) - uy * side, sy - uy * (k * 25 + row * 30) + ux * side, { streamUntil: until, streamVx: ux * speed, streamVy: uy * speed });
        }
      };
      wedge(x, y, dx, dy);
      if (kind === 'pincer') wedge(player.x + dx * far, player.y + dy * far, -dx, -dy);
    }
  }
  if (first && count) emit(state, 'swarmScene', { kind: name, x: player.x, y: player.y, count });
}
