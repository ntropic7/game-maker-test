// v0.13 나루 경계 사례 탐색. 통과 테스트는 "이 경우도 안전하다"는 회귀 기록이고, todo('F#')는 결함 재현이다.
// 다룬 것: 배다리가 닫힌 동안의 보스, 다리 위 맡기기, 다리 위에서 떨어진 주민과 배다리 닫힘, 나루의 장날 나방, 강 건너 등대 포,
// 배다리 한가운데 안전지대, 나루 새벽 예고(F19 고침 회귀), 사건·밤 짝 검증.
import { MISSION, FERRY_TIMELINE } from '../../src/core/config.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnEnemy } from '../../src/core/enemies.js';
import { spawnHeron } from '../../src/core/heron.js';
import { dropFrom } from '../../src/core/line.js';
import { damageBoss } from '../../src/core/damage.js';
import { setCrossingOpen } from '../../src/core/terrain.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { startNight, stepNight, drainEvents, chooseCard, claimChest, STEP, runSummary } from '../../src/core/sim.js';
import { planRun, defaultProfile, NIGHT_HOLD } from '../../src/save.js';
import { addLine, first } from './helpers12.js';
import { quietFerry, ferryNight, placePlayer, tick, towardPoint, inWater, onRect, side, PONTOON, STONE, FERRY_LH } from './helpers13.js';

const TOUGH = { hp: 9999, maxHp: 9999 };

// v0.20(Core-N): 풀린 배다리가 과수원 사건 자리(3:30~4:02, FERRY_TIMELINE.event)로 옮겨 시각을 표에서 읽는다(옛 150·172초)
test('배다리가 닫힌 동안(3:40) 보스가 와도: 닫힌 배다리 끝점은 물(젖음), 4:02에 다시 열리고, 물속 사람 0·NaN 0으로 보스전이 이어진다', () => {
  const state = ferryNight({ event: 'fogBridge', seed: 7 });
  const bot = createBot(STRATEGIES.balanced);
  const play = until => {
    let wet = 0;
    while (state.phase !== 'ended' && state.t < until) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      else if (state.phase === 'chest') claimChest(state); // v0.21(Core-R): 상자 창(시간 멈춤)은 봇처럼 바로 받는다
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
      for (const p of [state.player, ...state.line, ...state.lost]) if (inWater(state, p.x, p.y)) wet++;
      if (state.player.hearts < 2) state.player.hearts = state.player.maxHearts;
    }
    return wet;
  };
  let wet = play(FERRY_TIMELINE.event.startAt + 10);
  assert.equal(state.terrain.crossings.find(c => c.id === 'pontoon').open, false, '3:40: 배다리 닫힘');
  spawnHeron(state); // 강제 이른 등장(디버그 점프·시간 꼬임 대비)
  const plunges = [];
  const t0 = state.t;
  // v0.21(Core-R): 보스전 중 상자를 주우면(phase 'chest') 루프가 일찍 끝나 사건이 끝나기 전에 검사하던 결함 → 상자도 바로 받는다
  while (state.phase === 'playing' || state.phase === 'cards' || state.phase === 'chest') {
    if (state.t > t0 + 40) break;
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    for (const e of drainEvents(state)) if (e.type === 'heronTelegraph') plunges.push({ ...e, open: state.terrain.crossings[1].open });
    for (const p of [state.player, ...state.line, ...state.lost]) if (inWater(state, p.x, p.y)) wet++;
    if (state.player.hearts < 2) state.player.hearts = state.player.maxHearts;
    assert.ok(Number.isFinite(state.boss.x) && Number.isFinite(state.boss.y));
  }
  assert.equal(state.event.stage, 'done', '보스가 있어도 사건은 4:02에 끝난다');
  assert.equal(state.terrain.crossings.find(c => c.id === 'pontoon').open, true, '4:02: 다시 열림');
  assert.ok(plunges.length >= 3, `내리꽂기 ${plunges.length}번`);
  for (const p of plunges) {
    const onPontoonDeck = onRect(PONTOON, p.x2, p.y2) && p.y2 >= 600 && p.y2 <= 740;
    if (onPontoonDeck) assert.equal(p.wet, !p.open, '배다리 위 끝점: 닫혔으면 물, 열렸으면 마른 땅');
  }
  // 누리가 생기는 순간(F7)을 빼면 사람 물속 0
  assert.equal(wet, 0);
});

test('다리 위에서 맡기기: 넓은 등대(r180)면 돌다리 남쪽 끝(강 띠 안)에서도 맡기기가 시작되고, 강 건너까지 이어진 줄도 모두 맡겨진다', () => {
  const state = quietFerry();
  state.cards.owned.wideLight = 2;
  // 북쪽에서 돌다리를 따라 내려오는 길 위의 줄 10명
  placePlayer(state, 515, 470);
  for (let y = 473; y <= 728; y += 3) state.trail.push({ x: 515, y });
  state.player.y = 728;
  const line = addLine(state, 10);
  line.forEach((v, i) => { v.x = 515; v.y = 728 - 18 * (i + 1); });
  assert.ok(Math.hypot(515 - FERRY_LH.x, 728 - FERRY_LH.y) < 180);
  assert.equal(side(state, state.player.y), 'river', '피오는 돌다리 위(강 띠)');
  state.lighthouse.charge = 1;
  const events = tick(state, 3, { x: 0, y: 0 }, { autoCards: true });
  const result = first(events, 'bankResult');
  assert.ok(result, '맡기기 정산');
  assert.equal(result.count, 10, '강 건너(북쪽 기슭)에 있던 줄 끝까지 맡겨진다');
  assert.equal(state.line.length, 0);
  assert.ok(![state.player, ...state.lost].some(p => inWater(state, p.x, p.y)));
});

test('다리 위에서 떨어진 주민: 배다리 위에 떨어지면 그 자리(배다리)에 남고, 이어 배다리가 닫히면 기슭으로 옮겨진다(물속 0)', () => {
  const state = quietFerry({ seed: 3 });
  placePlayer(state, 850, 560);
  const line = addLine(state, 6);
  line.forEach((v, i) => { v.x = 850; v.y = 620 + 18 * i; }); // 배다리 위
  dropFrom(state, 2, 'biter');
  const dropped = state.lost.filter(v => v.status === 'dropped');
  assert.equal(dropped.length, 4);
  assert.ok(dropped.every(v => !inWater(state, v.x, v.y)));
  assert.ok(dropped.some(v => onRect(PONTOON, v.x, v.y) && v.y > 600 && v.y < 740), '배다리 위에 남은 주민이 있다');
  placePlayer(state, 850, 470); // 피오는 북쪽 멀리(되찾지 않게)
  setCrossingOpen(state, 'pontoon', false);
  assert.ok(state.lost.every(v => !inWater(state, v.x, v.y)), '닫힐 때 배다리 위 주민도 옮겨진다');
  let wet = 0;
  tick(state, 8, { x: 0, y: 0 }, { onTick: s => { for (const v of s.lost) if (inWater(s, v.x, v.y)) wet++; } });
  assert.equal(wet, 0, '숨으러 걸어가도 물속 0');
});

test('나루의 장날 나방: 저장 계획(planRun)으로는 나루에 장날이 오지 않고, 나루 판에는 고리로 가는 나방(goal market)이 없다', () => {
  // v0.21(Core-M): 안개 나루 보류(save.NIGHT_HOLD) 중에는 planRun이 과수원으로 보낸다. 남겨 둔 나루 계획 규칙은 보류를 잠시 풀고 검사한다.
  NIGHT_HOLD.ferry = false;
  for (let runs = 1; runs <= 12; runs++) {
    const p = defaultProfile();
    p.tutorialDone = true;
    p.runs = runs;
    p.gold.split = p.gold.knot = p.gold.echo = p.gold.bread = true;
    p.events = { market: runs % 2 === 0, grandkids: runs % 3 === 0, fogBridge: runs > 4 };
    p.nights.ferry.runs = runs % 4;
    p.nights.ferry.lastEvent = runs % 2 ? 'fogBridge' : 'grandkids';
    const plan = planRun(p, 'ferry');
    assert.equal(plan.night, 'ferry');
    assert.notEqual(plan.event, 'market');
  }
  NIGHT_HOLD.ferry = true;
  for (const event of ['fogBridge', 'grandkids']) {
    const state = ferryNight({ event, seed: 11 });
    const bot = createBot(STRATEGIES.lure);
    let market = 0;
    while (state.phase !== 'ended' && state.t < 185) {
      if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
      stepNight(state, STEP, bot.input(state));
      drainEvents(state);
      market += state.enemies.filter(e => e.goal === 'market').length;
      if (state.player.hearts < 2) state.player.hearts = state.player.maxHearts;
    }
    assert.equal(market, 0, `${event}: 장날 나방 0`);
  }
});

test('F17 코어가 밤과 사건의 짝을 확인하지 않는다: 나루에 장날을 넣으면 고리로 가는 나방이 강 위를 날아 건넌다(과수원에 풀린 배다리도 그대로 진행)', () => {
  const state = ferryNight({ event: 'market', slot80: 'dodam', seed: 5 });
  assert.equal(state.event?.id ?? null, null, `나루에서 사건 ${state.event?.id}가 만들어졌다(night.events = ${state.night.events.join(',')})`);
});

test('강 건너 등대 포·쌍둥이 포: 등대 300 안의 북쪽 기슭 적도 맞히고, 맞은 적은 제 기슭에 남는다', () => {
  const state = quietFerry();
  placePlayer(state, 560, 1300);
  // v0.19: 등대 포는 등대 아이템 단계로 쏜다(3단계 = 쌍둥이 포). 옛 선물 플래그(gifts·goldGifts.cannon)는 기록용이다.
  state.cards.owned.cannon = 3;
  const north = spawnEnemy(state, 'biter', 560, 590, { ...TOUGH, speed: 0, cooldown: 99 });
  const north2 = spawnEnemy(state, 'moth', 600, 595, { ...TOUGH, speed: 0, scripted: true });
  tick(state, 7);
  assert.ok(north.hp < 9999 && north2.hp < 9999, '강 건너 적에게 포탄이 닿는다');
  assert.equal(side(state, north.y), 'north');
  assert.equal(side(state, north2.y), 'north');
  assert.ok(!inWater(state, north.x, north.y, 'ground'));
});

test('F18 배다리 한가운데는 모든 일반 적에게서 안전하다(적은 배다리에 못 오르고 강가에 쌓인다): 0~139초 피격 0 vs 기슭 13', () => {
  const hits = (x, y) => {
    const s = startNight({ seed: 101, firstNight: false, night: 'ferry', event: 'grandkids', slot80: 'neoul', firstVisit: false });
    placePlayer(s, x, y);
    s.line.forEach(v => { v.x = x; v.y = y; });
    let count = 0;
    while (s.t < 139 && s.phase !== 'ended') {
      if (s.phase === 'cards') chooseCard(s, s.cards.offer[0].id);
      stepNight(s, STEP, towardPoint(s, x, y));
      for (const e of drainEvents(s)) if (e.type === 'playerHit') count++;
      s.player.hearts = 5;
      // v0.20(Core-N): 나루가 v0.19 체계(무기·아이템)로 돌아 피오 탄이 0~139초 접근을 거의 다 막는다(기슭 피격 2~3).
      // 이 테스트는 "서 있기만 하면 안전지대인가"(노출)를 보므로 피오는 쏘지 않는다(쏘지 않으면 기슭 26~27·배다리 13~23).
      s.player.fireCd = 1e9;
    }
    return count;
  };
  const pontoon = hits(850, 670);
  const bank = hits(850, 820);
  assert.ok(bank >= 8, `기슭 피격 ${bank}`);
  assert.ok(pontoon >= bank / 3, `배다리 한가운데 피격 ${pontoon} (기슭 ${bank}) — 서 있기만 하면 안전지대`);
});

test('F19 회귀(고침): 나루 새벽 끝 예고는 새벽 언덕(place)과 나루 밤 표시, 누리 "언덕 위도 불이 꺼졌대"', () => {
  const state = quietFerry();
  state.stats.banked = MISSION.goal; // v0.20 새벽 조건(구조 목표)은 채운 상태로 본다
  placePlayer(state, FERRY_LH.x, 1000);
  state.t = 220;
  spawnHeron(state);
  state.boss.state = 'hover';
  state.boss.x = 560;
  state.boss.y = 1100;
  state.boss.hp = 1;
  damageBoss(state, 10, 'shot');
  const events = tick(state, 12, s => towardPoint(s, FERRY_LH.x, FERRY_LH.y));
  const teaser = first(events, 'dawnTeaser');
  assert.ok(teaser, '새벽 예고');
  assert.notEqual(teaser.place, '안개 나루', `나루 새벽이 안개 나루를 예고한다(${teaser.place})`);
  assert.equal(teaser.place, '새벽 언덕');
  assert.equal(teaser.night, 'ferry');
  assert.ok(events.some(e => e.type === 'bubble' && e.named === 'nuri' && /언덕 위 마을도 불이 꺼졌대/.test(e.text)));
});

test('나루 손주들 판 끝까지(봇 2전략 × 2시드): 귀가 손주 모두 다리로, 물속 사람은 누리 생성 순간(F7)뿐, NaN·시간 초과 0', () => {
  for (const strategy of ['balanced', 'greedy']) {
    for (const seed of [17, 29]) {
      const state = ferryNight({ event: 'grandkids', firstVisit: false, seed });
      const bot = createBot(STRATEGIES[strategy]);
      let guard = 0;
      let wet = 0;
      const kidPaths = new Map();
      while (state.phase !== 'ended' && guard++ < 60 * 700) {
        if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
        stepNight(state, STEP, bot.input(state));
        drainEvents(state);
        for (const p of [state.player, ...state.line, ...state.lost]) if (inWater(state, p.x, p.y) && p.named !== 'nuri') wet++;
        for (const k of state.lost.filter(v => v.kid && v.status === 'homing')) {
          if (k.y > 600 && k.y < 740) {
            const ok = onRect(STONE, k.x, k.y) || onRect(PONTOON, k.x, k.y);
            kidPaths.set(k.id, (kidPaths.get(k.id) ?? true) && ok);
          }
        }
      }
      assert.equal(state.phase, 'ended', `${strategy}/${seed} 끝남`);
      assert.equal(wet, 0, `${strategy}/${seed} 누리 말고 물속 0`);
      assert.ok([...kidPaths.values()].every(Boolean), `${strategy}/${seed} 귀가 손주는 다리 위로만`);
      const s = runSummary(state);
      assert.equal(s.night, 'ferry');
      assert.ok([state.player, ...state.enemies].every(e => Number.isFinite(e.x) && Number.isFinite(e.y)));
    }
  }
});

test('관찰: 해오라기전 2단계 갇힌 주민은 남쪽 기슭(y ≥ 760) 등대 300 자리에만 떨어진다', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const state = quietFerry({ seed });
    placePlayer(state, 560, 1100);
    state.t = 220;
    spawnHeron(state);
    state.boss.state = 'hover';
    state.director.cagedTimer = 0.01;
    tick(state, 2 / 60);
    const caged = state.lost.filter(v => v.cluster === 'caged');
    assert.equal(caged.length, 3);
    for (const v of caged) {
      assert.ok(v.y >= 760 && !inWater(state, v.x, v.y), `시드 ${seed} (${v.x.toFixed(0)},${v.y.toFixed(0)})`);
      assert.ok(Math.abs(Math.hypot(v.x - FERRY_LH.x, v.y - FERRY_LH.y) - 300) < 1 || v.x === 40 || v.x === 960);
    }
  }
});
