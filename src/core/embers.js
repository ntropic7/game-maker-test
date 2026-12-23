// v0.27 불씨 능력(설계 docs/design/afterlight-v027-embers.md §4): 한 판에 세 번, 셋 중 하나를 고른다.
// 첫 번째는 판이 시작되자마자(등불에 남은 작은 불씨), 두 번째 · 세 번째는 왕밤송이 · 왕거미에게서 불씨를 되찾은 뒤
// (그 보스에게서 온 능력이 꼭 한 장 나온다). 숫자보다 움직이는 법을 바꾸는 능력이다.
// 이 파일은 목록 · 뽑기 · 고르기만 맡는다. 매 틱 움직임은 emberRun.js, 피해 · 속도 배율은 emberMult.js, 그림은 render/emberFx.js.
// 켜는 법: startNight({ embers: { open: [id…], avoid: [id…] } }). 없으면(옛 테스트 · 첫 판) 능력 창이 열리지 않는다.
import { EMBER_POWERS } from './config.js';
import { emit } from './run.js';

// 이름 · 효과 한 줄 · 어떻게 쓰나 한 줄. boss = 그 보스를 쓰러뜨린 뒤에만 나온다, step = 그 단계를 깨면 열린다(0 = 처음부터)
const ebDef = (id, name, line, tip, extra = {}) => Object.freeze({ id, name, line, tip, boss: null, step: 0, ...extra });
export const EMBER_LIST = Object.freeze([
  ebDef('trail', '불 발자국', '걸어간 자리에 불길이 남아요', '쉬지 않고 움직일수록 좋아요'),
  ebDef('crowd', '긴 줄의 힘', '줄에 선 주민 1명마다 공격력 +3%', '많이 데리고 다닐수록 강해져요. 최대 +60%'),
  ebDef('solo', '가벼운 발', '줄이 비면 공격력 +40%, 이동 속도 +15%', '주민을 등대로 빨리 데려갈수록 좋아요'),
  ebDef('chain', '연쇄 폭발', '처치한 적이 가끔 폭발해요', '적이 몰려 있을수록 크게 번져요'),
  ebDef('posts', '등롱 포대', '밝힌 등롱이 불덩이를 쏴요', '등롱이 2배 오래 켜져 있어요'),
  ebDef('walker', '걷는 등대', '주민을 등대로 데려가면 잠시 내 둘레가 계속 폭발해요', '많이 데려갈수록 오래가요'),
  ebDef('popup', '레벨업 폭죽', '레벨이 오를 때마다 폭죽이 쏟아져요', '빛 방울을 부지런히 모으세요'),
  ebDef('friend', '불나방 친구', '처치한 나방이 가끔 내 편이 돼요', '내 둘레를 돌다가 적에게 날아가 폭발해요', { step: 1 }),
  ebDef('glass', '유리 등불', '공격력 +60%, 대신 최대 하트가 3개', '맞지 않을 자신이 있을 때 고르세요', { step: 1 }),
  ebDef('greed', '욕심쟁이 등불', '경험치 +60%, 엽전 +50%. 대신 적이 늘어요', '적이 12% 더 나와요. 빨리 크는 만큼 위험해요', { step: 2 }),
  ebDef('stand', '모닥불', '멈춰 서면 둘레에 불 고리가 퍼져요', '오래 서 있을수록 커져요', { step: 3 }),
  ebDef('quick', '빠른 등대', '등대가 2배 빨리 충전돼요', '적게라도 자주 데려가세요', { step: 4 }),
  ebDef('spikes', '가시 갑옷', '6초마다, 그리고 맞을 때 가시가 사방으로 나가요', '적 한가운데로 들어가도 돼요', { boss: 'kingBurr' }),
  ebDef('roller', '구르는 밤송이', '불붙은 밤송이가 화면 안을 튕겨 다녀요', '부딪힌 적을 밀어내요', { boss: 'kingBurr' }),
  ebDef('webs', '거미줄 발자국', '지나간 자리에 거미줄이 남아 적이 느려져요', '걸린 적은 피해를 30% 더 받아요', { boss: 'queenSpider' }),
  ebDef('brood', '아기 거미', '아기 거미 셋이 따라다니며 적을 물어요', '가까운 적부터 덮쳐요', { boss: 'queenSpider' }),
]);
export const EMBER_BY_ID = Object.freeze(Object.fromEntries(EMBER_LIST.map(item => [item.id, item])));

// 깬 단계 수(0~5)로 열려 있는 능력
export function emberOpenIds(cleared = 0) {
  return EMBER_LIST.filter(item => item.step <= cleared).map(item => item.id);
}

// 판 시작에 만든 상태(run.createRun). open이 있으면 시작하자마자 첫 창이 밀려 있다
export function createEmbers(options, firstNight) {
  const open = !firstNight && options && Array.isArray(options.open) ? options.open.filter(id => EMBER_BY_ID[id]) : null;
  return {
    got: 0, // 되찾은 등대 불씨 수(emberState.js)
    kinds: [],
    open,
    avoid: (options && options.avoid) || [], // 지난 판 첫 창에 나온 것(첫 창에서는 되도록 뺀다: 판마다 첫 선택이 다르게)
    powers: [], // 고른 능력(차례대로)
    on: null, // { id: config 수치 }: 배율 · 갱신이 바로 읽는다
    offers: [], // 보여 준 창마다 [id…]
    queue: open && open.length ? [{ from: null }] : [],
    dead: [], // 쓰러진 적의 자리(damage.killEnemy가 적고 emberRun.readDead가 비운다)
  };
}

export function emberPending(state) {
  return Boolean(state.embers && state.embers.queue.length);
}
// 보스에게서 불씨를 되찾은 뒤의 창(막 선물 대신). 능력이 없는 판이면 false(옛 막 선물 카드로)
export function queueEmber(state, from) {
  const embers = state.embers;
  if (!embers || !embers.open) return false;
  embers.queue.push({ from });
  emit(state, 'emberReady', { from });
  return true;
}

// 셋 뽑기: 보스 창이면 그 보스 능력 하나를 꼭 넣는다. 가진 것 · 앞 창에서 지나친 것 · (첫 창은) 지난 판에 본 것은 뒤로 미룬다
export function drawEmbers(state, exclude = null) {
  const embers = state.embers;
  const head = embers.queue[0] || { from: null };
  const owned = new Set(embers.powers);
  const fits = item => !owned.has(item.id) && embers.open.includes(item.id) && (!item.boss || embers.kinds.includes(item.boss) || item.boss === head.from);
  const late = new Set([...embers.offers.flat(), ...(embers.offers.length ? [] : embers.avoid), ...(exclude || [])]);
  const pick = list => {
    if (!list.length) return null;
    const fresh = list.filter(item => !late.has(item.id));
    const from = fresh.length ? fresh : list;
    return from[state.rng.int(0, from.length - 1)];
  };
  const out = [];
  if (head.from) {
    const own = pick(EMBER_LIST.filter(item => item.boss === head.from && fits(item)));
    if (own) out.push(own);
  }
  while (out.length < 3) {
    const next = pick(EMBER_LIST.filter(item => fits(item) && !out.includes(item) && (!item.boss || item.boss !== head.from || !out.some(o => o.boss === item.boss))));
    if (!next) break;
    out.push(next);
  }
  // 보스 능력이 늘 첫 칸에 오지 않게 자리를 섞는다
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
  embers.on = { ...(embers.on || {}), [id]: EMBER_POWERS[id] };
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
  if (!embers) return { got: 0, powers: [] };
  return { got: embers.got, powers: embers.powers.map(id => ({ id, name: EMBER_BY_ID[id].name, line: EMBER_BY_ID[id].line, tip: EMBER_BY_ID[id].tip })) };
}
export function embersSummary(state) {
  const embers = state.embers;
  return embers && embers.open ? { got: embers.got, powers: [...embers.powers], offers: embers.offers.map(list => [...list]) } : null;
}
