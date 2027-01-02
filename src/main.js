// 진입점: 고정 간격(1/60초) 시뮬레이션, 사건 → 소리·연출·UI 연결, 저장, 수명주기(탭 숨김 자동 일시정지).
// window.__afterlight는 브라우저 테스트·화면 검토용 조작 창구다(게임 상태를 직접 바꾸지 않고 같은 입력 경로를 쓴다).
import { gainPower } from './core/embers.js';
import { startArena, startNight, stepNight, drainEvents, chooseCard, hudSnapshot, runSummary, skipDawn, forceGoldWindow, claimChest, declineFuse, rerollCards, STEP, characterOf } from './core/sim.js';
import { snapshotPositions, applyInterpolation, restoreInterpolation } from './core/interp.js';
import { createBot, STRATEGIES } from './core/bot.js';
import { createRenderer } from './render/renderer.js';
import { createQuality } from './render/quality.js';
import { createAudio } from './audio/audio.js';
import { playCue, SCENE_MUSIC, musicIntensity } from './audio/cues.js';
import { createInput } from './input.js';
import { createUI } from './ui/ui.js';
import { loadProfile, saveProfile, applyRun, planRun, isUnlocked, stepOpen, selectNight, emberOptions, draftOptions, clearRefund } from './save.js';
import { BOSSES, GAME_VERSION, START_SHOP } from './core/config.js';
import { KIT_EVOLVED, KIT_WEAPON_BY_ID } from './core/kit.js';
import { stepInfo } from './core/difficulty.js';
import { metaFor, buyTraining, buyWeapon, buyEvo, forgeWeapon, buyStartItems } from './growth.js';
// v0.22 테스트·캡처 도우미(debug.winAct · toBoss)가 막 보스를 부르고 쓰러뜨린다(코어 함수 그대로)
import { spawnMidboss } from './core/midboss.js';
import { spawnEnemy } from './core/enemies.js';
import { killEnemy } from './core/damage.js';
import { spawnBoss } from './core/boss.js';
import { armActBoss } from './core/director.js';
// v0.23 「친절한 밤」: 처음 보는 것(코어는 사건 meet만, 멈춤 · 카드는 여기) · 지금 할 일 · 안내 줄 고르기 · 판 기록 저장
import { meetTarget, meetEnemyKey } from './core/meet.js';
import { VOYAGE, VOYAGE_STAGES } from './core/voyageTable.js';
import { objectiveFor, objectivePace, createObjectivePace } from './core/objective.js';
import { createHintPace, hintPaceWatch, hintPaceAt } from './core/hintPace.js';
import { UI_MEET_CARDS, UI_MEET_POPUP, uiMeetRead, uiMeetWrite, uiMeetBlank } from './ui/meetCards.js';
import { uiRunLogsRead, uiRunLogsWrite, uiRunLogsAdd, uiRunLogFind, uiRunLogHistory, uiRunLogFromHistory, uiRunLogText } from './ui/runLog.js';
import { uiStoryAll, uiStoryQueue, uiStoryRead, uiStoryWrite } from './ui/storyText.js';
import { heroSheetsReady } from './render/heroSheet.js';
import { createGuide } from './guidePlay.js';

// 얼굴 그림은 한 번 구워 계속 쓰므로, 인물 그림을 다 받은 뒤에 화면을 만든다
await heroSheetsReady;

const root = document.querySelector('#app');
// 아티팩트 조각에 class가 빠져도 크기 규칙이 적용되게 한다(QA D1).
root.classList.add('app');
root.innerHTML = '<canvas class="stage" id="stage" aria-label="게임 화면"></canvas>';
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
// ── v0.23 처음 보는 것 카드(지시서 §2): 코어가 판에서 처음 만난 것마다 사건 meet을 내면, 프로필에 본 적이 없을 때 판을 멈추고 카드를 띄운다.
// 본 카드 · 켜기/끄기는 프로필과 따로 둔 열쇠(meetCards.js). 봇(autoplay) · 빨리 감기(fastForward) · 디버그 도우미 동안은 카드 없이 흐른다(muted).
// 카드 사이는 판 시간 MEET_GAP초, 판이 열리고 MEET_FROM초 뒤부터, 한꺼번에 여럿이면 MEET_BATCH장까지 차례로("1/2").
// v0.24(오너 테스트 #5): 판을 멈추는 카드는 특수몹 여섯(UI_MEET_POPUP)만. 보스 · 규칙 · 물건 · 사건 카드는 도감에만 있다
let meetData = uiMeetRead(store);
// 본 이야기 토막(ui/storyText.js, 프로필과 따로 저장): 처음 켰을 때 · 그 밤(마을 · 단계)으로 처음 출동할 때 · 처음 깼을 때 한 번씩 열린다
let storySeen = uiStoryRead(store);
// 보일 토막이 있으면 보인 뒤에, 없으면 바로 next(). 밖에서 닫았으면(finished null) 이어 가지 않는다
function withStory(when, { night, step }, mode, next) {
  const chapters = uiStoryQueue(when, step, storySeen, night);
  if (!chapters.length) {
    next(true);
    return;
  }
  ui.showStory(chapters, mode, finished => {
    for (const id of chapters) storySeen[id] = true;
    uiStoryWrite(store, storySeen);
    if (finished !== null) next(finished);
  });
}
const meet = { queue: [], batch: [], index: 0, open: null, lastAt: -Infinity, muted: 0 };
const MEET_GAP = 6;
const MEET_FROM = 1.2;
const MEET_BATCH = 2;
// 대상이 지금 안 보이면(쓰러졌거나 지나감) 같은 열쇠의 것이 화면에 들 때까지 이만큼(판 시간 초) 기다리고, 넘으면 버린다(본 것으로 치지 않는다)
const MEET_KEEP = 30;
// v0.23 지금 할 일(core/objective.js) · 안내 줄 고르기(core/hintPace.js): 판마다 새로(startRun)
// v0.24 렌더러가 보스를 담을 때 쓰는 위쪽 HUD 높이(CSS px, ui.hudBottom)
let hudInset = 0;
let hudInsetTick = 0;
let notesInset = 0;
let objMemo = createObjectivePace();
let hintPace = createHintPace();
// v0.32 밤 소개(ui/stepIntro.js): 마을이나 단계가 바뀌었거나 그 땅이 덜 칠해졌으면 출동 앞에 띄우고, 그동안 땅을 칠한다
const INTRO_MS = 2600; // 읽을 틈. 누르면 INTRO_TAP만 지나도 넘어간다
const INTRO_TAP = 400;
const INTRO_CUE = { wind: { type: 'windWarn', dx: 1 }, star: { type: 'starFall', dur: 1.2 }, dim: { type: 'batWarn', dur: 1.2 }, moon: { type: 'cineEyes' } };
let introSeen = 'orchard-1';
let intro = null; // { id, night, at, tapped, go }
function withIntro({ night, step }, go) {
  const { id } = stepInfo({ step });
  const node = `${night}-${step}`;
  if (!profile.tutorialDone || (renderer.prepare(0, id, night) && (node === 'orchard-1' || introSeen === node))) {
    go();
    return;
  }
  introSeen = node;
  audio.unlock();
  audio.play('ui');
  if (INTRO_CUE[id]) playCue(audio, INTRO_CUE[id], null);
  intro = { id, night, at: performance.now(), tapped: false, go };
  scene = 'intro';
  ui.clearScreen();
  ui.showStepIntro({ night, step }, () => { if (intro) intro.tapped = true; });
}
function introTick() {
  const ready = renderer.prepare(12, intro.id, intro.night);
  if (!ready || performance.now() - intro.at < (intro.tapped ? INTRO_TAP : INTRO_MS)) return;
  const { go } = intro;
  intro = null;
  go(); // startRun이 화면을 바꾼 뒤에 소개를 걷는다(까만 틈이 보이지 않게)
  ui.hideStepIntro();
}
// v0.23 판 기록 저장(runLog.js): 결과 화면을 닫아도 기록 화면 · 다시 연 결과에서 복사한다
let runLogs = uiRunLogsRead(store);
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
let arena = null; // v0.36 시험장에 든 것 { char, weapon, el, star, awake, from }
let scene = 'title'; // title | village | night | result
let paused = false;
let accumulator = 0;
let lastFrame = null; // 첫 프레임에서 정한다(번들 해석 시간만큼 시계가 어긋나지 않게)
let lastSummary = null;
let resultShownAt = 0;
let resultToken = 0;
let autoBot = null;
let autoCards = true;
const fps = { frames: 0, elapsed: 0, value: 60, samples: [], renderMs: 0, simMs: 0, lastRender: 0 };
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
  // v0.27 opts.step: 스테이지 단계 1~5(열린 데까지)
  // v0.31 그 단계로 처음 출동하면 이야기 한 토막을 먼저 보인다(건너뛰어도 출동한다)
  onStart: (night, path, experiment, opts = {}) => {
    const startPath = path || (scene === 'result' ? 'retry' : 'title');
    const id = profile.tutorialDone && isUnlocked(profile, night || profile.night) ? night || profile.night : 'orchard';
    const at = { night: id, step: profile.tutorialDone ? Math.min(Number(opts.step) || profile.steps[id].sel, stepOpen(profile, id)) : 1 };
    withStory('start', at, 'start', () => withIntro(at, () => startRun({ night: id, startPath, experiment: experiment || undefined, step: opts.step || undefined, items: opts.items && opts.items.length ? opts.items : undefined })));
  },
  storySeen: () => storySeen,
  guideSeen: () => guide.seen(),
  stepBest: id => (profile.steps[id] ? profile.steps[id].best : 0),
  // v0.22 PM: 설명서의 "첫 판 안내 다시 하기"(튜토리얼을 마친 프로필). 진짜 첫 판과 같은 계획으로 피오 첫 판(firstNight)을 연다.
  // 키운 힘(meta)·엽전·기록은 보통 판처럼 이어진다(첫 판 안내 6단계를 다시 보는 길: 오너 테스트 #4)
  onReplayTutorial: () => { if (scene === 'title') startRun({ firstNight: true, slot80: 'dodam', startPath: 'tutorial' }); },
  // 시작 화면에서 고른 캐릭터: 판에서 쓸 그림을 미리 굽는다
  onTitleChar: char => renderer.setTitleHero(char),
  // v0.27 단계 · v0.33 마을 고르기(시작 화면 길판): 고른 밤을 저장한다
  onStep: (night, step) => {
    selectNight(profile, night, step);
    saveProfile(store, profile);
    titleStep();
  },
  onPause: () => pause(true),
  onResume: () => pause(false),
  // 실험 판에서 "처음부터"는 같은 실험으로 다시 시작한다(UI 팀 보고: 보통 밤으로 바뀌던 결함).
  // v0.32 시작한 지 얼마 안 됐으면(START_SHOP.keep) 산 시작 아이템을 그대로 들고 다시 시작한다
  onRestart: () => startRun({ ...(state && state.experiment ? { experiment: state.experiment } : {}), ...(state && !state.firstNight ? { night: state.night.id, step: state.step } : {}), ...(state && state.t < START_SHOP.keep && state.stats.startItems ? { held: state.stats.startItems } : {}) }),
  onQuit: () => showTitle(),
  onCard: id => pickCard(id),
  // v0.28 진화 창 "나중에": 원 밖으로 나갔다 오면 다시 묻는다
  onFuseLater: () => {
    if (!state || paused || !declineFuse(state)) return;
    route(drainEvents(state));
    ui.hideCards();
  },
  // v0.20 결과 화면 소리: UI가 랭크 도장이 닿을 때 { type: 'rankReveal', grade, delay? }, 새 도전 과제 알림 때 { type: 'achievementUnlocked', count }
  // v0.21 마을: 훈련 { type: 'train', id, level } · 무기 사기 { type: 'unseal', char, weapon, legend } — 소리와 함께 진동(HAPTIC)
  playCue: event => {
    playCue(audio, event, state);
    haptic(event);
  },
  // ── v0.21 마을(판 밖 성장, growth.js 계약 §10.3): 사는 일은 순수 함수가 새 프로필을 돌려주고, 여기서 바꿔 끼우고 저장한다 ──
  onTrain: id => commitGrowth(buyTraining(profile, id)),
  // v0.36 대장간에서 사기: 무기 · 한 판에 진화할 수 있는 수
  onBuyWeapon: (char, id) => commitGrowth(buyWeapon(profile, char, id)),
  onBuyEvo: () => commitGrowth(buyEvo(profile)),
  // v0.36 시험장: 시작 화면 · 대장간의 무기 창에서 연다. weapon을 주고 나가면 대장간의 그 무기 창으로 간다
  onArena: pick => openArena(pick),
  onArenaPick: change => swapArena(change),
  onArenaLeave: weapon => leaveArena(weapon || null),
  // v0.22 대장간 강화 ★(설계 §6): { ok, profile, star, cost, reason }. 소리 cue('forge')는 마을 화면이 보낸다
  onForge: (char, id) => commitGrowth(forgeWeapon(profile, char, id)),
  // 처음 안내(마을 첫 방문 · 대장간 첫 인사)는 한 번만: profile.meta.seen[key]
  onSeen: key => {
    if (key === 'refund') { // v0.28 돌려준 엽전 안내를 봤다
      profile = clearRefund(profile);
      saveProfile(store, profile);
      return;
    }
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
    ui.showCards(state.cards.offer, cardWindowOpts());
  },
  // v0.19 상자 "받기": 상자 창은 hud.phase === 'chest'를 보고 UI가 스스로 연다. 받은 뒤 밀린 카드 창이 바로 열릴 수 있다.
  claimChest: () => {
    if (!state || state.phase !== 'chest' || paused) return;
    claimChest(state);
    route(drainEvents(state));
  },
  onToggle: (key, value) => {
    // v0.23 처음 보는 것 설명은 프로필 설정이 아니라 카드 저장(meetCards.js)에 둔다(프로필 정규화가 모르는 칸을 지운다)
    if (key === 'meet') {
      meetSetOn(Boolean(value));
      return;
    }
    if (key === 'guide') { // v0.40 처음 겪는 공격의 안내(guidePlay.js가 저장한다)
      guide.setOn(Boolean(value));
      return;
    }
    profile.settings[key] = value;
    if (key === 'music') audio.setMusic(value);
    if (key === 'sfx') audio.setSfx(value);
    if (key === 'numbers') renderer.setHitNumbers(value);
    saveProfile(store, profile);
  },
  // 기록 복사: 마지막 판 요약 + 최근 판 기록(판마다 시작 경로·다음 출발까지 시간). 마지막에 한 번만 복사해도 세션 전체가 남는다.
  // v0.23: 판이 끝날 때 저장해 둔 그 판 기록(없으면 지금 만든다)을 펼친다. history는 최근 12판 짧은 꼴(runLog.js). 머리 두 칸은 옛 꼴 그대로
  getLog: () => JSON.stringify({ game: 'afterlight-caravan', version: GAME_VERSION, ...currentRunLog() }, null, 1),
  // v0.23 기록 화면 · 다시 연 결과의 복사: 그 판(at) 저장 기록, 없으면(옛 판) 그 판 history 항목과 최근 12판 짧은 꼴로 같은 꼴
  getRunLog: at => {
    const saved = uiRunLogFind(runLogs, at);
    if (saved) return uiRunLogText(saved);
    const entry = profile.history.find(item => item && item.at === at);
    return entry ? uiRunLogText(uiRunLogFromHistory(profile, entry, deviceInfo())) : null;
  },
  // v0.23 처음 보는 것: "알겠어"(다음 카드 또는 판으로) · 도감이 읽는 본 카드 · 켜짐
  onMeetDone: key => meetDone(key),
  meetSeen: () => ({ ...meetData.seen }),
  meetOn: () => meetData.on,
});

// v0.23 판 기록(복사 글): 결과 화면 복사와 같은 꼴. 판이 끝날 때 저장한다(endRun)
const deviceInfo = () => ({ screen: `${innerWidth}x${innerHeight}@${devicePixelRatio}`, ua: navigator.userAgent });
// 마지막 판(결과 화면의 판) 기록: 저장해 둔 것, 없으면 지금 만든다
function currentRunLog() {
  const entry = profile.history[profile.history.length - 1];
  return (entry && uiRunLogFind(runLogs, entry.at)) || buildRunLog();
}
function buildRunLog() {
  return { game: 'afterlight-caravan', version: GAME_VERSION, summary: lastSummary, history: uiRunLogHistory(profile.history), nights: profile.nights, frames: frameStats(), quality: { dpr: quality.dpr, max: quality.max, log: quality.log.map(row => row.join(' ')) }, ...deviceInfo() };
}

if (!profile.runs && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) profile.settings.shake = false;
// v0.22 렌더 옵션 reduceMotion(Art: 절정 카메라 기울이기 폭을 줄인다): 화면 흔들림을 껐거나 기기의 동작 줄이기가 켜져 있으면 true.
// 기기 설정은 판 중에 바뀌어도 바로 따른다(MediaQueryList.matches를 매 프레임 읽는다)
const reducedMotionQuery = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
audio.setMusic(profile.settings.music);
audio.setSfx(profile.settings.sfx);
renderer.setHitNumbers(profile.settings.numbers);

// 적응형 해상도(render/quality.js): 1.5배에서 시작해 여유가 있으면 2배까지 올린다
const quality = createQuality(Math.min(2, devicePixelRatio || 1));

// v0.31 펼친 폴드(오너 기기 749×702): 화면 요소는 가운데 560 안에 두고, 판 그림은 화면 폭을 다 쓴다. 예전에는 양옆 95px이 검게 비고 터치도 안 먹었다.
// 옆으로 긴 PC 창에서는 세로의 1.07배까지만 넓힌다: 더 넓으면 적이 나오는 자리(주인공에게서 420~560)가 화면 안에 들어온다. --gut = 한쪽으로 더 나가는 폭
const VIEW_ASPECT = 1.07;
let viewGut = 0;
function resize() {
  const rect = root.getBoundingClientRect();
  const width = Math.max(rect.width, Math.min(innerWidth, rect.height * VIEW_ASPECT));
  viewGut = Math.max(0, (width - rect.width) / 2);
  root.style.setProperty('--gut', `${viewGut}px`);
  renderer.resize(Math.max(1, width), Math.max(1, rect.height), quality.dpr);
  if (arena) renderer.setLift(ui.arenaTop());
  meetReplace(); // v0.23 열린 처음 보는 것 카드의 고리 자리
}

function tuneQuality(dt, workMs) {
  if (quality.locked || scene !== 'night' || paused || meet.open || cineHolding()) return;
  if (quality.sample(dt, workMs)) resize();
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

function showTitle() {
  meetReset();
  cineReset();
  guide.reset();
  ui.hideVictory();
  scene = 'title';
  arena = null;
  renderer.setLift(0);
  intro = null;
  ui.hideStepIntro();
  paused = false;
  state = null;
  input.setEnabled(false);
  ui.showHud(false);
  ui.hideCards();
  ui.showTitle(profile);
  // 첫 이야기를 아직 안 봤으면 시작 화면 위에 연다. 첫 실행이면 끝 단추가 "출동"이라 바로 첫 판으로 가고, 이미 해 본 저장이면 "닫기"다
  if (!storySeen.intro && !ui.storyOpen()) withStory('title', { night: 'orchard', step: 0 }, profile.runs ? 'auto' : 'first', finished => { if (!profile.runs && finished && scene === 'title') startRun({ startPath: 'story' }); });
  renderer.setMode('title');
  titleStep();
  audio.music(SCENE_MUSIC.title);
}

// 시작 화면에서 고른 밤의 땅을 미리 칠해 둔다(마을마다, v0.32부터 단계마다도 땅이 다르다)
function titleStep() {
  const { night } = profile;
  const sel = Math.min(profile.steps[night].sel, stepOpen(profile, night));
  renderer.setTitleStep(stepInfo({ step: profile.tutorialDone ? sel : 1 }).id, night);
  audio.setNight?.(night);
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
  // v0.20 깊은 밤: 그 밤에서 새벽을 한 번 맞았을 때만(튜토리얼은 언제나 보통).
  const charId = plan.experiment === 'weaver' ? 'daol' : plan.experiment === 'builder' ? 'dodam' : 'pio';
  // v0.27 스테이지 단계: 고른 단계(열린 데까지). 조작 창구는 step을 그대로 줄 수 있다(plan.anyStep)
  const wanted = Number(plan.step) || (plan.difficulty === 'deep' ? 5 : profile.steps[plan.night]?.sel || 1);
  plan.step = plan.firstNight ? 1 : plan.anyStep ? wanted : Math.min(wanted, stepOpen(profile, plan.night));
  plan.difficulty = plan.step === 5 ? 'deep' : 'normal';
  // v0.32 시작 아이템: 담아 둔 것(items)의 값을 지금 치른다. held = 이미 값을 치른 것(멈춤의 "처음부터")
  let startItems = plan.firstNight ? null : plan.held || null;
  if (!plan.firstNight && !startItems && plan.items) {
    const paid = commitGrowth(buyStartItems(profile, plan.items));
    if (paid.ok) startItems = paid.ids;
  }
  const seed = overrides.seed ?? (Date.now() % 1000000) + profile.runs * 7919;
  const goldSeen = profile.records.goldReturns > 0 || Object.values(profile.gold).some(Boolean);
  // 질문 3 시험 장치: 결과 화면이 뜬 뒤 다음 출발까지 걸린 시간과 고른 길(얼굴 카드·밤 타일·다시 출동)을 직전 판 기록에 남긴다.
  const last = profile.history[profile.history.length - 1];
  if (last && resultShownAt && last.nextStartDelay === undefined) {
    last.nextStartDelay = Math.round(performance.now() - resultShownAt);
    last.startPath = overrides.startPath || 'title';
    last.pickedNight = plan.night;
    last.pickedExperiment = plan.experiment || null;
    saveProfile(store, profile);
  }
  resultShownAt = 0;
  // v0.21 판 밖 성장(훈련 · 특기 · 해방한 무기 · 봉인 차례 · 일어서기)을 그 캐릭터의 판 옵션으로(growth.metaFor → sim applyMeta)
  const meta = metaFor(profile, charId);
  state = startNight({ seed, night: plan.night, firstNight: plan.firstNight, event: plan.event, slot80: plan.slot80, firstVisit: plan.firstVisit, experiment: plan.experiment, difficulty: plan.difficulty, step: plan.step, embers: plan.firstNight ? null : plan.embers !== undefined ? plan.embers : emberOptions(profile, plan.night), draft: plan.draft !== undefined ? plan.draft : draftOptions(profile, plan.night), forms: plan.forms !== undefined ? plan.forms : false, startItems, codex: profile.gold, tipsSeen: profile.tips, goldSeen, runIndex: profile.runs, meta });
  audio.setNight?.(state.night.id, { deep: state.difficulty === 'deep' }); // v0.20 깊은 밤은 첫 음부터 어둡게
  scene = 'night';
  paused = false;
  accumulator = 0;
  frameTimes.length = 0;
  // v0.23 판마다 새로: 처음 보는 것 줄 · 지금 할 일 · 안내 줄 고르기
  meetReset();
  cineReset(); // v0.27 보스 연출
  guide.reset();
  objMemo = createObjectivePace();
  hintPace = createHintPace();
  ui.closeStory(); // 이야기 창이 열려 있었으면 닫는다(본 것으로 적힌다)
  ui.clearScreen();
  ui.hideCards();
  ui.showHud(true);
  ui.setRunSeals(meta.found); // v0.21 가방의 봉인 무기 줄(찾음 · 못 찾음, 못 찾은 전설은 그림자)
  input.setEnabled(true);
  renderer.setMode('night', state);
  audio.music(SCENE_MUSIC.night);
}

// ── v0.36 시험장(core/arena.js, 화면 ui/arena.js): 무기와 진화를 바로 바꿔 들고 휘둘러 본다. 판 밖이라 기록 · 보상이 없다 ──
const ARENA_FIRST = Object.freeze({ pio: 'snipe', daol: 'coil', dodam: 'pylon' });
const arenaFits = (weapon, char) => { const def = KIT_WEAPON_BY_ID[weapon]; return Boolean(def) && def.chars.includes(char); };
function dressArena(prev) {
  const { char, weapon, el, star, awake } = arena;
  state = startArena({ char, weapon, el, star, awake, seed: 7, meta: metaFor(profile, char) }, prev);
  accumulator = 0;
  renderer.setMode('night', state);
}
function openArena(pick) {
  if (scene === 'night' || scene === 'intro') return;
  const wanted = pick.char || 'pio';
  const weapon = KIT_WEAPON_BY_ID[pick.weapon] ? pick.weapon : ARENA_FIRST[wanted]; // 고른 캐릭터의 무기부터 들고 선다
  const { chars } = KIT_WEAPON_BY_ID[weapon];
  arena = { weapon, char: arenaFits(weapon, wanted) ? wanted : chars[0], el: pick.el === undefined ? KIT_EVOLVED[weapon].show : pick.el, star: Number(pick.star) || 0, awake: Boolean(pick.awake), from: pick.from || 'title' };
  audio.unlock();
  audio.play('ui');
  meetReset();
  cineReset();
  guide.reset();
  ui.closeStory();
  ui.clearScreen();
  ui.hideCards();
  ui.showHud(false);
  // 과수원의 맑은 밤 땅이 덜 칠해졌으면(다른 단계를 골라 둔 채 왔다) 여기서 마저 칠한다
  renderer.prepare(4000, 'calm', 'orchard');
  scene = 'night';
  paused = false;
  frameTimes.length = 0;
  ui.showArena(profile, arena);
  renderer.setLift(ui.arenaTop()); // 고르는 판에 가리지 않은 곳의 가운데에 주인공이 선다
  dressArena(null);
  input.setEnabled(true);
  audio.setScene('title');
  audio.setNight?.('orchard', { deep: false });
  audio.music(SCENE_MUSIC.night);
  audio.setIntensity(2, { level: 2 });
}
function swapArena(change) {
  if (!arena || !state) return null;
  const next = { ...arena, ...change };
  if (!arenaFits(next.weapon, next.char)) [next.char] = KIT_WEAPON_BY_ID[next.weapon].chars;
  arena = next;
  audio.play('ui');
  dressArena(state);
  return arena;
}
function leaveArena(weapon) {
  if (!arena) return;
  const { from } = arena;
  const back = weapon || (from === 'forge' ? arena.weapon : null);
  arena = null;
  audio.play('ui');
  showTitle();
  if (back) ui.showForge(profile, back);
}

function pause(value) {
  if (scene !== 'night' || !state || state.phase === 'ended') return;
  paused = value;
  input.reset();
  if (arena) return; // 시험장에는 멈춤 화면이 없다(탭을 떠난 동안만 선다)
  root.classList.toggle('paused', paused);
  // 일시정지 중에는 음악을 끄지 않고 낮게 걸러 들려준다(탭 숨김일 때만 오디오 전체를 멈춘다).
  if (paused) {
    // v0.23 설정에 "처음 보는 적 안내"(카드 저장의 켜짐), v0.40 "처음 보는 공격 안내"
    ui.showPause({ ...profile.settings, meet: meetData.on, guide: guide.on() });
    audio.setFocus(true);
  } else {
    ui.clearScreen();
    audio.resume();
    audio.setFocus(state.phase === 'cards' || state.phase === 'chest' || Boolean(meet.open));
  }
}

// 카드 창에 넘기는 것: 남은 다시 뽑기 · v0.27 불씨 능력 창이면 어느 보스의 불씨인지, 몇 번째 창인지, 카드 그림 속 주인공
function cardWindowOpts() {
  const embers = state.embers;
  return {
    rerolls: state.cards.rerolls,
    level: state.level,
    from: state.cards.offerEmber && embers.queue.length ? embers.queue[0].from : null,
    n: embers.offers.length,
    char: state.experiment === 'weaver' ? 'daol' : state.experiment === 'builder' ? 'dodam' : 'pio',
    turtle: state.voyage ? { stage: state.voyage.stage, name: VOYAGE_STAGES[state.voyage.stage].name, parts: Object.keys(state.voyage.parts) } : null, // v0.38 거북의 장비 창
  };
}

function pickCard(id) {
  if (!state || state.phase !== 'cards' || paused) return;
  chooseCard(state, id);
  route(drainEvents(state));
  ui.hideCards();
  if (state.phase === 'cards') ui.showCards(state.cards.offer, cardWindowOpts());
}

// ── v0.23 처음 보는 것 카드(멈춤) ──
// 코어 사건 meet { key, x, y, ref, id, r } → 줄(queue). 'playing'이고 다른 창(레벨업 카드 · 상자 · 멈춤)이 없을 때 판을 멈추고 연다.
// 카드는 멈춘 화면의 진짜 대상을 가리킨다(meetTarget로 지금 자리를 다시 찾고, 카메라로 화면 자리를 잰다). 대상이 사라졌으면 건너뛴다(본 것으로 치지 않는다)
function meetOffer(event) {
  if (meet.muted || autoBot || !meetData.on || !event || !event.key) return;
  const card = UI_MEET_CARDS[event.key];
  if (!card || !UI_MEET_POPUP.includes(event.key) || meetData.seen[event.key]) return;
  if (meet.queue.some(item => item.key === event.key) || meet.batch.some(item => item.ev.key === event.key)) return;
  meet.queue.push(event);
}

// 대상의 화면 자리 { x, y, r, edge }(앱 안 CSS px). 화면 밖이면 가장자리에 붙이고 edge = 그쪽 각도. 못 찾으면 null
function meetSpot(ev) {
  if (!state || !ev) return null;
  if (ev.ref === 'dom') {
    const anchor = ui.meetAnchor(ev.key);
    if (anchor) return { ...anchor, edge: null, dom: true };
  }
  const target = meetTarget(state, ev);
  if (!target) return null;
  const rect = root.getBoundingClientRect();
  const width = rect.width || innerWidth;
  const height = rect.height || innerHeight;
  // 렌더러 카메라(마지막으로 그린 화면, 멈춘 동안은 움직이지 않는다) → 화면 자리(camera.worldToScreen과 같은 셈)
  const cam = renderer.camera;
  if (!cam || !(cam.zoom > 0)) return { x: width / 2, y: height / 2, r: 40, edge: null };
  const sx = (target.x - cam.x + (cam.offsetX || 0)) * cam.zoom + (cam.viewW * cam.zoom) / 2 - viewGut;
  const sy = (target.y - cam.y + (cam.offsetY || 0)) * cam.zoom + (cam.viewH * cam.zoom) / 2;
  // 화면 밖 · 위쪽 HUD 밑이면 화면 층(ui.placeMeet)이 가장자리 고리 + 화살표로 바꾼다
  return { x: sx, y: sy, r: Math.max(30, (target.r || 14) * cam.zoom + 16), edge: null, dom: false };
}

function meetReady() {
  return scene === 'night' && Boolean(state) && !paused && !meet.open && !cine.wait && !cineHolding() && !guide.busy() && meet.queue.length > 0 && state.phase === 'playing'
    && state.t >= MEET_FROM && !ui.cardsVisible() && !ui.chestVisible();
}

// 띄울 수 있으면 띄운다(true). 한꺼번에 여럿이면 들어온 차례
function meetTryOpen() {
  if (!meetReady()) return false;
  meet.queue = meet.queue.filter(ev => state.t - (ev.t ?? state.t) <= MEET_KEEP);
  if (!meet.queue.length) return false;
  if (state.t - meet.lastAt < MEET_GAP) return false;
  const order = meet.queue;
  // 판이 멈춰 있는 동안 대상은 움직이지 않으므로 한 번에 자리를 잰다. 지금 대상이 안 보이는 것은 줄에 남겨 기다린다("1/2" 수가 맞게)
  const batch = [];
  const rest = [];
  for (const ev of order) {
    const spot = batch.length < MEET_BATCH ? meetSpot(ev) : null;
    if (spot) batch.push({ ev, spot });
    else rest.push(ev);
  }
  if (!batch.length) return false;
  meet.queue = rest;
  meet.batch = batch;
  meet.index = 0;
  meetShow();
  return true;
}

function meetShow() {
  const item = meet.batch[meet.index];
  meet.open = item.ev;
  accumulator = 0;
  input.reset();
  ui.showMeet({ key: item.ev.key, char: characterOf(state), index: meet.index + 1, total: meet.batch.length, ...item.spot });
  audio.setFocus(true);
}

// "알겠어": 본 것으로 적고(프로필당 한 번) 다음 카드, 다 봤으면 판으로. 입력을 비운다(조이스틱이 눌린 채로 남지 않게)
function meetDone(key) {
  if (!meet.open || meet.open.key !== key) return;
  meetData.seen[key] = true;
  uiMeetWrite(store, meetData);
  input.reset();
  meet.index += 1;
  if (meet.index < meet.batch.length) meetShow();
  else meetClose();
}

function meetClose() {
  const was = Boolean(meet.open);
  meet.open = null;
  meet.batch = [];
  meet.index = 0;
  ui.hideMeet();
  accumulator = 0;
  if (state && was) {
    meet.lastAt = state.t;
    if (!paused) audio.setFocus(state.phase === 'cards' || state.phase === 'chest');
  }
}

// 판이 바뀌거나 끝날 때: 줄 · 열린 카드를 비운다(본 것은 그대로)
function meetReset() {
  meet.queue = [];
  meet.lastAt = -Infinity;
  meetClose();
}

function meetSetOn(on) {
  meetData.on = on;
  uiMeetWrite(store, meetData);
  if (!on) {
    meet.queue = [];
    if (meet.open) meetClose();
  }
}

// 화면 크기가 바뀌면 고리 · 카드 자리를 다시 잰다
function meetReplace() {
  if (!meet.open) return;
  const item = meet.batch[meet.index];
  const spot = item ? meetSpot(item.ev) : null;
  if (item && spot) {
    item.spot = spot;
    ui.placeMeet(spot);
  }
}

// 화면에 주는 HUD. v0.22 코어 nightHud의 막 막대 칸 hud.night { act, acts, actProgress, bossAlive }가 옛 hud.night { id, name }을
// 통째로 덮어써(sim.hudSnapshot이 nightHud를 뒤에 펼친다) 밤 이름표 · 밤 보스 그림이 밤을 잃었다. 설계 §12.3대로 같은 칸에 다시 얹는다
// (코어가 id · name을 함께 주게 되면 그대로 지나간다)
function hudFor(st) {
  const hud = hudSnapshot(st);
  const bar = hud.night && typeof hud.night === 'object' ? hud.night : null;
  hud.night = { id: st.night.id, name: st.night.name, ...bar };
  // v0.23 안내 줄: 코어 팁(state.tip, 마지막 것이 이긴다)을 고르기(hintPace)로 거른 것만 보인다(한 번 뜬 팁은 2.2초 남고 그사이 팁은 기다린다).
  // 첫 판 안내 단계 글(tutorial.hint)은 이 줄이 아니라 "지금 할 일" 줄로 옮겼다(objectiveFor 1순위)
  const tip = hintPaceAt(hintPace, st.t);
  hud.hint = tip ? tip.text : null;
  hud.hintSpeaker = tip ? tip.speaker || null : null;
  hud.hintTone = tip ? tip.tone || null : null;
  hud.objective = objectivePace(objMemo, objectiveFor(st), st.t);
  return hud;
}

// ── v0.22 테스트·캡처 도우미(__afterlight.debug.winAct · toBoss) ──
// 막은 그 막 보스가 쓰러져야 넘어가고 시간으로는 넘어가지 않는다(Core-A). 그래서 시간 건너뛰기만으로는 2막 · 3막 · 장수풍뎅이에 닿지 않는다.
const debugActBoss = n => (n < state.night.acts.length ? state.night.acts[n - 1].boss : null);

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
// 막 선물). 막이 바뀌거나 카드 · 상자 창이 열리면 멈춘다(창은 부른 쪽이 닫는다). 판이 'playing'일 때만, 3막(장수풍뎅이) · 막이 없는 밤은 null
function debugWinAct() {
  if (!state || scene !== 'night' || !state.night.acts || state.phase !== 'playing') return null;
  meet.muted += 1; // v0.23 도우미가 지나가는 동안은 처음 보는 것 카드 없이
  try {
    return debugWinActRun();
  } finally {
    meet.muted -= 1;
  }
}
function debugWinActRun() {
  const n = state.act || 1;
  const kind = debugActBoss(n);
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
// 지난 것으로). 남은 창도 닫아 보스가 있는 판(phase 'playing')으로 돌려준다. 막이 없는 밤 · 판이 끝났으면 null
function debugToBoss() {
  if (!state || scene !== 'night' || !state.night.acts) return null;
  meet.muted += 1; // v0.23 도우미가 지나가는 동안은 처음 보는 것 카드 없이
  try {
    return debugToBossRun();
  } finally {
    meet.muted -= 1;
  }
}
function debugToBossRun() {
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

// ── v0.40 처음 겪는 공격의 안내(guidePlay.js): 시간이 잠깐 느려지고 무엇이 오는지 · 어떻게 하는지가 뜬다 ──
// 봇 · 빨리 감기 · 디버그 도우미 · 시험장에서는 쉰다. force = 시험용 스위치(setGuide)
const guideOpt = { force: null };
const guide = createGuide({
  store,
  allowed: st => scene === 'night' && !arena && !meet.muted && st.phase !== 'ended' && (guideOpt.force === null ? !autoBot : guideOpt.force),
  held: () => renderer.fusing(),
  onOpen: view => {
    ui.guide(view);
    if (!view.first) return;
    audio.setFocus(true);
    playCue(audio, { type: 'guideOpen' }, state);
  },
  onSettle: () => {
    ui.guideSettle();
    guideUnfocus();
  },
  onClose: () => {
    ui.guide(null);
    guideUnfocus();
  },
});
function guideUnfocus() {
  if (!paused && !meet.open && !(state && (state.phase === 'cards' || state.phase === 'chest'))) audio.setFocus(false);
}

// ── v0.27 보스 연출(render/bossStage.js) ──
// 막 보스가 나오면(사건 midbossSpawn · bossArrive) 판을 멈추고 등장을 보여 준다: 어둠 속으로 카메라가 가고, 포효하는 순간 이름 카드 · 소리 · 보스곡이 함께 온다.
// 처음 만난 보스는 길게, 다시 만나면 짧게(본 것은 프로필과 따로 저장). 화면을 새로 누르면 넘긴다. 봇 · 빨리 감기 · 디버그 도우미에서는 나오지 않는다.
const CINE_KEY = 'afterlight-cine-v1';
const cine = { seen: cineRead(), wait: null, arrive: null, boom: null, force: null };
function cineRead() {
  try {
    const saved = JSON.parse(store.getItem(CINE_KEY) || '{}');
    return saved && typeof saved === 'object' ? saved : {};
  } catch {
    return {};
  }
}
function cineWrite() {
  try { store.setItem(CINE_KEY, JSON.stringify(cine.seen)); } catch { /* 저장이 막혀도 게임은 이어진다 */ }
}
const cineLive = () => (cine.force === null ? !(meet.muted || autoBot) : cine.force && !meet.muted);
const cineHolding = () => scene === 'night' && renderer.stage.holding();

// 등장하는 막 보스면 true: 소리(징글 · 보스곡)는 포효하는 순간으로 미룬다
function cineOffer(event) {
  const last = event.type === 'bossArrive' && state.boss; // 마지막 보스는 적 목록이 아니라 state.boss다
  const kind = event.type === 'midbossSpawn' ? event.kind || 'kingBurr' : last ? state.boss.type : null;
  if (!kind || !BOSSES[kind] || !state.night.acts || !cineLive()) return false;
  const e = last ? state.boss : state.director.midboss;
  if (!e) return false;
  cine.wait = { kind, e };
  cine.arrive = event;
  renderer.stage.mute(false);
  renderer.stage.wait(e);
  cineTry();
  return true;
}
// 카드 · 상자 · 멈춤이 없을 때 시작한다
function cineTry() {
  if (!cine.wait || scene !== 'night' || !state || paused || meet.open || state.phase !== 'playing' || ui.cardsVisible() || ui.chestVisible()) return false;
  const { kind, e } = cine.wait;
  cine.wait = null;
  if (e.dead || !renderer.stage.intro(kind, e, !cine.seen[kind])) return false;
  accumulator = 0;
  return true;
}
// 연출이 내는 신호 → 이름 카드 · 소리 · HUD
function cineTick() {
  const signals = renderer.stage.drain();
  if (signals) for (const signal of signals) cineSignal(signal);
  if (cine.wait) cineTry();
}
function cineSignal(signal) {
  const { type, kind } = signal;
  const sound = (name, extra) => playCue(audio, { type: name, kind, ...extra }, state);
  if (type === 'introStart') {
    ui.cinema(true);
    audio.setFocus(true);
  } else if (type === 'land') {
    sound('cineLand');
    haptic({ type: 'cineLand' });
  } else if (type === 'snap') sound('cineSnap', { i: signal.i });
  else if (type === 'lamp') sound('cineLamp', { i: signal.i });
  else if (type === 'rise') {
    sound('cineRise');
    haptic({ type: 'cineLand' });
  } else if (type === 'eyes') sound('cineEyes');
  else if (type === 'eye') sound('cineEye', { i: signal.i });
  else if (type === 'step') sound('cineStep', { i: signal.i });
  else if (type === 'roar') {
    audio.setFocus(false);
    ui.bossCard(kind, Boolean(cine.arrive && cine.arrive.guest), stepInfo(state).n);
    if (cine.arrive) playCue(audio, cine.arrive, state);
    cine.arrive = null;
    sound('cineRoar');
    haptic({ type: 'cineRoar' });
    if (!cine.seen[kind]) {
      cine.seen[kind] = 1;
      cineWrite();
    }
  } else if (type === 'introEnd') {
    ui.bossCard(null);
    ui.cinema(false);
  } else if (type === 'deathStart') {
    if (cineHolding()) ui.cinema(true);
  } else if (type === 'crack') sound('cineCrack', { i: signal.i });
  else if (type === 'boom') {
    if (cine.boom) playCue(audio, cine.boom, state);
    cine.boom = null;
    haptic({ type: 'bossDefeated' });
    if (!signal.n) ui.cinema(false);
  } else if (type === 'emberFly') ui.cinema(false);
  else if (type === 'emberGet') {
    sound('emberGet', { n: signal.n });
    ui.emberBand(signal.n);
  } else if (type === 'emberHome') {
    sound('emberHome', { n: signal.n });
    haptic({ type: 'cineLand' });
  } else if (type === 'deathEnd') ui.cinema(false);
}
// 판이 바뀌거나 끝날 때
function cineReset() {
  cine.wait = null;
  cine.arrive = null;
  cine.boom = null;
  renderer.stage.drain();
  ui.bossCard(null);
  ui.cinema(false);
}
function cineSkip() {
  if (scene !== 'night' || paused || !renderer.stage.introOn()) return false;
  return renderer.stage.skip();
}
root.addEventListener('pointerdown', cineSkip, true);

function endRun() {
  meetReset();
  cineReset();
  guide.reset();
  const summary = runSummary(state);
  lastSummary = summary;
  const result = applyRun(profile, summary);
  profile = result.profile;
  saveProfile(store, profile);
  // v0.23 판 기록 저장(결과 화면을 닫아도 기록 화면에서 다시 복사): 그 판 history 항목의 at으로 짝짓는다. 저장이 막혀도 게임은 이어진다
  const ended = profile.history[profile.history.length - 1];
  if (ended && ended.at !== undefined) {
    runLogs = uiRunLogsAdd(runLogs, ended.at, buildRunLog());
    uiRunLogsWrite(store, runLogs);
  }
  scene = 'result';
  input.setEnabled(false);
  ui.hideCards();
  ui.showHud(false);
  // 깼으면 주인공이 등대 앞에서 기뻐하는 장면(dawn.js)을 다 보여 준 뒤, 그 단계를 처음 깼으면 이야기 한 토막을 보이고 결과를 띄운다
  const won = summary.result === 'dawn';
  const runToken = ++resultToken;
  const stale = () => scene !== 'result' || runToken !== resultToken;
  const show = () => {
    if (stale()) return;
    resultShownAt = performance.now();
    ui.showResult(summary, result.lines, result.village, result);
    if (result.unlockedNow) playCue(audio, { type: 'nightUnlocked', id: result.unlockedNow.id }, state);
  };
  let left = false;
  const leave = () => {
    if (left || stale()) return;
    left = true;
    ui.hideVictory();
    if (won) withStory('clear', { night: state.night.id, step: summary.step }, 'clear', show);
    else show();
  };
  victory.leave = leave;
  setTimeout(leave, !won ? 700 : victory.skip ? 0 : VICTORY_MS);
  audio.music(SCENE_MUSIC.result, 1.6);
}
// v0.31 깬 순간(오너 테스트 #10 "캐릭터움직임은 클리어했을때 못보긴햇다"): 판이 끝난 뒤에도 이만큼 더 보여 준다. 화면을 누르면 바로 결과로 간다
const VICTORY_MS = 3700;
const victory = { skip: false, leave: null };
function victoryStart() {
  victory.skip = false;
  victory.leave = null;
  ui.showVictory(() => {
    victory.skip = true;
    if (state) skipDawn(state);
    if (victory.leave) victory.leave();
  });
}

// v0.20 진동(햅틱): 짧게, 큰 순간만. 설정에서 끌 수 있고, 막힌 환경(아티팩트 iframe 등)에서는 조용히 넘어간다.
const HAPTIC = Object.freeze({ cineLand: 60, cineRoar: [70, 30, 160], playerHit: 45, levelUp: 18, chestOpened: [25, 40, 25], evolved: [30, 50, 60], fused: [20, 40, 30], awake: [30, 40, 40], fuseWipe: [70, 40, 90], castHit: 16, finish: [34, 30, 46], chestGain: 20, bossDefeated: [60, 40, 90], midbossKilled: [40, 30, 60], lighthouseLow: [80, 60, 80], missionDone: [20, 30, 20], train: [18, 30, 28], unseal: [30, 40, 70], forge: [20, 30, 60], sealBanked: [25, 35, 45], revive: [60, 40, 80],
  // v0.38 갯마을: 보스가 등대를 붙들면 길게, 그것을 끊어 내면 짧고 세게
  turtleGrow: [40, 40, 40, 40, 140], voyBossBite: [70, 30, 110], voyBossCut: [30, 20, 60], voyFreed: [25, 30, 25] });
// 배가 물을 가르는 빠르기(0~1.2): 바다가 흘러오는 빠르기 + 엄지로 모는 빠르기
const seaRush = ({ voyage, player }) => 0.2 + 0.2 * Math.min(2, Math.hypot(voyage.flowX, voyage.flowY) / VOYAGE.scroll) + Math.min(0.55, Math.hypot(player.vx, player.vy) / 430);
let hapticAt = 0;
function haptic(event) {
  const pattern = event.kind === 'finish' && event.type === 'castHit' ? HAPTIC.finish : HAPTIC[event.type]; // ★5 필살은 진화의 한 방보다 길게 울린다
  if (!pattern || !profile.settings.vibrate || !navigator.vibrate) return;
  const now = performance.now();
  if (event.type === 'playerHit' && now - hapticAt < 250) return;
  if (event.type === 'castHit' && event.kind !== 'finish' && (now - hapticAt < 420 || !(event.power >= 1.4) || !(event.hits >= 5))) return; // 진화한 무기의 큰 한 방만, 잇달아 울리지 않게
  hapticAt = now;
  try {
    navigator.vibrate(pattern);
  } catch {
    // iframe 권한 정책 등으로 막히면 무시
  }
}

// 사건 → 연출(renderer) · 소리(audio/cues.js) · UI
function route(events) {
  renderer.stage.mute(!cineLive());
  for (const event of events) {
    const arriving = cineOffer(event); // v0.27 막 보스 등장(소리는 포효할 때)
    renderer.handleEvent(event, state);
    if (event.type === 'midbossKilled' || event.type === 'bossDefeated') cineTick(); // HUD가 바로 물러나야 같은 순간의 띠들이 뒤로 미뤄진다
    // 처치 소리도 몸이 떨리다 터지는 순간으로 미룬다. 등장 연출이 이미 포효했으면 코어의 포효 소리는 쉰다
    const later = (event.type === 'midbossKilled' || event.type === 'bossDefeated') && cineHolding();
    if (later) cine.boom = event;
    else if (!arriving && !(event.type === 'bossRoar' && state.boss && renderer.stage.hasLanded(state.boss))) playCue(audio, event, state);
    if (event.type === 'bankResult') ui.bankBanner?.(event);
    if (event.type === 'cardsOffered') ui.showCards(state.cards.offer, cardWindowOpts());
    if (!later) haptic(event);
    ui.handleEvent?.(event); // v0.19 경고 띠(우두머리·중간 보스·등대 위험·물결 등)
    if (event.type === 'meet') meetOffer(event); // v0.23 처음 보는 것(프로필에 본 적 없으면 줄에 선다)
    guide.offer(state, event); // v0.40 처음 겪는 공격
    if (event.type === 'dawn') victoryStart();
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
  if (scene === 'intro') {
    introTick();
    // v0.40 소개를 걷은 프레임은 그대로 이어서 첫 그림까지 그린다(여기서 돌아가면 한 프레임 동안 HUD 아래가 까맣게 번쩍였다)
    if (scene === 'intro') {
      requestAnimationFrame(frame);
      return;
    }
  }
  const simStart = performance.now();
  // v0.23 처음 보는 것 카드가 열려 있으면 시뮬레이션을 멈춘다(멈춤과 같다: 걸음 · 보간 · 렌더 시간이 흐르지 않는다)
  // v0.27 보스 연출이 판을 멈춘 동안도 같다(다만 렌더 시간은 흐른다)
  cineTick();
  const frozen = paused || Boolean(meet.open) || cineHolding();
  // v0.40 처음 겪는 공격의 안내를 읽는 동안은 판의 시간이 느리게 간다
  const pace = scene === 'night' && state ? guide.tick(dt, state, frozen || state.phase !== 'playing') : 1;
  if (scene === 'night' && state && !frozen) {
    frameTimes.push(dt * 1000);
    if (frameTimes.length > 3600) frameTimes.shift();
    accumulator += dt * pace;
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
      hintPaceWatch(hintPace, state.tip, state.t); // v0.23 새 팁은 걸음마다 줄에 세운다(한 프레임에 여러 팁이 와도 놓치지 않게)
      accumulator -= STEP;
      steps++;
      if (state.phase === 'ended') break;
      if (cineHolding()) { // v0.27 보스 등장 · 처치: 이 걸음에서 멈춘다
        accumulator = 0;
        break;
      }
      // v0.23 처음 보는 것: 띄울 카드가 생기면 바로 이 걸음에서 멈춘다(멈춘 화면이 만난 순간을 보여 준다)
      if (meet.queue.length && meetTryOpen()) break;
    }
    if (steps === 6) accumulator = 0;
    // 간격이 지났거나 창(레벨업 카드 · 상자)이 닫힌 뒤에 기다리던 카드
    if (!meet.open && !cineHolding() && meet.queue.length) meetTryOpen();
    if (arena) ui.arenaTick(state.arena.dps);
    else {
      const hud = hudFor(state);
      ui.updateHud(hud);
      // v0.19 적응형 배경음: 판 긴장도(고요·평소·물결·우두머리/등대 위험·중간 보스)에 맞춰 과수원 층을 켜고 끈다
      const mood = musicIntensity(hud);
      audio.setIntensity(mood.level, mood);
    }
    if (state.voyage && state.phase === 'playing') audio.sail(seaRush(state)); // 뱃전에 갈라지는 물소리
    if (state.phase === 'ended') endRun();
  }
  fps.simMs = fps.simMs * 0.95 + (performance.now() - simStart) * 0.05;
  const shake = profile.settings.shake;
  if (!shake) {
    renderer.camera.trauma = 0;
    renderer.camera.punchX = 0;
    renderer.camera.punchY = 0;
  }
  // v0.27 해상도 조절은 그리기 앞에: 캔버스 크기를 바꾸면 내용이 지워지므로, 그린 뒤에 바꾸면 그 프레임이 까맣게 번쩍였다
  tuneQuality(dt, fps.lastRender + fps.simMs);
  const renderStart = performance.now();
  // v0.19 렌더 보간: 계산 걸음 사이(남은 누적/STEP)만큼 이전 위치 쪽으로 옮겨 그린다(90·120Hz 화면에서 덜컥거림 제거)
  const interpOn = scene === 'night' && state && !paused && !meet.open && !cineHolding();
  if (interpOn) applyInterpolation(state, accumulator / STEP);
  // v0.21 마을 화면은 불투명하게 화면을 덮고 자기 그림(마을 그림 칸)을 그리므로, 그동안 큰 캔버스는 쉰다(저사양 폰 배터리·열)
  // v0.24 위쪽 HUD 아래 끝(CSS px): 보스 막대 · 할 일 줄이 뜨고 지면 바뀐다. 레이아웃을 매 프레임 재지 않게 15프레임마다
  if (scene === 'night' && ++hudInsetTick >= 15) {
    hudInsetTick = 0;
    hudInset = ui.hudBottom();
    notesInset = ui.notesBottom();
  }
  if (scene !== 'village') {
    renderer.render(scene === 'night' || scene === 'result' ? state : null, paused || meet.open ? 0 : dt * pace, {
      hudInset,
      bannerBottom: scene === 'night' ? Math.max(ui.bannerBottom(), notesInset) : 0,
      guide: scene === 'night' ? guide.view() : null,
      guideDt: paused || meet.open ? 0 : dt,
      stick: scene === 'night' ? input.stick : null,
      villageLit: profile.windows,
      reduceMotion: !profile.settings.shake || Boolean(reducedMotionQuery && reducedMotionQuery.matches),
    });
  }
  if (interpOn) restoreInterpolation();
  ui.seeThrough(scene === 'night' && renderer.bossBehind());
  ui.fusing(scene === 'night' && renderer.fusing());
  const renderMs = performance.now() - renderStart;
  fps.renderMs = fps.renderMs * 0.95 + renderMs * 0.05;
  fps.lastRender = renderMs;
  requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (scene === 'night' && !paused) pause(true);
    audio.suspend();
  } else {
    if (arena && paused) pause(false);
    if (!paused) audio.resume();
  }
});
addEventListener('keydown', event => {
  if (event.code === 'Escape' && scene === 'night') { if (arena) leaveArena(null); else pause(!paused); }
  if ((event.code === 'Space' || event.code === 'Enter') && cineSkip()) event.preventDefault();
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
  camera: () => ({ ...renderer.camera }), // 확인 도구가 화면에서 주인공 · 적의 자리를 찾는다
  // 테스트용: {night, event, firstNight, slot80, seed}로 판을 강제할 수 있다(생략하면 프로필 계획).
  start: (options = {}) => startRun(options),
  plan: (night = null) => planRun(profile, night),
  title: () => showTitle(),
  // v0.21 테스트·화면 검토용: 마을 화면을 바로 연다(시작 화면의 "마을" 단추와 같은 길)
  village: () => { showTitle(); ui.showVillage(profile); return ui.villageOpen(); },
  // v0.36 시험장을 바로 연다({ weapon, el, star, char }) · 바꿔 든다
  arena: (pick = {}) => { if (arena) { ui.arenaSet(swapArena(pick)); return arena; } if (scene === 'night') showTitle(); openArena(pick); return arena; },
  pause: value => pause(value),
  setInput: vector => input.setOverride(vector),
  card: index => { const card = state?.cards.offer?.[index]; if (card) pickCard(card.id); return card?.id || null; },
  // 테스트용: 봇이 입력을 대신한다(상태 주입 없이 같은 입력 경로).
  autoplay: (name = 'balanced', options = {}) => { autoBot = name ? createBot(STRATEGIES[name]) : null; autoCards = options.cards !== false; },
  // 테스트용: 시간을 빠르게 진행(입력 경로 동일, 렌더 생략)
  // v0.23: 빨리 감기 동안은 처음 보는 것 카드 없이 흐른다(사건은 그대로 지나가고 본 것으로 치지 않는다)
  fastForward: seconds => {
    if (!state) return null;
    const steps = Math.round(seconds / STEP);
    meet.muted += 1;
    try {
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
        hintPaceWatch(hintPace, state.tip, state.t);
      }
    } finally {
      meet.muted -= 1;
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
    // v0.23 처음 보는 것 카드 시험: 코어가 낸 것과 같은 모양의 meet 사건을 같은 길(route)로 넣는다(그 열쇠의 적이 있으면 그 적을 가리킨다).
    // 줄에 섰으면 true(프로필에 본 적이 있거나 설정이 꺼졌으면 false). 다음 프레임에 'playing'이면 열린다
    // v0.24 처음 보는 것 통합 시험: 피오에게서 (dx, dy) 떨어진 자리에 적 하나를 부른다 → 코어 감지(meet.js)가 화면 안에서 찾아 카드를 낸다. 부른 적의 id | null
    spawn: (kind, dx = 0, dy = -150) => {
      if (!state || state.phase === 'ended') return null;
      const enemy = spawnEnemy(state, kind, state.player.x + dx, state.player.y + dy);
      return enemy ? enemy.id : null;
    },
    // v0.33 보스 하나를 바로 부른다(단계마다 다른 특기를 보는 캡처 · 시험용)
    boss: kind => {
      if (!state || state.phase !== 'playing') return false;
      if (BOSSES[kind] && BOSSES[kind].last) spawnBoss(state);
      else spawnMidboss(state, kind);
      route(drainEvents(state));
      return true;
    },
    // v0.27 불씨 능력 하나를 바로 쥔다(캡처 · 시험용)
    ember: id => { if (!state) return false; const ok = gainPower(state, id); route(drainEvents(state)); return ok; },
    meet: key => {
      if (!state || !UI_MEET_CARDS[key]) return false;
      const enemy = state.enemies.find(item => !item.dead && meetEnemyKey(item) === key);
      const P = state.player;
      const ev = enemy ? { key, x: enemy.x, y: enemy.y, ref: 'enemy', id: enemy.id, r: enemy.radius || 12 } : { key, x: P.x, y: P.y, ref: key === 'goal' || key === 'trial' ? 'dom' : 'player', id: null, r: 30 };
      const before = meet.queue.length;
      route([{ type: 'meet', t: state.t, ...ev }]);
      return meet.queue.length > before;
    },
  },
  // v0.23 처음 보는 것: { on, seen, queue, open, index, total } · 켜기/끄기(설정과 같은 길) · 판 기록 저장 목록 [{ at, bytes }]
  meet: () => ({ on: meetData.on, seen: Object.keys(meetData.seen), queue: meet.queue.map(ev => ev.key), open: meet.open ? meet.open.key : null, index: meet.index, total: meet.batch.length, lastAt: meet.lastAt }),
  setMeet: on => { meetSetOn(Boolean(on)); guide.setOn(Boolean(on)); return meetData.on; }, // 시험에서는 공격 안내까지 한 번에
  // 테스트용: 이야기 자동 열림을 끈다(false = 모두 본 것으로 적고 열린 창을 닫는다) · 켠다(true = 하나도 안 본 것으로). 이야기를 보는 테스트만 켠다
  setStory: on => { ui.closeStory(); storySeen = on ? {} : uiStoryAll(); uiStoryWrite(store, storySeen); return !storySeen.intro; },
  story: (chapters = ['intro'], mode = 'replay') => { ui.showStory(chapters, mode); return ui.storyOpen(); },
  runLogs: () => runLogs.map(item => ({ at: item.at, bytes: JSON.stringify(item.log).length })),
  resetProfile: () => {
    profile = loadProfile({ getItem: () => null });
    saveProfile(store, profile);
    // v0.23 프로필과 따로 둔 저장(처음 보는 것 · 판 기록)도 처음으로
    meetData = uiMeetBlank();
    uiMeetWrite(store, meetData);
    storySeen = {}; // 이야기도 처음으로(새 사람)
    uiStoryWrite(store, storySeen);
    runLogs = [];
    uiRunLogsWrite(store, runLogs);
    guide.clear(); // v0.40 공격 안내도 처음부터
    cine.seen = {}; // v0.27 보스 등장도 처음부터 길게
    cineWrite();
    showTitle();
  },
  // v0.40 처음 겪는 공격의 안내 시험: true = 봇이 움직여도 보여 준다 · false = 끈다 · null = 보통. 돌려주는 값 = { force, open, slow, seen }
  setGuide: value => { guideOpt.force = value === null || value === undefined ? null : Boolean(value); return guideOpt.force; },
  guide: () => { const view = guide.view(); return { force: guideOpt.force, open: view ? view.id : null, slow: guide.busy(), spot: view ? view.spot : null, seen: guide.seen() }; },
  guideClear: (seen = {}) => guide.clear(seen),
  // v0.27 보스 연출 시험: true = 봇이 움직여도 보여 준다 · false = 끈다 · null = 보통(봇 · 빨리 감기에서는 쉰다). 돌려주는 값은 지금 상태
  setCine: value => { cine.force = value === null || value === undefined ? null : Boolean(value); return cine.force; },
  cine: () => ({ holding: cineHolding(), intro: renderer.stage.introOn(), waiting: Boolean(cine.wait), seen: Object.keys(cine.seen) }),
  // 캡처·측정용: 렌더 배율을 고정한다(인자 없으면 자동 조절로 되돌림).
  lockQuality: dpr => { quality.lock(dpr); resize(); return quality.dpr; },
  quality: () => ({ dpr: quality.dpr, max: quality.max, locked: quality.locked, best: quality.best, log: quality.log.slice() }),
};
