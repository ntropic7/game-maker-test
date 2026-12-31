// 도담(설치): 직접 쏘지 않는다. v0.19 「멈추면 뚝딱」(오너 v0.18: 직접 눌러 설치할지는 PM이 정한다 → 버튼을 늘리지 않고 "어디에 설지"를 고르게):
//  - 포탑·토템·허수아비는 엄지를 떼고 멈춰 서야 세운다. 입력이 작고(0.15 미만) 실제 속도가 느린(25 미만) 상태가 0.3초 이어지면 멈춤,
//    그러면 발밑 망치 고리가 0.35초에 차고 준비된 설치물 하나를 세운다(뚝딱). 계속 서 있으면 다음 준비된 것을 0.35초 뒤에 세운다.
//  - 설치물마다 쿨다운이 돌고 다 돌면 1개가 준비된다(쌓이지 않는다). 오래 기다린 것부터(같으면 포탑 → 토템 → 허수아비).
//  - 같은 종류 설치물 간격(spacing) 안에 서서 세우면 새로 세우지 않고 그 설치물을 고쳐 세운다(수명을 처음으로, 반짝임).
//  - 지뢰는 걷는 동안(속도 60 이상)만 쿨다운마다 발밑에 떨군다. 가까이 온 적은 망치로 밀어낸다.
// 허수아비: 둘레 적(빛갉이 포함, 보스 제외)이 허수아비를 노린다(enemies.js가 tauntAt으로 묻는다). 닿은 적이 체력을 깎고, 끝나면 불타며 터진다.
//  v0.21 3차(Core-W): 허수아비를 도담에게서 70·130 떨어진 곳(적이 몰린 쪽)에 세워 봤지만 봉인 둘을 푼 도담이 오히려 더 약해졌다
//  (중반 새벽 45% → 30%·10%, 20시드). 곁에 서야 끌어모은 적이 포탑·토템 사정거리 안에 머문다. 자리는 그대로 둔다.
//  허수아비 구하기(v0.21 3차): 도담이 맞은 순간 허수아비가 준비돼 있으면 멈추지 않아도 도담 곁에 저절로 선다(scarecrowRescue).
// 화염 토템: v0.21 3차(Core-W) 토템 불길 안(반경)에 선 포탑은 더 빨리 쏘고(turretBoost) 수명이 줄지 않는다. 포탑을 품은 토템도 수명이 줄지 않는다(서로 지킨다).
// 왜(봉인 A/B): 봉인을 풀면 카드가 무기 셋·넷에 나뉘어 불새 포탑(수명 무한) 진화가 늦거나 빠진다. 3막에는 둘러싸여 멈춰 세울 틈이 없어서
//   진화 못 한 포탑이 수명에 다 무너지고 도담이 쓰러졌다(허수아비만 푼 판: 불새 없는 9판이 모두 쓰러짐). 토템과 포탑은 서로 붙잡아 두고,
//   허수아비는 멈추지 않아도 맞는 순간 나서서 3막에도 일을 한다.
// 진화: 불새 포탑 · 연쇄 지뢰 · 봉화대 · 도깨비 허수아비. 장비 배율은 items.gearMult(피해·범위·재사용·지속).
// 수치는 config.js BUILDER · WEAPON_EVOLVE. 설계: docs/design/afterlight-v018-roster.md §1, afterlight-v019-stage1.md §3.3
// v0.21(Core-W): 설치물 5단계(포탑 세 발·지뢰 큰 불·토템 다섯·허수아비 셋) + 전설 불꽃 요새(fireTower, legend.js: 멈춘 지 1.5초면 세운다).
import { BUILDER, WEAPON_EVOLVE, WEAPON_FORMS } from './config.js';
import { dist2 } from './math.js';
import { tlBig, tlCrowd } from './toolBase.js';
import { emit, showRuleTip } from './run.js';
import { damageEnemy, damageBoss } from './damage.js';
import { weaponLevel, byLevel } from './weapons.js';
import { forgeMore, forgePace, forgeSize, gearMult, isEvolved, isFormB, itemLevel, metaMult, metaAdd } from './items.js';
import { weaponPower, weaponHaste } from './items.js';
import { KIT_BUILD_EVERY, KIT_BUILD_WALK, KIT_CROW, KIT_HAMMER, KIT_SPLIT_PIERCE, evoSpec, fuseExtra, fusedEl, hammerShare } from './kit.js';
import { castArea } from './casts.js';
import { updateFireTower, fireTowerHud } from './legend.js';
import { fireShell, scatterBomblets, swirlTotem, walkScarecrow } from './evoForms.js';

const buildQuery = [];
// 멈춰 서서 세우는 설치물(준비 시각이 같으면 이 순서)
const STAND_KINDS = Object.freeze(['turret', 'totem', 'scarecrow']);
const BUILD_KINDS = Object.freeze(['turret', 'mine', 'totem', 'scarecrow']);
const BUILD_LIST_KEY = Object.freeze({ turret: 'turrets', mine: 'mines', totem: 'totems', scarecrow: 'scarecrows' });
// 첫 안내(프로필당 한 번, 키 builderStill). 문체: 짧은 반말 명령 + 도담의 의성어
// 하라는 말만 띄운다. 칭찬("뚝딱!")은 처음 세울 때 캔버스 글자가 맡는다(새 문장 §11)
const BUILDER_STILL_TIP = '멈추면 포탑을 더 빨리 세웁니다';
// 허수아비 구하기 첫 안내(작가가 다듬을 자리 표시 문장)
const SCARECROW_RESCUE_TIP = '';

export function setupBuilder(state) {
  state.builds = {
    turrets: [], // {id, x, y, until(진화하면 Infinity), cd, aim, evolved?, glowUntil?, repairedAt?}
    mines: [], // {id, x, y, armAt, chainAt?}
    totems: [], // {id, x, y, until, pulseAt, evolved, repairedAt?}
    scarecrows: [], // v0.19 {id, x, y, until, hp, maxHp, taunt, evolved, touching, repairedAt?}
    fires: [], // 불 {x, y, until, tick, r, dps, cause('fire' | 'scarecrow'), kind('mine' | 'ring')}
    afterBursts: [], // 도깨비 허수아비의 두 번째 터짐 {id, x, y, at, level}
    cds: { turret: BUILDER.turret.firstAt, mine: BUILDER.mine.firstAt, totem: BUILDER.totem.firstAt, scarecrow: BUILDER.scarecrow.firstAt },
    readyAt: { turret: null, totem: null, scarecrow: null }, // 준비된 시각(null = 아직)
    ready: [], // 준비된 설치물 종류(먼저 준비된 순). 아트가 도담 머리 위 아이콘으로 띄운다
    still: 0, // 멈춰 선 시간(초)
    charge: null, // 망치 고리 { k: 0~1, kind }
    hammerCd: 0,
    nextId: 1,
    built: 0, // 멈춰 서서 세운 수(첫 안내·첫 빛남)
    tipShown: false,
    wasHurt: false, // v0.21 3차 허수아비 구하기: 지난 틱에 맞은 상태였나(맞은 순간만 잡는다)
  };
  // 포탑 처치는 탄 원인(byCause.turret · 불새 phoenix)으로 센다(combat.updateShots). 여기엔 지뢰·토템·허수아비·망치·불을 둔다.
  state.stats.exp = { id: 'builder', turrets: 0, mines: 0, mineBooms: 0, mineKills: 0, totems: 0, totemKills: 0, hammerHits: 0, hammerKills: 0, fireKills: 0, scarecrows: 0, scarecrowBursts: 0, scarecrowKills: 0, scarecrowRescues: 0, repairs: 0, stillBuilds: 0 };
}

// 설치 쿨다운 배율: 줄 1명마다 −4%(최대 −40%), 용감한 주민이면 −6%/−8%(최대 −50%), 그리고 등잔 기름(재사용 장비)
function buildScale(state) {
  const brave = itemLevel(state, 'brave');
  const per = brave ? byLevel(BUILDER.bravePerVillager, brave) : BUILDER.buildPerVillager;
  const cap = brave ? BUILDER.braveVillagerMax : BUILDER.buildVillagerMax;
  // v0.21 도담 특기 손빠름(dodamReady): 다시 세우기(재설치) 대기에도 곱한다
  return (1 - Math.min(cap, per * state.line.length)) * gearMult(state, 'cooldown') * metaMult(state, 'dodamReady');
}

// input: 이번 틱 엄지 입력(sim.stepNight가 넘긴다). 멈춤 판정에 쓴다.
export function updateBuilder(state, dt, input = null) {
  const builds = state.builds;
  if (!builds) return;
  const live = state.phase === 'playing';
  if (live) {
    tickBuildCooldowns(state, dt);
    scarecrowRescue(state);
    standBuild(state, dt, input);
    dropMines(state);
    hammer(state, dt);
  }
  updateTurrets(state, dt, live);
  if (live) {
    updateMines(state);
    updateTotems(state, dt);
    updateScarecrows(state, dt);
    updateFires(state, dt);
  }
  // v0.21 전설 불꽃 요새: 멈춘 시간(still)을 넘긴다. 단계가 없으면 서 있던 요새만 마저 정리한다
  updateFireTower(state, dt, builds.still);
}

function placeOk(list, x, y, spacing) {
  for (const item of list) if (dist2(item.x, item.y, x, y) < spacing * spacing) return false;
  return true;
}

// 간격 안 가장 가까운 같은 종류 설치물(없으면 null)
function nearestOwn(list, x, y, spacing) {
  let best = null;
  let bestD2 = spacing * spacing;
  for (const item of list) {
    const d2 = dist2(item.x, item.y, x, y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = item;
    }
  }
  return best;
}

// 쿨다운: 무기를 가진 동안만 돈다. 다 돌면 0에 멈추고 1개가 준비된다(쌓이지 않는다).
// v0.22 설치 준비(지뢰 포함)는 빛을 머금은 동안 dt ÷ INFUSION.cooldown씩 돈다(대기 × 0.8). 틱마다 보니 머금기 전에 시작한 대기도
// 머금은 동안만 빨라지고, 머금는 동안 세운 설치물의 대기가 머금기 뒤까지 짧게 남지 않는다(긴 허수아비 대기 18초에서 차이가 크다).
function tickBuildCooldowns(state, dt) {
  const builds = state.builds;
  const elapsed = dt / weaponHaste(state);
  for (const kind of BUILD_KINDS) {
    if (!weaponLevel(state, kind)) continue;
    if (builds.cds[kind] === undefined) builds.cds[kind] = BUILDER[kind].firstAt ?? 1;
    if (builds.cds[kind] > 0) builds.cds[kind] -= elapsed;
    if (builds.cds[kind] > 0) continue;
    builds.cds[kind] = 0;
    if (kind !== 'mine' && builds.readyAt[kind] == null) builds.readyAt[kind] = state.t;
  }
  refreshReady(builds);
}

function refreshReady(builds) {
  builds.ready.length = 0;
  for (const kind of STAND_KINDS) if (builds.readyAt[kind] != null) builds.ready.push(kind);
  builds.ready.sort((a, b) => builds.readyAt[a] - builds.readyAt[b] || STAND_KINDS.indexOf(a) - STAND_KINDS.indexOf(b));
}

// 멈춤 → 망치 고리 → 뚝딱
function standBuild(state, dt, input) {
  const builds = state.builds;
  const spec = BUILDER.still;
  const { player } = state;
  const magnitude = input ? Math.hypot(input.x || 0, input.y || 0) : 0;
  if (magnitude < spec.input && Math.hypot(player.vx, player.vy) < spec.speed) builds.still += dt;
  else {
    builds.still = 0;
    builds.charge = null; // 움직이면 고리가 풀린다
  }
  firstStillTip(state);
  if (builds.charge && !builds.ready.includes(builds.charge.kind)) builds.charge = null;
  // v0.21 도담 특기 손빠름(dodamReady): 멈춰 선 뒤 세우기까지(멈춤 판정 hold + 망치 고리 charge)도 그 배율만큼 짧다
  const ready = metaMult(state, 'dodamReady');
  // v0.31 걷는 중에도 세운다(멈추면 더 빨리): 기다린 지 오래된 것부터 발밑에
  if (state.draft && !builds.charge && builds.ready.length && state.t - builds.readyAt[builds.ready[0]] >= KIT_BUILD_WALK * ready) {
    raiseBuild(state, builds.ready[0], false);
    return;
  }
  if (builds.still < spec.hold * ready || !builds.ready.length) return;
  if (!builds.charge) {
    startCharge(state);
    return;
  }
  builds.charge.k = Math.min(1, builds.charge.k + dt / (spec.charge * ready));
  if (builds.charge.k < 1 - 1e-6) return;
  const kind = builds.charge.kind;
  builds.charge = null;
  raiseBuild(state, kind);
  // 계속 서 있으면 다음 준비된 것의 고리를 바로 시작한다(뚝딱 사이가 꼭 charge초)
  if (builds.ready.length) startCharge(state);
}

function startCharge(state) {
  const builds = state.builds;
  const { player } = state;
  builds.charge = { k: 0, kind: builds.ready[0] };
  emit(state, 'buildCharge', { kind: builds.charge.kind, x: Math.round(player.x), y: Math.round(player.y) });
}

// 첫 안내: 처음 준비된 설치물이 생기면 "손을 떼고 멈춰 봐"(tipUntil초까지, 처음 세우면 곧 내린다)
function firstStillTip(state) {
  const builds = state.builds;
  if (builds.tipShown || builds.built > 0 || !builds.ready.length || state.t > BUILDER.still.tipUntil) return;
  builds.tipShown = true;
  showRuleTip(state, 'builderStill', BUILDER_STILL_TIP, Math.max(2.4, BUILDER.still.tipUntil - state.t), null, 'info');
}

// 망치 고리가 찼다: 같은 종류 간격 안이면 고쳐 세우고, 아니면 발밑에 새로 세운다. 어느 쪽이든 준비 1개를 쓴다.
// still = false: 멈춰 세운 것이 아니다(허수아비 구하기). 멈춰 세운 수·첫 안내·첫 빛남에 넣지 않는다
function raiseBuild(state, kind, still = true) {
  const builds = state.builds;
  const { player } = state;
  const level = weaponLevel(state, kind);
  if (!level) return;
  const list = builds[BUILD_LIST_KEY[kind]];
  const near = nearestOwn(list, player.x, player.y, BUILDER[kind].spacing || 40);
  builds.cds[kind] = byLevel(BUILDER[kind].every, level) * buildScale(state) * (kind === 'scarecrow' && crowEager(state) ? KIT_CROW.every : (state.draft && KIT_BUILD_EVERY[kind]) || 1) * forgePace(state, kind);
  builds.readyAt[kind] = null;
  refreshReady(builds);
  if (still) {
    builds.built += 1;
    state.stats.exp.stillBuilds += 1;
  }
  if (still && builds.built === 1 && state.tip && state.tip.text === BUILDER_STILL_TIP) state.tip.until = Math.min(state.tip.until, state.t + 1.2); // 연습 성공: 안내를 곧 내린다
  // v0.36 철갑병은 고쳐 세우지 않는다: 곁에 선 헌 것이 그 자리에서 터지고 새것이 선다(제자리에 서 있으면 영영 안 터졌다)
  const swap = near && state.draft && kind === 'scarecrow';
  if (swap) {
    list.splice(list.indexOf(near), 1);
    burstScarecrow(state, near, level);
  }
  if (near && !swap) repairBuild(state, kind, near, level);
  else {
    // 멈춰 세운 설치물이 모두 발밑 한 점에 겹치지 않게 종류마다 살짝 비켜 세운다(포탑 뒤, 토템 왼쪽 앞, 허수아비 오른쪽 앞. Art-2 제안)
    const off = BUILD_OFFSET[kind] || BUILD_OFFSET.turret;
    const dive = kind === 'scarecrow' && crowEager(state) ? tlCrowd(state, player.x, player.y, KIT_CROW.look, crowBlast(state, level)) : null; // 떼 한가운데로 뛰어든다
    const x = Math.round(Math.max(20, Math.min(state.world.width - 20, dive ? dive.x : player.x + off[0])));
    const y = Math.round(Math.max(30, Math.min(state.world.height - 16, dive ? dive.y : player.y + off[1])));
    placeBuild(state, kind, level, x, y, still && builds.built === 1);
  }
}

// v0.21 3차(Core-W) 허수아비 구하기: 도담이 맞은 순간(player.hurt가 0에서 올라간 틱) 허수아비가 준비돼 있으면 멈추지 않아도 도담 곁에
// 저절로 선다(쿨다운은 멈춰 세운 것과 같이 처음부터). 때린 적 떼를 허수아비가 끌어가 도담이 빠져나갈 틈이 생긴다.
// 왜: 허수아비는 멈춰야 서는데 3막에는 둘러싸여 멈출 틈이 없다. 그래서 허수아비를 푼 판이 안 푼 판보다 약했다(중반 허수아비만 60% · 안 풂 73%,
// 40시드). 맞을 때 나서게 하니 허수아비만 90% · 봉인 둘 90%(40시드). 하트를 대신 맞아 주는 방패로도 재 봤지만 봉인 둘 100%·잃은 하트 중앙 2로
// 너무 셌고, 하트 3 이하일 때만 나서게 해도 세기가 같았다(20시드 95%).
function scarecrowRescue(state) {
  const builds = state.builds;
  const { player } = state;
  const hurt = player.hurt > 0;
  const hit = hurt && !builds.wasHurt;
  builds.wasHurt = hurt;
  if (!hit || !weaponLevel(state, 'scarecrow') || builds.readyAt.scarecrow == null) return;
  raiseBuild(state, 'scarecrow', false);
  state.stats.exp.scarecrowRescues += 1;
  emit(state, 'scarecrowRescue', { x: Math.round(player.x), y: Math.round(player.y) }); // 아트·소리: 허수아비가 튀어나온다
  showRuleTip(state, 'scarecrowRescue', SCARECROW_RESCUE_TIP, 2.4);
}

const BUILD_OFFSET = Object.freeze({ turret: Object.freeze([0, -10]), totem: Object.freeze([-24, 8]), scarecrow: Object.freeze([24, 8]) });

function turretUntil(state, level) {
  if (isEvolved(state, 'turret') || isFormB(state, 'turret')) return Infinity; // 대포 포탑도 · 불새 포탑: 수명 무한(넘치면 가장 오래된 것이 빠진다)
  return state.t + byLevel(BUILDER.turret.life, level) * buildLifeScale(state);
}

function totemLife(state) {
  const long = isEvolved(state, 'totem') ? WEAPON_EVOLVE.totem.lifeMult : isFormB(state, 'totem') ? WEAPON_FORMS.totem.lifeMult : 1;
  return BUILDER.totem.life * long * buildLifeScale(state);
}

// v0.36 뭍의 철갑병(진화 전): 짧게 서고, 떼가 모이면 바로 터진다(kit.js KIT_CROW)
const crowEager = state => Boolean(state.draft) && !state.voyage && !isFormB(state, 'scarecrow');
function scarecrowLife(state, level) {
  return (byLevel(BUILDER.scarecrow.life, level) * (crowEager(state) ? KIT_CROW.life : 1) + (isFormB(state, 'scarecrow') ? WEAPON_FORMS.scarecrow.lifeAdd : 0)) * buildLifeScale(state);
}
function scarecrowHp(state, level) {
  return byLevel(BUILDER.scarecrow.hp, level) * (isFormB(state, 'scarecrow') ? WEAPON_FORMS.scarecrow.hpMult : 1);
}

// 설치물 지속 배율: 긴 심지(지속 장비) × v0.21 도담 특기 튼튼한 설치(dodamLife)
function buildLifeScale(state) {
  return gearMult(state, 'duration') * metaMult(state, 'dodamLife');
}

function scarecrowTaunt(state, level) {
  return (isEvolved(state, 'scarecrow') ? WEAPON_EVOLVE.scarecrow.taunt : byLevel(BUILDER.scarecrow.taunt, level) * (crowEager(state) ? byLevel(KIT_CROW.taunt, level) : 1)) * gearMult(state, 'area') * forgeSize(state, 'scarecrow');
}

function buildMax(state, kind, level) {
  const max = byLevel(BUILDER[kind].max, level);
  // v0.21 도담 특기 하나 더(dodamExtra): 1단계 포탑 최대 +1, 2단계 토템·지뢰 최대 +1
  const extra = metaAdd(state, 'dodamExtra');
  // v0.28 지뢰는 함께 쓰는 무기라 따로다(tools.js). 2단계는 토템 · 허수아비
  const second = state.draft ? kind === 'totem' || kind === 'scarecrow' : kind === 'totem' || kind === 'mine';
  const bonus = kind === 'turret' ? (extra >= 1 ? 1 : 0) : second ? (extra >= 2 ? 1 : 0) : 0;
  return (kind === 'turret' && isEvolved(state, 'turret') ? max + WEAPON_EVOLVE.turret.maxAdd : max) + bonus + fuseExtra(state, kind, 'max', 0) + forgeMore(state, kind); // v0.28 진화하면 하나 더
}

// 고쳐 세우기: 수명을 처음으로(허수아비는 체력도), repairedAt으로 반짝인다
function repairBuild(state, kind, item, level) {
  if (kind === 'turret') item.until = turretUntil(state, level);
  else if (kind === 'totem') item.until = state.t + totemLife(state);
  else if (kind === 'scarecrow') {
    item.until = state.t + scarecrowLife(state, level);
    item.maxHp = scarecrowHp(state, level);
    item.hp = item.maxHp;
  }
  item.repairedAt = state.t;
  state.stats.exp.repairs += 1;
  emit(state, 'buildRepair', { kind, id: item.id, x: item.x, y: item.y });
}

// 발밑에 새로 세운다. 종류별 최대를 넘으면 가장 오래된 것부터 빠진다(허수아비는 빠질 때 터진다).
function placeBuild(state, kind, level, x, y, first = false) {
  const builds = state.builds;
  const exp = state.stats.exp;
  const list = builds[BUILD_LIST_KEY[kind]];
  const id = builds.nextId++;
  let item;
  if (kind === 'turret') {
    item = { id, x, y, until: turretUntil(state, level), cd: 0.25, aim: -Math.PI / 2 };
    if (isEvolved(state, 'turret')) item.evolved = true;
    exp.turrets += 1;
  } else if (kind === 'mine') {
    item = { id, x, y, armAt: state.t + BUILDER.mine.arm };
    exp.mines += 1;
  } else if (kind === 'totem') {
    item = { id, x, y, until: state.t + totemLife(state), pulseAt: state.t + 0.4, evolved: isEvolved(state, 'totem') };
    if (isFormB(state, 'totem')) item.swirl = 1; // 이미 두 배로 센 수명을 진화 덤으로 또 늘리지 않게(반지름은 swirlTotem이 채운다)
    exp.totems += 1;
  } else {
    const hp = scarecrowHp(state, level);
    item = { id, x, y, until: state.t + scarecrowLife(state, level), hp, maxHp: hp, taunt: scarecrowTaunt(state, level), evolved: isEvolved(state, 'scarecrow'), touching: 0, bornAt: state.t };
    exp.scarecrows += 1;
  }
  if (first) item.glowUntil = state.t + BUILDER.still.firstGlow; // 연습 성공: 첫 설치물이 2초 동안 크게 빛난다(아트)
  list.push(item);
  const max = buildMax(state, kind, level);
  while (list.length > max) {
    const old = list.shift();
    if (kind === 'scarecrow') burstScarecrow(state, old, level);
    else emit(state, 'buildGone', { kind, id: old.id, x: old.x, y: old.y });
  }
  emit(state, 'buildPlaced', first ? { kind, id, x, y, first: true } : { kind, id, x, y });
  if (kind === 'scarecrow') emit(state, 'scarecrowPlaced', { id, x, y, taunt: item.taunt, evolved: item.evolved });
}

// 지뢰: 걷는 동안(속도 mineWalkSpeed 이상)만, 쿨다운이 다 돌았고 발밑 간격 안에 지뢰가 없으면 떨군다
function dropMines(state) {
  const builds = state.builds;
  const level = weaponLevel(state, 'mine');
  if (!level || builds.cds.mine > 0) return;
  const { player } = state;
  if (Math.hypot(player.vx, player.vy) < BUILDER.mineWalkSpeed) return;
  if (!placeOk(builds.mines, player.x, player.y, BUILDER.mine.spacing)) return;
  builds.cds.mine = byLevel(BUILDER.mine.every, level) * buildScale(state);
  placeBuild(state, 'mine', level, Math.round(player.x), Math.round(player.y));
}

// 망치: 적이 30 안에 오면 40 안의 적을 밀어내며 때린다(0.7초에 1번). 장비: 피해·범위(휘두르는 범위)·재사용
function hammer(state, dt) {
  const builds = state.builds;
  const spec = state.draft ? KIT_HAMMER : BUILDER.hammer;
  builds.hammerCd = Math.max(0, builds.hammerCd - dt);
  if (builds.hammerCd > 0) return;
  const { player } = state;
  const radius = spec.radius * gearMult(state, 'area');
  let near = false;
  const around = state.grid.query(player.x, player.y, radius + 60, buildQuery);
  for (const enemy of around) {
    if (enemy.dead || enemy.practice) continue;
    const reach = spec.trigger + enemy.radius;
    if (dist2(enemy.x, enemy.y, player.x, player.y) < reach * reach) {
      near = true;
      break;
    }
  }
  if (!near) return;
  builds.hammerCd = spec.cooldown * gearMult(state, 'cooldown');
  // v0.31 줍는 판에서는 망치도 포탑 단계만큼 세진다: 처음 값 그대로라 뒤로 갈수록 밀어내기만 했다(한 판 3,000마리 가운데 40마리)
  const damage = BUILDER.hammer.damage * gearMult(state, 'damage') * (state.draft ? weaponPower(state, 'turret') * hammerShare(state) : 1);
  let hits = 0;
  const exp = state.stats.exp;
  for (const enemy of around) {
    if (enemy.dead || enemy.practice) continue;
    const reach = radius + enemy.radius;
    const d2 = dist2(enemy.x, enemy.y, player.x, player.y);
    if (d2 > reach * reach) continue;
    const d = Math.sqrt(d2) || 1;
    hits++;
    if (damageEnemy(state, enemy, damage, 'hammer', (enemy.x - player.x) / d, (enemy.y - player.y) / d, 0)) exp.hammerKills += 1;
    else {
      enemy.kvx = ((enemy.x - player.x) / d) * spec.knock;
      enemy.kvy = ((enemy.y - player.y) / d) * spec.knock;
    }
  }
  exp.hammerHits += hits;
  emit(state, 'hammer', { x: player.x, y: player.y, hits, r: radius });
}

function buildTarget(state, x, y, range) {
  let best = null;
  let bestD2 = range * range;
  for (const enemy of state.grid.query(x, y, range, buildQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const d2 = dist2(enemy.x, enemy.y, x, y);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = enemy;
    }
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y - 30, x, y) < bestD2) best = boss;
  return best;
}

// 원 안 적(+ 보스) 모두에게 피해. 반환: 쓰러뜨린 수
function buildBlast(state, x, y, r, damage, cause) {
  let kills = 0;
  for (const enemy of state.grid.query(x, y, r + 24, buildQuery)) {
    if (enemy.dead || enemy.practice) continue;
    const reach = r + enemy.radius * 0.5;
    if (dist2(enemy.x, enemy.y, x, y) > reach * reach) continue;
    if (damageEnemy(state, enemy, damage, cause, 0, 0, 0)) kills++;
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, x, y) < (r + boss.radius) ** 2) damageBoss(state, damage, 'loop', cause);
  return kills;
}

// 포탑: 230 안 가장 가까운 적을 쏜다. 불새 포탑(진화)은 꿰뚫는 불새 탄(from 'phoenix'), 수명 무한
function updateTurrets(state, dt, live) {
  const builds = state.builds;
  const spec = BUILDER.turret;
  const evo = WEAPON_EVOLVE.turret;
  const level = weaponLevel(state, 'turret') || 1;
  const evolved = isEvolved(state, 'turret');
  const cannon = isFormB(state, 'turret'); // v0.27 대포 포탑
  // v0.22 포탑 연사 간격 × weaponHaste(머금은 동안 0.8), 탄 피해 × weaponPower(기본 낮춤·★·머금기. 쏘는 순간 값이 탄에 실린다)
  const fire = byLevel(spec.fire, level) * gearMult(state, 'cooldown') * weaponHaste(state) * forgePace(state, 'turret');
  const damage = (evolved ? evo.damage : spec.damage) * gearMult(state, 'damage') * weaponPower(state, 'turret');
  // v0.21 3차: 토템 불길 안의 포탑은 쏘는 간격 × totem.turretBoost(토템이 없으면 그대로)
  const boostR = builds.totems.length ? totemRadius(state) : 0;
  for (let i = builds.turrets.length - 1; i >= 0; i--) {
    const turret = builds.turrets[i];
    if ((evolved || cannon) && turret.until !== Infinity) {
      // 진화한 순간 서 있던 포탑도 불새 포탑(대포 포탑)이 된다
      turret.until = Infinity;
      if (evolved) turret.evolved = true;
    }
    if (cannon) turret.cannon = true; // 그림
    // v0.21 3차: 토템 불길 안 포탑은 불씨를 받아 더 빨리 쏘고(turretBoost) 토템이 서 있는 동안 수명이 줄지 않는다. 토템이 포탑 무리를 지켜
    // 봉인(토템)을 풀어 포탑 진화가 늦어도 3막에 포탑이 다 무너지지 않게 한다(토템만 푼 중반: QA 50% → 83%, 40시드)
    turret.boosted = boostR > 0 && builds.totems.some(totem => dist2(totem.x, totem.y, turret.x, turret.y) <= boostR * boostR); // 아트: 불씨가 지펴진 포탑
    if (turret.boosted && live && turret.until !== Infinity) turret.until += dt;
    if (state.t >= turret.until) {
      builds.turrets.splice(i, 1);
      emit(state, 'buildGone', { kind: 'turret', id: turret.id, x: turret.x, y: turret.y });
      continue;
    }
    if (!live) continue;
    turret.cd -= dt;
    if (turret.cd > 0) continue;
    if (cannon) {
      turret.cd = (fireShell(state, turret) || 0.2) * (turret.boosted ? BUILDER.totem.turretBoost : 1);
      continue;
    }
    const target = buildTarget(state, turret.x, turret.y - 14, spec.range);
    if (!target) {
      turret.cd = 0.15;
      continue;
    }
    turret.cd = fire * (turret.boosted ? BUILDER.totem.turretBoost : 1);
    const ty = target.kind === 'boss' || target.midboss ? target.y - 30 : target.y;
    const aim = Math.atan2(ty - (turret.y - 14), target.x - turret.x);
    turret.aim = aim;
    const shots = byLevel(spec.shots, level);
    for (let s = 0; s < shots; s++) {
      // 두 발은 ±0.06, v0.21 5단계 세 발은 −0.12 · 0 · +0.12(가운데를 기준으로 0.12 간격)
      const a = aim + (s - (shots - 1) / 2) * 0.12;
      state.shots.push({ x: turret.x + Math.cos(a) * 12, y: turret.y - 14 + Math.sin(a) * 12, vx: Math.cos(a) * spec.shotSpeed, vy: Math.sin(a) * spec.shotSpeed, life: spec.range / spec.shotSpeed + 0.15, damage, from: evolved ? 'phoenix' : 'turret', r: evolved ? evo.shotR : 5 * forgeSize(state, 'turret'), pierce: evolved ? evo.pierce : state.draft ? byLevel(KIT_SPLIT_PIERCE, level) + fuseExtra(state, 'turret', 'pierce', 0) : 0, hitId: 0 });
    }
    emit(state, 'turretShot', { id: turret.id, x: turret.x, y: turret.y - 14, aim, evolved });
  }
}

// 지뢰: 무장(0.5초) 뒤 적이 밟으면 펑. 3단계·연쇄 지뢰는 터진 자리에 불. 연쇄 지뢰(진화)는 반지름 ×1.5, 90 안 다른 지뢰도 0.1초 뒤 터진다
function updateMines(state) {
  const builds = state.builds;
  const spec = BUILDER.mine;
  const evo = WEAPON_EVOLVE.mine;
  const level = weaponLevel(state, 'mine') || 1;
  const evolved = isEvolved(state, 'mine');
  const split = isFormB(state, 'mine'); // v0.27 튀는 지뢰
  const area = gearMult(state, 'area');
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'mine');
  const radius = byLevel(spec.radius, level) * area * (evolved ? evo.radiusMult : 1);
  const leavesFire = evolved || Boolean(byLevel(spec.fire, level));
  const exp = state.stats.exp;
  const boss = state.boss;
  const bossLive = boss && boss.state !== 'dead' && boss.state !== 'enter';
  for (let i = builds.mines.length - 1; i >= 0; i--) {
    const mine = builds.mines[i];
    const chained = mine.chainAt !== undefined && state.t >= mine.chainAt;
    if (!chained) {
      if (state.t < mine.armAt) continue;
      let triggered = false;
      for (const enemy of state.grid.query(mine.x, mine.y, spec.trigger + 60, buildQuery)) {
        if (enemy.dead || enemy.practice) continue;
        const reach = spec.trigger + enemy.radius;
        if (dist2(enemy.x, enemy.y, mine.x, mine.y) < reach * reach) {
          triggered = true;
          break;
        }
      }
      const bossNear = bossLive && dist2(boss.x, boss.y, mine.x, mine.y) < (spec.trigger + boss.radius) ** 2;
      if (!triggered && !bossNear) continue;
    }
    builds.mines.splice(i, 1);
    let kills = 0;
    for (const enemy of state.grid.query(mine.x, mine.y, radius + 24, buildQuery)) {
      if (enemy.dead || enemy.practice) continue;
      const reach = radius + enemy.radius * 0.5;
      const d2 = dist2(enemy.x, enemy.y, mine.x, mine.y);
      if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) || 1;
      if (damageEnemy(state, enemy, damage, 'mine', (enemy.x - mine.x) / d, (enemy.y - mine.y) / d, 0)) kills++;
      else {
        enemy.kvx = ((enemy.x - mine.x) / d) * spec.knock;
        enemy.kvy = ((enemy.y - mine.y) / d) * spec.knock;
      }
    }
    if (bossLive && dist2(boss.x, boss.y, mine.x, mine.y) < (radius + boss.radius) ** 2) damageBoss(state, damage, 'loop', 'mine');
    if (evolved) {
      // 연쇄: 둘레 지뢰를 줄줄이 터뜨린다(조금씩 늦게 터져 줄줄이 보인다)
      const reach = evo.chainRange * area;
      for (const other of builds.mines) if (other.chainAt === undefined && dist2(other.x, other.y, mine.x, mine.y) <= reach * reach) other.chainAt = state.t + evo.chainDelay;
    }
    // v0.21 5단계는 큰 불(불 반지름 × fireScale)
    if (leavesFire) builds.fires.push({ x: mine.x, y: mine.y, until: state.t + spec.fireTime * gearMult(state, 'duration'), tick: 0, r: spec.fireRadius * byLevel(spec.fireScale, level) * area, dps: spec.fireDps * gearMult(state, 'damage'), cause: 'fire', kind: 'mine' });
    if (split) scatterBomblets(state, mine, radius, damage);
    exp.mineBooms += 1;
    exp.mineKills += kills;
    emit(state, 'mineBoom', { x: mine.x, y: mine.y, r: radius, kills, fire: leavesFire, chain: chained, evolved });
  }
}

// 토템: 세운 뒤 0.4초부터 pulse초마다 불 고리. 3단계는 맞은 적이 1초 느려진다. 봉화대(진화)는 0.8초마다 반지름 130, 수명 ×2
// 토템 불 고리 반지름(단계·봉화대·범위 장비). 포탑 불씨(turretBoost)도 같은 반지름을 쓴다
// v0.36 바다의 배는 150~235만큼 떨어져 돈다: 불 고리가 거기까지 닿게 넓힌다(배 상대 초당 피해 91이었다)
const BUILD_SEA_TOTEM = Object.freeze([1.9, 1.5]); // [진화하기 전, 진화한 뒤]
function totemRadius(state) {
  const level = weaponLevel(state, 'totem') || 1;
  return (isEvolved(state, 'totem') ? WEAPON_EVOLVE.totem.radius : byLevel(BUILDER.totem.radius, level)) * gearMult(state, 'area') * forgeSize(state, 'totem') * fuseExtra(state, 'totem', 'radius', 1) * (state.voyage ? BUILD_SEA_TOTEM[fusedEl(state, 'totem') ? 1 : 0] : 1);
}

// 대장군이 칼로 땅을 찍는다: 둘레의 적이 떠오른다. second = 각성한 뒤의 둘째 칼
function totemStrike(state, totem, r, damage, evolved, second) {
  const { toss, stun } = evoSpec(state, 'totem');
  const before = state.stats.kills;
  castArea(state, totem.x, totem.y, r, r, damage, 'totem', { toss, stun, boss: WEAPON_FORMS.totem.bossScale });
  state.stats.exp.totemKills += state.stats.kills - before;
  totem.struckAt = state.t;
  emit(state, 'totemPulse', { id: totem.id, x: totem.x, y: totem.y, r, evolved, second });
}

function updateTotems(state, dt) {
  const builds = state.builds;
  const spec = BUILDER.totem;
  const evo = WEAPON_EVOLVE.totem;
  const level = weaponLevel(state, 'totem') || 1;
  const evolved = isEvolved(state, 'totem');
  const radius = totemRadius(state);
  const pulse = (evolved ? evo.pulse : spec.pulse) * gearMult(state, 'cooldown') * weaponHaste(state) * forgePace(state, 'totem');
  const whirl = isFormB(state, 'totem'); // v0.27 회오리 토템
  const damage = spec.damage * gearMult(state, 'damage') * weaponPower(state, 'totem') * (whirl ? WEAPON_FORMS.totem.damageScale : 1);
  const bossDamage = damage * (whirl ? WEAPON_FORMS.totem.bossScale : 1);
  const slow = byLevel(spec.slow, level);
  const exp = state.stats.exp;
  for (let i = builds.totems.length - 1; i >= 0; i--) {
    const totem = builds.totems[i];
    if (evolved && !totem.evolved) {
      // 진화한 순간 서 있던 토템도 봉화대가 된다(남은 수명에 늘어난 몫을 더한다)
      totem.evolved = true;
      totem.until += spec.life * (evo.lifeMult - 1) * buildLifeScale(state);
    }
    if (whirl) {
      if (!totem.swirl) totem.until += spec.life * (WEAPON_FORMS.totem.lifeMult - 1) * buildLifeScale(state);
      swirlTotem(state, totem, dt);
    }
    // v0.21 3차: 불 고리 안에 포탑이 있으면(포탑을 지키는 토템) 수명이 줄지 않는다. 포탑도 토템 곁에서는 수명이 줄지 않으니(updateTurrets)
    // 붙여 세운 토템·포탑은 서로 지켜 3막(둘러싸여 멈춰 세울 틈이 없는 때)까지 버틴다. 개수가 넘치면 가장 오래된 것부터 빠지는 규칙은 그대로.
    // 토템만 푼 중반(40시드): 서로 지킴 없이 70%(안 풂 73%보다 낮음) · 절반 속도로만 타게 해도 68% · 서로 지키면 83%
    totem.guarding = builds.turrets.some(turret => dist2(totem.x, totem.y, turret.x, turret.y) <= radius * radius); // 아트: 포탑과 이어진 토템
    if (totem.guarding && totem.until !== Infinity) totem.until += dt;
    if (state.t >= totem.until) {
      builds.totems.splice(i, 1);
      emit(state, 'buildGone', { kind: 'totem', id: totem.id, x: totem.x, y: totem.y });
      continue;
    }
    if (totem.echo && state.t >= totem.echo) { // v0.36 각성한 대장군: 두 번째 칼이 더 넓게 떨어진다
      totem.echo = 0;
      totemStrike(state, totem, radius * evoSpec(state, 'totem').echo, damage, evolved, true);
    }
    if (state.t < totem.pulseAt) continue;
    totem.pulseAt = state.t + pulse;
    totem.pulseGap = pulse; // 그림: 마지막으로 울린 때를 거꾸로 센다
    if (whirl && state.draft) { // 대장군: 끌려온 적을 칼로 찍어 띄운다
      const { echo, echoAt } = evoSpec(state, 'totem');
      totemStrike(state, totem, radius, damage, evolved, false);
      if (echo) totem.echo = state.t + echoAt;
      continue;
    }
    for (const enemy of state.grid.query(totem.x, totem.y, radius + 24, buildQuery)) {
      if (enemy.dead || enemy.practice) continue;
      const reach = radius + enemy.radius * 0.5;
      if (dist2(enemy.x, enemy.y, totem.x, totem.y) > reach * reach) continue;
      if (slow) enemy.emberUntil = state.t + 1;
      if (damageEnemy(state, enemy, tlBig(enemy) ? bossDamage : damage, 'totem', 0, 0, 0)) exp.totemKills += 1;
    }
    const boss = state.boss;
    if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, totem.x, totem.y) < (radius + boss.radius) ** 2) damageBoss(state, bossDamage, 'loop', 'totem');
    emit(state, 'totemPulse', { id: totem.id, x: totem.x, y: totem.y, r: radius, evolved });
  }
}

// 허수아비: 닿은 적(몸 bodyR + 적 반지름 안)마다 초당 drain씩 체력이 깎이고, 수명이 다하거나 부서지면 불타며 터진다
function updateScarecrows(state, dt) {
  const builds = state.builds;
  const spec = BUILDER.scarecrow;
  const level = weaponLevel(state, 'scarecrow') || 1;
  const evolved = isEvolved(state, 'scarecrow');
  const walker = isFormB(state, 'scarecrow') || Boolean(state.voyage); // v0.27 걷는 허수아비 · v0.36 바다에서는 처음부터 배로 헤엄쳐 간다
  const taunt = scarecrowTaunt(state, level);
  const eager = crowEager(state) && !evolved ? byLevel(KIT_CROW.crowd, level) : Infinity; // 이만큼 모이면 기다리지 않고 터진다
  const blast = eager < Infinity ? crowBlast(state, level) : 0;
  for (let i = builds.scarecrows.length - 1; i >= 0; i--) {
    const crow = builds.scarecrows[i];
    crow.taunt = taunt;
    if (evolved) crow.evolved = true;
    if (walker) state.stats.exp.scarecrowKills += walkScarecrow(state, crow, dt);
    let touching = 0;
    let close = 0;
    for (const enemy of state.grid.query(crow.x, crow.y, Math.max(blast, spec.bodyR + 60), buildQuery)) {
      if (enemy.dead || enemy.practice) continue;
      const reach = spec.bodyR + enemy.radius;
      const d2 = dist2(enemy.x, enemy.y, crow.x, crow.y);
      if (d2 < reach * reach) touching++;
      if (d2 < blast * blast) close++;
    }
    crow.touching = touching; // 아트: 흔들림
    if (touching) crow.hp = Math.max(0, crow.hp - spec.drain * touching * dt);
    if (crow.hp > 0 && state.t < crow.until && !(close >= eager && state.t - crow.bornAt >= KIT_CROW.after)) continue;
    builds.scarecrows.splice(i, 1);
    burstScarecrow(state, crow, level);
  }
  // 도깨비 허수아비의 두 번째 터짐
  for (let i = builds.afterBursts.length - 1; i >= 0; i--) {
    const late = builds.afterBursts[i];
    if (state.t < late.at) continue;
    builds.afterBursts.splice(i, 1);
    burstScarecrow(state, { id: late.id, x: late.x, y: late.y, evolved: true }, late.level, true);
  }
}

const crowBlast = (state, level) => byLevel(BUILDER.scarecrow.burstRadius, level) * (crowEager(state) ? byLevel(KIT_CROW.blast, level) : 1) * gearMult(state, 'area') * forgeSize(state, 'scarecrow') * fuseExtra(state, 'scarecrow', 'radius', 1);
// 허수아비 터짐: 반지름 burstRadius(× 범위) 안 burstDamage(× 피해), 처치 원인 scarecrow.
// 도깨비 허수아비: 첫 터짐에 불 고리(ringTime초)를 남기고 secondDelay초 뒤 한 번 더 터진다.
function burstScarecrow(state, crow, level, second = false) {
  const builds = state.builds;
  const spec = BUILDER.scarecrow;
  const evo = WEAPON_EVOLVE.scarecrow;
  const exp = state.stats.exp;
  const r = crowBlast(state, level);
  const damage = byLevel(spec.burstDamage, level) * gearMult(state, 'damage') * weaponPower(state, 'scarecrow') * (isFormB(state, 'scarecrow') ? WEAPON_FORMS.scarecrow.burstScale : crowEager(state) ? KIT_CROW.hit : 1);
  const kills = buildBlast(state, crow.x, crow.y, r, damage, 'scarecrow');
  exp.scarecrowBursts += 1;
  exp.scarecrowKills += kills;
  emit(state, 'scarecrowBurst', { id: crow.id, x: crow.x, y: crow.y, r, kills, second, evolved: Boolean(crow.evolved) });
  if (second) return;
  emit(state, 'buildGone', { kind: 'scarecrow', id: crow.id, x: crow.x, y: crow.y });
  if (!crow.evolved) return;
  builds.fires.push({ x: crow.x, y: crow.y, until: state.t + evo.ringTime * gearMult(state, 'duration'), tick: 0, r, dps: evo.ringDps * gearMult(state, 'damage'), cause: 'scarecrow', kind: 'ring' });
  builds.afterBursts.push({ id: crow.id, x: crow.x, y: crow.y, at: state.t + evo.secondDelay, level });
}

// 불(지뢰 불·허수아비 불 고리): 안의 적이 초당 dps씩 탄다
// v0.22 무기 배율은 틱마다 싣는다(지뢰 불 = 지뢰 몫 'fire', 허수아비 불 고리 = 허수아비 몫. 불은 놓을 때 dps에 장비 배율만 담는다)
function updateFires(state, dt) {
  const builds = state.builds;
  const spec = BUILDER.mine;
  const exp = state.stats.exp;
  const minePower = weaponPower(state, 'mine');
  const crowPower = weaponPower(state, 'scarecrow');
  for (let i = builds.fires.length - 1; i >= 0; i--) {
    const fire = builds.fires[i];
    if (state.t >= fire.until) {
      builds.fires.splice(i, 1);
      continue;
    }
    const r = fire.r ?? spec.fireRadius;
    const cause = fire.cause || 'fire';
    const dps = (fire.dps ?? spec.fireDps) * (cause === 'fire' ? minePower : crowPower);
    for (const enemy of state.grid.query(fire.x, fire.y, r + 24, buildQuery)) {
      if (enemy.dead || enemy.practice) continue;
      const reach = r + enemy.radius * 0.5;
      if (dist2(enemy.x, enemy.y, fire.x, fire.y) > reach * reach) continue;
      if (damageEnemy(state, enemy, dps * dt, cause, 0, 0, 0)) {
        if (cause === 'fire') exp.fireKills += 1;
        else exp.scarecrowKills += 1;
      }
    }
  }
}

// v0.19 허수아비: (x, y)의 적이 노릴 허수아비. 도발 반지름(taunt) 안에 (x, y)가 드는 가장 가까운 허수아비 { x, y, id, … } 또는 null.
// Core-C(enemies.js)가 적 목표로 쓴다(보스 제외는 부르는 쪽이 정한다). 허수아비 객체를 그대로 돌려준다(새 객체를 만들지 않는다).
export function tauntAt(state, x, y) {
  const list = state.builds?.scarecrows;
  if (!list || !list.length) return null;
  let best = null;
  let bestD2 = Infinity;
  for (const crow of list) {
    if (!(crow.hp > 0)) continue;
    const d2 = dist2(crow.x, crow.y, x, y);
    if (d2 > crow.taunt * crow.taunt || d2 >= bestD2) continue;
    best = crow;
    bestD2 = d2;
  }
  return best;
}

// HUD 요약: 설치물 수, 준비된 설치물(먼저 준비된 순), 망치 고리(0~1, 없으면 null)
export function buildCounts(state) {
  const builds = state.builds;
  if (!builds) return null;
  return {
    turrets: builds.turrets.length,
    mines: builds.mines.length,
    totems: builds.totems.length,
    scarecrows: builds.scarecrows.length,
    ready: builds.ready.slice(),
    charge: builds.charge ? Math.round(builds.charge.k * 100) / 100 : null,
    tower: fireTowerHud(state, builds.still), // v0.21 전설 불꽃 요새 { ready, charge } | null
  };
}
