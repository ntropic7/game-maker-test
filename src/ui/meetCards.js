// v0.23 「친절한 밤」 처음 보는 것 카드와 도감 글(UI 팀, 지시서 v023-ui §2 · §4, PM 추가 지시 1 · 2).
// 한 표(UI_MEET_CARDS)를 판 중 멈춤 카드(main.js → ui.showMeet)와 도감(bag.js uiCodexView: 시작 화면 · 멈춤 · 설명서)이 같이 읽는다.
// 글: 이름(굵게) · 무엇 한 줄 · 어떻게 한 줄. 사실은 코드로 확인했다(줄 끝 주석이 근거). 폭 320 화면에서 한 줄은 두 줄을 넘지 않는다(UI 테스트).
// 몬스터 이름은 save.js MONSTER_NAMES(도감 몬스터 칸과 같은 이름)를 쓴다.
// v0.24(오너 테스트 #5): 판을 멈추는 카드는 특수몹(UI_MEET_POPUP)만이다. 나머지 칸은 도감에만 있다.
// group: rule(사람 · 등대 · 규칙) · thing(물건) · event(판 중 사건) · enemy · boss · ferry(나루, 보류 중이라 본 것만 도감에 보인다)
// 저장: 본 카드 · 켜기/끄기는 프로필과 따로 둔 열쇠(UI_MEET_KEY). 프로필 정규화(save.normalizeProfile)가 모르는 칸을 지우므로 따로 두고,
// 저장이 막혀도 게임은 멈추지 않는다(main.js store가 메모리로 받는다). 기존 tipsSeen과 따로다: 오너 저장에서도 카드는 모두 처음처럼 뜬다.
import { MONSTER_NAMES } from '../save.js';
import { icon, faceSvg, UI_BOSS_NAME } from './icons.js';

const UI_MEET_NAME = MONSTER_NAMES;
export const UI_MEET_CARDS = Object.freeze({
  // ── 사람 · 등대 · 규칙 ──
  lost: Object.freeze({ group: 'rule', name: '길 잃은 주민', icon: 'people', what: '곁을 지나가면 뒤를 따라와요.', how: '등대로 데려가면 구출돼요.' }), // line.tryJoin · 맡기면 banked
  bank: Object.freeze({ group: 'rule', name: '등대로 데려가기', icon: 'tower', what: '등대 원 안에 들어가면 따라오던 주민이 구출돼요.', how: '등대가 터지고, 멀리 있던 나방도 불로 날아들어요.' }), // lighthouse.startBank · 충전 10초(LIGHTHOUSE.recharge)
  goal: Object.freeze({ group: 'rule', name: '구조 목표', icon: 'people', what: '위쪽 구조 숫자가 이번 판 목표예요.', how: '목표를 채우고 누리를 등대로 데려가면 새벽이 와요.' }), // mission.js 새벽 = 누리 + goal명
  infuse: Object.freeze({ group: 'rule', name: '빛 강화', icon: 'mote', what: '등대가 찼을 때 3명 이상 데려가면 잠깐 무기가 강해져요.', how: '많이 데려갈수록 오래가요. 끝나기 전에 또 데려가면 늘어나요.' }), // 충전된 맡기기 · INFUSION.minBank 3 · 1명당 perVillager초 · 남은 시간에 더함
  gold: Object.freeze({ group: 'rule', name: '금빛 귀환', icon: 'star', what: '주민 6명과 적 12마리 이상을 함께 데려가면 돼요.', how: '금빛 카드를 고르고, 화면의 나방이 모두 불로 날아들어요.' }), // GOLD.n 6 · k 12 · 금빛 창 · INFUSION.goldScale
  wave: Object.freeze({ group: 'rule', name: '몰려오는 적', icon: 'moth', what: '잠깐 동안 적이 한꺼번에 몰려와요.', how: '등대 근처로 끌고 가면 한 번에 쓸어 버릴 수 있어요.' }), // director 물결(예고 → 시작)
  nuri: Object.freeze({ group: 'rule', name: '누리', icon: 'sun', face: 'nuri', what: '등대지기예요. 장수풍뎅이에게 붙잡혀 있어요.', how: '구조 목표를 채우고 누리를 데려가면 새벽이 와요.' }), // boss.defeatBoss → 줄 앞 · blockDawn
  enrage: Object.freeze({ group: 'boss', name: '분노한 보스', icon: 'crown', what: '보스를 오래 두면 화가 나서 빨라져요.', how: '부하도 늘어나니 그 전에 처치하세요.' }), // ENRAGE speed · pace · crowd
  // ── 물건 ──
  lantern: Object.freeze({ group: 'thing', name: '등롱', icon: 'lamp', what: '지나가면 켜져요. 둘레 나방이 불로 날아들어 타요.', how: '켤 때마다 아이템을 하나 떨어뜨려요.' }), // LANTERNS touchR · lightSlow · drops(늘 하나)
  chest: Object.freeze({ group: 'thing', name: '등불 상자', icon: 'chest', what: '닿으면 열려요. 무기나 장비 하나가 강해져요.', how: '최대 단계 무기에 짝 장비가 있으면 진화해요.' }), // ECONOMY.chest.levels 1 · 진화 먼저
  seal: Object.freeze({ group: 'thing', name: '봉인 상자', icon: 'seal', what: '새 무기가 들어 있는 상자예요.', how: '등대로 가져가면 대장간에서 풀 수 있어요.' }), // meta 봉인 · bankSeals
  trial: Object.freeze({ group: 'thing', name: '시험 칸', icon: 'bag', what: '이번 판에만 써 보는 무기예요.', how: '대장간에서 풀면 다음 판부터 카드로 나와요.' }), // 판에서 처음 맡긴 봉인(state.trial)
  nest: Object.freeze({ group: 'thing', name: '부엉이 둥지', icon: 'nest', what: '부엉이가 잡아간 주민이 여기 있어요.', how: '25초 안에 데려오지 못하면 잃어요.' }), // loot.nestDrop(달아난 부엉이가 남긴 것) · META.nest.life 25초
  // ── 판 중 사건 ──
  market: Object.freeze({ group: 'event', name: '반딧불 장날', icon: 'drum', what: '장터 불빛에 사람과 나방이 함께 몰려들어요.', how: '40초 안에 장터 사람을 모두 데려오면 금빛 상자를 받아요.' }), // nightEvent market(나방 goal market)
  grandkids: Object.freeze({ group: 'event', name: '보리의 손주들', icon: 'child', what: '보리 할머니 손주 4명이 맵 끝에 숨어 있어요.', how: '45초 안에 모두 데려오면 금빛 상자를 받아요.' }), // EVENTS.grandkids weight 2 · kidsAll → 금빛
  // ── 적(이름 = 도감 몬스터 칸) ──
  moth: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.moth, icon: 'moth', what: '불빛을 보면 달려드는 가장 흔한 적이에요.', how: '무기는 자동으로 쏴요. 움직이기만 하세요.',
    by: Object.freeze({ daol: '빛실로 원을 닫으면 그 안에 불 장판이 생겨요.', dodam: '멈춰 서면 포탑을 세워 자동으로 쏴요.' }) }), // ENEMIES.moth damage 1 · 피오 자동 사격 · 다올 고리 · 도담 포탑
  biter: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.biter, icon: 'biter', what: '줄 맨 끝 주민을 노려요. 보라색 점선이 보이면 곧 덮쳐요.', how: '줄을 크게 돌려 피하거나 먼저 처치하세요.' }), // biter telegraph(보라 점선, renderer)
  lump: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.lump, icon: 'lump', what: '꺼진 불의 재가 뭉친 덩어리예요. 땅을 내려찍어요.', how: '빨간 원이 차오르면 밖으로 피하세요.' }), // lump slamRadius 80
  gnawer: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.gnawer, icon: 'gnawer', what: '등대로 기어가 불빛을 갉아 먹어요. 사람은 공격하지 않아요.', how: '등대에 붙기 전에 처치하세요.' }), // 피오를 쫓지 않고 닿아도 아프지 않다
  burr: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.burr, icon: 'burr', what: '가까이 가면 부풀었다가 가시를 사방으로 쏴요.', how: '부풀면 가시 사이로 피하세요.' }), // keepMin · telegraph · spines 8
  apple: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.apple, icon: 'apple', what: '썩은 사과예요. 처치하면 애벌레 3마리로 갈라져요.', how: '애벌레는 빠르지만 약해요.' }), // apple worms 3
  worm: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.worm, icon: 'worm', what: '썩은 사과에서 나온 애벌레예요.', how: '빠르게 달려들지만 금방 쓰러져요.' }), // worm hp 8 · speed 95
  owl: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.owl, icon: 'owl', what: '어둠 속 주민을 채 가 맵 끝 둥지에 둬요.', how: '날아갈 때 쏘아 떨어뜨리거나, 둥지에서 25초 안에 구하세요.' }), // owl mark · releaseCarried
  spider: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spider, icon: 'spider', what: '길목에 거미줄 덩이를 뱉어요. 밟으면 느려져요.', how: '거미줄은 밟지 말고 돌아가세요.' }), // spider webSlow
  spiderling: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spiderling, icon: 'spiderling', what: '왕거미가 불러내는 새끼 거미예요.', how: '곧장 쫓아와요. 약하니 먼저 처치하세요.' }), // spiderling hp 12 · speed 112
  wisp: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.wisp, icon: 'wisp', what: '가짜 불빛으로 사람을 홀려요. 가까이 오면 순간이동해요.', how: '고리가 보이면 곧 터져요. 밖으로 피하거나 먼저 처치하세요.' }), // wisp blink · fuse ringR
  boar: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.boar, icon: 'boar', what: '떼로 나와서 똑바로 돌진해요. 줄도 끊어요.', how: '예고선이 보이면 옆으로 피하세요.' }), // boar herd · charge · 줄 끊기
  elite: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.elite, icon: 'crown', what: '크고 단단한 적이에요.', how: '처치하면 등불 상자를 떨어뜨려요.' }), // ELITE hpMult · loot.dropChest
  kingBurr: Object.freeze({ group: 'boss', name: UI_MEET_NAME.kingBurr, icon: 'burr', what: '등대 불씨를 삼킨 밤송이예요. 사람들이 가시에 걸렸어요.', how: '처치하면 불씨를 되찾고 2막이 열려요.' }), // 막 보스 · 우리 열기 · 가시 고리
  queenSpider: Object.freeze({ group: 'boss', name: UI_MEET_NAME.queenSpider, icon: 'queenSpider', what: '등대 불씨를 삼킨 거미예요. 사람들을 거미줄로 감았어요.', how: '처치하면 불씨를 되찾고 3막이 열려요.' }), // MIDBOSS.queenSpider summon · pull
  beetle: Object.freeze({ group: 'boss', name: UI_MEET_NAME.beetle, icon: 'beetle', what: '등대를 들이받아 불씨를 깨뜨리고 누리를 잡아갔어요.', how: '마지막 불씨와 누리가 있어요. 돌진은 석등 뒤로 피하세요.' }), // boss.defeatBoss → 누리 · 석등(stones)에 박힌다
  // ── 나루(2탄, 보류 중) ──
  river: Object.freeze({ group: 'ferry', name: '강과 다리', icon: 'boat', what: '강은 다리로만 건널 수 있어요. 적은 돌다리로만 와요.', how: '배다리는 사람만 건너요. 적을 따돌리기 좋아요.' }), // terrain: 돌다리 모두 · 배다리 사람만
  fogBridge: Object.freeze({ group: 'ferry', name: '풀린 배다리', icon: 'bridge', what: '안개에 배다리가 풀렸어요. 잠깐 사람도 돌다리로만 건너요.', how: '사건이 끝나면 배다리가 다시 이어져요.' }), // EVENTS.fogBridge
  heron: Object.freeze({ group: 'ferry', name: UI_BOSS_NAME.heron, icon: 'heron', what: '나루의 보스예요. 처치하면 누리가 풀려나요.', how: '물을 등지고 서면 강에 처박혀요. 안개 원은 피하세요.' }), // heron plunge · mist · defeatBoss
});
// v0.24 판을 멈추는 카드(오너 테스트 #5: "특수몹만 설명해주고 보스도 뭐 보스다 이런설명 필요 없잖아", "빨간범위 나오는건 당연히 피해야겠지").
// 보이는 대로 피하면 되는 적(나방 · 재덩이 · 밤송이 · 사과 · 우두머리)과 보스, 규칙 · 물건 · 사건은 카드 없이 도감에만 둔다.
// 할 일은 위쪽 "지금 할 일" 줄(core/objective.js)이 늘 말한다. 여기 남은 여섯은 하는 짓이 눈으로 바로 안 읽히는 적이다:
// 꼬리물이(줄 끝 사람을 떨군다) · 빛갉이(피오가 아니라 등대를 갉는다) · 부엉이(사람을 채 간다) · 거미(밟으면 느려진다) · 도깨비불(순간이동) · 멧돼지(줄을 끊는다)
export const UI_MEET_POPUP = Object.freeze(['biter', 'gnawer', 'owl', 'spider', 'wisp', 'boar']);
// 도감의 "규칙과 물건" 칸 차례(몬스터 칸은 save.js FOUND_MONSTERS 차례). 나루 것은 본 것만 보인다
export const UI_MEET_RULE_ORDER = Object.freeze(['lost', 'bank', 'goal', 'infuse', 'gold', 'wave', 'nuri', 'enrage', 'lantern', 'chest', 'seal', 'trial', 'nest', 'market', 'grandkids', 'river', 'fogBridge', 'heron']);
// 카드 머리 색 무리
const UI_MEET_TONE = Object.freeze({ rule: 'guide', thing: 'gold', event: 'guide', enemy: 'danger', boss: 'boss', ferry: 'guide' });

const uiMeetEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// 카드 한 장(없으면 null). how는 그 판 캐릭터의 줄이 있으면 그것(나방: 다올 · 도담은 싸우는 방식이 다르다)
export function uiMeetCard(key, char = 'pio') {
  const card = UI_MEET_CARDS[key];
  if (!card) return null;
  return { key, group: card.group, name: card.name, icon: card.icon, face: card.face || null, what: card.what, how: (card.by && card.by[char]) || card.how, popup: UI_MEET_POPUP.includes(key), tone: UI_MEET_TONE[card.group] || 'guide' };
}

// 그림: 얼굴(누리)이 있으면 얼굴, 아니면 아이콘
export const uiMeetArt = card => (card && card.face ? faceSvg(card.face) : icon((card && card.icon) || 'question'));

// 도감에서 이 칸을 "만났다"로 볼까: 본 카드(seen) 또는 프로필 기록(지난 판의 흔적). 몬스터 칸은 bag.js가 found.monsters를 함께 본다
export function uiMeetLit(key, profile, seen) {
  if (seen && seen[key]) return true;
  const p = profile && typeof profile === 'object' ? profile : {};
  switch (key) {
    case 'lost':
    case 'bank':
    case 'goal':
      return (Number(p.runs) || 0) > 0;
    case 'gold':
      return (Number(p.records && p.records.goldReturns) || 0) > 0;
    case 'nuri':
      return Boolean(p.met && p.met.nuri);
    case 'market':
    case 'grandkids':
    case 'fogBridge':
      return Boolean(p.events && p.events[key]);
    case 'infuse':
      return Array.isArray(p.history) && p.history.some(entry => entry && entry.infusion && Number(entry.infusion.count) > 0);
    case 'trial':
      return Array.isArray(p.history) && p.history.some(entry => entry && entry.trial && entry.trial.weapon);
    case 'seal': {
      const weapons = p.meta && p.meta.weapons && typeof p.meta.weapons === 'object' ? Object.values(p.meta.weapons) : [];
      return weapons.some(w => w && Array.isArray(w.found) && w.found.length > 0);
    }
    default:
      return false;
  }
}

// ── 멈춤 카드(판 중): 이름(굵게) · 무엇 · 어떻게 · 큰 "알겠어"(0.5초 뒤에 켜진다, ui.js). 여럿이면 "1/2" ──
export function uiMeetMarkup(card, { index = 1, total = 1 } = {}) {
  const count = total > 1 ? `<span class="mc-count" id="meet-count" aria-label="${uiMeetEsc(`${total}장 중 ${index}번째`)}">${index}/${total}</span>` : '';
  return `<div class="meet-shade" aria-hidden="true"></div>
    <i class="meet-ring" id="meet-ring" aria-hidden="true"><b class="meet-arrow" aria-hidden="true"></b></i>
    <section class="meet-card tone-${card.tone}" id="meet-card" data-meet="${uiMeetEsc(card.key)}">
      <i class="mc-tail" aria-hidden="true"></i>
      <header class="mc-head">
        <i class="mc-art${card.face ? ' face' : ''}" aria-hidden="true">${uiMeetArt(card)}</i>
        <span class="mc-title"><small class="mc-eyebrow">새 적</small><b class="mc-name" id="meet-name">${uiMeetEsc(card.name)}</b></span>
        ${count}
      </header>
      <p class="mc-what" id="meet-what">${uiMeetEsc(card.what)}</p>
      <p class="mc-how" id="meet-how">${uiMeetEsc(card.how)}</p>
      <button class="primary mc-ok" id="meet-ok" type="button" aria-label="확인. 설명을 닫고 계속해요" disabled>확인</button>
    </section>`;
}

// ── 저장(프로필과 따로): { on, seen: { 열쇠: true } } ──
export const UI_MEET_KEY = 'afterlight-meet-v1';
export const uiMeetBlank = () => ({ on: true, seen: {} });
export function uiMeetRead(store) {
  try {
    const raw = JSON.parse((store && store.getItem(UI_MEET_KEY)) || 'null');
    if (!raw || typeof raw !== 'object') return uiMeetBlank();
    const seen = {};
    if (raw.seen && typeof raw.seen === 'object') for (const key of Object.keys(raw.seen)) if (UI_MEET_CARDS[key] && raw.seen[key]) seen[key] = true;
    return { on: raw.on !== false, seen };
  } catch {
    return uiMeetBlank();
  }
}
export function uiMeetWrite(store, data) {
  try {
    store.setItem(UI_MEET_KEY, JSON.stringify({ v: 1, on: Boolean(data && data.on), seen: { ...((data && data.seen) || {}) } }));
    return true;
  } catch {
    return false;
  }
}
