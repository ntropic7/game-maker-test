// 진입점: 고정 간격(1/60초) 시뮬레이션, 사건 → 소리·연출·UI 연결, 저장, 수명주기(탭 숨김 자동 일시정지).
// window.__afterlight는 브라우저 테스트·화면 검토용 조작 창구다(게임 상태를 직접 바꾸지 않고 같은 입력 경로를 쓴다).
import { startNight, stepNight, drainEvents, chooseCard, hudSnapshot, runSummary, forceGoldWindow, claimChest, rerollCards, STEP } from './core/sim.js';
import { snapshotPositions, applyInterpolation, restoreInterpolation } from './core/interp.js';
import { createBot, STRATEGIES } from './core/bot.js';
import { createRenderer } from './render/renderer.js';
import { createAudio } from './audio/audio.js';
import { playCue, SCENE_MUSIC, musicIntensity } from './audio/cues.js';
import { createInput } from './input.js';
import { createUI } from './ui/ui.js';
import { loadProfile, saveProfile, applyRun, planNight, planRun, isDeepUnlocked, startGiftFor, unlockedStartGifts } from './save.js';
import { WORLD } from './core/config.js';
import { GAME_VERSION } from './core/config.js';
import { metaFor, buyTraining, unsealWeapon, forgeWeapon } from './growth.js';
// v0.22 테스트·캡처 도우미(debug.winAct · toBoss)가 막 보스를 부르고 쓰러뜨린다(코어 함수 그대로)
import { spawnMidboss } from './core/midboss.js';
import { killEnemy } from './core/damage.js';
import { spawnBoss } from './core/boss.js';
import { armActBoss } from './core/director.js';

const root = document.querySelector('#app');
// 아티팩트 조각에 class가 빠져도 크기 규칙이 적용되게 한다(QA D1).
root.classList.add('app');
root.innerHTML = '<canvas class="stage" id="stage" aria-label="불씨 과수원의 밤"></canvas>';
const canvas = root.querySelector('#stage');
const storage = (() => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
})();
const memoryStore = new Map();
const store = {
  getItem: key => { try { return storage ? storage.getItem(key) : memoryStore.get(key) ?? null; } catch { return memoryStore.get(key) ?? null; } },
  setItem: (key, value) => { try { if (storage) storage.setItem(key, value); else memoryStore.set(key, value); } catch { memoryStore.set(key, value); } },
};

let profile = loadProfile(store);
// v0.21 판 밖 성장 결과 { ok, profile, cost }를 받아 프로필을 바꾸고 저장한다(성공한 것만). 모양이 다른 반환(새 프로필만)도 받는다
function commitGrowth(result) {
  const res = result && typeof result === 'object' && 'ok' in result ? result : { ok: Boolean(result), profile: result || null, cost: null };
  if (res.ok && res.profile) {
    profile = res.profile;
    saveProfile(store, profile);
  }
  return res;
}
const audio = createAudio();
const renderer = createRenderer(canvas);
const input = createInput(canvas);
let state = null;
let scene = 'title'; // title | village | night | result
let paused = false;
let accumulator = 0;
let lastFrame = null; // 첫 프레임에서 정한다(번들 해석 시간만큼 시계가 어긋나지 않게)
let lastSummary = null;
let answers = {};
let resultShownAt = 0;
let resultToken = 0;
let autoBot = null;
let autoCards = true;
const fps = { frames: 0, elapsed: 0, value: 60, samples: [], renderMs: 0, simMs: 0 };
// 밤 동안의 프레임 간격(ms) 기록: 오너 기기의 끊김을 판 기록으로 받는다.
const frameTimes = [];
function frameStats() {
  if (!frameTimes.length) return null;
  const sorted = [...frameTimes].sort((a, b) => a - b);
  const pick = q => Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] * 10) / 10;
  return { p50: pick(0.5), p95: pick(0.95), max: pick(1), count: sorted.length, renderMs: Math.round(fps.renderMs * 10) / 10 };
}

const ui = createUI(root, {
  // 얼굴 카드·밤 타일·다시 출동·출동 버튼이 부른다. night를 생략하면 추천 밤, path는 행동 기록용(card|tile|retry|title).
  // v0.20 opts.difficulty: 'deep'(깊은 밤, 열린 밤만)
  onStart: (night, path, experiment, opts = {}) => startRun({ night: night || undefined, startPath: path || (scene === 'result' ? 'retry' : 'title'), experiment: experiment || undefined, difficulty: opts.difficulty || undefined }),
  // v0.22 PM: 설명서의 "첫 판 안내 다시 하기"(튜토리얼을 마친 프로필). 진짜 첫 판과 같은 계획으로 피오 첫 판(firstNight)을 연다.
  // 키운 힘(meta)·엽전·기록은 보통 판처럼 이어진다(첫 판 안내 6단계를 다시 보는 길: 오너 테스트 #4)
  onReplayTutorial: () => { if (scene === 'title') startRun({ firstNight: true, slot80: 'dodam', startPath: 'tutorial' }); },
  // v0.20 시작 선물 고르기(캐릭터마다, 해금된 장비 id 또는 null)
  onStartGift: (char, id) => {
    if (!profile.startGift || !(char in profile.startGift)) return;
    profile.startGift[char] = id && unlockedStartGifts(profile).includes(id) ? id : null;
    saveProfile(store, profile);
  },
  onPause: () => pause(true),
  onResume: () => pause(false),
  // 실험 판에서 "처음부터"는 같은 실험으로 다시 시작한다(UI 팀 보고: 보통 밤으로 바뀌던 결함).
  onRestart: () => startRun(state && state.experiment ? { experiment: state.experiment } : {}),
  onQuit: () => showTitle(),
  onCard: id => pickCard(id),
  // v0.20 결과 화면 소리: UI가 랭크 도장이 닿을 때 { type: 'rankReveal', grade, delay? }, 새 도전 과제 알림 때 { type: 'achievementUnlocked', count }
  // v0.21 마을: 훈련 { type: 'train', id, level } · 해방 { type: 'unseal', char, weapon, legend } — 소리와 함께 진동(HAPTIC)
  playCue: event => {
    playCue(audio, event, state);
    haptic(event);
  },
  // ── v0.21 마을(판 밖 성장, growth.js 계약 §10.3): 사기·풀기는 순수 함수가 새 프로필을 돌려주고, 여기서 바꿔 끼우고 저장한다 ──
  onTrain: id => commitGrowth(buyTraining(profile, id)),
  onUnseal: (char, id) => commitGrowth(unsealWeapon(profile, char, id)),
  // v0.22 대장간 강화 ★(설계 §6): { ok, profile, star, cost, reason }. 소리 cue('forge')는 마을 화면이 보낸다
  onForge: (char, id) => commitGrowth(forgeWeapon(profile, char, id)),
  // 처음 안내(마을 첫 방문 · 대장간 첫 인사)는 한 번만: profile.meta.seen[key]
  onSeen: key => {
    const meta = profile.meta && typeof profile.meta === 'object' ? profile.meta : {};
    profile.meta = { ...meta, seen: { ...(meta.seen || {}), [key]: true } };
    saveProfile(store, profile);
  },
  // 마을 화면이 열리고 닫힐 때(마을 테마 음악, 마을 동안은 캔버스 렌더를 쉰다)
  // 소리 팀 setScene: 마을 테마는 들어갈 때 디코딩하고 나가면 버퍼를 놓는다(못 받으면 정비곡).
  onVillage: open => {
    if (scene === 'night') return;
    scene = open ? 'village' : 'title';
    audio.setScene(open ? 'village' : 'title');
  },
  // v0.19 다시 뽑기(판마다 2번). rerollCards는 cardsOffered 대신 rerolled만 내므로 카드를 직접 다시 띄운다.
  reroll: () => {
    if (!state || state.phase !== 'cards' || paused) return;
    if (!rerollCards(state)) return;
    route(drainEvents(state));
    ui.showCards(state.cards.offer, { rerolls: state.cards.rerolls });
  },
  // v0.19 상자 "받기": 상자 창은 hud.phase === 'chest'를 보고 UI가 스스로 연다. 받은 뒤 밀린 카드 창이 바로 열릴 수 있다.
  claimChest: () => {
    if (!state || state.phase !== 'chest' || paused) return;
    claimChest(state);
    route(drainEvents(state));
  },
  onToggle: (key, value) => {
    profile.settings[key] = value;
    if (key === 'music') audio.setMusic(value);
    if (key === 'sfx') audio.setSfx(value);
    saveProfile(store, profile);
  },
  onAnswer: (question, value) => {
    answers[question] = value;
    const entry = profile.history[profile.history.length - 1];
    if (entry) {
      entry.answers = { ...answers };
      saveProfile(store, profile);
    }
  },
  // 기록 복사: 마지막 판 요약 + 최근 판 기록(판마다 질문 답·시작 경로·다음 출발까지 시간·다리 선택). 마지막에 한 번만 복사해도 세션 전체가 남는다.
  getLog: () => JSON.stringify({ game: 'afterlight-caravan', version: GAME_VERSION, summary: lastSummary, answers, history: profile.history.slice(-12), nights: profile.nights, frames: frameStats(), quality: { dpr: quality.dpr, max: quality.max }, screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ua: navigator.userAgent }, null, 1),
});

if (!profile.runs && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) profile.settings.shake = false;
// v0.22 렌더 옵션 reduceMotion(Art: 절정 카메라 기울이기 폭을 줄인다): 화면 흔들림을 껐거나 기기의 동작 줄이기가 켜져 있으면 true.
// 기기 설정은 판 중에 바뀌어도 바로 따른다(MediaQueryList.matches를 매 프레임 읽는다)
const reducedMotionQuery = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
audio.setMusic(profile.settings.music);
audio.setSfx(profile.settings.sfx);

// 적응형 해상도: 프레임이 밀리면 렌더 배율을 0.25씩 낮추고(최저 1), 여유가 이어지면 다시 올린다.
// 조명 합성 비용은 화면 픽셀 수에 비례하므로 저사양 폰에서 가장 효과가 크다.
const quality = { max: Math.min(1.5, devicePixelRatio || 1), dpr: Math.min(1.5, devicePixelRatio || 1), locked: false, frames: 0, time: 0, work: 0, calm: 0 };

function resize() {
  const rect = root.getBoundingClientRect();
  renderer.resize(Math.max(1, rect.width), Math.max(1, rect.height), quality.dpr);
}

function tuneQuality(dt, workMs) {
  if (quality.locked || scene !== 'night' || paused) return;
  quality.frames += 1;
  quality.time += dt;
  quality.work += workMs;
  if (quality.time < 2) return;
  const frameMs = (quality.time / quality.frames) * 1000;
  const work = quality.work / quality.frames;
  quality.frames = 0;
  quality.time = 0;
  quality.work = 0;
  if ((frameMs > 21 || work > 12) && quality.dpr > 1) {
    quality.dpr = Math.max(1, quality.dpr - 0.25);
    quality.calm = 0;
    resize();
  } else if (frameMs < 18 && work < 6 && quality.dpr < quality.max) {
    quality.calm += 1;
    if (quality.calm >= 4) {
      quality.dpr = Math.min(quality.max, quality.dpr + 0.25);
      quality.calm = 0;
      resize();
    }
  } else {
    quality.calm = 0;
  }
}
addEventListener('resize', resize);
resize();

// 첫 터치·키 입력에서 오디오를 깨운다(자동재생 정책).
const unlock = () => {
  audio.unlock();
  removeEventListener('pointerdown', unlock, true);
  removeEventListener('keydown', unlock, true);
};
addEventListener('pointerdown', unlock, true);
addEventListener('keydown', unlock, true);

function villageVillagers() {
  const lh = WORLD.lighthouse;
  const spots = { bori: [-70, 60], dodam: [80, 70], rang: [-110, 110], nuri: [30, 105], neoul: [120, 120] };
  return Object.entries(spots).filter(([id]) => profile.met[id]).map(([id, [dx, dy]]) => ({ named: id, x: lh.x + dx, y: lh.y + dy, flip: dx > 0 }));
}

function showTitle() {
  scene = 'title';
  paused = false;
  state = null;
  input.setEnabled(false);
  ui.showHud(false);
  ui.hideCards();
  ui.showTitle(profile);
  renderer.setMode('title');
  audio.setNight?.('orchard');
  audio.music(SCENE_MUSIC.title);
}

// 판 시작. 다음 판 계획(사건·80초 주민)은 프로필에서 정하고, 테스트 창구는 overrides로 강제할 수 있다.
function startRun(overrides = {}) {
  audio.unlock();
  audio.play('ui');
  const given = Object.fromEntries(Object.entries(overrides).filter(([, value]) => value !== undefined));
  let plan = { ...planRun(profile, given.night || null), ...given };
  if (overrides.firstNight === true) plan.night = 'orchard';
  // v0.14 핵심 재미 실험: 과수원, 사건 없음, 80초 도담(차이를 핵심 동작에만 둔다). 튜토리얼 전에는 실험을 열지 않는다.
  // 도담 판(builder)에는 80초 주민으로 대장장이 도담 대신 악사 랑이 온다(QA R1: 도담이 도담을 만났다)
  // v0.20: 세 캐릭터 모두 2탄·깊은 밤·사건을 함께 쓴다(실험 판만 과수원에 묶던 규칙을 풀었다). 도담 판 과수원 80초 주민은 랑.
  if (plan.experiment && profile.tutorialDone) plan = { ...plan, firstNight: false, slot80: plan.experiment === 'builder' && plan.slot80 === 'dodam' ? 'rang' : plan.slot80 };
  else plan.experiment = null;
  // v0.20 깊은 밤: 그 밤에서 새벽을 한 번 맞았을 때만(튜토리얼은 언제나 보통). 시작 선물: 그 캐릭터에게 고른 해금 장비.
  const charId = plan.experiment === 'weaver' ? 'daol' : plan.experiment === 'builder' ? 'dodam' : 'pio';
  plan.difficulty = plan.difficulty === 'deep' && !plan.firstNight && isDeepUnlocked(profile, plan.night) ? 'deep' : 'normal';
  plan.startGift = plan.firstNight ? null : startGiftFor(profile, charId);
  const seed = overrides.seed ?? (Date.now() % 1000000) + profile.runs * 7919;
  const goldSeen = profile.records.goldReturns > 0 || Object.values(profile.gold).some(Boolean);
  // 질문 3 시험 장치: 결과 화면이 뜬 뒤 다음 출발까지 걸린 시간과 고른 길(얼굴 카드·밤 타일·다시 출동)을 직전 판 기록에 남긴다.
  const last = profile.history[profile.history.length - 1];
  if (last && resultShownAt && last.nextStartDelay === undefined) {
    last.nextStartDelay = Math.round(performance.now() - resultShownAt);
    last.startPath = overrides.startPath || 'title';
    last.pickedNight = plan.night;
    last.pickedExperiment = plan.experiment || null;
    last.pickedHook = last.hookNight ? last.hookNight === plan.night : null;
    saveProfile(store, profile);
  }
  resultShownAt = 0;
  // v0.21 판 밖 성장(훈련 · 특기 · 해방한 무기 · 봉인 차례 · 일어서기)을 그 캐릭터의 판 옵션으로(growth.metaFor → sim applyMeta)
  const meta = metaFor(profile, charId);
  state = startNight({ seed, night: plan.night, firstNight: plan.firstNight, event: plan.event, slot80: plan.slot80, firstVisit: plan.firstVisit, experiment: plan.experiment, difficulty: plan.difficulty, startGift: plan.startGift, codex: profile.gold, tipsSeen: profile.tips, goldSeen, runIndex: profile.runs, meta });
  audio.setNight?.(state.night.id, { deep: state.difficulty === 'deep' }); // v0.20 깊은 밤은 첫 음부터 어둡게
  scene = 'night';
  paused = false;
  accumulator = 0;
  answers = {};
  frameTimes.length = 0;
  ui.clearScreen();
  ui.hideCards();
  ui.showHud(true);
  ui.setRunSeals(meta.found); // v0.21 가방의 봉인 무기 줄(찾음 · 못 찾음, 못 찾은 전설은 그림자)
  input.setEnabled(true);
  renderer.setMode('night', state);
  audio.music(SCENE_MUSIC.night);
}

function pause(value) {
  if (scene !== 'night' || !state || state.phase === 'ended') return;
  paused = value;
  input.reset();
  root.classList.toggle('paused', paused);
  // 일시정지 중에는 음악을 끄지 않고 낮게 걸러 들려준다(탭 숨김일 때만 오디오 전체를 멈춘다).
  if (paused) {
    ui.showPause(profile.settings);
    audio.setFocus(true);
  } else {
    ui.clearScreen();
    audio.resume();
    audio.setFocus(state.phase === 'cards' || state.phase === 'chest');
  }
}

function pickCard(id) {
  if (!state || state.phase !== 'cards' || paused) return;
  chooseCard(state, id);
  route(drainEvents(state));
  ui.hideCards();
  if (state.phase === 'cards') ui.showCards(state.cards.offer);
}

// 화면에 주는 HUD. v0.22 코어 nightHud의 막 막대 칸 hud.night { act, acts, actProgress, bossAlive }가 옛 hud.night { id, name }을
// 통째로 덮어써(sim.hudSnapshot이 nightHud를 뒤에 펼친다) 밤 이름표 · 밤 보스 그림이 밤을 잃었다. 설계 §12.3대로 같은 칸에 다시 얹는다
// (코어가 id · name을 함께 주게 되면 그대로 지나간다)
function hudFor(st) {
  const hud = hudSnapshot(st);
  const bar = hud.night && typeof hud.night === 'object' ? hud.night : null;
  hud.night = { id: st.night.id, name: st.night.name, ...bar };
  return hud;
}

// ── v0.22 테스트·캡처 도우미(__afterlight.debug.winAct · toBoss) ──
// 막은 그 막 보스가 쓰러져야 넘어가고 시간으로는 넘어가지 않는다(Core-A). 그래서 시간 건너뛰기만으로는 2막 · 3막 · 장수풍뎅이에 닿지 않는다.
const DEBUG_ACT_BOSS = Object.freeze({ 1: 'kingBurr', 2: 'queenSpider' });

// 카드 · 상자 창이 열려 있으면 첫 카드를 고르거나 상자를 받는다(닫았으면 true)
function debugCloseWindow() {
  if (state.phase === 'cards' && state.cards.offer && state.cards.offer.length) {
    pickCard(state.cards.offer[0].id);
    return true;
  }
  if (state.phase === 'chest') {
    claimChest(state);
    route(drainEvents(state));
    return true;
  }
  return false;
}

// 지금 막의 보스를 쓰러뜨려 다음 막으로 간다. 보스가 아직 없으면 그 막 보스(1막 왕밤송이 · 2막 왕거미)를 불러 막 보스로 무장시키고
// (armActBoss: 껍데기 · 우리, 왕밤송이 우리의 모루 · 왕거미 우리의 랑) 등대 폭발(burst)로 쓰러뜨린다. 장면표의 그 중간 보스 차례(예고 · 등장)는
// 지난 것으로 적어 다음 막에 또 오지 않게 한다. 쓰러지면 코어가 다음 걸음들에 우리를 열고(붙잡힌 사람) 막을 넘긴다(actChange · 숨 고르기 ·
// 막 선물). 막이 바뀌거나 카드 · 상자 창이 열리면 멈춘다(창은 부른 쪽이 닫는다). 판이 'playing'일 때만, 3막(장수풍뎅이) · 막이 없는 밤(나루)은 null
function debugWinAct() {
  if (!state || scene !== 'night' || !state.night.acts || state.phase !== 'playing') return null;
  const n = state.act || 1;
  const kind = DEBUG_ACT_BOSS[n];
  if (!kind) return null;
  const director = state.director;
  let boss = state.actBoss ? director.actBossRef : null;
  if (!boss) {
    const list = (state.night.beats && state.night.beats.midbosses) || [];
    const index = list.findIndex(item => item.kind === kind);
    if (director.beat && index >= 0) {
      director.beat.midbossWarnIndex = Math.max(director.beat.midbossWarnIndex, index + 1);
      director.beat.midbossSpawnIndex = Math.max(director.beat.midbossSpawnIndex, index + 1);
    }
    boss = spawnMidboss(state, kind);
    armActBoss(state, boss);
  }
  if (!boss.dead) killEnemy(state, boss, 'burst');
  route(drainEvents(state));
  for (let i = 0; i < 60 && scene === 'night' && state.act === n && state.phase === 'playing'; i++) {
    stepNight(state, STEP, { x: 0, y: 0 });
    route(drainEvents(state));
  }
  ui.updateHud(hudFor(state));
  return { act: state.act, t: state.t };
}

// 1 · 2막을 넘기고(사이의 막 선물 · 레벨업 창은 첫 카드, 상자는 받기) 3막에서 장수풍뎅이를 부른다(spawnBoss + armActBoss, 보스 예고는
// 지난 것으로). 남은 창도 닫아 보스가 있는 판(phase 'playing')으로 돌려준다. 막이 없는 밤(나루) · 판이 끝났으면 null
function debugToBoss() {
  if (!state || scene !== 'night' || !state.night.acts) return null;
  const last = state.night.acts.length;
  const live = () => scene === 'night' && ['playing', 'cards', 'chest'].includes(state.phase);
  for (let guard = 0; guard < 200 && live() && (state.act || 1) < last; guard++) {
    if (debugCloseWindow()) continue;
    if (!debugWinAct()) break;
  }
  if (!live() || (state.act || 1) < last) return null;
  if (!state.boss) {
    state.director.bossWarned = true;
    spawnBoss(state);
    armActBoss(state, state.boss);
    route(drainEvents(state));
  }
  for (let i = 0; i < 240 && live() && (state.phase !== 'playing' || state.cards.pendingLevels > 0 || state.cards.pendingGold > 0); i++) {
    if (debugCloseWindow()) continue;
    stepNight(state, STEP, { x: 0, y: 0 });
    route(drainEvents(state));
  }
  ui.updateHud(hudFor(state));
  return { act: state.act, t: state.t, boss: state.boss ? state.boss.type : null };
}

function endRun() {
  const summary = runSummary(state);
  lastSummary = summary;
  const result = applyRun(profile, summary);
  profile = result.profile;
  saveProfile(store, profile);
  scene = 'result';
  input.setEnabled(false);
  ui.hideCards();
  ui.showHud(false);
  // 새벽이면 주민들이 등대 앞에 모여 손을 흔드는 장면을 잠시 보여 준 뒤 결과를 띄운다.
  const runToken = ++resultToken;
  const show = () => {
    if (scene !== 'result' || runToken !== resultToken) return;
    resultShownAt = performance.now();
    const entry = profile.history[profile.history.length - 1];
    if (entry && result.faceCard) {
      entry.hookNight = result.faceCard.night;
      saveProfile(store, profile);
    }
    ui.showResult(summary, result.lines, answers, result.village, result);
    if (result.unlockedNow) playCue(audio, { type: 'nightUnlocked', id: result.unlockedNow.id }, state);
  };
  setTimeout(show, summary.result === 'dawn' ? 2400 : 700);
  audio.music(SCENE_MUSIC.result, 1.6);
}

// v0.20 진동(햅틱): 짧게, 큰 순간만. 설정에서 끌 수 있고, 막힌 환경(아티팩트 iframe 등)에서는 조용히 넘어간다.
const HAPTIC = Object.freeze({ playerHit: 45, levelUp: 18, chestOpened: [25, 40, 25], evolved: [30, 50, 60], bossDefeated: [60, 40, 90], midbossKilled: [40, 30, 60], lighthouseLow: [80, 60, 80], missionDone: [20, 30, 20], train: [18, 30, 28], unseal: [30, 40, 70], forge: [20, 30, 60], sealBanked: [25, 35, 45], revive: [60, 40, 80] });
let hapticAt = 0;
function haptic(event) {
  const pattern = HAPTIC[event.type];
  if (!pattern || !profile.settings.vibrate || !navigator.vibrate) return;
  const now = performance.now();
  if (event.type === 'playerHit' && now - hapticAt < 250) return;
  hapticAt = now;
  try {
    navigator.vibrate(pattern);
  } catch {
    // iframe 권한 정책 등으로 막히면 무시
  }
}

// 사건 → 연출(renderer) · 소리(audio/cues.js) · UI
function route(events) {
  for (const event of events) {
    renderer.handleEvent(event, state);
    playCue(audio, event, state);
    if (event.type === 'bankResult') ui.bankBanner?.(event);
    if (event.type === 'cardsOffered') ui.showCards(state.cards.offer, { rerolls: state.cards.rerolls });
    haptic(event);
    ui.handleEvent?.(event); // v0.19 경고 띠(우두머리·중간 보스·등대 위험·물결 등)
  }
}

function frame(now) {
  if (lastFrame === null) lastFrame = now;
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  fps.frames += 1;
  fps.elapsed += dt;
  if (fps.elapsed >= 0.5) {
    fps.value = Math.round(fps.frames / fps.elapsed);
    fps.samples.push(fps.value);
    if (fps.samples.length > 240) fps.samples.shift();
    fps.frames = 0;
    fps.elapsed = 0;
  }
  const simStart = performance.now();
  if (scene === 'night' && state && !paused) {
    frameTimes.push(dt * 1000);
    if (frameTimes.length > 3600) frameTimes.shift();
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 6) {
      let move = autoBot ? autoBot.input(state) : input.vector();
      // 스침 불꽃: 엄지를 뗀 순간은 그다음 한 걸음에만 싣는다(카드 고르는 중이면 코어가 무시한다).
      if (!autoBot && input.consumeRelease()) move = { ...move, released: true };
      if (autoBot && autoCards && state.phase === 'cards') pickCard(autoBot.pickCard(state));
      if (autoBot && autoCards && state.phase === 'chest') claimChest(state); // v0.19 봇은 상자를 바로 받는다
      snapshotPositions(state); // v0.19 렌더 보간용 이전 위치
      stepNight(state, STEP, move);
      route(drainEvents(state));
      accumulator -= STEP;
      steps++;
      if (state.phase === 'ended') break;
    }
    if (steps === 6) accumulator = 0;
    const hud = hudFor(state);
    ui.updateHud(hud);
    // v0.19 적응형 배경음: 판 긴장도(고요·평소·물결·우두머리/등대 위험·중간 보스)에 맞춰 과수원 층을 켜고 끈다
    const mood = musicIntensity(hud);
    audio.setIntensity(mood.level, mood);
    if (state.phase === 'ended') endRun();
  }
  fps.simMs = fps.simMs * 0.95 + (performance.now() - simStart) * 0.05;
  const shake = profile.settings.shake;
  if (!shake) renderer.camera.trauma = 0;
  const renderStart = performance.now();
  // v0.19 렌더 보간: 계산 걸음 사이(남은 누적/STEP)만큼 이전 위치 쪽으로 옮겨 그린다(90·120Hz 화면에서 덜컥거림 제거)
  const interpOn = scene === 'night' && state && !paused;
  if (interpOn) applyInterpolation(state, accumulator / STEP);
  // v0.21 마을 화면은 불투명하게 화면을 덮고 자기 그림(마을 그림 칸)을 그리므로, 그동안 큰 캔버스는 쉰다(저사양 폰 배터리·열)
  if (scene !== 'village') {
    renderer.render(scene === 'night' || scene === 'result' ? state : null, paused ? 0 : dt, {
      stick: scene === 'night' ? input.stick : null,
      villageLit: profile.windows,
      nightWindows: profile.ferryWindows || 0,
      villagers: villageVillagers(),
      reduceMotion: !profile.settings.shake || Boolean(reducedMotionQuery && reducedMotionQuery.matches),
    });
  }
  if (interpOn) restoreInterpolation();
  const renderMs = performance.now() - renderStart;
  fps.renderMs = fps.renderMs * 0.95 + renderMs * 0.05;
  tuneQuality(dt, renderMs + fps.simMs);
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (scene === 'night' && !paused) pause(true);
    audio.suspend();
  } else if (!paused) {
    audio.resume();
  }
});
addEventListener('keydown', event => {
  if (event.code === 'Escape' && scene === 'night') pause(!paused);
  if (state?.phase === 'cards' && !paused && /^Digit[1-3]$/.test(event.code)) {
    const index = Number(event.code.slice(5)) - 1;
    const card = state.cards.offer?.[index];
    if (card && !ui.pressCard(index)) pickCard(card.id);
  }
});

showTitle();
requestAnimationFrame(frame);

globalThis.__afterlight = {
  get state() { return state; },
  get scene() { return scene; },
  get profile() { return profile; },
  hud: () => (state ? hudSnapshot(state) : null),
  summary: () => (state ? runSummary(state) : null),
  audio: () => audio.status(),
  fps: () => ({ ...fps, samples: fps.samples.slice(-20) }),
  render: () => renderer.stats(),
  // 테스트용: {night, event, firstNight, slot80, seed}로 판을 강제할 수 있다(생략하면 프로필 계획).
  start: (options = {}) => startRun(options),
  plan: (night = null) => planRun(profile, night),
  title: () => showTitle(),
  // v0.21 테스트·화면 검토용: 마을 화면을 바로 연다(시작 화면의 "마을" 단추와 같은 길)
  village: () => { showTitle(); ui.showVillage(profile); return ui.villageOpen(); },
  pause: value => pause(value),
  setInput: vector => input.setOverride(vector),
  card: index => { const card = state?.cards.offer?.[index]; if (card) pickCard(card.id); return card?.id || null; },
  // 테스트용: 봇이 입력을 대신한다(상태 주입 없이 같은 입력 경로).
  autoplay: (name = 'balanced', options = {}) => { autoBot = name ? createBot(STRATEGIES[name]) : null; autoCards = options.cards !== false; },
  // 테스트용: 시간을 빠르게 진행(입력 경로 동일, 렌더 생략)
  fastForward: seconds => {
    if (!state) return null;
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps && state.phase !== 'ended'; i++) {
      const move = autoBot ? autoBot.input(state) : input.vector();
      if (state.phase === 'cards') {
        if (autoBot && autoCards) pickCard(autoBot.pickCard(state));
        else break;
      }
      if (state.phase === 'chest') {
        if (autoBot && autoCards) claimChest(state);
        else break;
      }
      stepNight(state, STEP, move);
      route(drainEvents(state));
    }
    ui.updateHud(hudFor(state));
    if (state.phase === 'ended' && scene === 'night') endRun();
    return hudSnapshot(state);
  },
  debug: {
    // 금빛 창을 바로 연다(UI·아트 캡처용).
    offerGold: (named = ['dodam']) => {
      if (!state || !forceGoldWindow(state, { named, kidsAll: false })) return false;
      route(drainEvents(state));
      return state.cards.offer.map(card => card.id);
    },
    // 배너 미리보기(UI 캡처용): bankResult 사건 모양의 객체를 그대로 넘긴다.
    banner: event => ui.bankBanner?.(event),
    // t초(절대 시각)까지 렌더 없이 진행한다.
    jump: t => (state ? globalThis.__afterlight.fastForward(Math.max(0, t - state.t)) : null),
    // v0.22: 지금 막 보스를 쓰러뜨려 다음 막으로(보스가 없으면 불러서) → { act, t } | null. 막은 시간으로 넘어가지 않는다
    winAct: () => debugWinAct(),
    // v0.22: 1 · 2막을 넘기고 3막에서 장수풍뎅이를 부른다(사이의 창은 첫 카드 · 상자 받기) → { act, t, boss } | null
    toBoss: () => debugToBoss(),
  },
  resetProfile: () => { profile = loadProfile({ getItem: () => null }); saveProfile(store, profile); showTitle(); },
  // 캡처·측정용: 렌더 배율을 고정한다(인자 없으면 자동 조절로 되돌림).
  lockQuality: dpr => { quality.locked = Boolean(dpr); quality.dpr = dpr ? Math.min(2, dpr) : quality.max; resize(); return quality.dpr; },
  quality: () => ({ ...quality }),
};
