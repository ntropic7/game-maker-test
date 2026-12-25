# 감은 눈: 눈 자리를 볼의 살빛으로 덮고 속눈썹 한 줄을 긋는다. EYES = 원화마다 두 눈의 칸(왼쪽, 위, 오른쪽, 아래). lady는 뒤집은 뒤의 자리
import numpy as np, cv2
from brush import Sheet, smooth
EYES = {'pio': [(348, 214, 395, 267), (425, 211, 460, 257)], 'lady': [(217, 192, 265, 238), (292, 193, 325, 235)], 'smith': [(204, 187, 255, 237), (289, 184, 323, 231)], 'scout': [(293, 163, 338, 210), (362, 160, 397, 205)]}
def shut_eyes(im, eyes, ink='#2c120e', width=6.6):
    out = im.astype(np.float32).copy(); H, W = im.shape[:2]; s = Sheet(H, W); yy, xx = np.mgrid[:H, :W].astype(np.float32); L = cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2LAB)[..., 0]
    for i, (x0, y0, x1, y1) in enumerate(eyes):
        w, h = x1 - x0, y1 - y0; cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; band = np.zeros((H, W), bool); band[y1 + 2:y1 + 12, x0 + 4:x1 - 4] = True; band &= L > 130; skin = np.median(im[..., :3][band], 0) if band.any() else np.array([250, 186, 134])
        d = (np.abs((xx - cx) / (w / 2 + 3)) ** 2.6 + np.abs((yy - cy) / (h / 2 + 2)) ** 2.6) ** (1 / 2.6); a = np.clip((1 - d) * w * .16, 0, 1)[..., None]; tone = skin * (1 - .13 * np.clip((cy + h * .2 - yy) / h, 0, .75)[..., None]); out[..., :3] = out[..., :3] * (1 - a) + tone * a
        y = y0 + h * .66; side = -1 if i == 0 else 1; e = x0 if i == 0 else x1; s.line(smooth([(x0 + 1, y - h * .07), (x0 + w * .3, y + h * .10), (x0 + w * .7, y + h * .10), (x1 - 1, y - h * .07)], closed=False), ink, width, (.5, .5)); s.line([(e - side * 3, y - h * .03), (e + side * 5, y + h * .05)], ink, width * .6, (1, .4))
    o = s.out(); a = o[..., 3:].astype(np.float32) / 255; out[..., :3] = out[..., :3] * (1 - a) + o[..., :3] * a; return out.clip(0, 255).astype(np.uint8)
