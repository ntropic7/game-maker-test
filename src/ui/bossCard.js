// v0.27 보스 이름 카드 · 불씨 띠(설계 docs/design/afterlight-v027-embers.md §2 · §3).
// 오너 테스트 #7 "보스몹들이 왜 그 몹이어야 하지?": 보스마다 왜 커졌는지(불씨를 삼킨 까닭) 한 줄을 등장할 때 말한다. 싸우는 법은 말하지 않는다.
import { icon } from './icons.js';

export const UI_BOSS_CARD = Object.freeze({
  kingBurr: Object.freeze({ n: 1, name: '왕밤송이', why: '밤나무 밑에 떨어진 불씨를 삼켰어요' }),
  queenSpider: Object.freeze({ n: 2, name: '왕거미', why: '거미줄에 걸린 불씨를 삼켰어요' }),
  beetle: Object.freeze({ n: 3, name: '잿불 장수풍뎅이', why: '등대를 부수고 누리를 잡아갔어요' }),
});
export const UI_EMBER_TOTAL = 3;
// 불씨를 되찾았을 때 아랫줄: 다음에 무엇을 하면 되는지
export const UI_EMBER_NEXT = Object.freeze({
  1: '2개 더 찾으면 아침이 와요',
  2: '마지막 불씨는 장수풍뎅이에게 있어요',
  3: '누리와 함께 등대로 돌아가요',
});

export function uiBossCardMarkup(kind) {
  const card = UI_BOSS_CARD[kind];
  if (!card) return '';
  return `<span class="bk-kick"><i aria-hidden="true">${icon('ember')}</i>불씨 ${card.n}/${UI_EMBER_TOTAL}</span><b class="bk-name">${card.name}</b><i class="bk-line" aria-hidden="true"></i><span class="bk-why">${card.why}</span>`;
}

// 되찾은 불씨 띠(ui.showAlert 꼴)
export function uiEmberAlert(n) {
  return { key: `ember:${n}`, text: `등대 불씨 ${n}/${UI_EMBER_TOTAL}`, sub: UI_EMBER_NEXT[n] || '', tone: 'gold', svg: icon('ember'), ms: 2600 };
}
