// v0.35 바다의 새벽. 해돋이 띠 · "클리어" 글자 · 색종이는 dawn.js가 그리고, 여기서는 물 위의 장면을 맡는다.
// 뭍의 새벽은 구한 사람이 등대 앞에 모여 서지만 바다에는 설 땅이 없다: 사람들은 작은 배를 타고 내 배를 둘러싸고,
// 내 배는 축포를 쏜다(core/voyage.js voySalute). 카메라는 갑판의 주인공에게 다가갔다가 물러나며 배를 모두 담는다.
import { VOYAGE, VOYAGE_SHIPS } from '../core/voyageTable.js';
import { TAU, clamp, easeInOutSine, easeOutCubic, lerp } from '../core/math.js';
import { VO_DECK, voOars } from './voyageDeck.js';
import { yardMine, yardWarmMine } from './voyageBake.js';
import { vmPoint } from './voyageMesh.js';

// 작은 배가 서는 자리(내 배 가운데에서). 앞에서부터 채운다: 양옆이 먼저다
const VD_BERTH = Object.freeze([[-132, 6], [134, -14], [-150, 122], [152, 108], [-74, 206], [80, 216], [2, 262]]);
const VD_SHOT = Object.freeze({ near: 1.72, far: 1.17, in: Object.freeze([0.2, 1.4]), out: Object.freeze([3, 4.5]), mast: 150 }); // mast = 배 가운데에서 돛대 끝까지
const VD_SPARKS = Object.freeze(['#ffd257', '#ff8fb0', '#8ff0dc', '#fff3cf', '#c9b2ff']);
const vdRand = (i, k) => { const v = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return v - Math.floor(v); };

export function createVoyageDawn() {
  let startAt = -1;
  let ship = null; // 내 배의 자리(state.player). 새벽에도 앞으로 나아가므로 작은 배는 그때그때 이 자리에서 잰다
  const boats = [];
  const lead = {};
  const view = { x: 0, y: 0, zoom: 1 };
  const people = [];

  return {
    reset() { startAt = -1; boats.length = 0; },
    warm() { yardWarmMine(0); },
    start(clock, state) {
      startAt = clock;
      boats.length = 0;
      ship = state.player;
      const n = clamp(Math.ceil(state.voyage.saved / 90), 3, VD_BERTH.length);
      for (let i = 0; i < n; i++) {
        const [dx, dy] = VD_BERTH[i];
        boats.push({ id: i, x: 0, y: 0, dx, dy, turn: 0, wait: 0.1 + i * 0.16, folk: i % 3 === 1 ? 4 : 3, row: 1 });
      }
    },
    // 갑판에서 무기를 치켜들고 뛰는 주인공(배의 자리는 그대로다)
    hero(player, clock) {
      const t = clock - startAt;
      Object.assign(lead, player, { moving: false, inv: 0, guard: 0 });
      lead.cheer = t > 0.5;
      lead.hop = lead.cheer ? clamp((((clock) / 0.95) % 1) / 0.74, 0, 1) : undefined;
      return lead;
    },
    // 볼 자리와 배율. band = 해돋이 띠의 높이(px): 돛대 끝이 그 아래에 들어와야 한다
    shot(player, clock, h, base, calm, band) {
      const t = clock - startAt;
      const near = easeInOutSine(clamp((t - VD_SHOT.in[0]) / (VD_SHOT.in[1] - VD_SHOT.in[0]), 0, 1));
      const far = easeInOutSine(clamp((t - VD_SHOT.out[0]) / (VD_SHOT.out[1] - VD_SHOT.out[0]), 0, 1));
      const px = base * VOYAGE.zoom;
      const close = Math.min(VD_SHOT.near, (h * 0.94 - band) / ((VD_SHOT.mast + 116) * px));
      const zoom = calm ? 1 : lerp(lerp(1, close, near), VD_SHOT.far, far);
      const foot = band + 10 + VD_SHOT.mast * px * zoom;
      view.zoom = zoom;
      view.x = player.x;
      view.y = lerp(player.y - 30, player.y - (foot - h * 0.5) / (px * zoom), near);
      return view;
    },
    at: () => ship,
    collect(push, clock) {
      const t = clock - startAt;
      for (const boat of boats) {
        const k = easeOutCubic(clamp((t - boat.wait) / 1.9, 0, 1));
        // 뒤와 옆에서 노를 저어 다가온다
        boat.x = ship.x + boat.dx * (1.7 - 0.7 * k);
        boat.y = ship.y + boat.dy + 330 * (1 - k);
        boat.row = 1 - k;
        boat.turn = -Math.sign(boat.dx) * (0.05 + 0.2 * (1 - k) * k * 4) * (Math.abs(boat.dx) > 20 ? 1 : 0);
        push(boat.y, 11, boat);
      }
    },
    drawBoat(ctx, sprites, boat, clock) {
      const x = boat.x;
      const y = boat.y + Math.sin(clock * 1.6 + boat.id * 1.7) * 1.6;
      const roll = Math.sin(clock * 1.3 + boat.id) * 0.02;
      ctx.fillStyle = 'rgba(10,44,84,0.16)'; // 물에 비친 그늘(두 번 겹쳐 그려진다)
      ctx.beginPath(); ctx.ellipse(x, y + 6, 27, 52, 0, 0, TAU); ctx.fill();
      voOars(ctx, 0, x, y, boat.turn, boat.row, clock + boat.id * 0.4);
      const frame = yardMine(0, '', boat.turn);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(frame.rest + roll);
      ctx.drawImage(frame.canvas, frame.box.x, frame.box.y, frame.box.w, frame.box.h);
      ctx.restore();
      people.length = 0;
      const { seats } = VO_DECK[0];
      for (let i = 0; i < boat.folk; i++) {
        const [px, py] = vmPoint(boat.turn + roll, seats[i][0] * 1.25, seats[i][1], seats[i][2]);
        people.push({ x: x + px, y: y + py, i });
      }
      people.sort((a, b) => a.y - b.y);
      for (const who of people) {
        const n = boat.id * 4 + who.i;
        const hop = clamp((((clock + n * 0.31) / 0.95) % 1) / 0.74, 0, 1);
        sprites.hop(ctx, 'villager', who.x, who.y, boat.row > 0.4 ? 0 : hop, 8, { time: clock + n * 0.29, variant: (n * 3 + 1) % 5, lit: true, flip: boat.dx > 0, moving: false, pose: 'cheer', air: true });
      }
    },
    // 하늘의 불꽃(화면 좌표): 축포에 맞춰 터지고, 결과 화면이 뜰 때까지 이어진다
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
