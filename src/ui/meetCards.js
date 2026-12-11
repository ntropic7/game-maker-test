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
  lost: Object.freeze({ group: 'rule', name: '길 잃은 사람', icon: 'people', what: '곁을 지나가면 줄을 서서 따라와.', how: '줄을 등대로 데려가면 구조 끝.' }), // line.tryJoin · 맡기면 banked
  bank: Object.freeze({ group: 'rule', name: '등대에 맡기기', icon: 'tower', what: '등대 빛 원 안에 들어가면 줄 선 사람을 맡겨.', how: '등대가 터져 둘레 적을 쓸어. 다시 차는 데 몇 초 걸려.' }), // lighthouse.startBank · 충전 10초(LIGHTHOUSE.recharge)
  goal: Object.freeze({ group: 'rule', name: '구조 목표', icon: 'people', what: '위쪽 구조 숫자가 이번 밤 목표야.', how: '목표를 채우고 누리를 데려가야 새벽이 와.' }), // mission.js 새벽 = 누리 + goal명
  infuse: Object.freeze({ group: 'rule', name: '빛 머금기', icon: 'mote', what: '등대가 찼을 때 3명 이상 맡기면 무기가 금빛으로 세져.', how: '많이 맡길수록 오래가. 꺼지기 전에 또 데려와.' }), // 충전된 맡기기 · INFUSION.minBank 3 · 1명당 perVillager초 · 남은 시간에 더함
  gold: Object.freeze({ group: 'rule', name: '금빛 귀환', icon: 'star', what: '사람 6명 이상, 둘레 적 12마리 이상일 때 맡기면 돼.', how: '금빛 카드를 고르고, 빛도 더 오래 머금어.' }), // GOLD.n 6 · k 12 · 금빛 창 · INFUSION.goldScale
  wave: Object.freeze({ group: 'rule', name: '몰려오는 적', icon: 'moth', what: '잠시 적이 한꺼번에 몰려와.', how: '등대 곁에서 맡겨서 한 번에 쓸어버려.' }), // director 물결(예고 → 시작)
  nuri: Object.freeze({ group: 'rule', name: '누리', icon: 'sun', face: 'nuri', what: '장수풍뎅이 등에 갇혀 있던 아이야.', how: '등대로 데려가면 새벽이 와. 구조 목표도 채워야 해.' }), // boss.defeatBoss → 줄 앞 · blockDawn
  enrage: Object.freeze({ group: 'boss', name: '성난 보스', icon: 'crown', what: '보스를 오래 두면 성나서 빨라져.', how: '졸개도 늘어나니 그 전에 쓰러뜨려.' }), // ENRAGE speed · pace · crowd
  // ── 물건 ──
  lantern: Object.freeze({ group: 'thing', name: '등롱', icon: 'lamp', what: '지나가면 켜져. 켜진 등롱 곁에선 나방이 느려져.', how: '켤 때마다 물건을 하나 떨궈.' }), // LANTERNS touchR · lightSlow · drops(늘 하나)
  chest: Object.freeze({ group: 'thing', name: '등불 상자', icon: 'chest', what: '닿으면 열려. 무기나 장비 하나가 세져.', how: '다 키운 무기는 짝 장비가 있으면 진화해.' }), // ECONOMY.chest.levels 1 · 진화 먼저
  seal: Object.freeze({ group: 'thing', name: '봉인 상자', icon: 'seal', what: '새 무기가 잠긴 상자야.', how: '줄에 세워 등대에 맡기면 대장간에서 풀 수 있어.' }), // meta 봉인 · bankSeals
  trial: Object.freeze({ group: 'thing', name: '시험 칸', icon: 'bag', what: '이번 판에만 써 보는 무기야.', how: '대장간에서 풀면 다음 판부터 카드에 나와.' }), // 판에서 처음 맡긴 봉인(state.trial)
  nest: Object.freeze({ group: 'thing', name: '부엉이 둥지', icon: 'nest', what: '부엉이가 채 간 사람이 여기 남아 있어.', how: '잠깐만 있으니 얼른 데려와.' }), // loot.nestDrop(달아난 부엉이가 남긴 것) · META.nest.life 25초
  // ── 판 중 사건 ──
  market: Object.freeze({ group: 'event', name: '반딧불 장날', icon: 'drum', what: '춤추는 사람들한테 나방이 몰려들어.', how: '사람을 데려오면 나방도 따라와. 등대에서 터뜨려.' }), // nightEvent market(나방 goal market)
  grandkids: Object.freeze({ group: 'event', name: '보리의 손주들', icon: 'child', what: '손주 넷이 맵 끝에 숨어 있어. 한 명이 두 사람 몫이야.', how: '넷을 한꺼번에 맡기면 금빛 귀환이야.' }), // EVENTS.grandkids weight 2 · kidsAll → 금빛
  // ── 적(이름 = 도감 몬스터 칸) ──
  moth: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.moth, icon: 'moth', what: '가장 흔한 적. 닿으면 하트가 줄어.', how: '무기는 알아서 쏴. 너는 움직이기만 해.',
    by: Object.freeze({ daol: '빛실로 원을 닫으면 그 안이 불 장판이 돼.', dodam: '멈춰 서면 포탑이 서서 알아서 쏴.' }) }), // ENEMIES.moth damage 1 · 피오 자동 사격 · 다올 고리 · 도담 포탑
  biter: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.biter, icon: 'biter', what: '줄 끝 사람을 노려 덮쳐. 보라 점선이 신호야.', how: '줄 끝을 휘둘러 피하거나 먼저 쓰러뜨려.' }), // biter telegraph(보라 점선, renderer)
  lump: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.lump, icon: 'lump', what: '느리게 다가와 땅을 내려찍어.', how: '빨간 원이 차오르면 밖으로 피해.' }), // lump slamRadius 80
  gnawer: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.gnawer, icon: 'gnawer', what: '등대로 기어가 불빛을 갉아. 너는 안 때려.', how: '등대에 붙기 전에 쓰러뜨려.' }), // 피오를 쫓지 않고 닿아도 아프지 않다
  burr: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.burr, icon: 'burr', what: '거리를 두고 부풀었다가 가시를 사방으로 쏴.', how: '부풀면 가시 사이로 피해.' }), // keepMin · telegraph · spines 8
  apple: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.apple, icon: 'apple', what: '쓰러뜨리면 애벌레 셋으로 갈라져.', how: '애벌레는 빠르지만 약해.' }), // apple worms 3
  worm: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.worm, icon: 'worm', what: '썩은 사과에서 나온 애벌레야.', how: '빠르게 달려들지만 금방 쓰러져.' }), // worm hp 8 · speed 95
  owl: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.owl, icon: 'owl', what: '날아와서 사람을 채 가. 그림자 원이 신호야.', how: '채 가면 쏘아 떨어뜨려. 사람이 그 자리에 내려.' }), // owl mark · releaseCarried
  spider: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spider, icon: 'spider', what: '거미줄 덩이를 뱉어. 밟으면 느려져.', how: '거미줄은 밟지 말고 돌아가.' }), // spider webSlow
  spiderling: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spiderling, icon: 'spiderling', what: '왕거미가 부르는 새끼 거미야.', how: '곧장 쫓아와. 약하니 먼저 쓰러뜨려.' }), // spiderling hp 12 · speed 112
  wisp: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.wisp, icon: 'wisp', what: '가까이 오면 순간이동하고 곧 터져.', how: '고리가 보이면 밖으로 피하거나 먼저 쓰러뜨려.' }), // wisp blink · fuse ringR
  boar: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.boar, icon: 'boar', what: '떼로 나와 곧게 돌진해. 줄도 끊어.', how: '예고선이 보이면 옆으로 꺾어.' }), // boar herd · charge · 줄 끊기
  elite: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.elite, icon: 'crown', what: '크고 단단한 적이야.', how: '쓰러뜨리면 등불 상자를 떨궈.' }), // ELITE hpMult · loot.dropChest
  kingBurr: Object.freeze({ group: 'boss', name: UI_MEET_NAME.kingBurr, icon: 'burr', what: '1막 보스야. 쓰러뜨려야 2막으로 가.', how: '등에 갇힌 사람들도 풀려나. 가시 고리를 피해.' }), // 막 보스 · 우리 열기 · 가시 고리
  queenSpider: Object.freeze({ group: 'boss', name: UI_MEET_NAME.queenSpider, icon: 'queenSpider', what: '2막 보스야. 쓰러뜨려야 3막으로 가.', how: '새끼 거미를 부르고 거미줄로 끌어당겨.' }), // MIDBOSS.queenSpider summon · pull
  beetle: Object.freeze({ group: 'boss', name: UI_MEET_NAME.beetle, icon: 'beetle', what: '마지막 보스야. 쓰러뜨리면 누리가 풀려나.', how: '돌진은 석등 뒤로 피해.' }), // boss.defeatBoss → 누리 · 석등(stones)에 박힌다
  // ── 나루(2탄, 보류 중) ──
  river: Object.freeze({ group: 'ferry', name: '강과 다리', icon: 'boat', what: '강은 다리로만 건너. 적은 돌다리로만 와.', how: '배다리는 사람만 건너. 적을 따돌리기 좋아.' }), // terrain: 돌다리 모두 · 배다리 사람만
  fogBridge: Object.freeze({ group: 'ferry', name: '풀린 배다리', icon: 'bridge', what: '안개에 배다리가 풀렸어. 잠깐 사람도 돌다리로만 건너.', how: '사건이 끝나면 배다리가 다시 묶여.' }), // EVENTS.fogBridge
  heron: Object.freeze({ group: 'ferry', name: UI_BOSS_NAME.heron, icon: 'heron', what: '나루의 보스야. 쓰러뜨리면 누리가 풀려나.', how: '물을 등지고 서면 강에 처박혀. 안개 원은 피해.' }), // heron plunge · mist · defeatBoss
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
        <span class="mc-title"><small class="mc-eyebrow">처음 보는 것</small><b class="mc-name" id="meet-name">${uiMeetEsc(card.name)}</b></span>
        ${count}
      </header>
      <p class="mc-what" id="meet-what">${uiMeetEsc(card.what)}</p>
      <p class="mc-how" id="meet-how">${uiMeetEsc(card.how)}</p>
      <button class="primary mc-ok" id="meet-ok" type="button" aria-label="알겠어. 설명을 닫고 계속해" disabled>알겠어</button>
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
