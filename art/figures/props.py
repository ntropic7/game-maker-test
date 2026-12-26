# 손에 드는 물건
import numpy as np
from brush import *
FIRE = ['#7a1c06', '#e8601a', '#ffb43c', '#fff2b0']
# 진화한 속성의 빛깔(어두운 데서 밝은 데로). 차례 = heroLook.js의 HERO_ELEMENTS
ELEMENT = [None, ['#6a4a00', '#e8b400', '#ffec5c', '#fffff0'], ['#7a1a00', '#f0561a', '#ff9a34', '#fff2c0'], ['#0a3a6a', '#3a9ae0', '#9fe8ff', '#ffffff'], ['#1f4a06', '#6ab81e', '#a6e84f', '#fbffdc'], ['#0a5a4a', '#3ad0a8', '#b4fbe4', '#ffffff'], ['#7a0a5a', '#e04ab0', '#ff9de0', '#fff4fc']]
def blend(a, b, t): return ['#%02x%02x%02x' % tuple(int(q) for q in hx(x) * (1 - t) + hx(y) * t) for x, y in zip(a, b)]
def hammer(el=0):  # 곧추선 망치. 자루 가운데가 원점. (그림, 원점 x, y) — 두 배 배율
    s = Sheet(640, 300); cx = 150; steel = blend(STEEL, ELEMENT[el], .55) if el else STEEL; fire = ELEMENT[el] if el else FIRE
    s.shape([(cx - 13, 150), (cx + 13, 150), (cx + 14, 590), (cx - 14, 590)], WOOD, curve=False, bevel=11, rim=0.7)
    for y in (330, 352, 374, 396, 418, 440): s.shape([(cx - 17, y), (cx + 17, y - 8), (cx + 17, y + 12), (cx - 17, y + 20)], ['#1a1030', '#2f4a86', '#5a86c8', '#c0dcff'], curve=False, bevel=7, ink=2.6, grain=.1)
    s.shape([(cx - 20, 574), (cx + 20, 574), (cx + 17, 616), (cx, 624), (cx - 17, 616)], GOLD, curve=False, bevel=12, rim=0.6)
    s.shape([(cx - 118, 56), (cx + 118, 56), (cx + 118, 158), (cx - 118, 158)], steel, curve=False, bevel=26, rim=0.9)                                   # 머리
    for q in (-1, 1): s.shape([(cx + q * 92, 40), (cx + q * 134, 48), (cx + q * 134, 166), (cx + q * 92, 174)], steel, curve=False, bevel=18, rim=0.9, gloss=.3)  # 때리는 두 면
    s.shape([(cx - 42, 40), (cx + 42, 40), (cx + 42, 174), (cx - 42, 174)], GOLD, curve=False, bevel=16, rim=0.5, gloss=.3)                              # 가운데 금띠
    s.shape([(cx, 60, 1), (cx + 9, 82), (cx + 24, 104), (cx + 22, 134), (cx, 154), (cx - 22, 134), (cx - 25, 108), (cx - 13, 98), (cx - 11, 78)], fire, bevel=22, ink=3, flat=.25, light=(0, 1))
    s.shape([(cx + 2, 104, 1), (cx + 12, 124), (cx + 6, 144), (cx - 8, 144), (cx - 11, 126)], blend(fire, ['#ffffff'] * 4, .55), bevel=12, ink=0, flat=.4)
    return s.out(), cx, 385
def needle(el=0):  # 달빛 바늘. 쥐는 자리가 원점
    s = Sheet(900, 200); cx = 100; blade = blend(SILVER, ELEMENT[el], .7) if el else SILVER
    s.shape([(cx, 14, 1), (cx + 13, 150), (cx + 15, 420), (cx + 12, 800), (cx, 880, 1), (cx - 12, 800), (cx - 15, 420), (cx - 13, 150)], blade, bevel=12, gloss=.6, grain=.07, rim=0, light=(-.9, -.2))
    s.shape([(cx - 58, 300, 1), (cx - 46, 372), (cx, 404), (cx + 46, 372), (cx + 58, 300, 1), (cx + 30, 350), (cx, 366), (cx - 30, 350)], GOLD, bevel=13, gloss=.4, rim=.3)              # 초승달 막이
    s.shape([(cx, 366), (cx + 21, 387), (cx, 410), (cx - 21, 387)], ELEMENT[el] if el else ['#0a4a52', '#1fa89c', '#6ff2dc', '#f2fffb'], bevel=17, gloss=.7, ink=3.4)
    s.shape([(cx - 14, 430), (cx + 14, 430), (cx + 13, 560), (cx - 13, 560)], ['#1f1244', '#4c36a0', '#7f66da', '#cdbcff'], curve=False, bevel=10)                                    # 손잡이 감개
    for y in (446, 470, 494, 518, 542): s.line([(cx - 14, y + 7), (cx + 14, y - 5)], '#ffe08a', 3.4)
    s.shape([(cx, 800), (cx + 6, 820), (cx + 5, 846), (cx, 858), (cx - 5, 846), (cx - 6, 820)], ['#0d0a20', '#0d0a20', '#1b1640', '#2a2460'], bevel=5, ink=0, flat=1)                  # 바늘귀
    return s.out(), cx, 495
def wings(r=1.0):  # 진화한 등불의 금빛 날개. 가운데가 원점
    s = Sheet(390, 560); c = (280, 170); ramp = ['#7a4206', '#e09a1e', '#ffdc5a', '#fffbe0']
    for q in (-1, 1):
        for a, l, w in ((62, 196, 26), (40, 216, 28), (16, 232, 30), (-8, 236, 30)):  # 아래 깃부터
            t = np.radians(a); d = np.array([q * np.cos(t), np.sin(t)]); n = np.array([-d[1], d[0]]) * -q; p = np.array(c) + d * 60; tip = np.array(c) + d * l + n * 26
            s.shape([tuple(p - n * w * .5), tuple(p + d * l * .35 - n * w * .75), (*tip, 1), tuple(p + d * l * .42 + n * w * .8), tuple(p + n * w * .6)], ramp, bevel=15, gloss=.4, ink=5)
    return s.out(), c[0], c[1]
def star(evo=False):  # 별똥별: 머리 위에 뜬 별
    s = Sheet(260, 260); c = 130; ramp = ['#9a5a06', '#f0ab1e', '#ffe066', '#ffffff']
    if evo:
        for i in range(8): t = np.pi * i / 4 + np.pi / 8; r0, r1 = 74, 116; s.shape([(c + r0 * np.cos(t - .09), c + r0 * np.sin(t - .09)), (c + r1 * np.cos(t), c + r1 * np.sin(t)), (c + r0 * np.cos(t + .09), c + r0 * np.sin(t + .09))], ['#c07010', '#ffb82e', '#ffe58a', '#ffffff'], curve=False, bevel=6, ink=3)
    pts = [(c + (78 if i % 2 == 0 else 36) * np.sin(np.pi * i / 5), c - (78 if i % 2 == 0 else 36) * np.cos(np.pi * i / 5)) for i in range(10)]; s.shape(pts, ramp, curve=False, bevel=26, gloss=.5, ink=8); return s.out(), c, c
def halo(R=300):  # 달무리: 머리 뒤의 달 고리
    n = 2 * R + 80; s = Sheet(n, n); c = n / 2; t = np.linspace(0, 2 * np.pi, 120)[:-1]; ring = lambda r0, r1, dy=0: poly(n, n, np.c_[c + r1 * np.cos(t), c + r1 * np.sin(t)]) * (1 - poly(n, n, np.c_[c + r0 * np.cos(t), c - dy + r0 * np.sin(t)]))
    s.solid(ring(R * .84, R, R * .10), ['#6a5a9a', '#c9b8ff', '#fff2c0', '#ffffff'], bevel=18, gloss=.5, ink=6, grain=.02)
    for i in range(12): a = np.pi * i / 6; x, y, r = c + R * 1.0 * np.cos(a), c + R * 1.0 * np.sin(a), 20 if i % 3 == 0 else 11; s.shape([(x, y - r * 1.5), (x + r * .8, y), (x, y + r * 1.5), (x - r * .8, y)], ['#a86a10', '#ffc83c', '#fff0a0', '#ffffff'], curve=False, bevel=8, ink=4)
    return s.out(), c, c
def ribbons(ramp, long=1.0):  # 보호막 목도리의 두 자락. 매듭이 원점이고 뒤(왼쪽)로 날린다
    s = Sheet(300, 400); x, y = 350, 80
    for dy, l, w in ((74, 250, 30), (18, 310, 34)):
        l *= long; s.shape([(x, y - 14), (x - l * .35, y - 12 + dy * .3), (x - l * .72, y - 26 + dy), (x - l, y - 8 + dy, 1), (x - l * .86, y + w * .6 + dy), (x - l * .97, y + w * 1.7 + dy, 1), (x - l * .62, y + w * 1.0 + dy), (x - l * .3, y + w * .8 + dy * .4), (x, y + 18)], ramp, bevel=20, ink=6.5)
    s.shape([(x - 26, y - 22), (x + 10, y - 26), (x + 22, y + 4), (x + 4, y + 28), (x - 28, y + 22)], ramp, bevel=18, ink=6.5); return s.out(), x, y
# 장비를 고르면 몸에 다는 물건(v0.31). 카드 그림(src/render/kitIcon.js)과 같은 물건 · 같은 빛깔이다
def circle(x, y, r, n=72): t = np.linspace(0, 2 * np.pi, n + 1)[:-1]; return np.c_[x + r * np.cos(t), y + r * np.sin(t)]
def lens():  # 돋보기: 이마에 올려 쓴 놋쇠 테 렌즈
    s = Sheet(300, 300); c = 150; s.shape([(c - 128, 128), (c - 70, 116), (c - 70, 176), (c - 128, 170)], ['#2c160c', '#6a3c20', '#a86a38', '#e0a868'], curve=False, bevel=12); s.shape([(c + 70, 116), (c + 128, 128), (c + 128, 170), (c + 70, 176)], ['#2c160c', '#6a3c20', '#a86a38', '#e0a868'], curve=False, bevel=12)
    s.shape(circle(c, c, 112), GOLD, curve=False, bevel=26, gloss=.5, ink=9); s.shape(circle(c, c, 80), ['#0f3a66', '#3f9ede', '#a4e4ff', '#f4fdff'], curve=False, bevel=60, ink=8, grain=.03, flat=.25)
    s.shape([(c - 52, c - 18), (c - 34, c - 48), (c - 2, c - 60), (c + 2, c - 40), (c - 22, c - 30), (c - 34, c - 6)], ['#ffffff'] * 4, bevel=6, ink=0, flat=1, grain=0); s.shape(circle(c + 30, c + 30, 11), ['#ffffff'] * 4, curve=False, bevel=4, ink=0, flat=1, grain=0); return s.out(), c, c
def cog():  # 톱니바퀴: 이 여덟 개
    s = Sheet(300, 300); c = 150; p = []
    for i in range(8):
        for a, r in ((-.27, 100), (-.2, 130), (.2, 130), (.27, 100)): t = i * np.pi / 4 + a; p.append((c + r * np.cos(t), c + r * np.sin(t)))
    s.shape(p, ['#5a2e08', '#c07a1c', '#ffc446', '#fff3b4'], curve=False, bevel=20, gloss=.45, ink=10); s.shape(circle(c, c, 62), ['#3a1c06', '#8a4e14', '#c98a2a', '#f0c060'], curve=False, bevel=12, ink=7, light=(.55, .8)); s.shape(circle(c, c, 27), ['#5a2e08', '#c07a1c', '#ffd35a', '#fff8d0'], curve=False, bevel=14, gloss=.5, ink=7); return s.out(), c, c
def hourglass():  # 모래시계: 매다는 고리가 원점
    s = Sheet(360, 240); c = 120; s.shape(circle(c, 42, 22), GOLD, curve=False, bevel=10, ink=7); s.shape([(c - 62, 86), (c + 62, 86), (c + 54, 142), (c + 16, 186), (c + 54, 230), (c + 62, 288), (c - 62, 288), (c - 54, 230), (c - 16, 186), (c - 54, 142)], ['#2a5a78', '#86c4e0', '#cdeefa', '#ffffff'], bevel=40, ink=8, grain=.03, flat=.3)
    s.shape([(c - 42, 128, 1), (c + 42, 128, 1), (c + 10, 178), (c - 10, 178)], ['#a05a10', '#f0a02a', '#ffcc58', '#fff0b0'], bevel=16, ink=0); s.shape([(c, 214, 1), (c + 46, 280, 1), (c - 46, 280, 1)], ['#a05a10', '#f0a02a', '#ffcc58', '#fff0b0'], bevel=18, ink=0)
    for y in (62, 278): s.shape([(c - 82, y), (c + 82, y), (c + 82, y + 34), (c - 82, y + 34)], WOOD, curve=False, bevel=13, rim=.6, ink=8)
    return s.out(), c, 30
def magnet():  # 자석: 위로 벌어진 말굽
    s = Sheet(320, 280); c = 140; t = np.linspace(np.pi, 0, 30); o = np.r_[[(c - 104, 60)], np.c_[c + 104 * np.cos(t), 170 + 104 * np.sin(t)], [(c + 104, 60), (c + 44, 60)], np.c_[c + 44 * np.cos(t[::-1]), 170 + 44 * np.sin(t[::-1])], [(c - 44, 60)]]
    s.shape(o, ['#0c2a5e', '#2a74c8', '#6ab8f6', '#dff4ff'], curve=False, bevel=26, gloss=.4, ink=9)
    for q in (-1, 1): s.shape([(c + q * 44, 26), (c + q * 104, 26), (c + q * 104, 82), (c + q * 44, 82)], ['#6a7088', '#b8c0d4', '#eef2fa', '#ffffff'], curve=False, bevel=16, gloss=.3, ink=9)
    return s.out(), c, 150
if __name__ == '__main__':
    import sys; from PIL import Image
    L = [hammer(3)[0], needle(6)[0], wings()[0], star()[0], star(True)[0], halo()[0], ribbons(['#5a1010', '#c8341e', '#f4694a', '#ffc09a'])[0], lens()[0], cog()[0], hourglass()[0], magnet()[0]]; S = Image.new('RGBA', (sum(i.shape[1] for i in L), 910), '#35605c'); x = 0
    for i in L: S.alpha_composite(Image.fromarray(i, 'RGBA'), (x, 0)); x += i.shape[1]
    S.convert('RGB').save(sys.argv[1])
