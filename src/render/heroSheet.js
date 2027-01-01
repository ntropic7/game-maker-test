// 구워 둔 인물 그림(assets/figures/*.webp)을 받아 한 장씩 놓는다. 자리표는 heroSheetMap.js(자동 생성), 만드는 법은 art/figures/README.md
// 그림이 다 오기 전에 화면을 그리면 빈 그림이 캐시에 남으므로, main.js가 heroSheetsReady를 기다린 뒤 게임을 연다.
// 판의 장(play)은 없으면 놀 수 없으니 올 때까지 다시 받고(그동안 index.html의 '불러오는 중'이 보인다), 큰 장(big)은 못 받아도 판의 장을 늘려 쓴다
import { HERO_SHEETS } from './heroSheetMap.js';

const HS_WAIT_MS = 15000; // 큰 장은 이만큼만 기다린다
const hsImages = new Map();
const hsPause = ms => new Promise(done => { setTimeout(done, ms); });

function hsElement(src) {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = fail;
    img.src = src;
  }).then(img => (img.decode ? img.decode().then(() => img, () => img) : img));
}
// 소리처럼 fetch로 받는다: 제 페이지의 blob이라 어느 틀 안에서 열려도 그린 캔버스를 다시 읽을 수 있다(얼굴 그림은 toDataURL을 쓴다).
// 판의 장(play)은 풀어 둔 채로 쥔다. <img>는 브라우저가 풀어 둔 것을 버렸다가 다음에 그릴 때 다시 풀어, 판 중에 멈칫한다
async function hsFetch(set, src) {
  const answer = await fetch(src);
  if (!answer.ok) throw new Error(`${answer.status}`);
  const blob = await answer.blob();
  if (set !== 'big' && typeof createImageBitmap === 'function') return createImageBitmap(blob);
  return hsElement(URL.createObjectURL(blob));
}
async function hsLoad(who, set) {
  const key = `${who}/${set}`;
  const { src } = HERO_SHEETS[who][set];
  for (let i = 0; !hsImages.has(key) && (set === 'play' || i < 3); i++) {
    if (i) await hsPause(Math.min(3000, 400 * i));
    try { hsImages.set(key, await hsFetch(set, src)); } catch { try { hsImages.set(key, await hsElement(src)); } catch { /* 다시 */ } } // file://은 fetch가 막힌다
  }
}
const hsAll = set => Promise.all(Object.keys(HERO_SHEETS).filter(who => HERO_SHEETS[who][set]).map(who => hsLoad(who, set)));
export const heroSheetsReady = typeof Image === 'undefined' ? Promise.resolve() : Promise.all([hsAll('play'), Promise.race([Promise.all([hsAll('big'), hsAll('act')]), hsPause(HS_WAIT_MS)])]); // 몸짓 장(act)은 못 받아도 판의 장으로 논다

export const hsHas = (who, set) => hsImages.has(`${who}/${set}`);
// 그림 단위 하나가 차지하는 화면 점 수(크게 그리는 화면은 큰 장을 쓴다)
export const hsDense = g => { const m = g.getTransform(); return Math.hypot(m.a, m.b); };
// 한 장 놓기(원점 = 발밑 가운데, 따로 구운 물건은 쥐는 자리). 없는 장이면 false
export function hsPut(g, who, set, name) {
  const sheet = HERO_SHEETS[who][set];
  const cell = sheet.f[name];
  const img = hsImages.get(`${who}/${set}`);
  if (!cell || !img) return false;
  const k = (sheet.odd && sheet.odd[name]) || sheet.k;
  g.imageSmoothingQuality = 'high'; // 큰 장을 줄여 그린다
  g.drawImage(img, cell[0], cell[1], cell[2], cell[3], cell[4], cell[5], cell[2] * k, cell[3] * k);
  return true;
}
// 판에서 프레임마다 놓는 장(몸짓의 몸 · 팔 · 무기)은 낱장으로 오려 두고 놓는다. 시트째로 놓으면 작은 팔 하나 때문에 13MB짜리 그림이 프레임마다 물린다:
// 브라우저가 한 프레임에 물어 두는 그림은 32MB쯤이고, 넘으면 그리던 것을 그 자리에서 쏟아 낸다(바다에서 한 프레임이 세 배 느려졌다)
const hsCuts = new Map();
export function hsStamp(g, who, set, name) {
  const key = `${who}/${set}/${name}`;
  let cut = hsCuts.get(key);
  if (!cut) {
    const sheet = HERO_SHEETS[who][set];
    const cell = sheet.f[name];
    const img = hsImages.get(`${who}/${set}`);
    if (!cell || !img) return false;
    const [x, y, w, h, ox, oy] = cell;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, x, y, w, h, 0, 0, w, h);
    const k = (sheet.odd && sheet.odd[name]) || sheet.k;
    cut = { canvas, ox, oy, w: w * k, h: h * k };
    hsCuts.set(key, cut);
  }
  g.imageSmoothingQuality = 'high';
  g.drawImage(cut.canvas, cut.ox, cut.oy, cut.w, cut.h);
  return true;
}
// 그린 캔버스를 데이터 주소로. 파일을 바로 연 화면(file://)은 남의 그림이 든 캔버스를 읽지 못한다: 빈 문자열
export function hsUrl(canvas) {
  try { return canvas.toDataURL('image/png'); } catch { return ''; }
}
// 판의 장에 적어 둔 자리. 조종하는 세 사람 = 물건을 쥔 자리 [x, y, 기울기, 머리 x, 머리 y], 주민 = 등불 불꽃 [x, y]
export const hsPin = (who, name) => HERO_SHEETS[who].play.pin[name] || null;
