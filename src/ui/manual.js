// 설명서 5쪽(v0.22 설계 2판 §8.3 → v0.23 「친절한 밤」 다시 씀, UI 팀 지시서 §4): 시작 화면과 일시 정지의 "설명서" 단추.
// v0.23: 어둠 껍데기 · 작은 포획자는 없어졌다(코어 v0.23). 차례는 ① 할 일(구해서 등대로) ② 등대 · 빛 머금기 · 금빛 귀환 ③ 막과 보스
// ④ 무기 · 카드 · 아이콘 누르기 ⑤ 성장(마을 · 대장간). 쪽마다 기존 아이콘 셋 + 3~4줄. 글은 코드로 사실을 확인했다(쪽마다 근거 주석).
// 작가 v23 설명서(GROWTH_COPY.v23.manual, 다섯 쪽)가 생기면 그것을 먼저 읽는다. 옛 v22.manual(껍데기 쪽)은 더 읽지 않는다.
// 도감(처음 보는 것 · 몬스터 · 진화 · 아이템)은 설명서 머리의 "도감" 단추로 연다(ui.js). 순수 마크업, 넘기기는 ui.js가 붙인다.
import { icon } from './icons.js';
import { uiEsc, uiIconOr } from './bag.js';
import { uiStarHtml, uiV22Text } from './v22copy.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

export const UI_MANUAL_PAGES = Object.freeze([
  // 줄 · 맡기기(line.tryJoin · lighthouse.startBank) · 충전(LIGHTHOUSE.recharge) · 새벽 = 누리 + 구조 목표(mission.js)
  Object.freeze({ title: '주민 구하기', lines: Object.freeze(['길 잃은 주민 곁을 지나가면 뒤를 따라와요.', '등대 원 안으로 데려가면 주민을 맡겨요.', '맡기면 등대가 터져 주변 적을 쓸어 버려요. 다시 차려면 몇 초 걸려요.', '구조 목표를 채우고 누리를 데려가면 새벽이 와요.']) }),
  // 회복 · 빛 머금기(healMinVillagers · INFUSION.minBank 3, 충전된 맡기기) · 금빛 귀환(GOLD.n 6 · k 12, 금빛 창 · goldScale)
  Object.freeze({ title: '빛 강화와 금빛 귀환', lines: Object.freeze(['등대가 찼을 때 3명 이상 맡기면 하트가 차고 무기가 강해져요.', '강화가 끝나기 전에 또 맡기면 더 오래가요.', '주민 6명 이상, 주변 적 12마리 이상일 때 맡기면 금빛 귀환이에요.', '금빛 귀환이면 금빛 카드를 고르고, 강화도 더 오래가요.']) }),
  // 막 셋(ACTS) · 막 보스가 쓰러져야 다음 막(director.updateActs) · 우리 열기(v0.23) · 누리(boss.defeatBoss) · 성남(ENRAGE)
  Object.freeze({ title: '막과 보스', lines: Object.freeze(['밤은 3막으로 나뉘어요. 막마다 끝에 보스가 나와요.', '보스를 처치해야 다음 막으로 넘어가요. 등에 갇힌 사람도 풀려나요.', '마지막 장수풍뎅이를 처치하면 누리가 풀려나요.', '보스를 오래 두면 화가 나서 빨라져요.']) }),
  // 카드(레벨업) · 진화(상자, 최대 단계 + 짝 장비) · 아이콘 설명(v0.22 §8.2) · 처음 보는 것 카드와 도감(v0.23, v0.24부터 특수몹만 멈춘다)
  Object.freeze({ title: '무기와 카드', lines: Object.freeze(['레벨이 오르면 카드를 하나 골라요. 무기는 공격을, 장비는 능력치를 올려요.', '최대 단계 무기에 짝 장비가 있으면 상자에서 진화해요.', '아이콘을 누르면 설명이 나와요.', '처음 보는 특이한 적은 판을 멈추고 알려 줘요. 도감에서 다시 볼 수 있어요.']) }),
  // 엽전(쓰러져도) · 훈련장 · 대장간 봉인 풀기 · 벼리기(META.forge)
  Object.freeze({ title: '마을과 대장간', lines: Object.freeze(['판이 끝나면 엽전을 받아요. 쓰러져도 받아요.', '훈련장에서 배운 능력은 다음 판에도 남아요.', '대장간에서 봉인을 풀면 그 무기가 카드로 나와요.', '강화한 무기는 빛 강화 효과가 커져요.']) }),
]);

// 쪽마다 그림(있는 아이콘만): 사람 → 등대 → 해(새벽) / 등대 → 빛 → 금빛 별 / 왕밤송이 → 왕거미 → 장수풍뎅이 / 무기 → 장비 → 진화 / 엽전 → 훈련장 → 대장간
export const UI_MANUAL_ICONS = Object.freeze([
  Object.freeze(['people', 'tower', 'sun']),
  Object.freeze(['tower', 'mote', 'star']),
  Object.freeze(['burr', 'queenSpider', 'beetle']),
  Object.freeze(['split', 'boots', 'evo-split']),
  Object.freeze(['coin', 'bld-training', 'bld-forge']),
]);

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
