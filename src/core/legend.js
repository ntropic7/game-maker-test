// v0.21 전설 무기 3종(Core-W): 은하수(피오) · 달무리(다올) · 불꽃 요새(도담, id fireTower. 작가가 "불꽃 망루"에서 바꿨다: 마을 건물 망루와 겹친다). 설계: docs/design/afterlight-v021-growth.md §4
// 전설은 5단계, 진화 없음. "기본 무기보다 확실히 세다"(오너: "더 강력한 무기")가 목표라 화면을 바꾸는 한 방을 하나씩 준다.
// 단계는 다른 무기처럼 state.cards.owned[id]. 수치는 config.js LEGEND. 장비 배율(items.gearMult)은 다른 무기와 같게 받는다.
// 그림 상태(이름 고정, 아트가 그린다. 모양을 바꾸면 아트에 알린다):
//   state.legend = {
//     milkyway: { angle, arms, len, width, level } | null,        // angle = 0번 갈래 방향(라디안), 갈래는 2π/arms 간격. 중심은 피오(x, y + pivotY)
//     moonHalo: [{ id, x, y, r, phase: 'pull' | 'slam', t, tMax }],  // pull: r = 끄는 범위, slam: r = 내리치는 범위. t는 그 단계에서 흐른 초
//     fireTower: [{ id, x, y, t, life, level, shells: [{ x, y, tx, ty, t, tMax, r }] }] // x·y = 망루 밑동, 탄 x·y = 쏜 자리(망루 꼭대기), tx·ty = 떨어질 자리
//   }
// 사건(소리·화면): legendFire { weapon, … } · moonHaloSlam { id, x, y, r, kills } · fireTowerBuild { id, x, y, repaired } · fireTowerShell { x, y, r, kills } · fireTowerGone { id, x, y }
// 처치 원인(config WEAPON_KILL_CAUSES): milkyway · milkyDust(5단계 별 부스러기) · moonHalo · fireTower
// 이 파일은 weapons.js·thread.js·builder.js를 import하지 않는다(그쪽이 이 파일을 부른다. 순환 방지).
import { LEGEND } from './config.js';
import { dist2 } from './math.js';
import { emit } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { gearMult, itemLevel, itemChar, metaMult } from './items.js';
import { weaponPower, weaponHaste } from './items.js';
import { blocked, settle } from './terrain.js';

const legendQuery = [];
const LEGEND_TAU = Math.PI * 2;
// 은하수 갈래 방향(틱마다 다시 쓴다. 새 배열을 만들지 않는다)
const milkyCos = [0, 0, 0, 0];
const milkySin = [0, 0, 0, 0];

// 단계별 값(1단계 = 첫 값). weapons.byLevel과 같은 규칙이지만 weapons.js를 import하면 순환이 생겨 따로 둔다.
export function legendBy(values, level) {
  return values[Math.min(values.length, Math.max(1, level)) - 1];
}

// 그림 상태. run.createRun이 처음부터 두지만, 테스트가 만든 상태나 옛 상태에도 안전하게 채운다.
export function legendState(state) {
  if (!state.legend) state.legend = { milkyway: null, moonHalo: [], fireTower: [] };
  return state.legend;
}

// 내부 타이머(그림과 상관없는 값). 그림 상태에 섞지 않는다.
function legendFx(state) {
  if (!state.legendFx) state.legendFx = { milkyTurn: 0, milkyHits: 0, milkyBossAt: -99, haloReadyAt: 0, haloSeq: 0, towerReadyAt: 0, towerSeq: 0 };
  return state.legendFx;
}

function legendBossLive(boss) {
  return Boolean(boss && boss.state !== 'dead' && boss.state !== 'enter');
}

// ───────── 은하수(피오) ─────────
// 피오를 축으로 별 강 arms갈래가 천천히 돈다. 갈래가 지나가는 적은 모두 맞는다(꿰뚫음). 한 적은 한 갈래가 지날 때 한 번만 맞는다
// (다음 갈래가 오기까지 걸리는 시간의 gapShare만큼 다시 맞지 않는다). 5단계는 세 갈래 + 별 부스러기.
// weapons.updatePioWeapons가 부른다(피오 판에서만 단계가 있다).
export function updateMilkyway(state, dt) {
  const legend = legendState(state);
  const level = itemChar(state) === 'pio' ? itemLevel(state, 'milkyway') : 0;
  if (!level) {
    legend.milkyway = null;
    return;
  }
  const spec = LEGEND.milkyway;
  const fx = legendFx(state);
  const arms = legendBy(spec.arms, level);
  const area = gearMult(state, 'area');
  const len = legendBy(spec.len, level) * area;
  const width = legendBy(spec.width, level) * area;
  // 손놀림·등잔 기름(재사용 장비)과 피오 특기 연사(pioCooldown)는 더 빨리 돌게 한다(갈래가 다시 오는 대기 시간이 줄어든다).
  // 카드 고르는 동안은 판 시간처럼 느려진다(dt에 이미 timeScale이 들어 있다)
  // v0.22 빛을 머금은 동안도 더 빨리 돈다(무기 대기 × weaponHaste)
  const spin = spec.spin / (gearMult(state, 'cooldown') * metaMult(state, 'pioCooldown') * weaponHaste(state));
  const step = (LEGEND_TAU / arms);
  const before = Math.floor(fx.milkyTurn / step);
  fx.milkyTurn += spin * dt;
  // 갈래 하나가 다음 갈래 자리를 지날 때마다 "쉭" 신호(소리 팀): 두 갈래면 반 바퀴마다
  if (Math.floor(fx.milkyTurn / step) !== before && state.phase === 'playing') emit(state, 'legendFire', { weapon: 'milkyway', x: Math.round(state.player.x), y: Math.round(state.player.y), arms, level });
  const angle = fx.milkyTurn % LEGEND_TAU;
  const shape = legend.milkyway || (legend.milkyway = { angle, arms, len, width, level });
  shape.angle = angle;
  shape.arms = arms;
  shape.len = len;
  shape.width = width;
  shape.level = level;
  if (state.phase !== 'playing') return;
  for (let k = 0; k < arms; k++) {
    const a = angle + k * step;
    milkyCos[k] = Math.cos(a);
    milkySin[k] = Math.sin(a);
  }
  const { player } = state;
  const px = player.x;
  const py = player.y + spec.pivotY;
  const half = width / 2;
  const gap = spec.gapShare * (step / spin);
  const damage = legendBy(spec.damage, level) * gearMult(state, 'damage') * weaponPower(state, 'milkyway');
  const dust = legendBy(spec.dust, level) > 0;
  for (const enemy of state.grid.query(px, py, len + 24, legendQuery)) {
    if (enemy.dead || enemy.practice) continue;
    if (enemy.milkyAt !== undefined && state.t - enemy.milkyAt < gap) continue;
    const dx = enemy.x - px;
    const dy = enemy.y - py;
    const body = enemy.radius * 0.5;
    if (dx * dx + dy * dy > (len + body) * (len + body)) continue;
    let arm = -1;
    for (let k = 0; k < arms; k++) {
      const along = dx * milkyCos[k] + dy * milkySin[k];
      if (along < -body) continue;
      const across = dx * milkySin[k] - dy * milkyCos[k];
      if (across <= half + body && across >= -half - body) {
        arm = k;
        break;
      }
    }
    if (arm < 0) continue;
    enemy.milkyAt = state.t;
    // 갈래가 도는 쪽으로 살짝 민다(별 강에 휩쓸리는 느낌. 큰 넉백은 주지 않는다)
    damageEnemy(state, enemy, damage, 'milkyway', -milkySin[arm], milkyCos[arm], spec.knock);
    if (dust) {
      fx.milkyHits += 1;
      if (fx.milkyHits % spec.dustEvery === 0) milkyDust(state, enemy, Math.atan2(dy, dx));
    }
  }
  // 보스(적 목록 밖): 몸통이 갈래에 닿으면 갈래가 지날 때마다 한 번(껍질은 그대로 받는다)
  const boss = state.boss;
  if (legendBossLive(boss) && state.t - fx.milkyBossAt >= gap) {
    const dx = boss.x - px;
    const dy = boss.y - 30 - py;
    const reach = len + boss.radius;
    if (dx * dx + dy * dy <= reach * reach) {
      for (let k = 0; k < arms; k++) {
        const along = dx * milkyCos[k] + dy * milkySin[k];
        const across = Math.abs(dx * milkySin[k] - dy * milkyCos[k]);
        if (along < -boss.radius || across > half + boss.radius) continue;
        fx.milkyBossAt = state.t;
        damageBoss(state, damage * spec.bossScale, 'shot', 'milkyway');
        break;
      }
    }
  }
}

// 5단계 별 부스러기: 맞힌 자리에서 바깥쪽으로 부채꼴 탄. 그림은 별가루 탄(from 'star')을 그대로 쓰고, 처치 원인만 milkyDust(combat.updateShots가 shot.cause를 읽는다)
// 맞힌 적 자신은 건너뛴다(hitId): 그 자리에서 나와 곧바로 그 적에게 박히지 않고 둘레 적에게 튄다
function milkyDust(state, enemy, out) {
  const spec = LEGEND.milkyway;
  const damage = spec.dustDamage * gearMult(state, 'damage') * weaponPower(state, 'milkyway');
  const life = spec.dustLife * gearMult(state, 'duration');
  for (let i = 0; i < spec.dustCount; i++) {
    const a = out + (i - (spec.dustCount - 1) / 2) * spec.dustSpread;
    state.shots.push({ x: enemy.x, y: enemy.y, vx: Math.cos(a) * spec.dustSpeed, vy: Math.sin(a) * spec.dustSpeed, life, damage, from: 'star', cause: 'milkyDust', r: 3, pierce: 0, hitId: enemy.id });
  }
}

// ───────── 달무리(다올) ─────────
// 원을 닫으면(thread.closeLoop) 그 원 위에 달무리가 뜬다. pull초 동안 끄는 범위 안 적을 붙잡아(못 움직이고 못 때린다) 안쪽으로 끌어모은 뒤
// 크게 내리친다. 대기(쿨타임)가 남아 있으면 뜨지 않는다. 중간 보스·보스는 끌지 않고 내리칠 때 맞는다.
export function triggerMoonHalo(state, x, y, loopR) {
  if (state.experiment !== 'weaver') return null;
  const level = itemLevel(state, 'moonHalo');
  if (!level) return null;
  const fx = legendFx(state);
  if (state.t < fx.haloReadyAt) return null;
  const spec = LEGEND.moonHalo;
  // 큰 불씨(범위 장비)와 다올 특기 넓은 장판(daolField)이 달무리도 넓힌다
  const area = gearMult(state, 'area') * metaMult(state, 'daolField');
  const core = Math.min(spec.coreMax, Math.max(spec.coreMin, loopR));
  const r = Math.round((core + legendBy(spec.reach, level)) * area);
  // 끌 적이 하나도 없으면 띄우지 않는다(빈 원에 대기를 쓰지 않게: 다음 원에서 뜬다)
  if (!haloHasPrey(state, x, y, r)) return null;
  fx.haloReadyAt = state.t + legendBy(spec.cooldown, level) * gearMult(state, 'cooldown') * weaponHaste(state);
  fx.haloSeq += 1;
  const halo = {
    id: fx.haloSeq, x: Math.round(x), y: Math.round(y),
    r,
    phase: 'pull', t: 0, tMax: spec.pull,
    // 아래는 계산용(아트는 쓰지 않아도 된다)
    level, slamR: Math.round((core + spec.slamPad) * area),
  };
  legendState(state).moonHalo.push(halo);
  emit(state, 'legendFire', { weapon: 'moonHalo', id: halo.id, x: halo.x, y: halo.y, r: halo.r });
  return halo;
}

function haloHasPrey(state, x, y, r) {
  for (const enemy of state.grid.query(x, y, r + 24, legendQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const reach = r + enemy.radius * 0.5;
    if (dist2(enemy.x, enemy.y, x, y) <= reach * reach) return true;
  }
  const boss = state.boss;
  return legendBossLive(boss) && dist2(boss.x, boss.y - 30, x, y) < (r + boss.radius) ** 2;
}

// thread.updateThreadEffects가 틱마다 부른다
export function updateMoonHalo(state, dt) {
  const list = state.legend && state.legend.moonHalo;
  if (!list || !list.length || state.phase !== 'playing') return;
  for (let i = list.length - 1; i >= 0; i--) {
    const halo = list[i];
    halo.t += dt;
    if (halo.phase === 'pull') {
      pullHalo(state, halo, dt);
      if (halo.t >= halo.tMax) slamHalo(state, halo);
    } else if (halo.t >= halo.tMax) {
      list.splice(i, 1);
    }
  }
}

// 끌어모으기: 끄는 범위 안 적을 붙잡고(남은 끄는 시간만큼 기절) 중심 쪽으로 pullSpeed씩 당긴다. 내리치는 범위의 holdShare 안까지만 당긴다(한 점에 겹치지 않게).
function pullHalo(state, halo, dt) {
  const spec = LEGEND.moonHalo;
  const speed = legendBy(spec.pullSpeed, halo.level) * dt;
  const hold = halo.slamR * spec.holdShare;
  const left = Math.max(0, halo.tMax - halo.t) + 0.05;
  for (const enemy of state.grid.query(halo.x, halo.y, halo.r + 24, legendQuery)) {
    if (enemy.dead || enemy.practice || enemy.midboss || enemy.carrying) continue;
    const dx = halo.x - enemy.x;
    const dy = halo.y - enemy.y;
    const d2 = dx * dx + dy * dy;
    const reach = halo.r + enemy.radius * 0.5;
    if (d2 > reach * reach) continue;
    enemy.stun = Math.max(enemy.stun || 0, left);
    // 붙잡힌 적은 내리칠 때까지 다올의 장판·빛실·번개에 타지 않는다(haloHeld): 모아 둔 무리가 내리치기 한 번에 쓰러지는 장면이 달무리의 보상이다.
    // 아트는 haloHeldUntil > t인 적을 끌려가는 모습으로 그릴 수 있다.
    enemy.haloHeldUntil = state.t + left;
    const d = Math.sqrt(d2);
    if (d <= hold) continue;
    const move = Math.min(d - hold, speed);
    const ox = enemy.x;
    const oy = enemy.y;
    enemy.x += (dx / d) * move;
    enemy.y += (dy / d) * move;
    // 나루: 끌려도 강을 건너지는 않는다(부엉이는 날아서 예외)
    if (state.terrain && enemy.kind !== 'owl') settle(state, enemy, ox, oy, 'ground');
  }
}

// 달무리에 붙잡혀 내리치기를 기다리는 적인가(thread.js·weapons.js의 장판·빛실·번개가 건너뛴다)
export function haloHeld(state, enemy) {
  return enemy.haloHeldUntil > state.t;
}

// 내리치기: 내리치는 범위 안 적 모두에게 큰 피해. 그림 상태를 slam 단계로 바꾼다(r = 내리치는 범위)
function slamHalo(state, halo) {
  const spec = LEGEND.moonHalo;
  const damage = legendBy(spec.damage, halo.level) * gearMult(state, 'damage') * weaponPower(state, 'moonHalo');
  const r = halo.slamR;
  let kills = 0;
  for (const enemy of state.grid.query(halo.x, halo.y, r + 40, legendQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const reach = r + enemy.radius * 0.5;
    const d2 = dist2(enemy.x, enemy.y, halo.x, halo.y);
    if (d2 > reach * reach) continue;
    enemy.haloHeldUntil = 0; // 내리친 뒤에는 다시 장판에 탄다
    if (damageEnemy(state, enemy, damage, 'moonHalo', 0, 0, 0)) kills++;
  }
  const boss = state.boss;
  // 다올 무기처럼 보스에게는 껍질과 상관없는 고정 피해(cause 'loop')
  if (legendBossLive(boss) && dist2(boss.x, boss.y - 30, halo.x, halo.y) < (r + boss.radius) ** 2) damageBoss(state, damage * spec.bossScale, 'loop', 'moonHalo');
  halo.phase = 'slam';
  halo.r = r;
  halo.t = 0;
  halo.tMax = spec.slamTime;
  state.hitStop = Math.max(state.hitStop, spec.hitStop);
  emit(state, 'moonHaloSlam', { id: halo.id, x: halo.x, y: halo.y, r, kills });
}

// ───────── 불꽃 요새(도담, id fireTower) ─────────
// 아래 주석의 "망루"는 이 요새를 말한다(코드 이름 tower는 id를 따른다).
// 멈춰 선 지 still초가 되면 도담 뒤에 큰 망루 하나를 세운다(최대 1개: 새로 세우면 옛 망루는 무너지고, 옛 망루 곁이면 고쳐 세운다).
// 망루는 fire초마다 사거리 안 적 targets마리에게 불꽃 탄을 쏘아 올리고, 탄은 flight초 뒤 떨어져 터진다.
// builder.updateBuilder가 멈춘 시간(builds.still)을 넘겨 부른다.
export function updateFireTower(state, dt, still) {
  if (state.phase !== 'playing') return;
  const legend = legendState(state);
  const towers = legend.fireTower;
  const level = itemLevel(state, 'fireTower');
  const spec = LEGEND.fireTower;
  const fx = legendFx(state);
  // 도담 특기 손빠름(dodamReady)은 멈춰 세우기까지 걸리는 시간도 줄인다
  if (level && still >= spec.still * metaMult(state, 'dodamReady') && state.t >= fx.towerReadyAt) raiseFireTower(state, level);
  for (let i = towers.length - 1; i >= 0; i--) {
    const tower = towers[i];
    tower.t += dt;
    if (level) tower.level = level; // 단계가 오르면 서 있는 망루도 바로 세진다
    flyShells(state, tower, dt);
    if (tower.t >= tower.life) {
      // 날던 탄은 마저 떨어진다(남은 탄을 버리지 않게, 탄이 다 떨어진 뒤 무너진다)
      if (tower.shells.length) continue;
      towers.splice(i, 1);
      emit(state, 'fireTowerGone', { id: tower.id, x: tower.x, y: tower.y });
      continue;
    }
    tower.cd -= dt;
    if (tower.cd <= 0) fireVolley(state, tower);
  }
}

// 불꽃 요새 HUD·봇: { ready: 지금 멈춰 서면 세울 수 있나, charge: 멈춘 시간 / still(0~1, 준비됐을 때만) } | null(망루 없는 판)
// builder.buildCounts가 hud.builds.tower로 싣는다(UI는 도담 머리 위 준비 표시·망치 고리처럼 쓸 수 있다)
export function fireTowerHud(state, still = 0) {
  if (itemChar(state) !== 'dodam') return null;
  const level = itemLevel(state, 'fireTower');
  if (!level) return null;
  const ready = state.t >= legendFx(state).towerReadyAt;
  return { ready, charge: ready ? Math.min(1, Math.round((still / (LEGEND.fireTower.still * metaMult(state, 'dodamReady'))) * 100) / 100) : 0 };
}

function raiseFireTower(state, level) {
  const spec = LEGEND.fireTower;
  const fx = legendFx(state);
  const { player } = state;
  let x = Math.round(Math.max(30, Math.min(state.world.width - 30, player.x + spec.offsetX)));
  let y = Math.round(Math.max(60, Math.min(state.world.height - 20, player.y + spec.offsetY)));
  // v0.21 3차: 등대 가까이(lighthouseClear 안)면 등대 중심에서 바깥쪽으로 밀어 세운다. 등대 바로 앞에 서면 큰 요새가 등대를 가렸다.
  // 방향은 등대 → 세울 자리(자리가 등대 한가운데면 등대 → 도담, 그것도 겹치면 아래쪽)
  const lh = state.lighthouse;
  const away = Math.hypot(x - lh.x, y - lh.y);
  if (away < spec.lighthouseClear) {
    let ux = x - lh.x;
    let uy = y - lh.y;
    if (away < 1) {
      ux = player.x - lh.x;
      uy = player.y - lh.y;
    }
    const len = Math.hypot(ux, uy);
    if (len < 1) {
      ux = 0;
      uy = 1;
    } else {
      ux /= len;
      uy /= len;
    }
    x = Math.round(Math.max(30, Math.min(state.world.width - 30, lh.x + ux * spec.lighthouseClear)));
    y = Math.round(Math.max(60, Math.min(state.world.height - 20, lh.y + uy * spec.lighthouseClear)));
  }
  // 나루: 물·배다리 위에는 세우지 않는다(도담 설치물과 같은 규칙)
  if (state.terrain && (blocked(state, x, y, 'ground') || blocked(state, player.x, player.y, 'ground'))) return;
  // 다시 세우기 대기는 재사용 장비·도담 특기 손빠름(dodamReady), 수명은 지속 장비·도담 특기 튼튼한 설치(dodamLife)를 받는다
  fx.towerReadyAt = state.t + legendBy(spec.every, level) * gearMult(state, 'cooldown') * metaMult(state, 'dodamReady') * weaponHaste(state);
  const towers = legendState(state).fireTower;
  const life = legendBy(spec.life, level) * gearMult(state, 'duration') * metaMult(state, 'dodamLife');
  const near = towers.find(tower => dist2(tower.x, tower.y, x, y) < spec.spacing * spec.spacing);
  if (near) {
    near.t = 0;
    near.life = life;
    emit(state, 'fireTowerBuild', { id: near.id, x: near.x, y: near.y, repaired: true });
    return;
  }
  while (towers.length >= spec.max) {
    const old = towers.shift();
    emit(state, 'fireTowerGone', { id: old.id, x: old.x, y: old.y });
  }
  fx.towerSeq += 1;
  const tower = { id: fx.towerSeq, x, y, t: 0, life, level, shells: [], cd: spec.firstShot };
  towers.push(tower);
  state.stats.legendTowers = (state.stats.legendTowers || 0) + 1;
  emit(state, 'fireTowerBuild', { id: tower.id, x, y, repaired: false });
}

// 한 번 쏘기: 사거리 안 적을 가까운 순으로 보되, 이미 고른 과녁의 폭발 반경 안 적은 건너뛰어 탄을 퍼뜨린다(모자라면 건너뛴 적으로 채운다).
const towerPicks = [];
const towerSkipped = [];
function fireVolley(state, tower) {
  const spec = LEGEND.fireTower;
  const level = tower.level;
  const range = spec.range * gearMult(state, 'area');
  const topY = tower.y - spec.top;
  const want = legendBy(spec.targets, level);
  const blast = legendBy(spec.blast, level) * gearMult(state, 'area');
  const pool = [];
  for (const enemy of state.grid.query(tower.x, topY, range, legendQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const d2 = dist2(enemy.x, enemy.y, tower.x, tower.y);
    if (d2 > range * range) continue;
    pool.push({ x: enemy.x, y: enemy.y, d2 });
  }
  const boss = state.boss;
  if (legendBossLive(boss)) {
    const d2 = dist2(boss.x, boss.y - 30, tower.x, tower.y);
    if (d2 <= range * range) pool.push({ x: boss.x, y: boss.y - 30, d2: d2 * 0.25 }); // 보스는 먼저 노린다
  }
  if (!pool.length) {
    tower.cd = spec.retry;
    return;
  }
  pool.sort((a, b) => a.d2 - b.d2);
  towerPicks.length = 0;
  towerSkipped.length = 0;
  const spread = blast * spec.spreadShare;
  for (const item of pool) {
    if (towerPicks.length >= want) break;
    if (towerPicks.some(pick => dist2(pick.x, pick.y, item.x, item.y) < spread * spread)) towerSkipped.push(item);
    else towerPicks.push(item);
  }
  for (let i = 0; towerPicks.length < want && i < towerSkipped.length; i++) towerPicks.push(towerSkipped[i]);
  tower.cd = spec.fire * gearMult(state, 'cooldown') * weaponHaste(state);
  for (const pick of towerPicks) {
    tower.shells.push({ x: tower.x, y: topY, tx: Math.round(pick.x), ty: Math.round(pick.y), t: 0, tMax: spec.flight, r: Math.round(blast) });
  }
  emit(state, 'legendFire', { weapon: 'fireTower', id: tower.id, x: tower.x, y: topY, count: towerPicks.length });
  towerPicks.length = 0;
  towerSkipped.length = 0;
}

// 탄 날기 → 떨어진 자리에서 펑(폭발 반경 + 몸 절반 안 적 모두, 보스도). 떨어질 자리는 쏠 때 정한다(그 사이 비켜난 적은 맞지 않는다).
function flyShells(state, tower, dt) {
  const shells = tower.shells;
  if (!shells.length) return;
  const spec = LEGEND.fireTower;
  const damage = legendBy(spec.damage, tower.level) * gearMult(state, 'damage') * weaponPower(state, 'fireTower');
  let keep = 0;
  for (let i = 0; i < shells.length; i++) {
    const shell = shells[i];
    shell.t += dt;
    if (shell.t < shell.tMax) {
      shells[keep++] = shell;
      continue;
    }
    const r = shell.r;
    let kills = 0;
    for (const enemy of state.grid.query(shell.tx, shell.ty, r + 24, legendQuery)) {
      if (enemy.dead || enemy.practice) continue;
      const reach = r + enemy.radius * 0.5;
      const d2 = dist2(enemy.x, enemy.y, shell.tx, shell.ty);
      if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) || 1;
      if (damageEnemy(state, enemy, damage, 'fireTower', (enemy.x - shell.tx) / d, (enemy.y - shell.ty) / d, spec.knock)) kills++;
    }
    const boss = state.boss;
    if (legendBossLive(boss) && dist2(boss.x, boss.y - 30, shell.tx, shell.ty) < (r + boss.radius) ** 2) damageBoss(state, damage * spec.bossScale, 'loop', 'fireTower');
    emit(state, 'fireTowerShell', { id: tower.id, x: shell.tx, y: shell.ty, r, kills });
  }
  shells.length = keep;
}
