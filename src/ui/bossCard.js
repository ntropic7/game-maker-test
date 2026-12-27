// v0.27 보스 이름 카드 · 불씨 띠(설계 docs/design/afterlight-v027-embers.md §2 · §3).
// 오너 테스트 #7 "보스몹들이 왜 그 몹이어야 하지?": 보스마다 왜 커졌는지(불씨를 삼킨 까닭) 한 줄을 등장할 때 말한다. 싸우는 법은 말하지 않는다.
import { icon } from './icons.js';
import { uiGx } from './bag.js';
import { bossTitle } from '../core/bossSpecial.js';

export const UI_BOSS_CARD = Object.freeze({
  kingBurr: Object.freeze({ n: 1, name: '왕밤송이', why: '등대 불을 먹고 커진 밤송이' }),
  queenSpider: Object.freeze({ n: 2, name: '왕거미', why: '등대 불을 먹고 커진 거미' }),
  beetle: Object.freeze({ n: 3, name: '장수풍뎅이', why: '등대를 들이받은 범인' }),
  // v0.33 갯마을
  kingCrab: Object.freeze({ n: 1, name: '왕집게', why: '등대 불을 집은 집게만 커진 농게' }),
  kingOcto: Object.freeze({ n: 2, name: '왕문어', why: '등대 불을 삼켜서 머리가 환한 문어' }),
  imugi: Object.freeze({ n: 3, name: '이무기', why: '용이 되려고 등대 불을 훔친 범인' }),
});
const UI_BOSS_LAST = Object.freeze({ kingBurr: '장수풍뎅이', kingCrab: '이무기' });
export const UI_EMBER_TOTAL = 3;

// step = 밤의 단계(2단계부터 이름 앞에 '푸른' · '별빛' · '검은' · '붉은'이 붙는다)
// again = 5단계 마지막 싸움에 다시 나온 1막 보스(왕밤송이 · 왕집게): 등대 불 이야기 대신 마지막 보스 편이라고만 적는다
export function uiBossCardMarkup(kind, again = false, step = 1) {
  const card = UI_BOSS_CARD[kind];
  if (!card) return '';
  const kick = again ? '' : `<span class="bk-kick"><i aria-hidden="true">${icon('ember')}</i>등대 불 ${card.n}/${UI_EMBER_TOTAL}</span>`;
  return `${kick}<b class="bk-name">${uiGx(again ? card.name : bossTitle(step, card.name), 'hot')}</b><i class="bk-line" aria-hidden="true"></i><span class="bk-why">${again ? `${UI_BOSS_LAST[kind] || '보스'}를 도우러 다시 왔습니다` : card.why}</span>`;
}

// 되찾은 불씨 띠(ui.showAlert 꼴)
export function uiEmberAlert(n) {
  return { key: `ember:${n}`, text: `등대 불을 되찾았습니다! (${n}/${UI_EMBER_TOTAL})`, sub: '', tone: 'gold', svg: icon('ember'), ms: 2600 };
}
