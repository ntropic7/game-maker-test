# 원화(깃 기록 83c6074에 있는 9월 캐릭터 시트)에서 네 사람을 오려 두 배로 키운 RGBA로 돌려준다
# 시트의 체크무늬는 비치는 바탕이 아니라 그려진 무늬라서 직접 지운다
import io, subprocess, os
import numpy as np, cv2
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = '83c6074:assets/art/afterlight/character-atlas-v1.png'
BOX = {'pio': (28, 118, 388, 592), 'lady': (388, 118, 632, 592), 'smith': (636, 118, 882, 592), 'scout': (912, 150, 1246, 592)}
Z = 2  # 다듬는 동안의 배율
def sheet():
    return np.asarray(Image.open(io.BytesIO(subprocess.run(['git', '-C', ROOT, 'show', SRC], capture_output=True, check=True).stdout)).convert('RGB')).astype(np.float32)
def alpha(im):
    mx, mn = im.max(2), im.min(2)
    light = ((mn > 206) & (mx - mn < 13)).astype(np.uint8)
    n, lab, st, _ = cv2.connectedComponentsWithStats(light, connectivity=4)
    rim = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    bg = np.isin(lab, list(rim))
    near = cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=16).astype(bool)
    for i in range(1, n):  # 머리카락 · 팔 · 밧줄 사이에 갇힌 바탕
        if i in rim or st[i, 4] < 5: continue
        m = lab == i
        if st[i, 4] > 60 and np.std(mn[m]) > 4.5: bg |= m
        elif (near & m).any() and np.median(mx[m] - mn[m]) < 7 and np.median(mn[m]) > 224: bg |= m
    a = np.ones(bg.shape, np.float32); a[bg] = 0
    edge = cv2.dilate(bg.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=2).astype(bool) & ~bg
    a[edge] = np.clip((246 - mn[edge]) / 150, 0, 1)
    col = im.copy(); m = edge & (a > 0.03); q = a[m][:, None]
    col[m] = np.clip((im[m] - (1 - q) * 246) / q, 0, 255)
    return col, a
def bleed(col, a, it=6):  # 투명한 자리에 가장자리 색을 번지게 둔다(키울 때 흰 테가 생기지 않는다)
    c = col * (a > 0.5)[..., None]; w = (a > 0.5).astype(np.float32); base = c.copy(); bw = w.copy()
    for _ in range(it):
        c = cv2.blur(c, (5, 5)); w = cv2.blur(w, (5, 5)); f = np.where(w[..., None] > 1e-4, c / np.maximum(w, 1e-4)[..., None], 0)
        fill = (bw < 0.5) & (w > 1e-4); base[fill] = f[fill]; bw[fill] = 1; c = base * bw[..., None]; w = bw.copy()
    return base
def cut(name, im=None, ca=None):
    if ca is None: ca = alpha(sheet() if im is None else im)
    x0, y0, x1, y1 = BOX[name]; col, a = ca[0][y0:y1, x0:x1], ca[1][y0:y1, x0:x1]
    n, lab, st, _ = cv2.connectedComponentsWithStats((a > 0.2).astype(np.uint8), connectivity=8)
    keep = lab == (1 + np.argmax(st[1:, 4])); a = np.where(cv2.dilate(keep.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0, a, 0)
    ys, xs = np.where(a > 0.05); b = (max(0, ys.min() - 4), ys.max() + 5, max(0, xs.min() - 4), xs.max() + 5)
    col = cv2.bilateralFilter(bleed(col, a).astype(np.float32), 7, 16, 2.2)  # 원화에 깔린 잔 격자 무늬를 눌러 준다(색을 갈아입히면 도드라진다)
    col, a = col[b[0]:b[1], b[2]:b[3]], a[b[0]:b[1], b[2]:b[3]]
    h, w = a.shape; size = (w * Z, h * Z)
    C = cv2.resize(col, size, interpolation=cv2.INTER_LANCZOS4); A = cv2.resize(a, size, interpolation=cv2.INTER_CUBIC)
    soft = cv2.GaussianBlur(C, (0, 0), 1.6); C = np.clip(C + (C - soft) * 0.55, 0, 255); A = np.clip((A - 0.5) * 1.5 + 0.5, 0, 1)
    return np.dstack([C, A * 255]).astype(np.uint8)
if __name__ == '__main__':
    import sys
    out = sys.argv[1]; ca = alpha(sheet())
    for k in BOX:
        im = cut(k, ca=ca); np.save(f'{out}/{k}.npy', im); print(k, im.shape)
        bg = Image.new('RGBA', (im.shape[1], im.shape[0]), '#ff5ad0'); bg.alpha_composite(Image.fromarray(im, 'RGBA')); bg.convert('RGB').save(f'{out}/{k}.png')
