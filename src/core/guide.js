// v0.40 처음 겪는 공격의 안내(설계 docs/design/afterlight-v040-clear-eyes.md §3)
// 오너 테스트 #16 "보스가 액션할때 처음나오는 패턴은 어떻게 하라는 가이드는 있어야해. 뭐 상호작용이있는데 어떻게 하라는건지 모르니까."
// 판을 멈추지 않는다. 그 공격이 처음 나오면 시간이 잠깐 느려지고(main.js), 무엇이 오고 어떻게 하는지 두 줄이 뜨고(ui/guideBand.js),
// 갈 곳(하늘빛)이나 때릴 곳(금빛)이 싸움터에 보인다(render/guideFx.js).
// 이 파일은 상태를 읽기만 한다. 무엇을 이미 봤는지는 main.js가 저장한다.
//   guideOf(state, event)  이 사건은 어느 공격의 시작인가 → GUIDE의 열쇠 | null
//   guideWatch(state, seen)  사건 없이 눈에 띄는 것(첫 보스 · 알 · 떨어진 별 · 석등) → 열쇠 | null. seen = 이미 본 안내
//   guideOpen(state, id, event)  안내 하나를 연다 → { id, at, until, … }
//   guideLive(state, g)    아직 하는 중인가
//   guideSpot(state, g)    지금 갈 곳 { kind: 'go', x, y } · 때릴 곳 { kind: 'hit', spots: [{ x, y, r }] } · 없으면 null
import { BOSS, BOSS_SPECIAL, ELITE, ENEMIES, MIDBOSS, PLAYER, SPINES, STEP_TWISTER } from './config.js';
import { SEA_HOME, SEA_SHELL, VOYAGE, VOYAGE_BOSS, VOYAGE_FOES, VOYAGE_NIGHT } from './voyageTable.js';
import { SHELL_X, SHELL_Y, shellGap } from './voyageHull.js';
import { arcAt } from './bossMoves.js';
import { twisterAt } from './twister.js';
import { waveLee, waveSafe } from './voyageNight.js';
import { boatSpeed } from './voyageHelm.js';
import { clamp, distToSegment, wrapAngle } from './math.js';

const GD_TAU = Math.PI * 2;
// mark: 'go' 안전한 자리를 찾아 보여 준다 · 'hit' 때릴 것을 보여 준다 · 'self' 내 점을 크게 보여 준다 · null 글만. tail = 예고(dur)가 끝난 뒤에도 안내를 남기는 시간(초)
// cause = 그 공격에 맞았을 때의 까닭(player.hurtPlayer). 안내를 보고도 맞으면 다음에 한 번 더 알려 준다
// late = 시작하고 이만큼(초) 지나서 연다: 집게 · 다리 · 머리가 물 위로 올라와 눈에 보일 때
const gdRow = (what, order, mark, tail, cause = [], late = 0) => Object.freeze({ what, order, mark, tail, cause: Object.freeze(cause), late });
export const GUIDE = Object.freeze({
  // ── 어디서나 ──
  red: gdRow('붉은 곳은 적의 공격입니다', '하늘색 점이 닿지 않게 피하세요', 'self', 1.2),
  aim: gdRow('금색 테두리가 지금 노리는 적입니다', '보스 가까이 가서 때리세요', 'hit', 3.4), // 첫 보스: 무엇을 겨누는지(core/aim.js)
  star: gdRow('별똥별이 떨어집니다', '붉은 원 밖으로 나가세요', 'go', 0.1, ['skyStar']),
  twister: gdRow('회오리바람이 지나갑니다', '붉은 길에서 비키세요', 'go', 1.8, ['twister'], 0.85),
  pieceLand: gdRow('별을 주우면 주변 적이 다칩니다', '벌레가 먹기 전에 별을 주우세요', 'go', 6),
  pieceSea: gdRow('별을 주우면 주변 적이 다칩니다', '물고기가 먹기 전에 별을 주우세요', 'go', 6),
  wave: gdRow('큰 파도가 바다를 휩씁니다', '하얀 물길이나 거북 뒤로 가세요', 'go', 3, ['bigWave']),
  // ── 왕밤송이 ──
  nova: gdRow('가시가 사방으로 날아옵니다', '가시와 가시 사이로 피하세요', 'go', 1.3, ['spine']),
  roll: gdRow('몸을 말아 굴러옵니다', '붉은 길에서 비키세요', 'go', 0.9, ['kingBurrRoll']),
  spiral: gdRow('가시가 빙글빙글 돌며 날아옵니다', '물러나면서 가시 사이로 피하세요', 'go', 2.6, ['spine']),
  leap: gdRow('뛰어올라 내리찍습니다', '한쪽으로 계속 달리세요', 'go', 2.3, ['leap']),
  rolls: gdRow('세 번 이어서 굴러옵니다', '멈출 때까지 붉은 길에서 비키세요', 'go', 4.4, ['kingBurrRoll']),
  burrRain: gdRow('밤송이가 떨어져 가시를 튕깁니다', '붉은 원에서 멀리 떨어지세요', 'go', 1.2, ['burrDrop', 'spine']),
  shadows: gdRow('그림자와 함께 세 방향에서 굴러옵니다', '붉은 길이 없는 곳으로 가세요', 'go', 1.2, ['shadowRoll', 'kingBurrRoll']),
  thorns: gdRow('가시가 세 번 이어서 날아옵니다', '그때마다 가시 사이로 옮겨 서세요', 'go', 2.4, ['spine']),
  // ── 왕거미 ──
  fan: gdRow('거미줄이 떨어집니다. 밟으면 느려집니다', '붉은 원 밖으로 나가세요', 'go', 0.5),
  lash: gdRow('실 채찍을 휘두릅니다', '붉은 길에서 옆으로 비키세요', 'go', 0.2, ['thread']),
  brood: gdRow('새끼 거미를 부릅니다', '물러서며 잡으세요', null, 1.4),
  swing: gdRow('줄을 타고 날아옵니다', '붉은 길 밖으로 나가세요', 'go', 1, ['queenSwing']),
  eggs: gdRow('알이 깨지면 새끼 거미가 쏟아집니다', '깨지기 전에 알을 부수세요', 'hit', 4),
  pounce: gdRow('높이 뛰어올라 몇 번이고 덮칩니다', '붉은 원 밖으로 계속 움직이세요', 'go', 0.1, ['pounce']),
  jail: gdRow('발밑에 거미줄을 칩니다', '줄과 줄 사이에 서세요', 'go', 0.2, ['webSnap']),
  // ── 장수풍뎅이 ──
  charge: gdRow('뿔을 세우고 달려옵니다', '붉은 길에서 비키세요', 'go', 1, ['charge']),
  stone: gdRow('석등에 박으면 보스가 기절합니다', '석등 뒤에 서서 기다리세요', 'go', 4),
  stun: gdRow('보스가 기절했습니다', '지금 다가가서 때리세요', 'hit', 2.4),
  ash: gdRow('하늘에서 불똥이 떨어집니다', '붉은 원 밖으로 나가세요', 'go', 0.1, ['ash']),
  wings: gdRow('날개를 쳐 바람 칼날을 날립니다', '칼날과 칼날 사이로 피하세요', 'go', 1.4, ['blade']),
  starRows: gdRow('별이 줄지어 떨어집니다', '줄과 줄 사이에 서세요', 'go', 1.1, ['starRow']),
  fireRun: gdRow('불을 남기며 세 번 달려옵니다', '불길을 밟지 말고 옆으로 비키세요', 'go', 3.6, ['charge', 'bossFire']),
  quake: gdRow('땅이 고리 모양으로 갈라집니다', '고리가 끊긴 곳에 서세요', 'go', 1.4, ['quake']),
  // ── 무쇠집게 ──
  grip: gdRow('집게로 등대를 움켜쥡니다', '집게를 때려 떼어 내세요', 'hit', 2.6, [], 0.4),
  slam: gdRow('집게를 내리찍습니다', '붉은 원 밖으로 나가세요', 'go', 0.1, ['clawSlam']),
  barrels: gdRow('등에 진 배에서 바위를 던집니다', '붉은 원이 없는 곳으로 가세요', 'go', 0.9, ['mortar']),
  sweep: gdRow('집게를 크게 휘두릅니다', '붉은 곳 밖으로 나가세요', 'go', 0.3, ['clawSweep']),
  surge: gdRow('큰 물결이 밀려옵니다', '끊긴 틈이나 거북 뒤로 가세요', 'go', 2.4, ['surge']),
  dash: gdRow('옆에서 바다를 가로질러 달려옵니다', '붉은 길에서 비키세요', 'go', 1, ['crabDash']),
  // ── 대왕문어 ──
  slap: gdRow('다리로 물을 내려칩니다', '붉은 길에서 비키세요', 'go', 0.2, ['armSlap']),
  wrap: gdRow('다리로 등대를 감아 조입니다', '다리를 때려 끊으세요', 'hit', 6, [], 0.5),
  pillars: gdRow('배가 가는 쪽에서 다리가 솟습니다', '멈추지 말고 한쪽으로 달리세요', 'go', 2, ['armRise']),
  ink: gdRow('먹물이 화면을 가립니다', '새끼 문어부터 잡으세요', null, 1),
  whirl: gdRow('다리를 뻗고 빙빙 돕니다', '다리가 도는 쪽으로 함께 도세요', 'go', 5, ['armWhirl']),
  // ── 이무기 ──
  lunge: gdRow('이무기가 등대를 물려고 합니다', '머리를 때려 막으세요', 'hit', 0.3, [], 0.6),
  pass: gdRow('긴 몸으로 바다를 가로지릅니다', '붉은 길에서 비키세요', 'go', 1.4, ['imugiPass']),
  spit: gdRow('불덩이를 부채꼴로 뱉습니다', '불덩이 사이로 피하세요', 'go', 1.6, ['water']),
  thunder: gdRow('벼락이 잇따라 떨어집니다', '붉은 원 밖으로 계속 움직이세요', 'go', 1.9, ['bolt']),
  coil: gdRow('긴 몸으로 둘러싸고 조여 옵니다', '몸이 끊긴 틈으로 빠져나가세요', 'go', 2, ['coil']),
  beams: gdRow('빛줄기 둘이 양쪽에서 모여듭니다', '이무기 머리 바로 아래로 가세요', 'go', 2.5, ['beam']),
});

// 도감의 보스 칸: 겪어 본 공격과 피하는 법(bag.js). 보스마다 나오는 공격의 차례
export const GUIDE_BOOK = Object.freeze({
  kingBurr: Object.freeze(['roll', 'nova', 'spiral', 'leap', 'rolls', 'burrRain', 'shadows', 'thorns']),
  queenSpider: Object.freeze(['lash', 'fan', 'brood', 'swing', 'eggs', 'pounce', 'jail']),
  beetle: Object.freeze(['charge', 'stone', 'stun', 'ash', 'wings', 'starRows', 'fireRun', 'quake']),
  kingCrab: Object.freeze(['grip', 'slam', 'barrels', 'sweep', 'surge', 'dash']),
  kingOcto: Object.freeze(['wrap', 'slap', 'pillars', 'ink', 'whirl']),
  imugi: Object.freeze(['lunge', 'pass', 'spit', 'thunder', 'coil', 'beams']),
});

// ── 사건 → 열쇠 ──
const GD_WARN = Object.freeze({
  shadowRoll: 'shadows', blade: 'wings', burrDrop: 'burrRain', webSnap: 'jail', starRow: 'starRows', quake: 'quake', queenSwing: 'swing',
  mortar: 'barrels', surge: 'surge', armSlap: 'slap', armRise: 'pillars', armWhirl: 'whirl', bolt: 'thunder', coil: 'coil', beam: 'beams', clawSweep: 'sweep', crabDash: 'dash', imugiPass: 'pass',
});
const GD_TELE = Object.freeze({ pounce: 'pounce', ash: 'ash', clawSlam: 'slam', skyStar: 'star' });
const GD_EVENT = Object.freeze({
  midbossSpiralCharge: 'spiral', midbossFanAim: 'fan', midbossPullAim: 'lash', bossStun: 'stun', voyGripAim: 'grip', voyWrapAim: 'wrap', voyLungeAim: 'lunge', inkScreen: 'ink', imugiSpitAim: 'spit',
  voyWaveWarn: 'wave', twisterAim: 'twister',
});
const gdMid = state => (state.director && state.director.midboss && !state.director.midboss.dead ? state.director.midboss : null);
const gdLast = state => (state.boss && state.boss.state !== 'dead' ? state.boss : null);

export function guideOf(state, event) {
  const { type, kind } = event;
  const mb = gdMid(state);
  if (type === 'moveWarn') return GD_WARN[kind] || null;
  if (type === 'telegraph') return kind === 'charge' ? (state.boss && state.boss.fireRun ? 'fireRun' : gdShield(state) ? 'stone' : 'charge') : GD_TELE[kind] || null;
  if (type === 'bossLeap') { // 천장에서 덮치기(pounce)는 붉은 원이 뜰 때
    const b = gdLast(state) && event.id === undefined ? gdLast(state) : mb && mb.id === event.id ? mb : gdLast(state);
    return b && b.leap ? null : 'leap';
  }
  if (type === 'midbossNovaCharge') return mb && mb.steady ? 'thorns' : 'nova';
  if (type === 'midbossCharge') return mb && mb.shadow ? 'shadows' : mb && mb.steady ? 'rolls' : 'roll';
  if (type === 'midbossSummon') return mb && mb.laying ? null : 'brood'; // 알은 낳은 뒤에(guideWatch)
  return GD_EVENT[type] || null;
}
// 돌진할 길에서 나보다 앞에 석등이 서 있는가(보스가 석등에 먼저 박는다)
function gdShield(state) {
  const { boss, player } = state;
  return Boolean(boss) && boss.state === 'telegraph' && boss.runLength < boss.chargeLength && (player.x - boss.x) * boss.dirX + (player.y - boss.y) * boss.dirY > boss.laneLength + PLAYER.hurtRadius;
}
// 작은 적의 붉은 예고가 내 곁에 처음 떴는가(GUIDE.red)
const GD_RED = new Set(['telegraph', 'burrCharge', 'boarAim', 'voySharkAim', 'voyPuff']);
export function guideRed(state, event) {
  return GD_RED.has(event.type) && event.x > 0 && Math.hypot(event.x - state.player.x, event.y - state.player.y) < 190;
}
export function guideWatch(state, seen = {}) {
  if (state.phase !== 'playing') return null;
  const boss = gdLast(state);
  const foe = gdMid(state) || boss;
  // 보스가 위쪽 HUD 뒤에 있거나 화면 끝에 걸렸을 때는 기다린다: 금색 테두리가 보여야 이 말이 통한다
  if (!seen.aim && foe && foe.state !== 'enter' && !foe.airborne && Math.abs(foe.x - state.player.x) < 190 && Math.abs(foe.y - state.player.y) < 280) return 'aim';
  if (boss && boss.state === 'walk' && !boss.airborne && boss.chargeTimer < 2.8 && state.stats.bossFirstCharge && !state.stats.stunned && state.stones.some(stone => !stone.broken)) return 'stone';
  for (const enemy of state.enemies) if (enemy.kind === 'spiderEgg' && !enemy.dead) return 'eggs';
  const pieces = state.stepRun && state.stepRun.pieces;
  if (pieces) for (const piece of pieces) {
    const d = Math.hypot(piece.x - state.player.x, piece.y - state.player.y);
    if (d > 50 && d < 240) return state.voyage ? 'pieceSea' : 'pieceLand';
  }
  return null;
}

// 그 공격을 하는 보스. 과수원 5단계의 마지막 싸움에는 장수풍뎅이와 왕밤송이가 함께 있다
const GD_BEETLE = new Set(GUIDE_BOOK.beetle);
function gdOwner(state, id, event) {
  const mb = gdMid(state);
  const boss = gdLast(state);
  if (!mb || !boss) return mb || boss;
  if (event && event.type === 'bossLeap') return event.id === mb.id ? mb : boss;
  return GD_BEETLE.has(id) ? boss : mb;
}
export function guideOpen(state, id, event = null) {
  const { tail } = GUIDE[id];
  return { id, at: state.t, until: state.t + ((event && event.dur) || 0) + tail, boss: gdOwner(state, id, event), spot: null, found: -1, side: 0 };
}

const gdParts = g => (g.boss && g.boss.part ? g.boss.part.filter(part => !part.dead) : []);
const gdEggs = state => state.enemies.filter(enemy => enemy.kind === 'spiderEgg' && !enemy.dead);
const GD_WHILE = Object.freeze({
  grip: (state, g) => gdParts(g).length > 0,
  wrap: (state, g) => gdParts(g).length > 0,
  lunge: (state, g) => g.boss.state === 'lungeAim' || g.boss.state === 'lunge',
  coil: (state, g) => g.boss.state === 'coil',
  beams: (state, g) => g.boss.state === 'beams',
  whirl: (state, g) => g.boss.state === 'under' || g.boss.state === 'whirl',
  stun: (state, g) => g.boss.state === 'stun',
  eggs: state => gdEggs(state).length > 0,
  stone: (state, g) => ['walk', 'telegraph', 'charge'].includes(g.boss.state),
  rolls: (state, g) => g.boss.state === 'rollAim' || g.boss.state === 'roll',
  leap: (state, g) => g.boss.state === 'leapCrouch' || g.boss.state === 'leapAir' || g.boss.state === 'leapDrop',
  fireRun: (state, g) => Boolean(g.boss.fireRun),
});
const GD_BOSSLESS = new Set(['red', 'star', 'twister', 'pieceLand', 'pieceSea', 'wave']);
export const guideMinor = id => GD_BOSSLESS.has(id) || id === 'aim'; // 보스의 공격이 아닌 것
export function guideLive(state, g) {
  if (state.phase !== 'playing' && state.phase !== 'cards' && state.phase !== 'chest') return false;
  if (state.t >= g.until) return false;
  if (GD_BOSSLESS.has(g.id)) return !(g.id === 'wave' && state.t > g.at + 0.2 && (!state.voyage.wave || state.voyage.wave.y > state.player.y + 50));
  const { boss } = g;
  if (!boss || boss.dead || boss.state === 'dead') return false;
  if (boss.state === 'reel') return false; // 끊어 냈다
  return !GD_WHILE[g.id] || GD_WHILE[g.id](state, g);
}

// ── 갈 곳 찾기 ── 곧 아플 것들을 모두 모아, 걸어가는 동안과 선 뒤에 가장 늦게 맞는 자리를 고른다
const GD_STEP = 0.06;
const GD_AHEAD = 2.3;
const GD_LAG = 0.12; // 손이 따라오는 시간
const GD_RINGS = [18, 36, 58, 84, 114, 148, 188, 236];
const gdAt = { x: 0, y: 0 };

// 보스 곁에 있는 다른 적의 붉은 표시. 보스의 공격만 보고 자리를 고르던 때는 멧돼지나 박쥐 떼가 달려올 붉은 길 안을 "여기"라고 가리켰다(4, 5단계에서 여섯 번에 한 번)
function gdFoes(state, T, body, shot) {
  const { t, player, voyage, stepRun } = state;
  const lane = (x, y, a, len, half, from, to) => T.bands.push({ x, y, dx: Math.cos(a), dy: Math.sin(a), len, w: half + body, from: from - 0.05, to: to + 0.05 });
  const disc = (x, y, r, wait, last = 0.1) => T.discs.push({ x, y, r: r + body, from: wait - 0.05, to: wait + last });
  for (const foe of state.enemies) {
    if (foe.dead || Math.abs(foe.x - player.x) > 640 || Math.abs(foe.y - player.y) > 720) continue;
    const { kind, phase } = foe;
    if (kind === 'boar') {
      const { telegraph, chargeSpeed, chargeTime } = ENEMIES.boar;
      const left = phase === 'charge' ? chargeTime - foe.t : chargeTime;
      const wait = phase === 'aim' ? telegraph - foe.t : 0;
      if (phase === 'aim' || phase === 'charge') lane(foe.x, foe.y, foe.angle, chargeSpeed * left, foe.radius, wait, wait + left);
    } else if (kind === 'hopper') {
      const { crouch, air } = ENEMIES.hopper;
      if (phase === 'crouch' || phase === 'air') disc(foe.tx, foe.ty, foe.radius, phase === 'air' ? air - foe.t : crouch - foe.t + air, 0.3);
    } else if (kind === 'wisp') {
      const { blinkAim, fuse, ringR } = ENEMIES.wisp;
      if (phase === 'blinkAim') disc(foe.tx, foe.ty, foe.ringR || ringR, blinkAim - foe.t + fuse);
      else if (phase === 'fuse') disc(foe.x, foe.y, foe.ringR || ringR, fuse - foe.t);
    } else if (kind === 'burr' && foe.state === 'charge') {
      const n = foe.elite ? ELITE.burrSpines : ENEMIES.burr.spines;
      for (let i = 0; i < n; i++) shot(foe.x, foe.y, (foe.aim || 0) + (i / n) * GD_TAU, SPINES.speed, SPINES.r, foe.timer, SPINES.life);
    } else if (kind === 'shark' && (phase === 'aim' || phase === 'dash')) {
      const wait = phase === 'aim' ? foe.aimFor - (t - foe.at) : 0;
      const left = foe.len - (phase === 'dash' ? foe.gone : 0);
      lane(foe.x, foe.y, foe.aim, left, foe.radius, wait, wait + left / VOYAGE_FOES.shark.charge.speed);
    } else if ((kind === 'puffer' || kind === 'nova') && phase === 'fuse') {
      const { boom } = VOYAGE_FOES[kind];
      disc(foe.x, foe.y, boom.r, boom.fuse - (t - foe.at));
    } else if (kind === 'jelly' && foe.warn > 0) {
      const { zap } = VOYAGE_FOES.jelly;
      disc(foe.x, foe.y, zap.r, (1 - foe.warn) * zap.warn);
    }
  }
  // 박쥐 떼(뭍 4, 5단계)와 청새치 떼(바다 2, 5단계)가 지나갈 길
  for (const way of (stepRun && stepRun.lanes) || []) {
    const dx = Math.cos(way.angle) * way.len * 0.5;
    const dy = Math.sin(way.angle) * way.len * 0.5;
    lane(way.x - dx, way.y - dy, way.angle, way.len, way.w / 2, way.go - t, way.until - t);
  }
  const { speed, radius, lane: row } = VOYAGE_FOES.marlin;
  for (const pod of (voyage && voyage.pods) || []) if (!pod.rest) lane(pod.x, pod.y, pod.angle, pod.len, row.side + radius, pod.go - t, pod.go - t + row.gap * 8 + pod.len / speed);
}

function gdThreats(state) {
  const { t, player, voyage, moves } = state;
  const body = PLAYER.hurtRadius;
  const soft = PLAYER.radius * 0.6;
  const T = { shots: [], discs: [], bands: [], arcs: [], cones: [], rings: [], spins: [], twisters: [], bodies: [], wave: null };
  const shot = (x, y, a, speed, r, from, life) => T.shots.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, r: r + body, from, to: from + life });
  for (const s of state.enemyShots || []) if (s.kind !== 'ink' && Math.abs(s.x - player.x) < 520 && Math.abs(s.y - player.y) < 620) T.shots.push({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, r: (s.r || SPINES.r) + body, from: 0, to: s.life });
  for (const h of state.hazards) if (!h.resolved) T.discs.push({ x: h.x, y: h.y, r: h.r + soft, from: h.dur - h.t - 0.05, to: h.dur - h.t + 0.07 });
  for (const fire of state.fires || []) T.discs.push({ x: fire.x, y: fire.y, r: fire.r + body * 0.4, from: 0, to: fire.until - t });
  const mb = gdMid(state);
  const boss = gdLast(state);
  if (mb && !mb.voyBoss) {
    if (!mb.airborne && mb.state !== 'enter') T.bodies.push({ x: mb.x, y: mb.y, r: mb.radius + body + 16 });
    if (mb.state === 'novaCharge') {
      for (let i = 0; i < MIDBOSS.novaCount; i++) shot(mb.x, mb.y, (mb.aim || 0) + (i / MIDBOSS.novaCount) * GD_TAU, SPINES.speed, SPINES.r, mb.timer, SPINES.life);
    } else if (mb.state === 'spiralCharge' || mb.state === 'spiral') {
      const wait = mb.state === 'spiralCharge' ? mb.timer : Math.max(0, mb.volleyIn);
      const left = mb.state === 'spiralCharge' ? MIDBOSS.spiralTime : mb.timer;
      for (let n = 0; n * MIDBOSS.spiralGap < Math.min(left, GD_AHEAD); n++) {
        for (let k = 0; k < MIDBOSS.spiralArms; k++) shot(mb.x, mb.y, mb.spiralAngle + n * MIDBOSS.spiralTurn + (k / MIDBOSS.spiralArms) * GD_TAU, SPINES.speed, SPINES.r, wait + n * MIDBOSS.spiralGap, SPINES.life);
      }
    } else if (mb.state === 'rollAim' || mb.state === 'roll') {
      const go = mb.state === 'rollAim' ? mb.timer : 0;
      const len = mb.rollLength - (mb.rolled || 0);
      T.bands.push({ x: mb.x, y: mb.y, dx: mb.dirX, dy: mb.dirY, len, w: mb.radius + body, from: go - 0.05, to: go + len / MIDBOSS.chargeSpeed + 0.05 });
    } else if (mb.state === 'pullAim') {
      const d = Math.hypot(mb.tx - mb.x, mb.ty - mb.y) || 1;
      T.bands.push({ x: mb.x, y: mb.y, dx: (mb.tx - mb.x) / d, dy: (mb.ty - mb.y) / d, len: d, w: MIDBOSS.queenSpider.pullWidth + body, from: mb.timer - 0.05, to: mb.timer + 0.08 });
    } else if (mb.state === 'fanAim' || mb.state === 'fan') {
      for (const spot of mb.targets || []) T.discs.push({ x: spot.x, y: spot.y, r: (mb.phase2 ? MIDBOSS.queenSpider.webR2 : MIDBOSS.queenSpider.webR) + 2, from: (mb.state === 'fanAim' ? mb.timer : 0) + MIDBOSS.queenSpider.fanFlight, to: 9 });
    }
  }
  if (boss && boss.state !== 'enter') {
    if (!boss.airborne) T.bodies.push({ x: boss.x, y: boss.y, r: boss.radius + body + 14 });
    if (boss.state === 'telegraph' || boss.state === 'charge') {
      const go = boss.state === 'telegraph' ? boss.timer : 0;
      const len = Math.max(0, boss.runLength - (go ? 0 : BOSS.chargeSpeed * (BOSS.chargeMaxTime - boss.timer))); // 석등에 박으면 거기서 멎는다
      T.bands.push({ x: boss.x, y: boss.y, dx: boss.dirX, dy: boss.dirY, len, w: boss.radius + 10, from: go - 0.05, to: go + len / BOSS.chargeSpeed + 0.05 });
    }
    if (boss.sp && boss.sp.id === 'wings' && boss.sp.aim !== null && boss.sp.aim !== undefined) {
      const spec = BOSS_SPECIAL.wings;
      const { aim, fan, next, t: past } = boss.sp;
      for (let i = 0; i < fan; i++) {
        const a = aim + (i - (fan - 1) / 2) * spec.spread;
        shot(boss.x + Math.cos(a) * 60, boss.y - 20 + Math.sin(a) * 60, a, spec.speed, spec.r, Math.max(0, next - past), spec.life);
      }
    }
  }
  if (voyage) {
    const foe = mb && mb.voyBoss ? mb : null;
    if (foe && !foe.airborne && foe.state !== 'enter' && foe.state !== 'reel') T.bodies.push({ x: foe.x, y: foe.y, r: VOYAGE_BOSS[foe.kind].touch * 0.86 + 12, flat: 0.8 });
    if (foe && foe.state === 'spit') {
      const { spit } = VOYAGE_BOSS.imugi;
      const n = spit.n + ((foe.spits - foe.left) % 2) + (state.step >= 4 ? 2 : 0);
      for (let i = 0; i < n; i++) shot(foe.x + Math.cos(foe.aim) * 60, foe.y - 20 + Math.sin(foe.aim) * 40, foe.aim + (i - (n - 1) / 2) * spit.spread, spit.speed, 11, Math.max(0, foe.timer), 5);
    }
    if (foe && foe.move === 'surge' && foe.left > 0 && foe.hole) {
      const spec = VOYAGE_BOSS[foe.kind].surge;
      for (let x = -330; x <= 330; x += spec.step) if (Math.abs(SEA_HOME.x + x - foe.hole) >= spec.hole / 2) shot(SEA_HOME.x + x, SEA_HOME.y + foe.by + 40, Math.PI / 2, spec.speed, 13, Math.max(0, foe.timer), 6);
    }
    if (voyage.wave) T.wave = { at: voyage.wave, y: voyage.wave.y, go: Math.max(0, voyage.wave.go - t), speed: VOYAGE_NIGHT.wave.speed[state.act - 1] };
  }
  if (moves) {
    for (const lane of moves.lanes) {
      if (lane.spin) T.spins.push({ lane, past: t - lane.go, w: lane.half + body, to: lane.end - t });
      else if (lane.run || !lane.on) T.bands.push({ x: lane.x, y: lane.y, dx: lane.dx, dy: lane.dy, len: lane.len, w: lane.half + body, from: lane.go - t - 0.06, to: lane.run ? lane.end - t : lane.go - t + 0.06 });
    }
    for (const arc of moves.arcs) T.arcs.push({ arc, go: arc.go - t, to: arc.end - t, w: arc.half + body });
    for (const cone of moves.cones) if (!cone.on) T.cones.push({ cone, at: cone.go - t });
    for (const ring of moves.rings) T.rings.push({ ring, go: ring.go - t, to: ring.end - t, w: ring.band / 2 + body * 0.6 });
  }
  gdFoes(state, T, body, shot);
  const run = state.stepRun;
  if (run && run.twisters) for (const tw of run.twisters) T.twisters.push({ tw, go: Math.max(0, tw.go - t), r: STEP_TWISTER.r + body });
  return T;
}

// t초 뒤 (x, y)에 있으면 가장 가까운 위험에서 얼마나 떨어져 있나(0보다 작으면 맞는다). GD_WIDE까지만 잰다
const GD_WIDE = 30;
function gdMargin(T, x, y, t) {
  let m = GD_WIDE;
  for (const s of T.shots) {
    if (t < s.from || t > s.to) continue;
    const go = t - s.from;
    const r = s.r + m;
    const dx = x - s.x - s.vx * go;
    const dy = y - s.y - s.vy * go;
    if (dx < r && dx > -r && dy < r && dy > -r && dx * dx + dy * dy < r * r) {
      if (T.sea && gdLee(s, x, y)) continue;
      m = Math.hypot(dx, dy) - s.r;
    }
  }
  for (const c of T.discs) if (t >= c.from && t <= c.to) m = Math.min(m, Math.hypot(x - c.x, y - c.y) - c.r);
  for (const b of T.bands) if (t >= b.from && t <= b.to) m = Math.min(m, distToSegment(x, y, b.x, b.y, b.x + b.dx * b.len, b.y + b.dy * b.len) - b.w);
  for (const a of T.arcs) {
    if (t < a.go - 0.05 || t > a.to) continue;
    arcAt(a.arc, clamp((t - a.go) / a.arc.run, 0, 1), gdAt);
    m = Math.min(m, Math.hypot(x - gdAt.x, y - gdAt.y) - a.w - 14);
  }
  for (const c of T.cones) {
    if (Math.abs(t - c.at) >= GD_STEP) continue;
    const { cone } = c;
    const d = Math.hypot(x - cone.x, y - cone.y);
    const off = Math.abs(wrapAngle(Math.atan2(y - cone.y, x - cone.x) - cone.a)) - cone.half;
    m = Math.min(m, Math.max(d - cone.r1, off * Math.max(40, d)) - PLAYER.hurtRadius * 0.8);
  }
  for (const q of T.rings) {
    if (t < q.go || t > q.to) continue;
    const { ring } = q;
    const past = ring.on ? t : t - q.go;
    const r = (ring.on ? ring.r : ring.r0) + ring.speed * past;
    const dx = x - ring.x;
    const dy = y - ring.y;
    const d = Math.hypot(dx, dy);
    const clear = Math.abs(d - r) - q.w;
    if (clear > m) continue;
    const a = Math.atan2(dy, dx) - ring.turn * past;
    let gap = -Infinity;
    for (const g of ring.gaps) gap = Math.max(gap, (ring.gap - Math.abs(wrapAngle(a - g))) * Math.max(40, d));
    m = Math.min(m, Math.max(clear, gap - PLAYER.hurtRadius * 0.4));
  }
  for (const s of T.spins) {
    const past = s.past + t;
    if (past < -0.05 || t > s.to) continue;
    const { lane } = s;
    const a = lane.a0 + lane.spin * (past < 0 ? 0 : past < 0.5 ? past * past : past - 0.25);
    const c = Math.cos(a);
    const n = Math.sin(a);
    m = Math.min(m, distToSegment(x, y, lane.x + c * (lane.r0 || 0), lane.y + n * (lane.r0 || 0), lane.x + c * lane.len, lane.y + n * lane.len) - s.w);
  }
  for (const w of T.twisters) {
    if (t < w.go) continue;
    twisterAt(w.tw, w.tw.s + STEP_TWISTER.speed * (t - w.go), gdAt);
    m = Math.min(m, Math.hypot(x - gdAt.x, y - gdAt.y) - w.r);
  }
  for (const b of T.bodies) m = Math.min(m, Math.hypot(x - b.x, (y - b.y) / (b.flat || 1)) - b.r);
  if (T.wave) {
    const wy = T.wave.y + T.wave.speed * Math.max(0, t - T.wave.go);
    if (Math.abs(y - wy) < VOYAGE_NIGHT.wave.thick + VOYAGE.boat.r) m = Math.min(m, waveSafe(T.wave.at, x, y, 26) ? 20 : waveSafe(T.wave.at, x, y, 12) ? 6 : -6);
  }
  return m;
}
// 지금 붉게 보이는 곳에서 얼마나 떨어져 있나. 때를 맞추면 안 맞는 자리라도 붉은 곳을 "여기"라고 가리키면 헷갈린다
function gdRed(T, x, y) {
  let m = GD_WIDE;
  for (const c of T.discs) m = Math.min(m, Math.hypot(x - c.x, y - c.y) - c.r);
  for (const b of T.bands) m = Math.min(m, distToSegment(x, y, b.x, b.y, b.x + b.dx * b.len, b.y + b.dy * b.len) - b.w);
  for (const a of T.arcs) for (let q = 0; q <= 1; q += 0.05) {
    arcAt(a.arc, q, gdAt);
    m = Math.min(m, Math.hypot(x - gdAt.x, y - gdAt.y) - a.w);
  }
  return m;
}
const gdShun = red => (red < 0 ? 260 : Math.max(0, 20 - red) * 4); // 붉은 곳 안이면 웬만해서는 고르지 않고, 고리가 붉은 곳에 걸치지 않게 조금 더 비킨다
// 거북 뒤: 아래로 밀려오는 물결은 등딱지에 막힌다
const gdLee = (s, x, y) => s.vy > 0 && Math.abs(s.vx) < 1 && s.y < SHELL_Y && y > SHELL_Y && Math.abs(s.x - SHELL_X) < SEA_SHELL.rx * 0.94;

const gdPace = state => (state.voyage ? boatSpeed(state) : PLAYER.speed);
// 갈 수 있는 자리인가
function gdRoom(state, x, y) {
  if (!state.voyage) return x > 34 && y > 44 && x < state.world.width - 34 && y < state.world.height - 34;
  const room = state.voyage.boss ? VOYAGE.duel : VOYAGE.room;
  if (Math.abs(x - SEA_HOME.x) > room.side - 8 || y < SEA_HOME.y - room.up + 8 || y > SEA_HOME.y + room.down - 8) return false;
  if (shellGap(x, y) < VOYAGE.boat.r + 6) return false;
  return !state.voyage.rocks.some(rock => Math.hypot(rock.x - x, rock.y - y) < (rock.r || 30) + 30);
}
// (x, y)로 곧장 가서 선다고 보고 { hit 처음 맞는 때(안 맞으면 Infinity), room 선 뒤에 가장 가까웠던 거리 }를 잰다
const gdTry = { hit: 0, room: 0 };
// 그 자리에 서 있으면 내내 괜찮은가(가는 길에 맞더라도 나가야 할 쪽은 알려 준다)
function gdCalm(T, x, y, from, ahead) {
  for (let t = from; t <= ahead; t += GD_STEP * 2) if (gdMargin(T, x, y, t) <= 1) return false;
  return true;
}
function gdWalk(state, T, x, y, ahead) {
  const { player } = state;
  const d = Math.hypot(x - player.x, y - player.y);
  const pace = gdPace(state);
  const ux = d > 0 ? (x - player.x) / d : 0;
  const uy = d > 0 ? (y - player.y) / d : 0;
  gdTry.hit = Infinity;
  gdTry.room = GD_WIDE;
  for (let t = GD_STEP; t <= ahead; t += GD_STEP) {
    const go = Math.min(d, pace * Math.max(0, t - GD_LAG));
    const px = player.x + ux * go;
    const py = player.y + uy * go;
    if (state.voyage && go < d && shellGap(px, py) < VOYAGE.boat.r) { gdTry.hit = -1; return gdTry; } // 거북에 막힌다
    const m = gdMargin(T, px, py, t);
    if (m <= 1) { gdTry.hit = t; gdTry.room = m; return gdTry; }
    if (go >= d && m < gdTry.room) gdTry.room = m;
  }
  return gdTry;
}
const gdCrowd = (state, x, y) => {
  let n = 0;
  for (const enemy of state.enemies) if (!enemy.dead && !enemy.midboss && !enemy.bossPart && !enemy.airborne && Math.abs(enemy.x - x) < 44 && Math.abs(enemy.y - y) < 44) n += 1;
  return Math.min(4, n) * 12;
};

// 회오리들이 앞으로 지나갈 길(붉은 띠)에서 얼마나 떨어져 있나
function gdPath(list, x, y) {
  let near = 1e9;
  for (const tw of list) {
    const at = (x - tw.ox) * tw.dx + (y - tw.oy) * tw.dy; // 바람 쪽으로 잰 자리. 길은 옆으로만 물결친다
    for (let s = Math.max(tw.s, at - 90); s <= Math.min(tw.len, at + 90); s += 20) {
      twisterAt(tw, s, gdAt);
      near = Math.min(near, Math.hypot(x - gdAt.x, y - gdAt.y));
    }
  }
  return near - STEP_TWISTER.r - PLAYER.hurtRadius;
}

// 가까우면서 넉넉한 자리. 끝까지 안전한 자리가 없으면 가장 늦게 맞는 자리
function gdSafe(state, g, ahead = GD_AHEAD) {
  const T = gdThreats(state);
  T.sea = Boolean(state.voyage);
  const { player } = state;
  // 지금 가리키는 곳이 아직 넉넉하면 그대로 둔다(표시가 이리저리 튀지 않게)
  if (g.spot && g.spot.kind === 'go') {
    const { hit, room } = gdWalk(state, T, g.spot.x, g.spot.y, ahead);
    if (hit === Infinity && room > Math.min(8, g.spot.room * 0.6) && gdRed(T, g.spot.x, g.spot.y) > Math.min(0, g.spot.red)) return g.spot;
  }
  const pace = gdPace(state);
  let best = null;
  let top = -Infinity;
  const look = (x, y, d) => {
    if (!gdRoom(state, x, y)) return;
    const { hit, room } = gdWalk(state, T, x, y, ahead);
    if (hit < 0) return;
    const sure = hit === Infinity;
    const red = gdRed(T, x, y);
    const on = d > 0 ? ((x - player.x) * player.vx + (y - player.y) * player.vy) / (d * pace) : 0; // 가던 쪽이면 손이 덜 바쁘다
    // 어디로 가도 늦었으면 끝까지 괜찮은 자리 가운데 가까운 곳(붉은 곳 한가운데에 서라고 하지 않는다)
    const score = (sure ? 1000 + Math.min(room, 18) * 9 - d : (gdCalm(T, x, y, Math.min(0.5, d / pace), ahead) ? 300 - d : 0) + hit * 30) + on * 16 + (sure && d === 0 && room > 8 ? 80 : 0) - gdCrowd(state, x, y) - gdShun(red) - (T.twisters.length && gdPath(state.stepRun.twisters, x, y) < 10 ? 150 : 0); // 지금 자리로 넉넉하면 그대로 서 있는다
    if (score > top) { top = score; best = { kind: 'go', x, y, sure, room, red }; }
  };
  look(player.x, player.y, 0);
  for (const r of GD_RINGS) for (let i = 0; i < 20; i++) {
    const a = (i / 20) * GD_TAU + r * 0.11;
    look(player.x + Math.cos(a) * r, player.y + Math.sin(a) * r, r);
  }
  return best;
}

// ── 자리가 정해져 있는 것 ──
function gdStone(state, g) {
  const boss = gdLast(state);
  if (!boss) return null;
  const { player } = state;
  // 돌진이 시작됐으면 방향은 이미 정해졌다
  if (boss.state !== 'walk' && g.spot) return g.spot;
  const T = gdThreats(state);
  let best = null;
  let near = Infinity;
  for (const stone of state.stones) {
    if (stone.broken) continue;
    const sy = stone.y + 10; // 보스가 부딪히는 자리(core/boss.js stoneOnPath)
    const dx = stone.x - boss.x;
    const dy = sy - boss.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 130) continue; // 보스가 석등 바로 앞이면 박을 틈이 없다
    const x = stone.x + (dx / d) * 62;
    const y = sy + (dy / d) * 62;
    const far = Math.hypot(x - player.x, y - player.y) + (g.spot && g.spot.stone === stone ? -60 : 0);
    if (far > 340 || distToSegment(boss.x, boss.y, player.x, player.y, x, y) < boss.radius + 34) continue; // 너무 멀거나 보스 곁을 지나야 한다
    if (far < near && gdRoom(state, x, y) && gdRed(T, x, y) >= 0) { near = far; best = { kind: 'go', x, y, stone }; }
  }
  return best;
}
// 뛰어올라 내리찍기: 그림자가 나보다 빨리 따라온다. 한쪽으로 계속 달리다가 자리가 굳으면 그대로 벗어난다
function gdLeap(state, g) {
  const { boss } = g;
  const { player } = state;
  if (boss.state === 'leapDrop') {
    if (!g.drop) { g.drop = true; g.spot = null; g.found = -1; }
    if (g.found < 0 || state.t - g.found >= 0.1) { g.found = state.t; g.spot = gdSafe(state, g); }
    return g.spot;
  }
  if (g.dir === undefined) {
    let top = -Infinity;
    const T = gdThreats(state);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * GD_TAU;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      let free = 0;
      while (free < 460 && gdRoom(state, player.x + dx * (free + 30), player.y + dy * (free + 30))) free += 30;
      let score = free + ((dx * player.vx + dy * player.vy) / PLAYER.speed) * 90 - gdCrowd(state, player.x + dx * 90, player.y + dy * 90);
      for (const d of [60, 120, 180]) if (gdRed(T, player.x + dx * d, player.y + dy * d) < 0) score -= 90;
      if (score > top) { top = score; g.dir = a; }
    }
  }
  return { kind: 'go', x: player.x + Math.cos(g.dir) * 120, y: player.y + Math.sin(g.dir) * 120, follow: true, run: true };
}
// 이무기의 빛줄기: 머리 바로 아래. 머리에 너무 가까우면 두 줄 사이가 좁다
function gdUnder(state, g) {
  const { boss } = g;
  const { player } = state;
  const T = gdThreats(state);
  let best = null;
  let near = Infinity;
  for (let y = boss.y + 205; y < SEA_HOME.y + VOYAGE.duel.down - 20; y += 18) {
    if (!gdRoom(state, boss.x, y)) continue;
    const far = Math.hypot(boss.x - player.x, y - player.y) + gdShun(gdRed(T, boss.x, y)); // 머리 아래라도 별이나 상어가 지나갈 데는 비켜서
    if (far < near) { near = far; best = { kind: 'go', x: boss.x, y }; }
  }
  return best;
}
// 조여 오는 몸: 도는 틈을 따라간다
function gdGap(state, g) {
  const ring = g.boss.sp && g.boss.sp.ring;
  if (!ring) return null;
  const { player } = state;
  const wait = ring.on ? 0 : Math.max(0, ring.go - state.t);
  const a = ring.gaps[0] + ring.turn * Math.max(0, 0.35 - wait);
  const r = clamp(Math.hypot(player.x - ring.x, player.y - ring.y), 150, 285);
  return { kind: 'go', x: ring.x + Math.cos(a) * r, y: ring.y + Math.sin(a) * r, follow: true };
}
// 도는 다리: 두 다리의 한가운데를 따라 함께 돈다
function gdWhirl(state) {
  const arms = state.moves ? state.moves.lanes.filter(lane => lane.spin && lane.kind === 'armWhirl') : [];
  if (!arms.length) return null;
  const { player } = state;
  const [arm] = arms;
  const at = Math.atan2(player.y - arm.y, player.x - arm.x);
  let best = null;
  let near = Infinity;
  for (const lane of arms) {
    const mid = lane.a + Math.PI / arms.length;
    const off = Math.abs(wrapAngle(mid - at));
    if (off < near) { near = off; best = mid; }
  }
  const a = best + arm.spin * (arm.on ? 0.3 : 0);
  const r = clamp(Math.hypot(player.x - arm.x, player.y - arm.y), 150, 230);
  return { kind: 'go', x: arm.x + Math.cos(a) * r, y: arm.y + Math.sin(a) * r, follow: true, turn: Math.sign(arm.spin), cx: arm.x, cy: arm.y };
}
// 가는 쪽에서 다리가 솟는다: 거북 둘레를 한쪽으로 계속 달린다
function gdRun(state, g) {
  const { player } = state;
  const a = Math.atan2(player.y - SHELL_Y, player.x - SHELL_X);
  if (!g.side) g.side = Math.sign(-Math.sin(a) * player.vx + Math.cos(a) * player.vy) || (player.x > SHELL_X ? -1 : 1);
  const r = clamp(Math.hypot(player.x - SHELL_X, player.y - SHELL_Y), 160, 215);
  const next = a + g.side * 0.78;
  return { kind: 'go', x: SHELL_X + Math.cos(next) * r, y: SHELL_Y + Math.sin(next) * r, follow: true, turn: g.side, cx: SHELL_X, cy: SHELL_Y };
}
// 회오리: 붉은 띠들 사이에서 가장 가까운 빈 곳
function gdAside(state, g) {
  const list = (state.stepRun && state.stepRun.twisters) || [];
  if (!list.length) return null;
  const { player } = state;
  const clear = (x, y) => gdPath(list, x, y);
  const T = gdThreats(state);
  if (g.spot && clear(g.spot.x, g.spot.y) > 14 && gdRed(T, g.spot.x, g.spot.y) >= 0 && Math.hypot(g.spot.x - player.x, g.spot.y - player.y) < 230) return g.spot;
  if (clear(player.x, player.y) > 20 && gdRed(T, player.x, player.y) >= 0) return { kind: 'go', x: player.x, y: player.y, sure: true };
  let best = null;
  let top = -Infinity;
  for (const r of GD_RINGS) for (let i = 0; i < 20; i++) {
    const a = (i / 20) * GD_TAU + r * 0.11;
    const x = player.x + Math.cos(a) * r;
    const y = player.y + Math.sin(a) * r;
    if (!gdRoom(state, x, y)) continue;
    const score = Math.min(26, clear(x, y)) * 9 - r - gdCrowd(state, x, y) - gdShun(gdRed(T, x, y));
    if (score > top) { top = score; best = { kind: 'go', x, y, sure: true }; }
  }
  return best;
}
// 큰 파도: 가까운 하얀 물길의 안쪽이나 거북 뒤
function gdLane(state, g) {
  const { player } = state;
  const wave = state.voyage && state.voyage.wave;
  if (!wave) return null;
  const pad = 26;
  if (waveSafe(wave, player.x, player.y, 18)) return { kind: 'go', x: player.x, y: player.y, sure: true, follow: true };
  const at = hole => { // 그 물길에서 나와 가장 가까운 자리
    if (hole !== 'lee') return { x: clamp(player.x, hole.x - hole.half + pad, hole.x + hole.half - pad), y: player.y };
    const y = Math.max(player.y, SHELL_Y + SEA_SHELL.ry + 40);
    const half = Math.max(0, waveLee(y) - pad);
    return { x: clamp(player.x, SEA_HOME.x - half, SEA_HOME.x + half), y };
  };
  const way = ({ x, y }) => { // 거북을 뚫고 갈 수는 없다
    if (!gdRoom(state, x, y)) return Infinity;
    for (let q = 0.1; q < 1; q += 0.1) if (shellGap(player.x + (x - player.x) * q, player.y + (y - player.y) * q) < VOYAGE.boat.r) return Infinity;
    return Math.hypot(x - player.x, y - player.y);
  };
  if (!g.hole || way(at(g.hole)) === Infinity) {
    let near = Infinity;
    g.hole = null;
    for (const hole of ['lee', ...wave.holes]) {
      const far = way(at(hole));
      if (far < near) { near = far; g.hole = hole; }
    }
  }
  return g.hole ? { kind: 'go', ...at(g.hole), sure: true, follow: true } : null;
}
function gdPiece(state, g) {
  const pieces = (state.stepRun && state.stepRun.pieces) || [];
  if (g.piece && pieces.includes(g.piece)) return { kind: 'go', x: g.piece.x, y: g.piece.y, follow: true };
  if (g.piece) return null;
  let near = 260;
  for (const piece of pieces) {
    const d = Math.hypot(piece.x - state.player.x, piece.y - state.player.y);
    if (d < near) { near = d; g.piece = piece; }
  }
  return g.piece ? { kind: 'go', x: g.piece.x, y: g.piece.y, follow: true } : null;
}
const gdHit = spots => (spots.length ? { kind: 'hit', spots } : null);
const GD_FIND = Object.freeze({
  // own = 금빛 고리와 화살표를 이미 달고 있는 것(voyageBossFx.goldMark). 글과 길만 더한다
  grip: (state, g) => gdHit(gdParts(g).map(part => ({ x: part.x, y: part.y - 34, r: 46, own: true }))),
  wrap: (state, g) => gdHit(gdParts(g).map(part => ({ x: part.x, y: part.y - 26, r: 27, own: true }))),
  eggs: state => gdHit(gdEggs(state).map(egg => ({ x: egg.x, y: egg.y - 14, r: 26 }))),
  lunge: (state, g) => gdHit([{ x: g.boss.x, y: g.boss.y - 180, r: 62, own: true }]),
  stun: (state, g) => gdHit([{ x: g.boss.x, y: g.boss.y - 60, r: 78 }]),
  aim: (state, g) => gdHit([{ x: g.boss.x, y: g.boss.y - 60, r: 78 }]),
  stone: gdStone,
  leap: gdLeap,
  beams: gdUnder,
  coil: gdGap,
  whirl: gdWhirl,
  pillars: gdRun,
  pieceLand: gdPiece,
  pieceSea: gdPiece,
  wave: gdLane,
  twister: gdAside,
});

export function guideSpot(state, g) {
  const { mark } = GUIDE[g.id];
  if (!mark) return null;
  const find = GD_FIND[g.id];
  // 자리가 정해진 것은 날마다, 찾아야 하는 것은 0.1초마다
  if (mark === 'self') g.spot = g.spot || { kind: 'self' };
  else if (find) g.spot = find(state, g);
  else if (state.t - g.found >= 0.1 || g.found < 0) {
    g.found = state.t;
    g.spot = gdSafe(state, g);
  }
  return g.spot;
}
// 이 까닭으로 맞았다면 어느 안내를 다시 보여 줘야 하나
export const guideFor = (id, cause) => GUIDE[id].cause.includes(cause);
