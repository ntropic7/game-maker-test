// 실험·캐릭터 밸런스 계측(봇). 같은 시드 N판씩 돌려 보고서(md)와 원자료(json)를 만든다.
// - 기본 --suite=v019(1탄 완성판, docs/design/afterlight-v019-stage1.md §12): 캐릭터마다 좋은 봇·대충 하는 봇(피오 balanced·greedy / timid,
//   다올 threadLoop / threadNaive, 도담 builder / builderNaive) + 피오 첫 판(튜토리얼) → docs/qa/afterlight-v019-balance.md · artifacts/v019/balance.json
//   (보고서의 "## QA 판단" 절부터 끝까지는 사람이 쓴 절이라 다시 그려도 보존한다)
// - --suite=v018(캐릭터 3명, docs/design/afterlight-v018-roster.md §4): pio(기본 판 + 무기, 균형 봇이 무기 카드를 먼저 고른다) ·
//   pio-noweapons(같은 봇, 무기 카드를 고르지 않는 대조군) · daol-loop(weaver + threadLoop) · dodam-build(builder + 설치 봇) · dodam-naive(builder + 균형 이동)
//   · pio-bank6 / pio-bank6-noweapons(피오를 다른 캐릭터와 같은 맡기기 문턱 6명으로 잰 대조)
//   → docs/qa/afterlight-v018-roster-balance.md · artifacts/v018/roster-balance.json (손으로 쓴 QA 판단은 --notes 파일을 끝에 붙인다)
// - --suite=ablation: 무기 하나 빼기 탐침(pio-nofirefly · pio-noorbit · daol-noice · daol-nozap · daol-noweapons · dodam-nomine · dodam-nototem · dodam-noweapons)
// - --suite=v015: v0.15~v0.17 그룹(baseline-bank6 · thread-* · graze-* · weaver-*), 예전 보고서 형식 그대로
//   → docs/qa/afterlight-v015-exp-balance.md · artifacts/v015/exp-balance.json
// - --groups를 주면 묶음과 상관없이 그 그룹만 돈다(보고서 형식은 --suite로 고른다)
// 봇은 완주 가능성·수치 분포·고장 여부의 증거일 뿐 재미의 증거가 아니다. naive·noweapons 봇은 "그것을 일부러 쓰지 않으면"의 대조군이다.
// 사용법: node scripts/exp-balance.mjs [seeds=30] [--suite=v019|v018|v015] [--workers=5] [--no-write] [--out=...md] [--json=...json]
//         [--groups=pio,dodam-build] [--src=src] [--notes=...md|none] [--label=이름] [--first=1(시드 묶음 시작 i, seed=i×101)]
//         [--from-json=...json(저장된 원자료로 보고서만 다시 그린다)]
// 수치 조정 제안은 src 복사본(--src=<dir>, 그 위에 {"type":"module"} package.json 필요)으로 잰다.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cpus } from 'node:os';
import { performance } from 'node:perf_hooks';

const GUARD_SECONDS = 900; // v0.19: 대충 하는 봇의 긴 보스전(돌등을 안 쓰면 2~4분)을 시간 초과로 세지 않게(옛 700)
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const GROUPS = {
  // ── v0.15~v0.17(--suite=v015) ──
  // 짝 대조군: 실험 봇과 같은 bankAt 6·같은 이동(threadNaive는 실험을 끈 판에서 balanced 이동 그대로). 자동 사격이 있는 판이다.
  'baseline-bank6': { suite: 'v015', experiment: null, strategy: 'threadNaive' },
  'thread-loop': { suite: 'v015', experiment: 'thread', strategy: 'threadLoop' },
  'thread-naive': { suite: 'v015', experiment: 'thread', strategy: 'threadNaive' },
  'graze-release': { suite: 'v015', experiment: 'graze', strategy: 'grazeRelease' },
  'graze-naive': { suite: 'v015', experiment: 'graze', strategy: 'grazeNaive' },
  'graze-patient': { suite: 'v015', experiment: 'graze', strategy: 'grazePatient' },
  // v0.17 새 캐릭터 다올(장판, 사격 없음): 빛실 봇을 그대로 쓴다(같은 빛실·연습). naive는 일부러 감지 않는다.
  'weaver-loop': { suite: 'v015', experiment: 'weaver', strategy: 'threadLoop' },
  'weaver-naive': { suite: 'v015', experiment: 'weaver', strategy: 'threadNaive' },
  // ── v0.18 캐릭터 3명(--suite=v018) ── role main = 판정 대상(75~100%, 서로 ±20%p), control = 대조군(정보)
  pio: { suite: 'v018', character: 'pio', role: 'main', experiment: null, strategy: 'balanced' },
  'pio-noweapons': { suite: 'v018', character: 'pio', role: 'control', experiment: null, strategy: 'balanced', weapons: false },
  'daol-loop': { suite: 'v018', character: 'daol', role: 'main', experiment: 'weaver', strategy: 'threadLoop' },
  'dodam-build': { suite: 'v018', character: 'dodam', role: 'main', experiment: 'builder', strategy: 'builder' },
  'dodam-naive': { suite: 'v018', character: 'dodam', role: 'control', experiment: 'builder', strategy: 'builderNaive' },
  // 같은 맡기기 문턱 확인(대조): 다올·도담 봇은 6명에 맡긴다. 피오도 6명(threadNaive = balanced 이동 + bankAt 6)이면 어떤가.
  // v0.17 대조군(baseline-bank6, 27/30)과 같은 봇이다. 피오 주 봇(balanced, bankAt 5)과의 차이는 맡기기 문턱 때문이다.
  'pio-bank6': { suite: 'v018', character: 'pio', role: 'control', experiment: null, strategy: 'threadNaive' },
  'pio-bank6-noweapons': { suite: 'v018', character: 'pio', role: 'control', experiment: null, strategy: 'threadNaive', weapons: false },
  // 무기 하나 빼기 탐침(--suite=ablation): 그 무기 카드만 고르지 않는다. 무기마다 살아남기(하트·보스전)에 보탠 몫을 본다.
  'pio-nofirefly': { suite: 'ablation', character: 'pio', role: 'control', experiment: null, strategy: 'balanced', noWeapons: ['firefly'] },
  'pio-noorbit': { suite: 'ablation', character: 'pio', role: 'control', experiment: null, strategy: 'balanced', noWeapons: ['orbit'] },
  'daol-noice': { suite: 'ablation', character: 'daol', role: 'control', experiment: 'weaver', strategy: 'threadLoop', noWeapons: ['iceField'] },
  'daol-nozap': { suite: 'ablation', character: 'daol', role: 'control', experiment: 'weaver', strategy: 'threadLoop', noWeapons: ['zapField'] },
  'daol-noweapons': { suite: 'ablation', character: 'daol', role: 'control', experiment: 'weaver', strategy: 'threadLoop', weapons: false },
  'dodam-nomine': { suite: 'ablation', character: 'dodam', role: 'control', experiment: 'builder', strategy: 'builder', noWeapons: ['mine'] },
  'dodam-nototem': { suite: 'ablation', character: 'dodam', role: 'control', experiment: 'builder', strategy: 'builder', noWeapons: ['totem'] },
  'dodam-noweapons': { suite: 'ablation', character: 'dodam', role: 'control', experiment: 'builder', strategy: 'builder', weapons: false },
  // ── v0.19 1탄 완성판(--suite=v019) ── role good = 좋은 봇(클리어 70~90%), naive = 대충 하는 봇(40~70%), tutorial = 첫 판(정보)
  // 판: 이후 밤·사건 없음(BASE_OPTIONS). 첫 판은 options로 튜토리얼을 켠다.
  'pio:balanced': { suite: 'v019', character: 'pio', role: 'good', experiment: null, strategy: 'balanced' },
  'pio:greedy': { suite: 'v019', character: 'pio', role: 'good', experiment: null, strategy: 'greedy' },
  'pio:timid': { suite: 'v019', character: 'pio', role: 'naive', experiment: null, strategy: 'timid' },
  'pio:first': { suite: 'v019', character: 'pio', role: 'tutorial', experiment: null, strategy: 'balanced', options: { firstNight: true } },
  'daol:loop': { suite: 'v019', character: 'daol', role: 'good', experiment: 'weaver', strategy: 'threadLoop' },
  'daol:naive': { suite: 'v019', character: 'daol', role: 'naive', experiment: 'weaver', strategy: 'threadNaive' },
  'dodam:build': { suite: 'v019', character: 'dodam', role: 'good', experiment: 'builder', strategy: 'builder' },
  'dodam:naive': { suite: 'v019', character: 'dodam', role: 'naive', experiment: 'builder', strategy: 'builderNaive' },
};
const VERB_GROUPS = ['thread-loop', 'graze-release', 'graze-patient', 'weaver-loop'];
const NAIVE_GROUPS = ['thread-naive', 'graze-naive', 'weaver-naive'];
const BASE_OPTIONS = { night: 'orchard', firstNight: false, event: null, slot80: 'dodam' };
const HIGH_ENEMIES = 100;
const LIGHT_MARKS = [15, 30, 45, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360, 390];
const V014_CONTROL = { wins: 27, n: 30 }; // v0.14 계측(docs/qa/afterlight-v014-exp-balance.md) baseline-bank6
// v0.19: 무기 → 처치 원인(state.stats.byCause 키)은 config WEAPON_KILL_CAUSES 하나만 쓴다(가방 "무기별 몫"과 같은 표, Core-B 요청).
// 캐릭터 무기 목록은 items.js(charWeapons), 기본 무기(처음부터 가진 무기)의 처치 원인은 그 무기들의 원인을 합친 것이다.
const CHARS = ['pio', 'daol', 'dodam'];
export function weaponTables(core) {
  const causes = core.config.WEAPON_KILL_CAUSES;
  const weapons = Object.fromEntries(CHARS.map(c => [c, core.items.charWeapons(c).map(item => item.id)]));
  const startWeapons = Object.fromEntries(CHARS.map(c => [c, core.items.charWeapons(c).filter(item => item.start?.[c]).map(item => item.id)]));
  const base = Object.fromEntries(CHARS.map(c => [c, [...new Set(startWeapons[c].flatMap(id => causes[id] || []))]]));
  return { causes, weapons, base, startWeapons };
}
const CHARACTER_NAME = { pio: '피오(탄막)', daol: '다올(장판)', dodam: '도담(설치)' };
const NEW_WEAPON_SHARE = 0.05; // "처치 몫이 0이 아니다"의 QA 문턱: 가진 동안 처치의 5% 이상

export async function loadCore(src = resolve(ROOT, 'src')) {
  const url = p => pathToFileURL(resolve(src, p)).href;
  const [sim, bot, config, items] = await Promise.all(['core/sim.js', 'core/bot.js', 'core/config.js', 'core/items.js'].map(p => import(url(p))));
  return { sim, bot, config, items };
}

// 그룹의 봇 전략(무기 대조군은 weapons:false를 얹는다)
function groupStrategy(core, spec) {
  const base = core.bot.STRATEGIES[spec.strategy];
  if (spec.weapons === false) return { ...base, weapons: false };
  if (spec.noWeapons) return { ...base, noWeapons: spec.noWeapons };
  return base;
}

// 한 판. 워커 간에 보낼 수 있는 평범한 객체만 돌려준다.
export function playRun(core, group, seed, index) {
  const { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, STEP } = core.sim;
  const { HEAT, THREAD, WEAPON_CARDS } = core.config;
  const spec = GROUPS[group];
  const state = startNight({ seed, ...BASE_OPTIONS, ...(spec.options || {}), experiment: spec.experiment });
  const bot = core.bot.createBot(groupStrategy(core, spec));
  const minute = t => Math.min(9, Math.floor(t / 60));
  const m = {
    loops: [], releases: [], grazeKinds: {}, heatLostEvents: 0, bossWraps: 0, bossStuns: [], nan: null, violations: [],
    peak: 0, firstGrazeAt: null, minuteLoops: Array(10).fill(0), minuteReleases: Array(10).fill(0), minuteGrazes: Array(10).fill(0),
    dtAll: [], dtHigh: [], highTicks: 0, ticks: 0, maxGrazeWindow: 0, peakHeat: 0,
    practice: null, threadSnaps: 0, threadShields: 0, heatShields: 0, autoShots: 0, bossDamage: {}, hitsByCause: {},
    // v0.19 계측: 레벨 도달 시각, 금빛 창·고리 금빛 시각, 상자, 우두머리 싸움 길이, 부엉이, 등대 경고, 적 수·적 탄·빛 방울 최대
    levelAt: {}, goldWindows: [], goldMoves: [], chestsAt: [], eliteFights: [], owlGrabs: 0, owlDrops: 0, owlKills: 0, beaconLow: 0, beaconMin: null,
    peakShots: 0, peakMotes: 0, chestWaits: 0,
    lightAt: {}, // 빛 곡선: LIGHT_MARKS초마다 그때까지 모은 빛(레벨 문턱을 목표 시각에 맞출 때 쓴다)
  };
  let markIndex = 0;
  const eliteSeen = new Map();
  // v0.18 무기 계측: 무기 단계가 오른 시각, 무기를 가진 동안·그 단계인 동안의 원인별 처치, 설치·번개·얼음 사건
  // v0.19: 무기는 items.js 무기(빛탄·별똥별·빛실·불 장판·허수아비 포함) + 옛 무기 카드(같은 id는 한 번)
  const weaponIds = [...new Set([...core.items.ITEMS.filter(item => item.cat === 'weapon').map(item => item.id), ...(WEAPON_CARDS || []).map(card => card.id)])];
  const level = Object.fromEntries(weaponIds.map(id => [id, 0]));
  const r = {
    weaponAt: {}, causeKills: {}, ownedKills: {}, levelKills: {}, minuteKills: Array.from({ length: 10 }, () => ({})),
    builds: { turret: 0, mine: 0, totem: 0 }, buildGone: 0, mineBooms: 0, mineBoomKills: 0, mineFires: 0, totemPulses: 0, hammers: 0, hammerHits: 0,
    zaps: 0, zapJumps: 0, freezeEvents: 0, frozen: 0, frozenKills: 0, orbitHits: 0, fireflies: 0, turretShots: 0, turretNN: [],
  };
  const syncLevels = () => {
    for (const id of weaponIds) {
      const now = state.cards.owned[id] || 0;
      if (now === level[id]) continue;
      (r.weaponAt[id] = r.weaponAt[id] || []).push({ level: now, t: Math.round(state.t * 10) / 10 });
      level[id] = now;
    }
  };
  syncLevels();
  const grazeWindow = []; // 최근 1초의 스침 열기 증가(연습 나방 스침은 상한 예외라 뺀다)
  const seenShots = new WeakSet();
  let currentRelease = null;
  let practiceSpots = null; // 연습 나방 자리(조는 동안 움직이지 않는다): 스침 사건이 연습 나방인지 가린다
  let steps = 0;
  while (state.phase !== 'ended' && steps++ < 60 * GUARD_SECONDS) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') { claimChest(state); m.chestWaits++; } // v0.19 상자: 봇은 바로 받는다
    syncLevels();
    const input = bot.input(state);
    if (state.practice && (state.practice.phase === 'show' || state.practice.phase === 'ready')) {
      practiceSpots = state.enemies.filter(e => e.practice && !e.dead).map(e => ({ x: e.x, y: e.y }));
    } else practiceSpots = null;
    // 다올 얼음 장판: 언 적이 그대로 쓰러졌나(깨짐 ×1.5와 멈춤이 처치에 보탠 몫의 대리 지표)
    const frozenNow = level.iceField ? state.enemies.filter(e => !e.dead && e.frozenUntil > state.t) : null;
    const t0 = performance.now();
    stepNight(state, STEP, input);
    const ms = performance.now() - t0;
    if (state.hitStop <= 0 && state.phase === 'playing') {
      const n = state.enemies.length;
      m.ticks++;
      m.dtAll.push(ms);
      if (n >= HIGH_ENEMIES) { m.dtHigh.push(ms); m.highTicks++; }
      m.peak = Math.max(m.peak, n);
      if (state.heat) m.peakHeat = Math.max(m.peakHeat, state.heat.value);
      m.peakShots = Math.max(m.peakShots, state.enemyShots ? state.enemyShots.length : 0);
      if (state.pickups) { let motes = 0; for (const p of state.pickups) if (p.kind === 'mote') motes++; m.peakMotes = Math.max(m.peakMotes, motes); }
      const lh = state.lighthouse;
      if (lh.maxHp) m.beaconMin = Math.min(m.beaconMin ?? 1, lh.hp / lh.maxHp);
    }
    // 자동 사격 감시: 사격이 없는 캐릭터(다올·도담)·v0.15 실험 판에는 피오·줄 주민·별가루 탄이 하나도 없어야 한다(등대 포·포탑은 예외)
    for (const shot of state.shots) {
      if (seenShots.has(shot)) continue;
      seenShots.add(shot);
      if (shot.from === 'pio' || shot.from === 'villager' || shot.from === 'star') m.autoShots++;
      if (shot.from === 'turret') r.turretShots++;
    }
    while (markIndex < LIGHT_MARKS.length && state.t >= LIGHT_MARKS[markIndex]) m.lightAt[LIGHT_MARKS[markIndex++]] = state.light;
    const events = drainEvents(state);
    const bossFell = events.some(e => e.type === 'bossDefeated');
    if (frozenNow && !bossFell) for (const e of frozenNow) if (e.dead) r.frozenKills++;
    for (const e of events) {
      switch (e.type) {
        case 'practiceStart': m.practice = { kind: e.kind, startAt: e.t, endAt: null, phase: null, readyAt: null, count: e.count }; break;
        case 'practiceReady': if (m.practice && m.practice.readyAt === null) m.practice.readyAt = e.t; break;
        case 'practiceDone': if (m.practice) Object.assign(m.practice, { phase: 'done', endAt: e.t }); break;
        case 'practiceMissed': if (m.practice) Object.assign(m.practice, { phase: 'missed', endAt: e.t }); break;
        case 'loopClosed':
          m.loops.push({ t: e.t, kills: e.kills, enemies: e.enemies, r: e.r, kind: e.kind, gold: e.gold, chain: e.chain });
          m.minuteLoops[minute(e.t)]++;
          break;
        case 'bossWrapped': m.bossWraps++; break;
        case 'bossStun': m.bossStuns.push(e.by || 'stone'); break;
        case 'bossHit': { const key = e.cause + (e.stunned ? '*' : ''); m.bossDamage[key] = (m.bossDamage[key] || 0) + e.amount; break; } // *: 기절 중(×BOSS.stunMultiplier)
        case 'threadSnap': m.threadSnaps++; break;
        case 'threadShield': m.threadShields++; break;
        case 'heatShield': m.heatShields++; break;
        case 'playerHit': m.hitsByCause[e.cause] = (m.hitsByCause[e.cause] || 0) + 1; break;
        case 'graze': {
          const practiceGraze = practiceSpots && practiceSpots.some(p => Math.abs(p.x - e.x) < 1e-6 && Math.abs(p.y - e.y) < 1e-6);
          m.grazeKinds[practiceGraze ? 'practice' : e.kind] = (m.grazeKinds[practiceGraze ? 'practice' : e.kind] || 0) + 1;
          if (m.firstGrazeAt === null) m.firstGrazeAt = Math.round(e.t * 10) / 10;
          if (!practiceGraze) grazeWindow.push({ t: e.t, gain: e.gain });
          m.minuteGrazes[minute(e.t)]++;
          break;
        }
        case 'heatLost': m.heatLostEvents++; break;
        case 'releaseWave':
          currentRelease = { t: e.t, heat: e.heat, big: e.big, kills: 0, points: e.points.length, radius: e.radius, practice: Boolean(state.practice && state.practice.endedAt < 0) };
          m.releases.push(currentRelease);
          m.minuteReleases[minute(e.t)]++;
          break;
        case 'releaseHit': if (currentRelease) currentRelease.kills += e.kills; break;
        // ── v0.19 ──
        case 'levelUp': if (m.levelAt[e.level] === undefined) m.levelAt[e.level] = Math.round(e.t * 10) / 10; break;
        case 'cardsOffered': if (e.gold) m.goldWindows.push(Math.round(e.t * 10) / 10); break;
        case 'goldMove': m.goldMoves.push({ t: Math.round(e.t * 10) / 10, k: e.k, kind: e.kind }); break;
        case 'chestOpened': m.chestsAt.push({ t: Math.round(e.t * 10) / 10, gold: Boolean(e.gold), evo: (e.rewards || []).some(x => x.kind === 'evolution') }); break;
        case 'eliteSpawn': eliteSeen.set(e.id, { kind: e.kind, at: e.t }); break;
        case 'eliteKilled': { const at = eliteSeen.get(e.id); if (at) m.eliteFights.push({ kind: at.kind, dur: Math.round((e.t - at.at) * 10) / 10 }); break; }
        case 'owlGrab': m.owlGrabs++; break;
        case 'owlDrop': m.owlDrops++; break;
        case 'lighthouseLow': m.beaconLow++; break;
        // ── v0.18 ──
        case 'enemyKilled': {
          if (e.cause === 'dissolve') break;
          if (e.kind === 'owl') m.owlKills++;
          const c = e.cause;
          r.causeKills[c] = (r.causeKills[c] || 0) + 1;
          const mk = r.minuteKills[minute(e.t)];
          mk[c] = (mk[c] || 0) + 1;
          for (const id of weaponIds) {
            const L = level[id];
            if (!L) continue;
            const own = (r.ownedKills[id] = r.ownedKills[id] || {});
            own[c] = (own[c] || 0) + 1;
            const lv = (r.levelKills[`${id}@${L}`] = r.levelKills[`${id}@${L}`] || {});
            lv[c] = (lv[c] || 0) + 1;
          }
          break;
        }
        case 'buildPlaced': {
          r.builds[e.kind] = (r.builds[e.kind] || 0) + 1;
          // 포탑이 모이나: 세운 순간 가장 가까운 다른 포탑까지 거리(간격 50 이상, 120 안이면 "모였다")
          if (e.kind === 'turret' && state.builds) {
            let nn = Infinity;
            for (const t of state.builds.turrets) if (t.id !== e.id) nn = Math.min(nn, Math.hypot(t.x - e.x, t.y - e.y));
            if (Number.isFinite(nn) && r.turretNN.length < 400) r.turretNN.push(Math.round(nn));
          }
          break;
        }
        case 'buildGone': r.buildGone++; break;
        case 'mineBoom': r.mineBooms++; r.mineBoomKills += e.kills || 0; if (e.fire) r.mineFires++; break;
        case 'totemPulse': r.totemPulses++; break;
        case 'hammer': r.hammers++; r.hammerHits += e.hits || 0; break;
        case 'fieldZap': r.zaps++; r.zapJumps += Math.max(0, (e.points?.length || 1) - 1); break;
        case 'freeze': r.freezeEvents++; r.frozen += e.count || 0; break;
        case 'orbitHit': r.orbitHits++; break;
        case 'fireflies': r.fireflies += e.count || 0; break;
        default: break;
      }
    }
    while (grazeWindow.length && state.t - grazeWindow[0].t >= 1) grazeWindow.shift();
    if (grazeWindow.length) m.maxGrazeWindow = Math.max(m.maxGrazeWindow, grazeWindow.reduce((a, g) => a + g.gain, 0));
    if (steps % 20 === 0) {
      const bad = [state.player, ...state.line, ...state.lost, ...state.enemies].find(item => !Number.isFinite(item.x) || !Number.isFinite(item.y));
      if (bad && !m.nan) m.nan = { t: state.t, kind: bad.kind || bad.named || 'villager' };
      if (state.thread) {
        const th = state.thread;
        if (th.points.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y))) m.violations.push(`thread NaN t${state.t.toFixed(1)}`);
        // 실 길이 상한(threadMax)은 다올 ×1.08까지 넣은 어림값이다(QA R3). v0.19 장비 날쌘 짚신(gearMult speed, 최대 ×1.24)은 넣지 않아
        // 그만큼 더 길 수 있다: 상한 × 장비 이동 배율 + 30까지 허용한다(v0.19 첫 30시드의 'thread length' 9건이 이 차이였다).
        const gearSpeed = core.items.gearMult(state, 'speed');
        const lenMax = th.max * gearSpeed + 30;
        if (th.length > lenMax) m.violations.push(`thread length ${th.length.toFixed(0)} > max ${th.max.toFixed(0)}×${gearSpeed.toFixed(2)} + 30 t${state.t.toFixed(1)}`);
        // v0.19: 다올 장판 상한 = 3 + 겹 장판 단계 + 불 장판 3단계(+1)
        const blazeLv = state.cards.owned.blaze || 0;
        const blazeAdd = blazeLv ? core.config.DAOL_WEAPONS.blaze.countAdd[Math.min(core.config.DAOL_WEAPONS.blaze.countAdd.length, blazeLv) - 1] : 0;
        const ringMax = state.experiment === 'weaver' ? core.config.WEAVER.fieldMax + core.config.WEAVER.fieldCountPerLevel * (state.cards.owned.fieldCount || 0) + blazeAdd : THREAD.ember.max;
        if (th.loops.length > ringMax) m.violations.push(`ember rings ${th.loops.length} t${state.t.toFixed(1)}`);
        if (th.points.length > 400) m.violations.push(`thread points ${th.points.length}`);
        if (th.preview && th.preview.poly && th.preview.poly.length > THREAD.previewPolyMax) m.violations.push(`preview poly ${th.preview.poly.length}`);
      }
      if (state.heat) {
        const h = state.heat;
        if (!(h.value >= 0 && h.value <= HEAT.max)) m.violations.push(`heat ${h.value} t${state.t.toFixed(1)}`);
        if (h.recent && h.recent.filter(g => state.t - g.t < 1).reduce((a, g) => a + g.g, 0) > HEAT.maxPerSecond + 1e-4) m.violations.push(`1초 창 열기 증가 > ${HEAT.maxPerSecond} t${state.t.toFixed(1)}`);
        if (h.waves.length > 120 || h.chains.length > 300 || h.lanes.length > 300 || h.path.length > 400) m.violations.push(`heat queues ${h.waves.length}/${h.chains.length}/${h.lanes.length}/${h.path.length}`);
      }
      // v0.18 설치물 상한(단계별 max)과 좌표
      if (state.builds) {
        const B = core.config.BUILDER;
        const cap = (kind, list) => {
          const L = Math.max(1, state.cards.owned[kind] || 0);
          // v0.19 불새 포탑(포탑 진화)은 최대 +1
          const max = B[kind].max[Math.min(B[kind].max.length, L) - 1] + (kind === 'turret' && state.cards.evolved?.turret ? core.config.WEAPON_EVOLVE.turret.maxAdd : 0);
          if (list.length > max) m.violations.push(`${kind} ${list.length} > max ${max} t${state.t.toFixed(1)}`);
          if (list.some(item => !Number.isFinite(item.x) || !Number.isFinite(item.y))) m.violations.push(`${kind} NaN t${state.t.toFixed(1)}`);
        };
        cap('turret', state.builds.turrets);
        cap('mine', state.builds.mines);
        cap('totem', state.builds.totems);
        if (state.builds.scarecrows) cap('scarecrow', state.builds.scarecrows);
      }
    }
  }
  const s = runSummary(state);
  m.violations = m.violations.slice(0, 5);
  m.timeout = state.phase !== 'ended';
  m.dt = { all: percentiles(m.dtAll), high: percentiles(m.dtHigh) };
  m.dtHigh = m.dtHigh.length > 4000 ? m.dtHigh.filter((_, i) => i % Math.ceil(m.dtHigh.length / 4000) === 0) : m.dtHigh;
  m.dtAll = undefined;
  m.botMemory = {
    loopAttempts: bot.memory.loopAttempts || 0, practiceReleases: bot.memory.practiceReleases || 0,
    asideTicks: bot.memory.asideTicks || 0, holds: bot.memory.holds || 0, holdTime: Math.round((bot.memory.holdTime || 0) * 10) / 10,
  };
  m.roster = r;
  const keep = ['result', 'time', 'level', 'light', 'kills', 'banks', 'banked', 'maxLine', 'drops', 'heartsLost', 'stunned', 'deathCause', 'bossAt', 'bossDefeatedAt', 'golds', 'dazzling', 'maxK', 'burstKills', 'maxBurstKills', 'goldWindows', 'cards', 'firstKillAt', 'firstBurstAt', 'experiment', 'character', 'weapons', 'byCause',
    // v0.19 요약(밤 장면·경제)
    'midbossAt', 'midbossDefeatedAt', 'elites', 'stolen', 'gnawersKilled', 'beaconLost', 'items', 'evolutions', 'chests', 'lanternsLit', 'motes', 'rerollsUsed', 'kinds', 'firstNight'];
  return { group, strategy: spec.strategy, seed, index, s: Object.fromEntries(keep.map(k => [k, s[k]])), m };
}

function percentiles(list) {
  if (!list.length) return { p50: null, p95: null, p99: null, max: null, n: 0 };
  const sorted = [...list].sort((a, b) => a - b);
  const at = q => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))];
  return { p50: at(0.5), p95: at(0.95), p99: at(0.99), max: sorted[sorted.length - 1], n: sorted.length };
}

function arg(name, fallback) {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

async function runAll(jobs, workers, src) {
  const results = [];
  const started = Date.now();
  const report = () => {
    if (results.length % 20 === 0 || results.length === jobs.length) process.stderr.write(`  ${results.length}/${jobs.length}판 · ${((Date.now() - started) / 1000).toFixed(0)}초\n`);
  };
  if (workers <= 1) {
    const core = await loadCore(src);
    for (const job of jobs) { results.push(playRun(core, job.group, job.seed, job.index)); report(); }
    return results;
  }
  const chunks = Array.from({ length: workers }, () => []);
  jobs.forEach((job, i) => chunks[i % workers].push(job));
  await Promise.all(chunks.filter(c => c.length).map(chunk => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: chunk, src } });
    worker.on('message', result => { results.push(result); report(); });
    worker.on('error', fail);
    worker.on('exit', code => (code === 0 ? done() : fail(new Error(`worker exit ${code}`))));
  })));
  return results;
}

// ── 통계 도구 ──
const sortNum = a => [...a].sort((x, y) => x - y);
const median = a => (a.length ? sortNum(a)[Math.floor(a.length / 2)] : null);
const quantile = (a, q) => (a.length ? sortNum(a)[Math.min(a.length - 1, Math.floor(a.length * q))] : null);
const mean = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const sum = a => a.reduce((s, v) => s + v, 0);
const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '-' : Number(v).toFixed(d));
const pct = (num, den) => (den ? `${fmt((100 * num) / den)}%` : '-');
const span = a => (a.length ? `${fmt(median(a))} (${fmt(Math.min(...a))}–${fmt(Math.max(...a))})` : '-');
export function wilson(k, n) {
  if (!n) return null;
  const z = 1.96;
  const p = k / n;
  const den = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / den;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
const ci = (k, n) => { const w = wilson(k, n); return w ? `${fmt(100 * w[0])}–${fmt(100 * w[1])}%` : '-'; };
const addInto = (into, from) => { for (const [k, v] of Object.entries(from || {})) into[k] = (into[k] || 0) + v; return into; };

function common(list) {
  const wins = list.filter(r => r.s.result === 'dawn');
  const deaths = {};
  const deathMinute = Array(10).fill(0);
  for (const r of list) {
    if (r.s.result === 'dawn') continue;
    const k = r.m.timeout ? 'timeout' : r.s.deathCause || 'unknown';
    deaths[k] = (deaths[k] || 0) + 1;
    if (!r.m.timeout) deathMinute[Math.min(9, Math.floor(r.s.time / 60))]++;
  }
  const fights = list.filter(r => r.s.bossDefeatedAt != null && r.s.bossAt != null).map(r => r.s.bossDefeatedAt - r.s.bossAt);
  const bossDamage = {};
  for (const r of list) for (const [k, v] of Object.entries(r.m.bossDamage)) bossDamage[k] = (bossDamage[k] || 0) + v;
  const hits = {};
  for (const r of list) for (const [k, v] of Object.entries(r.m.hitsByCause)) hits[k] = (hits[k] || 0) + v;
  return {
    n: list.length,
    wins: wins.length,
    time: list.map(r => r.s.time),
    deaths,
    deathMinute,
    fights,
    bossReached: list.filter(r => r.s.bossAt != null).length,
    bossDamage,
    hits,
    golds: list.map(r => r.s.golds || 0),
    kills: list.map(r => r.s.kills),
    burstKills: list.map(r => r.s.burstKills),
    level: list.map(r => r.s.level),
    maxLine: list.map(r => r.s.maxLine),
    banks: list.map(r => r.s.banks),
    heartsLost: list.map(r => r.s.heartsLost),
    shieldHits: list.map(r => r.m.threadShields + r.m.heatShields),
    drops: list.map(r => r.s.drops),
    autoShots: sum(list.map(r => r.m.autoShots)),
    autoShotRuns: list.filter(r => r.m.autoShots > 0).length,
    nan: list.filter(r => r.m.nan).length,
    violations: list.reduce((a, r) => a + r.m.violations.length, 0),
    violationList: list.flatMap(r => r.m.violations.map(v => `s${r.seed} ${v}`)).slice(0, 5),
    timeouts: list.filter(r => r.m.timeout).length,
    peak: Math.max(0, ...list.map(r => r.m.peak)),
    dtP50: median(list.map(r => r.m.dt.all.p50).filter(v => v != null)),
    dtP95: median(list.map(r => r.m.dt.all.p95).filter(v => v != null)),
    dtMax: Math.max(0, ...list.map(r => r.m.dt.all.max || 0)),
    // 저장된 json에서 다시 그릴 때는 dtHigh(틱별 값)가 없다: 판별 p95·p99의 중앙으로 대신한다
    dtHighP95: list.every(r => r.m.dtHigh) ? quantile(list.flatMap(r => r.m.dtHigh), 0.95) : median(list.map(r => r.m.dt.high.p95).filter(v => v != null)),
    dtHighP99: list.every(r => r.m.dtHigh) ? quantile(list.flatMap(r => r.m.dtHigh), 0.99) : median(list.map(r => r.m.dt.high.p99).filter(v => v != null)),
    highTicks: sum(list.map(r => r.m.highTicks)),
  };
}

function practiceStats(list) {
  const runs = list.filter(r => r.m.practice);
  const done = runs.filter(r => r.m.practice.phase === 'done');
  const missed = runs.filter(r => r.m.practice.phase === 'missed');
  return {
    started: runs.length,
    done: done.length,
    missed: missed.length,
    open: runs.length - done.length - missed.length,
    startAt: median(runs.map(r => r.m.practice.startAt)),
    doneTime: done.map(r => r.m.practice.endAt - r.m.practice.startAt),
    doneAt: done.map(r => r.m.practice.endAt),
    readyTime: runs.filter(r => r.m.practice.readyAt != null).map(r => r.m.practice.readyAt - r.m.practice.startAt),
    readyRuns: runs.filter(r => r.m.practice.readyAt != null).length,
  };
}

function threadStats(list) {
  const loops = list.flatMap(r => r.m.loops);
  const exp = list.map(r => r.s.experiment || {});
  const minutes = r => Math.max(1 / 60, r.s.time / 60);
  return {
    loopsPerRun: mean(list.map(r => r.m.loops.length)),
    loopsPerMin: mean(list.map(r => r.m.loops.length / minutes(r))),
    runsWithLoop: list.filter(r => r.m.loops.length > 0).length,
    killsPerLoop: loops.length ? mean(loops.map(l => l.kills)) : null,
    killsPerLoopMedian: median(loops.map(l => l.kills)),
    killsPerLoopP90: quantile(loops.map(l => l.kills), 0.9),
    emptyShare: loops.length ? loops.filter(l => l.kills === 0).length / loops.length : null,
    totalKillsPerRun: mean(exp.map(e => e.loopKills || 0)),
    radiusMedian: median(loops.map(l => l.r)),
    firstLoop: median(exp.map(e => e.firstLoopAt).filter(v => v != null)),
    goldLoopsPerRun: mean(exp.map(e => e.goldLoops || 0)),
    wrapsPerRun: mean(list.map(r => r.m.bossWraps)),
    wrapStunsPerRun: mean(list.map(r => r.m.bossStuns.filter(by => by === 'wrap').length)),
    snapsPerRun: mean(list.map(r => r.m.threadSnaps)),
    minuteLoops: [0, 1, 2, 3, 4, 5].map(i => mean(list.map(r => r.m.minuteLoops[i]))),
  };
}

function grazeStats(list) {
  const exp = list.map(r => r.s.experiment || {});
  const releases = list.flatMap(r => r.m.releases);
  const play = releases.filter(x => !x.practice);
  const minutes = r => Math.max(1 / 60, r.s.time / 60);
  const kinds = {};
  for (const r of list) for (const [k, v] of Object.entries(r.m.grazeKinds)) kinds[k] = (kinds[k] || 0) + v;
  const totalGrazes = sum(Object.values(kinds));
  return {
    grazesPerRun: mean(exp.map(e => e.grazes || 0)),
    releasesPerRun: mean(list.map(r => r.m.releases.length)),
    releasesPerMin: mean(list.map(r => r.m.releases.length / minutes(r))),
    runsWithRelease: list.filter(r => r.m.releases.length > 0).length,
    // 떼기당 처치: 판 기록(exp.releaseKills, 연쇄·불길 포함) ÷ 떼기 수, 그리고 파도 직접 처치(사건) 분포
    killsPerRelease: sum(exp.map(e => e.releaseKills || 0)) / Math.max(1, sum(list.map(r => r.m.releases.length))),
    waveKillsMedian: median(play.map(x => x.kills)),
    waveKillsP90: quantile(play.map(x => x.kills), 0.9),
    emptyShare: play.length ? play.filter(x => x.kills === 0).length / play.length : null,
    heatAtRelease: median(play.map(x => x.heat)),
    bigShare: play.length ? play.filter(x => x.big).length / play.length : null,
    firstPlayRelease: median(list.map(r => r.m.releases.find(x => !x.practice)?.t).filter(v => v != null)),
    shieldsPerRun: mean(list.map(r => r.m.heatShields)),
    heatLostPerRun: mean(exp.map(e => e.heatLost || 0)),
    carriedPerRun: mean(exp.map(e => e.carriedBanks || 0)),
    goldPerRun: mean(exp.map(e => e.goldReleases || 0)),
    peakHeatMedian: median(list.map(r => r.m.peakHeat)),
    maxGrazeWindow: Math.max(0, ...list.map(r => r.m.maxGrazeWindow)),
    kindShare: Object.fromEntries(Object.entries(kinds).map(([k, v]) => [k, v / Math.max(1, totalGrazes)])),
    minuteReleases: [0, 1, 2, 3, 4, 5].map(i => mean(list.map(r => r.m.minuteReleases[i]))),
    releaseBossStuns: mean(list.map(r => r.m.bossStuns.filter(by => by === 'release').length)),
  };
}

// ── v0.18 캐릭터·무기 통계 ──
// 처치 몫은 판들을 합친 값(pooled)이다. "가진 동안" = 그 무기 단계가 1 이상이던 시간의 처치만 센다(얻기 전 처치로 몫이 묽어지지 않게).
function rosterStats(group, list, tables) {
  const character = GROUPS[group].character;
  const baseCauses = tables.base[character];
  const causes = {};
  for (const r of list) addInto(causes, r.m.roster.causeKills);
  const totalKills = sum(Object.values(causes));
  const weapons = {};
  for (const id of tables.weapons[character]) {
    const owned = list.filter(r => (r.s.weapons?.[id] || 0) > 0);
    const levels = [1, 2, 3].map(L => list.filter(r => (r.s.weapons?.[id] || 0) === L).length);
    const firstAt = owned.map(r => r.m.roster.weaponAt[id]?.find(x => x.level >= 1)?.t).filter(v => v != null);
    const l3At = list.map(r => r.m.roster.weaponAt[id]?.find(x => x.level >= 3)?.t).filter(v => v != null);
    const ownKills = {};
    for (const r of owned) addInto(ownKills, r.m.roster.ownedKills[id]);
    const ownTotal = sum(Object.values(ownKills));
    const mine = tables.causes[id] || [];
    const weaponKills = sum(mine.map(c => ownKills[c] || 0));
    const baseKills = sum(baseCauses.filter(c => !mine.includes(c)).map(c => ownKills[c] || 0));
    // 가진 시간(초): 처음 얻은 시각부터 판 끝까지
    const ownedSeconds = sum(owned.map(r => Math.max(1, r.s.time - (r.m.roster.weaponAt[id]?.find(x => x.level >= 1)?.t ?? 0))));
    const byLevel = {};
    for (const L of [1, 2, 3]) {
      const lk = {};
      for (const r of list) addInto(lk, r.m.roster.levelKills[`${id}@${L}`]);
      const lt = sum(Object.values(lk));
      byLevel[L] = { kills: lt, share: lt ? sum(mine.map(c => lk[c] || 0)) / lt : null, baseShare: lt ? sum(baseCauses.filter(c => !mine.includes(c)).map(c => lk[c] || 0)) / lt : null, top: Object.entries(lk).sort((a, b) => b[1] - a[1]).slice(0, 4) };
    }
    weapons[id] = {
      start: tables.startWeapons[character].includes(id),
      owned: owned.length, levels, firstAt: median(firstAt), l3At: median(l3At), l3Runs: l3At.length,
      ownTotal, weaponKills, share: ownTotal ? weaponKills / ownTotal : null, baseShare: ownTotal ? baseKills / ownTotal : null,
      killsPerRun: owned.length ? weaponKills / owned.length : null, killsPerMin: ownedSeconds ? (weaponKills / ownedSeconds) * 60 : null, byLevel,
      frozenKills: id === 'iceField' ? sum(owned.map(r => r.m.roster.frozenKills)) : null,
    };
  }
  const R = list.map(r => r.m.roster);
  const exp = list.map(r => r.s.experiment || {});
  return {
    character, totalKills, causes, weapons,
    killsPerRun: mean(list.map(r => r.s.kills)),
    builds: { turret: mean(R.map(x => x.builds.turret || 0)), mine: mean(R.map(x => x.builds.mine || 0)), totem: mean(R.map(x => x.builds.totem || 0)) },
    mineBooms: mean(R.map(x => x.mineBooms)), killsPerBoom: sum(R.map(x => x.mineBoomKills)) / Math.max(1, sum(R.map(x => x.mineBooms))), mineFires: mean(R.map(x => x.mineFires)),
    totemPulses: mean(R.map(x => x.totemPulses)), hammers: mean(R.map(x => x.hammers)), hammerHits: mean(R.map(x => x.hammerHits)), turretShots: mean(R.map(x => x.turretShots)),
    turretNN: median(R.flatMap(x => x.turretNN)), turretClustered: (() => { const all = R.flatMap(x => x.turretNN); return all.length ? all.filter(d => d <= 120).length / all.length : null; })(),
    zaps: mean(R.map(x => x.zaps)), zapJumps: mean(R.map(x => x.zapJumps)), freezes: mean(R.map(x => x.frozen)), freezeEvents: mean(R.map(x => x.freezeEvents)),
    orbitHits: mean(R.map(x => x.orbitHits)), fireflies: mean(R.map(x => x.fireflies)),
    loops: mean(list.map(r => r.m.loops.length)), fields: mean(exp.map(e => e.fields || 0)),
    asideTicks: mean(list.map(r => r.m.botMemory.asideTicks)), holds: mean(list.map(r => r.m.botMemory.holds)), holdTime: mean(list.map(r => r.m.botMemory.holdTime)),
    // 대조군이 어쩔 수 없이 고른 판: 고르지 않기로 한 무기의 끝 단계가 시작 단계(도담 포탑 1)보다 높은 판
    forcedWeapons: (() => {
      const spec = GROUPS[group];
      const banned = spec.weapons === false ? tables.weapons[character] : spec.noWeapons || [];
      return list.filter(r => banned.some(id => (r.s.weapons?.[id] || 0) > (tables.startWeapons[character].includes(id) ? 1 : 0))).length;
    })(),
    weaponPicks: mean(list.map(r => (r.s.cards || []).filter(id => tables.weapons[character].includes(id)).length)),
    level: mean(list.map(r => r.s.level)),
    stunned: mean(list.map(r => r.s.stunned || 0)),
    minuteKills: [0, 1, 2, 3, 4].map(i => { const mk = {}; for (const x of R) addInto(mk, x.minuteKills[i]); return mk; }),
  };
}

function reportV015({ seeds, jobs, seconds, workers, src, hash, results, cfg, notes }) {
  const of = group => results.filter(r => r.group === group).sort((a, b) => a.seed - b.seed);
  const C = {};
  const P = {};
  for (const group of Object.keys(GROUPS)) {
    if (GROUPS[group].suite !== 'v015' || !of(group).length) continue;
    C[group] = common(of(group));
    if (GROUPS[group].experiment) P[group] = practiceStats(of(group));
  }
  const T = {};
  const G = {};
  for (const group of ['thread-loop', 'thread-naive', 'weaver-loop', 'weaver-naive']) if (of(group).length) T[group] = threadStats(of(group));
  for (const group of ['graze-release', 'graze-naive', 'graze-patient']) if (of(group).length) G[group] = grazeStats(of(group));

  const E = cfg.EXPERIMENT;
  const rate = c => c.wins / c.n;
  // 판정. v0.15(사격 없음): 동작 봇 60~90% · naive 봇 20% 이하. v0.16(E.autoFire, 사격 + 탄막 폭주): 동작은 필수가 아니라 보상이다 →
  // 동작 봇은 대조군 −10%p 이상이면 PASS, naive 봇은 정보로만 적는다. 대조군은 v0.14(27/30)와 같아야 한다(95% 구간이 겹치는지).
  const verdict = group => {
    const c = C[group];
    if (!c) return '-';
    const control = C['baseline-bank6'];
    if (E.autoFire) {
      if (VERB_GROUPS.includes(group)) return !control || rate(c) >= rate(control) - 0.1 ? 'PASS(대조 −10%p 이상)' : 'FAIL(대조 −10%p 미만)';
      if (NAIVE_GROUPS.includes(group)) return '정보(v0.16은 동작이 선택)';
    }
    if (VERB_GROUPS.includes(group)) return rate(c) >= 0.6 && rate(c) <= 0.9 ? 'PASS(60~90%)' : 'FAIL(60~90%)';
    if (NAIVE_GROUPS.includes(group)) return rate(c) <= 0.2 ? 'PASS(≤20%)' : 'FAIL(≤20%)';
    const a = wilson(c.wins, c.n);
    const b = wilson(V014_CONTROL.wins, V014_CONTROL.n);
    return a[0] <= b[1] && b[0] <= a[1] ? `PASS(v0.14 ${V014_CONTROL.wins}/${V014_CONTROL.n}와 구간 겹침)` : `FAIL(v0.14 ${V014_CONTROL.wins}/${V014_CONTROL.n})`;
  };
  const md = [];
  md.push(E.autoFire ? '# Afterlight Caravan v0.16 "탄막 폭주" 실험 봇 계측 (A 빛실 올가미 · B 불씨 심지, 자동 사격 + 엄지 동작)' : '# Afterlight Caravan v0.15 "엄지가 무기" 실험 봇 계측 (A 빛실 올가미 · B 불씨 심지)');
  md.push('');
  md.push(`생성: \`node scripts/exp-balance.mjs ${seeds} --suite=v015\` · ${jobs.length}판 · ${seconds.toFixed(0)}초(워커 ${workers}) · src ${relative(ROOT, src) || '.'} · config ${hash('core/config.js')} · bot ${hash('core/bot.js')} · thread ${hash('core/thread.js')} · heat ${hash('core/heat.js')} · practice ${hash('core/practice.js')}`);
  md.push('');
  md.push('**봇 결과는 재미의 증거가 아니다.** 완주 가능성·수치 분포·고장 여부를 보는 안전망이다. 사람 증거는 오너 판뿐이다(설계 6절).');
  md.push('');
  md.push(`- 판: 과수원 이후 밤(\`firstNight:false, event:null, slot80:'dodam'\`), 시드 ${seeds}개(seed = i×101)를 모든 그룹이 공유한다. 대조군은 \`experiment:null\`(자동 사격 있음), 실험 판은 자동 사격 ${E.autoFire ? '있음' : '없음'}.`);
  md.push(`- 적용 수치: 나방 출현 ×${E.mothRateScale} · 연습 ${E.practice.at}초(시한 ${E.practice.timeout}초) · 시작 나방 떼 ${E.opening.map(o => `${o.at}초 ${o.count}마리`).join('·')} · THREAD 실 ${cfg.THREAD.maxBase}+${cfg.THREAD.perVillager}n(최대 ${cfg.THREAD.maxCap}) · 최소 둘레 ${cfg.THREAD.minLength}·넓이 ${cfg.THREAD.minArea} · 피해 (${cfg.THREAD.damageBase}+${cfg.THREAD.damagePerVillager}n) · 빛실 방패 실 ≥ ${cfg.THREAD.shieldAt} · HEAT 띠 ${cfg.HEAT.band} · 초당 상한 ${cfg.HEAT.maxPerSecond} · 식음 ${cfg.HEAT.decayDelay}초 뒤 ${cfg.HEAT.decayRate}/초 · 심지 ${cfg.HEAT.fuse.base}+${cfg.HEAT.fuse.perVillager}n · 파도 반경 ${cfg.HEAT.radiusBase}+${cfg.HEAT.radiusPerHeat}h · 불씨 방패 열기 ≥ ${cfg.HEAT.shieldAt}.`);
  md.push('- 봇(`src/core/bot.js`): 모든 실험 봇은 연습 무리를 먼저 한다(A 점선 원 따라 돌기, B 통로 입구→출구 후 `ready`에서 떼기). **threadLoop** = 피오 240 안 가장 빽빽한 무리를 반지름 "퍼짐+34"(실 상한 한 바퀴 안)로 돌며 감기, 고리 밖 적·장판·돌진 띠는 예측해 피함, 충전된 등대에 6명이면 맡김, 보스는 반지름 62로 돌며 감기 · **threadNaive** = 연습 뒤 balanced 이동만 · **grazeRelease** = 무리 둘레를 "퍼짐+26"으로 돌며 스침(예측 접근 거리로 접촉 피함), 열기 50 이상이고 지금 떼면 휩쓸릴 적(심지 점수, 보스 6) 3 이상·위협(열기 25부터)·심지 점수 12 이상이면 뗌, 보스는 둘레 62를 돌며 뗌 · **grazePatient** = 같은 이동, 열기 80·심지 점수 20·위협은 열기 50부터 · **grazeNaive** = 연습 뒤 balanced 이동, 열기 25면 바로 뗌. 모두 bankAt 6. v0.18부터 무기 카드가 카드 풀에 있으면 새 무기 > 무기 올리기 순으로 먼저 고른다.');
  md.push('');

  md.push('## 1. 클리어율(판정)');
  md.push('');
  md.push('| 그룹 | 봇 | 클리어 | 95% 구간 | 판정 | 판 길이 중앙(최소–최대) | 보스전 중앙(초) | 죽음 원인 | 죽은 분(0–1분 … 9분+) | 맞은 하트/판 · 방패로 막음/판 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const [group, c] of Object.entries(C)) {
    md.push(`| ${group} | ${GROUPS[group].strategy} | ${c.wins}/${c.n} (${pct(c.wins, c.n)}) | ${ci(c.wins, c.n)} | ${verdict(group)} | ${span(c.time)}초 | ${c.fights.length ? `${fmt(median(c.fights))} (${c.fights.length}판)` : '-'} | ${Object.entries(c.deaths).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'} | ${c.deathMinute.map(v => v || '·').join(' ')} | ${fmt(mean(c.heartsLost), 1)} · ${fmt(mean(c.shieldHits), 1)} |`);
  }
  md.push('');
  const tl = C['thread-loop'];
  const gr = C['graze-release'];
  if (tl && gr) md.push(`A·B 동작 봇 비교: threadLoop ${pct(tl.wins, tl.n)} 대 grazeRelease ${pct(gr.wins, gr.n)} (차이 ${fmt(100 * Math.abs(rate(tl) - rate(gr)))}%p, 95% 구간 ${ci(tl.wins, tl.n)} · ${ci(gr.wins, gr.n)}). 판 길이 중앙 ${fmt(median(tl.time))}초 대 ${fmt(median(gr.time))}초.`);
  md.push('');

  md.push('## 2. 연습 무리');
  md.push('');
  md.push('| 그룹 | 연습 시작 | 성공(done) | 놓침(missed) | 성공까지(시작부터, 중앙·최대) | 성공 시각 중앙 | B 준비(ready)까지 중앙 |');
  md.push('|---|---|---|---|---|---|---|');
  for (const [group, p] of Object.entries(P)) md.push(`| ${group} | ${p.started}/${C[group].n} (${fmt(p.startAt, 1)}초) | ${p.done} (${pct(p.done, p.started)}) | ${p.missed} (${pct(p.missed, p.started)}) | ${p.doneTime.length ? `${fmt(median(p.doneTime), 1)}초 · ${fmt(Math.max(...p.doneTime), 1)}초` : '-'} | ${fmt(median(p.doneAt), 1)}초 | ${p.readyTime.length ? `${fmt(median(p.readyTime), 1)}초(${p.readyRuns}판)` : '-'} |`);
  md.push('');

  if (Object.keys(T).length) {
    md.push('## 3. A 빛실 올가미');
    md.push('');
    md.push('| 지표 | threadLoop | threadNaive(대조) |');
    md.push('|---|---|---|');
    const row = (label, f) => md.push(`| ${label} | ${T['thread-loop'] ? f(T['thread-loop']) : '-'} | ${T['thread-naive'] ? f(T['thread-naive']) : '-'} |`);
    row('고리/판 · 분당 고리 · 고리 있는 판', t => `${fmt(t.loopsPerRun, 1)} · ${fmt(t.loopsPerMin, 2)} · ${t.runsWithLoop}/${seeds}`);
    row('**고리당 처치**(닫는 순간) 평균 · 중앙 · p90 · 빈 고리', t => `${fmt(t.killsPerLoop, 2)} · ${fmt(t.killsPerLoopMedian)} · ${fmt(t.killsPerLoopP90)} · ${t.emptyShare == null ? '-' : pct(t.emptyShare * 100, 100)}`);
    row('고리 처치 총합/판(불씨·별 폭발 포함)', t => fmt(t.totalKillsPerRun, 1));
    row('반지름 중앙 · 첫 고리 시각 중앙(연습 포함)', t => `${fmt(t.radiusMedian)} · ${fmt(t.firstLoop, 1)}초`);
    row('분당 고리(0–1분 … 5–6분)', t => t.minuteLoops.map(v => fmt(v, 1)).join(' / '));
    row('금빛 올가미/판', t => fmt(t.goldLoopsPerRun, 2));
    row('보스 감기/판 · 감기 기절/판', t => `${fmt(t.wrapsPerRun, 1)} · ${fmt(t.wrapStunsPerRun, 1)}`);
    row('**빛실 방패(threadSnap)/판**', t => fmt(t.snapsPerRun, 1));
    md.push('');
  }

  if (Object.keys(G).length) {
    md.push('## 4. B 불씨 심지');
    md.push('');
    md.push('| 지표 | grazeRelease | grazeNaive(대조) | grazePatient |');
    md.push('|---|---|---|---|');
    const row = (label, f) => md.push(`| ${label} | ${G['graze-release'] ? f(G['graze-release']) : '-'} | ${G['graze-naive'] ? f(G['graze-naive']) : '-'} | ${G['graze-patient'] ? f(G['graze-patient']) : '-'} |`);
    row('스침/판', g => fmt(g.grazesPerRun, 1));
    row('떼기/판 · 분당 떼기 · 떼기 있는 판', g => `${fmt(g.releasesPerRun, 1)} · ${fmt(g.releasesPerMin, 2)} · ${g.runsWithRelease}/${seeds}`);
    row('**떼기당 처치**(연쇄·불길 포함) · 파도 직접 처치 중앙/p90 · 빈 떼기', g => `${fmt(g.killsPerRelease, 2)} · ${fmt(g.waveKillsMedian)}/${fmt(g.waveKillsP90)} · ${g.emptyShare == null ? '-' : pct(g.emptyShare * 100, 100)}`);
    row('떼는 순간 열기 중앙 · 큰 떼기(60+) 비율 · 최고 열기 중앙', g => `${fmt(g.heatAtRelease)} · ${g.bigShare == null ? '-' : pct(g.bigShare * 100, 100)} · ${fmt(g.peakHeatMedian)}`);
    row('연습 뒤 첫 떼기 시각 중앙', g => `${fmt(g.firstPlayRelease, 1)}초`);
    row('분당 떼기(0–1분 … 5–6분)', g => g.minuteReleases.map(v => fmt(v, 1)).join(' / '));
    row('**불씨 방패(heatShield)/판** · 맞아서 잃은 열기/판', g => `${fmt(g.shieldsPerRun, 1)} · ${fmt(g.heatLostPerRun, 0)}`);
    row('들고 가기/판 · 금빛 떼기/판 · 떼기 보스 기절/판', g => `${fmt(g.carriedPerRun, 2)} · ${fmt(g.goldPerRun, 2)} · ${fmt(g.releaseBossStuns, 1)}`);
    row('스침 종류 비율(practice = 연습 나방, 상한 예외)', g => Object.entries(g.kindShare).map(([k, v]) => `${k} ${fmt(v * 100)}%`).join(' · ') || '-');
    row(`1초 창 최대 열기 증가(연습 제외, 상한 ${cfg.HEAT.maxPerSecond})`, g => fmt(g.maxGrazeWindow, 1));
    md.push('');
  }

  md.push('## 5. 보스 피해 몫(그룹 합, 원인별)');
  md.push('');
  md.push('| 그룹 | 보스 만난 판 | 원인별 피해 몫 |');
  md.push('|---|---|---|');
  for (const [group, c] of Object.entries(C)) {
    const total = sum(Object.values(c.bossDamage));
    md.push(`| ${group} | ${c.bossReached}/${c.n} | ${Object.entries(c.bossDamage).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, total)}`).join(' · ') || '-'} |`);
  }
  md.push('');

  md.push('## 6. 고장 감시 · 비용');
  md.push('');
  md.push('| 그룹 | 시간 초과 | NaN | 불변식 위반 | 자동 사격 탄(실험 판은 0이어야 한다) | 적 수 최대 | 틱 p50/p95(ms) | 적 100+ 틱 p95/p99(ms) | 예 |');
  md.push('|---|---|---|---|---|---|---|---|---|');
  for (const [group, c] of Object.entries(C)) md.push(`| ${group} | ${c.timeouts} | ${c.nan} | ${c.violations} | ${c.autoShots}${GROUPS[group].experiment ? (c.autoShots ? ' **FAIL**' : ' PASS') : '(대조군)'} | ${c.peak} | ${fmt(c.dtP50, 3)}/${fmt(c.dtP95, 3)} | ${fmt(c.dtHighP95, 3)}/${fmt(c.dtHighP99, 3)} (${c.highTicks}틱) | ${c.violationList.join('; ') || '-'} |`);
  md.push('');
  md.push(`불변식(config에서 읽음): 실 점 NaN 없음 · 실 길이 ≤ 상한 + 30 · 불씨 고리 ≤ ${cfg.THREAD.ember.max}(다올은 장판 상한) · 미리 보기 다각형 ≤ ${cfg.THREAD.previewPolyMax}점 · 열기 0~${cfg.HEAT.max} · 1초 창 열기 증가 ≤ ${cfg.HEAT.maxPerSecond}(연습 나방 스침은 상한 예외라 뺀다) · 예약 큐 크기 상한 · 실험 판 자동 사격 탄 0. 시간(ms/틱)은 병렬 워커 안에서 잰 값이라 그룹 간 비교만 본다.`);
  md.push('');
  if (existsSync(notes)) {
    md.push(readFileSync(notes, 'utf8').trim());
    md.push('');
  }
  return { md, json: { common: C, practice: P, thread: T, graze: G } };
}

function reportV018({ seeds, jobs, seconds, workers, src, hash, results, cfg, notes, label, tables }) {
  const of = group => results.filter(r => r.group === group).sort((a, b) => a.seed - b.seed);
  const C = {};
  const R = {};
  for (const group of Object.keys(GROUPS)) {
    if (GROUPS[group].suite === 'v015' || !of(group).length) continue; // v018 그룹과 탐침(probe) 그룹
    C[group] = common(of(group));
    R[group] = rosterStats(group, of(group), tables);
  }
  const rate = c => c.wins / c.n;
  const mains = Object.keys(C).filter(g => GROUPS[g].role === 'main');
  const md = [];
  md.push(`# Afterlight Caravan v0.18 캐릭터·무기 봇 계측 (피오 탄막 · 다올 장판 · 도담 설치)${label ? ` — ${label}` : ''}`);
  md.push('');
  md.push(`생성: \`node scripts/exp-balance.mjs ${seeds}${relative(ROOT, src) === 'src' ? '' : ` --src=${src}`}\` · ${jobs.length}판 · ${seconds.toFixed(0)}초(워커 ${workers}) · config ${hash('core/config.js')} · bot ${hash('core/bot.js')} · weapons ${hash('core/weapons.js')} · builder ${hash('core/builder.js')} · thread ${hash('core/thread.js')}`);
  md.push('');
  md.push('**봇 결과는 재미의 증거가 아니다.** 봇은 "깰 수 있나 · 캐릭터끼리 공정한가 · 무기가 실제로 일하나 · 고장이 없나"를 보는 안전망이다. 무기를 모으는 재미, 빌드가 판마다 달라지는지, 빠져듦(x1)과 한 판 더(x3)는 오너 판으로만 판단한다(설계 §4).');
  md.push('');
  const seedList = [...new Set(results.map(r => r.seed))].sort((a, b) => a - b);
  md.push(`- 판: 과수원 이후 밤(\`firstNight:false, event:null, slot80:'dodam'\`), 시드 ${seeds}개(seed = i×101, ${seedList[0]}…${seedList[seedList.length - 1]})를 모든 그룹이 공유한다. 피오 = 실험 없음(기본 판, 자동 사격), 다올 = \`experiment:'weaver'\`, 도담 = \`experiment:'builder'\`.`);
  const B = cfg.BUILDER;
  const PW = cfg.PIO_WEAPONS;
  const DW = cfg.DAOL_WEAPONS;
  md.push(`- 적용 수치(config에서 읽음): 반딧불 간격 ${PW.firefly.interval.join('/')}초 · ${PW.firefly.count.join('/')}마리 · 피해 ${PW.firefly.damage.join('/')} · 꿰뚫기 ${PW.firefly.pierce.join('/')} · 회전 등불 ${PW.orbit.count.join('/')}개 · 반지름 ${PW.orbit.radius.join('/')} · 피해 ${PW.orbit.damage.join('/')} · 같은 적 ${PW.orbit.perEnemyCd}초 · 얼음 ${DW.iceField.freeze.join('/')}초 · 깨짐 ×${DW.iceField.shatter.join('/')} · 번개 ${DW.zapField.interval.join('/')}초 · ${DW.zapField.damage}+튐 ${DW.zapField.chainDamage}×${DW.zapField.chain.join('/')} · 포탑 ${B.turret.every.join('/')}초 · 최대 ${B.turret.max.join('/')} · 연사 ${B.turret.fire.join('/')}초 · 피해 ${B.turret.damage} · 지뢰 ${B.mine.every.join('/')}초 · 최대 ${B.mine.max.join('/')} · 반경 ${B.mine.radius.join('/')} · 피해 ${B.mine.damage} · 토템 ${B.totem.every.join('/')}초 · 최대 ${B.totem.max.join('/')} · 반경 ${B.totem.radius.join('/')} · 피해 ${B.totem.damage} · 망치 ${B.hammer.damage}(${B.hammer.cooldown}초) · 하트 ${B.hearts}.`);
  md.push('- 봇(`src/core/bot.js`): 카드는 모든 봇이 **새 무기 > 가진 무기 올리기 > 기존 선호 순서**로 고른다(금빛 창의 금빛 카드는 예전처럼 맨 앞). **pio** = balanced(bankAt 5, 돌등 보스전) · **pio-noweapons** = 같은 봇인데 무기 카드를 고르지 않는다(제안이 모두 무기일 때만 어쩔 수 없이) · **daol-loop** = threadLoop(무리 둘레 감기, bankAt 6, 보스 감기) · **dodam-build** = builder(압박이 오면 닻(등대 320 안이면 등대 둘레, 아니면 가까운 포탑 무게중심) 둘레를 반지름 55로 돌며 적을 포탑·지뢰 위로 끌고 다님, 압박이 줄면 주민에게, 줄을 데리고 등대 원을 피해 다니다 충전된 등대에 6명이면 맡김, 막힌 설치는 비켜섬, 보스는 돌등 뒤) · **dodam-naive** = balanced 이동(bankAt 6, 배치를 생각하지 않음) · **pio-bank6 / pio-bank6-noweapons** = 피오를 다른 캐릭터와 같은 맡기기 문턱(6명)으로 잰 대조(threadNaive = balanced 이동 + bankAt 6, v0.17 대조군과 같은 봇).');
  md.push('');

  md.push('## 1. 클리어율(판정: 주 봇 75~100%, 캐릭터 사이 ±20%p)');
  md.push('');
  md.push('| 그룹 | 캐릭터 | 봇 | 클리어 | 95% 구간 | 판정 | 판 길이 중앙(최소–최대) | 보스전 중앙(초) | 맞은 하트/판 | 죽음 원인 | 죽은 분(0–1 … 9+) | 레벨 평균 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [group, c] of Object.entries(C)) {
    const spec = GROUPS[group];
    const verdict = spec.role === 'main' ? (rate(c) >= 0.75 ? 'PASS(75~100%)' : 'FAIL(75% 미만)') : '대조(정보)';
    md.push(`| ${group} | ${CHARACTER_NAME[spec.character]} | ${spec.strategy}${spec.weapons === false ? ' · 무기 안 고름' : ''} | ${c.wins}/${c.n} (${pct(c.wins, c.n)}) | ${ci(c.wins, c.n)} | ${verdict} | ${span(c.time)}초 | ${c.fights.length ? `${fmt(median(c.fights))} (${fmt(quantile(c.fights, 0.1))}–${fmt(quantile(c.fights, 0.9))}, ${c.fights.length}판)` : '-'} | ${fmt(mean(c.heartsLost), 1)} | ${Object.entries(c.deaths).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'} | ${c.deathMinute.map(v => v || '·').join(' ')} | ${fmt(R[group].level, 1)} |`);
  }
  md.push('');
  if (mains.length >= 2) {
    const rates = mains.map(g => ({ g, r: rate(C[g]) }));
    const hi = rates.reduce((a, b) => (b.r > a.r ? b : a));
    const lo = rates.reduce((a, b) => (b.r < a.r ? b : a));
    const gap = 100 * (hi.r - lo.r);
    md.push(`- 캐릭터 사이 차이: 가장 높은 ${hi.g} ${pct(hi.r * 100, 100)} − 가장 낮은 ${lo.g} ${pct(lo.r * 100, 100)} = **${fmt(gap)}%p** → ${gap <= 20 ? 'PASS(±20%p 안)' : 'FAIL(±20%p 밖)'}. 30판의 95% 구간 폭이 ±10~15%p라 5~10%p 차이는 잡음 안이다.`);
  }
  if (C.pio && C['pio-noweapons']) {
    const a = C.pio;
    const b = C['pio-noweapons'];
    md.push(`- 피오 무기 효과(같은 시드·같은 봇, 무기 카드만 다름): 클리어 ${pct(a.wins, a.n)} 대 ${pct(b.wins, b.n)} · 보스전 중앙 ${fmt(median(a.fights))}초 대 ${fmt(median(b.fights))}초 · 맞은 하트 ${fmt(mean(a.heartsLost), 1)} 대 ${fmt(mean(b.heartsLost), 1)} · 처치/판 ${fmt(R.pio.killsPerRun)} 대 ${fmt(R['pio-noweapons'].killsPerRun)}. 대조군이 어쩔 수 없이 무기를 고른 판: ${R['pio-noweapons'].forcedWeapons}/${b.n}.`);
  }
  if (C['pio-bank6'] && C['pio-bank6-noweapons']) {
    const a = C['pio-bank6'];
    const b = C['pio-bank6-noweapons'];
    md.push(`- 같은 맡기기 문턱(6명) 확인: 피오 threadNaive(balanced 이동 + bankAt 6) 클리어 ${pct(a.wins, a.n)}(${ci(a.wins, a.n)}) · 무기 없이 ${pct(b.wins, b.n)}(${ci(b.wins, b.n)}) · 맞은 하트 ${fmt(mean(a.heartsLost), 1)} 대 ${fmt(mean(b.heartsLost), 1)}. 다올·도담 봇도 6명에 맡기므로 캐릭터 비교는 이 줄과도 함께 읽는다(피오 주 봇 balanced는 5명에 맡기고, 충전과 상관없이 들어가 조용한 맡기기가 잦다).`);
  }
  if (C['dodam-build'] && C['dodam-naive']) {
    const a = C['dodam-build'];
    const b = C['dodam-naive'];
    md.push(`- 도담 배치 효과(같은 시드, 이동만 다름): 클리어 ${pct(a.wins, a.n)} 대 ${pct(b.wins, b.n)} · 보스전 중앙 ${fmt(median(a.fights))}초 대 ${fmt(median(b.fights))}초 · 맞은 하트 ${fmt(mean(a.heartsLost), 1)} 대 ${fmt(mean(b.heartsLost), 1)} · 처치/판 ${fmt(R['dodam-build'].killsPerRun)} 대 ${fmt(R['dodam-naive'].killsPerRun)}.`);
  }
  md.push('');

  md.push('## 2. 처치 몫(원인별, 그룹 합)');
  md.push('');
  md.push('원인: shot = 피오·줄 주민 빛탄 · firefly 반딧불 · orbit 회전 등불 · ember 장판 · burn 빛실 화상 · loop 고리 닫기 · zap 번개 · turret 포탑 · mine 지뢰 · fire 지뢰 불(3단계) · totem 토템 · hammer 망치 · burst 등대 폭발 · cannon 등대 포(선물) · tail/comet 꼬리 등불. 보스 격파 때 흩어진 적(dissolve)은 뺀다.');
  md.push('');
  md.push('| 그룹 | 처치/판 | 원인별 몫(큰 순) |');
  md.push('|---|---|---|');
  for (const [group, x] of Object.entries(R)) md.push(`| ${group} | ${fmt(x.killsPerRun)} | ${Object.entries(x.causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, x.totalKills)}`).join(' · ')} |`);
  md.push('');
  md.push('분마다 처치 몫(주 봇, 0–1분 … 4–5분): 무기를 얻은 뒤 판의 모양이 바뀌는지 본다.');
  md.push('');
  md.push('| 그룹 | 0–1분 | 1–2분 | 2–3분 | 3–4분 | 4–5분 |');
  md.push('|---|---|---|---|---|---|');
  for (const group of mains) {
    const x = R[group];
    md.push(`| ${group} | ${x.minuteKills.map(mk => { const t = sum(Object.values(mk)); return t ? Object.entries(mk).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${pct(v, t)}`).join(' · ') : '-'; }).join(' | ')} |`);
  }
  md.push('');

  md.push('## 3. 무기: 얻기 · 단계 · 가진 동안 처치 몫');
  md.push('');
  md.push(`"가진 동안 몫" = 그 무기 단계가 1 이상이던 동안 쓰러진 적 중 그 무기가 쓰러뜨린 비율(판 합). 새 무기 판정 문턱: ${fmt(NEW_WEAPON_SHARE * 100)}% 이상이면 "일한다". 얼음 장판은 직접 피해가 없어 "언 채 쓰러진 적"을 따로 적는다. 기본 무기 몫 = 같은 기간 캐릭터 기본 공격(피오 shot · 다올 ember·burn·loop · 도담 turret)의 몫.`);
  md.push('');
  md.push('| 그룹 | 무기 | 가진 판 | 끝 단계 1/2/3 | 첫 획득 중앙(초) | 3단계 도달(판 · 중앙 초) | 가진 동안 몫 | 같은 기간 기본 무기 몫 | 무기 처치/판 · /분 | 판정 | 1단계 몫 | 2단계 몫 | 3단계 몫(기본 무기 몫) |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [group, x] of Object.entries(R)) {
    for (const [id, w] of Object.entries(x.weapons)) {
      const isNew = !w.start; // 처음부터 가진 무기(피오 빛탄 · 다올 빛실·불 장판 · 도담 포탑)는 기본 무기
      let verdict = '-';
      if (w.owned && isNew) {
        if (id === 'iceField') verdict = `간접(언 채 처치 ${pct(w.frozenKills, w.ownTotal)})`;
        else verdict = w.share >= NEW_WEAPON_SHARE ? 'PASS(일한다)' : 'FAIL(몫 작음)';
      } else if (w.owned) verdict = '기본 무기';
      const lv = L => (w.byLevel[L].kills ? `${pct(w.byLevel[L].share * 100, 100)}` : '-');
      md.push(`| ${group} | ${id} | ${w.owned}/${C[group].n} | ${w.levels.join('/')} | ${fmt(w.firstAt)} | ${w.l3Runs} · ${fmt(w.l3At)} | ${w.share == null ? '-' : pct(w.share * 100, 100)} | ${w.baseShare == null ? '-' : pct(w.baseShare * 100, 100)} | ${fmt(w.killsPerRun)} · ${fmt(w.killsPerMin, 1)} | ${verdict} | ${lv(1)} | ${lv(2)} | ${w.byLevel[3].kills ? `${pct(w.byLevel[3].share * 100, 100)} (${pct(w.byLevel[3].baseShare * 100, 100)})` : '-'} |`);
    }
  }
  md.push('');

  md.push('## 4. 캐릭터별 동작 계측');
  md.push('');
  md.push('| 그룹 | 무기 카드 고른 수/판 | 피오: 반딧불 쏜 수 · 회전 등불 명중 /판 | 다올: 고리 · 장판 · 언 적 · 번개(튐) /판 | 도담: 포탑 · 지뢰 · 토템 설치 /판 | 도담: 포탑 이웃 거리 중앙 · 120 안 비율 | 도담: 지뢰 터짐(처치/번) · 불 · 토템 고리 · 망치(맞힘) /판 | 도담 봇: 고리 돌기 횟수 · 시간 · 비켜서기 틱 /판 | 돌등 기절/판 |');
  md.push('|---|---|---|---|---|---|---|---|---|');
  for (const [group, x] of Object.entries(R)) {
    const pio = x.character === 'pio' ? `${fmt(x.fireflies)} · ${fmt(x.orbitHits)}` : '-';
    const daol = x.character === 'daol' ? `${fmt(x.loops, 1)} · ${fmt(x.fields, 1)} · ${fmt(x.freezes)} · ${fmt(x.zaps)}(${fmt(x.zapJumps)})` : '-';
    const dodam = x.character === 'dodam' ? `${fmt(x.builds.turret, 1)} · ${fmt(x.builds.mine, 1)} · ${fmt(x.builds.totem, 1)}` : '-';
    const dodam2 = x.character === 'dodam' ? `${fmt(x.mineBooms, 1)}(${fmt(x.killsPerBoom, 2)}) · ${fmt(x.mineFires, 1)} · ${fmt(x.totemPulses)} · ${fmt(x.hammers)}(${fmt(x.hammerHits)})` : '-';
    const botm = x.character === 'dodam' ? `${fmt(x.holds, 1)} · ${fmt(x.holdTime)}초 · ${fmt(x.asideTicks)}` : '-';
    const nn = x.character === 'dodam' ? `${fmt(x.turretNN)} · ${x.turretClustered == null ? '-' : pct(x.turretClustered * 100, 100)}` : '-';
    md.push(`| ${group} | ${fmt(x.weaponPicks, 1)} | ${pio} | ${daol} | ${dodam} | ${nn} | ${dodam2} | ${botm} | ${fmt(x.stunned, 1)} |`);
  }
  md.push('');

  md.push('## 5. 보스 피해 몫(그룹 합, 원인별)');
  md.push('');
  md.push('보스 피해 원인: shot = 탄(피오 빛탄·반딧불·회전 등불·포탑 탄, 껍질 ×0.4 · 기절 ×3) · loop = 고정 피해(다올 고리·장판, 도담 지뢰·토템) · burst 등대 폭발 · cannon 등대 포.');
  md.push('');
  md.push('| 그룹 | 보스 만난 판 | 원인별 피해 몫 |');
  md.push('|---|---|---|');
  for (const [group, c] of Object.entries(C)) {
    const total = sum(Object.values(c.bossDamage));
    md.push(`| ${group} | ${c.bossReached}/${c.n} | ${Object.entries(c.bossDamage).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, total)}`).join(' · ') || '-'} |`);
  }
  md.push('');

  md.push('## 6. 고장 감시 · 비용');
  md.push('');
  md.push('| 그룹 | 시간 초과 | NaN | 불변식 위반 | 피오·주민 자동 사격 탄(다올·도담은 0) | 적 수 최대 | 틱 p50/p95(ms) | 적 100+ 틱 p95/p99(ms) | 예 |');
  md.push('|---|---|---|---|---|---|---|---|---|');
  for (const [group, c] of Object.entries(C)) {
    const noFire = GROUPS[group].experiment;
    md.push(`| ${group} | ${c.timeouts} | ${c.nan} | ${c.violations} | ${c.autoShots}${noFire ? (c.autoShots ? ' **FAIL**' : ' PASS') : '(피오는 쏜다)'} | ${c.peak} | ${fmt(c.dtP50, 3)}/${fmt(c.dtP95, 3)} | ${fmt(c.dtHighP95, 3)}/${fmt(c.dtHighP99, 3)} (${c.highTicks}틱) | ${c.violationList.join('; ') || '-'} |`);
  }
  md.push('');
  md.push('불변식: 좌표 NaN 없음 · 다올 장판 수 ≤ 상한(3 + 겹 장판 단계) · 실 길이·점 수 상한 · 도담 포탑·지뢰·토템 수 ≤ 단계별 최대 · 다올·도담 판에 피오·줄 주민 탄 0(포탑 탄·등대 포는 예외). 시간(ms/틱)은 병렬 워커 안에서 잰 값이라 그룹 간 비교만 본다.');
  md.push('');
  if (notes && existsSync(notes)) {
    md.push(readFileSync(notes, 'utf8').trim());
    md.push('');
  }
  return { md, json: { common: C, roster: R } };
}

// ───────── v0.19 1탄 완성판 보고(--suite=v019) ─────────
// 판정(설계 §12): 좋은 봇 클리어 70~90% · 대충 하는 봇 40~70% · 등대가 꺼져 진 판(좋은 봇) ≤10% · 레벨 시각(좋은 봇 중앙) Lv2 0:15 · Lv5 1:30 ·
// Lv10 3:30 · Lv15 5:30(±30초) · 무기마다 가진 동안 처치 몫 > 0 · 진화 1회 이상 판(좋은 봇) ≥60% · 캐릭터(좋은 봇) 사이 ±20%p.
// QA 목표(이번 판): 보스전 60~90초 · 중간 보스전 30~60초.
export const V019_TARGETS = Object.freeze({
  good: [0.7, 0.9], naive: [0.4, 0.7], beaconOut: 0.1, evo: 0.6, gap: 0.2,
  levels: Object.freeze({ 2: 15, 5: 90, 10: 210, 15: 330 }), levelSlack: 30,
  boss: [60, 90], midboss: [30, 60],
});
const mmss = v => { if (v == null) return '-'; const s = Math.round(v); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const ROLE_NAME = { good: '좋은 봇', naive: '대충 하는 봇', tutorial: '첫 판(정보)' };

// 그 판이 t초까지 오른 레벨(levelUp 사건 기록)
function levelByTime(r, t) {
  let level = 1;
  for (const [L, at] of Object.entries(r.m.levelAt || {})) if (at <= t) level = Math.max(level, Number(L));
  return level;
}

function v019Stats(group, list, tables) {
  const c = common(list);
  const x = rosterStats(group, list, tables);
  const levelAt = L => list.map(r => r.m.levelAt?.[L]).filter(v => v != null);
  const bossFights = list.filter(r => r.s.bossDefeatedAt != null && r.s.bossAt != null).map(r => r.s.bossDefeatedAt - r.s.bossAt);
  const midRuns = list.filter(r => r.s.midbossAt != null);
  const midFights = midRuns.filter(r => r.s.midbossDefeatedAt != null).map(r => r.s.midbossDefeatedAt - r.s.midbossAt);
  const eliteFights = {};
  for (const r of list) for (const f of r.m.eliteFights || []) (eliteFights[f.kind] = eliteFights[f.kind] || []).push(f.dur);
  const evos = list.map(r => r.s.evolutions || []);
  const firstEvo = evos.map(e => (e.length ? Math.min(...e.map(item => item.t)) : null)).filter(v => v != null);
  const evoVia = {};
  const evoIds = {};
  for (const e of evos) for (const item of e) { evoVia[item.via] = (evoVia[item.via] || 0) + 1; evoIds[item.id] = (evoIds[item.id] || 0) + 1; }
  const beaconOut = list.filter(r => r.s.result !== 'dawn' && r.s.deathCause === 'lighthouse').length;
  return {
    c, x, n: list.length,
    beaconOut,
    levels: Object.fromEntries([2, 3, 5, 8, 10, 12, 15].map(L => [L, { at: median(levelAt(L)), reached: levelAt(L).length }])),
    // 목표 시각(0:15·1:30·3:30·5:30)까지 오른 레벨의 중앙(그 전에 끝난 판은 끝 레벨)
    levelBy: Object.fromEntries([15, 90, 210, 330].map(t => [t, median(list.map(r => levelByTime(r, t)))])),
    finalLevel: median(list.map(r => r.s.level)),
    bossFights, bossReached: list.filter(r => r.s.bossAt != null).length,
    midFights, midRuns: midRuns.length, midKilled: midFights.length,
    eliteFights,
    elitesKilled: mean(list.map(r => r.s.elites || 0)),
    evoRuns: evos.filter(e => e.length > 0).length, evosPerRun: mean(evos.map(e => e.length)), firstEvo: median(firstEvo), evoVia, evoIds,
    chests: mean(list.map(r => r.s.chests || 0)), goldChests: mean(list.map(r => (r.m.chestsAt || []).filter(ch => ch.gold).length)),
    goldWindows: mean(list.map(r => (r.m.goldWindows || []).length)),
    firstGold: median(list.map(r => (r.m.goldWindows || [])[0]).filter(v => v != null)),
    goldEarly: mean(list.map(r => (r.m.goldWindows || []).filter(t => t <= 60).length)),
    loopGolds: mean(list.map(r => (r.m.goldMoves || []).length)),
    loopGoldsEarly: mean(list.map(r => (r.m.goldMoves || []).filter(g => g.t <= 60).length)),
    bankGolds: mean(list.map(r => r.s.golds || 0)) - mean(list.map(r => (r.m.goldMoves || []).length)),
    owlGrabs: mean(list.map(r => r.m.owlGrabs || 0)), stolen: mean(list.map(r => r.s.stolen || 0)), owlDrops: mean(list.map(r => r.m.owlDrops || 0)), owlKills: mean(list.map(r => r.m.owlKills || 0)),
    beaconLow: list.filter(r => (r.m.beaconLow || 0) > 0).length, beaconLost: mean(list.map(r => r.s.beaconLost || 0)), beaconMin: median(list.map(r => r.m.beaconMin).filter(v => v != null)),
    gnawersKilled: mean(list.map(r => r.s.gnawersKilled || 0)),
    motes: mean(list.map(r => r.s.motes || 0)), lanterns: mean(list.map(r => r.s.lanternsLit || 0)),
    light: median(list.map(r => r.s.light)),
    // 빛 곡선(살아 있던 판만): 목표 레벨 시각의 빛 중앙
    lightAt: Object.fromEntries([15, 90, 210, 330].map(t => [t, median(list.map(r => r.m.lightAt?.[t]).filter(v => v != null))])),
    peakShots: Math.max(0, ...list.map(r => r.m.peakShots || 0)), peakMotes: Math.max(0, ...list.map(r => r.m.peakMotes || 0)),
  };
}

function reportV019({ seeds, jobs, seconds, workers, src, hash, results, cfg, label, tables, preserved }) {
  const T = V019_TARGETS;
  const of = group => results.filter(r => r.group === group).sort((a, b) => a.seed - b.seed);
  const S = {};
  for (const group of Object.keys(GROUPS)) {
    if (GROUPS[group].suite !== 'v019' || !of(group).length) continue;
    S[group] = v019Stats(group, of(group), tables);
  }
  const rate = st => st.c.wins / st.c.n;
  const inRange = (v, [lo, hi]) => v != null && v >= lo - 1e-9 && v <= hi + 1e-9;
  const verdict = ok => (ok == null ? '-' : ok ? 'PASS' : 'FAIL');
  const md = [];
  md.push(`# Afterlight Caravan v0.19 1탄 「불씨 과수원」 밸런스 (봇 ${seeds}시드)${label ? ` — ${label}` : ''}`);
  md.push('');
  md.push(`생성: \`node scripts/exp-balance.mjs ${seeds}${relative(ROOT, src) === 'src' ? '' : ` --src=${relative(ROOT, src)}`}\` · ${jobs.length}판 · ${seconds.toFixed(0)}초(워커 ${workers}) · config ${hash('core/config.js')} · items ${hash('core/items.js')} · bot ${hash('core/bot.js')} · director ${hash('core/director.js')} · enemies ${hash('core/enemies.js')}`);
  md.push('');
  md.push('**봇 결과는 재미의 증거가 아니다.** 깰 수 있나 · 캐릭터끼리 공정한가 · 무기가 실제로 일하나 · 레벨·보스 시각이 설계대로인가 · 고장이 없나를 보는 안전망이다(설계 §12). 사람 판정은 오너 판이다.');
  md.push('');
  md.push(`- 판: 과수원 이후 밤(\`firstNight:false, event:null, slot80:'dodam'\`, 도담 판은 80초 랑), 시드 ${seeds}개(seed = i×101)를 모든 그룹이 공유한다. \`pio:first\` = 첫 판(튜토리얼, 보스 4:30).`);
  md.push(`- 봇: 피오 balanced(5명 맡김)·greedy(10명) = 좋은 봇, timid(2명) = 대충 하는 봇 · 다올 threadLoop(무리 감기) / threadNaive(감지 않음) · 도담 builder(닻 둘레 끌고 다니기·멈춰 세우기) / builderNaive(멈춰 세우기만). 카드는 진화 > 새 무기 > 무기 올리기 > 진화 짝 장비 > 고정 선호. 상자는 바로 받는다.`);
  md.push(`- 적용 수치(config·items에서 읽음): LIGHT_LEVELS ${tables.lightLevels.join('·')} · 보스 체력 ${cfg.BOSS.hp}(이후 밤 ×${cfg.TIMELINE.laterNightBossHp}, 첫 판 ×${cfg.TIMELINE.firstNightBossHp}) · 왕밤송이 ${cfg.ENEMIES.kingBurr.hp}(첫 판 ×${cfg.MIDBOSS.firstNightHp}) · 우두머리 체력 ×${Object.entries(cfg.ELITE.hpMult).map(([k, v]) => `${k} ${v}`).join('·')} · 빛갉이 무리 ${cfg.NIGHT_BEATS.gnawers.counts.join('·')} · 등대 포 ${cfg.ECONOMY.cannon.interval.join('/')}초 ${cfg.ECONOMY.cannon.damage}.`);
  md.push('');

  // ── 0. 판정 ──
  md.push('## 0. 판정 요약(설계 §12)');
  md.push('');
  md.push('| 캐릭터 | 좋은 봇 클리어(70~90%) | 대충 하는 봇(40~70%) | 등대 꺼짐(좋은 봇 ≤10%) | Lv2 0:15 | Lv5 1:30 | Lv10 3:30 | Lv15 5:30 | 진화 판(≥60%) | 무기 처치 몫 > 0 | 보스전 60~90초 | 중간 보스 30~60초 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  const goodRates = [];
  for (const char of CHARS) {
    const goods = Object.keys(S).filter(g => GROUPS[g].character === char && GROUPS[g].role === 'good');
    const naives = Object.keys(S).filter(g => GROUPS[g].character === char && GROUPS[g].role === 'naive');
    if (!goods.length) continue;
    const cell = (groups, f) => groups.map(g => f(S[g], g)).join('<br>');
    const good = cell(goods, (st, g) => `${g} ${pct(st.c.wins, st.c.n)} ${verdict(inRange(rate(st), T.good))}`);
    for (const g of goods) goodRates.push({ g, r: rate(S[g]) });
    const naive = cell(naives, (st, g) => `${g} ${pct(st.c.wins, st.c.n)} ${verdict(inRange(rate(st), T.naive))}`);
    const beacon = cell(goods, st => `${pct(st.beaconOut, st.n)} ${verdict(st.beaconOut / st.n <= T.beaconOut)}`);
    const lv = L => cell(goods, st => { const at = st.levels[L].at; return `${mmss(at)}(${st.levels[L].reached}/${st.n}) ${verdict(at == null ? false : Math.abs(at - T.levels[L]) <= T.levelSlack)}`; });
    const evo = cell(goods, st => `${pct(st.evoRuns, st.n)} ${verdict(st.evoRuns / st.n >= T.evo)}`);
    const weapons = cell(goods, st => { const ws = Object.entries(st.x.weapons).filter(([, w]) => w.owned); const zero = ws.filter(([, w]) => !(w.weaponKills > 0)).map(([id]) => id); return zero.length ? `FAIL(${zero.join('·')} 0)` : `PASS(${ws.length}종)`; });
    const boss = cell(goods, st => `${fmt(median(st.bossFights))}초 ${verdict(inRange(median(st.bossFights), T.boss))}`);
    const mid = cell(goods, st => `${fmt(median(st.midFights))}초 ${verdict(inRange(median(st.midFights), T.midboss))}`);
    md.push(`| ${CHARACTER_NAME[char]} | ${good} | ${naive || '-'} | ${beacon} | ${lv(2)} | ${lv(5)} | ${lv(10)} | ${lv(15)} | ${evo} | ${weapons} | ${boss} | ${mid} |`);
  }
  {
    const goodRuns = Object.keys(S).filter(g => GROUPS[g].role === 'good').flatMap(g => of(g));
    if (goodRuns.length) {
      const pooled = L => { const times = goodRuns.map(r => r.m.levelAt?.[L] ?? Infinity).sort((a, b) => a - b); return times[Math.floor(times.length / 2)]; };
      const cells = Object.entries(T.levels).map(([L, target]) => { const at = pooled(L); return `Lv${L} ${Number.isFinite(at) ? mmss(at) : '못 닿음'}(목표 ${mmss(target)}) ${verdict(Number.isFinite(at) && Math.abs(at - target) <= T.levelSlack)}`; });
      const by = [15, 90, 210, 330].map(t => `${mmss(t)} Lv${median(goodRuns.map(r => levelByTime(r, t)))}`);
      md.push('');
      md.push(`- 레벨 시각(좋은 봇 ${goodRuns.length}판을 합친 중앙, 못 닿은 판은 무한대로 센다): ${cells.join(' · ')}. 목표 시각의 레벨 중앙: ${by.join(' · ')}(목표 2·5·10·15). 보스전(5:00~)에는 적이 적어 빛이 거의 늘지 않는다: Lv15는 보스 전에 닿느냐로 갈린다.`);
    }
  }
  if (goodRates.length >= 2) {
    // 캐릭터 대표 = 그 캐릭터 좋은 봇 중 가장 높은 클리어(피오는 balanced·greedy 중 높은 쪽)
    const byChar = {};
    for (const { g, r } of goodRates) { const ch = GROUPS[g].character; if (!(ch in byChar) || r > byChar[ch].r) byChar[ch] = { g, r }; }
    const list = Object.values(byChar);
    const hi = list.reduce((a, b) => (b.r > a.r ? b : a));
    const lo = list.reduce((a, b) => (b.r < a.r ? b : a));
    const gap = hi.r - lo.r;
    md.push('');
    md.push(`- 캐릭터 사이(좋은 봇, 캐릭터마다 높은 쪽): ${list.map(x => `${x.g} ${pct(x.r * 100, 100)}`).join(' · ')} → 차이 **${fmt(gap * 100)}%p** ${gap <= T.gap ? 'PASS(±20%p)' : 'FAIL(±20%p 밖)'}. 30판 95% 구간 폭이 ±15%p 안팎이라 10%p 안쪽 차이는 잡음이다.`);
  }
  md.push('');

  // ── 1. 클리어·죽음 ──
  md.push('## 1. 클리어 · 죽음 원인');
  md.push('');
  md.push('| 그룹 | 역할 | 클리어 | 95% 구간 | 죽음 원인 | 등대 꺼짐 | 죽은 분(0–1 … 9+) | 판 길이 중앙(최소–최대) | 맞은 하트/판 | 피격 원인(판 평균) |');
  md.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) {
    const c = st.c;
    const hits = Object.entries(c.hits).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${fmt(v / c.n, 1)}`).join(' · ');
    md.push(`| ${group} | ${ROLE_NAME[GROUPS[group].role]} | ${c.wins}/${c.n} (${pct(c.wins, c.n)}) | ${ci(c.wins, c.n)} | ${Object.entries(c.deaths).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'} | ${st.beaconOut}/${st.n} | ${c.deathMinute.map(v => v || '·').join(' ')} | ${span(c.time)}초 | ${fmt(mean(c.heartsLost), 1)} | ${hits || '-'} |`);
  }
  md.push('');

  // ── 2. 레벨 시각 ──
  md.push('## 2. 레벨 시각(중앙, 도달 판 수)');
  md.push('');
  md.push(`목표(좋은 봇 중앙): Lv2 0:15 · Lv5 1:30 · Lv10 3:30 · Lv15 5:30, ±30초. 빛 = 맡기기 n(n+1)/2 + 처치/4 + 빛 방울(${Object.entries(cfg.ECONOMY ? tables.moteValues : {}).map(([k, v]) => `${k} ${v}`).join('·')}) + 등대 흡입.`);
  md.push('');
  md.push('| 그룹 | Lv2 | Lv3 | Lv5 | Lv8 | Lv10 | Lv12 | Lv15 | 레벨 중앙 0:15 · 1:30 · 3:30 · 5:30 | 끝 레벨 중앙 | 끝 빛 중앙 | 빛 중앙 0:15 · 1:30 · 3:30 · 5:30 | 빛 방울 빛/판 | 등롱/판 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) {
    const lv = L => `${mmss(st.levels[L].at)} (${st.levels[L].reached})`;
    md.push(`| ${group} | ${lv(2)} | ${lv(3)} | ${lv(5)} | ${lv(8)} | ${lv(10)} | ${lv(12)} | ${lv(15)} | ${[15, 90, 210, 330].map(t => fmt(st.levelBy[t])).join(' · ')} | ${fmt(st.finalLevel)} | ${fmt(st.light)} | ${[15, 90, 210, 330].map(t => fmt(st.lightAt[t])).join(' · ')} | ${fmt(st.motes)} | ${fmt(st.lanterns, 1)} |`);
  }
  md.push('');

  // ── 3. 보스·중간 보스·우두머리·상자·금빛 ──
  md.push('## 3. 보스 · 중간 보스 · 우두머리 · 상자 · 금빛');
  md.push('');
  md.push('| 그룹 | 보스전 중앙(p10–p90, 격파 판) | 중간 보스전 중앙(p10–p90) · 격파/등장 | 우두머리 싸움 중앙(종류별) · 격파/판 | 상자/판(금빛) | 금빛 창/판 · 첫 금빛 창 중앙 · 60초 안 창/판 | 고리 금빛/판(60초 안) |');
  md.push('|---|---|---|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) {
    const f = list => (list.length ? `${fmt(median(list))} (${fmt(quantile(list, 0.1))}–${fmt(quantile(list, 0.9))}, ${list.length}판)` : '-');
    const elite = Object.entries(st.eliteFights).map(([k, v]) => `${k} ${fmt(median(v))}초(${v.length})`).join(' · ') || '-';
    md.push(`| ${group} | ${f(st.bossFights)} | ${f(st.midFights)} · ${st.midKilled}/${st.midRuns} | ${elite} · ${fmt(st.elitesKilled, 2)} | ${fmt(st.chests, 2)} (${fmt(st.goldChests, 2)}) | ${fmt(st.goldWindows, 2)} · ${mmss(st.firstGold)} · ${fmt(st.goldEarly, 2)} | ${fmt(st.loopGolds, 2)} (${fmt(st.loopGoldsEarly, 2)}) |`);
  }
  md.push('');

  // ── 4. 진화 ──
  md.push('## 4. 진화');
  md.push('');
  md.push('| 그룹 | 진화 1회 이상 판 | 진화/판 | 첫 진화 중앙 | 받은 곳(상자/금빛) | 진화별 횟수 |');
  md.push('|---|---|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) md.push(`| ${group} | ${st.evoRuns}/${st.n} (${pct(st.evoRuns, st.n)}) | ${fmt(st.evosPerRun, 2)} | ${mmss(st.firstEvo)} | ${Object.entries(st.evoVia).map(([k, v]) => `${k} ${v}`).join(' · ') || '-'} | ${Object.entries(st.evoIds).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '-'} |`);
  md.push('');

  // ── 5. 부엉이·등대 ──
  md.push('## 5. 도둑 부엉이 · 새벽 등대');
  md.push('');
  md.push('| 그룹 | 부엉이 채기/판 | 채 간 주민/판(stolen) | 되찾음(부엉이 격파로 떨굼)/판 | 부엉이 처치/판 | 등대 40% 경고 판 | 등대 최저 불빛 중앙 | 잃은 불빛/판 | 빛갉이 처치/판 |');
  md.push('|---|---|---|---|---|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) md.push(`| ${group} | ${fmt(st.owlGrabs, 2)} | ${fmt(st.stolen, 2)} | ${fmt(st.owlDrops, 2)} | ${fmt(st.owlKills, 2)} | ${st.beaconLow}/${st.n} | ${st.beaconMin == null ? '-' : pct(st.beaconMin * 100, 100)} | ${fmt(st.beaconLost, 1)} | ${fmt(st.gnawersKilled, 1)} |`);
  md.push('');

  // ── 6. 처치 몫 ──
  md.push('## 6. 처치 몫');
  md.push('');
  md.push('원인별(그룹 합, 보스 격파 때 흩어진 적 제외): shot 피오·주민 빛탄 · star 별가루 · firefly(+Burst) 반딧불 · orbit/halo 회전 등불 · meteor 별똥별 · burn/starWrap 빛실 · loop/ember/emberPool 불 장판 · zap/thunder 번개 · iceShard 눈보라 · turret/phoenix 포탑 · mine/fire 지뢰 · totem 토템 · scarecrow 허수아비 · hammer 망치 · villager 줄 주민 탄 · burst/echo 등대 폭발 · cannon 등대 포 · tail/comet 꼬리 등불 · bomb/firework 폭죽.');
  md.push('');
  md.push('| 그룹 | 처치/판 | 원인별 몫(큰 순, 상위 10) | 등대 포 몫 |');
  md.push('|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) {
    const x = st.x;
    md.push(`| ${group} | ${fmt(x.killsPerRun)} | ${Object.entries(x.causes).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${pct(v, x.totalKills)}`).join(' · ')} | ${pct(x.causes.cannon || 0, x.totalKills)} |`);
  }
  md.push('');
  md.push(`무기별 "가진 동안 몫" = 그 무기 단계가 1 이상이던 동안 쓰러진 적 중 그 무기 원인(config WEAPON_KILL_CAUSES)의 비율(판 합). 처음부터 가진 무기는 판 전체. 판정: 가진 판이 있으면 몫 > 0(QA 문턱 ${fmt(NEW_WEAPON_SHARE * 100)}%는 참고).`);
  md.push('');
  md.push('| 그룹 | 무기 | 가진 판 | 끝 단계 1/2/3 | 첫 획득 중앙 | 3단계(판 · 중앙) | 가진 동안 몫 | 무기 처치/판 · /분 | 판정 |');
  md.push('|---|---|---|---|---|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) {
    for (const [id, w] of Object.entries(st.x.weapons)) {
      const v = !w.owned ? '-' : !(w.weaponKills > 0) ? 'FAIL(0)' : w.share >= NEW_WEAPON_SHARE ? 'PASS' : 'PASS(5% 미만)';
      md.push(`| ${group} | ${id}${w.start ? '(시작)' : ''} | ${w.owned}/${st.n} | ${w.levels.join('/')} | ${w.start ? '0:00' : mmss(w.firstAt)} | ${w.l3Runs} · ${mmss(w.l3At)} | ${w.share == null ? '-' : pct(w.share * 100, 100)} | ${fmt(w.killsPerRun)} · ${fmt(w.killsPerMin, 1)} | ${v} |`);
    }
  }
  md.push('');

  // ── 7. 고장 감시 ──
  md.push('## 7. 고장 감시 · 부하');
  md.push('');
  md.push(`| 그룹 | 시간 초과(${GUARD_SECONDS}초) | NaN | 불변식 위반 | 적 수 최대 | 적 탄 최대(상한 ${cfg.SPINES.cap}) | 빛 방울 최대(상한 ${cfg.ECONOMY.motes.cap}) | 틱 p50/p95(ms) | 예 |`);
  md.push('|---|---|---|---|---|---|---|---|---|');
  for (const [group, st] of Object.entries(S)) {
    const c = st.c;
    md.push(`| ${group} | ${c.timeouts} | ${c.nan} | ${c.violations} | ${c.peak} | ${st.peakShots} | ${st.peakMotes} | ${fmt(c.dtP50, 3)}/${fmt(c.dtP95, 3)} | ${c.violationList.join('; ') || '-'} |`);
  }
  md.push('');
  md.push('시간(ms/틱)은 병렬 워커 안에서 잰 값이라 그룹 간 비교만 본다. 성능 판정(중간 폰 p95 20ms)은 브라우저 계측(scripts/perf.mjs) 몫이다.');
  md.push('');
  if (preserved) {
    md.push(preserved.trim());
    md.push('');
  }
  return { md, json: { stats: Object.fromEntries(Object.entries(S).map(([g, st]) => [g, { ...st, c: { ...st.c, time: undefined, fights: undefined }, x: { ...st.x, minuteKills: undefined } }])) } };
}

// 사람이 쓴 절(이 머리말부터 끝까지)은 보고서를 다시 그려도 보존한다
const V019_KEEP = '\n## QA 판단';
function preservedTail(out) {
  try {
    const prev = readFileSync(out, 'utf8');
    const at = prev.indexOf(V019_KEEP);
    return at >= 0 ? prev.slice(at + 1) : null;
  } catch { return null; }
}

async function main() {
  const fromJson = arg('from-json', null);
  if (fromJson) return rerender(resolve(ROOT, fromJson));
  const seeds = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 30;
  const write = !process.argv.includes('--no-write');
  const suite = arg('suite', 'v019');
  const workers = Math.max(1, Number(arg('workers', Math.min(5, Math.max(1, cpus().length - 1)))));
  const src = resolve(ROOT, arg('src', 'src'));
  const v019 = suite === 'v019';
  const v018 = suite !== 'v015' && !v019;
  const out = resolve(ROOT, arg('out', v019 ? 'docs/qa/afterlight-v019-balance.md' : v018 ? 'docs/qa/afterlight-v018-roster-balance.md' : 'docs/qa/afterlight-v015-exp-balance.md'));
  const jsonOut = resolve(ROOT, arg('json', v019 ? 'artifacts/v019/balance.json' : v018 ? 'artifacts/v018/roster-balance.json' : 'artifacts/v015/exp-balance.json'));
  const notesArg = arg('notes', v019 ? 'none' : v018 ? 'docs/qa/afterlight-v018-roster-notes.md' : 'docs/qa/afterlight-v015-exp-notes.md');
  const notes = notesArg === 'none' ? null : resolve(ROOT, notesArg);
  const label = arg('label', '');
  const onlyGroups = arg('groups', null)?.split(',');
  const first = Math.max(1, Number(arg('first', 1))); // 시드 묶음 시작(i×101의 i). 기본 1 → 시드 101…N×101. 다른 묶음으로 다시 재려면 --first=31
  const core = await loadCore(src);
  const hash = file => (existsSync(resolve(src, file)) ? createHash('sha256').update(readFileSync(resolve(src, file))).digest('hex').slice(0, 10) : '-');
  const jobs = [];
  for (const group of Object.keys(GROUPS)) {
    // --groups를 주면 묶음(suite)과 상관없이 그 그룹들만 돈다(보고서 형식은 --suite로 고른다)
    if (onlyGroups ? !onlyGroups.includes(group) : GROUPS[group].suite !== suite) continue;
    for (let i = first; i < first + seeds; i++) jobs.push({ group, seed: i * 101, index: i });
  }
  const started = Date.now();
  process.stderr.write(`${v019 ? '1탄 밸런스 v0.19' : v018 ? '캐릭터 밸런스 v0.18' : '실험 밸런스 v0.15'}: ${jobs.length}판, 워커 ${workers}, src ${src}\n`);
  const results = await runAll(jobs, workers, src);
  const seconds = (Date.now() - started) / 1000;
  const cfg = core.config;
  const tables = { ...weaponTables(core), lightLevels: [...core.items.LIGHT_LEVELS], moteValues: { ...core.items.MOTE_VALUES } };
  const ctx = { seeds, jobs, seconds, workers, src, hash, results, cfg, notes, label, tables, preserved: v019 ? preservedTail(out) : null };
  const { md, json } = v019 ? reportV019(ctx) : v018 ? reportV018(ctx) : reportV015(ctx);
  const outText = `${md.join('\n')}\n`;
  if (write) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, outText);
    console.log(`wrote ${out}`);
    mkdirSync(dirname(jsonOut), { recursive: true });
    const slim = results.map(r => ({ group: r.group, strategy: r.strategy, seed: r.seed, s: { ...r.s, cards: v018 || v019 ? r.s.cards : undefined }, m: { ...r.m, dtHigh: undefined } }));
    const hashes = v019
      ? { config: hash('core/config.js'), items: hash('core/items.js'), bot: hash('core/bot.js'), director: hash('core/director.js'), enemies: hash('core/enemies.js') }
      : v018
        ? { config: hash('core/config.js'), bot: hash('core/bot.js'), weapons: hash('core/weapons.js'), builder: hash('core/builder.js'), thread: hash('core/thread.js') }
        : { config: hash('core/config.js'), bot: hash('core/bot.js'), thread: hash('core/thread.js'), heat: hash('core/heat.js') };
    const config = v019
      ? { BOSS: cfg.BOSS, TIMELINE: cfg.TIMELINE, ENEMIES: cfg.ENEMIES, ELITE: cfg.ELITE, MIDBOSS: cfg.MIDBOSS, NIGHT_BEATS: cfg.NIGHT_BEATS, ECONOMY: cfg.ECONOMY, SPINES: cfg.SPINES, tables }
      : v018 ? { BUILDER: cfg.BUILDER, PIO_WEAPONS: cfg.PIO_WEAPONS, DAOL_WEAPONS: cfg.DAOL_WEAPONS, WEAVER: cfg.WEAVER } : undefined;
    writeFileSync(jsonOut, JSON.stringify({ suite, seeds, workers, seconds, src: relative(ROOT, src), label, hashes, config, ...json, results: slim }));
    console.log(`wrote ${jsonOut}`);
  }
  if (!v019) console.log(outText);
  else console.log(md.slice(0, md.findIndex(line => line.startsWith('## 1.'))).join('\n'));
}

// 저장된 json(이 스크립트가 쓴 것)으로 보고서만 다시 그린다: 손으로 쓴 판단(--notes)을 고친 뒤 30판을 다시 돌리지 않으려고.
// 사용법: node scripts/exp-balance.mjs --from-json=artifacts/v018/roster-balance.json [--out=...md] [--notes=...md] [--label=...]
async function rerender(jsonPath) {
  const data = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const suite = data.suite || 'v015';
  const v019 = suite === 'v019';
  const v018 = suite === 'v018';
  const src = resolve(ROOT, data.src || 'src');
  let core = null;
  try { core = await loadCore(src); } catch { core = await loadCore(); } // 복사본 src가 지워졌으면 지금 src의 config로 대신한다
  const out = resolve(ROOT, arg('out', v019 ? 'docs/qa/afterlight-v019-balance.md' : v018 ? 'docs/qa/afterlight-v018-roster-balance.md' : 'docs/qa/afterlight-v015-exp-balance.md'));
  const notesArg = arg('notes', v019 ? 'none' : v018 ? 'docs/qa/afterlight-v018-roster-notes.md' : 'docs/qa/afterlight-v015-exp-notes.md');
  const notes = notesArg === 'none' ? null : resolve(ROOT, notesArg);
  const keyOf = file => file.replace(/^core\//, '').replace(/\.js$/, '');
  const hash = file => data.hashes?.[keyOf(file)] || '-';
  const results = data.results;
  const jobs = results.map(r => ({ group: r.group, seed: r.seed }));
  const tables = data.config?.tables || { ...weaponTables(core), lightLevels: [...core.items.LIGHT_LEVELS], moteValues: { ...core.items.MOTE_VALUES } };
  const cfg = v019 ? { ...core.config, ...(data.config || {}) } : data.config || core.config;
  const ctx = { seeds: data.seeds, jobs, seconds: data.seconds, workers: data.workers, src, hash, results, cfg, notes, label: arg('label', data.label || ''), tables: { ...weaponTables(core), ...tables }, preserved: v019 ? preservedTail(out) : null };
  const { md } = v019 ? reportV019(ctx) : v018 ? reportV018(ctx) : reportV015(ctx);
  const outText = `${md.join('\n')}\n`;
  if (!process.argv.includes('--no-write')) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, outText);
    console.log(`wrote ${out} (from ${relative(ROOT, jsonPath)})`);
  }
  console.log(outText);
}

// ── 워커: 받은 작업을 돌려 결과를 하나씩 보낸다 ──
if (!isMainThread) {
  const core = await loadCore(workerData.src);
  for (const job of workerData.jobs) parentPort.postMessage(playRun(core, job.group, job.seed, job.index));
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
