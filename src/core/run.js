// 한 판(밤)의 상태 생성과 공용 도우미. 시뮬레이션은 성능을 위해 상태를 직접 바꾸고(mutable),
// 화면·소리·UI는 state.events에 쌓인 사건만 읽어 반응한다(계약: docs/design/afterlight-v011-engine.md).
import { createRng } from './rng.js';
import { PLAYER, LIGHTHOUSE, LEVEL_THRESHOLDS, CARDS, ONBOARDING, GOLD, EVENTS, NIGHTS, GIFTS, EXPERIMENT, VERB_CARDS, OVERDRIVE, WEAPON_CARDS, BUILDER, BEACON, LANTERNS } from './config.js';
import { ITEMS, LIGHT_LEVELS, FIRST_NIGHT_LIGHT_LEVELS } from './items.js';
import { metaMult } from './items.js';
import { emberMult } from './emberMult.js';
import { KIT_ELEMENTS, KIT_FIRST_LIGHT_LEVELS, KIT_LIGHT_LEVELS, KIT_WEAPONS, createDraft } from './kit.js';

export function emit(state, type, detail = {}) {
  // detail에 type·t가 섞여 와도 사건 종류와 시각을 덮지 못하게 마지막에 둔다(v0.13 보스 사건 결함).
  state.events.push({ ...detail, type, t: state.t });
}

export function newId(state) {
  state.nextId += 1;
  return state.nextId;
}

export function createRun({ seed = 1, firstNight = true, runIndex = 0, event = null, slot80 = 'dodam', codex = {}, tipsSeen = {}, goldSeen = false, night = 'orchard', firstVisit = false, experiment = null, difficulty = 'normal', step = 1, forms = false, draft = null } = {}) {
  // v0.14 핵심 재미 실험: 튜토리얼 판이 아니면 과수원에서 사건 없이 연다(차이를 핵심 동작에만 둔다).
  const exp = !firstNight && EXPERIMENT.ids.includes(experiment) ? experiment : null;
  // v0.18 도담 판에는 80초 주민으로 대장장이 도담 대신 악사 랑이 온다(QA R1: 도담이 도담을 만났다)
  if (exp === 'builder' && slot80 === 'dodam') slot80 = 'rang';
  // v0.20(Core-N): 다올(weaver)·도담(builder)은 캐릭터라 어느 밤이든 사건까지 그대로 간다(나루 포함). 옛 실험 A/B(thread·graze)만 과수원·사건 없음.
  if (exp === 'thread' || exp === 'graze') {
    night = 'orchard';
    event = null;
  }
  const rng = createRng(seed);
  // 튜토리얼 첫 판은 언제나 과수원이다.
  const def = NIGHTS[firstNight ? 'orchard' : night] || NIGHTS.orchard;
  const WORLD = def.world;
  const start = def.playerStart || { x: PLAYER.startX, y: PLAYER.startY };
  const state = {
    seed,
    rng,
    runIndex,
    firstNight,
    // main.js가 프로필에서 계산해 넘긴 판 계획(코어는 프로필을 직접 읽지 않는다)
    options: { event: firstNight ? null : event, slot80, codex: { ...codex }, tipsSeen: { ...tipsSeen }, goldSeen: Boolean(goldSeen), firstVisit: !firstNight && Boolean(firstVisit), experiment: exp },
    experiment: exp, // 'thread' | 'graze' | null
    // v0.27 스테이지 단계 1~5(config STEPS). 5단계 = 깊은 밤(difficulty 'deep'), 옛 옵션 difficulty: 'deep'도 5단계로 읽는다
    step: firstNight ? 1 : difficulty === 'deep' ? 5 : Math.min(5, Math.max(1, Math.floor(step) || 1)),
    difficulty: !firstNight && (difficulty === 'deep' || step === 5) ? 'deep' : 'normal', // v0.20 깊은 밤(Core-N, difficulty.js). 첫 판은 언제나 보통
    t: 0,
    timeScale: 1,
    phase: 'playing', // playing | cards | chest(v0.19 상자 열림, 시간 멈춤) | dawn | fallen | ended
    result: null, // 'dawn' | 'fallen'
    endTimer: 0,
    hitStop: 0,
    night: def, // 밤 정의(맵·구역·진행표·보스·사건)
    world: WORLD,
    player: {
      x: start.x,
      y: start.y,
      vx: 0,
      vy: 0,
      hearts: exp === 'builder' ? BUILDER.hearts : PLAYER.hearts, // v0.18 도담은 하트 6개
      maxHearts: exp === 'builder' ? BUILDER.hearts : PLAYER.hearts,
      inv: 0,
      fireCd: 0.3,
      facing: 1,
      moving: false,
      hurt: 0,
      guard: false, // 잔칫상 목도리: 쓰러질 피격 1번을 막는다
    },
    trail: [{ x: start.x, y: start.y }],
    line: [],
    lost: [],
    enemies: [],
    shots: [],
    hazards: [],
    lighthouse: {
      x: WORLD.lighthouse.x,
      y: WORLD.lighthouse.y,
      radius: LIGHTHOUSE.radius,
      charge: 1,
      absorbing: [],
      absorbTimer: 0,
      pending: null, // 흡수가 끝난 뒤 처리할 맡기기
      echoes: [],
      cannonTimer: 0,
      twinTimer: 1.5,
      flash: 0,
      preview: { show: false, n: 0, R: 0, K: 0, nGold: 0, kGold: 0, gold: false, dazzling: false },
      previewState: { shown: false, goldShown: false, step: 0 },
      vortex: null,
      hp: BEACON.hp, // v0.19 등대 불빛(beacon.js)
      maxHp: BEACON.hp,
      lowWarned: false,
    },
    light: 0,
    level: 1,
    cards: {
      offer: null,
      pendingLevels: 0,
      // 실험 전용 강화 카드·무기 카드도 0단계로. 그 캐릭터가 처음부터 가진 무기(도담 포탑)는 start 단계로 시작한다.
      owned: ownedAtStart(exp),
      gifts: { bread: false, cannon: false, lullaby: false, song: false },
      giftQueue: [],
      offersMade: 0,
      pendingGold: 0,
      offerGold: false,
      goldQueue: [], // 금빛 창마다 맥락 {named[], kids}
      evolved: { split: false, tailLantern: false, knot: false, echo: false },
      goldGifts: { bread: false, cannon: false, lullaby: false },
      // v0.27 진화 갈래(설계 §6): forms가 켜진 판은 진화할 때 둘 중 하나를 고른다. 첫째는 evolved, 둘째는 evolvedB, 고를 차례는 formQueue [{ weapon, via }]
      forms: Boolean(forms),
      evolvedB: {},
      formQueue: [],
      offerForm: null,
      rerolls: 2, // v0.19 다시 뽑기(판마다 2번)
      evoReadyAt: {}, // 진화가 준비된 순서(무기 id → 순번 1, 2, …). 상자는 먼저 준비된 진화부터 준다
    },
    // v0.19 필드 물건(pickups.js), 적 탄(enemies.js), 등롱(pickups.js), 중간 보스(midboss.js)
    pickups: [],
    enemyShots: [],
    // 꺼진 등롱: 과수원 길가 고정 자리(나루·옛 실험 판은 없음). litUntil > t면 켜짐(lit는 같은 뜻의 편의 표시)
    lanterns: def.id === 'orchard' && exp !== 'thread' && exp !== 'graze'
      ? LANTERNS.posts.map((post, index) => ({ id: index + 1, x: post.x, y: post.y, litUntil: 0, lit: false, lits: 0 }))
      : [],
    chest: null, // 상자 열림 창(phase 'chest' 동안) { id, gold, x, y, rewards, waited }
    midboss: null,
    boss: null,
    draft: exp === 'thread' || exp === 'graze' ? null : createDraft(draft), // v0.28 판마다 주워 쓰는 무기 · 속성 · 진화(kit.js). 없으면 v0.27 규칙 그대로
    tools: null, // v0.28 새 무기가 화면에 둔 것(tools.js)
    elems: null, // v0.28 속성이 화면에 둔 것(elements.js)
    embers: { got: 0, kinds: [], open: null, avoid: [], powers: [], on: null, offers: [], queue: [], dead: [] }, // v0.27 되찾은 등대 불씨(emberState.js)와 불씨 능력(embers.js, startNight가 options.embers로 켠다)
    formFx: { stars: [], craters: [], frost: [], shells: [], bomblets: [], net: null, beam: null }, // v0.27 둘째 진화의 땅 위 물건(evoForms.js: 불구덩이 · 포탄 · 작은 지뢰 · 번지는 얼음 · 번개 그물)
    event: null, // 판 중 사건(events.js)
    nets: [], // 은실 그물
    following: 0, // 피오를 쫓는 적 수(HUD "따라옴 N")
    stones: [],
    nuri: null,
    wave: { index: 0, warningAt: null, activeUntil: 0 },
    director: {
      mothCarry: 0,
      nextLumpAt: 0,
      nextBiterAt: 0,
      refills: [],
      namedDone: {},
      cagedTimer: 0,
      bossWarned: false,
    },
    tutorial: firstNight
      ? { step: 'move', stepAt: 0, hint: null, moved: 0, done: false, flags: {} }
      : { step: 'done', stepAt: 0, hint: null, moved: 0, done: true, flags: {} },
    bubbles: [],
    // v0.21 전설 무기 그림 상태(Core-W legend.js. 모양은 그 파일 머리 주석): 은하수 · 달무리 · 불꽃 요새
    legend: { milkyway: null, moonHalo: [], fireTower: [] },
    combo: { count: 0, timer: 0 },
    stats: {
      byWeapon: {}, // v0.28 무기 · 속성마다 { dmg, kills }(damage.js가 센다. 결과 화면 · 재는 틀)
      byCause: {}, // v0.18 처치 원인별 수(shot·firefly·orbit·loop·ember·burn·zap·turret·mine·totem·hammer·burst …)
      crossings: { stone: 0, pontoon: 0 }, // 피오가 다리에 올라선 횟수(나루)
      firstCrossing: null,
      kills: 0,
      burstKills: 0,
      flareKills: 0, // v0.26 등대 불길로 탄 나방(맡기기 끌기만, 등롱 제외)
      maxBurstKills: 0,
      banks: 0,
      banked: 0,
      maxLine: 0,
      drops: 0,
      recovered: 0,
      heartsLost: 0,
      cards: [],
      bankLog: [],
      dropLog: [],
      deathCause: null,
      firstKillAt: null,
      firstJoinAt: null,
      firstBankAt: null,
      firstBurstAt: null,
      bossAt: null,
      bossDefeatedAt: null,
      dawnAt: null,
      stunned: 0,
      namedBanked: [],
      golds: 0,
      dazzling: 0,
      goldWindows: 0,
      maxK: 0,
      kidsAll: false,
      goldLog: [],
      tipsNew: [],
      // v0.19 경제 기록(Core-A)
      motes: 0, // 빛 방울로 모은 빛
      chests: 0, // 연 상자 수
      lanternsLit: 0,
      rerollsUsed: 0,
      evolutions: [], // [{ id, card, t, via: 'gold' | 'chest' }]
      pickups: {}, // 땅 물건 종류별 주운 수(빛 방울 제외)
    },
    events: [],
    nextId: 0,
  };
  state.nextThreshold = levelThresholds(state)[0];
  if (firstNight) {
    // 첫 판: 보리 할머니가 바로 앞에 웅크려 있다(합류 대상이 보이도록 처음부터 배치).
    state.lost.push(makeVillager(state, ONBOARDING.bori.x, ONBOARDING.bori.y, { named: 'bori', variant: 0 }));
  }
  return state;
}

// 처음 가진 단계: 옛 카드·실험 카드는 0(도담 포탑은 v0.18 규칙), v0.19 아이템은 ITEMS.start[캐릭터].
// 옛 실험(thread·graze)과 기본 판은 피오다.
function ownedAtStart(exp) {
  const char = exp === 'weaver' ? 'daol' : exp === 'builder' ? 'dodam' : 'pio';
  const owned = Object.fromEntries([...CARDS, ...VERB_CARDS, ...WEAPON_CARDS].map(card => [card.id, card.start && card.experiment === exp ? card.start : 0]));
  for (const item of ITEMS) {
    if (item.instant) continue;
    owned[item.id] = item.start?.[char] || owned[item.id] || 0;
  }
  for (const item of [...KIT_WEAPONS, ...KIT_ELEMENTS]) owned[item.id] = owned[item.id] || 0;
  return owned;
}

export function makeVillager(state, x, y, { named = null, variant = null, cluster = null } = {}) {
  return {
    id: newId(state),
    x,
    y,
    variant: variant ?? state.rng.int(0, 4),
    named,
    cluster,
    status: 'lost', // lost | dropped | hiding
    timer: 0,
    tx: x,
    ty: y,
    fireCd: state.rng.range(0.1, 0.8),
    joinedAt: 0,
  };
}

// 안내 색(tone): 'danger'(위협: 빛갉이·등대·부엉이·물결·우두머리·중간 보스·보스·꼬리) · 'gold'(금빛 규칙)
// · 'info'(길 안내: 등롱·상자·도담 멈춤·맡기기) · null(보통). sim.js가 hud.hintTone으로 넘기고 UI가 색을 고른다(copy-audit §0-1).
// 짧은 한 줄 팁. 같은 문구는 한 판에 한 번만 띄운다(텍스트 과밀 방지).
export function showTip(state, text, duration = 2.6, key = text, speaker = null, tone = null) {
  if (!text) return false;
  state.tipsShown = state.tipsShown || {};
  if (state.tipsShown[key]) return false;
  state.tipsShown[key] = true;
  state.tip = { text, until: state.t + duration, speaker, tone };
  emit(state, 'tip', { text, speaker });
  return true;
}

// 프로필당 한 번만 보이는 "나중에 드러나는 규칙" 팁. 본 적 있으면 띄우지 않는다.
export function showRuleTip(state, key, text, duration = 2.2, speaker = null, tone = null) {
  if (!text) return false;
  if (state.options.tipsSeen[key] || state.stats.tipsNew.includes(key)) return false;
  state.stats.tipsNew.push(key);
  state.tip = { text, until: state.t + duration, speaker, tone };
  emit(state, 'tip', { text, key, speaker });
  return true;
}

// 사건 진행자의 한마디(화면 밖에 있어도 보이도록 팁 줄로 띄운다).
export function announce(state, speaker, text, duration = 2.6, tone = null) {
  if (!text) return;
  state.tip = { text, until: state.t + duration, speaker, tone };
  emit(state, 'tip', { text, speaker });
}

// 맡기기에서 주민 한 명의 몫(손주는 2명 몫). v0.21 봉인 상자(villager.seal)는 사람이 아니라 0(구조 목표·금빛 문턱에 안 든다).
export function villagerWeight(villager) {
  if (villager.seal) return 0;
  return villager.kid ? EVENTS.grandkids.weight : 1;
}

export function lineWeight(state) {
  let n = 0;
  for (const villager of state.line) n += villagerWeight(villager);
  return n;
}

// 이번 판의 금빛 문턱(첫 판은 낮다).
export function goldThresholds(state) {
  if (state.firstNight) return { n: GOLD.firstNightN, k: GOLD.firstNightK };
  // 밤마다 적 문턱이 다를 수 있다(나루는 강 때문에 따라오는 적이 적어 10).
  return { n: GOLD.n, k: state.night.goldK ?? GOLD.k };
}

export function eventActive(state, id) {
  return Boolean(state.event && state.event.stage === 'active' && (!id || state.event.id === id));
}

export function lineMax(state) {
  return 12 + state.cards.owned.longLine * 4;
}

export function lanternRadius(state) {
  return Math.min(216, 120 + state.line.length * 8);
}

export function lighthouseRadius(state) {
  return [90, 140, 180][state.cards.owned.wideLight];
}

export function lighthouseRecharge(state) {
  let base = [10, 7, 5][state.cards.owned.wideLight] * emberMult(state, 'recharge'); // v0.27 빠른 등대
  // 뱃노래: 배다리로 건너 맡긴 다음 충전은 6초
  if (state.lighthouse.fastCharge) base = Math.min(base, GIFTS.song.recharge);
  // 장날에는 등대가 7초 만에 다시 찬다(큰 무리를 여러 번 터뜨리게).
  return eventActive(state, 'market') ? Math.min(base, EVENTS.market.recharge) : base;
}

export function recoverTime(state) {
  return [4, 7, 10][state.cards.owned.knot];
}

// v0.16 탄막 폭주: 남은 시간에 seconds를 더한다(상한 8초). combat.updateFiring이 state.overdriveUntil을 읽는다.
export function addOverdrive(state, seconds, source) {
  if (!(seconds > 0) || !state.experiment || EXPERIMENT.noFire.includes(state.experiment)) return; // 사격이 없는 다올은 폭주 없음
  const left = Math.max(0, (state.overdriveUntil || 0) - state.t);
  const total = Math.min(OVERDRIVE.max, left + seconds);
  state.overdriveUntil = state.t + total;
  state.overdriveSpan = total; // 고리 시계(남은 비율)의 분모
  if (state.stats.exp) state.stats.exp.overdrives = (state.stats.exp.overdrives || 0) + 1;
  emit(state, 'overdrive', { x: state.player.x, y: state.player.y, seconds: Math.round(total * 10) / 10, add: Math.round(seconds * 10) / 10, source, fresh: left <= 0 });
}

export function overdriveOn(state) {
  return Boolean(state.overdriveUntil) && state.t < state.overdriveUntil;
}

// 누적 빛 문턱: v0.19 아이템 판은 LIGHT_LEVELS(빛 방울 경제, Lv2..Lv17), 옛 실험 thread·graze는 옛 LEVEL_THRESHOLDS(Lv2..Lv9).
// 첫 판(튜토리얼)은 첫 문턱만 낮은 FIRST_NIGHT_LIGHT_LEVELS(첫 맡기기에서 첫 카드 창, 온보딩 그대로).
export function levelThresholds(state) {
  if (state.experiment === 'thread' || state.experiment === 'graze') return LEVEL_THRESHOLDS;
  if (state.draft) return state.firstNight ? KIT_FIRST_LIGHT_LEVELS : KIT_LIGHT_LEVELS; // v0.28 상한 없는 완만한 곡선
  return state.firstNight ? FIRST_NIGHT_LIGHT_LEVELS : LIGHT_LEVELS;
}

// 빛(경험치) 더하기와 레벨업. 등대·빛 방울·빛실 고리·떼기가 함께 쓴다(lighthouse.js에서 옮김: 순환 import 방지).
export function addLight(state, amount, source, n = 0) {
  if (amount <= 0) return;
  // v0.21 공통 훈련 study: 얻는 빛 × 훈련 곱 light(성장 없는 판은 1이라 옛 값 그대로)
  amount *= metaMult(state, 'light');
  if (source === 'mote') amount *= emberMult(state, 'mote'); // v0.27 욕심쟁이 등불
  const thresholds = levelThresholds(state);
  state.light += amount;
  emit(state, 'light', { amount, total: state.light, source, n });
  while (state.level - 1 < thresholds.length && state.light >= thresholds[state.level - 1]) {
    state.level += 1;
    state.cards.pendingLevels += 1;
    emit(state, 'levelUp', { level: state.level });
  }
  state.nextThreshold = thresholds[state.level - 1] ?? null;
}

// v0.14 실험: 새 동작(빛실 고리·떼기) 한 번에 가중 적 12 이상이면 금빛 창(25 이상이면 2번). 기존 금빛 연출을 다시 쓴다.
export function openGoldWindows(state, { kind, k, windows, x, y }) {
  state.stats.golds += 1;
  if (windows > 1) state.stats.dazzling += 1;
  state.stats.goldLog.push({ t: Math.round(state.t * 10) / 10, n: state.line.length, k, tier: windows > 1 ? 'dazzling' : 'gold', named: [], kidsAll: false, promised: false, move: kind });
  for (let i = 0; i < windows; i++) {
    state.cards.pendingGold += 1;
    state.cards.goldQueue.push({ named: state.line.filter(v => v.named && v.named !== 'nuri').map(v => v.named), kidsAll: false });
  }
  emit(state, 'goldMove', { kind, k, windows, x, y });
}

