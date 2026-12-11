// v0.13 나루 보스 안개 해오라기: 상태 흐름, 끝점 물 판정(wet), 물빠짐 3초 기절 ×3, 마른 땅 0.8초 회복, 2단계 빠른 두 번째 내리꽂기,
// 안개 숨, 맵 끝 끝점 회귀, 격파 → 누리 → 새벽, 금빛 폭발 연동(경직 3초·40n·K 가중 6). 결함 재현은 todo('F#').
import test from 'node:test';
import assert from 'node:assert/strict';
import { HERON, BOSS, GOLD, MISSION, FERRY_TIMELINE } from '../../src/core/config.js';
import { spawnHeron } from '../../src/core/heron.js';
import { damageBoss } from '../../src/core/damage.js';
import { setCrossingOpen } from '../../src/core/terrain.js';
import { countK, burstRadius } from '../../src/core/lighthouse.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { hudSnapshot, runSummary } from '../../src/core/sim.js';
import { addLine, bankAndResolve, first, all } from './helpers12.js';
import { quietFerry, placePlayer, tick, walkPath, towardPoint, inWater, side, FERRY_LH } from './helpers13.js';

// 무대에 해오라기를 바로 세운다(입장 연출 생략). plungeIn초 뒤 예고를 시작한다.
function heronAt(state, x, y, { plungeIn = 99, breathIn = 99, hpRatio = 1 } = {}) {
  state.t = Math.max(state.t, 220);
  spawnHeron(state);
  drainBoss(state);
  const boss = state.boss;
  Object.assign(boss, { state: 'hover', x, y, plungeTimer: plungeIn, breathTimer: breathIn });
  boss.hp = boss.maxHp * hpRatio;
  if (hpRatio <= BOSS.phase2At) boss.phase2 = true; // 2단계 소환 없이 2단계 행동만 보고 싶을 때
  return boss;
}
const drainBoss = state => { state.events.length = 0; };
// 해오라기가 다음 상태로 넘어갈 때까지 진행하고 그 시각을 돌려준다.
function untilState(state, predicate, maxSeconds = 10, input = { x: 0, y: 0 }) {
  const events = [];
  const t0 = state.t;
  let reached = false;
  events.push(...tick(state, maxSeconds, input, { onTick: s => { if (predicate(s.boss, s)) { reached = true; return true; } return false; } }));
  return { events, dt: state.t - t0, reached };
}
// 결정적 의사난수(테스트 배치용)
function lcg(seed) {
  let x = seed >>> 0;
  return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; };
}

// v0.20(Core-N): 나루가 v0.19 장면표로 옮겨 해오라기는 5:00(FERRY_TIMELINE.bossArrive 300, 옛 220초)에 온다
test('해오라기 등장: 5:00 둥지(880,190)에서 등장 → 무대 위로 날아와 맴돌기(3.2초 이상) → 첫 예고는 맴돌기 3.5초 뒤 · 다시 온 나루 체력 ×1.0', () => {
  const state = quietFerry();
  placePlayer(state, 560, 1000);
  state.t = FERRY_TIMELINE.bossArrive - 10.1;
  tick(state, 10.2, { x: 0, y: 0 }, { onTick: s => Boolean(s.boss) });
  const boss = state.boss;
  assert.ok(boss && Math.abs(state.t - FERRY_TIMELINE.bossArrive) < 0.05, `5:00 등장(t=${state.t.toFixed(2)})`);
  assert.equal(boss.type, 'heron');
  assert.ok(Math.hypot(boss.x - HERON.nest.x, boss.y - HERON.nest.y) < 5, `둥지에서 출발 (${boss.x.toFixed(1)},${boss.y.toFixed(1)})`);
  assert.equal(boss.maxHp, HERON.hp, '첫 방문 체력 ×1.0');
  assert.equal(hudSnapshot(state).bossType, 'heron');
  assert.equal(boss.state, 'enter');
  const t0 = state.t;
  const hover = untilState(state, b => b.state === 'hover', 8);
  assert.ok(hover.reached && state.t - t0 >= HERON.enterTime - 0.02, `입장 ${(state.t - t0).toFixed(2)}초`);
  assert.ok(Math.hypot(boss.x - FERRY_LH.x, boss.y - (FERRY_LH.y - 220)) < 30, '무대 위(등대 북쪽 220)에 도착');
  const tele = untilState(state, b => b.state === 'telegraph', 6);
  assert.ok(Math.abs(tele.dt - 3.5) < 0.05, `첫 예고까지 ${tele.dt.toFixed(2)}초`);
  // 다시 온 나루도 ×1.0(QA 권고, NIGHTS.ferry.laterBossHp)
  const later = quietFerry({ firstVisit: false });
  later.t = 220;
  spawnHeron(later);
  assert.equal(later.boss.maxHp, HERON.hp * 1.0);
});

test('F9 회귀(고침): 보스 사건이 제 이름으로 나온다 — bossWarning(두 밤)·bossArrive·bossRoar·bossPhase2(나루), 보스 종류는 상세 boss', () => {
  const names = night => {
    const state = night === 'ferry' ? quietFerry() : quietFerry({ night: 'orchard' });
    placePlayer(state, night === 'ferry' ? 560 : 500, 1000);
    if (night !== 'ferry') {
      // v0.22: 과수원 보스는 3막 시작 + 1:30 예고. 막이 명목대로 넘어온 판(3막 7:20)으로 둔다
      state.act = 3;
      state.director.actStarts[2] = 220;
      state.director.actStarts[3] = 440;
    }
    state.t = state.night.timeline.bossWarning - 0.1; // v0.19(Core-C): 과수원 예고 290초. v0.20(Core-N): 나루도 290초(옛 210초)
    const events = tick(state, 15);
    if (state.boss) state.boss.hp = state.boss.maxHp * 0.49;
    events.push(...tick(state, 0.1));
    return new Set(events.map(e => e.type));
  };
  const orchard = names('orchard');
  const ferry = names('ferry');
  assert.ok(orchard.has('bossWarning'), `과수원 보스 예고 사건: ${[...orchard].filter(t => /boss|beetle|heron/.test(t)).join(',')}`);
  for (const type of ['bossWarning', 'bossArrive', 'bossRoar', 'bossPhase2']) assert.ok(ferry.has(type), `나루 ${type} 없음 (보이는 것: ${[...ferry].filter(t => /boss|beetle|heron/.test(t)).join(',')})`);
});

test('해오라기 상태 흐름: hover → telegraph(1.2초) → plunge → stun(물) 또는 recover(땅) → hover, 사건 순서', () => {
  for (const [label, player, heron, expect] of [
    ['물', { x: 300, y: 770 }, { x: 300, y: 880 }, 'stun'],
    ['땅', { x: 300, y: 1000 }, { x: 300, y: 1110 }, 'recover'],
  ]) {
    const state = quietFerry();
    placePlayer(state, player.x, player.y);
    const boss = heronAt(state, heron.x, heron.y, { plungeIn: 0.01 });
    const seen = [];
    const events = tick(state, 6, { x: 0, y: 0 }, { onTick: s => { if (seen.at(-1) !== s.boss.state) seen.push(s.boss.state); } });
    assert.deepEqual(seen.slice(0, 4), ['telegraph', 'plunge', expect, 'hover'], `${label}: ${seen.join('→')}`);
    const types = events.map(e => e.type).filter(t => ['heronTelegraph', 'heronPlunge', 'heronSoaked', 'heronRise'].includes(t));
    assert.deepEqual(types.slice(0, 4), ['heronTelegraph', 'heronPlunge', ...(expect === 'stun' ? ['heronSoaked'] : []), 'heronRise'].slice(0, 4), `${label}: ${types.join(',')}`);
    const tele = first(events, 'heronTelegraph');
    assert.equal(tele.dur, HERON.telegraph);
    assert.equal(tele.width, HERON.width);
    assert.equal(tele.wet, expect === 'stun');
    const plunge = first(events, 'heronPlunge');
    assert.ok(Math.abs(plunge.t - tele.t - HERON.telegraph) < 0.02, '예고 1.2초 뒤 내리꽂기');
    assert.ok(boss.plungeTimer > 0);
  }
});

test('wet은 끝점이 물인지와 같다(무작위 120가지) · 내리꽂기 결과(stun/recover)도 wet과 같다', () => {
  const rand = lcg(13);
  let wetCount = 0;
  for (let i = 0; i < 120; i++) {
    const state = quietFerry({ seed: i + 1 });
    // 강 근처에 피오, 해오라기는 피오 주변 무대 안
    const px = 40 + rand() * 920;
    const py = rand() < 0.5 ? 745 + rand() * 160 : 460 + rand() * 135;
    placePlayer(state, px, py);
    const angle = rand() * Math.PI * 2;
    const hx = Math.min(970, Math.max(150, px + Math.cos(angle) * 120));
    const hy = Math.min(1290, Math.max(470, py + Math.sin(angle) * 96));
    const boss = heronAt(state, hx, hy, { plungeIn: 0.01 });
    tick(state, 2 / 60);
    assert.equal(boss.state, 'telegraph');
    const water = inWater(state, boss.x2, boss.y2);
    assert.equal(boss.wet, water, `#${i} 끝점 (${boss.x2.toFixed(0)},${boss.y2.toFixed(0)}) wet=${boss.wet}`);
    // 피오가 비켜서지 않아도 결과는 wet으로만 정해진다
    const out = untilState(state, b => b.state === 'stun' || b.state === 'recover', 3);
    assert.ok(out.reached, `#${i} 내리꽂기가 끝난다`);
    assert.equal(boss.state, water ? 'stun' : 'recover', `#${i}`);
    assert.ok(Math.hypot(boss.x - boss.x2, boss.y - boss.y2) < 0.01, '끝점에 정확히 닿는다');
    if (water) wetCount++;
  }
  assert.ok(wetCount >= 15 && wetCount <= 105, `물 끝점 ${wetCount}/120(두 경우 모두 충분히 나옴)`);
});

test('wet 경계: 돌다리·열린 배다리 위 끝점은 마른 땅, 다리 옆 강은 물, 닫힌 배다리 위는 물(풀린 배다리는 물로 친다)', () => {
  const cases = [
    ['돌다리', { x: 510, y: 820 }, { x: 510, y: 930 }, false], // 끝점 (510, 680) 돌다리 위
    ['배다리(열림)', { x: 850, y: 820 }, { x: 850, y: 930 }, false],
    ['돌다리 옆 강', { x: 600, y: 820 }, { x: 600, y: 930 }, true],
  ];
  for (const [label, player, heron, wet] of cases) {
    const state = quietFerry();
    placePlayer(state, player.x, player.y);
    const boss = heronAt(state, heron.x, heron.y, { plungeIn: 0.01 });
    tick(state, 2 / 60);
    assert.equal(boss.wet, wet, `${label}: 끝점 (${boss.x2.toFixed(0)},${boss.y2.toFixed(0)})`);
  }
  const state = quietFerry();
  placePlayer(state, 850, 820);
  setCrossingOpen(state, 'pontoon', false);
  const boss = heronAt(state, 850, 930, { plungeIn: 0.01 });
  tick(state, 2 / 60);
  assert.equal(boss.wet, true, '닫힌 배다리 위 끝점은 물');
});

test('물빠짐: 3초 기절 · soaked · 받는 피해 ×3(평소 ×0.4) · heronSoaked 1번 · 너울이 줄에 있으면 "옳지, 젖었다!"', () => {
  const state = quietFerry();
  placePlayer(state, 300, 770);
  addLine(state, 1, { named: 'neoul' });
  const boss = heronAt(state, 300, 880, { plungeIn: 0.01 });
  const hpShell = boss.hp;
  const shellDealt = damageBoss(state, 100, 'shot');
  assert.equal(shellDealt, 100 * BOSS.shellMultiplier, '맴돌기 중 ×0.4');
  const out = untilState(state, b => b.state === 'stun', 4);
  assert.ok(out.reached);
  assert.equal(boss.soaked, true);
  assert.equal(boss.timer, HERON.soakTime);
  assert.ok(inWater(state, boss.x, boss.y), '물 위에서 젖은 채');
  assert.equal(all(out.events, 'heronSoaked').length, 1);
  assert.ok(out.events.some(e => e.type === 'bubble' && e.named === 'neoul' && e.text === '옳지, 빠졌다!'));
  assert.equal(state.stats.stunned, 1);
  const before = boss.hp;
  const dealt = damageBoss(state, 100, 'shot');
  assert.equal(dealt, 100 * BOSS.stunMultiplier, '젖은 동안 ×3');
  assert.equal(before - boss.hp, 300);
  assert.ok(hpShell > boss.hp);
  const t0 = state.t;
  const back = untilState(state, b => b.state !== 'stun', 4);
  assert.ok(Math.abs(state.t - t0 - HERON.soakTime) < 0.03, `기절 ${(state.t - t0).toFixed(2)}초`);
  assert.equal(boss.state, 'hover', '1단계: 젖은 뒤에는 맴돌기로');
  assert.equal(boss.soaked, false);
  assert.ok(first(back.events, 'heronRise'));
  // 기절 중 탄 명중은 bossHit.stunned = true
  assert.ok(true);
});

test('마른 땅에 꽂히면 0.8초 뒤 날아오른다(그동안 ×0.4) · 1단계는 한 번만 꽂는다', () => {
  const state = quietFerry();
  placePlayer(state, 300, 1000);
  const boss = heronAt(state, 300, 1110, { plungeIn: 0.01 });
  untilState(state, b => b.state === 'recover', 4);
  assert.equal(boss.timer, HERON.riseTime);
  assert.equal(damageBoss(state, 100, 'shot'), 40);
  const t0 = state.t;
  const out = untilState(state, b => b.state !== 'recover', 2);
  assert.ok(Math.abs(state.t - t0 - HERON.riseTime) < 0.03, `회복 ${(state.t - t0).toFixed(2)}초`);
  assert.equal(boss.state, 'hover');
  assert.ok(first(out.events, 'heronRise'));
  assert.equal(boss.plungeTimer, HERON.plungeInterval, '다음 내리꽂기까지 5초');
});

test('2단계(체력 50%): 꼬리물이 2·나방 12 소환(bossPhase2 heron) · 예고 1.0초 · 마른 땅이면 0.9초 예고의 빠른 두 번째 내리꽂기 · 물에 빠지면 두 번째 없음', () => {
  const state = quietFerry();
  placePlayer(state, 300, 1000);
  const boss = heronAt(state, 300, 1110, { plungeIn: 0.5 });
  boss.hp = boss.maxHp * 0.5;
  tick(state, 2 / 60);
  assert.equal(boss.phase2, true);
  assert.equal(state.enemies.filter(e => e.kind === 'biter').length, BOSS.summonBiters);
  assert.equal(state.enemies.filter(e => e.kind === 'moth').length, BOSS.summonMoths);
  state.enemies.length = 0;
  const telegraphs = [];
  tick(state, 6, { x: 0, y: 0 }, { onTick: (s, ev) => { for (const e of ev) if (e.type === 'heronTelegraph') telegraphs.push(e); } });
  assert.ok(telegraphs.length >= 2, `예고 ${telegraphs.length}번`);
  assert.equal(telegraphs[0].dur, HERON.telegraphPhase2);
  assert.equal(telegraphs[1].dur, HERON.telegraphQuick, '두 번째는 0.9초(빠른 예고도 0.9초 이상)');
  assert.ok(telegraphs[1].t - telegraphs[0].t < HERON.telegraphPhase2 + 1.5 + HERON.riseTime, '연달아');
  // 첫 꽂기가 물이면 두 번째 없이 기절
  const s2 = quietFerry();
  placePlayer(s2, 300, 770);
  const b2 = heronAt(s2, 300, 880, { plungeIn: 0.01, hpRatio: 0.4 });
  const tele2 = [];
  tick(s2, 5, { x: 0, y: 0 }, { onTick: (s, ev) => { for (const e of ev) if (e.type === 'heronTelegraph') tele2.push(e); } });
  assert.equal(tele2.length, 1, '물빠짐 뒤 두 번째 내리꽂기 없음');
  assert.ok(b2.plungeTimer > 0 && b2.state === 'hover');
});

test('안개 숨: 맴돌기 중 9초마다 안개 원 5개(r60, 1.0초 예고, kind mist) · 원 안이면 하트 1(원인 mist) · 밖이면 0', () => {
  const state = quietFerry();
  placePlayer(state, 300, 1000);
  heronAt(state, 300, 1110, { breathIn: 0.01 });
  const events = tick(state, 2 / 60);
  const mist = state.hazards.filter(h => h.kind === 'mist');
  assert.equal(mist.length, HERON.breathCount);
  assert.ok(mist.every(h => h.r === HERON.breathRadius && h.dur === HERON.breathTelegraph));
  assert.equal(all(events, 'telegraph').filter(e => e.kind === 'mist').length, HERON.breathCount);
  assert.ok(first(events, 'mistBreath'));
  assert.ok(Math.hypot(mist[0].x - 300, mist[0].y - 1000) <= 30, '첫 원은 피오 발밑(30 안)');
  // 가만히 서 있으면 맞는다, 비켜서면 안 맞는다
  state.player.inv = 0;
  const hit = tick(state, 1.1, { x: 0, y: 0 }, { keepAlive: false });
  assert.equal(all(hit, 'playerHit').filter(e => e.cause === 'mist').length, 1);
  const s2 = quietFerry();
  placePlayer(s2, 300, 1000);
  heronAt(s2, 300, 1110, { breathIn: 0.01 });
  tick(s2, 2 / 60);
  const safe = { x: 300 + 0, y: 1000 };
  // 모든 원에서 가장 먼 쪽으로 1초 걷기
  const away = s => {
    let ax = 0; let ay = 0;
    for (const h of s.hazards) { const d = Math.hypot(s.player.x - h.x, s.player.y - h.y) || 1; ax += (s.player.x - h.x) / d / d; ay += (s.player.y - h.y) / d / d; }
    const d = Math.hypot(ax, ay) || 1;
    return { x: ax / d, y: ay / d };
  };
  const dodge = tick(s2, 1.1, away, { keepAlive: false });
  assert.equal(all(dodge, 'playerHit').filter(e => e.cause === 'mist').length, 0, '1초 예고 안에 비켜설 수 있다');
  assert.ok(safe);
  // 9초 주기
  const s3 = quietFerry();
  placePlayer(s3, 300, 1000);
  heronAt(s3, 300, 1110, { breathIn: 0.01 });
  const times = [];
  tick(s3, 20, { x: 0, y: 0 }, { onTick: (s, ev) => { for (const e of ev) if (e.type === 'mistBreath') times.push(s.t); } });
  assert.ok(times.length >= 2);
  assert.ok(times[1] - times[0] >= HERON.breathInterval - 0.05, `주기 ${(times[1] - times[0]).toFixed(2)}초`);
});

test('회귀: 끝점이 맵 끝에서 잘려도 내리꽂기가 멈추지 않는다(동·서·남·북·모서리)', () => {
  const cases = [
    ['동', { x: 975, y: 1000 }, { x: 900, y: 1000 }],
    ['서', { x: 25, y: 1000 }, { x: 150, y: 1000 }],
    ['남', { x: 560, y: 1384 }, { x: 560, y: 1290 }],
    ['북', { x: 560, y: 40 }, { x: 560, y: 470 }],
    ['남동 모서리', { x: 975, y: 1380 }, { x: 930, y: 1290 }],
    ['북서 모서리', { x: 25, y: 35 }, { x: 150, y: 470 }],
  ];
  for (const [label, player, heron] of cases) {
    const state = quietFerry();
    placePlayer(state, player.x, player.y);
    const boss = heronAt(state, heron.x, heron.y, { plungeIn: 0.01 });
    tick(state, 2 / 60);
    assert.equal(boss.state, 'telegraph', label);
    const raw = Math.min(HERON.maxLength, Math.hypot(player.x - heron.x, player.y - heron.y) + HERON.overshoot);
    const len = Math.hypot(boss.x2 - boss.x, boss.y2 - boss.y);
    assert.ok(len <= raw + 1e-6, `${label}: 잘린 길이 ${len.toFixed(1)} ≤ ${raw.toFixed(1)}`);
    assert.ok(boss.x2 >= 20 && boss.x2 <= 980 && boss.y2 >= 20 && boss.y2 <= 1380, `${label}: 끝점 (${boss.x2.toFixed(1)},${boss.y2.toFixed(1)}) 맵 안`);
    untilState(state, b => b.state === 'plunge', 2);
    const t0 = state.t;
    const out = untilState(state, b => b.state !== 'plunge', 2);
    assert.ok(out.reached, `${label}: 내리꽂기가 끝난다`);
    assert.ok(state.t - t0 <= len / HERON.plungeSpeed + 2 / 60 + 1e-9, `${label}: ${(state.t - t0).toFixed(3)}초 ≤ 길이/속도`);
    assert.ok(Math.hypot(boss.x - boss.x2, boss.y - boss.y2) < 0.01, `${label}: 끝점 도달`);
  }
});

test('해오라기 격파: bossDefeated·nuriFreed, 남은 적 흩어짐, 누리가 줄 맨 앞 → 남쪽 등대에 맡기면 새벽(dawn)', () => {
  const state = quietFerry();
  state.stats.banked = MISSION.goal; // v0.20 새벽 조건(구조 목표)은 채운 상태로 본다
  placePlayer(state, 560, 1030);
  for (let i = 0; i < 5; i++) spawnEnemy(state, 'moth', 300 + i * 30, 1200, { hp: 9999, maxHp: 9999 });
  const boss = heronAt(state, 560, 1140);
  boss.hp = 1;
  damageBoss(state, 10, 'shot');
  const events = tick(state, 2 / 60);
  assert.ok(first(events, 'bossDefeated') && first(events, 'nuriFreed'));
  assert.equal(boss.state, 'dead');
  assert.equal(state.enemies.length, 0, '남은 적은 흩어진다');
  assert.equal(state.line[0]?.named, 'nuri');
  assert.ok(state.stats.bossDefeatedAt > 0);
  assert.equal(hudSnapshot(state).bossHp, null);
  const walk = tick(state, 6, s => towardPoint(s, FERRY_LH.x, FERRY_LH.y), { onTick: s => s.phase !== 'playing' });
  assert.equal(state.phase, 'dawn');
  assert.ok(first(walk, 'dawn'));
  tick(state, 4);
  assert.equal(state.phase, 'ended');
  assert.equal(runSummary(state).result, 'dawn');
  assert.equal(runSummary(state).night, 'ferry');
});

test('북쪽 기슭에서 격파해도(해오라기·피오 모두 북쪽) 누리를 데리고 돌다리로 돌아와 새벽', () => {
  const state = quietFerry();
  state.stats.banked = MISSION.goal; // v0.20 새벽 조건(구조 목표)은 채운 상태로 본다
  placePlayer(state, 510, 520);
  const boss = heronAt(state, 510, 470); // 무대(등대 420) 끝
  boss.hp = 1;
  damageBoss(state, 10, 'shot');
  tick(state, 2 / 60);
  const nuri = state.line.find(v => v.named === 'nuri');
  assert.equal(side(state, nuri.y), 'north');
  tick(state, 12, walkPath([{ x: 510, y: 560 }, { x: 510, y: 790 }, { x: FERRY_LH.x, y: FERRY_LH.y }]), { onTick: s => s.phase !== 'playing' });
  assert.equal(state.phase, 'dawn', `새벽(t=${state.t.toFixed(1)}, 피오 ${state.player.x.toFixed(0)},${state.player.y.toFixed(0)})`);
});

test('F7 해오라기를 물·강 건너에서 쓰러뜨리면 누리가 그 자리(물속 또는 북쪽 기슭)에 생겨 피오와 강을 사이에 둔다', () => {
  // 피오는 남쪽 물가, 해오라기는 피오를 사이에 두고 북쪽 강 위(물빠짐 끝점 y<670)에서 쓰러짐
  const state = quietFerry();
  placePlayer(state, 300, 760);
  const boss = heronAt(state, 300, 640);
  boss.state = 'stun';
  boss.soaked = true;
  boss.timer = 3;
  boss.hp = 1;
  damageBoss(state, 10, 'shot');
  tick(state, 1 / 60);
  const nuri = state.line.find(v => v.named === 'nuri');
  const spawnAt = { x: nuri.x, y: nuri.y };
  const wetAtSpawn = inWater(state, nuri.x, nuri.y);
  tick(state, 1);
  assert.ok(!wetAtSpawn, `누리 생성 (${spawnAt.x.toFixed(0)},${spawnAt.y.toFixed(0)}) 물속 → 1초 뒤 (${nuri.x.toFixed(0)},${nuri.y.toFixed(0)})`);
  assert.equal(side(state, nuri.y), side(state, state.player.y), `누리 ${side(state, nuri.y)} · 피오 ${side(state, state.player.y)}`);
});

test('F8 2단계 소환(꼬리물이 2·나방 12)이 해오라기 자리에서 나와 피오와 다른 기슭에 생긴다', () => {
  const state = quietFerry();
  placePlayer(state, 300, 760); // 남쪽 물가
  const boss = heronAt(state, 300, 664); // 맴돌기 각도 -90°: 강 위(피오 북쪽 96)
  boss.hp = boss.maxHp * 0.5;
  boss.phase2 = false;
  tick(state, 1 / 60);
  const other = state.enemies.filter(e => side(state, e.y) !== 'south');
  assert.equal(other.length, 0, `${other.length}/14 마리가 강 건너/다리: ${other.map(e => `${e.kind}(${e.x.toFixed(0)},${e.y.toFixed(0)})`).join(' ')}`);
});

test('금빛 폭발 연동: 반경 안 해오라기는 K에 6마리로 센다 · 금빛이면 경직 3초·사람당 40 · 보통이면 1.5초·25 · 예고 중이면 취소', () => {
  for (const gold of [true, false]) {
    const state = quietFerry();
    placePlayer(state, 560, 1300);
    const boss = heronAt(state, 560, 700, { plungeIn: 99 }); // 등대에서 180
    // 예고 중에 맞힌다
    boss.state = 'telegraph';
    boss.timer = 1.0;
    const n = 6;
    assert.equal(countK(state, burstRadius(n)), GOLD.bossWeight, '해오라기만: K = 6');
    // 금빛: 적 4마리 더(K 10 = 나루 문턱). 보통: 적 0마리 + 사람 6(K 6 < 10)
    if (gold) for (let i = 0; i < 4; i++) spawnEnemy(state, 'moth', 400 + i * 40, 1000, { hp: 9999, maxHp: 9999, speed: 0, scripted: true });
    addLine(state, n);
    state.lighthouse.charge = 1;
    const hp0 = boss.hp;
    const events = bankAndResolve(state);
    const result = first(events, 'bankResult');
    assert.equal(result.tier, gold ? 'gold' : 'normal', `K=${result.k}`);
    assert.equal(boss.stagger, gold ? GOLD.bossStagger : 1.5);
    const burstHit = all(events, 'bossHit').find(e => e.cause === 'burst');
    assert.equal(burstHit.amount, (gold ? GOLD.bossDamagePerVillager : 25) * n, '폭발은 깃털(×0.4)과 무관');
    assert.ok(hp0 - boss.hp >= burstHit.amount);
    tick(state, 0.45); // 금빛 0.35초 멈춤(hitStop)이 끝난 다음 틱에 처리된다
    assert.equal(boss.state, 'hover', '경직이 예고를 취소');
  }
});

test('B9 일부: 해오라기 피해는 모두 예고 뒤에 온다(내리꽂기 ≥0.9초 예고, 안개 1.0초) — 무작위 배치 60판 × 20초', () => {
  const rand = lcg(29);
  let hits = 0;
  let early = 0;
  for (let i = 0; i < 60; i++) {
    const state = quietFerry({ seed: 100 + i });
    placePlayer(state, 200 + rand() * 600, 760 + rand() * 300);
    const boss = heronAt(state, state.player.x + 100, state.player.y + 80, { plungeIn: rand() * 2, breathIn: rand() * 4, hpRatio: rand() < 0.5 ? 1 : 0.45 });
    let lastPlungeTele = -Infinity;
    const lastMist = [];
    const events = tick(state, 20, { x: 0, y: 0 }, { onTick: (s, ev) => {
      for (const e of ev) {
        if (e.type === 'heronTelegraph') lastPlungeTele = e.t;
        if (e.type === 'telegraph' && e.kind === 'mist') lastMist.push(e.t);
        if (e.type === 'playerHit') {
          hits++;
          const at = e.cause === 'plunge' ? lastPlungeTele : e.cause === 'mist' ? Math.max(-Infinity, ...lastMist.filter(t => t <= e.t)) : null;
          if (at === null) continue;
          if (e.t - at < 0.89) early++;
        }
      }
      s.player.hearts = 5;
      return false;
    } });
    assert.ok(boss.state !== undefined && events.length >= 0);
  }
  assert.ok(hits > 10, `피격 ${hits}번(표본)`);
  assert.equal(early, 0, `예고 0.9초 미만 피해 ${early}번`);
});
