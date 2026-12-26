# 도담의 층과 뼈: 평소에는 망치를 세워 들고, 휘두를 때는 두 팔을 배 앞으로 모은 몸 + 따로 도는 망치
import numpy as np, cv2
from rig import *
from brush import *
import heroes, props
from face import EYES, shut_eyes
def build(src, look='', f=None, trim=None, plain=False):
    f = f or heroes.dodam(src, look); bare = heroes.bare_dodam(f); d = Doll(f); d.im = bare; L = {}; yy, xx = np.mgrid[:d.H, :d.W]; over = lambda *ms: np.any(ms, 0); solid = bare[..., 3] > 100
    armLP = [(20, 290), (150, 290), (150, 480), (20, 480)]; armRP = [(312, 296), (366, 296), (470, 380), (470, 620), (330, 620), (330, 560), (352, 480), (322, 430), (306, 380)]
    hand = d.mask('glove', armLP); shL = d.mask('shirt', [(130, 290), (192, 290), (192, 330), (186, 450), (130, 450)]); armR = d.mask('shirt skin glove', armRP)
    head = d.mask('hair goggle eye') | d.mask('skin', [(80, 0), (420, 0), (420, 300), (80, 300)]); head &= ~(poly(d.H, d.W, trim) > .5) if trim else head | True; legs = d.mask('pants cuff boot'); cut = [(60, 500), (236, 500), (246, 560), (251, 616), (253, 700), (253, 868), (60, 868)]
    legL = legs & (poly(d.H, d.W, cut) > .5); legR = legs & ~legL; hood = d.mask('hood'); belt = d.mask('belt') | (d.mask('wrench') & solid & (yy > 440)); bib = d.mask('bib'); shirt = d.mask('shirt') & ~armR & ~shL
    L['legL'] = d.take(legL, 40, over(belt, bib)); L['legR'] = d.take(legR, 40, over(belt, bib, armR)); L['shirt'] = d.take(shirt | shL, 30, over(bib, hood, head, armR & (xx < 350))); L['bib'] = d.take(bib, 26, over(belt, head)); L['belt'] = d.take(belt, 16, over(armR)); L['hood'] = d.take(hood, 20, head)
    side = armR & (xx < 336); L['shirtC'] = d.take(shirt | shL, 30, over(bib, hood, head, side)); L['beltC'] = d.take(belt, 16, side); L['legRC'] = d.take(legR, 40, over(belt, bib))  # 만세: 앞팔이 비킨 몸
    L['armR'] = d.take(armR); L['hand'] = d.take(hand); L['head'] = d.take(head); d.im = shut_eyes(d.im, EYES['smith']); L['headS'] = d.take(head)
    A = Actor({'root': (None, 242, 838), 'hip': ('root', 242, 540), 'chest': ('hip', 242, 500), 'head': ('chest', 262, 300), 'armR': ('chest', 350, 318), 'foreR': ('armR', 400, 440), 'staff': ('chest', 116, 392), 'armM': ('chest', 170, 330), 'foreM': ('armM', 158, 446),
               **limb('L', (190, 556), (184, 650), (186, 738)), **limb('R', (300, 556), (330, 676), (352, 756)), **limb('1', (206, 556), (212, 650), (208, 738)), **limb('2', (282, 548), (288, 642), (284, 730))}, 838, 242, 13.8)
    A.add('legL', L['legL'], leg('L', (190, 556), (184, 650), (186, 738))); A.add('legR', L['legR'], leg('R', (300, 556), (330, 676), (352, 756)))
    im, at = flip(L['legL'], 198); A.add('run1', im, leg('1', (206, 556), (212, 650), (208, 738)), at); A.add('run2', im, leg('2', (282, 548), (288, 642), (284, 730)), (at[0] + 76, at[1] - 8), .72)
    hc = lambda a, b: [('hip', span((242, a), (242, b))), ('chest', inv(span((242, a), (242, b))))]
    A.add('shirtC', L['shirtC'], hc(440, 520)); A.add('beltC', L['beltC'], 'hip'); A.add('legRC', L['legRC'], leg('R', (300, 556), (330, 676), (352, 756)))
    A.add('shirt', L['shirt'], hc(440, 520)); A.add('bib', L['bib'], hc(440, 520)); A.add('belt', L['belt'], 'hip'); A.add('hood', L['hood'], 'chest'); A.add('head', L['head'], 'head'); A.add('headS', L['headS'], 'head'); A.add('hand', L['hand'], 'staff')
    bend = lambda q: [('arm' + q, None), ('fore' + q, None)]; w = span((392, 424), (404, 462)); A.add('armR', L['armR'], [('armR', inv(w)), ('foreR', w)]); m, at = flip(L['armR'], 260); w2 = span((128, 424), (116, 462)); A.add('armM', m, [('armM', inv(w2)), ('foreM', w2)], at, .86); A.tree['armM'] = ('chest', 170, 318); A.tree['foreM'] = ('armM', 120, 440)
    if plain: d.A = A; d.L = L; return d
    for e in range(7): h, cx, cy = props.hammer(e); q = .82; t = heroes.edge(h, 5); r = turn(t, 25, q); gx, gy = cx + 8, 338; v = np.array([(t.shape[1] / 2 - gx) * q, (t.shape[0] / 2 - gy) * q]); a = np.radians(-25); c = (116 + v[0] * np.cos(a) - v[1] * np.sin(a), 392 + v[0] * np.sin(a) + v[1] * np.cos(a)); A.add(f'staff{e}', r, 'staff', (c[0] - r.shape[1] / 2, c[1] - r.shape[0] / 2))
    A.layers['staff'] = A.layers['staff0']; A.grip = ('staff', 116, 392); A.top = ('head', 262, 6); A.worn = dict(lens=('head', 296, 110), magnet=('hip', 104, 540), sand=('hip', 366, 514)); fist = L['hand']; A.tree['up'] = (None, 116, 392); A.tree['fistA'] = ('up', 116, 392); A.tree['fistB'] = ('up', 116, 392)
    for e in range(7): A.layers[f'swing{e}'] = A.layers[f'staff{e}'].on('up')  # 휘두르는 망치: 곧추세우고 두 손을 자루에
    A.tree['prop'] = (None, 116, 392); A.layers['prop'] = A.layers['staff0'].on('prop'); A.add('fistA', fist, 'fistA'); A.add('fistB', fist, 'fistB', dark=.86); d.A = A; d.L = L; return d
STAND = 'legR legL shirt bib belt hood armR head staff hand'.split()
MOVE = 'run2 run1 shirt bib belt hood armR head staff hand'.split()
SWING = 'run2 run1 shirt bib belt hood head armM armR'.split(); REST = 'legR legL shirt bib belt hood head armM armR'.split()
C = lambda t, a=0.0: S(t, a + .25)
def run(A, p, swing=False):  # 망치를 어깨에 걸치고 뛴다
    a, up = C(p), C(2 * p, -.86); hip, chest = -9 + 4 * a, -16 + 3.5 * C(2 * p, -.3)
    P = {'hip': dict(r=hip, x=4 * a), 'chest': dict(r=chest, sy=1 + .05 * up), 'head': dict(r=15 - 4 * C(2 * p, -.42), y=-3 - 7 * C(2 * p, -.95)),
         'armR': dict(r=-10 + 30 * a, x=10 * a, sy=.94), 'foreR': dict(r=106 + 24 * a, sy=.84), 'staff': dict(r=5 + 5 * C(p, -.1) + 4 * C(2 * p, -.1) - hip - chest, x=-6 * a, y=-10 - 9 * C(2 * p, -.98))}
    if swing: grab(P)
    return stride(A, P, p, [('ft1', 172, 812), ('ft1', 292, 812), ('ft2', 248, 804), ('ft2', 368, 804)], 1.12)
def grab(P): P['armR'] = dict(r=-14, sy=.92); P['foreR'] = dict(r=-92, sy=.62); P['armM'] = dict(r=22, sy=.92); P['foreM'] = dict(r=74, sy=.62); return P  # 두 손을 배 앞에
def idle(A, t, swing=False):
    b = S(t); P = {'chest': dict(y=-3 * b, sy=1 + .006 * b), 'head': dict(y=-2 * S(t, -.08), r=.9 * S(t, -.12)), 'armR': dict(r=1.6 * S(t, -.1)), 'staff': dict(r=1.2 * S(t, -.15), y=-1.5 * S(t, -.05))}
    return grab(P) if swing else P
CHEER = 'legRC legL armM shirtC bib beltC hood armR head staff hand'.split()
def cheer(A, t):  # 깬 순간: 망치를 머리 위로 치켜들고 앞손은 주먹을 쥔다. 망치는 뒷팔의 손끝을 따라간다
    b, a = S(t), 6 * S(2 * t); P = {'chest': dict(r=1.5 * b, y=-4 - 3 * b, sy=1.02), 'head': dict(r=6 + 2 * b, y=-3), 'armR': dict(r=124 + a), 'foreR': dict(r=34 - a), 'armM': dict(r=-146 - 5 * b, sy=.96), 'foreM': dict(r=-10, sy=.9)}
    M = bones(A.tree, P); x, y = (np.linalg.inv(M['chest']) @ M['foreM'] @ np.array([106, 574, 1.0]))[:2]; P['staff'] = dict(x=x - 116, y=y - 392, r=-24 + 5 * b); return P
DOWN = 'run2 run1 shirt bib belt hood headS armM prop armR'.split()
def down(A, t):
    b = S(t); P = {'chest': dict(r=-10, y=-2.4 * b), 'head': dict(r=-13 + b, y=5), 'prop': dict(x=240, y=198, r=157), 'th1': dict(r=72), 'sh1': dict(r=-74), 'ft1': dict(r=10), 'th2': dict(r=6), 'sh2': dict(r=-92), 'ft2': dict(r=-24)}; grab(P)
    P['root'] = dict(y=A.ground - low(bones(A.tree, P), [('ft1', 172, 812), ('ft1', 292, 812), ('sh2', 288, 668)])); return P
if __name__ == '__main__':
    import sys
    w = sys.argv[1]; A = build(np.load(f'{w}/smith.npy')).A; box = (-30, -70, 34, 6); sheet([A.frame(MOVE, run(A, i / 12), box, 5.2, .55)[0] for i in range(12)] + [A.frame(STAND, idle(A, i / 3), box, 5.2, .55)[0] for i in range(3)] + [A.frame(SWING, run(A, i / 3, True), box, 5.2, .55)[0] for i in range(2)] + [A.frame(REST, idle(A, 0, True), box, 5.2, .55)[0]], f'{w}/dodam-run.png')
