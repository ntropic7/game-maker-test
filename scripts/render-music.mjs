import { mkdir, writeFile } from 'node:fs/promises';

// 외부 음원 없이 만든 16마디 원곡. 고정 난수로 다시 생성해도 같은 음원이 나온다.
for (const mood of ['rescue','battle','rest']) {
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
const file=`assets/audio/afterlight-${mood}-theme.wav`;
await writeFile(file, pcm);
console.log(JSON.stringify({ file, seconds, peak: .82, rms: Math.sqrt(energy / samples.length), bytes: pcm.length }));
}
