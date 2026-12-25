# 칠하기: 부위의 명암(붓결)은 원화 그대로 두고 색만 갈아입힌다. 원화 가장자리의 주황 빛 테는 남긴다
import numpy as np, cv2
from parts import split, holes, SEED
hx = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32)
def hsv(rgb): return cv2.cvtColor(np.clip(rgb, 0, 255).astype(np.uint8), cv2.COLOR_RGB2HSV).astype(np.float32)
class Fig:
    def __init__(s, name, im):
        s.name = name; s.im = holes(name, im); lab, s.names = split(name, s.im); s.lab = lab
        s.rgb = s.im[..., :3].astype(np.float32); s.a = s.im[..., 3].astype(np.float32) / 255; s.src = s.rgb.copy()
        q = hsv(s.src); d = cv2.distanceTransform((s.a > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
        near = np.clip(1.25 - d / 11, 0, 1); warm = np.clip(1 - np.abs(q[..., 0] - 17) / 9, 0, 1) * np.clip((q[..., 1] - 135) / 60, 0, 1) * np.clip((q[..., 2] - 130) / 60, 0, 1)
        s.rim = cv2.GaussianBlur(near * warm, (0, 0), 0.8); s.H, s.W = s.lab.shape
    def m(s, *names, soft=0.9):
        k = np.isin(s.lab, [s.names.index(n) + 1 for n in names]).astype(np.float32); return cv2.GaussianBlur(k, (0, 0), soft) if soft else k
    def ramp(s, names, stops, rim=0.8, lo=2, hi=98, mask=None, gamma=1.0):  # stops = 어두운 데서 밝은 데로 네댓 색
        names = [names] if isinstance(names, str) else names; k = s.m(*names); k = k if mask is None else k * mask
        L = cv2.cvtColor(np.clip(s.src, 0, 255).astype(np.uint8), cv2.COLOR_RGB2LAB)[..., 0].astype(np.float32); hard = (s.m(*names, soft=0) > 0.5) & (s.a > 0.5) & (s.rim < 0.3)
        if mask is not None: hard &= mask > 0.5
        a, b = np.percentile(L[hard], [lo, hi]); t = np.clip((L - a) / max(1, b - a), 0, 1) ** gamma; c = np.stack([hx(q) for q in stops]); p = np.linspace(0, 1, len(stops))
        new = np.dstack([np.interp(t, p, c[:, i]) for i in range(3)]); ink = np.clip((62 - L) / 34, 0, 1)[..., None]; new = new * (1 - ink) + np.minimum(new, s.src * 0.9) * ink  # 먹선은 먹선으로
        k = (k * (1 - s.rim * rim))[..., None]; s.rgb = s.rgb * (1 - k) + new * k; return s
    def lift(s, names, gain=1.15, gamma=0.9, sat=1.05):  # 어두운 옷을 판에서 보이게 밝힌다
        names = [names] if isinstance(names, str) else names; k = s.m(*names)[..., None]; q = hsv(255 * np.clip(s.rgb / 255, 0, 1) ** gamma * gain); q[..., 1] = np.clip(q[..., 1] * sat, 0, 255)
        new = cv2.cvtColor(q.astype(np.uint8), cv2.COLOR_HSV2RGB).astype(np.float32); s.rgb = s.rgb * (1 - k) + new * k; return s
    def out(s): return np.dstack([np.clip(s.rgb, 0, 255), np.clip(s.a, 0, 1) * 255]).astype(np.uint8)
    def flip(s):  # 좌우를 뒤집는다(왼쪽을 보는 원화를 오른쪽으로)
        for k in ('im', 'lab', 'rgb', 'a', 'src', 'rim'): setattr(s, k, getattr(s, k)[:, ::-1].copy())
        return s
