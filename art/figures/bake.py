# 세 사람과 이웃의 모든 장을 그려 한 장짜리 그림(assets/figures/*.webp)과 자리표(src/render/heroSheetMap.js)로 묶는다
#   python3 art/figures/bake.py [pio daol dodam folk]      적지 않은 인물의 자리표는 그대로 둔다
import sys, os, json, time, numpy as np, cv2
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); sys.path.insert(0, HERE); MAP = f'{ROOT}/src/render/heroSheetMap.js'
from PIL import Image
from rig import *
import cut
PLAY, BIG = 3.3, 6.6  # 그림 단위 하나의 점 수(판의 장 · 크게 그리는 장)
ORDER = ['pio', 'daol', 'dodam', 'folk']
def tone(p, gamma, sat):  # 판에서는 어두운 원화를 밝히고 색을 또렷하게
    a = p[..., 3:]; c = np.where(a > 1e-3, p[..., :3] / np.maximum(a, 1e-3), 0).clip(0, 1) ** gamma; g = c.mean(-1, keepdims=True); return np.dstack([(g + (c - g) * sat).clip(0, 1) * a, a])
class Book:  # 장을 모은다: 이름 → (그림, 놓을 자리, 그림 단위)
    def __init__(s, k): s.k, s.c, s.pin, s.ref = k, {}, {}, {}
    def put(s, name, p, x, y, k=None):  # x, y = 왼쪽 위 자리(그림 단위)
        im = post(p).round().astype(np.uint8); im[im[..., 3] < 3] = 0; ys, xs = np.where(im[..., 3] > 0); k = k or s.k
        if len(ys): y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; s.c[name] = (im[y0:y1, x0:x1], round(x + x0 / k, 2), round(y + y0 / k, 2), k)
    def over(s, name, p, base, x, y, lim=.05):  # 바탕 장과 달라진 자리만 남긴다
        e = np.abs(p - base).max(-1) * (p[..., 3] > .02); m = cv2.morphologyEx((e > lim).astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)); s.put(name, p * cv2.dilate(m, np.ones((3, 3), np.uint8))[..., None], x, y)
def shelf(items, W):  # 키 큰 것부터 줄을 채운다. 남는 틈에는 작은 것을 끼운다
    free = []; at = {}; H = 0
    for n, w, h in sorted(items, key=lambda q: (-q[2], -q[1])):
        best = None
        for i, (x, y, fw, fh) in enumerate(free):
            if w <= fw and h <= fh and (best is None or fh < free[best][3]): best = i
        if best is None: free.append((0, H, W, h)); H += h; best = len(free) - 1
        x, y, fw, fh = free.pop(best); at[n] = (x, y)
        if fw - w > 0: free.append((x + w, y, fw - w, h))
        if fh - h > 0: free.append((x, y + h, fw, fh - h))
    return at, H
def pack(who, st, book, quality):
    items = [(n, c[0].shape[1] + 2, c[0].shape[0] + 2) for n, c in book.c.items()]; area = sum(w * h for _, w, h in items); W0 = max(max(w for _, w, _ in items), int(np.sqrt(area * 1.04)) // 16 * 16 + 16)
    W, at, H = min(((w,) + shelf(items, w) for w in range(W0, W0 + 260, 20)), key=lambda q: q[0] * q[2]); sh = np.zeros((H, W, 4), np.uint8); f = {}; ks = {n: round(1 / c[3], 5) for n, c in book.c.items()}; k = max(set(ks.values()), key=list(ks.values()).count)
    for n, (im, x, y, _) in book.c.items(): px, py = at[n]; h, w = im.shape[:2]; sh[py:py + h, px:px + w] = im; f[n] = [px, py, w, h, x, y]
    path = f'assets/figures/{who}-{st}.webp'; os.makedirs(f'{ROOT}/assets/figures', exist_ok=True); Image.fromarray(sh, 'RGBA').save(f'{ROOT}/{path}', 'WEBP', quality=quality, method=6, alpha_quality=88); odd = {n: v for n, v in ks.items() if v != k}
    print(f'{who}-{st}: {len(f)}장 {W}x{H} 채움 {area / W / H:.2f} {os.path.getsize(f"{ROOT}/{path}") / 1024:.0f} KB', flush=True); return dict(src=path, k=k, f=f, **({'odd': odd} if odd else {}), **({'pin': book.pin} if book.pin else {}))
INK_PLAY, INK_BIG, BOX = .78, .2, (-48, -86, 56, 8)
HEAD, LIT = 1.15, (.74, 1.2)  # 판에서는 작게 보이므로 머리를 조금 키우고 밝고 또렷하게 굽는다(크게 그리는 장은 원화 그대로)
bighead = lambda P: {**P, 'head': {**P.get('head', {}), 'sx': HEAD, 'sy': HEAD}}
PLAINLESS = ('head', 'headS', 'hand', 'fistA', 'fistB', 'wings', 'prop', 'pin', 'scarf', *(f'staff{i}' for i in range(7)), *(f'swing{i}' for i in range(7)))  # 잔선을 덜어 내지 않는 층
def hero(who):
    ca = cut.alpha(cut.sheet()); src = {k: cut.cut(k, ca=ca) for k in ('pio', 'lady', 'smith')}; import doll_pio, doll_daol, doll_dodam, heroes
    mod = dict(pio=doll_pio, daol=doll_daol, dodam=doll_dodam)[who]; make = {'pio': lambda q='': mod.build(src['pio'], q), 'daol': lambda q='': mod.build(src['lady'], Doll(heroes.dodam(src['smith'], 'B' if q == 'B' else '')), q), 'dodam': lambda q='': mod.build(src['smith'], q)}[who]
    fine = make().A; A = fine.plain(keep=PLAINLESS); play, big = Book(PLAY), Book(BIG); held = ('staff', 'hand'); u = lambda x, y: ((x - A.foot) / A.px, (y - A.ground) / A.px)
    small = lambda A, o, P, ink=INK_PLAY: (lambda q: (tone(q[0], *LIT), q[1]))(A.frame(o, bighead(P), BOX, PLAY, ink, 2)); large = lambda o, P: tone(fine.frame(o, P, BOX, BIG, INK_BIG, 1 if BIG > 6 else 2)[0], .93, 1.05)
    def pin(n, M): g = M[A.grip[0]] @ np.array([*A.grip[1:], 1]); h = M[A.top[0]] @ np.array([*A.top[1:], 1]); m = M['staff']; play.pin[n] = [round(q, 2) for q in (*u(*g[:2]), -np.arctan2(m[0, 1], m[0, 0]) * 1, *u(*h[:2]))]; play.pin[n][2] = round(float(-np.arctan2(m[0, 1], m[0, 0])), 4); at = lambda k: [round(float(q), 2) for q in u(*(M[A.worn[k][0]] @ np.array([*A.worn[k][1:], 1]))[:2])]; m = M['head']; play.pin[n] += [*at('lens'), round(float(-np.arctan2(m[0, 1], m[0, 0])), 3), *at('magnet'), *at('sand')]
    bare = lambda o: [n for n in o if n not in held]; looks = {'pio': 'CGVB', 'daol': 'GVB', 'dodam': 'AVB'}[who]; alt = {q: make(q).A.plain(keep=PLAINLESS) for q in looks}
    poses = [(f'w{i}', bare(mod.MOVE), mod.run(A, i / 12)) for i in range(12)] + [(f'i{i}', bare(mod.STAND), mod.idle(A, i / 4)) for i in range(4)] + [(f'h{i}', bare(mod.CHEER), mod.cheer(A, i / 4)) for i in range(4)] + ([(f's{i}', mod.SWING, mod.run(A, i / 6, True)) for i in range(6)] + [('t0', mod.REST, mod.idle(A, 0, True))] if who == 'dodam' else [])
    for n, o, P in poses:
        f, M = small(A, o, P); play.put(n, f, *BOX[:2]); pin(n, M)
        for q, B in alt.items(): o2 = list(o); (o2.insert(o2.index('front' if who == 'pio' else 'neck'), 'rib') if q == 'G' else None); play.over(f'{n}+{q}', small(B, o2, P)[0], f, *BOX[:2])
        if n == 'i2': play.over('b5', small(A, ['headS' if x == 'head' else x for x in o], P)[0], f, *BOX[:2], .03)
    for i in range(4): P = mod.idle(A, i / 4); f = large(mod.STAND, P); big.put(f'i{i}', f, *BOX[:2]); (big.over('b5', large(['headS' if x == 'head' else x for x in mod.STAND], P), f, *BOX[:2], .03) if i == 2 else None)
    for i in range(2): P = mod.down(A, i / 2); play.put(f'd{i}', small(A, mod.DOWN, P)[0], *BOX[:2]); big.put(f'd{i}', large(mod.DOWN, P), *BOX[:2])
    def thing(name, o, at, P={}, ink=INK_PLAY, box=(-26, -52, 26, 38), k=PLAY): q = A.foot, A.ground; A.foot, A.ground = at; f = tone(A.frame(o, P, box, k, ink, 2)[0], *LIT); A.foot, A.ground = q; play.put(name, f, *box[:2], k)  # 따로 놓는 물건: at이 원점
    import props
    from brush import turn
    g = A.grip[1:]; thing('hand', ['hand'], g, ink=.12)
    for e in range(7):
        thing(f'staff{e}', [f'staff{e}'], g)
        if who == 'pio': thing(f'staffe{e}', ['wings', f'staff{e}'], g)
        if who == 'dodam':  # 휘두르는 망치: 두 손으로 자루 아래를 길게 쥔다. 원점 = 두 손 사이
            im, cx, _ = props.hammer(e); im = turn(heroes.edge(im, 5), 0, 1.03); A.layers['ham'] = Layer(im, 'ham', (-(cx + 8) * 1.03 - 2, -548 * 1.03 - 2)); A.tree['ham'] = (None, 0, 0)
            thing(f'swing{e}', ['ham', 'fistB', 'fistA'], (0, 0), {'fistA': dict(r=-25, x=-116, y=-392 - 36), 'fistB': dict(r=-25, x=-116, y=-392 + 38)})
    def paint(name, q, scale, ink=.4): im, cx, cy = q; A.layers['_'] = Layer(im, 'one', (-cx, -cy)); A.tree['one'] = (None, 0, 0); px, A.px = A.px, scale; thing(name, ['_'], (0, 0), ink=ink, box=(-34, -34, 34, 34)); A.px = px
    if who == 'pio': paint('star', props.star(), 14.5); paint('stare', props.star(True), 14.5)
    if who == 'daol': paint('halo', props.halo(), 13.2, .3)
    for name, make_it, scale in (('lens', props.lens, 21), ('cog', props.cog, 18), ('sand', props.hourglass, 24), ('magnet', props.magnet, 23)): paint(name, make_it(), scale)  # 장비(v0.31): 몸에 달린 자리는 pin의 뒤쪽 일곱 수
    return {'play': pack(who, 'play', play, 84), 'big': pack(who, 'big', big, 86), 'act': acting(who, mod, make, looks)}
ACT, FARSHADE = 2.8, .84  # 몸짓 장의 점 수, 먼 팔의 어둡기
ARMLOOK = {'pio': '', 'daol': 'V', 'dodam': 'AV'}  # 소매가 바뀌는 옷
def acting(who, mod, make, looks):  # 팔을 뗀 몸과 따로 도는 팔(acts.py). 자리표 = 가까운 어깨 x, y, 가슴 기울기, 머리 · 장비(play와 같은 차례), 먼 어깨 x, y, 등에 멘 자리 x, y
    import acts
    dolls = {q: make(q) for q in ('', *looks)}; body = {q: d.A.plain(keep=PLAINLESS) for q, d in dolls.items()}; A = body['']; book = Book(ACT); u = lambda x, y: ((x - A.foot) / A.px, (y - A.ground) / A.px)
    shot = lambda A, o, P: (lambda q: (tone(q[0], *LIT), q[1]))(A.frame(o, bighead(P), BOX, ACT, INK_PLAY, 2))
    def pin(n, M):
        at = lambda b, x, y: [round(float(q), 2) for q in u(*(M[b] @ np.array([x, y, 1]))[:2])]; turn_ = lambda b: round(float(-np.arctan2(M[b][0, 1], M[b][0, 0])), 3); W = A.worn
        book.pin[n] = [*at('chest', *acts.NEAR[who]), turn_('chest'), *at(A.top[0], *A.top[1:]), *at(W['lens'][0], *W['lens'][1:]), turn_('head'), *at(W['magnet'][0], *W['magnet'][1:]), *at(W['sand'][0], *W['sand'][1:]), *at('chest', *acts.FAR[who]), *at('chest', *acts.BACK[who])]
    o = acts.ORDER[who].split(); shut = ['headS' if x == 'head' else x for x in o]
    for n, order, P in [(f'r{i}', o, mod.run(A, i / 12)) for i in range(12)] + [(f'l{i}', o, acts.lean(who, A, l)) for i, l in enumerate(acts.LEANS)] + [('x0', shut, acts.ouch(who, A))]:
        f, M = shot(A, order, P); book.put(n, f, *BOX[:2]); pin(n, M)
        for q in looks: o2 = list(order); (o2.insert(o2.index('front' if who == 'pio' else 'neck'), 'rib') if q == 'G' else None); book.over(f'{n}+{q}', shot(body[q], o2, P)[0], f, *BOX[:2])
    for q in ('', *ARMLOOK[who]):
        R, pose, at = acts.arms(who, dolls[q], q, A.px); box = (-12, -12, 22, 26); order = R.order; R = R.plain(keep=())
        for i, b in enumerate(acts.BENDS):
            f = tone(R.frame(order, pose(b), box, ACT, .5, 2)[0], *LIT); far = f.copy(); far[..., :3] *= FARSHADE; tag = f'+{q}' if q else ''; book.put(f'n{i}{tag}', f, *box[:2]); book.put(f'f{i}{tag}', far, *box[:2]); book.pin[f'n{i}'] = list(at(b))
    return pack(who, 'act', book, 84)
def write(new):
    old = open(MAP).read() if os.path.exists(MAP) else ''; out = json.loads(old[old.index('HERO_SHEETS = ') + 14:].rstrip().rstrip(';')) if old else {}; out.update(new); js = ',\n'.join(f'  "{w}":' + json.dumps(out[w], separators=(',', ':')) for w in ORDER if w in out)
    open(MAP, 'w').write('// 자동 생성: art/figures/bake.py. 손으로 고치지 않는다.\n// f = 그림 안의 자리 [x, y, 폭, 키, 놓을 x, 놓을 y](놓을 자리는 발밑이 원점인 그림 단위), k = 점 하나가 차지하는 그림 단위, odd = 배율이 다른 장,\n// pin = 세 사람은 물건을 쥔 자리 [x, y, 기울기, 머리 x, 머리 y, 돋보기 x, y, 기울기, 자석 x, y, 모래시계 x, y], 주민은 등불 불꽃 [x, y]\nexport const HERO_SHEETS = {\n' + js + '\n};\n')
def one(job):
    who, part = job
    if who == 'folk': import folk; return job, folk.bake(part)
    return job, hero(who)
if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    t = time.time(); who = sys.argv[1:] or ORDER; import folk; jobs = [(w, None) for w in who if w != 'folk'] + ([('folk', folk.NAMES[i::4]) for i in range(4)] if 'folk' in who else []); new = {}; P, G = Book(2.7), Book(4.6)
    with ProcessPoolExecutor(3) as pool:
        for (w, part), r in pool.map(one, jobs):
            if w != 'folk': new[w] = r; continue
            P.c.update(r[0].c); P.pin.update(r[0].pin); G.c.update(r[1].c); print('얼굴 자리', r[2], flush=True)
    if P.c: new['folk'] = {'play': pack('folk', 'play', P, 82), 'big': pack('folk', 'big', G, 84)}
    write(new); print(f'{time.time() - t:.0f}초, 자리표 {os.path.getsize(MAP) // 1024} KB')
