# 주민 14명: 원화 네 사람의 옷 색 · 머리 · 모자 · 소품을 갈아입혀 만든다
import numpy as np, cv2
from rig import *
from paint import Fig
from brush import *
from wear import *
import cut, heroes, doll_pio, doll_daol, doll_dodam, doll_scout
CREAM = ['#6a4a34', '#c8a47c', '#f2dcb4', '#fffaea']; SKY = BLUE; NAVY = ['#0e1430', '#263a6e', '#4a68ac', '#a4bce8']; LEAF = ['#122e12', '#3a7a30', '#74bc4c', '#dcf6a0']; MINT = ['#0c3a34', '#2a8a74', '#66ceac', '#d4fff0']; PINK = ['#5a1c3a', '#c8567e', '#f69ab6', '#ffe2ea']; VIOLET = ['#241044', '#5e34a4', '#9a6ade', '#e2caff']
YELLOW = ['#6a4204', '#dc9c14', '#ffd848', '#fffac0']; DENIM = ['#141c3a', '#34508e', '#6286c8', '#c4d8fa']; EARTH = ['#22120c', '#5c3822', '#94623c', '#d8a878']; COAL = ['#12101a', '#2e2c3c', '#565468', '#a4a2b8']; GOLDEN = ['#5a2c08', '#b8761c', '#f2b83e', '#ffeea0']; TAN = ['#4a2a14', '#a06a34', '#dca868', '#ffe4b8']; GREY = ['#4a4458', '#948ea4', '#dedae6', '#ffffff']; OLIVE = ['#20260e', '#5a6a26', '#98ac48', '#e6f2a4']
mid = lambda r, t=.45: '#%02x%02x%02x' % tuple(int(v) for v in hx(r[1]) * (1 - t) + hx(r[2]) * t)
def worker(src, hair, shirt, bib, pants, cuff, glove, goggle=None, trim=None, belt=None):  # 정비공의 몸
    f = Fig('smith', src); f.ramp('hair', hair, rim=.3).ramp('shirt', shirt, rim=.7).ramp('bib', bib, rim=.7).ramp('pants', pants, rim=.7).ramp('cuff', cuff, rim=.7).ramp(['glove'], glove, rim=.6).ramp('hood', shirt, rim=.7).lift('boot', 1.25, .84); (f.ramp('goggle', goggle, rim=.2) if goggle else None); (f.ramp('belt', belt, rim=.7) if belt else f.lift('belt', 1.15, .9))
    return doll_dodam.build(src, f=f, trim=trim, plain=True)
def dress(src, smith, hair, scarf, top, apron, sleeve, skirt, bag, collar=None, eye=None, trim=None, legs=None):  # 보자기 쓴 여인의 몸
    f = Fig('lady', src); f.ramp('hair', hair, rim=.3, gamma=.8).ramp(['kerchief', 'tail'], scarf, rim=.6).ramp('collar', collar or scarf, rim=.6).ramp('top', top, rim=.6).ramp('apron', apron, rim=.6).ramp('sleeve', sleeve, rim=.6).ramp('skirt', skirt, rim=.6).ramp('bag', bag, rim=.6); (f.ramp('eye', eye, rim=0) if eye else None); k = f.m('cross', soft=1.2)[..., None]; f.rgb = f.rgb * (1 - k) + hx(bag[2]) * k; f.lift(['leather', 'boot'], 1.2, .86)
    return doll_daol.build(src, smith, f=f, trim=trim, moon=False, legs=legs, fills=(mid(skirt, 0), mid(apron), mid(top)))
def caped(src, hair, cape, trim, scarf, pants, shirt=None, cut_hair=None, eye=None):  # 피오의 몸
    f = Fig('pio', src); f.ramp('hair', hair, rim=.4).ramp(['cape', 'knot'], cape, rim=.6).ramp('trim', trim, rim=.4).ramp('scarf', scarf, rim=.3).ramp('pants', pants, rim=.7).lift(['boot', 'glove', 'leather', 'cuff'], 1.2, .86); (f.ramp('shirt', shirt, rim=.5) if shirt else None); (f.ramp('eye', eye, rim=0) if eye else None)
    return doll_pio.build(src, f=f, trim=cut_hair, plain=mid(shirt or CREAM))
def hooded(src, hair, cloak, pants, boot=None, vest=None, knot=None, roll=None, trim=None, leaf=None):  # 두건 쓴 사람의 몸
    f = Fig('scout', src); f.ramp('hair', hair, rim=.4).ramp(['hood', 'cloak', 'tunic'], cloak, rim=.6).ramp('pants', pants, rim=.6); (f.ramp('boot', boot, rim=.5) if boot else f.lift('boot', 1.25, .84)); (f.ramp('vest', vest, rim=.5) if vest else None); (f.ramp('knot', knot, rim=.4) if knot else None); (f.ramp(['roll', 'sack'], roll, rim=.6) if roll else None); (f.ramp('leaf', leaf, rim=.2) if leaf else None); f.lift('leather', 1.2, .88); return doll_scout.build(f, trim, mid(cloak, 0))
def on_head(d, w, name='hat'): im, at = w.out(); d.A.add(name, im, 'head', at)
def on_body(d, w, name, bone): im, at = w.out(); d.A.add(name, im, bone, at)
BASE = {'smith': ('legR legL shirt bib belt hood armM armR head', 'run2 run1 shirt bib belt hood armM armR head'), 'lady': ('feet skirt apron belt top strap bag armL neck head armR', 'run2 run1 skirtR apronR belt top strap bag armL neck head armR'),
        'pio': ('tail legR legL torso armM armR front scarf head', 'tail run2 run1 torso armM armR front scarf head'), 'scout': ('back pack legR legL torso armL shL head armR shR', 'back pack run2 run1 torso armL shL head armR shR')}
HAND = {'smith': ('foreR', 388, 606), 'lady': ('foreR', 410, 560), 'pio': ('foreR', 548, 652), 'scout': ('hip', 428, 452)}  # 등불을 드는 자리
class Man:
    def __init__(s, d, base, size=1.0, kid=False): s.d, s.A, s.base, s.size, s.kid = d, d.A, base, size, kid; s.over, s.under = [], []
class Cast:
    def __init__(s): ca = cut.alpha(cut.sheet()); s.src = {k: cut.cut(k, ca=ca) for k in cut.BOX}; f = Fig('smith', s.src['smith']); f.lift('boot', 1.25, .84); s.smith = Doll(f); p = Doll(Fig('pio', s.src['pio'])); s.lamp = p.take(p.mask('lamp2', [(424, 512), (500, 512), (500, 660), (424, 660)]))[512:660, 420:502]
    def folk0(s):  # 밀짚모자 농부
        m = Man(worker(s.src['smith'], EARTH, CREAM, LEAF, LEAF, CREAM, TAN, trim=[(-50, -50), (520, -50), (520, 92), (400, 118), (120, 118), (-50, 92)]), 'smith', .96); on_head(m.d, straw_hat(Wear(m.d), 262, 130, .98)); m.over = ['hat']; return m
    def folk1(s):  # 털모자 청년
        m = Man(caped(s.src['pio'], ['#1c0f0c', '#4a2a1c', '#80523a', '#c89a70'], SKY, CREAM, CREAM, NAVY, cut_hair=[(150, -50), (650, -50), (650, 150), (530, 150), (400, 172), (258, 176), (150, 190)]), 'pio', 1.0); on_head(m.d, beanie(Wear(m.d), 393, 172, RED, k=.97)); m.over = ['hat']; return m
    def folk2(s):  # 꽃 꽂은 처녀
        m = Man(dress(s.src['lady'], s.smith, ['#1e0f0a', '#5a2f1c', '#99603a', '#e0a878', '#ffe0bc'], YELLOW, LEAF, CREAM, CREAM, LEAF, TAN, collar=LEAF, eye=['#0c2010', '#2e6a34', '#7cc070', '#ffffff']), 'lady', .96); w = Wear(m.d); flower(w, 146, 168, 40, PINK); on_head(m.d, w); m.over = ['hat']; return m
    def folk3(s):  # 챙모자 일꾼
        m = Man(worker(s.src['smith'], ['#14080a', '#2e1a1c', '#58363a', '#94686a'], ORANGE, DENIM, DENIM, SKY, EARTH, trim=[(-50, -50), (520, -50), (520, 96), (400, 128), (120, 128), (-50, 100)]), 'smith', .98); on_head(m.d, cap(Wear(m.d), 256, 140, SKY, .98)); m.over = ['hat']; return m
    def folk4(s):  # 두건 어르신
        m = Man(dress(s.src['lady'], s.smith, GREY, VIOLET, VIOLET, INDIGO, VIOLET, VIOLET, EARTH, collar=INDIGO), 'lady', .92); w = Wear(m.d); specs(w, (241, 216), (308, 214), 27, 21); on_head(m.d, w); m.over = ['hat']; m.stoop = 7; return m
    def bori(s):  # 빵집 할머니
        m = Man(dress(s.src['lady'], s.smith, GREY, RED, CREAM, CREAM, ORANGE, ORANGE, TAN, collar=RED), 'lady', .95); w = Wear(m.d); specs(w, (241, 216), (308, 214), 27, 21); on_head(m.d, w); on_body(m.d, loaves(Wear(m.d), 116, 486), 'bread', 'bag'); m.over = ['hat']; m.stoop = 4; m.under_bag = ['bread']; return m
    def rang(s):  # 북 치는 이
        m = Man(caped(s.src['pio'], ['#160a10', '#3c2030', '#704058', '#b8869a'], MAGENTA, YELLOW, YELLOW, INDIGO, cut_hair=[(150, -50), (650, -50), (650, 132), (530, 140), (400, 160), (258, 172), (150, 180)]), 'pio', 1.0); on_head(m.d, beret(Wear(m.d), 392, 172, MAGENTA, .95)); on_body(m.d, drum(Wear(m.d), 372, 556, .92), 'drum', 'chest'); m.over = ['hat']; m.belly = ['drum']; return m
    def nuri(s):  # 갈래머리 여자아이
        m = Man(dress(s.src['lady'], s.smith, ['#2a1408', '#7a3e18', '#c07a3a', '#f4c078', '#fff0c8'], PINK, PINK, CREAM, CREAM, PINK, YELLOW, eye=['#0a2038', '#2a6ab0', '#7ac0f8', '#ffffff']), 'lady', .8, True); w = Wear(m.d); H = ['#2a1408', '#7a3e18', '#c07a3a', '#f4c078']
        for x, q in ((112, -1), (352, 1)): w.shape([(x, 206), (x + q * 40, 220), (x + q * 58, 262), (x + q * 40, 312), (x + q * 10, 330, 1), (x + q * 6, 280), (x - q * 8, 236)], H, bevel=22).oval(x + q * 2, 214, 17, 15, SKY, bevel=10)
        on_head(m.d, w); m.behind = ['hat']; return m
    def neoul(s):  # 뱃사공
        m = Man(hooded(s.src['scout'], GREY, INDIGO, COAL, roll=TAN, knot=ORANGE, vest=CREAM, trim=[(-50, -50), (700, -50), (700, 74), (440, 96), (170, 96), (-50, 74)]), 'scout', 1.0); w = bamboo_hat(Wear(m.d), 312, 98, .92); beard(w, 342, 236, .92, 1.1); brow(w, (292, 160), (334, 164)); brow(w, (358, 162), (390, 152)); on_head(m.d, w); on_body(m.d, oar(Wear(m.d), (352, 520), (120, 40)), 'oar', 'chest'); m.over = ['hat']; m.behind = ['oar']; return m
    def moru(s):  # 옛 대장장이
        m = Man(worker(s.src['smith'], GREY, IRON, EARTH, COAL, EARTH, EARTH), 'smith', 1.04); w = Wear(m.d); beard(w, 270, 254, 1.06); brow(w, (204, 178), (252, 184), t=11); brow(w, (288, 182), (322, 170), t=11); on_head(m.d, w); m.over = ['hat']; return m
    def kid0(s): m = Man(hooded(s.src['scout'], EARTH, YELLOW, DENIM, boot=RED, knot=SKY, roll=TAN, leaf=ORANGE), 'scout', .74, True); return m  # 노란 비옷
    def kid1(s): m = Man(worker(s.src['smith'], ['#5a2c08', '#b8761c', '#f2b83e', '#ffeea0'], CREAM, SKY, SKY, CREAM, TAN, goggle=RED), 'smith', .72, True); return m  # 멜빵바지
    def kid2(s):  # 만두머리
        H = ['#1c0c0a', '#4c2018', '#86402c', '#cc8058']; m = Man(dress(s.src['lady'], s.smith, H + ['#ffd0a8'], MINT, YELLOW, PINK, CREAM, YELLOW, MINT), 'lady', .74, True); w = Wear(m.d); [w.oval(x, y, 52, 48, H, bevel=36).line([(x - 26, y + 8), (x, y - 20), (x + 24, y + 6)], '#cc8058', 5, (.3, .3), .8) for x, y in ((152, 78), (318, 92))]; on_head(m.d, w); m.behind = ['hat']; return m
    def kid3(s):  # 귀마개 털모자
        m = Man(caped(s.src['pio'], EARTH, LEAF, CREAM, YELLOW, EARTH, cut_hair=[(150, -50), (650, -50), (650, 150), (530, 150), (400, 172), (258, 176), (150, 190)]), 'pio', .72, True); on_head(m.d, beanie(Wear(m.d), 393, 172, ORANGE, flaps=True, k=.97)); m.over = ['hat']; return m
NAMES = ['folk0', 'folk1', 'folk2', 'folk3', 'folk4', 'bori', 'rang', 'nuri', 'neoul', 'moru', 'kid0', 'kid1', 'kid2', 'kid3']
def order(m, move=False):
    o = BASE[m.base][1 if move else 0].split(); o = [n for n in o]; i = o.index('head'); o[i + 1:i + 1] = m.over; at = min(o.index(n) for n in ('head', *(['neck'] if 'neck' in o else []))); b = getattr(m, 'behind', []); o = ([n for n in b if n == 'oar'] + o[:]) if 'oar' in b else o[:o.index('skirt')] + b + o[o.index('skirt'):] if b else o
    for n in getattr(m, 'belly', []): o.insert(o.index('armM') if 'armM' in o else o.index('head'), n)
    for n in getattr(m, 'under_bag', []): o.insert(o.index('bag'), n)
    return o

def pose(m, kind, p):  # kind = walk · idle · crouch · cheer, p = 한 바퀴의 자리
    A, b = m.A, S(p); st = getattr(m, 'stoop', 0); trousers = m.base != 'lady'; up = m.base == 'scout'; P = {'chest': dict(r=-st, y=-3 * b, sy=1 + .006 * b), 'head': dict(r=st * .6 + .8 * S(p, -.1), y=-2 * S(p, -.08))}
    if kind == 'walk':
        C = lambda t, a=0.0: S(t, a + .25); a, up = C(p), C(2 * p, -.86)  # 0 = 가까운 발이 닿는 순간: 등불 든 먼 팔이 앞으로, 가까운 팔은 뒤로
        P = {'hip': dict(r=-6 + 3 * a, x=3 * a), 'chest': dict(r=-10 - st + 2.5 * C(2 * p, -.3), sy=1 + .045 * up), 'head': dict(r=9 + st * .7 - 3 * C(2 * p, -.42), y=-2 - 6 * C(2 * p, -.95)), 'armR': dict(r=4 + 24 * a, x=8 * a), 'foreR': dict(r=44 + 16 * a), 'armM': dict(r=-4 - 34 * a, x=-8 * a), 'foreM': dict(r=70 - 22 * a), 'armL': dict(r=-6 * a, x=-5 * a, y=-3 * up), 'bag': dict(r=-13 + 11 * C(2 * p, -.3), y=-7 * C(2 * p, -.05)),
             'tail': dict(r=-34 + 9 * C(2 * p, -.05)), 'tail2': dict(r=-10 + 20 * C(2 * p, -.24)), 'flap': dict(r=-10 + 7 * C(2 * p, -.12)), 'back': dict(r=-9 + 3 * C(2 * p, -.1)), 'back2': dict(r=-14 + 13 * C(2 * p, -.26))}
        if m.base == 'lady': t1, t2 = keys(p, RUN)[0], keys(p + .5, RUN)[0]; P.update({'armR': dict(r=-2 + 20 * a, x=7 * a), 'foreR': dict(r=30 + 12 * a), 'hem': dict(r=4 + .10 * (t1 + t2), sx=1.03 + .03 * C(2 * p, .42)), 'hemF': dict(r=.36 * max(t1, t2)), 'hemB': dict(r=.17 * min(t1, t2) - 5 * C(2 * p, -.2))})
        if m.base == 'scout': P['armR'] = dict(r=-4 + 4 * C(2 * p, -.2), x=6 * a)
        soles = {'smith': [('ft1', 172, 812), ('ft1', 292, 812), ('ft2', 248, 804), ('ft2', 368, 804)], 'pio': [('ft1', 330, 866), ('ft1', 450, 866), ('ft2', 406, 870), ('ft2', 526, 870)], 'lady': [('ft1', 196, 832), ('ft1', 296, 832), ('ft2', 256, 824), ('ft2', 356, 824)], 'scout': [('ft1', 282, 780), ('ft1', 396, 792), ('ft2', 348, 774), ('ft2', 462, 786)]}[m.base]
        stride(A, P, p, soles, {'smith': 1.12, 'pio': 1.06, 'lady': 1.04, 'scout': 1.05}[m.base], 24, .86 if m.base != 'lady' else .78)
    elif kind == 'idle': P.update({'armR': dict(r=(0 if up else 6) + 1.4 * S(p, -.1)), 'foreR': dict(r=18), 'armM': dict(r=-1.4 * S(p, -.1)), 'tail': dict(r=2 * S(p, -.2)), 'tail2': dict(r=3 * S(p, -.3)), 'back2': dict(r=1.6 * S(p, -.2))})
    elif kind == 'cheer':
        a = 5 * S(2 * p); P['chest'] = dict(r=1.5 * b, y=-4 - 4 * abs(b)); P['head'] = dict(r=5 + 2 * b, y=-2 * abs(b)); P['armR'] = dict(r=20 + a if up else 128 + a); P['foreR'] = dict(r=22 - a); P['armM'] = dict(r=-140 - a); P['foreM'] = dict(r=-14 + a); P['tail'] = dict(r=6 + 3 * b); P['back2'] = dict(r=4 * b); P['bag'] = dict(r=4 * b)
    elif kind == 'crouch':
        P['chest'] = dict(r=-7 - st, y=-1.6 * b); P['head'] = dict(r=3 + .8 * b, y=4); P['armR'] = dict(r=(-3 if up else 14)); P['foreR'] = dict(r=30); P['armM'] = dict(r=10); P['foreM'] = dict(r=26); P['tail'] = dict(x=-120, y=-10, r=-24); P['tail2'] = dict(r=-22); P['back2'] = dict(r=-4, sy=.7); P['bag'] = dict(r=6, y=-30)
        if trousers: P.update({'th1': dict(r=72), 'sh1': dict(r=-74), 'ft1': dict(r=10), 'th2': dict(r=6), 'sh2': dict(r=-92), 'ft2': dict(r=-24)}); P['root'] = dict(y=A.ground - low(bones(A.tree, P), {'smith': [('ft1', 172, 812), ('ft1', 292, 812), ('sh2', 288, 668)], 'pio': [('ft1', 330, 866), ('ft1', 450, 866), ('sh2', 442, 722)], 'scout': [('ft1', 282, 780), ('ft1', 396, 792), ('sh2', 374, 632)]}[m.base]))
        else: P.update({'hem': dict(sy=.7, sx=1.06), 'hem2': dict(sy=.62, sx=1.08)}); P['root'] = dict(y=A.ground - low(bones(A.tree, P), [('hem2', 262, 752)]))
    P['root'] = {**P.get('root', {}), 'sx': m.size, 'sy': m.size}; g = P.get('head', {}); P['head'] = {**g, 'sx': m.head, 'sy': m.head}
    if 'root' in P and 'y' in P['root']: P['root']['y'] *= m.size
    bone, x, y = HAND[m.base]; A.tree['lamp'] = (bone, x, y); q = bones(A.tree, P)[bone]; P['lamp'] = dict(r=-np.degrees(np.arctan2(q[0, 1], q[0, 0])) + (7 * S(2 * p, -.1) if kind == 'walk' else 2.5 * S(p, -.2)), sx=m.lampk, sy=m.lampk); return P
def order(m, kind):
    o = BASE[m.base][1 if kind in ('walk', 'crouch') else 0].split(); i = o.index('head'); o[i + 1:i + 1] = m.over; b = getattr(m, 'behind', [])
    if kind == 'crouch' and m.base == 'lady': o = [n for n in o if n not in ('run1', 'run2')]
    if b: j = 0 if 'oar' in b else next((i for i, n in enumerate(o) if n in ('skirt', 'skirtR')), 0); o[j:j] = b
    for n in getattr(m, 'belly', []): o.insert(o.index('armM'), n)
    for n in getattr(m, 'under_bag', []): o.insert(o.index('bag'), n)
    if kind == 'cheer':  # 든 팔은 머리 뒤로
        for n in ('armM', 'armR'):
            if n in o and m.base != 'scout': o.remove(n); o.insert(0 if m.base != 'pio' else 1, n)
        o.append('lampB') if m.base != 'scout' else o.insert(o.index('torso') + 1, 'lampB'); return o
    h = {'smith': 'armR', 'lady': 'armR', 'pio': 'armR', 'scout': 'torso'}[m.base]; o.insert(o.index(h) + (1 if m.base == 'scout' else 0), 'lampB'); return o
def ready(m):  # 등불과 머리 크기를 붙인다
    m.head = 1.22 if m.kid else 1.0; m.lampk = 1.15 if m.kid else 1.0; bone, x, y = HAND[m.base]; lamp = m.lamp; h, w = lamp.shape[:2]; m.A.add('lampB', lamp, 'lamp', (x - w / 2, y - 8)); dim = lamp.copy(); g = cv2.cvtColor(dim[..., :3], cv2.COLOR_RGB2GRAY)[..., None]; dim[..., :3] = (g * np.array([.40, .42, .52])).astype(np.uint8); m.A.add('lampD', dim, 'lamp', (x - w / 2, y - 8)); m.flame = ('lamp', x, y + 68); return m
DIM = np.array([.80, .82, .95, 1])  # 구조를 기다리는 사람은 등불이 꺼져 밤빛만 받는다
def bake(who):  # 한 사람의 모든 장: w0~w7 걷기 · i0 i1 숨 · h0~h3 만세 · c0 c1 웅크림 · ib cb 감은 눈. big = 크게 그리는 장(서기)
    import bake as B
    C = Cast(); play, big, face = B.Book(2.7), B.Book(4.6), {}; box = (-42, -84, 44, 7)
    for n in who:
        m = getattr(C, n)(); m.lamp = C.lamp; ready(m); fine = m.A; rough = fine.plain(keep=('head', 'headS', 'hat', 'lampB', 'lampD'))
        def shot(book, name, kind, p, blink=None):
            small = book is play; m.A = rough if small else fine; o = [('lampD' if q == 'lampB' and kind == 'crouch' else q) for q in order(m, kind)]; P = pose(m, kind, p)
            if small: P['head'] = {**P['head'], 'sx': m.head * 1.12, 'sy': m.head * 1.12}
            draw = lambda o: (lambda q: (B.tone(q[0], *(B.LIT if small else (.88, 1.08))) * (DIM if kind == 'crouch' else 1), q[1]))(m.A.frame(o, P, box, book.k, .72 if small else .28, 2)); f, M = draw(o); book.put(f'{n}.{name}', f, *box[:2])
            if blink: book.over(f'{n}.{blink}', draw([('headS' if q == 'head' else q) for q in o])[0], f, *box[:2], .03)
            if small and kind != 'crouch': b, x, y = m.flame; q = M[b] @ np.array([x, y, 1]); play.pin[f'{n}.{name}'] = [round(float(q[0] - fine.foot) / fine.px, 1), round(float(q[1] - fine.ground) / fine.px, 1)]
            if book is big and name == 'i0': q = M['head'] @ np.array([*FACE[m.base], 1]); face[n] = [round(float(q[0] - fine.foot) / fine.px, 1), round(float(q[1] - fine.ground) / fine.px, 1)]
        for i in range(8): shot(play, f'w{i}', 'walk', i / 8)
        for i in range(2): shot(play, f'i{i}', 'idle', i / 2 + .25, 'ib' if i == 0 else None); shot(play, f'c{i}', 'crouch', i / 2 + .25, 'cb' if i == 0 else None)
        for i in range(4): shot(play, f'h{i}', 'cheer', i / 4)
        shot(big, 'i0', 'idle', .25)
    return play, big, face
FACE = {'pio': (400, 236), 'lady': (262, 200), 'smith': (262, 200), 'scout': (336, 180)}  # 얼굴 한가운데(원화의 자리)
if __name__ == '__main__':
    import sys, time; from concurrent.futures import ProcessPoolExecutor
    t0 = time.time(); C = Cast(); who = sys.argv[2:] or NAMES; one = len(who) <= 4 or 'all' in sys.argv; who = [n for n in who if n != 'all'] or NAMES
    def show(n):
        m = getattr(C, n)(); m.lamp = C.lamp; ready(m); box = (-32, -74, 32, 6); f = lambda k, p, z=3.2: m.A.frame([('lampD' if q == 'lampB' and k == 'crouch' else q) for q in order(m, k)], pose(m, k, p), box, z, .5)[0]
        return ([f('walk', .05), f('walk', .3), f('walk', .55), f('idle', 0), f('crouch', 0), f('cheer', .1)]) if one else [f('idle', 0)]
    with ProcessPoolExecutor(3) as pool: F = [q for r in pool.map(show, who) for q in r]
    sheet(F, sys.argv[1], 12 if one else 7); print(f'{time.time() - t0:.0f}초')
