// 설명서 5쪽: 시작 화면과 일시 정지의 "설명서" 단추. ① 구출 ② 폭주와 대폭발 ③ 막과 보스 ④ 무기와 진화 ⑤ 마을. 쪽마다 그림 셋 + 줄 셋.
// v0.28(오너 테스트 #8): 규칙만 "~한다" 한 줄씩. 사실은 코드로 확인했다(쪽마다 근거 주석).
// 도감(몬스터 · 진화 · 아이템)은 설명서 머리의 "도감" 단추로 연다(ui.js). 순수 마크업, 넘기기는 ui.js가 붙인다.
import { icon } from './icons.js';
import { uiEsc, uiIconOr } from './bag.js';
import { cdxPicture } from '../render/codexArt.js';
import { kiImg } from '../render/kitIcon.js';
import { uiStarHtml, uiV22Text } from './v22copy.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

export const UI_MANUAL_PAGES = Object.freeze([
  // 줄 · 맡기기(line.tryJoin · lighthouse.startBank) · 새벽 = 누리 + 구조 목표(mission.js)
  Object.freeze({ title: '구출', lines: Object.freeze(['주민 옆을 지나가면 따라온다', '등대에 데려가면 구출되고, 등대가 터진다', '구조 목표를 채우고 누리를 데려가면 클리어']) }),
  // 회복 · 빛 머금기(healMinVillagers · INFUSION.minBank 3) · 금빛 귀환(GOLD.n 6 · k 12, 금빛 창)
  Object.freeze({ title: '폭주와 대폭발', lines: Object.freeze(['한 번에 주민 3명 이상: 하트 회복 + 무기 폭주', '한 번에 주민 6명 + 적 12마리: 대폭발 + 황금 카드', '황금 카드는 두 단계씩 오른다']) }),
  // 막 셋(ACTS) · 막 보스가 쓰러져야 다음 막(director.updateActs) · 보스 능력(embers) · 성남(ENRAGE)
  Object.freeze({ title: '막과 보스', lines: Object.freeze(['막마다 보스가 나온다. 잡아야 다음 막', '1막, 2막 보스를 잡으면 보스 능력을 하나 고른다', '오래 끌면 보스가 분노한다']) }),
  // 칸 수 · 진화 조건(kit.js KIT_WEAPON_MAX 5 · KIT_ELEMENT_MAX 3) · 진화하면 속성 칸이 빈다(fuse.applyFuse)
  Object.freeze({ title: '무기와 진화', lines: Object.freeze(['무기 5단계 + 속성 3단계가 되면 등대에서 진화', '어떤 무기든 어떤 속성과 합칠 수 있다', '진화하면 속성 칸이 비어 또 진화할 수 있다']) }),
  // 엽전(쓰러져도) · 훈련장 · 대장간 · 단계 보상 무기(kit.js step)
  Object.freeze({ title: '마을', lines: Object.freeze(['실패해도 엽전을 받는다', '훈련장은 능력치, 대장간은 무기 강화', '단계를 클리어하면 새 무기가 카드에 섞인다']) }),
]);

// 쪽마다 그림 셋(render/codexArt.js, 도감과 같은 그림): 주민 → 등대 → 누리와 주민 / 등대 → 폭주 → 대폭발 / 막 보스 셋 / 무기 + 속성 = 진화 / 엽전 → 훈련장 → 대장간
export const UI_MANUAL_ICONS = Object.freeze([
  Object.freeze(['lost', 'bank', 'goal']),
  Object.freeze(['bank', 'infuse', 'gold']),
  Object.freeze(['kingBurr', 'queenSpider', 'beetle']),
  Object.freeze(['kit:flail', 'kit:el-flame', 'kit:flail:flame']), // 그린 아이콘(render/kitIcon.js): 무기 + 속성 = 진화한 무기
  Object.freeze(['coin', 'training', 'forge']),
]);

function uiManualArt(name) {
  if (name.startsWith('kit:')) return kiImg(...name.split(':').slice(1));
  const picture = cdxPicture(name);
  return picture ? `<img class="cdx-art" src="${picture}" alt="" draggable="false">` : uiIconOr(name, 'star');
}
// 쪽들: 작가 v23 설명서가 다섯 쪽 다 있으면 그것, 아니면 위 글. 줄은 4줄까지
export function uiManualPages() {
  const own = GROWTH_COPY.v23 && Array.isArray(GROWTH_COPY.v23.manual) ? GROWTH_COPY.v23.manual : null;
  const pages = own && own.length >= UI_MANUAL_PAGES.length ? own : UI_MANUAL_PAGES;
  return pages.map((page, i) => {
    const fallback = UI_MANUAL_PAGES[i] || { title: '', lines: [] };
    const title = page && typeof page.title === 'string' && page.title.trim() ? page.title : fallback.title;
    const lines = (page && Array.isArray(page.lines) ? page.lines : fallback.lines).filter(line => typeof line === 'string' && line.trim()).slice(0, 4);
    return { title, lines };
  });
}

// 한 쪽(쪽 번호 0부터). 아래에 이전 · 쪽 점 · 다음.
// opts.replay: 시작 화면에서 연 설명서(튜토리얼을 마친 프로필)에만 "첫 판 안내 다시 하기"(오너가 새 첫 판 안내를 다시 볼 길, v0.22 PM)
export function uiManualView(page = 0, opts = {}) {
  const pages = uiManualPages();
  const n = pages.length;
  const at = Math.max(0, Math.min(n - 1, Math.round(Number(page) || 0)));
  const p = pages[at];
  const icons = (UI_MANUAL_ICONS[at] || []).map(name => `<i class="mn-icon" aria-hidden="true">${uiManualArt(name)}</i>`).join('');
  const dots = pages.map((_, i) => `<i class="mn-dot${i === at ? ' on' : ''}"></i>`).join('');
  return `<div class="manual" id="manual" data-page="${at}">
      <section class="mn-page" id="manual-page" aria-live="polite" aria-label="${uiEsc(`${uiV22Text('manualUi.page', { n: at + 1, total: n })}, ${p.title}`)}">
        <p class="mn-icons">${icons}</p>
        <h3 class="mn-title" id="manual-title"><span class="mn-no">${at + 1}</span>${uiEsc(p.title)}</h3>
        <ul class="mn-lines">${p.lines.map(line => `<li>${uiStarHtml(line)}</li>`).join('')}</ul>
      </section>
      <nav class="mn-nav" aria-label="${uiEsc(uiV22Text('manualUi.button'))}">
        <button class="ghost mn-prev" id="manual-prev" type="button"${at === 0 ? ' disabled' : ''}><i class="mn-back" aria-hidden="true">${icon('arrow')}</i>${uiEsc(uiV22Text('manualUi.prev'))}</button>
        <span class="mn-dots" aria-hidden="true">${dots}</span>
        <span class="mn-count" id="manual-count">${uiEsc(uiV22Text('manualUi.page', { n: at + 1, total: n }))}</span>
        <button class="ghost mn-next" id="manual-next" type="button"${at === n - 1 ? ' disabled' : ''}>${uiEsc(uiV22Text('manualUi.next'))}<i aria-hidden="true">${icon('arrow')}</i></button>
      </nav>${opts && opts.replay ? `
      <div class="mn-replay">
        <button class="ghost mn-replay-btn" id="manual-replay" type="button">${uiEsc(uiV22Text('manualUi.replay'))}</button>
        <p class="mn-replay-note">${uiEsc(uiV22Text('manualUi.replayNote'))}</p>
      </div>` : ''}
    </div>`;
}
