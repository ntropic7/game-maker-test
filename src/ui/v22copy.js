// v0.22 「빛을 잇는 밤」 화면 글: 작가 묶음 GROWTH_COPY.v22(growthCopy.js 끝, 작가가 만든다)를 먼저 읽고, 아직 없는 키는 아래 자리 표시 글을 쓴다.
// 자리 표시 글은 작가가 다듬기 전까지만 쓴다(키 이름은 설계 2판 §10 · PM 안내와 같다). growthCopy.js는 UI가 고치지 않는다.
// 글꼴(Noto Sans KR 부분 글꼴)에 ★가 없어 화면 글에는 "별"을 쓰고, 별 그림은 아이콘으로 그린다(uiStarHtml).
import { GROWTH_COPY } from '../core/growthCopy.js';
import { uiFill, uiEsc } from './bag.js';
import { icon } from './icons.js';

// 아래는 작가 확정본(.work/ws/m4-writer growthCopy.js 끝 v22 묶음, 2026-12-09)에서 UI가 쓰는 키만 그대로 옮긴 사본이다.
// 병합 뒤에는 작가 파일의 GROWTH_COPY.v22가 먼저 읽히므로 이 사본은 쓰이지 않는다(같은 글이라 화면이 바뀌지 않는다).
export const UI_V22_FALLBACK = Object.freeze({
  // 설명서 5쪽(설계 §8.3): 쪽마다 제목과 2~4줄
  manual: Object.freeze([
    Object.freeze({ title: '구하고 맡기기', lines: Object.freeze(['길 잃은 주민에게 닿으면 줄에 서서 따라와.', '등대 원에 들어가면 줄이 맡겨지고 둘레가 펑 터져.', '많이 데려올수록 크게 터져. 셋 이상이면 하트도 차.', '맡길 때마다 빛이 쌓여 레벨이 올라.']) }),
    Object.freeze({ title: '빛 머금기와 금빛 귀환', lines: Object.freeze(['셋 이상 맡기면 무기가 빛을 머금어. 잠깐 더 세고 빨라져.', '많이 맡길수록 오래 머금어. 머금은 동안 또 맡기면 늘어나.', '주민도 적도 잔뜩 끌고 와 터뜨리면 금빛 귀환!', '금빛이면 더 오래 머금고, 금빛 카드도 골라.']) }),
    Object.freeze({ title: '보스와 어둠 껍데기', lines: Object.freeze(['보스는 가끔 어둠 껍데기를 닫아. 그땐 무기가 잘 안 들어.', '보스를 등대 곁으로 끌고 와서 맡기면 껍데기가 깨져.', '깨질 때마다 등에 갇힌 사람이 풀려나. 데려가서 또 맡겨!', '보스를 쓰러뜨려야 다음 막으로 넘어가.']) }),
    Object.freeze({ title: '무기와 장비 카드', lines: Object.freeze(['레벨이 오르면 카드를 하나 골라.', '무기는 공격을 늘리고, 장비는 힘을 보태.', '끝까지 올린 무기에 짝 장비가 있으면, 상자에서 진화해.', '아이콘을 누르면 설명이 나와.']) }),
    Object.freeze({ title: '마을과 엽전', lines: Object.freeze(['판이 끝나면 엽전을 받아. 쓰러져도 받아.', '훈련장에서 배운 건 다음 판에도 남아.', '대장간에서 봉인을 풀면 그 무기가 카드에 나와.', '벼린 무기는 빛을 더 잘 머금어.']) }),
  ]),
  manualUi: Object.freeze({ button: '설명서', prev: '이전', next: '다음', close: '닫기', page: '{n}/{total}', replay: '첫 판 안내 다시 하기', replayNote: '피오로 첫 판을 처음부터 다시 해. 키운 힘과 엽전은 그대로야.' }),
  // 첫 판 첫 카드 창 부제(§8.1 넷째 단계: 무기와 장비의 차이 + 아이콘을 누르면 설명)
  tutorial: Object.freeze({ card: '무기는 공격을 늘리고, 장비는 힘을 보태. 아이콘을 누르면 설명이 나와.' }),
  // 아이콘을 누르면 나오는 설명 카드(§8.2). close = 판 위 아이콘으로 연 카드의 닫기(판으로 돌아간다)
  icons: Object.freeze({ tapHint: '아이콘을 누르면 설명이 나와.', level: '지금', next: '다음', pair: '진화 짝', star: '강화', close: '계속하기' }),
  // 대장간 강화(§6). role = 대장간 탭 아래 한 줄(v0.21 buildings.forge.role 대신) · perStar = 별 하나의 효과(META.forge 값으로 채운다)
  forge: Object.freeze({
    title: '무기 강화', star: '별 {n}개', enhance: '강화', max: '최대', line: '벼린 무기는 빛을 더 잘 머금어.',
    perStar: '피해 +{damage}% · 빛 머금기 +{infusion}%', confirm: '벼릴까?', done: '깡! 잘 벼려졌네.', maxLine: '더 벼릴 데가 없네!', role: '봉인을 풀고 무기를 벼려.',
  }),
  // 마을 첫 안내(§8.4): 훈련장 랑, 대장간 모루 목소리
  village: Object.freeze({ firstTrain: '둥둥! 엽전으로 하나 배워 보자!', firstForge: '봉인도 풀고, 무기도 벼려 주겠네!' }),
  // 판 기록(§9)
  records: Object.freeze({
    button: '기록', title: '판 기록', empty: '아직 다녀온 밤이 없어.', dawn: '새벽', fallen: '쓰러짐', act: '{n}막', time: '{time}',
    rescued: '구조 {n}명', rank: '랭크', shards: '엽전', back: '뒤로', open: '이 판 다시 보기', recent: '최근 {n}판',
  }),
  // 시험 칸(§5): got = 시험 칸에 들어올 때 띠(봉인 맡김 줄 대신), tag = 시험 칸 꼬리표
  trial: Object.freeze({ got: '{weapon}, 이번 판에 바로 써!', tag: '이번 판만' }),
  // 빛 머금기(§2): label = HUD 막대 이름표, aria = 읽기 도우미(on · onGold는 캔버스 글자라 UI가 쓰지 않는다)
  infusion: Object.freeze({ label: '빛 머금기', aria: '빛 머금기, {n}초 남음' }),
  // 금빛 예고 원 안에 보스가 들어왔을 때(§3.2): 할 일을 말한다
  preview: Object.freeze({ bossIn: '지금 맡겨!', bossInAria: '보스가 폭발 원 안에 있어' }),
  // 막 보스(§3.1): enrage = bossEnrage 경고 띠(매번), gate = 막대가 보스 칸에서 기다릴 때 한 번
  boss: Object.freeze({ enrage: '보스가 성났다!', gate: '보스를 쓰러뜨려야 다음 막이야!' }),
  // 어둠 껍데기(§3.2): 경고 띠(매번)
  shell: Object.freeze({ close: '어둠 껍데기를 닫았다!', crack: '껍데기에 금이 갔다!', break: '껍데기가 깨졌다!', captorWarn: '망태 대장이 나타났다!' }),
  captorName: '망태 대장',
});

// "records.title" 같은 길로 작가 글 → 자리 표시 글 순서로 찾는다(빈 글은 없는 것으로 본다)
const uiV22Pick = (root, path) => path.split('.').reduce((node, key) => (node && typeof node === 'object' ? node[key] : undefined), root);
export function uiV22Text(path, vars = null) {
  const own = uiV22Pick(GROWTH_COPY.v22, path);
  const text = typeof own === 'string' && own.trim() ? own : uiV22Pick(UI_V22_FALLBACK, path);
  if (typeof text !== 'string') return '';
  return vars ? uiFill(text, vars) : text;
}

// 설명서 쪽들: 작가 manual(쪽마다 {title, lines})이 다섯 쪽 다 있으면 그것, 아니면 자리 표시 글. 줄은 2~4줄로 자른다
export function uiV22Manual() {
  const own = GROWTH_COPY.v22 && Array.isArray(GROWTH_COPY.v22.manual) ? GROWTH_COPY.v22.manual : null;
  const pages = own && own.length >= UI_V22_FALLBACK.manual.length ? own : UI_V22_FALLBACK.manual;
  return pages.map((page, i) => {
    const fallback = UI_V22_FALLBACK.manual[i] || { title: '', lines: [] };
    const title = page && typeof page.title === 'string' && page.title.trim() ? page.title : fallback.title;
    const lines = (page && Array.isArray(page.lines) ? page.lines : fallback.lines).filter(line => typeof line === 'string' && line.trim()).slice(0, 4);
    return { title, lines };
  });
}

// 글 속 ★(작가가 써도)는 별 아이콘으로 바꿔 그린다(글꼴에 ★가 없다). 나머지는 이스케이프
export const uiStarHtml = text => uiEsc(text).split('★').join(`<i class="ic-star" aria-hidden="true">${icon('star')}</i>`);
