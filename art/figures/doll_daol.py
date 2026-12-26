# 다올의 층과 뼈: 치마 밑으로 장화만 보이고, 한 손은 가방끈을, 다른 손은 달빛 바늘을 쥔다
import numpy as np, cv2
from rig import *
from brush import *
import heroes, props
def boot(smith, k=0.8):  # 옆모습 장화는 정비공의 왼발에서 빌린다. 돌려주는 그림은 오른쪽을 보고, (가운데 x, 발목 y)가 원점
    im = smith.take(smith.mask('boot', [(60, 725), (250, 725), (250, 830), (60, 830)])); im = im[718:822, 80:240][:, ::-1]; return cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), (160 - (190 - 80)) * k, (752 - 718) * k
def legwear(ramp, smith, w=25, hip=590, ankle=772, k=0.8, H=880, W=200, cx=80):  # 바지통 하나 + 장화 하나(치마 입은 사람의 다리)
    s = Sheet(H, W); s.shape([(cx - w, hip, 1), (cx + w, hip, 1), (cx + w * .82, (hip + ankle) / 2), (cx + w * .66, ankle + 14, 1), (cx - w * .66, ankle + 14, 1), (cx - w * .82, (hip + ankle) / 2)], ramp, bevel=18); im = s.out(); b, bx, by = boot(smith, k); return put(im, b, cx - bx + b.shape[1] / 2, ankle - by + b.shape[0] / 2)
from face import EYES, shut_eyes
def build(src, smith, look='', f=None, trim=None, moon=True, legs=None, fills=('#12636c', '#6a44b4', '#6a44b4')):  # fills = 가려진 자리를 이을 색(치마 · 앞치마 · 저고리)
    f = (f or heroes.daol(src, look)).flip(); d = Doll(f); L = {}; W = d.W; over = lambda *ms: np.any(ms, 0)
    armRP = [(306, 296), (400, 330), (460, 500), (460, 580), (372, 580), (372, 512), (340, 440), (322, 420), (312, 380)]; armLP = [(70, 340), (150, 330), (178, 352), (250, 340), (262, 430), (200, 452), (176, 470), (90, 470)]
    armR = d.mask('sleeve hand', armRP) | d.mask('top', [(330, 296), (400, 340), (400, 430), (344, 420), (326, 380), (322, 330)]); hand = d.mask('hand', armRP); armL = d.mask('sleeve hand', armLP)
    head = d.mask('hair kerchief tail skin eye', None, [(150, 268), (330, 262), (330, 330), (150, 330)]) | d.mask('hair kerchief tail skin eye', [(150, 262), (210, 262), (228, 278), (268, 292), (330, 262), (330, 268), (150, 268)]); head = d.mask('hair kerchief tail eye') | d.mask('skin', [(100, 100), (380, 100), (380, 290), (100, 290)])
    head &= ~(poly(d.H, d.W, trim) > .5) if trim else head | True
    neck = d.mask('collar') | (d.mask('skin') & ~head); bagP = [(0, 470), (150, 470), (214, 536), (214, 700), (0, 700)]; bag = d.mask('bag cross') | d.mask('gold leather', bagP); strap = d.mask('leather', [(150, 280), (246, 280), (236, 470), (214, 540), (150, 540)])
    skirt = d.mask('skirt'); apron = d.mask('apron'); belt = d.mask('leather gold bottle') & ~bag & ~strap; top = d.mask('top') & ~armR; yy, xx = np.mgrid[:d.H, :d.W]
    L['skirt'] = d.take(skirt, 90, over(apron, bag, belt), fill=fills[0]); L['apron'] = d.take(apron, 40, over(belt, bag, armR), fill=fills[1]); L['belt'] = d.take(belt, 30, over(armR, strap, bag)); L['top'] = d.take(top, 50, over(armL, armR, strap, neck), fill=fills[2]); L['strap'] = d.take(strap, 60, over(armL, neck, bag)); L['bag'] = d.take(bag); L['armL'] = d.take(armL)
    side = armR & (xx < 348); L['topC'] = d.take(top, 50, over(armL, side, strap, neck), fill=fills[2]); L['beltC'] = d.take(belt, 30, over(side, strap, bag)); L['apronC'] = d.take(apron, 40, over(belt, bag, side), fill=fills[1])  # 만세: 앞팔이 비킨 몸
    for n, m in (('skirt', skirt), ('apron', apron), ('apronC', apron)): L[n][bag & ~m, :3] = (L[n][bag & ~m, :3] * (.42 + .16 * np.sin(xx[bag & ~m] / 11.) ** 2)[..., None]).astype(np.uint8)  # 가방 밑으로 드러나는 자락은 그늘진 주름
    L['armR'] = d.take(armR); L['hand'] = d.take(hand); L['neck'] = d.take(neck, 24, head); L['head'] = d.take(head); bagim = L['bag']; m = heroes.moon(27, ['#8a5a1a', '#e9b64a', '#ffe08a', '#fffbe0'], 30); (put(bagim, m, 72, 566) if moon else None)
    A = Actor({'root': (None, 232, 836), 'hip': ('root', 262, 470), 'chest': ('hip', 262, 466), 'head': ('chest', 248, 286), 'armR': ('chest', 338, 336), 'foreR': ('armR', 366, 430), 'staff': ('foreR', 410, 534), 'armL': ('chest', 150, 340), 'bag': ('chest', 186, 440), 'hem': ('hip', 262, 500), 'hem2': ('hem', 262, 660), 'hemF': ('hem', 262, 560), 'hemB': ('hem', 262, 560),
               **limb('1', (228, 560), (228, 664), (228, 772)), **limb('2', (288, 552), (288, 656), (288, 764)), **limb('A', (170, 560), (170, 660), (170, 772)), **limb('B', (290, 550), (290, 650), (290, 760))}, 836, 232, 13.5)
    pants = legwear(legs or ['#17102e', '#33255e', '#52408c', '#8a76c4'], smith); at = lambda x, y: (x - 80, y - 772)
    for n, x, y, dark in (('1', 228, 772, 1), ('2', 288, 764, .72)): A.add('run' + n, pants, leg(n, (x, y - 212), (x, y - 108), (x, y)), at(x, y), dark)
    A.add('feet', d.take(d.mask('boot'), 40, skirt), 'hip')
    dn = span((262, 600), (262, 740)); fw = span((206, 600), (318, 600)); mid = both(span((262, 500), (262, 600)), inv(dn))
    hem = [('hip', inv(span((262, 500), (262, 600)))), ('hem', mid), ('hemF', both(dn, fw)), ('hemB', both(dn, inv(fw)))]; still = [('hip', inv(span((262, 500), (262, 600)))), ('hem', both(span((262, 500), (262, 600)), inv(span((262, 620), (262, 760))))), ('hem2', span((262, 620), (262, 760)))]
    for n in ('skirt', 'apron'): A.add(n, L[n], still); A.add(n + 'R', L[n], hem)  # …R = 뛸 때의 치마
    A.add('apronC', L['apronC'], still); A.add('beltC', L['beltC'], [('hip', span((262, 440), (262, 520))), ('chest', inv(span((262, 440), (262, 520))))]); A.add('topC', L['topC'], [('hip', span((262, 400), (262, 480))), ('chest', inv(span((262, 400), (262, 480))))])
    A.add('belt', L['belt'], [('hip', span((262, 440), (262, 520))), ('chest', inv(span((262, 440), (262, 520))))]); A.add('top', L['top'], [('hip', span((262, 400), (262, 480))), ('chest', inv(span((262, 400), (262, 480))))]); A.add('strap', L['strap'], [('chest', inv(span((190, 420), (180, 540)))), ('bag', span((190, 420), (180, 540)))]); A.add('bag', bagim, 'bag'); A.add('armL', L['armL'], 'armL')
    A.add('armR', L['armR'], [('armR', inv(span((358, 410), (374, 450)))), ('foreR', span((358, 410), (374, 450)))]); A.add('hand', L['hand'], 'foreR'); A.add('neck', L['neck'], 'chest'); A.add('head', L['head'], 'head'); d.im = shut_eyes(d.im, EYES['lady']); A.add('headS', d.take(head), 'head')
    if look == 'G': r, cx, cy = props.ribbons(heroes.GUARD, .8); A.tree['rib'] = ('chest', 178, 306); A.add('rib', r, 'rib', (178 - cx, 306 - cy))
    if not moon: d.A = A; d.L = L; return d
    for e in range(7): n, cx, cy = props.needle(e); q = .84; t = heroes.edge(n, 5); r = turn(t, -7, q); gx, gy = cx + 8, cy + 48; v = np.array([(t.shape[1] / 2 - gx) * q, (t.shape[0] / 2 - gy) * q]); a = np.radians(7); c = (410 + v[0] * np.cos(a) - v[1] * np.sin(a), 534 + v[0] * np.sin(a) + v[1] * np.cos(a)); A.add(f'staff{e}', r, 'staff', (c[0] - r.shape[1] / 2, c[1] - r.shape[0] / 2))
    A.layers['staff'] = A.layers['staff0']; A.grip = ('staff', 410, 534); A.top = ('head', 246, 176); A.worn = dict(lens=('head', 286, 122), magnet=('bag', 56, 560), sand=('hip', 346, 506))
    pin = heroes.edge(heroes.moon(70, ['#6a3c0a', '#d8962a', '#ffd866', '#fffbd0'], 62)); A.add('pin', pin, 'head', (178 - pin.shape[1] / 2, 36 - pin.shape[0] / 2)); d.A = A; d.L = L; return d
STAND = 'pin feet skirt apron belt top strap bag armL neck head armR staff hand'.split()
MOVE = 'pin run2 run1 skirtR apronR belt top strap bag armL neck head armR staff hand'.split()
C = lambda t, a=0.0: S(t, a + .25)
def run(A, p):  # 바늘 든 팔은 다리와 엇갈려 흔들리고, 치마 앞뒤 자락은 허벅지를 따라 벌어진다
    a, up = C(p), C(2 * p, -.86); t1, t2 = keys(p, RUN)[0], keys(p + .5, RUN)[0]; fr, bk = max(t1, t2), min(t1, t2)
    hip, chest, armR, foreR = -8 + 3 * a, -13 + 3 * C(2 * p, -.3), -4 + 26 * a, 34 + 16 * a
    P = {'hip': dict(r=hip, x=3 * a), 'chest': dict(r=chest, sy=1 + .05 * up), 'head': dict(r=14 - 4 * C(2 * p, -.42), y=-3 - 7 * C(2 * p, -.95)), 'armR': dict(r=armR, x=8 * a), 'foreR': dict(r=foreR), 'staff': dict(r=-38 + 7 * C(p, -.08) - hip - chest - armR - foreR), 'armL': dict(r=-6 * a, x=-6 * a, y=-3 * up), 'bag': dict(r=-16 + 13 * C(2 * p, -.3), y=-8 * C(2 * p, -.05)),
         'hem': dict(r=4 + .10 * (fr + bk), sx=1.03 + .03 * C(2 * p, .42)), 'hemF': dict(r=.42 * fr), 'hemB': dict(r=.2 * bk - 5 * C(2 * p, -.2))}
    return stride(A, P, p, [('ft1', 196, 832), ('ft1', 296, 832), ('ft2', 256, 824), ('ft2', 356, 824)], 1.04, 26, .84)
def idle(A, t):
    b = S(t); return {'chest': dict(y=-3 * b, sy=1 + .006 * b), 'head': dict(y=-2 * S(t, -.08), r=.9 * S(t, -.12)), 'armR': dict(r=1.2 * S(t, -.1)), 'staff': dict(r=-.8 * S(t, -.15)), 'bag': dict(r=1.2 * S(t, -.2)), 'hem': dict(k=.010 * S(t, -.2)), 'hem2': dict(k=.022 * S(t, -.3))}
CHEER = 'pin feet skirt apronC beltC topC strap bag armL neck head armR staff hand'.split()
def cheer(A, t):  # 깬 순간: 바늘 든 손을 머리 위로 올려 흔든다
    b, a = S(t), 7 * S(2 * t); return {'chest': dict(r=2 * b, y=-4 - 3 * b, sy=1.02), 'head': dict(r=7 + 2 * b, y=-3), 'armR': dict(r=122 + a, x=-4), 'foreR': dict(r=26 - a), 'staff': dict(r=-150 + 6 * b), 'armL': dict(r=-6 - 3 * b), 'bag': dict(r=5 * S(t, -.2)), 'hem': dict(k=.02 * S(t, -.2), sx=1.02), 'hem2': dict(k=.05 * S(t, -.3), sx=1.02)}
DOWN = 'pin skirt apron belt top strap bag armL neck headS armR staff hand'.split()
def down(A, t):
    b = S(t); P = {'chest': dict(r=-7, y=-2.4 * b), 'head': dict(r=-12 + b, y=4), 'armR': dict(r=30), 'foreR': dict(r=26), 'staff': dict(r=-42, x=8, y=-46), 'bag': dict(r=6, y=-34), 'hem': dict(sy=.7, sx=1.06), 'hem2': dict(sy=.62, sx=1.08)}
    P['root'] = dict(y=A.ground - low(bones(A.tree, P), [('hem2', 262, 752)])); return P
if __name__ == '__main__':
    import sys
    w = sys.argv[1]; A = build(np.load(f'{w}/lady.npy'), Doll(heroes.dodam(np.load(f'{w}/smith.npy')))).A; box = (-30, -74, 34, 6); sheet([A.frame(MOVE, run(A, i / 12), box, 5.2, .55)[0] for i in range(12)] + [A.frame(STAND, idle(A, i / 6), box, 5.2, .55)[0] for i in range(6)], f'{w}/daol-run.png')
