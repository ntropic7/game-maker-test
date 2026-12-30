// 맡기기 배너 문구(순수 함수). DOM은 ui.js가 그린다.
// v0.28(오너 테스트 #8): 숫자와 이름만 남긴다. 보통은 "+5명"(뒤에 하트 · 등대 회복 칩), 큰 것은 "대폭발" + "주민 9 · 적 18"
// v0.21: 막 전환 큰 글씨(actChange · actBreak) 글도 여기 둔다(부엉이 둥지 방향은 캔버스 sealFx가 가장자리 배지로 그린다).
import { GROWTH_COPY, actSubOf } from '../core/growthCopy.js';

// ── v0.21 막 전환 큰 글씨: 가운데 "2막" + 아래 "달밤"(작가 글 GROWTH_COPY.acts[n].banner를 " · "에서 나눈다). 2초 ──
export const UI_ACT_BANNER_MS = 2000;
export function uiActBannerModel(event, night = 'orchard') {
  const act = Math.max(1, Math.round(Number(event && event.act) || 1));
  if (event && event.sea) return { act, big: event.sea, sub: '', label: event.sea, ms: UI_ACT_BANNER_MS, sea: true }; // v0.35 항해: 막 번호 대신 새로 들어선 바다의 이름
  const copy = GROWTH_COPY.acts[act] || null;
  const banner = (copy && copy.banner) || `${act}막${event && event.name ? ` · ${event.name}` : ''}`;
  const cut = banner.indexOf(' · ');
  const big = cut >= 0 ? banner.slice(0, cut) : banner;
  const sub = cut >= 0 ? banner.slice(cut + 3) : actSubOf(act, night) || '';
  return { act, big, sub, label: banner, ms: UI_ACT_BANNER_MS };
}

// 보통 맡기기의 크기 단계(1~3 / 4~7 / 8+)별 표시 시간(ms). 금빛·눈부신은 더 오래.
const UI_BANNER_MS = { 1: 1250, 2: 1500, 3: 1800, gold: 2600, dazzling: 3000 };

export function uiBannerModel(event, { waitNote = true } = {}) {
  const count = Math.max(0, event.count || 0);
  const k = Math.max(0, event.k || 0);
  const charged = event.charged !== false;
  const tier = event.tier === 'gold' || event.tier === 'dazzling' ? event.tier : charged ? 'normal' : 'quiet';
  const gold = tier === 'gold' || tier === 'dazzling';
  const size = count >= 8 ? 3 : count >= 4 ? 2 : 1;
  const main = [];
  const sub = [];
  if (gold) {
    main.push({ text: tier === 'dazzling' ? '대폭발 ×2' : '대폭발', cls: 'title' });
    if (count) sub.push({ text: `주민 ${count}명`, cls: 'n' });
    if (k) sub.push({ text: `적 ${k}마리`, cls: 'k' });
  } else if (count) main.push({ text: `+${count}명`, cls: 'n' });
  const tags = [];
  if (charged && event.healed > 0) tags.push({ text: `하트 +${event.healed}`, cls: 'heal' });
  // v0.19 맡기면 등대 불빛이 찬다(작가: "등대 +n", 등대 아이콘). 코어가 repaired(또는 repair) 수를 주면 붙인다.
  const repaired = Math.round(Number(event.repaired ?? event.repair) || 0);
  if (charged && repaired > 0) tags.push({ text: `등대 +${repaired}`, cls: 'repair' });
  // v0.28 "최고 기록"(한 번의 폭발로 잡은 수)은 뺐다: 그 수를 더는 보이지 않아 무엇의 기록인지 알 수 없었다
  if (!charged && waitNote) tags.push({ text: '충전 중', cls: 'wait' });
  const label = [...main, ...sub, ...tags].map(part => part.text).join(', ');
  return { tier, gold, size, main, sub, tags, label, duration: UI_BANNER_MS[gold ? tier : size] };
}
