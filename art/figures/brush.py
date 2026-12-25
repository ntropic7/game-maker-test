# 새로 그려 넣는 물건(망치 · 바늘 · 모자 …): 원화처럼 덩이마다 서너 톤의 붓자국과 먹선, 가장자리의 주황 빛 테를 넣는다
import numpy as np, cv2
hx = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
INK = hx('#190d0a'); RIM = hx('#f08a1e')
STEEL = ['#23262f', '#565d6e', '#97a1b4', '#e6edf6']; GOLD = ['#4a2608', '#a8681a', '#e9ab38', '#fff0a8']; WOOD = ['#2c160c', '#6a3c20', '#a86a38', '#e0a868']; SILVER = ['#3a3f62', '#8a93c4', '#d3dcf6', '#ffffff']
def noise(h, w, cell, seed):
    r = np.random.default_rng(seed).random((h // cell + 3, w // cell + 3)).astype(np.float32); return cv2.resize(r, (w + cell, h + cell), interpolation=cv2.INTER_CUBIC)[:h, :w] - 0.5
def smooth(pts, n=14, closed=True):  # 점들을 지나는 매끈한 줄. [x, y, 1]은 모서리
    P = [np.array(q[:2], np.float32) for q in pts]; K = [len(q) > 2 and q[2] for q in pts]; N = len(P); out = []
    for i in range(N if closed else N - 1):
        a, b = P[i], P[(i + 1) % N]; p0 = P[i - 1] if (closed or i) else a; p3 = P[(i + 2) % N] if (closed or i + 2 < N) else b
        t0 = (b - a) * 0.5 if K[i] else (b - p0) * 0.5; t1 = (b - a) * 0.5 if K[(i + 1) % N] else (p3 - a) * 0.5
        for j in range(n): t = j / n; out.append((2 * t ** 3 - 3 * t ** 2 + 1) * a + (t ** 3 - 2 * t ** 2 + t) * t0 + (-2 * t ** 3 + 3 * t ** 2) * b + (t ** 3 - t ** 2) * t1)
    if not closed: out.append(P[-1])
    return np.array(out)
def poly(h, w, pts):  # 가장자리가 고른 채움
    S = 4; m = np.zeros((h * S, w * S), np.uint8); cv2.fillPoly(m, [np.round(np.array(pts)[:, :2] * S + S / 2).astype(np.int32)], 255); return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
class Sheet:  # 투명한 종이 한 장. 위에 덩이를 차례로 얹는다
    def __init__(s, h, w): s.h, s.w = h, w; s.rgb = np.zeros((h, w, 3), np.float32); s.a = np.zeros((h, w), np.float32); s.seed = 7
    def over(s, rgb, a):
        a = np.clip(a, 0, 1); na = a + s.a * (1 - a); s.rgb = np.where(na[..., None] > 1e-5, (rgb * a[..., None] + s.rgb * (s.a * (1 - a))[..., None]) / np.maximum(na, 1e-5)[..., None], s.rgb); s.a = na
    def solid(s, m, ramp, bevel=14, light=(-0.55, -0.8), ink=7.0, rim=0.0, flat=0.0, grain=0.07, rimdir=(0.8, 0.5), gloss=0.0):
        # m = 채움(0~1). 가장자리에서 bevel만큼 둥글게 부푼 덩이로 보고 빛을 준다
        s.seed += 1; k = (m > 0.5).astype(np.uint8); d = cv2.distanceTransform(k, cv2.DIST_L2, 5); z = np.sqrt(np.clip(1 - (1 - np.clip(d / bevel, 0, 1)) ** 2, 0, 1)) * bevel; z = cv2.GaussianBlur(z, (0, 0), max(1.0, bevel * 0.16))
        gx, gy = cv2.Sobel(z, cv2.CV_32F, 1, 0) / 8, cv2.Sobel(z, cv2.CV_32F, 0, 1) / 8; nz = 1 / np.sqrt(1 + gx * gx + gy * gy); L = (-gx * light[0] * -1 - gy * light[1] * -1) * nz * -1 * -1
        lit = 0.52 + 0.46 * (gx * -light[0] * -1 + gy * -light[1] * -1) * nz * -1; lit = lit * (1 - flat) + 0.6 * flat
        v = lit + noise(s.h, s.w, 13, s.seed) * grain * 1.6 + noise(s.h, s.w, 4, s.seed + 50) * grain * 0.8
        q = np.array([0.0, 0.30, 0.52, 0.78]); c = np.stack([hx(x) for x in ramp]); soft = 0.045; new = np.repeat(c[0][None, None], s.h, 0).repeat(s.w, 1).copy()
        for i in range(1, 4): f = np.clip((v - q[i]) / soft * 0.5 + 0.5, 0, 1)[..., None]; new = new * (1 - f) + c[i] * f
        new = new * 0.72 + np.dstack([np.interp(np.clip(v, 0, 1), [0.05, 0.36, 0.6, 0.95], c[:, i]) for i in range(3)]) * 0.28
        if gloss: g = np.clip((lit - 0.8) / 0.12, 0, 1)[..., None] * gloss; new = new * (1 - g) + np.array([255, 252, 240]) * g
        if rim: e = np.clip(1.25 - d / 7, 0, 1) * np.clip((gx * -rimdir[0] + gy * -rimdir[1]) * nz * 1.6, 0, 1) * rim; new = new * (1 - e[..., None]) + RIM * e[..., None]
        s.over(new, m)
        if ink: o = np.clip(ink / 2 + 0.5 - np.abs(np.where(k > 0, d, 0) - 0.5) * (k > 0) - 99 * (k == 0), 0, 1); o = cv2.GaussianBlur(np.maximum(o, np.clip(m * (1 - m) * 4, 0, 1) * 0.7), (0, 0), 0.6); s.over(np.broadcast_to(INK, new.shape), o * np.clip(m * 1.4, 0, 1) * 0.95)
        return s
    def line(s, pts, color, width, taper=(1, 1), alpha=1.0):  # 붓으로 그은 줄: 양 끝 굵기 비
        P = np.array(pts, np.float32)[:, :2]; m = np.zeros((s.h * 2, s.w * 2), np.uint8); n = len(P)
        for i in range(n - 1): t = i / max(1, n - 2); k = width * (taper[0] * (1 - t) + taper[1] * t if t < 0 else min(1, min((t + 0.02) / 0.3 * (1 - taper[0]) + taper[0], (1.02 - t) / 0.3 * (1 - taper[1]) + taper[1]))); cv2.line(m, tuple(int(q) for q in np.round(P[i] * 2 * 16)), tuple(int(q) for q in np.round(P[i + 1] * 2 * 16)), 255, max(1, int(round(k * 2))), cv2.LINE_AA, 4)
        a = cv2.resize(m, (s.w, s.h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 * alpha; s.over(np.broadcast_to(hx(color), s.rgb.shape), a); return s
    def glow(s, x, y, r, color, alpha=0.8): yy, xx = np.mgrid[:s.h, :s.w]; d = np.hypot(xx - x, yy - y) / r; s.over(np.broadcast_to(hx(color), s.rgb.shape), np.clip(1 - d, 0, 1) ** 1.8 * alpha * (s.a > 0.4)); return s
    def shape(s, pts, ramp, curve=True, **o): return s.solid(poly(s.h, s.w, smooth(pts) if curve else pts), ramp, **o)
    def out(s): return np.dstack([np.clip(s.rgb, 0, 255), np.clip(s.a, 0, 1) * 255]).astype(np.uint8)
def turn(im, deg=0.0, scale=1.0, flip=False):  # 돌리고 키운다(잘리지 않게 판을 넓혀서)
    if flip: im = im[:, ::-1]
    h, w = im.shape[:2]; M = cv2.getRotationMatrix2D((w / 2, h / 2), deg, scale); c, s = abs(M[0, 0]), abs(M[0, 1]); W, H = int(h * s + w * c + 4), int(h * c + w * s + 4); M[0, 2] += W / 2 - w / 2; M[1, 2] += H / 2 - h / 2
    p = im.astype(np.float32); p[..., :3] *= p[..., 3:] / 255; p = cv2.warpAffine(p, M, (W, H), flags=cv2.INTER_AREA if scale < 0.6 else cv2.INTER_CUBIC); a = np.clip(p[..., 3:], 0, 255); return np.dstack([np.where(a > 0.5, p[..., :3] / np.maximum(a, 0.5) * 255, 0).clip(0, 255), a]).astype(np.uint8)
def put(base, im, x, y):  # im의 가운데를 (x, y)에 얹는다
    h, w = im.shape[:2]; x0, y0 = int(round(x - w / 2)), int(round(y - h / 2)); H, W = base.shape[:2]; a0, b0, a1, b1 = max(0, x0), max(0, y0), min(W, x0 + w), min(H, y0 + h)
    if a1 <= a0 or b1 <= b0: return base
    s = im[b0 - y0:b1 - y0, a0 - x0:a1 - x0].astype(np.float32); d = base[b0:b1, a0:a1].astype(np.float32); sa = s[..., 3:] / 255; da = d[..., 3:] / 255; na = sa + da * (1 - sa); rgb = np.where(na > 1e-4, (s[..., :3] * sa + d[..., :3] * da * (1 - sa)) / np.maximum(na, 1e-4), 0)
    base[b0:b1, a0:a1] = np.dstack([rgb, na * 255]).clip(0, 255).astype(np.uint8); return base
def pad(im, l=0, t=0, r=0, b=0): return np.pad(im, ((t, b), (l, r), (0, 0)))
