// v0.38 바다의 새벽. 해돋이 띠 · "클리어" 글자 · 색종이는 dawn.js가 그리고, 여기서는 물 위의 장면을 맡는다.
// 내 배가 등대 앞자리에 와 서고(core/voyageHelm.js voyDock), 이번 밤에 구한 사람들이 함지박을 타고 거북 둘레에 모여 손을 흔든다.
// 카메라는 과수원의 새벽과 같다: 주인공에게 다가갔다가 물러나며 등대와 사람들을 모두 담는다.
import { VOYAGE } from '../core/voyageTable.js';
import { TAU, clamp, easeInOutSine, easeOutCubic, lerp } from '../core/math.js';

// 함지박이 모이는 자리(등대에서). 앞에서부터 채운다: 양옆이 먼저고, 맨 앞의 내 배 자리는 비운다
const VD_RING = Object.freeze([[-162, -34], [166, -28], [-178, 48], [180, 56], [-160, 128], [110, 116], [-152, 208], [150, 186], [46, 214], [-78, 262], [104, 268], [4, 296]]);
const VD_SHOT = Object.freeze({ near: 1.86, far: 1.1, in: Object.freeze([0.35, 1.8]), out: Object.freeze([4.4, 5.8]), heroAt: 0.75, tower: 140 }); // tower = 등대 밑동에서 지붕 처마까지
const VD_SPARKS = Object.freeze(['#ffd257', '#ff8fb0', '#8ff0dc', '#fff3cf', '#c9b2ff']);
const vdRand = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };

export function createVoyageDawn() {
  const { home, berth } = VOYAGE;
  let startAt = -1;
  const tubs = [];
  const lead = {};
  const view = { x: 0, y: 0, zoom: 1 };

  return {
    reset() { startAt = -1; tubs.length = 0; },
    start(clock, state) {
      startAt = clock;
      tubs.length = 0;
      const n = clamp(Math.ceil(state.stats.banked / 24), 6, VD_RING.length);
      for (let i = 0; i < n; i++) {
        const [dx, dy] = VD_RING[i];
        tubs.push({ id: i, x: 0, y: 0, dx, dy, wait: i * 0.09, variant: (i * 3 + 1) % (i % 4 === 2 ? 4 : 5), child: i % 4 === 2, named: null, facing: dx > 0 ? -1 : 1, tilt: 0 });
      }
    },
    // 배 위에서 무기를 치켜들고 뛰는 주인공(배의 자리는 그대로다)
    hero(player, clock) {
      const t = clock - startAt;
      Object.assign(lead, player, { moving: false, inv: 0, guard: 0 });
      lead.cheer = t > 0.9;
      lead.hop = lead.cheer ? clamp(((clock / 0.95) % 1) / 0.74, 0, 1) : undefined;
      return lead;
    },
    // 볼 자리와 배율. word = "클리어" 글자의 아래 끝(px): 불 켜진 등실이 그 아래에 보여야 한다
    shot(player, clock, h, base, calm, word) {
      const t = clock - startAt;
      const near = easeInOutSine(clamp((t - VD_SHOT.in[0]) / (VD_SHOT.in[1] - VD_SHOT.in[0]), 0, 1));
      const far = easeInOutSine(clamp((t - VD_SHOT.out[0]) / (VD_SHOT.out[1] - VD_SHOT.out[0]), 0, 1));
      const px = base * VOYAGE.zoom;
      const foot = VD_SHOT.heroAt * h;
      const close = Math.min(VD_SHOT.near, (foot - word) / ((berth.y + VD_SHOT.tower) * px));
      const zoom = calm ? 1 : lerp(lerp(1, close, near), VD_SHOT.far, far);
      view.zoom = zoom;
      view.x = lerp(player.x, home.x + berth.x * 0.42 * (1 - far), near);
      view.y = lerp(player.y - 30, home.y + berth.y - (foot - h * 0.5) / (px * zoom), near);
      return view;
    },
    collect(push, clock) {
      const t = clock - startAt;
      for (const tub of tubs) {
        const k = easeOutCubic(clamp((t - tub.wait) / 1.7, 0, 1));
        tub.x = home.x + tub.dx * (1.9 - 0.9 * k);
        tub.y = home.y + tub.dy * (1.5 - 0.5 * k) + Math.sin(clock * 1.9 + tub.id * 1.3) * 2;
        tub.tilt = Math.sin(clock * 1.4 + tub.id) * 0.06;
        push(tub.y, 11, tub);
      }
    },
    // 하늘의 불꽃(화면 좌표). 건너편 마을에서 쏘아 올린다. 결과 화면이 뜰 때까지 이어진다
    fireworks(ctx, w, band, clock) {
      const t = clock - startAt;
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 40; i++) {
        const age = t - (i < 10 ? 0.5 + i * 0.26 : 3.1 + (i - 10) * 0.42); // 처음에는 잇달아, 뒤에는 드문드문
        if (age < 0 || age > 1.25) continue;
        const x = w * (0.12 + 0.76 * vdRand(i, 1));
        const y = band * (0.2 + 0.46 * vdRand(i, 2));
        const far = (40 + 34 * vdRand(i, 3)) * (w / 411);
        const color = VD_SPARKS[i % VD_SPARKS.length];
        if (age < 0.12) {
          ctx.globalAlpha = 1 - age / 0.12;
          ctx.fillStyle = '#fffbe6';
          ctx.beginPath(); ctx.arc(x, y, far * 0.5, 0, TAU); ctx.fill();
        }
        const open = easeOutCubic(clamp(age / 0.6, 0, 1));
        const fade = clamp((1.25 - age) / 0.7, 0, 1);
        for (let ring = 0; ring < 2; ring++) {
          const n = ring ? 9 : 16;
          const r = far * open * (ring ? 0.55 : 1);
          ctx.strokeStyle = ring ? '#fffbe6' : color;
          ctx.lineWidth = (ring ? 1.8 : 2.6) * (0.5 + 0.5 * fade);
          ctx.globalAlpha = fade;
          ctx.beginPath();
          for (let j = 0; j < n; j++) {
            const a = (j / n) * TAU + i;
            const drop = age * age * 16;
            const tail = r * (0.42 + 0.5 * open * (1 - fade));
            ctx.moveTo(x + Math.cos(a) * tail, y + Math.sin(a) * tail + drop * 0.6);
            ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r + drop);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    },
  };
}
