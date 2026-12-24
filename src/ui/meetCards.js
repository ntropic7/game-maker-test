// v0.23 「친절한 밤」 처음 보는 것 카드와 도감 글(UI 팀, 지시서 v023-ui §2 · §4, PM 추가 지시 1 · 2).
// 한 표(UI_MEET_CARDS)를 판 중 멈춤 카드(main.js → ui.showMeet)와 도감(bag.js uiCodexView: 시작 화면 · 멈춤 · 설명서)이 같이 읽는다.
// 글: 이름(굵게) · 무엇 한 줄 · 덧붙일 것이 있으면 한 줄(없으면 ''). v0.28(오너 테스트 #8): "~한다"로 짧게, 충고("피하세요")는 하지 않는다.
// 사실은 코드로 확인했다(줄 끝 주석이 근거). 폭 320 화면에서 한 줄은 두 줄을 넘지 않는다(UI 테스트).
// 몬스터 이름은 save.js MONSTER_NAMES(도감 몬스터 칸과 같은 이름)를 쓴다.
// v0.24(오너 테스트 #5): 판을 멈추는 카드는 특수몹(UI_MEET_POPUP)만이다. 나머지 칸은 도감에만 있다.
// group: rule(사람 · 등대 · 규칙) · thing(물건) · event(판 중 사건) · enemy · boss · ferry(나루, 보류 중이라 본 것만 도감에 보인다)
// 저장: 본 카드 · 켜기/끄기는 프로필과 따로 둔 열쇠(UI_MEET_KEY). 프로필 정규화(save.normalizeProfile)가 모르는 칸을 지우므로 따로 두고,
// 저장이 막혀도 게임은 멈추지 않는다(main.js store가 메모리로 받는다). 기존 tipsSeen과 따로다: 오너 저장에서도 카드는 모두 처음처럼 뜬다.
import { MONSTER_NAMES } from '../save.js';
import { cdxPicture } from '../render/codexArt.js';
import { icon, faceSvg, UI_BOSS_NAME } from './icons.js';

const UI_MEET_NAME = MONSTER_NAMES;
export const UI_MEET_CARDS = Object.freeze({
  // ── 사람 · 등대 · 규칙 ──
  lost: Object.freeze({ group: 'rule', name: '주민', icon: 'people', what: '옆을 지나가면 따라온다', how: '등대로 데려가면 구출' }), // line.tryJoin · 맡기면 banked
  bank: Object.freeze({ group: 'rule', name: '등대', icon: 'tower', what: '주민을 데려가면 터지며 둘레의 적을 태운다', how: '다시 터지기까지 10초' }), // lighthouse.startBank · LIGHTHOUSE.recharge
  goal: Object.freeze({ group: 'rule', name: '구조 목표', icon: 'people', what: '목표를 채우고 누리를 데려가면 클리어', how: '' }), // mission.js 새벽 = 누리 + goal명
  infuse: Object.freeze({ group: 'rule', name: '폭주', icon: 'mote', what: '주민 3명 이상을 데려가면 몇 초 동안 무기가 세진다', how: '많이 데려갈수록 길다' }), // INFUSION.minBank 3 · 1명당 perVillager초
  gold: Object.freeze({ group: 'rule', name: '대폭발', icon: 'star', what: '주민 6명 + 적 12마리를 한꺼번에 데려가기', how: '황금 카드는 두 단계씩 오른다' }), // GOLD.n 6 · k 12 · KIT_OFFER.goldGain 2
  wave: Object.freeze({ group: 'rule', name: '나방 떼', icon: 'moth', what: '한꺼번에 몰려온다', how: '등대로 끌고 가면 한 번에 잡힌다' }), // director 물결(예고 → 시작)
  nuri: Object.freeze({ group: 'rule', name: '누리', icon: 'sun', face: 'nuri', what: '등대지기. 장수풍뎅이에게 잡혀 있다', how: '' }), // boss.defeatBoss → 줄 앞
  enrage: Object.freeze({ group: 'boss', name: '보스 분노', icon: 'crown', what: '보스를 오래 두면 빨라지고 부하가 는다', how: '' }), // ENRAGE speed · pace · crowd
  // ── 물건 ──
  lantern: Object.freeze({ group: 'thing', name: '등롱', icon: 'lamp', what: '지나가면 켜진다. 둘레의 나방이 불에 뛰어든다', how: '켤 때마다 아이템 하나' }), // LANTERNS touchR · lightSlow · drops(늘 하나)
  chest: Object.freeze({ group: 'thing', name: '상자', icon: 'chest', what: '대장이 떨어뜨린다', how: '대장 몸 색의 속성이 들어 있다' }), // kitDraft.kitChest · KIT_ELITES
  seal: Object.freeze({ group: 'thing', name: '무기 상자', icon: 'seal', what: '아직 없는 무기가 들어 있다', how: '등대로 가져가면 바로 쓰고, 다음 판부터 카드에 나온다' }), // meta 봉인 · bankSeals
  trial: Object.freeze({ group: 'thing', name: '덤 칸', icon: 'bag', what: '무기 상자에서 얻은 무기가 들어간다', how: '무기 네 칸과 따로' }), // 판에서 처음 맡긴 상자(state.trial)
  nest: Object.freeze({ group: 'thing', name: '부엉이 둥지', icon: 'nest', what: '부엉이가 채 간 주민이 있다', how: '25초가 지나면 사라진다' }), // loot.nestDrop · META.nest.life 25초
  // ── 판 중 사건 ──
  market: Object.freeze({ group: 'event', name: '장날', icon: 'drum', what: '장터 사람 8명이 나타난다', how: '40초 안에 모두 구출하면 황금 상자' }), // nightEvent market
  grandkids: Object.freeze({ group: 'event', name: '손주 찾기', icon: 'child', what: '보리 할머니 손주 4명이 구석에 숨어 있다', how: '45초 안에 모두 구출하면 황금 상자' }), // EVENTS.grandkids · kidsAll → 금빛
  // ── 적(이름 = 도감 몬스터 칸) ──
  moth: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.moth, icon: 'moth', what: '불빛으로 모여드는 가장 흔한 적', how: '' }),
  biter: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.biter, icon: 'biter', what: '줄 맨 끝 주민을 떼어 놓는다', how: '보라색 점선이 뜨면 덮친다' }), // biter telegraph(보라 점선, renderer)
  lump: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.lump, icon: 'lump', what: '재가 뭉친 덩어리. 땅을 내려찍는다', how: '' }), // lump slamRadius 80
  gnawer: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.gnawer, icon: 'gnawer', what: '등대로 기어가 등대 체력을 갉는다', how: '사람은 공격하지 않는다' }), // 피오를 쫓지 않고 닿아도 아프지 않다
  burr: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.burr, icon: 'burr', what: '부풀었다가 가시 8개를 쏜다', how: '' }), // keepMin · telegraph · spines 8
  apple: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.apple, icon: 'apple', what: '죽으면 애벌레 3마리가 나온다', how: '' }), // apple worms 3
  worm: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.worm, icon: 'worm', what: '썩은 사과에서 나온다. 빠르고 약하다', how: '' }), // worm hp 8 · speed 95
  owl: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.owl, icon: 'owl', what: '줄에 없는 주민을 채 간다', how: '날아갈 때 잡거나 25초 안에 둥지에서 구한다' }), // owl mark · releaseCarried
  spider: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spider, icon: 'spider', what: '길에 거미줄을 뱉는다', how: '밟으면 느려진다' }), // spider webSlow
  spiderling: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spiderling, icon: 'spiderling', what: '왕거미가 부르는 새끼', how: '' }), // spiderling hp 12 · speed 112
  wisp: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.wisp, icon: 'wisp', what: '사라졌다가 바로 옆에 나타난다', how: '고리가 뜨면 곧 터진다' }), // wisp blink · fuse ringR
  boar: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.boar, icon: 'boar', what: '떼로 나와 똑바로 돌진한다', how: '부딪히면 줄이 끊어진다' }), // boar herd · charge · 줄 끊기
  elite: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.elite, icon: 'crown', what: '크고 단단하다. 몸 색이 속성이다', how: '잡으면 그 속성이 든 상자가 나온다' }), // KIT_ELITES · loot.dropChest
  kingBurr: Object.freeze({ group: 'boss', name: UI_MEET_NAME.kingBurr, icon: 'burr', what: '1막 보스. 등대 불을 먹고 커진 밤송이', how: '' }), // 막 보스 · 우리 열기 · 가시 고리
  queenSpider: Object.freeze({ group: 'boss', name: UI_MEET_NAME.queenSpider, icon: 'queenSpider', what: '2막 보스. 등대 불을 먹고 커진 거미', how: '' }), // MIDBOSS.queenSpider summon · pull
  beetle: Object.freeze({ group: 'boss', name: UI_MEET_NAME.beetle, icon: 'beetle', what: '3막 보스. 등대를 들이받고 누리를 잡아갔다', how: '' }), // boss.defeatBoss → 누리
  // ── 나루(2탄, 보류 중) ──
  river: Object.freeze({ group: 'ferry', name: '강과 다리', icon: 'boat', what: '적은 돌다리로만 건넌다', how: '배다리는 사람만 건넌다' }), // terrain: 돌다리 모두 · 배다리 사람만
  fogBridge: Object.freeze({ group: 'ferry', name: '배다리 끊김', icon: 'bridge', what: '한동안 돌다리로만 건넌다', how: '' }), // EVENTS.fogBridge
  heron: Object.freeze({ group: 'ferry', name: UI_BOSS_NAME.heron, icon: 'heron', what: '나루의 보스', how: '강에 빠지면 기절한다' }), // heron plunge · mist · defeatBoss
});
// v0.24 판을 멈추는 카드(오너 테스트 #5: "특수몹만 설명해주고 보스도 뭐 보스다 이런설명 필요 없잖아", "빨간범위 나오는건 당연히 피해야겠지").
// 보이는 대로 피하면 되는 적(나방 · 재덩이 · 밤송이 · 사과 · 우두머리)과 보스, 규칙 · 물건 · 사건은 카드 없이 도감에만 둔다.
// 여기 남은 여섯은 하는 짓이 눈으로 바로 안 읽히는 적이다:
// 꼬리물이(줄 끝 사람을 떨군다) · 빛갉이(피오가 아니라 등대를 갉는다) · 부엉이(사람을 채 간다) · 거미(밟으면 느려진다) · 도깨비불(순간이동) · 멧돼지(줄을 끊는다)
export const UI_MEET_POPUP = Object.freeze(['biter', 'gnawer', 'owl', 'spider', 'wisp', 'boar']);
// 도감의 "규칙과 물건" 칸 차례(몬스터 칸은 save.js FOUND_MONSTERS 차례). 나루 것은 본 것만 보인다
export const UI_MEET_RULE_ORDER = Object.freeze(['lost', 'bank', 'goal', 'infuse', 'gold', 'wave', 'nuri', 'enrage', 'lantern', 'chest', 'seal', 'trial', 'nest', 'market', 'grandkids', 'river', 'fogBridge', 'heron']);
// 카드 머리 색 무리
const UI_MEET_TONE = Object.freeze({ rule: 'guide', thing: 'gold', event: 'guide', enemy: 'danger', boss: 'boss', ferry: 'guide' });

const uiMeetEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

// 카드 한 장(없으면 null)
export function uiMeetCard(key) {
  const card = UI_MEET_CARDS[key];
  if (!card) return null;
  return { key, group: card.group, name: card.name, icon: card.icon, face: card.face || null, what: card.what, how: card.how, popup: UI_MEET_POPUP.includes(key), tone: UI_MEET_TONE[card.group] || 'guide' };
}

// 그림: 얼굴(누리)이 있으면 얼굴, 판 안 그림이 있으면(render/codexArt.js, v0.29) 그 그림, 없으면 아이콘
export function uiMeetArt(card) {
  if (card && card.face) return faceSvg(card.face);
  const picture = card ? cdxPicture(card.key) : '';
  return picture ? `<img class="cdx-art" src="${picture}" alt="" draggable="false">` : icon((card && card.icon) || 'question');
}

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
        <i class="mc-art${card.face ? ' face' : ''}" aria-hidden="true" data-art="${uiMeetEsc(card.key)}">${uiMeetArt(card)}</i>
        <span class="mc-title"><small class="mc-eyebrow">새 적</small><b class="mc-name" id="meet-name">${uiMeetEsc(card.name)}</b></span>
        ${count}
      </header>
      <p class="mc-what" id="meet-what">${uiMeetEsc(card.what)}</p>
      ${card.how ? `<p class="mc-how" id="meet-how">${uiMeetEsc(card.how)}</p>` : ''}
      <button class="primary mc-ok" id="meet-ok" type="button" aria-label="확인" disabled>확인</button>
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
