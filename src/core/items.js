// v0.19 아이템 체계 데이터와 순수 도우미(상태를 읽기만 한다). 설계: docs/design/afterlight-v019-stage1.md §4~5
// 종류: 무기(weapon) · 장비(gear) · 등대(lighthouse) · 구조대(caravan) · 즉시(instant) + 진화(evolution) · 선물(gift)
// 단계는 기존처럼 state.cards.owned[id](0 = 없음). 카드 문장은 문체 지침(afterlight-v019-voice.md)을 따른다.
// 이 파일은 다른 코어 모듈을 import하지 않는다(순환 방지). 다른 모듈이 이 파일을 읽는다.

// 종류별 표시 정보(UI·아트가 같은 색을 쓴다)
export const ITEM_CATS = Object.freeze({
  weapon: Object.freeze({ id: 'weapon', label: '무기', color: '#ff9a4a' }),
  gear: Object.freeze({ id: 'gear', label: '장비', color: '#6cc8ff' }),
  lighthouse: Object.freeze({ id: 'lighthouse', label: '등대', color: '#ffd66b' }),
  caravan: Object.freeze({ id: 'caravan', label: '구조대', color: '#7be3a1' }),
  instant: Object.freeze({ id: 'instant', label: '즉시', color: '#ff9ec7' }),
  evolution: Object.freeze({ id: 'evolution', label: '진화', color: '#ffe27a' }),
  gift: Object.freeze({ id: 'gift', label: '선물', color: '#ffb3a1' }),
});

export const GEAR_SLOTS = 4; // 장비는 최대 4종(가진 장비의 다음 단계는 계속 나온다)
export const WEAPON_SLOTS = 4; // 캐릭터 무기는 넷이라 사실상 제한 없음

// chars: 이 아이템이 나오는 캐릭터('pio' | 'daol' | 'dodam'). 없으면 모두.
// start: 그 캐릭터가 처음부터 가진 단계. levels[i] = (i+1)단계의 한 줄(카드에는 "이번 단계", 가방에는 "지금 효과"로 쓴다).
const w = (id, name, chars, levels, extra = {}) => Object.freeze({ id, cat: 'weapon', name, icon: id, max: levels.length, chars: Object.freeze(chars), levels: Object.freeze(levels), ...extra });
const g = (id, name, levels, extra = {}) => Object.freeze({ id, cat: 'gear', name, icon: id, max: levels.length, chars: null, levels: Object.freeze(levels), ...extra });
const lh = (id, name, levels, extra = {}) => Object.freeze({ id, cat: 'lighthouse', name, icon: id, max: levels.length, chars: null, levels: Object.freeze(levels), ...extra });
const cv = (id, name, levels, extra = {}) => Object.freeze({ id, cat: 'caravan', name, icon: id, max: levels.length, chars: null, levels: Object.freeze(levels), ...extra });
const once = (id, name, line, extra = {}) => Object.freeze({ id, cat: 'instant', name, icon: id, max: Infinity, chars: null, levels: Object.freeze([line]), instant: true, ...extra });
// v0.20 설명(작가): desc = 무엇을 하는지(안내 목소리 반말, 한두 문장, 숫자 없이), details[i] = (i+1)단계 수치 한 줄(config 값 그대로).
// 수치는 장비를 더하기 전 기본값이다. 캐릭터마다 다르면 descBy·detailsBy. 문체: afterlight-v019-voice.md
const descLines = list => Object.freeze(list);

export const ITEMS = Object.freeze([
  // ── 피오(탄막) ── 수치: PLAYER(빛탄), PIO_WEAPONS
  w('split', '빛탄', ['pio'], ['가까운 적을 쏘는 빛탄', '빛탄 3갈래', '빛탄 5갈래'], {
    start: Object.freeze({ pio: 1 }), legacyIcon: 'split',
    desc: '가까운 적에게 빛탄을 쉴 새 없이 쏴. 단계가 오르면 부채꼴로 퍼져.',
    details: descLines(['초당 5발 · 피해 10 · 사거리 290', '3갈래 · 한 발 피해 7', '5갈래 · 한 발 피해 7']),
  }),
  w('firefly', '반딧불', ['pio'], ['적을 쫓는 반딧불 2마리', '반딧불 3마리, 더 자주', '꿰뚫는 반딧불 4마리'], {
    desc: '적을 끝까지 쫓아가 맞히는 반딧불을 날려 보내.',
    details: descLines(['2마리 · 1.4초마다 · 피해 12', '3마리 · 1.2초마다 · 피해 12', '4마리 · 1.2초마다 · 피해 14 · 꿰뚫음']),
  }),
  w('orbit', '회전 등불', ['pio'], ['둘레를 도는 등불 2개', '등불 3개, 더 넓게', '밀어내는 등불 4개'], {
    desc: '둘레를 도는 등불이 닿는 적을 때려. 적 사이를 누비면 더 잘 맞아.',
    details: descLines(['2개 · 반경 60 · 피해 16', '3개 · 반경 66 · 피해 16', '4개 · 반경 74 · 피해 20 · 밀쳐냄']),
  }),
  w('meteor', '별똥별', ['pio'], ['적에게 떨어지는 별똥별', '별똥별 2개씩, 더 자주', '별똥별 3개씩, 더 크게'], {
    desc: '근처 적에게 별똥별을 떨어뜨려. 그림자가 진 자리가 펑!',
    details: descLines(['2.4초마다 1개 · 반경 44 · 피해 34', '2초마다 2개 · 반경 44 · 피해 34', '1.6초마다 3개 · 반경 54 · 피해 34']),
  }),
  // ── 다올(장판) ── 수치: THREAD·WEAVER(기본), DAOL_WEAPONS(단계)
  w('silk', '빛실', ['daol'], ['적을 태우는 빛실', '빛실 더 길게, 화상 +50%', '빛실 훨씬 길게, 화상 2배'], {
    start: Object.freeze({ daol: 1 }),
    desc: '지나간 길에 빛실이 남아. 실에 닿은 적은 불타.',
    details: descLines(['실 5초 · 화상 초당 24', '실 6.5초 · 화상 초당 36', '실 8초 · 화상 초당 48']),
  }),
  w('blaze', '불 장판', ['daol'], ['원을 닫으면 불 장판', '장판 더 오래, 더 뜨겁게', '장판 하나 더, 더 뜨겁게'], {
    start: Object.freeze({ daol: 1 }),
    desc: '빙 둘러 원을 닫으면 안쪽 적을 치고, 그 자리가 불 장판이 돼.',
    details: descLines(['장판 6초 · 초당 30 · 최대 3개', '장판 8초 · 초당 42 · 최대 3개', '장판 8초 · 초당 54 · 최대 4개']),
  }),
  w('iceField', '얼음 장판', ['daol'], ['원 안의 적을 얼리는 장판', '더 오래 꽁꽁', '언 적에게 피해 1.5배'], {
    desc: '원을 닫는 순간 안쪽 적이 꽁꽁 얼어. 장판 위 적은 더 느려져.',
    details: descLines(['얼리기 1.4초 · 장판 위 속도 ×0.35', '얼리기 2초 · 장판 위 속도 ×0.35', '얼리기 2초 · 언 적 피해 ×1.5']),
  }),
  w('zapField', '번개 장판', ['daol'], ['번개가 내리치는 장판', '더 자주, 더 멀리 튀는 번개', '두 줄기 번개'], {
    desc: '장판 안의 적에게 번개가 내리치고, 옆에 있는 적에게 튀어.',
    details: descLines(['0.7초마다 22 · 2마리에 15씩 튐', '0.5초마다 22 · 3마리에 15씩 튐', '0.5초마다 두 줄기 · 3마리에 튐']),
  }),
  // ── 도담(설치) ── 수치: BUILDER
  w('turret', '포탑', ['dodam'], ['멈춰 서면 세우는 포탑', '포탑 4개, 더 빠른 연사', '한 번에 두 발, 더 오래'], {
    start: Object.freeze({ dodam: 1 }),
    desc: '멈춰 서면 발밑에 포탑을 뚝딱 세워. 포탑 곁에서 멈추면 고쳐 세우지.',
    details: descLines(['최대 3개 · 14초 · 0.45초마다 10', '최대 4개 · 14초 · 0.35초마다 10', '최대 4개 · 18초 · 0.35초마다 두 발']),
  }),
  w('mine', '불씨 지뢰', ['dodam'], ['걸을 때 떨구는 지뢰', '지뢰 9개, 더 크게 펑', '터진 자리에 남는 불'], {
    desc: '걷는 동안 발밑에 지뢰를 떨궈. 적이 밟으면 펑!',
    details: descLines(['최대 6개 · 반경 64 · 피해 45', '최대 9개 · 반경 76 · 피해 45', '최대 9개 · 반경 76 · 불 2초 남김']),
  }),
  w('totem', '화염 토템', ['dodam'], ['불 고리를 내뿜는 토템', '토템 3개, 더 넓게', '불 고리가 적을 느리게'], {
    desc: '멈춰 서면 토템을 세워. 토템은 불 고리를 퍼뜨려 둘레를 태워.',
    details: descLines(['최대 2개 · 반경 80 · 1.1초마다 22', '최대 3개 · 반경 100 · 1.1초마다 22', '최대 3개 · 반경 100 · 맞으면 느려짐']),
  }),
  w('scarecrow', '허수아비', ['dodam'], ['적을 끌어모으는 허수아비', '더 넓게 끌고, 더 튼튼하게', '허수아비 2개, 더 큰 불길'], {
    desc: '멈춰 서면 허수아비를 세워. 둘레 적을 끌어모았다가 불타며 터져.',
    details: descLines(['반경 150 · 체력 60 · 8초 뒤 펑 30', '반경 180 · 체력 90 · 10초 뒤 펑 40', '2개 · 반경 210 · 체력 120 · 펑 50']),
  }),
  // ── 장비(공통) ── 수치: GEAR_STATS(아래), PLAYER.speed·WEAVER.speedScale, ECONOMY.motes.pickR
  g('boots', '날쌘 짚신', ['이동 속도 +8%', '이동 속도 +16%', '이동 속도 +24%'], {
    desc: '발이 빨라져. 적을 따돌리고 주민도 더 빨리 데려와.',
    details: descLines(['걷는 속도 200', '걷는 속도 215', '걷는 속도 229']),
    detailsBy: Object.freeze({ daol: descLines(['걷는 속도 216', '걷는 속도 232', '걷는 속도 248']) }),
  }),
  g('flint', '부싯돌', ['공격력 +10%', '공격력 +20%', '공격력 +30%'], {
    desc: '내 무기와 설치물이 주는 피해가 세져. 등대 폭발은 그대로야.',
    details: descLines(['주는 피해 ×1.1', '주는 피해 ×1.2', '주는 피해 ×1.3']),
  }),
  g('bigEmber', '큰 불씨', ['공격 범위 +12%', '공격 범위 +24%', '공격 범위 +36%'], {
    desc: '폭발과 불 고리처럼 퍼지는 공격이 넓어져.',
    descBy: Object.freeze({
      pio: '회전 등불이 더 넓게 돌고, 별똥별 폭발이 커져.',
      daol: '빛실에 닿는 폭과 번개가 튀는 거리가 넓어져.',
      dodam: '지뢰 폭발과 토템 불 고리, 허수아비가 끄는 범위가 넓어져.',
    }),
    details: descLines(['공격 범위 ×1.12', '공격 범위 ×1.24', '공격 범위 ×1.36']),
  }),
  g('oil', '등잔 기름', ['쿨타임 −8%', '쿨타임 −16%', '쿨타임 −24%'], {
    desc: '무기가 다시 쏘거나 세우기까지 걸리는 시간이 줄어.',
    descBy: Object.freeze({
      pio: '빛탄과 반딧불, 별똥별이 더 자주 나가.',
      daol: '번개 장판과 천둥이 더 자주 내리쳐.',
      dodam: '설치물이 더 빨리 준비되고, 포탑도 더 빨리 쏴.',
    }),
    details: descLines(['기다리는 시간 ×0.92', '기다리는 시간 ×0.84', '기다리는 시간 ×0.76']),
    detailsBy: Object.freeze({
      pio: descLines(['빛탄 초당 5.4발', '빛탄 초당 6발', '빛탄 초당 6.6발']),
      dodam: descLines(['포탑 준비 2.8초', '포탑 준비 2.5초', '포탑 준비 2.3초']),
    }),
  }),
  g('bottle', '긴 심지', ['지속 시간 +15%', '지속 시간 +30%', '지속 시간 +45%'], {
    desc: '무기 효과가 더 오래가.',
    descBy: Object.freeze({
      pio: '반딧불이 더 오래 날아다니며 적을 쫓아.',
      daol: '장판이 더 오래 타고, 얼리는 시간도 길어져.',
      dodam: '포탑, 토템, 허수아비가 더 오래 버텨.',
    }),
    details: descLines(['지속 시간 ×1.15', '지속 시간 ×1.3', '지속 시간 ×1.45']),
  }),
  g('bell', '바람 방울', ['줍는 범위 +50%', '줍는 범위 +100%', '줍는 범위 +150%'], {
    desc: '떨어진 빛 방울을 더 멀리서 끌어와.',
    details: descLines(['줍는 반경 60', '줍는 반경 80', '줍는 반경 100']),
  }),
  g('coat', '솜 누비옷', ['최대 하트 +1', '최대 하트 +2'], {
    desc: '최대 하트가 늘고, 고를 때마다 하트 하나를 채워.',
    details: descLines(['최대 하트 +1 · 하트 1개 회복', '최대 하트 +2 · 하트 1개 회복']),
  }),
  // ── 등대 ── 수치: ECONOMY.cannon, run.js(맡기는 원·충전), LIGHTHOUSE(메아리), BEACON
  lh('cannon', '등대 포', ['등대를 지키는 포', '더 자주 쏘는 포', '포 두 문'], {
    desc: '등대에 포를 달아. 빛갉이부터 먼저 쏴서 등대를 지켜.',
    details: descLines(['3.5초마다 · 사거리 300 · 피해 30', '2.5초마다 · 사거리 300 · 피해 30', '포 2문 · 2.5초마다 · 피해 30']),
  }),
  lh('wideLight', '넓은 등대', ['등대 원 1.5배, 충전 7초', '등대 원 2배, 충전 5초'], {
    desc: '주민을 맡기는 원이 넓어지고, 등대가 더 빨리 다시 차.',
    details: descLines(['맡기는 원 반경 140 · 충전 7초', '맡기는 원 반경 180 · 충전 5초']),
  }),
  lh('echo', '등대 메아리', ['폭발 한 번 더', '폭발 두 번 더'], {
    desc: '등대가 터진 뒤 메아리 폭발이 뒤따라 남은 적을 쓸어.',
    details: descLines(['0.6초 뒤 1번 더 · 위력 60%', '0.6초 간격 2번 더 · 위력 60%']),
  }),
  lh('sturdy', '튼튼한 등대', ['등대 불빛 +10, 천천히 회복', '등대 불빛 +20, 빠르게 회복'], {
    desc: '등대 불빛이 더 많아지고, 가만히 있어도 조금씩 차올라.',
    details: descLines(['불빛 최대 40 · 초당 0.15 회복', '불빛 최대 50 · 초당 0.3 회복']),
  }),
  // ── 구조대 ── 수치: run.js(줄·되찾기), combat.js(꼬리 등불), LINE·PIO_WEAPONS·WEAVER·BUILDER(용감한 주민), ECONOMY.whistle
  cv('longLine', '긴 행렬', ['줄 최대 16명', '줄 최대 20명'], {
    desc: '줄이 더 길어져. 주민을 더 모아 한 번에 크게 터뜨려 봐.',
    details: descLines(['줄 최대 16명 · 4명 더', '줄 최대 20명 · 8명 더']),
  }),
  cv('knot', '매듭', ['맞아도 한 명만 떨어지는 줄', '되찾는 시간 더 길게'], {
    desc: '맞아도 뒤쪽 줄이 다 떨어지지 않고 한 명만 떨어져. 되찾기도 넉넉해.',
    details: descLines(['한 명만 떨어짐 · 되찾기 7초', '한 명만 떨어짐 · 되찾기 10초']),
  }),
  cv('tailLantern', '꼬리 등불', ['둘레를 태우는 꼬리 3명', '둘레를 태우는 꼬리 5명'], {
    desc: '줄 끝 주민들이 등불로 둘레 적을 태워. 꼬리를 지켜 줘.',
    details: descLines(['꼬리 3명 · 0.5초마다 6 · 반경 40', '꼬리 5명 · 0.5초마다 6 · 반경 40']),
  }),
  cv('brave', '용감한 주민', ['더 힘내는 주민들', '훨씬 힘내는 주민들'], {
    // 캐릭터마다 주민이 돕는 방식이 다르다(카드·가방은 이 줄을 쓴다)
    levelsBy: Object.freeze({
      pio: Object.freeze(['더 자주 쏘는 주민들', '훨씬 자주 쏘는 주민들']),
      daol: Object.freeze(['주민마다 장판 더 뜨겁게', '주민마다 장판 훨씬 뜨겁게']),
      dodam: Object.freeze(['주민마다 설치 더 빨리', '주민마다 설치 훨씬 빨리']),
    }),
    desc: '줄 선 주민들이 더 힘을 내.',
    descBy: Object.freeze({
      pio: '줄 선 주민들이 더 자주 쏴서 거들어.',
      daol: '줄 선 주민이 많을수록 장판이 더 뜨거워져.',
      dodam: '줄 선 주민이 많을수록 설치물이 더 빨리 준비돼.',
    }),
    details: descLines(['주민 0.6초마다 · 피해 8', '주민 0.4초마다 · 피해 8']),
    detailsBy: Object.freeze({
      pio: descLines(['주민 0.6초마다 · 피해 8', '주민 0.4초마다 · 피해 8']),
      daol: descLines(['주민 1명당 장판 +9% · 최대 +90%', '주민 1명당 장판 +12% · 최대 +120%']),
      dodam: descLines(['주민 1명당 준비 −6% · 최대 −50%', '주민 1명당 준비 −8% · 최대 −50%']),
    }),
  }),
  cv('whistle', '호루라기', ['가까이 가면 먼저 오는 주민', '더 멀리서도 먼저 오는 주민'], {
    desc: '가까이 간 길 잃은 주민이 먼저 다가와 줄에 서.',
    details: descLines(['부르는 반경 150', '부르는 반경 250']),
  }),
  // ── 즉시 ── 수치는 카드 줄에 있다(ECONOMY.offer)
  once('rice', '주먹밥', '하트 2개 회복', { desc: '따끈한 주먹밥. 바로 먹고 하트를 채워.' }),
  once('repair', '등대 수리', '등대 불빛 가득', { desc: '갉힌 등대를 고쳐 불빛을 한 번에 가득 채워.' }),
  once('firework', '불꽃놀이', '보이는 적 모두에게 펑', { desc: '화면에 보이는 적 모두에게 불꽃을 터뜨려 한 번에 쓸어.' }),
  once('pouch', '빛 주머니', '빛 한 움큼', { desc: '다음 레벨까지 필요한 빛의 절반을 한 번에 받아.' }),
]);

export const ITEM_BY_ID = Object.freeze(Object.fromEntries(ITEMS.map(item => [item.id, item])));

// 장비 효과(단계별 배율). cooldown은 곱하는 값(작을수록 빠름).
export const GEAR_STATS = Object.freeze({
  boots: Object.freeze({ key: 'speed', values: Object.freeze([1.08, 1.16, 1.24]) }),
  flint: Object.freeze({ key: 'damage', values: Object.freeze([1.1, 1.2, 1.3]) }),
  bigEmber: Object.freeze({ key: 'area', values: Object.freeze([1.12, 1.24, 1.36]) }),
  oil: Object.freeze({ key: 'cooldown', values: Object.freeze([0.92, 0.84, 0.76]) }),
  bottle: Object.freeze({ key: 'duration', values: Object.freeze([1.15, 1.3, 1.45]) }),
  bell: Object.freeze({ key: 'magnet', values: Object.freeze([1.5, 2, 2.5]) }),
  coat: Object.freeze({ key: 'hearts', values: Object.freeze([1, 2]) }),
});

// 무기 진화: 최대 단계 무기 + 짝 장비(1단계 이상). 상자·금빛 창에서 받는다. desc = 진화하면 무엇이 달라지나(수치: WEAPON_EVOLVE·EVOLVE.star·THREAD.spiral)
const evo = (weapon, gear, char, name, line, desc) => Object.freeze({ id: `evo:${weapon}`, weapon, gear, char, name, line, desc, icon: `evo-${weapon}`, cat: 'evolution' });
export const EVOLUTIONS = Object.freeze([
  evo('split', 'flint', 'pio', '별가루 부채', '꿰뚫고 별가루를 흩뿌리는 빛탄', '빛탄이 적을 꿰뚫고, 다섯 번 맞힐 때마다 별가루가 흩어져.'),
  evo('firefly', 'bottle', 'pio', '도깨비 반딧불', '닿으면 펑 터지는 반딧불', '반딧불이 두 마리 늘고, 맞히면 그 자리에서 펑 터져.'),
  evo('orbit', 'bigEmber', 'pio', '햇무리', '숨 쉬듯 부푸는 불꽃 고리', '등불이 여섯 개로 늘어 숨 쉬듯 커졌다 작아지고, 닿은 적은 불타.'),
  evo('meteor', 'oil', 'pio', '유성우', '비처럼 쏟아지는 별똥별', '별똥별이 쉴 새 없이 쏟아져. 근처 아무 적에게나 떨어져.'),
  evo('silk', 'boots', 'daol', '별 실타래', '장판 안을 한 번 더 감으면 별이 펑', '타는 장판 안을 한 번 더 감으면 별 폭발이 사방으로 뻗어.'),
  evo('blaze', 'bottle', 'daol', '불바다', '꺼질 때 불씨를 흩뿌리는 장판', '장판이 꺼질 때 작은 불 웅덩이 셋을 흩뿌려 한동안 더 태워.'),
  evo('iceField', 'bigEmber', 'daol', '눈보라', '언 적이 깨지며 튀는 얼음 조각', '더 오래 얼리고, 언 적이 쓰러지면 얼음 조각이 사방으로 튀어.'),
  evo('zapField', 'flint', 'daol', '천둥 장판', '장판마다 내리치는 천둥', '장판마다 천둥이 내리쳐 안에 있는 적을 한꺼번에 때려.'),
  evo('turret', 'oil', 'dodam', '불새 포탑', '꿰뚫는 불새를 쏘는 포탑', '꿰뚫는 불새를 쏘는 포탑이 하나 더 늘고, 시간이 지나도 무너지지 않아.'),
  evo('mine', 'bigEmber', 'dodam', '줄불 지뢰', '줄줄이 터지며 불을 남기는 지뢰', '더 크게 터지고 곁의 지뢰까지 줄줄이 터져. 자리에 불도 남아.'),
  evo('totem', 'bottle', 'dodam', '봉화대', '크게, 오래 타오르는 봉화', '토템이 더 자주, 더 넓게 불 고리를 내뿜고 두 배 오래 타올라.'),
  evo('scarecrow', 'coat', 'dodam', '도깨비 허수아비', '두 번 터지고 불 고리까지', '훨씬 넓게 적을 끌어모으고, 두 번 터진 뒤 불 고리를 남겨.'),
]);
export const EVOLUTION_BY_WEAPON = Object.freeze(Object.fromEntries(EVOLUTIONS.map(item => [item.weapon, item])));

// 빛 방울 값(처치한 적 종류별). 우두머리는 elite, 중간 보스는 midboss.
export const MOTE_VALUES = Object.freeze({ moth: 1, worm: 1, apple: 2, biter: 3, burr: 3, gnawer: 3, owl: 4, lump: 6, elite: 20, midboss: 50 });

// 누적 빛 문턱: Lv2..Lv17. 맡기기 n(n+1)/2 + 처치/4, 빛 방울, 등대 흡입이 모두 빛이다.
// Core-A 측정(좋은 봇 8시드×3캐릭터): 0:15에 약 30, 1:30에 200~260, 3:30에 860~1140 → 목표 레벨 시각(Lv2 0:15 · Lv5 1:30 · Lv10 3:30 · Lv15 5:30)에 맞춘 첫 값.
// QA v0.19(좋은 봇 4종 30시드 빛 곡선): Lv10까지는 그대로 맞았다. 보스전(5:00~)에는 적이 적어 빛이 거의 늘지 않아 Lv11 위를 줄였다
// (1200·1400·1600·1800·2000·2250·2500 → 1150·1300·1450·1600·1750·1950·2200, Lv15 = 보스 직전 빛 중앙 약 1700 바로 위).
export const LIGHT_LEVELS = Object.freeze([30, 80, 145, 225, 320, 450, 600, 780, 1000, 1150, 1300, 1450, 1600, 1750, 1950, 2200]);
// 첫 판(튜토리얼): 첫 맡기기(보리 + 한 명 = 빛 3)에서 첫 카드 창(빛탄 2단계·꼬리 등불)이 열린다(온보딩 'bank' 단계가 기다리는 카드).
// 첫 문턱만 낮추고 나머지는 LIGHT_LEVELS 그대로(최대 레벨도 같다). QA v0.19: 첫 문턱 30에서는 튜토리얼 첫 카드가 세 번째 맡기기(봇 0:18~0:58)로 밀렸다.
export const FIRST_NIGHT_LIGHT_LEVELS = Object.freeze([3, ...LIGHT_LEVELS.slice(1)]);

// ── 순수 도우미 ──
// 지금 판의 캐릭터 id(sim.characterOf와 같은 규칙. sim을 import하지 않으려고 따로 둔다)
export function itemChar(state) {
  return state.experiment === 'weaver' ? 'daol' : state.experiment === 'builder' ? 'dodam' : 'pio';
}

export function itemDef(id) {
  return ITEM_BY_ID[id] || null;
}

export function itemLevel(state, id) {
  return state.cards?.owned?.[id] || 0;
}

// 그 캐릭터에게 나오는 아이템인가
export function itemFor(item, char) {
  return !item.chars || item.chars.includes(char);
}

// 단계 i(1부터)의 한 줄. 캐릭터별 줄이 있으면 그것을 쓴다.
export function itemLine(item, level, char) {
  const lines = (item.levelsBy && item.levelsBy[char]) || item.levels;
  return lines[Math.min(lines.length, Math.max(1, level)) - 1];
}

// v0.20 설명(오너: "무기·아이템 설명을 좀 더 적어 줬으면"): desc = 무엇을 하는지 한두 문장, details[i] = (i+1)단계 수치 한 줄.
// 캐릭터마다 다르면 descBy·detailsBy. 없으면 null(UI가 빈칸을 숨긴다).
export function itemDesc(item, char) {
  return (item.descBy && item.descBy[char]) || item.desc || null;
}

export function itemDetail(item, level, char) {
  const lines = (item.detailsBy && item.detailsBy[char]) || item.details;
  if (!lines || !lines.length || level < 1) return null;
  return lines[Math.min(lines.length, level) - 1] || null;
}

// 장비 배율: key = speed | damage | area | cooldown | duration | magnet. 없으면 1.
export function gearMult(state, key) {
  let mult = 1;
  const owned = state.cards?.owned;
  if (!owned) return mult;
  for (const id in GEAR_STATS) {
    const stat = GEAR_STATS[id];
    if (stat.key !== key) continue;
    const level = owned[id] || 0;
    if (level > 0) mult *= stat.values[Math.min(stat.values.length, level) - 1];
  }
  return mult;
}

// 가진 장비 종류 수(슬롯 판정)
export function gearCount(state) {
  const owned = state.cards?.owned || {};
  return ITEMS.filter(item => item.cat === 'gear' && (owned[item.id] || 0) > 0).length;
}

export function isEvolved(state, weaponId) {
  return Boolean(state.cards?.evolved?.[weaponId]);
}

// 준비된 진화(무기 최대 단계 + 짝 장비 1단계 이상 + 아직 진화 안 함). 그 캐릭터 것만.
export function readyEvolutions(state) {
  const char = itemChar(state);
  const owned = state.cards?.owned || {};
  return EVOLUTIONS.filter(item => item.char === char
    && (owned[item.weapon] || 0) >= ITEM_BY_ID[item.weapon].max
    && (owned[item.gear] || 0) > 0
    && !isEvolved(state, item.weapon));
}

// ── Core-A 추가 도우미(읽기만) ──
// v0.19 아이템 카드 체계를 쓰는 판인가. 옛 실험 thread·graze는 옛 카드(CARDS·VERB_CARDS)·옛 레벨 문턱을 그대로 쓴다.
export function itemsOn(state) {
  return state.experiment !== 'thread' && state.experiment !== 'graze';
}

// 그 캐릭터의 무기 4개(ITEMS 순서)
export function charWeapons(char) {
  return ITEMS.filter(item => item.cat === 'weapon' && itemFor(item, char));
}

// 이 장비가 진화 짝인 무기(지금 가진 그 캐릭터 무기 중). 없으면 null. 캐릭터마다 장비 하나는 무기 하나와만 짝이다.
export function gearPairWeapon(state, gearId) {
  const char = itemChar(state);
  const owned = state.cards?.owned || {};
  const evolution = EVOLUTIONS.find(item => item.char === char && item.gear === gearId && (owned[item.weapon] || 0) > 0);
  return evolution ? evolution.weapon : null;
}
