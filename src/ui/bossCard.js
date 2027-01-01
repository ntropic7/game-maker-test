// v0.27 보스 이름 카드 · 불씨 띠(설계 docs/design/afterlight-v027-embers.md §2 · §3).
// v0.35 오너 테스트 #13 "보스설명이 짜침. 무슨 ~~범인 이거 나만너무 유치한가?": 까닭 한 줄과 "등대 불 1/3"을 뺐다.
// 보스가 포효하는 순간 붓으로 그은 먹 자국 위에 이름만 크게 찍힌다. 어떤 보스인지는 몸집과 소리가 말한다.
// v0.40 오너 테스트 #16 "왜 내가 보스들과 싸우고있는지": 보스를 꾸미는 말이 아니라 할 일 한 줄만 이름 밑에 둔다(쓰러뜨리면 나오는 띠 "등대 불을 되찾았습니다!"와 짝이다).
import { icon } from './icons.js';
import { uiGx } from './bag.js';
import { bossTitle } from '../core/bossSpecial.js';
import { MONSTER_NAMES } from '../save.js';

export const UI_BOSS_KINDS = Object.freeze(['kingBurr', 'queenSpider', 'beetle', 'kingCrab', 'kingOcto', 'imugi']);
export const UI_EMBER_TOTAL = 3;
export const UI_BOSS_WHY = '쓰러뜨려 등대 불을 되찾으세요';

// 먹 자국: 왼쪽에서 굵게 눌러 오른쪽으로 갈라지며 빠지는 붓질. 켤 때 한 번만 만든다(고정 난수라 늘 같은 모양)
const BK_INK = (() => {
  let s = 77;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  // 가장자리: 듬성듬성 놓은 점을 부드럽게 잇는다
  const edge = (from, to, y, bow, k) => {
    const pts = [];
    for (let i = 0; i <= 9; i++) { const q = i / 9; pts.push([from + (to - from) * q, y + Math.sin(q * Math.PI) * bow + (rnd() - 0.5) * k]); }
    return pts.map(([x, y0], i) => { const n = pts[i + 1]; return n ? `Q${x.toFixed(1)} ${y0.toFixed(1)} ${((x + n[0]) / 2).toFixed(1)} ${((y0 + n[1]) / 2).toFixed(1)}` : `L${x.toFixed(1)} ${y0.toFixed(1)}`; }).join('');
  };
  let d = `M10 62Q2 40 16 20${edge(18, 366, 13, -5, 6)}L372 88${edge(366, 24, 87, 6, 7)}Q4 86 10 62Z`;
  // 마른 붓이 갈라진 끝: 가닥가닥 길이가 다르게 빠진다
  for (let i = 0; i < 11; i++) {
    const y = 12 + i * 7;
    const w = 4.2 + rnd() * 3.4;
    const x1 = 384 + rnd() * 34 - Math.abs(i - 5) * 2.4;
    d += `M356 ${(y - 0.6).toFixed(1)}L${(x1 - 9).toFixed(1)} ${(y - 0.2).toFixed(1)}Q${x1.toFixed(1)} ${(y + w * 0.5).toFixed(1)} ${(x1 - 8).toFixed(1)} ${(y + w).toFixed(1)}L356 ${(y + w + 0.8).toFixed(1)}Z`;
  }
  return d;
})();

// step = 밤의 단계(2단계부터 이름 앞에 '푸른' · '별빛' · '검은' · '붉은'이 붙는다)
// again = 5단계 마지막 싸움에 다시 나온 1막 보스: 제 이름 그대로
export function uiBossCardMarkup(kind, again = false, step = 1) {
  if (!UI_BOSS_KINDS.includes(kind)) return '';
  const name = again ? MONSTER_NAMES[kind] : bossTitle(step, MONSTER_NAMES[kind]);
  return `<span class="bk-ink" aria-hidden="true"><svg viewBox="0 0 420 100" preserveAspectRatio="none"><path d="${BK_INK}"/></svg></span><b class="bk-name${name.length > 6 ? ' long' : ''}">${uiGx(name, 'hot')}</b>${again ? '' : `<span class="bk-why"><i aria-hidden="true">${icon('ember')}</i>${UI_BOSS_WHY}</span>`}`;
}

// 되찾은 불씨 띠(ui.showAlert 꼴)
export function uiEmberAlert(n) {
  return { key: `ember:${n}`, text: `등대 불을 되찾았습니다! (${n}/${UI_EMBER_TOTAL})`, sub: '', tone: 'gold', svg: icon('ember'), ms: 2600 };
}
