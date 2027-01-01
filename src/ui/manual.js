// 설명서 8쪽: 시작 화면과 일시 정지의 "설명서" 단추. ① 주민 구하기 ② 한꺼번에 데려가기 ③ 화면 보는 법(v0.40) ④ 보스 ⑤ 무기 진화 ⑥ 등대 지키기 ⑦ 바다 건너기(v0.38 갯마을) ⑧ 마을. 쪽마다 그림 셋 + 두세 줄.
// v0.30(오너 테스트 #9 "설명서애 있는 문구도 그렇고"): 보통 게임 도움말처럼 "~합니다 · ~하세요"로 쓴다. 쪽마다 줄 수와 길이를 억지로 맞추지 않고,
// "A + B"나 쌍점으로 잇지 않는다. 사실은 코드로 확인했다(쪽마다 근거 주석).
// 도감(몬스터 · 진화 · 아이템)은 설명서 머리의 "도감" 단추로 연다(ui.js). 순수 마크업, 넘기기는 ui.js가 붙인다.
import { icon } from './icons.js';
import { uiEsc, uiIconOr } from './bag.js';
import { cdxPicture } from '../render/codexArt.js';
import { kiImg } from '../render/kitIcon.js';
import { uiStarHtml, uiV22Text } from './v22copy.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

export const UI_MANUAL_PAGES = Object.freeze([
  // 줄 · 맡기기(line.tryJoin · lighthouse.startBank) · 새벽 = 누리 + 구출 목표(mission.js)
  Object.freeze({ title: '주민 구하기', lines: Object.freeze(['길 잃은 주민 옆을 지나가면 따라옵니다.', '등대에 데려다주면 등대 불빛이 크게 터집니다. 적을 몰고 가면 한꺼번에 잡을 수 있습니다.', '구출 목표를 채우고 누리까지 데려오면 클리어!']) }),
  // 회복 · 빛 머금기(healMinVillagers · INFUSION.minBank 3) · 금빛 귀환(GOLD.n 6 · k 12, 금빛 창)
  Object.freeze({ title: '한꺼번에 데려가기', lines: Object.freeze(['3명 이상을 한 번에 데려가면 무기가 잠깐 폭주합니다.', '여러 명을 한 번에 데려가면 하트도 찹니다. 단계가 오를수록 사람이 더 필요하고, 몇 명이 모자라는지는 등대 앞에 나옵니다.', '주민 6명 이상을 데리고 적까지 많이 끌고 가면 대폭발! 황금 카드를 받습니다.']) }),
  // v0.40(오너 테스트 #16 "어느게 적이고 적탄환이고 나의 타격점은 어디인지"): 색 약속(render/aimFx.js)과 겨누는 차례(core/aim.js aimFoe)
  Object.freeze({ title: '화면 보는 법', lines: Object.freeze(['하늘색 점이 내가 맞는 자리입니다. 이 점만 닿지 않으면 다치지 않습니다.', '분홍 테를 두른 것은 모두 적입니다. 붉은 원과 붉은 길, 붉은 테를 두른 탄환은 적의 공격입니다.', '공격은 코앞에 붙은 적, 사거리 안의 보스, 가까운 적 차례로 노립니다. 노리는 적에게는 금색 테두리가 생깁니다.']) }),
  // 막 셋(ACTS) · 막 보스가 쓰러져야 다음 막(director.updateActs) · 보스 능력(embers) · 성남(ENRAGE)
  Object.freeze({ title: '보스', lines: Object.freeze(['막마다 보스가 하나씩 있습니다. 잡아야 다음 막으로 넘어갑니다.', '1막과 2막 보스를 잡으면 그 보스의 능력을 하나 골라 가지고, 무기 칸도 하나 열립니다.', '시간을 끌면 보스가 화가 나서 빨라집니다.']) }),
  // 칸 수 · 진화 조건(kit.js KIT_WEAPON_MAX 5 · KIT_ELEMENT_MAX 3) · 각성(KIT_AWAKE.at 3) · 한 판에 진화하는 수(META.evo.base 2, v0.36)
  Object.freeze({ title: '무기 진화', lines: Object.freeze(['무기를 5단계, 속성을 3단계까지 올리고 등대로 가면 진화합니다. 속성에 따라 이름과 능력이 달라집니다.', '진화한 무기를 세 번 더 키우면 각성해서 모습이 한 번 더 바뀝니다.', '진화는 한 판에 두 번까지 할 수 있습니다. 대장간에서 횟수를 늘릴 수 있습니다.']) }),
  // 습격(raid.js: 2단계부터, 종 · 등대벌레 떼 · 다 잡으면 등대 앞 상자)
  Object.freeze({ title: '등대 지키기', lines: Object.freeze(['2단계부터는 등대벌레가 떼로 등대에 몰려옵니다.', '종소리가 들리면 등대로 돌아와서 막으세요.', '다 잡으면 등대 앞에 상자가 나옵니다.']) }),
  // 갯마을의 바다(voyage.js): 등대가 거북 등에 있다 · 불빛은 내 배 쪽(beamShape) · 사람을 거북에 태우면 과수원처럼 터지고 거북이 자란다(VOYAGE_STAGES) · 장비(embers SHIP_PARTS)
  Object.freeze({ title: '바다 건너기', lines: Object.freeze(['갯마을에서는 돌거북이 등대를 업고 바다를 건넙니다. 작은 배를 타고 등대를 지키세요.', '등대 불빛은 내 배가 있는 쪽을 비춥니다. 불빛에 닿은 적은 느려지고 계속 다칩니다.', '물에 빠진 주민을 태우고 거북에게 돌아가면 등대가 터집니다. 많이 구하면 거북이 자라고 장비가 생깁니다.']) }),
  // 엽전(쓰러져도) · 훈련장 · 대장간(무기 사기 · 강화) · 상자로 만난 무기는 반값(META.weaponFound)
  Object.freeze({ title: '마을', lines: Object.freeze(['판이 끝나면 엽전을 받습니다. 져도 받습니다.', '훈련장에서는 능력치를 올리고, 대장간에서는 무기를 사고 강화합니다.', '무기 상자를 등대로 가져오면 그 무기 값이 반값이 됩니다.']) }),
]);

// 쪽마다 그림 셋(render/codexArt.js, 도감과 같은 그림): 주민 → 등대 → 누리와 주민 / 등대 → 폭주 → 대폭발 / 내 점 · 붉은 공격 · 금색 테두리 / 막 보스 셋 / 무기 + 속성 = 진화 / 등대벌레 → 등대 → 상자 / 돌거북 → 등대 불빛 → 바다에 빠진 주민 / 엽전 → 훈련장 → 대장간
export const UI_MANUAL_ICONS = Object.freeze([
  Object.freeze(['lost', 'bank', 'goal']),
  Object.freeze(['bank', 'infuse', 'gold']),
  Object.freeze(['signSelf', 'signRed', 'signAim']),
  Object.freeze(['kingBurr', 'queenSpider', 'beetle']),
  Object.freeze(['kit:flail', 'kit:el-flame', 'kit:flail:flame']), // 그린 아이콘(render/kitIcon.js): 무기 + 속성 = 진화한 무기
  Object.freeze(['gnawer', 'bank', 'chest']),
  Object.freeze(['turtle', 'beam', 'float']),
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
