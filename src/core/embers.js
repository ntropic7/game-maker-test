// v0.27 불씨 능력(설계 docs/design/afterlight-v027-embers.md §4): 한 판에 세 번, 셋 중 하나를 고른다.
// 첫 번째는 판이 시작되자마자(등불에 남은 작은 불씨), 두 번째 · 세 번째는 왕밤송이 · 왕거미에게서 불씨를 되찾은 뒤
// (그 보스에게서 온 능력이 꼭 한 장 나온다). 숫자보다 움직이는 법을 바꾸는 능력이다.
// 이 파일은 목록 · 뽑기 · 고르기만 맡는다. 매 틱 움직임은 emberRun.js, 피해 · 속도 배율은 emberMult.js, 그림은 render/emberFx.js.
// 켜는 법: startNight({ embers: { open: [id…], avoid: [id…] } }). 없으면(옛 테스트 · 첫 판) 능력 창이 열리지 않는다.
import { EMBER_POWERS } from './config.js';
import { SHIP_GEAR } from './voyageTable.js';
import { emit } from './run.js';

// 이름 · 효과 한 줄 · 어떻게 쓰나 한 줄. boss = 그 보스를 쓰러뜨린 뒤에만 나온다, step = 그 단계를 깨면 열린다(0 = 처음부터)
const ebDef = (id, name, line, tip, extra = {}) => Object.freeze({ id, name, line, tip, boss: null, step: 0, ...extra });
export const EMBER_LIST = Object.freeze([
  ebDef('trail', '불 발자국', '지나간 자리가 불탑니다', ''),
  ebDef('crowd', '응원단', '따라오는 주민 1명당 공격력 +3%', '최대 +60%'),
  ebDef('solo', '나 홀로', '따라오는 주민이 없으면 공격력 +40%, 이동 속도 +15%', ''),
  ebDef('chain', '연쇄 폭발', '쓰러진 적이 가끔 폭발합니다', ''),
  ebDef('posts', '가로등 대포', '켜진 가로등이 적을 쏩니다', '가로등이 2배 오래 켜져 있습니다'),
  ebDef('walker', '걸어 다니는 등대', '주민을 구출하면 몇 초 동안 내 주변에서도 빛이 터집니다', '많이 구출할수록 오래갑니다'),
  ebDef('popup', '레벨업 폭죽', '레벨이 오를 때마다 주변이 폭발합니다', ''),
  ebDef('friend', '빛 구슬', '잡은 적이 가끔 빛 구슬로 변합니다', '내 주위를 돌다가 적에게 날아갑니다', { step: 1 }),
  ebDef('glass', '유리 대포', '공격력 +60%, 대신 최대 하트가 3개로 줄어듭니다', '', { step: 1 }),
  ebDef('greed', '욕심쟁이', '경험치 +60%, 엽전 +50%, 대신 적도 12% 많아집니다', '', { step: 2 }),
  ebDef('stand', '모닥불', '가만히 서 있으면 주변에 불이 번집니다', '오래 서 있을수록 넓어집니다', { step: 3 }),
  ebDef('quick', '고속 충전', '등대 충전 속도 2배', '', { step: 4 }),
  ebDef('spikes', '빛 화살', '6초마다 사방으로 화살을 쏩니다', '맞았을 때도 쏩니다', { boss: 'kingBurr' }),
  ebDef('roller', '불덩이', '불덩이가 화면 안을 튕겨 다닙니다', '', { boss: 'kingBurr' }),
  ebDef('webs', '끈끈이', '지나간 자리에 끈끈이가 남습니다', '밟은 적은 느려지고 피해를 30% 더 받습니다', { boss: 'queenSpider' }),
  ebDef('brood', '종이비행기', '종이비행기 세 대가 적을 들이받습니다', '', { boss: 'queenSpider' }),
  // v0.33 갯마을 보스
  ebDef('surf', '파도타기', '쉬지 않고 달리면 점점 빨라집니다', '멈추면 물결이 터져 적을 밀어냅니다', { boss: 'kingCrab' }),
  ebDef('guard', '물방울 방패', '공격을 한 번 막아 줍니다', '20초마다 다시 생깁니다', { boss: 'kingCrab' }),
  ebDef('swirl', '물 소용돌이', '6초마다 적을 한곳으로 끌어모읍니다', '', { boss: 'kingOcto' }),
  ebDef('pearl', '진주 목걸이', '이번 판에 주운 진주 1개당 공격력 +2%', '최대 +60%', { boss: 'kingOcto' }),
]);
// v0.35 배에 다는 장비(갯마을 항해): 배가 커질 때와 막 보스를 잡은 뒤에 고른다. 창 · 가방 · 결과 화면은 불씨 능력의 것을 함께 쓴다.
// 처음부터 모두 나온다(단계로 열지 않는다). 규칙은 voyageParts.js, 숫자는 voyageTable.js SHIP_GEAR
export const SHIP_PARTS = Object.freeze([
  ebDef('cannon', '천자총통', '거대한 포탄이 배를 꿰뚫고 날아갑니다', '3.4초마다 한 발 쏩니다'),
  ebDef('rockets', '신기전', '로켓 화살 12발이 적을 찾아갑니다', '5초마다 쏩니다'),
  ebDef('thorns', '철갑 가시', '멀쩡한 배를 들이받아도 다치지 않습니다', '8초마다 한 번, 부딪친 배가 크게 부서집니다'),
  ebDef('dragon', '용머리', '뱃머리에서 불을 뿜습니다', '앞에 있는 적이 계속 탑니다'),
  ebDef('harpoon', '작살', '해적선을 끌어와 부서지기 직전으로 만듭니다', '4초마다 던집니다'),
  ebDef('drum', '전투북', '배를 부수면 4초 동안 모든 무기가 빨라집니다', '이어서 부술수록 더 빨라집니다'),
  ebDef('bombs', '비격진천뢰', '배를 부수면 폭탄 3개가 튀어 나가 터집니다', ''),
  ebDef('plates', '방패판', '최대 하트 +2, 날아오는 포탄을 막습니다', '2.6초마다 한 발씩 막습니다'),
  ebDef('sails', '쌍돛', '배가 20% 빨라집니다', '더 멀리 있는 배도 들이받습니다'),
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

// 셋 뽑기: 보스 창이면 그 보스 능력 하나를 꼭 넣는다. 가진 것 · 앞 창에서 지나친 것 · (첫 창은) 지난 판에 본 것은 뒤로 미룬다
export function drawEmbers(state, exclude = null) {
  const embers = state.embers;
  const head = embers.queue[0] || { from: null };
  const owned = new Set(embers.powers);
  if (state.voyage) return ebDrawParts(state, owned, exclude);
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

// 배에 달 장비 셋(v0.35): 이번 판에 아직 안 보인 것을 먼저 보여 준다
function ebDrawParts(state, owned, exclude) {
  const seen = new Set([...state.embers.offers.flat(), ...(exclude || [])]);
  const left = SHIP_PARTS.filter(item => !owned.has(item.id));
  const out = [];
  for (const list of [left.filter(item => !seen.has(item.id)), left.filter(item => seen.has(item.id))]) {
    while (out.length < 3 && list.length) out.push(list.splice(state.rng.int(0, list.length - 1), 1)[0]);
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
  const title = state.voyage ? '배 장비' : '보스 능력';
  if (!embers) return { got: 0, title, powers: [] };
  return { got: embers.got, title, powers: embers.powers.map(id => ({ id, name: EMBER_BY_ID[id].name, line: EMBER_BY_ID[id].line, tip: EMBER_BY_ID[id].tip })) };
}
export function embersSummary(state) {
  const embers = state.embers;
  return embers && embers.open ? { got: embers.got, title: state.voyage ? '배 장비' : '보스 능력', powers: [...embers.powers], offers: embers.offers.map(list => [...list]) } : null;
}
