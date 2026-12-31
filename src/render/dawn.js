// 새벽 연출(감정의 보상): 화면 위에 해돋이가 펼쳐지고 어둠이 걷히며,
// 이번 밤에 구한 주민과 누리가 등대 문에서 한 명씩 나와 등대 앞에 모여 손을 흔든다.
// 판이 끝나 결과 화면이 떠도 뒤에서 계속 이어진다(렌더러 시계 기준).
// v0.13: 모이는 자리는 이 밤의 등대(state.lighthouse).
import { TAU, clamp, easeInOutSine, easeOutBack, easeOutCubic, lerp } from '../core/math.js';
import { PEN_INK } from './pen.js';
import { prDrawBush, prDrawStiltHouse, prDrawTower, prDrawTree } from './propArt.js';
import { saSeaPine } from './shoreArt.js';
import { vsDawnBank, vsDawnCloud, vsDawnLevel, vsDawnRidge, vsDawnSea, vsDawnSky } from './vistaArt.js';
import { GAIT_STRIDE, gaitTurn } from './gait.js';
import { createVoyageDawn } from './voyageDawn.js';

const DAWN_RISE = 3.0; // 어둠이 다 걷히는 데 걸리는 초
// 만세 뛰기 한 번(0~1): 0.95초마다 뛰고 잠깐 선다
const dwHop = (clock, lag) => clamp((((clock + lag) / 0.95) % 1) / 0.74, 0, 1);
const MAX_GATHER = 16;
// v0.31 깬 순간의 주인공(오너 테스트 #10 "캐릭터움직임은 클리어했을때 못보긴햇다"): 전에는 카메라가 등대를 비춰 주인공이 화면 아래에 작게 있었다.
// 이제 주인공과 누리가 맨 앞에 나란히 서고, 카메라가 둘에게 다가갔다가(near 배) 마지막에 물러나 모두를 담는다(far 배)
const DW_SPOT = Object.freeze({ hero: Object.freeze([-21, 128]), nuri: Object.freeze([25, 120]) }); // 등대에서 떨어진 자리
const DW_SHOT = Object.freeze({ near: 2.5, far: 1.12, in: Object.freeze([0.35, 1.8]), out: Object.freeze([4.8, 6]), heroAt: 0.76 }); // near = 가장 많이 당기는 배율, heroAt = 주인공이 서는 화면 높이(위 1/3은 해돋이가 덮는다)
const DW_TOWER = 140; // 등대 밑동에서 등실 지붕 처마까지(판 단위): "클리어" 글자 바로 아래에 불 켜진 등실이 보이게
const DW_CROWD = 128; // 주인공 발에서 뒷줄 머리 꼭대기까지(판 단위). 해돋이 띠가 머리를 자르지 않게 이만큼 비워 둔다
const DW_CONFETTI = Object.freeze(['#ffd257', '#ff9ab4', '#7fe3cf', '#fff6dc', '#b9a0f0']);
const DW_SLIDE = 0.9; // 해돋이 띠가 내려오는 초
const DW_WORD = 1.35; // "클리어"가 찍히는 때(초)

// v0.29 해돋이(설계 docs/art/afterlight-v029-art-direction.md §5): 화면 위 1/3에 시작 화면 · 결과 화면과 같은 화풍의 아침 풍경을 펼친다.
// 전에는 오른쪽 위에 보랏빛 그림자 마을이 타원 안에 떠 있었고(옛 화풍, 오른쪽 끝도 잘려 보였다) 해는 빛 번짐뿐이었다.
// 겹: 하늘 → 볕 · 해 → 구름 → 능선 · 강 · 다음 장소(부두 등대 | 언덕 위 집) → 물비늘 · 나룻배 → 앞 둑과 나무(세상 땅과 만나는 선을 가린다) → 새 → 글자
const dwBand = h => clamp(Math.round(h * 0.345), 180, 300);
const dwWordAt = h => dwBand(h) * 0.225; // "클리어" 글자 가운데의 높이

function dwLayer(w, h, px, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * px));
  canvas.height = Math.max(1, Math.ceil(h * px));
  const g = canvas.getContext('2d');
  g.scale(px, px);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  draw(g);
  return canvas;
}
function dwAt(g, x, y, s, draw) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  draw(g);
  g.restore();
}
// 다음 마을(갯마을): 물가 부두의 등대. 아직 불이 꺼져 있다
function dwNext(g, w, art) {
  const { s, level } = art;
  const x = w * 0.84;
  const y = level + 1.5;
  g.fillStyle = '#7e5478';
  g.beginPath(); g.ellipse(x, y, 46 * s, 11 * s, 0, Math.PI, TAU); g.fill();
  g.fillStyle = '#b06f80';
  g.beginPath(); g.ellipse(x - 3 * s, y, 39.6 * s, 7.9 * s, 0, Math.PI, TAU); g.fill();
  for (const [grow, color] of [[1.5, PEN_INK], [0, '#b97a5c']]) {
    g.fillStyle = color;
    g.fillRect(x - 58 * s - grow, level - 2.6 * s - grow, 30 * s + grow * 2, 3.2 * s + grow * 2);
    for (const dx of [-55, -45, -35]) g.fillRect(x + dx * s - grow, level, 2.4 * s + grow * 2, 7 * s + grow);
  }
  // 불 꺼진 등대: 이야기의 마지막 장(storyArt.js away)과 같은 잿빛. 따로 그린 뒤 어둡게 물들인다
  const size = 74 * s;
  const cold = dwLayer(size, size, 2, c => {
    dwAt(c, size / 2, size - 6 * s, 0.4 * s, prDrawTower);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(58,48,84,0.6)';
    c.fillRect(0, 0, size, size);
  });
  g.drawImage(cold, x - size / 2, level - 7 * s - size + 6 * s, size, size);
}
// 건너편 마을(v0.38): 거북이 등대를 내려놓을 섬. 집집이 불을 밝혔고, 등대가 설 돌단은 아직 비어 있다
function dwHome(g, w, art) {
  const { s, level } = art;
  const x = w * 0.19;
  g.fillStyle = '#7e5478';
  g.beginPath(); g.ellipse(x, level + 2, 84 * s, 13 * s, 0, Math.PI, TAU); g.fill();
  g.fillStyle = '#b06f80';
  g.beginPath(); g.ellipse(x - 5 * s, level + 2, 73 * s, 9.2 * s, 0, Math.PI, TAU); g.fill();
  dwAt(g, x + 26 * s, level - 6 * s, 0.26 * s, c => saSeaPine(c, 1));
  dwAt(g, x - 58 * s, level - 1 * s, 0.22 * s, c => saSeaPine(c, 0));
  dwAt(g, x - 36 * s, level + 1 * s, 0.26 * s, c => prDrawStiltHouse(c, 1, 1));
  dwAt(g, x - 6 * s, level + 2 * s, 0.3 * s, c => prDrawStiltHouse(c, 1, 1));
  // 등대를 내려놓을 자리: 비어 있는 돌단
  for (const [y, half] of [[0, 15], [-3.4, 11.5]]) for (const [grow, color] of [[1.2, PEN_INK], [0, y ? '#e9c9a8' : '#c79a8c']]) {
    g.fillStyle = color;
    g.beginPath(); g.roundRect(x + (56 - half) * s - grow, level + (y - 5) * s - grow, half * 2 * s + grow * 2, 3.8 * s + grow * 2, 1.4 * s); g.fill();
  }
}
function dwWord(px) {
  return dwLayer(190, 76, px, g => {
    g.font = '800 54px Afterlight, "Noto Sans KR", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.strokeStyle = PEN_INK;
    g.lineWidth = 12;
    g.strokeText('클리어', 95, 43);
    g.strokeText('클리어', 95, 39);
    const fill = g.createLinearGradient(0, 14, 0, 62);
    fill.addColorStop(0, '#fffbe2');
    fill.addColorStop(0.46, '#ffe071');
    fill.addColorStop(0.5, '#ffc83a');
    fill.addColorStop(1, '#ff9a2c');
    g.fillStyle = fill;
    g.fillText('클리어', 95, 39);
  });
}

// roadAt(y) = 북쪽 길이 화면 높이 y와 만나는 자리 { x, half } | null
export function createDawnScene(roadAt) {
  let startAt = -1;
  let teaserAt = -1;
  let further = true; // 다음 마을이 있는 밤인가(강 건너 부두와 등대를 그린다)
  let shore = false; // v0.35 갯마을의 아침은 바다 위에서 맞는다: 둑도 나무도 없이 물이 화면 아래까지 이어진다(voyageDawn.js)
  const sea = createVoyageDawn();
  let art = null; // 구운 해돋이(크기가 바뀌면 다시 굽는다)
  const lead = {}; // 새벽에 그리는 주인공
  const lh = { x: 0, y: 0 };
  const dwShot = { x: 0, y: 0, zoom: 1 };
  const figures = [];

  function start(clock, state) {
    if (startAt >= 0) return;
    startAt = clock;
    figures.length = 0;
    dwPlace(state.night);
    if (shore) sea.start(clock, state);
    lh.x = state.lighthouse.x;
    lh.y = state.lighthouse.y;
    if (shore) return; // 사람들은 함지박을 타고 있다
    const stats = state.stats || {};
    // 이름 있는 주민: 누리가 맨 앞, 나머지는 이번 밤에 맡긴 순서
    const named = ['nuri', ...new Set((stats.namedBanked || []).filter(id => id !== 'nuri'))];
    const generic = clamp((stats.banked || 0) - named.length, 3, MAX_GATHER - named.length);
    const list = [...named.map(id => ({ named: id, variant: 0 })), ...Array.from({ length: generic }, (_, i) => ({ named: null, variant: (i * 3 + 1) % 5 }))];
    // 등대 앞 반원 두 줄. 가운데 앞자리가 누리.
    const order = list.map((_, i) => i);
    list.forEach((fig, i) => {
      const row = i < 7 ? 0 : 1;
      const inRow = row === 0 ? Math.min(7, list.length) : list.length - 7;
      const j = row === 0 ? i : i - 7;
      // 가운데부터 좌우로 번갈아 채운다. 앞줄은 가운데를 비운다: 바로 앞에 선 주인공이 치켜든 무기가 사람에 묻히지 않게
      const slot = row === 0 ? (j === 0 ? 0 : (j % 2 ? 1 : -1) * Math.ceil(j / 2)) : (j % 2 ? 1 : -1) * Math.ceil((j + 1) / 2);
      const a = Math.PI / 2 + (row === 0 ? slot * 0.26 : slot * 0.18 + Math.sign(slot) * 0.14);
      const r = row === 0 ? 74 : 104;
      fig.tx = lh.x + Math.cos(a) * r * 1.25;
      fig.ty = lh.y + 8 + Math.sin(a) * r * 0.75;
      if (fig.named === 'nuri') {
        fig.tx = lh.x + DW_SPOT.nuri[0];
        fig.ty = lh.y + DW_SPOT.nuri[1];
      }
      fig.appear = 0.3 + order[i] * 0.1;
      fig.id = i;
      fig.inRow = inRow;
    });
    figures.push(...list);
  }

  function dwPlace(night) {
    if (!night) return;
    further = Boolean(night.teaser);
    shore = night.id === 'shore';
  }
  const dwKey = (w, h) => `${w}x${h}:${further}:${shore}`;

  // 구울 조각들: 굽는 순서대로 함수 목록(보스가 쓰러질 때부터 조금씩 구워 새벽이 시작될 때 멈칫하지 않는다)
  function dwPlan(w, h, ratio) {
    const next = further;
    const px = Math.min(2, Math.max(1.5, ratio));
    const band = dwBand(h);
    const s = clamp(Math.min(w / 411, band / 286), 0.7, 1.3);
    const bank = Math.round(band * 0.75); // 이쪽 둑
    const level = Math.round(shore ? vsDawnLevel(bank) : band * 0.6); // 강 건너 기슭(바다에서는 수평선)
    const made = { key: dwKey(w, h), w, band, s, level, bank, todo: [] };
    const pad = shore ? Math.round(band * 0.36) : 26; // 둑의 나무 밑동이 띠 아래로 나오는 만큼(바다에서는 노을빛 물이 판의 물빛으로 넘어가는 폭)
    made.deep = band + pad;
    made.todo.push(
      () => { made.sky = dwLayer(w, band, px, g => vsDawnSky(g, w, band, level)); },
      () => { made.cloud = dwLayer(76, 34, px * 1.3, g => vsDawnCloud(g, 33, 24, 1.1)); },
      () => {
        made.mid = dwLayer(w, band, px, g => {
          if (shore) { vsDawnSea(g, w, made.deep, bank, s, false); dwHome(g, w, made); return; }
          g.save();
          g.beginPath(); g.rect(0, 0, w, level); g.clip();
          vsDawnRidge(g, w, level, level * 0.42);
          g.restore();
          // 강: 납작한 색 띠 셋과 또렷한 물결
          for (const [y, color] of [[0, '#f2a27e'], [0.3, '#d9878a'], [0.68, '#b06f8e']]) { g.fillStyle = color; g.fillRect(0, level + (bank - level) * y, w, (bank - level) * (1 - y) + 8 * s); }
          g.fillStyle = '#ffcf9a';
          for (let i = 0; i < 16; i++) {
            const y = level + 4 + ((i * 7) % 11) / 11 * (bank - level - 4);
            const long = (10 + ((i * 13) % 17)) * s;
            g.beginPath(); g.roundRect(((i * 0.618) % 1) * w, y, long, 1.7, 0.85); g.fill();
          }
        });
      },
      () => { if (next && !shore) dwNext(made.mid.getContext('2d'), w, made); },
      () => {
        made.front = dwLayer(w, made.deep, px, g => {
          if (shore) {
            // 노을을 비춘 물이 옅어지며 판의 바다가 된다
            const from = bank - 5 * s; // 먼바다 그림의 물거품 선까지 덮는다
            const glow = g.createLinearGradient(0, from, 0, made.deep);
            for (const [at, color] of [[0, 'rgb(222,140,134)'], [0.2, 'rgb(230,164,142)'], [0.42, 'rgb(214,186,162)'], [0.7, 'rgba(176,200,184,0.62)'], [1, 'rgba(140,196,200,0)']]) glow.addColorStop(at, color);
            g.fillStyle = glow;
            g.fillRect(0, from, w, made.deep - from);
            for (let i = 0; i < 30; i++) {
              const q = ((i * 7) % 30) / 30;
              const y = bank + 3 + q * (made.deep - bank - 14);
              g.globalAlpha = 0.8 * (1 - q * 0.9);
              g.fillStyle = i % 3 ? '#ffd9a4' : '#b0708c';
              g.beginPath(); g.roundRect(((i * 0.618) % 1) * w - 20, y, (16 + ((i * 13) % 30) + q * 30) * s, 1.8 + q * 1.6, 1.4); g.fill();
            }
            g.globalAlpha = 1;
            return;
          }
          vsDawnBank(g, w, made.deep, bank, s);
          // 마을의 북쪽 길이 둑을 넘어 강가까지 이어진다
          const road = roadAt(made.deep);
          if (road) {
            const endX = lerp(road.x, w * 0.5, 0.35);
            for (const [k, color] of [[1.18, '#5d7a50'], [1, '#c2a088'], [0.55, '#dcbfa0']]) {
              g.fillStyle = color;
              g.beginPath();
              g.moveTo(road.x - road.half * k, made.deep + 2);
              g.bezierCurveTo(road.x - road.half * 0.9 * k, band - 12, endX - 14 * k * s, bank + 26 * s, endX - 5 * k * s, bank + 2);
              g.lineTo(endX + 5 * k * s, bank + 2);
              g.bezierCurveTo(endX + 10 * k * s, bank + 26 * s, road.x + road.half * 0.9 * k, band - 12, road.x + road.half * k, made.deep + 2);
              g.closePath();
              g.fill();
            }
          }
          // 둑이 세상 땅으로 옅게 녹아든다(그 선은 나무가 가린다)
          g.globalCompositeOperation = 'destination-in';
          const fade = g.createLinearGradient(0, bank, 0, made.deep);
          fade.addColorStop(0, '#000');
          fade.addColorStop(0.42, '#000');
          fade.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = fade;
          g.fillRect(0, 0, w, made.deep);
        });
      },
    );
    // 앞줄 나무: 가운데(등대 지붕 자리)는 비우고 양옆으로 갈수록 크다. 뒤에서 앞으로 그린다
    const trees = [];
    const n = Math.max(10, Math.round(w / 32));
    if (!shore) for (let i = 0; i <= n; i++) {
      const u = i / n;
      const side = Math.abs(u - 0.5) * 2;
      if (side < 0.16) continue;
      const bush = side < 0.4 || i % 3 === 1;
      trees.push({ x: u * w + Math.sin(i * 2.4) * 7 * s, y: band - 10 * s + ((i * 5) % 7) * 2.4 * s + side * 12 * s, k: (bush ? 0.62 + side * 0.3 : 0.44 + side * 0.4 + (i % 2) * 0.07) * s, bush, v: i % 3 });
    }
    trees.sort((p, q) => p.y - q.y);
    for (let i = 0; i < trees.length; i += 3) {
      made.todo.push(() => {
        // 판 안 나무(밤 빛깔)를 따로 그려 아침 볕으로 물들인 뒤 둑에 얹는다: 위쪽은 노랗게, 아래쪽은 옅게
        const some = trees.slice(i, i + 3);
        const grove = dwLayer(w, made.deep, px, c => {
          for (const tree of some) dwAt(c, tree.x, tree.y, tree.k, b => (tree.bush ? prDrawBush : prDrawTree)(b, tree.v));
          c.globalCompositeOperation = 'source-atop';
          const warm = c.createLinearGradient(0, band - 62 * s, 0, made.deep);
          warm.addColorStop(0, 'rgba(255,214,110,0.46)');
          warm.addColorStop(0.6, 'rgba(236,206,110,0.24)');
          warm.addColorStop(1, 'rgba(220,180,110,0.12)');
          c.fillStyle = warm;
          c.fillRect(0, 0, w, made.deep);
        });
        const g = made.front.getContext('2d');
        g.globalCompositeOperation = 'source-over';
        g.drawImage(grove, 0, 0, w, made.deep);
      });
    }
    made.todo.push(() => { made.word = dwWord(px); });
    return made;
  }
  function dwFinish(made) {
    while (made.todo.length) made.todo.shift()();
    return made;
  }

  // 나룻배: 사공과 등불. 물결에 흔들리며 왼쪽으로 간다
  function dwBoat(ctx, x, y, s, clock, alpha) {
    ctx.save();
    ctx.translate(x, y + Math.sin(clock * 1.7) * 1.2 * s);
    ctx.rotate(Math.sin(clock * 1.3) * 0.05);
    ctx.scale(s, s);
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const hull = () => { ctx.beginPath(); ctx.moveTo(-18, -4); ctx.quadraticCurveTo(-13, 5, 0, 5); ctx.quadraticCurveTo(14, 5, 19, -5); ctx.closePath(); };
    const hat = () => { ctx.beginPath(); ctx.moveTo(-9, -13); ctx.lineTo(-1, -19); ctx.lineTo(7, -13); ctx.closePath(); };
    ctx.strokeStyle = PEN_INK;
    ctx.fillStyle = PEN_INK;
    ctx.lineWidth = 4;
    hull(); ctx.stroke();
    hat(); ctx.stroke();
    ctx.fillRect(-5.4, -14, 9, 11);
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(-11, 11); ctx.moveTo(13, -4); ctx.lineTo(13, -18); ctx.stroke();
    ctx.fillStyle = '#a8644a'; hull(); ctx.fill();
    ctx.fillStyle = '#d99a62'; ctx.fillRect(-16, -5, 33, 2.6);
    ctx.fillStyle = '#4a6a9c'; ctx.fillRect(-4, -13, 6.4, 9);
    ctx.fillStyle = '#e8c878'; hat(); ctx.fill();
    ctx.fillStyle = PEN_INK; ctx.beginPath(); ctx.arc(13, -20, 4.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe58a'; ctx.beginPath(); ctx.arc(13, -20, 2.7, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function dwScene(ctx, w, h, pixelRatio, clock, t) {
    if (!art || art.key !== dwKey(w, h)) art = dwPlan(w, h, pixelRatio);
    if (art.todo.length) dwFinish(art);
    const { band, deep, s, level, bank } = art;
    const slide = easeOutCubic(clamp(t / DW_SLIDE, 0, 1));
    const top = -(1 - slide) * (deep + 6);
    const rise = easeOutCubic(clamp((t - 0.35) / 2, 0, 1));
    const sunX = w / 2;
    const sunR = 34 * s;
    const sunY = level + sunR * 1.1 - rise * sunR * 2.05;
    ctx.save();
    ctx.translate(0, top);
    ctx.drawImage(art.sky, 0, 0, w, band);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, level + 1); ctx.clip();
    // 볕: 경계가 또렷한 갈래가 천천히 돈다. 바다 위로 뜨는 해에는 갈래를 두지 않고 둥글게 번지게 한다(고르게 퍼지는 갈래는 욱일기로 보인다)
    const beam = ctx.createRadialGradient(sunX, sunY, sunR, sunX, sunY, w * 0.62);
    beam.addColorStop(0, `rgba(255,248,208,${(shore ? 0.7 : 0.62) * rise})`);
    beam.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    if (shore) ctx.arc(sunX, sunY, w * 0.62, 0, TAU);
    else for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + clock * 0.09;
      ctx.moveTo(sunX, sunY);
      ctx.arc(sunX, sunY, w * 0.62, a, a + 0.2);
      ctx.closePath();
    }
    ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,0.26)';
    for (const k of [1.72, 1.34]) { ctx.beginPath(); ctx.arc(sunX, sunY, sunR * k, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#ffd257'; ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff3b8'; ctx.beginPath(); ctx.arc(sunX - sunR * 0.1, sunY - sunR * 0.1, sunR * 0.86, 0, TAU); ctx.fill();
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const k = (0.7 + (i % 3) * 0.26) * s;
      const x = ((i * 0.29 + 0.03 + clock * 0.004 * (1 + i % 2)) % 1.2 - 0.1) * w;
      ctx.drawImage(art.cloud, x - 38 * k, level * (0.2 + ((i * 3) % 4) * 0.13) - 17 * k, 76 * k, 34 * k);
    }
    ctx.drawImage(art.mid, 0, 0, w, band);
    // 해 아래 물비늘
    ctx.fillStyle = '#fff3b8';
    for (let i = 0; i < 6; i++) {
      const wide = (15 + i * 5 + Math.sin(clock * 3 + i * 1.9) * 5) * s * rise;
      ctx.globalAlpha = 0.95 - i * 0.09;
      ctx.beginPath(); ctx.roundRect(sunX - wide + Math.sin(clock * 1.7 + i * 2.2) * 3 * s, level + 3 + i * (bank - level - 4) / 6, wide * 2, 2.4 * s, 1.2 * s); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (teaserAt >= 0) {
      const k = easeOutCubic(clamp((clock - teaserAt) / 0.7, 0, 1));
      dwBoat(ctx, w * 0.62 - (clock - teaserAt) * 6 * s, level + (bank - level) * 0.56, 0.82 * s, clock, k);
    }
    ctx.drawImage(art.front, 0, 0, w, deep);
    // 새 떼
    ctx.strokeStyle = '#4a3558';
    ctx.lineWidth = 2.2 * s;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const x = w * (0.1 + i * 0.05) + t * 17 * s;
      const y = level * (0.62 - (i % 2 ? 0.1 : 0) - i * 0.025) - t * 3 + Math.sin(clock * 2 + i) * 1.6;
      const flap = (3.4 + Math.sin(clock * 9 + i * 2) * 2.6) * s;
      ctx.moveTo(x - 6.4 * s, y - flap);
      ctx.quadraticCurveTo(x - 2.4 * s, y - 1, x, y + 0.6);
      ctx.quadraticCurveTo(x + 2.4 * s, y - 1, x + 6.4 * s, y - flap);
    }
    ctx.stroke();
    ctx.restore();
    return top + band;
  }
  function dwTitle(ctx, w, h, t) {
    const pop = clamp((t - DW_WORD) / 0.38, 0, 1);
    if (pop <= 0) return;
    const k = (0.55 + 0.45 * easeOutBack(pop)) * clamp(art.s, 0.84, 1.16);
    ctx.globalAlpha = Math.min(1, pop * 3);
    ctx.drawImage(art.word, w / 2 - 95 * k, dwWordAt(h) - 39 * k, 190 * k, 76 * k);
    ctx.globalAlpha = 1;
  }

  // 주인공 뒤에서 퍼지는 빛살(화면 좌표): 등실에서 나온 불빛이 둘을 비춘다
  function dwBurst(ctx, w, h, camera, clock, t) {
    const k = easeOutCubic(clamp((t - 1.2) / 0.6, 0, 1));
    if (k <= 0) return;
    const x = (lh.x + 2 - camera.x) * camera.zoom + w / 2;
    const y = (lh.y + DW_SPOT.hero[1] - 34 - camera.y) * camera.zoom + h / 2;
    const r = Math.max(w, h) * 0.5 * (0.6 + 0.4 * k);
    const beam = ctx.createRadialGradient(x, y, 10, x, y, r);
    beam.addColorStop(0, `rgba(255,250,214,${0.6 * k})`);
    beam.addColorStop(0.55, `rgba(255,232,150,${0.24 * k})`);
    beam.addColorStop(1, 'rgba(255,226,140,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + clock * 0.22;
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, a, a + 0.27);
      ctx.closePath();
    }
    ctx.fill();
  }
  // 색종이: 위에서 흩날려 내린다(사람들 앞)
  function dwPaper(ctx, w, h, t) {
    const from = t - 1.1;
    if (from <= 0) return;
    for (let i = 0; i < 46; i++) {
      const fall = from * (92 + (i % 7) * 17) - ((i * 37) % 100) * 3.2;
      if (fall < 0 || fall > h) continue;
      const x = ((i * 0.6180339) % 1) * w + Math.sin(from * 2.2 + i) * 16;
      ctx.save();
      ctx.translate(x, dwBand(h) * 0.7 + fall);
      ctx.rotate(from * (2 + (i % 5)) + i);
      ctx.scale(1, Math.cos(from * 6 + i * 1.3));
      ctx.fillStyle = DW_CONFETTI[i % DW_CONFETTI.length];
      ctx.fillRect(-4, -2.6, 8, 5.2);
      ctx.restore();
    }
  }

  return {
    start,
    reset() { startAt = -1; teaserAt = -1; figures.length = 0; sea.reset(); },
    active: () => startAt >= 0,
    // 마지막 보스가 쓰러지면 미리 굽는다(bake = 굽기 대기열에 넣는 함수). night = 밤 정의(teaser = 다음 마을이 있는가)
    prepare(w, h, ratio, night, bake) {
      dwPlace(night);
      if (art && art.key === dwKey(w, h)) return;
      const made = art = dwPlan(w, h, ratio);
      for (let i = made.todo.length; i > 0; i--) bake(() => { if (made === art && made.todo.length) made.todo.shift()(); });
    },
    // 새벽 끝 예고(dawnTeaser 사건, 뱃고동): 강에 나룻배가 들어온다. 결과 화면이 뜬 뒤에도 뒤에서 그대로 남는다
    teaser(clock) {
      if (teaserAt < 0) teaserAt = clock;
    },
    // 주인공은 모임 맨 앞으로 걸어 나와 함께 뛴다(판의 자리는 그대로 두고 그리는 자리만 옮긴다)
    hero(player, clock) {
      if (shore) return sea.hero(player, clock);
      const t = clock - startAt;
      const k = easeInOutSine(clamp((t - 0.1) / 1.2, 0, 1));
      const x = lh.x + DW_SPOT.hero[0];
      Object.assign(lead, player, { x: lerp(player.x, x, k), moving: k > 0 && k < 1, facing: player.x > x + 4 && k < 1 ? -1 : 1, inv: 0, guard: 0 });
      lead.y = lerp(player.y, lh.y + DW_SPOT.hero[1], k);
      lead.hop = k >= 1 ? dwHop(clock, 0) : undefined; // 몸만 뜬다(그림자는 땅에)
      lead.cheer = k >= 1; // 무기를 번쩍 든다
      return lead;
    },
    // 카메라: 볼 자리와 배율. h = 화면 높이(CSS px), base = 평소 배율. calm(움직임 줄이기)이면 당기지 않고 자리만 옮긴다
    shot(player, clock, h, base, calm) {
      if (shore) return sea.shot(player, clock, h, base, calm, dwWordAt(h) + 46);
      const t = clock - startAt;
      const near = easeInOutSine(clamp((t - DW_SHOT.in[0]) / (DW_SHOT.in[1] - DW_SHOT.in[0]), 0, 1));
      const far = easeInOutSine(clamp((t - DW_SHOT.out[0]) / (DW_SHOT.out[1] - DW_SHOT.out[0]), 0, 1));
      // 덜 당기는 쪽에 맞춘다: 등실이 글자 아래에, 뒷줄 머리가 해돋이 띠 아래에 들어와야 한다(낮은 화면일수록 덜 당긴다)
      const foot = DW_SHOT.heroAt * h;
      const word = dwWordAt(h) + 46;
      const close = Math.min(DW_SHOT.near, (foot - word) / ((DW_CROWD + DW_TOWER) * base), (foot - dwBand(h) - 12) / (DW_CROWD * base));
      const zoom = calm ? 1 : lerp(lerp(1, close, near), DW_SHOT.far, far);
      dwShot.zoom = zoom;
      dwShot.x = lerp(player.x, lh.x + 2, near);
      dwShot.y = lerp(player.y - 30, lh.y + DW_SPOT.hero[1] - (foot - h * 0.5) / (base * zoom), near);
      return dwShot;
    },
    // 말풍선 위치: 새벽 모임에 선 이름 있는 주민(예: 누리)의 자리
    figure(named) {
      const fig = figures.find(item => item.named === named && item.x !== undefined);
      return fig ? { x: fig.x, y: fig.y } : null;
    },
    // 0~1 진행도(어둠 걷힘)
    progress(clock) {
      if (startAt < 0) return 0;
      return easeOutCubic(clamp((clock - startAt) / DAWN_RISE, 0, 1));
    },
    collect(pushDraw, clock) {
      if (startAt < 0) return;
      if (shore) { sea.collect(pushDraw, clock); return; }
      const t = clock - startAt;
      for (const fig of figures) {
        const k = clamp((t - fig.appear) / 0.8, 0, 1);
        if (t < fig.appear) continue;
        const e = easeOutCubic(k);
        fig.x = lh.x + (fig.tx - lh.x) * e;
        fig.y = lh.y + 4 + (fig.ty - lh.y - 4) * e;
        fig.walking = k < 1;
        fig.alpha = Math.min(1, k * 4);
        pushDraw(fig.y, 11, fig);
      }
    },
    drawItem(ctx, sprites, fig, clock) {
      const look = { time: clock + fig.id * 0.29, named: fig.named, variant: fig.variant, lit: true, flip: fig.tx < lh.x, alpha: fig.alpha };
      if (fig.walking) sprites.draw(ctx, 'villager', fig.x, fig.y, { ...look, turn: gaitTurn(fig, GAIT_STRIDE.folk, clock, 3.2), moving: true, pose: 'walk' });
      else sprites.hop(ctx, 'villager', fig.x, fig.y, dwHop(clock, fig.id * 0.3), 11, { ...look, moving: false, pose: 'cheer' });
    },
    // 하늘빛(화면 좌표): 땅을 데우는 아침 볕 → 빛살 → 해돋이 띠 → 등대와 사람들(crowd: 제 빛깔 그대로 한 번 더) → 글자 → 색종이.
    // 등대는 해돋이보다 앞에 선다. 띠를 나중에 그렸더니 주인공에게 다가간 화면에서 등대가 허리에서 잘려 받침돌만 남았다
    drawSky(ctx, w, h, pixelRatio, clock, particles, camera, crowd, calm = false) {
      const t = clock - startAt;
      const k = easeOutCubic(clamp(t / DAWN_RISE, 0, 1));
      const low = dwBand(h);
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      // 밤에 칠한 땅 빛깔을 아침으로: 부드러운 빛 합성으로 채도와 밝기를 함께 올린다(이 장면 몇 초 동안만)
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = (shore ? 0.34 : 0.9) * k; // 바다까지 노랗게 물들이면 물이 잿빛 풀색이 된다
      ctx.fillStyle = '#ffd95e';
      ctx.fillRect(0, low * 0.8, w, h - low * 0.8);
      ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createLinearGradient(0, low * 0.8, 0, h);
      g.addColorStop(0, `rgba(255,214,120,${0.24 * k})`);
      g.addColorStop(0.35, `rgba(255,220,130,${0.07 * k})`);
      g.addColorStop(1, 'rgba(255,225,150,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      if (!shore) dwBurst(ctx, w, h, camera, clock, t); // 바다에서는 내 배에서 빛살이 퍼지지 않는다: 돛의 태극 둘레로 고르게 퍼지는 빛살은 욱일기로 보인다. 불꽃놀이가 그 자리를 맡는다
      // 빛살: 해에서 땅으로 뻗는다(바다에는 없다)
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.09 * k;
      ctx.fillStyle = '#ffe8b0';
      for (let i = 0; i < (shore ? 0 : 7); i++) {
        const a = Math.PI / 2 + (i - 3) * 0.26 + Math.sin(clock * 0.3 + i) * 0.04;
        const wa = 0.05 + (i % 3) * 0.02;
        ctx.beginPath();
        ctx.moveTo(w / 2, low * 0.4);
        ctx.lineTo(w / 2 + Math.cos(a - wa) * h * 1.3, low * 0.4 + Math.sin(a - wa) * h * 1.3);
        ctx.lineTo(w / 2 + Math.cos(a + wa) * h * 1.3, low * 0.4 + Math.sin(a + wa) * h * 1.3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      crowd(dwScene(ctx, w, h, pixelRatio, clock, t));
      ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      if (shore && !calm) sea.fireworks(ctx, w, low, clock);
      dwTitle(ctx, w, h, t);
      if (!calm) dwPaper(ctx, w, h, t);
      // 등대 둘레에서 빛 꽃가루가 천천히 떠오른다(월드 좌표 입자)
      if (t < 12 && Math.random() < 0.6) {
        const a = Math.random() * TAU;
        const r = 40 + Math.random() * 160;
        particles.spawn({ kind: 'glow', x: lh.x + Math.cos(a) * r, y: lh.y + Math.sin(a) * r * 0.6, vx: (Math.random() - 0.5) * 8, vy: -20 - Math.random() * 20, drag: 0.2, size: 3 + Math.random() * 3, life: 2.8, color: Math.random() < 0.3 ? '#ffc0d8' : '#ffe6a0', alpha: 0.8 });
      }
      if (camera) camera.trauma = Math.min(camera.trauma, 0.2);
    },
  };
}
