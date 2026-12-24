// 화면 글 읽기: GROWTH_COPY.v22(core/growthCopy.js)의 "records.title" 같은 길로 찾는다.
// v0.28: 옛 자리 표시 글 표(해요체 사본)를 지웠다. 표에 없거나 빈 글이면 빈 문자열이고, 그 자리는 그리지 않는다.
// 글꼴(Noto Sans KR 부분 글꼴)에 ★가 없어 화면 글에는 "별"을 쓰고, 별 그림은 아이콘으로 그린다(uiStarHtml).
import { GROWTH_COPY } from '../core/growthCopy.js';
import { uiFill, uiEsc } from './bag.js';
import { icon } from './icons.js';

const uiV22Pick = (root, path) => path.split('.').reduce((node, key) => (node && typeof node === 'object' ? node[key] : undefined), root);
export function uiV22Text(path, vars = null) {
  const text = uiV22Pick(GROWTH_COPY.v22, path);
  if (typeof text !== 'string') return '';
  return vars ? uiFill(text, vars) : text;
}

// 글 속 ★(작가가 써도)는 별 아이콘으로 바꿔 그린다(글꼴에 ★가 없다). 나머지는 이스케이프
export const uiStarHtml = text => uiEsc(text).split('★').join(`<i class="ic-star" aria-hidden="true">${icon('star')}</i>`);
