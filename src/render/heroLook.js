// 조종하는 세 사람의 외형 열쇠와 장 수. 그리기는 heroFigure.js
import { clamp } from '../core/math.js';

export const CH_FRAMES = 8;
export const HERO_WALK = 12; // 세 사람의 걸음은 열두 장(한 걸음을 0~8로 세는 부르는 쪽 좌표는 그대로)
// 걸음 번호를 0 이상으로 감는다. 카드 그림의 뒤따르는 사람처럼 시각이 0보다 앞설 때가 있다
export const chTurn = (n, m) => ((n % m) + m) % m;
export const CH_STAFF = [1, 1.1, 1.2, 1.3, 1.42]; // 빛탄 단계마다 지팡이 크기

// 열쇠(signatureFx.lookKey): 'S{빛탄 단계}{e=진화}M{별똥별 단계}{e}C(은하수)H(달무리)' · 도담 'A'(불꽃 요새 갑옷) · 'E{번호}'(마지막으로 진화시킨 속성) · 'W{번호}'(가진 장비)
// 진화한 속성은 쓰는 물건에 밴다: 피오는 등불, 다올은 바늘과 빛실, 도담은 망치와 화덕. 번호 = HERO_ELEMENTS의 차례 + 1
// v0.31 장비를 고르면 겉모습도 바뀐다(오너 테스트 #10 "장비에 따라서 뭔가 외형도 같이 바뀔 포인트"): 자리마다 1 · 2 · 4 · 8 … 을 더한 수
export const HERO_GEAR = Object.freeze(['boots', 'flint', 'bigEmber', 'oil', 'bottle', 'bell', 'coat']);
export const HERO_ELEMENTS = Object.freeze(['thunder', 'flame', 'frost', 'venom', 'gust', 'blast']);
const chGlowOf = (core, mid, glow) => Object.freeze({ core, mid, glow });
const CH_GLOWS = Object.freeze([
  null,
  chGlowOf('#fffff0', '#ffec5c', '#ffe95c'),
  chGlowOf('#fff2c0', '#ff9a34', '#ff7a2c'),
  chGlowOf('#ffffff', '#9fe8ff', '#8fe3ff'),
  chGlowOf('#fbffdc', '#a6e84f', '#a6e84f'),
  chGlowOf('#ffffff', '#b4fbe4', '#a8ffe6'),
  chGlowOf('#fff4fc', '#ff9de0', '#ff9de0'),
]);
const chNoGear = Object.freeze({});
export function chLook(look) {
  const out = { staff: 1, staffEvo: false, star: 0, starEvo: false, cape: false, halo: false, armor: false, el: null, elAt: 0, gear: chNoGear };
  if (!look) return out;
  const sm = /S(\d)(e?)/.exec(look);
  if (sm) { out.staff = clamp(Number(sm[1]) || 1, 1, 5); out.staffEvo = sm[2] === 'e'; }
  const mm = /M(\d)(e?)/.exec(look);
  if (mm) { out.star = Number(mm[1]) || 0; out.starEvo = mm[2] === 'e'; }
  out.cape = look.includes('C');
  out.halo = look.includes('H');
  out.armor = look.includes('A');
  const em = /E(\d)/.exec(look);
  if (em) out.el = CH_GLOWS[Number(em[1])] || null;
  if (out.el) out.elAt = Number(em[1]);
  const wm = /W(\d+)/.exec(look);
  if (wm) out.gear = Object.fromEntries(HERO_GEAR.map((id, i) => [id, ((Number(wm[1]) >> i) & 1) === 1]));
  return out;
}
