// v0.40 보스 자리의 창: 내 무기의 빛이 보스를 덮어도 몸과 몸짓이 비쳐 보인다. 설계 docs/design/afterlight-v040-clear-eyes.md §2
// 각성한 무기 서른일곱을 시험장에서 재 보니 절반 가까이가 제 빛으로 보스를 덮어, 보스가 무엇을 하려는지 보이지 않는 때가 절반이 넘었다.
// 무기마다 이펙트를 줄이면 쏘는 맛도 준다. 그래서 내 이펙트를 그리기 바로 전의 보스 자리를 떠 두었다가, 다 그린 뒤 그 자리에만 반쯤 겹친다:
// 폭발은 그대로 크고, 보스의 몸 위에서만 비쳐 보인다(주인공과 줄은 renderer.drawCaravanTop이 같은 까닭으로 다시 그린다)
import { aimBodyOf } from './aimFx.js';

const BP_THROUGH = 0.52; // 비쳐 보이는 정도(1 = 이펙트가 보스 위에 전혀 안 그려진다)
const BP_EDGE = 1.05; // 몸 상자보다 이만큼 크게 떠서 가장자리를 흐린다

export function createBossPane({ ctx, camera }) {
  const pane = document.createElement('canvas');
  const g = pane.getContext('2d');
  let mask = null;
  let at = null; // 떠 둔 자리(화면 픽셀)

  // 가운데는 꽉 차고 가장자리로 갈수록 사라지는 타원
  function soft() {
    if (mask) return mask;
    mask = document.createElement('canvas');
    mask.width = mask.height = 96;
    const m = mask.getContext('2d');
    const grad = m.createRadialGradient(48, 48, 0, 48, 48, 48);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.58, 'rgba(0,0,0,1)');
    grad.addColorStop(0.82, 'rgba(0,0,0,0.52)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    m.fillStyle = grad;
    m.fillRect(0, 0, 96, 96);
    return mask;
  }

  // 내 이펙트를 그리기 바로 전에
  function grab(boss, pixelRatio) {
    at = null;
    if (!boss || boss.dead || boss.airborne || boss.state === 'enter' || boss.state === 'dead') return;
    const { half, top, bottom } = aimBodyOf(boss);
    const scale = camera.zoom * pixelRatio;
    const w = Math.ceil(half * 2 * BP_EDGE * scale);
    const h = Math.ceil((bottom - top) * BP_EDGE * scale);
    const x = Math.round((camera.viewW / 2 - camera.x + camera.offsetX + boss.x) * scale - w / 2);
    const y = Math.round((camera.viewH / 2 - camera.y + camera.offsetY + boss.y + (top + bottom) / 2) * scale - h / 2);
    const { canvas } = ctx;
    if (x > canvas.width || y > canvas.height || x + w < 0 || y + h < 0) return;
    if (pane.width < w || pane.height < h) {
      pane.width = Math.max(pane.width, w);
      pane.height = Math.max(pane.height, h);
    }
    g.globalCompositeOperation = 'copy';
    g.drawImage(canvas, x, y, w, h, 0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(soft(), 0, 0, w, h);
    at = { x, y, w, h };
  }

  // 내 이펙트를 다 그린 뒤에(숫자 · 적의 탄 · 예고는 이보다 위)
  function put() {
    if (!at) return;
    const { x, y, w, h } = at;
    at = null;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = BP_THROUGH;
    ctx.drawImage(pane, 0, 0, w, h, x, y, w, h);
    ctx.restore();
  }

  return { grab, put };
}
