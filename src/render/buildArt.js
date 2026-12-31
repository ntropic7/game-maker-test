// v0.31 도담만 드는 무기와 그 진화의 모습(움직임 core/charTools.js, 놓는 자리 charFx.js): 모루 → 초가집, 수레 → 철마.
// 규칙은 castArt.js와 같다: 먹선 없이 하얀 속 → 색 테 → 번짐. color = 'light' 또는 속성 색.
import { TAU } from '../core/math.js';
import { trainAt } from '../core/charTools.js';
import { chBake } from './charArt.js';
import { liDisc, liRgba } from './lightArt.js';
import { penHash } from './pen.js';
import { vxPalette } from './vfxArt.js';

// ── 철마(기차) ── 위에서 비스듬히 본 모양이라 어느 쪽으로 굽은 철길이든 그대로 따라간다. 오른쪽이 앞
const buSpot = { x: 0, y: 0, a: 0 };
// 철길: 침목과 두 줄. shown = 놓인 길이(앞에서부터), gone = 지나간 뒤 사라진 길이
export function buRails(g, it, shown, gone, color, alpha = 1) {
  if (alpha <= 0.02 || shown <= gone) return;
  const P = vxPalette(color);
  const was = g.globalAlpha;
  g.save();
  g.lineCap = 'round';
  const step = 23;
  g.strokeStyle = liRgba(P[2], 0.62);
  g.lineWidth = 7;
  g.globalAlpha = was * alpha;
  g.beginPath();
  for (let s = Math.ceil(gone / step) * step; s < Math.min(shown, it.long); s += step) { // 침목
    const { x, y, a } = trainAt(it, s, buSpot);
    g.moveTo(x - Math.sin(a) * 22, y + Math.cos(a) * 22);
    g.lineTo(x + Math.sin(a) * 22, y - Math.cos(a) * 22);
  }
  g.stroke();
  for (const [w, tone, q] of [[8, P[2], 0.36], [3.6, '#ffffff', 0.95]]) {
    g.globalAlpha = was * alpha * q;
    g.strokeStyle = tone;
    g.lineWidth = w;
    g.beginPath();
    for (const side of [-13, 13]) {
      let first = true;
      for (let s = gone; s < Math.min(shown, it.long) + 9; s += 10) {
        const { x, y, a } = trainAt(it, Math.min(s, shown, it.long), buSpot);
        const px = x - Math.sin(a) * side;
        const py = y + Math.cos(a) * side;
        if (first) g.moveTo(px, py); else g.lineTo(px, py);
        first = false;
      }
    }
    g.stroke();
  }
  g.restore();
  g.globalAlpha = was;
}
// 굴뚝에서 나와 뒤로 흐르는 연기 한 덩이. k = 0 → 1
const buPuffBody = color => chBake(`puff|${color}`, 80, 80, 1.4, g => {
  const P = vxPalette(color);
  for (let i = 0; i < 7; i++) {
    const a = penHash(i, 71) * TAU;
    const d = penHash(i, 73) * 15;
    liDisc(g, Math.cos(a) * d, Math.sin(a) * d, 17 + penHash(i, 75) * 8, [[0, liRgba('#ffffff', 0.7)], [0.6, liRgba(P[4], 0.4)], [1, liRgba(P[3], 0)]]);
  }
});
export function buPuff(g, x, y, k, color) {
  if (k <= 0 || k >= 1) return;
  const was = g.globalAlpha;
  const s = 22 + 46 * k;
  g.globalAlpha = was * 0.8 * (1 - k) * Math.min(1, k * 8);
  g.drawImage(buPuffBody(color), x - s / 2, y - s / 2, s, s);
  g.globalAlpha = was;
}
