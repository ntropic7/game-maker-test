// v0.32 단계마다 새로 나오는 몹의 움직임(오너 테스트 #11 "1단계 2단계 차이를 못느끼겠어. 똑같은데?" · "뭔가의 패널티 그리고 컨셉등 단계마다 적용되어야").
//   2단계 메뚜기(hopper): 떼가 한 박자로 웅크렸다가 내 쪽으로 뛴다. 내려앉을 자리에 그림자가 먼저 생기고, 떠 있는 동안은 닿아도 아프지 않다. 돌풍이 불면 바람 쪽으로 더 멀리 뛴다
//   3단계 별벌레(starbug): 떨어진 별을 먹은 벌레. 멀찍이 떨어져 내 자리로 별을 떨어뜨린다(stepRules가 별을 만든다)
//   4단계 박쥐(bat): 떼가 예고한 길을 따라 화면을 가로지른다. 한 번 지나가면 돌아서서 한 번 더 온다
//   거미 알(spiderEgg): 3단계부터 왕거미가 낳는다. 그대로 두면 새끼 거미가 나온다
// 상태(그림이 읽는다): enemy.phase 문자열 + enemy.t(그 상태에서 지난 초)
//   hopper { phase 'sit'|'crouch'|'air', tx, ty(내려앉을 자리), fx, fy(뛴 자리) } · bat { phase 'wait'|'fly', angle } · starbug { phase 'walk'|'call' } · spiderEgg { phase 'egg', t, hatch }
// 언제 몇 마리가 나오는지는 stepRules.js(여기서 읽는 enemies.js가 이 파일을 읽으므로, 이 파일은 enemies.js를 import하지 않는다: 순환 금지).
import { ENEMIES } from './config.js';
import { clamp } from './math.js';
import { emit } from './run.js';

export const STEP_MOB_PHASE = Object.freeze({ hopper: 'sit', starbug: 'walk', bat: 'wait', spiderEgg: 'egg' });

const smInside = (state, x, y) => [clamp(x, 20, state.world.width - 20), clamp(y, 30, state.world.height - 20)];

// ── 메뚜기: 앉기 → 웅크리기(내려앉을 자리가 정해진다) → 뛰기. 떼는 같은 때 태어나 같은 박자로 뛴다
export function updateHopper(state, bug, dt, taunt, slow = 1) {
  const spec = ENEMIES.hopper;
  const pace = bug.speed / spec.speed;
  bug.t += dt * (bug.phase === 'air' ? 1 : slow * pace);
  if (bug.phase === 'sit') {
    const target = taunt || state.player;
    bug.facing = target.x > bug.x ? 1 : -1;
    if (bug.t < spec.sit + (bug.lag || 0) || state.phase !== 'playing') return;
    const ahead = taunt ? 0 : (spec.crouch + spec.air) * spec.lead;
    let dx = target.x + (taunt ? 0 : state.player.vx * ahead) + (bug.ox || 0) - bug.x;
    let dy = target.y + (taunt ? 0 : state.player.vy * ahead) + (bug.oy || 0) - bug.y;
    const d = Math.hypot(dx, dy) || 1;
    const reach = Math.min(d, spec.hop * slow);
    dx *= reach / d;
    dy *= reach / d;
    const wind = state.stepRun && state.stepRun.wind;
    if (wind && wind.on) {
      dx += wind.dx * spec.wind * wind.k;
      dy += wind.dy * spec.wind * wind.k;
    }
    [bug.tx, bug.ty] = smInside(state, bug.x + dx, bug.y + dy);
    bug.phase = 'crouch';
    bug.t = 0;
    bug.lag = 0;
    return;
  }
  if (bug.phase === 'crouch') {
    if (bug.t < spec.crouch) return;
    bug.phase = 'air';
    bug.t = 0;
    bug.fx = bug.x;
    bug.fy = bug.y;
    if (bug.lead) emit(state, 'hopperJump', { x: bug.x, y: bug.y, id: bug.id });
    return;
  }
  const k = Math.min(1, bug.t / spec.air);
  bug.x = bug.fx + (bug.tx - bug.fx) * k;
  bug.y = bug.fy + (bug.ty - bug.fy) * k;
  bug.facing = bug.tx > bug.fx ? 1 : -1;
  if (k < 1) return;
  bug.phase = 'sit';
  bug.t = 0;
}

// ── 박쥐: 화면 밖에서 기다림(그동안 길이 보인다) → 곧게 날아간다(위아래로 출렁인다) → 돌아서서 한 번 더
export function updateBat(state, bat, dt, taunt, slow = 1) {
  const spec = ENEMIES.bat;
  bat.t += dt;
  if (bat.phase === 'wait') {
    if (bat.t < bat.wait) return;
    bat.phase = 'fly';
    bat.t = 0;
    if (bat.lead) emit(state, 'batFly', { x: bat.x, y: bat.y, angle: bat.angle, id: bat.id });
    return;
  }
  const step = bat.speed * Math.max(0.6, slow) * dt;
  bat.gone = (bat.gone || 0) + step;
  const wave = Math.cos(bat.t * 7 + bat.wobble) * spec.wave * 7 * dt;
  bat.x += Math.cos(bat.angle) * step - Math.sin(bat.angle) * wave;
  bat.y += Math.sin(bat.angle) * step + Math.cos(bat.angle) * wave;
  bat.facing = Math.cos(bat.angle) >= 0 ? 1 : -1;
  if (bat.gone < spec.run) return;
  bat.gone = 0;
  bat.t = 0;
  bat.pass = (bat.pass || 1) + 1;
  bat.phase = 'wait';
  bat.wait = Infinity; // 돌아올 길은 떼가 함께 정한다(stepRules.turnBats)
}

// ── 별벌레: 거리를 지키며 돌다가, 멈춰 서서(call) 내 자리로 별을 떨어뜨린다. 별을 만드는 일은 stepRules가 맡는다(starCalls)
export function updateStarbug(state, bug, dt, taunt, slow = 1) {
  const spec = ENEMIES.starbug;
  bug.t += dt;
  if (bug.phase === 'call') {
    if (bug.t < spec.cast) return;
    bug.phase = 'walk';
    bug.t = 0;
    bug.cooldown = spec.cooldown;
    const { player } = state;
    const ahead = spec.starWarn * spec.lead;
    const [x, y] = smInside(state, player.x + player.vx * ahead, player.y + player.vy * ahead);
    (state.starCalls ||= []).push({ x, y });
    return;
  }
  bug.cooldown -= dt;
  const target = taunt || state.player;
  const dx = target.x - bug.x;
  const dy = target.y - bug.y;
  const d = Math.hypot(dx, dy) || 1;
  bug.facing = dx > 0 ? 1 : -1;
  if (!taunt && bug.cooldown <= 0 && d <= spec.castRange && state.phase === 'playing') {
    bug.phase = 'call';
    bug.t = 0;
    emit(state, 'starbugCall', { x: bug.x, y: bug.y, id: bug.id });
    return;
  }
  const along = d > spec.keepMax ? 1 : d < spec.keepMin ? -0.85 : 0;
  const around = along === 1 ? 0 : 0.5 * (bug.id % 2 ? 1 : -1);
  const mx = (dx / d) * along - (dy / d) * around;
  const my = (dy / d) * along + (dx / d) * around;
  const len = Math.max(1, Math.hypot(mx, my));
  const step = bug.speed * slow * dt;
  [bug.x, bug.y] = smInside(state, bug.x + (mx / len) * step, bug.y + (my / len) * step);
}

// ── 거미 알: 움직이지 않는다. 시간이 다 되면 새끼 거미가 나온다(부화는 queenSpider가 맡는다)
export function updateSpiderEgg(state, egg, dt) {
  egg.t += dt;
  if (egg.t >= egg.hatch) egg.ready = true;
}
