// 한 판의 흐름을 15초 단위로 요약한다(검토 회의·사람 테스트 비교용). 봇 기록이므로 사람의 재미 증거가 아니다.
// v0.12: 맡기기 등급(금빛·눈부신)과 K, 금빛 창과 고른 카드, 예고 원 "팅", 판 중 사건(장날·손주들) 줄을 함께 찍는다.
// 사용법: node scripts/playlog.mjs [전략=balanced] [시드=2026] [밤=first|market|grandkids|none|ferry-fog|ferry-kids] [80초 주민=dodam|rang]
//   'later'는 'market'(v0.12 두 번째 판)과 같다. v0.13: ferry-fog(나루 첫 방문·풀린 배다리), ferry-kids(나루 다시 옴·손주들), 80초는 너울.
import { startNight, stepNight, drainEvents, chooseCard, runSummary, STEP } from '../src/core/sim.js';
import { createBot, STRATEGIES } from '../src/core/bot.js';
import { josa } from '../src/save.js';

const name = process.argv[2] || 'balanced';
const seed = Number(process.argv[3] || 2026);
const nightArg = (process.argv[4] || 'first').replace(/^later$/, 'market');
const slot80 = process.argv[5] || 'dodam';
if (!STRATEGIES[name]) {
  console.error(`전략 ${name} 없음: ${Object.keys(STRATEGIES).join(', ')}`);
  process.exit(2);
}
const firstNight = nightArg === 'first';
const ferry = nightArg.startsWith('ferry');
const event = ferry ? (nightArg === 'ferry-fog' ? 'fogBridge' : 'grandkids') : ['market', 'grandkids'].includes(nightArg) ? nightArg : null;
const state = startNight(ferry
  ? { seed, firstNight: false, night: 'ferry', event, slot80: 'neoul', firstVisit: nightArg === 'ferry-fog' }
  : { seed, firstNight, event, slot80 });
const bot = createBot(STRATEGIES[name]);

const TIER = { gold: '금빛', dazzling: '눈부신', normal: '', quiet: '충전 중' };
const EVENT_NAME = { market: '장날', grandkids: '손주들', fogBridge: '풀린 배다리' };
const SHORT = { bori: '보리', dodam: '도담', rang: '랑', nuri: '누리', neoul: '너울' };
const withNames = ids => { const names = ids.map(id => SHORT[id] || id); const last = names[names.length - 1]; return `${names.join('·')}${josa(last, '과', '와')} 함께`; };
const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const rows = [];
const golds = [];
const eventLines = [];
const start = t => ({ from: t, kills: 0, joins: 0, drops: 0, banks: [], hits: 0, cards: [], notes: [], pings: 0 });
let bucket = start(0);
let pendingK = null;
let guard = 0;
while (state.phase !== 'ended' && guard++ < 60 * 700) {
  if (state.phase === 'cards') {
    const id = bot.pickCard(state);
    bucket.cards.push(state.cards.offerGold ? `★${id}` : id);
    chooseCard(state, id);
  }
  stepNight(state, STEP, bot.input(state));
  for (const e of drainEvents(state)) {
    switch (e.type) {
      case 'enemyKilled': if (e.cause !== 'dissolve') bucket.kills++; break;
      case 'villagerJoined': case 'villagerRecovered': bucket.joins++; break;
      case 'villagerDropped': bucket.drops += e.count; break;
      case 'playerHit': bucket.hits++; break;
      case 'scarfSaved': bucket.notes.push('목도리'); break;
      case 'previewGold': bucket.pings++; break;
      case 'bankStart': pendingK = e.charged ? { ...state.lighthouse.preview } : null; break;
      case 'bankResult': {
        const tier = TIER[e.tier] ? ` ${TIER[e.tier]}` : '';
        const promise = pendingK?.show ? ` (예고 ×${pendingK.K}${pendingK.gold ? '·금' : ''})` : '';
        bucket.banks.push(e.charged ? `${e.count}명 K${e.k}→×${e.kills}${tier}${e.named ? `·${SHORT[e.named] || e.named}` : ''}${e.kidsAll ? '·손주넷' : ''}${promise}` : `${e.count}명(충전 중)`);
        pendingK = null;
        break;
      }
      case 'goldReturn':
        golds.push(`${fmt(e.t)} ${e.tier === 'dazzling' ? '눈부신' : '금빛'} 귀환 · ${e.n}명 · 끌고 온 적 ${e.K}${e.named.length ? ` · ${withNames(e.named)}` : ''}${e.kids ? ' · 손주 넷' : ''}`);
        break;
      case 'cardsOffered':
        if (e.gold) golds.push(`${fmt(e.t)}   금빛 창: ${e.cards.join(', ')}`);
        break;
      case 'evolved':
        golds.push(`${fmt(e.t)}   → ${e.card} (${e.id})`);
        break;
      case 'eventAnnounce': case 'eventStart': case 'eventEnd': {
        const label = { eventAnnounce: '예고', eventStart: '시작', eventEnd: '끝' }[e.type];
        eventLines.push(`${fmt(e.t)} ${EVENT_NAME[e.id]} ${label}${e.type === 'eventEnd' ? ` · 성공 ${e.success ? '예' : '아니오'}` : ''}${e.type === 'eventStart' && e.r ? ` · 고리 r${e.r}` : ''}`);
        bucket.notes.push(`${EVENT_NAME[e.id]} ${label}`);
        break;
      }
      case 'kidFound': eventLines.push(`${fmt(e.t)} 손주 ${e.index}/4 찾음`); break;
      case 'kidsAll': eventLines.push(`${fmt(e.t)} 손주 넷을 한 번에 맡김`); break;
      case 'kidHome': eventLines.push(`${fmt(e.t)} 손주 혼자 등대 도착`); break;
      case 'waveStart': case 'bossArrive': case 'bossPhase2': case 'bossStun': case 'bossDefeated': case 'dawn': case 'fallen': case 'namedAppeared':
        bucket.notes.push(e.type + (e.named ? `:${e.named}` : ''));
        break;
      // v0.13 나루: 서성임(땅 적), 배다리 닫힘·열림, 해오라기 예고(물/땅)·물빠짐
      case 'enemyStalled': bucket.notes.push(`서성임:${e.kind}`); break;
      case 'crossingClosed': case 'crossingOpened': bucket.notes.push(`${e.id} ${e.type === 'crossingClosed' ? '닫힘' : '열림'}`); break;
      case 'heronTelegraph': bucket.notes.push(e.wet ? '예고(물)' : '예고(땅)'); break;
      case 'heronSoaked': bucket.notes.push('물빠짐'); break;
      default: break;
    }
  }
  if (state.t - bucket.from >= 15 || state.phase === 'ended') {
    rows.push({ ...bucket, line: state.line.length, n: state.line.reduce((s, v) => s + (v.kid ? 2 : 1), 0), hearts: state.player.hearts, level: state.level, enemies: state.enemies.length });
    bucket = start(state.t);
  }
}
const s = runSummary(state);
const nightLabel = ferry ? `안개 나루 · ${EVENT_NAME[event]}${nightArg === 'ferry-fog' ? ' · 첫 방문' : ''}` : firstNight ? '첫 판' : event ? `이후 밤 · ${EVENT_NAME[event]}` : '이후 밤 · 사건 없음';
const lines = [
  `# 판 흐름 기록 (${name}, 시드 ${seed}, ${nightLabel}, 80초 ${ferry ? 'neoul' : slot80})`,
  '',
  `결과 ${s.result} · ${fmt(s.time)} · 레벨 ${s.level} · 빛 ${s.light} · 맡기기 ${s.banks}회 · 최대 행렬 ${s.maxLine} · 최대 폭발 ×${s.maxBurstKills} · 잃은 하트 ${s.heartsLost}`,
  `금빛 ${s.golds}회(눈부신 ${s.dazzling}) · 최대 K ${s.maxK} · 진화 ${s.evolved.join(', ') || '-'} · 금빛 선물 ${s.goldGifts.join(', ') || '-'} · 심지 ${s.wicks} · 떨어짐 ${s.dropLog.length}회(${s.drops}명)·되찾기 ${s.recovered}명`,
  s.event ? `사건 ${EVENT_NAME[s.event.id]} · 성공 ${s.event.success ? '예' : '아니오'} · 진행 중 금빛 ${s.event.golds} · 진행 중 최대 K ${s.event.bestK}${s.event.id === 'grandkids' ? ` · 찾음 ${s.event.kidsFound}/4 · 집 ${s.event.kidsHome}/4` : ''}` : '사건 없음',
  '',
  '| 구간 | 처치 | 합류 | 떨어짐 | 맡기기(인원 K→폭발 처치 등급 (예고)) | 팅 | 피격 | 카드(★금빛) | 줄(n) | 하트 | 레벨 | 적 | 사건 |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
];
for (const r of rows) lines.push(`| ${fmt(r.from)} | ${r.kills} | ${r.joins} | ${r.drops} | ${r.banks.join(', ') || '-'} | ${r.pings || '-'} | ${r.hits} | ${r.cards.join(', ') || '-'} | ${r.line}(${r.n}) | ${r.hearts} | ${r.level} | ${r.enemies} | ${r.notes.join(', ') || '-'} |`);
lines.push('', '## 금빛 귀환과 금빛 창', '', ...(golds.length ? golds.map(line => `- ${line}`) : ['- 없음']));
lines.push('', '## 사건', '', ...(eventLines.length ? eventLines.map(line => `- ${line}`) : ['- 없음']));
console.log(lines.join('\n'));
