# 두건 쓴 사람의 층과 뼈(사공 · 비옷 입은 아이): 한 손은 배낭끈, 다른 손은 망원경
import numpy as np, cv2
from rig import *
from face import EYES, shut_eyes
from brush import *
def build(f, trim=None, fill='#2a3010'):
    d = Doll(f); L = {}; over = lambda *ms: np.any(ms, 0); yy, xx = np.mgrid[:d.H, :d.W]
    cloak = d.mask('cloak'); shL = d.mask('cloak', [(140, 258), (262, 258), (262, 380), (190, 384), (150, 440), (108, 440)]); shR = d.mask('cloak', [(372, 250), (470, 250), (470, 372), (384, 372)]); back = cloak & ~shL & ~shR
    head = d.mask('hood leaf hair skin eye'); head &= ~(poly(d.H, d.W, trim) > .5) if trim else head | True; pack = d.mask('roll') | d.mask('leather', [(40, 300), (112, 300), (112, 460), (40, 460)]); armL = d.mask('sleeve hand', [(120, 340), (300, 340), (300, 470), (120, 470)]); armR = d.mask('sleeve hand glove scope', [(384, 220), (628, 220), (628, 430), (384, 430)])
    legs = d.mask('pants cuff boot'); legL = legs & (xx < 300); legR = legs & ~legL; torso = d.mask('vest leather tunic sack knot neck') & ~pack
    L['back'] = d.take(back, 60, over(torso, armR, pack) | (legs & (yy < 600)), fill=fill); L['pack'] = d.take(pack, 20, over(shL, head)); L['legL'] = d.take(legL, 50, over(torso) & (yy < 590)); L['legR'] = d.take(legR, 50, over(torso) & (yy < 590)); L['torso'] = d.take(torso, 30, over(armL, shL, shR, head)); L['armL'] = d.take(armL, 16, shL); L['armR'] = d.take(armR, 30, shR); L['shL'] = d.take(shL, 20, head); L['shR'] = d.take(shR, 20, head); L['head'] = d.take(head); d.im = shut_eyes(d.im, EYES['scout']); L['headS'] = d.take(head)
    A = Actor({'root': (None, 312, 776), 'hip': ('root', 318, 500), 'chest': ('hip', 318, 470), 'head': ('chest', 322, 268), 'armR': ('chest', 420, 330), 'foreR': ('armR', 446, 392), 'armL': ('chest', 200, 330), 'back': ('chest', 300, 300), 'back2': ('back', 300, 470), 'lamp': (None, 0, 0),
               **limb('L', (236, 512), (232, 604), (206, 668)), **limb('R', (384, 512), (402, 612), (414, 700)), **limb('1', (290, 512), (308, 612), (320, 700)), **limb('2', (356, 506), (374, 606), (386, 694))}, 776, 312, 13.6)
    A.add('back', L['back'], [('back', inv(span((300, 380), (300, 640)))), ('back2', span((300, 380), (300, 640)))]); A.add('pack', L['pack'], 'chest'); A.add('legL', L['legL'], leg('L', (236, 512), (232, 604), (206, 668))); A.add('legR', L['legR'], leg('R', (384, 512), (402, 612), (414, 700)))
    A.add('run1', L['legR'], leg('1', (290, 512), (308, 612), (320, 700)), (-94, 0)); A.add('run2', L['legR'], leg('2', (356, 506), (374, 606), (386, 694)), (-28, -6), .72)
    A.add('torso', L['torso'], [('hip', span((318, 430), (318, 520))), ('chest', inv(span((318, 430), (318, 520))))]); A.add('armL', L['armL'], 'armL'); A.add('shL', L['shL'], 'chest'); A.add('shR', L['shR'], 'chest'); A.add('armR', L['armR'], 'armR'); A.add('head', L['head'], 'head'); A.add('headS', L['headS'], 'head'); d.A = A; d.L = L; return d
