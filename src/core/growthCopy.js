// 화면에 보이는 글을 한곳에 둔다(마을 · 훈련 · 대장간 · 막 · 결과 · 안내). 다른 모듈은 읽기만 한다.
// v0.30 문체(오너 테스트 #9 "아직도 문구들이 너무 AI인데? … 사람이 쓴것처럼좀 봐주라", 기준: docs/design/afterlight-v030-copy.md):
//   - 설명은 "~합니다", 시킬 때는 "~하세요". 우리나라 게임이 늘 쓰는 말투다. 짧게 자른 "~한다"는 아무도 안 쓰는 말투였다.
//   - 알림은 명사(+ 느낌표) 또는 "~했습니다!", 수치 줄은 이름과 숫자.
//   - 흔한 게임 말을 쓴다(주변 · 처치 · 구출 · 획득 · 해금 · 클리어). 비유 · 응원 · 지어낸 말 · 같은 말 두 번을 쓰지 않는다.
//   - 사람이 하는 말은 그 사람이 정말 할 법한 말로. 옛 말투("~마", "~게")를 흉내 내지 않는다.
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
    buttonAria: '마을, 구매 가능 {n}개',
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
    reroll: { name: '다시 뽑기', line: '카드 다시 뽑기 +1회', desc: '' },
    revive: { name: '부활', line: '한 판에 1번 하트 2개로 부활', desc: '' },
    // 캐릭터 전용: 그 캐릭터의 기본 무기만 세진다. 단계마다 다르면 levels[i] = (i+1)단계
    pioRate: { name: '연사', line: '탄환 발사 간격 −5%', desc: '' },
    pioReach: { name: '사거리', line: '탄환 사거리 +8%', desc: '' },
    pioExtra: { name: '탄환 강화', line: '탄환 +1발', levels: ['탄환 +1발', '탄환 관통 +1'], desc: '' },
    daolThread: { name: '긴 실', line: '실 지속 시간 +8%', desc: '' },
    daolField: { name: '넓은 장판', line: '장판 크기 +6%', desc: '' },
    daolExtra: { name: '장판 추가', line: '장판 최대 +1', desc: '' },
    dodamReady: { name: '빠른 설치', line: '설치 시간 −6%', desc: '' },
    dodamLife: { name: '튼튼한 설치', line: '설치물 지속 시간 +10%', desc: '' },
    dodamExtra: { name: '설치 추가', line: '포탑 최대 +1', levels: ['포탑 최대 +1', '토템 · 철갑병 최대 +1'], desc: '' },
  },
  trainTabs: { common: '공통', char: '{name}', charNote: '{name} 전용' },
  // hello · done · short = 건물지기 한마디, locked = 여는 방법, role = 탭 아래 한 줄
  buildings: {
    training: {
      name: '훈련장', keeper: '랑',
      hello: '왔어? 오늘은 뭐 할래?',
      locked: '한 판 하고 오면 열립니다',
      role: '모든 캐릭터에 적용됩니다',
      opened: '훈련장이 열렸습니다!',
      done: '오, 금방 배우네!',
    },
    forge: {
      name: '대장간', keeper: '모루',
      hello: '어떤 무기 손봐 줄까?',
      helloFirst: '여기가 내 대장간이야. 엽전만 가져오면 무기 손봐 줄게.',
      helloBy: { dodam: '어, 도담이 왔냐?' },
      locked: '대장장이 모루를 구하면 열립니다',
      role: '',
      opened: '대장간이 열렸습니다!',
      done: '다 됐다. 가져가.',
      doneLegend: '이런 무기는 나도 처음 본다.',
      short: '엽전이 모자란데?',
    },
    tower: {
      name: '망루', keeper: '보리 할머니',
      hello: '어, 왔니?',
      locked: '한 번 클리어하면 열립니다',
      role: '',
      opened: '망루가 열렸습니다!',
    },
  },
  // 대장간. where = 무기를 얻는 방법
  forge: {
    open: '구매', found: '발견', unknown: '미발견', legend: '전설', unseal: '구매', ask: '한 번 더 누르기', up: '강화', top: '최대',
    start: '기본', mine: '내 무기', sale: '파는 무기', half: '반값', try: '시험장', close: '닫기', bought: '구매 완료!', lookName: '모습',
    where: {
      seal: '보스나 대장이 떨어뜨리는 무기 상자를 등대로 가져오면, 그 무기를 반값에 살 수 있습니다',
      legend: '마지막 보스를 잡으면 나옵니다',
    },
    refund: '무기가 개편되어 엽전 {n}개를 돌려받았습니다',
    // 별마다 바뀌는 것(META.forge). more = ★3에 늘어나는 것, 무기마다 다르다
    stars: { hit: '공격력 +{n}%', size: '크기 +{n}%', pace: '공격 속도 +{n}%', finish: '필살기: 적 {n}마리마다 거대한 {weapon} 투하' },
    looks: { 3: '은빛', 5: '흑금' },
    drop: { gong: '호랑이', silk: '실타래', blaze: '연꽃', snipe: '저격총', scatter: '총알' }, // 필살기로 떨어지는 것의 이름이 무기 이름과 다른 것
    more: {
      swatter: '한 번 더 벱니다', coil: '진이 두 번씩 울립니다', spray: '파동 +1번', top: '톱날 +1개', boomerang: '수리검 +1개', hoop: '칼바퀴 +1개', flail: '철퇴 +1개', gong: '포효 +1번', bubble: '중력구 +1개', landmine: '지뢰를 둘씩 놓습니다',
      firefly: '추적탄 +2발', orbit: '위성 +1개', meteor: '운석 +1개', split: '탄환 +1발', silk: '공격력 +{n}%', blaze: '장판 +1개', turret: '포탑 +1개', scatter: '총알 +3발', snipe: '저격 +1발', pong: '연쇄탄 +1발', twin: '분신 +1명',
      needle: '은침 +1개', lasso: '올가미 +1개', kite: '송골매 +1마리', totem: '토템 +1개', scarecrow: '철갑병 +1개', anvil: '바위 +1개', cart: '충차 +1대',
      milkyway: '공격력 +{n}%', moonHalo: '공격력 +{n}%', fireTower: '공격력 +{n}%',
    },
    moreEvolved: '진화하면 연달아 한 번 더',
  },
  // v0.36 한 판에 진화할 수 있는 수
  evo: {
    name: '진화 횟수', now: '한 판에 {n}번', free: '제한 없음',
    next: '{n}번으로 늘리기', nextFree: '제한 없애기',
    full: '이번 판 진화를 다 썼습니다. 대장간에서 늘릴 수 있습니다',
    left: '진화 {used}/{max}',
  },
  // v0.36 시험장: 무기와 진화를 바로 바꿔 들고 휘둘러 본다
  arena: { name: '시험장', aria: '시험장, 무기와 진화를 바로 써 보기', leave: '나가기', dps: '초당 피해', weapons: '무기 묶음', elements: '속성', plain: '진화 전' },
  shop: { confirmTrain: '한 번 더 누르기', confirmUnseal: '한 번 더 누르기', short: '엽전 부족', max: '최대', level: '{n}단계' },
  // 무기 상자(보스 · 대장이 떨군다). 등대로 가져가면 그 판부터 쓴다
  seal: {
    name: '무기 상자', legendName: '전설 상자',
    drop: '무기 상자 발견!',
    banked: '{weapon} 획득!',
    lost: '무기 상자를 빼앗겼습니다!',
    rule: '',
    fell: '무기 상자를 떨어뜨렸습니다!',
    dropLegend: '전설 상자 발견!',
    bankedLegend: '전설 상자 획득!',
    allFound: '엽전 +{n}',
    thief: '부엉이가 상자를 노립니다!',
    thiefShore: '갈매기가 상자를 노립니다!',
    dawnBank: '',
    chip: '상자', chipAria: '줄에 무기 상자 {n}개',
    sources: { kingBurr: '왕밤송이', queenSpider: '왕거미', elite: '대장', beetle: '장수풍뎅이', kingCrab: '왕집게', kingOcto: '왕문어', imugi: '이무기' },
    by: {},
    nuri: { legendDrop: {}, dawnBank: {} },
  },
  // 대장장이 모루: 왕밤송이 우리에 갇혀 있다. 구하면 대장간이 열린다
  moru: {
    name: '대장장이 모루',
    calls: ['거기 누구 없냐!', '여기야, 여기!'],
    join: '어휴, 죽는 줄 알았네.',
    joinBy: { dodam: '도담아!' },
    banked: '대장간 열어 둘게.',
    gift: { name: '담금질', line: '모든 무기 공격력 +10%' },
    goldReturn: '속이 다 시원하네!',
  },
  // 둥지(과수원 부엉이 · 갯마을 갈매기): 잡아간 주민 · 상자가 가장자리에 25초 남는다
  nest: {
    drop: { villager: '주민이 납치됐습니다!', seal: '무기 상자를 빼앗겼습니다!' },
    rescue: { villager: '구출 성공!', seal: '되찾았습니다!' },
    gone: { villager: '주민을 구하지 못했습니다' },
  },
  // 막: banner = 큰 글씨("·" 뒤는 작은 둘째 줄), sub = 그 막에 새로 나오는 적(마을마다 다르다: actSubOf)
  acts: [
    null,
    { n: 1, name: '1막', banner: '1막', sub: null },
    { n: 2, name: '2막', banner: '2막', sub: { orchard: '거미 등장', shore: '주꾸미 등장' } },
    { n: 3, name: '3막', banner: '3막', sub: { orchard: '멧돼지 떼 등장', shore: '갯가재 떼 등장' } },
  ],
  actBreak: {
    label: '휴식',
    line: '',
    aria: '휴식, {n}초 남음',
    giftTitle: '{act} 보상',
    giftSub: '',
    giftAria: '{act} 보상 고르기',
    by: {},
    nuri: {},
  },
  enemies: {
    spider: '거미', spiderling: '새끼 거미', wisp: '도깨비불', boar: '멧돼지', queenSpider: '왕거미', hopper: '메뚜기', starbug: '별벌레', bat: '박쥐', spiderEgg: '거미 알',
    // v0.33 갯마을(config SHORE_LOOKS): 과수원의 어느 몹과 같은 일을 하는 다른 몹
    crab: '돌게', fish: '날치', skipper: '짱뚱어', hermit: '소라게', starfish: '불가사리', clam: '가시조개', gull: '갈매기', octo: '주꾸미', jelly: '해파리', mantis: '갯가재',
    kingCrab: '왕집게', kingOcto: '왕문어', imugi: '이무기',
  },
  eliteNames: { boar: '대장 멧돼지', crab: '대장 돌게', fish: '대장 날치', hermit: '대장 소라게', clam: '대장 가시조개', mantis: '대장 갯가재' },
  enemyWarn: {
    wisp: '도깨비불',
    queenSpider: '왕거미',
    queenSpiderPhase2: '왕거미가 분노했습니다!',
    queenSpiderKilled: '왕거미 처치!',
  },
  // 결과 화면: 왜 쓰러졌나(save.js DEFEAT_HINT에 더한다)
  defeat: {
    spider: '거미줄을 밟으면 느려집니다. 돌아서 가세요.',
    spiderling: '새끼 거미는 모이기 전에 잡는 게 좋습니다.',
    wisp: '도깨비불은 터지기 전에 잡거나 멀리 피하세요.',
    boar: '멧돼지는 똑바로만 달립니다. 옆으로 피하세요.',
    boarCharge: '멧돼지는 똑바로만 달립니다. 옆으로 피하세요.',
    queenSpider: '왕거미가 쏘는 실은 옆으로 피하세요.',
    hopper: '메뚜기는 바닥의 빨간 원으로 내려옵니다.',
    bat: '박쥐는 빨간 길을 따라 날아옵니다. 옆으로 피하세요.',
    starbug: '별벌레는 멀리서 별을 떨어뜨립니다. 먼저 잡는 게 좋습니다.',
    skyStar: '별똥별은 바닥의 빨간 원으로 떨어집니다.',
    bossFire: '장수풍뎅이가 지나간 길에는 불이 남습니다.',
    // v0.33 단계마다 다른 보스 공격
    burrDrop: '밤송이가 떨어진 자리에서 가시가 네 방향으로 튑니다.',
    shadowRoll: '왕밤송이의 그림자도 맞으면 다칩니다.',
    queenSwing: '왕거미는 줄을 타고 두 번 지나갑니다.',
    webSnap: '거미줄 감옥은 줄과 줄 사이가 안전합니다.',
    blade: '장수풍뎅이가 일으킨 바람에는 칼날이 섞여 있습니다.',
    starRow: '별똥별이 줄지어 떨어질 때는 옆으로 피하세요.',
    quake: '땅에 퍼지는 고리에는 빈틈이 있습니다.',
    clawSlam: '왕집게는 집게를 내려친 뒤에 잠깐 움직이지 못합니다.',
    crabDash: '왕집게는 옆으로 끝까지 달렸다가 되돌아옵니다.',
    clawSweep: '왕집게가 휘두를 때는 반대쪽으로 피하세요.',
    bubble: '줄지어 오는 거품에는 빈 곳이 있습니다.',
    burrow: '왕집게가 땅에 숨으면 멈추지 말고 달리세요.',
    claw: '던진 집게는 크게 돌아서 되돌아옵니다.',
    kingCrab: '왕집게와 조금 떨어져서 싸우세요.',
    armRise: '땅에서 솟은 다리는 곧 이쪽으로 쓰러집니다.',
    armSlap: '땅에서 솟은 다리는 곧 이쪽으로 쓰러집니다.',
    armFan: '왕문어가 내려친 다리 사이에는 빈 곳이 있습니다.',
    armClock: '왕문어가 한 바퀴 쓸 때는 이미 지나간 쪽으로 피하세요.',
    ambush: '왕문어가 사라지면 멈추지 말고 달리세요.',
    armWhirl: '소용돌이에서는 다리가 도는 쪽으로 같이 도세요.',
    kingOcto: '왕문어와 조금 떨어져서 싸우세요.',
    imugiPass: '이무기가 땅에 숨으면 곧 긴 몸으로 지나갑니다. 옆으로 피하세요.',
    water: '이무기가 입을 벌리면 곧 물을 뱉습니다.',
    wrap: '이무기가 에워싸면 머리와 꼬리 사이로 빠져나오세요.',
    crush: '이무기가 에워싸면 머리와 꼬리 사이로 빠져나오세요.',
    bolt: '번개는 서 있던 자리에 떨어집니다. 계속 움직이세요.',
    spout: '물기둥은 따라옵니다. 크게 돌아서 따돌리세요.',
    beam: '빛줄기 사이에는 빈 곳이 있습니다.',
    tide: '물이 들면 배를 몰고, 물이 빠지면 갯벌을 걷습니다.',
  },
  // 갯마을에서는 같은 원인도 다른 몹이 한 일이다(save.js applyRun)
  defeatShore: {
    moth: '날치 떼는 배를 빠르게 몰아 들이받으세요. 돌게는 다 같이 멈출 때 빠져나가세요.',
    biter: '짱뚱어는 줄 맨 뒤 주민을 노립니다.',
    biterDash: '짱뚱어는 줄 맨 뒤 주민을 노립니다.',
    spine: '가시조개는 입을 벌리면 곧 진주를 쏩니다. 그때 때리면 크게 다칩니다.',
    burr: '가시조개는 입을 벌리면 곧 진주를 쏩니다. 그때 때리면 크게 다칩니다.',
    spider: '주꾸미 먹물을 밟으면 느려집니다. 돌아서 가세요.',
    wisp: '해파리는 들이받지 말고 돌아서 가세요. 닿으면 배가 멈춥니다.',
    boar: '갯가재는 똑바로만 달립니다. 옆으로 피하세요.',
    boarCharge: '갯가재는 똑바로만 달립니다. 옆으로 피하세요.',
    lighthouse: '불가사리가 등대를 갉아먹었습니다. 보이면 먼저 잡으세요.',
  },
  legends: {
    milkyway: {
      name: '은하수',
      desc: '빛줄기가 내 주위를 돌면서 적을 꿰뚫습니다',
      levels: ['빛줄기 2개', '길이 증가', '공격력 증가', '길이 · 공격력 증가', '빛줄기 3개'],
    },
    moonHalo: {
      name: '달무리',
      desc: '실로 원을 그리면 적을 끌어모아 내리칩니다',
      levels: ['적을 모아서 공격', '범위 증가', '공격력 증가', '쿨타임 감소', '범위 · 공격력 증가'],
    },
    fireTower: {
      name: '불꽃 요새',
      desc: '한자리에 오래 서 있으면 요새를 세웁니다. 여러 적을 한꺼번에 쏩니다',
      levels: ['요새 1개', '공격 대상 증가', '폭발 범위 증가', '지속 시간 증가', '공격 대상 증가'],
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
    sealsNew: '이제 반값에 살 수 있습니다',
    sealItem: '{weapon}',
    toVillage: '마을',
    again: '다시 출동',
    parts: { villagers: '구출한 주민', time: '버틴 시간', kills: '처치', midboss: '중간 보스', pearls: '진주', boss: '마지막 보스', dawn: '클리어', first: '첫 판', stepFirst: '첫 클리어 보너스', heroFirst: '새 캐릭터 클리어', deep: '단계 보너스', greed: '욕심쟁이', sealCash: '무기 상자' },
    // 다음 목표 한 줄(하나만): 새 건물 → 새 단계 → 살 것 → 쓰러진 자리
    next: {
      tower: '망루가 열렸습니다. 기록과 도전 과제를 볼 수 있습니다.',
      step: '{n}단계 {name} 해금!',
      forge: '대장간에서 {weapon} 구매 가능!',
      forgeUp: '대장간에서 {weapon} 강화 가능!',
      forgeSave: '엽전 {n}개만 더 모으면 {weapon} 구매',
      evo: '대장간에서 진화 횟수를 늘릴 수 있습니다',
      train: '훈련장에서 능력치를 올릴 수 있습니다',
      boss: '{boss}만 잡으면 클리어!',
      act3: '3막 보스는 {boss}입니다',
      act2: '{boss}를 잡으면 3막으로 넘어갑니다',
      act1: '{boss}를 잡으면 2막으로 넘어갑니다',
    },
  },
  revive: '부활',
  reviveBy: {},
  reviveFlash: '부활!',
  reviveAria: '부활 {n}번 남음',
  ui: {
    soon: '준비 중',
    leave: '나가기',
    locked: '잠김',
    canBuy: '구매 가능 {n}개',
    tower: { records: '기록', far: '최고 도달', rank: '최고 랭크', dawn: '클리어', none: '-', achv: '도전 과제' },
    sealed: '잠김',
    sealedFound: '대장간에서 해금',
    secret: '???',
  },
  v22: {
    // 첫 판 안내: 할 일만. 막히지 않는다
    tutorial: {
      move: '화면을 끌어서 움직이세요',
      rescue: '할머니를 구하세요',
      bank: '등대로 데려가세요',
      infuse: '3명 이상 데려가면 무기가 폭주합니다',
      card: '',
      boss: '보스를 잡으면 2막으로 넘어갑니다',
    },
    firstSeen: {},
    // 보스 우리에 갇힌 사람: calls = 우리에서 부르는 소리, 나머지 = 풀려날 때
    captive: {
      moru: '어휴, 죽는 줄 알았네.',
      moruBy: { dodam: '도담아!' },
      rang: '살았다! 고마워!',
      calls: { moru: '여기야, 여기!', rang: '나 여기 있어!' },
      tag: '갇혔던 {n}명',
    },
    // 주민 3명 이상 데려간 뒤 몇 초: 무기가 세고 빨라진다
    infusion: { on: '무기 폭주!', onGold: '무기 대폭주!', label: '폭주', aria: '무기 폭주, {n}초 남음', first: '', by: {} },
    trial: { got: '{weapon} 획득!', tag: '새 무기' },
    forge: {
      star: '별 {n}개',
      done: '다 됐다. 가져가.',
      maxLine: '여긴 더 손볼 데가 없네.',
    },
    preview: { bossIn: '지금 등대로!', bossInAria: '지금 가면 보스도 맞습니다' },
    manualUi: { button: '설명서', prev: '이전', next: '다음', close: '닫기', page: '{n}/{total}', replay: '첫 판 다시 하기', replayNote: '피오로 첫 판을 다시 합니다. 엽전과 훈련은 그대로 남습니다.' },
    icons: { tapHint: '', level: '지금', next: '다음', pair: '진화 짝', star: '강화', close: '계속하기' },
    village: { firstTrain: '훈련을 하나 골라 보세요', firstForge: '강화할 무기를 골라 보세요' },
    records: {
      button: '기록', title: '판 기록', empty: '아직 기록이 없습니다', dawn: '클리어', fallen: '실패', act: '{n}막', time: '{time}',
      rescued: '구출 {n}명', rank: '랭크', shards: '엽전', back: '뒤로', open: '이 판 보기', recent: '최근 {n}판',
    },
    boss: { enrage: '보스가 분노했습니다!', gate: '보스를 잡으면 다음 막' },
  },
});
// n막에 새로 나오는 적 한 줄(없으면 null)
export function actSubOf(act, night) {
  const { sub } = GROWTH_COPY.acts[act] || {};
  return sub ? sub[night] || sub.orchard : null;
}
