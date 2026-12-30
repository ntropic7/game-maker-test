// v0.21 10분 과수원 새 적 행동(Core-R): 밤거미(spider) · 도깨비불(wisp) · 멧돼지(boar). 설계: docs/design/afterlight-v021-growth.md §3.2
// enemies.steerEnemy가 종류별로 부른다(새끼 거미는 애벌레처럼 쫓기만 해서 enemies.updateChaser가 맡는다). 수치는 config ENEMIES.
// 그림·소리 계약(이름 고정): enemy.phase는 문자열 상태, enemy.t는 그 상태에서 지난 초.
//   spider { phase: 'walk'|'aim'|'spit', t, tx, ty }   — tx·ty = 덩이가 떨어질 자리(aim 동안 예고, spit 동안 날아간다)
//   wisp   { phase: 'float'|'blinkAim'|'fuse', t, tx, ty, ringR } — tx·ty = 순간이동할 자리(blinkAim 동안 흐린 불꽃)
//   boar   { phase: 'walk'|'aim'|'charge'|'rest', angle, t } — angle = 예고선·돌진 방향(라디안)
// 사건: spiderSpit {x, y, tx, ty} · webLand {x, y, r}(webs.js) · wispBlink {x, y} · wispBoom {x, y, r} · boarAim {x, y, angle} · boarCharge {}
// 공격은 0.7~0.9초 넘게 예고한다(규칙). 맵 안으로만 막는다.
// 이 파일은 enemies.js를 import하지 않는다(enemies.js가 이 파일을 읽는다: 순환 금지). 장판 느려짐은 부르는 쪽이 slow로 넘긴다.
import { ENEMIES, PLAYER, LINE, SHORE_MOBS } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit } from './run.js';
import { hurtPlayer } from './player.js';
import { dropFrom } from './line.js';
import { damageEnemy, killEnemy } from './damage.js';
import { addWeb } from './webs.js';

// 처음 상태(그림 계약의 문자열 phase). 다른 적의 phase는 흔들림용 숫자라 이 셋만 바꾼다.
export const BEAST_PHASE = Object.freeze({ spider: 'walk', wisp: 'float', boar: 'walk' });

// v0.24(오너 테스트 #5): 프로필당 한 번 보이던 짐승 안내 줄(옛 beastTip, 작가 GROWTH_COPY.enemyTips · 왕거미 패턴 셋 포함)은 뺐다.
// 피하기는 예고(거미줄 자리·고리·예고선)가 보여 주고, 처음 보는 짐승은 멈춤 카드(UI meet)가 설명한다.

// 맵 안(여백 edge)으로 자리를 막는다
function keepInside(state, enemy, edge = 20) {
  enemy.x = clamp(enemy.x, edge, state.world.width - edge);
  enemy.y = clamp(enemy.y, edge + 10, state.world.height - edge);
}

// ── 밤거미: 거리 지키기 → 예고(aim) → 덩이 뱉기(spit) → 거미줄 판 ──
export function updateSpider(state, spider, dt, taunt, slow = 1) {
  const spec = ENEMIES.spider;
  const { player } = state;
  spider.t = (spider.t || 0) + dt;
  if (spider.phase === 'aim') {
    if (spider.t >= spec.telegraph) {
      spider.phase = 'spit';
      spider.t = 0;
      emit(state, 'spiderSpit', { x: spider.x, y: spider.y, tx: spider.tx, ty: spider.ty, id: spider.id });
    }
    return;
  }
  if (spider.phase === 'spit') {
    // 덩이가 날아가는 동안 거미는 서 있다. 떨어지면 거미줄 판(사건 webLand는 webs.addWeb).
    if (spider.t >= spec.flight) {
      addWeb(state, spider.tx, spider.ty, spec.webR, spec.webLife);
      spider.phase = 'walk';
      spider.t = 0;
      spider.cooldown = spec.cooldown;
    }
    return;
  }
  spider.cooldown -= dt;
  // 허수아비에 끌리면 허수아비로 걸어가고 뱉지 않는다(밤송이와 같은 규칙)
  if (taunt) {
    const d = Math.hypot(taunt.x - spider.x, taunt.y - spider.y) || 1;
    const step = Math.min(spider.speed * slow * dt, Math.max(0, d - spider.radius));
    spider.x += ((taunt.x - spider.x) / d) * step;
    spider.y += ((taunt.y - spider.y) / d) * step;
    spider.facing = taunt.x > spider.x ? 1 : -1;
    return;
  }
  const dx = player.x - spider.x;
  const dy = player.y - spider.y;
  const d = Math.hypot(dx, dy) || 1;
  spider.facing = dx > 0 ? 1 : -1;
  // 거리 지키기: 멀면 다가오고 가까우면 물러나며, 그 사이에서는 피오 둘레를 천천히 돈다(가만히 서 있는 과녁이 되지 않게)
  let along = 0;
  if (d > spec.keepMax) along = 1;
  else if (d < spec.keepMin) along = -0.8;
  const around = along === 1 ? 0 : 0.45 * (spider.id % 2 ? 1 : -1);
  const mx = (dx / d) * along - (dy / d) * around;
  const my = (dy / d) * along + (dx / d) * around;
  const len = Math.hypot(mx, my);
  if (len > 1e-6) {
    const step = spider.speed * slow * dt;
    spider.x += (mx / len) * step * Math.min(1, len);
    spider.y += (my / len) * step * Math.min(1, len);
    keepInside(state, spider);
  }
  if (spider.cooldown <= 0 && d <= spec.spitRange && state.phase === 'playing') {
    // 피오가 갈 자리(예고 + 날아가는 시간 × lead 앞)를 노린다. 자리는 예고를 시작할 때 정한다(그림이 그 자리에 과녁을 그린다).
    const ahead = (spec.telegraph + spec.flight) * spec.lead;
    spider.phase = 'aim';
    spider.t = 0;
    spider.tx = clamp(player.x + player.vx * ahead, 20, state.world.width - 20);
    spider.ty = clamp(player.y + player.vy * ahead, 30, state.world.height - 20);
  }
}

// ── 도깨비불: 떠다니기 → 예고(blinkAim, 도착 자리에 흐린 불꽃) → 순간이동 → 심지 고리(fuse) → 터짐 ──
export function updateWisp(state, wisp, dt, taunt, slow = 1) {
  const spec = ENEMIES.wisp;
  const { player } = state;
  wisp.t = (wisp.t || 0) + dt;
  if (wisp.phase === 'blinkAim') {
    if (wisp.t >= spec.blinkAim) {
      wisp.x = wisp.tx;
      wisp.y = wisp.ty;
      wisp.phase = 'fuse';
      wisp.t = 0;
      emit(state, 'wispBlink', { x: wisp.x, y: wisp.y, id: wisp.id, r: wisp.ringR });
    }
    return;
  }
  if (wisp.phase === 'fuse') {
    // 심지 동안 쓰러뜨리면(dead) 여기까지 오지 않는다: 터지지 않는다
    if (wisp.t >= spec.fuse) wispBoom(state, wisp);
    return;
  }
  wisp.cooldown -= dt;
  const target = taunt || player;
  const dx = target.x - wisp.x;
  const dy = target.y - wisp.y;
  const d = Math.hypot(dx, dy) || 1;
  wisp.facing = dx > 0 ? 1 : -1;
  if (wisp.cooldown <= 0 && d <= spec.triggerRange && state.phase === 'playing') {
    // 도착 자리: 피오 자리 + 속도 × lead초(허수아비면 그 자리). 예고를 시작할 때 정한다.
    const lead = taunt ? 0 : spec.lead;
    wisp.phase = 'blinkAim';
    wisp.t = 0;
    wisp.tx = clamp(target.x + (taunt ? 0 : player.vx * lead), 20, state.world.width - 20);
    wisp.ty = clamp(target.y + (taunt ? 0 : player.vy * lead), 30, state.world.height - 20);
    return;
  }
  // 흔들리며 천천히 다가온다
  const wobble = Math.sin(state.t * 2.3 + wisp.id) * 0.6;
  const mx = dx / d - (dy / d) * wobble;
  const my = dy / d + (dx / d) * wobble;
  const len = Math.hypot(mx, my) || 1;
  wisp.x += (mx / len) * wisp.speed * slow * dt;
  wisp.y += (my / len) * wisp.speed * slow * dt;
  keepInside(state, wisp);
}

// 터짐: 고리 안 피오는 하트 1, 고리 안(몸 절반 걸침) 적은 boomDamage(원인 'wisp', 처치는 피오 몫이라 빛 방울도 떨군다).
// 도깨비불은 스스로 사라진다(보상 없음: dissolved). 다른 도깨비불도 맞으면 쓰러진다(유인하는 재미).
function wispBoom(state, wisp) {
  wisp.dead = true;
  wisp.dissolved = true;
  wisp.exploded = true;
  ringBoom(state, wisp, wisp.ringR || ENEMIES.wisp.ringR);
}
// v0.33 갯마을 해파리의 전기 고리도 같은 고리다(해파리는 살아남는다). 물이 빠지면 말라 쓰러진다: 바다가 잡은 것도 내 몫이다
export function jellyDry(state, jelly) {
  killEnemy(state, jelly, 'tide');
}
// v0.34 배로 해파리를 들이받았다: 그 자리에서 전기가 터져 배가 멎는다(해파리도 터진다). 떼 속에서 터뜨리면 떼도 함께 맞는다
export function stingShip(state, jelly) {
  const { player } = state;
  ringBoom(state, jelly, Math.max(jelly.ringR, 70));
  player.vx *= SHORE_MOBS.jelly.sting;
  player.vy *= SHORE_MOBS.jelly.sting;
  jelly.dead = true;
  jelly.dissolved = true;
  jelly.exploded = true;
  emit(state, 'shipSting', { x: jelly.x, y: jelly.y, id: jelly.id });
}
export function ringBoom(state, wisp, r) {
  const spec = ENEMIES.wisp;
  const { player } = state;
  emit(state, 'wispBoom', { x: wisp.x, y: wisp.y, r, id: wisp.id, ...(wisp.look ? { look: wisp.look } : null) });
  const reach = r + PLAYER.hurtRadius * 0.5;
  if (dist2(player.x, player.y, wisp.x, wisp.y) < reach * reach) hurtPlayer(state, 'wisp');
  for (const enemy of state.enemies) {
    if (enemy.dead || enemy === wisp || enemy.practice) continue;
    const er = r + enemy.radius * 0.5;
    const d2 = dist2(enemy.x, enemy.y, wisp.x, wisp.y);
    if (d2 >= er * er) continue;
    const d = Math.sqrt(d2) || 1;
    damageEnemy(state, enemy, spec.boomDamage, 'wisp', (enemy.x - wisp.x) / d, (enemy.y - wisp.y) / d, 10);
  }
}

// ── 멧돼지: 걷기 → 예고선(aim) → 곧은 돌진(charge) → 쉬기(rest) ──
export function updateBoar(state, boar, dt, taunt, slow = 1) {
  const spec = ENEMIES.boar;
  boar.t = (boar.t || 0) + dt;
  if (boar.phase === 'aim') {
    if (boar.t >= spec.telegraph) {
      boar.phase = 'charge';
      boar.t = 0;
      boar.lineHit = false;
      emit(state, 'boarCharge', { x: boar.x, y: boar.y, angle: boar.angle, id: boar.id });
    }
    return;
  }
  if (boar.phase === 'charge') {
    const step = spec.chargeSpeed * dt;
    const nx = boar.x + Math.cos(boar.angle) * step;
    const ny = boar.y + Math.sin(boar.angle) * step;
    // 맵 끝에 닿으면 돌진이 끝난다. 가장자리 밖(떼가 나온 자리)에서 시작한 돌진은 맵 안으로 들어올 때까지 바깥 여유(40)까지만 막는다
    const { width, height } = state.world;
    const r = boar.radius;
    const insideX = boar.x >= r && boar.x <= width - r;
    const insideY = boar.y >= r && boar.y <= height - r;
    boar.x = clamp(nx, insideX ? r : -40, insideX ? width - r : width + 40);
    boar.y = clamp(ny, insideY ? r : -40, insideY ? height - r : height + 40);
    const stopped = boar.x !== nx || boar.y !== ny;
    // 돌진이 줄을 가로지르면 닿은 주민부터 떨어진다(돌진마다 한 번)
    if (!boar.lineHit && state.line.length) {
      const reach = (boar.radius + LINE.villagerRadius + spec.hitSlack) ** 2;
      const index = state.line.findIndex(villager => dist2(villager.x, villager.y, boar.x, boar.y) < reach);
      if (index >= 0) {
        boar.lineHit = true;
        dropFrom(state, index, 'boar');
      }
    }
    if (stopped || boar.t >= spec.chargeTime) {
      boar.phase = 'rest';
      boar.t = 0;
    }
    return;
  }
  if (boar.phase === 'rest') {
    if (boar.t >= spec.rest) {
      boar.phase = 'walk';
      boar.t = 0;
      boar.cooldown = 0;
    }
    return;
  }
  boar.cooldown -= dt;
  const target = taunt || state.player;
  const dx = target.x - boar.x;
  const dy = target.y - boar.y;
  const d = Math.hypot(dx, dy) || 1;
  boar.facing = dx > 0 ? 1 : -1;
  if (boar.cooldown <= 0 && d <= spec.aimRange && state.phase === 'playing') {
    // 방향은 예고를 시작할 때 고정한다(예고선을 보고 옆으로 비키면 피한다). 피오가 달리는 쪽을 lead만큼 앞질러 노린다
    // (곧게 달리기만 하면 맞고, 예고선을 보고 옆으로 꺾으면 피한다)
    const ahead = taunt ? 0 : (spec.telegraph + d / spec.chargeSpeed) * (spec.lead || 0);
    boar.phase = 'aim';
    boar.t = 0;
    boar.angle = Math.atan2(dy + state.player.vy * ahead, dx + state.player.vx * ahead);
    emit(state, 'boarAim', { x: boar.x, y: boar.y, angle: boar.angle, id: boar.id, dur: spec.telegraph, length: spec.chargeSpeed * spec.chargeTime });
    return;
  }
  const step = Math.min(boar.speed * slow * dt, Math.max(0, d - (taunt ? boar.radius : 0)));
  boar.x += (dx / d) * step;
  boar.y += (dy / d) * step;
  // 가장자리 밖에서 나온 떼는 맵 안으로 걸어 들어온다(밖으로 더 나가지는 않게)
  boar.x = clamp(boar.x, -40, state.world.width + 40);
  boar.y = clamp(boar.y, -40, state.world.height + 40);
}
