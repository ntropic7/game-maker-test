// v0.28 칠한 아이콘: 무기 · 속성 · 장비 · 마을 아이템을 선이 아니라 물건 그대로 그린다(카드 · 가방 · HUD · 진화 연출이 같은 그림을 쓴다).
// 64×64 칸에 그리고 캔버스로 한 번만 굽는다. 진화한 무기(el을 준다)는 다른 물건이라 evoArt.js의 그림을 쓴다.
import { TAU } from '../core/math.js';
import { KIT_WEAPONS } from '../core/kit.js';
import { eaGlow, eaFlame } from './emberArt.js';
import { EV_ICON } from './evoArt.js';
import { figDrawPerson } from './figureArt.js';
import { hsUrl } from './heroSheet.js';
import { taBee, taBoomerang, taChain, taFlail, taFleck, taGong, taHive, taHoop, taMine, taSwatter, taTop, taWhirl, taCoilBase, taBomb } from './toolArt.js';

const KI_INK = '#1a1016';
const KI = 64;
const kiCache = new Map();

function kiShape(g, fill, draw, width = 2.4) {
  g.beginPath();
  draw(g);
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (width) {
    g.lineWidth = width;
    g.strokeStyle = KI_INK;
    g.stroke();
  }
}
const kiBox = (x, y, w, h, r) => g => g.roundRect(x, y, w, h, r);
const kiDot = (x, y, r) => g => g.arc(x, y, r, 0, TAU);
function kiLine(g, color, width, draw, ink = true) {
  g.beginPath();
  draw(g);
  if (ink) {
    g.lineWidth = width + 4;
    g.strokeStyle = KI_INK;
    g.stroke();
  }
  g.lineWidth = width;
  g.strokeStyle = color;
  g.stroke();
}
function kiGrad(g, x0, y0, x1, y1, ...stops) {
  const fill = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((color, i) => fill.addColorStop(i / (stops.length - 1), color));
  return fill;
}
const kiShot = (g, x, y, a, s) => {
  eaGlow(g, '#ffd25a', x, y, 13 * s, 0.9);
  g.save();
  g.translate(x, y);
  g.rotate(a);
  kiShape(g, '#fff2b8', c => c.ellipse(0, 0, 9 * s, 5 * s, 0, 0, TAU), 2);
  g.restore();
};

// 둥근 빵(가운데 x, y · 크기 k)과 김
function kiBread(g, x, y, k) {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  const edge = 1 / Math.sqrt(k); // 작게 그려도 테두리가 실처럼 가늘어지지 않게
  kiShape(g, kiGrad(g, 0, -20, 0, 20, '#ffdc9a', '#eb9a4c', '#a85a24'), c => {
    c.moveTo(-26, 7);
    c.bezierCurveTo(-28, -10, -15, -19, 0, -19);
    c.bezierCurveTo(15, -19, 28, -10, 26, 7);
    c.bezierCurveTo(25, 18, 15, 20, 0, 20);
    c.bezierCurveTo(-15, 20, -25, 18, -26, 7);
    c.closePath();
  }, 3 * edge);
  for (const at of [-12, 0, 12]) {
    g.save();
    g.translate(at, -5 + Math.abs(at) * 0.12);
    g.rotate(0.42);
    kiShape(g, '#fff2cf', c => c.ellipse(0, 0, 3.4, 8.4, 0, 0, TAU), 1.8 * edge);
    g.restore();
  }
  g.restore();
}
function kiSteam(g, spots) {
  kiLine(g, 'rgba(255,255,255,0.92)', 2.8, c => {
    for (const [x, y] of spots) {
      c.moveTo(x, y);
      c.bezierCurveTo(x - 5, y - 5, x + 5, y - 8, x, y - 13);
    }
  }, false);
}

const KI_DRAW = {
  // ── 무기 ──
  swatter: g => taSwatter(g, 39, 24, -0.75, 19, 1, 0),
  coil(g) {
    eaGlow(g, '#bfe8b8', 32, 36, 30, 0.4);
    g.save();
    g.translate(32, 37);
    taCoilBase(g, 0, 0, 0.6, 0.98);
    g.restore();
    kiLine(g, 'rgba(222,244,220,0.95)', 3, c => {
      c.moveTo(50, 34);
      c.bezierCurveTo(58, 26, 42, 22, 50, 13);
      c.moveTo(40, 22);
      c.bezierCurveTo(46, 16, 34, 13, 39, 6);
    }, false);
  },
  spray(g) {
    eaGlow(g, '#9fe4ff', 14, 17, 20, 0.8);
    for (const [x, y, r] of [[8, 12, 3], [13, 20, 2.4], [5, 21, 2], [15, 9, 2.2], [9, 28, 1.8]]) kiShape(g, '#d8f6ff', kiDot(x, y, r), 1.4);
    kiShape(g, kiGrad(g, 26, 0, 54, 0, '#2f8f9f', '#6fe0de', '#2a7a90'), kiBox(27, 26, 26, 33, 6));
    kiShape(g, '#fff4d0', kiBox(27, 36, 26, 11, 0), 2);
    kiShape(g, '#e8edf4', kiBox(33, 17, 14, 9, 2));
    kiShape(g, '#ffd05a', kiBox(24, 9, 21, 9, 3));
    kiShape(g, '#1a1016', kiDot(24, 13.5, 1.8), 0);
  },
  top: g => taTop(g, 32, 32, 25, 0.3, 0),
  boomerang(g) {
    g.save();
    g.translate(33, 32);
    g.rotate(0.35);
    taBoomerang(g, 0, 0, 21, 0, 0);
    g.restore();
  },
  hoop(g) {
    taHoop(g, 35, 27, 22, 0.1, 0);
    kiLine(g, '#c98a4a', 4.4, c => {
      c.moveTo(6, 58);
      c.lineTo(20, 40);
    });
  },
  flail(g) {
    taChain(g, 15, 49, 38, 26);
    taFlail(g, 41, 23, 15, 0.2, 0, 0);
    kiLine(g, '#b5763c', 6, c => {
      c.moveTo(7, 58);
      c.lineTo(17, 46);
    });
  },
  gong(g) {
    taGong(g, 29, 34, 1.16, 0);
    kiLine(g, '#b5763c', 4, c => {
      c.moveTo(58, 56);
      c.lineTo(46, 40);
    });
    kiShape(g, '#fff0d8', kiDot(45, 38, 6));
  },
  hive(g) {
    taHive(g, 29, 35, 1.08);
    taBee(g, 49, 16, 0.95, 0, 0, true);
    taBee(g, 12, 13, 0.72, 0, 0);
  },
  landmine(g) {
    taMine(g, 32, 37, 0, false, 0, null, 1.6);
    kiLine(g, '#ffe27a', 2.6, c => {
      for (const a of [-2.2, -1.57, -0.94]) {
        c.moveTo(32 + Math.cos(a) * 21, 33 + Math.sin(a) * 19);
        c.lineTo(32 + Math.cos(a) * 28, 33 + Math.sin(a) * 27);
      }
    }, false);
  },
  firefly(g) {
    eaGlow(g, '#d8ff6a', 22, 42, 26, 1);
    kiShape(g, 'rgba(226,246,255,0.88)', c => c.ellipse(27, 18, 7, 14, -0.7, 0, TAU), 2);
    kiShape(g, 'rgba(226,246,255,0.88)', c => c.ellipse(46, 27, 7, 14, 2.4, 0, TAU), 2);
    g.save();
    g.translate(33, 31);
    g.rotate(-0.78);
    kiShape(g, '#f4ff9a', c => c.ellipse(-14, 0, 11, 8.6, 0, 0, TAU));
    kiShape(g, '#4a3a34', c => c.ellipse(4, 0, 11, 7.6, 0, 0, TAU));
    kiShape(g, '#ff9a5a', kiDot(17, 0, 6));
    g.restore();
  },
  orbit(g) {
    kiLine(g, 'rgba(255,214,130,0.8)', 3, c => c.ellipse(32, 35, 27, 13, -0.3, 0, TAU), false);
    eaGlow(g, '#ffc85a', 32, 32, 24, 0.9);
    kiShape(g, '#6a4326', kiBox(23, 11, 18, 5, 2));
    kiShape(g, kiGrad(g, 0, 16, 0, 48, '#fff2b0', '#ffb43a'), kiBox(20, 16, 24, 30, 8));
    kiLine(g, 'rgba(158,84,20,0.7)', 2, c => {
      c.moveTo(28, 17);
      c.lineTo(28, 45);
      c.moveTo(36, 17);
      c.lineTo(36, 45);
    }, false);
    kiShape(g, '#6a4326', kiBox(23, 45, 18, 5, 2));
  },
  meteor(g) {
    g.save();
    g.globalCompositeOperation = 'screen';
    g.fillStyle = kiGrad(g, 60, 2, 24, 42, 'rgba(255,150,60,0)', 'rgba(255,190,90,0.95)');
    g.beginPath();
    g.moveTo(62, 2);
    g.lineTo(34, 48);
    g.lineTo(14, 28);
    g.closePath();
    g.fill();
    g.restore();
    kiShape(g, kiGrad(g, 12, 26, 38, 54, '#d99a6a', '#6a3f34'), c => {
      const n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU;
        const d = 15.5 + (i % 3) * 1.8;
        if (i) c.lineTo(24 + Math.cos(a) * d, 40 + Math.sin(a) * d);
        else c.moveTo(24 + Math.cos(a) * d, 40 + Math.sin(a) * d);
      }
      c.closePath();
    }, 2.8);
    for (const [x, y, r] of [[19, 36, 4], [30, 44, 3], [22, 48, 2.2]]) kiShape(g, '#4e2a26', kiDot(x, y, r), 0);
  },
  split(g) {
    for (const a of [-0.62, 0, 0.62]) kiShot(g, 32 + Math.sin(a) * 29, 48 - Math.cos(a) * 30, a - Math.PI / 2, 1.05);
    kiShape(g, '#c98a4a', kiBox(27, 45, 10, 15, 3));
    kiShape(g, '#ffe08a', kiDot(32, 45, 6.4));
  },
  silk(g) {
    const path = c => {
      c.moveTo(6, 50);
      c.bezierCurveTo(16, 18, 30, 20, 30, 34);
      c.bezierCurveTo(30, 48, 14, 44, 22, 32);
      c.bezierCurveTo(32, 16, 50, 28, 58, 12);
    };
    g.lineCap = 'round';
    kiLine(g, '#ff8a3c', 6, path);
    kiLine(g, '#fff0c0', 2.2, path, false);
    eaFlame(g, 14, 36, 17, 0, 1);
    eaFlame(g, 31, 24, 19, 0, 2);
    eaFlame(g, 47, 22, 17, 0, 3);
  },
  blaze(g) {
    eaGlow(g, '#ff7a2a', 32, 38, 32, 0.85);
    kiShape(g, 'rgba(120,34,10,0.9)', c => c.ellipse(32, 42, 25, 14, 0, 0, TAU));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU - 1.4;
      eaFlame(g, 32 + Math.cos(a) * 22, 46 + Math.sin(a) * 11, 23, 0, i);
    }
  },
  turret(g) {
    kiLine(g, '#8a5a34', 4.6, c => {
      c.moveTo(30, 38);
      c.lineTo(16, 58);
      c.moveTo(30, 38);
      c.lineTo(30, 59);
      c.moveTo(30, 38);
      c.lineTo(45, 58);
    });
    g.save();
    g.translate(29, 30);
    g.rotate(-0.42);
    kiShape(g, kiGrad(g, 0, -9, 0, 9, '#aab4cc', '#545f7a'), kiBox(4, -7, 28, 14, 4));
    kiShape(g, '#ffd05a', kiBox(26, -9, 6, 18, 2));
    g.restore();
    kiShape(g, kiGrad(g, 14, 18, 40, 44, '#8a94b0', '#3c455c'), kiDot(27, 31, 13));
    kiShape(g, '#ffd05a', kiDot(27, 31, 4.6), 2);
  },
  totem(g) {
    eaGlow(g, '#ff9a3a', 32, 14, 24, 0.9);
    eaFlame(g, 32, 20, 25, 0, 1);
    eaFlame(g, 25, 21, 17, 0, 2);
    eaFlame(g, 39, 21, 17, 0, 3);
    kiShape(g, kiGrad(g, 18, 0, 46, 0, '#7a4a28', '#c98a4a', '#6a3c20'), kiBox(19, 20, 26, 40, 5), 2.8);
    kiShape(g, '#ffd98a', kiBox(23, 28, 7, 6, 2), 2);
    kiShape(g, '#ffd98a', kiBox(34, 28, 7, 6, 2), 2);
    kiShape(g, '#3a1c10', kiBox(24, 40, 16, 9, 3), 2);
    kiLine(g, '#fff0c8', 2, c => {
      for (const x of [28, 32, 36]) {
        c.moveTo(x, 41);
        c.lineTo(x, 48);
      }
    }, false);
  },
  scarecrow(g) {
    kiLine(g, '#8a5a34', 4.6, c => {
      c.moveTo(32, 40);
      c.lineTo(32, 61);
      c.moveTo(9, 46);
      c.lineTo(55, 46);
    });
    kiShape(g, '#5a8ac0', c => {
      c.moveTo(20, 42);
      c.lineTo(44, 42);
      c.lineTo(48, 57);
      c.lineTo(16, 57);
      c.closePath();
    });
    kiShape(g, '#f4d8a0', kiDot(32, 29, 13));
    kiShape(g, '#1a1016', kiDot(27, 29, 2), 0);
    kiShape(g, '#1a1016', kiDot(37, 29, 2), 0);
    kiLine(g, KI_INK, 2, c => {
      c.moveTo(26, 35);
      c.quadraticCurveTo(32, 39, 38, 35);
    }, false);
    kiShape(g, kiGrad(g, 0, 4, 0, 24, '#ffdf8a', '#d79a3a'), c => {
      c.moveTo(12, 22);
      c.quadraticCurveTo(32, 14, 52, 22);
      c.quadraticCurveTo(42, 17, 38, 6);
      c.lineTo(26, 6);
      c.quadraticCurveTo(22, 17, 12, 22);
      c.closePath();
    });
  },
  // ── 속성 ──
  'el-thunder'(g) {
    eaGlow(g, '#ffe95c', 32, 32, 34, 0.75);
    kiShape(g, kiGrad(g, 20, 4, 44, 60, '#fff7b0', '#ffd42a', '#f09a1a'), c => {
      c.moveTo(38, 4);
      c.lineTo(14, 35);
      c.lineTo(29, 36);
      c.lineTo(23, 60);
      c.lineTo(50, 25);
      c.lineTo(35, 24);
      c.closePath();
    }, 3);
  },
  'el-flame'(g) {
    eaGlow(g, '#ff8a3c', 32, 36, 34, 0.75);
    kiShape(g, kiGrad(g, 0, 6, 0, 60, '#ffb03a', '#ff6a1e'), c => {
      c.moveTo(34, 4);
      c.bezierCurveTo(38, 18, 54, 24, 52, 42);
      c.bezierCurveTo(51, 54, 42, 60, 32, 60);
      c.bezierCurveTo(20, 60, 12, 52, 12, 41);
      c.bezierCurveTo(12, 31, 20, 27, 21, 16);
      c.bezierCurveTo(26, 19, 28, 23, 28, 27);
      c.bezierCurveTo(34, 21, 35, 12, 34, 4);
      c.closePath();
    }, 3);
    kiShape(g, '#fff0a8', c => {
      c.moveTo(33, 33);
      c.bezierCurveTo(36, 41, 43, 43, 41, 50);
      c.bezierCurveTo(40, 55, 36, 57, 32, 57);
      c.bezierCurveTo(26, 57, 22, 53, 23, 47);
      c.bezierCurveTo(24, 42, 31, 40, 33, 33);
      c.closePath();
    }, 0);
  },
  'el-frost'(g) {
    eaGlow(g, '#8fe3ff', 32, 32, 34, 0.7);
    g.lineCap = 'round';
    const arms = c => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - Math.PI / 2;
        const at = (d, b) => [32 + Math.cos(a + b) * d, 32 + Math.sin(a + b) * d];
        c.moveTo(32, 32);
        c.lineTo(...at(26, 0));
        c.moveTo(...at(24, 0.38));
        c.lineTo(...at(15, 0));
        c.lineTo(...at(24, -0.38));
      }
    };
    kiLine(g, '#8fe3ff', 5, arms);
    kiLine(g, '#ffffff', 2, arms, false);
  },
  'el-venom'(g) {
    eaGlow(g, '#a6e84f', 32, 36, 34, 0.7);
    kiShape(g, kiGrad(g, 14, 10, 50, 60, '#e2ff9a', '#8cd238', '#4c9a1c'), c => {
      c.moveTo(32, 4);
      c.bezierCurveTo(38, 18, 51, 28, 51, 42);
      c.bezierCurveTo(51, 54, 42, 60, 32, 60);
      c.bezierCurveTo(22, 60, 13, 54, 13, 42);
      c.bezierCurveTo(13, 28, 26, 18, 32, 4);
      c.closePath();
    }, 3);
    // 해골 얼굴
    kiShape(g, '#1e3a0c', c => c.ellipse(25, 40, 4.4, 5.4, 0.2, 0, TAU), 0);
    kiShape(g, '#1e3a0c', c => c.ellipse(39, 40, 4.4, 5.4, -0.2, 0, TAU), 0);
    kiLine(g, '#1e3a0c', 2.4, c => {
      for (const x of [28, 32, 36]) {
        c.moveTo(x, 50);
        c.lineTo(x, 54);
      }
    }, false);
  },
  'el-gust'(g) {
    eaGlow(g, '#bff4e2', 32, 36, 34, 0.6);
    taWhirl(g, 32, 50, 44, 0.4, 1);
  },
  'el-blast'(g) {
    eaGlow(g, '#ff9de0', 32, 32, 34, 0.7);
    kiShape(g, '#ff7ac8', c => {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU - 1.5;
        const d = i % 2 ? 17 : 29;
        if (i) c.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
        else c.moveTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
      }
      c.closePath();
    }, 3);
    kiShape(g, '#ffe27a', c => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU;
        const d = i % 2 ? 9 : 17;
        if (i) c.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
        else c.moveTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
      }
      c.closePath();
    }, 0);
    kiShape(g, '#fffdf0', kiDot(32, 32, 7), 0);
  },
  // ── 장비 ──
  boots(g) {
    kiShape(g, kiGrad(g, 14, 8, 44, 56, '#ffb27a', '#c8552e'), c => {
      c.moveTo(17, 7);
      c.lineTo(38, 7);
      c.lineTo(37, 32);
      c.quadraticCurveTo(56, 34, 58, 49);
      c.lineTo(15, 49);
      c.closePath();
    }, 3);
    kiShape(g, '#fff0d0', kiBox(14, 5, 27, 9, 4));
    kiShape(g, '#5a3420', kiBox(12, 48, 47, 9, 4));
  },
  flint(g) {
    g.save();
    g.translate(29, 38);
    g.rotate(-0.32);
    kiShape(g, kiGrad(g, 0, -9, 0, 12, '#cfd8e6', '#7a869c'), kiBox(-22, -8, 44, 18, 5), 3);
    g.restore();
    g.save();
    g.translate(37, 25);
    g.rotate(-0.95);
    kiShape(g, kiGrad(g, 0, -6, 0, 6, '#ffffff', '#a8c0dc'), c => {
      c.moveTo(-14, -5);
      c.lineTo(20, -5);
      c.lineTo(27, 0);
      c.lineTo(-14, 6);
      c.closePath();
    }, 2.6);
    g.restore();
    taFleck(g, 'blast', 18, 17, 7, 0.4, 0);
  },
  bigEmber(g) {
    // 돋보기: 범위가 넓어진다
    kiLine(g, '#b5763c', 8, c => {
      c.moveTo(56, 57);
      c.lineTo(43, 44);
    });
    kiShape(g, kiGrad(g, 10, 8, 46, 46, '#f2fcff', '#8fd4f0', '#5aa2d4'), kiDot(27, 27, 19), 0);
    g.beginPath();
    kiDot(27, 27, 19)(g);
    g.lineWidth = 9;
    g.strokeStyle = KI_INK;
    g.stroke();
    g.lineWidth = 4.6;
    g.strokeStyle = '#ffd05a';
    g.stroke();
    kiLine(g, 'rgba(255,255,255,0.95)', 3.4, c => c.arc(27, 27, 12, Math.PI * 1.02, Math.PI * 1.42), false);
    taFleck(g, 'flame', 28, 28, 8, 0, 1);
  },
  oil(g) {
    // 태엽: 무기가 빨라진다
    kiShape(g, kiGrad(g, 12, 12, 52, 52, '#ffe08a', '#c8882a'), c => {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        const d = i % 4 < 2 ? 27 : 20.5;
        if (i) c.lineTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
        else c.moveTo(32 + Math.cos(a) * d, 32 + Math.sin(a) * d);
      }
      c.closePath();
    }, 3);
    kiShape(g, '#5a3a18', kiDot(32, 32, 9));
    kiShape(g, '#fff2c0', kiDot(32, 32, 3.4), 0);
  },
  bottle(g) {
    // 모래시계: 오래간다
    kiShape(g, 'rgba(206,240,255,0.92)', c => {
      c.moveTo(17, 11);
      c.lineTo(47, 11);
      c.bezierCurveTo(47, 26, 36, 27, 36, 32);
      c.bezierCurveTo(36, 37, 47, 38, 47, 53);
      c.lineTo(17, 53);
      c.bezierCurveTo(17, 38, 28, 37, 28, 32);
      c.bezierCurveTo(28, 27, 17, 26, 17, 11);
      c.closePath();
    }, 2.8);
    kiShape(g, '#ffc04a', c => {
      c.moveTo(22, 19);
      c.lineTo(42, 19);
      c.quadraticCurveTo(38, 26, 32, 30);
      c.quadraticCurveTo(26, 26, 22, 19);
      c.closePath();
    }, 0);
    kiShape(g, '#ffc04a', c => {
      c.moveTo(19, 52);
      c.quadraticCurveTo(32, 32, 45, 52);
      c.closePath();
    }, 0);
    kiShape(g, '#9a6234', kiBox(12, 5, 40, 8, 3));
    kiShape(g, '#9a6234', kiBox(12, 51, 40, 8, 3));
  },
  bell(g) {
    // 자석
    g.lineCap = 'butt';
    const arch = c => {
      c.moveTo(17, 54);
      c.lineTo(17, 30);
      c.arc(32, 30, 15, Math.PI, 0);
      c.lineTo(47, 54);
    };
    g.beginPath();
    arch(g);
    g.lineWidth = 18;
    g.strokeStyle = KI_INK;
    g.stroke();
    g.lineWidth = 12.6;
    g.strokeStyle = '#4a9ae0';
    g.stroke();
    for (const x of [10.7, 40.7]) kiShape(g, '#f2f6ff', kiBox(x, 44, 12.6, 12, 0), 2.6);
    taFleck(g, 'thunder', 8, 14, 7, 0, 1);
    taFleck(g, 'thunder', 56, 14, 7, 0, 4);
  },
  coat(g) {
    kiShape(g, kiGrad(g, 8, 10, 56, 58, '#7ad0c0', '#2f8a86'), c => {
      c.moveTo(22, 9);
      c.lineTo(42, 9);
      c.lineTo(58, 22);
      c.lineTo(52, 40);
      c.lineTo(46, 36);
      c.lineTo(46, 58);
      c.lineTo(18, 58);
      c.lineTo(18, 36);
      c.lineTo(12, 40);
      c.lineTo(6, 22);
      c.closePath();
    }, 3);
    kiLine(g, 'rgba(16,70,70,0.75)', 2.4, c => {
      for (const y of [24, 35, 46]) {
        c.moveTo(19, y);
        c.lineTo(45, y);
      }
      c.moveTo(32, 16);
      c.lineTo(32, 57);
    }, false);
    kiShape(g, '#fff0d0', c => c.ellipse(32, 11, 13, 6, 0, 0, TAU));
  },
};
// 마을 아이템 · 한 번 카드
Object.assign(KI_DRAW, {
  cannon(g) {
    kiShape(g, '#9a6234', c => {
      c.moveTo(10, 58);
      c.lineTo(18, 42);
      c.lineTo(44, 42);
      c.lineTo(52, 58);
      c.closePath();
    });
    g.save();
    g.translate(29, 35);
    g.rotate(-0.55);
    kiShape(g, kiGrad(g, 0, -10, 0, 11, '#8a94b0', '#3c455c'), kiBox(-14, -10, 42, 20, 8), 3);
    kiShape(g, '#ffd05a', kiBox(20, -12, 7, 24, 3));
    g.restore();
    eaGlow(g, '#ffc85a', 55, 13, 14, 0.9);
  },
  sturdy(g) {
    // 등대 체력: 방패
    kiShape(g, kiGrad(g, 10, 6, 54, 58, '#a8f0dc', '#3a9a90'), c => {
      c.moveTo(32, 5);
      c.lineTo(54, 13);
      c.quadraticCurveTo(55, 44, 32, 60);
      c.quadraticCurveTo(9, 44, 10, 13);
      c.closePath();
    }, 3);
    kiShape(g, '#fff6d8', c => {
      c.moveTo(25, 47);
      c.lineTo(28, 24);
      c.lineTo(36, 24);
      c.lineTo(39, 47);
      c.closePath();
    }, 2);
    kiShape(g, '#ffc85a', kiBox(26, 16, 12, 9, 2), 2);
  },
  wide(g) {
    eaGlow(g, '#ffe08a', 32, 30, 32, 0.6);
    kiShape(g, 'rgba(255,232,150,0.75)', c => {
      c.moveTo(27, 24);
      c.lineTo(2, 9);
      c.lineTo(2, 41);
      c.closePath();
    }, 0);
    kiShape(g, 'rgba(255,232,150,0.75)', c => {
      c.moveTo(37, 24);
      c.lineTo(62, 9);
      c.lineTo(62, 41);
      c.closePath();
    }, 0);
    kiLighthouse(g);
  },
  echo(g) {
    for (const [r, alpha] of [[28, 0.5]]) {
      g.save();
      g.globalAlpha = alpha;
      kiShape(g, '#ffd05a', kiDot(32, 34, r), 0);
      g.restore();
    }
    kiShape(g, '#fff2c0', c => {
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * TAU;
        const d = i % 2 ? 17 : 24;
        if (i) c.lineTo(32 + Math.cos(a) * d, 34 + Math.sin(a) * d);
        else c.moveTo(32 + Math.cos(a) * d, 34 + Math.sin(a) * d);
      }
      c.closePath();
    }, 2.4);
    kiLighthouse(g, 0.72);
  },
  tail(g) {
    kiLine(g, '#c98a4a', 4.4, c => {
      c.moveTo(12, 60);
      c.lineTo(12, 10);
      c.lineTo(38, 10);
    });
    eaGlow(g, '#ffc85a', 38, 34, 26, 0.95);
    kiShape(g, '#6a4326', kiBox(29, 14, 18, 5, 2));
    kiShape(g, kiGrad(g, 0, 18, 0, 50, '#fff2b0', '#ff9a3a'), kiBox(26, 19, 24, 28, 8));
    kiShape(g, '#6a4326', kiBox(29, 46, 18, 5, 2));
  },
  long(g) { // 줄 선 주민 셋: 판 안의 그 사람들
    for (const [x, y, variant] of [[13, 58, 2], [31, 59.6, 1], [48.6, 61, 3]]) {
      g.save();
      g.translate(x, y);
      g.scale(0.82, 0.82);
      figDrawPerson(g, 0, false, { variant }, null, 1);
      g.restore();
    }
  },
  knot(g) {
    g.lineCap = 'round';
    const loop = c => {
      c.moveTo(6, 46);
      c.bezierCurveTo(22, 46, 48, 40, 46, 24);
      c.bezierCurveTo(44, 10, 20, 10, 18, 24);
      c.bezierCurveTo(16, 40, 42, 46, 58, 46);
    };
    kiLine(g, '#d9a25a', 7.4, loop);
    kiLine(g, '#ffe6b0', 2, loop, false);
  },
  brave(g) {
    kiLine(g, '#b5763c', 5, c => {
      c.moveTo(16, 60);
      c.lineTo(27, 30);
    });
    eaGlow(g, '#ff9a3a', 32, 20, 26, 0.9);
    eaFlame(g, 30, 32, 32, 0, 1);
    kiShape(g, '#f6d2ad', kiBox(14, 40, 17, 14, 6));
  },
  whistle(g) {
    kiShape(g, kiGrad(g, 0, 20, 0, 54, '#ffe08a', '#d8902a'), c => {
      c.moveTo(6, 18);
      c.lineTo(46, 18);
      c.lineTo(46, 28);
      c.arc(40, 38, 15, -0.75, Math.PI + 0.35);
      c.lineTo(6, 30);
      c.closePath();
    }, 3);
    kiShape(g, '#4a2c12', kiDot(40, 38, 6.4), 2);
    kiLine(g, '#fff0c8', 3, c => {
      c.moveTo(52, 12);
      c.lineTo(58, 6);
      c.moveTo(56, 20);
      c.lineTo(62, 18);
    }, false);
  },
  rice(g) {
    kiShape(g, '#fffdf4', c => {
      c.moveTo(32, 7);
      c.quadraticCurveTo(40, 8, 56, 42);
      c.quadraticCurveTo(60, 56, 46, 57);
      c.lineTo(18, 57);
      c.quadraticCurveTo(4, 56, 8, 42);
      c.quadraticCurveTo(24, 8, 32, 7);
      c.closePath();
    }, 3);
    kiShape(g, '#24382c', kiBox(22, 37, 20, 20, 2), 2);
  },
  // ── 주민이 주는 선물(v0.30: 전에는 주먹밥 · 연속 폭발 · 숫돌 그림을 빌려 써서 이름과 그림이 달랐다) ──
  bread(g) {
    kiSteam(g, [[23, 17], [40, 16]]);
    kiBread(g, 32, 38, 1);
  },
  feast(g) { // 잔칫상: 소반 위에 빵 · 국 · 사과
    for (const side of [-1, 1]) {
      kiShape(g, '#7a3f1c', c => {
        c.moveTo(32 + side * 24, 46);
        c.quadraticCurveTo(32 + side * 26, 54, 32 + side * 20, 60);
        c.lineTo(32 + side * 14, 60);
        c.quadraticCurveTo(32 + side * 18, 53, 32 + side * 15, 46);
        c.closePath();
      });
    }
    kiSteam(g, [[33, 15]]);
    kiBread(g, 16, 32, 0.46);
    kiShape(g, '#c8552e', c => c.ellipse(33, 26, 10, 4, 0, 0, TAU), 2);
    kiShape(g, kiGrad(g, 23, 0, 43, 0, '#ffffff', '#bcd4ec'), c => {
      c.moveTo(23, 26);
      c.quadraticCurveTo(24, 40, 33, 40);
      c.quadraticCurveTo(42, 40, 43, 26);
      c.quadraticCurveTo(33, 32, 23, 26);
      c.closePath();
    });
    kiShape(g, kiGrad(g, 44, 26, 58, 40, '#ff8a6a', '#c8302e'), kiDot(51, 33, 7));
    kiLine(g, '#5a3420', 2, c => {
      c.moveTo(51, 27);
      c.lineTo(53, 22);
    }, false);
    kiShape(g, kiGrad(g, 0, 39, 0, 49, '#e8a058', '#a85a26'), kiBox(4, 39, 56, 9, 4), 3);
  },
  lullaby(g) { // 자장가: 졸린 초승달과 음표
    eaGlow(g, '#ffe08a', 26, 32, 28, 0.55);
    kiShape(g, kiGrad(g, 8, 10, 40, 56, '#fff4b8', '#ffc04a'), c => {
      c.arc(28, 33, 23, 0.544, 4.886);
      c.arc(39, 28, 19, 4.334, 1.096, true);
      c.closePath();
    }, 3);
    kiLine(g, KI_INK, 2.4, c => c.arc(14, 32, 3.2, 0.35, Math.PI - 0.35), false);
    for (const [x, y] of [[39, 38], [54, 34]]) kiShape(g, '#ffffff', c => c.ellipse(x, y, 5, 3.8, -0.35, 0, TAU), 2.2);
    kiLine(g, '#ffffff', 2.6, c => {
      c.moveTo(43, 37);
      c.lineTo(43, 19);
      c.lineTo(58, 15);
      c.lineTo(58, 33);
    });
    kiLine(g, '#ffffff', 3.4, c => {
      c.moveTo(43, 20.5);
      c.lineTo(58, 16.5);
    }, false);
  },
  temper(g) { // 담금질: 달군 칼을 물통에 담근다
    g.save();
    g.translate(38, 26);
    g.rotate(0.42);
    eaGlow(g, '#ff9a3a', 0, 6, 20, 0.8);
    kiShape(g, kiGrad(g, 0, -10, 0, 22, '#ffe9a0', '#ff7a2a'), kiBox(-5, -8, 10, 32, 2), 2.6);
    kiShape(g, '#ffd05a', kiBox(-10, -12, 20, 6, 2.4), 2.4);
    kiShape(g, '#7a4522', kiBox(-3.6, -25, 7.2, 14, 2.6), 2.4);
    g.restore();
    kiShape(g, '#7fd8f4', c => c.ellipse(29, 41, 21, 5.6, 0, 0, TAU));
    kiShape(g, kiGrad(g, 8, 0, 50, 0, '#c88448', '#8a4e24'), c => {
      c.moveTo(8, 41);
      c.quadraticCurveTo(29, 52, 50, 41);
      c.lineTo(46, 60);
      c.lineTo(12, 60);
      c.closePath();
    }, 3);
    kiLine(g, '#ffd98a', 2.2, c => {
      c.moveTo(10.6, 52);
      c.quadraticCurveTo(29, 58, 47.4, 52);
    }, false);
    kiSteam(g, [[14, 32], [24, 25]]);
  },
  twinCannon(g) { // 쌍둥이 대포: 두 문
    for (const [x, y, k] of [[-5, -3, 0.72], [21, 19, 0.72]]) {
      g.save();
      g.translate(x, y);
      g.scale(k, k);
      KI_DRAW.cannon(g);
      g.restore();
    }
  },
  pouch(g) {
    kiShape(g, kiGrad(g, 10, 20, 54, 60, '#e0a860', '#a8662a'), c => {
      c.moveTo(24, 20);
      c.lineTo(40, 20);
      c.bezierCurveTo(60, 34, 60, 60, 32, 60);
      c.bezierCurveTo(4, 60, 4, 34, 24, 20);
      c.closePath();
    }, 3);
    kiShape(g, '#ffe08a', kiBox(22, 15, 20, 7, 3));
    kiShape(g, '#fff2b0', kiDot(32, 42, 8.4), 2);
  },
  firework(g) {
    taFleck(g, 'blast', 44, 18, 16, 0.3, 0);
    g.save();
    g.translate(22, 42);
    g.rotate(0.6);
    taBomb(g, 0, 0, 0, 1.5);
    g.restore();
  },
  wick(g) {
    eaGlow(g, '#ffb84a', 32, 16, 26, 0.9);
    eaFlame(g, 32, 24, 26, 0, 1);
    kiShape(g, kiGrad(g, 20, 0, 44, 0, '#fff9ea', '#ecd3a4'), c => {
      c.moveTo(20, 29);
      c.quadraticCurveTo(26, 24, 32, 28);
      c.quadraticCurveTo(38, 24, 44, 29);
      c.lineTo(44, 53);
      c.lineTo(20, 53);
      c.closePath();
    }, 2.8);
    kiShape(g, '#fffdf6', kiBox(24, 28, 5, 12, 2.4), 1.8);
    kiShape(g, '#b5763c', kiBox(12, 51, 40, 8, 4), 2.8);
  },
  // ── 전설 무기 ──
  milkyway(g) {
    // 별 띠 세 갈래가 돈다
    eaGlow(g, '#b7a2ff', 32, 32, 30, 0.85);
    g.save();
    g.translate(32, 32);
    for (let i = 0; i < 3; i++) {
      g.save();
      g.rotate((i / 3) * TAU - 0.4);
      kiShape(g, kiGrad(g, 4, 0, 27, 0, '#fff3c8', '#a58cff'), c => {
        c.moveTo(3, -5);
        c.quadraticCurveTo(20, -13, 27, 4);
        c.quadraticCurveTo(17, 0, 4, 6);
        c.closePath();
      }, 2.2);
      g.restore();
    }
    g.restore();
    kiShape(g, '#fffbe6', c => kiStar(c, 32, 32, 11, 5), 2.6);
    for (const [x, y, r] of [[12, 17, 4], [52, 45, 4.6], [20, 54, 3.2]]) kiShape(g, '#ffe27a', c => kiStar(c, x, y, r + 1.4, r * 0.55), 1.2);
  },
  moonHalo(g) {
    eaGlow(g, '#8fb8ff', 32, 32, 30, 0.85);
    kiLine(g, '#cfe2ff', 3.4, kiDot(32, 32, 24), true);
    kiShape(g, kiGrad(g, 18, 14, 44, 50, '#fffbe0', '#ffd66e'), c => {
      c.arc(32, 32, 15.5, 0.85, TAU - 0.85);
      c.quadraticCurveTo(30, 32, 42.2, 43.6);
      c.closePath();
    }, 2.6);
    kiShape(g, '#fff6c8', c => kiStar(c, 44, 27, 5.6, 2.4), 1.4);
  },
  fireTower(g) {
    eaGlow(g, '#ff8a3c', 32, 18, 26, 0.95);
    eaFlame(g, 32, 25, 27, 0, 1);
    eaFlame(g, 23, 26, 17, 0, 2);
    eaFlame(g, 41, 26, 17, 0, 3);
    kiShape(g, kiGrad(g, 12, 0, 52, 0, '#6d7894', '#aab6d0', '#566079'), c => {
      c.moveTo(11, 60);
      c.lineTo(16, 34);
      c.lineTo(13, 34);
      c.lineTo(13, 23);
      c.lineTo(21, 23);
      c.lineTo(21, 28);
      c.lineTo(28, 28);
      c.lineTo(28, 23);
      c.lineTo(36, 23);
      c.lineTo(36, 28);
      c.lineTo(43, 28);
      c.lineTo(43, 23);
      c.lineTo(51, 23);
      c.lineTo(51, 34);
      c.lineTo(48, 34);
      c.lineTo(53, 60);
      c.closePath();
    }, 3);
    kiShape(g, '#3a1c10', c => {
      c.moveTo(25, 60);
      c.lineTo(25, 50);
      c.arc(32, 50, 7, Math.PI, 0);
      c.lineTo(39, 60);
      c.closePath();
    }, 2.2);
    kiShape(g, '#ffb03a', kiBox(28.5, 36, 7, 6, 2), 1.8);
  },
  repair(g) {
    kiLine(g, '#b5763c', 6, c => {
      c.moveTo(14, 56);
      c.lineTo(38, 26);
    });
    g.save();
    g.translate(40, 23);
    g.rotate(0.68);
    kiShape(g, kiGrad(g, 0, -10, 0, 10, '#cfd8e6', '#6a768e'), kiBox(-17, -9, 34, 17, 4), 3);
    g.restore();
  },
});
function kiStar(c, x, y, big, small) {
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - Math.PI / 2;
    const d = i % 2 ? small : big;
    if (i) c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else c.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
}
function kiLighthouse(g, s = 1) {
  g.save();
  g.translate(32, 60);
  g.scale(s, s);
  kiShape(g, '#fff6e0', c => {
    c.moveTo(-10, 0);
    c.lineTo(-6, -30);
    c.lineTo(6, -30);
    c.lineTo(10, 0);
    c.closePath();
  });
  kiShape(g, '#4ab0a4', c => {
    c.moveTo(-8.6, -10);
    c.lineTo(-7.4, -19);
    c.lineTo(7.4, -19);
    c.lineTo(8.6, -10);
    c.closePath();
  }, 0);
  kiShape(g, '#ffd05a', kiBox(-7, -42, 14, 12, 2));
  kiShape(g, '#c8552e', c => {
    c.moveTo(-10, -42);
    c.lineTo(0, -52);
    c.lineTo(10, -42);
    c.closePath();
  });
  g.restore();
}
export const kiHas = id => Boolean(KI_DRAW[id]);
// 아이템의 icon 이름 → 그린 그림 이름(없으면 null)
const KI_ALIAS = { wideLight: 'wide', longLine: 'long', tailLantern: 'tail', mine: 'landmine', 'gold-bread': 'feast', 'gold-cannon': 'twinCannon', 'gold-lullaby': 'lullaby' };
export const kiName = name => (KI_DRAW[name] ? name : KI_ALIAS[name] || null);

// 구운 캔버스(진화한 무기는 el을 준다). px = 한 변 픽셀
export function kiCanvas(id, el = null, px = 128) {
  const draw = KI_DRAW[id];
  if (!draw) return null;
  const key = `${id}|${el || ''}|${px}`;
  let canvas = kiCache.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const g = canvas.getContext('2d');
  g.scale(px / KI, px / KI);
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const evolved = el ? EV_ICON[id] : null;
  g.save();
  g.translate(32, 32);
  g.scale(0.94, 0.94);
  g.translate(-32, -32);
  if (evolved) evolved(g, 0.35, el);
  else draw(g);
  g.restore();
  // 빛이 칸 끝에서 네모로 잘려 보이지 않게 테두리 4칸을 서서히 비운다
  g.globalCompositeOperation = 'destination-in';
  for (const [x, y] of [[KI, 0], [0, KI]]) {
    const edge = g.createLinearGradient(0, 0, x, y);
    for (const [at, alpha] of [[0, 0], [0.06, 1], [0.94, 1], [1, 0]]) edge.addColorStop(at, `rgba(0,0,0,${alpha})`);
    g.fillStyle = edge;
    g.fillRect(0, 0, KI, KI);
  }
  kiCache.set(key, canvas);
  return canvas;
}
// 미리 굽기: 첫 무기 창 · 레벨 업 창에 뜰 무기와 속성(진화한 그림은 진화할 때 굽는다)
export const kiWarmList = () => [...KIT_WEAPONS.map(weapon => weapon.icon), ...Object.keys(KI_DRAW).filter(id => id.startsWith('el-'))].map(id => () => kiImg(id));
// HTML에 넣는 그림(데이터 주소). 없는 것은 빈 글자
const kiUrls = new Map();
export function kiImg(id, el = null) {
  if (typeof document === 'undefined' || !KI_DRAW[id]) return '';
  const key = `${id}|${el || ''}`;
  let url = kiUrls.get(key);
  if (!url) {
    url = hsUrl(kiCanvas(id, el, 128));
    kiUrls.set(key, url);
  }
  return `<img class="kit-ic" src="${url}" alt="" draggable="false">`;
}
