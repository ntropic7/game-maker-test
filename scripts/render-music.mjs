import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { flacFromWav, flacToWav } from './flac.mjs';
import { AUDIO_STAGE, AUDIO_FERRY, AUDIO_ACTS, audioActMix } from '../src/audio/audio.js';

// 사용법: node scripts/render-music.mjs [rescue|rest|dawn|gold|drums|stage|ferry|midboss|battle|stings|levelup|evolve|chest|chestgold|horn|alarm|midboss-sting|rank|mission|achievement|acts|village|act-sting|seal|shell-sting ...]
// 인자가 없으면 전부 다시 만든다. 모든 음원은 고정 난수로 합성하므로 다시 만들어도 같은 바이트가 나온다.
// v0.19: 보스곡(battle)은 아래 새 합성기로 다시 만든다(옛 구조곡·정비곡·새벽·금빛 종 코드는 그대로라 같은 바이트).
// v0.21: acts(과수원 막 층 2개)는 이미 만든 과수원 층을 읽어 크기를 맞추고, village(마을 테마)는 정비곡을 읽어 크기를 맞춘다.
const only = new Set(process.argv.slice(2));
const STING_NAMES = ['levelup', 'evolve', 'chest', 'chestgold', 'horn', 'alarm', 'midboss-sting', 'rank', 'mission', 'achievement', 'act-sting', 'seal', 'shell-sting'];
const want = name => !only.size || only.has(name) || (STING_NAMES.includes(name) && only.has('stings'));
await mkdir('assets/audio', { recursive: true });

// 외부 음원 없이 만든 16마디 원곡. 고정 난수로 다시 생성해도 같은 음원이 나온다.
for (const mood of ['rescue','rest']) {
if (!want(mood)) continue;
const rate = 22050, beat = 60 / (mood === 'battle' ? 132 : mood === 'rest' ? 84 : 112), seconds = beat * 64;
const samples = new Float32Array(Math.ceil(seconds * rate));
let seed = 771;
const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);
function note(at, duration, midi, volume, kind = 'bell') {
  const start = Math.floor(at * rate), size = Math.floor(duration * rate), frequency = hz(midi);
  for (let i = 0; i < size; i++) {
    const t = i / rate, phase = Math.PI * 2 * frequency * t;
    const fade = Math.min(1, t / .016) * Math.min(1, (duration - t) / .07);
    let wave;
    if (kind === 'kick') wave = Math.sin(2 * Math.PI * (58 * t + 4 * (1 - Math.exp(-t * 26)))) * Math.exp(-t * 15);
    else if (kind === 'hat') wave = noise() * Math.exp(-t * 65);
    else if (kind === 'snare') wave = (noise() * .7 + Math.sin(phase) * .3) * Math.exp(-t * 20);
    else if (kind === 'pad') wave = (Math.sin(phase) + Math.sin(phase * 1.003) * .4) * .65;
    else if (kind === 'bass') wave = Math.sin(phase) + Math.sin(phase * 2) * .2;
    else wave = (Math.sin(phase) + Math.sin(phase * 2) * .28 + Math.sin(phase * 3) * .1) * Math.exp(-t * 3);
    // 잔향이 곡 끝을 넘어가면 시작 부분에 더해 루프 경계가 끊기지 않게 한다.
    samples[(start + i) % samples.length] += wave * fade * volume;
  }
}
const chords = mood === 'battle' ? [[45,48,52],[41,45,48],[43,47,50],[40,44,47]] : [[57,60,64],[53,57,60],[60,64,67],[55,59,62]];
const melody = [76,0,79,76,74,72,0,71,72,0,76,79,81,79,76,0,
  72,0,76,72,71,69,0,67,71,74,79,0,76,74,71,0];
for (let bar = 0; bar < 16; bar++) {
  const chord = chords[bar % 4], at = bar * beat * 4;
  chord.forEach(midi => note(at, beat * 4.2, midi, .033, 'pad'));
  for (let b = 0; b < 4; b++) {
    note(at + b * beat, beat * .75, chord[0] - (mood==='battle'?0:12), mood==='rest'?.07:.16, 'bass');
    if(mood!=='rest'){
      note(at + b * beat, .22, 36, mood==='battle'?.28:.22, b % 2 ? 'snare' : 'kick');
      note(at + (b + .5) * beat, .07, 100, .09, 'hat');
      if(mood==='battle')note(at+(b+.75)*beat,.055,100,.05,'hat');
    }
    for (let half = 0; half < 2; half++) {
      const index = (bar * 8 + b * 2 + half) % melody.length, midi = melody[index];
      if (midi && (mood!=='rest'||half===0)) {
        const pitch = midi + (mood==='battle'?-12:mood==='rest'?-5:0);
        note(at + (b + half * .5) * beat, beat * (mood==='rest'?1.5:.78), pitch, .16);
        note(at + (b + half * .5 + .75) * beat, beat * .6, pitch, .035);
      }
    }
  }
}
let peak = 0; for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
const pcm = Buffer.alloc(44 + samples.length * 2);
pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8);
pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
pcm.writeUInt32LE(rate, 24); pcm.writeUInt32LE(rate * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
pcm.write('data', 36); pcm.writeUInt32LE(samples.length * 2, 40);
let energy = 0;
for (let i = 0; i < samples.length; i++) {
  const value = samples[i] * .82 / peak; energy += value * value;
  pcm.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
}
await mkdir('assets/audio', { recursive: true });
const file=`assets/audio/afterlight-${mood}-theme.flac`;
await writeFile(file, flacFromWav(pcm));
console.log(JSON.stringify({ file, seconds, peak: .82, rms: Math.sqrt(energy / samples.length), bytes: pcm.length }));
}

// 새벽 징글(한 번만 재생): IV → V → I 상승 화음 위로 종소리 아르페지오가 올라가고, 마지막 C장조가 길게 퍼진다.
// 루프 곡과 같은 방식(사인 배음 + 고정 난수)으로 합성해 외부 음원 없이 다시 만들 수 있다.
if (want('dawn')) {
  const rate = 22050, seconds = 7.5;
  const samples = new Float32Array(Math.ceil(seconds * rate));
  let seed = 1907;
  const noise = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  function voice(at, duration, midi, volume, kind) {
    const start = Math.floor(at * rate), size = Math.min(samples.length - start, Math.floor(duration * rate)), frequency = hz(midi);
    for (let i = 0; i < size; i++) {
      const t = i / rate, phase = Math.PI * 2 * frequency * t;
      let wave, env;
      if (kind === 'pad') {
        // 느린 상승(0.6초) 뒤 끝까지 유지했다가 0.8초에 걸쳐 사라진다.
        env = Math.min(1, t / .6) * Math.min(1, (duration - t) / .8);
        wave = Math.sin(phase) + Math.sin(phase * 1.004) * .5 + Math.sin(phase * 2.002) * .12;
      } else if (kind === 'sub') {
        env = Math.min(1, t / .02) * Math.exp(-t * 1.4);
        wave = Math.sin(phase);
      } else if (kind === 'air') {
        env = Math.min(1, t / 1.2) * Math.min(1, (duration - t) / 1.5);
        wave = noise() * .5 * (Math.sin(phase) * .5 + .5);
      } else {
        env = Math.min(1, t / .006) * Math.exp(-t * 2.2) * Math.min(1, (duration - t) / .05);
        wave = Math.sin(phase) + Math.sin(phase * 2) * .3 + Math.sin(phase * 3.01) * .12 + Math.sin(phase * 4.2) * .05 * Math.exp(-t * 8);
      }
      samples[start + i] += wave * env * volume;
    }
  }
  const beat = 60 / 84;
  // 화음 진행: F(IV) → G(V) → C(I, 길게)
  const steps = [[0, [53, 57, 60, 65], 41], [beat * 2, [55, 59, 62, 67], 43], [beat * 4, [48, 55, 60, 64, 67, 72], 36]];
  steps.forEach(([at, chord, bass], index) => {
    const last = index === steps.length - 1;
    const length = last ? seconds - at - .05 : beat * 2.3;
    chord.forEach(midi => voice(at, length, midi, last ? .05 : .045, 'pad'));
    voice(at, last ? 3.5 : 1.6, bass, last ? .34 : .22, 'sub');
  });
  // 종소리: 한 박에 두 음씩 오르다 마지막 화음에서 높은 C·E·G로 반짝인다.
  const bells = [72, 76, 77, 81, 74, 79, 83, 86, 84, 88, 91, 96];
  bells.forEach((midi, i) => voice(i < 8 ? i * beat / 2 : beat * 4 + (i - 8) * .11, i < 8 ? 1.4 : 3.2, midi, i < 8 ? .11 : .09, 'bell'));
  voice(beat * 3.5, seconds - beat * 3.5 - .05, 96, .05, 'air');
  let peak = 0; for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const pcm = Buffer.alloc(44 + samples.length * 2);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(rate, 24); pcm.writeUInt32LE(rate * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(samples.length * 2, 40);
  let energy = 0;
  for (let i = 0; i < samples.length; i++) {
    // 끝 20ms는 0으로 모아 딸깍 소리가 나지 않게 한다.
    const tail = Math.min(1, (samples.length - i) / (rate * .02));
    const value = samples[i] * .8 / peak * tail; energy += value * value;
    pcm.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
  }
  const file = 'assets/audio/afterlight-dawn-sting.flac';
  await writeFile(file, flacFromWav(pcm));
  console.log(JSON.stringify({ file, seconds, peak: .8, rms: Math.sqrt(energy / samples.length), bytes: pcm.length }));
}

// 금빛 귀환 종 스팅(1.5초, 스테레오 44.1kHz). goldReturn 순간 한 번 울린다(효과음 버스, 음량은 엔진이 정한다).
// 장3도 종(허밍·으뜸·장3도·5도·옥타브 부분음이 저마다 다른 빠르기로 사라짐)에 살짝 어긋난 쌍둥이 부분음을 더해 천천히 일렁이게 하고,
// 따뜻한 C장조 패드, 위로 흩어지는 반짝임 알갱이, 빛기둥처럼 오르는 공기 소리를 얹는다.
// 뒤따르는 귀환 폭발(C장조 화음)과 같은 조라 겹쳐도 맑다. 엔진은 눈부신 귀환에서 이 음원을 1.5배 속도(완전5도 위)로 한 번 더 울린다.
if (want('gold')) {
  const rate = 44100, seconds = 1.5, frames = Math.round(seconds * rate);
  const left = new Float32Array(frames), right = new Float32Array(frames);
  let seed = 2412;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const TAU = Math.PI * 2;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  // 등전력 팬: -1 왼쪽 … 1 오른쪽
  const put = (i, value, pan) => {
    const angle = (Math.max(-1, Math.min(1, pan)) + 1) * Math.PI / 4;
    left[i] += value * Math.cos(angle);
    right[i] += value * Math.sin(angle);
  };
  // 빠르게 올라와 지수로 사라지는 사인 부분음 하나
  function partial(at, freq, amp, decay, pan, attack = 0.002) {
    const start = Math.floor(at * rate);
    for (let i = start; i < frames; i++) {
      const t = (i - start) / rate;
      const env = Math.min(1, t / attack) * Math.exp(-t / decay);
      if (t > attack && env < 1e-5) break;
      put(i, Math.sin(TAU * freq * t) * env * amp, pan);
    }
  }
  // 1) 큰 금빛 종(0초 타격). [으뜸음 배율, 세기, 감쇠 시간(초), 팬]. 높은 부분음일수록 빨리 사라져 끝은 둥글고 따뜻하다.
  //    폭발 화음이 저역(C2~G4)을 채우므로 종은 허밍을 줄이고 타격 부분음(C5~C7)에 무게를 둔다.
  const C4 = hz(60);
  const BELL = [[0.5, 0.12, 1.4, 0], [1, 0.3, 1.0, 0], [1.25, 0.16, 0.75, -0.25], [1.5, 0.17, 0.7, 0.25], [2, 0.5, 0.95, 0],
    [2.5, 0.2, 0.55, -0.4], [3, 0.22, 0.5, 0.4], [4, 0.24, 0.38, -0.3], [5.04, 0.16, 0.26, 0.45], [6.02, 0.12, 0.2, -0.45],
    [8.03, 0.09, 0.15, 0.3], [10.1, 0.06, 0.1, -0.2], [12.2, 0.03, 0.07, 0.2]];
  BELL.forEach(([ratio, amp, decay, pan], index) => {
    partial(0, C4 * ratio, amp, decay, pan);
    // 살짝 어긋난 쌍둥이 부분음을 반대편에 두어 천천히 일렁이고 넓게 들리게 한다(모노로 합쳐도 상쇄되지 않는다).
    partial(0, C4 * ratio * 1.0018, amp * 0.4, decay * 0.9, pan ? -pan * 1.2 : (index % 2 ? 0.55 : -0.55));
  });
  // 작은 금빛 차임(C6·G6)이 10ms 뒤에 겹쳐 '퉁-팅' 하고 반짝인다.
  for (const [midi, amp, decay, pan] of [[84, 0.16, 0.6, 0.25], [91, 0.12, 0.45, -0.3], [96, 0.06, 0.22, 0.1], [103, 0.03, 0.12, -0.1]]) partial(0.01, hz(midi), amp, decay, pan);
  // 2) 부드러운 말렛: 3kHz 아래로 거른 아주 짧은 잡음(딱딱한 클릭 없이 '퉁')
  {
    let low = 0;
    for (let i = 0; i < rate * 0.05; i++) {
      low += (random() * 2 - 1 - low) * 0.35;
      put(i, low * Math.exp(-i / rate / 0.006) * 0.5, 0);
    }
  }
  // 3) 따뜻한 C장조 패드(C3·G3·C4·E4·G4). 좌우로 조금 어긋난 두 목소리가 합창처럼 넓게 퍼진다.
  const PAD = [[48, 0.04, 0], [55, 0.03, -0.3], [60, 0.03, 0.3], [64, 0.028, -0.2], [67, 0.025, 0.2]];
  for (const [midi, amp, pan] of PAD) {
    for (const side of [-1, 1]) {
      const freq = hz(midi) * 2 ** (side * 4 / 1200);
      const start = Math.floor(0.03 * rate);
      for (let i = start; i < frames; i++) {
        const t = (i - start) / rate;
        const rise = t < 0.22 ? Math.sin((t / 0.22) * Math.PI / 2) ** 2 : 1;
        const env = rise * Math.exp(-Math.max(0, t - 0.22) / 1.0);
        const phase = TAU * freq * t;
        put(i, (Math.sin(phase) + 0.22 * Math.sin(2 * phase) + 0.06 * Math.sin(3 * phase)) * env * amp * 0.5, pan + side * 0.5);
      }
    }
  }
  // 4) 반짝임 알갱이 16개: 처음엔 촘촘하고 점점 드문드문, C장조 5음 음계의 높은 음이 좌우로 흩어진다.
  const GLITTER = [84, 86, 88, 91, 93, 96, 98, 100];
  for (let k = 0; k < 16; k++) {
    const at = 0.08 + 1.05 * (k / 16) ** 1.5;
    const freq = hz(GLITTER[Math.floor(random() * GLITTER.length)]);
    const pan = (random() * 2 - 1) * 0.8;
    const amp = 0.1 * (1 - 0.55 * k / 16);
    partial(at, freq, amp, 0.11 + random() * 0.05, pan, 0.003);
    partial(at, freq * 2, amp * 0.25, 0.05, pan);
  }
  // 5) 빛기둥: 1.5kHz → 5kHz로 오르는 대역 잡음(좌우 따로라 넓게 들린다). 0.95초에 사라진다.
  for (const pan of [-0.6, 0.6]) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < Math.floor(0.95 * rate); i++) {
      const t = i / rate;
      const w = TAU * 1500 * (5000 / 1500) ** Math.min(1, t / 0.7) / rate;
      const alpha = Math.sin(w) / (2 * 1.6), cos = Math.cos(w);
      const x = random() * 2 - 1;
      const y = (alpha * x - alpha * x2 + 2 * cos * y1 - (1 - alpha) * y2) / (1 + alpha);
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      const env = (t < 0.25 ? Math.sin((t / 0.25) * Math.PI / 2) ** 2 : 1) * Math.max(0, 1 - Math.max(0, t - 0.25) / 0.7);
      put(i, y * env * 0.09, pan);
    }
  }
  let peak = 0;
  for (let i = 0; i < frames; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  const pcm = Buffer.alloc(44 + frames * 4);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(rate, 24); pcm.writeUInt32LE(rate * 4, 28); pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(frames * 4, 40);
  // 처음 1ms는 0에서 올리고, 1.2초부터 끝까지 코사인으로 0까지 내려 딸깍 소리 없이 끝난다.
  const fadeFrom = Math.floor(1.2 * rate);
  let energy = 0;
  for (let i = 0; i < frames; i++) {
    const head = Math.min(1, i / (rate * 0.001));
    const tail = i < fadeFrom ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (i - fadeFrom) / (frames - 1 - fadeFrom));
    const scale = 0.8 / peak * head * tail;
    const l = left[i] * scale, r = right[i] * scale;
    energy += (l * l + r * r) / 2;
    pcm.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    pcm.writeInt16LE(Math.round(r * 32767), 46 + i * 4);
  }
  const file = 'assets/audio/afterlight-gold-sting.flac';
  await writeFile(file, flacFromWav(pcm));
  console.log(JSON.stringify({ file, seconds, channels: 2, rate, peak: .8, rms: Math.sqrt(energy / frames), bytes: pcm.length }));
}

// 반딧불 장날 북 겹침(모노 22050Hz). v0.19부터 1탄 과수원 곡과 같은 120BPM의 4마디(16박)라 정확히 176400샘플(8초)이고,
// 엔진이 과수원 층(stem)의 박자·4마디 격자에 맞춰 반복 재생한다(옛 112BPM 구조곡 위에서는 깔지 않는다).
// 마디마다 3-3-2로 굴러가는 낮은 북(둥), 뒷박을 받는 높은 북(딱, 채로 친 면), 음악 하이햇이 비운 16분음 자리의 작은 방울. 4마디째는 채움.
// 북 소리는 한 번씩만 합성해 두고 세기만 바꿔 더하며, 루프 끝을 넘는 꼬리는 처음에 더해 이음매가 없다.
if (want('drums')) {
  const rate = 22050, beat = 60 / 120, length = Math.round(beat * 16 * rate);
  const samples = new Float32Array(length);
  let seed = 4021;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;
  const render = (seconds, wave) => {
    const out = new Float32Array(Math.round(seconds * rate));
    for (let i = 0; i < out.length; i++) out[i] = wave(i / rate);
    return out;
  };
  let rumble = 0;
  const DRUMS = {
    // 둥: 170Hz에서 74Hz로 떨어지는 낮은 북 + 저역 잡음
    low: render(0.4, t => {
      rumble += (rand() - rumble) * 0.2;
      return Math.sin(2 * Math.PI * (74 * t + 6 * (1 - Math.exp(-t * 16)))) * Math.exp(-t * 9) + rumble * 0.5 * Math.exp(-t * 70);
    }),
    // 딱: 기음 + 나무 같은 2.3배 배음(폰 스피커에서도 들리게) + 약간의 잡음
    high: render(0.14, t => {
      const phase = 2 * Math.PI * (340 * t + 1.1 * (1 - Math.exp(-t * 40)));
      return (Math.sin(phase) * 0.7 + Math.sin(phase * 2.3) * 0.35 * Math.exp(-t * 30) + rand() * 0.25) * Math.exp(-t * 32);
    }),
    // 방울: 짧은 두 음 금속 울림
    bell: render(0.08, t => (Math.sin(2 * Math.PI * 2637 * t) * 0.6 + Math.sin(2 * Math.PI * 3951 * t) * 0.4) * Math.exp(-t * 45) * Math.min(1, t / 0.002)),
  };
  const hit = (sixteenth, kind, vol) => {
    const start = Math.round((sixteenth * beat / 4) * rate);
    const sound = DRUMS[kind];
    for (let i = 0; i < sound.length; i++) samples[(start + i) % length] += sound[i] * vol;
  };
  for (let bar = 0; bar < 4; bar++) {
    const at = bar * 16, last = bar === 3;
    for (const s of last ? [0, 6, 8, 10] : [0, 6, 10]) hit(at + s, 'low', s ? 0.45 : 0.55);
    for (const s of last ? [4, 12, 13, 14, 15] : bar % 2 ? [4, 12] : [4, 12, 14]) hit(at + s, 'high', last && s > 12 ? 0.3 + (s - 12) * 0.05 : 0.42);
    for (const s of [3, 7, 11, 15]) hit(at + s, 'bell', 0.075);
  }
  let peak = 0; for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
  const pcm = Buffer.alloc(44 + length * 2);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(rate, 24); pcm.writeUInt32LE(rate * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(length * 2, 40);
  let energy = 0;
  for (let i = 0; i < length; i++) {
    const value = samples[i] * 0.8 / peak; energy += value * value;
    pcm.writeInt16LE(Math.round(value * 32767), 44 + i * 2);
  }
  const file = 'assets/audio/afterlight-market-drums.flac';
  await writeFile(file, flacFromWav(pcm));
  console.log(JSON.stringify({ file, beats: 16, samples: length, seconds: length / rate, peak: .8, rms: Math.sqrt(energy / length), bytes: pcm.length }));
}

// ───────────── v0.19 합성 도구: 1탄 과수원 적응형 층(stem) · 중간 보스 곡 · 보스 곡 · 징글 ─────────────
// 모두 22050Hz 모노 16비트로 쓴다. 악기는 한 음씩 Float32Array로 만들어 트랙에 더하고, 루프 곡은 끝을 넘는 꼬리를 처음에 더한다.
// 필터·잔향처럼 상태가 있는 처리는 루프를 두 바퀴 흘려 둘째 바퀴를 쓴다(이음매에서 상태가 그대로 이어진다).
// 국악기 색(가야금 뜯기·대금·장구·북·꽹과리·징)을 신스 패드·베이스와 섞어 '등불 과수원의 밤' 정체성을 만든다.
const SR = 22050;
const TAU = Math.PI * 2;
const hzOf = midi => 440 * 2 ** ((midi - 69) / 12);
function makeRandom(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}
// 상태 변수 필터(TPT). mode 0 저역, 1 대역(정점 1), 2 고역. 주파수를 표본마다 바꿔도 안정하다.
function makeSvf() {
  let ic1 = 0, ic2 = 0, lastF = -1, lastQ = -1, a1 = 0, a2 = 0, a3 = 0, k = 1;
  return (x, freq, q, mode) => {
    if (freq !== lastF || q !== lastQ) {
      const g = Math.tan(Math.PI * Math.min(Math.max(freq, 10), SR * 0.45) / SR);
      k = 1 / q; a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; lastF = freq; lastQ = q;
    }
    const v3 = x - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2;
    return mode === 0 ? v2 : mode === 1 ? k * v1 : x - k * v1 - v2;
  };
}
// 띠 제한 톱니·사각의 꺾임 보정(PolyBLEP): 22050Hz에서도 높은 음의 접힘 잡음이 적다.
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
const rise = (t, a) => (t >= a ? 1 : 0.5 - 0.5 * Math.cos((Math.PI * t) / a)); // 올린 코사인 오름
const fall = (t, dur, r) => (t <= dur ? 1 : Math.max(0, 1 - (t - dur) / r)); // dur 뒤 r초에 걸쳐 0으로
const decayMul = tau => Math.exp(-1 / (tau * SR));

// 트랙: add(초, 파형, 음량). 루프면 끝을 넘는 부분을 처음에 더하고, 아니면 잘라 낸다.
function makeTrack(seconds, loop) {
  const length = Math.round(seconds * SR);
  const data = new Float32Array(length);
  return {
    data, length, loop,
    add(at, wave, gain = 1) {
      const start = Math.round(at * SR);
      for (let i = 0; i < wave.length; i++) {
        let k = start + i;
        if (loop) k %= length;
        else if (k >= length) break;
        if (k >= 0) data[k] += wave[i] * gain;
      }
    },
  };
}

// ── 타악기 ──
function kickHit({ f0 = 150, f1 = 47, decay = 0.26, click = 0.4, drive = 2.2, seed = 11 } = {}) {
  const n = Math.round((decay * 5 + 0.01) * SR), out = new Float32Array(n), rand = makeRandom(seed);
  let phase = 0, lp = 0;
  const norm = 1 / Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    phase += (TAU * (f1 + (f0 - f1) * Math.exp(-t / 0.03))) / SR;
    lp += (rand() * 2 - 1 - lp) * 0.45;
    const body = Math.sin(phase) * Math.min(1, t / 0.0015) * Math.exp(-t / decay);
    out[i] = Math.tanh((body + lp * click * Math.exp(-t / 0.004)) * drive) * norm * Math.min(1, (n - i) / 200);
  }
  return out;
}
function snareHit({ tone = 190, decay = 0.12, bright = 3000, noise = 1, seed = 23 } = {}) {
  const n = Math.round(0.5 * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf(), hp = makeSvf();
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    phase += (TAU * tone * (1 + 0.3 * Math.exp(-t / 0.012))) / SR;
    const body = (Math.sin(phase) + 0.4 * Math.sin(phase * 1.6)) * Math.exp(-t / 0.055) * 0.55;
    const sn = hp(bp(rand() * 2 - 1, bright, 0.6, 1), 700, 0.7, 2) * Math.exp(-t / decay) * noise * 1.3;
    out[i] = (body + sn) * Math.min(1, t / 0.0008);
  }
  return out;
}
function clapHit({ seed = 29 } = {}) {
  const n = Math.round(0.35 * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let env = t >= 0.024 ? Math.exp(-(t - 0.024) / 0.1) : 0;
    for (const s of [0, 0.008, 0.016]) if (t >= s && t < s + 0.009) env = Math.max(env, Math.exp(-(t - s) / 0.0028));
    out[i] = bp(rand() * 2 - 1, 1250, 1.1, 1) * env * 1.4;
  }
  return out;
}
function hatHit({ open = false, seed = 31 } = {}) {
  const d = open ? 0.2 : 0.032;
  const n = Math.round((d * 6 + 0.01) * SR), out = new Float32Array(n), rand = makeRandom(seed), hp = makeSvf(), bp = makeSvf();
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p1 += (TAU * 3120) / SR; p2 += (TAU * 4470) / SR;
    const metal = (Math.sin(p1) > 0 ? 0.5 : -0.5) + (Math.sin(p2) > 0 ? 0.5 : -0.5);
    const x = hp((rand() * 2 - 1) * 0.8 + metal * 0.25, 6200, 0.7, 2);
    out[i] = (x * 0.7 + bp(x, 8600, 1.2, 1) * 0.6) * Math.exp(-t / d) * Math.min(1, t / 0.0006);
  }
  return out;
}
function shakerHit({ seed = 37 } = {}) {
  const n = Math.round(0.16 * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = bp(rand() * 2 - 1, 5200, 1.4, 1) * rise(t, 0.012) * Math.exp(-Math.max(0, t - 0.012) / 0.035);
  }
  return out;
}
// 장구: 'kung'(궁편, 낮고 둥근 울림) / 'deok'(채편, 채로 친 마른 '덕').
function jangguHit(kind, { seed = 41 } = {}) {
  const n = Math.round(0.6 * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf(), lp = makeSvf();
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const w = rand() * 2 - 1;
    if (kind === 'kung') {
      p1 += (TAU * (80 + 32 * Math.exp(-t / 0.04))) / SR;
      p2 += (TAU * (131 + 40 * Math.exp(-t / 0.03))) / SR;
      const x = Math.sin(p1) * Math.exp(-t / 0.28) + Math.sin(p2) * 0.4 * Math.exp(-t / 0.09) + lp(w, 650, 0.7, 0) * Math.exp(-t / 0.015);
      out[i] = Math.tanh(x * 1.6) * Math.min(1, t / 0.002);
    } else {
      p1 += (TAU * (410 + 130 * Math.exp(-t / 0.008))) / SR;
      p2 += (TAU * 1130) / SR;
      out[i] = (Math.sin(p1) * Math.exp(-t / 0.045) * 0.6 + Math.sin(p2) * Math.exp(-t / 0.02) * 0.25 + bp(w, 2600, 1.3, 1) * Math.exp(-t / 0.018) * 1.1) * Math.min(1, t / 0.0005);
    }
  }
  return out;
}
// 북(큰 북): 낮게 떨어지는 울림 + 가죽 잡음, 부드러운 포화.
function bukHit({ f0 = 66, decay = 0.55, drive = 1.6, seed = 51 } = {}) {
  const n = Math.round((decay * 4 + 0.05) * SR), out = new Float32Array(n), rand = makeRandom(seed), lp = makeSvf();
  let p1 = 0, p2 = 0;
  const norm = 1 / Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p1 += (TAU * f0 * (1 + 0.38 * Math.exp(-t / 0.035))) / SR;
    p2 += (TAU * f0 * 1.48 * (1 + 0.2 * Math.exp(-t / 0.03))) / SR;
    const x = Math.sin(p1) * Math.exp(-t / decay) + Math.sin(p2) * 0.35 * Math.exp(-t / 0.18) + lp(rand() * 2 - 1, 480, 0.7, 0) * 0.9 * Math.exp(-t / 0.035);
    out[i] = Math.tanh(x * drive) * norm * Math.min(1, t / 0.0015) * Math.min(1, (n - i) / 300);
  }
  return out;
}
// 꽹과리: 어긋난 금속 부분음. damped면 손으로 막은 짧은 '깽'.
function kkwaengHit({ damped = true, f0 = 960, seed = 61 } = {}) {
  const ratios = [1, 1.47, 1.93, 2.52, 2.95, 3.61], amps = [1, 0.72, 0.55, 0.42, 0.3, 0.2];
  const decays = damped ? [0.06, 0.05, 0.045, 0.035, 0.03, 0.025] : [0.75, 0.52, 0.4, 0.27, 0.19, 0.13];
  const n = Math.round((decays[0] * 6 + 0.02) * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf();
  const env = amps.slice(), mul = decays.map(decayMul), ph = ratios.map(() => rand() * TAU);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 6; k++) {
      ph[k] += (TAU * f0 * ratios[k]) / SR;
      s += Math.sin(ph[k]) * env[k] + Math.sin(ph[k] * 1.0021) * env[k] * 0.4;
      env[k] *= mul[k];
    }
    out[i] = (s / 4.3 + bp(rand() * 2 - 1, 3500, 1.2, 1) * Math.exp(-t / 0.005) * 0.6) * Math.min(1, t / 0.0005);
  }
  return out;
}
// 징: 낮은 부분음이 천천히 맥놀이하며 '우웅' 하고 살짝 오른다(채에 천을 감아 부드러운 시작).
function jingHit({ f0 = 92, dur = 3.4, seed = 71 } = {}) {
  const ratios = [1, 2.04, 2.71, 3.36, 4.25, 5.5], amps = [1, 0.55, 0.42, 0.3, 0.18, 0.1], decays = [2.8, 1.7, 1.2, 0.8, 0.5, 0.3];
  const n = Math.round(dur * SR), out = new Float32Array(n), rand = makeRandom(seed), lp = makeSvf();
  const env = amps.slice(), mul = decays.map(decayMul), ph = ratios.map(() => 0), tw = ratios.map(() => rand() * TAU);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const bend = 1 + 0.03 * (1 - Math.exp(-t / 0.7));
    let s = 0;
    for (let k = 0; k < 6; k++) {
      const f = f0 * ratios[k] * bend;
      ph[k] += (TAU * f) / SR;
      tw[k] += (TAU * (f + 1.2 * ratios[k])) / SR;
      s += (Math.sin(ph[k]) + 0.6 * Math.sin(tw[k])) * env[k];
      env[k] *= mul[k];
    }
    out[i] = (s / 2.6 + lp(rand() * 2 - 1, 300, 0.7, 0) * Math.exp(-t / 0.03) * 0.5) * rise(t, 0.012) * Math.min(1, (n - i) / 2000);
  }
  return out;
}
function cymbalHit({ decay = 1.3, seed = 171 } = {}) {
  const n = Math.round(decay * 4 * SR), out = new Float32Array(n), rand = makeRandom(seed), hp = makeSvf(), bp = makeSvf();
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p1 += (TAU * 5300) / SR; p2 += (TAU * 7900) / SR;
    const w = rand() * 2 - 1;
    const x = hp(w, 4200, 0.7, 2) * 0.7 + bp(w, 6400, 2, 1) * 0.5 + (Math.sin(p1) + Math.sin(p2)) * 0.04;
    out[i] = x * Math.exp(-t / decay) * Math.min(1, t / 0.001) * Math.min(1, (n - i) / 2000);
  }
  return out;
}

// ── 선율·화음 악기 ──
// 가야금 뜯기: 뜯는 자리(0.21)에 맞춘 부분음 + 줄마다 다른 사라짐 + 농현(뒤에 커지는 떨림)·밀어 올리는 시작(scoop 센트).
function gayageumNote(midi, dur, { vib = 0, scoop = 0, bright = 1, ring = 1.3, seed = 81 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + 0.25 + ring * 0.6) * SR), out = new Float32Array(n), rand = makeRandom(seed), lp = makeSvf();
  const K = Math.max(1, Math.min(14, Math.floor((SR * 0.45) / f0)));
  const amps = [], mul = [], ratios = [], ph = [];
  let norm = 0;
  for (let k = 1; k <= K; k++) {
    amps.push((Math.abs(Math.sin(k * Math.PI * 0.21)) / k ** 1.1) * (k > 3 ? bright ** (k - 3) : 1));
    mul.push(decayMul(ring / (1 + 0.55 * (k - 1))));
    ratios.push(k * Math.sqrt(1 + 0.00012 * k * k));
    ph.push(0);
    norm += amps[k - 1];
  }
  const env = amps.slice();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const v = vib * Math.min(1, Math.max(0, (t - 0.16) / 0.3)) * Math.sin(TAU * 5.3 * Math.max(0, t - 0.16));
    const f = f0 * 2 ** ((v - scoop * Math.exp(-t / 0.035)) / 1200);
    let s = 0;
    for (let k = 0; k < K; k++) {
      ph[k] += (TAU * f * ratios[k]) / SR;
      s += Math.sin(ph[k]) * env[k];
      env[k] *= mul[k];
    }
    const damp = t > dur ? Math.exp(-(t - dur) / 0.09) : 1;
    const pluck = (rand() * 2 - 1) * Math.exp(-t / 0.003) * 0.22;
    out[i] = lp((s / norm) * damp + pluck, 3800, 0.6, 0) * Math.min(1, t / 0.0015) * Math.min(1, (n - i) / 200);
  }
  return out;
}
// 대금: 배음 몇 개 + 숨소리 + 청(갈대막)의 가는 떨림. 시작은 아래에서 밀어 올리고 0.25초 뒤 떨림이 붙는다.
function daegeumNote(midi, dur, { vib = 20, breath = 1, seed = 91 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + 0.3) * SR), out = new Float32Array(n), rand = makeRandom(seed);
  const bp = makeSvf(), hp = makeSvf(), buzz = makeSvf();
  const H = [1, 0.42, 0.2, 0.09, 0.04];
  let phase = 0, drift = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    if ((i & 31) === 0) drift += ((rand() * 2 - 1) * 3 - drift) * 0.05;
    const v = vib * Math.min(1, Math.max(0, (t - 0.25) / 0.35)) * Math.sin(TAU * 5.1 * Math.max(0, t - 0.25));
    const f = f0 * 2 ** ((v - 45 * Math.exp(-t / 0.05) + drift) / 1200);
    phase += (TAU * f) / SR;
    let tone = 0;
    for (let h = 0; h < 5; h++) if (f * (h + 1) < SR * 0.45) tone += Math.sin(phase * (h + 1)) * H[h];
    const amp = rise(t, 0.07) * fall(t, dur, 0.14) * (1 + 0.06 * Math.sin(TAU * 0.8 * t));
    const w = rand() * 2 - 1;
    const air = bp(w, Math.min(f * 2.1, SR * 0.4), 2.2, 1) * 0.1 * breath + hp(w, 5000, 0.7, 2) * 0.018 * breath;
    const reed = buzz(Math.sin(phase) > 0 ? 1 : -1, 3300, 3, 1) * 0.03;
    out[i] = (tone / 1.6 + air + reed) * amp;
  }
  return out;
}
function padNote(midi, dur, { cutoff = 1400, detune = 9, attack = 0.4, rel = 0.7, seed = 101 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + rel + 0.05) * SR), out = new Float32Array(n), rand = makeRandom(seed), lp = makeSvf();
  const det = [-detune, 0, detune].map(c => (f0 * 2 ** (c / 1200)) / SR);
  const ph = det.map(() => rand());
  const lfo = rand() * TAU;
  let c = cutoff;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (let v = 0; v < 3; v++) {
      ph[v] += det[v];
      if (ph[v] >= 1) ph[v] -= 1;
      s += 2 * ph[v] - 1 - blep(ph[v], det[v]);
    }
    if ((i & 15) === 0) c = cutoff * (1 + 0.15 * Math.sin(TAU * 0.21 * t + lfo)); // 필터가 천천히 숨 쉰다(16표본마다 갱신)
    out[i] = lp(s / 3, c, 0.75, 0) * rise(t, attack) * fall(t, dur, rel);
  }
  return out;
}
function bassNote(midi, dur, { cutoff = 420, env = 1500, drive = 1.5, sub = 0.35 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + 0.04) * SR), out = new Float32Array(n), lp = makeSvf();
  const dt = f0 / SR, norm = 1 / Math.tanh(drive);
  let p = 0, ps = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p += dt;
    if (p >= 1) p -= 1;
    ps += (TAU * f0 * 0.5) / SR;
    const f = lp(2 * p - 1 - blep(p, dt), cutoff + env * Math.exp(-t / 0.08), 0.9, 0);
    const amp = Math.min(1, t / 0.004) * (0.7 + 0.3 * Math.exp(-t / 0.12)) * fall(t, dur, 0.03);
    out[i] = Math.tanh((f + Math.sin(ps) * sub) * drive * amp) * norm;
  }
  return out;
}
function subNote(midi, dur) {
  const f0 = hzOf(midi), n = Math.round((dur + 0.3) * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    out[i] = Math.sin((TAU * f0 * i) / SR) * rise(t, 0.05) * fall(t, dur, 0.25);
  }
  return out;
}
// 오르골·첼레스타 같은 종: 거의 정수배 부분음이 위로 갈수록 빨리 사라지고, 빗살 같은 높은 '틱'이 아주 짧게 붙는다.
function bellNote(midi, { decay = 1.2, tick = 0.15 } = {}) {
  const f0 = hzOf(midi), ratios = [1, 2, 3, 4.07, 5.19], amps = [1, 0.3, 0.12, 0.1, 0.05], scale = [1, 0.45, 0.3, 0.2, 0.12];
  const n = Math.round((decay * 4 + 0.05) * SR), out = new Float32Array(n);
  const env = amps.map((a, k) => (f0 * ratios[k] < SR * 0.45 ? a : 0)), mul = scale.map(s => decayMul(decay * s));
  let tk = tick;
  const tm = decayMul(0.012);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 5; k++) {
      s += Math.sin((TAU * f0 * ratios[k] * i) / SR) * env[k];
      env[k] *= mul[k];
    }
    if (f0 * 5.95 < SR * 0.45) s += Math.sin((TAU * f0 * 5.95 * i) / SR) * tk;
    tk *= tm;
    out[i] = (s / 1.4) * Math.min(1, t / 0.002) * Math.min(1, (n - i) / 300);
  }
  return out;
}
function stringNote(midi, dur, { stacc = false, cutoff = 2400, vib = 8, attack = 0.14, seed = 131 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + (stacc ? 0.1 : 0.35)) * SR), out = new Float32Array(n), rand = makeRandom(seed), lp = makeSvf();
  const det = [-7, 0, 7].map(c => 2 ** (c / 1200));
  const ph = det.map(() => rand());
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const v = stacc ? 0 : vib * Math.min(1, Math.max(0, (t - 0.2) / 0.3)) * Math.sin(TAU * 5.4 * t);
    const fv = f0 * 2 ** (v / 1200);
    let s = 0;
    for (let k = 0; k < 3; k++) {
      const dt = (fv * det[k]) / SR;
      ph[k] += dt;
      if (ph[k] >= 1) ph[k] -= 1;
      s += 2 * ph[k] - 1 - blep(ph[k], dt);
    }
    const c = stacc ? cutoff * (0.55 + 0.7 * Math.exp(-t / 0.04)) : cutoff;
    const amp = stacc ? Math.min(1, t / 0.004) * Math.exp(-t / 0.075) * fall(t, dur, 0.03) : rise(t, attack) * fall(t, dur, 0.28);
    out[i] = lp(s / 3, c, 0.7, 0) * amp;
  }
  return out;
}
function brassNote(midi, dur, { bright = 1, attack = 0.03, vib = 9, seed = 141 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + 0.15) * SR), out = new Float32Array(n), rand = makeRandom(seed), lp = makeSvf();
  const det = [-5, 5].map(c => 2 ** (c / 1200));
  const ph = [rand(), rand(), rand()];
  const norm = 1 / Math.tanh(1.2);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const v = vib * Math.min(1, Math.max(0, (t - 0.3) / 0.3)) * Math.sin(TAU * 5.5 * t);
    const fv = f0 * 2 ** (v / 1200);
    let s = 0;
    for (let k = 0; k < 2; k++) {
      const dt = (fv * det[k]) / SR;
      ph[k] += dt;
      if (ph[k] >= 1) ph[k] -= 1;
      s += 2 * ph[k] - 1 - blep(ph[k], dt);
    }
    const dq = fv / SR;
    ph[2] += dq;
    if (ph[2] >= 1) ph[2] -= 1;
    s += ((ph[2] < 0.5 ? 1 : -1) + blep(ph[2], dq) - blep((ph[2] + 0.5) % 1, dq)) * 0.3;
    const c = 450 + 2600 * bright * (1 - Math.exp(-t / 0.02)) * (0.55 + 0.45 * Math.exp(-t / 0.25));
    const amp = rise(t, attack) * fall(t, dur, 0.1);
    out[i] = Math.tanh(lp(s / 2.3, c, 1.0, 0) * 1.2 * amp) * norm;
  }
  return out;
}
const VOWELS = { a: [750, 1150, 2500], o: [520, 860, 2450], u: [330, 870, 2250] };
function choirNote(midi, dur, { vowel = 'a', seed = 151 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + 0.5) * SR), out = new Float32Array(n), rand = makeRandom(seed);
  const fs = VOWELS[vowel], filters = fs.map(() => makeSvf()), gains = [1, 0.55, 0.3], qs = [5, 7, 9];
  const ph = [rand(), rand()], det = [-8, 8].map(c => 2 ** (c / 1200)), br = makeSvf();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const fv = f0 * 2 ** ((14 * Math.sin(TAU * 5.1 * t + ph[0] * 6)) / 1200);
    let s = 0;
    for (let k = 0; k < 2; k++) {
      const dt = (fv * det[k]) / SR;
      ph[k] += dt;
      if (ph[k] >= 1) ph[k] -= 1;
      s += 2 * ph[k] - 1 - blep(ph[k], dt);
    }
    let y = 0;
    for (let k = 0; k < 3; k++) y += filters[k](s, fs[k], qs[k], 1) * gains[k];
    y += br(rand() * 2 - 1, fs[1], 3, 1) * 0.03;
    out[i] = y * rise(t, 0.3) * fall(t, dur, 0.45);
  }
  return out;
}
// 차오르는 바람(대역 잡음이 위로 쓸림) + 같이 오르는 사인.
function riserFx(dur, { from = 300, to = 5200, seed = 161 } = {}) {
  const n = Math.round(dur * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf();
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = t / dur;
    const f = from * (to / from) ** k;
    ph += (TAU * f * 0.25) / SR;
    out[i] = (bp(rand() * 2 - 1, f, 2.5, 1) + Math.sin(ph) * 0.15) * k * k * Math.min(1, (n - i) / 120);
  }
  return out;
}
function whooshFx(dur, { from = 500, to = 4000, q = 1.2, seed = 167 } = {}) {
  const n = Math.round(dur * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf();
  for (let i = 0; i < n; i++) {
    const k = i / n;
    out[i] = bp(rand() * 2 - 1, from * (to / from) ** k, q, 1) * Math.sin(Math.PI * k) ** 1.5;
  }
  return out;
}
function sparkleNote(midi, { decay = 0.13 } = {}) {
  const f0 = hzOf(midi), n = Math.round((decay * 5 + 0.01) * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const s = Math.sin((TAU * f0 * i) / SR) + (f0 * 2 < SR * 0.45 ? 0.25 * Math.sin((TAU * f0 * 2 * i) / SR) * Math.exp(-t / (decay * 0.4)) : 0);
    out[i] = s * Math.min(1, t / 0.003) * Math.exp(-t / decay);
  }
  return out;
}
function coinPing(freq) {
  const n = Math.round(0.4 * SR), out = new Float32Array(n), ratios = [1, 2.76, 5.4], decays = [0.09, 0.05, 0.03], amps = [1, 0.5, 0.25];
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 3; k++) if (freq * ratios[k] < SR * 0.45) s += Math.sin((TAU * freq * ratios[k] * i) / SR) * amps[k] * Math.exp(-t / decays[k]);
    out[i] = s * Math.min(1, t / 0.001);
  }
  return out;
}
// 귀뚜라미: 4.3kHz 근처의 짧은 펄스 3~4개(초당 30번)가 한 울음. 아주 작게 깐다.
function cricketChirp({ freq = 4300, pulses = 3 } = {}) {
  const period = 0.034, on = 0.02, n = Math.round((pulses * period + 0.02) * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = Math.floor(t / period), u = t - k * period;
    if (k >= pulses || u > on) continue;
    out[i] = Math.sin((TAU * freq * i) / SR) * Math.sin((Math.PI * u) / on) ** 2;
  }
  return out;
}

// ── 처리 ──
// 루프에 상태 있는 처리를 건다: 두 바퀴 흘리고 둘째 바퀴를 돌려준다(꼬리가 처음으로 이어진다).
function loopProcess(x, step) {
  const n = x.length, out = new Float32Array(n);
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const y = step(x[i]);
    if (pass) out[i] = y;
  }
  return out;
}
// 프리버브 식 잔향(빗살 8 + 전대역 통과 4, 22050Hz에 맞춘 길이). room이 클수록 길고, damp가 클수록 어둡다.
function makeReverb({ room = 0.8, damp = 0.35 } = {}) {
  const combs = [557, 593, 641, 677, 709, 743, 779, 809].map(len => ({ buf: new Float32Array(len), i: 0, store: 0 }));
  const aps = [277, 219, 171, 113].map(len => ({ buf: new Float32Array(len), i: 0 }));
  return x => {
    const input = x * 0.03;
    let out = 0;
    for (let c = 0; c < 8; c++) {
      const comb = combs[c];
      const y = comb.buf[comb.i];
      comb.store = y * (1 - damp) + comb.store * damp;
      comb.buf[comb.i] = input + comb.store * room;
      if (++comb.i >= comb.buf.length) comb.i = 0;
      out += y;
    }
    for (let a = 0; a < 4; a++) {
      const ap = aps[a];
      const b = ap.buf[ap.i];
      ap.buf[ap.i] = out + b * 0.5;
      if (++ap.i >= ap.buf.length) ap.i = 0;
      out = b - out;
    }
    return out;
  };
}
function reverbLoop(x, { room = 0.8, damp = 0.35, wet = 0.25 } = {}) {
  const verb = makeReverb({ room, damp });
  return loopProcess(x, v => v + verb(v) * wet);
}
function reverbShot(x, { room = 0.8, damp = 0.35, wet = 0.25, tail = 1.2 } = {}) {
  const verb = makeReverb({ room, damp }), n = x.length + Math.round(tail * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = i < x.length ? x[i] : 0;
    out[i] = v + verb(v) * wet;
  }
  return out;
}
function highpassLoop(x, freq = 28) {
  const f = makeSvf();
  return loopProcess(x, v => f(v, freq, 0.7071, 2));
}
function highpassShot(x, freq = 28) {
  const f = makeSvf(), out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = f(x[i], freq, 0.7071, 2);
  return out;
}
const peakOf = x => x.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
function scaleBy(x, g) {
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}
function sumInto(dst, src, gain = 1) {
  for (let i = 0; i < dst.length; i++) dst[i] += src[i] * gain;
  return dst;
}
// 무릎(knee) 위만 tanh로 부드럽게 눌러 ceiling을 넘지 않게 한다(16비트 클리핑 방지, 대부분의 표본은 그대로).
function softCeiling(x, ceiling = 0.95) {
  const knee = ceiling * 0.82, room = ceiling - knee;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > knee) x[i] = Math.sign(x[i]) * (knee + room * Math.tanh((a - knee) / room));
  }
  return x;
}
// K가중 통합 음량(BS.1770, 400ms 블록 게이팅) 근사: 곡끼리 크기를 맞출 때 쓴다.
function lufsOf(x) {
  const shelf = (() => {
    const A = 10 ** (3.99984 / 40), w0 = (TAU * 1681.97) / SR, cos = Math.cos(w0), alpha = Math.sin(w0) / (2 * 0.7071752);
    const b = [A * ((A + 1) + (A - 1) * cos + 2 * Math.sqrt(A) * alpha), -2 * A * ((A - 1) + (A + 1) * cos), A * ((A + 1) + (A - 1) * cos - 2 * Math.sqrt(A) * alpha)];
    const a = [(A + 1) - (A - 1) * cos + 2 * Math.sqrt(A) * alpha, 2 * ((A - 1) - (A + 1) * cos), (A + 1) - (A - 1) * cos - 2 * Math.sqrt(A) * alpha];
    return [b, a];
  })();
  const hp = (() => {
    const w0 = (TAU * 38.13) / SR, cos = Math.cos(w0), alpha = Math.sin(w0) / (2 * 0.5003);
    return [[(1 + cos) / 2, -(1 + cos), (1 + cos) / 2], [1 + alpha, -2 * cos, 1 - alpha]];
  })();
  const run = ([b, a], input) => {
    const y = new Float32Array(input.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < input.length; i++) {
      const v = (b[0] * input[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2) / a[0];
      x2 = x1; x1 = input[i]; y2 = y1; y1 = v; y[i] = v;
    }
    return y;
  };
  const k = run(hp, run(shelf, x));
  const block = Math.round(0.4 * SR), hop = Math.round(0.1 * SR), powers = [];
  for (let s = 0; s + block <= k.length; s += hop) {
    let e = 0;
    for (let i = s; i < s + block; i++) e += k[i] * k[i];
    powers.push(e / block);
  }
  const L = p => -0.691 + 10 * Math.log10(p);
  let gated = powers.filter(p => L(p) > -70);
  if (!gated.length) return -70;
  const rel = L(gated.reduce((s, p) => s + p, 0) / gated.length) - 10;
  gated = gated.filter(p => L(p) > rel);
  return L(gated.reduce((s, p) => s + p, 0) / gated.length);
}
// 폰 스피커 대역(350Hz~9kHz) RMS(dB): 폰에서 실제로 들리는 크기. 옛 구조곡은 -20.2dB.
function phoneDbOf(x) {
  const h1 = makeSvf(), h2 = makeSvf(), l1 = makeSvf();
  let e = 0;
  for (let i = 0; i < x.length; i++) {
    const v = l1(h2(h1(x[i], 350, 0.7071, 2), 350, 0.7071, 2), 9000, 0.7071, 0);
    e += v * v;
  }
  return 10 * Math.log10(e / x.length + 1e-12);
}
// 22050Hz 모노 16비트로 쓴다(표본은 그대로 두고 FLAC으로 담는다). 넘는 표본은 잘라 내고 그 수를 알린다(0이어야 한다).
async function saveMono(file, x, extra = {}) {
  const pcm = Buffer.alloc(44 + x.length * 2);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4); pcm.write('WAVEfmt ', 8);
  pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(SR, 24); pcm.writeUInt32LE(SR * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(x.length * 2, 40);
  let clipped = 0, energy = 0;
  for (let i = 0; i < x.length; i++) {
    let v = x[i];
    if (Math.abs(v) > 1) { clipped++; v = Math.sign(v); }
    energy += v * v;
    pcm.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  await writeFile(file, flacFromWav(pcm));
  const info = { file, seconds: Math.round((x.length / SR) * 1000) / 1000, samples: x.length, peak: Math.round(peakOf(x) * 1000) / 1000, rms: Math.round(Math.sqrt(energy / x.length) * 10000) / 10000, lufs: Math.round(lufsOf(x) * 10) / 10, phone: Math.round(phoneDbOf(x) * 10) / 10, clipped, bytes: pcm.length, ...extra };
  console.log(JSON.stringify(info));
  return info;
}
// 저역 셸프(RBJ, 기울기 1)를 루프에 건다: 폰에서 안 들리는 저역을 덜어 같은 음량에서 중음이 더 들리게.
function lowShelfLoop(x, freq, gainDb) {
  const A = 10 ** (gainDb / 40), w0 = (TAU * freq) / SR, cos = Math.cos(w0), alpha = (Math.sin(w0) / 2) * Math.SQRT2, r = 2 * Math.sqrt(A) * alpha;
  const b0 = A * ((A + 1) - (A - 1) * cos + r), b1 = 2 * A * ((A - 1) - (A + 1) * cos), b2 = A * ((A + 1) - (A - 1) * cos - r);
  const a0 = (A + 1) + (A - 1) * cos + r, a1 = -2 * ((A - 1) + (A + 1) * cos), a2 = (A + 1) + (A - 1) * cos - r;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return loopProcess(x, v => {
    const y = (b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    return y;
  });
}
// 목표 음량(LUFS)에 맞추고, 최고점이 ceiling을 넘으면 그 위만 부드럽게 누른다.
function master(x, { lufs = -16, ceiling = 0.9 } = {}) {
  scaleBy(x, 10 ** ((lufs - lufsOf(x)) / 20));
  if (peakOf(x) > ceiling) softCeiling(x, ceiling);
  return x;
}

// 같은 저역통과(2극, 버터워스)를 루프에 건 사본: 단계별 합의 크기를 엔진과 같은 조건으로 재 보려고 쓴다.
function lowpassLoop(x, freq) {
  const f = makeSvf();
  return loopProcess(x, v => f(v, freq, 0.7071, 0));
}

// ── 1탄 과수원 적응형 층 4개: 120BPM 16마디(64박 = 정확히 32초 = 705600표본), A단조 ──
// 앞 8마디(A)는 가야금이 주제를 뜯고, 뒤 8마디(B)는 대금이 받는다. 진행 A: Am9 F C G Am9 F Dm7 Esus4-E / B: F G C Am9 Dm7 F G E.
// 층마다 따로 잔향을 걸어(층을 끄면 그 잔향도 함께 꺼진다) 같은 길이로 쓰고, 모든 층에 같은 배율을 곱해 층 사이 비율을 지킨다.
// root: 8분 베이스 음(바닥 사인은 낮으면 그대로, 높으면 한 옥타브 아래), pad: 패드 4성, tones: 현 오스티나토·분산화음 음
// v0.21: 막 층(acts)이 같은 진행 위에 얹히므로 화음표를 밖으로 꺼냈다(과수원 층 값은 그대로라 같은 바이트가 나온다).
// low: 2막 「한밤」 층의 어두운 패드 2성(옥타브 3, 화음의 3도·5도 자리)
const ORCHARD_CH = {
  Am9: { root: 45, pad: [60, 64, 67, 71], tones: [57, 60, 64, 67], low: [48, 52] },
  Fadd9: { root: 41, pad: [57, 60, 65, 67], tones: [53, 57, 60, 65], low: [48, 57] },
  C: { root: 48, pad: [55, 60, 64, 67], tones: [55, 60, 64, 67], low: [52, 55] },
  G: { root: 43, pad: [55, 59, 62, 67], tones: [55, 59, 62, 67], low: [50, 59] },
  Dm7: { root: 50, pad: [57, 60, 62, 65], tones: [57, 62, 65, 69], low: [53, 57] },
  Esus4: { root: 40, pad: [57, 59, 64, 69], tones: [57, 59, 64, 69], low: [52, 57] },
  E: { root: 40, pad: [56, 59, 64, 68], tones: [56, 59, 64, 68], low: [56, 59] },
};
const ORCHARD_PROG = ['Am9', 'Fadd9', 'C', 'G', 'Am9', 'Fadd9', 'Dm7', ['Esus4', 'E'], 'Fadd9', 'G', 'C', 'Am9', 'Dm7', 'Fadd9', 'G', 'E'];
const orchardChordAt = (bar, beatIn = 0) => ORCHARD_CH[Array.isArray(ORCHARD_PROG[bar]) ? ORCHARD_PROG[bar][beatIn < 2 ? 0 : 1] : ORCHARD_PROG[bar]];
const orchardSpans = bar => (Array.isArray(ORCHARD_PROG[bar]) ? [[0, 2], [2, 4]] : [[0, 4]]);
if (want('stage')) {
  const beat = 60 / AUDIO_STAGE.bpm, barS = beat * 4, seconds = beat * AUDIO_STAGE.beats;
  const s16 = beat / 4, s8 = beat / 2;
  const at = (bar, step16 = 0) => bar * barS + step16 * s16;
  const chordAt = orchardChordAt;
  const spans = orchardSpans;

  // 바탕: 따뜻한 패드(4성) + 바닥 사인 + 등불 오르골(마디마다 세 음) + 아주 작은 귀뚜라미
  const base = makeTrack(seconds, true);
  for (let bar = 0; bar < 16; bar++) {
    for (const [b0, b1] of spans(bar)) {
      const ch = chordAt(bar, b0), t0 = at(bar) + b0 * beat, len = (b1 - b0) * beat;
      ch.pad.forEach((midi, v) => base.add(t0, padNote(midi, len + 0.05, { cutoff: 2100, seed: 1000 + bar * 8 + v * 2 + b0 }), 0.2));
      base.add(t0, subNote(ch.root >= 45 ? ch.root - 12 : ch.root, len), 0.15);
    }
    (bar % 2 ? [1, 4, 6] : [1, 3, 6]).forEach((e, j) => {
      const ch = chordAt(bar, e / 2);
      base.add(at(bar) + e * s8, bellNote([ch.pad[2] + 12, ch.pad[3] + 12, ch.pad[1] + 24][j], { decay: 0.9 }), 0.1);
    });
  }
  {
    const rand = makeRandom(4242);
    for (let t = 0.3; t < seconds; t += 0.9 + rand() * 1.6) {
      const count = 2 + Math.floor(rand() * 2), freq = 4100 + rand() * 500;
      for (let c = 0; c < count; c++) base.add(t + c * 0.21, cricketChirp({ freq, pulses: rand() < 0.4 ? 4 : 3 }), 0.012);
    }
  }

  // 리듬: 킥(1·3박 + 당김) · 스네어(2·4박, B에서는 손뼉을 겹침) · 하이햇 8분 뒷박 · 셰이커 16분 · 장구 덕/쿵 · 채움 · 8분 베이스
  const rhythm = makeTrack(seconds, true);
  const K = kickHit({ click: 0.7 }), SN = snareHit(), CL = clapHit(), HC = hatHit(), HO = hatHit({ open: true, seed: 33 }), SH = shakerHit();
  const KUNG = jangguHit('kung'), DEOK = jangguHit('deok', { seed: 43 }), CR = cymbalHit(), BUK = bukHit();
  for (let bar = 0; bar < 16; bar++) {
    const fill = bar === 7 || bar === 15, late = bar >= 8;
    const kicks = fill ? [[0, 1], [8, 0.9]] : bar % 2 ? [[0, 1], [7, 0.5], [8, 0.9], [11, 0.45]] : [[0, 1], [7, 0.5], [8, 0.9]];
    kicks.forEach(([s, v]) => rhythm.add(at(bar, s), K, 0.48 * v));
    [[4, 0.8], [12, 0.85]].forEach(([s, v]) => rhythm.add(at(bar, s), SN, 0.5 * v));
    if (late) rhythm.add(at(bar, 12), CL, 0.22);
    if (bar % 2) rhythm.add(at(bar, 15), SN, 0.1);
    for (const s of [2, 6, 10, 14]) {
      const open = s === 14 && bar % 2;
      rhythm.add(at(bar, s), open ? HO : HC, open ? 0.12 : 0.18);
    }
    for (let s = 0; s < 16; s++) rhythm.add(at(bar, s), SH, s % 4 === 0 ? 0.055 : s % 2 ? 0.08 : 0.06);
    if (!fill) {
      rhythm.add(at(bar, 3), DEOK, 0.15);
      rhythm.add(at(bar, 10), KUNG, 0.16);
      if (late) rhythm.add(at(bar, 11), DEOK, 0.12);
    }
  }
  [[12, DEOK, 0.12], [13, KUNG, 0.18], [14, DEOK, 0.12], [15, DEOK, 0.14]].forEach(([s, w, g]) => rhythm.add(at(7, s), w, g));
  [[8, KUNG, 0.18], [9, DEOK, 0.1], [10, KUNG, 0.18], [11, DEOK, 0.12], [12, BUK, 0.35], [13, DEOK, 0.12], [14, BUK, 0.4], [15, DEOK, 0.16]]
    .forEach(([s, w, g]) => rhythm.add(at(15, s), w, g));
  rhythm.add(at(0), CR, 0.11);
  rhythm.add(at(8), CR, 0.09);
  for (let bar = 0; bar < 16; bar++) {
    for (let e = 0; e < 8; e++) {
      const ch = chordAt(bar, e / 2);
      const off = [0, 0, 12, 0, 0, 12, 0, 7][e], vel = [1, 0.6, 0.8, 0.65, 0.95, 0.6, 0.8, 0.7][e];
      rhythm.add(at(bar) + e * s8, bassNote(ch.root + off, s8 * 0.82, { cutoff: 650, env: 1800, drive: 2, sub: 0.2 }), 0.3 * vel);
    }
  }

  // 선율: 가야금 주제(A) → 대금 응답(B, 가야금이 8분 분산화음으로 받침) → 15마디 끝 가야금 달음질이 루프 처음(A)으로 잇는다.
  // [마디, 8분 시작, 8분 길이, 음]
  const melody = makeTrack(seconds, true);
  const GA = [
    [0, 0, 1, 69], [0, 1, 1, 72], [0, 2, 2, 76], [0, 4, 1, 74], [0, 5, 1, 72], [0, 6, 2, 74],
    [1, 0, 3, 72], [1, 3, 1, 69], [1, 4, 4, 72],
    [2, 0, 1, 76], [2, 1, 1, 79], [2, 2, 1, 76], [2, 3, 1, 74], [2, 4, 2, 72], [2, 6, 1, 74], [2, 7, 1, 76],
    [3, 0, 4, 74], [3, 4, 2, 71], [3, 6, 2, 67],
    [4, 0, 1, 69], [4, 1, 1, 72], [4, 2, 2, 76], [4, 4, 1, 79], [4, 5, 1, 81], [4, 6, 1, 79], [4, 7, 1, 76],
    [5, 0, 2, 77], [5, 2, 1, 76], [5, 3, 1, 74], [5, 4, 2, 72], [5, 6, 2, 69],
    [6, 0, 1, 74], [6, 1, 1, 77], [6, 2, 2, 81], [6, 4, 1, 79], [6, 5, 1, 77], [6, 6, 1, 76], [6, 7, 1, 74],
    [7, 0, 4, 76], [7, 4, 1, 68], [7, 5, 1, 71], [7, 6, 2, 76],
  ];
  GA.forEach(([bar, e, len, midi], i) => melody.add(at(bar) + e * s8,
    gayageumNote(midi, len * s8, { vib: len >= 2 ? 22 : 0, scoop: i % 3 === 0 ? 35 : 12, ring: 1.4, seed: 2000 + i }), 0.5));
  const DA = [
    [8, 0, 3, 81], [8, 3, 1, 79], [8, 4, 2, 77], [8, 6, 2, 76],
    [9, 0, 3, 74], [9, 3, 1, 76], [9, 4, 4, 79],
    [10, 0, 2, 76], [10, 2, 2, 79], [10, 4, 3, 84], [10, 7, 1, 83],
    [11, 0, 6, 81], [11, 6, 1, 76], [11, 7, 1, 79],
    [12, 0, 2, 81], [12, 2, 2, 77], [12, 4, 2, 74], [12, 6, 2, 77],
    [13, 0, 3, 76], [13, 3, 1, 72], [13, 4, 4, 69],
    [14, 0, 2, 71], [14, 2, 2, 74], [14, 4, 3, 79], [14, 7, 1, 77],
    [15, 0, 6, 76],
  ];
  DA.forEach(([bar, e, len, midi], i) => melody.add(at(bar) + e * s8, daegeumNote(midi, len * s8 - 0.02, { vib: len >= 3 ? 24 : 12, seed: 3000 + i }), 0.36));
  for (let bar = 8; bar < 15; bar++) {
    for (let e = 0; e < 8; e++) {
      const ch = chordAt(bar, e / 2);
      melody.add(at(bar) + e * s8, gayageumNote(ch.tones[[0, 1, 2, 3, 2, 1, 2, 3][e]] + 12, s8 * 0.9, { ring: 0.7, bright: 0.85, seed: 4000 + bar * 8 + e }), e % 2 ? 0.1 : 0.13);
    }
  }
  [68, 71, 74, 76, 80].forEach((midi, i) => melody.add(at(15, 11 + i), gayageumNote(midi, s16 * 0.95, { ring: 0.8, seed: 4600 + i }), 0.24 + i * 0.025));

  // 긴장: 현 16분 오스티나토(스타카토) · 북 1·3박(4마디마다 몰아치기) · 꽹과리 막음 8분 뒷박 · B의 낮은 지속음 · 징 · 차오름
  const tension = makeTrack(seconds, true);
  const KD = kkwaengHit(), KO = kkwaengHit({ damped: false, seed: 63 }), JING = jingHit(), BK = bukHit({ f0: 74, decay: 0.45, seed: 53 });
  for (let bar = 0; bar < 16; bar++) {
    for (let s = 0; s < 16; s++) {
      const ch = chordAt(bar, s / 4);
      const midi = ch.tones[[0, 2, 1, 2, 0, 3, 1, 2][s % 8]];
      tension.add(at(bar, s), stringNote(midi, s16 * 0.9, { stacc: true, cutoff: 3200, seed: 5000 + bar * 16 + s }), s % 4 === 0 ? 0.42 : 0.3);
      tension.add(at(bar, s), stringNote(midi + 12, s16 * 0.8, { stacc: true, cutoff: 3800, seed: 5300 + bar * 16 + s }), s % 4 === 0 ? 0.2 : 0.13);
    }
    tension.add(at(bar, 0), BK, 0.22);
    tension.add(at(bar, 8), BK, 0.16);
    if (bar % 4 === 3) [[12, 0.16], [13.5, 0.18], [15, 0.22]].forEach(([s, g]) => tension.add(at(bar, s), BK, g));
    for (const s of [2, 6, 10, 14]) tension.add(at(bar, s), KD, 0.1);
    if (bar >= 8) tension.add(at(bar), stringNote(chordAt(bar).root, barS, { cutoff: 1200, attack: 0.25, vib: 6, seed: 5600 + bar }), 0.16);
  }
  tension.add(at(0), JING, 0.38);
  tension.add(at(8), JING, 0.3);
  tension.add(at(0), KO, 0.08);
  tension.add(at(8), KO, 0.07);
  tension.add(at(7, 8), riserFx(beat * 2), 0.16);
  tension.add(at(15, 8), riserFx(beat * 2, { seed: 163 }), 0.2);

  const stems = {
    base: highpassLoop(reverbLoop(base.data, { room: 0.86, damp: 0.45, wet: 0.4 }), 30),
    rhythm: highpassLoop(reverbLoop(rhythm.data, { room: 0.6, damp: 0.55, wet: 0.08 }), 30),
    melody: highpassLoop(reverbLoop(melody.data, { room: 0.84, damp: 0.35, wet: 0.32 }), 60),
    tension: highpassLoop(reverbLoop(tension.data, { room: 0.78, damp: 0.4, wet: 0.18 }), 110), // 낮은 울림은 리듬·바탕 층에 맡기고 폰 대역을 채운다
  };
  // 층끼리 크기(K가중): 바탕은 뒤로, 리듬이 앞에, 선율은 리듬 바로 아래, 긴장 층은 들어오면 또렷하게.
  const STEM_LUFS = { base: -24.5, rhythm: -19.5, melody: -20.5, tension: -21 };
  for (const [name, x] of Object.entries(stems)) scaleBy(x, 10 ** ((STEM_LUFS[name] - lufsOf(x)) / 20));
  // 단계 합(엔진과 같은 층 음량·저역통과). 1단계 합이 옛 구조곡(-16.1 LUFS)과 같은 크기가 되도록 모든 층에 같은 배율을 곱한다.
  const mixAt = level => {
    const mix = new Float32Array(stems.base.length), spec = AUDIO_STAGE.levels[level];
    for (const name of AUDIO_STAGE.stems) {
      if (!spec[name]) continue;
      const cut = spec[`${name}Cut`];
      sumInto(mix, cut ? lowpassLoop(stems[name], cut) : stems[name], spec[name]);
    }
    return mix;
  };
  const k = 10 ** ((-16.1 - lufsOf(mixAt(1))) / 20);
  for (const x of Object.values(stems)) {
    scaleBy(x, k);
    if (peakOf(x) > 0.97) softCeiling(x, 0.97);
  }
  for (const name of AUDIO_STAGE.stems) await saveMono(`assets/audio/afterlight-orchard-${name}.flac`, stems[name], { stem: name, bpm: AUDIO_STAGE.bpm, beats: AUDIO_STAGE.beats });
  for (let level = 0; level < AUDIO_STAGE.levels.length; level++) {
    const mix = mixAt(level);
    console.log(JSON.stringify({ stageLevel: level, lufs: Math.round(lufsOf(mix) * 10) / 10, phone: Math.round(phoneDbOf(mix) * 10) / 10, peak: Math.round(peakOf(mix) * 1000) / 1000 }));
  }
}

// ── 중간 보스 「왕밤송이」 곡: 144BPM 12마디(48박 = 20초), D단조. 말 달리듯 구르는 갤럽 북 + 16분 베이스 + 금관 엇박 찌르기 ──
// 0~3마디 꽹과리 몰이와 가시 튕김(높은 가야금), 4~7마디 금관 주제, 8~11마디 대금·현·합창이 받고 마지막에 차오른다.
if (want('midboss')) {
  const bpm = 144, beat = 60 / bpm, barS = beat * 4, bars = 12, seconds = barS * bars;
  const s16 = beat / 4, s8 = beat / 2;
  const at = (bar, s = 0) => bar * barS + s * s16;
  const CH = {
    Dm: { root: 38, tones: [62, 65, 69, 74], stab: [62, 65, 69] },
    Bb: { root: 46, tones: [62, 65, 70, 74], stab: [62, 65, 70] },
    A: { root: 45, tones: [61, 64, 69, 73], stab: [61, 64, 69] },
    C: { root: 48, tones: [60, 64, 67, 72], stab: [60, 64, 67] },
    Gm: { root: 43, tones: [62, 67, 70, 74], stab: [62, 67, 70] },
    A7: { root: 45, tones: [61, 64, 67, 73], stab: [61, 67, 69] },
  };
  const PROG = ['Dm', 'Dm', 'Bb', 'A', 'Dm', 'Dm', 'Bb', ['C', 'A'], 'Gm', 'Bb', 'A', 'A7'];
  const chordAt = (bar, beatIn = 0) => CH[Array.isArray(PROG[bar]) ? PROG[bar][beatIn < 2 ? 0 : 1] : PROG[bar]];
  const drums = makeTrack(seconds, true), music = makeTrack(seconds, true);
  const K = kickHit({ f0: 160, decay: 0.22, click: 0.7 }), SN = snareHit({ tone: 200, decay: 0.11 }), CL = clapHit({ seed: 27 });
  const HC = hatHit({ seed: 35 }), SH = shakerHit({ seed: 39 }), KUNG = jangguHit('kung', { seed: 45 }), DEOK = jangguHit('deok', { seed: 47 });
  const BK = bukHit({ f0: 70, decay: 0.4, seed: 55 }), CR = cymbalHit({ seed: 173 }), KD = kkwaengHit({ seed: 65 }), KO = kkwaengHit({ damped: false, seed: 67 });
  for (let bar = 0; bar < bars; bar++) {
    const fill = bar % 4 === 3;
    for (const s of fill ? [0, 6, 8] : [0, 6, 8, 14]) drums.add(at(bar, s), K, 0.42);
    for (const s of [4, 12]) { drums.add(at(bar, s), SN, 0.5); drums.add(at(bar, s), CL, 0.15); }
    for (let s = 0; s < 16; s += 2) drums.add(at(bar, s + 1), HC, 0.15);
    for (let s = 0; s < 16; s++) drums.add(at(bar, s), SH, s % 2 ? 0.07 : 0.045);
    drums.add(at(bar, 2), DEOK, 0.14);
    drums.add(at(bar, 10), DEOK, 0.12);
    drums.add(at(bar, 0), BK, 0.22);
    if (fill) [[12, KUNG, 0.2], [13, DEOK, 0.15], [14, BK, 0.32], [15, DEOK, 0.18]].forEach(([s, w, g]) => drums.add(at(bar, s), w, g));
    // 꽹과리 몰이(0~3, 8~11마디): 8분 막음 소리에 강약
    if (bar < 4 || bar >= 8) for (let s = 0; s < 16; s += 2) drums.add(at(bar, s), KD, [0.12, 0.05, 0.08, 0.05, 0.1, 0.05, 0.08, 0.06][s / 2]);
  }
  [0, 4, 8].forEach(bar => drums.add(at(bar), CR, 0.12));
  drums.add(at(0), KO, 0.1);
  drums.add(at(8), KO, 0.1);
  // 16분 베이스 오스티나토(근음·옥타브·5도·b7으로 몰아친다)
  for (let bar = 0; bar < bars; bar++) {
    for (let s = 0; s < 16; s++) {
      const ch = chordAt(bar, s / 4);
      const off = [0, 0, 12, 0, 0, 7, 12, 0, 0, 0, 12, 0, 10, 0, 7, 0][s];
      music.add(at(bar, s), bassNote(ch.root + off, s16 * 0.8, { cutoff: 700, env: 2200, drive: 2.2, sub: 0.1 }), s % 4 === 0 ? 0.2 : 0.15);
    }
  }
  // 금관 엇박 찌르기(16분 0·3·6·10): 짧고 밝게. 주제가 나오는 4~7마디는 작게.
  for (let bar = 0; bar < bars; bar++) {
    for (const s of [0, 3, 6, 10]) {
      const ch = chordAt(bar, s / 4);
      ch.stab.forEach((midi, v) => music.add(at(bar, s), brassNote(midi, s16 * 1.4, { bright: 1.1, attack: 0.012, seed: 6000 + bar * 16 + s * 3 + v }), bar >= 4 && bar < 8 ? 0.06 : 0.1));
    }
  }
  // 가시 튕김: 높은 가야금이 16분 뒷자리에서 콕콕(0~7마디)
  for (let bar = 0; bar < 8; bar++) {
    for (const s of [3, 7, 11, 15]) {
      const ch = chordAt(bar, s / 4);
      music.add(at(bar, s), gayageumNote(ch.tones[(bar + s) % 4] + 12, s16 * 0.7, { ring: 0.35, bright: 1.1, seed: 6400 + bar * 16 + s }), 0.15);
    }
  }
  // 금관 주제(4~7마디)
  const BR = [[4, 0, 2, 74], [4, 2, 1, 77], [4, 3, 1, 76], [4, 4, 2, 74], [4, 6, 2, 69],
    [5, 0, 1, 74], [5, 1, 1, 76], [5, 2, 1, 77], [5, 3, 1, 79], [5, 4, 3, 81], [5, 7, 1, 79],
    [6, 0, 2, 77], [6, 2, 2, 74], [6, 4, 2, 70], [6, 6, 2, 74],
    [7, 0, 2, 76], [7, 2, 2, 79], [7, 4, 2, 73], [7, 6, 2, 76]];
  BR.forEach(([bar, e, len, midi], i) => {
    music.add(at(bar) + e * s8, brassNote(midi, len * s8 * 0.92, { bright: 1, attack: 0.025, seed: 6800 + i }), 0.26);
    music.add(at(bar) + e * s8, brassNote(midi - 12, len * s8 * 0.92, { bright: 0.8, attack: 0.025, seed: 6900 + i }), 0.12);
  });
  // 대금 + 현(8~11마디)이 받는다. 합창 '아'가 화음을 깐다.
  const DG = [[8, 0, 3, 79], [8, 3, 1, 77], [8, 4, 2, 74], [8, 6, 2, 70],
    [9, 0, 3, 77], [9, 3, 1, 74], [9, 4, 2, 77], [9, 6, 2, 81],
    [10, 0, 2, 76], [10, 2, 2, 73], [10, 4, 2, 69], [10, 6, 2, 73],
    [11, 0, 4, 76], [11, 4, 2, 79], [11, 6, 1, 76], [11, 7, 1, 73]];
  DG.forEach(([bar, e, len, midi], i) => {
    music.add(at(bar) + e * s8, daegeumNote(midi, len * s8 - 0.02, { vib: len >= 3 ? 24 : 10, seed: 7000 + i }), 0.36);
    music.add(at(bar) + e * s8, stringNote(midi - 12, len * s8, { cutoff: 2800, attack: 0.05, vib: 7, seed: 7100 + i }), 0.16);
  });
  for (let bar = 8; bar < 12; bar++) chordAt(bar).tones.slice(0, 3).forEach((midi, v) => music.add(at(bar), choirNote(midi - 12, barS, { vowel: 'a', seed: 7200 + bar * 4 + v }), 0.09));
  music.add(at(0), jingHit({ f0: 82, seed: 73 }), 0.3);
  music.add(at(8), jingHit({ f0: 82, seed: 75 }), 0.26);
  music.add(at(11, 8), riserFx(beat * 2, { from: 400, to: 6000, seed: 165 }), 0.16);
  const mix = sumInto(reverbLoop(drums.data, { room: 0.6, damp: 0.5, wet: 0.1 }), reverbLoop(music.data, { room: 0.8, damp: 0.4, wet: 0.24 }));
  await saveMono('assets/audio/afterlight-midboss-theme.flac', master(lowShelfLoop(highpassLoop(mix, 30), 140, -4), { lufs: -15.8, ceiling: 0.9 }), { bpm, beats: bars * 4 });
}

// ── 보스(장수풍뎅이) 곡 v0.19: 옛 곡과 같은 132BPM 64박(29.09초), A단조, 같은 진행(Am F G E)과 같은 주제 선율을 더 크게 편곡한다 ──
// 0~3마디 북·현 오스티나토·합창으로 문을 열고, 4~7마디 금관이 옛 주제를, 8~11마디 현·대금이 받고, 12~15마디 모두 함께 정점.
// 옛 곡은 저역이 많아 폰에서 6dB쯤 작게 들렸다(폰 대역 -25.7dB). 금관·현·합창으로 중음을 채워 구조곡만큼 들리게 한다.
if (want('battle')) {
  const bpm = 132, beat = 60 / bpm, barS = beat * 4, seconds = beat * 64;
  const s16 = beat / 4, s8 = beat / 2;
  const at = (bar, s = 0) => bar * barS + s * s16;
  const CH = [
    { root: 45, tones: [57, 60, 64, 69], pad: [57, 60, 64] },
    { root: 41, tones: [53, 57, 60, 65], pad: [57, 60, 65] },
    { root: 43, tones: [55, 59, 62, 67], pad: [55, 59, 62] },
    { root: 40, tones: [56, 59, 64, 68], pad: [56, 59, 64] },
  ];
  const MEL = [76, 0, 79, 76, 74, 72, 0, 71, 72, 0, 76, 79, 81, 79, 76, 0, 72, 0, 76, 72, 71, 69, 0, 67, 71, 74, 79, 0, 76, 74, 71, 0];
  const drums = makeTrack(seconds, true), music = makeTrack(seconds, true);
  const K = kickHit({ f0: 140, f1: 44, decay: 0.3, click: 0.6 }), SN = snareHit({ tone: 175, decay: 0.15 }), CL = clapHit({ seed: 21 });
  const HC = hatHit({ seed: 13 }), HO = hatHit({ open: true, seed: 17 }), SH = shakerHit({ seed: 19 }), BK = bukHit({ f0: 60, decay: 0.6, seed: 57 });
  const KUNG = jangguHit('kung', { seed: 49 }), DEOK = jangguHit('deok', { seed: 59 }), CR = cymbalHit({ decay: 1.6, seed: 177 }), KD = kkwaengHit({ f0: 900, seed: 69 });
  for (let bar = 0; bar < 16; bar++) {
    const fill = bar % 4 === 3, big = bar >= 8;
    for (const s of fill ? [0, 3, 8] : [0, 3, 8, 10]) drums.add(at(bar, s), K, 0.42);
    for (const s of [4, 12]) { drums.add(at(bar, s), SN, 0.48); if (big) drums.add(at(bar, s), CL, 0.18); }
    for (let s = 2; s < 16; s += 4) drums.add(at(bar, s), s === 14 && bar % 2 ? HO : HC, 0.16);
    for (let s = 0; s < 16; s++) drums.add(at(bar, s), SH, s % 2 ? 0.07 : 0.05);
    if (big) { drums.add(at(bar, 0), BK, 0.24); drums.add(at(bar, 8), BK, 0.18); }
    for (const s of [2, 6, 10, 14]) drums.add(at(bar, s), KD, big ? 0.08 : 0.05);
    if (fill) [[12, KUNG, 0.2], [13, DEOK, 0.14], [14, KUNG, 0.22], [15, BK, 0.35]].forEach(([s, w, g]) => drums.add(at(bar, s), w, g));
  }
  [0, 8].forEach(bar => drums.add(at(bar), CR, 0.13));
  drums.add(at(0), jingHit({ f0: 86, seed: 77 }), 0.3);
  drums.add(at(8), jingHit({ f0: 86, seed: 79 }), 0.26);
  drums.add(at(15, 8), riserFx(beat * 2, { from: 350, to: 5600, seed: 169 }), 0.16);
  for (let bar = 0; bar < 16; bar++) {
    const ch = CH[bar % 4];
    // 8분 베이스(거칠게)
    for (let e = 0; e < 8; e++) music.add(at(bar) + e * s8, bassNote(ch.root + [0, 0, 12, 0, 0, 12, 0, 7][e], s8 * 0.8, { cutoff: 800, env: 2000, drive: 2.3, sub: 0.12 }), e % 2 ? 0.16 : 0.22);
    // 현 16분 오스티나토
    for (let s = 0; s < 16; s++) music.add(at(bar, s), stringNote(ch.tones[[0, 2, 1, 2, 0, 3, 1, 2][s % 8]], s16 * 0.9, { stacc: true, cutoff: 3000, seed: 8000 + bar * 16 + s }), s % 4 === 0 ? 0.18 : 0.13);
    // 합창 '아' 화음(앞 8마디는 '오'로 어둡게)
    ch.pad.forEach((midi, v) => music.add(at(bar), choirNote(midi, barS + 0.05, { vowel: bar < 8 ? 'o' : 'a', seed: 8300 + bar * 4 + v }), 0.08));
    // 금관 화음 찌르기(2박 뒷박과 4박): 주제가 없는 0~3·8~11마디
    if (bar < 4 || (bar >= 8 && bar < 12)) for (const s of [6, 12]) ch.pad.forEach((midi, v) => music.add(at(bar, s), brassNote(midi, s16 * 1.6, { bright: 0.9, attack: 0.015, seed: 8600 + bar * 16 + s + v }), 0.1));
  }
  // 옛 주제(8분 선율, 4마디 고리): 4~7마디 금관, 8~11마디 현(한 옥타브 위)·대금, 12~15마디 금관 + 현 겹침
  for (let bar = 4; bar < 16; bar++) {
    for (let e = 0; e < 8; e++) {
      const idx = ((bar % 4) * 8 + e) % 32, midi = MEL[idx];
      if (!midi) continue;
      const len = MEL[(idx + 1) % 32] ? s8 * 0.92 : s8 * 1.85;
      const t = at(bar) + e * s8, pitch = midi - 12, seed = 9000 + bar * 8 + e;
      if (bar < 8 || bar >= 12) {
        music.add(t, brassNote(pitch, len, { bright: 1, attack: 0.02, seed }), 0.26);
        music.add(t, brassNote(pitch - 12, len, { bright: 0.7, attack: 0.02, seed: seed + 500 }), 0.1);
      }
      if (bar >= 8) music.add(t, stringNote(pitch + 12, len, { cutoff: 3200, attack: 0.03, vib: 8, seed: seed + 1000 }), bar >= 12 ? 0.1 : 0.15);
      if (bar >= 8 && bar < 12) music.add(t, daegeumNote(pitch + 12, len, { vib: 14, seed: seed + 1500 }), 0.16);
    }
  }
  const mix = sumInto(reverbLoop(drums.data, { room: 0.62, damp: 0.5, wet: 0.1 }), reverbLoop(music.data, { room: 0.8, damp: 0.4, wet: 0.22 }));
  await saveMono('assets/audio/afterlight-battle-theme.flac', master(lowShelfLoop(highpassLoop(mix, 30), 140, -4), { lufs: -16.2, ceiling: 0.9 }), { bpm, beats: 64 });
}

// ── v0.19 징글(한 번 재생, 22050Hz 모노). 모두 최고점 0.8로 맞추고, 실제 크기는 엔진이 정한다(효과음 버스) ──
// 끝 0.25초는 코사인으로 0까지 내려 딸깍 없이 끝나고, 처음은 0 근처에서 시작한다.
async function renderSting(file, seconds, compose, { room = 0.82, damp = 0.4, wet = 0.28 } = {}) {
  const track = makeTrack(seconds, false);
  compose(track);
  const wet2 = reverbShot(track.data, { room, damp, wet, tail: 0 });
  const x = highpassShot(wet2, 40);
  const fadeFrom = x.length - Math.round(0.25 * SR);
  for (let i = fadeFrom; i < x.length; i++) x[i] *= 0.5 + 0.5 * Math.cos((Math.PI * (i - fadeFrom)) / (x.length - 1 - fadeFrom));
  for (let i = 0; i < Math.min(x.length, 22); i++) x[i] *= i / 22;
  scaleBy(x, 0.8 / peakOf(x));
  return saveMono(file, x);
}
// 금빛 사이 높은 반짝임 알갱이: C장조 5음 음계의 높은 음을 시간에 따라 드문드문
function glitter(track, from, to, count, { low = 96, gain = 0.06, seed = 1 } = {}) {
  const rand = makeRandom(seed), notes = [0, 2, 4, 7, 9, 12, 14, 16].map(n => n + low);
  for (let k = 0; k < count; k++) {
    const t = from + (to - from) * (k / count) ** 1.4;
    track.add(t, sparkleNote(notes[Math.floor(rand() * notes.length)], { decay: 0.1 + rand() * 0.06 }), gain * (1 - (0.5 * k) / count));
  }
}
// 청동 종(교회 종 부분음: 허밍·으뜸·단3도·5도·옥타브…): 등대 위험 경보에 쓴다.
function bronzeBell(f, { decay = 1 } = {}) {
  const ratios = [0.5, 1, 1.19, 1.5, 2, 2.5, 3, 4.2], amps = [0.4, 1, 0.6, 0.45, 0.5, 0.25, 0.2, 0.1], decays = [1.2, 0.9, 0.7, 0.6, 0.5, 0.35, 0.25, 0.15];
  const n = Math.round((decay * 2.5 + 0.05) * SR), out = new Float32Array(n), rand = makeRandom(91), bp = makeSvf();
  const env = amps.map((a, k) => (f * ratios[k] < SR * 0.45 ? a : 0)), mul = decays.map(d => decayMul(d * decay));
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 8; k++) {
      s += Math.sin((TAU * f * ratios[k] * i) / SR) * env[k];
      env[k] *= mul[k];
    }
    out[i] = (s / 2.2 + bp(rand() * 2 - 1, 3200, 1.5, 1) * Math.exp(-t / 0.006) * 0.5) * Math.min(1, t / 0.0008) * Math.min(1, (n - i) / 300);
  }
  return out;
}
// 나발 같은 뿔피리: 어두운 금관에 입술 울림 대역(600Hz)을 더한다.
function hornNote(midi, dur, { seed = 181 } = {}) {
  const raw = brassNote(midi, dur, { bright: 0.45, attack: 0.14, vib: 6, seed });
  const bp = makeSvf(), out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw[i] * 0.7 + bp(raw[i], 900, 1.3, 1) * 1.1;
  return out;
}

if (want('levelup')) {
  // 레벨업(1.4초): 위로 쓸리는 바람 → 가야금·종 C-E-G-C 아르페지오 → C장조 종 화음이 피고 반짝임이 흩어진다. 판마다 15번쯤 나므로 짧고 밝게.
  await renderSting('assets/audio/afterlight-levelup-sting.flac', 1.4, x => {
    x.add(0, whooshFx(0.24, { from: 600, to: 5200, q: 1 }), 0.22);
    [72, 76, 79, 84].forEach((midi, i) => {
      x.add(0.09 + i * 0.05, gayageumNote(midi, 0.22, { ring: 0.6, bright: 1.05, seed: 7500 + i }), 0.34);
      x.add(0.09 + i * 0.05, bellNote(midi + 12, { decay: 0.45, tick: 0.25 }), 0.12);
    });
    [84, 88, 91].forEach((midi, i) => x.add(0.31 + i * 0.012, bellNote(midi, { decay: 0.85 }), 0.17));
    [60, 64, 67].forEach((midi, i) => x.add(0.29, padNote(midi, 0.45, { cutoff: 2400, attack: 0.05, rel: 0.5, seed: 7600 + i }), 0.11));
    x.add(0.29, kickHit({ f0: 170, f1: 66, decay: 0.12, click: 0.15, drive: 1.3, seed: 15 }), 0.22);
    glitter(x, 0.34, 1.05, 9, { gain: 0.07, seed: 7700 });
  }, { room: 0.8, wet: 0.3 });
}
if (want('evolve')) {
  // 진화 팡파르(3.4초): 북·징 충돌과 차오름 → 금관 '따-따-따-따안'(G C E G) → C장조 금관·합창 화음, 심벌, 위로 오르는 종과 반짝임.
  await renderSting('assets/audio/afterlight-evolve-sting.flac', 3.4, x => {
    x.add(0, bukHit({ f0: 58, decay: 0.8, seed: 501 }), 0.28);
    x.add(0, jingHit({ f0: 87, dur: 3.2, seed: 503 }), 0.2);
    x.add(0.03, riserFx(0.85, { from: 400, to: 6500, seed: 505 }), 0.2);
    [[0.45, 67, 0.12], [0.6, 72, 0.12], [0.75, 76, 0.12], [0.9, 79, 1.25]].forEach(([t, midi, len], i) => {
      x.add(t, brassNote(midi, len, { bright: 1.1, attack: 0.015, seed: 510 + i }), 0.28);
      x.add(t, brassNote(midi - 12, len, { bright: 0.8, attack: 0.015, seed: 520 + i }), 0.12);
    });
    [64, 67, 72].forEach((midi, i) => x.add(0.9, brassNote(midi, 1.3, { bright: 0.9, attack: 0.04, seed: 530 + i }), 0.13));
    x.add(0.9, brassNote(48, 1.4, { bright: 0.6, attack: 0.05, seed: 539 }), 0.16);
    [60, 64, 67, 72].forEach((midi, i) => x.add(0.9, choirNote(midi, 1.6, { vowel: 'a', seed: 540 + i }), 0.08));
    x.add(0.9, cymbalHit({ decay: 1.6, seed: 545 }), 0.2);
    x.add(0.9, bukHit({ f0: 64, decay: 0.6, seed: 547 }), 0.24);
    [84, 88, 91, 96, 100, 103].forEach((midi, i) => x.add(0.95 + i * 0.07, bellNote(midi, { decay: 0.8, tick: 0.2 }), 0.13));
    glitter(x, 1.1, 2.7, 14, { low: 96, gain: 0.07, seed: 549 });
  }, { room: 0.86, wet: 0.34 });
}
// 상자 열림 당첨(룰렛이 멈춘 뒤): 금관 '따-단!' + 심벌 + 종 + 동전 짤랑. 금빛 상자는 징·합창·금빛 종·긴 반짝임이 더해진다.
function chestFlourish(x, gold) {
  [67, 71, 74].forEach((midi, i) => x.add(0, brassNote(midi, 0.09, { bright: 1.1, attack: 0.01, seed: 600 + i }), 0.17));
  [72, 76, 79].forEach((midi, i) => x.add(0.12, brassNote(midi, gold ? 0.95 : 0.55, { bright: 1.1, attack: 0.012, seed: 610 + i }), 0.19));
  x.add(0.12, brassNote(48, gold ? 1 : 0.6, { bright: 0.6, attack: 0.02, seed: 619 }), 0.13);
  x.add(0.12, cymbalHit({ decay: gold ? 1.2 : 0.55, seed: 621 }), 0.17);
  x.add(0.12, kickHit({ f0: 150, f1: 58, decay: 0.16, click: 0.3, drive: 1.5, seed: 623 }), 0.3);
  [84, 88, 91, 96].forEach((midi, i) => x.add(0.14 + i * 0.05, bellNote(midi, { decay: 0.7, tick: 0.2 }), 0.14));
  const rand = makeRandom(gold ? 631 : 627);
  for (let i = 0; i < (gold ? 14 : 9); i++) x.add(0.18 + i * 0.045 + rand() * 0.02, coinPing(2600 + rand() * 1600), 0.08 * (1 - i / 20));
  if (!gold) return;
  x.add(0.12, jingHit({ f0: 104, dur: 2.2, seed: 633 }), 0.22);
  [72, 76, 79].forEach((midi, i) => x.add(0.14, choirNote(midi, 1.2, { vowel: 'a', seed: 635 + i }), 0.09));
  x.add(0.12, bellNote(72, { decay: 1.6, tick: 0.3 }), 0.24);
  x.add(0.13, bellNote(84, { decay: 1.2, tick: 0.3 }), 0.15);
  glitter(x, 0.25, 1.8, 16, { low: 98, gain: 0.07, seed: 637 });
}
if (want('chest')) await renderSting('assets/audio/afterlight-chest-sting.flac', 1.5, x => chestFlourish(x, false), { room: 0.8, wet: 0.26 });
if (want('chestgold')) await renderSting('assets/audio/afterlight-chestgold-sting.flac', 2.4, x => chestFlourish(x, true), { room: 0.84, wet: 0.3 });
if (want('horn')) {
  // 물결·중간 보스 경고 나팔(2.6초): 뿔피리 두 번(D3+A3, 둘째는 D4까지 겹쳐 더 크게)과 큰 북 굴림. 폰에서도 들리게 입술 울림 대역을 살렸다.
  await renderSting('assets/audio/afterlight-horn-sting.flac', 2.6, x => {
    [[50, 0.3], [57, 0.22]].forEach(([midi, g], i) => x.add(0, hornNote(midi, 0.95, { seed: 700 + i }), g));
    [[50, 0.34], [57, 0.26], [62, 0.16]].forEach(([midi, g], i) => x.add(1.2, hornNote(midi, 1.0, { seed: 710 + i }), g));
    x.add(0, jingHit({ f0: 80, dur: 2.4, seed: 721 }), 0.1);
    [[0, 0.24], [1.2, 0.26], [1.55, 0.17], [1.8, 0.2], [2.05, 0.26]].forEach(([t, g], i) => x.add(t, bukHit({ f0: 66, decay: 0.45, seed: 730 + i }), g));
  }, { room: 0.86, wet: 0.36 });
}
if (want('alarm')) {
  // 등대 위험 경보(2초): 청동 종 '댕-댕-댕'(A5, 셋째가 가장 크다) 아래로 낮은 경고음이 부푼다. 다급하지만 귀를 찌르지 않게 한 번만.
  await renderSting('assets/audio/afterlight-alarm-sting.flac', 2.0, x => {
    [[0, 0.8], [0.42, 0.85], [0.84, 1]].forEach(([t, g]) => x.add(t, bronzeBell(880, { decay: 0.8 }), 0.3 * g));
    x.add(0, stringNote(57, 1.5, { cutoff: 1400, attack: 0.5, vib: 10, seed: 741 }), 0.12);
    x.add(0, stringNote(64, 1.5, { cutoff: 1400, attack: 0.5, vib: 10, seed: 743 }), 0.08);
  }, { room: 0.78, wet: 0.24 });
}
if (want('midboss-sting')) {
  // 중간 보스 등장(3초): 큰 북 두 겹·징·바닥 떨어짐 → 단2도로 부딪는 금관(D3+Eb3) → 가시가 긁히는 쇳소리 → D단조 금관·합창 → 북 굴림이 곡으로 잇는다.
  await renderSting('assets/audio/afterlight-midboss-sting.flac', 3.0, x => {
    x.add(0, bukHit({ f0: 52, decay: 0.9, seed: 801 }), 0.3);
    x.add(0, bukHit({ f0: 70, decay: 0.5, seed: 803 }), 0.22);
    x.add(0, kickHit({ f0: 120, f1: 30, decay: 0.5, click: 0.5, drive: 1.8, seed: 805 }), 0.24);
    x.add(0, jingHit({ f0: 78, dur: 2.8, seed: 807 }), 0.2);
    x.add(0, whooshFx(0.32, { from: 3000, to: 300, q: 0.8, seed: 809 }), 0.22);
    [[62, 0.2], [63, 0.2], [50, 0.24], [38, 0.14]].forEach(([midi, g], i) => x.add(0.04, brassNote(midi, 0.6, { bright: 1, attack: 0.02, seed: 810 + i }), g));
    x.add(0.25, whooshFx(0.6, { from: 2500, to: 4500, q: 4, seed: 815 }), 0.12);
    [0.3, 0.42, 0.54, 0.66].forEach((t, i) => x.add(t, kkwaengHit({ seed: 820 + i }), 0.1));
    [50, 53, 57, 62, 65].forEach((midi, i) => x.add(0.9, brassNote(midi, 1.4, { bright: 1, attack: 0.04, seed: 830 + i }), 0.2));
    [50, 57, 62].forEach((midi, i) => x.add(0.9, choirNote(midi, 1.5, { vowel: 'o', seed: 840 + i }), 0.12));
    x.add(0.9, cymbalHit({ decay: 1.2, seed: 845 }), 0.17);
    for (let i = 0; i < 8; i++) x.add(1.7 + i * 0.1, bukHit({ f0: 72, decay: 0.3, seed: 850 + i }), 0.08 + i * 0.025);
  }, { room: 0.85, wet: 0.3 });
}

// ───────────── v0.20 2탄 안개 나루 적응형 층 · 랭크 도장 · 구조 목표 · 도전 과제 ─────────────
// 해금: 두 줄을 활로 긋는 콧소리. 톱니 + 활 잡음을 콧소리 대역(1.15kHz)과 몸통(550Hz)으로 모으고,
// 앞 음(from)에서 미끄러져 들어간다(없으면 30센트 아래에서 밀어 올림). 0.18초 뒤부터 굵은 떨림.
function haegeumNote(midi, dur, { from = null, vib = 26, bright = 1, attack = 0.06, seed = 191 } = {}) {
  const f1 = hzOf(midi), f0 = from ? hzOf(from) : f1 * 2 ** (-30 / 1200);
  const n = Math.round((dur + 0.18) * SR), out = new Float32Array(n), rand = makeRandom(seed);
  const nasal = makeSvf(), body = makeSvf(), lp = makeSvf(), bow = makeSvf();
  const slide = from ? 0.09 : 0.05;
  let ph = rand();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const k = Math.min(1, t / slide);
    const glide = k * k * (3 - 2 * k);
    const v = vib * Math.min(1, Math.max(0, (t - 0.18) / 0.3)) * Math.sin(TAU * 5.6 * t);
    const f = (f0 + (f1 - f0) * glide) * 2 ** (v / 1200);
    const dt = f / SR;
    ph += dt;
    if (ph >= 1) ph -= 1;
    const x = 2 * ph - 1 - blep(ph, dt) + bow(rand() * 2 - 1, 2500, 1.2, 1) * 0.06;
    const y = nasal(x, 1150 * bright, 1.6, 1) * 1.1 + body(x, 550, 1.2, 1) * 0.5;
    out[i] = lp(y, 3800, 0.7, 0) * rise(t, attack) * fall(t, dur, 0.12) * (1 + 0.08 * Math.sin(TAU * 0.7 * t)) * 0.9;
  }
  return out;
}
// 물방울: 위로 휘며 금방 사라지는 사인('퐁'). size가 크면 조금 길다.
function waterDrop(midi, { size = 1 } = {}) {
  const f0 = hzOf(midi), n = Math.round(0.2 * SR), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    ph += (TAU * f0 * (1 + 0.9 * (1 - Math.exp(-t / 0.025)))) / SR;
    out[i] = Math.sin(ph) * Math.min(1, t / 0.0015) * Math.exp(-t / (0.035 * size));
  }
  return out;
}
// 루프 전체를 덮는 낮은 활 지속음(아쟁·강의 숨): 음마다 두 겹(어긋난 톱니). 주파수를 루프 길이에 정수 번 돌게 반올림해(1센트 안팎)
// 이음매에서 위상이 맞고, 숨(음량 흔들림)도 루프를 나누는 주기로 돈다. 활 잡음·필터는 루프로 처리한다.
function loopDrone(length, midis, { cutoff = 650, rasp = 0.08, breathe = 0.25, periods = [10, 7.5, 6], seed = 211 } = {}) {
  const T = length / SR, out = new Float32Array(length), rand = makeRandom(seed);
  midis.forEach((midi, v) => {
    for (const cents of [-5, 4]) {
      const f = Math.round(hzOf(midi) * 2 ** (cents / 1200) * T) / T;
      const dt = f / SR, p = periods[v % periods.length] * SR, off = rand() * TAU;
      let ph = rand();
      for (let i = 0; i < length; i++) {
        ph += dt;
        if (ph >= 1) ph -= 1;
        out[i] += (2 * ph - 1 - blep(ph, dt)) * (1 - breathe + breathe * (0.5 + 0.5 * Math.sin((TAU * i) / p + off))) * 0.5;
      }
    }
  });
  for (let i = 0; i < length; i++) out[i] += (rand() * 2 - 1) * rasp;
  const a = makeSvf(), b = makeSvf();
  return loopProcess(out, x => b(a(x, cutoff, 0.7, 0), cutoff * 1.4, 0.7, 0));
}
// 거문고 같은 낮은 뜯기: 술대로 내리치는 '툭'(낮게 거른 짧은 잡음) + 굵은 줄의 둥근 울림.
function geomungoNote(midi, dur, { seed = 221 } = {}) {
  const tone = gayageumNote(midi, dur, { ring: 0.9, bright: 0.7, scoop: 18, seed });
  const rand = makeRandom(seed + 1), lp = makeSvf();
  for (let i = 0; i < Math.min(tone.length, Math.round(0.04 * SR)); i++) tone[i] += lp(rand() * 2 - 1, 1100, 0.7, 0) * Math.exp(-i / SR / 0.007) * 0.6;
  return tone;
}

// ── 2탄 안개 나루 적응형 층 4개: 12/8 점4분음표 80BPM(8분 0.25초), 10마디(40박 = 정확히 30초 = 661500표본), D단조(도리아 빛) ──
// A(1~4마디) 대금이 주제를, A'(5~8마디) 해금이 미끄러지며 받고, 9~10마디는 안개 사이(지속음·물방울·차오름)로 숨을 쉰다.
// 진행: Dm9 C Bbmaj7 Am7 | Dm F Gm7 Asus4-A | Bbmaj7 Csus2(밑에 D 지속음). 층마다 따로 잔향을 넉넉히 걸어 안개를 층 안에 담는다.
if (want('ferry')) {
  const beat = 60 / AUDIO_FERRY.bpm, barS = beat * 4, seconds = beat * AUDIO_FERRY.beats;
  const e8 = beat / 3;
  const at = (bar, eighth = 0) => bar * barS + eighth * e8;
  const CH = {
    Dm9: { root: 38, pad: [57, 60, 64, 65], tones: [62, 65, 69, 74] },
    Cadd9: { root: 36, pad: [55, 60, 62, 64], tones: [60, 64, 67, 72] },
    Bbmaj7: { root: 34, pad: [53, 57, 58, 62], tones: [58, 62, 65, 69] },
    Am7: { root: 33, pad: [55, 57, 60, 64], tones: [57, 60, 64, 67] },
    Dm: { root: 38, pad: [57, 60, 62, 65], tones: [62, 65, 69, 74] },
    F: { root: 41, pad: [57, 60, 65, 69], tones: [60, 65, 69, 72] },
    Gm7: { root: 43, pad: [58, 62, 65, 67], tones: [58, 62, 65, 67] },
    Asus4: { root: 45, pad: [57, 62, 64, 69], tones: [57, 62, 64, 69] },
    A: { root: 45, pad: [57, 61, 64, 69], tones: [57, 61, 64, 69] },
    Csus2: { root: 36, pad: [55, 60, 62, 67], tones: [60, 62, 67, 72] },
  };
  const PROG = ['Dm9', 'Cadd9', 'Bbmaj7', 'Am7', 'Dm', 'F', 'Gm7', ['Asus4', 'A'], 'Bbmaj7', 'Csus2'];
  const chordAt = (bar, eighth = 0) => CH[Array.isArray(PROG[bar]) ? PROG[bar][eighth < 6 ? 0 : 1] : PROG[bar]];
  const spans = bar => (Array.isArray(PROG[bar]) ? [[0, 6], [6, 12]] : [[0, 12]]);
  const length = Math.round(seconds * SR);

  // 바탕: 루프 내내 강 위의 낮은 지속음(D2·A2), 안개 패드, 드문 물방울(높은 D단조 5음, 고정 난수)
  const base = makeTrack(seconds, true);
  base.add(0, loopDrone(length, [38, 45], { cutoff: 600, rasp: 0.07, seed: 2101 }), 0.11);
  for (let bar = 0; bar < 10; bar++) {
    for (const [e0, e1] of spans(bar)) {
      const ch = chordAt(bar, e0), t0 = at(bar, e0), len = (e1 - e0) * e8;
      ch.pad.forEach((midi, v) => base.add(t0, padNote(midi, len + 0.1, { cutoff: 1300, detune: 11, attack: 0.9, rel: 1.1, seed: 2200 + bar * 8 + v * 2 + e0 }), 0.15));
    }
  }
  {
    const rand = makeRandom(2301), drops = [86, 89, 91, 93, 96, 98];
    for (let t = 0.4; t < seconds; t += 0.7 + rand() * 1.7) base.add(t, waterDrop(drops[Math.floor(rand() * drops.length)], { size: 0.8 + rand() * 0.6 }), 0.05 + rand() * 0.03);
  }

  // 리듬: 부드러운 장구 굿거리(덩·기덕·쿵·더러러러) + 첫 박 북 + 물방울 타악(뒷자리) + 거문고 같은 낮은 뜯기(점4분 박마다 근음·5도·옥타브)
  const rhythm = makeTrack(seconds, true);
  const KUNG = jangguHit('kung', { seed: 2401 }), DEOK = jangguHit('deok', { seed: 2403 }), BK = bukHit({ f0: 64, decay: 0.5, seed: 2405 }), SH = shakerHit({ seed: 2407 });
  for (let bar = 0; bar < 10; bar++) {
    const soft = bar >= 8 ? 0.7 : 1; // 안개 사이 두 마디는 숨을 죽인다
    const hit = (e, w, g) => rhythm.add(at(bar, e), w, g * soft);
    hit(0, KUNG, 0.2); hit(0, DEOK, 0.12); // 덩
    hit(1.75, DEOK, 0.05); hit(2, DEOK, 0.11); // 기덕
    hit(3, KUNG, 0.17); // 쿵
    [5, 5.25, 5.5, 5.75].forEach((e, i) => hit(e, DEOK, 0.07 - i * 0.012)); // 더러러러
    hit(6, KUNG, 0.16);
    hit(7.75, DEOK, 0.05); hit(8, DEOK, 0.1);
    hit(9, KUNG, 0.17);
    [11, 11.25, 11.5, 11.75].forEach((e, i) => hit(e, DEOK, 0.08 - i * 0.012));
    hit(0, BK, 0.3);
    if (bar % 2) hit(6, BK, 0.18);
    for (let e = 0; e < 12; e++) hit(e, SH, e % 3 === 0 ? 0.03 : 0.045);
    const rand = makeRandom(2500 + bar);
    for (const e of [4, 7, 10]) hit(e, waterDrop([74, 77, 79, 81][Math.floor(rand() * 4)], { size: 1.2 }), 0.09);
    for (const [e, off, v] of [[0, 0, 1], [3, 7, 0.7], [6, 12, 0.85], [9, 7, 0.7]]) {
      const ch = chordAt(bar, e);
      hit(e, geomungoNote(ch.root + 12 + off, e8 * 2.6, { seed: 2600 + bar * 4 + e }), 0.42 * v);
    }
  }

  // 선율: 대금 주제(1~4마디) → 해금 응답(5~8마디, 앞 음에서 미끄러져) → 안개 사이(9~10마디)의 대금 한 숨과 가야금 배음. [마디, 8분 시작, 8분 길이, 음]
  const melody = makeTrack(seconds, true);
  const DAE = [[0, 0, 3, 69], [0, 3, 3, 74], [0, 6, 2, 76], [0, 8, 1, 77], [0, 9, 3, 76],
    [1, 0, 4, 74], [1, 4, 2, 72], [1, 6, 3, 69], [1, 9, 3, 67],
    [2, 0, 3, 65], [2, 3, 3, 69], [2, 6, 4, 74], [2, 10, 2, 72],
    [3, 0, 6, 69], [3, 6, 3, 67], [3, 9, 3, 64]];
  DAE.forEach(([bar, e, len, midi], i) => melody.add(at(bar, e), daegeumNote(midi, len * e8 - 0.02, { vib: len >= 3 ? 26 : 12, breath: 1.35, seed: 2700 + i }), 0.38));
  const HAE = [[4, 0, 3, 69], [4, 3, 3, 74], [4, 6, 3, 77], [4, 9, 2, 76], [4, 11, 1, 74],
    [5, 0, 4, 72], [5, 4, 2, 69], [5, 6, 3, 72], [5, 9, 3, 77],
    [6, 0, 4, 79], [6, 4, 2, 77], [6, 6, 3, 74], [6, 9, 3, 70],
    [7, 0, 3, 73], [7, 3, 3, 76], [7, 6, 6, 69]];
  HAE.forEach(([bar, e, len, midi], i) => melody.add(at(bar, e), haegeumNote(midi, len * e8 - 0.01, { from: i ? HAE[i - 1][3] : null, vib: len >= 3 ? 28 : 14, seed: 2800 + i }), 0.3));
  melody.add(at(8, 0), daegeumNote(77, 6 * e8, { vib: 30, breath: 1.6, seed: 2901 }), 0.34);
  melody.add(at(8, 9), gayageumNote(86, 3 * e8, { ring: 1.6, bright: 1.15, seed: 2903 }), 0.16);
  [[9, 0, 6, 76], [9, 6, 3, 74], [9, 9, 3, 72]].forEach(([bar, e, len, midi], i) => melody.add(at(bar, e), daegeumNote(midi, len * e8 - 0.02, { vib: 22, breath: 1.4, seed: 2905 + i }), 0.32));
  // 앞 8마디 밑에는 가야금이 점4분 박마다 화음 음을 작게 뜯는다(안개 속 등불)
  for (let bar = 0; bar < 8; bar++) for (const e of [0, 3, 6, 9]) {
    const ch = chordAt(bar, e);
    melody.add(at(bar, e), gayageumNote(ch.tones[(e / 3 + bar) % 4] + 12, e8 * 2.5, { ring: 0.8, bright: 0.9, seed: 3000 + bar * 4 + e }), 0.08);
  }

  // 긴장: 해금 8분 오스티나토(굴러가는 12/8 분산화음) + 아쟁 낮은 활(점4분 박) + 심장 북(1·3박 '쿵-쿵') + 징(1·5마디) + 차오름(10마디 끝)
  const tension = makeTrack(seconds, true);
  for (let bar = 0; bar < 10; bar++) {
    for (let e = 0; e < 12; e++) {
      const ch = chordAt(bar, e);
      const midi = ch.tones[[0, 1, 2, 3, 2, 1][e % 6]];
      tension.add(at(bar, e), haegeumNote(midi, e8 * 0.85, { vib: 0, attack: 0.02, bright: 1.1, seed: 3100 + bar * 12 + e }), e % 3 === 0 ? 0.2 : 0.14);
    }
    for (const e of [0, 6]) {
      const ch = chordAt(bar, e);
      tension.add(at(bar, e), haegeumNote(ch.root + 12, e8 * 5.5, { vib: 8, attack: 0.15, bright: 0.6, seed: 3300 + bar * 2 + e }), 0.16);
    }
    for (const e of [0, 6]) {
      tension.add(at(bar, e), bukHit({ f0: 70, decay: 0.35, seed: 3400 + bar }), 0.14);
      tension.add(at(bar, e + 0.75), bukHit({ f0: 66, decay: 0.3, seed: 3450 + bar }), 0.1);
    }
  }
  tension.add(at(0), jingHit({ f0: 88, seed: 3501 }), 0.3);
  tension.add(at(4), jingHit({ f0: 88, seed: 3503 }), 0.24);
  tension.add(at(9, 6), riserFx(e8 * 6, { from: 300, to: 4200, seed: 3505 }), 0.16);

  const stems = {
    base: highpassLoop(reverbLoop(base.data, { room: 0.9, damp: 0.5, wet: 0.5 }), 32),
    rhythm: highpassLoop(reverbLoop(rhythm.data, { room: 0.78, damp: 0.5, wet: 0.16 }), 35),
    melody: highpassLoop(reverbLoop(melody.data, { room: 0.88, damp: 0.42, wet: 0.42 }), 70),
    tension: highpassLoop(reverbLoop(tension.data, { room: 0.82, damp: 0.45, wet: 0.24 }), 100),
  };
  // 층끼리 크기(K가중): 안개 낀 밤이라 선율이 앞에, 리듬은 과수원보다 부드럽게.
  const STEM_LUFS = { base: -23.5, rhythm: -20.5, melody: -19.8, tension: -21 };
  for (const [name, x] of Object.entries(stems)) scaleBy(x, 10 ** ((STEM_LUFS[name] - lufsOf(x)) / 20));
  const mixAt = level => {
    const mix = new Float32Array(stems.base.length), spec = AUDIO_FERRY.levels[level];
    for (const name of AUDIO_FERRY.stems) {
      if (!spec[name]) continue;
      const cut = spec[`${name}Cut`];
      sumInto(mix, cut ? lowpassLoop(stems[name], cut) : stems[name], spec[name]);
    }
    return mix;
  };
  const k = 10 ** ((-16.1 - lufsOf(mixAt(1))) / 20);
  for (const x of Object.values(stems)) {
    scaleBy(x, k);
    if (peakOf(x) > 0.97) softCeiling(x, 0.97);
  }
  for (const name of AUDIO_FERRY.stems) await saveMono(`assets/audio/afterlight-ferry-${name}.flac`, stems[name], { stem: name, bpm: AUDIO_FERRY.bpm, beats: AUDIO_FERRY.beats });
  for (let level = 0; level < AUDIO_FERRY.levels.length; level++) {
    const mix = mixAt(level);
    console.log(JSON.stringify({ ferryLevel: level, lufs: Math.round(lufsOf(mix) * 10) / 10, phone: Math.round(phoneDbOf(mix) * 10) / 10, peak: Math.round(peakOf(mix) * 1000) / 1000 }));
  }
}

// 도장 '쾅': 나무 도장이 종이를 누르는 낮은 쿵 + 종이 '탁' + 짧은 나무 울림. weight가 클수록 무겁다.
function stampHit({ weight = 1, seed = 231 } = {}) {
  const n = Math.round(0.5 * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf();
  let p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p1 += (TAU * (55 + 85 * Math.exp(-t / 0.02))) / SR;
    p2 += (TAU * 410) / SR;
    const x = Math.sin(p1) * Math.exp(-t / 0.12) * weight + bp(rand() * 2 - 1, 1600, 0.9, 1) * Math.exp(-t / 0.012) * 0.9 + Math.sin(p2) * Math.exp(-t / 0.05) * 0.25;
    out[i] = Math.tanh(x * 1.4) * Math.min(1, t / 0.0008) * Math.min(1, (n - i) / 300);
  }
  return out;
}
// 태평소 같은 겹서 리드(풍물 잔치의 날라리): 톱니·사각을 콧소리 대역 둘(1.4·2.8kHz)로 모으고 굵게 떤다.
function reedNote(midi, dur, { vib = 30, seed = 241 } = {}) {
  const f0 = hzOf(midi), n = Math.round((dur + 0.12) * SR), out = new Float32Array(n), rand = makeRandom(seed);
  const f1 = makeSvf(), f2 = makeSvf(), lp = makeSvf();
  let ph = rand();
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const v = vib * Math.min(1, Math.max(0, (t - 0.12) / 0.2)) * Math.sin(TAU * 6.2 * t);
    const f = f0 * 2 ** ((v - 40 * Math.exp(-t / 0.03)) / 1200), dt = f / SR;
    ph += dt;
    if (ph >= 1) ph -= 1;
    const x = (2 * ph - 1 - blep(ph, dt)) * 0.6 + ((ph < 0.5 ? 1 : -1) + blep(ph, dt) - blep((ph + 0.5) % 1, dt)) * 0.4;
    out[i] = lp(f1(x, 1400, 2.2, 1) * 1.1 + f2(x, 2800, 3, 1) * 0.5 + x * 0.15, 5000, 0.7, 0) * rise(t, 0.02) * fall(t, dur, 0.08);
  }
  return out;
}

// ── v0.20 결과 화면 랭크 도장(등급별): 도장 '쾅' 뒤에 등급만큼 밝은 꼬리. S는 팡파르, D는 다독이는 하행 ──
if (want('rank')) {
  const RANK = {
    s: [2.8, x => {
      x.add(0, stampHit({ weight: 1.2, seed: 4001 }), 0.5);
      x.add(0, jingHit({ f0: 98, dur: 2.6, seed: 4003 }), 0.22);
      x.add(0.02, cymbalHit({ decay: 1.6, seed: 4005 }), 0.16);
      [[0.15, 67, 0.11], [0.28, 72, 0.11], [0.41, 76, 0.11], [0.54, 79, 1.3]].forEach(([t, midi, len], i) => {
        x.add(t, brassNote(midi, len, { bright: 1.1, attack: 0.012, seed: 4010 + i }), 0.26);
        x.add(t, brassNote(midi - 12, len, { bright: 0.8, attack: 0.012, seed: 4020 + i }), 0.11);
      });
      [60, 64, 67].forEach((midi, i) => x.add(0.54, brassNote(midi, 1.3, { bright: 0.9, attack: 0.04, seed: 4030 + i }), 0.12));
      [60, 64, 67, 72].forEach((midi, i) => x.add(0.54, choirNote(midi, 1.5, { vowel: 'a', seed: 4040 + i }), 0.075));
      x.add(0.54, bukHit({ f0: 64, decay: 0.6, seed: 4045 }), 0.24);
      [84, 88, 91, 96, 100, 103].forEach((midi, i) => x.add(0.6 + i * 0.065, bellNote(midi, { decay: 0.8, tick: 0.2 }), 0.12));
      glitter(x, 0.7, 2.4, 14, { low: 96, gain: 0.065, seed: 4047 });
    }],
    a: [2.0, x => {
      x.add(0, stampHit({ weight: 1.1, seed: 4101 }), 0.4);
      x.add(0.02, cymbalHit({ decay: 0.8, seed: 4103 }), 0.12);
      [72, 76, 79].forEach((midi, i) => x.add(0.1, brassNote(midi, 0.55, { bright: 1.05, attack: 0.012, seed: 4110 + i }), 0.17));
      x.add(0.1, brassNote(48, 0.6, { bright: 0.6, attack: 0.02, seed: 4119 }), 0.12);
      [84, 88, 91, 96].forEach((midi, i) => x.add(0.16 + i * 0.06, bellNote(midi, { decay: 0.75, tick: 0.2 }), 0.13));
      glitter(x, 0.3, 1.5, 8, { low: 96, gain: 0.055, seed: 4121 });
    }],
    b: [1.6, x => {
      x.add(0, stampHit({ weight: 1, seed: 4201 }), 0.3);
      [53, 57, 60, 67].forEach((midi, i) => x.add(0.08, stringNote(midi, 1.0, { cutoff: 2600, attack: 0.06, vib: 6, seed: 4210 + i }), 0.09));
      [79, 84].forEach((midi, i) => x.add(0.12 + i * 0.12, bellNote(midi, { decay: 0.8, tick: 0.15 }), 0.17));
    }],
    c: [1.4, x => {
      x.add(0, stampHit({ weight: 0.9, seed: 4301 }), 0.3);
      x.add(0.1, gayageumNote(67, 0.2, { ring: 0.8, seed: 4303 }), 0.36);
      x.add(0.32, gayageumNote(72, 0.6, { ring: 1.1, vib: 18, seed: 4305 }), 0.36);
      [60, 64, 67].forEach((midi, i) => x.add(0.3, padNote(midi, 0.6, { cutoff: 1800, attack: 0.1, rel: 0.5, seed: 4310 + i }), 0.06));
    }],
    d: [1.8, x => {
      x.add(0, stampHit({ weight: 0.65, seed: 4401 }), 0.45);
      [[0.18, 76], [0.5, 74], [0.82, 72]].forEach(([t, midi]) => x.add(t, bellNote(midi, { decay: 0.9, tick: 0.25 }), 0.16));
      [57, 60, 64, 65].forEach((midi, i) => x.add(0.2, padNote(midi, 1.1, { cutoff: 1500, attack: 0.3, rel: 0.5, seed: 4410 + i }), 0.07));
      x.add(0.1, whooshFx(1.2, { from: 400, to: 900, q: 0.7, seed: 4415 }), 0.05);
    }],
  };
  for (const [grade, [seconds, compose]] of Object.entries(RANK)) await renderSting(`assets/audio/afterlight-rank-${grade}.flac`, seconds, compose, { room: 0.84, wet: 0.3 });
}
if (want('mission')) {
  // 구조 목표 달성(1.8초): 풍물 잔치 — 꽹과리 '깽 깽 깨갱' + 북 '덩 덩' + 날라리(태평소) 짧은 가락 G-C-D-E + 종.
  await renderSting('assets/audio/afterlight-mission-sting.flac', 1.8, x => {
    [[0, 0.14], [0.22, 0.12], [0.44, 0.1], [0.55, 0.14]].forEach(([t, g], i) => x.add(t, kkwaengHit({ damped: i < 2, seed: 4501 + i }), g));
    [[0, 0.17], [0.44, 0.2]].forEach(([t, g], i) => x.add(t, bukHit({ f0: 70, decay: 0.4, seed: 4510 + i }), g));
    [[0.06, 67, 0.12], [0.2, 72, 0.12], [0.34, 74, 0.12], [0.48, 76, 0.75]].forEach(([t, midi, len], i) => x.add(t, reedNote(midi, len, { seed: 4520 + i }), 0.27));
    [72, 76, 79, 84].forEach((midi, i) => x.add(0.55 + i * 0.05, bellNote(midi, { decay: 0.7, tick: 0.2 }), 0.11));
    glitter(x, 0.6, 1.4, 7, { low: 96, gain: 0.05, seed: 4530 });
  }, { room: 0.8, wet: 0.26 });
}
if (want('achievement')) {
  // 도전 과제 달성(1.4초): 맑은 첼레스타 종 E6-G6-C7 위로 반짝임과 가벼운 바람, 끝에 높은 종 하나.
  await renderSting('assets/audio/afterlight-achievement-sting.flac', 1.4, x => {
    x.add(0, whooshFx(0.3, { from: 1200, to: 6000, q: 0.9, seed: 4601 }), 0.12);
    [88, 91, 96].forEach((midi, i) => x.add(0.08 + i * 0.07, bellNote(midi, { decay: 0.9, tick: 0.3 }), 0.2));
    [76, 79, 84].forEach((midi, i) => x.add(0.08, padNote(midi, 0.6, { cutoff: 3000, attack: 0.04, rel: 0.5, seed: 4610 + i }), 0.05));
    x.add(0.36, bellNote(103, { decay: 0.8, tick: 0.2 }), 0.12);
    glitter(x, 0.25, 1.0, 8, { low: 98, gain: 0.06, seed: 4620 });
  }, { room: 0.82, wet: 0.3 });
}

// ───────────── v0.21 막 음악(과수원 층 위의 2막·3막 층) · 마을 테마 · 막 전환 징 · 봉인 맡김 ─────────────
// 22050Hz 모노 16비트 음원을 읽는다(이미 만든 과수원 층·정비곡과 크기를 맞추려고).
async function readMono(file) {
  const data = flacToWav(await readFile(file));
  const channels = data.readUInt16LE(22), frames = data.readUInt32LE(40) / (channels * 2);
  const x = new Float32Array(frames);
  for (let i = 0; i < frames; i++) x[i] = data.readInt16LE(44 + i * channels * 2) / 32768;
  return x;
}
const dbOf = v => Math.round(v * 100) / 100;
// 루프 이음매: 끝 → 처음 표본 차(jump)가 곡 안 표본 차의 99.9% 분위(q999) 안이면 딸깍이 없다(테스트와 같은 기준).
function seamOf(x) {
  const diffs = new Float32Array(x.length - 1);
  for (let i = 1; i < x.length; i++) diffs[i - 1] = Math.abs(x[i] - x[i - 1]);
  const q999 = diffs.sort()[Math.floor(diffs.length * 0.999)];
  return { jump: Math.round(Math.abs(x[0] - x[x.length - 1]) * 10000) / 10000, q999: Math.round(q999 * 10000) / 10000 };
}
// 처마 끝 풍경(바람 종): 작은 청동 종의 어긋난 부분음이 길게 울리고, 매달린 추가 닿는 아주 짧은 '틱'.
function windBell(midi, { seed = 251 } = {}) {
  const f0 = hzOf(midi), ratios = [1, 2.32, 4.25, 6.63], amps = [1, 0.5, 0.25, 0.12], decays = [1.6, 0.8, 0.4, 0.2];
  const n = Math.round(2.2 * SR), out = new Float32Array(n), rand = makeRandom(seed), bp = makeSvf();
  const env = amps.map((a, k) => (f0 * ratios[k] < SR * 0.45 ? a : 0)), mul = decays.map(decayMul);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 4; k++) {
      s += Math.sin((TAU * f0 * ratios[k] * i) / SR) * env[k];
      env[k] *= mul[k];
    }
    out[i] = (s / 1.9 + bp(rand() * 2 - 1, 5200, 2, 1) * Math.exp(-t / 0.004) * 0.3) * Math.min(1, t / 0.0006) * Math.min(1, (n - i) / 400);
  }
  return out;
}

// ── v0.21 막 층 2개: 과수원 층과 같은 120BPM 64박(705600표본)·같은 A단조 진행(ORCHARD_PROG). 엔진이 과수원 층과 같은 시각(또는 지금 루프 위치)에 맞춰 튼다 ──
// act2 「한밤」: 근음을 낮게 긋는 아쟁(화음마다 새로 그어 숨 쉬듯) + 어두운 패드 2성(옥타브 3) + 해금 응답 선율 + 4마디 문장 끝 밤바람.
//   해금은 A(가야금 주제)에서는 주제 사이를 내려가며 받고, B(대금)에서는 대금 아래에서 길게 반대로 움직인다(같은 음역을 피한다).
// act3 「새벽 직전」: 장구 16분 몰이(박마다 세게, 4마디 문장 안에서 점점 세게) + 매 박 북과 다음 마디로 당기는 '두둥' + 8마디 끝 북 몰아치기
//   + 높은 E6 새벽빛 지속음(8마디에 걸쳐 부푼다). E는 진행의 모든 화음에 어울리는 음(딸림)이라 선율과 부딪지 않는다.
// 크기: 이미 만든 과수원 층을 읽어 엔진과 같은 조건(AUDIO_STAGE 단계 표 + audioActMix)으로 합을 재고, 막 층의 K가중 크기를 ACT_LUFS로 둔다.
if (want('acts')) {
  const beat = 60 / AUDIO_STAGE.bpm, barS = beat * 4, seconds = beat * AUDIO_STAGE.beats;
  const s16 = beat / 4, s8 = beat / 2;
  const at = (bar, step16 = 0) => bar * barS + step16 * s16;
  const length = Math.round(seconds * SR);

  const night = makeTrack(seconds, true);
  for (let bar = 0; bar < 16; bar++) {
    for (const [b0, b1] of orchardSpans(bar)) {
      const ch = orchardChordAt(bar, b0), t0 = at(bar) + b0 * beat, len = (b1 - b0) * beat;
      night.add(t0, haegeumNote(ch.root, len + 0.06, { bright: 0.5, vib: 5, attack: 0.45, seed: 6000 + bar * 4 + b0 }), 0.2);
      ch.low.forEach((midi, v) => night.add(t0, padNote(midi, len + 0.1, { cutoff: 760, detune: 12, attack: 1.0, rel: 1.2, seed: 6100 + bar * 8 + v * 2 + b0 }), 0.13));
    }
  }
  // 해금(마디, 8분 시작, 8분 길이, 음). 앞 음에 바로 붙어 있으면 그 음에서 미끄러져 들어간다(해금의 꺾는 소리).
  const HAE = [
    [0, 2, 6, 64], [1, 0, 3, 65], [1, 3, 5, 60], [2, 2, 3, 64], [2, 5, 3, 67], [3, 0, 4, 62], [3, 4, 4, 59],
    [4, 2, 4, 69], [4, 6, 2, 67], [5, 0, 4, 65], [5, 4, 4, 60], [6, 2, 3, 62], [6, 5, 3, 65], [7, 0, 4, 64], [7, 4, 4, 68],
    [8, 0, 6, 60], [8, 6, 2, 62], [9, 0, 8, 62], [10, 0, 4, 64], [10, 4, 4, 67], [11, 0, 8, 64],
    [12, 0, 4, 65], [12, 4, 4, 69], [13, 0, 8, 65], [14, 0, 4, 62], [14, 4, 4, 67], [15, 0, 8, 68],
  ];
  HAE.forEach(([bar, e, len, midi], i) => {
    const prev = HAE[i - 1];
    const joined = prev && prev[0] * 8 + prev[1] + prev[2] === bar * 8 + e;
    night.add(at(bar) + e * s8, haegeumNote(midi, len * s8 - 0.02, { from: joined ? prev[3] : null, vib: len >= 4 ? 24 : 14, seed: 6200 + i }), 0.3);
  });
  for (const bar of [2, 6, 10, 14]) night.add(at(bar), whooshFx(barS * 2, { from: 220, to: 650, q: 0.7, seed: 6300 + bar }), 0.05);

  // 폰 스피커는 300Hz 아래를 거의 못 낸다: 북의 '둥'만으로는 폰에서 몰아가는 맛이 사라지므로(첫 렌더에서 폰 대역이 곡보다 25dB 작았다)
  // 장구 채편 16분을 앞에 세우고, 북을 칠 때마다 북 테 '딱'을 겹치고, 층 전체의 150Hz 아래를 9dB 덜어 낸다(낮은 울림은 리듬 층 킥·베이스가 맡는다).
  const drive = makeTrack(seconds, true);
  const DEOK = jangguHit('deok', { seed: 6501 }), DEOK2 = jangguHit('deok', { seed: 6503 }), KUNG = jangguHit('kung', { seed: 6505 });
  const BUK = bukHit({ f0: 60, decay: 0.45, drive: 1.8, seed: 6507 }), BUKH = bukHit({ f0: 72, decay: 0.28, seed: 6509 }), RIM = jangguHit('deok', { seed: 6511 });
  for (let bar = 0; bar < 16; bar++) {
    const swell = 0.82 + 0.12 * (bar % 4); // 4마디 문장 안에서 점점 세게(몰아간다)
    const roll = bar === 7 || bar === 15; // 8마디 끝 두 박은 북 몰아치기에 자리를 내준다
    for (let s = 0; s < (roll ? 8 : 16); s++) drive.add(at(bar, s), s % 2 ? DEOK2 : DEOK, 0.42 * (s % 4 === 0 ? 1 : s % 4 === 2 ? 0.6 : 0.36) * swell);
    for (const s of [0, 6, 10]) if (!roll || s < 8) drive.add(at(bar, s), KUNG, 0.16 * swell);
    for (const [s, g] of [[0, 0.34], [4, 0.22], [8, 0.28], [12, 0.22]]) {
      if (roll && s >= 8) continue;
      drive.add(at(bar, s), BUK, g * swell);
      drive.add(at(bar, s), RIM, g * 0.5 * swell);
    }
    if (roll) {
      for (let s = 8; s < 16; s++) {
        drive.add(at(bar, s), BUKH, 0.14 + (s - 8) * 0.03);
        drive.add(at(bar, s), RIM, 0.12 + (s - 8) * 0.03);
      }
    } else {
      drive.add(at(bar, 15), BUKH, 0.18 * swell); // 다음 마디 1박으로 당기는 '두둥'
    }
  }
  for (const bar of [0, 8]) drive.add(at(bar), stringNote(88, barS * 8 - 0.35, { cutoff: 3200, attack: barS * 6, vib: 5, seed: 6600 + bar }), 0.08);

  const layers = {
    act2: highpassLoop(reverbLoop(night.data, { room: 0.88, damp: 0.5, wet: 0.36 }), 40),
    act3: lowShelfLoop(highpassLoop(reverbLoop(drive.data, { room: 0.62, damp: 0.5, wet: 0.1 }), 38), 150, -9),
  };
  const stems = {};
  for (const name of AUDIO_STAGE.stems) {
    stems[name] = await readMono(`assets/audio/afterlight-orchard-${name}.flac`);
    if (stems[name].length !== length) throw new Error(`과수원 ${name} 층 길이 ${stems[name].length} ≠ ${length}`);
  }
  // 막 층 크기(K가중 LUFS): 한밤 층은 바탕 층(-24.2)보다 조금 크게 깔리는 배경색, 새벽 직전 층은 북·장구가 또렷하게(중음이 많아 같은 LUFS면 더 크게 들린다).
  const ACT_LUFS = { act2: -23.0, act3: -23.0 };
  for (const [name, x] of Object.entries(layers)) {
    scaleBy(x, 10 ** ((ACT_LUFS[name] - lufsOf(x)) / 20));
    if (peakOf(x) > 0.97) softCeiling(x, 0.97);
  }
  for (const name of AUDIO_ACTS.layers) await saveMono(`assets/audio/afterlight-orchard-${name}.flac`, layers[name], { layer: name, bpm: AUDIO_STAGE.bpm, beats: AUDIO_STAGE.beats, ...seamOf(layers[name]) });
  // 엔진과 같은 단계 합(층 음량·저역통과 + 막 층 음량)을 막·단계마다 잰다(LUFS·폰 대역 dB·최고점).
  const cutCache = new Map();
  const cutStem = (name, cut) => {
    const key = `${name}@${cut}`;
    if (!cutCache.has(key)) cutCache.set(key, lowpassLoop(stems[name], cut));
    return cutCache.get(key);
  };
  const mixAt = (actN, level, withLayers = true) => {
    const out = new Float32Array(length), spec = AUDIO_STAGE.levels[level];
    for (const name of AUDIO_STAGE.stems) {
      if (!spec[name]) continue;
      const cut = spec[`${name}Cut`];
      sumInto(out, cut ? cutStem(name, cut) : stems[name], spec[name]);
    }
    if (!withLayers) return out;
    const gains = audioActMix(actN, level);
    for (const name of AUDIO_ACTS.layers) if (gains[name]) sumInto(out, layers[name], gains[name]);
    return out;
  };
  for (let level = 0; level < AUDIO_STAGE.levels.length; level++) {
    const row = { level };
    for (const actN of [1, 2, 3]) {
      const mix = mixAt(actN, level);
      row[`act${actN}`] = { lufs: dbOf(lufsOf(mix)), phone: dbOf(phoneDbOf(mix)), peak: Math.round(peakOf(mix) * 1000) / 1000 };
    }
    console.log(JSON.stringify(row));
  }
  // 줄어든 강도(고요 0·싸움 1)에서 막 층만의 크기 대 4갈래 합(dB): 묻히지 않고(-12보다 크게) 앞서지도 않는지.
  // 카드 집중(700Hz 저역통과)처럼 멀리 들릴 때도 막 차이(그 막 합 - 1막 합, dB)가 남는지.
  for (const level of [0, 1]) {
    const rest = mixAt(1, level, false);
    const restDb = lufsOf(rest);
    const row = { level };
    for (const actN of [2, 3]) {
      const gains = audioActMix(actN, level);
      const only = new Float32Array(length);
      for (const name of AUDIO_ACTS.layers) if (gains[name]) sumInto(only, layers[name], gains[name]);
      const focus1 = lowpassLoop(mixAt(1, level), 700), focusN = lowpassLoop(mixAt(actN, level), 700);
      row[`act${actN}`] = { layerVsStems: dbOf(lufsOf(only) - restDb), phoneLayerVsStems: dbOf(phoneDbOf(only) - phoneDbOf(rest)), focusDelta: dbOf(lufsOf(focusN) - lufsOf(focus1)) };
    }
    console.log(JSON.stringify(row));
  }
}

// ── v0.21 마을 테마: 12/8(굿거리 느낌) 점4분 60BPM(8분 1/3초), 12마디(48박 = 정확히 48초 = 1058400표본), G장조 5음(평조 솔라시레미) ──
// A(1~4마디) 대금이 주제를 부르고, A'(5~8마디) 대금이 이어 부르며 장구가 살며시 들어오고, B(9~12마디)는 가야금이 받고 마을 사람들이 흥얼거린다.
// 바탕: 가야금 8분 물결(분산화음, B에서는 박 머리만), 거문고 낮은 뜯기, 따뜻한 패드, 처마 끝 풍경과 귀뚜라미 — 구한 사람들이 쉬는 등불 마을의 저녁.
// 진행: G Em7 Cadd9 Dsus4-D | G Bm7 Cadd9 Am7-D | Em7 Cmaj7 Am7-Bm7 Dsus4-D(→ 처음 G로). 크기는 정비곡(제목·결과)과 같게 맞춰 장면이 바뀌어도 튀지 않는다.
if (want('village')) {
  const beat = 1, barS = beat * 4, bars = 12, seconds = barS * bars, e8 = beat / 3;
  const at = (bar, eighth = 0) => bar * barS + eighth * e8;
  // arp: 가야금 물결 4음, pad: 패드 3성, hum: 흥얼거림 3성(B), root: 거문고 근음
  const CH = {
    G: { root: 43, arp: [55, 62, 67, 71], pad: [59, 62, 67], hum: [55, 59, 62] },
    Em7: { root: 40, arp: [52, 59, 64, 67], pad: [59, 62, 64], hum: [55, 59, 64] },
    Cadd9: { root: 48, arp: [48, 55, 62, 64], pad: [55, 60, 64], hum: [55, 60, 64] },
    Dsus4: { root: 50, arp: [50, 57, 62, 67], pad: [57, 62, 67], hum: [55, 57, 62] },
    D: { root: 50, arp: [50, 57, 62, 69], pad: [57, 62, 66], hum: [54, 57, 62] },
    Bm7: { root: 47, arp: [47, 59, 62, 69], pad: [57, 62, 66], hum: [54, 59, 62] },
    Am7: { root: 45, arp: [45, 57, 64, 67], pad: [57, 60, 64], hum: [55, 60, 64] },
    Cmaj7: { root: 48, arp: [48, 55, 64, 71], pad: [55, 59, 64], hum: [55, 59, 64] },
  };
  const PROG = ['G', 'Em7', 'Cadd9', ['Dsus4', 'D'], 'G', 'Bm7', 'Cadd9', ['Am7', 'D'], 'Em7', 'Cmaj7', ['Am7', 'Bm7'], ['Dsus4', 'D']];
  const chordAt = (bar, e = 0) => CH[Array.isArray(PROG[bar]) ? PROG[bar][e < 6 ? 0 : 1] : PROG[bar]];
  const spans = bar => (Array.isArray(PROG[bar]) ? [[0, 6], [6, 12]] : [[0, 12]]);

  // 바탕: 가야금 물결 + 패드 + 거문고(1박 근음, 3박 5도) + B의 흥얼거림('우-')
  const bed = makeTrack(seconds, true);
  for (let bar = 0; bar < bars; bar++) {
    const thin = bar >= 8;
    for (let e = 0; e < 12; e++) {
      if (thin && e % 3) continue;
      const ch = chordAt(bar, e);
      bed.add(at(bar, e), gayageumNote(ch.arp[[0, 1, 2, 3, 2, 1][e % 6]], e8 * 2.2, { ring: 0.9, bright: 0.9, seed: 8000 + bar * 12 + e }), e % 3 === 0 ? 0.2 : 0.13);
    }
    for (const [e0, e1] of spans(bar)) {
      const ch = chordAt(bar, e0), len = (e1 - e0) * e8;
      ch.pad.forEach((midi, v) => bed.add(at(bar, e0), padNote(midi, len + 0.1, { cutoff: 1500, detune: 8, attack: 1.0, rel: 1.3, seed: 8200 + bar * 8 + v * 2 + e0 }), 0.07));
      bed.add(at(bar, e0), geomungoNote(ch.root, e8 * 4, { seed: 8300 + bar * 2 + e0 }), 0.3);
      if (e1 - e0 === 12) bed.add(at(bar, 6), geomungoNote(ch.root + 7, e8 * 3, { seed: 8320 + bar }), 0.2);
      if (thin) ch.hum.forEach((midi, v) => bed.add(at(bar, e0), choirNote(midi, len - 0.1, { vowel: 'u', seed: 8400 + bar * 8 + v * 2 + e0 }), 0.035));
    }
  }

  // 선율: 대금 주제(A·A') → 가야금(B, 농현) + 대금이 아래에서 길게 받친다. [마디, 8분 시작, 8분 길이, 음]
  const mel = makeTrack(seconds, true);
  const DAE = [
    [0, 3, 3, 74], [0, 6, 2, 76], [0, 8, 1, 74], [0, 9, 3, 79],
    [1, 0, 5, 76], [1, 5, 1, 74], [1, 6, 3, 71], [1, 9, 3, 74],
    [2, 0, 3, 76], [2, 3, 3, 79], [2, 6, 4, 81], [2, 10, 2, 79],
    [3, 0, 6, 76], [3, 6, 6, 74],
    [4, 0, 3, 79], [4, 3, 3, 81], [4, 6, 2, 83], [4, 8, 1, 81], [4, 9, 3, 79],
    [5, 0, 6, 74], [5, 6, 3, 71], [5, 9, 3, 74],
    [6, 0, 3, 76], [6, 3, 3, 74], [6, 6, 6, 79],
    [7, 0, 4, 76], [7, 4, 2, 74], [7, 6, 6, 69],
  ];
  DAE.forEach(([bar, e, len, midi], i) => mel.add(at(bar, e), daegeumNote(midi, len * e8 - 0.03, { vib: len >= 3 ? 22 : 10, breath: 1.2, seed: 8500 + i }), 0.34));
  const GAY = [
    [8, 0, 2, 83], [8, 2, 1, 81], [8, 3, 3, 79], [8, 6, 2, 76], [8, 8, 1, 79], [8, 9, 3, 81],
    [9, 0, 3, 83], [9, 3, 3, 79], [9, 6, 3, 76], [9, 9, 3, 74],
    [10, 0, 3, 81], [10, 3, 3, 76], [10, 6, 3, 74], [10, 9, 3, 71],
    [11, 0, 6, 69], [11, 6, 2, 74], [11, 8, 1, 76], [11, 9, 1, 79], [11, 10, 2, 81],
  ];
  GAY.forEach(([bar, e, len, midi], i) => mel.add(at(bar, e), gayageumNote(midi, len * e8, { vib: len >= 3 ? 24 : 0, scoop: i % 3 === 0 ? 30 : 10, ring: 1.5, bright: 1.05, seed: 8600 + i }), 0.42));
  [[8, 0, 12, 71], [9, 0, 12, 67], [10, 0, 6, 69], [10, 6, 6, 71], [11, 0, 12, 69]].forEach(([bar, e, len, midi], i) =>
    mel.add(at(bar, e), daegeumNote(midi, len * e8 - 0.05, { vib: 16, breath: 0.9, seed: 8700 + i }), 0.16));

  // 타악·소리 풍경: A는 1박 궁편만 심장처럼, A'·B는 살며시 굿거리(덩 · 덕 쿵 · 더러러 · 쿵 · 덕 쿵 · 더러러). 풍경·귀뚜라미는 고정 난수.
  const perc = makeTrack(seconds, true);
  const KUNG = jangguHit('kung', { seed: 8801 }), DEOK = jangguHit('deok', { seed: 8803 });
  for (let bar = 0; bar < bars; bar++) {
    if (bar < 4) {
      perc.add(at(bar, 0), KUNG, 0.1);
      continue;
    }
    const s = bar >= 8 ? 0.85 : 0.7;
    const hit = (e, w, g) => perc.add(at(bar, e), w, g * s);
    hit(0, KUNG, 0.16); hit(0, DEOK, 0.08);
    hit(2, DEOK, 0.07);
    hit(3, KUNG, 0.12);
    [5, 5.25, 5.5].forEach((e, i) => hit(e, DEOK, 0.05 - i * 0.01));
    hit(6, KUNG, 0.13);
    hit(8, DEOK, 0.07);
    hit(9, KUNG, 0.12);
    [11, 11.25, 11.5].forEach((e, i) => hit(e, DEOK, 0.05 - i * 0.01));
  }
  {
    const rand = makeRandom(8901), notes = [88, 91, 93, 95];
    for (const t of [5.3, 17.8, 26.4, 38.9, 44.2]) {
      const n = 2 + Math.floor(rand() * 2);
      for (let k = 0; k < n; k++) perc.add(t + k * (0.11 + rand() * 0.08), windBell(notes[Math.floor(rand() * notes.length)], { seed: 8910 + k }), 0.05 + rand() * 0.02);
    }
  }
  {
    const rand = makeRandom(8951);
    for (let t = 0.6; t < seconds; t += 1.4 + rand() * 2.2) {
      const count = 2 + Math.floor(rand() * 2), freq = 4000 + rand() * 600;
      for (let c = 0; c < count; c++) perc.add(t + c * 0.22, cricketChirp({ freq, pulses: rand() < 0.4 ? 4 : 3 }), 0.008);
    }
  }

  const parts = {
    bed: reverbLoop(bed.data, { room: 0.86, damp: 0.45, wet: 0.32 }),
    melody: reverbLoop(mel.data, { room: 0.9, damp: 0.4, wet: 0.4 }),
    perc: reverbLoop(perc.data, { room: 0.84, damp: 0.5, wet: 0.28 }),
  };
  const mix = new Float32Array(parts.bed.length);
  for (const x of Object.values(parts)) sumInto(mix, x);
  const shaped = lowShelfLoop(highpassLoop(mix, 35), 140, -3);
  // 크기: 제목·결과의 정비곡에서 마을로 넘어갈 때 튀지 않게 맞춘다. 마을 테마는 대금·가야금 중음이 많아 전 대역(LUFS)을 같게 하면
  // 폰 대역에서 약 3dB 크게 들렸다 → 전 대역 차와 폰 대역 차를 반반 나누는 배율을 쓴다(둘 다 ±1.5dB 안).
  const restTheme = await readMono('assets/audio/afterlight-rest-theme.flac');
  const reference = { lufs: lufsOf(restTheme), phone: phoneDbOf(restTheme) };
  const lift = ((reference.lufs - lufsOf(shaped)) + (reference.phone - phoneDbOf(shaped))) / 2;
  const out = master(shaped, { lufs: lufsOf(shaped) + lift, ceiling: 0.9 });
  const partDb = Object.fromEntries(Object.entries(parts).map(([name, x]) => [name, dbOf(lufsOf(x) - lufsOf(mix))]));
  await saveMono('assets/audio/afterlight-village-theme.flac', out, { bpm: 60, beats: 48, meter: '12/8', vsRest: { lufs: dbOf(lufsOf(out) - reference.lufs), phone: dbOf(phoneDbOf(out) - reference.phone) }, partDb, ...seamOf(out) });
}

// ── v0.21 막 전환 징(한 번 재생). 2막은 밤이 깊어지는 내림, 3막은 새벽을 향해 밀고 가는 오름. 둘 다 A단조로 끝나 곡으로 이어진다 ──
if (want('act-sting')) {
  // 2막 「한밤」(3.2초): 낮은 징·북 → 하늘이 어두워지는 내려가는 바람 → 해금 하행 E5-D5-C5-A4(미끄러지며) 위로 달빛 종 둘, 아래로 낮은 활(A2·E3).
  await renderSting('assets/audio/afterlight-act2-sting.flac', 3.2, x => {
    x.add(0, jingHit({ f0: 82, dur: 3.1, seed: 6801 }), 0.36);
    x.add(0, bukHit({ f0: 55, decay: 0.9, seed: 6803 }), 0.3);
    x.add(0.02, whooshFx(1.4, { from: 1800, to: 300, q: 0.7, seed: 6805 }), 0.08);
    [[0.4, 76, 0.36, null], [0.78, 74, 0.32, 76], [1.12, 72, 0.4, 74], [1.55, 69, 1.3, 72]].forEach(([t, midi, len, from], i) =>
      x.add(t, haegeumNote(midi, len, { from, vib: len > 1 ? 26 : 12, seed: 6810 + i }), 0.32));
    [[45, 0.14], [52, 0.1]].forEach(([midi, g], i) => x.add(0.3, haegeumNote(midi, 2.4, { bright: 0.5, vib: 4, attack: 0.6, seed: 6820 + i }), g));
    [[1.0, 93], [1.6, 100]].forEach(([t, midi]) => x.add(t, bellNote(midi, { decay: 1.2, tick: 0.2 }), 0.06));
  }, { room: 0.88, wet: 0.36 });
  // 3막 「새벽 직전」(3초): 징·북 '둥-둥'(북 테 '딱'을 겹쳐 폰에서도 들리게) → 장구 몰이 → 날라리 부름 A4-C5-E5-A5(길게)
  // + 동쪽이 붉어지는 차오름 → 북·장구 몰아치기가 곡으로 잇는다. 낮은 북·징만 크면 폰에서 12dB쯤 작게 들려(첫 렌더) 날라리·장구를 앞에 세웠다.
  await renderSting('assets/audio/afterlight-act3-sting.flac', 3.0, x => {
    x.add(0, jingHit({ f0: 98, dur: 2.9, seed: 6901 }), 0.24);
    x.add(0, bukHit({ f0: 60, decay: 0.7, seed: 6903 }), 0.22);
    x.add(0, jangguHit('deok', { seed: 6904 }), 0.3);
    x.add(0.25, bukHit({ f0: 66, decay: 0.5, seed: 6905 }), 0.18);
    x.add(0.25, jangguHit('deok', { seed: 6906 }), 0.24);
    for (let i = 0; i < 8; i++) x.add(0.5 + i * 0.1, jangguHit(i % 4 === 0 ? 'kung' : 'deok', { seed: 6910 + i }), i % 4 === 0 ? 0.2 : 0.22 + i * 0.015);
    [[0.45, 69, 0.18], [0.66, 72, 0.18], [0.87, 76, 0.18], [1.08, 81, 1.1]].forEach(([t, midi, len], i) => x.add(t, reedNote(midi, len, { seed: 6920 + i }), 0.42));
    x.add(0.9, riserFx(1.4, { from: 400, to: 5000, seed: 6930 }), 0.18);
    for (let i = 0; i < 8; i++) {
      x.add(2.0 + i * 0.09, bukHit({ f0: 70, decay: 0.25, seed: 6940 + i }), 0.07 + i * 0.018);
      x.add(2.0 + i * 0.09, jangguHit('deok', { seed: 6950 + i }), 0.1 + i * 0.025);
    }
  }, { room: 0.84, wet: 0.3 });
}
// ── v0.21 봉인 상자 맡김(2.4초, 크고 기쁘게): 징·북·심벌 '쾅' → 가야금 쓸어 올림(C 5음, 0.3초) → 날라리·금관 C장조 '따안!'(0.32초)과 종 폭포 → 반짝임 꼬리 ──
// 정점을 0.5초 안에 두어, 같은 순간 열리는 등불 상자 룰렛의 당첨음(1.2초)과 겹치지 않게 한다. C장조라 맡기기 폭발 화음과 맞는다.
// 폰 대역에서 금빛 상자 당첨음만큼 크게 들리도록 가야금·날라리·금관·종을 앞에 두고 징·북의 낮은 울림은 받쳐 주기만 한다.
if (want('seal')) {
  await renderSting('assets/audio/afterlight-seal-sting.flac', 2.4, x => {
    x.add(0, jingHit({ f0: 110, dur: 2.3, seed: 7001 }), 0.2);
    x.add(0, bukHit({ f0: 64, decay: 0.6, seed: 7003 }), 0.22);
    x.add(0, cymbalHit({ decay: 1.0, seed: 7005 }), 0.14);
    [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84].forEach((midi, i) => x.add(0.01 + i * 0.027, gayageumNote(midi, 0.25, { ring: 0.9, bright: 1.05, seed: 7010 + i }), 0.26));
    [72, 76, 79, 84].forEach((midi, i) => x.add(0.32, reedNote(midi, 0.9, { vib: 24, seed: 7030 + i }), 0.18));
    [48, 60, 64, 67].forEach((midi, i) => x.add(0.32, brassNote(midi, 1.0, { bright: 0.95, attack: 0.02, seed: 7040 + i }), 0.16));
    x.add(0.32, bukHit({ f0: 70, decay: 0.5, seed: 7055 }), 0.2);
    x.add(0.32, cymbalHit({ decay: 1.2, seed: 7057 }), 0.16);
    [84, 88, 91, 96, 100].forEach((midi, i) => x.add(0.36 + i * 0.055, bellNote(midi, { decay: 0.8, tick: 0.2 }), 0.16));
    glitter(x, 0.45, 2.0, 12, { low: 96, gain: 0.08, seed: 7060 });
  }, { room: 0.84, wet: 0.3 });
}

// ───────────── v0.22 「빛을 잇는 밤」: 어둠 껍데기 깨짐 ─────────────
// 유리 조각: 높은 어긋난 부분음 셋이 짧게 '찡' 울리고 사라진다(깨진 껍데기가 흩어지는 소리). 윗 부분음일수록 빨리 사라진다.
function glassShard(freq, { decay = 0.12 } = {}) {
  const ratios = [1, 2.32, 4.1], amps = [1, 0.45, 0.2];
  const n = Math.round((decay * 5 + 0.01) * SR), out = new Float32Array(n);
  const env = amps.map((a, k) => (freq * ratios[k] < SR * 0.45 ? a : 0)), mul = ratios.map((r, k) => decayMul(decay / (1 + k * 0.8)));
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (let k = 0; k < 3; k++) {
      s += Math.sin((TAU * freq * ratios[k] * i) / SR) * env[k];
      env[k] *= mul[k];
    }
    out[i] = (s / 1.6) * Math.min(1, t / 0.0004) * Math.min(1, (n - i) / 100);
  }
  return out;
}
// 와장창: 높게 거른 잡음이 확 터졌다 사라지고(쨍), 가운데 대역의 짧은 '와직'이 겹친다.
function shatterNoise(dur, { seed = 257 } = {}) {
  const n = Math.round(dur * SR), out = new Float32Array(n), rand = makeRandom(seed), hp = makeSvf(), bp = makeSvf();
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = rand() * 2 - 1;
    out[i] = (hp(w, 3200, 0.7, 2) * Math.exp(-t / (dur * 0.3)) + bp(w, 1300, 1.2, 1) * Math.exp(-t / 0.03) * 0.8) * Math.min(1, t / 0.0005) * Math.min(1, (n - i) / 200);
  }
  return out;
}
// 껍데기 깨짐(2.8초, 이번 판의 절정): 낮은 붐과 함께 유리가 와장창 흩어지고(조각 26개가 점점 드물게) → 등대 종(C5 청동 종 + C3 징)이 울리고 →
// 높은 종이 쏟아지며 C장조 합창·금관이 빛처럼 차오른다. 맡기기 폭발(C장조)과 같은 순간·같은 조라 겹쳐도 맑다.
// 정점(유리·종)은 0.3초 안이고, 유리·종처럼 높은 소리가 많아 폰 스피커에서도 크게 들린다.
if (want('shell-sting')) {
  await renderSting('assets/audio/afterlight-shell-sting.flac', 2.8, x => {
    x.add(0, kickHit({ f0: 110, f1: 34, decay: 0.45, click: 0.6, drive: 1.8, seed: 7101 }), 0.3);
    x.add(0, shatterNoise(0.5, { seed: 7103 }), 0.32);
    const rand = makeRandom(7105);
    for (let i = 0; i < 26; i++) {
      const t = 0.005 + 0.6 * (i / 26) ** 1.6 + rand() * 0.02;
      x.add(t, glassShard(2200 + rand() * 4800, { decay: 0.05 + rand() * 0.18 }), 0.11 * (1 - i / 40));
    }
    x.add(0.04, bronzeBell(523.25, { decay: 1.6 }), 0.26);
    x.add(0.04, jingHit({ f0: 130.8, dur: 2.6, seed: 7107 }), 0.14);
    [84, 88, 91, 96, 100, 103].forEach((midi, i) => x.add(0.18 + i * 0.06, bellNote(midi, { decay: 0.9, tick: 0.25 }), 0.14));
    [60, 64, 67, 72].forEach((midi, i) => x.add(0.22, choirNote(midi, 1.8, { vowel: 'a', seed: 7110 + i }), 0.08));
    [48, 60, 64, 67].forEach((midi, i) => x.add(0.22, brassNote(midi, 1.4, { bright: 0.9, attack: 0.05, seed: 7120 + i }), 0.11));
    glitter(x, 0.3, 2.3, 16, { low: 96, gain: 0.07, seed: 7130 });
  }, { room: 0.88, wet: 0.34 });
}
