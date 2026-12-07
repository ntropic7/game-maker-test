// v0.12 테스트 공용: 조용한 밤(생성 정지·안내 종료), 등대 둘레 고정 적, 직접 맡기기, 봇 한 판.
// 규칙 테스트는 진행자를 멈춘 상태에서 검사할 것만 배치한다. 봇 한 판은 완주·분포의 증거일 뿐 재미의 증거가 아니다.
import { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, STEP } from '../../src/core/sim.js';
import { createBot, STRATEGIES } from '../../src/core/bot.js';
import { spawnEnemy } from '../../src/core/enemies.js';
import { startBank } from '../../src/core/lighthouse.js';
import { makeVillager } from '../../src/core/run.js';
import { WORLD, GOLD } from '../../src/core/config.js';
import { night, run, clearWorld } from './helpers.js';

export const LH = WORLD.lighthouse;

// 생성이 멈춘 밤. 안내도 끝난 것으로 둔다(첫 판 규칙만 따로 볼 때 firstNight: true).
export function quietNight(options = {}) {
  const state = night(options);
  clearWorld(state);
  state.line.length = 0;
  state.tutorial.step = 'done';
  state.tutorial.done = true;
  state.tutorial.hint = null;
  state.director.cagedTimer = 1e9;
  // 80초 이름 있는 주민 무리도 멈춘다(시각을 건너뛰는 테스트에서 도담·랑 무리가 끼지 않게)
  state.director.namedDone = { dodam: true, rang: true };
  return state;
}

// 피오를 (x, y)로 옮기고 지나온 길도 그 자리에서 다시 시작한다.
export function placePlayer(state, x, y) {
  state.player.x = x;
  state.player.y = y;
  state.player.vx = 0;
  state.player.vy = 0;
  state.trail = [{ x, y }];
}

// 피오를 등대에서 멀리(맵 아래 끝) 둔다: 피오 탄이 등대 근처 적에 닿지 않는다.
export function farPlayer(state) {
  placePlayer(state, LH.x, WORLD.height - 40);
}

// 등대 중심에서 거리 r인 원호 위에 움직이지 않는 적을 놓는다. 기본은 단단한 나방(폭발에 죽지 않음).
// 주의: enemies.js는 speedScale을 `speedScale || 1`로 읽어 0이 1로 바뀐다. 멈춘 나방은 speed: 0으로 만들고,
// 피오에게서 760 넘게 떨어지면 다시 데려오는 규칙(scripted 예외)에 걸리지 않게 scripted로 둔다.
export const FROZEN = Object.freeze({ speed: 0, scripted: true });
export function ringEnemies(state, count, r, { from = 0, to = Math.PI * 2, kind = 'moth', hp = 9999, ...extra } = {}) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const a = from + ((to - from) * (i + 0.5)) / count;
    list.push(spawnEnemy(state, kind, LH.x + Math.cos(a) * r, LH.y + Math.sin(a) * r, { ...FROZEN, hp, maxHp: hp, ...extra }));
  }
  return list;
}

// 줄 끝에 주민을 붙인다. kid면 손주(2명 몫), named면 이름 있는 주민.
export function addVillager(state, { kid = false, named = null, x = state.player.x, y = state.player.y + 18 * (state.line.length + 1) } = {}) {
  const v = makeVillager(state, x, y, { named, variant: 0 });
  v.status = 'line';
  v.fireCd = 99;
  if (kid) {
    v.kid = true;
    v.found = true;
    v.kidIndex = state.line.filter(item => item.kid).length;
  }
  state.line.push(v);
  return v;
}

export function addLine(state, count, opts = {}) {
  const list = [];
  for (let i = 0; i < count; i++) list.push(addVillager(state, opts));
  return list;
}

// 피오 위치와 무관하게 지금 줄을 맡기고 정산(bankResult)까지 진행한다. 반환: 그동안의 사건.
export function bankAndResolve(state, maxSeconds = 4) {
  startBank(state);
  const events = drainEvents(state);
  for (let i = 0; i < maxSeconds * 60 && !events.some(e => e.type === 'bankResult'); i++) {
    stepNight(state, STEP, { x: 0, y: 0 });
    events.push(...drainEvents(state));
  }
  return events;
}

// 카드 창이 열릴 때까지 진행한다(열리면 멈춘다).
export function untilCards(state, maxSeconds = 4) {
  const events = [];
  for (let i = 0; i < maxSeconds * 60 && state.phase !== 'cards' && state.phase !== 'ended'; i++) {
    stepNight(state, STEP, { x: 0, y: 0 });
    events.push(...drainEvents(state));
  }
  return events;
}

export const kindsOf = events => events.map(e => e.type);
export const first = (events, type) => events.find(e => e.type === type);
export const all = (events, type) => events.filter(e => e.type === type);

// 봇 한 판. onStep(state, events)로 매 틱 사건을 볼 수 있다.
// v0.19: 상자 창(phase 'chest', 시간 멈춤)은 밸런스 봇처럼 바로 받는다. 예전에는 저절로 받기(실제 8초 = 480틱)를 기다려
// maxSeconds(틱 수) 안에서 게임 시각이 상자마다 8초씩 밀렸다(G4: 장날 랑을 보기 전에 끝남).
export function playBot(strategy, seed, options = {}, onStep = null, maxSeconds = 700) {
  const state = startNight({ seed, ...options });
  const bot = createBot(STRATEGIES[strategy]);
  let guard = 0;
  while (state.phase !== 'ended' && guard++ < maxSeconds * 60) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    stepNight(state, STEP, bot.input(state));
    const events = drainEvents(state);
    onStep?.(state, events);
  }
  return { state, summary: runSummary(state) };
}

export function thresholds(firstNight) {
  return firstNight ? { n: GOLD.firstNightN, k: GOLD.firstNightK } : { n: GOLD.n, k: GOLD.k };
}

export { run, STEP };
