// v0.22 빛을 잇는 밤(Core-A): 어둠 껍데기(§3.2) · 우리와 붙잡힌 사람(§3.3) · 작은 포획자(§3.4). 설계 docs/design/afterlight-v022-signature.md
// 껍데기 주인은 막 보스(중간 보스 왕밤송이·왕거미 = state.director.midboss 적, 장수풍뎅이 = state.boss)와 작은 포획자(우두머리 적, enemy.captor)다.
// 주인 객체에 둔다(그림·HUD 계약):
//   shell = { on, closedAt, cracked, index }  index = 지금 닫힌(또는 다음에 닫을) 껍데기 번호(0부터). 그 밖 칸(count·reopenAt)은 내부용
//   cages = [{ n, named, open }]              n = 우리 안 사람 수, named = 이름 있는 사람 id(마지막 우리) | null
// 껍데기: 체력이 SHELL.at(포획자는 captorAt) 비율 아래가 되면 닫힌다 → 무기 피해 ×closed(금 간 뒤 ×cracked), 경직 면역.
//   닫힌 지 crackAfter초면 금이 간다. 등대 폭발 반경 안에서 맡기면 깨진다(lighthouse.resolveBank가 shellsInReach → breakShell).
// 우리: 껍데기가 깨질 때마다 하나씩 열려 사람들이 등대 곁(원 가장자리 밖, 보스 반대쪽)에 쏟아진다. 주인이 껍데기를 남긴 채
//   쓰러지면(또는 떠나면) 남은 우리가 그 자리에서 한꺼번에 열린다. 쏟아진 사람은 길 잃은 주민(cluster 'caged', captive: true, fromBoss)이다.
// 사건: shellClose { bossKind, bossId, index, x, y } · shellCrack { bossId } · shellBreak { bossKind, bossId, index, x, y, damage }
//   · shellPing { x, y }(무기가 튕길 때, pingGap초에 한 번까지) · cageOpen { bossKind, bossId, x, y, n, named, index, left, ids }
// 순환 금지: damage.js가 이 모듈(shellHit)을 부르므로 피해 모듈(damage·enemies·midboss·boss·lighthouse)은 가져오지 않는다.
import { SHELL, CAPTIVES } from './config.js';
import { clamp, dist2 } from './math.js';
import { emit, makeVillager, showRuleTip, announce } from './run.js';
import { say } from './line.js';
import { GROWTH_COPY } from './growthCopy.js';
import { itemChar } from './items.js';

// ── 작가 문장(GROWTH_COPY.v22) ── 없으면 자리 표시 글. 값이 { pio, daol, dodam }이면 그 판 캐릭터 것, 배열이면 첫 줄.
export function v22Text(state, group, key, fallback) {
  const table = GROWTH_COPY.v22 && GROWTH_COPY.v22[group];
  let value = key === null ? table : table && table[key];
  if (value && typeof value === 'object' && !Array.isArray(value)) value = value[itemChar(state)] ?? value.pio ?? null;
  if (Array.isArray(value)) value = value[0];
  return typeof value === 'string' && value ? value : fallback;
}

// 자리 표시 글(작가 문장이 오면 쓰지 않는다)
// 작가 묶음(GROWTH_COPY.v22)의 쓰임: shell.close·crack·break·captorWarn·boss.enrage는 UI 경고 띠(사건을 보고 매번),
// 코어 안내 줄은 closeHint(닫힐 때)·bossWarn(막 보스가 나온 뒤 한 번)·captorWarn(첫 판 뒤 포획자가 나올 때)·captive.freed(우리가 열릴 때)·
// captive.banked(맡겼을 때)·firstSeen.cracked·enrage(처음 한 번)만 띄운다(같은 글이 띠와 줄에 겹치지 않게).
const PLACEHOLDER = Object.freeze({
  shell: Object.freeze({
    close: '어둠 껍데기를 닫았다!',
    closeHint: '등대로 끌고 와서 맡겨!',
    crack: '껍데기에 금이 갔다!',
    break: '껍데기가 깨졌다!',
    captorWarn: '우리를 진 큰 나방이야!',
    bossWarn: '보스 등에 사람이 갇혔어! 껍데기를 깨서 구해!',
  }),
  captive: Object.freeze({
    freed: '고마워!',
    moru: '살았다! 대장간 불 좀 지펴야겠어.',
    rang: '휴, 줄이 끊어졌네. 고마워!',
    banked: '붙잡혔던 사람들이 빛을 보탰어!',
  }),
});

export function shellText(state, key) {
  return v22Text(state, 'shell', key, PLACEHOLDER.shell[key]);
}

export function captiveText(state, key) {
  return v22Text(state, 'captive', key, PLACEHOLDER.captive[key]);
}

function shellStats(state) {
  return state.stats.shells || (state.stats.shells = { closed: 0, broken: 0, cracked: 0 });
}

function captiveStats(state) {
  return state.stats.captives || (state.stats.captives = { freed: 0, banked: 0, named: [] });
}

// 주인 종류(사건 bossKind): 장수풍뎅이 'beetle', 그 밖은 적 kind('kingBurr' | 'queenSpider' | 포획자 'moth' 등)
export function shellKind(owner) {
  return owner.type === 'beetle' ? 'beetle' : owner.kind;
}

function ownerAlive(state, owner) {
  if (owner === state.boss || owner.type === 'beetle') return owner.state !== 'dead' && owner.hp > 0;
  return !owner.dead;
}

// 내려앉는 중에는 껍데기를 닫지 않는다
function ownerReady(owner) {
  return owner.state !== 'enter';
}

function shellMarks(owner) {
  return owner.captor ? SHELL.captorAt : SHELL.at;
}

// 주인 하나를 껍데기·우리로 무장한다. cages개 우리(각 perCage명), 이름 있는 사람은 마지막 우리.
export function armShell(state, owner, { cages, perCage, named = null }) {
  owner.shell = { on: false, closedAt: null, cracked: false, index: 0, count: shellMarks(owner).length, reopenAt: 0 };
  owner.cages = [];
  for (let i = 0; i < cages; i++) owner.cages.push({ n: perCage, named: i === cages - 1 ? named : null, open: false });
  const list = state.director.shellOwners || (state.director.shellOwners = []);
  if (!list.includes(owner)) list.push(owner);
  shellStats(state);
  captiveStats(state);
}

// 작은 포획자(NIGHT_BEATS.elites[0], captor: true): 우리 하나(2명), 50%에서 껍데기 한 번. 사건 captorSpawn { id, kind, x, y }
// 한 줄(설계 §3.4): 첫 판은 껍데기를 닫을 때 안내 5단계, 이후 판은 나올 때 경고 한 줄(captorWarn)만.
export function armCaptor(state, enemy) {
  enemy.captor = true;
  armShell(state, enemy, { cages: CAPTIVES.captorCages, perCage: CAPTIVES.captorPerCage });
  emit(state, 'captorSpawn', { id: enemy.id, kind: enemy.kind, x: enemy.x, y: enemy.y });
  // 첫 판은 껍데기를 닫을 때 안내 5단계(tutorial.captor)가 가르친다. 그 뒤 판은 나올 때 경고 한 줄(captorWarn)
  if (!state.firstNight) announce(state, null, shellText(state, 'captorWarn'), 2.6, 'danger');
}

export function cagesLeft(owner) {
  return owner && owner.cages ? owner.cages.filter(cage => !cage.open).length : 0;
}

// 지금 껍데기 상태(HUD): 'none' | 'on' | 'cracked'
export function shellState(owner) {
  if (!owner || !owner.shell || !owner.shell.on) return 'none';
  return owner.shell.cracked ? 'cracked' : 'on';
}

// 무기 피해가 껍데기에 닿을 때(damage.js): 배율을 돌려주고 "팅" 사건을 pingGap초에 한 번까지 낸다.
// 등대 폭발(cause 'burst')은 부르는 쪽이 빼고 부른다.
export function shellHit(state, owner) {
  const shell = owner.shell;
  if (state.t - (state.director.shellPingAt ?? -1e9) >= SHELL.pingGap) {
    state.director.shellPingAt = state.t;
    emit(state, 'shellPing', { x: owner.x, y: owner.y });
  }
  return shell.cracked ? SHELL.cracked : SHELL.closed;
}

// 닫힌 동안은 경직(기절·잠·얼음, 장수풍뎅이는 등대 휘청임)을 받지 않는다. 깨질 때의 경직(shellStaggerUntil)은 깨진 뒤라 따로 산다.
function guardStagger(state, owner) {
  if (owner.type === 'beetle') {
    owner.stagger = 0;
    return;
  }
  owner.stun = 0;
  owner.sleep = 0;
  if (owner.frozenUntil > state.t) owner.frozenUntil = state.t;
}

function closeShell(state, owner) {
  const shell = owner.shell;
  shell.on = true;
  shell.closedAt = state.t;
  shell.cracked = false;
  shellStats(state).closed += 1;
  guardStagger(state, owner);
  emit(state, 'shellClose', { bossKind: shellKind(owner), bossId: owner.id, index: shell.index, x: owner.x, y: owner.y });
  shellCloseLine(state, owner);
}

// 닫힘 한 줄: 첫 판 안내(작은 포획자 5단계·왕밤송이 6단계, director.updateTutorial이 단계 글을 띄운다)가 먼저, 그 밖은 경고 한 줄
function shellCloseLine(state, owner) {
  const memo = state.director.shellLines || (state.director.shellLines = {});
  if (state.firstNight && owner.captor && !memo.captorTaught) {
    memo.captorTaught = true;
    state.director.teach = { stage: 'captor', at: state.t };
    return;
  }
  if (state.firstNight && shellKind(owner) === 'kingBurr' && !memo.bossTaught) {
    memo.bossTaught = true;
    state.director.teach = { stage: 'boss', at: state.t };
    return;
  }
  if (owner.captor && !state.firstNight) return; // 이후 판의 포획자는 나올 때 한 줄로 끝
  announce(state, null, shellText(state, 'closeHint'), 2.4, 'danger');
}

function crackShell(state, owner) {
  owner.shell.cracked = true;
  shellStats(state).cracked += 1;
  emit(state, 'shellCrack', { bossId: owner.id });
  // 처음 보는 것: 금 간 껍데기(프로필당 한 번), 그 뒤로는 짧은 한 줄
  // 처음 보는 것: 금 간 껍데기(프로필당 한 번). 매번 알리는 경고 띠(shell.crack)는 UI가 사건으로 띄운다
  showRuleTip(state, 'seen-cracked', v22Text(state, 'firstSeen', 'cracked', '금 간 껍데기는 조금씩 뚫려. 맡기면 바로 깨져!'), 2.6, null, 'info');
}

// 매 틱(director.updateDirector): 닫기·금 가기·경직 면역, 쓰러지거나 떠난 주인의 남은 우리 열기.
// (보통 적 길의 포획자는 깨진 뒤 기절(stun)로 멈추므로, 닫힌 동안에만 기절을 지운다)
export function updateShells(state) {
  const list = state.director.shellOwners;
  if (!list || !list.length) return;
  for (let i = list.length - 1; i >= 0; i--) {
    const owner = list[i];
    if (!ownerAlive(state, owner)) {
      list.splice(i, 1);
      if (owner.shell) owner.shell.on = false;
      openAllCages(state, owner, owner.x, owner.y);
      continue;
    }
    if (!ownerReady(owner)) continue;
    const shell = owner.shell;
    if (!shell.on) {
      const marks = shellMarks(owner);
      if (shell.index < marks.length && owner.hp <= owner.maxHp * marks[shell.index] && state.t >= shell.reopenAt) closeShell(state, owner);
    } else if (!shell.cracked && state.t - shell.closedAt >= SHELL.crackAfter) {
      crackShell(state, owner);
    }
    if (shell.on) guardStagger(state, owner);
  }
}

// 껍데기가 닫힌 주인 중 등대 폭발 반경 R(주인 몸 반지름을 더해 잰다) 안에 있는 것
export function shellsInReach(state, R) {
  const list = state.director.shellOwners;
  const out = [];
  if (!list) return out;
  const { x, y } = state.lighthouse;
  for (const owner of list) {
    if (!owner.shell || !owner.shell.on || !ownerAlive(state, owner)) continue;
    const reach = R + (owner.radius || 0);
    if (dist2(owner.x, owner.y, x, y) <= reach * reach) out.push(owner);
  }
  return out;
}

// 예고 원의 "보스 들어옴"(hud.preview.bossIn): 닫힌 껍데기 주인이 반경 R 안에 있나
export function shellInReach(state, R) {
  return shellsInReach(state, R).length > 0;
}

// 맡기기로 껍데기가 깨진다(lighthouse.resolveBank가 부른 뒤 돌려준 damage만큼 'burst' 피해를 준다).
// 경직 stagger초: 중간 보스·포획자는 shellStaggerUntil(midboss.js·enemies.js가 그동안 멈춘다), 장수풍뎅이는 boss.stagger.
export function breakShell(state, owner) {
  const shell = owner.shell;
  const index = shell.index;
  shell.on = false;
  shell.cracked = false;
  shell.index += 1;
  shell.reopenAt = state.t + SHELL.recloseGap;
  shellStats(state).broken += 1;
  const damage = owner.maxHp * SHELL.breakDamage;
  if (owner.type === 'beetle') owner.stagger = Math.max(owner.stagger || 0, SHELL.stagger);
  else if (owner.midboss) {
    // 중간 보스는 기절 상한(MIDBOSS.stunCap)이 있어 따로 센다(midboss.js가 이 동안 패턴을 끊고 멈춘다)
    owner.shellStaggerUntil = state.t + SHELL.stagger;
    owner.stun = 0;
  } else {
    owner.stun = Math.max(owner.stun || 0, SHELL.stagger); // 포획자(보통 적 길): 기절로 멈춘다
  }
  emit(state, 'shellBreak', { bossKind: shellKind(owner), bossId: owner.id, index, x: owner.x, y: owner.y, damage: Math.round(damage) });
  openCage(state, owner, null); // 안내 줄은 우리가 열릴 때(captive.freed). 깨진 경고 띠(shell.break)는 UI가 사건으로
  return damage;
}

// 깨진 뒤 경직 중인가(중간 보스·포획자)
export function shellStaggered(state, owner) {
  return state.t < (owner.shellStaggerUntil || 0);
}

// 우리 하나를 연다. at이 없으면 등대 곁(원 가장자리 밖, 주인 반대쪽 호)에 쏟는다.
function openCage(state, owner, at) {
  const cages = owner.cages;
  if (!cages) return null;
  const index = cages.findIndex(cage => !cage.open);
  if (index < 0) return null;
  const cage = cages[index];
  cage.open = true;
  const kind = shellKind(owner);
  const ids = [];
  const lighthouse = state.lighthouse;
  const named = cage.named && namedStillCaged(state, cage.named) ? cage.named : null;
  // 쏟을 자리: at(주인이 쓰러진 자리) 또는 등대 곁
  let cx;
  let cy;
  let base;
  if (at) {
    cx = at.x;
    cy = at.y;
    base = state.rng.range(0, Math.PI * 2);
  } else {
    const away = Math.atan2(lighthouse.y - owner.y, lighthouse.x - owner.x);
    base = Number.isFinite(away) && dist2(owner.x, owner.y, lighthouse.x, lighthouse.y) > 1 ? away : Math.atan2(state.player.y - lighthouse.y, state.player.x - lighthouse.x) || 0;
    cx = lighthouse.x;
    cy = lighthouse.y;
  }
  const r = at ? 34 : (lighthouse.radius || 90) + CAPTIVES.spill;
  const n = cage.n;
  const world = state.world;
  for (let i = 0; i < n; i++) {
    const a = base + (n > 1 ? (i / (n - 1) - 0.5) * CAPTIVES.spread : 0);
    const rr = at ? r * (0.5 + 0.5 * ((i + 1) / n)) : r;
    const x = clamp(cx + Math.cos(a) * rr, 30, world.width - 30);
    const y = clamp(cy + Math.sin(a) * rr, 40, world.height - 30);
    const villager = makeVillager(state, x, y, { cluster: 'caged', named: i === 0 ? named : null });
    villager.captive = true;
    villager.fromBoss = kind;
    state.lost.push(villager);
    ids.push(villager.id);
  }
  const stats = captiveStats(state);
  stats.freed += n;
  const left = cages.filter(item => !item.open).length;
  const first = state.lost.find(villager => villager.id === ids[0]);
  emit(state, 'cageOpen', { bossKind: kind, bossId: owner.id, x: first ? first.x : cx, y: first ? first.y : cy, n, named, index, left, ids });
  announce(state, null, captiveText(state, 'freed'), 2.2, 'gold');
  if (named) freeNamed(state, named, first);
  return cage;
}

// 남은 우리를 한꺼번에 연다(주인이 껍데기를 남긴 채 쓰러지거나 떠났을 때)
export function openAllCages(state, owner, x, y) {
  if (!owner.cages) return 0;
  let opened = 0;
  while (owner.cages.some(cage => !cage.open)) {
    openCage(state, owner, { x, y });
    opened += 1;
  }
  return opened;
}

// 이름 있는 사람이 아직 이 판에 나오지 않았나(다른 길로 이미 나왔으면 이름 없는 사람으로 연다)
function namedStillCaged(state, id) {
  if (state.director.namedDone && state.director.namedDone[id]) return false;
  if (state.line.some(villager => villager.named === id) || state.lost.some(villager => villager.named === id)) return false;
  return !state.stats.namedBanked.includes(id);
}

// 이름 있는 사람이 풀려난다: 한 줄 말하고(작가 captive.moru·rang), 다른 이름 있는 주민과 같은 사건 namedAppeared
function freeNamed(state, id, villager) {
  state.director.namedDone[id] = true;
  captiveStats(state).named.push(id);
  if (id === 'moru' && state.meta) {
    // moru.js가 이어서 부르기·맡긴 한마디·moruRescued를 맡는다(옛 2:30 나오기는 없앴다)
    state.meta.moru = { spawned: true, at: state.t, recalled: false, banked: false };
  }
  const key = id === 'moru' ? 'moru' : id === 'rang' ? 'rang' : 'freed';
  // 도담 판의 모루는 제자를 알아본다(작가 captive.moruBy)
  const by = id === 'moru' ? v22Text(state, 'captive', 'moruBy', null) : null;
  say(state, id, by || captiveText(state, key), 2.6);
  if (villager) emit(state, 'namedAppeared', { named: id, x: villager.x, y: villager.y, captive: true });
}

// 성장 판(state.meta)에서 대장간이 아직 닫혀 있나. v0.22 Core-M: 열림 여부는 meta.forgeOpen(불), meta.forge는 ★ 객체 | null.
// forgeOpen이 없는 옛 meta는 meta.forge(불)로 읽는다(PM 안내: state.meta.forgeOpen ?? Boolean(state.meta.forge)).
export function forgeClosed(state) {
  const meta = state.meta;
  if (!meta) return false;
  return !(meta.forgeOpen ?? Boolean(meta.forge));
}

// 우리 안 이름 있는 사람이 부른다(작가 captive.calls[id], 막 보스가 나올 때 한 번). 아직 주민이 아니라 말풍선은 보스 위 자리에 띄운다
export function cageCall(state, owner) {
  const cages = owner && owner.cages;
  const named = cages ? cages.map(cage => cage.named).find(Boolean) : null;
  if (!named) return;
  const calls = GROWTH_COPY.v22 && GROWTH_COPY.v22.captive && GROWTH_COPY.v22.captive.calls;
  const text = calls && typeof calls[named] === 'string' ? calls[named] : null;
  if (text) say(state, named, text, 2.4, { x: owner.x, y: owner.y - 70 });
}

// 이름 있는 사람을 어느 막 보스 우리에 넣나(CAPTIVES.named). 모루는 대장간이 닫힌 성장 판에서만.
export function cageNamedFor(state, kind) {
  const id = CAPTIVES.named[kind] || null;
  if (!id) return null;
  if (id === 'moru' && !forgeClosed(state)) return null;
  // 랑은 첫 판에 나오지 않는다(G4 PM 판정: 튜토리얼 판 뒤 장날에서 처음 만난다)
  if (id === 'rang' && state.firstNight) return null;
  return namedStillCaged(state, id) ? id : null;
}

// 맡기기 안의 붙잡혔던 사람(lighthouse.resolveBank): 사건 captiveBanked { n, named: [] }
export function noteCaptivesBanked(state, n, named) {
  if (!n) return;
  const stats = captiveStats(state);
  stats.banked += n;
  emit(state, 'captiveBanked', { n, named: [...named] });
  if (!state.director.captiveBankLine) {
    state.director.captiveBankLine = true;
    announce(state, null, captiveText(state, 'banked'), 2.2, 'gold');
  }
}

// 판 요약
export function shellsSummary(state) {
  const s = state.stats.shells;
  return s ? { closed: s.closed, broken: s.broken, cracked: s.cracked } : { closed: 0, broken: 0, cracked: 0 };
}

export function captivesSummary(state) {
  const s = state.stats.captives;
  return s ? { freed: s.freed, banked: s.banked, named: [...s.named] } : { freed: 0, banked: 0, named: [] };
}
