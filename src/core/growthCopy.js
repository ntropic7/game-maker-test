// 화면에 보이는 글을 한곳에 둔다(마을 · 훈련 · 대장간 · 막 · 결과 · 안내). 다른 모듈은 읽기만 한다.
// v0.28 문체(오너 테스트 #8 "아직 멘트들이 너무 AI같아"):
//   - 판 안에서는 이름과 숫자만. 문장을 쓰지 않는다. 규칙은 짧은 "~한다" 한 줄.
//   - 해요체 설명 · 비유 · 응원 · 같은 말 두 번을 쓰지 않는다. 흔한 게임 말을 쓴다(체력 · 쿨타임 · 획득 범위 · 해금 · 클리어).
// 이 파일은 아무것도 import하지 않는다(코어 · UI 어디서든 읽는다).
// 자리 표시: {weapon} 무기 이름 · {n} 수 · {act} 막 이름 · {time} 시간 · {name} 캐릭터 이름. 읽는 쪽이 바꿔 넣는다(받침이 걸리지 않게 뒤에 조사를 붙이지 않는다).

const gcFreeze = value => {
  if (value && typeof value === 'object') Object.values(value).forEach(gcFreeze);
  return Object.freeze(value);
};

export const GROWTH_COPY = gcFreeze({
  currency: { id: 'shards', name: '엽전', unit: '개' },
  people: { name: '마을 주민', unit: '명' },
  village: {
    name: '등대 마을',
    button: '마을',
    buttonAria: '마을, 살 수 있는 것 {n}개',
    firstVisit: '',
    pictureAria: '마을 그림, 불 켜진 집 {n}채',
  },
  // 훈련: line = 한 단계 효과(숫자), desc = 숫자만으로 모자랄 때만
  train: {
    heart: { name: '체력', line: '최대 하트 +1', desc: '' },
    power: { name: '공격력', line: '무기 공격력 +8%', desc: '' },
    swift: { name: '이동 속도', line: '이동 속도 +4%', desc: '' },
    haste: { name: '쿨타임', line: '무기 쿨타임 −4%', desc: '' },
    reach: { name: '획득 범위', line: '구슬 획득 범위 +20%', desc: '' },
    study: { name: '경험치', line: '경험치 +8%', desc: '' },
    beacon: { name: '등대 체력', line: '등대 체력 +5', desc: '' },
    reroll: { name: '다시 뽑기', line: '한 판에 +1번', desc: '' },
    revive: { name: '부활', line: '한 판에 1번, 하트 2개로', desc: '' },
    // 캐릭터 전용: 그 캐릭터의 기본 무기만 세진다. 단계마다 다르면 levels[i] = (i+1)단계
    pioRate: { name: '연사', line: '탄환 간격 −5%', desc: '' },
    pioReach: { name: '사거리', line: '탄환 사거리 +8%', desc: '' },
    pioExtra: { name: '탄환 강화', line: '탄환 +1발', levels: ['탄환 +1발', '탄환 관통 +1'], desc: '' },
    daolThread: { name: '긴 실', line: '실 지속 시간 +8%', desc: '' },
    daolField: { name: '넓은 장판', line: '장판 크기 +6%', desc: '' },
    daolExtra: { name: '장판 추가', line: '장판 최대 +1', desc: '' },
    dodamReady: { name: '빠른 설치', line: '설치 시간 −6%', desc: '' },
    dodamLife: { name: '튼튼한 설치', line: '설치물 지속 시간 +10%', desc: '' },
    dodamExtra: { name: '설치 추가', line: '포탑 최대 +1', levels: ['포탑 최대 +1', '토템 · 허수아비 최대 +1'], desc: '' },
  },
  trainTabs: { common: '공통', char: '{name}', charNote: '{name} 전용' },
  // hello · done · short = 건물지기 한마디, locked = 여는 방법, role = 탭 아래 한 줄
  buildings: {
    training: {
      name: '훈련장', keeper: '랑',
      hello: '왔어? 몸부터 풀자.',
      locked: '한 판 하면 열린다',
      role: '세 캐릭터 모두 적용',
      opened: '훈련장 해금',
      done: '오, 금방 배우네.',
    },
    forge: {
      name: '대장간', keeper: '모루',
      hello: '뭘 두드려 줄까.',
      helloFirst: '여기가 내 대장간이다. 엽전 가져오면 무기 손봐 주마.',
      helloBy: { dodam: '도담이 왔냐.' },
      locked: '판에서 대장장이 모루를 구하면 열린다',
      role: '',
      opened: '대장간 해금',
      done: '됐다. 가져가라.',
      doneLegend: '이런 물건은 나도 처음 본다.',
      short: '엽전이 모자란데.',
    },
    tower: {
      name: '망루', keeper: '보리 할머니',
      hello: '왔니.',
      locked: '한 번 클리어하면 열린다',
      role: '',
      opened: '망루 해금',
    },
  },
  // 대장간. where = 닫힌 무기를 여는 방법
  forge: {
    open: '해금', found: '찾음', unknown: '못 찾음', legend: '전설', unseal: '해금', ask: '한 번 더', up: '강화', top: '최대',
    start: '기본',
    where: {
      seal: '못 연 무기는 보스와 대장이 떨구는 무기 상자에서도 나온다',
      legend: '장수풍뎅이가 떨군다',
      step: '{n}단계 클리어',
    },
    refund: '무기가 바뀌어 엽전 {n}개를 돌려받았다',
  },
  shop: { confirmTrain: '한 번 더', confirmUnseal: '한 번 더', short: '엽전 부족', max: '최대', level: '{n}단계' },
  // 무기 상자(보스 · 대장이 떨군다). 등대로 가져가면 그 판부터 쓴다
  seal: {
    name: '무기 상자', legendName: '전설 상자',
    drop: '무기 상자',
    banked: '새 무기 {weapon}',
    lost: '무기 상자 빼앗김',
    rule: '',
    fell: '무기 상자를 떨어뜨림',
    dropLegend: '전설 상자',
    bankedLegend: '전설 상자 획득',
    allFound: '엽전 +{n}',
    thief: '부엉이가 상자를 노린다',
    dawnBank: '',
    chip: '상자', chipAria: '줄에 무기 상자 {n}개',
    sources: { kingBurr: '왕밤송이', queenSpider: '왕거미', elite: '대장', beetle: '장수풍뎅이' },
    by: {},
    nuri: { legendDrop: {}, dawnBank: {} },
  },
  // 대장장이 모루: 왕밤송이 우리에 갇혀 있다. 구하면 대장간이 열린다
  moru: {
    name: '대장장이 모루',
    calls: ['누구 없냐!', '여기다, 여기!'],
    join: '어휴, 죽는 줄 알았네.',
    joinBy: { dodam: '도담아!' },
    banked: '대장간 문 열어 놓으마.',
    gift: { name: '담금질', line: '모든 무기 공격력 +10%' },
    goldReturn: '시원하네!',
  },
  // 부엉이 둥지: 채 간 주민 · 상자가 가장자리에 25초 남는다
  nest: {
    name: '부엉이 둥지',
    aria: '부엉이 둥지, {n}초 남음',
    drop: { villager: '주민 납치 · 25초', seal: '무기 상자 도난 · 25초' },
    rescue: { villager: '구출', seal: '되찾음' },
    gone: { villager: '구출 실패' },
    namedRescue: {},
  },
  // 막: banner = 큰 글씨("·" 뒤는 작은 둘째 줄), sub = 그 막에 새로 나오는 적
  acts: [
    null,
    { n: 1, name: '1막', banner: '1막', sub: null },
    { n: 2, name: '2막', banner: '2막', sub: '거미 출현' },
    { n: 3, name: '3막', banner: '3막', sub: '멧돼지 떼 출현' },
  ],
  actBreak: {
    label: '휴식',
    line: '',
    aria: '휴식, {n}초 남음',
    giftTitle: '{act} 선물',
    giftSub: '',
    giftAria: '{act} 선물 고르기',
    by: {},
    nuri: {},
  },
  enemies: { spider: '거미', spiderling: '새끼 거미', wisp: '도깨비불', boar: '멧돼지', queenSpider: '왕거미' },
  eliteNames: { boar: '대장 멧돼지' },
  enemyWarn: {
    wisp: '도깨비불',
    queenSpider: '왕거미',
    queenSpiderPhase2: '왕거미 분노',
    queenSpiderKilled: '왕거미 처치',
  },
  // 결과 화면: 왜 쓰러졌나(save.js DEFEAT_HINT에 더한다)
  defeat: {
    spider: '거미줄에 걸리면 잠깐 못 움직인다',
    spiderling: '새끼 거미는 뭉치기 전에 잡는다',
    wisp: '도깨비불은 터지기 전에 잡거나 멀리 피한다',
    boar: '멧돼지는 빨간 줄 옆으로 피한다',
    boarCharge: '멧돼지는 빨간 줄 옆으로 피한다',
    queenSpider: '왕거미 실은 옆으로 피한다',
  },
  legends: {
    milkyway: {
      name: '은하수',
      desc: '빛줄기가 내 둘레를 돌며 적을 뚫는다',
      levels: ['빛줄기 2개', '길이 증가', '공격력 증가', '길이 · 공격력 증가', '빛줄기 3개'],
    },
    moonHalo: {
      name: '달무리',
      desc: '실로 원을 그리면 적을 끌어모아 내리친다',
      levels: ['끌어모아 내리침', '범위 증가', '공격력 증가', '쿨타임 감소', '범위 · 공격력 증가'],
    },
    fireTower: {
      name: '불꽃 요새',
      desc: '오래 멈추면 세운다. 여러 적을 쏜다',
      levels: ['요새 1개', '노리는 적 증가', '폭발 범위 증가', '지속 시간 증가', '노리는 적 증가'],
    },
  },
  cards: { legendNew: '전설 무기', legendBand: '전설' },
  result: {
    reached: '{act} · {time}',
    reachedBy: [null, '1막 · {time}', '2막 · {time}', '3막 · {time}'],
    best: '최고 기록',
    shardsTitle: '엽전',
    people: '마을 주민 +{n}',
    seals: '찾은 상자',
    sealsNew: '새 무기',
    sealItem: '{weapon}',
    toVillage: '마을',
    again: '다시 출동',
    parts: { villagers: '구한 주민', time: '버틴 시간', kills: '처치', midboss: '막 보스', boss: '장수풍뎅이', dawn: '클리어', first: '첫 판', deep: '단계 보너스', greed: '욕심', sealCash: '무기 상자' },
    // 다음 목표 한 줄(하나만): 새 건물 → 새 단계 → 살 것 → 쓰러진 자리
    next: {
      tower: '망루에서 기록과 도전 과제를 볼 수 있다',
      step: '{n}단계 {name} 해금',
      forge: '대장간에서 {weapon} 해금 가능',
      forgeUp: '대장간에서 {weapon} 강화 가능',
      forgeSave: '엽전 {n}개 더 모으면 {weapon} 해금',
      train: '훈련장에서 배울 게 있다',
      boss: '남은 건 장수풍뎅이뿐',
      act3: '3막 끝에 장수풍뎅이가 있다',
      act2: '왕거미를 잡으면 3막',
      act1: '왕밤송이를 잡으면 2막',
    },
  },
  revive: '부활',
  reviveBy: {},
  reviveFlash: '부활',
  reviveAria: '부활 {n}번 남음',
  ui: {
    soon: '준비 중',
    leave: '나가기',
    locked: '잠김',
    canBuy: '살 수 있는 것 {n}개',
    tower: { records: '기록', far: '최고 도달', rank: '최고 랭크', dawn: '클리어', none: '-', achv: '도전 과제' },
    sealed: '잠김',
    sealedFound: '대장간에서 해금',
    secret: '???',
  },
  v22: {
    // 첫 판 안내: 할 일만. 막히지 않는다
    tutorial: {
      move: '화면을 끌어 이동',
      rescue: '할머니에게 가기',
      bank: '등대로 데려가기',
      infuse: '3명 이상 데려가면 무기 폭주',
      card: '',
      boss: '보스를 잡으면 2막',
    },
    firstSeen: {},
    // 보스 우리에 갇힌 사람: calls = 우리에서 부르는 소리, 나머지 = 풀려날 때
    captive: {
      moru: '어휴, 죽는 줄 알았네.',
      moruBy: { dodam: '도담아!' },
      rang: '살았다! 고마워!',
      calls: { moru: '여기다, 여기!', rang: '나 여기 있어!' },
      tag: '갇혔던 {n}명',
    },
    // 주민 3명 이상 데려간 뒤 몇 초: 무기가 세고 빨라진다
    infusion: { on: '폭주', onGold: '대폭주', label: '폭주', aria: '무기 폭주, {n}초 남음', first: '', by: {} },
    trial: { got: '새 무기 {weapon}', tag: '새 무기' },
    forge: {
      star: '별 {n}개',
      perStar: '별마다 공격력 +{damage}% · 카드에 더 자주 나온다',
      done: '됐다. 가져가라.',
      maxLine: '더 두드릴 데가 없다.',
    },
    preview: { bossIn: '지금 등대로', bossInAria: '보스가 폭발 범위 안에 있음' },
    manualUi: { button: '설명서', prev: '이전', next: '다음', close: '닫기', page: '{n}/{total}', replay: '첫 판 다시 하기', replayNote: '피오로 첫 판을 다시 한다. 엽전과 훈련은 그대로.' },
    icons: { tapHint: '', level: '지금', next: '다음', pair: '진화 짝', star: '강화', close: '계속하기' },
    village: { firstTrain: '훈련 하나 고르기', firstForge: '강화할 무기 고르기' },
    records: {
      button: '기록', title: '판 기록', empty: '기록 없음', dawn: '클리어', fallen: '실패', act: '{n}막', time: '{time}',
      rescued: '구조 {n}명', rank: '랭크', shards: '엽전', back: '뒤로', open: '이 판 보기', recent: '최근 {n}판',
    },
    boss: { enrage: '보스 분노', gate: '보스를 잡으면 다음 막' },
  },
});
