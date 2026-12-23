// (v0.27부터 난이도는 scripts/step-balance.mjs로 잰다: 불씨 능력 · 진화 갈래 · 단계가 든 판. 이 파일은 그것들이 없는 옛 판을 돌린다)
// 밸런스 보고. 기본 --suite=v021(10분 과수원 3막, Core-R): 좋은 봇 3종(피오 균형 · 다올 고리 · 도담 설치) × 시드 N판(+ 첫 판 정보)을 돌려
//   새벽 비율 · 쓰러진 시각 · 도달한 막 · 레벨/빛 곡선 · 구조 · 중간 보스·보스 싸움 길이 · 피격 원인 · 랭크 분포 · 시뮬 시간을 표로 찍는다.
//   대리 목표(성장 체계 없는 작업 공간: 모든 무기 열림, 훈련 없음): 새벽 35~55% · 실패 판 쓰러지는 시각 중앙 6:30~8:30 · 3막 도달 60% 이상.
//   진짜 성장 단계 목표(설계 §3.6)는 병합 뒤 QA가 scripts/meta-sim.mjs로 맞춘다.
//   v0.22: 판 요약 새 필드(infusion·shells·captives·acts·trial·forgeStars·version)를 남기고, 끝에 시그니처 표 셋(§13, scripts/qa-signature.mjs)을 붙인다.
//   사용법: node scripts/balance.mjs [seeds=20] [--suite=v021] [--groups=pio,daol,dodam,first] [--workers=3] [--deep] [--src=src]
//           [--json=artifacts/v021/run-balance.json] [--out=…md(표를 파일로도 저장)] [--first=1(시드 묶음 시작 i, seed = i×101)]
// --suite=v013(옛 기본): 밤 차원 × 봇 전략 × 시드 N판을 돌려 B2~B11 판정표를 만들고 docs/qa/afterlight-v013-balance.md로 저장한다.
// - 밤 5종: orchard-first(첫 판·안내), orchard-market(장날), orchard-grandkids(손주들), ferry-fog(나루 첫 방문·풀린 배다리), ferry-kids(나루 다시 옴·손주들)
// - 전략: 과수원은 timid·balanced·greedy·charged·lure, 나루는 여기에 pontoonOnly·stoneOnly·mixed와 QA 래퍼 heronWise(물을 아는 보스전)를 더한다.
// - 지형 계측(나루): 사람·적 물속 프레임, 돌다리 없이 기슭을 바꾼 적, 적의 배다리 위, 강둑 6초 끼임(땅 적), 다리 위 10초 정체, 봇 제자리 10초.
// - B9: 예고 없는 공격 피해(몸통 접촉 제외). B10(성능)은 scripts/perf.mjs가 맡는다. B1(과수원 v0.12 회귀, test/core/ferry-b1.test.js)은
//   v0.19에서 은퇴했다: 1탄 과수원 진행표·적·경제가 바뀌어 v0.12와 같은 판이 나올 수 없다(docs/qa/afterlight-v019-balance.md).
// - v0.19 1탄(캐릭터 3명·좋은/대충 봇) 균형은 scripts/exp-balance.mjs(--suite=v019)가 맡는다. 이 스크립트는 나루(2탄, 잠금) 점검용이다.
// 봇 결과는 완주 가능성과 수치 분포의 증거일 뿐 재미나 사람 실력의 증거가 아니다.
// 사용법: node scripts/balance.mjs [seeds=30] --suite=v013 [--workers=4] [--no-write] [--out=docs/qa/afterlight-v013-balance.md]
//         [--json=artifacts/v013/balance.json] [--src=src] [--nights=ferry-fog,ferry-kids] [--strategies=balanced,lure]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { cpus } from 'node:os';
// v0.22 시그니처 지표(머금기·껍데기·우리·막 보스·시험 칸·★): meta-sim.mjs와 같은 추적기·표
import { createSignatureTracker, signatureTables } from './qa-signature.mjs';

const GUARD_SECONDS = 700;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const NIGHT_KEYS = ['orchard-first', 'orchard-market', 'orchard-grandkids', 'ferry-fog', 'ferry-kids'];
const ORCHARD_STRATEGIES = ['timid', 'balanced', 'greedy', 'charged', 'lure'];
const FERRY_STRATEGIES = [...ORCHARD_STRATEGIES, 'pontoonOnly', 'stoneOnly', 'mixed', 'heronWise'];
const CONTACT = new Set(['moth', 'biter', 'lump']);

export function nightOptions(key, index) {
  switch (key) {
    case 'orchard-first': return { night: 'orchard', firstNight: true };
    case 'orchard-market': return { night: 'orchard', firstNight: false, event: 'market', slot80: 'dodam' };
    // planNight는 손주들 판 수로 랑·도담을 번갈아 둔다. 여기서는 시드 홀짝으로 같은 분포를 만든다.
    case 'orchard-grandkids': return { night: 'orchard', firstNight: false, event: 'grandkids', slot80: index % 2 ? 'dodam' : 'rang' };
    case 'ferry-fog': return { night: 'ferry', firstNight: false, event: 'fogBridge', slot80: 'neoul', firstVisit: true };
    case 'ferry-kids': return { night: 'ferry', firstNight: false, event: 'grandkids', slot80: 'neoul', firstVisit: false };
    default: throw new Error(`밤 ${key} 없음`);
  }
}

export async function loadCore(src = resolve(ROOT, 'src')) {
  const url = p => pathToFileURL(resolve(src, p)).href;
  const [sim, bot, terrain, config, save, run] = await Promise.all(['core/sim.js', 'core/bot.js', 'core/terrain.js', 'core/config.js', 'save.js', 'core/run.js'].map(p => import(url(p))));
  return { sim, bot, terrain, config, save, run };
}

// 물을 아는 보스전 봇(B7): 균형 봇 그대로 다니다가, 해오라기전에서 맡기러 가지 않을 때는 남쪽 물가(강을 등짐)에 서서
// 해오라기가 피오 남쪽에서 내리꽂으면 끝점이 강에 떨어지게 한다. 예고 띠에서는 옆으로 비켜선다(끝점은 그대로라 젖는다).
export function createHeronWise(core) {
  const base = core.bot.createBot(core.bot.STRATEGIES.balanced);
  const { HERON } = core.config;
  return {
    strategy: { ...core.bot.STRATEGIES.balanced, name: 'heronWise' },
    pickCard: state => base.pickCard(state),
    input(state) {
      const dir = base.input(state); // 기억(유인·맴돌기 각) 갱신은 그대로
      const boss = state.boss;
      const T = state.terrain;
      if (!T || !boss || boss.type !== 'heron' || boss.state === 'enter' || boss.state === 'dead' || state.phase !== 'playing') return dir;
      if (state.line.some(v => v.named === 'nuri')) return dir;
      if (state.line.length >= 3 && state.lighthouse.charge >= 1) return dir; // 맡기러 감(폭발 경직·피해)
      const { player } = state;
      let gx = Math.max(70, Math.min(930, player.x));
      for (const c of T.crossings) if (gx > c.x - 45 && gx < c.x + c.w + 45) gx = gx < c.cx ? c.x - 45 : c.x + c.w + 45;
      let goal = { x: gx, y: T.bottom + 22 };
      if (core.terrain.sideOf(state, player.y) !== 'south') goal = core.terrain.routeTarget(state, player, goal.x, goal.y, 'person', null);
      let dx = goal.x - player.x;
      let dy = goal.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 10) { dx = 0; dy = 0; } else { dx /= d; dy /= d; }
      let ax = 0;
      let ay = 0;
      for (const enemy of state.enemies) {
        const ex = player.x - enemy.x;
        const ey = player.y - enemy.y;
        const e2 = ex * ex + ey * ey;
        if (e2 > 110 * 110) continue;
        const ed = Math.sqrt(e2) || 1;
        const w = enemy.kind === 'lump' ? 2.2 : 1;
        ax += (ex / ed) * ((110 - ed) / 110) * w;
        ay += (ey / ed) * ((110 - ed) / 110) * w;
      }
      for (const hazard of state.hazards) {
        if (hazard.resolved) continue;
        const hx = player.x - hazard.x;
        const hy = player.y - hazard.y;
        const hd = Math.hypot(hx, hy) || 1;
        if (hd < hazard.r + 40) { ax += (hx / hd) * 3; ay += (hy / hd) * 3; }
      }
      if (boss.state === 'telegraph') {
        const px = player.x - boss.x1;
        const py = player.y - boss.y1;
        const along = px * boss.dirX + py * boss.dirY;
        const off = Math.abs(px * boss.dirY - py * boss.dirX);
        const side = px * boss.dirY - py * boss.dirX > 0 ? 1 : -1;
        if (along > 0 && off < HERON.width) { ax += boss.dirY * side * 4; ay += -boss.dirX * side * 4; }
      }
      const vx = dx + ax * 0.9;
      const vy = dy + ay * 0.9;
      const v = Math.hypot(vx, vy);
      return v < 1e-6 ? { x: 0, y: 0 } : { x: vx / v, y: vy / v };
    },
  };
}

// 한 판. 판 요약(runSummary 일부)과 v0.13 계측을 돌려준다(워커 간 전달 가능한 평범한 객체).
export function playRun(core, strategy, nightKey, seed, index = 0) {
  const { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, STEP } = core.sim;
  const { blocked, sideOf } = core.terrain;
  const state = startNight({ seed, ...nightOptions(nightKey, index) });
  const bot = strategy === 'heronWise' ? createHeronWise(core) : core.bot.createBot(core.bot.STRATEGIES[strategy]);
  const T = state.terrain;
  const m = {
    soaks: 0, plunges: 0, wetPlunges: 0, plungeHits: 0, mistHits: 0, unannounced: 0, unannouncedList: [], stalls: 0,
    personWater: 0, personWaterFirst: null, enemyWater: 0, enemyWaterKinds: {}, illegal: 0, illegalList: [], enemyPontoon: 0,
    bankStuck: 0, bridgeStall: 0, bridgeStallList: [], botStuck: 0, botStuckList: [], crossStone: 0, crossPontoon: 0,
    nan: null, peak: 0, goldWindows: 0, firstGoldAt: null, bossHits: {}, closedAt: null, openedAt: null,
  };
  const enemyTrack = new Map();
  const stuckTrack = new Map();
  const bridgeTrack = new Map();
  let lastHeronTele = null;
  let playerRiver = null;
  // 봇 제자리 창: 10초 동안 지나간 자리의 상자(가로·세로)가 40px 안이면 제자리
  const box = () => ({ t: state.t, minX: state.player.x, maxX: state.player.x, minY: state.player.y, maxY: state.player.y, input: 0 });
  let moveBox = box();
  const onCrossing = (x, y) => (T ? T.crossings.find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) : null);
  let steps = 0;
  while (state.phase !== 'ended' && steps++ < 60 * GUARD_SECONDS) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state); // v0.19 등불 상자: 봇은 바로 받는다
    const input = bot.input(state);
    // 덮치기 피격의 예고 확인용: 틱 전에 예고·돌진 중인 꼬리물이가 있었나(같은 틱에 쓰러져 사라질 수 있다)
    const biterArmed = state.enemies.some(en => en.kind === 'biter' && (en.state === 'dash' || en.state === 'telegraph'));
    stepNight(state, STEP, input);
    for (const e of drainEvents(state)) {
      switch (e.type) {
        case 'heronTelegraph': m.plunges++; if (e.wet) m.wetPlunges++; lastHeronTele = e; break;
        case 'heronSoaked': m.soaks++; break;
        case 'enemyStalled': m.stalls++; break;
        case 'crossingClosed': m.closedAt = e.t; break;
        case 'crossingOpened': m.openedAt = e.t; break;
        case 'goldReturn': if (m.firstGoldAt === null) m.firstGoldAt = e.t; break;
        case 'cardsOffered': if (e.gold) m.goldWindows++; break;
        case 'bossHit': m.bossHits[e.cause + (e.stunned ? '*' : '')] = (m.bossHits[e.cause + (e.stunned ? '*' : '')] || 0) + e.amount; break;
        case 'playerHit': {
          if (CONTACT.has(e.cause)) break;
          let announced = true;
          if (e.cause === 'plunge') {
            m.plungeHits++;
            announced = Boolean(lastHeronTele) && e.t - lastHeronTele.t >= lastHeronTele.dur - 1e-6 && lastHeronTele.dur >= 0.89;
          } else if (['mist', 'slam', 'ash'].includes(e.cause)) {
            if (e.cause === 'mist') m.mistHits++;
            announced = state.hazards.some(h => h.kind === e.cause && h.resolved && h.dur >= 0.89);
          } else if (e.cause === 'biterDash') {
            announced = biterArmed; // 상태 기계상 돌진 앞에는 언제나 0.9초 예고가 있다

          } else if (e.cause === 'charge') {
            announced = Boolean(state.boss && state.boss.telegraphMax >= 0.89);
          }
          if (!announced) { m.unannounced++; if (m.unannouncedList.length < 3) m.unannouncedList.push({ t: Math.round(e.t * 10) / 10, cause: e.cause }); }
          break;
        }
        default: break;
      }
    }
    m.peak = Math.max(m.peak, state.enemies.length);
    if (T) {
      // 사람: 피오·줄·길 잃은 주민(모든 상태)
      for (const p of [state.player, ...state.line, ...state.lost]) {
        if (blocked(state, p.x, p.y, 'person')) { m.personWater++; if (!m.personWaterFirst) m.personWaterFirst = { t: Math.round(state.t * 10) / 10, who: p.named || p.status || 'player', x: Math.round(p.x), y: Math.round(p.y) }; }
      }
      // 피오가 어느 다리로 건넜나(강 띠에 들어간 순간의 다리)
      const pc = state.player.y > T.top && state.player.y < T.bottom ? onCrossing(state.player.x, state.player.y) : null;
      if (pc && playerRiver !== pc.id) { if (pc.id === 'stone') m.crossStone++; else m.crossPontoon++; }
      playerRiver = pc ? pc.id : null;
      for (const e of state.enemies) {
        if (e.dead) continue;
        if (blocked(state, e.x, e.y, 'ground')) { m.enemyWater++; const k = `${e.kind}/${e.stun > 0 ? 'stun' : e.state}`; m.enemyWaterKinds[k] = (m.enemyWaterKinds[k] || 0) + 1; }
        const side = sideOf(state, e.y);
        let tr = enemyTrack.get(e.id);
        if (!tr) { tr = { side: side === 'river' ? null : side, via: false }; enemyTrack.set(e.id, tr); }
        if (side === 'river') {
          const c = onCrossing(e.x, e.y);
          if (c) { tr.via = true; if (c.id === 'pontoon') m.enemyPontoon++; }
        } else {
          if (tr.side && tr.side !== side && !tr.via) { m.illegal++; if (m.illegalList.length < 3) m.illegalList.push({ t: Math.round(state.t * 10) / 10, kind: e.kind, x: Math.round(e.x), y: Math.round(e.y) }); }
          tr.side = side;
          tr.via = false;
        }
        // 강둑 끼임: 땅 적이 강둑 50 안(다리 밖)에서 6초 넘게 12px 안에 머묾(기절·예고·서성임 제외)
        if (e.kind !== 'moth') {
          const nearBank = (e.y > T.top - 50 && e.y < T.top) || (e.y > T.bottom && e.y < T.bottom + 50);
          if (nearBank && !onCrossing(e.x, e.y) && !(e.stun > 0) && e.state !== 'telegraph' && !(e.stallT > 0)) {
            const s = stuckTrack.get(e.id);
            if (!s || Math.hypot(e.x - s.x, e.y - s.y) > 12) stuckTrack.set(e.id, { x: e.x, y: e.y, since: state.t, counted: false });
            else if (!s.counted && state.t - s.since > 6) { s.counted = true; m.bankStuck++; }
          } else stuckTrack.delete(e.id);
        }
      }
      // 다리 위 10초 정체: 피오와 땅 적이 강 띠 안 다리 위에 10초 넘게 계속 있음
      for (const who of [state.player, ...state.enemies.filter(e => e.kind !== 'moth' && !e.dead)]) {
        const key = who === state.player ? 'player' : who.id;
        const on = who.y > T.top && who.y < T.bottom && onCrossing(who.x, who.y);
        const b = bridgeTrack.get(key);
        if (!on) { bridgeTrack.delete(key); continue; }
        if (!b) bridgeTrack.set(key, { since: state.t, counted: false });
        else if (!b.counted && state.t - b.since > 10) { b.counted = true; m.bridgeStall++; if (m.bridgeStallList.length < 3) m.bridgeStallList.push({ t: Math.round(state.t), who: key === 'player' ? 'player' : who.kind }); }
      }
    }
    // 봇 제자리: 10초 동안 움직이려 했는데(입력 크기 평균 0.6 이상) 지나간 자리 상자가 40px 안(카드·새벽 제외)
    if (state.phase === 'playing') {
      const p = state.player;
      moveBox.minX = Math.min(moveBox.minX, p.x); moveBox.maxX = Math.max(moveBox.maxX, p.x);
      moveBox.minY = Math.min(moveBox.minY, p.y); moveBox.maxY = Math.max(moveBox.maxY, p.y);
      moveBox.input += Math.hypot(input.x, input.y);
      if (state.t - moveBox.t >= 10) {
        if (moveBox.maxX - moveBox.minX < 40 && moveBox.maxY - moveBox.minY < 40 && moveBox.input > 0.6 * 600) { m.botStuck++; if (m.botStuckList.length < 3) m.botStuckList.push({ t: Math.round(state.t), x: Math.round(p.x), y: Math.round(p.y) }); }
        moveBox = box();
      }
    } else moveBox = box();
    if (!m.nan && steps % 30 === 0) {
      const bad = [state.player, ...state.line, ...state.lost, ...state.enemies, ...(state.boss ? [state.boss] : [])].find(item => !Number.isFinite(item.x) || !Number.isFinite(item.y));
      if (bad) m.nan = { t: state.t, kind: bad.kind || bad.named || 'villager' };
    }
  }
  const s = runSummary(state);
  m.timeout = state.phase !== 'ended';
  m.bossDur = s.bossDefeatedAt != null && s.bossAt != null ? s.bossDefeatedAt - s.bossAt : null;
  m.bossType = state.boss ? state.boss.type : null;
  m.bossEndHp = state.boss ? Math.round(state.boss.hp) : null;
  const charged = s.bankLog.filter(b => b.burst);
  m.meanK = charged.length ? charged.reduce((a, b) => a + b.k, 0) / charged.length : null;
  const pre = charged.filter(b => b.t < 215);
  m.meanKPre = pre.length ? pre.reduce((a, b) => a + b.k, 0) / pre.length : null;
  m.dropsPre = s.dropLog.filter(d => d.t < 215).reduce((a, d) => a + d.count, 0);
  m.goldsPre = s.goldLog.filter(g => g.t < 215).length;
  m.alivePre = s.result === 'dawn' || (s.time >= 215);
  m.gk = core.run.goldThresholds(state).k;
  // 워커로 보낼 요약(크기 줄이기)
  const keep = ['result', 'time', 'level', 'light', 'kills', 'banks', 'banked', 'maxLine', 'drops', 'recovered', 'heartsLost', 'stunned', 'deathCause', 'bossAt', 'bossDefeatedAt', 'golds', 'dazzling', 'maxK', 'goldLog', 'bankLog', 'dropLog', 'evolved', 'goldGifts', 'event', 'night', 'firstNight', 'named', 'cards', 'wicks', 'tipsNew', 'slot80', 'maxBurstKills', 'nearMiss', 'goldWindows', 'gifts'];
  return { strategy, night: nightKey, seed, index, s: Object.fromEntries(keep.map(k => [k, s[k]])), m };
}

function arg(name, fallback) {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

async function runAll(jobs, workers, src, suite = 'v013') {
  const results = [];
  const started = Date.now();
  const every = suite === 'v021' ? 10 : 50;
  const report = () => {
    if (results.length % every === 0 || results.length === jobs.length) process.stderr.write(`  ${results.length}/${jobs.length}판 · ${((Date.now() - started) / 1000).toFixed(0)}초\n`);
  };
  const play = (core, job) => (suite === 'v021' ? playRun21(core, job) : playRun(core, job.strategy, job.night, job.seed, job.index));
  if (workers <= 1) {
    const core = await loadCore(src);
    for (const job of jobs) { results.push(play(core, job)); report(); }
    return results;
  }
  const chunks = Array.from({ length: workers }, () => []);
  jobs.forEach((job, i) => chunks[i % workers].push(job));
  await Promise.all(chunks.map(chunk => new Promise((done, fail) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { jobs: chunk, src, suite } });
    worker.on('message', result => { results.push(result); report(); });
    worker.on('error', fail);
    worker.on('exit', code => (code === 0 ? done() : fail(new Error(`worker exit ${code}`))));
  })));
  return results;
}

// ── 통계 도구 ──
const sortNum = a => [...a].sort((x, y) => x - y);
const median = a => (a.length ? sortNum(a)[Math.floor(a.length / 2)] : null);
const mean = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
const fmt = (v, d = 0) => (v == null || Number.isNaN(v) ? '-' : Number(v).toFixed(d));
const pct = (num, den) => (den ? `${fmt((100 * num) / den)}%` : '-');
const mmss = v => (v == null ? '-' : `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`);
const span = a => (a.length ? `${fmt(median(a))} (${fmt(Math.min(...a))}–${fmt(Math.max(...a))})` : '-');
const pass = ok => (ok === null ? '미검증' : ok ? 'PASS' : 'FAIL');

function stats(list) {
  const pick = f => list.map(f).filter(v => v != null);
  const wins = list.filter(r => r.s.result === 'dawn');
  const deaths = {};
  for (const r of list) if (r.s.result !== 'dawn') { const k = r.m.timeout ? 'timeout' : r.s.deathCause || 'unknown'; deaths[k] = (deaths[k] || 0) + 1; }
  const events = list.filter(r => r.s.event);
  const boss = list.filter(r => r.s.bossAt != null);
  return {
    n: list.length,
    wins: wins.length,
    time: pick(r => r.s.time),
    winTime: wins.map(r => r.s.time),
    golds: pick(r => r.s.golds),
    goldsPre: pick(r => r.m.goldsPre),
    dazzling: pick(r => r.s.dazzling),
    maxK: pick(r => r.s.maxK),
    meanK: pick(r => r.m.meanK),
    meanKPre: pick(r => r.m.meanKPre),
    drops: pick(r => r.s.drops),
    dropsPre: pick(r => r.m.dropsPre),
    dropEvents: pick(r => r.s.dropLog.length),
    light: pick(r => r.s.light),
    banks: pick(r => r.s.banks),
    maxLine: pick(r => r.s.maxLine),
    bossDur: pick(r => r.m.bossDur),
    bossReached: boss.length,
    soaks: boss.map(r => r.m.soaks),
    plunges: boss.map(r => r.m.plunges),
    wetPlunges: boss.map(r => r.m.wetPlunges),
    plungeHits: pick(r => r.m.plungeHits),
    eventRuns: events.length,
    eventSuccess: events.filter(r => r.s.event.success).length,
    deaths,
    timeouts: list.filter(r => r.m.timeout).length,
    nan: list.filter(r => r.m.nan).length,
    unannounced: list.reduce((a, r) => a + r.m.unannounced, 0),
    personWater: list.reduce((a, r) => a + r.m.personWater, 0),
    enemyWater: list.reduce((a, r) => a + r.m.enemyWater, 0),
    enemyWaterRuns: list.filter(r => r.m.enemyWater > 0).length,
    illegal: list.reduce((a, r) => a + r.m.illegal, 0),
    illegalRuns: list.filter(r => r.m.illegal > 0).length,
    enemyPontoon: list.reduce((a, r) => a + r.m.enemyPontoon, 0),
    bankStuck: pick(r => r.m.bankStuck),
    bridgeStall: list.reduce((a, r) => a + r.m.bridgeStall, 0),
    botStuck: list.reduce((a, r) => a + r.m.botStuck, 0),
    botStuckRuns: list.filter(r => r.m.botStuck > 0).length,
    stalls: pick(r => r.m.stalls),
    crossStone: pick(r => r.m.crossStone),
    crossPontoon: pick(r => r.m.crossPontoon),
    peak: Math.max(0, ...list.map(r => r.m.peak)),
  };
}

async function main() {
  const seeds = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 30;
  const write = !process.argv.includes('--no-write');
  const workers = Math.max(1, Number(arg('workers', Math.min(4, Math.max(1, cpus().length - 2)))));
  const src = resolve(ROOT, arg('src', 'src'));
  const out = resolve(ROOT, arg('out', 'docs/qa/afterlight-v013-balance.md'));
  const onlyNights = arg('nights', null)?.split(',');
  const onlyStrategies = arg('strategies', null)?.split(',');
  const core = await loadCore(src);
  const configHash = createHash('sha256').update(readFileSync(resolve(src, 'core/config.js'))).digest('hex').slice(0, 10);
  const botHash = createHash('sha256').update(readFileSync(resolve(src, 'core/bot.js'))).digest('hex').slice(0, 10);
  const jobs = [];
  for (const night of NIGHT_KEYS) {
    if (onlyNights && !onlyNights.includes(night)) continue;
    const list = night.startsWith('ferry') ? FERRY_STRATEGIES : ORCHARD_STRATEGIES;
    for (const strategy of list) {
      if (onlyStrategies && !onlyStrategies.includes(strategy)) continue;
      for (let i = 1; i <= seeds; i++) jobs.push({ strategy, night, seed: i * 101, index: i });
    }
  }
  const started = Date.now();
  process.stderr.write(`밸런스 v0.13: ${jobs.length}판, 워커 ${workers}, src ${src} (config ${configHash}, bot ${botHash})\n`);
  const results = await runAll(jobs, workers, src, 'v013');
  const seconds = (Date.now() - started) / 1000;
  const runsOf = (strategy, nights) => results.filter(r => (!strategy || r.strategy === strategy) && nights.includes(r.night));
  const has = (strategy, night) => results.some(r => r.strategy === strategy && r.night === night);
  const S = (strategy, nights) => stats(runsOf(strategy, nights));
  const FERRY = ['ferry-fog', 'ferry-kids'];
  const ORCH_LATER = ['orchard-market', 'orchard-grandkids'];
  const ferryAll = stats(results.filter(r => FERRY.includes(r.night)));

  // ── B11: 신규 플레이어 경로(전략별 시드 30개 시작점, planRun → 그 밤의 결과 → applyRun, 나루가 열릴 때까지) ──
  const { applyRun, defaultProfile, planRun, isUnlocked } = core.save;
  const keyOf = plan => (plan.firstNight ? 'orchard-first' : plan.night === 'ferry' ? (plan.event === 'fogBridge' ? 'ferry-fog' : 'ferry-kids') : `orchard-${plan.event}`);
  const unlockRuns = {};
  const journeyNote = {};
  for (const strategy of ORCHARD_STRATEGIES) {
    if (!has(strategy, 'orchard-first')) continue;
    unlockRuns[strategy] = [];
    for (let start = 1; start <= seeds; start++) {
      let profile = defaultProfile();
      let runs = 0;
      const path = [];
      for (let step = 0; step < 8 && !isUnlocked(profile, 'ferry'); step++) {
        const plan = planRun(profile);
        const key = keyOf(plan);
        const index = ((start + step - 1) % seeds) + 1;
        const r = results.find(x => x.strategy === strategy && x.night === key && x.index === index);
        if (!r) break;
        profile = applyRun(profile, r.s).profile;
        runs++;
        path.push(`${key.replace('orchard-', '')}${r.s.result === 'dawn' ? '' : '✗'}`);
      }
      unlockRuns[strategy].push(isUnlocked(profile, 'ferry') ? runs : null);
      if (start === 1) journeyNote[strategy] = path.join(' → ');
    }
  }
  const allUnlock = Object.values(unlockRuns).flat().filter(v => v != null);

  // ── 판정 ──
  const pO = S('pontoonOnly', FERRY);
  const sO = S('stoneOnly', FERRY);
  const mx = S('mixed', FERRY);
  const lureF = S('lure', FERRY);
  const balF = S('balanced', FERRY);
  const balO = S('balanced', ORCH_LATER);
  const timF = S('timid', FERRY);
  const timO = S('timid', ORCH_LATER);
  const wise = S('heronWise', FERRY);
  const inWindow = ferryAll.time.filter(t => t >= 240 && t <= 360).length;
  const ratio = (a, b) => (a != null && b ? a / b : null);
  const verdicts = [];
  const V = (id, label, measured, ok) => verdicts.push([id, label, measured, typeof ok === 'string' ? ok : pass(ok)]);
  V('B1', '과수원 회귀(같은 시드 판 요약 일치)', 'v0.19에서 은퇴(1탄 진행표·적·경제가 바뀌어 v0.12와 비교할 수 없다). 결정성은 test/core 결정성 테스트가 맡는다', '은퇴');
  V('B2', '나루 판 길이 중앙 4:40–5:30, 90% 이상 4:00–6:00', `중앙 ${mmss(median(ferryAll.time))} · 4:00–6:00 안 ${inWindow}/${ferryAll.n} = ${pct(inWindow, ferryAll.n)} · 새벽 판만 중앙 ${mmss(median(ferryAll.winTime))}`, median(ferryAll.time) >= 280 && median(ferryAll.time) <= 330 && inWindow >= 0.9 * ferryAll.n);
  V('B3', '유인 봇 금빛 1.5–3.5회/판(나루)', `평균 ${fmt(mean(lureF.golds), 2)} (첫 방문 ${fmt(mean(S('lure', ['ferry-fog']).golds), 2)} · 다시 옴 ${fmt(mean(S('lure', ['ferry-kids']).golds), 2)}) · 중앙 ${median(lureF.golds)}`, mean(lureF.golds) >= 1.5 && mean(lureF.golds) <= 3.5);
  const b4drop = ratio(mean(sO.drops), mean(pO.drops));
  const b4k = mean(pO.meanKPre) != null && mean(sO.meanKPre) != null ? mean(sO.meanKPre) - mean(pO.meanKPre) : null;
  V('B4', '트레이드오프 실재: 돌다리만 떨어짐 ≥ 배다리만 ×1.5, 배다리만 평균 K ≤ 돌다리만 −3', `떨어짐(주민) 돌 ${fmt(mean(sO.drops), 2)} / 배 ${fmt(mean(pO.drops), 2)} = ×${fmt(b4drop, 2)} [보스 전 ${fmt(mean(sO.dropsPre), 2)}/${fmt(mean(pO.dropsPre), 2)}] · 평균 K(보스 전 충전 맡기기) 배 ${fmt(mean(pO.meanKPre), 1)} vs 돌 ${fmt(mean(sO.meanKPre), 1)} (돌−배 ${fmt(b4k, 1)}) · 판 전체 K 배 ${fmt(mean(pO.meanK), 1)} / 돌 ${fmt(mean(sO.meanK), 1)}`, b4drop >= 1.5 && b4k >= 3 ? 'PASS' : b4drop >= 1.5 ? 'FAIL(떨어짐 PASS · K FAIL, 부록 예상)' : 'FAIL');
  const b5gold = ratio(mean(mx.golds), mean(pO.golds));
  const b5drop = ratio(mean(mx.drops), mean(sO.drops));
  V('B5', '정답 하나로 수렴 안 함: 혼합 금빛 ≥ 배다리만 ×1.3, 혼합 떨어짐 ≤ 돌다리만 ×0.7', `금빛 혼합 ${fmt(mean(mx.golds), 2)} / 배 ${fmt(mean(pO.golds), 2)} = ×${fmt(b5gold, 2)} · 떨어짐 혼합 ${fmt(mean(mx.drops), 2)} / 돌 ${fmt(mean(sO.drops), 2)} = ×${fmt(b5drop, 2)} · 클리어 배 ${pO.wins}/${pO.n} 돌 ${sO.wins}/${sO.n} 혼합 ${mx.wins}/${mx.n}`, b5gold >= 1.3 && b5drop <= 0.7 ? 'PASS' : 'FAIL(부록 예상)');
  const balRateF = balF.wins / (balF.n || 1);
  const balRateO = balO.wins / (balO.n || 1);
  const timRateF = timF.wins / (timF.n || 1);
  const timRateO = timO.wins / (timO.n || 1);
  V('B6', '균형 봇 클리어율 나루 = 과수원 이후 밤 ±10%p, timid 나루 ≤ 과수원', `균형 나루 ${balF.wins}/${balF.n} = ${pct(balF.wins, balF.n)} (첫 방문 ${pct(S('balanced', ['ferry-fog']).wins, S('balanced', ['ferry-fog']).n)} · 다시 옴 ${pct(S('balanced', ['ferry-kids']).wins, S('balanced', ['ferry-kids']).n)}) vs 과수원 ${balO.wins}/${balO.n} = ${pct(balO.wins, balO.n)} · timid 나루 ${pct(timF.wins, timF.n)} vs 과수원 ${pct(timO.wins, timO.n)}`, Math.abs(balRateF - balRateO) <= 0.1 && timRateF <= timRateO);
  const wiseSoak = mean(wise.soaks);
  const wiseDur = median(wise.bossDur);
  const balDur = median(balF.bossDur);
  V('B7', '보스: 물을 아는 봇 물빠짐 ≥2/보스전·보스전 ≤70초 · 물을 무시하는 봇(균형)도 클리어·≤110초', `heronWise 물빠짐 평균 ${fmt(wiseSoak, 2)}/보스전(젖은 예고 ${fmt(mean(wise.wetPlunges), 1)}/${fmt(mean(wise.plunges), 1)}) · 보스전 중앙 ${fmt(wiseDur)}초 · 클리어 ${wise.wins}/${wise.n} — balanced 물빠짐 ${fmt(mean(balF.soaks), 2)} · 보스전 중앙 ${fmt(balDur)}초 (범위 ${span(balF.bossDur)}) · 클리어 ${balF.wins}/${balF.n}`, wiseSoak >= 2 && wiseDur <= 70 && balDur <= 110 && balF.wins > 0);
  const stuckMean = mean(ferryAll.bankStuck);
  V('B8', '끼임: 강둑 6초 끼임(땅 적) ≤5/판(부록 ≤0.5) · 피오·주민 물속 프레임 0 · 다리 위 10초 정체 0', `강둑 끼임 평균 ${fmt(stuckMean, 2)}/판(최대 ${Math.max(0, ...ferryAll.bankStuck)}) · 사람 물속 ${ferryAll.personWater}프레임 · 다리 위 10초 ${ferryAll.bridgeStall}건 · 봇 제자리 10초 ${ferryAll.botStuck}건(${ferryAll.botStuckRuns}판) — 참고: 적 물속 ${ferryAll.enemyWater}적·프레임(${ferryAll.enemyWaterRuns}판, F3·F4) · 돌다리 없이 건넌 적 ${ferryAll.illegal}(${ferryAll.illegalRuns}판, F1·F2·F4) · 배다리 위 적 ${ferryAll.enemyPontoon}`, stuckMean <= 5 && ferryAll.personWater === 0 && ferryAll.bridgeStall === 0 ? (stuckMean <= 0.5 ? 'PASS' : 'PASS(부록 0.5 FAIL)') : 'FAIL');
  const allUnann = results.reduce((a, r) => a + r.m.unannounced, 0);
  V('B9', '예고 없는 피해 0건(몸통 접촉 제외, 내리꽂기·안개·덮치기·내려찍기)', `${allUnann}건 / 전 판 · 내리꽂기 피격 ${results.reduce((a, r) => a + r.m.plungeHits, 0)} · 안개 피격 ${results.reduce((a, r) => a + r.m.mistHits, 0)}`, allUnann === 0);
  V('B10', '성능: 나루 p95 ≤ 12ms, 최대 < 50ms', 'scripts/perf.mjs(나루 체크포인트)로 판정 — 이 스크립트는 재지 않는다', '별도');
  V('B11', '신규 플레이어 경로: 열림까지 판 수 중앙 ≤ 4', allUnlock.length ? `중앙 ${median(allUnlock)}판 · ${Object.entries(unlockRuns).map(([k, v]) => `${k} ${median(v.filter(x => x != null))}`).join(' · ')} (판 수에는 튜토리얼 포함, 5판이면 판 수 조건)` : '-', allUnlock.length ? median(allUnlock) <= 4 : null);
  V('—', '시간 초과(700초) 0판 · NaN 0건', `${results.filter(r => r.m.timeout).length}판 · ${results.filter(r => r.m.nan).length}건`, results.every(r => !r.m.timeout && !r.m.nan));

  // ── 콘솔 표 ──
  const rows = [];
  for (const night of NIGHT_KEYS) for (const strategy of FERRY_STRATEGIES) {
    if (!has(strategy, night)) continue;
    const a = S(strategy, [night]);
    rows.push({ night, strategy, win: `${a.wins}/${a.n}`, time: span(a.time), golds: fmt(mean(a.golds), 2), K: fmt(mean(a.meanK), 1), drops: fmt(mean(a.drops), 1), boss: fmt(median(a.bossDur)), soak: fmt(mean(a.soaks), 1), ev: a.eventRuns ? `${a.eventSuccess}/${a.eventRuns}` : '-' });
  }
  console.table(rows);

  // ── 보고서 ──
  const md = [];
  const date = new Date().toLocaleDateString('sv-SE');
  md.push('# Afterlight Caravan v0.13 "안개 나루" 밸런스 보고 (봇)');
  md.push('');
  md.push(`생성: \`node scripts/balance.mjs ${seeds}\` · ${date} · ${results.length}판 · ${fmt(seconds)}초(워커 ${workers}) · src \`${src.replace(ROOT + '/', '')}\` (config.js ${configHash}, bot.js ${botHash})`);
  md.push('');
  md.push(`- 밤 5종 × 시드 ${seeds}개(seed = i×101). **orchard-first**(튜토리얼, 문턱 5·8), **orchard-market**(장날·80초 도담), **orchard-grandkids**(손주들·80초 도담/랑 홀짝), **ferry-fog**(나루 첫 방문·풀린 배다리·나방 ×1.0×firstVisitEase·해오라기 ×1.0), **ferry-kids**(나루 다시 옴·손주들·나방 ×1.1·해오라기 ×1.15). 나루 금빛 문턱 6·${core.config.NIGHTS.ferry.goldK ?? core.config.GOLD.k}.`);
  md.push('- 전략: 과수원 5종(timid·balanced·greedy·charged·lure), 나루는 + pontoonOnly·stoneOnly·mixed(bot.js)와 **heronWise**(QA 래퍼: 균형 봇 + 해오라기전에서 맡기러 가지 않을 때 남쪽 물가에 서서 예고 띠만 옆으로 비킴 = "물을 아는 봇"). 물을 무시하는 봇 = balanced.');
  md.push('- 봇은 이동 벡터만 출력한다. 레벨 카드는 고정 선호, 금빛 카드는 창의 첫 장. **봇 결과는 완주 가능성과 수치 분포의 증거일 뿐 재미나 사람 실력의 증거가 아니다.**');
  md.push('- 떨어짐 = 떨어진 주민 수(PM 0단계와 같은 단위). K = 충전 맡기기의 K 평균(판마다 평균 → 판 평균). "보스 전" = 215초 이전.');
  md.push('');
  md.push('## B 기준 판정(나루 30시드 × 전략, 첫 방문·다시 옴)');
  md.push('');
  md.push('| # | 기준 | 측정 | 판정 |');
  md.push('|---|---|---|---|');
  for (const [id, k, v, p] of verdicts) md.push(`| ${id} | ${k} | ${v} | ${p} |`);
  md.push('');
  md.push('## 밤 × 전략');
  md.push('');
  md.push('| 밤 | 전략 | 클리어 | 판 길이 중앙(최소–최대) | 금빛/판 | 눈부신/판 | 평균 K(전체/보스 전) | 최대 K 중앙 | 떨어짐(주민/사건) | 빛 중앙 | 보스전 중앙(범위) | 물빠짐/보스전 | 사건 성공 | 사망 원인 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const night of NIGHT_KEYS) for (const strategy of FERRY_STRATEGIES) {
    if (!has(strategy, night)) continue;
    const a = S(strategy, [night]);
    md.push(`| ${night} | ${strategy} | ${a.wins}/${a.n} | ${span(a.time)}초 | ${fmt(mean(a.golds), 2)} | ${fmt(mean(a.dazzling), 2)} | ${fmt(mean(a.meanK), 1)}/${fmt(mean(a.meanKPre), 1)} | ${fmt(median(a.maxK))} | ${fmt(mean(a.drops), 1)}/${fmt(mean(a.dropEvents), 1)} | ${fmt(median(a.light))} | ${a.bossDur.length ? `${fmt(median(a.bossDur))} (${fmt(Math.min(...a.bossDur))}–${fmt(Math.max(...a.bossDur))})초` : '-'} | ${a.bossReached ? fmt(mean(a.soaks), 2) : '-'} | ${a.eventRuns ? `${a.eventSuccess}/${a.eventRuns}` : '-'} | ${Object.entries(a.deaths).map(([k, v]) => `${k} ${v}`).join(', ') || '없음'} |`);
  }
  md.push('');
  md.push('## 밤별 클리어율(전략 합계)');
  md.push('');
  md.push('| 밤 | 클리어 | 판 길이 중앙 | 금빛/판 | 떨어짐/판 | 보스전 중앙 |');
  md.push('|---|---|---|---|---|---|');
  for (const night of NIGHT_KEYS) {
    const list = results.filter(r => r.night === night && r.strategy !== 'heronWise');
    if (!list.length) continue;
    const a = stats(list);
    md.push(`| ${night} | ${a.wins}/${a.n} = ${pct(a.wins, a.n)} | ${mmss(median(a.time))} | ${fmt(mean(a.golds), 2)} | ${fmt(mean(a.drops), 1)} | ${fmt(median(a.bossDur))}초 |`);
  }
  md.push('');
  md.push('## 나루 지형·보스 계측(전략별, 첫 방문+다시 옴)');
  md.push('');
  md.push('| 전략 | 다리 건넘(돌/배) | 배다리 서성임/판 | 강둑 6초 끼임/판 | 다리 위 10초 | 봇 제자리 10초 | 사람 물속 | 적 물속(적·프레임) | 다리 없이 건넌 적 | 내리꽂기/보스전 | 젖은 예고 | 물빠짐 | 내리꽂기 피격 | 보스전 도달 |');
  md.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const strategy of FERRY_STRATEGIES) {
    if (!has(strategy, 'ferry-fog') && !has(strategy, 'ferry-kids')) continue;
    const a = S(strategy, FERRY);
    md.push(`| ${strategy} | ${fmt(mean(a.crossStone), 1)}/${fmt(mean(a.crossPontoon), 1)} | ${fmt(mean(a.stalls), 1)} | ${fmt(mean(a.bankStuck), 2)} | ${a.bridgeStall} | ${a.botStuck} | ${a.personWater} | ${a.enemyWater} | ${a.illegal} | ${fmt(mean(a.plunges), 1)} | ${fmt(mean(a.wetPlunges), 1)} | ${fmt(mean(a.soaks), 2)} | ${fmt(mean(a.plungeHits), 2)} | ${a.bossReached}/${a.n} |`);
  }
  md.push('');
  const kinds = {};
  for (const r of results) for (const [k, v] of Object.entries(r.m.enemyWaterKinds)) kinds[k] = (kinds[k] || 0) + v;
  md.push(`적 물속 프레임 분해: ${Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' · ') || '없음'}`);
  const ill = results.flatMap(r => r.m.illegalList.map(x => ({ ...x, seed: r.seed, strategy: r.strategy, night: r.night }))).slice(0, 6);
  md.push('');
  md.push(`돌다리 없이 기슭을 바꾼 적(예시): ${ill.map(x => `${x.strategy}/${x.night}/시드${x.seed} ${x.t}초 ${x.kind}(${x.x},${x.y})`).join(' · ') || '없음'}`);
  const stuck = results.flatMap(r => r.m.botStuckList.map(x => ({ ...x, seed: r.seed, strategy: r.strategy, night: r.night }))).slice(0, 6);
  md.push('');
  md.push(`봇 제자리 10초(예시): ${stuck.map(x => `${x.strategy}/${x.night}/시드${x.seed} ${x.t}초 (${x.x},${x.y})`).join(' · ') || '없음'}`);
  const bstall = results.flatMap(r => r.m.bridgeStallList.map(x => ({ ...x, seed: r.seed, strategy: r.strategy, night: r.night }))).slice(0, 6);
  md.push('');
  md.push(`다리 위 10초 정체(예시): ${bstall.map(x => `${x.strategy}/${x.night}/시드${x.seed} ${x.t}초 ${x.who}`).join(' · ') || '없음'}`);
  md.push('');
  md.push('## 보스전 피해 출처(나루, 판 합계 → 판 평균)');
  md.push('');
  md.push('| 전략 | 탄 | 탄(젖음 ×3) | 폭발 | 포 | 보스전 끝 체력 중앙(못 끝낸 판) |');
  md.push('|---|---|---|---|---|---|');
  for (const strategy of FERRY_STRATEGIES) {
    const list = runsOf(strategy, FERRY).filter(r => r.m.bossType === 'heron');
    if (!list.length) continue;
    const sum = key => mean(list.map(r => r.m.bossHits[key] || 0));
    const unfinished = list.filter(r => r.s.bossDefeatedAt == null).map(r => r.m.bossEndHp);
    md.push(`| ${strategy} | ${fmt(sum('shot'))} | ${fmt(sum('shot*'))} | ${fmt((sum('burst') || 0) + (sum('burst*') || 0))} | ${fmt((sum('cannon') || 0) + (sum('cannon*') || 0))} | ${unfinished.length ? `${fmt(median(unfinished))} (${unfinished.length}판)` : '-'} |`);
  }
  md.push('');
  md.push('## 사건(나루 풀린 배다리 · 손주들, 과수원 장날 · 손주들)');
  md.push('');
  md.push('| 전략 | ferry-fog 성공 | ferry-kids 성공 | orchard-market 성공 | orchard-grandkids 성공 |');
  md.push('|---|---|---|---|---|');
  for (const strategy of FERRY_STRATEGIES) {
    const cell = night => (has(strategy, night) ? (a => `${a.eventSuccess}/${a.eventRuns}`)(S(strategy, [night])) : '-');
    md.push(`| ${strategy} | ${cell('ferry-fog')} | ${cell('ferry-kids')} | ${cell('orchard-market')} | ${cell('orchard-grandkids')} |`);
  }
  md.push('');
  md.push('## 신규 플레이어 경로(B11)');
  md.push('');
  md.push('전략별로 시드 30개 시작점에서 planRun → 그 밤의 봇 판 → applyRun을 이어 붙여 나루가 열릴 때까지 센 판 수(튜토리얼 포함). 열림 조건: 금빛 도감 ≥ 4 또는 판 수 ≥ 5.');
  md.push('');
  md.push('| 전략 | 열림까지 판 수 중앙 | 분포 | 시작점 1의 경로 |');
  md.push('|---|---|---|---|');
  for (const [strategy, list] of Object.entries(unlockRuns)) {
    const dist = {};
    for (const v of list) dist[v ?? '열리지 않음'] = (dist[v ?? '열리지 않음'] || 0) + 1;
    md.push(`| ${strategy} | ${fmt(median(list.filter(v => v != null)))} | ${Object.entries(dist).map(([k, v]) => `${k}판 ${v}`).join(' · ')} | ${journeyNote[strategy]} |`);
  }
  md.push('');
  md.push(`부하 참고: 적 수 최대 나루 ${ferryAll.peak} · 과수원 ${stats(results.filter(r => !FERRY.includes(r.night))).peak}.`);
  md.push('');
  const outText = `${md.join('\n')}\n`;
  if (write) {
    mkdirSync(dirname(out), { recursive: true });
    // 해석·결함·권고 절은 사람이 덧붙인다: 기존 파일의 "## B1" 이후(사람이 쓴 절)를 보존한다.
    let tail = '';
    try {
      const prev = readFileSync(out, 'utf8');
      const at = prev.indexOf('\n## B1');
      if (at >= 0) tail = prev.slice(at + 1);
    } catch { /* 처음 생성 */ }
    writeFileSync(out, tail ? `${outText}\n${tail}` : outText);
    console.log(`wrote ${out}`);
  }
  console.log(verdicts.map(v => `${v[3]}  ${v[0]} ${v[1]}: ${v[2]}`).join('\n'));
  const jsonArg = arg('json', null);
  if (jsonArg) {
    const jsonOut = resolve(ROOT, jsonArg);
    mkdirSync(dirname(jsonOut), { recursive: true });
    writeFileSync(jsonOut, JSON.stringify({ seeds, configHash, botHash, results: results.map(r => ({ strategy: r.strategy, night: r.night, seed: r.seed, s: { ...r.s, bankLog: undefined, dropLog: undefined, goldLog: undefined }, m: r.m })) }, null, 0));
  }
}

// ───────── v0.21 10분 과수원(--suite=v021, Core-R) ─────────
// 그룹: 좋은 봇 3종(판정 대상) + 첫 판(정보). 판은 실제 판 계획처럼 장날·손주들을 번갈아 둔다(planNight와 같은 80초 주민 규칙).
export const V021_GROUPS = Object.freeze({
  pio: Object.freeze({ label: '피오 균형', experiment: null, strategy: 'balanced', role: 'good' }),
  daol: Object.freeze({ label: '다올 고리', experiment: 'weaver', strategy: 'threadLoop', role: 'good' }),
  dodam: Object.freeze({ label: '도담 설치', experiment: 'builder', strategy: 'builder', role: 'good' }),
  first: Object.freeze({ label: '첫 판(피오 균형)', experiment: null, strategy: 'balanced', role: 'info', firstNight: true }),
  'pio-timid': Object.freeze({ label: '피오 소심(대조)', experiment: null, strategy: 'timid', role: 'info' }),
});
const V021_GUARD = 1100; // 새벽이 막혀(구조 목표) 길어지는 판까지 본다
const V021_LIGHT_MARKS = [15, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360, 390, 420, 450, 480, 510, 540, 570, 600];
const V021_LEVEL_GOALS = Object.freeze([[10, 150], [20, 360], [28, 570]]); // 설계 §3.3: Lv10 2:30 · Lv20 6:00 · Lv28 9:30

export function options21(group, index, deep = false) {
  const spec = V021_GROUPS[group];
  if (spec.firstNight) return { night: 'orchard', firstNight: true, event: null, slot80: 'dodam', experiment: null };
  const event = index % 2 ? 'market' : 'grandkids';
  const slot80 = event === 'market' ? 'dodam' : index % 4 < 2 ? 'rang' : 'dodam';
  return { night: 'orchard', firstNight: false, event, slot80, experiment: spec.experiment, difficulty: deep ? 'deep' : 'normal' };
}

// 한 판(v0.21). 워커 간 전달 가능한 평범한 객체를 돌려준다.
export function playRun21(core, job) {
  const { startNight, stepNight, drainEvents, chooseCard, claimChest, runSummary, hudSnapshot, STEP } = core.sim;
  const spec = V021_GROUPS[job.group];
  const state = startNight({ seed: job.seed, ...options21(job.group, job.index, job.deep) });
  const sig = createSignatureTracker();
  sig.start(state);
  let sigHud = false; // HUD 키는 1:00 즈음 한 번만 본다
  const bot = core.bot.createBot(core.bot.STRATEGIES[spec.strategy]);
  const m = { levelAt: {}, lightAt: {}, hits: {}, ev: {}, eliteFights: [], peak: 0, simAll: 0, simN: 0, simAct3: 0, simAct3N: 0, simHigh: 0, simHighN: 0, simMax: 0, actAt: {}, pullHits: 0, wispKills: 0 };
  const eliteSeen = new Map();
  const counted = new Set(['spiderSpit', 'webLand', 'wispBlink', 'wispBoom', 'boarAim', 'boarCharge', 'boarHerd', 'midbossFanAim', 'midbossPull', 'midbossSummon', 'gnawerGroup', 'owlGrab', 'goldReturn', 'lighthouseLow']);
  let markIndex = 0;
  let steps = 0;
  while (state.phase !== 'ended' && steps++ < 60 * V021_GUARD) {
    if (state.phase === 'cards') chooseCard(state, bot.pickCard(state));
    else if (state.phase === 'chest') claimChest(state);
    const input = bot.input(state);
    const t0 = performance.now();
    stepNight(state, STEP, input);
    const ms = performance.now() - t0;
    sig.step(state, STEP);
    if (!sigHud && state.t >= 60 && state.phase === 'playing' && typeof hudSnapshot === 'function') { sig.hud(hudSnapshot(state)); sigHud = true; }
    if (state.phase === 'playing' && state.hitStop <= 0) {
      m.simAll += ms; m.simN++;
      m.simMax = Math.max(m.simMax, ms);
      if ((state.act || 1) >= 3 && !state.boss) { m.simAct3 += ms; m.simAct3N++; }
      if (state.enemies.length >= 120) { m.simHigh += ms; m.simHighN++; }
      m.peak = Math.max(m.peak, state.enemies.length);
    }
    while (markIndex < V021_LIGHT_MARKS.length && state.t >= V021_LIGHT_MARKS[markIndex]) m.lightAt[V021_LIGHT_MARKS[markIndex++]] = state.light;
    for (const e of drainEvents(state)) {
      sig.event(e);
      if (counted.has(e.type)) m.ev[e.type] = (m.ev[e.type] || 0) + 1;
      switch (e.type) {
        case 'levelUp': if (m.levelAt[e.level] === undefined) m.levelAt[e.level] = Math.round(e.t * 10) / 10; break;
        case 'playerHit': m.hits[e.cause] = (m.hits[e.cause] || 0) + 1; break;
        case 'actChange': m.actAt[e.act] = Math.round(e.t * 10) / 10; break;
        case 'midbossPull': if (e.hit) m.pullHits++; break;
        case 'enemyKilled': if (e.cause === 'wisp') m.wispKills++; break;
        case 'eliteSpawn': eliteSeen.set(e.id, { kind: e.kind, at: e.t }); break;
        case 'eliteKilled': { const at = eliteSeen.get(e.id); if (at) m.eliteFights.push({ kind: at.kind, dur: Math.round((e.t - at.at) * 10) / 10 }); break; }
        default: break;
      }
    }
  }
  const s = runSummary(state);
  m.timeout = state.phase !== 'ended';
  // v0.22 §12.4 판 요약 필드(infusion·shells·captives·acts·trial·forgeStars·version)도 그대로 남긴다(없으면 undefined → 표에 "-")
  const keep = ['result', 'time', 'act', 'level', 'light', 'kills', 'banks', 'banked', 'maxLine', 'heartsLost', 'deathCause', 'bossAt', 'bossDefeatedAt', 'dawnAt', 'golds', 'dazzling', 'midbossAt', 'midbossDefeatedAt', 'midbosses', 'elites', 'stolen', 'beaconLost', 'missionAt', 'dawnBlockedAt', 'kinds', 'items', 'evolutions', 'firstNight', 'character', 'infusion', 'shells', 'captives', 'acts', 'trial', 'forgeStars', 'version'];
  return { group: job.group, seed: job.seed, index: job.index, deep: Boolean(job.deep), s: { ...Object.fromEntries(keep.map(k => [k, s[k]])), rank: { grade: s.rank.grade, score: s.rank.score, parts: s.rank.parts.map(p => [p.id, p.score]) } }, m, sig: sig.finish(state, s) };
}

function report21(results, groups) {
  const lines = [];
  const q = (list, p) => { const a = sortNum(list.filter(v => v != null)); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : null; };
  const med = list => q(list, 0.5);
  const iqr = list => (list.filter(v => v != null).length ? `${fmt(q(list, 0.25))}–${fmt(q(list, 0.75))}` : '-');
  lines.push('| 그룹 | 판 | 새벽 | 실패 판 쓰러진 시각 중앙(IQR) | 3막 도달 | 2막 도달 | 쓰러진 원인 | 구조 중앙 | 목표 달성 시각 | 보스전 중앙 | 왕밤송이/왕거미 싸움 | 랭크 |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const group of groups) {
    const list = results.filter(r => r.group === group);
    if (!list.length) continue;
    const n = list.length;
    const dawn = list.filter(r => r.s.result === 'dawn').length;
    const fails = list.filter(r => r.s.result !== 'dawn');
    const deaths = fails.map(r => r.s.time);
    const causes = {};
    for (const r of fails) causes[r.s.deathCause || (r.m.timeout ? 'timeout' : '?')] = (causes[r.s.deathCause || (r.m.timeout ? 'timeout' : '?')] || 0) + 1;
    const act3 = list.filter(r => (r.s.act || 1) >= 3).length;
    const act2 = list.filter(r => (r.s.act || 1) >= 2).length;
    const bossFights = list.filter(r => r.s.bossAt != null && r.s.bossDefeatedAt != null).map(r => r.s.bossDefeatedAt - r.s.bossAt);
    const mbDur = kind => list.flatMap(r => (r.s.midbosses || []).filter(x => x.kind === kind && x.defeatedAt != null).map(x => x.defeatedAt - x.at));
    const mbSeen = kind => list.filter(r => (r.s.midbosses || []).some(x => x.kind === kind)).length;
    const grades = {};
    for (const r of list) grades[r.s.rank.grade] = (grades[r.s.rank.grade] || 0) + 1;
    lines.push(`| ${V021_GROUPS[group].label} | ${n} | ${pct(dawn, n)} | ${mmss(med(deaths))} (${deaths.length ? `${mmss(q(deaths, 0.25))}–${mmss(q(deaths, 0.75))}` : '-'}) | ${pct(act3, n)} | ${pct(act2, n)} | ${Object.entries(causes).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '-'} | ${fmt(med(list.map(r => r.s.banked)))} | ${mmss(med(list.map(r => r.s.missionAt)))} | ${fmt(med(bossFights))}초 | ${fmt(med(mbDur('kingBurr')))}초(${mbDur('kingBurr').length}/${mbSeen('kingBurr')}) / ${fmt(med(mbDur('queenSpider')))}초(${mbDur('queenSpider').length}/${mbSeen('queenSpider')}) | ${['S', 'A', 'B', 'C', 'D'].map(g => `${g}${grades[g] || 0}`).join(' ')} |`);
  }
  lines.push('');
  lines.push('| 그룹 | Lv10 시각 | Lv20 시각 | Lv28 시각 | 마지막 레벨 중앙 | 빛 2:30 | 빛 6:00 | 빛 9:00 | 잃은 하트 중앙 | 피격 원인(판당) | 시뮬 평균 ms(전체 / 3막 / 적120+) · 최대 | 적 최대 |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const group of groups) {
    const list = results.filter(r => r.group === group);
    if (!list.length) continue;
    const lvAt = lv => list.map(r => r.m.levelAt[lv] ?? null);
    const hitTotals = {};
    for (const r of list) for (const [k, v] of Object.entries(r.m.hits)) hitTotals[k] = (hitTotals[k] || 0) + v;
    const hitLine = Object.entries(hitTotals).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${(v / list.length).toFixed(1)}`).join(', ');
    const sum = key => list.reduce((a, r) => a + r.m[key], 0);
    const simAll = sum('simAll') / Math.max(1, sum('simN'));
    const simAct3 = sum('simAct3') / Math.max(1, sum('simAct3N'));
    const simHigh = sum('simHigh') / Math.max(1, sum('simHighN'));
    lines.push(`| ${V021_GROUPS[group].label} | ${mmss(med(lvAt(10)))} | ${mmss(med(lvAt(20)))} | ${mmss(med(lvAt(28)))} | ${fmt(med(list.map(r => r.s.level)))} | ${fmt(med(list.map(r => r.m.lightAt[150])))} | ${fmt(med(list.map(r => r.m.lightAt[360])))} | ${fmt(med(list.map(r => r.m.lightAt[540])))} | ${fmt(med(list.map(r => r.s.heartsLost)))} | ${hitLine} | ${simAll.toFixed(3)} / ${simAct3.toFixed(3)} / ${simHigh.toFixed(3)} · ${fmt(Math.max(...list.map(r => r.m.simMax)), 1)} | ${Math.max(...list.map(r => r.m.peak))} |`);
  }
  lines.push('');
  // 빛 곡선(좋은 봇 묶음 중앙): LIGHT_LEVELS 문턱을 목표 레벨 시각에 맞출 때 쓴다
  const good = results.filter(r => V021_GROUPS[r.group].role === 'good');
  if (good.length) {
    lines.push(`빛 곡선(좋은 봇 ${good.length}판 중앙, 그 시각에 살아 있던 판): ${V021_LIGHT_MARKS.map(t => `${mmss(t)} ${fmt(med(good.map(r => r.m.lightAt[t] ?? null)))}`).join(' · ')}`);
    const lv = V021_LEVEL_GOALS.map(([level, at]) => `Lv${level} 목표 ${mmss(at)} → ${mmss(med(good.map(r => r.m.levelAt[level] ?? null)))}`).join(' · ');
    lines.push(`레벨 시각(좋은 봇 중앙): ${lv}`);
    const ev = {};
    for (const r of good) for (const [k, v] of Object.entries(r.m.ev)) ev[k] = (ev[k] || 0) + v;
    lines.push(`새 위협(판당): ${Object.entries(ev).map(([k, v]) => `${k} ${(v / good.length).toFixed(1)}`).join(' · ')} · 실 당김 맞음 ${(good.reduce((a, r) => a + r.m.pullHits, 0) / good.length).toFixed(2)} · 도깨비불 폭발 처치 ${(good.reduce((a, r) => a + r.m.wispKills, 0) / good.length).toFixed(1)}`);
    const elites = {};
    for (const r of good) for (const f of r.m.eliteFights) (elites[f.kind] = elites[f.kind] || []).push(f.dur);
    lines.push(`우두머리 싸움 중앙: ${Object.entries(elites).map(([k, v]) => `${k} ${fmt(med(v))}초(${v.length})`).join(' · ')}`);
    const parts = {};
    for (const r of good) for (const [id, score] of r.s.rank.parts) (parts[id] = parts[id] || []).push(score);
    lines.push(`랭크 항목 중앙(좋은 봇): ${Object.entries(parts).map(([k, v]) => `${k} ${fmt(med(v), 1)}`).join(' · ')} · 점수 중앙 ${fmt(med(good.map(r => r.s.rank.score)))}`);
    const dawnRuns = good.filter(r => r.s.result === 'dawn');
    if (dawnRuns.length) lines.push(`새벽 판(${dawnRuns.length}): 랭크 ${['S', 'A', 'B', 'C', 'D'].map(g => `${g}${dawnRuns.filter(r => r.s.rank.grade === g).length}`).join(' ')} · 점수 중앙 ${fmt(med(dawnRuns.map(r => r.s.rank.score)))} · 구조 중앙 ${fmt(med(dawnRuns.map(r => r.s.banked)))} · 금빛 중앙 ${fmt(med(dawnRuns.map(r => r.s.golds)))} · 잃은 하트 중앙 ${fmt(med(dawnRuns.map(r => r.s.heartsLost)))} · 잃은 불빛 중앙 ${fmt(med(dawnRuns.map(r => r.s.beaconLost)))} · 레벨 중앙 ${fmt(med(dawnRuns.map(r => r.s.level)))}`);
    const allDawn = good.filter(r => r.s.result === 'dawn').length;
    const fails = good.filter(r => r.s.result !== 'dawn');
    const deathMed = med(fails.map(r => r.s.time));
    const act3 = good.filter(r => (r.s.act || 1) >= 3).length;
    lines.push(`대리 목표(좋은 봇 묶음): 새벽 ${pct(allDawn, good.length)} (35~55%) · 실패 판 쓰러진 시각 중앙 ${mmss(deathMed)} (6:30~8:30) · 3막 도달 ${pct(act3, good.length)} (60% 이상)`);
  }
  // v0.22 §13 시그니처 표(그룹마다 + 좋은 봇 합). 병합 전에는 새 필드가 없어 "-"
  lines.push('');
  const rows = groups.filter(group => results.some(r => r.group === group)).map(group => ({ label: V021_GROUPS[group].label, list: results.filter(r => r.group === group).map(r => ({ result: r.s.result, time: r.s.time, kills: r.s.kills, sig: r.sig })) }));
  if (good.length) rows.push({ label: '**좋은 봇 합**', list: good.map(r => ({ result: r.s.result, time: r.s.time, kills: r.s.kills, sig: r.sig })) });
  lines.push(...signatureTables(rows));
  return lines.join('\n');
}

async function main21() {
  const seeds = Number(process.argv[2]) > 0 ? Number(process.argv[2]) : 20;
  const workers = Math.max(1, Number(arg('workers', Math.min(3, Math.max(1, cpus().length - 3)))));
  const src = resolve(ROOT, arg('src', 'src'));
  const groups = (arg('groups', 'pio,daol,dodam,first')).split(',');
  const deep = process.argv.includes('--deep');
  const firstIndex = Number(arg('first', 1));
  const configHash = createHash('sha256').update(readFileSync(resolve(src, 'core/config.js'))).digest('hex').slice(0, 10);
  const jobs = [];
  for (const group of groups) {
    if (!V021_GROUPS[group]) throw new Error(`그룹 ${group} 없음`);
    for (let i = firstIndex; i < firstIndex + seeds; i++) jobs.push({ group, seed: i * 101, index: i, deep });
  }
  const started = Date.now();
  process.stderr.write(`밸런스 v0.21(10분 과수원): ${jobs.length}판, 워커 ${workers}, src ${src} (config ${configHash})${deep ? ' · 깊은 밤' : ''}\n`);
  const results = await runAll(jobs, workers, src, 'v021');
  const seconds = (Date.now() - started) / 1000;
  const table = report21(results, groups);
  const head = `v0.21 10분 과수원 밸런스 · ${results.length}판 · ${fmt(seconds)}초(워커 ${workers}) · config.js ${configHash}${deep ? ' · 깊은 밤' : ''}`;
  console.log(`${head}\n\n${table}`);
  const out = arg('out', null);
  if (out) {
    const file = resolve(ROOT, out);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `# ${head}\n\n${table}\n`);
  }
  const jsonArg = arg('json', null);
  if (jsonArg) {
    const file = resolve(ROOT, jsonArg);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ seeds, configHash, groups, results }, null, 0));
  }
}

// ── 워커: 받은 작업을 돌려 결과를 하나씩 보낸다 ──
if (!isMainThread) {
  const core = await loadCore(workerData.src);
  for (const job of workerData.jobs) parentPort.postMessage(workerData.suite === 'v021' ? playRun21(core, job) : playRun(core, job.strategy, job.night, job.seed, job.index));
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (arg('suite', 'v021') === 'v021') await main21();
  else await main();
}
