// 맡기기 배너 문구(순수 함수). DOM은 ui.js가 그린다.
// 규칙(v0.12 설계 6.3): 0인 항목은 뺀다. 보통은 "N명 맡김 · 끌고 온 적 K · +M 빛",
// 금빛은 "9명 · 끌고 온 적 18 · 금빛 귀환!", 이름 있는 주민과 함께면 "도담과 함께 · 금빛 귀환!",
// 손주 넷이면 "손주 넷 · 금빛 귀환!", 눈부신이면 "눈부신 귀환!", 장날이면 끝에 "· 장날".
// v0.21: 막 전환 큰 글씨(actChange · actBreak) 글도 여기 둔다(부엉이 둥지 방향은 캔버스 sealFx가 가장자리 배지로 그린다).
import { josa } from '../save.js';
import { GROWTH_COPY } from '../core/growthCopy.js';

// ── v0.21 막 전환 큰 글씨: 가운데 "2막" + 아래 "달밤"(작가 글 GROWTH_COPY.acts[n].banner를 " · "에서 나눈다). 2초 ──
export const UI_ACT_BANNER_MS = 2000;
export function uiActBannerModel(event) {
  const act = Math.max(1, Math.round(Number(event && event.act) || 1));
  const copy = GROWTH_COPY.acts[act] || null;
  const banner = (copy && copy.banner) || `${act}막${event && event.name ? ` · ${event.name}` : ''}`;
  const cut = banner.indexOf(' · ');
  const big = cut >= 0 ? banner.slice(0, cut) : banner;
  const sub = cut >= 0 ? banner.slice(cut + 3) : (copy && copy.name) || (event && event.name) || '';
  return { act, big, sub, label: banner, ms: UI_ACT_BANNER_MS };
}

// 배너에 쓰는 짧은 이름(한 줄에 들어가게)
const UI_BANNER_NAMES = { bori: '보리 할머니', dodam: '도담', rang: '랑', nuri: '누리', neoul: '너울' };
// 보통 맡기기의 크기 단계(1~3 / 4~7 / 8+)별 표시 시간(ms). 금빛·눈부신은 더 오래.
const UI_BANNER_MS = { 1: 1250, 2: 1500, 3: 1800, gold: 2600, dazzling: 3000 };

export function uiBannerModel(event) {
  const count = Math.max(0, event.count || 0);
  const k = Math.max(0, event.k || 0);
  const light = Math.max(0, event.light || 0);
  const charged = event.charged !== false;
  const tier = event.tier === 'gold' || event.tier === 'dazzling' ? event.tier : charged ? 'normal' : 'quiet';
  const gold = tier === 'gold' || tier === 'dazzling';
  const size = count >= 8 ? 3 : count >= 4 ? 2 : 1;
  const main = [];
  const sub = [];
  if (gold) {
    const named = !event.kidsAll && event.named ? UI_BANNER_NAMES[event.named] || '' : '';
    if (event.kidsAll) main.push({ text: '손주 4명', cls: 'who' });
    else if (named) main.push({ text: `${named}${josa(named, '과', '와')} 함께`, cls: 'who' });
    else {
      if (count) main.push({ text: `${count}명`, cls: 'n' });
      if (k) main.push({ text: `끌고 온 적 ${k}`, cls: 'k' });
    }
    main.push({ text: tier === 'dazzling' ? '금빛 귀환 ×2!' : '금빛 귀환!', cls: 'title' });
    // 첫 줄에 숫자가 빠진 경우(주민·손주)에는 둘째 줄에 두 숫자를 다시 보여 준다(사람·적 두 숫자 문법 유지).
    if (event.kidsAll || named) {
      if (count) sub.push({ text: `${count}명`, cls: 'n' });
      if (k) sub.push({ text: `끌고 온 적 ${k}`, cls: 'k' });
    }
    if (light) sub.push({ text: `경험치 +${light}`, cls: 'l' });
  } else {
    if (count) main.push({ text: `${count}명 맡김`, cls: 'n' });
    if (charged && k) main.push({ text: `끌고 온 적 ${k}`, cls: 'k' });
    if (light) main.push({ text: `경험치 +${light}`, cls: 'l' });
  }
  if (event.event === 'market') main.push({ text: '장날', cls: 'market' });
  const tags = [];
  if (charged && event.healed > 0) tags.push({ text: `하트 +${event.healed}`, cls: 'heal' });
  // v0.19 맡기면 등대 불빛이 찬다(작가: "등대 +n", 등대 아이콘). 코어가 repaired(또는 repair) 수를 주면 붙인다.
  const repaired = Math.round(Number(event.repaired ?? event.repair) || 0);
  if (charged && repaired > 0) tags.push({ text: `등대 +${repaired}`, cls: 'repair' });
  if (charged && event.record) tags.push({ text: '신기록!', cls: 'record' });
  if (!charged) tags.push({ text: '등대 충전 중', cls: 'wait' });
  const label = [...main, ...sub, ...tags].map(part => part.text).join(', ');
  return { tier, gold, size, main, sub, tags, label, duration: UI_BANNER_MS[gold ? tier : size] };
}
