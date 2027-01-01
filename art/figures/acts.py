# 몸짓: 팔을 뗀 몸과 따로 도는 팔(v0.39 오너 테스트 #15 "캐릭터도 그냥서있는모션밖에없는데 배를탈거면 배타는 모션 다른행동하면 다른액션이여야지")
# 몸은 달리는 열두 장(r0~r11), 두 발을 벌려 딛고 몸을 뒤에서 앞으로 기울이는 일곱 장(l0~l6), 깊이 숙인 장(l7), 눈을 감고 젖힌 장(x0)이다.
# 팔은 어깨에서 손까지 굽은 만큼 여덟 장씩이다(n = 가까운 팔, f = 먼 팔). 게임이 손 놓을 자리에 맞춰 골라 돌린다(src/render/heroRig.js).
# 그래서 노 젓기 · 쏘기 · 베기 · 망치질 · 끌어올리기 · 놀라기가 모두 같은 몸에서 나온다.
import numpy as np
from rig import *
from brush import *
LEANS = [-1, -.66, -.33, 0, .33, .66, 1, 1.75]  # l0~l7
BENDS = [0, 22, 44, 66, 88, 110, 130, 148]      # n0~n7
ORDER = {'pio': 'tail run2 run1 torsoC front scarf head', 'daol': 'pin run2 run1 skirtR apronR beltC topC strap bag neck head', 'dodam': 'run2 run1 shirtC bib beltC hood head'}
# 어깨(가까운 쪽 · 먼 쪽)와 등에 무기를 메는 자리: 가슴 뼈에 붙은 원화의 점
NEAR = {'pio': (318, 430), 'daol': (134, 326), 'dodam': (166, 322)}; FAR = {'pio': (528, 428), 'daol': (336, 332), 'dodam': (348, 322)}; BACK = {'pio': (366, 470), 'daol': (226, 400), 'dodam': (236, 400)}
def rot(v, r): t = np.radians(r); c, s = np.cos(t), np.sin(t); return np.array([c * v[0] + s * v[1], -s * v[0] + c * v[1]])
phi = lambda v: np.degrees(np.arctan2(v[0], v[1]))  # 아래를 0으로, 앞(오른쪽)으로 갈수록 +
def reach(A, P, up, low, tip, goal, sign):  # 두 마디의 끝(tip, 원화의 점)이 goal에 닿게 굽힌다. sign = 둘째 마디가 앞(+) · 뒤(-)로 꺾이는 쪽
    M = bones(A.tree, P); par, sx, sy = A.tree[up]; S0 = np.array([sx, sy], float); E = np.array(A.tree[low][1:], float); u, f = E - S0, np.array(tip, float) - E
    d = (np.linalg.inv(M[par]) @ np.array([*goal, 1.0]))[:2] - S0; a, b = np.hypot(*u), np.hypot(*f); L = np.clip(np.hypot(*d), abs(a - b) + 2, a + b - .5)
    g = sign * np.degrees(np.arccos(np.clip((L * L - a * a - b * b) / (2 * a * b), -1, 1))); bend = g - phi(f) + phi(u); w = u + rot(f, bend)
    P[up] = {**P.get(up, {}), 'r': phi(d) - phi(w)}; P[low] = {**P.get(low, {}), 'r': bend}
def planted(A, P, n, ankle, spot):  # 발목을 땅의 그 자리에 놓고 발바닥을 눕힌다
    reach(A, P, 'th' + n, 'sh' + n, ankle, spot, -1); P['ft' + n] = dict(r=-sum(P.get(b, {}).get('r', 0) for b in ('root', 'hip', 'th' + n, 'sh' + n)))
FEET = {'pio': (800, {'1': ((356, 796), 300), '2': ((432, 788), 520)}), 'daol': (776, {'1': ((228, 772), 176), '2': ((288, 764), 322)}), 'dodam': (742, {'1': ((208, 738), 140), '2': ((284, 730), 350)})}  # 발목의 높이, 다리마다 (원화의 발목, 디디는 x)
def lean(who, A, l, hip=(6, -12), chest=(12, -22), head=(-7, 15)):  # 기울기 l: -1 뒤로 젖힘, 1 앞으로 숙임(1.75까지). 두 발은 땅에 붙어 있고 무릎이 받는다
    k = abs(l); at = lambda q: q[0] * -l if l < 0 else q[1] * l; y, feet = FEET[who]
    P = {'hip': dict(r=at(hip), x=15 * l, y=8 + 20 * k ** 1.5), 'chest': dict(r=at(chest), sy=1 - .012 * k), 'head': dict(r=at(head), y=-2 * k)}
    for n, (ankle, x) in feet.items(): planted(A, P, n, ankle, (x, y))
    if who == 'pio': P.update({'tail': dict(x=-120 + 30 * l, y=-20, r=-34 - 8 * l), 'tail2': dict(r=-10 * l), 'flap': dict(r=3 * l)})
    if who == 'daol':
        t1, t2 = (sum(P[b].get('r', 0) for b in ('hip', f'th{n}')) for n in '12'); fr, bk = max(t1, t2), min(t1, t2)
        P.update({'hem': dict(r=.25 * (fr + bk) - P['hip']['r'] * .7, sx=1.04), 'hemF': dict(r=.35 * max(0, fr)), 'hemB': dict(r=.35 * min(0, bk)), 'bag': dict(r=-4 + 7 * l)})
    return P
def ouch(who, A): P = lean(who, A, -1.3); P['head']['r'] += 9; return P  # 맞은 순간
# ── 팔 ── 원화의 앞팔을 떼어 어깨를 이어 그리고(옷에 가려 있던 자리), 팔꿈치에서 굽힌다
ARM = {  # 어깨 · 팔꿈치 · 주먹(원화의 점), 팔꿈치가 휘는 사이, 이어 그릴 소매의 반폭(어깨 · 팔꿈치)과 빛깔
    'pio': dict(sh=(530, 426), el=(545, 524), hand=(560, 622), sp=((540, 505), (550, 545)), w=(39, 35), cap=['#8a6a4a', '#d8c4a0', '#fbecd0', '#fffaf0']),
    'daol': dict(sh=(338, 330), el=(366, 430), hand=(410, 534), sp=((358, 410), (374, 450)), w=(38, 42), cap=['#24124a', '#6a42c4', '#9a6cec', '#dcc4ff']),
    'dodam': dict(sh=(350, 326), el=(396, 440), hand=(402, 560), sp=((392, 424), (404, 462)), w=(50, 40), cap=['#101a36', '#3a62a4', '#6a9ce0', '#bfe0ff']),
}
CAPS = {'daol+V': ['#7a5a44', '#cdb08c', '#fff0d6', '#ffffff'], 'dodam+V': ['#7a5a44', '#cdb08c', '#fff0d6', '#ffffff'], 'dodam+A': ['#1a1020', '#5a2430', '#a8483a', '#ffb088']}  # 옷을 갈아입으면 소매도 바뀐다
def arms(who, d, look='', px=13.1):  # 팔 하나의 그림틀(뼈 up → lo). 돌려주는 것: Actor, 자세 함수(b), 손의 자리 함수(b)
    q = ARM[who]; sh, el, hand = (np.array(q[k], float) for k in ('sh', 'el', 'hand')); A = Actor({'up': (None, *q['sh']), 'lo': ('up', *q['el'])}, q['sh'][1], q['sh'][0], px); u, f = el - sh, hand - el; n = u / np.hypot(*u); s = np.array([n[1], -n[0]]); w0, w1 = q['w']
    if who == 'pio': im = d.take(d.mask('shirt skin glove finger', [(486, 478), (590, 478), (590, 545), (590, 670), (512, 670), (512, 560), (486, 540)]), 0)
    else: im = d.L['armR']
    c = Sheet(d.H, d.W); top = sh - n * w0 * .75; end = el - u * (.16 if who != 'daol' else .3)
    c.shape([tuple(sh + s * w0), tuple(top + s * w0 * .62), tuple(top - s * w0 * .62), tuple(sh - s * w0), tuple((sh + end) / 2 - s * (w0 + w1) * .52), tuple(end - s * w1), tuple(end + n * w1 * .3), tuple(end + s * w1), tuple((sh + end) / 2 + s * (w0 + w1) * .52)], CAPS.get(f'{who}+{look}', q['cap']), bevel=w0 * .8, ink=7, rim=.3)
    bind = [('up', inv(span(*q['sp']))), ('lo', span(*q['sp']))]
    if who == 'daol': A.add('arm', im, bind); A.add('cap', c.out(), 'up'); A.order = ['arm', 'cap']  # 짧은 소매가 토시를 덮는다
    else: A.add('cap', c.out(), 'up'); A.add('arm', im, bind); A.order = ['cap', 'arm']
    pose = lambda b: {'up': dict(r=-phi(u)), 'lo': dict(r=b - phi(f) + phi(u))}  # 위팔은 곧장 아래로, 아래팔은 b도 앞으로
    at = lambda b: tuple(float(round(v, 2)) for v in (np.array([0, np.hypot(*u)]) + rot((0, np.hypot(*f)), b)) / px); return A, pose, at
