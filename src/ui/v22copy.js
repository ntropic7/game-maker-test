// v0.22 「빛을 잇는 밤」 화면 글: 작가 묶음 GROWTH_COPY.v22(growthCopy.js 끝, 작가가 만든다)를 먼저 읽고, 아직 없는 키는 아래 자리 표시 글을 쓴다.
// 자리 표시 글은 작가가 다듬기 전까지만 쓴다(키 이름은 설계 2판 §10 · PM 안내와 같다). growthCopy.js는 UI가 고치지 않는다.
// v0.23: 어둠 껍데기 · 망태 대장 글과 옛 설명서 사본은 지웠다(껍데기가 없어졌다. 설명서는 manual.js가 v0.23 글을 갖는다).
// 글꼴(Noto Sans KR 부분 글꼴)에 ★가 없어 화면 글에는 "별"을 쓰고, 별 그림은 아이콘으로 그린다(uiStarHtml).
import { GROWTH_COPY } from '../core/growthCopy.js';
import { uiFill, uiEsc } from './bag.js';
import { icon } from './icons.js';

// 아래는 작가 확정본(.work/ws/m4-writer growthCopy.js 끝 v22 묶음, 2026-12-09)에서 UI가 쓰는 키만 그대로 옮긴 사본이다.
// 병합 뒤에는 작가 파일의 GROWTH_COPY.v22가 먼저 읽히므로 이 사본은 쓰이지 않는다(같은 글이라 화면이 바뀌지 않는다).
export const UI_V22_FALLBACK = Object.freeze({
  manualUi: Object.freeze({ button: '설명서', prev: '이전', next: '다음', close: '닫기', page: '{n}/{total}', replay: '첫 판 안내 다시 하기', replayNote: '피오로 첫 판 안내를 다시 해요. 훈련과 엽전은 그대로 남아요.' }),
  // 첫 판 첫 카드 창 부제(§8.1 넷째 단계: 무기와 장비의 차이 + 아이콘을 누르면 설명)
  tutorial: Object.freeze({ card: '카드를 하나 고르세요. 아이콘을 누르면 설명이 나와요.' }),
  // 아이콘을 누르면 나오는 설명 카드(§8.2). close = 판 위 아이콘으로 연 카드의 닫기(판으로 돌아간다)
  icons: Object.freeze({ tapHint: '아이콘을 누르면 설명이 나와요.', level: '지금', next: '다음', pair: '진화 짝', star: '강화', close: '계속하기' }),
  // 대장간 강화(§6). role = 대장간 탭 아래 한 줄(v0.21 buildings.forge.role 대신) · perStar = 별 하나의 효과(META.forge 값으로 채운다)
  forge: Object.freeze({
    title: '무기 강화', star: '별 {n}개', enhance: '강화', max: '최대', line: '강화할수록 피해와 빛 강화 시간이 늘어요.',
    perStar: '피해 +{damage}% · 빛 강화 +{infusion}%', confirm: '강화할까요?', done: '다 됐다. 한결 좋아졌네.', maxLine: '이제 더 손볼 데가 없네.', role: '봉인을 풀고 무기를 강화해요.',
  }),
  // 마을 첫 안내(§8.4): 훈련장 랑, 대장간 모루 목소리
  village: Object.freeze({ firstTrain: '엽전으로 훈련을 하나 배워 보세요.', firstForge: '여기서 봉인을 풀고 무기를 강화할 수 있어요.' }),
  // 판 기록(§9)
  records: Object.freeze({
    button: '기록', title: '판 기록', empty: '아직 기록이 없어요.', dawn: '새벽', fallen: '쓰러짐', act: '{n}막', time: '{time}',
    rescued: '구조 {n}명', rank: '랭크', shards: '엽전', back: '뒤로', open: '이 판 다시 보기', recent: '최근 {n}판',
  }),
  // 시험 칸(§5): got = 시험 칸에 들어올 때 띠(봉인 맡김 줄 대신), tag = 시험 칸 꼬리표
  trial: Object.freeze({ got: '{weapon} 봉인 획득! 이번 판에 바로 쓸 수 있어요', tag: '이번 판만' }),
  // 빛 머금기(§2): label = HUD 막대 이름표, aria = 읽기 도우미(on · onGold는 캔버스 글자라 UI가 쓰지 않는다)
  infusion: Object.freeze({ label: '빛 강화', aria: '빛 강화, {n}초 남음' }),
  // 금빛 예고 원 안에 보스가 들어왔을 때(§3.2): 할 일을 말한다
  preview: Object.freeze({ bossIn: '지금 맡기세요!', bossInAria: '보스가 폭발 범위 안에 있어요' }),
  // 막 보스(§3.1): enrage = bossEnrage 경고 띠(매번), gate = 막대가 보스 칸에서 기다릴 때 한 번
  boss: Object.freeze({ enrage: '보스 분노!', gate: '보스를 처치하면 다음 막으로 넘어가요' }),
});

// "records.title" 같은 길로 작가 글 → 자리 표시 글 순서로 찾는다(빈 글은 없는 것으로 본다)
const uiV22Pick = (root, path) => path.split('.').reduce((node, key) => (node && typeof node === 'object' ? node[key] : undefined), root);
export function uiV22Text(path, vars = null) {
  const own = uiV22Pick(GROWTH_COPY.v22, path);
  const text = typeof own === 'string' && own.trim() ? own : uiV22Pick(UI_V22_FALLBACK, path);
  if (typeof text !== 'string') return '';
  return vars ? uiFill(text, vars) : text;
}

// 글 속 ★(작가가 써도)는 별 아이콘으로 바꿔 그린다(글꼴에 ★가 없다). 나머지는 이스케이프
export const uiStarHtml = text => uiEsc(text).split('★').join(`<i class="ic-star" aria-hidden="true">${icon('star')}</i>`);
