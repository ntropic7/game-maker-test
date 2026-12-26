# 조종하는 세 사람: 피오(원화 그대로 + 밝게) · 다올(보자기 쓴 여인을 달빛 재봉사로) · 도담(정비공을 대장장이로)
import numpy as np, cv2
from paint import Fig, hx
from brush import *
import props
TEAL = ['#0a2c3a', '#128086', '#3fcabc', '#c2fff0']; PLUM = ['#24124a', '#5a33a8', '#8f60e0', '#dcc4ff']; NIGHT = ['#1a1140', '#3a2b8c', '#5e4fc4', '#a59cf2']
def moon(r=70, ramp=GOLD, open_to=40):  # 초승달. open_to = 벌어진 쪽(도)
    n = int(r * 2.5); c = n / 2; t = np.linspace(0, 2 * np.pi, 90)[:-1]; o = np.radians(open_to); q = (c + np.cos(o) * r * .42, c - np.sin(o) * r * .42)
    m = poly(n, n, np.c_[c + r * np.cos(t), c + r * np.sin(t)]) * (1 - poly(n, n, np.c_[q[0] + r * .82 * np.cos(t), q[1] + r * .82 * np.sin(t)])); s = Sheet(n, n); return s.solid(m, ramp, bevel=r * .2, gloss=.35, rim=.3).out()
def edge(im, w=4):  # 물건 바깥에 먹선 한 겹
    im = pad(im, 8, 8, 8, 8); a = im[..., 3].astype(np.float32) / 255; g = cv2.GaussianBlur(cv2.dilate(a, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * w + 1, 2 * w + 1))), (0, 0), .8); na = np.maximum(a, g); rgb = (im[..., :3] * a[..., None] + INK * (na - a)[..., None]) / np.maximum(na, 1e-4)[..., None]; return np.dstack([rgb, na * 255]).clip(0, 255).astype(np.uint8)
GUARD = ['#5a1010', '#c8341e', '#f4694a', '#ffc09a']
RUBBER = ['#9a5c08', '#f2b41e', '#ffe054', '#fffad0']; PADDED = ['#7a5a44', '#cdb08c', '#fff0d6', '#ffffff']  # 장비: 노란 장화 · 크림색 패딩
def padded(f, names, step=46, tilt=.12):  # 솜을 넣고 누빈 옷: 가로로 박은 줄 사이가 부풀어 오른다
    f.ramp(names, PADDED, rim=.3); k = f.m(*names)[..., None]; yy, xx = np.mgrid[:f.H, :f.W]; t = ((yy + tilt * xx) / step) % 1; puff = np.interp(t, [0, .07, .2, .6, .86, 1], [.5, .56, 1.0, 1.05, .9, .5]); f.rgb = f.rgb * (1 - k) + (f.rgb * puff[..., None]).clip(0, 255) * k; return f
def pio(src, look=''):  # look: C = 은하수 망토, G = 보호막 목도리
    f = Fig('pio', src)
    f.ramp('hair', ['#2a0f0a', '#7c3214', '#c9642a', '#ffb468'], rim=0.5).ramp('scarf', ['#5a1e0a', '#c8561a', '#ff962e', '#ffd98a'], rim=0.3)
    f.ramp('pants', ['#2a1a16', '#6e4a34', '#a87c54', '#dcb486'], rim=0.8).lift('cape', 1.18, 0.88, 1.08).lift(['boot', 'glove', 'leather', 'cuff', 'shirt'], 1.16, 0.88)
    if look == 'G': f.ramp('scarf', GUARD, rim=0.3)
    if look == 'B': f.ramp('boot', RUBBER, rim=.3, gamma=.72)
    if look == 'V': padded(f, ['cape', 'knot']).ramp('trim', ['#5a1e0a', '#c8561a', '#ff962e', '#ffd98a'], rim=.3)
    if look == 'C': night(f, ['cape', 'knot'], ['trim'])
    return f
def night(f, cloth, trim):  # 밤하늘 천: 남보라 바탕에 별, 끝단은 금빛
    f.ramp(cloth, ['#0c0a30', '#2c2280', '#5a4ad0', '#b4a8ff'], rim=0.5).ramp(trim, ['#5a3408', '#c88a22', '#ffd860', '#fff8cc'], rim=0.3); m = f.m(*cloth, soft=0) > 0; m = cv2.erode(m.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0; ys, xs = np.where(m); r = np.random.default_rng(5); yy, xx = np.mgrid[:f.H, :f.W]
    for i in r.choice(len(ys), 46, replace=False):
        q = r.choice([2.6, 3.4, 5.2], p=[.5, .33, .17]); d = np.hypot(yy - ys[i], xx - xs[i]); a = (np.clip(q - d + .5, 0, 1) + np.clip(1 - d / (q * 3), 0, 1) ** 2 * .45).clip(0, 1)[..., None] * m[..., None]; f.rgb = f.rgb * (1 - a) + np.array([255, 250, 215]) * a
def daol(src, look=''):  # 원화는 왼쪽을 본다: 색을 다 칠한 뒤 뒤집는다
    f = Fig('lady', src)
    f.ramp('hair', ['#1d1238', '#6250a6', '#a592e2', '#e4daff', '#ffffff'], rim=0.4, gamma=0.74).ramp('kerchief', ['#08303c', '#0f7480', '#34b8ae', '#b4f6ea'], rim=0.7).ramp('tail', TEAL).ramp('eye', ['#160a30', '#4a2f9c', '#9a7cf0', '#ffffff'], rim=0)
    f.ramp('collar', TEAL, rim=0.7).ramp('sleeve', TEAL, rim=0.7).ramp('skirt', TEAL, rim=0.7).ramp('top', PLUM, rim=0.75).ramp('apron', PLUM, rim=0.75).ramp('bag', NIGHT, rim=0.7)
    if look == 'G': f.ramp('collar', GUARD, rim=0.6)
    if look == 'V': padded(f, ['top', 'sleeve'], 40)
    k = f.m('cross', soft=1.2)[..., None]; f.rgb = f.rgb * (1 - k) + hx('#5e4fc4') * k; f.lift(['leather', 'boot'], 1.18, 0.86)
    if look == 'B': f.ramp('boot', RUBBER, rim=.3, gamma=.72)
    return f
def dodam(src, look=''):  # look: A = 불꽃 요새 갑옷
    f = Fig('smith', src)
    f.ramp('hair', ['#140a0c', '#3a2220', '#6a4432', '#b07c54'], rim=0.3).ramp('shirt', ['#101a36', '#2b4a80', '#5587c4', '#bfe0ff'], rim=0.8)
    f.ramp(['bib', 'pants'], ['#2a120a', '#8a4420', '#cf7a36', '#ffc478'], rim=0.8).ramp('cuff', ['#3a2012', '#a8683a', '#e8b070', '#ffe6b8'], rim=0.8).lift(['glove', 'boot'], 1.22, 0.85).lift('belt', 1.14, 0.9)
    if look == 'B': f.ramp('boot', RUBBER, rim=.3, gamma=.72)
    if look == 'V': padded(f, ['shirt', 'bib'], 42)
    if look == 'A': f.ramp(['bib', 'cuff'], ['#4a2606', '#c07c18', '#ffc93e', '#fff6c4'], rim=0.4).ramp(['glove', 'boot'], ['#3a1a08', '#a05a14', '#f0a62c', '#ffeaa0'], rim=0.6).ramp('shirt', ['#1a1020', '#5a2430', '#a8483a', '#ffb088'], rim=0.7).ramp('pants', ['#1c1214', '#4a2c2a', '#7c4a3c', '#c88c68'], rim=0.7)
    return f
def ring(im, w=3.4, k=0.8):  # 바깥 테두리를 고르게 어둡게(색을 갈아입힌 천의 밝은 가장자리를 눌러 준다)
    a = (im[..., 3] > 110).astype(np.uint8); d = cv2.distanceTransform(a, cv2.DIST_L2, 5); e = (np.clip((w - d) / 1.6 + 0.5, 0, 1) * k)[..., None]; o = im.copy(); o[..., :3] = im[..., :3] * (1 - e) + INK * e; return o
def bare_dodam(f):  # 렌치를 치운 몸: 가려져 있던 허리춤은 오른쪽 주머니를 옮겨 메운다
    im = f.out(); src = im.copy(); w = f.m('wrench', soft=0) > 0; yy, xx = np.mgrid[:f.H, :f.W]; w = cv2.dilate(w.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0; w &= ~((f.m('glove', soft=0) > 0) & (yy > 338) & (yy < 446) & (xx < 146))
    body = poly(f.H, f.W, [(150, 380), (150, 430), (136, 470), (122, 500), (128, 545), (215, 545), (215, 380)]) > 0.5; out = w & ~body; im[out, 3] = 0; inn = w & body
    def clone(m, dx, dy): q = np.roll(src, (dy, dx), (0, 1)); im[m] = q[m]
    clone(inn & (yy < 452), -166, 6); clone(inn & (yy >= 452), -150, 12); bad = inn & ((src[np.clip(yy - 12, 0, f.H - 1), np.clip(xx + 150, 0, f.W - 1), 3] < 200) | (im[..., 3] < 200) | (im[..., :3].min(2) > 170)); im[..., 3][inn] = 255; im[..., :3] = cv2.inpaint(im[..., :3].copy(), cv2.dilate(bad.astype(np.uint8), np.ones((5, 5), np.uint8)), 4, cv2.INPAINT_TELEA)
    e = cv2.dilate(inn.astype(np.uint8), np.ones((3, 3), np.uint8)) - cv2.erode(inn.astype(np.uint8), np.ones((3, 3), np.uint8)); im[..., :3] = cv2.inpaint(im[..., :3].copy(), (e * (im[..., 3] > 0)).astype(np.uint8), 2, cv2.INPAINT_TELEA); return im
def hold(im, thing, at, grip, deg, q):  # thing의 쥐는 자리(grip)를 at에 맞춰 deg만큼 돌려 얹는다(양수 = 왼쪽으로)
    h, w = thing.shape[:2]; v = np.array([(w / 2 - grip[0]) * q, (h / 2 - grip[1]) * q]); t = np.radians(-deg); return put(im, turn(thing, deg, q), at[0] + v[0] * np.cos(t) - v[1] * np.sin(t), at[1] + v[0] * np.sin(t) + v[1] * np.cos(t))
def only(f, names, where=None):
    o = f.out(); k = f.m(*names, soft=.8); k = k if where is None else k * where(*np.mgrid[:f.H, :f.W][::-1]); o[..., 3] = (o[..., 3] * k).astype(np.uint8); return o
if __name__ == '__main__':
    import sys; from PIL import Image
    d = sys.argv[1]; L = {k: np.load(f'{d}/{k}.npy') for k in ('pio', 'lady', 'smith')}
    P = ring(pio(L['pio']).out(), k=.6)
    D = daol(L['lady']); l, t, r = 50, 70, 120; b = pad(ring(D.out())[:, ::-1], l, t, r, 20); im = np.zeros_like(b); W = D.W; c = (b.shape[1] / 2, b.shape[0] / 2)
    put(im, edge(moon(70, ['#6a3c0a', '#d8962a', '#ffd866', '#fffbd0'], 62)), W - 270 + l - 4, 40 + t - 4); put(im, b, *c)
    n, cx, cy = props.needle(); hold(im, edge(n, 5), (W - 42 + l, 534 + t), (cx + 8, cy + 48), -7, .84); put(im, pad(only(D, ['hand'], lambda x, y: x < 120)[:, ::-1], l, t, r, 20), *c); put(im, moon(27, ['#8a5a1a', '#e9b64a', '#ffe08a', '#fffbe0'], 30), W - 379 + l, 566 + t)
    O = dodam(L['smith']); l, t = 120, 60; B = pad(ring(bare_dodam(O), k=.6), l, t, 10, 10); h, cx, cy = props.hammer(); hold(B, edge(h, 5), (116 + l, 392 + t), (cx + 8, 338), 25, .82); put(B, pad(only(O, ['glove'], lambda x, y: x < 150), l, t, 10, 10), B.shape[1] / 2, B.shape[0] / 2)
    for k, v in (('pio', P), ('daol', im), ('dodam', B)): Image.fromarray(v, 'RGBA').save(f'{d}/h-{k}.png')
    S = Image.new('RGBA', (1980, 960), '#35605c'); x = 10
    for v in (P, im, B): i = Image.fromarray(v, 'RGBA'); S.alpha_composite(i, (x, 950 - i.height)); x += i.width + 10
    S.convert('RGB').save(f'{d}/heroes.png'); print(x)
