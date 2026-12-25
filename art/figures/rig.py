# 관절 넣기: 오려 낸 부위(층)를 뼈에 매달아 자세마다 매끈하게 휘어 그린다
# 좌표는 모두 두 배로 키운 원화의 점(오른쪽이 앞). 각도는 앞으로 내미는 쪽이 +(다리는 앞으로, 윗몸은 뒤로)
import numpy as np, cv2
from numba import njit
from scipy.ndimage import distance_transform_edt
from brush import poly, INK
ease = lambda t: t * t * (3 - 2 * t)
@njit(cache=True, fastmath=True)
def raster(dst, src, VX, VY, on, c, ox, oy):  # 바둑판으로 나눈 층을 옮긴 꼭짓점대로 그린다(dst · src = 알파를 곱해 둔 색)
    H, W = dst.shape[:2]; h, w = src.shape[:2]
    for j in range(on.shape[0]):
        for i in range(on.shape[1]):
            if not on[j, i]: continue
            for k in range(2):
                if k == 0: a, b, e = (j, i), (j, i + 1), (j + 1, i)
                else: a, b, e = (j + 1, i + 1), (j + 1, i), (j, i + 1)
                x0, y0, x1, y1, x2, y2 = VX[a], VY[a], VX[b], VY[b], VX[e], VY[e]; D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
                if abs(D) < 1e-9: continue
                D = 1.0 / D
                for y in range(max(0, int(np.floor(min(y0, y1, y2) - 0.5))), min(H, int(np.ceil(max(y0, y1, y2) + 0.5)))):
                    for x in range(max(0, int(np.floor(min(x0, x1, x2) - 0.5))), min(W, int(np.ceil(max(x0, x1, x2) + 0.5)))):
                        px, py = x + 0.5 - x0, y + 0.5 - y0; u = (px * (y2 - y0) - (x2 - x0) * py) * D; v = ((x1 - x0) * py - px * (y1 - y0)) * D
                        if u < -1e-4 or v < -1e-4 or u + v > 1.0001: continue
                        sx = (a[1] + u * (b[1] - a[1]) + v * (e[1] - a[1])) * c - 0.5; sy = (a[0] + u * (b[0] - a[0]) + v * (e[0] - a[0])) * c - 0.5
                        ix, iy = int(np.floor(sx)), int(np.floor(sy)); fx, fy = sx - ix, sy - iy; ix0, iy0, ix1, iy1 = min(max(ix, 0), w - 1), min(max(iy, 0), h - 1), min(max(ix + 1, 0), w - 1), min(max(iy + 1, 0), h - 1)
                        al = (src[iy0, ix0, 3] * (1 - fx) + src[iy0, ix1, 3] * fx) * (1 - fy) + (src[iy1, ix0, 3] * (1 - fx) + src[iy1, ix1, 3] * fx) * fy
                        if al >= dst[y, x, 3] - 0.03:
                            for q in range(4): dst[y, x, q] = (src[iy0, ix0, q] * (1 - fx) + src[iy0, ix1, q] * fx) * (1 - fy) + (src[iy1, ix0, q] * (1 - fx) + src[iy1, ix1, q] * fx) * fy
def pre(im): f = im.astype(np.float32) / 255; f[..., :3] *= f[..., 3:]; return f
def post(p): a = p[..., 3:]; return np.dstack([np.where(a > 1e-3, p[..., :3] / np.maximum(a, 1e-3), 0), a]).clip(0, 1) * 255
class Layer:  # im = 0~255 RGBA, at = 왼쪽 위의 자리, bind = 뼈 이름 또는 [(뼈, 몫 함수(x, y))]
    C = 10
    def __init__(s, im, bind, at=(0, 0), dark=1.0):
        a = im[..., 3] > 2; ys, xs = np.where(a.any(1))[0], np.where(a.any(0))[0]
        if not len(ys): im = im[:4, :4]; ys = xs = np.array([0, 3])
        y0, y1, x0, x1 = max(0, ys[0] - 2), ys[-1] + 3, max(0, xs[0] - 2), xs[-1] + 3; s.im = pre(im[y0:y1, x0:x1]); s.im[..., :3] *= dark; s.at = (at[0] + x0, at[1] + y0); s.bind = [(bind, None)] if isinstance(bind, str) else bind; s.cache = {}
    def on(s, bind):  # 같은 그림을 다른 뼈에
        q = Layer.__new__(Layer); q.im, q.at, q.bind, q.cache = s.im, s.at, [(bind, None)] if isinstance(bind, str) else bind, {}; return q
    def grid(s, z):  # z = 원화 점 하나가 차지하는 그림 점
        if z not in s.cache:
            im = s.im if z > 0.75 else cv2.resize(s.im, (max(2, round(s.im.shape[1] * z)), max(2, round(s.im.shape[0] * z))), interpolation=cv2.INTER_AREA); h, w = im.shape[:2]; c = max(3, int(round(s.C * (z if z <= 0.75 else 1)))); q = z if z <= 0.75 else 1.0
            ny, nx = -(-h // c), -(-w // c); on = np.array([[im[j * c:j * c + c + 1, i * c:i * c + c + 1, 3].max() > 0.004 for i in range(nx)] for j in range(ny)]); gx, gy = np.meshgrid(np.arange(nx + 1) * c / q + s.at[0], np.arange(ny + 1) * c / q + s.at[1])
            ws = [np.ones_like(gx) if f is None else f(gx, gy) for _, f in s.bind]; t = np.maximum(sum(ws), 1e-6); s.cache[z] = (im, c, on, gx, gy, [w / t for w in ws])
        return s.cache[z]
    def draw(s, out, M, z, X0, Y0):
        im, c, on, gx, gy, ws = s.grid(z); vx = np.zeros_like(gx, np.float64); vy = np.zeros_like(vx)
        for (b, _), w in zip(s.bind, ws): m = M[b]; vx += w * (m[0, 0] * gx + m[0, 1] * gy + m[0, 2]); vy += w * (m[1, 0] * gx + m[1, 1] * gy + m[1, 2])
        t = np.zeros_like(out); raster(t, im, (vx - X0) * z, (vy - Y0) * z, on, c, 0, 0); out *= 1 - t[..., 3:]; out += t
def bones(tree, P):  # tree = 이름: (부모, 축 x, 축 y) · P = 이름: dict(r=도, x, y, sx, sy, k=기울임)
    M = {None: np.eye(3)}
    for n, (up, px, py) in tree.items():
        q = P.get(n, {}); t = np.radians(q.get('r', 0)); c, s = np.cos(t), np.sin(t); R = np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]); S = np.array([[q.get('sx', 1), q.get('k', 0), 0], [0, q.get('sy', 1), 0], [0, 0, 1]])
        T = np.array([[1, 0, px + q.get('x', 0)], [0, 1, py + q.get('y', 0)], [0, 0, 1]]); B = np.array([[1, 0, -px], [0, 1, -py], [0, 0, 1.0]]); M[n] = M[up] @ T @ R @ S @ B
    return M
def span(a, b):  # a에서 b로 가며 0 → 1 (뼈 두 개를 매끈하게 잇는 몫)
    (x0, y0), (x1, y1) = a, b; d = (x1 - x0) ** 2 + (y1 - y0) ** 2; return lambda x, y: ease(np.clip(((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / d, 0, 1))
inv = lambda f: (lambda x, y: 1 - f(x, y))
both = lambda f, g: (lambda x, y: f(x, y) * g(x, y))
class Doll:  # 칠이 끝난 사람(Fig)에서 층을 떼어 낸다
    def __init__(s, f): s.f = f; s.im = f.out(); s.H, s.W = f.H, f.W; s.used = np.zeros((s.H, s.W), bool)
    def mask(s, names, inside=None, outside=None):
        names = names.split() if isinstance(names, str) else names; m = np.isin(s.f.lab, [s.f.names.index(n) + 1 for n in names]) if names else np.ones((s.H, s.W), bool)
        if inside is not None: m &= poly(s.H, s.W, inside) > 0.5
        if outside is not None: m &= ~(poly(s.H, s.W, outside) > 0.5)
        return m
    def take(s, m, grow=0, under=None, core=9, soft=0.7, fill=None):  # under = 위에 덮이는 자리: 그 밑으로 grow만큼 색을 이어 둔다(움직여도 구멍이 나지 않는다)
        k = m.astype(np.uint8); a = np.minimum(cv2.GaussianBlur(cv2.dilate(k, np.ones((3, 3), np.uint8)).astype(np.float32), (0, 0), soft), 1) * s.im[..., 3] / 255.; rgb = s.im[..., :3].astype(np.float32)
        if grow and under is not None:
            d = distance_transform_edt(~m); e = (d <= grow) & under & ~m; q = cv2.erode(k, np.ones((core, core), np.uint8)) > 0; q = q if q.any() else m
            idx = distance_transform_edt(~q, return_distances=False, return_indices=True); near = cv2.GaussianBlur(rgb[idx[0], idx[1]], (0, 0), 3); near = near if fill is None else np.array([int(fill[i:i + 2], 16) for i in (1, 3, 5)], np.float32); rgb = np.where(e[..., None], near, rgb); a = np.where(e, 1.0, a)
        return np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)
def keys(p, table):  # 한 바퀴(0~1)의 열쇠 자세를 매끈하게 잇는다
    t = np.array([q[0] for q in table]); v = np.array([q[1:] for q in table], float); n = len(t); p = p % 1; i = int(np.searchsorted(t, p, 'right') - 1); j = (i + 1) % n; t1 = t[j] + (j == 0); u = (p - t[i]) / (t1 - t[i]); h = i - 1; k = (j + 1) % n
    th = t[h] - (h < 0); tk = t[k] + (1 if k <= i and t[k] < t1 else 0); m0 = (v[j] - v[h]) / (t1 - th); m1 = (v[k] - v[i]) / (tk - t[i]); d = t1 - t[i]; return (2 * u ** 3 - 3 * u ** 2 + 1) * v[i] + (u ** 3 - 2 * u ** 2 + u) * d * m0 + (-2 * u ** 3 + 3 * u ** 2) * v[j] + (u ** 3 - u ** 2) * d * m1
# 뛰는 다리 한 짝: [때, 허벅지, 정강이, 발]. 0 = 앞발이 닿는 순간, LIFT에서 땅을 차고 뜬다(두 발이 다 뜨는 때가 한 걸음의 1/3)
LIFT = .34
RUN = [[0, 36, -20, 2], [.1, 20, -40, 18], [.22, -10, -26, 14], [.34, -40, -14, -30], [.45, -38, -58, -34], [.57, -10, -112, -22], [.69, 34, -112, -8], [.8, 64, -84, 4], [.91, 58, -40, 8]]
# 걷는 다리: 한 발은 늘 땅에 있다(줄에 선 주민이 천천히 갈 때)
def shut(a, w=1.0):  # 바깥에 먹선 한 겹(판에서 몹과 같은 굵기로 또렷하게)
    n = int(np.ceil(w)) + 1; k = np.zeros((2 * n + 1,) * 2, np.float32); yy, xx = np.mgrid[-n:n + 1, -n:n + 1]; k = np.clip(w + 0.5 - np.hypot(xx, yy), 0, 1); return cv2.dilate(a, (k > 0.35).astype(np.uint8))
def inked(p, w):  # p = 알파를 곱한 색
    if w <= 0: return p
    g = cv2.GaussianBlur(shut(p[..., 3].copy(), w), (0, 0), 0.7); g = np.clip(g * 1.25, 0, 1); a = p[..., 3]; na = np.maximum(a, g); return np.dstack([p[..., :3] + (INK / 255) * (na - a)[..., None], na])
def flip(im, axis): return im[:, ::-1], (2 * axis - im.shape[1], 0)  # 세로축 axis로 뒤집은 그림과 놓을 자리
def low(M, pts):  # 옮긴 발바닥의 가장 낮은 자리
    return max((M[b] @ np.array([x, y, 1.0]))[1] for b, x, y in pts)
class Actor:  # 층 목록 + 뼈 + 자세
    def __init__(s, tree, ground, foot, px): s.tree, s.ground, s.foot, s.px = tree, ground, foot, px; s.layers = {}  # foot = 발밑 가운데 x, px = 그림 단위 하나의 점 수
    def add(s, name, im, bind, at=(0, 0), dark=1.0): s.layers[name] = Layer(im, bind, at, dark)
    def plain(s, keep=('head', 'headS'), r=7, soft=3):  # 판에 쓸 단순한 그림: 가는 먹선을 메워 색 덩이만 남긴다(얼굴은 조금만)
        A = Actor(s.tree, s.ground, s.foot, s.px); A.__dict__.update({k: v for k, v in s.__dict__.items() if k != 'layers'}); A.layers = {}
        for n, l in s.layers.items():
            q = l.on(l.bind); d = soft if n in keep else r; a = l.im[..., 3:]; c = np.where(a > .02, l.im[..., :3] / np.maximum(a, .02), 0).astype(np.float32); k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (d, d)); m = cv2.morphologyEx(c, cv2.MORPH_CLOSE, k); q.im = np.dstack([(c * .25 + m * .75) * a, a]).astype(np.float32); A.layers[n] = q
        return A
    def frame(s, order, P, box, k, ink=0.0, over=1):  # box = 그림 단위의 칸(왼쪽, 위, 오른쪽, 아래), k = 그림 단위 하나의 결과 점 수
        z = k * over / s.px; X0, Y0 = s.foot + box[0] * s.px, s.ground + box[1] * s.px; W, H = int(round((box[2] - box[0]) * k)) * over, int(round((box[3] - box[1]) * k)) * over; M = bones(s.tree, P); out = np.zeros((H, W, 4), np.float32)
        for n in order: s.layers[n].draw(out, M, z, X0, Y0)
        out = inked(out, ink * k * over); return (cv2.resize(out, (W // over, H // over), interpolation=cv2.INTER_AREA) if over > 1 else out), M
S = lambda t, a=0.0: np.sin(2 * np.pi * (t + a))
def leg(n, hip, knee, ankle):  # 골반 → 허벅지 → 정강이 → 발
    a, b, c = span((hip[0], hip[1] - 26), (hip[0], hip[1] + 34)), span((knee[0], knee[1] - 26), (knee[0], knee[1] + 26)), span((ankle[0], ankle[1] - 14), (ankle[0], ankle[1] + 14)); return [('hip', inv(a)), ('th' + n, both(a, inv(b))), ('sh' + n, both(b, inv(c))), ('ft' + n, c)]
def limb(n, hip, knee, ankle): return {'th' + n: ('hip', *hip), 'sh' + n: ('th' + n, *knee), 'ft' + n: ('sh' + n, *ankle)}
def stride(A, P, p, soles, tall=1.0, hop=30, reach=1.0, table=RUN, lift=LIFT, legs='12'):  # 두 다리를 놓는다. 디딘 발은 땅에 붙어 있고(몸이 눌렸다 펴진다), 차고 나가면 몸이 떠서 다음 발로 내려온다
    def pose(p):
        Q = dict(P); Q.pop('root', None)
        for i, q in ((legs[0], keys(p, table)), (legs[1], keys(p + .5, table))): Q['th' + i] = dict(r=q[0] * reach, sy=tall); Q['sh' + i] = dict(r=q[1] * reach, sy=tall); Q['ft' + i] = dict(r=q[2])
        return Q
    foot = lambda i: [q for q in soles if q[0] == 'ft' + i]
    def plant(p, i): M = bones(A.tree, pose(p)); q = foot(i); m = sum(np.array([x, y, 1.0]) for _, x, y in q) / len(q); return low(M, q), (M['ft' + i] @ m)[0]  # 디딘 발의 가장 낮은 자리 · 발 가운데 x
    p = p % 1; h = p % .5; i, j = (legs[0], legs[1]) if p < .5 else (legs[1], legs[0]); p0 = p - h; y0, x0 = plant(p0, i); y1, x1 = plant(p0 + lift, i); A.span = (x0 - x1) / lift / A.px  # 한 바퀴에 나아가는 거리(그림 단위)
    if h < lift: y, x = plant(p, i); rx = x0 - (x0 - x1) * h / lift - x; ry = A.ground - y
    else: u = (h - lift) / (.5 - lift); y2, _ = plant(p0 + .5, j); rx = 0; ry = A.ground - (y1 + (y2 - y1) * u) - hop * 4 * u * (1 - u); ry = min(ry, A.ground - low(bones(A.tree, pose(p)), soles))
    Q = pose(p); Q['root'] = dict(x=rx, y=ry); P.update(Q); return P
def sheet(frames, path, col=6, bg='#3f6b52'):
    from PIL import Image
    h, w = frames[0].shape[:2]; S_ = Image.new('RGBA', (w * col, h * -(-len(frames) // col)), bg)
    for i, f in enumerate(frames): S_.alpha_composite(Image.fromarray(post(f).astype(np.uint8), 'RGBA'), ((i % col) * w, (i // col) * h))
    S_.convert('RGB').save(path); print(path, S_.size)
