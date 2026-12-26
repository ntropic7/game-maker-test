// 등대: 주민을 맡기면 하나씩 빨려 들어가고(흡수), 마지막에 등대가 터진다(귀환 폭발).
// 데려온 사람이 많을수록, 끌고 온 적이 많을수록 크게 터지고 빛(경험치)도 많이 준다. 성장 경로는 이곳 하나뿐이다.
import { LIGHTHOUSE, CARDS, NAMED, GIFTS, GOLD, GOLD_CARDS, EVOLVE, EVENTS, EXPERIMENT, XFORM_CARDS, VERB_CARDS, WEAPON_CARDS, BEACON, ECONOMY, GOLD_RETURN_LINES, NURI_LINES } from './config.js';
import { applyThreadXform } from './thread.js';
import { spendHeatOnBank, applyHeatXform } from './heat.js';
import { dist2 } from './math.js';
import { addLight, emit, lighthouseRadius, lighthouseRecharge, villagerWeight, lineWeight, goldThresholds, showRuleTip, levelThresholds } from './run.js';
import { stepInfo } from './difficulty.js';
import { damageEnemy, damageBoss } from './damage.js';
import { healPlayer } from './player.js';
import { say } from './line.js';
import { noteEventBank, bankEventId } from './nightEvent.js';
import { repairLighthouse } from './beacon.js';
import { ITEMS, ITEM_BY_ID, EVOLUTION_BY_WEAPON, GEAR_SLOTS, itemChar, itemFor, itemLine, itemsOn, readyEvolutions, gearCount, gearPairWeapon, charWeapons, itemDesc, itemDetail } from './items.js';
import { WEAPON_SLOTS, VILLAGE_SLOTS, isVillageItem, itemCardWeight, legendOpen, villageCount, weaponCount } from './items.js';
import { suckMotes } from './loot.js';
import { noteRescue, blockDawn } from './mission.js';
import { META } from './config.js';
import { isWeaponOpen } from './items.js';
import { forgeStar } from './items.js';
import { evolutionOf, EVOLUTION_B_BY_WEAPON, formOf, formWaiting, hasEvolved } from './items.js';
import { newId } from './run.js';
import { dropChest } from './loot.js';
import { metaNoteSealBanked, metaBankAllSeals } from './meta.js';
import { INFUSION } from './config.js';
import { startInfusion } from './infusion.js';
import { shellsInReach, breakShell, noteCaptivesBanked, v22Text, shellKind } from './captives.js';
import { startFlare, flareDamageScale, flarePullRadius } from './flare.js';
import { FLARE } from './config.js';
import { hpCurveScale } from './enemies.js';
import { drawEmbers, emberPending, gainPower } from './embers.js';
import { kitChest, kitFuseCard, kitGoldWindow, kitHud, kitLevelUp, kitStartWindow, kitWindow } from './kitDraft.js';
import { applyFuse, fuseChoices, fusePending, noteFuseReady, skipFuse, updateFuse } from './fuse.js';

const caught = [];

export function updateLighthouse(state, dt) {
  const lighthouse = state.lighthouse;
  lighthouse.radius = lighthouseRadius(state);
  lighthouse.flash = Math.max(0, lighthouse.flash - dt);
  if (lighthouse.charge < 1) {
    lighthouse.charge = Math.min(1, lighthouse.charge + dt / lighthouseRecharge(state));
    if (lighthouse.charge >= 1) {
      lighthouse.fastCharge = false;
      emit(state, 'lighthouseReady', { x: lighthouse.x, y: lighthouse.y });
    }
  }
  updatePreview(state, dt);
  updateBossIn(state);
  // 맡기기 시작: 등대 원 안에 들어오면 지금 줄 전체를 넘긴다(들어온 순간 확정).
  const { player } = state;
  // 누리를 맡기면 새벽이 와서 남은 카드 창이 사라진다: 창이 남아 있으면 누리가 든 줄은 창을 고른 뒤에 맡긴다.
  const holdNuri = windowsPending(state) && state.line.some(villager => villager.named === 'nuri');
  // v0.21 봉인 상자는 주민보다 먼저 맡긴다(등불 상자 창이 열려 시간이 멈추고, 받은 뒤 주민 맡기기가 이어진다)
  if (state.phase === 'playing' && !lighthouse.absorbing.length && !lighthouse.pending && state.line.some(member => member.seal)
    && dist2(player.x, player.y, lighthouse.x, lighthouse.y) < lighthouse.radius * lighthouse.radius) {
    bankSeals(state);
  }
  if (state.phase === 'playing' && !lighthouse.absorbing.length && !lighthouse.pending && state.line.length && !holdNuri
    && dist2(player.x, player.y, lighthouse.x, lighthouse.y) < lighthouse.radius * lighthouse.radius) {
    startBank(state);
  }
  if (lighthouse.absorbing.length) {
    lighthouse.absorbTimer -= dt;
    while (lighthouse.absorbing.length && lighthouse.absorbTimer <= 0) {
      const villager = lighthouse.absorbing.shift();
      lighthouse.absorbed.push(villager);
      emit(state, 'absorb', { x: villager.x, y: villager.y, index: lighthouse.absorbed.length, count: lighthouse.pending.bodies, named: villager.named, kid: Boolean(villager.kid) });
      lighthouse.absorbTimer += LIGHTHOUSE.absorbInterval;
    }
    if (!lighthouse.absorbing.length) {
      // 마지막 한 명이 들어간 뒤 짧게 멈췄다가 터진다.
      lighthouse.pending.resolveIn = 0.18;
    }
  }
  if (lighthouse.pending && !lighthouse.absorbing.length) {
    lighthouse.pending.resolveIn -= dt;
    if (lighthouse.pending.resolveIn <= 0) resolveBank(state);
  }
  for (let i = lighthouse.echoes.length - 1; i >= 0; i--) {
    const echo = lighthouse.echoes[i];
    echo.delay -= dt;
    if (echo.delay <= 0) {
      lighthouse.echoes.splice(i, 1);
      // 소용돌이 등대(메아리 진화): 마지막 메아리는 1.5배로 터진다.
      const last = state.cards.evolved.echo && !lighthouse.echoes.length;
      const kills = burst(state, echo.n, 0.6 * (last ? EVOLVE.vortex.lastEchoScale : 1), true);
      const perLight = echo.market ? EVENTS.market.killsPerLight : LIGHTHOUSE.killsPerBonusLight;
      addLight(state, Math.floor(kills / perLight), 'echo');
    }
  }
  // v0.28 진화: 준비된 채 원에 들어오면 진화 창이 열린다(fuse.js). 맡기기가 먼저 끝나야 열리므로 들어온 것을 기억해 둔다
  if (state.draft) updateFuse(state, dist2(player.x, player.y, lighthouse.x, lighthouse.y) < lighthouse.radius * lighthouse.radius);
  // 메아리 폭발까지 다 터진 뒤에 카드를 연다(카드 뒤 슬로모션에서 터지지 않게). 금빛 창이 먼저다.
  const cards = state.cards;
  const ember = emberPending(state); // v0.27 불씨 능력 창이 맨 먼저다
  if (windowsPending(state) && !cards.offer && state.phase === 'playing' && !lighthouse.echoes.length && !lighthouse.pending && !cardsHeld(state)) {
    cards.openIn = (cards.openIn ?? (startPending(state) ? (state.step > 1 ? EMBER_OPEN_STEP : EMBER_OPEN) : fusePending(state) ? 0.12 : cards.formQueue.length ? 0.3 : ember ? (state.step > 1 && !state.embers.offers.length ? EMBER_OPEN_STEP : EMBER_OPEN) : cards.pendingGold > 0 ? 0.6 : 0.45)) - dt;
    if (cards.openIn <= 0) {
      cards.openIn = undefined;
      openNextWindow(state);
    }
  }
}

// 예고 원과 ×K: 충전된 등대에 줄을 데리고 다가가면, 지금 들어가면 몇 마리가 휘말리는지 보여 준다(정보 없는 선택은 가짜 선택이다).
function updatePreview(state, dt) {
  const lighthouse = state.lighthouse;
  const preview = lighthouse.preview;
  const memo = lighthouse.previewState;
  const { player } = state;
  const n = lineWeight(state);
  const quiet = state.firstNight && state.t < GOLD.previewQuietBefore;
  const edge = Math.sqrt(dist2(player.x, player.y, lighthouse.x, lighthouse.y)) - lighthouse.radius;
  const show = !quiet && state.phase === 'playing' && lighthouse.charge >= 1 && n > 0
    && !lighthouse.pending && !lighthouse.absorbing.length && edge <= GOLD.previewDistance;
  if (!show) {
    if (memo.shown) {
      memo.shown = false;
      memo.goldShown = false;
      memo.kOkAt = undefined;
      memo.step = 0;
      emit(state, 'previewHide', {});
    }
    preview.show = false;
    memo.timer = 0;
    return;
  }
  memo.timer = (memo.timer || 0) - dt;
  if (memo.shown && memo.timer > 0 && preview.n === n) return;
  memo.timer = 0.2;
  const th = goldThresholds(state);
  const R = burstRadius(n);
  const K = countK(state, R);
  const kidsAll = Boolean(state.event && state.event.id === 'grandkids' && state.event.kidsTotal
    && state.line.filter(villager => villager.kid).length >= state.event.kidsTotal);
  preview.show = true;
  preview.n = n;
  preview.R = R;
  preview.K = K;
  preview.nGold = th.n;
  preview.kGold = th.k;
  // 금빛이 된 예고 원은 그 뒤 1.5초 동안 금빛을 유지한다: 들어가는 사이 내 탄에 적 몇 마리가 쓰러져도 약속이 깨지지 않게.
  if (n >= th.n && K >= th.k) memo.kOkAt = state.t;
  const graced = memo.kOkAt !== undefined && state.t - memo.kOkAt <= GOLD.promiseGrace;
  preview.gold = (n >= th.n && (K >= th.k || graced)) || kidsAll;
  preview.dazzling = n >= GOLD.dazzlingN && K >= GOLD.dazzlingK;
  if (!memo.shown) {
    memo.shown = true;
    emit(state, 'previewShow', { n, K });
    goldRuleTip(state, n, th);
  }
  let step = 0;
  while (step < GOLD.previewTicks.length && K >= GOLD.previewTicks[step]) step++;
  if (step > memo.step) {
    memo.step = step;
    emit(state, 'previewTick', { K, step: GOLD.previewTicks[step - 1] });
  }
  if (preview.gold && !memo.goldShown) {
    memo.goldShown = true;
    emit(state, 'previewGold', { n, K });
  }
}

// v0.22 "보스 들어옴"(hud.preview.bossIn, 매 틱): 줄을 데리고 등대 가까이(원 가장자리 previewDistance 안) 왔고, 껍데기를 닫은
// 막 보스·포획자가 지금 맡기면 깨지는 거리(폭발 반경 140 + 30n, 최대 500, 몸 반지름 더함) 안에 있나. 맡기기는 충전과 상관없이
// 껍데기를 깨므로 충전 전에도 켜진다(예고 원 preview.show는 옛 규칙대로 충전됐을 때만).
// 사건 bossInRange { bossId, bossKind }: 주인마다 거짓 → 참이 될 때(껍데기가 닫혀 있을 때만, 같은 주인은 1초에 한 번까지).
// 반경 밖으로 나갔다 다시 들어오면 다시 낸다("지금 맡겨!" 소리 신호, Audio).
const BOSS_IN_GAP = 1;
function updateBossIn(state) {
  const lighthouse = state.lighthouse;
  const preview = lighthouse.preview;
  const owners = state.director && state.director.shellOwners;
  if (!owners || !owners.length) {
    preview.bossIn = false;
    return;
  }
  const { player } = state;
  const n = lineWeight(state);
  const edge = Math.sqrt(dist2(player.x, player.y, lighthouse.x, lighthouse.y)) - lighthouse.radius;
  const near = state.phase === 'playing' && n > 0 && !lighthouse.pending && !lighthouse.absorbing.length && edge <= GOLD.previewDistance;
  const reach = near ? shellsInReach(state, burstRadius(n)) : [];
  let any = false;
  for (const owner of owners) {
    const shell = owner.shell;
    if (!shell) continue;
    const inside = reach.includes(owner);
    if (inside) {
      any = true;
      if (!shell.inRange && state.t - (shell.inRangeAt ?? -1e9) >= BOSS_IN_GAP) {
        shell.inRangeAt = state.t;
        emit(state, 'bossInRange', { bossId: owner.id, bossKind: shellKind(owner) });
      }
    }
    shell.inRange = inside;
  }
  preview.bossIn = any;
}

// 금빛 규칙 팁: 금빛을 한 번 볼 때까지 프로필당 최대 3번(판마다 1번) 알려 준다. 3~4명씩 맡기는 사람도 보도록
// 사람 3명 이상(첫 판 2명)으로 다가오면 띄운다. 문턱이 바뀌면(첫 판 5·8 → 이후 6·12) 새 숫자로 다시 센다.
function goldRuleTip(state, n, th) {
  if (state.options.goldSeen || state.stats.golds > 0 || n < Math.max(2, th.n - 3)) return;
  const base = `goldRule-${th.n}-${th.k}`;
  if (state.stats.tipsNew.some(key => key.startsWith(base))) return;
  const shown = Object.keys(state.options.tipsSeen).filter(key => key.startsWith(base)).length;
  if (shown >= 3) return;
  showRuleTip(state, shown ? `${base}#${shown + 1}` : base, `주민 ${th.n}명, 적 ${th.k}마리가 모이면 대폭발!`, 2.6, null, 'gold');
}

// v0.21 봉인 상자 맡기기(설계 §2.4): 줄의 봉인 상자를 모두 꺼내 "찾음"으로 기록하고(sealBanked, 요약 seals) 등불 상자 하나를 바로 연다.
// 상자 창은 한 번에 하나라 둘 이상이면 나머지 상자는 등대 앞 땅에 떨군다(곧바로 주워 연다). 사람 수(구조 목표·맡긴 주민)·등대 충전에는 닿지 않는다.
function bankSeals(state) {
  const lighthouse = state.lighthouse;
  const boxes = [];
  for (let i = 0; i < state.line.length; i++) {
    if (!state.line[i].seal) continue;
    boxes.push(state.line[i]);
    state.line.splice(i, 1);
    i--;
  }
  if (!boxes.length) return 0;
  for (const box of boxes) metaNoteSealBanked(state, box, lighthouse.x, lighthouse.y);
  boxes.forEach((box, index) => {
    if (index === 0 && state.phase === 'playing') openChestWindow(state, newId(state), lighthouse.x, lighthouse.y, false, { seal: box.seal });
    else dropChest(state, lighthouse.x + (index % 2 ? -1 : 1) * 46, lighthouse.y + 60, false);
  });
  // 안내는 상자 뒤에(땅 상자의 첫 안내가 덮지 않게): "{weapon} 봉인 찾았다! 대장간에서 풀자."(주인공 줄 먼저, 전설은 전설 줄)
  return boxes.length;
}

export function startBank(state) {
  const lighthouse = state.lighthouse;
  // 봉인 상자는 주민과 함께 흡수하지 않는다(줄에 남겨 두면 bankSeals가 따로 맡긴다). 봉인 상자가 없으면 옛 splice(0)과 같다.
  const villagers = state.line.filter(member => !member.seal);
  const keep = state.line.filter(member => member.seal);
  state.line.length = 0;
  state.line.push(...keep);
  if (!villagers.length) return;
  villagers.forEach((villager, index) => {
    villager.status = 'absorbing';
    villager.absorbFromX = villager.x;
    villager.absorbFromY = villager.y;
    villager.absorbIndex = index;
  });
  lighthouse.absorbing = villagers;
  lighthouse.absorbed = [];
  lighthouse.absorbTimer = 0.05;
  const weight = villagers.reduce((sum, villager) => sum + villagerWeight(villager), 0);
  const charged = lighthouse.charge >= 1;
  lighthouse.pending = {
    // 들어간 순간의 판정 재료: 예고 원이 약속한 금빛을 흡수 중 처치로 잃지 않게 K를 지금 센다(정산 때 더 크면 그 값).
    entryK: charged ? Math.max(countK(state, burstRadius(weight)), lighthouse.preview.show ? lighthouse.preview.K : 0) : 0,
    // 들어가기 직전 예고 원이 금빛이었으면 그 약속을 지킨다(최대 0.2초 사이 처치로 문턱 아래가 되어도).
    promised: charged && lighthouse.preview.show && lighthouse.preview.gold,
    eventId: bankEventId(state, villagers),
    count: weight, // 맡기기 인원 n(손주는 2명 몫)
    bodies: villagers.length,
    kids: villagers.filter(v => v.kid).length,
    crowd: villagers.filter(v => v.crowd).length, // v0.26 장터 사람(사건 칸 진행 · 성공)
    named: villagers.filter(v => v.named).map(v => v.named),
    // v0.22 붙잡혔던 사람(captives.js): 머금기 +0.5초씩, 사건 captiveBanked
    captives: villagers.filter(v => v.captive).length,
    captiveNamed: villagers.filter(v => v.captive && v.named).map(v => v.named),
    resolveIn: 1,
    startedAt: state.t,
  };
  if (state.stats.firstBankAt === null) state.stats.firstBankAt = state.t;
  emit(state, 'bankStart', { x: lighthouse.x, y: lighthouse.y, count: weight, bodies: villagers.length, charged: lighthouse.charge >= 1 });
}

function resolveBank(state) {
  const lighthouse = state.lighthouse;
  const { count: n, named, kids, crowd = 0, entryK, eventId, promised, captives = 0, captiveNamed = [] } = lighthouse.pending;
  lighthouse.pending = null;
  lighthouse.absorbed = [];
  state.stats.banks += 1;
  const bankedBefore = state.stats.banked; // v0.20 구조 목표: 이번 맡기기로 목표를 넘는지 본다
  state.stats.banked += n;
  // v0.19 맡긴 사람만큼 등대 불빛이 찬다(사람 1명당 1, 손주 2명 몫)
  repairLighthouse(state, n * BEACON.bankRepairPerVillager, 'bank');
  state.stats.namedBanked.push(...named);
  for (const id of named) {
    const info = NAMED.find(item => item.id === id);
    if (info && !state.cards.gifts[info.gift.id] && !state.cards.giftQueue.some(gift => gift.id === info.gift.id)) {
      state.cards.giftQueue.push({ ...info.gift, from: id, offered: 0 });
    }
  }
  // v0.22 어둠 껍데기: 폭발 반경(140 + 30n, 최대 500, 주인 몸 반지름 더함) 안의 닫힌 껍데기는 이 맡기기로 깨진다(1명 이상, 충전과 상관없이)
  if (n >= 1) breakShellsOnBank(state, n);
  noteCaptivesBanked(state, captives, captiveNamed);
  const nuri = named.includes('nuri');
  let kills = 0;
  let k = 0;
  const charged = lighthouse.charge >= 1;
  let healed = 0;
  let tier = charged ? 'normal' : 'quiet';
  let kidsAll = false;
  let byPromise = false; // 예고 약속(1.5초 유예)만으로 금빛이 된 경우
  const recordBefore = state.stats.maxBurstKills;
  const inMarket = eventId === 'market';
  if (charged) {
    lighthouse.charge = 0;
    // 뱃노래: 마지막으로 건넌 다리가 배다리이고 20초 안이면 다음 충전이 빨라진다(F10)
    lighthouse.fastCharge = Boolean(state.cards.gifts.song && state.player.lastCrossing === 'pontoon' && state.t - state.player.lastCrossingAt <= GIFTS.song.window);
    if (lighthouse.fastCharge) emit(state, 'songCharge', { x: lighthouse.x, y: lighthouse.y });
    // 회복은 충전된 등대가 터질 때만(최대 10초에 1회). 자주 조금씩 맡기는 퇴화 전략이 회복으로 이득 보지 않게 한다.
    // v0.32 단계가 오를수록 더 많이 데려와야 회복한다(3 → 5 → 8 → 10명, 5단계는 회복 없음). 봇이 한 판에 하트를 열댓 개씩 채우니
    // 몹의 체력을 아무리 올려도 어려워지지 않았다
    const healMin = stepInfo(state).healMin ?? LIGHTHOUSE.healMinVillagers;
    if (healMin && n >= healMin) {
      const before = state.player.hearts;
      healPlayer(state, LIGHTHOUSE.healPerBank + Math.floor((n - healMin) / LIGHTHOUSE.healPerExtraVillagers));
      healed = state.player.hearts - before;
    }
    // 금빛 판정: 폭발 피해를 주기 전에 반경 안 적 K를 센다. 사람 n과 K가 둘 다 문턱 이상이면 금빛.
    // 스침 불꽃 들고 가기: 열기를 안 쓰고 맡기면 폭발 반경·피해가 커지고, 열기 66 이상이면 금빛 사람 문턱이 2 낮아진다.
    const carry = state.experiment === 'graze' ? spendHeatOnBank(state) : { scale: 1, nDrop: 0 };
    k = Math.max(entryK || 0, countK(state, burstRadius(n) * carry.scale));
    const thBase = goldThresholds(state);
    const th = { n: Math.max(1, thBase.n - carry.nDrop), k: thBase.k };
    kidsAll = Boolean(state.event && state.event.id === 'grandkids' && kids >= state.event.kidsTotal);
    // 첫 판 0~60초에는 금빛을 내지 않는다(규칙 5개 보호, 예고 원도 숨긴다).
    const goldAllowed = !(state.firstNight && state.t < GOLD.previewQuietBefore);
    byPromise = goldAllowed && promised && !(n >= th.n && k >= th.k) && !kidsAll;
    if (goldAllowed && ((n >= th.n && k >= th.k) || kidsAll || promised)) tier = n >= GOLD.dazzlingN && k >= GOLD.dazzlingK ? 'dazzling' : 'gold';
    state.stats.maxK = Math.max(state.stats.maxK, k);
    const gold = tier === 'gold' || tier === 'dazzling';
    state.hitStop = Math.max(state.hitStop, gold ? GOLD.hitStop : n >= 8 ? 0.28 : n >= 4 ? 0.22 : 0.16);
    if (gold) startGoldReturn(state, { n, k, tier, named, kidsAll, promised: byPromise });
    kills = burst(state, n, carry.scale, false, gold, carry.scale);
    const echoes = state.cards.owned.echo;
    for (let i = 0; i < echoes; i++) lighthouse.echoes.push({ n, delay: 0.6 * (i + 1), market: inMarket });
    if (state.stats.firstBurstAt === null) state.stats.firstBurstAt = state.t;
  } else {
    emit(state, 'bankQuiet', { x: lighthouse.x, y: lighthouse.y, count: n });
  }
  noteEventBank(state, { kids, charged, tier, k, eventId, crowd });
  if (tier === 'normal') nearMiss(state, n, k);
  // v0.22 빛 머금기(infusion.js): 충전된 맡기기에서 minBank명 이상(회복 문턱과 같다). 무기 쪽 적용은 Core-W(infusionOn)
  if (charged && n >= INFUSION.minBank) {
    startInfusion(state, { n, gold: tier === 'gold' || tier === 'dazzling', captives });
    if (!state.firstNight) showRuleTip(state, 'seen-infuse', v22Text(state, 'infusion', 'first', ''), 2.6, null, 'gold');
  }
  const base = (n * (n + 1)) / 2;
  // 장날에는 처치 2마리당 빛 1(평소 4마리당 1). 손주 넷을 한 번에 데려오면 빛 +8.
  const perLight = inMarket ? EVENTS.market.killsPerLight : LIGHTHOUSE.killsPerBonusLight;
  const bonus = Math.floor(kills / perLight) + (kidsAll ? GOLD.kidsAllLight : 0);
  const firstNamed = named.find(id => id !== 'nuri') || null;
  state.stats.bankLog.push({ t: Math.round(state.t * 10) / 10, n, burst: charged, kills, k, tier, named: [...named], event: eventId, light: base + bonus, promised: byPromise });
  addLight(state, base + bonus, 'bank', n);
  // 화면 배너 한 줄: N명 맡김 · 끌고 온 적 K · +M 빛 (· 금빛 귀환!, ♥ 회복, 최대 폭발!)
  emit(state, 'bankResult', { x: lighthouse.x, y: lighthouse.y, count: n, kills, k, tier, light: base + bonus, healed, charged, named: firstNamed, event: inMarket ? 'market' : null, kidsAll, record: charged && kills > recordBefore && kills >= 5 });
  // v0.20 새벽 조건: 누리 + 구조 목표. 누리를 데려왔는데 모자라면 누리는 등대에서 기다리고, 목표를 채우는 맡기기에서 새벽이 온다.
  const waitingDone = noteRescue(state, bankedBefore);
  if ((nuri && !blockDawn(state)) || waitingDone) startDawn(state);
}

function startDawn(state) {
  const lighthouse = state.lighthouse;
  state.phase = 'dawn';
  state.endTimer = 0;
  state.stats.dawnAt = state.t;
  state.dawnBlocked = null;
  state.cards.pendingLevels = 0;
  state.cards.pendingGold = 0;
  state.cards.goldQueue = [];
  state.cards.offer = null;
  for (const enemy of state.enemies) enemy.dead = true;
  state.hazards.length = 0;
  state.moves = null; // v0.33 보스 특기의 남은 모양
  emit(state, 'dawn', { x: lighthouse.x, y: lighthouse.y });
  // v0.26 이야기 끝: 누리가 등대 불을 다시 켠다(나루는 옛 장면 그대로)
  if (state.night.id === 'orchard') say(state, 'nuri', NURI_LINES.dawn[itemChar(state)] || NURI_LINES.dawn.pio, 2.4, { x: lighthouse.x, y: lighthouse.y - 70 });
  // v0.21: 새벽빛이 땅·줄에 남은 봉인 상자도 데려온다(맡긴 것으로 친다, 부엉이가 나르는 중인 것만 빠진다)
  metaBankAllSeals(state);
}

// 아깝게 놓친 금빛(검토 회의 P0-3): 반경 안 적은 문턱 이상인데 사람이 모자랐다. "한 명만 더"를 판당 2번까지 알려 준다.
function nearMiss(state, n, k) {
  const th = goldThresholds(state);
  if (state.firstNight && state.t < GOLD.previewQuietBefore) return;
  if (k < th.k || n >= th.n || (state.stats.nearMiss || 0) >= 2) return;
  state.stats.nearMiss = (state.stats.nearMiss || 0) + 1;
  const need = th.n - n;
  const lighthouse = state.lighthouse;
  emit(state, 'nearMiss', { x: lighthouse.x, y: lighthouse.y, need, n, k });
}

// 금빛 귀환: 금빛 창 예약, 주민 반응, 기록. 폭발(burst)보다 먼저 알린다(연출 순서).
function startGoldReturn(state, { n, k, tier, named, kidsAll, promised = false }) {
  const lighthouse = state.lighthouse;
  const windows = tier === 'dazzling' ? 2 : 1;
  state.stats.golds += 1;
  if (tier === 'dazzling') state.stats.dazzling += 1;
  state.stats.goldLog.push({ t: Math.round(state.t * 10) / 10, n, k, tier, named: [...named], kidsAll, promised });
  const helpers = named.filter(id => id !== 'nuri');
  for (let i = 0; i < windows; i++) {
    state.cards.pendingGold += 1;
    state.cards.goldQueue.push({ named: helpers, kidsAll: kidsAll && i === 0 });
  }
  emit(state, 'goldReturn', { x: lighthouse.x, y: lighthouse.y, n, K: k, tier, named: helpers, kids: kidsAll });
  if (kidsAll) {
    state.stats.kidsAll = true;
    emit(state, 'kidsAll', { x: lighthouse.x, y: lighthouse.y });
  } else if (helpers.length) {
    // 함께 온 이름 있는 주민이 등대 위에서 기뻐한다.
    say(state, helpers[0], GOLD_RETURN_LINES[helpers[0]] || '', 2, { x: lighthouse.x, y: lighthouse.y - 70 });
  }
}

// 폭발 반경(맡긴 인원 n 기준).
// v0.22 껍데기 깨기(captives.js): 깨진 주인마다 최대 체력 × SHELL.breakDamage를 등대 폭발 피해로 준다(껍데기·등껍질 배율 없음).
function breakShellsOnBank(state, n) {
  const owners = shellsInReach(state, burstRadius(n));
  for (const owner of owners) {
    const damage = breakShell(state, owner);
    if (owner.type === 'beetle') damageBoss(state, damage, 'burst');
    else damageEnemy(state, owner, damage, 'burst', 0, 0, 0);
  }
  return owners.length;
}

export function burstRadius(n) {
  return Math.min(LIGHTHOUSE.burstMaxRadius, LIGHTHOUSE.burstBaseRadius + LIGHTHOUSE.burstRadiusPerVillager * n);
}

// K: 폭발 피해를 주기 전에 등대 중심 R 안에 있는 살아 있는 적 수. 보스는 여러 마리로 센다.
export function countK(state, R) {
  const lighthouse = state.lighthouse;
  const r2 = R * R;
  let k = 0;
  for (const enemy of state.grid.query(lighthouse.x, lighthouse.y, R + 24, caught)) {
    if (enemy.dead) continue;
    if (dist2(enemy.x, enemy.y, lighthouse.x, lighthouse.y) <= r2) k++;
  }
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, lighthouse.x, lighthouse.y) < (R + boss.radius) ** 2) k += GOLD.bossWeight;
  return k;
}

// 등대 폭발. 반환값은 이번 폭발로 쓰러진 적 수.
export function burst(state, n, scale, echo, gold = false, radiusScale = 1) {
  const lighthouse = state.lighthouse;
  const radius = burstRadius(n) * radiusScale;
  const chorus = state.cards.goldGifts.lullaby;
  let slept = 0;
  // v0.26 등대 불길(flare.js): 폭발 피해가 밤 세기(적 체력 곡선)를 따라간다. 보스 피해(아래 damageBoss)는 그대로다.
  const damage = (LIGHTHOUSE.burstBaseDamage + LIGHTHOUSE.burstDamagePerVillager * n) * scale * flareDamageScale(hpCurveScale(state, 'moth'));
  let kills = 0;
  const r2 = radius * radius;
  for (const enemy of state.grid.query(lighthouse.x, lighthouse.y, radius + 24, caught)) {
    if (enemy.dead) continue;
    const d2 = dist2(enemy.x, enemy.y, lighthouse.x, lighthouse.y);
    if (d2 > r2) continue;
    if (damageEnemy(state, enemy, damage, 'burst', 0, 0, 0)) {
      kills++;
    } else {
      const d = Math.sqrt(d2) || 1;
      const push = LIGHTHOUSE.knockback * 6;
      enemy.kvx = ((enemy.x - lighthouse.x) / d) * push;
      enemy.kvy = ((enemy.y - lighthouse.y) / d) * push;
      if (chorus) {
        // 합창 자장가: 살아남은 적이 3초 잠들고, 잠든 동안 더 아프게 맞는다.
        enemy.stun = Math.max(enemy.stun, EVOLVE.chorus.sleep);
        enemy.sleep = EVOLVE.chorus.sleep;
        slept++;
      } else if (state.cards.gifts.lullaby) {
        enemy.stun = Math.max(enemy.stun, GIFTS.lullaby.stun);
      }
    }
  }
  if (slept) emit(state, 'chorus', { x: lighthouse.x, y: lighthouse.y, count: slept });
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && dist2(boss.x, boss.y, lighthouse.x, lighthouse.y) < (radius + boss.radius) ** 2) {
    // 금빛 귀환이면 보스가 더 크게 휘청이고(3초) 더 아프게 맞는다(40n).
    const perVillager = gold ? GOLD.bossDamagePerVillager : LIGHTHOUSE.bossBurstDamagePerVillager;
    damageBoss(state, perVillager * Math.max(1, n) * scale, 'burst');
    boss.stagger = Math.max(boss.stagger, gold ? GOLD.bossStagger : LIGHTHOUSE.bossStagger);
  }
  if (!echo && state.cards.evolved.echo) {
    // 소용돌이 등대: 폭발 뒤 2.5초 동안 반경 안 적을 등대 쪽으로 끌어당긴다(다음 메아리가 쓸어 담게).
    const spec = EVOLVE.vortex;
    lighthouse.vortex = { x: lighthouse.x, y: lighthouse.y, r: spec.radius, until: state.t + spec.duration };
    emit(state, 'vortex', { x: lighthouse.x, y: lighthouse.y, r: spec.radius, dur: spec.duration });
  }
  // v0.26 불길로 끌기: 폭발 반경 바깥의 나방이 등대 불로 날아들어 탄다(메아리는 끌지 않는다)
  const pulled = echo ? 0 : startFlare(state, lighthouse.x, lighthouse.y, radius, flarePullRadius(radius, gold), { source: 'bank', ty: lighthouse.y - FLARE.lampRise });
  // v0.19 등대 흡입: 폭발 반경 안 빛 방울(이번 폭발로 쓰러진 적의 방울 포함)은 모두 등대로 빨려 들어가 바로 빛이 된다
  suckMotes(state, lighthouse.x, lighthouse.y, radius);
  lighthouse.flash = 1;
  state.stats.burstKills += kills;
  state.stats.maxBurstKills = Math.max(state.stats.maxBurstKills, kills);
  emit(state, 'burst', { x: lighthouse.x, y: lighthouse.y, radius, count: n, kills, echo, gold, pulled });
  return kills;
}


// 지금 레벨 구간에서 모은 비율(0~1). v0.19 아이템 판은 LIGHT_LEVELS, 옛 실험은 LEVEL_THRESHOLDS(run.levelThresholds).
export function levelProgress(state) {
  const thresholds = levelThresholds(state);
  const prev = state.level >= 2 ? thresholds[state.level - 2] : 0;
  const next = thresholds[state.level - 1];
  if (next === undefined) return 1;
  return Math.max(0, Math.min(1, (state.light - prev) / (next - prev)));
}

// ───────── 옛 카드(옛 실험 thread·graze 전용) ─────────
// 보통 카드 풀: 실험 판은 사격 카드(갈래 빛·꼬리 등불)를 빼고 그 실험 전용 강화 카드를 더한다(v0.15).
// v0.18 카드 단계 상한(무기 카드는 3단계)과 그 단계의 설명
export const cardMax = card => card.max ?? 2;
const cardLine = (card, owned) => (owned >= 2 && card.line3 ? card.line3 : owned >= 1 ? card.line2 : card.line);
// 그 캐릭터의 무기 카드: 피오(실험 없음)는 experiment null, 다올 weaver, 도담 builder
const weaponCards = state => WEAPON_CARDS.filter(card => card.experiment === (state.experiment ?? null));

function cardPool(state) {
  if (!state.experiment) return [...CARDS, ...weaponCards(state)];
  const noFire = EXPERIMENT.noFire.includes(state.experiment);
  const banned = id => EXPERIMENT.excludeCards.includes(id) || (noFire && EXPERIMENT.noFireCards.includes(id));
  const own = card => (card.experiments ? card.experiments.includes(state.experiment) : card.experiment === state.experiment);
  return [...CARDS.filter(card => !banned(card.id)), ...VERB_CARDS.filter(own), ...weaponCards(state)];
}

function goldAllowed(state, card) {
  if (!state.experiment) return true;
  if (EXPERIMENT.excludeGold.includes(card.id)) return false;
  return !(EXPERIMENT.noFire.includes(state.experiment) && EXPERIMENT.noFireGold.includes(card.id));
}

// 옛 카드 한 장(옛 모양 + v0.19 카드 계약 필드)
function legacyCardOf(state, card, extra = {}) {
  const owned = state.cards.owned[card.id] || 0;
  return offerCardShape({
    id: card.id, name: card.name, line: cardLine(card, owned), icon: card.icon, level: owned + 1, kind: 'card',
    cat: ITEM_BY_ID[card.id]?.cat || 'weapon', max: cardMax(card), isNew: owned === 0, now: null,
    ...(card.weapon ? { weapon: true } : {}), ...extra,
  });
}

function legacyCardOffer(state) {
  const cards = state.cards;
  const xform = xformOffer(state);
  if (xform) return xform;
  if (state.firstNight && cards.offersMade === 0) return ['split', 'tailLantern'].map(id => legacyCardOf(state, CARDS.find(card => card.id === id)));
  const pool = cardPool(state).filter(card => cards.owned[card.id] < cardMax(card));
  return shuffle(state, [...pool]).slice(0, 3).map(card => legacyCardOf(state, card));
}

// v0.14 실험: 레벨 3·6에 처음 오를 때 변신 카드 창. 빛실은 레벨 3 둘 중 하나, 레벨 6은 달팽이 감기 + 지금 카드 2장.
// 스침 불꽃은 레벨 3 셋 중 하나, 레벨 6은 남은 둘 + 지금 카드 1장.
// v0.19: 다올(weaver)의 변신 카드(당김 고리·달팽이 감기)는 없앴다(달팽이 감기는 빛실 진화 「별 감기」가 된다). 도담도 없다.
function xformOffer(state) {
  const exp = state.experiment;
  if (exp !== 'thread' && exp !== 'graze') return null;
  const cards = state.cards;
  cards.xformDone = cards.xformDone || {};
  const level = EXPERIMENT.xformLevels.find(at => state.level >= at && !cards.xformDone[at]);
  if (!level) return null;
  cards.xformDone[level] = true;
  const pick = ids => ids.map(id => offerCardShape({ ...XFORM_CARDS[id], kind: 'xform', cat: 'weapon', level: 1, max: 1, isNew: true }));
  const normal = count => {
    const pool = cardPool(state).filter(card => cards.owned[card.id] < cardMax(card));
    return shuffle(state, [...pool]).slice(0, count).map(card => legacyCardOf(state, card));
  };
  if (exp === 'thread') {
    if (level === EXPERIMENT.xformLevels[0]) return pick(['ringEmber', 'ringPull']);
    return [...pick(['spiral']), ...normal(2)];
  }
  const owned = Object.keys(state.heat?.xform || {}).filter(id => state.heat.xform[id]);
  const rest = ['chainEmber', 'fireLane', 'emberPouch'].filter(id => !owned.includes(id));
  if (level === EXPERIMENT.xformLevels[0]) return pick(rest);
  return [...pick(rest.slice(0, 2)), ...normal(1)];
}

// ───────── v0.19 아이템 카드(피오·다올·도담) ─────────
// 카드 계약(UI): { id, cat, name, icon, kind, level, max, isNew, line, now, from, evoFor, evo, gold }
//  cat  weapon | gear | lighthouse | caravan | instant | evolution | gift
//  kind card(무기·장비·등대·구조대 단계) | instant(한 번) | gift | evolve(진화: 무기 진화·옛 금빛 진화) | goldGift | wick | xform(옛 실험)
//  level 고른 뒤 단계(1부터, 한 번·진화는 1) · now 지금 단계 한 줄(없으면 null) · evoFor 이 장비가 진화 짝인 (가진) 무기 id
//  evo 진화 카드면 { weapon, gear, item }(item = 진화하는 아이템 id) · 그 밖에 weapon(무기 카드 true, 옛 UI 호환), evoGear(무기의 짝 장비),
//  effectCat(선물 카드가 바꾸는 종류), note(금빛 카드 꼬리표) · 계약 필드는 언제나 있다(offerCardShape)
const OFFER_CARD_DEFAULTS = Object.freeze({ cat: 'weapon', kind: 'card', level: 1, max: 1, isNew: false, now: null, from: null, evoFor: null, evo: null, gold: false });
function offerCardShape(card) {
  return { ...OFFER_CARD_DEFAULTS, ...card };
}

// 선물 카드가 바꾸는 종류(색 띠는 선물, 효과 아이콘 받침은 이 종류)
const GIFT_EFFECT_CAT = Object.freeze({ bread: 'gear', cannon: 'lighthouse', lullaby: 'lighthouse', song: 'lighthouse', temper: 'gear' });

function offerItemCard(state, item, extra = {}) {
  const owned = state.cards.owned[item.id] || 0;
  const level = Math.min(item.max, owned + 1);
  const char = itemChar(state);
  return offerCardShape({
    id: item.id, cat: item.cat, name: item.name, icon: item.icon, kind: 'card', level, max: item.max, isNew: owned === 0,
    line: itemLine(item, level, char), now: owned > 0 ? itemLine(item, owned, char) : null,
    // v0.20 설명: desc(무엇을 하나) · detail(고른 뒤 단계 수치) · nowDetail(지금 단계 수치)
    desc: itemDesc(item, char), detail: itemDetail(item, level, char), nowDetail: owned > 0 ? itemDetail(item, owned, char) : null,
    evoFor: item.cat === 'gear' ? gearPairWeapon(state, item.id) : null,
    ...(item.cat === 'weapon' ? { weapon: true, evoGear: EVOLUTION_BY_WEAPON[item.id]?.gear || null } : {}),
    ...(item.legend ? { legend: true } : {}), // v0.21 전설 무기(카드 금빛 테두리)
    ...extra,
  });
}

function offerInstantCard(id, gold = false) {
  const item = ITEM_BY_ID[id];
  return offerCardShape({ id, cat: 'instant', name: gold ? `황금 ${item.name}` : item.name, icon: item.icon, kind: 'instant', line: item.levels[0], desc: item.desc || null, gold });
}

function offerGiftCard(state, gift) {
  const card = offerCardShape({ id: `gift:${gift.id}`, cat: 'gift', effectCat: GIFT_EFFECT_CAT[gift.id] || null, name: gift.name, icon: gift.id, kind: 'gift', isNew: true, line: gift.line, from: gift.from || null });
  if (gift.id === 'cannon') {
    // v0.19 도담(NPC)의 선물 = 등대 포 +1단계. 이미 최대면 등대 불빛을 가득 채운다.
    const item = ITEM_BY_ID.cannon;
    const owned = state.cards.owned.cannon || 0;
    const char = itemChar(state);
    if (owned < item.max) Object.assign(card, { level: owned + 1, max: item.max, line: itemLine(item, owned + 1, char), now: owned ? itemLine(item, owned, char) : null });
    else card.line = ITEM_BY_ID.repair.levels[0];
  }
  return card;
}

function offerEvolutionCard(evolution, state) {
  const weapon = ITEM_BY_ID[evolution.weapon];
  return offerCardShape({
    id: evolution.id, cat: 'evolution', name: evolution.name, icon: evolution.icon, kind: 'evolve', isNew: true, line: evolution.line, desc: evolution.desc || null, ...evoChoiceText(state, evolution.weapon),
    evo: { weapon: evolution.weapon, gear: evolution.gear, item: evolution.weapon }, gold: true, note: `${weapon.name} 진화`,
  });
}

// v0.27 갈래를 고르는 판에서는 진화 카드 · 상자 보상이 무기 이름과 두 갈래를 보여 준다(무엇이 될지는 바로 뒤 창에서 고른다)
function evoChoiceText(state, weaponId) {
  if (!state.cards.forms || !EVOLUTION_B_BY_WEAPON[weaponId]) return {};
  return {
    name: `${ITEM_BY_ID[weaponId].name} 진화`,
    line: `${evolutionOf(weaponId, 'a').name} 또는 ${evolutionOf(weaponId, 'b').name}`,
    desc: '진화 고르기',
    choice: true, // 상자 화면: "○○이 ○○로 진화했어요" 대신 두 갈래 이름을 보인다
  };
}

// 진화가 준비된 순서를 기록하고 사건을 낸다(상자는 먼저 준비된 진화부터, HUD 가방은 금빛 맥박)
function noteEvoReady(state) {
  if (!itemsOn(state)) return;
  const at = state.cards.evoReadyAt;
  for (const evolution of readyEvolutions(state)) {
    if (at[evolution.weapon] !== undefined) continue;
    at[evolution.weapon] = Object.keys(at).length + 1;
    emit(state, 'evoReady', { id: evolution.weapon, gear: evolution.gear, card: evolution.id, x: state.player.x, y: state.player.y });
    // v0.20 처음 보는 체계 안내(프로필 1회): 진화는 상자나 금빛 귀환에서 받는다
    if (!state.draft) showRuleTip(state, 'evoReady', `${state.cards.forms ? ITEM_BY_ID[evolution.weapon].name : evolution.name} 진화 가능! 상자나 대폭발에서 진화합니다`, 3, null, 'gold');
  }
}

// 준비된 진화(먼저 준비된 것부터. 기록이 없으면 EVOLUTIONS 순서)
function readyEvolutionsInOrder(state) {
  const at = state.cards.evoReadyAt || {};
  return readyEvolutions(state)
    .map((evolution, index) => ({ evolution, key: at[evolution.weapon] ?? 1000 + index }))
    .sort((a, b) => a.key - b.key)
    .map(item => item.evolution);
}

// 레벨업 창 후보(가중치): 그 캐릭터 무기 + 장비(4종을 가지면 가진 장비만) + 등대 + 구조대. 최대 단계는 빠진다.
// v0.21(Core-M): 봉인된 무기는 빠지고(items.isWeaponOpen), 무기도 칸(WEAPON_SLOTS 4)이 차면 가진 무기만 나온다(전설까지 무기 5개 이상).
// 전설 무기(item.legend)는 이 판에 열렸을 때만(legendOpen), 무게 × cardWeight.offer(0.5). 금빛 귀환의 "한 단계 더"도 이 풀을 쓴다.
export function offerItemPool(state, exclude = null) {
  const owned = state.cards.owned;
  const char = itemChar(state);
  const gearFull = gearCount(state) >= GEAR_SLOTS;
  const weaponFull = weaponCount(state) >= WEAPON_SLOTS; // v0.21 무기 칸 4(전설이 더해져 무기가 다섯이 됐다)
  const villageFull = villageCount(state) >= VILLAGE_SLOTS; // v0.27 등대 · 구조대는 합쳐서 네 종류
  const spec = ECONOMY.offer;
  const pool = [];
  for (const item of ITEMS) {
    if (item.instant || !itemFor(item, char)) continue;
    const level = owned[item.id] || 0;
    if (level >= item.max || (item.cat === 'gear' && gearFull && level === 0)) continue;
    if (villageFull && level === 0 && isVillageItem(item)) continue;
    if (item.cat === 'weapon' && (!isWeaponOpen(state, item.id) || (weaponFull && level === 0))) continue;
    if (exclude && exclude.has(item.id)) continue;
    if (!legendOfferable(state, item, level, weaponFull)) continue;
    // v0.21 전설은 레벨업 창에 덜 나온다(무게 × cardWeight.offer)
    pool.push({ item, weight: (spec.weights[item.cat] || 1) * (level > 0 ? spec.ownedBonus : 1) * itemCardWeight(item, 'offer') });
  }
  return pool;
}

// v0.21(Core-W): 전설은 이 판에 열렸을 때만(legendOpen), 새 무기는 무기 칸이 남았을 때만 나온다.
// 봉인 무기 거르기(isWeaponOpen)는 core-m 몫이라 여기서는 전설과 무기 칸만 본다.
function legendOfferable(state, item, level, weaponFull) {
  if (item.cat !== 'weapon' || level > 0) return true;
  if (weaponFull) return false;
  return !item.legend || legendOpen(state, item.id);
}

// 가중치 뽑기(뽑은 것은 pool에서 뺀다)
function econDrawWeighted(state, pool) {
  let total = 0;
  for (const entry of pool) total += entry.weight;
  let roll = state.rng.next() * total;
  for (let i = 0; i < pool.length; i++) {
    roll -= pool[i].weight;
    if (roll < 0) return pool.splice(i, 1)[0].item;
  }
  return pool.pop().item;
}

// 보통 레벨업 창 3장. exclude(다시 뽑기)에 든 아이템은 되도록 다시 내지 않는다.
function offerItemWindow(state, exclude = null) {
  const cards = state.cards;
  const spec = ECONOMY.offer;
  if (state.firstNight && cards.offersMade === 0 && !exclude) {
    // 첫 판 첫 창: 정해진 2장(빛탄 2단계와 꼬리 등불)
    cards.fixedOffer = true;
    return ['split', 'tailLantern'].map(id => offerItemCard(state, ITEM_BY_ID[id]));
  }
  cards.fixedOffer = false;
  const owned = cards.owned;
  let pool = offerItemPool(state, exclude);
  const picks = [];
  // 레벨 2·3·4 창에는 아직 없는 무기를 1장 넣는다(이 창이 몇 레벨 창인지: 밀린 창까지 센다)
  // v0.21 3차(Core-W): 무기를 freshWeaponOwnedMax(3)개 이상 가졌으면 보장하지 않는다. 모든 캐릭터에 같은 규칙.
  // 봉인을 풀수록 새 무기가 강제로 끼어 주 무기 올리기·진화가 늦었다(QA A/B: 도담 풂 45% · 안 풂 75%).
  let fresh = null;
  const windowLevel = state.level - cards.pendingLevels + 1;
  if (spec.freshWeaponLevels.includes(windowLevel) && weaponCount(state) < spec.freshWeaponOwnedMax) {
    let candidates = pool.filter(entry => entry.item.cat === 'weapon' && !(owned[entry.item.id] > 0));
    if (!candidates.length && exclude) candidates = offerItemPool(state).filter(entry => entry.item.cat === 'weapon' && !(owned[entry.item.id] > 0));
    if (candidates.length) {
      fresh = econDrawWeighted(state, candidates);
      picks.push(fresh);
      pool = pool.filter(entry => entry.item !== fresh);
    }
  }
  while (picks.length < 3 && pool.length) picks.push(econDrawWeighted(state, pool));
  if (exclude && picks.length < 3) {
    // 다시 뽑기인데 새 후보가 모자라면 앞 창의 아이템으로 채운다
    const back = offerItemPool(state).filter(entry => !picks.includes(entry.item));
    while (picks.length < 3 && back.length) picks.push(econDrawWeighted(state, back));
  }
  const offer = shuffle(state, picks.map(item => offerItemCard(state, item)));
  // 한 번 카드: 하트·등대 불빛이 40% 이하면 50%로 한 자리를 바꾼다(새 무기 자리는 두고 뒤에서부터)
  const swap = [];
  const { player, lighthouse } = state;
  if (player.hearts <= player.maxHearts * spec.lowHearts && state.rng.chance(spec.instantChance)) swap.push('rice');
  if (lighthouse.hp <= lighthouse.maxHp * spec.lowBeacon && state.rng.chance(spec.instantChance)) swap.push('repair');
  for (const id of swap) offerPlaceCard(offer, offerInstantCard(id));
  // 고를 것이 모자라면 한 번 카드로 채운다
  if (offer.length < 3) {
    const fill = shuffle(state, ['rice', 'firework', 'pouch', ...(lighthouse.hp < lighthouse.maxHp ? ['repair'] : [])]);
    for (const id of fill) {
      if (offer.length >= 3) break;
      if (!offer.some(card => card.id === id)) offer.push(offerInstantCard(id));
    }
  }
  return offer;
}

// 창에 카드 한 장 넣기: 모자라면 붙이고, 3장이면 바꿀 자리를 고른다.
// 뒤에서부터 장비·등대·구조대 → 가진 무기 → 새 무기(레벨 2~4 보장 자리) → 한 번 → 선물 순으로 먼저 바꾼다.
function offerPlaceCard(offer, card) {
  if (offer.length < 3) {
    offer.push(card);
    return;
  }
  let best = offer.length - 1;
  let bestScore = Infinity;
  for (let i = offer.length - 1; i >= 0; i--) {
    const other = offer[i];
    const score = other.kind === 'gift' ? 9 : other.kind === 'instant' ? 8 : other.cat === 'weapon' ? (other.isNew ? 5 : 2) : 1;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  }
  offer[best] = card;
}

// ───────── v0.27 불씨 능력 창(embers.js) ─────────
// 카드 계약은 그대로 쓴다: kind 'ember', cat 'ember', line = 효과, desc = 어떻게 쓰나, from = 그 능력을 준 보스(없으면 null)
const EMBER_OPEN = 0.9; // 판이 시작되고 이만큼 뒤 첫 창(마을을 한 번 보고 나서)
const EMBER_OPEN_STEP = 1.8; // 2단계부터는 단계 이름표가 스치는 동안(자세한 소개는 출동 앞의 ui/stepIntro.js)
function emberCards(state, exclude = null) {
  return drawEmbers(state, exclude).map(item => offerCardShape({ id: `ember:${item.id}`, cat: 'ember', kind: 'ember', name: item.name, line: item.line, desc: item.tip, icon: item.id, isNew: true, from: item.boss }));
}
function offerEmber(state) {
  const cards = state.cards;
  const offer = emberCards(state);
  if (!offer.length) {
    // 남은 능력이 없으면 창 없이 넘긴다
    state.embers.queue.shift();
    return;
  }
  cards.offer = offer;
  cards.offerGold = false;
  cards.offerEmber = true;
  cards.fixedOffer = false;
  state.embers.offers.push(offer.map(card => card.icon));
  state.phase = 'cards';
  state.timeScale = 0.1;
  emit(state, 'cardsOffered', { cards: offer.map(card => card.id), level: state.level, gold: false, ember: true });
}

// ───────── v0.27 진화 갈래 창(items.js EVOLUTIONS · EVOLUTIONS_B, 움직임은 evoForms.js) ─────────
// 진화를 받으면(상자 · 금빛 귀환) 바로 뒤에 여는 창: 같은 무기의 두 진화 가운데 하나를 고른다. 다시 뽑기는 없다.
function formCard(weaponId, form) {
  const evolution = evolutionOf(weaponId, form);
  return offerCardShape({
    id: `form:${weaponId}:${form}`, cat: 'evolution', kind: 'form', form, name: evolution.name, line: evolution.line, desc: evolution.desc || null, icon: evolution.icon, isNew: true, gold: true,
    evo: { weapon: weaponId, gear: evolution.gear, item: weaponId }, note: `${ITEM_BY_ID[weaponId].name} 진화`,
  });
}
function offerForm(state) {
  const cards = state.cards;
  const { weapon } = cards.formQueue[0];
  cards.offer = [formCard(weapon, 'a'), formCard(weapon, 'b')];
  cards.offerGold = false;
  cards.offerEmber = false;
  cards.offerForm = weapon;
  cards.fixedOffer = true;
  state.phase = 'cards';
  state.timeScale = 0.1;
  emit(state, 'cardsOffered', { cards: cards.offer.map(card => card.id), level: state.level, gold: false, form: weapon });
}
// 진화를 받았다(금빛 창 · 상자). 갈래를 고르는 판이면 창을 밀어 두고 null, 아니면 옛 규칙대로 첫째 진화가 바로 켜지고 무기 id
function grantEvolution(state, id, card, via) {
  const cards = state.cards;
  if (cards.forms && EVOLUTION_B_BY_WEAPON[id]) {
    cards.formQueue.push({ weapon: id, via });
    return null;
  }
  cards.evolved[id] = true;
  logItemEvolution(state, id, card, via);
  return id;
}
function applyForm(state, card) {
  const cards = state.cards;
  const id = card.evo.weapon;
  const from = cards.formQueue.find(item => item.weapon === id);
  cards.formQueue = cards.formQueue.filter(item => item !== from);
  if (card.form === 'b') cards.evolvedB[id] = true;
  else cards.evolved[id] = true;
  logItemEvolution(state, id, evolutionOf(id, card.form).id, from ? from.via : 'gold', card.form);
  return id;
}

// v0.28 첫 창(무기 고르기)이 밀려 있나. 첫 판은 첫 레벨업 창이 그 몫을 한다
const startPending = state => Boolean(state.draft && state.draft.start && !state.firstNight);
function openKitWindow(state, offer, kind) {
  const cards = state.cards;
  cards.offer = offer;
  cards.offerGold = false;
  cards.offerEmber = false;
  cards.offerKit = kind; // 'start' | 'fuse' | 'level'
  cards.fixedOffer = kind === 'fuse';
  state.phase = 'cards';
  state.timeScale = 0.1;
  emit(state, 'cardsOffered', { cards: offer.map(card => card.id), level: state.level, gold: false, kit: kind });
}

function windowsPending(state) {
  const cards = state.cards;
  return startPending(state) || fusePending(state) || Boolean(cards.formQueue && cards.formQueue.length) || emberPending(state) || cards.pendingGold > 0 || cards.pendingLevels > 0;
}
// 밀린 창 하나: 진화 갈래 → 불씨 → 금빛 → 레벨업
function openNextWindow(state) {
  if (startPending(state)) openKitWindow(state, kitStartWindow(state), 'start');
  else if (fusePending(state)) openKitWindow(state, fuseChoices(state).map(pair => kitFuseCard(state, pair)), 'fuse');
  else if (state.cards.formQueue && state.cards.formQueue.length) offerForm(state);
  else if (emberPending(state)) offerEmber(state);
  else if (state.cards.pendingGold > 0) offerGold(state);
  else if (state.cards.pendingLevels > 0) offerCards(state);
}

function offerCards(state) {
  const cards = state.cards;
  let offer;
  cards.offerKit = null;
  if (state.draft) {
    // 첫 판의 첫 창 = 무기 고르기(판이 시작되자마자 묻지 않고 첫 등대에서 묻는다)
    cards.offerKit = state.draft.start ? 'start' : 'level';
    offer = state.draft.start ? kitStartWindow(state) : kitWindow(state);
  } else if (itemsOn(state)) {
    offer = offerItemWindow(state);
  } else {
    cards.fixedOffer = state.firstNight && cards.offersMade === 0;
    offer = legacyCardOffer(state);
  }
  const gift = cards.giftQueue[0];
  if (gift && !(state.firstNight && cards.offersMade === 0) && cards.offerKit !== 'start') {
    const card = offerGiftCard(state, gift);
    // 옛 실험 판은 예전처럼 마지막 자리를 바꾼다(옛 판 재현 유지)
    if (itemsOn(state)) offerPlaceCard(offer, card);
    else if (offer.length >= 3) offer[offer.length - 1] = card;
    else offer.push(card);
    gift.offered += 1;
  }
  if (!offer.length) offer = [offerCardShape({ id: 'rest', name: '주먹밥', line: '하트 2개 회복', icon: 'heart', kind: 'card', cat: 'instant' })];
  cards.offer = offer;
  cards.offerGold = false;
  cards.offersMade += 1;
  state.phase = 'cards';
  state.timeScale = 0.1;
  emit(state, 'cardsOffered', { cards: offer.map(card => card.id), level: state.level, gold: false, ...(cards.offerKit ? { kit: cards.offerKit } : {}) });
}

// 다시 뽑기가 되는 창인가: v0.19 아이템 판의 보통 레벨업 창(금빛 창·첫 판 정해진 창·변신 창은 안 된다)
export function canReroll(state) {
  const cards = state.cards;
  return state.phase === 'cards' && Boolean(cards.offer) && !cards.offerGold && cards.rerolls > 0 && itemsOn(state)
    && !cards.fixedOffer && !cards.offerForm && !cards.offer.some(card => card.kind === 'xform');
}

// 다시 뽑기(판마다 2번): 지금 보통 창을 새로 뽑는다. 선물 카드는 그 자리에 그대로 둔다.
export function rerollCards(state) {
  if (!canReroll(state)) return false;
  const cards = state.cards;
  if (cards.offerEmber) {
    const embers = state.embers;
    const seen = embers.offers.pop() || [];
    const again = emberCards(state, seen);
    embers.offers.push([...seen, ...again.map(card => card.icon)]);
    cards.offer = again;
    cards.rerolls -= 1;
    state.stats.rerollsUsed += 1;
    emit(state, 'rerolled', { left: cards.rerolls, cards: again.map(card => card.id), level: state.level, ember: true });
    return true;
  }
  const gift = cards.offer.find(card => card.kind === 'gift') || null;
  const exclude = new Set(cards.offer.filter(card => card.kind === 'card').map(card => card.id));
  const offer = cards.offerKit === 'start' ? kitStartWindow(state, new Set([...state.draft.startOffer])) : state.draft ? kitWindow(state, exclude) : offerItemWindow(state, exclude);
  if (gift) offerPlaceCard(offer, gift);
  cards.offer = offer;
  cards.rerolls -= 1;
  state.stats.rerollsUsed += 1;
  emit(state, 'rerolled', { left: cards.rerolls, cards: offer.map(card => card.id), level: state.level });
  return true;
}

// 금빛 등불 창: 3장.
// v0.19 아이템 판: ① 준비된 무기 진화(먼저 준비된 것부터) ② 옛 금빛 진화(꼬리 등불·매듭·메아리)와 금빛 선물 ③ 모자라면 금빛 심지
// ④ 그래도 모자라면 아직 없는 꼬리 등불·매듭·메아리의 진화(그 아이템 포함) ⑤ 아이템 한 단계 더 ⑥ 금빛 주먹밥. 도감에 없는 것부터 보인다.
// 옛 실험(thread·graze)은 옛 규칙 그대로(가진 기본 카드의 진화 · 금빛 선물 · 금빛 심지 · 금빛 쉼).
function offerGold(state) {
  const cards = state.cards;
  const items = itemsOn(state);
  const context = cards.goldQueue.shift() || { named: [], kidsAll: false };
  if (state.draft) {
    cards.offer = kitGoldWindow(state, context, offerGoldCard);
    cards.offerKit = 'level';
    openedGold(state);
    return;
  }
  const codex = state.options.codex || {};
  const codexKey = card => card.base || card.gift || card.id;
  const ready = [];
  for (const card of GOLD_CARDS) {
    if (!goldAllowed(state, card) && !items) continue;
    // v0.19: 별가루 부채(evo:split)는 무기 진화 규칙(빛탄 최대 + 부싯돌)으로 옮겼다. 꼬리 등불은 모든 캐릭터에게 나온다.
    if (items && card.kind === 'evolve' && card.base === 'split') continue;
    if (card.kind === 'evolve' && cards.owned[card.base] > 0 && !cards.evolved[card.base]) ready.push(card);
    if (card.kind === 'goldGift' && !cards.goldGifts[card.gift]
      && (context.named.includes(card.from) || cards.gifts[card.gift] || (context.kidsAll && card.gift === 'bread'))
      && !(items && card.gift === 'cannon' && (cards.owned.cannon || 0) >= ITEM_BY_ID.cannon.max)) ready.push(card);
  }
  // 무기 진화가 맨 앞(손주 넷이면 잔칫상 자리 하나는 남긴다)
  const feast = context.kidsAll ? ready.find(card => card.gift === 'bread') : null;
  const evolutions = items ? readyEvolutionsInOrder(state).slice(0, feast ? 2 : 3).map(evolution => offerEvolutionCard(evolution, state)) : [];
  const offer = [];
  if (feast) offer.push(feast);
  const pick = (pool, limit) => {
    const rest = pool.filter(card => !offer.includes(card));
    shuffle(state, rest);
    rest.sort((a, b) => (codex[codexKey(a)] ? 1 : 0) - (codex[codexKey(b)] ? 1 : 0));
    for (const card of rest) {
      if (offer.length >= limit) break;
      offer.push(card);
    }
  };
  pick(ready, 3 - evolutions.length);
  const wicks = state.stats.cards.filter(item => item.id === 'wick').length;
  if (offer.length + evolutions.length < 3 && wicks < 2) offer.push(GOLD_CARDS.find(card => card.kind === 'wick'));
  if (offer.length + evolutions.length < 3) {
    pick(GOLD_CARDS.filter(card => card.kind === 'evolve' && (items ? card.base !== 'split' : goldAllowed(state, card)) && !cards.evolved[card.base] && !cards.owned[card.base]), 3 - evolutions.length);
  }
  // 금빛 카드가 바닥나면(진화를 다 했고 선물 자격이 없으면) 한 단계 더, 그래도 없으면 금빛 주먹밥(옛 실험은 id 'rest', 이름은 같다)으로 채운다.
  const extras = [];
  const filled = () => offer.length + evolutions.length + extras.length;
  if (filled() < 3) {
    if (items) {
      const pool = offerItemPool(state);
      while (filled() < 3 && pool.length) {
        const item = econDrawWeighted(state, pool);
        extras.push(offerItemCard(state, item, { name: `황금 ${item.name}`, gold: true, note: '한 단계 더' }));
      }
      if (filled() < 3) extras.push({ ...offerInstantCard('rice', true), note: null }); // v0.21(Core-R): 없는 이름 instantCard를 부르던 결함(10분 판에서 아이템이 바닥나면 멈췄다)
    } else {
      const stackable = cardPool(state).filter(card => cards.owned[card.id] < cardMax(card));
      shuffle(state, stackable);
      for (const card of stackable) {
        if (filled() >= 3) break;
        extras.push(legacyCardOf(state, card, { name: `황금 ${card.name}`, gold: true, note: '한 단계 더' }));
      }
      if (filled() < 3) extras.push(offerCardShape({ id: 'rest', name: '황금 주먹밥', line: '하트 2개 회복', icon: 'heart', kind: 'card', cat: 'instant', gold: true, note: null }));
    }
  }
  cards.offer = [...evolutions, ...offer.map(card => offerGoldCard(state, card)), ...extras];
  openedGold(state);
}
function openedGold(state) {
  const cards = state.cards;
  cards.offerGold = true;
  cards.fixedOffer = false;
  cards.offersMade += 1;
  state.phase = 'cards';
  state.timeScale = 0.1;
  state.stats.goldWindows += 1;
  emit(state, 'cardsOffered', { cards: cards.offer.map(card => card.id), level: state.level, gold: true });
}

// GOLD_CARDS 한 장 → 카드 계약 모양
function offerGoldCard(state, card) {
  const cards = state.cards;
  const baseName = card.base ? ((itemsOn(state) && ITEM_BY_ID[card.base]?.name) || CARDS.find(item => item.id === card.base)?.name || '') : '';
  const evolve = card.kind === 'evolve';
  return offerCardShape({
    id: card.id,
    cat: evolve ? 'evolution' : card.kind === 'goldGift' ? 'gift' : 'instant',
    name: card.name,
    line: card.line,
    desc: card.desc || null, // v0.20 설명(config GOLD_CARDS)
    icon: card.icon,
    kind: card.kind,
    isNew: evolve || card.kind === 'goldGift',
    from: card.from || null,
    evo: evolve ? { weapon: null, gear: null, item: card.base } : null,
    ...(card.kind === 'goldGift' ? { effectCat: GIFT_EFFECT_CAT[card.gift] || null } : {}),
    gold: true,
    note: card.base && !cards.owned[card.base] ? `${baseName} 포함` : evolve ? `${baseName} 진화` : null,
  });
}

// 테스트·캡처용: 금빛 귀환 없이 금빛 창을 바로 연다(main.js의 __afterlight.debug.offerGold).
export function forceGoldWindow(state, context = { named: ['dodam'], kidsAll: false }) {
  if (state.phase !== 'playing') return false;
  state.cards.pendingGold += 1;
  state.cards.goldQueue.unshift(context);
  offerGold(state);
  return true;
}

function shuffle(state, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = state.rng.int(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// ───────── 고른 것 적용 ─────────
// 진화 기록(결과 화면·QA)
function logItemEvolution(state, id, card, via, form = 'a') {
  state.stats.evolutions.push({ id, card, t: Math.round(state.t * 10) / 10, via, ...(form === 'b' ? { form } : {}) });
}

// 금빛 카드 적용. 금빛 선물은 기본 선물의 효과를 포함한다. 진화(무기 진화 포함)는 evolved[아이템 id] = true.
function applyGold(state, card) {
  const cards = state.cards;
  const { player, lighthouse } = state;
  if (card.kind === 'evolve') {
    const base = card.id.slice(4);
    if (!cards.owned[base]) cards.owned[base] = 1;
    return grantEvolution(state, base, card.id, 'gold');
  }
  if (card.kind === 'goldGift') {
    const gift = card.id.slice(5);
    cards.gifts[gift] = true;
    cards.goldGifts[gift] = true;
    cards.giftQueue = cards.giftQueue.filter(item => item.id !== gift);
    if (gift === 'bread') {
      player.maxHearts += GIFTS.bread.maxHeartBonus;
      player.hearts = player.maxHearts;
      player.guard = true;
    }
    // v0.19 쌍둥이 포 = 등대 포 최대 단계(3단계 = 포 2문)
    if (gift === 'cannon') cards.owned.cannon = Math.max(cards.owned.cannon || 0, ITEM_BY_ID.cannon.max);
    return gift;
  }
  // 금빛 심지
  player.maxHearts += EVOLVE.wick.maxHearts;
  player.hearts = Math.min(player.maxHearts, player.hearts + EVOLVE.wick.maxHearts);
  if (lighthouse.charge < 1) {
    lighthouse.charge = 1;
    emit(state, 'lighthouseReady', { x: lighthouse.x, y: lighthouse.y });
  }
  return 'wick';
}

// 이름 있는 주민의 선물(보통 창)
function applyGiftPick(state, giftId) {
  const cards = state.cards;
  cards.gifts[giftId] = true;
  cards.giftQueue = cards.giftQueue.filter(gift => gift.id !== giftId);
  if (giftId === 'bread') {
    state.player.maxHearts += GIFTS.bread.maxHeartBonus;
    state.player.hearts = state.player.maxHearts;
  }
  if (giftId === 'cannon') {
    // v0.19 도담의 선물 = 등대 포 +1단계(최대면 등대 불빛 가득)
    const max = ITEM_BY_ID.cannon.max;
    if ((cards.owned.cannon || 0) < max) cards.owned.cannon = (cards.owned.cannon || 0) + 1;
    else repairLighthouse(state, state.lighthouse.maxHp, 'gift');
  }
  // v0.21 대장장이 모루의 선물 담금질: 그 판 끝까지 주는 피해 ×META.moru.temper(훈련 곱에 얹어 gearMult가 함께 곱한다).
  // 모루는 성장 판(state.meta)에만 나온다.
  if (giftId === 'temper' && state.meta) state.meta.mult.damage = Math.round(state.meta.mult.damage * META.moru.temper * 1e9) / 1e9;
}

// 단계 하나 올리기(무기·장비·등대·구조대, 옛 카드). 두꺼운 외투는 고를 때 최대 하트 +1(그만큼 회복). 올린 뒤 단계를 돌려준다.
export function applyLevel(state, id) {
  const cards = state.cards;
  const item = ITEM_BY_ID[id];
  const before = cards.owned[id] || 0;
  if (item && !item.instant && before >= item.max) return before;
  cards.owned[id] = before + 1;
  if (id === 'coat') {
    state.player.maxHearts += 1;
    state.player.hearts = Math.min(state.player.maxHearts, state.player.hearts + 1);
  }
  return cards.owned[id];
}

// 한 번 아이템: 주먹밥(하트 2) · 등대 수리(가득) · 불꽃놀이(화면 안 적 모두 60) · 빛 주머니(지금 레벨 구간의 50%)
export function applyInstant(state, id) {
  const spec = ECONOMY.offer;
  if (id === 'rice' || id === 'rest') {
    healPlayer(state, spec.riceHeal);
  } else if (id === 'repair') {
    repairLighthouse(state, state.lighthouse.maxHp, 'repair');
  } else if (id === 'firework') {
    fireworkInstant(state);
  } else if (id === 'pouch') {
    const thresholds = levelThresholds(state);
    const prev = state.level >= 2 ? thresholds[state.level - 2] : 0;
    const next = thresholds[state.level - 1];
    // 마지막 레벨이면 마지막 구간을 기준으로 한다
    const span = next !== undefined ? next - prev : thresholds[thresholds.length - 1] - (thresholds[thresholds.length - 2] || 0);
    addLight(state, Math.max(1, Math.ceil(span * spec.pouchShare)), 'pouch');
  }
}

// 불꽃놀이: 피오 기준 화면 상자 안 적 모두에게 큰 피해(연습 무리 제외). 보스도 맞는다.
const fireworkInstantHits = [];
function fireworkInstant(state) {
  const { halfW, halfH, damage } = ECONOMY.offer.firework;
  const { player } = state;
  let hits = 0;
  let kills = 0;
  fireworkInstantHits.length = 0;
  for (const enemy of state.enemies) {
    if (!enemy.dead && !enemy.practice && Math.abs(enemy.x - player.x) <= halfW && Math.abs(enemy.y - player.y) <= halfH) fireworkInstantHits.push(enemy);
  }
  for (const enemy of fireworkInstantHits) {
    hits++;
    if (damageEnemy(state, enemy, damage, 'firework', 0, 0, 0)) kills++;
  }
  fireworkInstantHits.length = 0;
  const boss = state.boss;
  if (boss && boss.state !== 'dead' && boss.state !== 'enter' && Math.abs(boss.x - player.x) <= halfW && Math.abs(boss.y - player.y) <= halfH) {
    damageBoss(state, damage, 'firework');
    hits++;
  }
  emit(state, 'firework', { x: player.x, y: player.y, halfW, halfH, hits, kills });
}

export function chooseCard(state, id) {
  const cards = state.cards;
  if (state.phase !== 'cards' || !cards.offer) return false;
  const card = cards.offer.find(item => item.id === id);
  if (!card) return false;
  const wasGold = cards.offerGold;
  const wasEmber = Boolean(cards.offerEmber);
  const wasForm = Boolean(cards.offerForm);
  const kit = cards.offerKit || null;
  let shown = null;
  if (card.kind === 'fuse') {
    applyFuse(state, card.pair.weapon, card.pair.el);
  } else if (card.kit && card.kind === 'card') {
    kitLevelUp(state, id, card.level - card.was);
  } else if (card.kind === 'form') {
    shown = applyForm(state, card);
  } else if (card.kind === 'ember') {
    gainPower(state, card.icon);
  } else if (card.kind === 'evolve' || card.kind === 'goldGift' || card.kind === 'wick') {
    shown = applyGold(state, card);
  } else if (card.kind === 'xform') {
    if (state.experiment === 'thread' || state.experiment === 'weaver') applyThreadXform(state, id);
    else if (state.experiment === 'graze') applyHeatXform(state, id);
  } else if (card.kind === 'gift') {
    applyGiftPick(state, id.slice(5));
  } else if (card.kind === 'instant' || id === 'rest') {
    applyInstant(state, id);
  } else {
    applyLevel(state, id);
  }
  if (state.draft) noteFuseReady(state);
  else noteEvoReady(state);
  // 고르지 않은 선물은 다음 레벨업에 한 번 더 나오고, 두 번 지나가면 사라진다.
  const skipped = cards.offer.find(item => item.kind === 'gift' && item.id !== id);
  if (skipped) {
    const gift = cards.giftQueue.find(item => `gift:${item.id}` === skipped.id);
    if (gift && gift.offered >= 2) cards.giftQueue = cards.giftQueue.filter(item => item !== gift);
  }
  state.stats.cards.push({ id, level: state.level, t: Math.round(state.t * 10) / 10 });
  if (wasForm || kit === 'fuse') { /* 고를 차례(formQueue · draft.want)는 applyForm · applyFuse가 비웠다 */ } else if (kit === 'start' && startPending(state)) { /* 아래에서 첫 창을 센다 */ }
  else if (wasEmber) state.embers.queue.shift();
  else if (wasGold) {
    cards.pendingGold = Math.max(0, cards.pendingGold - 1);
    if (state.draft && cards.pendingLevels > 0) cards.pendingLevels -= 1; // v0.28 금빛 창은 밀린 레벨업 창 하나를 대신한다(두 단계짜리 레벨업)
  }
  else cards.pendingLevels = Math.max(0, cards.pendingLevels - 1);
  cards.offer = null;
  cards.offerGold = false;
  cards.offerEmber = false;
  cards.offerForm = null;
  cards.offerKit = null;
  cards.fixedOffer = false;
  if (kit === 'start') {
    // 첫 판은 첫 레벨업 창에서 고른다. v0.32 시작 아이템 '무기 하나 더'는 첫 창이 두 번 열린다
    state.draft.startPicks = (state.draft.startPicks || 1) - 1;
    state.draft.start = state.draft.startPicks > 0;
  }
  emit(state, 'cardChosen', { id, kind: card.kind, cat: card.cat, level: card.level, from: card.from || null, gold: wasGold, ...(card.el ? { el: card.el } : {}) });
  if (shown) emit(state, 'evolved', { id: shown, card: card.kind === 'form' ? evolutionOf(shown, card.form).id : id, form: card.form || 'a', x: state.player.x, y: state.player.y });
  if (windowsPending(state) && !cardsHeld(state)) {
    openNextWindow(state);
  }
  if (!cards.offer) {
    state.phase = 'playing';
    state.timeScale = 1;
  }
  return true;
}

// v0.28 진화 창 "나중에": 아무것도 합치지 않고 닫는다. 원 밖으로 나갔다 오면 다시 묻는다
export function declineFuse(state) {
  const cards = state.cards;
  if (state.phase !== 'cards' || cards.offerKit !== 'fuse') return false;
  skipFuse(state);
  cards.offer = null;
  cards.offerKit = null;
  cards.fixedOffer = false;
  cards.openIn = undefined;
  state.phase = 'playing';
  state.timeScale = 1;
  emit(state, 'fuseLater', {});
  return true;
}

// ───────── 등불 상자 보상(pickups.js가 열고 받는다) ─────────
// 보상 항목 { id, cat, kind: 'level' | 'evolution' | 'instant', level, max, name, icon, line, now?, evo? }
function chestLevelReward(state, item, level) {
  const char = itemChar(state);
  const reward = { id: item.id, cat: item.cat, kind: 'level', level, max: item.max, name: item.name, icon: item.icon, line: itemLine(item, level, char), now: level > 1 ? itemLine(item, level - 1, char) : null, desc: itemDesc(item, char), detail: itemDetail(item, level, char) };
  if (item.legend) reward.legend = true; // v0.21 전설(금빛 테두리)
  return reward;
}

function chestInstantReward(id) {
  const item = ITEM_BY_ID[id];
  return { id, cat: 'instant', kind: 'instant', level: 1, max: 1, name: item.name, icon: item.icon, line: item.levels[0], desc: item.desc || null };
}

// 상자 보상 정하기(열 때 정하고 받을 때 적용한다).
// - 준비된 진화가 있으면 진화 1개(먼저 준비된 것). 금빛 상자는 진화 + 단계 2개.
// - 없으면 가진 아이템 중 최대가 아닌 것의 다음 단계 1개(금빛 상자 3개, 무기 가중 2). 같은 아이템이 또 뽑히면 그다음 단계.
// - 올릴 것이 없으면 주먹밥과 빛 주머니(금빛 상자의 모자란 단계 자리도 이것으로 채운다).
export function chestRewards(state, gold = false) {
  const spec = ECONOMY.chest;
  const rewards = [];
  let levels = gold ? spec.goldLevels : spec.levels;
  const ready = itemsOn(state) ? readyEvolutionsInOrder(state) : [];
  if (ready.length) {
    const evolution = ready[0];
    rewards.push({ id: evolution.id, cat: 'evolution', kind: 'evolution', level: 1, max: 1, name: evolution.name, icon: evolution.icon, line: evolution.line, desc: evolution.desc || null, ...evoChoiceText(state, evolution.weapon), evo: { weapon: evolution.weapon, gear: evolution.gear, item: evolution.weapon } });
    levels -= 1;
  }
  const char = itemChar(state);
  const sim = { ...state.cards.owned };
  let drawn = 0;
  for (let i = 0; i < levels; i++) {
    const pool = [];
    // v0.21 전설은 상자에 더 나온다(무게 × cardWeight.chest). 열린 전설은 아직 없어도(무기 칸이 남았으면) 상자에서 1단계로 나올 수 있다.
    const weaponFull = chestWeaponCount(sim, char, state.trial?.weapon) >= WEAPON_SLOTS;
    for (const item of ITEMS) {
      if (item.instant || !itemFor(item, char)) continue;
      // v0.21: 봉인된 무기는 빠지고(가질 수 없지만 한 번 더 막는다), 전설 무기는 무게 × cardWeight.chest(1.5)
      if (item.cat === 'weapon' && !isWeaponOpen(state, item.id)) continue;
      const level = sim[item.id] || 0;
      const fresh = level === 0 && item.legend && !weaponFull && legendOpen(state, item.id);
      if ((level > 0 || fresh) && level < item.max) pool.push({ item, weight: (item.cat === 'weapon' ? spec.weaponWeight : 1) * itemCardWeight(item, 'chest') });
    }
    if (!pool.length) break;
    const item = econDrawWeighted(state, pool);
    sim[item.id] = (sim[item.id] || 0) + 1;
    rewards.push(chestLevelReward(state, item, sim[item.id]));
    drawn++;
  }
  const fill = ['rice', 'pouch'];
  if (!rewards.length) rewards.push(...fill.map(chestInstantReward));
  else for (let i = 0; i < levels - drawn && i < fill.length; i++) rewards.push(chestInstantReward(fill[i]));
  return rewards;
}

// 상자 열림 창(phase 'chest', 시간 멈춤): 보상을 정하고 chestOpened를 낸다. UI는 룰렛 연출 뒤 "받기"(pickups.claimChest).
// 땅 상자를 주울 때(pickups.js)와 v0.21 봉인 상자를 맡길 때(bankSeals, extra = { seal }) 같은 길을 쓴다.
export function openChestWindow(state, id, x, y, gold = false, extra = null) {
  const rewards = state.draft ? kitChest(state, gold, extra && extra.el) : chestRewards(state, gold);
  // v0.28 보통 상자(한 가지)는 창을 띄우지 않고 그 자리에서 얻는다: 한 판에 창이 마흔 번 넘게 떠 흐름이 끊겼다. 무엇이 올랐는지는 화면 위 줄로 알린다
  if (state.draft && !gold && rewards.length === 1 && rewards[0].kit) {
    state.stats.chests += 1;
    applyChestRewards(state, rewards);
    emit(state, 'chestGain', { id, x, y, reward: rewards[0], ...(extra || {}) });
    return;
  }
  state.chest = { id, gold, x, y, rewards, waited: 0, ...(extra || {}) };
  state.phase = 'chest';
  state.timeScale = 0;
  state.stats.chests += 1;
  emit(state, 'chestOpened', { id, x, y, gold, rewards, ...(extra || {}) });
}

// 상자 뽑기 중의 무기 수(이미 뽑은 단계를 더한 sim 기준)
// v0.22 시험 칸(다섯째 칸, trial = 그 무기 id) 무기는 세지 않는다(items.weaponCount와 같은 규칙, Core-W)
function chestWeaponCount(sim, char, trial = null) {
  let count = 0;
  for (const item of ITEMS) if (item.cat === 'weapon' && item.id !== trial && itemFor(item, char) && (sim[item.id] || 0) > 0) count++;
  return count;
}

// 상자 보상 적용(claimChest). 진화는 기존 사건 evolved {id, card, x, y}를 낸다.
export function applyChestRewards(state, rewards) {
  const cards = state.cards;
  for (const reward of rewards) {
    if (reward.kit) {
      kitLevelUp(state, reward.id);
    } else if (reward.kind === 'evolution') {
      const id = reward.evo?.item || reward.id.slice(4);
      if (hasEvolved(state, id) || formWaiting(state, id)) continue;
      if (!grantEvolution(state, id, reward.id, 'chest')) continue; // v0.27 갈래를 고른 뒤에 진화 사건이 난다
      emit(state, 'evolved', { id, card: reward.id, x: state.player.x, y: state.player.y, via: 'chest' });
    } else if (reward.kind === 'level') {
      applyLevel(state, reward.id);
    } else if (reward.kind === 'instant') {
      applyInstant(state, reward.id);
    }
  }
  if (state.draft) noteFuseReady(state);
  else noteEvoReady(state);
}

// v0.27 막 보스를 쓰러뜨린 직후에는 불씨가 날아오는 것을 본 다음 창을 연다(emberState.gainEmber가 정한 시각까지)
function cardsHeld(state) {
  return state.t < (state.cards.holdUntil || 0);
}

// 상자 창을 닫은 뒤: 밀린 카드 창이 있으면 바로 연다(맡기기·메아리가 진행 중이면 updateLighthouse가 늦게 연다).
export function resumeAfterChest(state) {
  const cards = state.cards;
  const lighthouse = state.lighthouse;
  state.phase = 'playing';
  state.timeScale = 1;
  if (lighthouse.pending || lighthouse.echoes.length || lighthouse.absorbing.length || cardsHeld(state)) return;
  if (windowsPending(state)) {
    cards.openIn = undefined;
    openNextWindow(state);
  }
}

// ───────── HUD 가방(현황) ─────────
// 항목 { id, name, icon, level, max, line(지금 효과, 0단계면 null), next(다음 단계, 최대면 null), evolved, evoReady, evoGear, evoName, evoHas }
// weapons: 그 캐릭터 무기 4개(ITEMS 순서, 0단계 포함) · gear/lighthouse/caravan: 가진 것만 · gifts: 받은 선물(금빛이면 evolved true)
export function itemsHud(state) {
  if (state.draft) return kitHud(state); // v0.28
  const char = itemChar(state);
  const owned = state.cards.owned;
  const evolved = state.cards.evolved;
  const ready = new Set(itemsOn(state) ? readyEvolutions(state).map(item => item.weapon) : []);
  const entry = item => {
    const level = owned[item.id] || 0;
    // v0.27 고른 갈래(form 'a' | 'b' | null). 아직 안 고른 무기는 두 갈래를 함께 알려 준다(evoAlt)
    const form = formOf(state, item.id);
    const evolution = evolutionOf(item.id, form || 'a');
    const alt = !form && state.cards.forms ? evolutionOf(item.id, 'b') : null;
    return {
      id: item.id,
      cat: item.cat,
      name: item.name,
      icon: item.icon,
      level,
      max: item.max,
      line: level > 0 ? itemLine(item, level, char) : null,
      next: level < item.max ? itemLine(item, level + 1, char) : null,
      // v0.20 설명: desc · detail(지금 단계 수치) · nextDetail(다음 단계 수치) · evoDesc(진화하면)
      desc: itemDesc(item, char),
      detail: level > 0 ? itemDetail(item, level, char) : null,
      nextDetail: level < item.max ? itemDetail(item, level + 1, char) : null,
      evoDesc: evolution ? evolution.desc || evolution.line : null,
      evolved: Boolean(evolved[item.id]) || form !== null,
      form,
      evoAlt: alt ? alt.name : null,
      evoReady: ready.has(item.id),
      evoGear: evolution ? evolution.gear : null,
      evoName: evolution ? evolution.name : null,
      evoHas: evolution ? (owned[evolution.gear] || 0) > 0 : false,
      // v0.21 봉인된 무기(대장간에서 아직 안 풀었다: 이 판 카드·상자에 안 나온다). 전설 무기는 legend
      sealed: item.cat === 'weapon' && !isWeaponOpen(state, item.id),
      legend: Boolean(item.legend),
      // v0.22 대장간 ★(0~5, 무기만. UI가 아이콘 테두리 동·은·금으로 보인다, Core-W)
      ...(item.cat === 'weapon' ? { star: forgeStar(state, item.id) } : {}),
    };
  };
  const ownedOf = cat => ITEMS.filter(item => item.cat === cat && (owned[item.id] || 0) > 0 && itemFor(item, char)).map(entry);
  const gifts = [];
  for (const info of NAMED) {
    const gift = info.gift;
    if (!state.cards.gifts[gift.id]) continue;
    const gold = GOLD_CARDS.find(card => card.kind === 'goldGift' && card.gift === gift.id);
    const golden = Boolean(state.cards.goldGifts[gift.id]);
    gifts.push({ id: gift.id, cat: 'gift', name: golden && gold ? gold.name : gift.name, icon: golden && gold ? gold.icon : gift.id, level: 1, max: 1, line: golden && gold ? gold.line : gift.line, next: null, evolved: golden, evoReady: false, evoGear: null, evoName: null, evoHas: false, from: info.id });
  }
  return {
    weapons: charWeapons(char).map(entry),
    gear: ownedOf('gear'),
    lighthouse: ownedOf('lighthouse'),
    caravan: ownedOf('caravan'),
    gifts,
    // v0.22 시험 칸(§5): 그 판에서 처음 맡긴 봉인 무기 { id, level } | null(Core-W)
    trial: state.trial ? { id: state.trial.weapon, level: owned[state.trial.weapon] || 0 } : null,
  };
}
