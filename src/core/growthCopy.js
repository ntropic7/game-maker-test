// v0.21 성장(마을·훈련·봉인·막·새 적·전설 무기) 문장을 한곳에 둔다. 설계: docs/design/afterlight-v021-growth.md §9
// 작가가 이 파일의 글만 고친다. 다른 모듈은 읽기만 한다(키 이름은 바꾸지 않는다).
// 문체: afterlight-v019-voice.md(짧은 입말, 캐릭터 목소리). 이름을 고른 까닭과 목소리 예: afterlight-v021-copy.md
// 이 파일은 아무것도 import하지 않는다(코어·UI 어디서든 읽을 수 있게).
// 자리 표시: {weapon} 무기 이름 · {n} 수 · {act} 막 이름 · {time} 시간(m:ss) · {name} 캐릭터 이름. 읽는 쪽이 바꿔 넣는다.
//   받침에 따라 조사가 바뀌지 않게, 자리 표시 바로 뒤에는 조사를 붙이지 않았다("{weapon} 봉인을"처럼 고정 낱말을 사이에 둔다).
// 캐릭터별 표(by·reviveBy·helloBy·nuri·actBreak)는 그 판 캐릭터(pio·daol·dodam) 줄이 있으면 그 줄을, 없으면 바로 위 기본 줄(안내 목소리)을 쓴다.

export const GROWTH_COPY = Object.freeze({
  // 재화. "빛"은 이미 경험치(+12 빛, 빛 방울)라 "빛 조각"이면 훈련 "얻는 빛 +8%"가 재화로도 읽힌다. 옛 시골 장날의 돈으로 바꿨다.
  currency: Object.freeze({ id: 'shards', name: '엽전', unit: '닢' }),
  // 마을 사람(쓰지 않는 누적 수). 판 안의 "주민"이 마을에 오면 "식구"가 된다.
  people: Object.freeze({ name: '마을 식구', unit: '명' }),
  village: Object.freeze({
    name: '등대 마을',
    button: '마을', // 시작 화면 버튼
    buttonAria: '마을, 새로 할 수 있는 것 {n}개',
    firstVisit: '구해 온 사람들이 마을에 불을 켰어!', // 첫 방문 한 줄(안내)
    pictureAria: '마을 그림, 불 켜진 집 {n}채',
  }),
  // 훈련(공통 기본 능력치, 세 캐릭터 모두). line = 한 단계 효과(숫자 포함, 카드 한 줄 규칙), desc = 무엇이 좋아지나(안내 반말, 숫자 없이)
  train: Object.freeze({
    heart: Object.freeze({ name: '튼튼한 몸', line: '최대 하트 +1', desc: '한 대 더 맞아도 끄떡없어.' }),
    power: Object.freeze({ name: '힘', line: '공격력 +8%', desc: '무기가 더 세게 때려. 등대 폭발은 그대로야.' }),
    swift: Object.freeze({ name: '발놀림', line: '이동 속도 +4%', desc: '발이 빨라져. 적도 잘 따돌려.' }),
    haste: Object.freeze({ name: '손놀림', line: '쿨타임 −4%', desc: '무기가 더 자주 나가.' }),
    reach: Object.freeze({ name: '갈퀴', line: '줍는 범위 +20%', desc: '빛 방울을 멀리서도 긁어모아.' }),
    study: Object.freeze({ name: '눈썰미', line: '얻는 빛 +8%', desc: '레벨이 더 빨리 올라.' }),
    beacon: Object.freeze({ name: '등대 손질', line: '등대 불빛 최대 +5', desc: '빛갉이가 갉아도 더 오래 버텨.' }),
    reroll: Object.freeze({ name: '다시 뽑기', line: '판마다 다시 뽑기 +1', desc: '카드가 별로면 한 번 더 뽑아.' }),
    revive: Object.freeze({ name: '오뚝이', line: '쓰러지면 하트 2개로 일어서기', desc: '한 판에 한 번, 쓰러져도 툭 털고 일어나.' }),
    // 캐릭터 특기(설계 §2.2b, 그 캐릭터 판에서만). 이름은 그 캐릭터의 동작(쏘기·엮기·뚝딱)이 들리게 지었다.
    // 단계마다 효과가 다른 것은 levels[i] = (i+1)단계 줄(line은 1단계와 같다)
    pioRate: Object.freeze({ name: '마구 쏘기', line: '피오 무기 쿨타임 −5%', desc: '빛탄도 반딧불도 쉴 틈 없이 나가.' }),
    pioReach: Object.freeze({ name: '멀리 쏘기', line: '빛탄과 반딧불 사거리 +8%', desc: '빛탄이 더 멀리 날아가고, 반딧불은 먼 적까지 쫓아가.' }),
    pioExtra: Object.freeze({ name: '부채살', line: '빛탄 +1발', levels: Object.freeze(['빛탄 +1발', '반딧불 +1마리']), desc: '빛탄이 한 발 더 퍼져. 그다음엔 반딧불이 한 마리 더.' }),
    daolThread: Object.freeze({ name: '긴 실', line: '빛실 지속 시간 +8%', desc: '지나간 길에 빛실이 더 오래 남아.' }),
    daolField: Object.freeze({ name: '넓은 장판', line: '장판 반경 +6%', desc: '원을 닫으면 장판이 더 넓게 깔려.' }),
    daolExtra: Object.freeze({ name: '한 겹 더', line: '장판 최대 +1', desc: '장판을 하나 더 깔아 둬.' }),
    dodamReady: Object.freeze({ name: '날랜 망치', line: '설치 준비 시간 −6%', desc: '설치물이 더 빨리 준비돼.' }),
    dodamLife: Object.freeze({ name: '단단한 못', line: '설치물 지속 시간 +10%', desc: '포탑도 토템도 더 오래 서 있어.' }),
    dodamExtra: Object.freeze({ name: '뚝딱 하나 더', line: '포탑 최대 +1', levels: Object.freeze(['포탑 최대 +1', '토템과 지뢰 최대 +1']), desc: '포탑을 하나 더 세워. 그다음엔 토템과 지뢰도 하나씩 더.' }),
  }),
  // 훈련장 탭: 공통과 그 캐릭터 특기. {name} = 캐릭터 이름(피오·다올·도담)
  trainTabs: Object.freeze({ common: '모두', char: '{name} 특기', charNote: '{name} 판에서만 강해져.' }),
  // 건물. keeper = 지키는 사람 이름표, hello = 탭을 열 때 그 사람 목소리, locked = 잠김(안내 목소리, 할 일을 시킨다),
  // role = 탭 아래 한 줄, opened = 처음 열릴 때 알림, done = 사고 난 뒤 한마디(넣으면 좋다).
  buildings: Object.freeze({
    training: Object.freeze({
      name: '훈련장', keeper: '악사 랑',
      hello: '둥둥! 장단 맞춰 몸 풀자!',
      locked: '한 번 출동하고 오면 열려.',
      role: '누가 나가도 똑같이 강해져.',
      opened: '훈련장이 열렸어!',
      done: '둥둥! 한 가락 더 익혔지!',
    }),
    // 대장장이 모루: 도담의 스승. 도담이 구조대로 나간 뒤 대장간을 지킨다(도담은 플레이 캐릭터라 새 사람).
    forge: Object.freeze({
      name: '대장간', keeper: '대장장이 모루',
      hello: '왔네! 오늘은 뭘 풀까?',
      helloFirst: '도담이 스승 모루야. 봉인은 내가 풀어!', // 대장간을 처음 열 때 한 번. 도담을 골랐으면 helloBy.dodam이 먼저다(제자에게 자기소개는 어색하다)
      helloBy: Object.freeze({ dodam: '도담이 왔네! 망치는 안 녹슬었지?' }),
      locked: '대장장이 모루를 구해 오면 불이 켜져.', // PM 결정: 판 안에서 모루를 구해 맡기면 열린다
      role: '찾아온 봉인 무기를 풀어.',
      opened: '대장간에 불이 켜졌어!',
      done: '깡! 풀렸네. 잘 써.',
      doneLegend: '깡! 이런 물건은 처음이네.',
      short: '엽전이 좀 모자라네.',
    }),
    tower: Object.freeze({
      name: '망루', keeper: '보리 할머니',
      hello: '올라오렴. 저 너머가 깊은 밤이란다.',
      locked: '새벽을 한 번 보고 와.',
      role: '깊은 밤과 지난 기록',
      opened: '망루 문이 열렸어!',
      deepOn: '깊은 밤이구나. 조심하렴.', // 깊은 밤을 켤 때
    }),
  }),
  // 대장간 표시어. 무기 줄의 상태 꼬리표와 버튼. where = 아직 못 찾은 봉인이 어디서 나오나(안내 한 줄)
  forge: Object.freeze({
    open: '풀림', found: '찾음', unknown: '못 찾음', legend: '전설', unseal: '봉인 풀기',
    start: '기본', // 처음부터 가진 무기
    where: Object.freeze({
      seal: '왕밤송이와 왕거미가 꼭 떨궈. 대장도 가끔.',
      legend: '장수풍뎅이를 쓰러뜨리면 떨궈.',
    }),
  }),
  // 사기 버튼(마을 화면). 한 번 누르면 확인, 한 번 더 누르면 산다(설계 §6)
  shop: Object.freeze({ confirmTrain: '배울까?', confirmUnseal: '풀까?', short: '엽전이 모자라', max: '최대', level: '{n}단계' }),
  // 봉인 상자 안내. 기본 줄은 안내 목소리, by[char]는 그 판 주인공 목소리(피오·다올 반말, 도담 어른).
  seal: Object.freeze({
    name: '봉인 상자', legendName: '전설 봉인',
    drop: '봉인 상자다! 등대까지 데려가!',
    join: '상자가 따라와. 놓치지 마!',
    banked: '{weapon} 봉인 찾았다! 대장간에서 풀자.',
    lost: '부엉이가 봉인 상자를 채 갔어…',
    rule: '등대에 맡겨야 내 거야!', // 처음 줄에 섰을 때 한 번(판이 끝나기 전에 맡겨야 찾은 것이 된다)
    fell: '상자가 떨어졌어! 데리러 가!', // 맞아서 줄이 끊겨 상자가 그 자리에 떨어질 때
    grab: '부엉이를 잡으면 상자가 떨어져!', // 부엉이가 상자를 처음 채 갈 때 한 번
    dropLegend: '전설 봉인이다! 누리랑 같이 데려가!',
    bankedLegend: '전설 봉인을 지켜 냈어!',
    allFound: '봉인은 다 찾았어! 엽전 +{n}', // 중간 보스가 봉인 대신 엽전을 줄 때
    // §5.1 봉인 도둑 부엉이가 가장 먼 가장자리에서 날아올 때(사건 sealThief, 위험). 주인공 목소리 by[char].thief가 먼저다
    thief: '부엉이가 봉인 상자를 노려!',
    dawnBank: '새벽빛이 상자도 데려왔어!', // 새벽 맡기기 때 땅에 남은 봉인이 함께 맡겨질 때(누리 얼굴을 못 쓰면 이 줄)
    chip: '봉인', chipAria: '줄에 봉인 상자 {n}개',
    // 떨구는 적(대장간 "어디서" 조각). 판 안에서 우두머리는 "○○ 대장"으로 불리므로 "대장"으로 쓴다
    sources: Object.freeze({ kingBurr: '왕밤송이', queenSpider: '왕거미', elite: '대장', beetle: '장수풍뎅이' }),
    by: Object.freeze({
      pio: Object.freeze({
        drop: '봉인 상자다! 등대까지 데려갈게!',
        join: '상자야, 꼭 붙어 와!',
        banked: '{weapon} 찾았다! 대장간 가자!',
        lost: '야, 그거 내 거야!',
        bankedLegend: '해냈다! 전설 봉인이야!',
        nestDrop: '둥지다! 내 상자 돌려줘!',
        nestRescue: '내 거 찾았다!',
        thief: '부엉이다! 내 상자 못 줘!',
      }),
      daol: Object.freeze({
        drop: '봉인 상자네. 등대까지 데려가자.',
        join: '자, 상자도 실 따라와.',
        banked: '{weapon} 봉인이네. 대장간에 가 볼까.',
        lost: '아차, 놓쳤네.',
        bankedLegend: '후후, 전설이 무사히 왔네.',
        nestDrop: '둥지에 있네. 가 볼까.',
        nestRescue: '후후, 돌려받았네.',
        thief: '부엉이가 상자를 노리네. 서두르자.',
      }),
      dodam: Object.freeze({
        drop: '봉인 상자다. 등대로 옮긴다.',
        join: '챙겼다. 가자.',
        banked: '{weapon} 봉인. 대장간에서 풀지.',
        lost: '괘씸한 놈.',
        bankedLegend: '전설이군. 손이 근질거린다.',
        nestDrop: '둥지다. 찾아온다.',
        nestRescue: '도로 찾았다.',
        thief: '부엉이가 온다. 상자부터 지킨다.',
      }),
    }),
    // 장수풍뎅이가 쓰러지면 누리가 풀려나고 전설 봉인이 떨어진다. 누리가 상자를 챙기라고 말한다(어른 도담에게는 해요)
    nuri: Object.freeze({
      legendDrop: Object.freeze({ pio: '피오, 저 상자도 챙겨 가자!', daol: '다올, 저 상자도 챙겨 가자!', dodam: '저 상자도 챙겨 가요!' }),
      dawnBank: Object.freeze({ pio: '피오, 새벽빛이 상자도 데려왔어!', daol: '다올, 새벽빛이 상자도 데려왔어!', dodam: '새벽빛이 상자도 데려왔어요!' }),
    }),
  }),
  // 대장장이 모루가 판 안에서 이름 있는 주민으로 나올 때(PM 결정: 모루를 구해 맡기면 대장간이 열린다, D1). 말투는 건물지기와 같다("~네", 망치질할 때 "깡")
  // calls = 어둠 속에서 부르는 소리 둘(말풍선, NAMED lines[0] 자리), join = 줄에 섰을 때(lines[1] 자리), joinBy = 그 판 주인공별(도담은 제자),
  // banked = 등대에 맡겼을 때(대장간 불을 지핀다 = 대장간이 열린다), gift = 판 안 선물(수치는 PM이 맞춘다), goldReturn = 금빛 귀환 한마디(GOLD_RETURN_LINES 자리)
  moru: Object.freeze({
    name: '대장장이 모루',
    calls: Object.freeze(['깡깡! 여기 있네!', '이쪽이야, 망치 소리 들리지?']),
    join: '살았네! 은혜는 망치로 갚지.',
    joinBy: Object.freeze({ dodam: '도담이 왔네! 역시 내 제자야.' }),
    banked: '이제 대장간 불 지펴야겠네!',
    gift: Object.freeze({ name: '담금질', line: '모든 무기 공격력 +10%' }),
    goldReturn: '하하, 시원하게 터졌네!',
  }),
  // 부엉이 둥지(설계 §5 D6): 부엉이가 채 간 봉인·주민이 가장자리 둥지에 25초 남는다. 봉인일 때 주인공 줄은 seal.by[char].nestDrop·nestRescue
  // drop = nestDrop 안내(봉인 금빛·주민 위험), rescue = nestRescue 캔버스 글자(둥지 위), gone = nestGone 안내(주민은 예전 owlEscape 자리)
  nest: Object.freeze({
    name: '부엉이 둥지',
    aria: '부엉이 둥지, {n}초 남음',
    drop: Object.freeze({ villager: '부엉이 둥지에 주민이 있어! 서둘러!', seal: '부엉이 둥지에 상자가 있어! 서둘러!' }),
    rescue: Object.freeze({ villager: '구했다!', seal: '되찾았다!' }),
    gone: Object.freeze({ villager: '부엉이가 주민을 채 갔어…', seal: '부엉이가 봉인 상자를 채 갔어…' }),
    // 이름 있는 주민을 둥지에서 데려올 때 그 사람 말풍선(넣으면 좋다)
    namedRescue: Object.freeze({ bori: '아이고, 살았구나.', dodam: '고맙다.', rang: '둥둥, 살았다!', neoul: '허허, 살았구먼.' }),
  }),
  // acts[n] = n막(0은 비움). name = 하늘과 맞춘 이름, banner = 가운데 큰 글씨,
  // sub = 그 막에 새로 오는 위협 한 줄. 숨 고르기(actBreak) 동안은 새 적이 없으므로, 쉼이 끝나 적이 다시 나올 때 경고 띠로 띄운다
  acts: Object.freeze([
    null,
    Object.freeze({ n: 1, name: '초저녁', banner: '1막 · 초저녁', sub: null }),
    Object.freeze({ n: 2, name: '달밤', banner: '2막 · 달밤', sub: '거미가 내려온다!' }),
    Object.freeze({ n: 3, name: '동틀 녘', banner: '3막 · 동틀 녘', sub: '멧돼지 떼가 달려온다!' }),
  ]),
  // 막 사이 숨 고르기(설계 §5 D5): 막이 바뀌면 약 10초 새 적이 없고, 막 선물 카드를 한 번 고른다.
  // label·line = 쉼표 표시, gift* = 막 선물 카드 창({act} = 새 막 이름). by·nuri[char][n] = n막이 열릴 때 한마디(0·1은 비움).
  // 권장은 누리 줄(멀리서 들리는 목소리, 보스전 "여기야!"까지 이야기를 잇는다). 누리 얼굴을 못 쓰면 by(주인공 말풍선).
  actBreak: Object.freeze({
    label: '숨 고르기',
    line: '등대 종이 울렸다. 잠깐 숨 돌려!',
    aria: '숨 고르기, {n}초 남음',
    giftTitle: '{act} 선물!',
    giftSub: '잘 버텼어! 하나 골라.',
    giftAria: '{act} 선물 고르기',
    by: Object.freeze({
      pio: Object.freeze([null, null, '달 떴다! 아직 쌩쌩해!', '동이 튼다! 누리야, 기다려!']),
      daol: Object.freeze([null, null, '달빛 좋네. 다시 엮어 볼까.', '후후, 날이 밝아 오네.']),
      dodam: Object.freeze([null, null, '연장 손질할 틈이군.', '날이 샌다. 마무리하지.']),
    }),
    nuri: Object.freeze({
      pio: Object.freeze([null, null, '피오, 달 떴어! 나 아직 괜찮아!', '피오, 하늘이 밝아 와! 거의 다 왔어!']),
      daol: Object.freeze([null, null, '다올, 달 떴어! 나 아직 괜찮아!', '다올, 하늘이 밝아 와! 거의 다 왔어!']),
      dodam: Object.freeze([null, null, '달 떴어요! 저 아직 괜찮아요!', '하늘이 밝아 와요! 거의 다 왔어요!']),
    }),
  }),
  enemies: Object.freeze({ spider: '밤거미', spiderling: '새끼 거미', wisp: '도깨비불', boar: '멧돼지', queenSpider: '왕거미' }),
  // 우두머리 3(큰 멧돼지)의 판 안 이름. 기존 "나방 대장·재덩이 대장·밤송이 대장"과 같은 꼴(bag.js UI_ELITE_NAMES에 더한다)
  eliteNames: Object.freeze({ boar: '멧돼지 대장' }),
  // 경고 띠(굵은 한 줄, "~다!"). 밤거미·멧돼지는 처음 나오는 순간(숨 고르기 끝)에 막 sub가 알리므로 따로 두지 않았다
  enemyWarn: Object.freeze({
    wisp: '도깨비불이 나타났다!',
    queenSpider: '왕거미가 내려온다!',
    queenSpiderPhase2: '왕거미가 화났다!',
    queenSpiderKilled: '왕거미를 쓰러뜨렸다!',
  }),
  // 판 중 안내(처음 한 번, 반말 명령). 색: queenFan·queenPull·spider·wisp·boar = 위험, wispLure·queenSummon = 안내
  enemyTips: Object.freeze({
    spider: '거미줄을 밟으면 느려져!',
    wisp: '고리가 보이면 밖으로 빠져!',
    wispLure: '터질 때 적도 휘말려!',
    boar: '예고선 밖으로! 줄이 끊긴다!',
    queenFan: '거미줄 덩이가 쏟아진다, 피해!',
    queenPull: '실에 걸리면 끌려가! 옆으로!',
    queenSummon: '새끼 거미부터 쓸어!',
  }),
  // 결과 화면 원인 한 줄(save.js DEFEAT_HINT에 더한다). 키 = hurtPlayer의 cause
  defeat: Object.freeze({
    spider: '거미줄을 피해 다녀. 걸리면 붙잡혀!',
    spiderling: '새끼 거미는 몰리기 전에 쓸어 버려!',
    wisp: '터지기 전에 잡거나 고리 밖으로!',
    boar: '멧돼지는 예고선 옆으로 비켜!',
    boarCharge: '멧돼지는 예고선 옆으로 비켜!',
    queenSpider: '왕거미 실이 보이면 옆으로 비켜!',
  }),
  // 전설 무기. desc = 무엇을 하나(안내 반말, 숫자 없이), levels[i] = (i+1)단계 한 줄(카드 "이번 단계"·가방 "지금 효과")
  // 수치는 core-w가 정한다. 값이 오면 PM이 levels에 숫자를 맞춘다(문장 뼈대는 그대로).
  legends: Object.freeze({
    milkyway: Object.freeze({
      name: '은하수',
      desc: '별 강이 둘레를 휩쓸며 돌아. 닿는 적은 모두 꿰뚫어.',
      levels: Object.freeze(['둘레를 휩쓰는 별 강 두 줄기', '더 길게 뻗는 별 강', '더 세게 꿰뚫는 별 강', '별 강 더 길게, 더 세게', '별 강 세 줄기, 튀는 별 부스러기']),
    }),
    moonHalo: Object.freeze({
      name: '달무리',
      desc: '원을 닫으면 달무리가 떠. 둘레 적을 끌어모았다가 한꺼번에 내리쳐.',
      levels: Object.freeze(['적을 끌어모아 내리치는 달무리', '더 넓게 끌어모으는 달무리', '더 세게 내리치는 달무리', '달무리 더 자주', '가장 넓고 센 달무리']),
    }),
    // "불꽃 망루"에서 바꿨다: 마을 건물 "망루"(보리 할머니)와 이름이 겹친다
    fireTower: Object.freeze({
      name: '불꽃 요새',
      desc: '조금 더 오래 멈추면 큰 요새가 뚝딱. 불꽃 탄을 여러 적에게 퍼부어.',
      levels: Object.freeze(['불꽃 탄을 퍼붓는 큰 요새', '더 많은 적을 노리는 요새', '더 크게 터지는 불꽃 탄', '더 오래 버티는 요새', '가장 많은 적에게 불꽃 비']),
    }),
  }),
  // 카드 조각(전설). 첫 등장 꼬리표와 종류 띠
  cards: Object.freeze({ legendNew: '전설 무기!', legendBand: '전설' }),
  // 결과 화면. 순서(설계 §6): 도달한 막·시간 → 엽전 항목 → 마을 식구 → 찾은 봉인 → 랭크 도장 → 다음 목표 한 줄
  result: Object.freeze({
    reached: '{n}막 {act}까지 왔어 · {time}',
    // 쓰러진 막별(0은 비움). 1막은 "까지 왔어"가 어색해 버틴 시간을 칭찬한다
    reachedBy: Object.freeze([null, '1막에서 {time}까지 버텼어', '2막 달밤까지 왔어 · {time}', '3막 동틀 녘까지 왔어 · {time}']),
    best: '가장 멀리 왔어!', // 도달한 막·시간이 지난 최고보다 멀 때
    shardsTitle: '받은 엽전',
    people: '마을 식구 +{n}',
    seals: '찾은 봉인',
    sealsNew: '새 무기를 찾았어!',
    sealItem: '{weapon} 봉인',
    toVillage: '마을로',
    again: '다시 출동',
    parts: Object.freeze({ villagers: '맡긴 주민', time: '버틴 시간', kills: '쓰러뜨린 적', midboss: '막 보스', boss: '보스', dawn: '새벽', first: '첫 출동', deep: '깊은 밤', sealCash: '봉인 대신' }),
    // 다음 목표 한 줄(하나만 고른다). 권장 순서: tower(첫 새벽) → forge(이번에 찾은 봉인을 지금 풀 수 있음) → forgeSave(엽전 모자람)
    //   → train(살 수 있는 훈련 있음) → 쓰러진 자리(boss·act3·act2·act1)
    next: Object.freeze({
      tower: '망루가 열렸어. 깊은 밤이 보여!',
      forge: '대장간에서 {weapon} 봉인을 풀어!',
      forgeSave: '엽전 {n}닢 더 모으면 {weapon}!',
      train: '훈련장에 들렀다 다시 가자!',
      boss: '장수풍뎅이만 넘으면 새벽이야!',
      act3: '새벽이 코앞이야. 한 번 더!',
      act2: '다음엔 동틀 녘까지!',
      act1: '다음엔 달밤까지 가 보자!',
    }),
  }),
  // 일어서기(훈련 오뚝이). revive = 기본 한마디, reviveBy = 주인공 말풍선, reviveFlash = 캔버스 글자, reviveAria = HUD 읽기 도우미
  revive: '아직 안 끝났어!',
  reviveBy: Object.freeze({ pio: '아직 안 끝났어!', daol: '후후, 아직이야.', dodam: '아직 멀었다.' }),
  reviveFlash: '오뚝이!',
  reviveAria: '일어서기 {n}번 남음',
  // ── UI 팀이 더한 화면 글(v0.21 시작·마을 망루). 작가 키에 없는 것만 둔다. 작가가 다듬는다 ──
  ui: Object.freeze({
    soon: '준비 중', // 시작 화면 2탄 칸(보류)
    leave: '나가기', // 마을 화면 아래 단추
    locked: '잠김', // 잠긴 건물 탭 읽기 도우미
    canBuy: '새로 할 수 있는 것 {n}개', // 점이 붙은 곳(건물 탭 · 훈련 묶음 · 대장간 캐릭터 · 결과 마을로) 읽기 도우미
    tower: Object.freeze({ deep: '깊은 밤', deepLine: '적이 세지고 구조 목표가 높아져.', records: '기록', far: '가장 멀리', rank: '최고 랭크', dawn: '새벽', none: '아직', achv: '도전 과제' }),
    // 봉인 무기(대장간에서 아직 안 풂): 가방 · 캐릭터 정보 · 대장간. 찾았으면 sealedFound, 못 찾았으면 작가 forge.where 한 줄
    sealed: '봉인', // 읽기 도우미("회전 등불, 봉인, 찾음")
    sealedFound: '대장간에서 풀면 판에 나와.',
    secret: '???', // 못 찾은 전설 무기 이름(그림자, 도감의 못 본 진화와 같은 표시)
  }),
  // ── v0.22 「빛을 잇는 밤」(작가). 설계: docs/design/afterlight-v022-signature.md §8·§10·§12, 문장표와 까닭: afterlight-v022-copy.md ──
  // 안내 목소리는 반말 명령, by[char]는 그 판 주인공 말풍선(피오·다올 반말, 도담 어른). 자리 표시·조사 규칙은 이 파일 머리 주석 그대로.
  // "셋 이상 맡기면"은 회복 문턱(LIGHTHOUSE.healMinVillagers)과 빛 머금기 문턱이 같아서 한 말로 묶었다. 숫자가 바뀌면 이 글도 바꾼다.
  v22: Object.freeze({
    // 첫 판 안내 단계(§8.1). 막히지 않는다. move = 1단계 앞 손가락 안내(지금 run.js 글과 같다)
    // v0.23: 껍데기·작은 포획자를 없애 captor 단계를 뺐다(5단계). boss는 첫 막 보스가 나올 때(옛: 왕밤송이가 처음 껍데기를 닫을 때)
    tutorial: Object.freeze({
      move: '끌어서 움직여 봐',
      rescue: '할머니에게 가 봐! 닿으면 줄에 서.',
      bank: '등대에 맡기면 펑! 셋 이상이면 하트도 차.',
      infuse: '무기가 빛을 머금었어! 잠깐 더 세고 빨라져.',
      card: '무기는 공격을 늘리고, 장비는 힘을 보태. 아이콘을 누르면 설명이 나와.', // 첫 카드 창 부제
      boss: '보스를 쓰러뜨려야 다음 막으로 가. 갇힌 사람들도 풀려나!', // 첫 막 보스(왕밤송이)가 나올 때
    }),
    // 처음 보는 것 한 줄(프로필에 한 번, 판과 상관없이)
    firstSeen: Object.freeze({
      lantern: '등롱 곁에선 나방이 느려져. 물건도 나와!', // 처음 등롱을 켰을 때(켠 순간이라 "켜진"은 뺐다)
      seal: '봉인 상자다! 등대에 맡기면 이 판에 바로 써.',
      owl: '부엉이는 주민을 채 가. 잡으면 도로 떨궈!',
      trial: '대장간에서 풀어야 다음 판에도 나와.', // 시험 칸에 처음 들어온 뒤(trial.got 다음)
      enrage: '오래 끌면 보스가 성나! 빨라지고 졸개도 늘어.',
      cracked: '금 간 껍데기는 조금씩 뚫려. 맡기면 바로 깨져!',
    }),
    // 어둠 껍데기(§3.2). close·crack·break·captorWarn = 경고 띠(매번), closeHint·bossWarn = 안내, breakFlash = 깨진 자리 캔버스 글자
    shell: Object.freeze({
      close: '어둠 껍데기를 닫았다!',
      closeHint: '등대로 끌고 와서 맡겨!',
      crack: '껍데기에 금이 갔다!',
      break: '껍데기가 깨졌다!',
      breakFlash: '쨍그랑!',
      breakBy: Object.freeze({ pio: '깨졌다! 이제 구할게!', daol: '후후, 깨졌네.', dodam: '쩍 갈라졌군.' }),
      captorWarn: '망태 대장이 나타났다!', // 첫 판 뒤의 판(v0.23: 작은 포획자가 없어 쓰지 않는다)
      bossWarn: '보스 등에 사람이 갇혔어! 쓰러뜨려서 구해!', // 막 보스가 나온 뒤 한 번(v0.23: 쓰러뜨리면 우리가 열린다)
    }),
    // 작은 포획자(§3.4, 1:30 첫 우두머리). 망태 할아버지(아이를 망태에 담아 간다는 옛이야기)에서 왔다. 판 안 "○○ 대장" 꼴
    captorName: '망태 대장',
    // 금빛 예고 원 안에 보스가 들어왔을 때(§3.2 "보스 들어옴"). 캔버스 글자는 할 일을 말한다
    preview: Object.freeze({ bossIn: '지금 맡겨!', bossInAria: '보스가 폭발 원 안에 있어' }),
    // 붙잡힌 사람(§3.3). freed = 우리가 열릴 때 안내, moru·rang = 풀려날 때 그 사람 말풍선, calls = 보스 등 우리에서 부르는 소리,
    // banked = 붙잡혔던 사람을 맡겼을 때 안내(1명당 머금기 +0.5초), tag = 맡기기 배너 조각
    captive: Object.freeze({
      freed: '갇혔던 사람들이 풀려났어! 바로 맡겨!',
      moru: '하하, 숨 좀 쉬겠네! 따라가지.',
      moruBy: Object.freeze({ dodam: '도담이 왔네! 역시 내 제자야.' }), // 도담 판에서는 제자를 알아본다
      rang: '둥둥! 풀려났다, 같이 가자!',
      calls: Object.freeze({ moru: '여기 갇혔네! 이 녀석을 쓰러뜨려 주게!', rang: '둥둥! 여기야, 거미를 쓰러뜨려 줘!' }), // v0.23 PM: 껍데기가 빠져 '등대로'를 뺐다
      banked: '갇혔던 사람들 덕에 더 오래 머금어!',
      tag: '갇혔던 {n}명',
    }),
    // 빛 머금기(§2). on = 켜질 때 캔버스 글자, label = HUD 막대 이름표, first = 처음 한 번 안내(규칙), by = 처음 머금을 때 주인공 말풍선
    infusion: Object.freeze({
      on: '빛을 머금었다!',
      onGold: '금빛을 머금었다!',
      label: '빛 머금기',
      aria: '빛 머금기, {n}초 남음',
      first: '셋 이상 맡기면 무기가 빛을 머금어!',
      by: Object.freeze({ pio: '우와, 빛탄이 금빛이야!', daol: '후후, 장판이 반짝이네.', dodam: '불꽃이 달아오른다.' }),
    }),
    // 시험 칸(§5). got = 그 판 처음 맡긴 봉인이 시험 칸에 들어올 때(이때는 seal.banked 대신 이 줄), tag = 시험 칸 꼬리표
    trial: Object.freeze({ got: '{weapon}, 이번 판에 바로 써!', tag: '이번 판만' }),
    // 대장간 강화(§6). 단추는 오너 말 "강화", 대장간 말은 "벼리다". line = 강화 칸 위 한 줄, perStar = 별 하나의 효과(수치는 PM이 맞춘다)
    forge: Object.freeze({
      title: '무기 강화',
      star: '별 {n}개',
      enhance: '강화',
      max: '최대',
      line: '벼린 무기는 빛을 더 잘 머금어.',
      perStar: '피해 +{damage}% · 빛 머금기 +{infusion}%', // PM: 수치는 META.forge.perStarDamage·perStarInfusion에서 채운다(UI)
      confirm: '벼릴까?',
      done: '깡! 잘 벼려졌네.', // 모루
      maxLine: '더 벼릴 데가 없네!', // 모루, 별 다섯
      role: '봉인을 풀고 무기를 벼려.', // 대장간 탭 아래 한 줄(v0.21 buildings.forge.role 대신)
    }),
    // 설명서 5쪽(§8.3). 쪽마다 기존 아이콘 + 2~4줄
    manual: Object.freeze([
      Object.freeze({ title: '구하고 맡기기', lines: Object.freeze(['길 잃은 주민에게 닿으면 줄에 서서 따라와.', '등대 원에 들어가면 줄이 맡겨지고 둘레가 펑 터져.', '많이 데려올수록 크게 터져. 셋 이상이면 하트도 차.', '맡길 때마다 빛이 쌓여 레벨이 올라.']) }),
      Object.freeze({ title: '빛 머금기와 금빛 귀환', lines: Object.freeze(['셋 이상 맡기면 무기가 빛을 머금어. 잠깐 더 세고 빨라져.', '많이 맡길수록 오래 머금어. 머금은 동안 또 맡기면 늘어나.', '주민도 적도 잔뜩 끌고 와 터뜨리면 금빛 귀환!', '금빛이면 더 오래 머금고, 금빛 카드도 골라.']) }),
      Object.freeze({ title: '보스와 어둠 껍데기', lines: Object.freeze(['보스는 가끔 어둠 껍데기를 닫아. 그땐 무기가 잘 안 들어.', '보스를 등대 곁으로 끌고 와서 맡기면 껍데기가 깨져.', '깨질 때마다 등에 갇힌 사람이 풀려나. 데려가서 또 맡겨!', '보스를 쓰러뜨려야 다음 막으로 넘어가.']) }),
      Object.freeze({ title: '무기와 장비 카드', lines: Object.freeze(['레벨이 오르면 카드를 하나 골라.', '무기는 공격을 늘리고, 장비는 힘을 보태.', '끝까지 올린 무기에 짝 장비가 있으면, 상자에서 진화해.', '아이콘을 누르면 설명이 나와.']) }),
      Object.freeze({ title: '마을과 엽전', lines: Object.freeze(['판이 끝나면 엽전을 받아. 쓰러져도 받아.', '훈련장에서 배운 건 다음 판에도 남아.', '대장간에서 봉인을 풀면 그 무기가 카드에 나와.', '벼린 무기는 빛을 더 잘 머금어.']) }),
    ]),
    manualUi: Object.freeze({ button: '설명서', prev: '이전', next: '다음', close: '닫기', page: '{n}/{total}', replay: '첫 판 안내 다시 하기', replayNote: '피오로 첫 판을 처음부터 다시 해. 키운 힘과 엽전은 그대로야.' }),
    // 아이콘을 누르면 나오는 설명 카드(§8.2). level·next는 가방과 같은 이름표("지금", "다음"), star = 강화 별 줄 이름표
    icons: Object.freeze({ tapHint: '아이콘을 누르면 설명이 나와.', level: '지금', next: '다음', pair: '진화 짝', star: '강화', close: '계속하기' }),
    // 마을 첫 안내(§8.4): 그 건물지기 목소리(훈련장 랑 "~자!", 대장간 모루 "~네")
    village: Object.freeze({
      firstTrain: '둥둥! 엽전으로 하나 배워 보자!',
      firstForge: '봉인도 풀고, 무기도 벼려 주겠네!',
    }),
    // 판 기록(§9). act·time·rescued는 값이 들어간 꼴, 나머지는 이름표
    records: Object.freeze({
      button: '기록',
      title: '판 기록',
      empty: '아직 다녀온 밤이 없어.',
      dawn: '새벽',
      fallen: '쓰러짐',
      act: '{n}막',
      time: '{time}',
      rescued: '구조 {n}명',
      rank: '랭크',
      shards: '엽전',
      back: '뒤로',
      open: '이 판 다시 보기', // 줄 단추 읽기 도우미
      recent: '최근 {n}판',
    }),
    // 막 보스(§3.1). enrage = bossEnrage 경고 띠(매번), gate = 밤 막대가 보스 칸에서 기다릴 때 한 번
    boss: Object.freeze({ enrage: '보스가 성났다!', gate: '보스를 쓰러뜨려야 다음 막이야!' }),
  }),
});
