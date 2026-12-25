// 음원을 FLAC으로 담고 푸는 작은 도구. FLAC은 표본 하나도 바뀌지 않는 압축이라 소리와 루프 길이가 WAV와 똑같고 크기는 절반쯤이다.
// render-music.mjs가 담을 때, 소리 시험이 풀 때 쓴다(브라우저는 decodeAudioData가 스스로 푼다). 16비트 · 채널 1~2개만 다룬다.
import { createHash } from 'node:crypto';

const BLOCK = 4096;
const ORDER = 12; // 앞 표본 몇 개로 다음 표본을 짐작하는지
const BITS = 14; // 짐작 계수의 자릿수
const PART = 6; // 나머지를 2^6 토막까지 나눠 토막마다 알맞은 자릿수를 쓴다
const RATES = { 22050: 6, 44100: 9, 48000: 10 };
const FIXED = [[], [1], [2, -1], [3, -3, 1], [4, -6, 4, -1]];

const crcTable = (bits, poly) => Array.from({ length: 256 }, (_, i) => {
  let c = i << (bits - 8);
  for (let k = 0; k < 8; k++) c = c & (1 << (bits - 1)) ? (c << 1) ^ poly : c << 1;
  return c & ((1 << bits) - 1);
});
const T8 = crcTable(8, 0x07);
const T16 = crcTable(16, 0x8005);

class Pen { // 비트 쓰기
  constructor(size) { this.b = Buffer.alloc(size); this.n = 0; this.acc = 0; this.k = 0; }
  put(v, bits) {
    for (let left = bits; left > 0;) {
      const take = Math.min(8 - this.k, left);
      left -= take;
      this.acc = (this.acc << take) | (Math.floor(v / 2 ** left) & ((1 << take) - 1));
      this.k += take;
      if (this.k === 8) { this.b[this.n++] = this.acc; this.acc = 0; this.k = 0; }
    }
  }
  signed(v, bits) { this.put(v < 0 ? v + 2 ** bits : v, bits); }
  zeros(n) { for (; n > 24; n -= 24) this.put(0, 24); if (n) this.put(0, n); }
  align() { if (this.k) this.put(0, 8 - this.k); }
}

const folded = v => (v >= 0 ? v * 2 : -v * 2 - 1);
// 나머지를 어떻게 나눠 담으면 가장 작은지: { bits, part, params }
function ricePlan(r, n, order) {
  const top = Math.min(PART, Math.log2(n & -n) | 0);
  const size = n >> top;
  if (size <= order) return ricePlanAt(r, n, order, 0);
  let sums = [];
  for (let p = 0; p < 1 << top; p++) { let s = 0; for (let i = p ? p * size : order; i < (p + 1) * size; i++) s += folded(r[i]); sums.push(s); }
  let best = null;
  for (let part = top; part >= 0; part--) {
    const params = [];
    let bits = 6;
    sums.forEach((s, p) => {
      const count = (n >> part) - (p ? 0 : order);
      let k = 0;
      let cost = Infinity;
      for (let q = Math.max(0, Math.floor(Math.log2(s / count + 1)) - 1), end = q + 3; q < end && q < 15; q++) { const c = count * (q + 1) + s / 2 ** q - count * 0.5 * (q ? 1 : 0); if (c < cost) { cost = c; k = q; } }
      params.push(k);
      bits += 4 + cost;
    });
    if (!best || bits < best.bits) best = { bits, part, params };
    sums = sums.filter((_, i) => i % 2 === 0).map((s, i) => s + (sums[i * 2 + 1] || 0));
  }
  return best;
}
function ricePlanAt(r, n, order) {
  let s = 0;
  for (let i = order; i < n; i++) s += folded(r[i]);
  const k = Math.max(0, Math.min(14, Math.floor(Math.log2(s / (n - order) + 1))));
  return { bits: 10 + (n - order) * (k + 1) + s / 2 ** k, part: 0, params: [k] };
}
function residual(x, coef, shift) {
  const n = x.length;
  const o = coef.length;
  const div = 2 ** shift;
  const r = new Float64Array(n);
  for (let i = o; i < n; i++) { let s = 0; for (let j = 0; j < o; j++) s += coef[j] * x[i - 1 - j]; r[i] = x[i] - Math.floor(s / div); }
  return r;
}
// 앞 표본들의 가중치 구하기(자기상관 + 레빈슨)
function predictors(x) {
  const n = x.length;
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) { const edge = Math.min(1, Math.min(i, n - 1 - i) / (n * 0.25)); w[i] = x[i] * (0.5 - 0.5 * Math.cos(Math.PI * edge)); }
  const r = new Float64Array(ORDER + 1);
  for (let lag = 0; lag <= ORDER; lag++) { let s = 0; for (let i = lag; i < n; i++) s += w[i] * w[i - lag]; r[lag] = s; }
  const out = [];
  if (!r[0]) return out;
  const a = new Float64Array(ORDER);
  let err = r[0];
  for (let i = 0; i < ORDER; i++) {
    let acc = r[i + 1];
    for (let j = 0; j < i; j++) acc -= a[j] * r[i - j];
    const k = acc / err;
    const old = a.slice(0, i);
    a[i] = k;
    for (let j = 0; j < i; j++) a[j] = old[j] - k * old[i - 1 - j];
    err *= 1 - k * k;
    if (!(err > 0)) break;
    if ([1, 3, 5, 7, 9, 11].includes(i)) out.push(Array.from(a.slice(0, i + 1)));
  }
  return out;
}
function quantize(a) {
  const max = Math.max(...a.map(Math.abs));
  const shift = Math.max(0, Math.min(15, BITS - 2 - Math.floor(Math.log2(max || 1))));
  const lim = 2 ** (BITS - 1);
  let carry = 0;
  const q = a.map(v => { const t = v * 2 ** shift + carry; const c = Math.max(-lim, Math.min(lim - 1, Math.round(t))); carry = t - c; return c; });
  return { q, shift };
}
function subframe(pen, x) {
  const n = x.length;
  if (x.every(v => v === x[0])) { pen.put(0, 8); pen.signed(x[0], 16); return; }
  let best = { bits: 8 + 16 * n, kind: 'raw' };
  const consider = (kind, coef, shift, head) => {
    if (coef.length >= n) return;
    const r = residual(x, coef, shift);
    const plan = ricePlan(r, n, coef.length);
    const bits = 8 + head + 16 * coef.length + plan.bits;
    if (bits < best.bits) best = { bits, kind, coef, shift, r, plan };
  };
  FIXED.forEach(coef => consider('fixed', coef, 0, 0));
  for (const a of predictors(x)) { const { q, shift } = quantize(a); consider('lpc', q, shift, 9 + BITS * q.length); }
  if (best.kind === 'raw') { pen.put(2, 8); for (const v of x) pen.signed(v, 16); return; }
  const o = best.coef.length;
  pen.put(best.kind === 'fixed' ? (8 + o) * 2 : (32 + o - 1) * 2, 8);
  for (let i = 0; i < o; i++) pen.signed(x[i], 16);
  if (best.kind === 'lpc') { pen.put(BITS - 1, 4); pen.signed(best.shift, 5); for (const c of best.coef) pen.signed(c, BITS); }
  pen.put(0, 2);
  pen.put(best.plan.part, 4);
  const size = n >> best.plan.part;
  best.plan.params.forEach((k, p) => {
    pen.put(k, 4);
    for (let i = p ? p * size : o; i < (p + 1) * size; i++) {
      const u = folded(best.r[i]);
      pen.zeros(Math.floor(u / 2 ** k));
      pen.put(1, 1);
      if (k) pen.put(u % 2 ** k, k);
    }
  });
}
// channels = 채널마다 Int16Array 하나
export function flacEncode(channels, rate) {
  const frames = channels[0].length;
  const raw = Buffer.alloc(frames * channels.length * 2);
  for (let i = 0; i < frames; i++) channels.forEach((x, c) => raw.writeInt16LE(x[i], (i * channels.length + c) * 2));
  const pen = new Pen(raw.length * 2 + 4096);
  pen.b.write('fLaC', 0); pen.n = 4;
  pen.put(0x80, 8); pen.put(34, 24); // 마지막 머리말 한 덩이
  pen.put(BLOCK, 16); pen.put(BLOCK, 16); pen.put(0, 24); pen.put(0, 24);
  pen.put(rate, 20); pen.put(channels.length - 1, 3); pen.put(15, 5); pen.put(0, 4); pen.put(frames, 32);
  createHash('md5').update(raw).digest().copy(pen.b, pen.n); pen.n += 16;
  for (let at = 0, no = 0; at < frames; at += BLOCK, no++) {
    const n = Math.min(BLOCK, frames - at);
    const from = pen.n;
    pen.put(0xfff8, 16); pen.put(n === BLOCK ? 12 : 7, 4); pen.put(RATES[rate] || 0, 4); pen.put(channels.length - 1, 4); pen.put(4, 3); pen.put(0, 1);
    if (no < 128) pen.put(no, 8); else if (no < 2048) { pen.put(0xc0 | (no >> 6), 8); pen.put(0x80 | (no & 63), 8); } else { pen.put(0xe0 | (no >> 12), 8); pen.put(0x80 | ((no >> 6) & 63), 8); pen.put(0x80 | (no & 63), 8); }
    if (n !== BLOCK) pen.put(n - 1, 16);
    let c8 = 0; for (let i = from; i < pen.n; i++) c8 = T8[c8 ^ pen.b[i]];
    pen.put(c8, 8);
    for (const x of channels) subframe(pen, x.subarray(at, at + n));
    pen.align();
    let c16 = 0; for (let i = from; i < pen.n; i++) c16 = ((c16 << 8) & 0xffff) ^ T16[(c16 >> 8) ^ pen.b[i]];
    pen.put(c16, 16);
  }
  return Buffer.from(pen.b.subarray(0, pen.n));
}

// 풀기: { rate, frames, channels: [Int16Array …] }. 이 도구가 쓰는 모양(채널 따로 · 덩이 크기 고정)만 읽고, 담을 때 적어 둔 지문(MD5)과 맞춰 본다
export function flacDecode(data) {
  if (data.toString('ascii', 0, 4) !== 'fLaC') throw new Error('FLAC이 아니다');
  let at = 32;
  let left = 0;
  let acc = 0;
  let p = 0;
  const get = bits => { let v = 0; while (bits > 0) { if (!left) { acc = data[p++]; left = 8; } const take = Math.min(left, bits); v = v * 2 ** take + ((acc >> (left - take)) & ((1 << take) - 1)); left -= take; bits -= take; } return v; };
  const signed = bits => { const v = get(bits); return v >= 2 ** (bits - 1) ? v - 2 ** bits : v; };
  const zeros = () => { let n = 0; while (!get(1)) n++; return n; };
  for (p = 4; ;) { const head = data[p]; const len = data.readUIntBE(p + 1, 3); if ((head & 127) === 0) at = p + 4; p += 4 + len; if (head & 128) break; }
  const start = p;
  p = at + 10;
  const rate = get(20);
  const count = get(3) + 1;
  get(5);
  const frames = get(36);
  const md5 = data.subarray(at + 18, at + 34).toString('hex');
  const channels = Array.from({ length: count }, () => new Int16Array(frames));
  p = start;
  left = 0;
  for (let done = 0; done < frames;) {
    if (get(15) !== 0x7ffc) throw new Error(`${p}번째 바이트에서 어긋났다`);
    get(1);
    const size = get(4);
    get(4);
    if (get(4) !== count - 1) throw new Error('채널을 섞어 담은 파일은 읽지 않는다');
    get(4);
    for (let first = get(8), more = first < 128 ? 0 : Math.clz32(~(first << 24)) - 1; more > 0; more--) get(8);
    const n = size === 6 ? get(8) + 1 : size === 7 ? get(16) + 1 : size < 6 ? (size === 1 ? 192 : 576 << (size - 2)) : 256 << (size - 8);
    get(8);
    for (const out of channels) {
      get(1);
      const type = get(6);
      if (get(1)) throw new Error('빈 자리를 뺀 덩이는 읽지 않는다');
      const x = out.subarray(done, done + n);
      if (type === 0) { x.fill(signed(16)); continue; }
      if (type === 1) { for (let i = 0; i < n; i++) x[i] = signed(16); continue; }
      const o = type >= 32 ? type - 31 : type - 8;
      for (let i = 0; i < o; i++) x[i] = signed(16);
      let coef = FIXED[o];
      let shift = 0;
      if (type >= 32) { const bits = get(4) + 1; shift = signed(5); coef = Array.from({ length: o }, () => signed(bits)); }
      get(2);
      const part = get(4);
      const div = 2 ** shift;
      for (let k = 0, i = o; k < 1 << part; k++) {
        const rice = get(4);
        if (rice === 15) throw new Error('날것으로 담은 토막은 읽지 않는다');
        for (const end = (k + 1) * (n >> part); i < end; i++) {
          const u = zeros() * 2 ** rice + (rice ? get(rice) : 0);
          let s = 0;
          for (let j = 0; j < o; j++) s += coef[j] * x[i - 1 - j];
          x[i] = Math.floor(s / div) + (u % 2 ? -(u + 1) / 2 : u / 2);
        }
      }
    }
    left = 0;
    p += 2;
    done += n;
  }
  const raw = Buffer.alloc(frames * count * 2);
  for (let i = 0; i < frames; i++) channels.forEach((x, c) => raw.writeInt16LE(x[i], (i * count + c) * 2));
  if (createHash('md5').update(raw).digest('hex') !== md5) throw new Error('푼 소리가 담은 소리와 다르다');
  return { rate, frames, channels };
}

// 44바이트 머리의 16비트 WAV ↔ FLAC(render-music.mjs와 소리 시험은 WAV 모양으로 다룬다)
export function flacFromWav(wav) {
  const count = wav.readUInt16LE(22);
  const frames = wav.readUInt32LE(40) / (count * 2);
  return flacEncode(Array.from({ length: count }, (_, c) => Int16Array.from({ length: frames }, (_, i) => wav.readInt16LE(44 + (i * count + c) * 2))), wav.readUInt32LE(24));
}
export function flacToWav(data) {
  const { rate, frames, channels } = flacDecode(data);
  const count = channels.length;
  const wav = Buffer.alloc(44 + frames * count * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(count, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * count * 2, 28); wav.writeUInt16LE(count * 2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(frames * count * 2, 40);
  for (let i = 0; i < frames; i++) channels.forEach((x, c) => wav.writeInt16LE(x[i], 44 + (i * count + c) * 2));
  return wav;
}
