# 주민의 모자 · 수염 · 안경 · 소품. 좌표는 그 사람 원화의 점 그대로(M만큼 넓힌 종이에 그린다)
import numpy as np, cv2
from brush import *
M = 220
class Wear:
    def __init__(s, d): s.p = Sheet(d.H + 2 * M, d.W + 2 * M)
    def mv(s, pts): return [(q[0] + M, q[1] + M, *q[2:]) for q in pts]
    def shape(s, pts, ramp, **o): o.setdefault('bevel', 24); o.setdefault('ink', 7); o.setdefault('rim', .5); o.setdefault('grain', .05); s.p.shape(s.mv(pts), ramp, **o); return s
    def oval(s, x, y, rx, ry, ramp, deg=0, **o): t = np.linspace(0, 2 * np.pi, 33)[:-1]; c, q = np.cos(np.radians(-deg)), np.sin(np.radians(-deg)); return s.shape([(x + rx * np.cos(a) * c - ry * np.sin(a) * q, y + rx * np.cos(a) * q + ry * np.sin(a) * c) for a in t], ramp, **o)
    def line(s, pts, color, w=5, taper=(.5, .5), alpha=1.0, curve=True): p = s.mv(pts); s.p.line(smooth(p, closed=False) if curve else p, color, w, taper, alpha); return s
    def ring(s, x, y, r, color, w=6): t = np.linspace(0, 2 * np.pi, 40); return s.line([(x + r * np.cos(a), y + r * np.sin(a)) for a in t], '#1c0e0a', w + 5, (1, 1), curve=False).line([(x + r * np.cos(a), y + r * np.sin(a)) for a in t], color, w, (1, 1), curve=False)
    def out(s): return s.p.out(), (-M, -M)
STRAW = ['#7a4a12', '#c8902e', '#f2cc62', '#fff3b8']; WOOL = ['#8a8494', '#cfc9d6', '#f2eef4', '#ffffff']; WHITE = ['#77708a', '#b9b3c6', '#e8e5ef', '#ffffff']; IRON = ['#1c1a24', '#3a3a4a', '#6a6c82', '#b4bace']
RED = ['#5c0f14', '#b22a28', '#e85a44', '#ffb498']; BLUE = ['#122048', '#2a5cae', '#5a9ae8', '#cfe8ff']; ORANGE = ['#6a2408', '#c8581a', '#ff9440', '#ffd8a4']; MAGENTA = ['#4a0c3a', '#a82a7c', '#e866b4', '#ffc8ea']; INDIGO = ['#0e1436', '#26388a', '#5470d0', '#c0d0ff']; BROWN = ['#1c0e0a', '#4a2618', '#8a4c2c', '#cf8a58']
def straw_hat(w, x, y, k=1.0, band=RED):
    w.oval(x, y, 196 * k, 50 * k, STRAW, 3, bevel=20)
    for i in range(9): a = np.pi * (.08 + .105 * i); w.line([(x + 120 * k * np.cos(a), y + 26 * k * np.sin(a)), (x + 186 * k * np.cos(a), y + 45 * k * np.sin(a))], '#b27c22', 3.4 * k, (.6, .3), .75)
    w.shape([(x - 108 * k, y + 2 * k), (x - 102 * k, y - 66 * k), (x - 62 * k, y - 118 * k), (x + 8 * k, y - 130 * k), (x + 74 * k, y - 112 * k), (x + 104 * k, y - 58 * k), (x + 108 * k, y + 6 * k), (x, y + 22 * k)], STRAW, bevel=40 * k)
    for i in range(3): w.line([(x - (100 - 14 * i) * k, y - (54 + 24 * i) * k), (x, y - (42 + 27 * i) * k), (x + (100 - 14 * i) * k, y - (50 + 24 * i) * k)], '#c08a2c', 3.4 * k, (.3, .3), .7)
    w.shape([(x - 109 * k, y + 4 * k, 1), (x - 108 * k, y - 30 * k, 1), (x, y - 12 * k), (x + 107 * k, y - 26 * k, 1), (x + 109 * k, y + 7 * k, 1), (x, y + 24 * k)], band, bevel=12 * k, ink=6); return w
def beanie(w, x, y, ramp, cuff=WOOL, k=1.0, tilt=-6, flaps=False, pom=True):
    c, q = np.cos(np.radians(tilt)), np.sin(np.radians(tilt)); r = lambda a, b: (x + (a * c - b * q) * k, y + (a * q + b * c) * k)
    if flaps:
        for e, l in ((-1, 104), (1, 92)): w.shape([r(e * 142, 4), (*r(e * 146, l * .6),), r(e * 118, l), r(e * 96, l * .6), r(e * 98, 6)], cuff, bevel=20 * k)
    if pom: w.oval(*r(6, -142), 34 * k, 32 * k, cuff, bevel=26 * k)
    w.shape([r(-140, 6), r(-136, -58), r(-92, -112), r(0, -134), r(92, -112), r(136, -58), r(140, 6), r(0, 26)], ramp, bevel=54 * k)
    for i in range(-3, 4): w.line([r(i * 40, -2 + 8 * (1 - (i / 3.4) ** 2)), r(i * 33, -66), r(i * 14, -124 + abs(i) * 3)], '#%02x%02x%02x' % tuple(int(v) for v in hx(ramp[0]) * .6 + hx(ramp[1]) * .4), 4 * k, (.6, .2), .7)
    w.shape([r(-150, -16), r(-80, -2), r(0, 4), r(80, -2), r(150, -16), r(154, 22), r(82, 40), r(0, 46), r(-82, 40), r(-154, 22)], cuff, bevel=18 * k); return w
def cap(w, x, y, ramp, k=1.0):
    w.shape([(x - 146 * k, y + 14 * k), (x - 140 * k, y - 60 * k), (x - 84 * k, y - 118 * k), (x + 10 * k, y - 130 * k), (x + 96 * k, y - 104 * k), (x + 140 * k, y - 44 * k), (x + 140 * k, y + 4 * k), (x, y + 30 * k)], ramp, bevel=54 * k)
    for dx in (-64, 6, 74): w.line([(x + dx * k, y + 18 * k), (x + dx * .8 * k, y - 60 * k), (x + 4 * k, y - 124 * k)], '#%02x%02x%02x' % tuple(int(v) for v in hx(ramp[0]) * .7 + hx(ramp[1]) * .3), 4 * k, (.6, .3), .7)
    w.shape([(x - 60 * k, y + 14 * k), (x + 40 * k, y + 6 * k), (x + 142 * k, y - 12 * k), (x + 206 * k, y + 16 * k), (x + 196 * k, y + 40 * k), (x + 90 * k, y + 44 * k), (x - 30 * k, y + 40 * k)], ramp, bevel=16 * k); w.oval(x + 4 * k, y - 124 * k, 13 * k, 10 * k, ramp, bevel=9 * k)
    w.oval(x + 74 * k, y - 44 * k, 24 * k, 24 * k, GOLD, bevel=14 * k, gloss=.4); return w
def beret(w, x, y, ramp, k=1.0): return w.shape([(x + 6 * k, y - 118 * k, 1), (x + 20 * k, y - 120 * k, 1), (x + 18 * k, y - 84 * k), (x + 2 * k, y - 84 * k)], ramp, bevel=8 * k).shape([(x - 176 * k, y - 10 * k), (x - 164 * k, y - 62 * k), (x - 70 * k, y - 96 * k), (x + 50 * k, y - 92 * k), (x + 136 * k, y - 50 * k), (x + 134 * k, y + 2 * k), (x + 40 * k, y + 22 * k), (x - 90 * k, y + 30 * k)], ramp, bevel=46 * k).shape([(x - 128 * k, y + 8 * k), (x, y + 2 * k), (x + 132 * k, y - 18 * k), (x + 136 * k, y + 10 * k), (x, y + 32 * k), (x - 126 * k, y + 36 * k)], ramp, bevel=11 * k)
def bamboo_hat(w, x, y, k=1.0):
    w.shape([(x - 236 * k, y + 20 * k), (x - 120 * k, y - 62 * k), (x - 16 * k, y - 142 * k), (x + 16 * k, y - 142 * k), (x + 120 * k, y - 66 * k), (x + 232 * k, y + 8 * k), (x + 130 * k, y + 50 * k), (x, y + 64 * k), (x - 140 * k, y + 56 * k)], STRAW, bevel=64 * k)
    for i in range(-5, 6): w.line([(x + i * 3 * k, y - 134 * k), (x + i * 42 * k, y + (54 - 1.5 * i * i) * k)], '#a8741e', 3.6 * k, (.3, .8), .7)
    for h in (.36, .68): w.line([(x - 232 * h * k, y + (-142 + 160 * h) * k), (x, y + (-142 + 206 * h) * k), (x + 230 * h * k, y + (-142 + 152 * h) * k)], '#a8741e', 3.6 * k, (.4, .4), .7)
    w.oval(x, y - 140 * k, 20 * k, 14 * k, ORANGE, bevel=10 * k); return w
def beard(w, x, y, k=1.0, long=1.0, ramp=('#6e6884', '#b0aac2', '#e2dfec', '#ffffff')):  # x, y = 입 자리. 볼에서 내려와 끝이 여러 갈래로 갈라진다
    q = lambda a, b, *c: (x + a * k, y + b * k * (long if b > 10 else 1), *c); ramp = list(ramp)
    w.shape([q(-84, -34, 1), q(-76, 6), q(-66, 44), q(-52, 58), q(-50, 84, 1), q(-30, 72), q(-20, 106, 1), q(-4, 86), q(10, 112, 1), q(20, 80), q(36, 88, 1), q(44, 52), q(56, 14), q(58, -30, 1), q(42, -12), q(20, -18), q(0, -14), q(-26, -18), q(-56, -10)], ramp, bevel=34, ink=6, rim=.2)
    for p in ([(-62, 0), (-48, 40), (-44, 70)], [(-36, 8), (-26, 50), (-20, 92)], [(-8, 14), (0, 56), (8, 98)], [(18, 12), (22, 46), (30, 76)], [(42, 0), (40, 30), (34, 58)]): w.line([q(*v) for v in p], ramp[1], 4.6 * k, (.7, .2), .9)
    w.line([q(-20, 9), q(-2, 15), q(16, 8)], '#5a2c2a', 6 * k, (.3, .3)); m = [q(-46, 2), q(-26, -12), q(-3, -6), q(18, -13), q(36, -2)]; return w.line(m, '#2a1c22', 19 * k, (.35, .35)).line(m, '#ffffff', 13 * k, (.3, .3))
def brow(w, a, b, ramp=WHITE, t=9): c = ((a[0] + b[0]) / 2, min(a[1], b[1]) - 5); return w.line([a, c, b], '#2a1c22', t + 6, (.5, .5)).line([a, c, b], ramp[2], t, (.5, .5))
def specs(w, l, r, rl, rr): w.ring(*l, rl, '#ffd66a', 5).ring(*r, rr, '#ffd66a', 5); return w.line([(l[0] + rl, l[1] - 4), ((l[0] + rl + r[0] - rr) / 2, l[1] - 9), (r[0] - rr, r[1] - 4)], '#1c0e0a', 9, (1, 1)).line([(l[0] + rl, l[1] - 4), ((l[0] + rl + r[0] - rr) / 2, l[1] - 9), (r[0] - rr, r[1] - 4)], '#ffd66a', 4.4, (1, 1))
def flower(w, x, y, r, ramp, heart=GOLD): [w.oval(x + r * .78 * np.cos(a), y + r * .78 * np.sin(a), r * .52, r * .44, ramp, -np.degrees(a), bevel=r * .3, ink=5) for a in np.linspace(0, 2 * np.pi, 6)[:-1]]; return w.oval(x, y, r * .36, r * .34, heart, bevel=r * .2, ink=4)
def drum(w, x, y, k=1.0): return w.shape([(x - 86 * k, y - 34 * k), (x + 86 * k, y - 40 * k), (x + 80 * k, y + 56 * k), (x, y + 74 * k), (x - 80 * k, y + 60 * k)], RED, bevel=34 * k).line([(x - 82 * k, y - 20 * k), (x - 44 * k, y + 62 * k), (x, y - 8 * k), (x + 44 * k, y + 62 * k), (x + 82 * k, y - 24 * k)], '#ffe6b0', 7 * k, (1, 1), curve=False).oval(x, y - 38 * k, 90 * k, 27 * k, ['#8a6a4a', '#d8b890', '#fff0d4', '#ffffff'], 2, bevel=16 * k).shape([(x - 84 * k, y + 44 * k), (x, y + 62 * k), (x + 82 * k, y + 40 * k), (x + 80 * k, y + 60 * k), (x, y + 82 * k), (x - 80 * k, y + 66 * k)], GOLD, bevel=8 * k, ink=5)
def oar(w, a, b): d = np.array(b, float) - a; n = np.array([-d[1], d[0]]) / np.hypot(*d); d /= np.hypot(*d); e = np.array(b, float); return w.shape([tuple(np.array(a) + n * 10), tuple(e + n * 10), tuple(e - n * 10), tuple(np.array(a) - n * 10)], WOOD, curve=False, bevel=9, ink=6).shape([tuple(e + n * 12), tuple(e + d * 60 + n * 38), tuple(e + d * 170 + n * 34), tuple(e + d * 196), tuple(e + d * 170 - n * 34), tuple(e + d * 60 - n * 38), tuple(e - n * 12)], WOOD, bevel=16)
def loaves(w, x, y, k=1.0):
    B = ['#7a3a10', '#c87a2c', '#f2b45e', '#ffe6b4']
    for dx, dy, a, l in ((-34, -40, 62, 62), (6, -56, 82, 70), (44, -38, 108, 58)): w.oval(x + dx * k, y + dy * k, l * k, 25 * k, B, a, bevel=18 * k); [w.line([(x + dx * k - 13 * k, y + dy * k + i * 22 * k), (x + dx * k + 13 * k, y + dy * k + i * 22 * k - 9 * k)], '#fff0cc', 6 * k, (.5, .5)) for i in (-1, 0, 1)]
    return w
