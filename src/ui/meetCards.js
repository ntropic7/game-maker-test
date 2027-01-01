// v0.23 「친절한 밤」 처음 보는 것 카드와 도감 글(UI 팀, 지시서 v023-ui §2 · §4, PM 추가 지시 1 · 2).
// 한 표(UI_MEET_CARDS)를 판 중 멈춤 카드(main.js → ui.showMeet)와 도감(bag.js uiCodexView: 시작 화면 · 멈춤 · 설명서)이 같이 읽는다.
// 글: 이름(굵게) · 무엇 한 줄 · 덧붙일 것이 있으면 한 줄(없으면 ''). v0.30(오너 테스트 #9): 보통 게임 도움말처럼 "~합니다".
// 사실은 코드로 확인했다(줄 끝 주석이 근거). 폭 320 화면에서 한 줄은 두 줄을 넘지 않는다(UI 테스트).
// 몬스터 이름은 save.js MONSTER_NAMES(도감 몬스터 칸과 같은 이름)를 쓴다.
// v0.24(오너 테스트 #5): 판을 멈추는 카드는 특수몹(UI_MEET_POPUP)만이다. 나머지 칸은 도감에만 있다.
// group: rule(사람 · 등대 · 규칙) · thing(물건) · event(판 중 사건) · enemy · boss
// 저장: 본 카드 · 켜기/끄기는 프로필과 따로 둔 열쇠(UI_MEET_KEY). 프로필 정규화(save.normalizeProfile)가 모르는 칸을 지우므로 따로 두고,
// 저장이 막혀도 게임은 멈추지 않는다(main.js store가 메모리로 받는다). 기존 tipsSeen과 따로다: 오너 저장에서도 카드는 모두 처음처럼 뜬다.
import { MONSTER_NAMES } from '../save.js';
import { cdxPicture } from '../render/codexArt.js';
import { icon, faceSvg } from './icons.js';

const UI_MEET_NAME = MONSTER_NAMES;
export const UI_MEET_CARDS = Object.freeze({
  // ── 사람 · 등대 · 규칙 ──
  lost: Object.freeze({ group: 'rule', name: '주민', icon: 'people', what: '옆으로 지나가면 따라옵니다.', how: '등대로 데려가면 구출됩니다.' }), // line.tryJoin · 맡기면 banked
  bank: Object.freeze({ group: 'rule', name: '등대', icon: 'tower', what: '주민을 데려가면 불빛이 터져서 주변 적을 태웁니다.', how: '한 번 터지면 다시 터질 때까지 10초가 걸립니다.' }), // lighthouse.startBank · LIGHTHOUSE.recharge
  goal: Object.freeze({ group: 'rule', name: '구출 목표', icon: 'people', what: '이만큼 구하고 누리까지 데려오면 이깁니다.', how: '' }), // mission.js 새벽 = 누리 + goal명
  infuse: Object.freeze({ group: 'rule', name: '폭주', icon: 'mote', what: '주민을 3명 이상 데려가면 무기가 잠깐 강해집니다.', how: '많이 데려갈수록 오래갑니다.' }), // INFUSION.minBank 3 · 1명당 perVillager초
  gold: Object.freeze({ group: 'rule', name: '대폭발', icon: 'star', what: '주민 6명 이상을 데리고 적까지 많이 끌고 가면 터집니다.', how: '황금 카드를 받습니다. 한 번에 두 단계가 오릅니다.' }), // GOLD.n 6 · k 12 · KIT_OFFER.goldGain 2
  wave: Object.freeze({ group: 'rule', name: '몬스터 떼', icon: 'moth', what: '몬스터가 떼로 몰려옵니다.', how: '등대로 끌고 가면 한 번에 잡을 수 있습니다.' }), // director 물결(예고 → 시작)
  // v0.38 갯마을의 바다(voyage.js · voyageTable.js)
  beam: Object.freeze({ group: 'rule', name: '등대 불빛', icon: 'tower', what: '갯마을의 등대는 내 배가 있는 쪽을 비춥니다.', how: '불빛 안에 든 적은 느려지고 계속 다칩니다.' }), // VOYAGE_BEAM burn · slow
  turtle: Object.freeze({ group: 'rule', name: '돌거북', icon: 'turtle-stone', what: '등대를 업고 바다를 건넙니다. 주민을 태울수록 자랍니다.', how: '자랄 때마다 등대가 튼튼해지고 장비를 하나 답니다.' }), // VOYAGE_STAGES need · hp
  nuri: Object.freeze({ group: 'rule', name: '누리', icon: 'sun', face: 'nuri', what: '등대지기입니다. 마지막 보스에게 잡혀 있습니다.', how: '' }), // boss.defeatBoss → 줄 앞
  enrage: Object.freeze({ group: 'boss', name: '보스 분노', icon: 'crown', what: '보스를 오래 놔두면 빨라지고 부하도 많아집니다.', how: '' }), // ENRAGE speed · pace · crowd
  // ── 물건 ──
  lantern: Object.freeze({ group: 'thing', name: '가로등', icon: 'lamp', what: '지나가면 켜집니다. 근처에 있던 적이 불에 뛰어듭니다.', how: '켤 때마다 아이템이 하나 나옵니다.' }), // LANTERNS touchR · lightSlow · drops(늘 하나)
  chest: Object.freeze({ group: 'thing', name: '상자', icon: 'chest', what: '대장 몬스터를 잡으면 나옵니다.', how: '대장의 색깔에 맞는 속성이 들어 있습니다.' }), // kitDraft.kitChest · KIT_ELITES
  seal: Object.freeze({ group: 'thing', name: '무기 상자', icon: 'seal', what: '아직 없는 무기가 들어 있습니다.', how: '등대로 가져가면 바로 쓸 수 있고, 다음 판부터 카드로도 나옵니다.' }), // meta 봉인 · bankSeals
  trial: Object.freeze({ group: 'thing', name: '추가 칸', icon: 'bag', what: '무기 상자에서 나온 무기는 여기에 들어갑니다.', how: '원래 무기 칸 4개는 그대로입니다.' }), // 판에서 처음 맡긴 상자(state.trial)
  nest: Object.freeze({ group: 'thing', name: '둥지', icon: 'nest', what: '납치된 주민이 갇혀 있습니다.', how: '25초 안에 구해야 합니다.' }), // loot.nestDrop · META.nest.life 25초
  // ── 판 중 사건 ──
  market: Object.freeze({ group: 'event', name: '장날', icon: 'drum', what: '장 보러 간 주민 8명이 길을 잃었습니다.', how: '40초 안에 모두 구출하면 황금 상자를 받습니다.' }), // nightEvent market
  grandkids: Object.freeze({ group: 'event', name: '손주 찾기', icon: 'child', what: '보리 할머니의 손주 4명이 구석에 숨어 있습니다.', how: '45초 안에 모두 구출하면 황금 상자를 받습니다.' }), // EVENTS.grandkids · kidsAll → 금빛
  // ── 적(이름 = 도감 몬스터 칸) ──
  moth: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.moth, icon: 'moth', what: '불빛을 보고 모여듭니다. 가장 흔한 몬스터입니다.', how: '' }),
  biter: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.biter, icon: 'biter', what: '따라오는 주민 중 맨 뒤 사람을 물어서 떼어 놓습니다.', how: '빨간 점선이 보이면 곧 달려듭니다.' }), // biter telegraph(빨간 점선, renderer)
  lump: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.lump, icon: 'lump', what: '땅을 내려찍습니다. 느리지만 단단합니다.', how: '' }), // lump slamRadius 80
  gnawer: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.gnawer, icon: 'gnawer', what: '등대로 기어가서 등대를 갉아먹습니다.', how: '사람은 건드리지 않습니다.' }), // 피오를 쫓지 않고 닿아도 아프지 않다
  burr: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.burr, icon: 'burr', what: '몸을 부풀렸다가 가시 8개를 쏩니다.', how: '' }), // keepMin · telegraph · spines 8
  apple: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.apple, icon: 'apple', what: '잡으면 애벌레 3마리가 튀어나옵니다.', how: '' }), // apple worms 3
  worm: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.worm, icon: 'worm', what: '썩은 사과에서 나옵니다. 빠르지만 약합니다.', how: '' }), // worm hp 8 · speed 95
  owl: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.owl, icon: 'owl', what: '아직 따라오지 않는 주민을 납치합니다.', how: '날아가는 동안 잡거나, 25초 안에 둥지로 가서 구하세요.' }), // owl mark · releaseCarried
  spider: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spider, icon: 'spider', what: '땅에 거미줄을 뱉습니다.', how: '밟으면 느려집니다.' }), // spider webSlow
  spiderling: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.spiderling, icon: 'spiderling', what: '왕거미가 부르는 새끼 거미입니다.', how: '' }), // spiderling hp 12 · speed 112
  wisp: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.wisp, icon: 'wisp', what: '사라졌다가 바로 옆에 나타납니다.', how: '빨간 원이 보이면 곧 터집니다.' }), // wisp blink · fuse ringR
  boar: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.boar, icon: 'boar', what: '떼로 나와서 똑바로 달려듭니다.', how: '부딪히면 따라오던 주민들이 흩어집니다.' }), // boar herd · charge · 줄 끊기
  // v0.32 단계마다 하나씩 새로 나온다
  hopper: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.hopper, icon: 'hopper', what: '떼로 모여서 한꺼번에 뜁니다.', how: '바닥의 빨간 원으로 내려옵니다.' }), // stepMobs.updateHopper tx · ty
  starbug: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.starbug, icon: 'starbug', what: '떨어진 별을 먹은 벌레입니다. 멀리서 별을 떨어뜨립니다.', how: '벌레보다 먼저 별을 주우면 별이 터져서 주변 적이 다칩니다.' }), // stepRules.updatePieces · STEP_STAR.piece
  bat: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.bat, icon: 'bat', what: '떼로 날아와서 화면을 가로지릅니다.', how: '한 번 지나간 뒤에 돌아서 다시 옵니다.' }), // ENEMIES.bat.passes 2
  // v0.38 갯마을의 바다(voyageTable.js VOYAGE_FOES · voyageFoes.js)
  fish: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.fish, icon: 'fish', what: '불빛을 보고 떼로 몰려듭니다. 등대에 붙어서 갉아먹습니다.', how: '' }), // FRY_GNAW · latchCap
  crab: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.crab, icon: 'kingCrab', what: '거북 등으로 기어올라 등대를 두드립니다.', how: '' }), // bite 0.8 · every 1.1
  star: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.star, icon: 'star', what: '등대 꼭대기에 달라붙어서 불빛을 가립니다.', how: '' }), // cling 7초
  shark: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.shark, icon: 'fish', what: '등대 주변을 돌다가 붉은 길을 따라 달려듭니다.', how: '겨누고 있을 때 불빛을 비추면 물러납니다.' }), // charge.aim 0.95초(등대로는 1.5초) · VOYAGE_BEAM.glare 0.3초 · 많이 때려도(체력의 4할) 물러난다
  puffer: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.puffer, icon: 'fish', what: '떠다니다가 가까이 오면 부풀어서 터집니다.', how: '멀리서 잡으면 주변 적이 다칩니다.' }), // boom r 78 · hurt 1.5
  jelly: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.jelly, icon: 'jelly', what: '물에 떠 있습니다. 붉은 고리가 다 차면 번쩍합니다.', how: '번쩍할 때만 떨어져 있으면 됩니다.' }), // zap r 62
  octo: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.octo, icon: 'octo', what: '멀리서 등대와 배에 먹물을 뱉습니다.', how: '불빛을 비추면 뱉지 못합니다. 등대로 날아가는 먹물도 사라집니다.' }), // VOYAGE_BEAM.glare 0.3초 · voyInk home
  eel: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.eel, icon: 'fish', what: '굽이치면서 빠르게 다가와 거북을 뭅니다.', how: '' }), // speed 128
  hermit: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.hermit, icon: 'kingCrab', what: '느리지만 아주 단단합니다. 거북을 들이받습니다.', how: '' }), // units 5.5 · bite 3.2
  angler: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.angler, icon: 'fish', what: '가짜 등불로 물에 빠진 주민을 꾀어서 삼킵니다.', how: '잡으면 삼킨 주민이 모두 풀려납니다.' }), // lure 250 · belly
  // v0.39 바다의 단계마다 하나씩(voyageNight.js)
  marlin: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.marlin, icon: 'fish', what: '떼 지어 붉은 길을 따라 바다를 가로지릅니다.', how: '길에 등대가 걸리면 등대를 들이받습니다.' }), // lane.warn · passes 3 · bite
  nova: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.nova, icon: 'starbug', what: '떨어진 별을 먹은 복어입니다. 배 위로 별을 부릅니다.', how: '물고기보다 먼저 별을 주우면 별이 터져서 주변 적이 다칩니다.' }), // VOYAGE_NIGHT.piece · call.every
  lurker: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.lurker, icon: 'fish', what: '물에 빠진 사람인 척하다가 가까이 가면 뭅니다.', how: '초록 눈이 보이면 등대 불빛을 비추세요. 바로 드러납니다.' }), // snap.near 76 · snap.light 0.35초
  elite: Object.freeze({ group: 'enemy', name: UI_MEET_NAME.elite, icon: 'crown', what: '덩치가 크고 단단합니다. 몸 색깔이 속성을 나타냅니다.', how: '잡으면 그 속성이 든 상자가 나옵니다.' }), // KIT_ELITES · loot.dropChest
  // 보스: 무엇을 하는지만 적는다(v0.35: "무슨 짓을 한 범인" 같은 글은 뺐다. 오너 테스트 #13)
  kingBurr: Object.freeze({ group: 'boss', name: UI_MEET_NAME.kingBurr, icon: 'burr', what: '몸을 말고 구르거나, 가시를 사방으로 쏩니다.', how: '구를 때는 옆으로 피하세요.' }), // midboss.js charge · nova · spiral
  queenSpider: Object.freeze({ group: 'boss', name: UI_MEET_NAME.queenSpider, icon: 'queenSpider', what: '새끼 거미를 부르고, 실 채찍을 휘두릅니다.', how: '실 채찍은 옆으로 피하세요.' }), // summon · pull(v0.40부터 끌어당기지 않는다)
  beetle: Object.freeze({ group: 'boss', name: UI_MEET_NAME.beetle, icon: 'beetle', what: '뿔을 앞세워 달려들고, 뛰어올라 내려찍습니다.', how: '석등에 부딪히면 잠시 기절합니다.' }), // charge · leap
  kingCrab: Object.freeze({ group: 'boss', name: UI_MEET_NAME.kingCrab, icon: 'kingCrab', what: '거북을 집게로 움켜쥐고, 큰 집게를 내려칩니다.', how: '노랗게 빛나는 집게를 때리면 놓칩니다.' }), // voyageBoss.js grip · slam
  kingOcto: Object.freeze({ group: 'boss', name: UI_MEET_NAME.kingOcto, icon: 'kingOcto', what: '다리로 등대를 휘감고, 먹물로 앞을 가립니다.', how: '노랗게 빛나는 다리를 때리면 풀립니다.' }), // wrap · ink
  imugi: Object.freeze({ group: 'boss', name: UI_MEET_NAME.imugi, icon: 'imugi', what: '등대 불을 노리고 내리꽂히고, 벼락을 부릅니다.', how: '노랗게 빛나는 머리를 때리면 물러납니다.' }), // lunge · thunder
});
// v0.24 판을 멈추는 카드(오너 테스트 #5: "특수몹만 설명해주고 보스도 뭐 보스다 이런설명 필요 없잖아", "빨간범위 나오는건 당연히 피해야겠지").
// 보이는 대로 피하면 되는 적(나방 · 재덩이 · 밤송이 · 사과 · 우두머리)과 보스, 규칙 · 물건 · 사건은 카드 없이 도감에만 둔다.
// 여기 남은 여섯은 하는 짓이 눈으로 바로 안 읽히는 적이다:
// v0.32 메뚜기 · 별벌레 · 박쥐는 단계마다 하나씩 나오는 새 몹이라 처음 만날 때 한 번 알린다(오너 테스트 #11: 단계가 바뀐 것을 못 느꼈다)
// 이빨벌레(줄 끝 사람을 떨군다) · 등대벌레(피오가 아니라 등대를 갉는다) · 부엉이(사람을 납치한다) · 거미(밟으면 느려진다) · 도깨비불(순간이동) · 멧돼지(줄을 끊는다)
// v0.38 바다의 적은 모두 보이는 대로 읽힌다(기어오른다 · 달려든다 · 터진다): 멈춰 알리지 않는다. v0.39 단계마다 하나씩 나오는 셋만 뭍의 단계 몹처럼 한 번 알린다
export const UI_MEET_POPUP = Object.freeze(['biter', 'gnawer', 'owl', 'spider', 'wisp', 'boar', 'hopper', 'starbug', 'bat', 'marlin', 'nova', 'lurker']);
// 도감의 "규칙과 물건" 칸 차례(몬스터 칸은 save.js FOUND_MONSTERS 차례).
export const UI_MEET_RULE_ORDER = Object.freeze(['lost', 'bank', 'goal', 'infuse', 'gold', 'wave', 'nuri', 'enrage', 'lantern', 'chest', 'seal', 'trial', 'nest', 'market', 'grandkids', 'beam', 'turtle']);
// 카드 머리 색 무리
const UI_MEET_TONE = Object.freeze({ rule: 'guide', thing: 'gold', event: 'guide', enemy: 'danger', boss: 'boss' });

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
    case 'beam':
    case 'turtle':
      return (Number(p.nights && p.nights.shore && p.nights.shore.runs) || 0) > 0;
    case 'nuri':
      return Boolean(p.met && p.met.nuri);
    case 'market':
    case 'grandkids':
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
        <span class="mc-title"><small class="mc-eyebrow">새 몬스터</small><b class="mc-name" id="meet-name">${uiMeetEsc(card.name)}</b></span>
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
