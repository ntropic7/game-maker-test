// v0.22 설명서 5쪽(설계 2판 §8.3): 시작 화면과 일시 정지의 "설명서" 단추. 쪽마다 기존 아이콘 + 2~4줄(새 그림은 그리지 않는다).
// ① 구하고 맡기기 ② 빛 머금기와 금빛 귀환 ③ 보스와 껍데기 · 붙잡힌 사람 ④ 카드: 무기 · 장비 · 진화 ⑤ 마을: 엽전 · 훈련장 · 대장간.
// 글은 작가 GROWTH_COPY.v22.manual(없으면 v22copy.js 자리 표시 글). 순수 마크업, 넘기기는 ui.js가 붙인다.
import { icon } from './icons.js';
import { uiEsc, uiIconOr } from './bag.js';
import { uiV22Manual, uiStarHtml, uiV22Text } from './v22copy.js';

// 쪽마다 그림(있는 아이콘만): 사람 → 등대 → 하트 / 등불 → 빛탄 → 금빛 별 / 보스 → 자물쇠(껍데기) → 사람 / 무기 → 장비 → 진화 / 엽전 → 훈련장 → 대장간
export const UI_MANUAL_ICONS = Object.freeze([
  Object.freeze(['people', 'tower', 'heart']),
  Object.freeze(['lamp', 'split', 'star']),
  Object.freeze(['burr', 'lock', 'people']),
  Object.freeze(['split', 'boots', 'evo-split']),
  Object.freeze(['coin', 'bld-training', 'bld-forge']),
]);

export function uiManualPages() {
  return uiV22Manual();
}

// 한 쪽(쪽 번호 0부터). 아래에 이전 · 쪽 점 · 다음.
// opts.replay: 시작 화면에서 연 설명서(튜토리얼을 마친 프로필)에만 "첫 판 안내 다시 하기"(오너가 새 첫 판 안내를 다시 볼 길, v0.22 PM)
export function uiManualView(page = 0, opts = {}) {
  const pages = uiManualPages();
  const n = pages.length;
  const at = Math.max(0, Math.min(n - 1, Math.round(Number(page) || 0)));
  const p = pages[at];
  const icons = (UI_MANUAL_ICONS[at] || []).map(name => `<i class="mn-icon" aria-hidden="true">${uiIconOr(name, 'star')}</i>`).join('');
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
