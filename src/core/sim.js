// 한 판의 진행(step)과 외부 공개 API. 화면·소리·UI·테스트·봇은 이 모듈만 통해 게임을 움직인다.
import { EXPERIMENT } from './config.js';
import { createGrid } from './spatial.js';
import { createRun, lanternRadius, lineMax, goldThresholds, lineWeight } from './run.js';
import { updatePlayer } from './player.js';
import { recordTrail, updateLine, tryJoin, updateLost } from './line.js';
import { updateEnemies, updateHazards, settleEnemyDeaths } from './enemies.js';
import { updateFiring, updateShots, updateTailLantern, updateCannon, updateComet, updateTwinCannon } from './combat.js';
import { updateLighthouse, chooseCard, levelProgress, forceGoldWindow } from './lighthouse.js';
import { updateBoss } from './boss.js';
import { setupNight, updateDirector, updateTutorial, updateFirstNightTips, bossArriveAt, nightHud, nightSummary } from './director.js';
import { updateMidboss } from './midboss.js';
import { updateMoves } from './bossMoves.js';
import { setupNightEvent, updateNightEvent, questFor } from './nightEvent.js';
import { say } from './line.js';
import { setupThread, updateThread } from './thread.js';
import { setupHeat, updateHeat, liftHintOn } from './heat.js';
import { updatePractice } from './practice.js';
import { updatePioWeapons, weaponLevel } from './weapons.js';
import { setupBuilder, updateBuilder, buildCounts } from './builder.js';
import { updateBeacon, beaconSnapshot } from './beacon.js';
import { missionSnapshot, computeRank } from './mission.js';
import { applyStartItems } from './loadout.js';
import { ITEMS, ITEM_BY_ID } from './items.js';
import { updatePickups, claimChest } from './pickups.js';
import { updateFlares } from './flare.js';
import { rerollCards, canReroll, itemsHud, declineFuse } from './lighthouse.js';
import { applyMeta, metaHud, metaSummary } from './meta.js';
import { updateMoru } from './moru.js';
import { updateSealThieves } from './sealThief.js';
import { updateMeet } from './meet.js';
import { createEmbers, embersHud, embersSummary } from './embers.js';
import { updateEmbers } from './emberRun.js';
import { updateForms } from './evoForms.js';
import { updateStep } from './stepRules.js';
import { raidOn, raidQuest, updateRaid } from './raid.js';
import { KIT_WEAPONS, KIT_ELEMENTS, fusedName, kitName } from './kit.js';
import { nextFuse } from './fuse.js';
import { updateTools } from './tools.js';
import { updateElements } from './elements.js';
import { kitLevelOf } from './kitDraft.js';
import { startVoyage, stepVoyage } from './voyageStep.js';
import { voySalute, voyageHud, voyageSummary } from './voyage.js';
import { seaHud } from './voyageRoute.js';
import { ARENA_EXP, setupArena, updateArena, arenaInput } from './arena.js';

export const STEP = 1 / 60;
const ZERO = { x: 0, y: 0 };

export function startNight(options = {}) {
  const state = createRun(options);
  state.grid = createGrid(state.world.width + 200, state.world.height + 200, 64);
  startVoyage(state); // v0.35 갯마을은 항해다(voyage*.js): 막 · 떼 · 사건표 대신 길을 따라간다
  if (!state.voyage) {
    setupNight(state);
    setupNightEvent(state);
  }
  if (state.experiment === 'thread' || state.experiment === 'weaver') setupThread(state);
  else if (state.experiment === 'graze') setupHeat(state);
  else if (state.experiment === 'builder') setupBuilder(state);
  state.embers = createEmbers(options.embers, state.firstNight, state.draft); // v0.27 불씨 능력(없으면 되찾은 불씨 수만 센다)
  // v0.21 판 밖 성장(growth.metaFor): 훈련·특기 곱과 더하기·하트·등대·다시 뽑기·일어서기·열린 무기·봉인 대기열·대장간. 없으면 옛 동작(모든 무기 열림, 곱 1)
  if (options.meta) applyMeta(state, options.meta);
  if (options.startItems) applyStartItems(state, options.startItems); // v0.32 엽전으로 산 시작 아이템
  return state;
}

// v0.36 시험장(arena.js): 조용한 과수원 밤에 고른 무기 하나만 들고 선다. meta = 그 캐릭터가 키운 힘(growth.metaFor), prev = 방금까지 돌던 시험장
export function startArena({ char = 'pio', weapon = 'swatter', el = null, star = 0, awake = false, seed = 7, meta = null } = {}, prev = null) {
  return setupArena(startNight({ seed, firstNight: false, experiment: ARENA_EXP[char], draft: { open: null }, meta }), { weapon, el, star, awake }, prev);
}

function rebuildGrid(state) {
  state.grid.clear();
  for (const enemy of state.enemies) {
    if (enemy.dead) continue;
    // 월드 밖 생성 여유(-100)를 격자 좌표로 옮겨 넣는다.
    state.grid.insert(enemy);
  }
}

// dt는 실제 경과 초. 카드 고르는 중에는 timeScale 0.1로 느려진다.
export function stepNight(state, dt, input = ZERO) {
  if (state.phase === 'ended') return;
  if (state.hitStop > 0) {
    state.hitStop = Math.max(0, state.hitStop - dt);
    return;
  }
  if (state.phase === 'fallen' || state.phase === 'dawn') {
    state.endTimer += dt;
    const limit = state.phase === 'fallen' ? 1.8 : 3.4;
    if (state.phase === 'dawn') {
      // 새벽 연출 중에도 피오와 줄은 천천히 움직일 수 있다.
      updatePlayer(state, dt, { x: input.x * 0.4, y: input.y * 0.4 });
      recordTrail(state);
      updateLine(state, dt);
      if (state.voyage) voySalute(state); // v0.35 바다에서는 축포를 쏜다
      // 새벽 끝 0.8초: 다음 마을의 실루엣과 뱃고동, 누리의 한마디(밤 정의의 teaser. 마지막 마을은 없다)
      if (!state.teaserShown && state.endTimer >= 2.6) {
        state.teaserShown = true;
        const { teaser } = state.night;
        if (teaser) {
          say(state, 'nuri', teaser.line, 2.2);
          state.events.push({ type: 'dawnTeaser', t: state.t, x: state.lighthouse.x + 380, y: state.lighthouse.y - 420, place: teaser.place, night: state.night.id });
        }
      }
    }
    if (state.endTimer >= limit) {
      state.phase = 'ended';
      state.events.push({ type: 'runEnd', t: state.t, result: state.result || (state.phase === 'dawn' ? 'dawn' : 'fallen') });
    }
    return;
  }
  const scaled = dt * state.timeScale;
  const calm = Boolean(state.arena); // v0.36 시험장: 밤의 시계 · 안내 · 등대가 쉰다
  state.t += scaled;
  rebuildGrid(state);
  if (state.voyage) {
    stepVoyage(state, dt, scaled, input); // v0.35 항해하는 밤은 한 틱의 차례가 다르다
    return;
  }
  if (calm) input = arenaInput(state, scaled, input);
  updatePlayer(state, scaled, input);
  recordTrail(state);
  if (state.thread && !(calm && !state.arena.thread)) updateThread(state, scaled);
  updateLine(state, scaled);
  if (state.phase === 'playing') tryJoin(state);
  updateLost(state, scaled);
  if (!calm) {
    updateDirector(state, scaled);
    updateMoru(state); // v0.21 대장장이 모루(성장 판에서 대장간이 닫혀 있을 때만, Core-M)
    updateSealThieves(state); // v0.21 §5.1 봉인 도둑 부엉이(줄에 선 봉인 상자가 있을 때만, Core-M)
    updateNightEvent(state, scaled);
    updateTutorial(state, scaled);
    updateFirstNightTips(state);
  }
  updateEnemies(state, scaled);
  updateMidboss(state, scaled); // v0.19 중간 보스 왕밤송이(적 목록 안, 움직임·패턴은 midboss.js)
  updateBoss(state, scaled);
  updateMoves(state); // v0.33 보스 특기의 띠 · 고리(bossMoves.js)
  updateFiring(state, scaled);
  updatePioWeapons(state, scaled); // v0.18 피오 무기(반딧불 유도·회전 등불)
  if (state.builds) updateBuilder(state, scaled, input); // v0.18 도담 설치물(v0.19 멈춤 판정에 입력을 쓴다)
  updateShots(state, scaled);
  updateTools(state, scaled); // v0.28 함께 쓰는 새 무기(tools.js)
  updateElements(state, scaled); // v0.28 속성과 진화한 무기의 효과(elements.js). 이 틱에 맞힌 것(draft.hits)을 비운다
  updateForms(state, scaled); // v0.27 둘째 진화가 땅에 남긴 것(evoForms.js: 큰 별 · 불구덩이 · 포탄 · 작은 지뢰 · 번지는 얼음)
  updateEmbers(state, scaled); // v0.27 불씨 능력(emberRun.js)
  updateTailLantern(state, scaled);
  updateComet(state, scaled);
  updateCannon(state, scaled);
  updateTwinCannon(state, scaled);
  updateHazards(state, scaled);
  if (!calm) {
    updateStep(state, scaled); // v0.27 단계 규칙(돌풍 · 별똥별 · 꺼져 가는 등대)
    updateRaid(state); // v0.31 등대 습격(2단계부터)
    if (state.experiment === 'graze') updateHeat(state, scaled, input);
    if (state.experiment) updatePractice(state);
    updateLighthouse(state, scaled);
    updateBeacon(state, scaled); // v0.19 등대 불빛(튼튼한 등대 회복·최대치)
  }
  updatePickups(state, scaled); // v0.19 빛 방울·상자·등롱
  updateFlares(state); // v0.26 등대 불길: 끝난 끌기 정리(flareEnd)
  settleEnemyDeaths(state); // v0.19 처치 뒤처리(사과 갈라짐·부엉이 주민 되찾기·우두머리 상자)와 중간 보스 거울(state.midboss)
  if (state.enemies.some(enemy => enemy.dead)) state.enemies = state.enemies.filter(enemy => !enemy.dead);
  state.combo.timer = Math.max(0, state.combo.timer - scaled);
  if (state.bubbles.length) state.bubbles = state.bubbles.filter(bubble => bubble.until > state.t);
  if (calm) updateArena(state, scaled);
  else updateMeet(state); // v0.23 처음 보는 것: 판에서 처음 만난 것마다 사건 meet(상태는 읽기만, 멈춤 · 카드는 main.js)
  if (state.phase === 'dawn') state.result = 'dawn';
}

// v0.18 캐릭터: 다올(weaver) · 도담(builder) · 피오(그 밖)
// v0.19 무기 = ITEMS의 weapon(빛탄·별똥별·빛실·불 장판·허수아비 포함). 옛 WEAPON_CARDS만 세면 새 무기가 빠졌다(Core-B 보고).
// v0.28 함께 쓰는 무기(kit.js)까지
const WEAPON_IDS = [...new Set([...ITEMS.filter(item => item.cat === 'weapon').map(item => item.id), ...KIT_WEAPONS.map(item => item.id)])];
const KIT_IDS = new Set([...KIT_WEAPONS, ...KIT_ELEMENTS].map(item => item.id));
export function characterOf(state) {
  return state.experiment === 'weaver' ? 'daol' : state.experiment === 'builder' ? 'dodam' : 'pio';
}

function fuseHud(state) {
  const pair = nextFuse(state);
  return pair ? { ...pair, name: fusedName(pair.weapon, pair.el) } : null;
}

export function drainEvents(state) {
  const events = state.events;
  state.events = [];
  return events;
}

export { chooseCard, forceGoldWindow, claimChest, rerollCards, declineFuse };

// 화면 상단 HUD와 테스트가 함께 읽는 요약.
export function hudSnapshot(state) {
  const bossAt = bossArriveAt(state); // v0.19 과수원 5:00(첫 판 4:30)
  return {
    phase: state.phase,
    t: state.t,
    hearts: state.player.hearts,
    maxHearts: state.player.maxHearts,
    line: state.line.length,
    lineN: lineWeight(state), // 맡기기 인원 n(손주는 2명 몫). 금빛 문턱 비교용
    droppedRecently: state.lastDropAt !== undefined && state.t - state.lastDropAt < 0.6,
    lineMax: lineMax(state),
    raid: raidOn(state), // v0.31 등대 습격 중(예고 포함)
    quest: raidQuest(state) || questFor(state), // v0.26 사건 칸(설계 v026 §5.1): 진행 중인 사건의 할 일 · 진행 · 남은 시간 · 보상, 없으면 null
    level: state.level,
    levelProgress: levelProgress(state),
    light: state.light,
    nightProgress: state.boss ? 1 : Math.min(1, state.t / bossAt),
    bossHp: state.boss && state.boss.state !== 'dead' ? state.boss.hp / state.boss.maxHp : null,
    bossPhase2: state.boss?.phase2 || false,
    charge: state.lighthouse.charge,
    lantern: lanternRadius(state),
    hint: state.tutorial.hint || (state.tip && state.t < state.tip.until ? state.tip.text : null),
    hintSpeaker: !state.tutorial.hint && state.tip && state.t < state.tip.until ? state.tip.speaker || null : null,
    // v0.19 안내 색('danger' | 'gold' | 'info' | null). 튜토리얼 힌트는 state.tutorial.tone, 팁은 state.tip.tone(copy-audit §0-1)
    hintTone: state.tutorial.hint ? state.tutorial.tone || null : state.tip && state.t < state.tip.until ? state.tip.tone || null : null,
    preview: state.lighthouse.preview,
    following: state.following,
    goldN: goldThresholds(state).n,
    goldK: goldThresholds(state).k,
    golds: state.stats.golds,
    offerGold: state.cards.offerGold,
    guard: state.player.guard,
    event: state.event ? {
      id: state.event.id,
      name: state.event.name,
      stage: state.event.stage,
      at: state.event.startAt, // v0.19 밤마다 사건 시각이 다를 수 있다
      host: state.event.host,
      kidsFound: state.event.kidsFound,
      kidsTotal: state.event.kidsTotal,
    } : null,
    firstNight: state.firstNight,
    night: { id: state.night.id, name: state.night.name },
    difficulty: state.difficulty, // v0.20 'normal' | 'deep'(깊은 밤, Core-N)
    step: state.step, // v0.27 스테이지 단계 1~5
    bossType: state.boss ? state.boss.type : null,
    banks: state.stats.banks,
    tutorialStep: state.tutorial.step,
    waveWarning: state.wave.warningAt !== null,
    waveActive: state.t < state.wave.activeUntil,
    offer: state.cards.offer,
    nuriFree: Boolean(state.nuri),
    result: state.result,
    experiment: state.experiment,
    thread: state.thread ? { length: Math.round(state.thread.length), max: state.thread.max, canClose: state.thread.canClose, near: state.thread.near, guide: state.thread.guide, preview: state.thread.preview ? state.thread.preview.count : null } : null,
    heat: state.heat ? { value: Math.round(state.heat.value), ready: state.heat.ready, hint: liftHintOn(state) } : null,
    // v0.15: 실험 판은 자동 사격이 없다. 연습 무리 진행(UI가 큰 안내를 띄운다)
    autoFire: !(state.experiment && (!EXPERIMENT.autoFire || EXPERIMENT.noFire.includes(state.experiment))),
    // v0.16 탄막 폭주: 남은 초(없으면 0)
    overdrive: state.overdriveUntil && state.t < state.overdriveUntil ? Math.round((state.overdriveUntil - state.t) * 10) / 10 : 0,
    practice: state.practice ? { kind: state.practice.kind, phase: state.practice.phase, left: state.practice.left, count: state.practice.count } : null,
    // v0.18 캐릭터·무기
    character: characterOf(state),
    builds: buildCounts(state),
    weapons: Object.fromEntries(WEAPON_IDS.map(id => [id, weaponLevel(state, id)])),
    // v0.19 등대 불빛 { hp, maxHp, low, gnawers }
    beacon: state.voyage ? null : beaconSnapshot(state),
    // v0.20 구조 목표 { rescued, goal, done, waiting(누리가 등대에서 기다림), need }
    mission: state.voyage ? null : missionSnapshot(state),
    voyage: voyageHud(state), // v0.35 항해: 배 단계 · 태운 사람 · 이어 부수기 · 단 장비 | null
    // v0.19 밤 장면: midboss {name, hp, phase2}|null · elites [{id, kind, hp}] · wave {index, kind, warning, active, dirX?, dirY?}
    // · threats {gnawers, owls} · bossDue(보스 오는 초) · marks [{kind: 'wave'|'elite'|'midboss'|'boss', at, index?, wave?}]
    ...(state.voyage ? seaHud(state) : nightHud(state)),
    // v0.19 가방(Core-A): { weapons, gear, lighthouse, caravan, gifts } 항목마다 { id, name, icon, level, max, line, next, evolved, evoReady, evoGear, … }
    items: itemsHud(state),
    rerolls: state.cards.rerolls,
    canReroll: canReroll(state),
    offerEmber: Boolean(state.cards.offerEmber), // v0.27 불씨 능력 창
    offerForm: state.cards.offerForm || null, // v0.27 진화 갈래 창(무기 id)
    // v0.28 주워 쓰는 판: 창 종류('start' 첫 무기 | 'fuse' 진화 | 'level') · 지금 진화할 수 있는 첫 짝 { weapon, el, name } | null
    offerKit: state.cards.offerKit || null,
    fuse: fuseHud(state),
    byWeapon: state.draft ? state.stats.byWeapon : null, // 무기별 피해(가방)
    embers: embersHud(state), // v0.27 되찾은 불씨 수 · 고른 능력
    chest: state.chest, // 상자 열림 창 { id, gold, x, y, rewards, waited } | null
    // v0.21 성장(Core-M): seals(줄에 선 봉인 무기 id) · revives(남은 일어서기)
    ...metaHud(state),
  };
}

// 깬 순간의 장면을 눌러서 넘긴다(다음 틱에 판이 끝난다)
export function skipDawn(state) {
  if (state.phase === 'dawn') state.endTimer = Math.max(state.endTimer, 60);
}

// 결과 화면·오너 테스트 로그에 쓰는 판 요약.
export function runSummary(state) {
  const s = state.stats;
  return {
    result: state.result,
    seed: state.seed,
    firstNight: state.firstNight,
    time: Math.round(state.t),
    level: state.level,
    light: state.light,
    kills: s.kills,
    banks: s.banks,
    banked: s.banked,
    maxLine: s.maxLine,
    burstKills: s.burstKills,
    flareKills: s.flareKills || 0,
    maxBurstKills: s.maxBurstKills,
    drops: s.drops,
    recovered: s.recovered,
    heartsLost: s.heartsLost,
    hurtLog: (s.hurtLog || []).slice(0, 40), // v0.32 [[시각, 까닭], …]
    stunned: s.stunned,
    cards: s.cards.map(card => card.id),
    bankLog: s.bankLog,
    dropLog: s.dropLog,
    deathCause: s.deathCause,
    firstKillAt: s.firstKillAt,
    firstJoinAt: s.firstJoinAt,
    firstBankAt: s.firstBankAt,
    firstBurstAt: s.firstBurstAt,
    bossAt: s.bossAt,
    bossDefeatedAt: s.bossDefeatedAt,
    dawnAt: s.dawnAt,
    gifts: Object.entries(state.cards.gifts).filter(([, owned]) => owned).map(([id]) => id),
    named: [...new Set(s.namedBanked)],
    // v0.12
    golds: s.golds,
    dazzling: s.dazzling,
    maxK: s.maxK,
    goldLog: s.goldLog,
    // v0.27 둘째 진화도 "진화한 무기"다. 고른 갈래는 forms { 무기 id: 'b' }(첫째는 적지 않는다)
    evolved: [...Object.entries(state.cards.evolved).filter(([, on]) => on).map(([id]) => id), ...Object.keys(state.cards.evolvedB || {}).filter(id => state.cards.evolvedB[id])],
    forms: Object.fromEntries(Object.keys(state.cards.evolvedB || {}).filter(id => state.cards.evolvedB[id]).map(id => [id, 'b'])),
    goldGifts: Object.entries(state.cards.goldGifts).filter(([, on]) => on).map(([id]) => id),
    wicks: s.cards.filter(card => card.id === 'wick').length,
    goldWindows: s.goldWindows,
    // v0.14 핵심 재미 실험 기록(실험 판만)
    experiment: state.experiment ? { ...s.exp, radii: s.exp.radii ? s.exp.radii.slice(-60) : undefined } : null,
    practice: state.practice ? { phase: state.practice.phase, at: state.practice.endedAt >= 0 ? Math.round(state.practice.endedAt * 10) / 10 : null } : null,
    character: characterOf(state),
    weapons: Object.fromEntries(WEAPON_IDS.filter(id => weaponLevel(state, id) > 0).map(id => [id, weaponLevel(state, id)])),
    byCause: { ...(s.byCause || {}) },
    kinds: { ...(s.kinds || {}) }, // v0.19 종류별 처치(도감)
    // v0.20 구조 목표·랭크 { grade, score, parts[{id, label, max, score, note}], goal, rescued, missionMet }
    mission: state.voyage ? null : missionSnapshot(state), // v0.35 항해에는 구출 목표가 없다
    missionAt: s.missionAt ?? null,
    dawnBlockedAt: s.dawnBlockedAt ?? null,
    rank: computeRank(state),
    startItems: s.startItems ? [...s.startItems] : [], // v0.32 엽전으로 산 시작 아이템
    ...(state.voyage ? { voyage: voyageSummary(state) } : null), // v0.35 항해: 배 · 태운 사람 · 들이받은 수
    goldN: goldThresholds(state).n,
    goldK: goldThresholds(state).k,
    nearMiss: s.nearMiss || 0,
    // 예고(130초)에 닿기 전에 판이 끝났으면 사건을 본 것으로 치지 않는다.
    event: state.event && state.event.stage !== 'scheduled' ? { id: state.event.id, success: state.event.success, golds: state.event.golds, bestK: state.event.bestK, kidsHome: state.event.kidsHome, kidsFound: state.event.kidsFound,
      ...(state.event.crowdTotal ? { crowdHome: state.event.crowdHome } : null) } : null, // 장날: 등대로 데려온 사람 수
    slot80: state.options.slot80,
    night: state.night.id,
    difficulty: state.difficulty, // v0.20 'normal' | 'deep'(깊은 밤, Core-N)
    step: state.step, // v0.27 스테이지 단계 1~5
    tipsNew: [...s.tipsNew],
    // v0.19 밤 장면: midbossAt · midbossDefeatedAt · elites(쓰러뜨린 우두머리 수) · stolen(부엉이가 채 간 주민) · gnawersKilled · beaconLost
    ...nightSummary(state),
    // v0.19 경제(Core-A): 이번 판 가방(단계 > 0), 진화 기록, 연 상자, 밝힌 등롱, 빛 방울로 모은 빛, 다시 뽑기
    items: Object.fromEntries(Object.entries(state.cards.owned).filter(([id, level]) => level > 0 && (ITEM_BY_ID[id] || KIT_IDS.has(id))).map(([id, level]) => [id, state.draft ? kitLevelOf(state, id) : level])),
    evolutions: s.evolutions.map(item => ({ ...item })),
    embers: embersSummary(state), // v0.27 불씨 능력: 고른 것 · 창마다 나온 것
    // v0.28 주워 쓰는 판: 진화한 순서 [{ weapon, el, t, plus, name }] · 첫 창에 나온 무기 · 무기마다 준 피해와 처치(큰 순서)
    fusions: state.draft ? state.draft.fusions.map(item => ({ ...item, plus: state.draft.fused[item.weapon].plus, name: kitName(state, item.weapon) })) : null,
    startOffer: state.draft ? [...state.draft.startOffer] : null,
    byWeapon: Object.fromEntries(Object.entries(s.byWeapon || {}).sort((a, b) => b[1].dmg - a[1].dmg).map(([id, row]) => [id, { dmg: Math.round(row.dmg), kills: row.kills }])),
    chests: s.chests,
    lanternsLit: s.lanternsLit,
    motes: s.motes,
    rerollsUsed: s.rerollsUsed,
    // v0.21 성장(Core-M): seals(맡긴 봉인) · sealsLost · revived · midbossKills · sealCash · nested · nestRescued · moruRescued · shards(엽전) { total, parts }
    ...metaSummary(state),
  };
}
