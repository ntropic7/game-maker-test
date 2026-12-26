# 피오의 층과 뼈
import numpy as np, cv2
from rig import *
import heroes
from face import EYES, shut_eyes
from brush import *
import props
LAMP = [(92, 138), (206, 128), (224, 258), (108, 280)]
def build(src, look='', f=None, trim=None, plain=False):  # f = 따로 칠한 옷(주민), trim = 모자에 눌리는 머리, plain = 지팡이 없는 사람
    d = Doll(f or heroes.pio(src, look)); L = {}
    tailP = [(440, 520), (520, 486), (560, 486), (592, 482), (612, 505), (635, 529), (660, 538), (700, 532), (700, 840), (440, 840)]; leftP = [(236, 430), (338, 430), (352, 560), (330, 600), (236, 600)]
    armRP = [(486, 478), (590, 478), (590, 545), (590, 670), (512, 670), (512, 560), (486, 540)]; armLP = [(160, 380), (300, 430), (332, 440), (330, 522), (160, 522)]
    cape = d.mask('cape trim'); tail = d.mask('cape trim', tailP); capeL = d.mask('cape', leftP) & ~tail; front = (cape & ~tail & ~capeL) | d.mask('brooch')
    armR = (d.mask('shirt skin glove finger', armRP)); armL = d.mask('shirt skin glove finger', armLP); staff = d.mask('lamp staff ribbon')
    head = d.mask('hair eye') | d.mask('skin', [(200, 60), (560, 60), (560, 336), (200, 336)]); scarf = d.mask('scarf') | d.mask('skin', [(330, 300), (460, 300), (460, 360), (330, 360)]) & ~head
    head &= ~(poly(d.H, d.W, trim) > .5) if trim else head | True
    legs = d.mask('pants cuff boot'); cut = [(150, 560), (372, 560), (388, 640), (402, 692), (402, 920), (150, 920)]; legL = legs & (poly(d.H, d.W, cut) > .5); legR = legs & ~legL
    torso = d.mask('shirt leather rope knot lamp2 feather') & ~armR & ~armL; over = lambda *ms: np.any(ms, 0)
    L['tail'] = d.take(tail, 70, over(armR, front) | (torso & (np.mgrid[:d.H, :d.W][1] > 500))); L['capeL'] = d.take(capeL, 40, over(armL, torso, front, staff)); L['legR'] = d.take(legR, 46, over(torso, armR) & (np.mgrid[:d.H, :d.W][0] < 660)); L['legL'] = d.take(legL, 46, over(torso) & (np.mgrid[:d.H, :d.W][0] < 640)); L['torso'] = d.take(torso, 16, over(armR)) if 0 else d.take(torso, 40, over(front, scarf, armL) | (armR & (np.mgrid[:d.H, :d.W][1] < 535)))
    L['armR'] = d.take(armR, 50, over(front, )); L['armL'] = d.take(armL, 26, over(staff, front)); L['front'] = d.take(front, 30, over(head, scarf)); L['scarf'] = d.take(scarf, 24, over(head, )); L['head'] = d.take(head); L['staff'] = d.take(staff, 30, d.mask('finger glove', armLP)); L['hand'] = d.take(d.mask('finger glove', [(160, 380), (240, 380), (262, 470), (240, 500), (160, 500)]))
    L['torsoC'] = d.take(torso, 40, over(front, scarf, armL)); L['tailC'] = d.take(tail & ~(poly(d.H, d.W, [(520, 556), (594, 556), (594, 700), (520, 700)]) > .5), 70, over(front, ) | (armR & (np.mgrid[:d.H, :d.W][1] > 548)))  # 만세: 앞팔이 비킨 몸
    d.L = L
    A = Actor({'root': (None, 392, 880), 'hip': ('root', 392, 600), 'chest': ('hip', 392, 596), 'head': ('chest', 392, 338), 'armR': ('chest', 528, 436), 'foreR': ('armR', 545, 520), 'armL': ('chest', 322, 436), 'staff': ('armL', 205, 440), 'tail': ('chest', 586, 470), 'tail2': ('tail', 612, 610), 'flap': ('chest', 440, 400),
               'thL': ('hip', 340, 606), 'shL': ('thL', 326, 700), 'ftL': ('shL', 322, 790), 'thR': ('hip', 452, 606), 'shR': ('thR', 478, 706), 'ftR': ('shR', 495, 800),
               'th1': ('hip', 352, 604), 'sh1': ('th1', 366, 704), 'ft1': ('sh1', 356, 796), 'th2': ('hip', 428, 596), 'sh2': ('th2', 442, 696), 'ft2': ('sh2', 432, 788)}, 880, 392, 13.1)
    A.add('tail', L['tail'], [('tail', inv(span((600, 590), (630, 720)))), ('tail2', span((600, 590), (630, 720)))]); A.add('capeL', L['capeL'], 'chest'); A.add('legL', L['legL'], leg('L', (340, 606), (326, 700), (322, 790))); A.add('legR', L['legR'], leg('R', (452, 606), (478, 706), (495, 800)))
    im, at = flip(L['legL'], 338); A.add('run1', im, leg('1', (352, 604), (366, 704), (356, 796)), at); A.add('run2', im, leg('2', (428, 596), (442, 696), (432, 788)), (at[0] + 76, at[1] - 8), 0.72)
    for n in ('torso', 'torsoC'): A.add(n, L[n], [('hip', span((392, 500), (392, 620))), ('chest', inv(span((392, 500), (392, 620))))])
    A.add('tailC', L['tailC'], [('tail', inv(span((600, 590), (630, 720)))), ('tail2', span((600, 590), (630, 720)))]); A.add('armR', L['armR'], [('armR', inv(span((540, 505), (550, 545)))), ('foreR', span((540, 505), (550, 545)))]); A.add('armL', L['armL'], 'armL'); A.add('front', L['front'], [('chest', inv(span((450, 410), (640, 500)))), ('flap', span((450, 410), (640, 500)))]); A.add('scarf', L['scarf'], 'chest')
    if look == 'G': r, cx, cy = props.ribbons(heroes.GUARD); A.tree['rib'] = ('chest', 338, 356); A.add('rib', r, 'rib', (338 - cx, 356 - cy))
    d.im = shut_eyes(d.im, EYES['pio']); A.add('headS', d.take(head), 'head'); A.add('head', L['head'], 'head'); A.add('staff', L['staff'], 'staff'); A.add('hand', L['hand'], 'staff'); d.A = A; A.grip = ('staff', 205, 440); A.top = ('head', 398, 66); A.worn = dict(lens=('head', 436, 160), magnet=('hip', 274, 612), sand=('hip', 512, 578))
    if plain: A.layers.pop('capeL'); m, at = flip(d.take(armR, 26, front, fill=plain), 423); w = span((306, 485), (296, 525)); A.tree.update(armM=('chest', 322, 430), foreM=('armM', 305, 500)); A.add('armM', m, [('armM', inv(w)), ('foreM', w)], (at[0] + 8, at[1] - 20), .9); return d
    for e in range(7):  # 빛탄 등불: 0 = 처음 불빛, 1~6 = 진화한 속성. evo = 금빛 날개
        im = L['staff'].copy(); f = im[..., :3].astype(np.float32); Y = cv2.cvtColor(im[..., :3], cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32)
        if e: k = poly(d.H, d.W, LAMP) * np.clip((Y - 74) / 50, 0, 1); k = cv2.GaussianBlur(k, (0, 0), 1)[..., None]; c = np.stack([hx(q) for q in props.ELEMENT[e]]); t = np.clip((Y - 70) / 165, 0, 1); im[..., :3] = (f * (1 - k) + np.dstack([np.interp(t, [0, .36, .68, 1], c[:, i]) for i in range(3)]) * k).clip(0, 255)
        A.add(f'staff{e}', im, 'staff')
    w, cx, cy = props.wings(); A.add('wings', w, 'staff', (160 - cx, 196 - cy)); return d
STAND = 'tail capeL legR legL torso armR armL front scarf head staff hand'.split()
MOVE = 'tail capeL run2 run1 torso armR armL front scarf head staff hand'.split()
C = lambda t, a=0.0: S(t, a + .25)
def run(A, p):  # p = 한 바퀴(두 걸음). 0 = 가까운 발이 닿는 순간: 먼 팔이 앞으로, 지팡이 든 팔은 뒤로
    a, up = C(p), C(2 * p, -.86); hip, chest = -9 + 4 * a, -15 + 3.5 * C(2 * p, -.3); armL = -2 - 9 * a
    P = {'hip': dict(r=hip, x=4 * a), 'chest': dict(r=chest, sy=1 + .05 * up), 'head': dict(r=15 - 4 * C(2 * p, -.42), y=-3 - 7 * C(2 * p, -.95)),
         'armR': dict(r=-4 + 32 * a, x=10 * a, sy=.94), 'foreR': dict(r=104 + 24 * a, sy=.88), 'armL': dict(r=armL, x=-7 * a, y=-4 * C(2 * p, -.98)), 'staff': dict(r=17 + 5 * C(p, -.1) + 3 * C(2 * p, -.1) - hip - chest - armL),
         'tail': dict(x=-190, y=-40, r=-62 + 9 * C(2 * p, -.05), sx=1.06, sy=1.06), 'tail2': dict(r=-6 + 24 * C(2 * p, -.24)), 'flap': dict(r=-13 + 8 * C(2 * p, -.12))}
    return stride(A, P, p, [('ft1', 330, 866), ('ft1', 450, 866), ('ft2', 406, 870), ('ft2', 526, 870)], 1.06)
def idle(A, t):
    b = S(t); return {'chest': dict(y=-3.2 * b, sy=1 + .006 * b), 'head': dict(y=-2.2 * S(t, -.08), r=.9 * S(t, -.12)), 'armR': dict(r=1.6 * S(t, -.1)), 'armL': dict(y=-1.2 * S(t, -.05)), 'staff': dict(r=1.0 * S(t, -.15)), 'flap': dict(r=1.2 * S(t, -.2)), 'tail': dict(r=2.4 * S(t, -.2)), 'tail2': dict(r=3.6 * S(t, -.32))}
CHEER = 'tailC capeL legR legL torsoC armR armL front scarf head staff hand'.split()
def cheer(A, t):  # 깬 순간: 지팡이를 번쩍 들고 앞손은 주먹을 쥐고 흔든다(뛰어오르는 것은 게임이 한다)
    b, a = S(t), 7 * S(2 * t); return {'chest': dict(r=2 * b, y=-5 - 3 * b, sy=1.02), 'head': dict(r=8 + 2 * b, y=-4), 'armR': dict(r=128 + a, x=-6), 'foreR': dict(r=34 - a), 'armL': dict(r=-66 - 5 * b, y=-6), 'staff': dict(r=72 + 6 * b), 'tail': dict(r=8 + 6 * S(t, -.2)), 'tail2': dict(r=10 * S(t, -.3)), 'flap': dict(r=3 * b)}
DOWN = 'tail capeL run2 run1 torso armR armL front scarf headS staff hand'.split()
def down(A, t):
    b = S(t); P = {'chest': dict(r=-11, y=-2.4 * b), 'head': dict(r=-13 + b, y=5), 'armR': dict(r=20), 'foreR': dict(r=24), 'armL': dict(r=-40), 'staff': dict(r=60), 'tail': dict(x=-150, y=-10, r=-26 + b), 'tail2': dict(r=-24), 'flap': dict(r=-6),
         'th1': dict(r=72), 'sh1': dict(r=-74), 'ft1': dict(r=10), 'th2': dict(r=6), 'sh2': dict(r=-92), 'ft2': dict(r=-24)}
    P['root'] = dict(y=A.ground - low(bones(A.tree, P), [('ft1', 330, 866), ('ft1', 450, 866), ('sh2', 442, 722)])); return P
if __name__ == '__main__':
    import sys
    w = sys.argv[1]; A = build(np.load(f'{w}/pio.npy')).A; box = (-34, -74, 30, 6); sheet([A.frame(MOVE, run(A, i / 12), box, 5.2, .55)[0] for i in range(12)] + [A.frame(STAND, idle(A, i / 6), box, 5.2, .55)[0] for i in range(6)], f'{w}/pio-run.png')
