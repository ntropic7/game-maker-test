// v0.27 불씨 능력(설계 docs/design/afterlight-v027-embers.md §4): 한 판에 세 번, 셋 중 하나를 고른다.
// 첫 번째는 판이 시작되자마자(등불에 남은 작은 불씨), 두 번째 · 세 번째는 왕밤송이 · 왕거미에게서 불씨를 되찾은 뒤
// (그 보스에게서 온 능력이 꼭 한 장 나온다). 숫자보다 움직이는 법을 바꾸는 능력이다.
// 이 파일은 목록 · 뽑기 · 고르기만 맡는다. 매 틱 움직임은 emberRun.js, 피해 · 속도 배율은 emberMult.js, 그림은 render/emberFx.js.
// 켜는 법: startNight({ embers: { open: [id…], avoid: [id…] } }). 없으면(옛 테스트 · 첫 판) 능력 창이 열리지 않는다.
import { EMBER_POWERS } from './config.js';
import { SHIP_GEAR } from './voyageTable.js';
import { emit } from './run.js';

// 종류 · 이름 · 효과 한 줄 · 어떻게 쓰나 한 줄. boss = 그 보스를 쓰러뜨린 뒤에만 나온다, step = 그 단계를 깨면 열린다(0 = 처음부터)
// 종류(v0.39): hit 공격 · self 나(바다에서는 배) · home 마을(바다에서는 등대). 한 창의 세 장은 종류가 모두 다르다(오너 테스트 #15 "한종류씩 세종류만")
const ebDef = (id, kind, name, line, tip, extra = {}) => Object.freeze({ id, kind, name, line, tip, boss: null, step: 0, ...extra });
const EB_KINDS = Object.freeze(['hit', 'self', 'home']);
export const emberKindName = (kind, sea = false) => (sea ? { hit: '공격', self: '배', home: '등대' } : { hit: '공격', self: '몸', home: '마을' })[kind] || '';
export const EMBER_LIST = Object.freeze([
  ebDef('trail', 'self', '불 발자국', '지나간 자리가 불탑니다', ''),
  ebDef('crowd', 'home', '응원단', '따라오는 주민 1명당 공격력 +3%', '최대 +60%'),
  ebDef('solo', 'self', '나 홀로', '따라오는 주민이 없으면 공격력 +40%, 이동 속도 +15%', ''),
  ebDef('chain', 'hit', '연쇄 폭발', '쓰러진 적이 가끔 폭발합니다', ''),
  ebDef('posts', 'home', '가로등 대포', '켜진 가로등이 적을 쏩니다', '가로등이 2배 오래 켜져 있습니다'),
  ebDef('walker', 'home', '걸어 다니는 등대', '주민을 구출하면 몇 초 동안 내 주변에서도 빛이 터집니다', '많이 구출할수록 오래갑니다'),
  ebDef('popup', 'hit', '레벨업 폭죽', '레벨이 오를 때마다 주변이 폭발합니다', ''),
  ebDef('friend', 'hit', '빛 구슬', '잡은 적이 가끔 빛 구슬로 변합니다', '내 주위를 돌다가 적에게 날아갑니다', { step: 1 }),
  ebDef('glass', 'self', '유리 대포', '공격력 +60%, 대신 최대 하트가 3개로 줄어듭니다', '', { step: 1 }),
  ebDef('greed', 'self', '욕심쟁이', '경험치 +60%, 엽전 +50%, 대신 적도 12% 많아집니다', '', { step: 2 }),
  ebDef('stand', 'self', '모닥불', '가만히 서 있으면 주변에 불이 번집니다', '오래 서 있을수록 넓어집니다', { step: 3 }),
  ebDef('quick', 'home', '고속 충전', '등대 충전 속도 2배', '', { step: 4 }),
  ebDef('spikes', 'hit', '빛 화살', '6초마다 사방으로 화살을 쏩니다', '맞았을 때도 쏩니다', { boss: 'kingBurr' }),
  ebDef('roller', 'hit', '불덩이', '불덩이가 화면 안을 튕겨 다닙니다', '', { boss: 'kingBurr' }),
  ebDef('webs', 'self', '끈끈이', '지나간 자리에 끈끈이가 남습니다', '밟은 적은 느려지고 피해를 30% 더 받습니다', { boss: 'queenSpider' }),
  ebDef('brood', 'hit', '종이비행기', '종이비행기 세 대가 적을 들이받습니다', '', { boss: 'queenSpider' }),
  // v0.33에 갯마을 보스가 주던 것. v0.35부터 바다에서는 배 장비를 고르므로 단계를 깨면 열린다
  ebDef('surf', 'self', '파도타기', '쉬지 않고 달리면 점점 빨라집니다', '멈추면 물결이 터져 적을 밀어냅니다', { step: 2 }),
  ebDef('guard', 'self', '물방울 방패', '공격을 한 번 막아 줍니다', '20초마다 다시 생깁니다', { step: 3 }),
  ebDef('swirl', 'hit', '물 소용돌이', '6초마다 적을 한곳으로 끌어모읍니다', '', { step: 4 }),
]);
// v0.38 거북에 다는 장비(갯마을): 거북이 자랄 때와 막 보스를 잡은 뒤에 고른다. 창 · 가방 · 결과 화면은 보스 능력의 것을 함께 쓴다.
// 처음부터 모두 나온다(단계로 열지 않는다). 규칙은 voyageParts.js, 숫자는 voyageTable.js SHIP_GEAR
export const SHIP_PARTS = Object.freeze([
  ebDef('cannon', 'hit', '천자총통', '거북이 거대한 포탄을 쏩니다', '가장 큰 적을 노리고, 맞은 적을 꿰뚫고 날아갑니다'),
  ebDef('rockets', 'hit', '신기전', '로켓 화살 12발이 적을 찾아갑니다', '5초마다 쏩니다'),
  ebDef('thorns', 'home', '철갑 가시', '등딱지에 달라붙은 적을 찌릅니다', ''),
  ebDef('dragon', 'hit', '용머리', '거북이 가까운 적에게 불을 뿜습니다', ''),
  ebDef('mirror', 'home', '뒷거울', '등대 불빛이 반대쪽도 비춥니다', ''),
  ebDef('lens', 'home', '큰 유리', '등대 불빛이 훨씬 굵어집니다', ''),
  ebDef('net', 'self', '구명줄', '멀리 있는 주민도 건져 올립니다', '주민을 4명 더 데리고 다닙니다'),
  ebDef('drum', 'self', '북', '등대가 터지면 7초 동안 모든 무기가 빨라집니다', ''),
  ebDef('bombs', 'hit', '비격진천뢰', '등대가 터질 때 폭탄 7개가 날아갑니다', ''),
  ebDef('plates', 'home', '방패판', '등대 체력 +25, 등대가 받는 피해 -35%', ''),
  ebDef('sails', 'self', '쌍돛', '배가 18% 빨라지고 최대 하트 +1', ''),
]);
export const EMBER_BY_ID = Object.freeze(Object.fromEntries([...EMBER_LIST, ...SHIP_PARTS].map(item => [item.id, item])));

// 깬 단계 수(0~5)로 열려 있는 능력
export function emberOpenIds(cleared = 0) {
  return EMBER_LIST.filter(item => item.step <= cleared).map(item => item.id);
}

// 판 시작에 만든 상태(run.createRun). open이 있으면 시작하자마자 첫 창이 밀려 있다
// v0.28 draft: 첫 창은 무기 고르기(kitDraft.js)가 가져간다. 능력은 막 보스를 잡은 뒤 두 번 고른다
export function createEmbers(options, firstNight, draft = null) {
  const open = !firstNight && options && Array.isArray(options.open) ? options.open.filter(id => EMBER_BY_ID[id]) : null;
  return {
    got: 0, // 되찾은 등대 불씨 수(emberState.js)
    kinds: [],
    open,
    avoid: (options && options.avoid) || [], // 지난 판 첫 창에 나온 것(첫 창에서는 되도록 뺀다: 판마다 첫 선택이 다르게)
    powers: [], // 고른 능력(차례대로)
    on: null, // { id: config 수치 }: 배율 · 갱신이 바로 읽는다
    offers: [], // 보여 준 창마다 [id…]
    queue: open && open.length && !draft ? [{ from: null }] : [],
    dead: [], // 쓰러진 적의 자리(damage.killEnemy가 적고 emberRun.readDead가 비운다)
  };
}

export function emberPending(state) {
  return Boolean(state.embers && state.embers.queue.length);
}
// 보스에게서 불씨를 되찾은 뒤의 창(막 선물 대신). 능력이 없는 판이면 false(옛 막 선물 카드로)
export function queueEmber(state, from) {
  const embers = state.embers;
  if (!embers || (!embers.open && !state.voyage)) return false;
  embers.queue.push({ from });
  emit(state, 'emberReady', { from });
  return true;
}

// 셋 뽑기: 종류마다 한 장씩(ebSpread). 보스 창이면 그 보스 능력 하나를 꼭 넣고 나머지 두 종류를 채운다.
// 가진 것 · 앞 창에서 지나친 것 · (첫 창은) 지난 판에 본 것은 뒤로 미룬다
export function drawEmbers(state, exclude = null) {
  const embers = state.embers;
  const head = embers.queue[0] || { from: null };
  const owned = new Set(embers.powers);
  const late = new Set([...embers.offers.flat(), ...(embers.offers.length || state.voyage ? [] : embers.avoid), ...(exclude || [])]);
  if (state.voyage) return ebSpread(state, SHIP_PARTS.filter(item => !owned.has(item.id)), late);
  const fits = item => !owned.has(item.id) && embers.open.includes(item.id) && (!item.boss || embers.kinds.includes(item.boss) || item.boss === head.from);
  const list = EMBER_LIST.filter(fits);
  const own = head.from ? ebPick(state, list.filter(item => item.boss === head.from), late) : null;
  return ebSpread(state, own ? list.filter(item => item.boss !== head.from) : list, late, own);
}
// 아직 안 보인 것이 먼저, 없으면 지나친 것에서
function ebPick(state, list, late) {
  const fresh = list.filter(item => !late.has(item.id));
  const from = fresh.length ? fresh : list;
  return from.length ? from[state.rng.int(0, from.length - 1)] : null;
}
// 종류마다 한 장. 어느 종류가 바닥났을 때만 다른 종류로 채운다. 같은 종류가 늘 같은 자리에 오지 않게 섞는다
function ebSpread(state, list, late, first = null) {
  const out = first ? [first] : [];
  for (const kind of EB_KINDS) {
    if (out.some(item => item.kind === kind)) continue;
    const next = ebPick(state, list.filter(item => item.kind === kind), late);
    if (next) out.push(next);
  }
  while (out.length < 3) {
    const next = ebPick(state, list.filter(item => !out.includes(item)), late);
    if (!next) break;
    out.push(next);
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = state.rng.int(0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function gainPower(state, id) {
  const embers = state.embers;
  const item = EMBER_BY_ID[id];
  if (!embers || !item || embers.powers.includes(id)) return false;
  embers.powers.push(id);
  embers.on = { ...(embers.on || {}), [id]: SHIP_GEAR[id] || EMBER_POWERS[id] };
  const { player } = state;
  if (id === 'glass') {
    player.maxHearts = Math.min(player.maxHearts, EMBER_POWERS.glass.hearts);
    player.hearts = Math.min(player.hearts, player.maxHearts);
  }
  emit(state, 'emberPicked', { id, n: embers.powers.length, x: player.x, y: player.y });
  return true;
}

// HUD · 가방 · 요약이 읽는 목록
export function embersHud(state) {
  const embers = state.embers;
  const title = state.voyage ? '거북 장비' : '보스 능력';
  if (!embers) return { got: 0, title, powers: [] };
  return { got: embers.got, title, powers: embers.powers.map(id => ({ id, name: EMBER_BY_ID[id].name, line: EMBER_BY_ID[id].line, tip: EMBER_BY_ID[id].tip })) };
}
export function embersSummary(state) {
  const embers = state.embers;
  return embers && embers.open ? { got: embers.got, title: state.voyage ? '거북 장비' : '보스 능력', powers: [...embers.powers], offers: embers.offers.map(list => [...list]) } : null;
}
