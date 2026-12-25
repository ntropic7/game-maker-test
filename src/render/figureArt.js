// 주민 · 보리의 손주들 · 이름 있는 이웃을 놓는다. 조종하는 세 사람과 같은 원화에서 옷과 머리를 갈아입혀 구운 장이다(heroSheet.js, 만드는 법은 art/figures/README.md)
// 원점은 발밑 가운데, 어른의 키는 모자까지 58~72, 오른쪽을 본다. f 0~7은 한 걸음(멈춰 있으면 한 숨). 서거나 웅크려서 f가 4면 눈을 감는다
import { penHaze, penShadow } from './pen.js';
import { heroDrawDodam } from './heroFigure.js';
import { chTurn } from './heroLook.js';
import { hsDense, hsPin, hsPut } from './heroSheet.js';

export const FIG_BOX = Object.freeze({ x: -34, y: -80, w: 70, h: 87 }); // 어느 자세든 들어가는 칸
export const FIG_BEAT = 4; // 손 흔들기 · 만세는 네 장이 한 바퀴다(sprites.js가 되풀이되는 장을 굽지 않는다)
const FG_FOLK = 5; // 이름 없는 주민: 밀짚모자 농부 · 털모자 청년 · 단발머리 · 챙모자 일꾼 · 두건 어르신
const FG_KIDS = 4; // 보리의 손주: 노란 비옷 · 멜빵바지 · 만두머리 · 귀마개 털모자
const FG_NAMED = Object.freeze(['bori', 'rang', 'nuri', 'neoul', 'moru']);
const FG_DENSE = 3.4; // 화면 점이 그림 단위보다 이만큼 촘촘하면 큰 장을 쓴다(시작 화면 · 얼굴 · 결과)
const FG_FRIEND = 0.96; // 주민으로 나오는 도담은 주인공보다 조금 작다

// 자세마다 장 이름: c 구조 신호(등불이 꺼졌다) · h 만세 · w 걷기 · i 서기. 숨과 웅크림은 두 장이면 된다(그 크기에서는 점 하나도 안 움직인다)
function fgFrame(f, moving, pose) {
  const step = chTurn(Math.floor(f + 1e-6), 8);
  if (pose === 'crouch') return `c${f === 4 ? 0 : (step % FIG_BEAT) >> 1}`;
  if (pose === 'cheer') return `h${step % FIG_BEAT}`;
  if (moving) return `w${step}`;
  return `i${f === 4 ? 0 : step >> 2}`;
}
function fgStand(g, who, f, moving, pose, lit, wide) {
  if (pose === 'bust') { if (!hsPut(g, 'folk', 'big', `${who}.i0`)) hsPut(g, 'folk', 'play', `${who}.i0`); return; }
  const down = pose === 'crouch';
  penShadow(g, down ? wide * 1.3 : wide, down ? wide * 0.4 : wide * 0.32, 0.4, down ? 1 : 0, down ? 1 : 0);
  const name = fgFrame(f, moving, pose);
  const still = !moving && !down && pose !== 'cheer';
  if (!(still && hsDense(g) > FG_DENSE && hsPut(g, 'folk', 'big', `${who}.i0`))) {
    hsPut(g, 'folk', 'play', `${who}.${name}`);
    if (f === 4 && (still || down)) hsPut(g, 'folk', 'play', `${who}.${down ? 'cb' : 'ib'}`); // 눈가만 덮는다
  }
  const flame = lit && !down && hsPin('folk', `${who}.${name}`);
  if (flame) penHaze(g, flame[0], flame[1], 14, '#ffb03c', 0.5);
}
export function figDrawPerson(g, f, moving, opts, pose, lit) {
  if (opts.named === 'dodam') {
    g.save();
    g.scale(FG_FRIEND, FG_FRIEND);
    heroDrawDodam(g, f, moving, pose === 'crouch' ? 'crouch' : null, false, '');
    g.restore();
    return;
  }
  fgStand(g, FG_NAMED.includes(opts.named) ? opts.named : `folk${(opts.variant || 0) % FG_FOLK}`, f, moving, pose, lit, opts.named === 'nuri' ? 11 : 13);
}
export function figDrawKid(g, f, moving, variant, pose, lit) {
  fgStand(g, `kid${(variant || 0) % FG_KIDS}`, f, moving, pose, lit, 10.6);
}
