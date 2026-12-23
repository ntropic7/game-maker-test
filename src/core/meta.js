// v0.21 판 밖 성장이 판 안에 닿는 곳(Core-M). 설계: docs/design/afterlight-v021-growth.md §2·§2.2b·§10.2
// - applyMeta: 판 옵션 meta(growth.metaFor가 프로필에서 만든다) → state.meta(훈련·특기 곱과 더하기·열린 무기·봉인 대기열·일어서기·대장간)
//   와 하트·등대·다시 뽑기
// - shardsFor: 판 요약 → 엽전(코드 id shards) { total, parts }. 결과 화면·저장(save.applyRun)·sim 요약이 모두 이 함수 하나로 센다
// - 봉인 대기열 꺼내기, 판 안 봉인 기록(떨굼·맡김·잃음), 새벽 때 남은 봉인 맡기기, 주인공 목소리 안내, HUD·요약 조각
// state.meta가 없으면(옛 판·실험 판·기존 테스트) 모든 무기가 열리고 곱은 1이다. 그때 이 모듈의 도우미는 상태를 바꾸지 않고 난수도 쓰지 않는다
// (옛 판 재현이 한 틱도 어긋나지 않게).
// 이 모듈은 config·items·run·growthCopy만 읽는다(loot·lighthouse·player·sim이 이 모듈을 읽으므로 순환을 막는다).
import { META, WEAPON_SEALS, STAGE_STEPS, EMBER_POWERS } from './config.js';
import { GAME_VERSION } from './config.js';
import { ITEM_BY_ID, itemChar, charWeapons, addTrialWeapon } from './items.js';
import { emit, announce } from './run.js';
import { GROWTH_COPY } from './growthCopy.js';

// 훈련 단계를 0~최대로 다듬는다(모르는 id·잘못된 값은 0). 판 옵션·저장 정규화가 함께 쓴다.
export function metaTrainLevels(raw) {
  const out = {};
  for (const item of META.train) {
    const value = Math.floor(Number(raw?.[item.id]));
    out[item.id] = Number.isFinite(value) ? Math.max(0, Math.min(item.max, value)) : 0;
  }
  return out;
}

// 훈련 효과(§2.2 공통 + §2.2b 그 캐릭터 특기만)를 곱(mult, 1에서 시작)과 더하기(add, 0에서 시작)로 모은다.
// 모든 키를 먼저 두고(다른 캐릭터 특기 키도 1·0) 그 판 캐릭터 것만 단계를 반영한다: 무기 코드가 어느 캐릭터 판에서 읽어도 기본값이 나온다.
function metaEffects(train, char) {
  const mult = {};
  const add = {};
  for (const item of META.train) {
    if (item.mult) mult[item.mult] = 1;
    if (item.add) add[item.add] = 0;
  }
  for (const item of META.train) {
    if (item.char && item.char !== char) continue;
    const gain = (train[item.id] || 0) * item.per;
    if (item.mult) mult[item.mult] += gain;
    if (item.add) add[item.add] += gain;
  }
  // 0.08 × 3 같은 부동소수 꼬리(1.2400000000000002)를 지운다: 판 재현·화면 표시가 깔끔하게
  for (const key in mult) mult[key] = Math.round(mult[key] * 1e9) / 1e9;
  for (const key in add) add[key] = Math.round(add[key] * 1e9) / 1e9;
  return { mult, add };
}

// v0.22 대장간 ★ 다듬기(설계 v022 §6): ids(그 캐릭터가 벼릴 수 있는 무기) 안의 것만 0~META.forge.max 정수로 남기고 0은 뺀다.
// 저장 정규화(save.js)와 판 옵션(applyMeta)이 함께 쓴다. 모르는 무기·잘못된 값은 버린다.
export function metaForgeStars(raw, ids) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of ids) {
    const value = Math.floor(Number(raw[id]));
    if (Number.isFinite(value) && value > 0) out[id] = Math.min(META.forge.max, value);
  }
  return out;
}

// 봉인 무기 정의 { id, cost, legend, char }(캐릭터 표에서 찾는다). 표에 없으면 null.
export function metaSealDef(id) {
  for (const char in WEAPON_SEALS) {
    const seal = WEAPON_SEALS[char].seals.find(item => item.id === id);
    if (seal) return { id: seal.id, cost: seal.cost, legend: Boolean(seal.legend), char };
  }
  return null;
}

// 판 옵션 meta를 상태에 반영한다(sim.startNight가 options.meta가 있을 때만 부른다).
// meta = { char, train: { heart, power, …, pioRate, … }, found: [찾은 봉인 무기 id], open: [해방한 봉인 무기 id], forge: 대장간이 열렸나,
//          stars: { [무기 id]: ★ }(v0.22 대장간 강화, growth.metaFor) }. forgeOpen(불)·forge(★ 객체)로 넘겨도 받는다.
// 캐릭터는 판(state.experiment)이 정한다: meta.char가 달라도 판 캐릭터의 봉인 표·특기를 쓴다(무기가 어긋나지 않게).
export function applyMeta(state, meta) {
  if (!meta || typeof meta !== 'object') return null;
  const char = itemChar(state);
  const def = WEAPON_SEALS[char];
  const train = metaTrainLevels(meta.train);
  const found = new Set(Array.isArray(meta.found) ? meta.found : []);
  const unsealed = new Set(Array.isArray(meta.open) ? meta.open : []);
  const locked = new Set(def.seals.filter(seal => !unsealed.has(seal.id)).map(seal => seal.id));
  // 열린 무기: 처음 열린 무기 + 해방한 봉인 + 표에 없는 그 캐릭터 무기(새 무기가 표보다 먼저 들어와도 잠기지 않게)
  const open = [...new Set([
    ...def.start,
    ...def.seals.filter(seal => unsealed.has(seal.id)).map(seal => seal.id),
    ...charWeapons(char).map(item => item.id).filter(id => !locked.has(id)),
  ])];
  // 이 판에 떨굴 봉인: 찾지도 풀지도 않은 것을 표 순서대로(전설은 보스 몫으로 따로)
  const fresh = seal => !found.has(seal.id) && !unsealed.has(seal.id);
  const sealQueue = def.seals.filter(seal => !seal.legend && fresh(seal)).map(seal => seal.id);
  const legend = def.seals.find(seal => seal.legend && fresh(seal));
  const { mult, add } = metaEffects(train, char);
  // 대장간: 옛 판 옵션은 forge가 불(열렸나), v0.22 metaFor는 forge(불) + stars(★). forge에 ★ 객체를 넘기면 열린 것으로 본다
  const forgeOpen = typeof meta.forgeOpen === 'boolean' ? meta.forgeOpen : meta.forge && typeof meta.forge === 'object' ? true : Boolean(meta.forge);
  const starsIn = meta.stars && typeof meta.stars === 'object' ? meta.stars : meta.forge && typeof meta.forge === 'object' ? meta.forge : null;
  const hearts = add.hearts;
  const beacon = add.beacon;
  const rerolls = add.rerolls;
  state.meta = {
    char,
    train,
    // 곱: damage·speed·cooldown·magnet(items.gearMult, 장비와 곱) · light(run.addLight)
    //     · 특기 pioCooldown·pioRange·daolThread·daolField·dodamReady·dodamLife(Core-W가 items.metaMult로 읽는다). 대기·준비는 1보다 작을수록 빠르다
    mult,
    // 더하기: hearts·beacon·rerolls·revives(아래에서 바로 반영) · 특기 pioExtra·daolExtra·dodamExtra(Core-W가 items.metaAdd로 읽는다)
    add,
    open,
    sealQueue,
    legendSeal: legend ? legend.id : null,
    revives: add.revives, // 남은 일어서기(player.hurtPlayer가 줄인다. add.revives는 처음 값 그대로)
    hearts, // 최대 하트 더하기
    beacon, // 등대 불빛 최대 더하기(beacon.beaconMax가 매 틱 읽는다)
    rerolls, // 다시 뽑기 더하기
    // v0.22 대장간: forgeOpen = 대장간이 열렸나(닫혀 있으면 대장장이 모루가 판에 나온다). forge = 그 판 캐릭터의 ★ { [무기 id]: ★ }(설계 v022 §12.1,
    // Core-W가 items.forgeStar로 읽는다). 대장간이 닫혀 있으면 forge는 null이다(★는 대장간에서만 사므로 닫힌 동안 ★도 없다):
    // v0.21까지 'meta.forge가 참이면 대장간 열림'으로 읽던 곳(moru.js·renderer.js)이 그대로 맞게 돈다.
    forgeOpen,
    forge: forgeOpen ? metaForgeStars(starsIn, open) : null,
  };
  const { player, lighthouse } = state;
  player.maxHearts += hearts;
  player.hearts += hearts;
  lighthouse.maxHp += beacon;
  lighthouse.hp += beacon;
  state.cards.rerolls += rerolls;
  return state.meta;
}

// 다음에 떨굴 봉인을 이 판 대기열에서 꺼낸다(못 찾은 순서대로, legend면 전설). 없으면 null.
// 꺼낸 봉인은 이 판에 다시 떨어지지 않는다(부엉이 둥지에서 사라져도 그 판에서는 끝, §2.4).
export function metaTakeSeal(state, legend = false) {
  const meta = state.meta;
  if (!meta) return null;
  if (legend) {
    const id = meta.legendSeal || null;
    meta.legendSeal = null;
    return id;
  }
  return meta.sealQueue.length ? meta.sealQueue.shift() : null;
}

// 판 안 봉인 기록: dropped(떨어진) · banked(맡긴 = 찾음) · lost(부엉이 둥지에서 사라진) 무기 id 목록
export function metaSealLog(state) {
  return state.stats.sealLog || (state.stats.sealLog = { dropped: [], banked: [], lost: [] });
}

// 무기 이름(안내 {weapon} 자리): ITEMS 이름, 아직 ITEMS에 없는 전설은 작가의 GROWTH_COPY.legends 이름
export function metaWeaponName(id) {
  return ITEM_BY_ID[id]?.name || GROWTH_COPY.legends?.[id]?.name || id;
}

// 안내 한 줄(작가 규칙): 그 판 주인공 줄(byTable[char][key])이 있으면 주인공 목소리(말하는 사람 = 캐릭터 id 'pio'·'daol'·'dodam'),
// 없으면 기본 줄(안내 목소리, 말하는 사람 없음). fill은 자리 표시({weapon}·{n}) 값. hud.hint·hintSpeaker·hintTone으로 나간다.
export function metaSay(state, byTable, key, fallback, duration, tone, fill = null) {
  const char = itemChar(state);
  const own = byTable?.[char]?.[key];
  let text = own || fallback;
  if (!text) return false;
  if (fill) for (const name in fill) text = text.split(`{${name}}`).join(String(fill[name]));
  announce(state, own ? char : null, text, duration, tone);
  return true;
}

// 봉인 상자를 맡긴 것으로 친다(등대 lighthouse.bankSeals · 새벽 metaBankAllSeals): 기록과 사건 sealBanked {weapon, legend, x, y, id, dawn?}
export function metaNoteSealBanked(state, box, x, y, dawn = false) {
  box.status = 'banked';
  box.joining = false;
  box.nest = undefined;
  metaSealLog(state).banked.push(box.seal);
  emit(state, 'sealBanked', { weapon: box.seal, legend: Boolean(box.legend), x, y, id: box.id, ...(dawn ? { dawn: true } : {}) });
  // v0.22 시험 칸(§5, Core-W): 그 판에서 처음 맡긴 봉인의 무기가 다섯째 칸에 1단계로 들어온다(새벽에 맡긴 것은 판이 끝나 넣지 않는다).
  // box.trial = 이 상자가 시험 칸에 들어갔다(metaSayBanked가 seal.banked 대신 시험 칸 줄을 띄운다)
  if (!dawn && !state.trial && addTrialWeapon(state, box.seal)) {
    box.trial = true;
    emit(state, 'sealTrial', { weapon: box.seal });
  }
}

// v0.22 시험 칸 안내 자리 표시 글(작가 GROWTH_COPY.v22.trial.got이 병합 뒤에 생기면 그것을 쓴다). 조사가 붙지 않게 쓴다
export const TRIAL_GOT_PLACEHOLDER = '{weapon} 봉인 획득! 이번 판에 바로 쓸 수 있어요';

// 맡긴 봉인 안내 한 줄(여럿이면 전설이 먼저): "{weapon} 봉인 찾았다! 대장간에서 풀자." · 전설은 "전설 봉인을 지켜 냈어!"
export function metaSayBanked(state, boxes) {
  if (!boxes.length) return;
  // v0.22 시험 칸(PM): 그 판에서 처음 맡긴 봉인이 시험 칸에 들어가면 시험 칸 줄(GROWTH_COPY.v22.trial.got, 주인공 줄 by 먼저)만 띄운다.
  // 같은 순간 seal.banked 줄과 겹치지 않게 이번 맡기기에서는 그 줄 하나뿐이다. 두 번째부터 맡긴 봉인은 아래 그대로 seal.banked
  const trial = boxes.find(box => box.trial);
  if (trial) {
    const copy = GROWTH_COPY.v22?.trial;
    metaSay(state, copy?.by, 'got', copy?.got || TRIAL_GOT_PLACEHOLDER, 3, 'gold', { weapon: metaWeaponName(trial.seal) });
    return;
  }
  const legend = boxes.find(box => box.legend);
  const copy = GROWTH_COPY.seal;
  if (legend) metaSay(state, copy.by, 'bankedLegend', copy.bankedLegend, 3, 'gold');
  else metaSay(state, copy.by, 'banked', copy.banked, 3, 'gold', { weapon: metaWeaponName(boxes[0].seal) });
}

// 새벽이 오면(lighthouse.startDawn) 땅(둥지 포함)에 있거나 줄에 선 봉인은 모두 맡긴 것으로 친다(PM 결정: 구조 목표를 채운 판에서
// 누리만 맡겨 보스의 전설 봉인을 잃지 않게). 부엉이가 나르는 중인 것은 state.lost·state.line에 없어 빠진다. 맡긴 수를 돌려준다.
export function metaBankAllSeals(state) {
  const boxes = [];
  for (const list of [state.line, state.lost]) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].seal) continue;
      boxes.unshift(list[i]);
      list.splice(i, 1);
    }
  }
  if (!boxes.length) return 0;
  const { x, y } = state.lighthouse;
  for (const box of boxes) metaNoteSealBanked(state, box, x, y, true);
  // 누리가 새벽빛이 상자도 데려왔다고 말한다(작가 GROWTH_COPY.seal.nuri.dawnBank)
  const line = GROWTH_COPY.seal.nuri?.dawnBank?.[itemChar(state)];
  if (line) announce(state, 'nuri', line, 3, 'gold');
  return boxes.length;
}

// 봉인 상자를 이 판에서 잃었다(부엉이 둥지에서 사라짐, loot.expireNests): 기록과 사건 sealLost {weapon, legend, id}
export function metaNoteSealLost(state, box) {
  metaSealLog(state).lost.push(box.seal);
  emit(state, 'sealLost', { weapon: box.seal, legend: Boolean(box.legend), id: box.id });
}

// 무기가 전설인가(봉인 표 또는 Core-W의 ITEMS legend)
export function metaIsLegend(id) {
  const def = metaSealDef(id);
  return Boolean(def ? def.legend : ITEM_BY_ID[id]?.legend);
}

// HUD 조각(§10.2): seals = 줄에 선 봉인 무기 id(줄 순서) · revives = 남은 일어서기
export function metaHud(state) {
  const seals = [];
  for (const member of state.line) if (member.seal) seals.push(member.seal);
  return { seals, revives: state.meta ? state.meta.revives : 0 };
}

// 요약 조각(§10.2): seals(맡긴 봉인) · sealsLost(둥지에서 사라진 봉인) · revived(일어선 횟수) · midbossKills
// · sealCash(봉인 대신 엽전을 받은 수) · nested(부엉이 둥지로 간 수) · nestRescued(둥지에서 되찾은 수)
// · moruRescued(대장장이 모루를 맡겼나 → save.applyRun이 대장간을 연다) · shards { total, parts }
// · v0.22: version(GAME_VERSION) · forgeStars({ [무기 id]: ★ }, 그 판에 쓴 대장간 ★) · trial({ weapon, level } | null, 시험 칸, Core-W가 state.trial을 둔다)
// 엽전은 runSummary와 같은 재료(banked·time·kills·…)로 센다: 바깥에서 shardsFor(summary)를 불러도 같은 값이 나온다.
export function metaSummary(state) {
  const s = state.stats;
  const log = s.sealLog;
  const out = {
    seals: log ? [...log.banked] : [],
    sealsLost: log ? [...log.lost] : [],
    revived: s.revived || 0,
    midbossKills: s.midbossKills || 0,
    sealCash: s.sealCash || 0,
    nested: s.nested || 0,
    nestRescued: s.nestRescued || 0,
    moruRescued: s.namedBanked.includes('moru'),
    version: GAME_VERSION,
    forgeStars: state.meta && state.meta.forge ? { ...state.meta.forge } : {},
    trial: state.trial && state.trial.weapon ? { weapon: state.trial.weapon, level: state.cards?.owned?.[state.trial.weapon] || 0 } : null,
  };
  out.shards = shardsFor({
    ...out,
    banked: s.banked,
    time: Math.round(state.t),
    kills: s.kills,
    bossDefeatedAt: s.bossDefeatedAt,
    result: state.result,
    firstNight: state.firstNight,
    difficulty: state.difficulty,
    step: state.step, // 빠뜨리면 2~4단계 엽전이 1단계와 같아진다(v0.27 개발 중 실제로 그랬다)
    embers: state.embers,
  });
  return out;
}

// 엽전(§2.1): 판 요약(sim.runSummary, 또는 같은 필드를 가진 객체)으로 센다. 져도 받는다.
// parts = [{ id, n, amount }] — amount가 0인 항목은 뺀다. id는 GROWTH_COPY.result.parts의 키다.
//   villagers(n 맡긴 주민) · time(n 버틴 초) · kills(n 처치) · midboss(n 마리) · sealCash(n 번) · boss · dawn · first
//   · deep(n = 배율, amount = 배율로 늘어난 몫, 화면 이름 '단계 보너스') · greed(욕심쟁이 등불을 든 판, 위와 같은 꼴)
export function shardsFor(summary) {
  const spec = META.shards;
  const s = summary || {};
  const count = value => (Number.isFinite(Number(value)) ? Math.max(0, Math.floor(Number(value))) : 0);
  const parts = [];
  const add = (id, n, amount) => {
    if (amount > 0) parts.push({ id, n, amount });
  };
  const banked = count(s.banked);
  const time = count(s.time);
  const kills = count(s.kills);
  // 옛 요약(중간 보스 수가 없다)은 중간 보스 처치 시각이 있으면 1마리로 센다
  const midbosses = s.midbossKills != null ? count(s.midbossKills) : s.midbossDefeatedAt != null ? 1 : 0;
  const sealCash = count(s.sealCash);
  add('villagers', banked, banked * spec.perVillager);
  add('time', time, Math.floor(time / spec.perSeconds));
  add('kills', kills, Math.floor(kills / spec.perKills));
  add('midboss', midbosses, midbosses * spec.midboss);
  add('sealCash', sealCash, sealCash * spec.sealCash);
  if (s.bossDefeatedAt != null) add('boss', 1, spec.boss);
  if (s.result === 'dawn') add('dawn', 1, spec.dawn);
  if (s.firstNight) add('first', 1, spec.first);
  let total = 0;
  for (const part of parts) total += part.amount;
  // v0.27 스테이지 단계가 높을수록 엽전이 더 온다(옛 요약: 깊은 밤 = 5단계)
  const mult = s.difficulty === 'deep' ? spec.deep : (STAGE_STEPS[(s.step || 1) - 1] || STAGE_STEPS[0]).shards;
  if (mult > 1) {
    const bonus = Math.floor(total * mult) - total;
    add('deep', mult, bonus);
    total += Math.max(0, bonus);
  }
  // v0.27 불씨 능력 욕심쟁이 등불: 이 능력을 든 판의 엽전이 더 온다
  if (s.embers && Array.isArray(s.embers.powers) && s.embers.powers.includes('greed')) {
    const bonus = Math.floor(total * EMBER_POWERS.greed.shards) - total;
    add('greed', EMBER_POWERS.greed.shards, bonus);
    total += Math.max(0, bonus);
  }
  return { total, parts };
}
