// v0.13 안개 나루 지형 규칙(PM 부록 확정안): 물에는 아무도 못 들어간다, 적은 나방까지 강을 못 건너고 돌다리로만 온다,
// 배다리는 사람만 건넌다(닫히면 사람도 못 건넌다), 배다리 앞 땅 적 0.8초 서성임, 덮치기는 물가에서 끝난다, 생성은 피오 기슭,
// 넉백은 물로 밀지 않는다. 결함 재현은 todo('F#')다(번호: docs/qa/afterlight-v013-balance.md 결함 목록).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy, spawnAround } from '../../src/core/enemies.js';
import { setCrossingOpen } from '../../src/core/terrain.js';
import { dropFrom } from '../../src/core/line.js';
import { hurtPlayer } from '../../src/core/player.js';
import { damageEnemy } from '../../src/core/damage.js';
import { hudSnapshot } from '../../src/core/sim.js';
import { makeVillager } from '../../src/core/run.js';
import { FERRY_TIMELINE } from '../../src/core/config.js';
import { addLine, addVillager, bankAndResolve, all } from './helpers12.js';
import { quietFerry, ferryNight, placePlayer, tick, walkPath, inWater, onRect, side, crossingTracker, PONTOON, RIVER, FERRY_LH } from './helpers13.js';

const TOUGH = { hp: 9999, maxHp: 9999 };
const peopleOf = state => [state.player, ...state.line, ...state.lost];

test('나루 지형 데이터: 강 y600~740 한 띠, 돌다리(땅 적 통과) x470~550, 배다리(사람만) x810~890, 등대 (560,880)', () => {
  const state = quietFerry();
  const T = state.terrain;
  assert.deepEqual([T.top, T.bottom], [600, 740]);
  assert.deepEqual([RIVER.x, RIVER.w], [-400, 1800]); // F1 수정: 맵 밖까지 강
  const stone = T.crossings.find(c => c.id === 'stone');
  const pontoon = T.crossings.find(c => c.id === 'pontoon');
  assert.deepEqual([stone.x, stone.w, stone.ground, stone.open], [470, 80, true, true]);
  assert.deepEqual([pontoon.x, pontoon.w, pontoon.ground, pontoon.open], [810, 80, false, true]);
  assert.equal(T.ground.id, 'stone', '땅 적 우회는 돌다리');
  assert.deepEqual([state.lighthouse.x, state.lighthouse.y], [560, 880]);
  assert.deepEqual([state.player.x, state.player.y], [560, 1060], '피오 시작');
  // 과수원에는 지형이 없다
  const orchard = ferryNight({ night: 'orchard' });
  assert.equal(orchard.terrain, null);
  assert.equal(hudSnapshot(orchard).crossings, null);
  assert.deepEqual(hudSnapshot(state).crossings, [{ id: 'stone', open: true }, { id: 'pontoon', open: true }]);
});

test('물: 피오는 강에 못 들어가고 기슭을 따라 미끄러진다 · 두 다리로는 건넌다 · 닫힌 배다리는 못 건넌다', () => {
  const state = quietFerry();
  placePlayer(state, 300, 800);
  let wet = 0;
  tick(state, 2, { x: 0, y: -1 }, { onTick: s => { if (inWater(s, s.player.x, s.player.y)) wet++; } });
  assert.equal(wet, 0);
  assert.ok(state.player.y > 740 && state.player.y < 760, `기슭에 멈춤 y=${state.player.y.toFixed(1)}`);
  const x0 = state.player.x;
  tick(state, 1, { x: 0.7, y: -0.7 }, { onTick: s => { if (inWater(s, s.player.x, s.player.y)) wet++; } });
  assert.equal(wet, 0);
  assert.ok(state.player.x > x0 + 50, '기슭을 따라 옆으로 미끄러진다');
  // 돌다리로 북쪽까지
  tick(state, 6, walkPath([{ x: 510, y: 790 }, { x: 510, y: 540 }]), { onTick: s => { if (inWater(s, s.player.x, s.player.y)) wet++; } });
  assert.equal(side(state, state.player.y), 'north', '돌다리로 건넜다');
  // 배다리로 남쪽까지
  tick(state, 8, walkPath([{ x: 850, y: 560 }, { x: 850, y: 800 }]), { onTick: s => { if (inWater(s, s.player.x, s.player.y)) wet++; } });
  assert.equal(side(state, state.player.y), 'south', '배다리로 건넜다');
  assert.ok(state.player.pontoonAt > 0, '배다리 위를 지난 시각이 남는다(뱃노래 판정용)');
  // 배다리가 닫히면 사람도 못 건넌다
  setCrossingOpen(state, 'pontoon', false);
  tick(state, 3, walkPath([{ x: 850, y: 560 }]), { onTick: s => { if (inWater(s, s.player.x, s.player.y)) wet++; } });
  assert.equal(side(state, state.player.y), 'south', '닫힌 배다리에서 막힘');
  assert.equal(wet, 0, '물속 프레임 0');
});

test('물: 줄 주민(합류 중 포함)은 피오가 지난 길로 배다리·돌다리를 건너고 물에 들어가지 않는다', () => {
  const state = quietFerry();
  placePlayer(state, 850, 900);
  const line = addLine(state, 10);
  line.forEach((v, i) => { v.joining = i % 2 === 0; v.x = 850; v.y = 900 + 18 * (i + 1); });
  let wet = 0;
  // 등대(560,880) 원 90 밖으로만 걷는다(들어가면 줄을 맡긴다).
  const path = walkPath([{ x: 850, y: 780 }, { x: 850, y: 480 }, { x: 510, y: 480 }, { x: 510, y: 775 }, { x: 300, y: 800 }]);
  tick(state, 16, path, { onTick: s => { for (const v of s.line) if (inWater(s, v.x, v.y)) wet++; } });
  assert.equal(wet, 0, '줄 주민 물속 프레임 0');
  assert.equal(state.line.length, 10);
  tick(state, 2);
  assert.ok(state.line.every(v => side(state, v.y) === 'south'), '돌다리로 돌아와 모두 남쪽');
});

test('물: 떨어진 주민은 다리 가장자리·물가에서도 기슭으로 옮겨지고, 숨으러 걸어가도 물에 들어가지 않는다', () => {
  // 떨어질 때 무작위 10px 밀림 + 숨는 곳(피오 반대쪽)이 물인 배치를 시드 30개로 본다.
  const spots = [[812, 660], [888, 700], [472, 640], [548, 735], [300, 597], [300, 743], [851, 598], [510, 742]];
  let wet = 0;
  let checked = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const state = quietFerry({ seed });
    const [x, y] = spots[seed % spots.length];
    // 피오를 같은 기슭 안쪽(물가에서 약 130)에 두어 "피오 반대쪽"(숨는 방향)이 강이 되게 한다. 합류 거리(38) 밖.
    placePlayer(state, x, y < 670 ? 470 : 870);
    const v = addVillager(state, { x, y });
    dropFrom(state, 0, 'test');
    if (inWater(state, v.x, v.y)) wet++;
    tick(state, 9, { x: 0, y: 0 }, { onTick: s => { checked++; for (const p of s.lost) if (inWater(s, p.x, p.y)) wet++; } });
    assert.ok(['hiding', 'lost'].includes(v.status), `시드 ${seed}: 4초 뒤 숨는다(${v.status})`);
  }
  assert.ok(checked > 1000);
  assert.equal(wet, 0, '떨어짐·숨기 중 물속 프레임 0');
});

// QA 권고 적용: 나루 손주 자리는 북쪽 둘·남쪽 둘(다리 가까이)
// v0.20(Core-N): 나루 사건이 과수원 사건 자리(3:20 예고·3:30 시작·4:02 끝, FERRY_TIMELINE.event)로 옮겨 시각을 표에서 읽는다(옛 130·172초)
test('물: 손주(나루 손주들)는 북쪽 둘·남쪽 둘, 사건이 끝나(4:02) 귀가할 때 다리로 강을 건너 등대에 닿는다', () => {
  const state = quietFerry({ event: 'grandkids' });
  placePlayer(state, 120, 1300); // 손주를 줍지 않는 곳
  state.t = FERRY_TIMELINE.event.announceAt - 0.1;
  tick(state, 12);
  assert.equal(state.event.stage, 'active');
  const kids = state.lost.filter(v => v.kid);
  assert.equal(kids.length, 4);
  assert.deepEqual(kids.map(k => side(state, k.y)).sort(), ['north', 'north', 'south', 'south']);
  const tracker = crossingTracker(state);
  let wet = 0;
  tick(state, 70, { x: 0, y: 0 }, { onTick: s => { for (const k of kids) { tracker.observe(k); if (s.lost.includes(k) && inWater(s, k.x, k.y)) wet++; } return s.event.kidsHome >= 4; } });
  assert.equal(state.event.stage, 'done');
  assert.equal(wet, 0, '귀가 중 물속 프레임 0');
  assert.equal(tracker.illegal.length, 0, `다리 없이 건넌 손주 ${JSON.stringify(tracker.illegal)}`);
  assert.equal(tracker.crossings.filter(c => c.from === 'north').length, 2, '북쪽 둘이 다리로 건넜다');
  assert.equal(state.event.kidsHome, 4, `넷 모두 등대에 닿음(t=${state.t.toFixed(1)})`);
});

test('적: 나방·꼬리물이·재덩이는 강 건너 목표를 돌다리로만 쫓는다(배다리·물 0, 양방향)', () => {
  for (const [from, to] of [[{ y: 470 }, { x: 300, y: 950 }], [{ y: 900 }, { x: 300, y: 380 }]]) {
    const state = quietFerry();
    placePlayer(state, to.x, to.y);
    const enemies = [
      spawnEnemy(state, 'moth', 820, from.y, TOUGH),
      spawnEnemy(state, 'moth', 150, from.y, TOUGH),
      spawnEnemy(state, 'biter', 870, from.y + 20, { ...TOUGH, cooldown: 99 }),
      spawnEnemy(state, 'lump', 600, from.y, TOUGH),
    ];
    const tracker = crossingTracker(state);
    let wet = 0;
    let onPontoon = 0;
    tick(state, 40, { x: 0, y: 0 }, { onTick: s => {
      for (const e of enemies) {
        if (inWater(s, e.x, e.y, 'ground')) wet++;
        if (onRect(PONTOON, e.x, e.y) && e.y > 600 && e.y < 740) onPontoon++;
        tracker.observe(e);
      }
    } });
    assert.equal(wet, 0, '물속 프레임 0');
    assert.equal(onPontoon, 0, '배다리 위 적 0');
    assert.equal(tracker.illegal.length, 0, JSON.stringify(tracker.illegal));
    const crossed = tracker.crossings.filter(c => c.viaStone);
    assert.ok(crossed.length >= 4, `넷 모두 돌다리로 건넜다(${crossed.length}) ${JSON.stringify(tracker.crossings)}`);
    assert.ok(tracker.crossings.every(c => !c.viaPontoon));
  }
});

test('적: 배다리 앞 땅 적은 0.8초 서성인 뒤 돌다리로 간다 · enemyStalled는 땅 적만(나방은 조용히 멈춘다)', () => {
  const state = quietFerry();
  placePlayer(state, 850, 560);
  const biter = spawnEnemy(state, 'biter', 800, 530, { ...TOUGH, cooldown: 99 });
  const lump = spawnEnemy(state, 'lump', 905, 520, TOUGH);
  const moth = spawnEnemy(state, 'moth', 860, 535, TOUGH); // 배다리 북쪽 입구 근처(기슭에서 90 안)
  tick(state, 0.1);
  // 피오가 배다리를 건너 남쪽 기슭에 섰다(같은 틱에 기슭이 바뀐다)
  placePlayer(state, 850, 775);
  const still = new Map([[biter, 0], [lump, 0], [moth, 0]]);
  const last = new Map([...still.keys()].map(e => [e, { x: e.x, y: e.y }]));
  const events = tick(state, 0.8 + 3 / 60, { x: 0, y: 0 }, { onTick: () => {
    for (const e of still.keys()) {
      const p = last.get(e);
      if (Math.hypot(e.x - p.x, e.y - p.y) < 1e-9) still.set(e, still.get(e) + 1);
      last.set(e, { x: e.x, y: e.y });
    }
  } });
  const stalls = all(events, 'enemyStalled');
  assert.deepEqual(stalls.map(e => e.kind).sort(), ['biter', 'lump'], '땅 적마다 한 번, 나방 없음');
  for (const e of [biter, lump, moth]) {
    const frames = still.get(e);
    assert.ok(frames >= 47 && frames <= 49, `${e.kind} 서성임 ${frames}틱(0.8초=48틱)`);
  }
  assert.ok(state.stats.stalls >= 3, '통계에는 나방 서성임도 센다');
  // 서성인 뒤에는 돌다리 쪽(서쪽)으로 간다
  const x0 = biter.x;
  tick(state, 1.5);
  assert.ok(biter.x < x0 - 60, `꼬리물이가 돌다리 쪽으로(${x0.toFixed(0)}→${biter.x.toFixed(0)})`);
  // 같은 기슭으로 돌아오면 다시 서성이지 않고, 기슭이 다시 바뀌어 배다리 앞이면 또 서성인다
  assert.ok(biter.routing);
});

test('적: 꼬리물이 덮치기는 물가에서 끝난다(강 건너 배다리 위 꼬리를 노려도 물에 들어가지 않는다)', () => {
  // 직접: 물 쪽으로 덮치는 중인 꼬리물이
  const state = quietFerry();
  placePlayer(state, 300, 1100);
  const biter = spawnEnemy(state, 'biter', 300, 590, { ...TOUGH, state: 'dash', dirX: 0, dirY: 1, timer: 0.5, dashTime: 0.5, hitDone: true });
  tick(state, 3 / 60); // 5px/틱: 595 → 600(물)에서 막힘
  assert.ok(biter.y < 600, `기슭에서 멈춤 y=${biter.y.toFixed(2)}`);
  assert.equal(biter.state, 'recover', '덮치기가 끝났다');
  // 자연 경로: 꼬리가 배다리 위(강 띠)라 우회하지 않고 바로 덮친다
  const s2 = quietFerry();
  placePlayer(s2, 850, 700);
  const b2 = spawnEnemy(s2, 'biter', 720, 540, { ...TOUGH, cooldown: 0.2 });
  let wet = 0;
  let dashStart = null;
  let dashEnd = null;
  tick(s2, 4, { x: 0, y: 0 }, { onTick: s => {
    if (inWater(s, b2.x, b2.y, 'ground')) wet++;
    if (b2.state === 'dash' && !dashStart) dashStart = { t: s.t, planned: b2.dashTime };
    if (dashStart && !dashEnd && b2.state === 'recover') dashEnd = { t: s.t, y: b2.y };
  } });
  assert.ok(dashStart && dashEnd, '덮치기가 일어났다');
  assert.equal(wet, 0);
  assert.ok(dashEnd.y < 600, '북쪽 물가에서 끝');
  assert.ok(dashEnd.t - dashStart.t < dashStart.planned - 0.1, `예정(${dashStart.planned.toFixed(2)}초)보다 일찍 끝(${(dashEnd.t - dashStart.t).toFixed(2)}초)`);
});

test('적: 화면 밖 생성(나방·꼬리물이·재덩이)은 피오가 서 있는 기슭에서, 물 밖에서 나온다(기슭 가운데 자리)', () => {
  for (const [x, y] of [[500, 400], [500, 1000]]) {
    const state = quietFerry();
    placePlayer(state, x, y);
    for (let i = 0; i < 300; i++) {
      const kind = ['moth', 'biter', 'lump'][i % 3];
      const e = spawnAround(state, kind, kind === 'lump' ? 420 : 480, kind === 'lump' ? 480 : 560);
      assert.equal(side(state, e.y), side(state, y), `피오 (${x},${y}) ${kind} (${e.x.toFixed(0)},${e.y.toFixed(0)})`);
      assert.ok(!inWater(state, e.x, e.y, 'ground'));
      state.enemies.length = 0;
    }
  }
});

test('적: 등대 폭발 넉백·피격 밀어내기·몸통 접촉 반동은 적을 물로 밀지 않는다', () => {
  // 등대와 강 사이(남쪽 기슭)에 늘어선 적: 폭발이 북쪽(강 쪽)으로 민다
  const state = quietFerry();
  placePlayer(state, 560, 1300);
  for (let i = 0; i < 12; i++) spawnEnemy(state, i % 2 ? 'moth' : 'biter', 300 + i * 40, 748 + (i % 3) * 12, { ...TOUGH, speed: 0, cooldown: 99, scripted: true });
  addLine(state, 6);
  state.lighthouse.charge = 1;
  let wet = 0;
  bankAndResolve(state);
  tick(state, 2, { x: 0, y: 0 }, { onTick: s => { for (const e of s.enemies) if (inWater(s, e.x, e.y, 'ground')) wet++; } });
  assert.ok(state.stats.bankLog.at(-1).burst, '충전 폭발');
  assert.equal(wet, 0, '폭발 넉백 뒤 물속 0');
  // 피격 밀어내기: 피오가 물가에서 맞으면 주변 적을 밀어낸다(강 쪽 적은 물 쪽으로)
  const s2 = quietFerry();
  placePlayer(s2, 300, 760);
  const near = [spawnEnemy(s2, 'moth', 300, 745, TOUGH), spawnEnemy(s2, 'moth', 270, 748, TOUGH), spawnEnemy(s2, 'biter', 330, 744, { ...TOUGH, cooldown: 99 })];
  s2.player.inv = 0;
  hurtPlayer(s2, 'moth');
  let wet2 = 0;
  tick(s2, 1, { x: 0, y: 0 }, { onTick: s => { for (const e of near) if (inWater(s, e.x, e.y, 'ground')) wet2++; } });
  assert.equal(wet2, 0, '밀어내기 뒤 물속 0');
});

test('setCrossingOpen(배다리, false): 배다리 위 피오·줄·떨어진 주민을 피오 쪽 기슭으로 옮기고 crossingClosed를 낸다', () => {
  const state = quietFerry();
  placePlayer(state, 850, 690); // 배다리 위, 남쪽 절반
  const line = addLine(state, 5);
  line.forEach((v, i) => { v.x = 850; v.y = 680 - 15 * i; });
  const dropped = makeVillager(state, 820, 640);
  dropped.status = 'dropped';
  dropped.timer = 4;
  state.lost.push(dropped);
  setCrossingOpen(state, 'pontoon', false);
  const events = tick(state, 1 / 60);
  for (const p of [...peopleOf(state)]) assert.ok(!inWater(state, p.x, p.y), `(${p.x.toFixed(0)},${p.y.toFixed(0)}) 물 밖`);
  assert.equal(side(state, state.player.y), 'south', '피오는 가까운 남쪽 기슭');
  assert.ok([...state.line, dropped].every(p => side(state, p.y) === 'south'), '배다리 위 사람은 피오 쪽 기슭');
  const closed = state.terrain.crossings.find(c => c.id === 'pontoon');
  assert.equal(closed.open, false);
  assert.deepEqual(hudSnapshot(state).crossings.find(c => c.id === 'pontoon'), { id: 'pontoon', open: false });
  // 사건은 setCrossingOpen 호출 때 나갔다(tick 전에 비웠으므로 state.events에서 확인하지 않는다) — 다시 열면 crossingOpened
  setCrossingOpen(state, 'pontoon', true);
  const reopened = tick(state, 1 / 60);
  assert.ok([...events, ...reopened].some(e => e.type === 'crossingOpened' && e.id === 'pontoon'));
  // 같은 상태로 다시 부르면 사건이 나가지 않는다
  setCrossingOpen(state, 'pontoon', true);
  assert.equal(all(tick(state, 1 / 60), 'crossingOpened').length, 0);
});

// ── 결함 재현(todo) ──

test('F1 적이 맵 가장자리(x<0, x>1000)로 강을 돌아 건넌다: 물 사각형이 월드 폭(0~1000)뿐이라 화면 밖 띠는 물이 아니다', () => {
  const state = quietFerry();
  placePlayer(state, 150, 900);
  // 고친 뒤: 강 띠가 맵 밖(−400~1400)까지 이어진다. 맵 밖 서쪽 북쪽 기슭의 나방은 강 끝을 돌아오지 못한다.
  assert.equal(inWater(state, -10, 650, 'ground'), true, '화면 밖 강 띠도 물');
  const moth = spawnEnemy(state, 'moth', -10, 560, TOUGH);
  const tracker = crossingTracker(state);
  tick(state, 6, { x: 0, y: 0 }, { onTick: () => tracker.observe(moth) });
  assert.notEqual(side(state, moth.y), 'south', `나방이 돌다리 없이 남쪽에 닿았다 (${moth.x.toFixed(1)},${moth.y.toFixed(1)})`);
});

test('F2 멀리 떨어진 나방의 "화면 밖 고리로 다시 데려오기"가 강을 무시한다(건너편·물속으로 순간이동)', () => {
  let wrong = 0;
  const cases = [];
  for (let seed = 1; seed <= 40; seed++) {
    const state = quietFerry({ seed });
    placePlayer(state, 900, 560); // 북쪽 기슭 동쪽 끝
    const moth = spawnEnemy(state, 'moth', 40, 40, TOUGH); // 같은 북쪽, 760 넘게 멂
    tick(state, 1 / 60);
    if (side(state, moth.y) !== 'north') { wrong++; cases.push(`${seed}:(${moth.x.toFixed(0)},${moth.y.toFixed(0)})`); }
  }
  assert.equal(wrong, 0, `40번 중 ${wrong}번 강 건너편/강 띠로 옮겨짐: ${cases.slice(0, 5).join(' ')}`);
});

test('F3 탄 넉백(damageEnemy 6px)은 지형을 무시한다: 예고 중 꼬리물이·잠든 적이 물속에 머문다', () => {
  const state = quietFerry();
  placePlayer(state, 300, 1200);
  const biter = spawnEnemy(state, 'biter', 300, 596, { ...TOUGH, state: 'telegraph', timer: 0.9 });
  damageEnemy(state, biter, 1, 'shot', 0, 1); // 북쪽에서 쏜 탄이 남쪽(강)으로 민다
  let wet = inWater(state, biter.x, biter.y, 'ground') ? 1 : 0;
  tick(state, 0.5, { x: 0, y: 0 }, { onTick: s => { if (inWater(s, biter.x, biter.y, 'ground')) wet++; } });
  assert.equal(wet, 0, `예고 중 꼬리물이가 물속 ${wet}틱 (y=${biter.y.toFixed(1)})`);
});

test('F4 소용돌이 등대의 끌어당김은 지형을 무시한다: 잠든 나방이 강을 가로질러 남쪽 기슭으로 끌려온다', () => {
  const state = quietFerry();
  placePlayer(state, 300, 1150);
  state.cards.evolved.echo = true;
  const moth = spawnEnemy(state, 'moth', 560, 588, { ...TOUGH, stun: 3, sleep: 3 }); // 북쪽 기슭, 등대에서 292
  state.lighthouse.vortex = { x: FERRY_LH.x, y: FERRY_LH.y, r: 300, until: state.t + 2.5 };
  let wet = 0;
  tick(state, 4, { x: 0, y: 0 }, { onTick: s => { if (inWater(s, moth.x, moth.y, 'ground')) wet++; } });
  assert.equal(wet, 0, `물속 ${wet}틱`);
  // 돌다리 위로 끌려 건너는 것은 규칙 안이다(적은 돌다리로 건넌다). 물만 지나지 않으면 된다.
  const onStone = moth.x >= 470 && moth.x <= 550;
  assert.ok(side(state, moth.y) === 'north' || onStone || side(state, moth.y) === 'south', `위치 (${moth.x.toFixed(0)},${moth.y.toFixed(0)})`);
});

test('F5 배다리가 닫힐 때 줄 뒤쪽 주민이 강 건너 기슭에 남은 채 줄에 붙어 있다(그대로 맡기면 강 건너에서 흡수)', () => {
  const state = quietFerry();
  // 북쪽에서 배다리를 따라 남쪽 기슭(850,770)으로 내려온 길과 12명 줄
  placePlayer(state, 850, 480);
  for (let y = 483; y <= 770; y += 3) state.trail.push({ x: 850, y });
  state.player.y = 770;
  const line = addLine(state, 12);
  line.forEach((v, i) => { v.x = 850; v.y = 770 - 18 * (i + 1); });
  setCrossingOpen(state, 'pontoon', false);
  tick(state, 4, { x: -0.3, y: 1 });
  const stranded = state.line.filter(v => side(state, v.y) !== side(state, state.player.y));
  assert.equal(stranded.length, 0, `줄 ${state.line.length}명 가운데 ${stranded.length}명이 강 건너(북쪽)에 남음`);
});

test('관찰: 강가·모서리에 선 피오 주변 생성의 0.3~1.3%는 강 건너편에 나온다(16번 시도 가운데 뒤 4번·대체 자리는 기슭을 안 본다)', { todo: 'F6' }, () => {
  let other = 0;
  let total = 0;
  for (const [x, y] of [[150, 560], [30, 590], [30, 760], [850, 780], [700, 250], [300, 1250]]) {
    const state = quietFerry();
    placePlayer(state, x, y);
    for (let i = 0; i < 400; i++) {
      const e = spawnAround(state, i % 3 ? 'moth' : 'biter', 480, 560);
      total++;
      if (side(state, e.y) !== side(state, y)) other++;
      state.enemies.length = 0;
    }
  }
  assert.equal(other, 0, `${other}/${total} 강 건너편 생성`);
});

test('설계 확인: 등대 폭발은 지형과 상관없이 반경 안 강 건너 적에게도 닿는다(K에도 센다)', () => {
  const state = quietFerry();
  placePlayer(state, 560, 1300);
  // 북쪽 기슭, 등대에서 300~330: n=6이면 반경 320
  const north = [spawnEnemy(state, 'moth', 560, 575, { ...TOUGH, speed: 0, scripted: true }), spawnEnemy(state, 'moth', 600, 580, { ...TOUGH, speed: 0, scripted: true })];
  addLine(state, 6);
  state.lighthouse.charge = 1;
  const events = bankAndResolve(state);
  const result = events.find(e => e.type === 'bankResult');
  assert.ok(result.k >= 2, `강 건너 적도 K에 센다(K=${result.k})`);
  assert.ok(north.every(e => e.hp < 9999), '강 건너 적도 피해를 받는다');
  assert.ok(north.every(e => side(state, e.y) === 'north' && !inWater(state, e.x, e.y, 'ground')), '넉백은 북쪽으로(물 밖)');
});

// ── 검토 게이트 P0-2·P0-4: 첫 나루 안내와 다리 선택 기록 ──
import { runSummary, drainEvents } from '../../src/core/sim.js';
import { spawnHeron } from '../../src/core/heron.js';

test('다리 선택 기록: 돌다리로 북쪽에 갔다가 배다리로 돌아오면 crossings {stone 1, pontoon 1}, 첫 다리 stone · 배다리 첫 이용 팁', () => {
  const state = quietFerry();
  placePlayer(state, 510, 820);
  const tips = [];
  const path = walkPath([{ x: 510, y: 560 }, { x: 850, y: 540 }, { x: 850, y: 820 }]);
  tick(state, 14, path, { onTick: (s, events) => { for (const e of events) if (e.type === 'tip' && e.key) tips.push(e.key); } });
  const summary = runSummary(state);
  assert.deepEqual(summary.crossings, { stone: 1, pontoon: 1 }, JSON.stringify(summary.crossings));
  assert.equal(summary.firstCrossing.id, 'stone');
  assert.ok(tips.includes('pontoonPeople'), `팁 ${tips.join(',')}`);
  assert.ok(side(state, state.player.y) === 'south', '남쪽으로 돌아옴');
});

test('첫 나루 안내: 8초에 강 규칙 팁(프로필당 1회, 본 적 있으면 없음) · 해오라기 등장 때 물빠짐 팁', () => {
  const state = ferryNight({ seed: 5 });
  const keys = [];
  tick(state, 10, { x: 0, y: 0 }, { onTick: (s, events) => { for (const e of events) if (e.type === 'tip' && e.key) keys.push([e.key, Math.round(s.t)]); } });
  const rule = keys.find(([key]) => key === 'ferryRule');
  assert.ok(rule && rule[1] <= 9, `강 규칙 팁 ${JSON.stringify(keys)}`);
  const seen = ferryNight({ seed: 5, tipsSeen: { ferryRule: true } });
  const again = tick(seen, 10).filter(e => e.type === 'tip' && e.key === 'ferryRule');
  assert.equal(again.length, 0, '본 적 있으면 다시 안 뜬다');
  const boss = quietFerry();
  boss.t = 220;
  spawnHeron(boss);
  const tip = drainEvents(boss).find(e => e.type === 'tip' && e.key === 'heronWater');
  assert.ok(tip, '해오라기 등장 팁');
  assert.match(tip.text, /물/);
});
