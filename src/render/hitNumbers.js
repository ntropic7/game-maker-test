// v0.31 맞은 자리에 뜨는 피해 숫자. 내 무기가 얼마나 센지, 지금 누구를 때리고 있는지 보인다(오너 테스트 #10 "그 은선에도 데미지가 들어가나?").
// 숫자가 화면을 덮으면 그것도 어지럽다: 한 마리에 하나, 화면에 많아야 스물넷, 0.5초면 사라진다. 자리가 없으면 큰 숫자가 작은 숫자를 밀어낸다.
// 한 방에 쓰러지는 작은 몹에는 띄우지 않는다: 쓰러진 것이 곧 답이다(떼를 칠 때마다 같은 숫자가 열 개씩 떴다).
// 한 방은 흰색(진화한 무기는 그 속성 색), 불 · 장판처럼 스치는 피해는 0.5초마다 모아서 작고 옅게. 보스는 0.25초마다 모아서 크게.
// 그 적 체력의 HN_LEAST에도 못 미치는 피해는 띄우지 않는다(v0.36: 뒤로 갈수록 진화 전 무기의 작은 숫자가 큰 한 방의 숫자를 가렸다).
// 글자는 색마다 한 번 구워 두고 숫자를 이어 붙여 그린다(판에서 글자를 새로 그리지 않는다).
import { KIT_CAUSE_WEAPON, KIT_ELEMENT_BY_ID } from '../core/kit.js';
import { isOnScreen } from './camera.js';

const HN_MAX = 24;
const HN_LIFE = 0.52;
const HN_LEAST = 0.05;
const HN_PX = 44; // 굽는 글자 크기
const HN_GLYPHS = '0123456789.만';
const HN_FONT = `900 ${HN_PX}px Afterlight, "Noto Sans KR", system-ui, sans-serif`;

const hnSheets = new Map(); // 색 → { 글자: { canvas, w } }
function hnSheet(color) {
  let sheet = hnSheets.get(color);
  if (sheet) return sheet;
  sheet = {};
  for (const ch of HN_GLYPHS) {
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = HN_FONT;
    const w = probe.measureText(ch).width;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w + 16);
    canvas.height = HN_PX + 18;
    const g = canvas.getContext('2d');
    g.font = HN_FONT;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(16,10,26,0.92)';
    g.strokeText(ch, canvas.width / 2, canvas.height / 2);
    g.fillStyle = color;
    g.fillText(ch, canvas.width / 2, canvas.height / 2);
    sheet[ch] = { canvas, w };
  }
  hnSheets.set(color, sheet);
  return sheet;
}
const hnText = v => (v >= 100000 ? `${Math.round(v / 10000)}만` : v >= 10000 ? `${(v / 10000).toFixed(1)}만` : String(Math.max(1, Math.round(v))));

// v0.40 붉은색은 적의 공격에만 쓴다. 화염의 주황 글씨는 작게 뜨면 붉게 보여, 내가 맞은 숫자로 읽혔다: 숫자만 노란 쪽으로 옮긴다
const HN_INK = Object.freeze({ flame: '#ffbe52' });
const HN_BOSS = new Set(['kingBurr', 'queenSpider', 'kingCrab', 'kingOcto', 'imugi']); // 큰 몸: 숫자를 높이 · 크게

export function createHitNumbers({ ctx, camera }) {
  const pool = Array.from({ length: HN_MAX }, () => ({ on: false, id: 0, sum: 0, text: '', x: 0, y: 0, t: 0, size: 10, color: '#ffffff', big: 0, tick: false }));
  let enabled = true;
  let bossSum = 0;
  let bossAt = -9;
  let clock = 0;

  // 때린 무기가 진화했으면 그 속성 색
  function tint(state, cause) {
    const id = String(cause || '');
    const weapon = id.startsWith('el:') || id.startsWith('et:') ? id.slice(3) : KIT_CAUSE_WEAPON[id] || id;
    const fused = state && state.draft && state.draft.fused[weapon];
    const el = fused ? fused.el : KIT_ELEMENT_BY_ID[id] ? id : null;
    return el ? HN_INK[el] || KIT_ELEMENT_BY_ID[el].color : '#ffffff';
  }
  function add(id, x, y, amount, color, { size = 12, tick = false, big = 0 } = {}) {
    if (!enabled || amount < 0.5 || !isOnScreen(camera, x, y, 0)) return;
    // 같은 적의 숫자가 막 떴으면 더한다
    let slot = null;
    let small = null;
    for (const it of pool) {
      if (it.on && it.id === id && it.tick === tick && it.t < 0.16) {
        it.sum += amount;
        it.text = hnText(it.sum);
        it.t = Math.min(it.t, 0.05);
        return;
      }
      if (!it.on) slot = slot || it;
      else if (!small || it.sum - (it.t > 0.3 ? 1e6 : 0) < small.sum - (small.t > 0.3 ? 1e6 : 0)) small = it;
    }
    if (!slot) {
      if (small.sum > amount && small.t < 0.3) return;
      slot = small;
    }
    slot.on = true;
    slot.id = id;
    slot.sum = amount;
    slot.text = hnText(amount);
    slot.x = x + ((((id * 7919) % 17) / 17) - 0.5) * 12;
    slot.y = y;
    slot.t = 0;
    slot.size = size;
    slot.color = color;
    slot.tick = tick;
    slot.big = big;
  }

  function handle(event, state) {
    if (!enabled) return;
    const heavy = event.elite || HN_BOSS.has(event.kind);
    if (!heavy && event.part < HN_LEAST) return;
    if (event.type === 'enemyHit' || (event.type === 'enemyKilled' && heavy && event.amount > 0 && event.cause !== 'dissolve')) {
      add(event.id || 0, event.x, event.y - (heavy ? 66 : 30), event.amount, tint(state, event.cause), { size: heavy ? 15 : event.amount >= 200 ? 14 : event.amount >= 60 ? 12.5 : 11 });
    } else if (event.type === 'enemyTick') add(event.id || 0, event.x, event.y - 28, event.amount, tint(state, event.cause), { size: 9.5, tick: true });
    else if (event.type === 'bossHit') {
      bossSum += event.real ?? event.amount;
      if (clock - bossAt < 0.25) return;
      bossAt = clock;
      add(-1 - (Math.floor(clock * 4) % 4), event.x + (Math.random() - 0.5) * 70, event.y - 40 - Math.random() * 30, bossSum, event.stunned ? '#ffd75a' : tint(state, event.cause), { size: event.stunned ? 19 : 16, big: 1 });
      bossSum = 0;
    }
  }
  function update(dt) {
    clock += dt;
    for (const it of pool) {
      if (!it.on) continue;
      it.t += dt;
      if (it.t >= HN_LIFE + it.big * 0.12) it.on = false;
    }
  }
  function draw() {
    for (const it of pool) {
      if (!it.on) continue;
      const life = HN_LIFE + it.big * 0.12;
      const k = it.t / life;
      const pop = it.t < 0.07 ? 1.45 - (it.t / 0.07) * 0.45 : 1;
      const up = 15 * (1 - (1 - Math.min(1, it.t / 0.22)) ** 2);
      const sheet = hnSheet(it.color);
      const s = (it.size / HN_PX) * (it.tick ? 1 : pop);
      let w = 0;
      for (const ch of it.text) w += sheet[ch].w;
      let x = it.x - (w * s) / 2;
      const y = it.y - up;
      ctx.globalAlpha = (k > 0.66 ? (1 - k) / 0.34 : 1) * (it.tick ? 0.8 : 1);
      for (const ch of it.text) {
        const glyph = sheet[ch];
        ctx.drawImage(glyph.canvas, x + (glyph.w * s) / 2 - (glyph.canvas.width * s) / 2, y - (glyph.canvas.height * s) / 2, glyph.canvas.width * s, glyph.canvas.height * s);
        x += glyph.w * s;
      }
    }
    ctx.globalAlpha = 1;
  }
  return {
    handle, update, draw,
    warmup: () => hnSheet('#ffffff'),
    setEnabled(on) { enabled = Boolean(on); },
    reset() { for (const it of pool) it.on = false; bossSum = 0; bossAt = -9; },
  };
}
