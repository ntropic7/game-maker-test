// v0.21 성장(마을·훈련·봉인·막·새 적·전설 무기) 문장을 한곳에 둔다. 설계: docs/design/afterlight-v021-growth.md §9
// 작가가 이 파일의 글만 고친다. 다른 모듈은 읽기만 한다(키 이름은 바꾸지 않는다).
// 문체: afterlight-v019-voice.md(짧은 입말, 캐릭터 목소리). 아래는 PM 자리 표시 글이다(작가 교체 전).
// 이 파일은 아무것도 import하지 않는다(코어·UI 어디서든 읽을 수 있게).

export const GROWTH_COPY = Object.freeze({
  currency: Object.freeze({ id: 'shards', name: '빛 조각', unit: '개' }),
  people: Object.freeze({ name: '마을 사람', unit: '명' }),
  village: Object.freeze({ name: '등대 마을', firstVisit: '구한 사람들이 마을에 자리 잡았어. 여기서 강해질 수 있어.' }),
  // 훈련(공통 기본 능력치). line = 한 단계 효과(숫자 포함), desc = 무엇이 좋아지는지 한 줄
  train: Object.freeze({
    heart: Object.freeze({ name: '튼튼한 몸', line: '최대 하트 +1', desc: '더 많이 맞아도 버텨.' }),
    power: Object.freeze({ name: '힘', line: '주는 피해 +8%', desc: '모든 무기와 설치물이 세져.' }),
    swift: Object.freeze({ name: '발걸음', line: '이동 속도 +4%', desc: '더 빨리 달리고 더 잘 피해.' }),
    haste: Object.freeze({ name: '손놀림', line: '무기 대기 시간 −4%', desc: '무기가 더 자주 나가.' }),
    reach: Object.freeze({ name: '끌림', line: '줍는 범위 +20%', desc: '빛 방울을 더 멀리서 끌어와.' }),
    study: Object.freeze({ name: '배움', line: '얻는 빛 +8%', desc: '레벨이 더 빨리 올라.' }),
    beacon: Object.freeze({ name: '등대 돌보기', line: '등대 불빛 최대 +5', desc: '등대가 더 오래 버텨.' }),
    reroll: Object.freeze({ name: '다시 뽑기', line: '판마다 다시 뽑기 +1', desc: '카드가 마음에 안 들면 한 번 더.' }),
    revive: Object.freeze({ name: '일어서기', line: '한 판에 한 번, 하트 2개로 일어선다', desc: '쓰러져도 한 번은 다시 일어나.' }),
  }),
  buildings: Object.freeze({
    training: Object.freeze({ name: '훈련장', keeper: '악사 랑', hello: '둥둥! 몸 좀 풀고 가.', locked: '첫 출동을 다녀오면 열려.' }),
    forge: Object.freeze({ name: '대장간', keeper: '대장장이', hello: '찾아온 봉인, 풀어 줄까?', locked: '봉인 상자를 등대에 맡기면 열려.' }),
    tower: Object.freeze({ name: '망루', keeper: '보리 할머니', hello: '저 멀리 깊은 밤이 보이는구나.', locked: '새벽을 한 번 맞으면 열려.' }),
  }),
  forge: Object.freeze({ open: '풀림', found: '찾음', unknown: '아직 못 찾음', legend: '전설', unseal: '봉인 풀기' }),
  seal: Object.freeze({
    drop: '봉인 상자다! 등대까지 데려가자.',
    join: '봉인 상자가 줄에 섰어.',
    banked: '새 무기를 찾았어! 마을 대장간에서 풀 수 있어.',
    lost: '부엉이가 봉인 상자를 채 갔어!',
    sources: Object.freeze({ kingBurr: '왕밤송이', queenSpider: '왕거미', elite: '우두머리', beetle: '장수풍뎅이' }),
  }),
  // acts[n] = n막(0은 비움)
  acts: Object.freeze([
    null,
    Object.freeze({ n: 1, name: '초저녁', banner: '1막 · 초저녁' }),
    Object.freeze({ n: 2, name: '한밤', banner: '2막 · 한밤' }),
    Object.freeze({ n: 3, name: '새벽 직전', banner: '3막 · 새벽 직전' }),
  ]),
  enemies: Object.freeze({ spider: '밤거미', spiderling: '새끼 거미', wisp: '도깨비불', boar: '멧돼지', queenSpider: '왕거미' }),
  legends: Object.freeze({
    milkyway: Object.freeze({ name: '은하수', desc: '별 강이 빙글빙글 돌며 닿는 적을 모두 꿰뚫어.' }),
    moonHalo: Object.freeze({ name: '달무리', desc: '원을 닫으면 달무리가 떠서 적을 끌어모았다가 내리쳐.' }),
    fireTower: Object.freeze({ name: '불꽃 망루', desc: '잠깐 멈춰 서면 큰 망루를 세워. 불꽃 탄을 여러 적에게 쏘아 올려.' }),
  }),
  result: Object.freeze({
    reached: '{act}까지 갔어',
    shardsTitle: '받은 빛 조각',
    people: '마을 사람 +{n}',
    seals: '찾은 봉인',
    toVillage: '마을로',
    again: '다시 출동',
    parts: Object.freeze({ villagers: '맡긴 주민', time: '버틴 시간', kills: '쓰러뜨린 적', midboss: '중간 보스', boss: '보스', dawn: '새벽', first: '첫 출동', deep: '깊은 밤' }),
  }),
  revive: '아직 안 끝났어!',
});
