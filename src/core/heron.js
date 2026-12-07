// 나루 보스 안개 해오라기: 피오를 향해 내리꽂는다(날개 그림자 선과 끝점 원으로 1.2초 예고).
// 끝점이 물이면 깃털이 젖어 3초 기절(받는 피해 ×3) — "물을 등지고 서라"가 장소를 쓰는 공략이다.
// 몰라도 빛탄과 등대 폭발(금빛이면 경직 3초·40n)로 이길 수 있다. 쓰러지면 날개를 접고 물러나고, 누리가 줄 맨 앞에 선다.
import { HERON, BOSS, NURI_LINES } from './config.js';
import { itemChar } from './items.js';
import { clamp, distToSegment } from './math.js';
import { emit, newId, showTip, showRuleTip } from './run.js';
import { dropFrom, say } from './line.js';
import { hurtPlayer } from './player.js';
import { addHazard, spawnEnemy } from './enemies.js';
import { blocked, sideOf } from './terrain.js';
import { defeatBoss } from './boss.js';
import { deepScale } from './difficulty.js';

export function spawnHeron(state) {
  const T = state.night.timeline;
  const lighthouse = state.lighthouse;
  // 나루 첫 방문은 보스 체력 1.0배. 다시 오면 밤 설정 laterBossHp(나루 1.0, QA 권고), 없으면 이후 밤 배율(1.15). v0.20 깊은 밤 ×1.3
  const scale = (state.options.firstVisit ? 1 : (state.night.laterBossHp ?? T.laterNightBossHp)) * (state.difficulty === 'deep' ? deepScale(state, 'bossHp') : 1);
  state.boss = {
    id: newId(state),
    type: 'heron',
    kind: 'boss',
    home: { x: lighthouse.x, y: lighthouse.y },
    x: HERON.nest.x,
    y: HERON.nest.y,
    radius: HERON.radius,
    hp: HERON.hp * scale,
    maxHp: HERON.hp * scale,
    state: 'enter',
    timer: HERON.enterTime,
    plungeTimer: 3.5,
    breathTimer: 6,
    plungesLeft: 0,
    phase2: false,
    flash: 0,
    stagger: 0,
    damageTaken: 0,
    facing: -1,
    dirX: 0,
    dirY: 1,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    wet: false,
    soaked: false,
    telegraphMax: 0,
    orbit: state.rng.range(0, Math.PI * 2),
    hitPlayer: false,
    hitLine: false,
  };
  state.stones = [];
  state.director.cagedTimer = 12;
  state.stats.bossAt = state.t;
  emit(state, 'bossArrive', { x: state.boss.x, y: state.boss.y, boss: 'heron' });
  say(state, 'nuri', NURI_LINES.call[itemChar(state)] || NURI_LINES.call.pio, 2.2);
  // 첫 내리꽂기 전에 공략을 한 줄로(검토 게이트 P0). 너울이 줄에 있으면 너울이 말한다.
  const neoul = state.line.some(villager => villager.named === 'neoul');
  showRuleTip(state, 'heronWater', neoul ? '물을 등지고 서! 놈이 물에 처박힐 게다.' : '물을 등지고 서!', 3.6, neoul ? 'neoul' : null, neoul ? null : 'danger');
}

// 무대(등대 둘레) 안에 머물게 한다.
function heronKeepNear(boss) {
  const dx = boss.x - boss.home.x;
  const dy = boss.y - boss.home.y;
  const d = Math.hypot(dx, dy);
  if (d > HERON.arena) {
    boss.x = boss.home.x + (dx / d) * HERON.arena;
    boss.y = boss.home.y + (dy / d) * HERON.arena;
  }
}

function heronBeginPlunge(state, boss, quick = false) {
  const { player, world } = state;
  const dx = player.x - boss.x;
  const dy = player.y - boss.y;
  const distance = Math.hypot(dx, dy) || 1;
  boss.dirX = dx / distance;
  boss.dirY = dy / distance;
  // 피오가 서 있던 곳을 지나 조금 더(140) 꽂힌다. 끝점이 물이면 젖는다.
  const length = Math.min(HERON.maxLength, distance + HERON.overshoot);
  boss.x1 = boss.x;
  boss.y1 = boss.y;
  boss.x2 = clamp(boss.x + boss.dirX * length, 20, world.width - 20);
  boss.y2 = clamp(boss.y + boss.dirY * length, 20, world.height - 20);
  // 맵 끝에서 잘렸으면 방향을 끝점 쪽으로 다시 맞춘다(그대로 두면 끝점에 영영 닿지 못한다).
  const len = Math.hypot(boss.x2 - boss.x, boss.y2 - boss.y) || 1;
  boss.dirX = (boss.x2 - boss.x) / len;
  boss.dirY = (boss.y2 - boss.y) / len;
  boss.wet = Boolean(state.terrain) && blocked(state, boss.x2, boss.y2);
  boss.state = 'telegraph';
  boss.timer = quick ? HERON.telegraphQuick : boss.phase2 ? HERON.telegraphPhase2 : HERON.telegraph;
  boss.telegraphMax = boss.timer;
  boss.facing = boss.dirX > 0 ? 1 : -1;
  if (!state.stats.bossFirstCharge) {
    state.stats.bossFirstCharge = true;
    showTip(state, '물가에서 비켜!', 3, undefined, null, 'danger');
  }
  emit(state, 'heronTelegraph', { x1: boss.x1, y1: boss.y1, x2: boss.x2, y2: boss.y2, wet: boss.wet, dur: boss.timer, width: HERON.width });
  emit(state, 'telegraph', { kind: 'plunge', x: boss.x, y: boss.y, dirX: boss.dirX, dirY: boss.dirY, width: HERON.width, length, dur: boss.timer });
}

function heronMistBreath(state, boss) {
  const { player } = state;
  for (let i = 0; i < HERON.breathCount; i++) {
    const angle = state.rng.range(0, Math.PI * 2);
    const r = i === 0 ? state.rng.range(0, 30) : state.rng.range(70, 190);
    addHazard(state, 'mist', player.x + Math.cos(angle) * r, player.y + Math.sin(angle) * r, HERON.breathRadius, HERON.breathTelegraph);
  }
  emit(state, 'mistBreath', { x: boss.x, y: boss.y, count: HERON.breathCount });
}

function heronPhase2(state, boss) {
  boss.phase2 = true;
  // 소환은 피오가 있는 기슭에서(해오라기가 강 건너에 있어도 적이 건너편에 생기지 않게, F8)
  const side = state.terrain ? sideOf(state, state.player.y) : null;
  const cx = boss.x;
  const cy = side && sideOf(state, boss.y) !== side ? state.player.y + (state.player.y < state.lighthouse.y ? -60 : 60) : boss.y;
  for (let i = 0; i < BOSS.summonBiters; i++) spawnEnemy(state, 'biter', cx + (i ? 50 : -50), cy + 20);
  for (let i = 0; i < BOSS.summonMoths; i++) {
    const angle = (i / BOSS.summonMoths) * Math.PI * 2;
    spawnEnemy(state, 'moth', cx + Math.cos(angle) * 90, cy + Math.sin(angle) * 70);
  }
  emit(state, 'bossPhase2', { x: boss.x, y: boss.y, boss: 'heron' });
}

function heronPlungeHits(state, boss, fromX, fromY) {
  const { player } = state;
  const reach = boss.radius * 0.7 + 10;
  if (!boss.hitPlayer && distToSegment(player.x, player.y, fromX, fromY, boss.x, boss.y) < reach) {
    boss.hitPlayer = true;
    hurtPlayer(state, 'plunge');
  }
  if (!boss.hitLine) {
    const index = state.line.findIndex(villager => distToSegment(villager.x, villager.y, fromX, fromY, boss.x, boss.y) < reach);
    if (index >= 0) {
      boss.hitLine = true;
      dropFrom(state, index, 'plunge');
    }
  }
}

export function updateHeron(state, dt) {
  const boss = state.boss;
  if (!boss || boss.state === 'dead') return;
  boss.flash = Math.max(0, boss.flash - dt);
  if (boss.hp <= 0) {
    boss.soaked = false;
    defeatBoss(state, boss);
    return;
  }
  if (!boss.phase2 && boss.hp <= boss.maxHp * BOSS.phase2At) heronPhase2(state, boss);

  if (boss.state === 'enter') {
    // 둥지에서 무대 위쪽으로 날아온다.
    const tx = boss.home.x;
    const ty = boss.home.y - 220;
    const dx = tx - boss.x;
    const dy = ty - boss.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, 150 * dt);
    boss.x += (dx / d) * step;
    boss.y += (dy / d) * step;
    boss.facing = dx > 0 ? 1 : -1;
    boss.timer -= dt;
    if (boss.timer <= 0 && d < 30) {
      boss.state = 'hover';
      emit(state, 'bossRoar', { x: boss.x, y: boss.y, boss: 'heron' });
    }
    return;
  }
  // 등대 폭발에 맞으면 잠시 휘청인다(예고·내리꽂기 취소).
  if (boss.stagger > 0) {
    boss.stagger -= dt;
    if (boss.state === 'telegraph' || boss.state === 'plunge') {
      boss.state = 'hover';
      boss.plungeTimer = Math.max(boss.plungeTimer, 1.5);
    }
    return;
  }
  boss.breathTimer -= dt;
  if (boss.breathTimer <= 0 && boss.state === 'hover') {
    boss.breathTimer = HERON.breathInterval;
    heronMistBreath(state, boss);
  }
  if (boss.state === 'hover') {
    // 피오에게서 약 120(HERON.hoverDistance) 거리를 두고 천천히 맴돈다.
    boss.orbit += 0.35 * dt;
    const { player } = state;
    const tx = player.x + Math.cos(boss.orbit) * HERON.hoverDistance;
    const ty = player.y + Math.sin(boss.orbit) * HERON.hoverDistance * 0.8;
    const dx = tx - boss.x;
    const dy = ty - boss.y;
    const d = Math.hypot(dx, dy) || 1;
    const step = Math.min(d, HERON.speed * dt);
    boss.x += (dx / d) * step;
    boss.y += (dy / d) * step;
    boss.facing = player.x > boss.x ? 1 : -1;
    heronKeepNear(boss);
    boss.plungeTimer -= dt;
    if (boss.plungeTimer <= 0) {
      boss.plungesLeft = boss.phase2 ? 2 : 1;
      heronBeginPlunge(state, boss);
    }
  } else if (boss.state === 'telegraph') {
    boss.timer -= dt;
    if (boss.timer <= 0) {
      boss.state = 'plunge';
      boss.timer = HERON.maxLength / HERON.plungeSpeed + 0.5; // 안전장치: 끝점에 못 닿아도 이 시간 뒤 끝낸다
      boss.hitPlayer = false;
      boss.hitLine = false;
      emit(state, 'heronPlunge', { x: boss.x, y: boss.y });
    }
  } else if (boss.state === 'plunge') {
    const fromX = boss.x;
    const fromY = boss.y;
    const remain = Math.hypot(boss.x2 - boss.x, boss.y2 - boss.y);
    const step = Math.min(remain, HERON.plungeSpeed * dt);
    boss.x += boss.dirX * step;
    boss.y += boss.dirY * step;
    heronPlungeHits(state, boss, fromX, fromY);
    boss.timer -= dt;
    if (remain - step <= 0.5 || boss.timer <= 0) {
      boss.x = boss.x2;
      boss.y = boss.y2;
      if (boss.wet) {
        // 물에 꽂혔다: 깃털이 젖어 기절(장수풍뎅이의 석등과 같은 보상)
        boss.state = 'stun';
        boss.soaked = true;
        boss.timer = HERON.soakTime;
        boss.plungesLeft = 0;
        state.stats.stunned += 1;
        emit(state, 'heronSoaked', { x: boss.x, y: boss.y });
        if ([...state.line, ...state.lost].some(villager => villager.named === 'neoul')) say(state, 'neoul', '옳지, 젖었다!', 1.8);
      } else {
        boss.state = 'recover';
        boss.timer = HERON.riseTime;
      }
    }
  } else if (boss.state === 'recover' || boss.state === 'stun') {
    boss.timer -= dt;
    if (boss.timer <= 0) {
      boss.soaked = false;
      emit(state, 'heronRise', { x: boss.x, y: boss.y });
      boss.plungesLeft -= 1;
      if (boss.plungesLeft > 0) {
        heronBeginPlunge(state, boss, true);
      } else {
        boss.state = 'hover';
        boss.plungeTimer = HERON.plungeInterval;
      }
    }
  }
}
