// v0.21 성장 시뮬(QA). 봇이 (a) 성장 단계마다 판을 돌아 새벽 비율을 재고, (b) 판 이어 하기(판 → 엽전 → 구매 → 다음 판)로
// 첫 새벽까지 걸린 판 수의 분포를 낸다. 설계: docs/design/afterlight-v021-growth.md §2(비용·엽전), §3.6(난이도 목표), §10(계약).
// 테스트 계획: docs/qa/afterlight-v021-plan.md
// - 병합 뒤(core-m): startNight(options.meta) → applyMeta, src/growth.js(metaFor·trainCost·buyTraining·weaponCost·buyWeapon·buyEvo·
//   shardsFor), save.applyRun(…).growth를 그대로 탄다.
// - 병합 전(v0.20): 없는 함수·필드는 건너뛴다(stub). options.meta는 createRun이 모르는 옵션이라 판은 v0.20 그대로 돌고,
//   비용·엽전·봉인 발견은 이 파일의 설계표 대리값으로 센다. 어느 쪽을 탔는지는 보고서 "계약 점검"에 적는다.
// - 봉인 발견(병합 전 대리): 중간 보스를 쓰러뜨린 뒤 한 번이라도 맡겼으면 그 캐릭터의 다음 봉인. 새벽이 오면 땅·줄의 봉인은 모두 맡긴 것
//   (PM 결정)이라 새벽 판은 떨군 봉인 전부 + 전설.
// - 대장간(PM 결정): 대장장이 모루를 판에서 구해야 열린다(닫힌 동안 판마다 2:30 북쪽에 이름 있는 주민으로 나온다). 닫혀 있으면 찾은 봉인도
//   못 푼다. 병합 전 모루 대리 = 2:50 뒤에 한 번이라도 맡김(또는 그 뒤까지 간 새벽 판). --forge로 옛 규칙·처음부터 열림과 비교한다.
// - 이름: 재화는 엽전(코드 id shards), 마을 식구(people).
// - 첫 판은 언제나 피오 튜토리얼이다(main.js·createRun 규칙). 그래서 다올·도담 판 이어 하기도 1판째는 피오로 돈다.
// - 캐릭터 특기(§2.2b, 9종)는 그 판 캐릭터 것만 판 안에 적용된다. 판 이어 하기는 그 캐릭터 특기만 산다.
// - D5 막 숨 고르기(actBreak·actGift)와 D6 부엉이 둥지(nestDrop·nestRescue·nestGone)를 판마다 센다(병합 뒤).
// 봇 결과는 완주 가능성과 수치 분포의 증거일 뿐 재미의 증거가 아니다. config 수치는 PM에게 제안만 한다.
//
// 사용법(무거운 실행은 .work/tools/browser-lock.sh로 감싼다. 이 PC는 메모리 4GB):
//   node scripts/meta-sim.mjs [--mode=stages|campaign|both] [--chars=pio,daol,dodam] [--seeds=20] [--first=1]
//     [--stages=0,early,mid,end,end-deep,none] [--event=alt|none(쉼표로 둘 다)]            ← (a) 성장 단계별
//     [--rules=cheap,power,seal,char(,forge = v0.22 ★ 먼저)] [--forge=moru,seal,open] [--max-runs=12] [--continue] [--stub-seals=midboss|none]   ← (b) 판 이어 하기
//     [--workers=2] [--src=src] [--out=docs/qa/….md] [--json=artifacts/v021/….json] [--no-write] [--label=이름] [--determinism]
//   node scripts/meta-sim.mjs --from-json=a.json,b.json [--out=…md] [--label=…]   (나눠 돌린 원자료를 합쳐 보고서만 다시 그린다)
// 단계 none = options.meta를 넘기지 않는 옛 동작(병합 전에는 v0.20 기준선 그대로).
// v0.22(docs/qa/afterlight-v022-plan.md): 판마다 시그니처 기록(sig, scripts/qa-signature.mjs) · 보고서 1-6절 · 계약 v0.22 줄 · 단계 ★(중반 주 무기 ★2, 끝 모두 ★5) · 규칙 forge.
//   같은 훈련 A/B(해방·벼림 규칙)는 scripts/meta-ab.mjs.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
// v0.22 시그니처 지표(머금기·껍데기·우리·막 보스·시험 칸·★): 추적기와 표는 balance.mjs와 함께 쓴다
import { createSignatureTracker, signatureTables, signatureContract, SIG_API } from './qa-signature.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// 10분 판 + 새벽이 막힌 채 이어지는 밤까지 넉넉히. 넘으면 시간 초과로 센다(옛 exp-balance 900초는 6분 판 기준).
const GUARD_SECONDS = 1500;
// 표본 시각(초): 2:30 · 5:00 · 6:00 · 8:30 · 9:30 · 10:00 — 레벨 목표(§3.3)와 구조 목표 "8:30 전에"(§3.4)를 본다.
const CHECKS = Object.freeze([150, 300, 360, 510, 570, 600]);
// 막 시작 시각(§3.1 가정치). 요약에 act가 없을 때(병합 전) 판 길이로 "도달한 막"을 어림한다.
const ACT_AT = Object.freeze({ 2: 220, 3: 440 });
// §10.2 새 사건. 병합 뒤 실제로 나오는지 판마다 센다(계약 점검).
const CONTRACT_EVENTS = Object.freeze(['actChange', 'actBreak', 'actGift', 'sealDrop', 'sealJoin', 'sealBanked', 'sealLost', 'sealThief', 'nestDrop', 'nestRescue', 'nestGone', 'revive', 'spiderSpit', 'webLand', 'wispBlink', 'wispBoom', 'boarAim', 'boarCharge']);
const CONTRACT_EVENT_SET = new Set(CONTRACT_EVENTS);
// D5 막 쉼표 동안 "새 적이 나오지 않는다(보스·중간 보스 제외)"를 셀 때 빼는 종류: 사과가 갈라진 애벌레, 중간 보스·보스와 그 소환
const BREAK_EXEMPT = new Set(['worm', 'spiderling', 'kingBurr', 'queenSpider', 'beetle']);

// ── 캐릭터와 좋은 봇(§3.6: 피오 균형, 다올 고리, 도담 설치) ──
export const CHARS = Object.freeze({
  pio: Object.freeze({ experiment: null, bot: 'balanced', name: '피오(균형)' }),
  daol: Object.freeze({ experiment: 'weaver', bot: 'threadLoop', name: '다올(고리)' }),
  dodam: Object.freeze({ experiment: 'builder', bot: 'builder', name: '도담(설치)' }),
});
const CHAR_IDS = Object.keys(CHARS);

// ── 설계표: §2.2 공통 훈련 · §2.2b 캐릭터 특기(단계별 비용), §2.3 무기 해방 ──
// 캐릭터 특기 칸: A(대기·시간 40·70·110·160) · B(범위·지속 30·60·100) · C(하나 더 120·220)
export const SPECIALTIES = Object.freeze({
  pio: Object.freeze(['pioRate', 'pioReach', 'pioExtra']),
  daol: Object.freeze(['daolThread', 'daolField', 'daolExtra']),
  dodam: Object.freeze(['dodamReady', 'dodamLife', 'dodamExtra']),
});
const SPEC_SLOT_COSTS = Object.freeze([Object.freeze([40, 70, 110, 160]), Object.freeze([30, 60, 100]), Object.freeze([120, 220])]);
// 판 안 키(§10.2 D4): mult는 단계마다 step만큼(대기·준비는 줄어든다), add는 단계 수 그대로. 병합 전 대리 meta에만 쓴다.
const SPEC_EFFECT = Object.freeze({
  pioRate: { mult: 'pioCooldown', step: -0.05 }, pioReach: { mult: 'pioRange', step: 0.08 }, pioExtra: { add: 'pioExtra' },
  daolThread: { mult: 'daolThread', step: 0.08 }, daolField: { mult: 'daolField', step: 0.06 }, daolExtra: { add: 'daolExtra' },
  dodamReady: { mult: 'dodamReady', step: -0.06 }, dodamLife: { mult: 'dodamLife', step: 0.1 }, dodamExtra: { add: 'dodamExtra' },
});
const SPEC_CHAR = Object.freeze(Object.fromEntries(Object.entries(SPECIALTIES).flatMap(([c, ids]) => ids.map(id => [id, c]))));
const SPEC_KEY = id => SPEC_EFFECT[id].mult || SPEC_EFFECT[id].add;
const SPEC_KEYS = new Set(Object.keys(SPEC_EFFECT).map(SPEC_KEY));
export const TRAIN_COSTS = Object.freeze({
  heart: Object.freeze([60, 120, 200]),
  power: Object.freeze([30, 50, 80, 120, 170]),
  swift: Object.freeze([25, 45, 70, 100]),
  haste: Object.freeze([40, 70, 110, 160]),
  reach: Object.freeze([20, 40, 70]),
  study: Object.freeze([35, 60, 95, 140]),
  beacon: Object.freeze([30, 60, 100]),
  reroll: Object.freeze([80, 160]),
  revive: Object.freeze([250]),
  ...Object.fromEntries(Object.values(SPECIALTIES).flatMap(ids => ids.map((id, slot) => [id, SPEC_SLOT_COSTS[slot]]))),
});
const TRAIN_IDS = Object.keys(TRAIN_COSTS);
const COMMON_IDS = TRAIN_IDS.filter(id => !SPEC_CHAR[id]);
const TRAIN_NAME = {
  heart: '하트', power: '힘', swift: '발걸음', haste: '손놀림', reach: '끌림', study: '배움', beacon: '등대', reroll: '다시 뽑기', revive: '일어서기',
  pioRate: '연사', pioReach: '멀리 쏘기', pioExtra: '부채살', daolThread: '긴 실', daolField: '넓은 장판', daolExtra: '장판 하나 더',
  dodamReady: '손빠름', dodamLife: '튼튼한 설치', dodamExtra: '하나 더',
};
// 사는 순서: 싼 무기 둘 → 전설. 처음 무기는 늘 열려 있다(v0.36부터 무기는 봉인이 아니라 대장간에서 엽전으로 산다).
// STAGES의 seals = 이 순서 앞에서부터 가진 수, arms = 그 밖에 싼 것부터 더 산 무기 수, evo = 산 진화 횟수.
export const SEALS = Object.freeze({
  pio: Object.freeze({ start: Object.freeze(['split', 'firefly']), seals: Object.freeze(['spray', 'top']), legend: 'milkyway' }),
  daol: Object.freeze({ start: Object.freeze(['silk', 'blaze']), seals: Object.freeze(['spray', 'top']), legend: 'moonHalo' }),
  dodam: Object.freeze({ start: Object.freeze(['turret', 'totem']), seals: Object.freeze(['spray', 'top']), legend: 'fireTower' }),
});
export const UNSEAL_COSTS = Object.freeze([300, 400, 3000]);
// v0.22 §6 대장간 강화 ★1~5: 단계 비용(엽전), 전설 ×1.5. 병합 전에는 대리(stub)가 이 표로 사고 profile.meta.forge에 적는다(판에는 영향 없음).
export const FORGE_COSTS = Object.freeze([200, 400, 800, 1500, 2500]);
export const FORGE_LEGEND_SCALE = 1.5;
// 성장 단계의 "주 무기"(중반 ★2): 피오 빛탄(정체성·§7 등불 지팡이), 다올 불 장판(고리·불씨, v0.21 처치 몫 1위), 도담 포탑(포탑·불새 1위)
export const MAIN_WEAPON = Object.freeze({ pio: 'split', daol: 'blaze', dodam: 'turret' });
const forgeStepCost = (star, legend) => Math.round(FORGE_COSTS[star] * (legend ? FORGE_LEGEND_SCALE : 1));
const WEAPON_NAME = { orbit: '회전 등불', meteor: '별똥별', milkyway: '은하수', iceField: '얼음 장판', zapField: '번개 장판', moonHalo: '달무리', totem: '화염 토템', scarecrow: '허수아비', fireTower: '불꽃 요새', split: '빛탄', firefly: '반딧불', silk: '빛실', blaze: '불 장판', turret: '포탑', landmine: '지뢰', spray: '파동', top: '톱날' };
// 훈련 단계당 효과(§2.2). 병합 전 대리 meta의 mult에만 쓴다(실제 곱은 core-m metaFor·applyMeta가 정한다).
const TRAIN_STEP = Object.freeze({ power: 0.08, swift: 0.04, haste: 0.04, reach: 0.2, study: 0.08 });

// ── 성장 단계(§3.6). seals = 봉인 순서 앞에서부터 찾고 해방한 수. specA·specB·specC = 그 캐릭터 특기 칸(§2.2b) ──
const TRAIN_MAX = Object.freeze({ ...Object.fromEntries(COMMON_IDS.map(id => [id, TRAIN_COSTS[id].length])), specA: 4, specB: 3, specC: 2 });
export const STAGES = Object.freeze({
  none: Object.freeze({ label: 'meta 없음(옛 동작)', meta: false }),
  0: Object.freeze({ label: '0: 훈련 0 · 처음 무기 2개', train: Object.freeze({}), seals: 0 }),
  // 설계 정의 그대로(하트1·힘2·발1·손1 + 봉인 1 = 305). 설계 문서의 "약 400"과 다르다(PM 확인 필요).
  early: Object.freeze({ label: '초반: 하트1·힘2·발걸음1·손놀림1 + 봉인 1', train: Object.freeze({ heart: 1, power: 2, swift: 1, haste: 1 }), seals: 1 }),
  // 설계는 "약 1,000"만 정했다. QA 정의: 초반을 고르게 넓히고 특기 A·B 1단계, 봉인 2까지(1,010).
  // v0.22 §6·§13: 성장 단계에 대장간 ★를 넣는다. 초반 ★0 · 중반 주 무기(MAIN_WEAPON) ★2(160) · 끝 열린 무기 모두 ★5(무기 4개 × 900 + 전설 1,350 = 4,950).
  // v0.33 값에서 길을 한 칸씩 갈 때의 성장(시작 아이템에 판마다 150을 쓰는 사람, 처음 닿았을 때 그때까지 번 엽전):
  // 과수원1 0 · 갯마을1 early0(1,100) · 과수원2 early(2,200) · 갯마을2 early1(2,750) · 과수원3 early2(4,450) · 갯마을3 early3(6,350)
  // · 과수원4 mid(8,850) · 갯마을4 mid2(11,250) · 과수원5 late(13,650) · 갯마을5 late2(19,400)
  early1: Object.freeze({ label: '초반 + 끌림1·배움1', train: Object.freeze({ heart: 1, power: 2, swift: 1, haste: 1, reach: 1, study: 1 }), seals: 1 }),
  early3: Object.freeze({ label: '초반 뒤 + 하트2·발걸음2', train: Object.freeze({ heart: 2, power: 3, swift: 2, haste: 2, reach: 1, study: 1 }), seals: 1, arms: 2 }),
  early2: Object.freeze({ label: '초반 뒤: 하트1·힘3·발걸음1·손놀림2·끌림1·배움1 + 봉인 1', train: Object.freeze({ heart: 1, power: 3, swift: 1, haste: 2, reach: 1, study: 1 }), seals: 1, arms: 1 }),
  mid0: Object.freeze({ label: '중반 앞: 하트2·힘3·발걸음2·손놀림2·끌림1·배움1 + 특기 A2 + 봉인 2 + 주 무기 ★1', train: Object.freeze({ heart: 2, power: 3, swift: 2, haste: 2, reach: 1, study: 1, specA: 2 }), seals: 2, arms: 1, forge: Object.freeze({ main: 1 }) }),
  mid: Object.freeze({ label: '중반: 하트2·힘3·발걸음1·손놀림2·끌림1·배움2·등대1·다시 뽑기1 + 특기 A1·B1 + 봉인 2 + 주 무기 ★2', train: Object.freeze({ heart: 2, power: 3, swift: 1, haste: 2, reach: 1, study: 2, beacon: 1, reroll: 1, specA: 1, specB: 1 }), seals: 2, arms: 2, forge: Object.freeze({ main: 2 }) }),
  mid2: Object.freeze({ label: '중반 가운데: 하트2·힘4·발걸음2·손놀림2·끌림1·배움2·등대1·다시 뽑기1 + 특기 A1·B1 + 봉인 2 + 주 무기 ★2', train: Object.freeze({ heart: 2, power: 4, swift: 2, haste: 2, reach: 1, study: 2, beacon: 1, reroll: 1, specA: 1, specB: 1 }), seals: 2, arms: 3, forge: Object.freeze({ main: 2 }) }),
  late: Object.freeze({ label: '중반 뒤: 하트2·힘4·발걸음2·손놀림3·끌림1·배움2·등대1·다시 뽑기1 + 특기 A2·B1 + 봉인 2 + 주 무기 ★2', train: Object.freeze({ heart: 2, power: 4, swift: 2, haste: 3, reach: 1, study: 2, beacon: 1, reroll: 1, specA: 2, specB: 1 }), seals: 2, arms: 4, evo: 1, forge: Object.freeze({ main: 2 }) }),
  // v0.33 두 마을을 번갈아 가는 길(설계 docs/design/afterlight-v033-road-and-bosses.md §1): 갯마을 1단계 early0 · 갯마을 5단계 late2 · 그 뒤 late3
  early0: Object.freeze({ label: '한 마을 깬 뒤: 하트1·힘1·끌림1(1,100)', train: Object.freeze({ heart: 1, power: 1, reach: 1 }), seals: 0 }),
  late2: Object.freeze({ label: '후반: 하트3·힘4·발걸음3·손놀림3·끌림2·배움3·등대1·다시 뽑기1 + 특기 A2·B1 + 봉인 2 + 주 무기 ★2(19,400)', train: Object.freeze({ heart: 3, power: 4, swift: 3, haste: 3, reach: 2, study: 3, beacon: 1, reroll: 1, specA: 2, specB: 1 }), seals: 2, arms: 5, evo: 1, forge: Object.freeze({ main: 2 }) }),
  late3: Object.freeze({ label: '후반 뒤: late2 + 힘5·등대2·특기 B2 + 주 무기 ★3(24,800)', train: Object.freeze({ heart: 3, power: 5, swift: 3, haste: 3, reach: 2, study: 3, beacon: 2, reroll: 1, specA: 2, specB: 2 }), seals: 2, arms: 6, evo: 1, forge: Object.freeze({ main: 3 }) }),
  end: Object.freeze({ label: '끝: 공통 훈련 전부 + 그 캐릭터 특기 전부 + 봉인 2 + 전설 + 열린 무기 모두 ★5', train: TRAIN_MAX, seals: 3, arms: 99, evo: 3, forge: Object.freeze({ all: 5 }) }),
  'end-deep': Object.freeze({ label: '끝 + 깊은 밤', train: TRAIN_MAX, seals: 3, arms: 99, evo: 3, forge: Object.freeze({ all: 5 }), difficulty: 'deep' }),
  // 첫 판(튜토리얼): 0단계 meta + firstNight. 튜토리얼은 언제나 피오라 --chars=pio로만 잰다(§3.5 "보통 2막에서 쓰러진다", 엽전 120~180)
  first: Object.freeze({ label: '첫 판(튜토리얼, 피오, 성장 0)', train: Object.freeze({}), seals: 0, firstNight: true }),
});
const STAGE_ORDER = ['none', 'first', '0', 'early', 'mid', 'end', 'end-deep'];

// 판 이어 하기 구매 규칙. "먼저"인 규칙은 그 물건을 살 돈이 모자라면 다른 것을 사지 않고 모은다(사람이 목표를 두고 모으는 모양).
export const RULES = Object.freeze({
  cheap: '싼 것부터',
  power: '힘·하트 먼저',
  seal: '봉인을 찾으면 해방 먼저',
  char: '특기 먼저',
  forge: '★ 먼저(주 무기부터, v0.22)',
});

// §3.6 · §2.1 · §3.3 · §3.4 목표. 비율은 0~1, 시각은 초.
export const TARGETS = Object.freeze({
  dawn: Object.freeze({ first: [0, 0.15], 0: [0, 0.15], early: [0.35, 0.6], mid: [0.75, 0.9], end: [0.95, 1], 'end-deep': [0.6, 0.8] }),
  // 설계 §3.6(3차): 성장 0 쓰러지는 시각은 QA 2차 실측(3막 초입 8:05~8:17)을 받아들였다 → 보스(9:00) 전 5:30~9:00으로 본다(옛 5:30~7:30)
  fallMedian: Object.freeze({ first: [330, 540], 0: [330, 540] }),
  firstDawnRun: [2, 4], // PM 리서치 반영(2026-12-07): 3~5 → 2~4, 중앙 3
  firstDawnMedian: 3,
  shardsFirstRun: [120, 180],
  shardsDawnRun: [350, 450],
  levels: Object.freeze({ 10: 150, 20: 360, 28: 570 }),
  levelSlack: 30,
  missionBy: 510,
});

const clone = value => JSON.parse(JSON.stringify(value));
const r1 = value => Math.round(value * 10) / 10;

// ───────── 코어 읽기(병합 뒤에만 있는 모듈은 없으면 null) ─────────
export async function loadCore(src = resolve(ROOT, 'src')) {
  const url = p => pathToFileURL(resolve(src, p)).href;
  const optional = p => (existsSync(resolve(src, p)) ? import(url(p)) : Promise.resolve(null));
  const [sim, bot, config, items, save, growth] = await Promise.all([
    import(url('core/sim.js')), import(url('core/bot.js')), import(url('core/config.js')), import(url('core/items.js')), import(url('save.js')), optional('growth.js'),
  ]);
  return { sim, bot, config, items, save, growth };
}

// ───────── 성장 API: 병합 뒤 src/growth.js, 없으면 설계표 대리(stub) ─────────
function blankMeta() {
  return {
    shards: 0, earnedTotal: 0, spentTotal: 0, people: 0,
    train: Object.fromEntries(TRAIN_IDS.map(id => [id, 0])),
    weapons: Object.fromEntries(CHAR_IDS.map(c => [c, { found: [], open: [] }])),
    buildings: { training: false, forge: false, tower: false },
    seen: {},
  };
}

// §2.1 엽전 설계식(대리이자 병합 뒤 비교값). midbossKills는 판 사건(midbossKilled)으로 센다: 병합 뒤 중간 보스가 둘이 된다.
// "봉인을 다 찾았으면 +30"은 프로필에 달린 값이라 여기서는 빼고, 병합 뒤 실제 값과의 차이로 본다.
export function designShards(summary, extra = {}) {
  const midboss = extra.midbossKills ?? (summary.midbossDefeatedAt != null ? 1 : 0);
  const boss = summary.bossDefeatedAt != null ? 1 : 0;
  const dawn = summary.result === 'dawn' ? 1 : 0;
  const parts = [
    { id: 'rescued', n: summary.banked || 0, amount: summary.banked || 0 },
    { id: 'time', n: summary.time || 0, amount: Math.floor((summary.time || 0) / 6) },
    { id: 'kills', n: summary.kills || 0, amount: Math.floor((summary.kills || 0) / 20) },
    { id: 'midboss', n: midboss, amount: 30 * midboss },
    { id: 'boss', n: boss, amount: 60 * boss },
    { id: 'dawn', n: dawn, amount: 50 * dawn },
    { id: 'first', n: summary.firstNight ? 1 : 0, amount: summary.firstNight ? 30 : 0 },
  ];
  const raw = parts.reduce((sum, part) => sum + part.amount, 0);
  return { total: summary.difficulty === 'deep' ? Math.round(raw * 1.5) : raw, parts };
}

// 병합 전 봉인 발견 대리: 중간 보스를 쓰러뜨린 뒤 한 번이라도 맡겼으면 다음 봉인.
// PM 결정(2026-12-07): 새벽이 오면 땅이나 줄에 있는 봉인(부엉이가 나르는 중인 것은 빼고)은 모두 맡긴 것으로 친다
// → 새벽 판은 떨군 봉인 전부 + 전설(보스가 떨군다). 병합 전에는 부엉이가 봉인을 나르지 않으니 예외가 없다.
function proxySeals(summary, char, found, killedAt) {
  const S = SEALS[char];
  const queue = S.seals.filter(id => !found.includes(id));
  const out = [];
  const dawn = summary.result === 'dawn';
  const banksAfter = t => (summary.bankLog || []).some(bank => bank.t > t);
  for (const at of killedAt) if (queue.length && (dawn || banksAfter(at))) out.push(queue.shift());
  if (dawn && !found.includes(S.legend)) out.push(S.legend);
  return out;
}

// 병합 전 모루 대리(PM 결정: 대장간은 대장장이 모루를 판에서 구한 뒤 열린다. 모루는 대장간이 닫힌 동안 판마다 2:30 무렵 북쪽에
// 이름 있는 주민으로 나온다): 2:30 + 20초(데리러 가는 시간) 뒤에 한 번이라도 맡겼으면 구한 것으로 본다. 새벽 판은 줄에 있던 것도 맡긴다.
export const MORU_AT = 150;
const MORU_REACH = 20;
function proxyMoru(summary) {
  if (summary.result === 'dawn' && (summary.time || 0) >= MORU_AT + MORU_REACH) return true;
  return (summary.bankLog || []).some(bank => bank.t >= MORU_AT + MORU_REACH);
}

export function growthApi(core) {
  const g = core.growth || {};
  const has = name => typeof g[name] === 'function';
  const used = {}; // 함수 이름 → 'real' | 'stub'(보고서 계약 점검)
  const note = (name, real) => { used[name] = real ? 'real' : 'stub'; };
  const metaOf = profile => profile.meta || blankMeta();
  const wallet = profile => Number(metaOf(profile).shards) || 0;
  const trainLevel = (profile, id) => Number(metaOf(profile).train?.[id]) || 0;
  const weaponsOf = (profile, char) => metaOf(profile).weapons?.[char] || { found: [], open: [] };
  const isFound = (profile, char, id) => (weaponsOf(profile, char).found || []).includes(id) || (has('buyWeapon') && id !== SEALS[char].legend); // 파는 무기는 찾지 않아도 산다
  const isOpen = (profile, char, id) => (weaponsOf(profile, char).open || []).includes(id) || (metaOf(profile).arms || []).includes(id);
  const forgeOpen = profile => Boolean(metaOf(profile).buildings?.forge);
  const sealList = char => [...SEALS[char].seals, SEALS[char].legend];
  // 실제 함수 반환을 { ok, profile, cost }로 맞춘다(새 profile만 돌려주는 구현도 받는다).
  const asBuy = (result, before) => {
    if (!result || typeof result !== 'object') return { ok: false, profile: before, cost: null };
    if (result.profile) return { ok: result.ok !== false, profile: result.profile, cost: result.cost ?? null };
    if (result.meta) return { ok: true, profile: result, cost: null };
    return { ok: false, profile: before, cost: null };
  };

  const newProfile = () => {
    const profile = core.save.defaultProfile();
    note('profile.meta', Boolean(profile.meta));
    if (!profile.meta) profile.meta = blankMeta();
    return profile;
  };
  const trainCost = (profile, id) => {
    note('trainCost', has('trainCost'));
    if (has('trainCost')) return g.trainCost(profile, id) ?? null;
    return TRAIN_COSTS[id][trainLevel(profile, id)] ?? null;
  };
  const buyTraining = (profile, id) => {
    note('buyTraining', has('buyTraining'));
    if (has('buyTraining')) return asBuy(g.buyTraining(profile, id), profile);
    const cost = TRAIN_COSTS[id][trainLevel(profile, id)];
    if (cost == null || wallet(profile) < cost) return { ok: false, profile, cost: cost ?? null };
    const next = clone(profile);
    next.meta.shards -= cost;
    next.meta.spentTotal += cost;
    next.meta.train[id] = trainLevel(profile, id) + 1;
    next.meta.buildings = { ...(next.meta.buildings || {}), training: true };
    return { ok: true, profile: next, cost };
  };
  const unsealCost = (char, id) => {
    note('weaponCost', has('weaponCost'));
    if (has('weaponCost')) return g.weaponCost(core.save.defaultProfile(), char, id) ?? null; // v0.36 무기를 판다
    if (has('unsealCost')) return g.unsealCost(char, id) ?? null;
    const index = sealList(char).indexOf(id);
    return index < 0 ? null : UNSEAL_COSTS[index];
  };
  const canUnseal = (profile, char, id) => {
    note('canBuyWeapon', has('canBuyWeapon'));
    if (has('canBuyWeapon')) return Boolean(g.canBuyWeapon(profile, char, id));
    if (has('canUnseal')) return Boolean(g.canUnseal(profile, char, id));
    const cost = unsealCost(char, id);
    return cost != null && forgeOpen(profile) && isFound(profile, char, id) && !isOpen(profile, char, id) && wallet(profile) >= cost;
  };
  const unsealWeapon = (profile, char, id) => {
    note('buyWeapon', has('buyWeapon'));
    if (has('buyWeapon')) return asBuy(g.buyWeapon(profile, char, id), profile);
    if (has('unsealWeapon')) return asBuy(g.unsealWeapon(profile, char, id), profile);
    const cost = unsealCost(char, id);
    // 대장간이 닫혀 있으면 찾은 봉인도 풀 수 없다(발견 기록은 남는다)
    if (cost == null || !forgeOpen(profile) || !isFound(profile, char, id) || isOpen(profile, char, id) || wallet(profile) < cost) return { ok: false, profile, cost };
    const next = clone(profile);
    next.meta.shards -= cost;
    next.meta.spentTotal += cost;
    next.meta.weapons[char].open.push(id);
    return { ok: true, profile: next, cost };
  };
  // v0.36 한 판에 진화할 수 있는 수를 늘린다. 옛 src에는 없다
  const buyEvo = profile => (has('buyEvo') ? asBuy(g.buyEvo(profile), profile) : { ok: false, profile, cost: null });
  // 그 캐릭터에게 파는 무기, 싼 것부터(전설 빼고). 옛 src면 비어 있다
  const saleList = (profile, char) => (has('buyWeapon') ? g.forgeWeapons(profile, char).filter(item => !item.legend && item.state === 'sale').sort((a, b) => (a.full || a.cost) - (b.full || b.cost)).map(item => item.id) : []);
  // §10.2 state.meta 모양의 판 옵션. 병합 전에는 v0.20이 무시하므로 판에 영향이 없다.
  const metaFor = (profile, char) => {
    note('metaFor', has('metaFor'));
    if (has('metaFor')) return g.metaFor(profile, char);
    const t = metaOf(profile).train;
    const lv = id => Number(t[id]) || 0;
    const w = weaponsOf(profile, char);
    const S = SEALS[char];
    const mult = {
      damage: 1 + TRAIN_STEP.power * lv('power'), speed: 1 + TRAIN_STEP.swift * lv('swift'), cooldown: 1 - TRAIN_STEP.haste * lv('haste'),
      magnet: 1 + TRAIN_STEP.reach * lv('reach'), light: 1 + TRAIN_STEP.study * lv('study'),
    };
    const add = {};
    for (const id of SPECIALTIES[char]) {
      const fx = SPEC_EFFECT[id];
      if (fx.mult) mult[fx.mult] = 1 + fx.step * lv(id);
      else add[fx.add] = lv(id);
    }
    return {
      char,
      train: { ...t },
      mult,
      add,
      open: [...S.start, ...w.open],
      sealQueue: S.seals.filter(id => !w.found.includes(id)),
      legendSeal: w.found.includes(S.legend) ? null : S.legend,
      revives: lv('revive'),
    };
  };
  const shardsFn = summary => {
    note('shardsFor', has('shardsFor'));
    if (!has('shardsFor')) return null;
    const result = g.shardsFor(summary);
    if (typeof result === 'number') return { total: result, parts: null };
    return result && typeof result === 'object' ? { total: Number(result.total) || 0, parts: result.parts || null } : null;
  };
  // 판이 끝난 뒤: 실제 save.applyRun(병합 뒤 growth를 돌려준다). 없으면 대리로 엽전·봉인 발견을 profile.meta에 더한다.
  const settle = (profile, summary, runChar, extra) => {
    const result = core.save.applyRun(profile, summary);
    let next = result.profile;
    const growth = result.growth;
    note('applyRun.growth', Boolean(growth));
    if (growth && typeof growth === 'object') {
      if (!next.meta) next = { ...next, meta: clone(profile.meta) };
      const gained = typeof growth.shards === 'number' ? growth.shards : Number(growth.shards?.total) || 0;
      return { profile: next, gained, parts: growth.parts || null, newSeals: [...(growth.newSeals || [])], proxy: false };
    }
    // 병합 전 save.normalizeProfile은 모르는 필드(meta)를 버린다: 판 전 meta를 이어 붙인다.
    next = { ...next, meta: clone(metaOf(profile)) };
    const sh = shardsFn(summary) || designShards(summary, extra);
    const m = next.meta;
    m.shards += sh.total;
    m.earnedTotal += sh.total;
    m.people += summary.banked || 0;
    const w = m.weapons[runChar];
    const real = Array.isArray(summary.seals);
    const fromRun = real ? summary.seals : extra.stubSeals === 'midboss' ? proxySeals(summary, runChar, w.found, extra.killedAt || []) : [];
    const newSeals = [];
    for (const id of fromRun) if (!w.found.includes(id)) { w.found.push(id); newSeals.push(id); }
    m.buildings = { ...(m.buildings || {}), training: true }; // 훈련장은 첫 판 뒤 열린다(§2.5)
    if (!m.buildings.forge && (extra.forge || 'moru') === 'moru' && proxyMoru(summary)) m.buildings.forge = true; // 모루 대리
    return { profile: next, gained: sh.total, parts: sh.parts, newSeals, proxy: !real && extra.stubSeals === 'midboss' };
  };
  // v0.22 §6 대장간 ★(§12.6 forgeCost · forgeWeapon). 대리: 열린 무기(처음 무기 · 푼 봉인 · 푼 전설)만, 대장간이 열려 있어야 한다.
  // v0.28부터 ★은 캐릭터가 아니라 무기에 붙는다(meta.forge[무기]). 옛 자리만 보면 늘 0이라 '★2까지'가 ★5까지 벼려졌다(v0.32에 고침)
  const forgeStar = (profile, char, id) => Number(metaOf(profile).forge?.[id] ?? metaOf(profile).forge?.[char]?.[id]) || 0;
  const forgeable = (profile, char, id) => (has('forgeCost') ? g.forgeCost(profile, char, id) != null : SEALS[char].start.includes(id) || isOpen(profile, char, id));
  const forgeCost = (profile, char, id) => {
    note('forgeCost', has('forgeCost'));
    if (has('forgeCost')) return g.forgeCost(profile, char, id) ?? null;
    const star = forgeStar(profile, char, id);
    if (star >= FORGE_COSTS.length || !forgeable(profile, char, id)) return null;
    return forgeStepCost(star, id === SEALS[char].legend);
  };
  const forgeWeapon = (profile, char, id) => {
    note('forgeWeapon', has('forgeWeapon'));
    if (has('forgeWeapon')) {
      const result = g.forgeWeapon(profile, char, id);
      const r = asBuy(result, profile);
      return { ...r, star: result?.star ?? forgeStar(r.profile, char, id), reason: result?.reason ?? null };
    }
    const cost = forgeCost(profile, char, id);
    if (cost == null || !forgeOpen(profile) || wallet(profile) < cost) return { ok: false, profile, cost, star: forgeStar(profile, char, id), reason: cost == null ? 'max' : !forgeOpen(profile) ? 'locked' : 'shards' };
    const next = clone(profile);
    next.meta.shards -= cost;
    next.meta.spentTotal += cost;
    next.meta.forge = next.meta.forge || {};
    next.meta.forge[char] = { ...(next.meta.forge[char] || {}) };
    next.meta.forge[char][id] = forgeStar(profile, char, id) + 1;
    return { ok: true, profile: next, cost, star: next.meta.forge[char][id], reason: null };
  };
  return { used, has, newProfile, wallet, trainLevel, trainCost, buyTraining, sealList, unsealCost, canUnseal, unsealWeapon, buyEvo, saleList, isFound, isOpen, forgeOpen, metaFor, shardsFn, settle, forgeStar, forgeCost, forgeWeapon, forgeable };
}

// 단계 정의대로 산 프로필(실제 비용 함수를 탄다). 돈은 넉넉히 주고, 쓴 양은 지갑 차이로 잰다.
// override: 같은 훈련 A/B(scripts/meta-ab.mjs)에서 단계 정의 일부만 바꾼다(예: { forge: null } · { seals: 0, forgeOpen: true })
export function stageProfile(api, stageId, char, override = null) {
  const stage = override ? { ...STAGES[stageId], ...override } : STAGES[stageId];
  let profile = api.newProfile();
  profile.tutorialDone = true;
  profile.runs = Math.max(1, profile.runs || 0);
  profile.meta.shards = 1e6;
  // 0단계는 대장간이 닫힌 프로필(병합 뒤 그 판에 모루가 나온다), 봉인을 푼 단계는 열림. 망루(첫 새벽 뒤)는 끝 단계만.
  profile.meta.buildings = { ...(profile.meta.buildings || {}), training: true, forge: stage.forgeOpen ?? stage.seals > 0, tower: stage.seals >= 3 };
  const list = api.sealList(char).slice(0, stage.seals);
  const weapons = profile.meta.weapons || (profile.meta.weapons = {});
  weapons[char] = weapons[char] || { found: [], open: [] };
  weapons[char].found = [...new Set([...(weapons[char].found || []), ...list])];
  const start = api.wallet(profile);
  const fails = [];
  for (const [key, count] of Object.entries(stage.train)) {
    const id = specId(key, char);
    for (let i = 0; i < count; i++) {
      const r = api.buyTraining(profile, id);
      if (!r.ok) { fails.push(`${id}${i + 1}`); break; }
      profile = r.profile;
    }
  }
  for (const id of list) {
    const r = api.unsealWeapon(profile, char, id);
    if (!r.ok) fails.push(id);
    else profile = r.profile;
  }
  // v0.36 싼 것부터 더 산 무기 · 산 진화 횟수
  for (const id of api.saleList(profile, char).slice(0, stage.arms || 0)) {
    const r = api.unsealWeapon(profile, char, id);
    if (!r.ok) fails.push(id);
    else profile = r.profile;
  }
  for (let i = 0; i < (stage.evo || 0); i++) {
    const r = api.buyEvo(profile);
    if (r.ok) profile = r.profile;
  }
  // v0.22 §6 대장간 ★: 해방 뒤에(열린 무기만 벼린다). 실제 forgeWeapon이 있으면 그것을 탄다.
  for (const [id, star] of forgeTargets(stage, char)) {
    while (api.forgeStar(profile, char, id) < star) {
      const r = api.forgeWeapon(profile, char, id);
      if (!r.ok) { fails.push(`★${id}${api.forgeStar(profile, char, id) + 1}${r.reason ? `(${r.reason})` : ''}`); break; }
      profile = r.profile;
    }
  }
  return { profile, spent: start - api.wallet(profile), fails };
}

// 단계의 ★ 목표: [[무기 id, ★]]. main = 주 무기만, all = 그 단계에서 열린 무기 모두(처음 무기 2 + 푼 봉인 + 푼 전설)
export function forgeTargets(stage, char) {
  const f = stage.forge;
  if (!f) return [];
  const out = [];
  if (f.all) for (const id of [...SEALS[char].start, ...[...SEALS[char].seals, SEALS[char].legend].slice(0, stage.seals)]) out.push([id, f.all]);
  else if (f.main) out.push([MAIN_WEAPON[char], f.main]);
  return out;
}

// 단계 정의의 특기 칸(specA·specB·specC) → 그 캐릭터 특기 id
const SPEC_SLOT = { specA: 0, specB: 1, specC: 2 };
function specId(key, char) {
  return key in SPEC_SLOT ? SPECIALTIES[char][SPEC_SLOT[key]] : key;
}

// 설계표로 센 단계 비용(보고서의 "설계 비용" 칸). 특기 칸 비용은 캐릭터마다 같다.
function designStageCost(stageId) {
  const stage = STAGES[stageId];
  if (stage.meta === false) return 0;
  let cost = 0;
  for (const [key, count] of Object.entries(stage.train)) for (let i = 0; i < count; i++) cost += TRAIN_COSTS[specId(key, 'pio')][i];
  for (let i = 0; i < stage.seals; i++) cost += UNSEAL_COSTS[i];
  for (const [id, star] of forgeTargets(stage, 'pio')) for (let k = 0; k < star; k++) cost += forgeStepCost(k, id === SEALS.pio.legend);
  return cost;
}

// 판 계획: alt = 실제 planNight처럼 장날·손주들을 번갈아(홀수 시드 장날 80초 도담 / 짝수 시드 손주들 80초 랑·도담), none = 사건 없음(옛 밸런스 표와 같은 판)
function planFor(mode, index) {
  if (mode === 'none') return { event: null, slot80: 'dodam' };
  if (index % 2 === 1) return { event: 'market', slot80: 'dodam' };
  return { event: 'grandkids', slot80: index % 4 === 0 ? 'rang' : 'dodam' };
}

const sortNum = list => [...list].sort((a, b) => a - b);
const quantile = (list, q) => (list.length ? sortNum(list)[Math.min(list.length - 1, Math.floor(list.length * q))] : null);
const median = list => quantile(list, 0.5);
const mean = list => (list.length ? list.reduce((sum, v) => sum + v, 0) / list.length : null);

// ───────── 한 판 ─────────
// spec: { char, seed, firstNight, event, slot80, difficulty, meta(null이면 넘기지 않음) }
// v0.27 더함: step(스테이지 단계 1~5) · embers({ open: [능력 id…] } | null) · forms(진화 갈래 고르기) — scripts/step-balance.mjs가 쓴다
export function playNight(core, api, spec) {
  const { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, hudSnapshot, STEP } = core.sim;
  const C = CHARS[spec.char];
  const first = Boolean(spec.firstNight);
  const options = { seed: spec.seed, night: spec.night || 'orchard', firstNight: first, event: first ? null : spec.event ?? null, slot80: spec.slot80 || 'dodam', experiment: first ? null : C.experiment, difficulty: spec.difficulty || 'normal' };
  if (spec.meta) options.meta = spec.meta;
  if (spec.step) options.step = spec.step;
  if (spec.items) options.startItems = spec.items; // v0.32 시작 아이템(id 목록)
  if (spec.embers !== undefined) options.embers = first ? null : spec.embers;
  if (spec.forms !== undefined) options.forms = !first && Boolean(spec.forms);
  if (spec.draft) options.draft = spec.draft; // v0.28 주워 쓰는 판
  const state = startNight(options);
  const sig = createSignatureTracker();
  sig.start(state);
  // 계약 점검(§10.2): 판을 연 직후의 새 상태 필드, 그리고 meta 곱·더하기에 다른 캐릭터 특기 키가 섞였나(그 판 캐릭터 것만 적용, §2.2b)
  const stateKeys = { meta: state.meta != null, act: 'act' in state, actBreak: 'actBreak' in state, webs: 'webs' in state };
  const own = new Set(SPECIALTIES[spec.char].map(SPEC_KEY));
  const foreign = state.meta
    ? [...Object.entries(state.meta.mult || {}).filter(([, v]) => v !== 1), ...Object.entries(state.meta.add || {}).filter(([, v]) => v !== 0)]
      .map(([k]) => k).filter(k => SPEC_KEYS.has(k) && !own.has(k))
    : [];
  const strategy = core.bot.STRATEGIES[first ? 'balanced' : C.bot];
  const bot = core.bot.createBot(spec.form || spec.start ? { ...strategy, form: spec.form, start: spec.start } : strategy); // v0.27 form: 진화 갈래 강제('a' | 'b')
  const m = {
    windows: [], // v0.28 [시각, 종류, 고른 카드, 즉시 카드뿐인 창, 즉시 카드를 골랐나]
    levelAt: {}, levelBy: {}, bankedAt: {}, hits: {}, hitsAct: {}, hitsFoe: {}, ev: {}, mids: [], actAt: {}, seal: { drop: 0, join: 0, banked: [], atDawn: 0, lost: 0, carry: [], fromDrop: [] }, revives: 0, hud: null, nan: null,
    // D5 막 숨 고르기: 쉼표 목록, 막 선물 카드 수·그 뒤 처음 고른 카드, 쉼표 동안 나온 새 적(종류별)
    brk: { list: [], gifts: 0, picks: [], spawns: {} },
    // D6 부엉이 둥지: [주민, 봉인] 칸. 채기·격파로 떨굼·도망(옛 v0.20에서도 잰다)
    // §5.1 봉인 도둑(3차, Core-M): sealGrabs·sealDrops = 봉인 상자를 채기·격파로 떨굼(owlGrab·owlDrop의 seal), thieves = 부른 도둑 수, thiefLeaves = 상자를 맡겨 떠난 도둑
    owl: { grabs: 0, drops: 0, escapes: 0, sealGrabs: 0, sealDrops: 0, thieves: 0, thiefLeaves: 0 }, nest: { drop: [0, 0], rescue: [0, 0], gone: [0, 0] },
  };
  let breakUntil = null;
  let giftPending = false;
  // QA 3차: 봉인 상자마다 떨어진 시각·처음 줄에 선 시각 → 맡길 때(새벽 자동 맡김 제외) 줄→맡김 · 떨굼→맡김 초(튀어 나가기 300의 효과)
  const sealDropAt = new Map();
  const sealJoinAt = new Map();
  const dt = [];
  const dt3 = [];
  let peak = 0;
  let steps = 0;
  let check = 0;
  let still = 0;
  let lastT = -1;
  let stuck = null;
  while (state.phase !== 'ended') {
    if (state.t > GUARD_SECONDS || steps++ > 60 * GUARD_SECONDS * 2) break;
    if (state.phase === 'cards') {
      const pick = bot.pickCard(state);
      const card = state.cards.offer.find(item => item.id === pick);
      m.windows.push([r1(state.t), state.cards.offerKit || (state.cards.offerGold ? 'gold' : state.cards.offerEmber ? 'ember' : 'level'), pick, state.cards.offer.every(item => item.kind === 'instant') ? 1 : 0, card && card.kind === 'instant' ? 1 : 0]);
      if (giftPending) { m.brk.picks.push(pick); giftPending = false; } // 막 선물 뒤 처음 열린 카드 창에서 고른 것
      chooseCard(state, pick);
    } else if (state.phase === 'chest') {
      m.windows.push([r1(state.t), 'chest', '', 0, 0]);
      claimChest(state);
    }
    const input = bot.input(state);
    const t0 = performance.now();
    stepNight(state, STEP, input);
    const ms = performance.now() - t0;
    sig.step(state, STEP);
    if (state.phase === 'playing' && state.hitStop <= 0) {
      dt.push(ms);
      if (state.act != null ? state.act >= 3 : state.t >= ACT_AT[3]) dt3.push(ms);
      if (state.enemies.length > peak) peak = state.enemies.length;
    }
    // 모르는 멈춤 단계(병합 뒤 새 창 등)에 갇히면 30초(틱 1800번) 뒤 빠져나와 기록한다
    if (state.t > lastT) { lastT = state.t; still = 0; } else if (++still > 1800) { stuck = state.phase; break; }
    // NaN 감시(30틱마다): 순간이동·돌진처럼 새 움직임이 좌표를 깨뜨리면 처음 한 번만 적는다
    if (!m.nan && steps % 30 === 0) {
      const bad = [state.player, ...state.line, ...state.enemies, ...(state.webs || [])].find(item => !Number.isFinite(item.x) || !Number.isFinite(item.y));
      if (bad) m.nan = { t: r1(state.t), kind: bad.kind || bad.named || (bad.seal ? `seal:${bad.seal}` : 'villager') };
    }
    while (check < CHECKS.length && state.t >= CHECKS[check]) {
      m.levelBy[CHECKS[check]] = state.level;
      m.bankedAt[CHECKS[check]] = state.stats.banked;
      check++;
    }
    if (!m.hud && state.t >= 60 && state.phase === 'playing') {
      const hud = hudSnapshot(state);
      m.hud = { act: 'act' in hud, seals: 'seals' in hud, revives: 'revives' in hud, actBreak: 'actBreak' in hud };
      sig.hud(hud);
    }
    for (const e of drainEvents(state)) {
      sig.event(e);
      switch (e.type) {
        case 'levelUp': if (m.levelAt[e.level] === undefined) m.levelAt[e.level] = r1(e.t); break;
        case 'playerHit': {
          m.hits[e.cause] = (m.hits[e.cause] || 0) + 1;
          // 막마다 잃은 하트(보스전은 따로): 어디서 쓰러지는지 손잡이를 고를 때 본다
          const where = state.boss ? 'boss' : String(state.act ?? (state.t >= ACT_AT[3] ? 3 : state.t >= ACT_AT[2] ? 2 : 1));
          m.hitsAct[where] = (m.hitsAct[where] || 0) + 1;
          // v0.33 어느 보스와 싸우는 동안 무엇에 맞았나(field = 보스가 없을 때)
          const mb = state.director && state.director.midboss;
          const foe = state.boss && state.boss.state !== 'dead' ? state.boss.type : mb && !mb.dead ? mb.kind : 'field';
          (m.hitsFoe[foe] ||= {})[e.cause] = (m.hitsFoe[foe][e.cause] || 0) + 1;
          break;
        }
        case 'midbossSpawn': m.mids.push({ kind: e.kind || 'kingBurr', id: e.id, at: r1(e.t), killedAt: null }); break;
        case 'midbossKilled': {
          const open = m.mids.find(x => x.id === e.id && x.killedAt == null) || m.mids.find(x => x.killedAt == null && (!e.kind || x.kind === e.kind));
          if (open) open.killedAt = r1(e.t);
          else m.mids.push({ kind: e.kind || 'kingBurr', id: e.id, at: null, killedAt: r1(e.t) });
          break;
        }
        case 'actChange': m.actAt[e.act] = r1(e.t); break;
        case 'sealDrop': m.seal.drop++; if (!sealDropAt.has(e.id)) sealDropAt.set(e.id, e.t); break;
        case 'sealJoin': m.seal.join++; if (!sealJoinAt.has(e.id)) sealJoinAt.set(e.id, e.t); break;
        case 'sealBanked':
          m.seal.banked.push(e.weapon);
          if (!e.dawn && sealJoinAt.has(e.id)) m.seal.carry.push(r1(e.t - sealJoinAt.get(e.id)));
          if (!e.dawn && sealDropAt.has(e.id)) m.seal.fromDrop.push(r1(e.t - sealDropAt.get(e.id)));
          // PM 결정: 새벽이 오면 땅·줄의 봉인을 모두 맡긴 것으로 친다 → 새벽 순간 이후 맡김은 따로 센다
          if (e.dawn || (state.stats.dawnAt != null && e.t >= state.stats.dawnAt - 1e-6)) m.seal.atDawn++;
          break;
        case 'sealLost': m.seal.lost++; break;
        case 'revive': m.revives++; break;
        case 'actBreak':
          m.brk.list.push({ act: e.act ?? null, t: r1(e.t), dur: e.dur ?? null });
          breakUntil = state.actBreak?.until ?? e.t + (Number.isFinite(e.dur) ? e.dur : 10);
          break;
        case 'actGift': m.brk.gifts++; giftPending = true; break;
        case 'enemySpawned':
          if (breakUntil != null && e.t <= breakUntil && !BREAK_EXEMPT.has(e.kind)) m.brk.spawns[e.kind] = (m.brk.spawns[e.kind] || 0) + 1;
          break;
        case 'owlGrab': m.owl.grabs++; if (e.seal) m.owl.sealGrabs++; break;
        case 'owlDrop': m.owl.drops++; if (e.seal) m.owl.sealDrops++; break;
        case 'sealThief': m.owl.thieves += e.count || 0; break;
        case 'thiefLeave': m.owl.thiefLeaves++; break;
        case 'owlEscape': m.owl.escapes++; break;
        case 'nestDrop': m.nest.drop[e.seal ? 1 : 0]++; break;
        case 'nestRescue': m.nest.rescue[e.seal ? 1 : 0]++; break;
        case 'nestGone': m.nest.gone[e.seal ? 1 : 0]++; break;
        default: break;
      }
      if (CONTRACT_EVENT_SET.has(e.type)) m.ev[e.type] = (m.ev[e.type] || 0) + 1;
    }
  }
  const s = runSummary(state);
  const killedAt = m.mids.filter(x => x.killedAt != null).map(x => x.killedAt);
  const design = designShards(s, { midbossKills: killedAt.length });
  const fn = api.shardsFn(s);
  const realShards = typeof s.shards === 'number' ? s.shards : s.shards && typeof s.shards === 'object' ? Number(s.shards.total) : null;
  const ended = state.phase === 'ended';
  const rec = {
    char: spec.char, seed: spec.seed, firstNight: first, event: options.event, slot80: options.slot80, difficulty: state.difficulty,
    metaGiven: Boolean(spec.meta), metaApplied: state.meta != null,
    result: ended ? s.result || 'unknown' : stuck ? 'stuck' : 'timeout', time: s.time, deathCause: s.deathCause ?? null,
    act: s.act ?? state.act ?? null, actEst: s.time >= ACT_AT[3] ? 3 : s.time >= ACT_AT[2] ? 2 : 1, actAt: m.actAt,
    level: s.level, levelAt: m.levelAt, levelBy: m.levelBy,
    banked: s.banked, bankedAt: m.bankedAt, goal: s.mission?.goal ?? null, missionAt: s.missionAt ?? null,
    ...(s.tide ? { tide: s.tide } : null), // v0.33 갯마을
    kills: s.kills, heartsLost: s.heartsLost, hits: m.hits, hitsAct: m.hitsAct, hitsFoe: m.hitsFoe, byCause: { ...(s.byCause || {}) }, weapons: { ...(s.weapons || {}) },
    bossAt: s.bossAt ?? null, bossDefeatedAt: s.bossDefeatedAt ?? null, mids: m.mids,
    rank: s.rank?.grade ?? null,
    shards: { design: design.total, parts: Object.fromEntries(design.parts.map(p => [p.id, p.amount])), real: Number.isFinite(realShards) ? realShards : null, fn: fn ? fn.total : null },
    seal: m.seal, sealsSummary: Array.isArray(s.seals) ? s.seals : null, revives: m.revives, revived: s.revived ?? null,
    sumKeys: { shards: 'shards' in s, seals: 'seals' in s, act: 'act' in s, revived: 'revived' in s },
    hud: m.hud, ev: m.ev, stateKeys, foreign, brk: m.brk, owl: m.owl, nest: m.nest, named: [...(s.named || [])],
    perf: { p50: quantile(dt, 0.5), p95: quantile(dt, 0.95), max: dt.length ? dt.reduce((a, b) => (b > a ? b : a), 0) : null, act3p95: quantile(dt3, 0.95), act3n: dt3.length, peak },
    stuck, nan: m.nan,
    // v0.22 §12.4·§13 시그니처(요약 필드가 먼저, 없으면 상태·사건으로 잰 값, 둘 다 없으면 null)
    sig: sig.finish(state, s),
    // v0.27 단계 · 고른 불씨 능력 · 진화 갈래 · 진화 기록
    step: s.step ?? 1, embers: s.embers ? s.embers.powers : null, forms: s.forms || {}, evolutions: (s.evolutions || []).map(e => ({ id: e.id, t: e.t, form: e.form || 'a', ...(e.el ? { el: e.el } : {}) })),
    // v0.28 주워 쓰는 판: 진화 · 무기마다 준 피해와 처치 · 창
    fusions: s.fusions || null, byWeapon: s.byWeapon || null, startOffer: s.startOffer || null, windows: m.windows, items: s.items || null,
  };
  return { rec, summary: s, killedAt };
}

// ───────── (a) 성장 단계별 한 판 ─────────
function runStageJob(core, api, job) {
  const stage = STAGES[job.stage];
  let meta = null;
  let spent = 0;
  let fails = [];
  if (stage.meta !== false) {
    const sp = stageProfile(api, job.stage, job.char);
    meta = api.metaFor(sp.profile, job.char);
    spent = sp.spent;
    fails = sp.fails;
  }
  const plan = stage.firstNight ? { event: null, slot80: 'dodam' } : planFor(job.eventMode, job.index);
  const { rec } = playNight(core, api, { char: job.char, seed: job.seed, firstNight: Boolean(stage.firstNight), ...plan, difficulty: stage.difficulty || 'normal', meta });
  return { kind: 'stage', stage: job.stage, eventMode: job.eventMode, index: job.index, spent, setupFails: fails, ...rec };
}

// ───────── (b) 판 이어 하기 ─────────
// 살 수 있는 다음 물건: 공통 훈련 · 그 캐릭터 특기(다른 캐릭터 특기는 이 캐릭터 판에 안 듣는다)의 다음 단계
// + 대장간이 열렸으면 찾았고 아직 안 푼 그 캐릭터 봉인(닫혀 있으면 찾아도 못 푼다)
function shopList(api, profile, char) {
  const list = [];
  [...COMMON_IDS, ...SPECIALTIES[char]].forEach((id, order) => {
    const cost = api.trainCost(profile, id);
    if (cost != null) list.push({ kind: SPEC_CHAR[id] ? 'spec' : 'train', id, cost, order });
  });
  if (api.forgeOpen(profile)) {
    api.sealList(char).forEach((id, i) => {
      if (api.isFound(profile, char, id) && !api.isOpen(profile, char, id)) list.push({ kind: 'unseal', id, cost: api.unsealCost(char, id), order: 100 + i });
    });
    // v0.22 §6 대장간 ★: 실제 forgeWeapon이 있을 때만 가게에 올린다(병합 전 대리 ★는 판에 듣지 않아 엽전만 버리게 된다)
    if (api.has('forgeWeapon')) {
      [...SEALS[char].start, ...api.sealList(char)].forEach((id, i) => {
        if (!api.forgeable(profile, char, id)) return;
        const cost = api.forgeCost(profile, char, id);
        if (cost != null) list.push({ kind: 'forge', id: `forge:${id}`, weapon: id, cost, order: 200 + (id === MAIN_WEAPON[char] ? 0 : 1 + i) });
      });
    }
  }
  return list;
}

// 대장간 열림 규칙(PM 결정 2026-12-07: 모루). 판 이어 하기에서 규칙끼리 첫 새벽 차이를 잰다.
// moru = 대장장이 모루(이름 있는 주민)를 판에서 구하면(병합 뒤 실제 applyRun, 병합 전 대리) · seal = 옛 규칙(첫 봉인을 맡기면) · open = 처음부터 열림(비교)
export const FORGE_RULES = Object.freeze({ moru: '모루를 구하면(새 규칙)', seal: '첫 봉인을 맡기면(옛 규칙)', open: '처음부터 열림(비교)' });
function applyForgeRule(profile, forge) {
  const m = profile.meta;
  if (!m || forge === 'moru') return profile;
  const anyFound = Object.values(m.weapons || {}).some(w => (w.found || []).length > 0);
  // seal은 실제 게임이 모루로 열었어도 옛 규칙대로 되돌린다(찾은 봉인이 없으면 닫힘)
  m.buildings = { ...(m.buildings || {}), forge: forge === 'open' ? true : anyFound };
  return profile;
}

const byCost = (a, b) => a.cost - b.cost || a.order - b.order;

export function buyByRule(api, profile, char, rule) {
  const bought = [];
  const rejected = [];
  const skip = new Set(); // 실제 함수가 거절한 물건은 이번 장보기에서 빼고 나머지는 계속 산다
  for (let guard = 0; guard < 64; guard++) {
    const list = shopList(api, profile, char).filter(o => !skip.has(o.id));
    const money = api.wallet(profile);
    const cheapest = () => list.filter(o => o.cost <= money).sort(byCost)[0] || null;
    let pick;
    if (rule === 'power') {
      const focus = list.filter(o => o.kind === 'train' && (o.id === 'power' || o.id === 'heart')).sort(byCost)[0];
      pick = focus ? (focus.cost <= money ? focus : null) : cheapest();
    } else if (rule === 'char') {
      const focus = list.filter(o => o.kind === 'spec').sort(byCost)[0];
      pick = focus ? (focus.cost <= money ? focus : null) : cheapest();
    } else if (rule === 'seal') {
      const seal = list.filter(o => o.kind === 'unseal').sort((a, b) => a.order - b.order)[0];
      pick = seal ? (seal.cost <= money ? seal : null) : cheapest();
    } else if (rule === 'forge') {
      // v0.22 ★ 먼저: 주 무기 ★부터(가게에 ★가 없으면 = 병합 전 · 대장간 닫힘 → 싼 것부터)
      const star = list.filter(o => o.kind === 'forge').sort((a, b) => a.order - b.order || a.cost - b.cost)[0];
      pick = star ? (star.cost <= money ? star : null) : cheapest();
    } else pick = cheapest();
    if (!pick) break;
    const r = pick.kind === 'unseal' ? api.unsealWeapon(profile, char, pick.id) : pick.kind === 'forge' ? api.forgeWeapon(profile, char, pick.weapon) : api.buyTraining(profile, pick.id);
    if (!r.ok) { rejected.push({ id: pick.id, cost: pick.cost, wallet: money }); skip.add(pick.id); continue; } // 실제 함수가 거절: 계약 점검에 남긴다
    profile = r.profile;
    bought.push(pick.kind === 'unseal' ? `seal:${pick.id}` : pick.kind === 'forge' ? `★${pick.weapon}${api.forgeStar(profile, char, pick.weapon)}` : `${pick.id}${api.trainLevel(profile, pick.id)}`);
  }
  return { profile, bought, rejected };
}

function runCampaign(core, api, { char, rule, forge, index, maxRuns, keepGoing, stubSeals, cache }) {
  let profile = applyForgeRule(api.newProfile(), forge);
  const runs = [];
  let firstDawn = null;
  let forgeAt = api.forgeOpen(profile) ? 0 : null; // 대장간이 열린 판(0 = 처음부터)
  for (let k = 1; k <= maxRuns; k++) {
    // 실제 판 계획(튜토리얼 → 장날 → 손주들 번갈아). 과수원만 간다.
    const plan = core.save.planRun(profile, 'orchard');
    const runChar = plan.firstNight ? 'pio' : char;
    const meta = api.metaFor(profile, runChar);
    const seed = index * 101 + (k - 1) * 7919; // 규칙끼리 같은 시드 줄(차이는 구매에서만 나오게)
    const spec = { char: runChar, seed, firstNight: plan.firstNight, event: plan.event, slot80: plan.slot80, difficulty: 'normal', meta };
    // 이 빌드가 options.meta를 무시하면(병합 전) meta만 다른 판은 같은 판이다 → 캐시 열쇠에서 meta를 뺀다
    const key = JSON.stringify(cache.metaIgnored ? { ...spec, meta: null } : spec);
    let hit = cache.get(key);
    if (!hit) {
      hit = playNight(core, api, spec);
      cache.set(key, hit);
      if (spec.meta && cache.metaIgnored === undefined) cache.metaIgnored = !hit.rec.metaApplied;
    }
    const { rec, summary, killedAt } = hit;
    const settled = api.settle(profile, summary, runChar, { stubSeals, killedAt, midbossKills: killedAt.length, forge });
    profile = applyForgeRule(settled.profile, forge);
    const moru = forgeAt == null && api.forgeOpen(profile); // 이 판 뒤 대장간이 열렸다(모루를 구함)
    if (moru) forgeAt = k;
    const shop = buyByRule(api, profile, char, rule);
    profile = shop.profile;
    const meta2 = profile.meta || {};
    runs.push({
      k, char: runChar, seed, first: plan.firstNight, event: plan.event, metaApplied: rec.metaApplied,
      result: rec.result, time: rec.time, act: rec.act, actEst: rec.actEst, level: rec.level, banked: rec.banked,
      design: rec.shards.design, gained: settled.gained, newSeals: settled.newSeals, proxySeals: settled.proxy,
      bought: shop.bought, rejected: shop.rejected, wallet: api.wallet(profile), spentTotal: Number(meta2.spentTotal) || 0,
      train: { ...(meta2.train || {}) }, open: [...(meta2.weapons?.[char]?.open || [])],
      found: [...(meta2.weapons?.[char]?.found || [])], forge: api.forgeOpen(profile), moru,
    });
    if (rec.result === 'dawn' && firstDawn == null) {
      firstDawn = k;
      if (!keepGoing) break;
    }
  }
  return { kind: 'campaign', char, rule, forge, index, firstDawn, forgeAt, maxRuns, runs };
}

function runJob(core, api, job, opts) {
  if (job.kind === 'stage') return [runStageJob(core, api, job)];
  // 한 시드의 모든 캐릭터·규칙을 한 워커에서: 1판째 튜토리얼(피오·빈 meta)은 모두 같아 한 번만 돈다(결정적 시뮬이라 같은 판)
  const cache = new Map();
  const out = [];
  // 대장간 규칙끼리도 봉인을 풀 수 있게 되기 전까지는 같은 판이라 캐시를 같이 쓴다
  for (const forge of job.forges || ['moru']) for (const char of job.chars) for (const rule of job.rules) {
    out.push(runCampaign(core, api, { char, rule, forge, index: job.index, maxRuns: opts.maxRuns, keepGoing: opts.keepGoing, stubSeals: opts.stubSeals, cache }));
  }
  return out;
}

// 결정성: 같은 시드·옵션 두 번이면 요약이 같아야 한다(state.rng만 쓰는 계약, §10.4)
function determinism(core, api) {
  const spec = { char: 'pio', seed: 4242, firstNight: false, event: 'market', slot80: 'dodam', difficulty: 'normal', meta: api.metaFor(stageProfile(api, 'early', 'pio').profile, 'pio') };
  const a = playNight(core, api, spec).summary;
  const b = playNight(core, api, spec).summary;
  return { same: JSON.stringify(a) === JSON.stringify(b), time: a.time };
}

// ───────── 워커 ─────────
async function runAll(jobs, workers, src, opts) {
  const results = [];
  const used = {};
  let det = null;
  const started = Date.now();
  let done = 0;
  const report = () => {
    done++;
    if (done % 10 === 0 || done === jobs.length) process.stderr.write(`  ${done}/${jobs.length} · ${((Date.now() - started) / 1000).toFixed(0)}초\n`);
  };
  const take = msg => {
    if (msg.kind === 'api') Object.assign(used, msg.used);
    else if (msg.kind === 'determinism') det = msg.det;
    else if (msg.kind === 'jobDone') report();
    else results.push(msg);
  };
  if (workers <= 1) {
    const core = await loadCore(src);
    const api = growthApi(core);
    if (opts.determinism) det = determinism(core, api);
    for (const job of jobs) { for (const out of runJob(core, api, job, opts)) results.push(out); report(); }
    Object.assign(used, api.used);
    return { results, used, det };
  }
  const chunks = Array.from({ length: workers }, () => []);
  jobs.forEach((job, i) => chunks[i % workers].push(job));
  await Promise.all(chunks.filter(c => c.length).map((chunk, w) => new Promise((ok, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: chunk, src, opts: { ...opts, determinism: opts.determinism && w === 0 } } });
    worker.on('message', take);
    worker.on('error', fail);
    worker.on('exit', code => (code === 0 ? ok() : fail(new Error(`워커 종료 ${code}`))));
  })));
  return { results, used, det };
}

// ───────── 보고서 ─────────
const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '-' : Number(v).toFixed(d));
const pct = (k, n) => (n ? `${Math.round((100 * k) / n)}%` : '-');
const mmss = v => {
  if (v == null || !Number.isFinite(v)) return '-';
  const s = Math.round(v);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
function wilson(k, n) {
  if (!n) return null;
  const z = 1.96;
  const p = k / n;
  const den = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / den;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
const ci = (k, n) => { const w = wilson(k, n); return w ? `${Math.round(100 * w[0])}–${Math.round(100 * w[1])}%` : '-'; };
// 판정: 점 추정이 범위 안이면 PASS, 95% 구간이 범위와 아예 겹치지 않으면 FAIL, 그 사이는 경계(시드를 늘려 다시 잰다)
function judgeRate(k, n, range) {
  if (!range || !n) return '-';
  const p = k / n;
  if (p >= range[0] - 1e-9 && p <= range[1] + 1e-9) return 'PASS';
  const [lo, hi] = wilson(k, n);
  return hi < range[0] || lo > range[1] ? 'FAIL' : '경계';
}
const inRange = (v, [lo, hi]) => v != null && v >= lo - 1e-9 && v <= hi + 1e-9;
const topHits = (list, n = 4) => {
  const sum = {};
  for (const r of list) for (const [k, v] of Object.entries(r.hits || {})) sum[k] = (sum[k] || 0) + v;
  return Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${k} ${fmt(v / list.length, 1)}`).join(' · ') || '-';
};
const levelAtMed = (list, L) => { const at = list.map(r => r.levelAt?.[L]).filter(v => v != null); return `${mmss(median(at))}(${at.length})`; };
const EVENT_NAME = { none: '사건 없음', alt: '장날·손주들' };
// 쓰러진 판의 죽음 원인(많은 순) · 시간 초과
const deathCauses = list => {
  const c = {};
  for (const r of list) if (r.result !== 'dawn') { const k = r.result === 'fallen' ? r.deathCause || '?' : r.result; c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '-';
};
// 왕밤송이가 막 숨 고르기(3:40) 때 아직 살아 있었나(PM: 많으면 중간 보스 1 시각을 당기거나 체력 조정)
const burrAliveAtBreak = r => (r.mids || []).some(mb => mb.kind === 'kingBurr' && mb.at != null && mb.at <= ACT_AT[2] && (mb.killedAt == null ? r.time > ACT_AT[2] : mb.killedAt > ACT_AT[2]));
const reachedAct = r => r.act ?? r.actEst;

function renderStages(results, md) {
  const groups = new Map();
  for (const r of results) {
    if (r.kind !== 'stage') continue;
    const key = `${r.stage}|${r.char}|${r.eventMode}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  if (!groups.size) return;
  const keys = [...groups.keys()].sort((a, b) => {
    const [sa, ca, ea] = a.split('|');
    const [sb, cb, eb] = b.split('|');
    return STAGE_ORDER.indexOf(sa) - STAGE_ORDER.indexOf(sb) || CHAR_IDS.indexOf(ca) - CHAR_IDS.indexOf(cb) || ea.localeCompare(eb);
  });
  const label = key => { const [s, c, e] = key.split('|'); return `${s} · ${CHARS[c].name} · ${EVENT_NAME[e] || e}`; };
  md.push('## 1. 성장 단계별(§3.6)');
  md.push('');
  md.push('단계 정의(설계표 비용): ' + STAGE_ORDER.filter(id => keys.some(k => k.startsWith(`${id}|`))).map(id => `**${id}** ${STAGES[id].label}(${designStageCost(id)})`).join(' · ') + '.');
  md.push('');
  // 한눈 요약: 병합 전 기준선과 병합 뒤 표를 같은 칸으로 비교한다(클리어율 · 판 길이 · 쓰러진 시각 · 레벨 시각 · 맡긴 주민)
  md.push('### 1-0. 한눈 요약');
  md.push('');
  md.push('| 단계 · 캐릭터 · 판 | 판 | 새벽(클리어) | 판 길이 중앙 | 쓰러진 판 · 쓰러진 시각 중앙 | Lv5 | Lv10 | Lv15 | 맡긴 주민 중앙 |');
  md.push('|---|---|---|---|---|---|---|---|---|');
  const glance = (name, list) => {
    const wins = list.filter(r => r.result === 'dawn').length;
    const falls = list.filter(r => r.result === 'fallen').map(r => r.time);
    const lv = L => { const at = list.map(r => r.levelAt?.[L]).filter(v => v != null); return `${mmss(median(at))}(${at.length})`; };
    md.push(`| ${name} | ${list.length} | ${wins} (${pct(wins, list.length)}) | ${mmss(median(list.map(r => r.time)))} | ${falls.length} · ${mmss(median(falls))} | ${lv(5)} | ${lv(10)} | ${lv(15)} | ${fmt(median(list.map(r => r.banked)))} |`);
  };
  for (const key of keys) glance(label(key), groups.get(key));
  // 단계·판마다 세 캐릭터를 합친 줄(캐릭터가 둘 이상일 때)
  const pooled = new Map();
  for (const key of keys) { const [s, , e] = key.split('|'); const k2 = `${s}|${e}`; if (!pooled.has(k2)) pooled.set(k2, []); pooled.get(k2).push(...groups.get(key)); }
  for (const [k2, rows] of pooled) {
    if (new Set(rows.map(r => r.char)).size < 2) continue;
    const [s, e] = k2.split('|');
    glance(`**${s} · 셋 합 · ${EVENT_NAME[e] || e}**`, rows);
  }
  md.push('');
  md.push('### 1-1. 판정');
  md.push('');
  md.push('판정: 점 추정이 목표 안 PASS · 95% 구간이 목표와 겹치지 않으면 FAIL · 그 사이 경계(시드를 늘려 다시). 막은 요약 `act`가 없으면 판 길이로 어림(2막 3:40 · 3막 7:20, 표시 *).');
  md.push('');
  md.push('| 단계 · 캐릭터 · 판 | 새벽 | 95% 구간 | 목표 · 판정 | 쓰러진 시각 중앙(p25–p75) · 목표 | 막 도달 1/2/3 | 판 길이 중앙(최소–최대) | 쓴 엽전(설계) | meta 적용 | 등대 꺼짐 패배(≤10%) | 죽음 원인 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const key of keys) {
    const list = groups.get(key);
    const [stage] = key.split('|');
    const n = list.length;
    const wins = list.filter(r => r.result === 'dawn').length;
    const target = TARGETS.dawn[stage];
    const falls = list.filter(r => r.result === 'fallen').map(r => r.time);
    const fallT = TARGETS.fallMedian[stage];
    const fallMed = median(falls);
    const est = list.some(r => r.act == null) ? '*' : '';
    const acts = [1, 2, 3].map(a => list.filter(r => reachedAct(r) >= a).length).join('/');
    const times = list.map(r => r.time);
    const spent = median(list.map(r => r.spent));
    md.push(`| ${label(key)} | ${wins}/${n} (${pct(wins, n)}) | ${ci(wins, n)} | ${target ? `${Math.round(target[0] * 100)}~${Math.round(target[1] * 100)}% ${judgeRate(wins, n, target)}` : '-'} | ${mmss(fallMed)} (${mmss(quantile(falls, 0.25))}–${mmss(quantile(falls, 0.75))}, ${falls.length}판)${fallT ? ` · ${mmss(fallT[0])}~${mmss(fallT[1])} ${falls.length ? (inRange(fallMed, fallT) ? 'PASS' : 'FAIL') : '-'}` : ''} | ${acts}${est} | ${mmss(median(times))} (${mmss(Math.min(...times))}–${mmss(Math.max(...times))}) | ${fmt(spent)}(${designStageCost(stage)}) | ${list.filter(r => r.metaApplied).length}/${list.filter(r => r.metaGiven).length} | ${pct(list.filter(r => r.result === 'fallen' && r.deathCause === 'lighthouse').length, n)} | ${deathCauses(list)} |`);
  }
  md.push('');
  md.push('### 1-2. 레벨 · 구조 · 보스');
  md.push('');
  md.push(`레벨 목표(§3.3): Lv10 2:30 · Lv20 6:00 · Lv28 9:30(±${TARGETS.levelSlack}초). 구조 목표(§3.4): 좋은 손이면 8:30 전에 채운다. 레벨 칸 = 도달 판 중앙(도달 판 수).`);
  md.push('');
  md.push('| 단계 · 캐릭터 · 판 | Lv5 | Lv10 | Lv15 | Lv20 | Lv28 | 끝 레벨 중앙 | 맡긴 주민 중앙(최소–최대) | 5:00 · 8:30 맡김 중앙 | 목표 · 달성 시각 중앙(달성 판) | 8:30 전 달성 | 보스 도달 · 보스전 중앙 | 중간 보스(종류: 격파/등장 · 싸움 중앙) | 랭크 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const key of keys) {
    const list = groups.get(key);
    const banked = list.map(r => r.banked);
    const at = T => median(list.map(r => r.bankedAt?.[T]).filter(v => v != null));
    const mission = list.map(r => r.missionAt).filter(v => v != null);
    const fights = list.filter(r => r.bossDefeatedAt != null && r.bossAt != null).map(r => r.bossDefeatedAt - r.bossAt);
    const kinds = {};
    for (const r of list) for (const mb of r.mids || []) {
      const k = (kinds[mb.kind] = kinds[mb.kind] || { seen: 0, killed: 0, fights: [] });
      if (mb.at != null) k.seen++;
      if (mb.killedAt != null) { k.killed++; if (mb.at != null) k.fights.push(mb.killedAt - mb.at); }
    }
    const mids = Object.entries(kinds).map(([kind, k]) => `${kind}: ${k.killed}/${k.seen} · ${fmt(median(k.fights))}초`).join('<br>') || '-';
    const ranks = {};
    for (const r of list) if (r.rank) ranks[r.rank] = (ranks[r.rank] || 0) + 1;
    const goal = median(list.map(r => r.goal).filter(v => v != null));
    md.push(`| ${label(key)} | ${levelAtMed(list, 5)} | ${levelAtMed(list, 10)} | ${levelAtMed(list, 15)} | ${levelAtMed(list, 20)} | ${levelAtMed(list, 28)} | ${fmt(median(list.map(r => r.level)))} | ${fmt(median(banked))} (${Math.min(...banked)}–${Math.max(...banked)}) | ${fmt(at(300))} · ${fmt(at(510))} | ${fmt(goal)} · ${mmss(median(mission))}(${mission.length}) | ${mission.filter(t => t <= TARGETS.missionBy).length}/${list.length} | ${list.filter(r => r.bossAt != null).length}/${list.length} · ${fmt(median(fights))}초 | ${mids} | ${['S', 'A', 'B', 'C', 'D'].map(g => `${g}${ranks[g] || 0}`).join(' ')} |`);
  }
  md.push('');
  md.push('### 1-3. 엽전 · 일어서기 · 피격 · 부하');
  md.push('');
  md.push(`엽전 목표(§2.1): 첫 판(쓰러짐) ${TARGETS.shardsFirstRun.join('~')}, 새벽 판 ${TARGETS.shardsDawnRun.join('~')}. 판정은 실제 값(요약 \`shards.total\`, 병합 뒤)으로 하고, 실제 값이 없으면(병합 전) 설계식으로 한다. 설계식 = §2.1 원래 공식(주민 1 + 6초당 1 + 처치 20당 1 + 중간 보스 30 + 보스 60 + 새벽 50, +첫 판 30, 깊은 밤 ×1.5)이라 config \`META.shards\`를 바꾸면 실제와 달라진다(v0.21 QA가 바꿨다: 12초당 1 · 60마리당 1 · 중간 보스 20). 항목 평균도 설계식 항목이다. fn = \`growth.shardsFor\`.`);
  md.push('');
  md.push('| 단계 · 캐릭터 · 판 | 실제 중앙: 쓰러진 판 · 새벽 판 | 목표 판정(새벽 판 · 첫 판은 쓰러진 판도) | 설계식 중앙: 쓰러진 판 · 새벽 판 · fn 중앙(전체) | 설계식 항목 평균(주민·시간·처치·중간 보스·보스·새벽) | 일어서기/판 | 피격 원인(판 평균, 상위 4) | 막별 맞은 하트(판 평균 1·2·3·보스전) | 틱 p50/p95 · 3막 p95(ms) · 적 최대 | 시간 초과·멈춤·NaN |');
  md.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const key of keys) {
    const list = groups.get(key);
    const dawnS = list.filter(r => r.result === 'dawn').map(r => r.shards.design);
    const fallS = list.filter(r => r.result !== 'dawn').map(r => r.shards.design);
    const real = list.map(r => r.shards.real).filter(v => v != null);
    // 판정은 실제 값(없으면 설계식). 첫 판(튜토리얼) 단계는 쓰러진 판의 첫 판 목표도 본다
    const actual = r => r.shards.real ?? r.shards.design;
    const dawnA = list.filter(r => r.result === 'dawn').map(actual);
    const fallA = list.filter(r => r.result !== 'dawn').map(actual);
    const verdicts = [];
    // 깊은 밤은 ×1.5라 §2.1 목표(보통 판)가 없다 → 판정하지 않는다
    if (list[0]?.difficulty === 'deep') verdicts.push('깊은 밤 ×1.5: 목표 없음');
    else if (dawnA.length) verdicts.push(`새벽 ${inRange(median(dawnA), TARGETS.shardsDawnRun) ? 'PASS' : 'FAIL'}`);
    if (list[0]?.firstNight && fallA.length) verdicts.push(`첫 판 ${inRange(median(fallA), TARGETS.shardsFirstRun) ? 'PASS' : 'FAIL'}`);
    const fn = list.map(r => r.shards.fn).filter(v => v != null);
    const part = id => fmt(mean(list.map(r => r.shards.parts?.[id] || 0)));
    const p = key2 => fmt(median(list.map(r => r.perf?.[key2]).filter(v => v != null)), 3);
    md.push(`| ${label(key)} | ${fmt(median(fallA))}(${fallA.length}) · ${fmt(median(dawnA))}(${dawnA.length}) | ${verdicts.join(' · ') || '-'} | ${fmt(median(fallS))} · ${fmt(median(dawnS))} · ${fmt(median(fn))} | ${['rescued', 'time', 'kills', 'midboss', 'boss', 'dawn'].map(part).join('·')} | ${fmt(mean(list.map(r => r.revives || 0)), 2)} | ${topHits(list)} | ${['1', '2', '3', 'boss'].map(k => fmt(mean(list.map(r => r.hitsAct?.[k] || 0)), 1)).join('·')} | ${p('p50')}/${p('p95')} · ${p('act3p95')} · ${Math.max(...list.map(r => r.perf?.peak || 0))} | ${list.filter(r => r.result === 'timeout').length}·${list.filter(r => r.result === 'stuck').length}·${list.filter(r => r.nan).length}${list.find(r => r.nan) ? `(${list.find(r => r.nan).nan.kind} ${mmss(list.find(r => r.nan).nan.t)})` : ''} |`);
  }
  md.push('');
  md.push('틱 시간은 워커 안 Node에서 잰 시뮬만의 값이라 비교용이다. 성능 판정(3막 최대 적: 렌더 ≤ 8ms, 시뮬 ≤ 2ms)은 브라우저 계측(scripts/perf.mjs) 몫이다.');
  md.push('');
  md.push('### 1-4. 막 숨 고르기(D5) · 부엉이 둥지(D6) · 봉인 상자');
  md.push('');
  md.push(`봉인: 새벽이 오면 땅·줄의 봉인은 모두 맡긴 것(PM 결정) → "그중 새벽에"로 따로 센다. 이름 있는 주민: 병합 뒤 대장장이 모루(대장간이 닫힌 판 2:30 북쪽)도 여기 나온다(병합 전 모루 대리의 근거: 80초 이름 있는 주민을 맡기는 비율).`);
  md.push('');
  md.push(`D5: 3:40·7:20 막 전환에 약 10초 새 적 없음(보스·중간 보스 제외) + 막 선물 카드 한 번. "쉼표 중 새 적"은 \`enemySpawned\`에서 ${[...BREAK_EXEMPT].join('·')}를 뺀 수(0이어야 한다). D6: 부엉이가 채 간 주민·봉인은 가장자리 둥지에 25초. 비율은 판 합으로 낸다(주민 · 봉인). 봉인 맡김·잃음 비율 = 맡김/떨굼 · 잃음/떨굼.`);
  md.push('');
  md.push('| 단계 · 캐릭터 · 판 | 막 쉼표/판 · 길이 중앙(초) | 쉼표 중 새 적(판 합, 종류) | 막 선물/판 · 뒤에 고른 카드(상위 3) | 부엉이 채기/판 · 격파로 떨굼 · 도망 | 둥지 떨굼(주민·봉인, 판 합) | 둥지 되찾기 비율(주민 · 봉인) | 둥지 사라짐(주민·봉인) | 봉인 떨굼/판 · 줄 · 맡김 비율(그중 새벽에) · 잃음 비율 | 이름 있는 주민 맡긴 판(종류별) | 왕밤송이 3:40 생존 | 모루 구출(2:50까지 산 판) |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  const sum = (list, f) => list.reduce((acc, r) => acc + (f(r) || 0), 0);
  const ratio = (k, n) => (n ? `${pct(k, n)}(${k}/${n})` : '-');
  for (const key of keys) {
    const list = groups.get(key);
    const breaks = list.flatMap(r => r.brk?.list || []);
    const spawns = {};
    for (const r of list) for (const [k, v] of Object.entries(r.brk?.spawns || {})) spawns[k] = (spawns[k] || 0) + v;
    const spawnN = Object.values(spawns).reduce((a, b) => a + b, 0);
    const picks = {};
    for (const r of list) for (const id of r.brk?.picks || []) picks[id] = (picks[id] || 0) + 1;
    const topPicks = Object.entries(picks).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(' · ') || '-';
    const nest = (f, i) => sum(list, r => r.nest?.[f]?.[i]);
    const sealDrop = sum(list, r => r.seal?.drop);
    const sealBanked = sum(list, r => (r.seal?.banked || []).length);
    const atDawn = sum(list, r => r.seal?.atDawn);
    const named = {};
    for (const r of list) for (const id of r.named || []) named[id] = (named[id] || 0) + 1;
    md.push(`| ${label(key)} | ${fmt(breaks.length / list.length, 2)} · ${fmt(median(breaks.map(b => b.dur).filter(v => v != null)), 1)} | ${spawnN}${spawnN ? `(${Object.entries(spawns).map(([k, v]) => `${k} ${v}`).join(' · ')})` : ''} | ${fmt(mean(list.map(r => r.brk?.gifts || 0)), 2)} · ${topPicks} | ${fmt(mean(list.map(r => r.owl?.grabs || 0)), 2)} · ${fmt(mean(list.map(r => r.owl?.drops || 0)), 2)} · ${fmt(mean(list.map(r => r.owl?.escapes || 0)), 2)} | ${nest('drop', 0)}·${nest('drop', 1)} | ${ratio(nest('rescue', 0), nest('drop', 0))} · ${ratio(nest('rescue', 1), nest('drop', 1))} | ${nest('gone', 0)}·${nest('gone', 1)} | ${fmt(sealDrop / list.length, 2)} · ${fmt(mean(list.map(r => r.seal?.join || 0)), 2)} · ${ratio(sealBanked, sealDrop)}(${atDawn}) · ${ratio(sum(list, r => r.seal?.lost), sealDrop)} | ${Object.entries(named).map(([k, v]) => `${k} ${v}/${list.length}`).join(' · ') || '-'} | ${ratio(list.filter(burrAliveAtBreak).length, list.filter(r => (r.mids || []).some(mb => mb.kind === 'kingBurr')).length)} | ${STAGES[key.split('|')[0]]?.seals === 0 ? ratio(list.filter(r => (r.named || []).includes('moru')).length, list.filter(r => r.time >= 170).length) : '-(대장간 열림)'} |`);
  }
  md.push('');  // QA 3차 §5.1 봉인 도둑: 목표(좋은 봇) 한 번이라도 채 간 판 20~40% · 끝내 잃은 판 ≤ 10%(분모 = 모든 판, Core-M 측정과 같다)
  md.push('### 1-5. 봉인 도둑 부엉이(§5.1)');
  md.push('');
  md.push('목표(좋은 봇): 한 번이라도 채 간 판 20~40% · 끝내 잃은 판 ≤ 10%(분모 = 모든 판). 줄→맡김 = 상자가 처음 줄에 선 때부터 맡길 때까지(새벽 자동 맡김 제외), 떨굼→맡김 = 상자가 떨어진 때부터(튀어 나가기 거리 포함).');
  md.push('');
  md.push('| 단계 · 캐릭터 · 판 | 상자가 줄에 선 판 | 도둑을 부른 판 | 한 번이라도 채 간 판 · 판정 | 끝내 잃은 판 · 판정 | 채기/판 · 쏘아 떨굼/판 | 줄→맡김 중앙(p25–p75, 맡김 수) | 떨굼→맡김 중앙 |');
  md.push('|---|---|---|---|---|---|---|---|');
  for (const key of keys) {
    const list = groups.get(key);
    const n = list.length;
    const joined = list.filter(r => (r.seal?.join || 0) > 0).length;
    const called = list.filter(r => (r.owl?.thieves || 0) > 0).length;
    const grabbed = list.filter(r => (r.owl?.sealGrabs || 0) > 0).length;
    const lost = list.filter(r => (r.seal?.lost || 0) > 0).length;
    const carry = list.flatMap(r => r.seal?.carry || []);
    const fromDrop = list.flatMap(r => r.seal?.fromDrop || []);
    // 판정은 상자가 거의 늘 나오는 단계(튜토리얼·성장 0·초반)만. 중반 뒤로는 봉인을 다 찾아 상자가 드물다(참고)
    const judged = ['first', '0', 'early'].includes(key.split('|')[0]);
    const judge = (k, lo, hi) => (judged ? (inRange(k / n, [lo, hi]) ? 'PASS' : 'FAIL') : '참고');
    md.push(`| ${label(key)} | ${pct(joined, n)} | ${pct(called, n)} | ${pct(grabbed, n)}(${grabbed}/${n}) · ${judge(grabbed, 0.2, 0.4)} | ${pct(lost, n)}(${lost}/${n}) · ${judge(lost, 0, 0.1)} | ${fmt(mean(list.map(r => r.owl?.sealGrabs || 0)), 2)} · ${fmt(mean(list.map(r => r.owl?.sealDrops || 0)), 2)} | ${carry.length ? `${fmt(median(carry), 1)}초(${fmt(quantile(carry, 0.25), 1)}–${fmt(quantile(carry, 0.75), 1)}, ${carry.length})` : '-'} | ${fromDrop.length ? `${fmt(median(fromDrop), 1)}초` : '-'} |`);
  }
  {
    // Core-M 측정과 같은 묶음: 성장 0 + 초반(세 캐릭터)
    const list = keys.filter(k => ['0', 'early'].includes(k.split('|')[0])).flatMap(k => groups.get(k));
    if (list.length) {
      const n = list.length;
      const grabbed = list.filter(r => (r.owl?.sealGrabs || 0) > 0).length;
      const lost = list.filter(r => (r.seal?.lost || 0) > 0).length;
      const carry = list.flatMap(r => r.seal?.carry || []);
      md.push(`| **성장 0 + 초반 합** | ${pct(list.filter(r => (r.seal?.join || 0) > 0).length, n)} | ${pct(list.filter(r => (r.owl?.thieves || 0) > 0).length, n)} | ${pct(grabbed, n)}(${grabbed}/${n}) · ${inRange(grabbed / n, [0.2, 0.4]) ? 'PASS' : 'FAIL'} | ${pct(lost, n)}(${lost}/${n}) · ${inRange(lost / n, [0, 0.1]) ? 'PASS' : 'FAIL'} | ${fmt(mean(list.map(r => r.owl?.sealGrabs || 0)), 2)} · ${fmt(mean(list.map(r => r.owl?.sealDrops || 0)), 2)} | ${carry.length ? `${fmt(median(carry), 1)}초(${fmt(quantile(carry, 0.25), 1)}–${fmt(quantile(carry, 0.75), 1)}, ${carry.length})` : '-'} | - |`);
    }
  }
  md.push('');
  // v0.22 §13 시그니처: 단계 · 캐릭터마다, 그리고 단계마다 세 캐릭터 합
  md.push('### 1-6. v0.22 시그니처(설계 afterlight-v022-signature.md §2·§3·§13)');
  md.push('');
  const sigRows = keys.map(key => ({ label: label(key), list: groups.get(key) }));
  for (const stage of [...new Set(keys.map(key => key.split('|')[0]))]) {
    const pooled = keys.filter(key => key.split('|')[0] === stage).flatMap(key => groups.get(key));
    if (new Set(pooled.map(r => r.char)).size > 1) sigRows.push({ label: `**${stage} · 셋 합**`, list: pooled });
  }
  md.push(...signatureTables(sigRows));
}

function renderCampaign(results, md) {
  const list = results.filter(r => r.kind === 'campaign');
  if (!list.length) return;
  for (const c of list) c.forge = !c.forge || c.forge === 'anvil' ? 'moru' : c.forge; // 대장간 칸이 없던·옛 이름(anvil) 원자료는 새 규칙 줄로 본다
  const maxRuns = Math.max(...list.map(c => c.maxRuns));
  const forges = Object.keys(FORGE_RULES).filter(f => list.some(c => c.forge === f));
  md.push(`## 2. 판 이어 하기(§3.6 마지막 줄: 첫 새벽 ${TARGETS.firstDawnRun.join('~')}판째, 중앙 ${TARGETS.firstDawnMedian})`);
  md.push('');
  md.push(`판 → 엽전 → 구매 규칙대로 산다 → 다음 판. 1판째는 피오 튜토리얼(실제 게임 규칙), 2판째부터 그 캐릭터. 판 계획은 실제 \`planRun(profile, 'orchard')\`(장날·손주들 번갈아). 시드 = i×101 + (판−1)×7919, 규칙끼리 같은 시드 줄. 최대 ${maxRuns}판, 못 본 캠페인은 중앙 계산에서 ${maxRuns + 1}판으로 센다.`);
  md.push(`구매 규칙: ${Object.entries(RULES).map(([id, name]) => `\`${id}\` ${name}`).join(' · ')}("먼저" 규칙은 그 물건 살 돈이 모자라면 모은다). 상점 = §2.2 공통 · §2.2b 그 캐릭터 특기(다른 캐릭터 특기는 사지 않는다) · §2.3 해방(대장간이 열렸을 때만).`);
  md.push(`대장간 규칙: ${forges.map(f => `\`${f}\` ${FORGE_RULES[f]}`).join(' · ')}. 봉인은 새벽이 오면 땅·줄에 있는 것까지 맡긴 것으로 친다.`);
  md.push(`판정: 캐릭터마다 구매 규칙을 합친 중앙이 ${TARGETS.firstDawnRun.join('~')}(목표 ${TARGETS.firstDawnMedian}) — 새 규칙(moru) 줄이 판정 대상이다. 구매 규칙 하나의 중앙이 ${TARGETS.firstDawnRun[0] - 1} 이하나 ${TARGETS.firstDawnRun[1] + 3} 이상이면 그 규칙이 사는 물건의 효율을 따로 본다(규칙 줄 판정은 참고).`);
  md.push('');
  md.push(`| 캐릭터 | 대장간 | 구매 규칙 | 캠페인 | 첫 새벽 판 분포 ${Array.from({ length: maxRuns }, (_, i) => i + 1).join('·')}·못 봄 | 중앙 | ${TARGETS.firstDawnRun.join('~')}판 비율 | 판정 | 대장간 열린 판 중앙(못 연 캠페인) | 첫 새벽 때 누적 사용 중앙 | 첫 새벽 때 해방 무기(최빈) | 첫 새벽 때 특기 단계 합 중앙 |`);
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  const [lo, hi] = TARGETS.firstDawnRun;
  const stats = cs => {
    const med = median(cs.map(c => c.firstDawn ?? maxRuns + 1));
    const inside = cs.filter(c => c.firstDawn != null && c.firstDawn >= lo && c.firstDawn <= hi).length;
    const forgeAt = cs.filter(c => c.forgeAt != null).map(c => c.forgeAt);
    return { med, inside, forgeMed: median(forgeAt), forgeNever: cs.length - forgeAt.length };
  };
  const row = (char, forge, ruleName, cs, pooledRow) => {
    const dist = Array.from({ length: maxRuns + 1 }, () => 0);
    for (const c of cs) dist[c.firstDawn == null ? maxRuns : c.firstDawn - 1]++;
    const st = stats(cs);
    const atDawn = cs.filter(c => c.firstDawn != null).map(c => c.runs.find(r => r.k === c.firstDawn));
    const opens = {};
    for (const r of atDawn) { const key = r.open.join('+') || '없음'; opens[key] = (opens[key] || 0) + 1; }
    const topOpen = Object.entries(opens).sort((a, b) => b[1] - a[1])[0];
    const specSum = median(atDawn.map(r => SPECIALTIES[char].reduce((acc, id) => acc + (Number(r.train?.[id]) || 0), 0)));
    const verdict = inRange(st.med, TARGETS.firstDawnRun) ? `PASS${st.med === TARGETS.firstDawnMedian ? '' : `(중앙≠${TARGETS.firstDawnMedian})`}` : 'FAIL';
    const judged = pooledRow && forge === 'moru';
    md.push(`| ${CHARS[char].name} | ${forge} | ${pooledRow ? `**${ruleName}**` : ruleName} | ${cs.length} | ${dist.join('·')} | ${fmt(st.med)} | ${pct(st.inside, cs.length)} | ${judged ? `**${verdict}**` : `(${verdict})`} | ${fmt(st.forgeMed)}(${st.forgeNever}) | ${fmt(median(atDawn.map(r => r.spentTotal)))} | ${topOpen ? `${topOpen[0]}(${topOpen[1]})` : '-'} | ${fmt(specSum)} |`);
  };
  for (const char of CHAR_IDS) for (const forge of forges) {
    const mine = Object.keys(RULES).map(rule => [rule, list.filter(c => c.char === char && c.forge === forge && c.rule === rule)]).filter(([, cs]) => cs.length);
    for (const [rule, cs] of mine) row(char, forge, RULES[rule], cs, false);
    if (mine.length > 1) row(char, forge, '규칙 합', mine.flatMap(([, cs]) => cs), true);
  }
  md.push('');
  // 대장간 규칙이 첫 새벽에 주는 영향(PM 요청): 같은 시드·구매 규칙끼리 비교
  if (forges.length > 1) {
    md.push('### 2-1. 대장간 규칙 비교(같은 시드 · 같은 구매 규칙)');
    md.push('');
    md.push(`| 캐릭터 | ${forges.map(f => `${f}: 첫 새벽 중앙 · ${TARGETS.firstDawnRun.join('~')}판 비율 · 대장간 열린 판 중앙`).join(' | ')} | 짝 비교: moru가 늦은 캠페인 / 같음 / 빠름(기준 ${forges.find(f => f !== 'moru') || '-'}) |`);
    md.push(`|---|${forges.map(() => '---').join('|')}|---|`);
    for (const char of CHAR_IDS) {
      const byForge = Object.fromEntries(forges.map(f => [f, list.filter(c => c.char === char && c.forge === f)]));
      if (!Object.values(byForge).some(cs => cs.length)) continue;
      const cells = forges.map(f => { const cs = byForge[f]; if (!cs.length) return '-'; const st = stats(cs); return `${fmt(st.med)} · ${pct(st.inside, cs.length)} · ${fmt(st.forgeMed)}`; });
      const base = forges.find(f => f !== 'moru');
      let pair = '-';
      if (base && byForge.moru?.length) {
        const key = c => `${c.index}|${c.rule}`;
        const other = new Map(byForge[base].map(c => [key(c), c]));
        let later = 0; let same = 0; let earlier = 0;
        for (const c of byForge.moru) {
          const o = other.get(key(c));
          if (!o) continue;
          const a = c.firstDawn ?? maxRuns + 1;
          const b = o.firstDawn ?? maxRuns + 1;
          if (a > b) later++; else if (a === b) same++; else earlier++;
        }
        pair = `${later} / ${same} / ${earlier}`;
      }
      md.push(`| ${CHARS[char].name} | ${cells.join(' | ')} | ${pair} |`);
    }
    md.push('');
  }
  // 1판째(튜토리얼): 모든 캠페인이 같은 시드면 같은 판이라 시드마다 한 번만 센다
  const firsts = new Map();
  // 대장간 규칙이 다르면 튜토리얼도 다른 판이다(open이면 모루가 안 나온다) → 판정 대상 규칙(moru)만 센다
  const firstForge = forges.includes('moru') ? 'moru' : forges[0];
  for (const c of list) { const r = c.runs[0]; if (r && r.first && (c.forge || 'moru') === firstForge) firsts.set(r.seed, r); }
  const fr = [...firsts.values()];
  if (fr.length) {
    const falls = fr.filter(r => r.result === 'fallen');
    const fallShards = falls.map(r => r.gained ?? r.design);
    md.push(`- 1판째(피오 튜토리얼, 대장간 ${firstForge}, 시드 ${fr.length}개): 새벽 ${pct(fr.filter(r => r.result === 'dawn').length, fr.length)} · 쓰러진 시각 중앙 ${mmss(median(falls.map(r => r.time)))} · 도달 막 중앙 ${fmt(median(fr.map(r => r.act ?? r.actEst)))}${fr.some(r => r.act == null) ? '(어림)' : ''} · 받은 엽전 중앙 ${fmt(median(fr.map(r => r.gained ?? r.design)))}(설계식 ${fmt(median(fr.map(r => r.design)))}), 쓰러진 판 ${fmt(median(fallShards))} → 목표 ${TARGETS.shardsFirstRun.join('~')} ${fallShards.length ? (inRange(median(fallShards), TARGETS.shardsFirstRun) ? 'PASS' : 'FAIL') : '-'} · 1판째에 대장간이 열린 시드 ${fr.filter(r => r.forge).length}/${fr.length}.`);
  }
  // 판 k마다(새 규칙 moru): 받은 엽전, 누적 사용, 새벽 비율, 대장간
  const mainForge = forges.includes('moru') ? 'moru' : forges[0];
  const main = list.filter(c => c.forge === mainForge);
  md.push('');
  md.push(`| 판 k(대장간 ${mainForge}) | 이 판을 돈 캠페인 | 이 판 새벽 | 받은 엽전 평균 | 누적 사용 중앙 | 남은 엽전 중앙 | 대장간 열림 |`);
  md.push('|---|---|---|---|---|---|---|');
  for (let k = 1; k <= maxRuns; k++) {
    const rows = main.map(c => c.runs.find(r => r.k === k)).filter(Boolean);
    if (!rows.length) continue;
    md.push(`| ${k} | ${rows.length} | ${pct(rows.filter(r => r.result === 'dawn').length, rows.length)} | ${fmt(mean(rows.map(r => r.gained)))} | ${fmt(median(rows.map(r => r.spentTotal)))} | ${fmt(median(rows.map(r => r.wallet)))} | ${pct(rows.filter(r => r.forge).length, rows.length)} |`);
  }
  md.push('');
  md.push('예(캐릭터·구매 규칙마다 첫 캠페인, 새 대장간 규칙): 판 결과 시각 +받은 엽전 [찾은 봉인] {모루: 대장간 열림} → 산 것');
  md.push('');
  const short = id => (id.startsWith('seal:') ? `해방 ${WEAPON_NAME[id.slice(5)] || id.slice(5)}` : id.startsWith('★') ? `${WEAPON_NAME[id.slice(1).replace(/\d+$/, '')] || id.slice(1).replace(/\d+$/, '')} ★${id.match(/\d+$/)?.[0] || ''}` : `${TRAIN_NAME[id.replace(/\d+$/, '')] || id}${id.match(/\d+$/)?.[0] || ''}`);
  for (const char of CHAR_IDS) for (const rule of Object.keys(RULES)) {
    const c = main.find(x => x.char === char && x.rule === rule);
    if (!c) continue;
    const line = c.runs.map(r => `${r.k}판 ${r.first ? '튜토리얼 ' : ''}${r.result === 'dawn' ? '새벽' : r.result === 'fallen' ? '쓰러짐' : r.result} ${mmss(r.time)} +${r.gained}${r.newSeals.length ? ` [${r.newSeals.map(id => WEAPON_NAME[id] || id).join('·')}${r.proxySeals ? '(대리)' : ''}]` : ''}${r.moru || r.anvil ? ' {모루}' : ''} → ${r.bought.map(short).join('·') || '모음'}`).join(' / ');
    md.push(`- ${CHARS[char].name} · ${RULES[rule]} · 시드 i=${c.index}: ${line}`);
  }
  md.push('');
}

function renderContract(data, md) {
  const results = data.results;
  const runs = [...results.filter(r => r.kind === 'stage'), ...results.filter(r => r.kind === 'campaign').flatMap(c => c.runs.map(r => ({ ...r, campaign: true })))];
  const stageRuns = results.filter(r => r.kind === 'stage');
  md.push('## 3. 계약 점검(§10, 병합 준비)');
  md.push('');
  const used = data.used || {};
  const real = Object.entries(used).filter(([, v]) => v === 'real').map(([k]) => k);
  const stub = Object.entries(used).filter(([, v]) => v === 'stub').map(([k]) => k);
  md.push(`- 성장 함수: 실제 ${real.length ? real.map(k => `\`${k}\``).join(' · ') : '없음'} / 대리(stub) ${stub.length ? stub.map(k => `\`${k}\``).join(' · ') : '없음'}.`);
  const given = runs.filter(r => r.metaGiven !== false && (r.campaign || r.metaGiven));
  md.push(`- \`state.meta\`(applyMeta): meta를 넘긴 판 ${given.length} 중 적용 ${given.filter(r => r.metaApplied).length}. ${given.length && !given.some(r => r.metaApplied) ? '**병합 전: 성장 단계가 판에 반영되지 않는다(단계끼리 같은 판이 정상).**' : ''}`);
  if (stageRuns.length) {
    const has = key => stageRuns.filter(r => r.sumKeys?.[key]).length;
    const hudHas = key => stageRuns.filter(r => r.hud?.[key]).length;
    const stHas = key => stageRuns.filter(r => r.stateKeys?.[key]).length;
    md.push(`- 요약 필드(있는 판/판): shards ${has('shards')}/${stageRuns.length} · seals ${has('seals')} · act ${has('act')} · revived ${has('revived')}. HUD(1:00 표본): act ${hudHas('act')} · seals ${hudHas('seals')} · revives ${hudHas('revives')} · actBreak ${hudHas('actBreak')}. 상태(시작 직후): state.act ${stHas('act')} · state.actBreak ${stHas('actBreak')} · state.webs ${stHas('webs')}.`);
    const foreign = stageRuns.filter(r => r.foreign?.length);
    md.push(`- 캐릭터 특기(§2.2b): state.meta.mult·add에서 다른 캐릭터 특기 키가 중립값(1·0)이 아닌 판 ${foreign.length}${foreign.length ? `(예: ${foreign[0].char} ${foreign[0].foreign.join('·')})` : ''} / meta가 적용된 판 ${stageRuns.filter(r => r.metaApplied).length}. 읽기 도우미: ${data.helpers ? `metaMult ${data.helpers.metaMult ?? '없음'} · metaAdd ${data.helpers.metaAdd ?? '없음'}(meta 없는 판 기본값, 1·0이어야 한다)` : '잴 수 없음'}.`);
    md.push(`- 새 사건(나온 판/판): ${CONTRACT_EVENTS.map(type => `${type} ${stageRuns.filter(r => r.ev?.[type]).length}`).join(' · ')}.`);
    const both = stageRuns.filter(r => r.shards.real != null && r.shards.fn != null);
    const mismatch = both.filter(r => r.shards.real !== r.shards.fn).length;
    const diff = stageRuns.filter(r => r.shards.real != null).map(r => r.shards.real - r.shards.design);
    md.push(`- 엽전: 요약 shards.total ≠ shardsFor(요약) ${both.length ? `${mismatch}/${both.length}판` : '잴 수 없음(병합 전)'} · 실제 − 설계식 중앙 ${diff.length ? fmt(median(diff)) : '-'}(설계식은 §2.1 원래 공식이라 config \`META.shards\`를 바꾸면 차이가 난다. 봉인 중복 +30 등은 실제에만 있다).`);
    const fails = stageRuns.filter(r => r.setupFails?.length);
    md.push(`- 단계 구매: 거절된 판 ${fails.length}${fails.length ? `(예: ${fails[0].stage} ${fails[0].char} ${fails[0].setupFails.join('·')})` : ''}. 단계별 실제 사용 = 1장 "쓴 엽전" 칸(괄호는 설계표).`);
  }
  const rejected = results.filter(r => r.kind === 'campaign').flatMap(c => c.runs.flatMap(r => r.rejected || []));
  if (results.some(r => r.kind === 'campaign')) md.push(`- 판 이어 하기 구매 거절: ${rejected.length}건${rejected.length ? `(예: ${rejected[0].id} 비용 ${rejected[0].cost} · 지갑 ${rejected[0].wallet})` : ''}.`);
  if (data.costs) {
    const bad = data.costs.rows.filter(row => !row.same);
    md.push(`- 비용표(§2.2·§2.2b) 대 trainCost: ${bad.length ? bad.map(row => `${row.id} 설계 ${row.design.join('·')} / 실제 ${row.got.join('·')}`).join(' · ') : '모두 같음'}. 해방(§2.3 ${UNSEAL_COSTS.join('·')}): ${data.costs.seals.map(s => `${s.char} ${s.got.join('·')}`).join(' · ')}.`);
  } else md.push('- 비용표 대조: 실제 trainCost 없음(병합 전).');
  if (data.forge) md.push(`- 대장간 문(PM 결정: 모루를 구해야 열림): ${data.forge.error ? `오류 ${data.forge.error}` : `닫힘에서 해방 거절 ${data.forge.closedRefused ? 'PASS' : 'FAIL'} · 열림에서 해방 ${data.forge.openAllowed ? 'PASS' : 'FAIL'}`}.`);
  else md.push('- 대장간 문: 실제 buyWeapon 없음(대리가 규칙을 흉내 낸다).');
  // v0.22 계약(§12): 상태·HUD·요약 키, 새 사건, 판 밖 API, ★ 비용표
  md.push(...signatureContract(stageRuns, data.sigApi || null));
  if (data.forgeCosts) {
    const fc = data.forgeCosts;
    md.push(`- 대장간 ★ 비용(§6 ★1 ${FORGE_COSTS.join(' · ')}, 전설 ×${FORGE_LEGEND_SCALE}): ${fc.error ? `오류 ${fc.error}` : `${fc.real ? '실제 forgeCost' : '대리'} — 처음 무기 ${fc.start.join('·') || '-'} ${fc.startSame ? 'PASS' : 'FAIL'} · 전설 ${fc.legend.join('·') || '-'} ${fc.legendSame ? 'PASS' : 'FAIL'}`}.`);
  }
  const forgeFails = stageRuns.filter(r => (r.setupFails || []).some(f => String(f).startsWith('★')));
  if (stageRuns.some(r => ['mid', 'end', 'end-deep'].includes(r.stage))) md.push(`- 단계 ★ 사기: 거절된 판 ${forgeFails.length}${forgeFails.length ? `(예: ${forgeFails[0].stage} ${forgeFails[0].char} ${forgeFails[0].setupFails.filter(f => String(f).startsWith('★')).join('·')})` : ''} · 판 요약 forgeStars가 단계 ★와 같은 판 ${stageRuns.filter(r => r.sig?.forgeStars && forgeTargetsMatch(r)).length}/${stageRuns.filter(r => r.sig?.forgeStars).length}.`);
  if (data.determinism) md.push(`- 결정성(같은 시드·옵션 두 번): ${data.determinism.same ? 'PASS' : 'FAIL'}.`);
  md.push('');
}

// 판 요약 forgeStars(그 판 캐릭터 무기별 ★)가 그 단계 정의(forgeTargets)와 같은가
function forgeTargetsMatch(rec) {
  const want = forgeTargets(STAGES[rec.stage] || {}, rec.char);
  const got = rec.sig?.forgeStars || {};
  return want.every(([id, star]) => Number(got[id]) === star) && Object.entries(got).every(([id, star]) => !Number(star) || want.some(([w, s2]) => w === id && s2 === Number(star)));
}

// §6 ★ 비용표 대조: 넉넉한 엽전 · 대장간 열림 프로필에서 처음 무기와 전설을 ★5까지 벼려 본다(실제 forgeWeapon이 있으면 그것)
function forgeCostCheck(api) {
  try {
    let p = api.newProfile();
    p.tutorialDone = true;
    p.runs = Math.max(1, p.runs || 0);
    p.meta.shards = 1e6;
    p.meta.buildings = { ...(p.meta.buildings || {}), training: true, forge: true, tower: true };
    const list = api.sealList('pio');
    p.meta.weapons = p.meta.weapons || {};
    p.meta.weapons.pio = { found: [...list], open: [] };
    for (const id of list) { const r = api.unsealWeapon(p, 'pio', id); if (r.ok) p = r.profile; }
    const walk = id => {
      const got = [];
      for (let k = 0; k < 6; k++) {
        const cost = api.forgeCost(p, 'pio', id);
        if (cost == null) break;
        got.push(cost);
        const r = api.forgeWeapon(p, 'pio', id);
        if (!r.ok) { got.push('거절'); break; }
        p = r.profile;
      }
      return got;
    };
    const start = walk(SEALS.pio.start[0]);
    const legend = walk(SEALS.pio.legend);
    const want = FORGE_COSTS.map(c => c);
    const wantLegend = FORGE_COSTS.map(c => Math.round(c * FORGE_LEGEND_SCALE));
    return { real: api.has('forgeCost'), start, legend, startSame: JSON.stringify(start) === JSON.stringify(want), legendSame: JSON.stringify(legend) === JSON.stringify(wantLegend) };
  } catch (error) {
    return { error: String(error && error.message || error) };
  }
}

const KEEP = '\n## QA 판단';
function preservedTail(out) {
  try {
    const prev = readFileSync(out, 'utf8');
    const at = prev.indexOf(KEEP);
    return at >= 0 ? prev.slice(at + 1) : null;
  } catch { return null; }
}

function render(data, out) {
  const md = [];
  md.push(`# 새벽빛 구조대 성장 시뮬(meta-sim)${data.label ? ` — ${data.label}` : ''}`);
  md.push('');
  md.push(`생성: \`${data.command}\` · ${data.seconds != null ? `${Math.round(data.seconds)}초` : '-'}(워커 ${data.workers ?? '-'}) · ${Object.entries(data.hashes || {}).map(([k, v]) => `${k} ${v}`).join(' · ')}`);
  md.push('');
  if (data.hashMixed) md.push('**주의: 합친 원자료의 src 해시가 서로 다르다(다른 빌드에서 잰 판이 섞였다). 표를 믿기 전에 같은 빌드로 다시 잰다.**', '');
  md.push('**봇 결과는 재미의 증거가 아니다.** 깰 수 있나 · 성장 단계가 설계 곡선대로 오르나 · 판 이어 하기가 몇 판에 새벽을 여나 · 고장이 없나를 보는 안전망이다. 사람 판정은 오너 판이다. 수치 조정은 PM에게 제안만 한다.');
  md.push('');
  md.push(`- 봇: ${CHAR_IDS.map(c => `${CHARS[c].name} \`${CHARS[c].bot}\``).join(' · ')}. 카드는 봇 규칙(진화 > 새 무기 > 무기 올리기 > 진화 짝 장비 > 고정 선호), 상자는 바로 받는다.`);
  md.push(`- 판: 과수원 이후 밤(첫 판 아님), 시드 i×101. 사건: \`none\` = 사건 없음(옛 밸런스 표와 같은 판), \`alt\` = 홀수 시드 장날(80초 도담) · 짝수 시드 손주들(80초 랑·도담 번갈아).`);
  md.push('');
  renderStages(data.results, md);
  renderCampaign(data.results, md);
  renderContract(data, md);
  const tail = preservedTail(out);
  if (tail) md.push(tail.trim(), '');
  return `${md.join('\n')}\n`;
}

// ───────── 실행 ─────────
function arg(name, fallback) {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}
const list = (value, all) => (value ? value.split(',').map(s => s.trim()).filter(Boolean) : all);

// 대장간 문(PM 결정): 찾은 봉인 + 넉넉한 엽전이어도 대장간이 닫혀 있으면 해방 거절, 열리면 해방. 실제 unsealWeapon이 있을 때만 잰다.
function forgeCheck(api) {
  if (!api.has('buyWeapon') && !api.has('unsealWeapon')) return null;
  const make = open => {
    const p = api.newProfile();
    p.tutorialDone = true;
    p.meta.shards = 1e4;
    p.meta.weapons = { ...(p.meta.weapons || {}), pio: { found: ['orbit'], open: [] } };
    p.meta.buildings = { ...(p.meta.buildings || {}), training: true, forge: open };
    return p;
  };
  try {
    return { closedRefused: !api.unsealWeapon(make(false), 'pio', 'orbit').ok, openAllowed: api.unsealWeapon(make(true), 'pio', 'orbit').ok };
  } catch (error) { return { error: error.message }; }
}

// items.metaMult·metaAdd(§2.2b 읽기 도우미): meta 없는 판에서 1·0을 돌려줘야 옛 동작이 그대로다. 없으면 '없음'.
function helperCheck(core) {
  const blank = { cards: { owned: {} } };
  const call = name => {
    if (typeof core.items[name] !== 'function') return null;
    try { return core.items[name](blank, name === 'metaMult' ? 'pioCooldown' : 'pioExtra'); } catch (error) { return `오류 ${error.message}`; }
  };
  return { metaMult: call('metaMult'), metaAdd: call('metaAdd') };
}

function costCheck(api) {
  if (!api.has('trainCost') || !api.has('buyTraining')) return null;
  let profile = api.newProfile();
  profile.tutorialDone = true;
  profile.runs = Math.max(1, profile.runs || 0);
  profile.meta.shards = 1e6;
  profile.meta.buildings = { ...(profile.meta.buildings || {}), training: true };
  const rows = TRAIN_IDS.map(id => {
    const got = [];
    for (let i = 0; i < 8; i++) {
      const cost = api.trainCost(profile, id);
      if (cost == null) break;
      got.push(cost);
      const r = api.buyTraining(profile, id);
      if (!r.ok) { got.push('거절'); break; }
      profile = r.profile;
    }
    return { id, design: [...TRAIN_COSTS[id]], got, same: JSON.stringify(got) === JSON.stringify(TRAIN_COSTS[id]) };
  });
  const seals = CHAR_IDS.map(char => ({ char, got: api.sealList(char).map(id => api.unsealCost(char, id)) }));
  return { rows, seals };
}

async function main() {
  const fromJson = arg('from-json', null);
  const write = !process.argv.includes('--no-write');
  if (fromJson) {
    const parts = fromJson.split(',').map(p => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8')));
    const data = {
      ...parts[0],
      label: arg('label', parts[0].label),
      command: `node scripts/meta-sim.mjs --from-json=${fromJson}`,
      seconds: parts.reduce((s, p) => s + (p.seconds || 0), 0),
      results: parts.flatMap(p => p.results),
      used: Object.assign({}, ...parts.map(p => p.used || {})),
      sources: parts.map(p => p.command),
      // 계약 점검 값은 그것을 잰 원자료에서 가져온다(첫 원자료에 없을 수 있다)
      costs: parts.find(p => p.costs)?.costs ?? null,
      forge: parts.find(p => p.forge)?.forge ?? null,
      determinism: parts.find(p => p.determinism)?.determinism ?? null,
      helpers: parts.find(p => p.helpers)?.helpers ?? null,
      sigApi: parts.find(p => p.sigApi)?.sigApi ?? null,
      forgeCosts: parts.find(p => p.forgeCosts)?.forgeCosts ?? null,
      // 다른 빌드(수치를 고친 뒤 등)에서 잰 원자료를 섞으면 표가 거짓이 된다: 해시가 다르면 머리에 경고를 단다
      hashMixed: new Set(parts.map(p => JSON.stringify(p.hashes || {}))).size > 1,
    };
    const out = resolve(ROOT, arg('out', 'docs/qa/afterlight-v021-meta-sim.md'));
    const text = render(data, out);
    if (write) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, text); console.log(`wrote ${relative(ROOT, out)}`); }
    else console.log(text);
    return;
  }
  const mode = arg('mode', 'stages');
  const chars = list(arg('chars'), CHAR_IDS);
  const seeds = Math.max(1, Number(arg('seeds', 20)));
  const first = Math.max(1, Number(arg('first', 1)));
  const stages = list(arg('stages'), ['0', 'early', 'mid', 'end']);
  const events = list(arg('event'), ['alt']);
  // 기본은 v0.21 규칙 넷. v0.22 ★ 먼저(forge)는 병합 뒤 --rules=cheap,power,seal,char,forge로 더한다(병합 전에는 싼 것부터와 같다)
  const rules = list(arg('rules'), ['cheap', 'power', 'seal', 'char']);
  const maxRuns = Math.max(1, Number(arg('max-runs', 12)));
  const keepGoing = process.argv.includes('--continue');
  const stubSeals = arg('stub-seals', 'midboss');
  // anvil은 옛 이름(모루가 사람 이름으로 정해지기 전)이라 moru로 받는다
  const forges = [...new Set(list(arg('forge'), ['moru']).map(f => (f === 'anvil' ? 'moru' : f)))];
  const workers = Math.max(1, Number(arg('workers', 2)));
  const src = resolve(ROOT, arg('src', 'src'));
  const out = resolve(ROOT, arg('out', 'docs/qa/afterlight-v021-meta-sim.md'));
  const jsonOut = resolve(ROOT, arg('json', 'artifacts/v021/meta-sim.json'));
  for (const c of chars) if (!CHARS[c]) throw new Error(`캐릭터 ${c} 없음(${CHAR_IDS.join('·')})`);
  for (const s of stages) if (!STAGES[s]) throw new Error(`단계 ${s} 없음(${STAGE_ORDER.join('·')})`);
  for (const r of rules) if (!RULES[r]) throw new Error(`규칙 ${r} 없음(${Object.keys(RULES).join('·')})`);
  for (const e of events) if (!EVENT_NAME[e]) throw new Error(`사건 ${e} 없음(alt·none)`);
  for (const f of forges) if (!FORGE_RULES[f]) throw new Error(`대장간 규칙 ${f} 없음(${Object.keys(FORGE_RULES).join('·')})`);
  const jobs = [];
  if (mode === 'stages' || mode === 'both') {
    // 첫 판(튜토리얼)은 사건이 없다: 판 계획 칸을 '사건 없음' 하나로만 돈다
    for (const stage of stages) for (const eventMode of (STAGES[stage].firstNight ? ['none'] : events)) for (const char of chars) for (let i = first; i < first + seeds; i++) jobs.push({ kind: 'stage', stage, eventMode, char, seed: i * 101, index: i });
  }
  if (mode === 'campaign' || mode === 'both') {
    for (let i = first; i < first + seeds; i++) jobs.push({ kind: 'campaignSet', index: i, chars, rules, forges });
  }
  if (!jobs.length) throw new Error(`--mode=${mode}: 할 일이 없다(stages|campaign|both)`);
  const opts = { maxRuns, keepGoing, stubSeals, determinism: process.argv.includes('--determinism') };
  process.stderr.write(`v0.21·v0.22 성장 시뮬: ${jobs.length}개 작업, 워커 ${workers}, src ${relative(ROOT, src) || '.'}\n`);
  const started = Date.now();
  const { results, used, det } = await runAll(jobs, workers, src, opts);
  const seconds = (Date.now() - started) / 1000;
  const core = await loadCore(src);
  const api = growthApi(core);
  const hash = file => (existsSync(resolve(src, file)) ? createHash('sha256').update(readFileSync(resolve(src, file))).digest('hex').slice(0, 10) : '-');
  const hashes = { config: hash('core/config.js'), items: hash('core/items.js'), bot: hash('core/bot.js'), director: hash('core/director.js'), sim: hash('core/sim.js'), save: hash('save.js'), growth: hash('growth.js'), meta: hash('core/meta.js'), lighthouse: hash('core/lighthouse.js'), boss: hash('core/boss.js'), midboss: hash('core/midboss.js'), weapons: hash('core/weapons.js'), captives: hash('core/captives.js'), infusion: hash('core/infusion.js') };
  const data = {
    version: 1, label: arg('label', ''), command: `node scripts/meta-sim.mjs ${process.argv.slice(2).join(' ')}`.trim(), seconds, workers,
    src: relative(ROOT, src), hashes, used: { ...used, ...api.used }, costs: costCheck(api), forge: forgeCheck(api), determinism: det, helpers: helperCheck(core),
    // v0.22: 판 밖 API 유무(§12.6)와 ★ 비용표 대조
    sigApi: Object.fromEntries(SIG_API.map(k => [k, typeof core.growth?.[k] === 'function'])), forgeCosts: forgeCostCheck(api),
    results,
  };
  if (write) {
    mkdirSync(dirname(jsonOut), { recursive: true });
    writeFileSync(jsonOut, JSON.stringify(data));
    console.log(`wrote ${relative(ROOT, jsonOut)}`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, render(data, out));
    console.log(`wrote ${relative(ROOT, out)}`);
  } else console.log(render(data, out));
}

// workerData.opts가 있을 때만 이 파일의 일꾼이다(step-balance.mjs가 자기 일꾼 안에서 이 파일을 불러 쓴다)
if (!isMainThread && workerData && workerData.opts) {
  const core = await loadCore(workerData.src);
  const api = growthApi(core);
  if (workerData.opts.determinism) parentPort.postMessage({ kind: 'determinism', det: determinism(core, api) });
  for (const job of workerData.jobs) {
    for (const out of runJob(core, api, job, workerData.opts)) parentPort.postMessage(out);
    parentPort.postMessage({ kind: 'jobDone' });
  }
  parentPort.postMessage({ kind: 'api', used: api.used });
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
