// 소리 테스트 공용: 브라우저 없이 소리 엔진을 돌리는 가짜 AudioContext.
// 가짜 AudioParam은 실제 브라우저처럼 0 이하 지수 램프·유한하지 않은 값을 예외로 만든다.
// 만든 노드(발진기·버퍼 소스·팬)를 기록해 테스트가 음높이·시작 시각·팬 방향을 확인할 수 있다.
import { createAudio } from '../../src/audio/audio.js';

function finite(value, what) {
  if (!Number.isFinite(value)) throw new TypeError(`${what}: 유한하지 않은 값 ${value}`);
}

export class FakeParam {
  constructor(value = 0) { this.events = []; this.value = value; }
  get value() { return this._value; }
  set value(v) { finite(v, 'value'); this._value = v; }
  setValueAtTime(v, t) { finite(v, 'setValueAtTime'); finite(t, 'time'); this.events.push(['set', v, t]); return this; }
  linearRampToValueAtTime(v, t) { finite(v, 'linearRamp'); finite(t, 'time'); this.events.push(['lin', v, t]); return this; }
  exponentialRampToValueAtTime(v, t) {
    finite(v, 'expRamp'); finite(t, 'time');
    if (v <= 0) throw new RangeError(`expRamp 값은 0보다 커야 함: ${v}`);
    this.events.push(['exp', v, t]);
    return this;
  }
  setTargetAtTime(v, t, c) { finite(v, 'setTarget'); finite(t, 'time'); finite(c, 'constant'); this.events.push(['target', v, t]); return this; }
  cancelScheduledValues(t) { finite(t, 'cancel'); this.events.push(['cancel', null, t]); return this; }
}

// 기록된 자동화(set·lin·exp·cancel)를 실제 브라우저처럼 풀어 t초의 값을 계산한다(v0.13 밤 믹스의 이음매 검사용).
// cancel은 그 시각 이후의 예약을 지운다. 지금 값에서 이어 가는 set이 바로 뒤따르는지는 테스트가 따로 본다.
export function paramValueAt(param, t, upto = param.events.length) {
  let timeline = [];
  for (const [kind, value, time] of param.events.slice(0, upto)) {
    if (kind === 'cancel') timeline = timeline.filter(event => event[2] < time);
    else if (kind !== 'target') timeline.push([kind, value, time]);
  }
  let value = timeline.length ? timeline[0][1] : param.value;
  let at = timeline.length ? timeline[0][2] : 0;
  for (const [kind, target, time] of timeline) {
    if (time > t) {
      if (kind === 'set') return value;
      const k = time === at ? 1 : (t - at) / (time - at);
      return kind === 'exp' ? value * (target / value) ** k : value + (target - value) * k;
    }
    value = target;
    at = time;
  }
  return value;
}

// 음원 주소 → 실제 길이(초). 위에서부터 먼저 맞는 것.
export const FAKE_DURATIONS = [
  [/orchard-/, (60 / 120) * 64],
  [/shore-/, (60 / 80) * 40],
  [/village-theme/, (60 / 60) * 48],
  [/act2-sting/, 3.2], [/act3-sting/, 3.0], [/seal-sting/, 2.4], [/shell-sting/, 2.8],
  [/rank-s/, 2.8], [/rank-a/, 2.0], [/rank-b/, 1.6], [/rank-c/, 1.4], [/rank-d/, 1.8],
  [/mission-sting/, 1.8],
  [/achievement-sting/, 1.4],
  [/midboss-theme/, (60 / 144) * 48],
  [/battle-theme/, (60 / 132) * 64],
  [/rest-theme/, (60 / 84) * 64],
  [/rescue-theme/, (60 / 112) * 64],
  [/market-drums/, (60 / 120) * 16],
  [/levelup-sting/, 1.4],
  [/evolve-sting/, 3.4],
  [/chestgold-sting/, 2.4],
  [/chest-sting/, 1.5],
  [/horn-sting/, 2.6],
  [/alarm-sting/, 2.0],
  [/midboss-sting/, 3.0],
  [/gold-sting/, 1.5],
  [/dawn-sting/, 7.5],
];

// 잠금 해제 뒤 디코딩되는 음원 이름 전체(정렬). v0.19: 과수원 층 4개·중간 보스 곡·징글 7개가 더해졌다.
// v0.20: 결과 화면 징글(랭크 5·도전 과제)·구조 목표 징글이 더해졌고, 갯마을 층(shore*)은 갯마을 밤이 될 때만 디코딩한다.
// v0.21: 막 전환 징 2·봉인 징글이 더해졌다. 막 층(stageAct*)은 2막이 될 때, 마을 테마(village)는 마을 화면에서만 디코딩한다.
// v0.22: 껍데기 깨짐 징글(shell)이 더해졌다.
export const ALL_DECODED = ['achievement', 'act2', 'act3', 'alarm', 'battle', 'chest', 'chestGold', 'dawn', 'evolve', 'festival', 'gold', 'horn', 'levelup', 'midboss', 'midbossSting',
  'mission', 'rankA', 'rankB', 'rankC', 'rankD', 'rankS', 'rescue', 'rest', 'seal', 'shell', 'stageBase', 'stageMelody', 'stageRhythm', 'stageTension'].sort();

class FakeNode {
  constructor(ctx) { this.ctx = ctx; this.outputs = []; }
  connect(target) { this.outputs.push(target); return target; }
  disconnect() { this.outputs = []; }
}

class FakeSource extends FakeNode {
  constructor(ctx) { super(ctx); this.started = false; this.startedAt = null; this.stoppedAt = null; ctx.created.sources++; }
  start(when = 0) {
    if (this.started) throw new Error('start를 두 번 부름');
    finite(when, 'start');
    this.started = true;
    this.startedAt = when;
  }
  stop(when = 0) { finite(when, 'stop'); if (!this.started) throw new Error('start 전에 stop'); this.stoppedAt = when; }
}

class FakeOscillator extends FakeSource {
  constructor(ctx) { super(ctx); this.type = 'sine'; this.frequency = new FakeParam(440); this.detune = new FakeParam(0); ctx.oscillators.push(this); }
  set type(value) {
    if (!['sine', 'square', 'sawtooth', 'triangle'].includes(value)) throw new Error(`잘못된 파형 ${value}`);
    this._type = value;
  }
  get type() { return this._type; }
  // 처음 정한 음높이(Hz)
  get pitch() { return this.frequency.events.find(e => e[0] === 'set')?.[1] ?? this.frequency.value; }
}

class FakeBufferSource extends FakeSource {
  constructor(ctx) { super(ctx); this.buffer = null; this.loop = false; this.playbackRate = new FakeParam(1); this.offset = 0; ctx.bufferSources.push(this); }
  start(when = 0, offset = 0) { if (!this.buffer) throw new Error('버퍼 없이 start'); finite(offset, 'offset'); super.start(when); this.offset = offset; }
}

export class FakeContext {
  constructor() {
    this.currentTime = 0;
    this.sampleRate = 48000;
    this.state = 'suspended';
    this.destination = new FakeNode(this);
    this.created = { sources: 0 };
    this.oscillators = [];
    this.bufferSources = [];
    this.panners = [];
    this.filters = [];
    this.gains = [];
    this.convolvers = [];
    this.onstatechange = null;
    FakeContext.last = this;
  }
  resume() { this.state = 'running'; this.onstatechange?.(); return Promise.resolve(); }
  suspend() { this.state = 'suspended'; this.onstatechange?.(); return Promise.resolve(); }
  createGain() { const node = new FakeNode(this); node.gain = new FakeParam(1); this.gains.push(node); return node; }
  createStereoPanner() { const node = new FakeNode(this); node.pan = new FakeParam(0); this.panners.push(node); return node; }
  createBiquadFilter() {
    const node = new FakeNode(this);
    node.frequency = new FakeParam(350); node.Q = new FakeParam(1); node.gain = new FakeParam(0);
    let type = 'lowpass';
    Object.defineProperty(node, 'type', { get: () => type, set: value => {
      if (!['lowpass', 'highpass', 'bandpass', 'lowshelf', 'highshelf', 'peaking'].includes(value)) throw new Error(`잘못된 필터 ${value}`);
      type = value;
    } });
    this.filters.push(node);
    return node;
  }
  // 실제 브라우저처럼 normalize는 buffer보다 먼저 정해야 하고, 응답 버퍼는 컨텍스트와 같은 샘플레이트·1/2/4채널이어야 한다.
  createConvolver() {
    const node = new FakeNode(this);
    let buffer = null;
    node.normalize = true;
    node.normalizedAtAssign = null;
    Object.defineProperty(node, 'buffer', { get: () => buffer, set: value => {
      if (value.sampleRate !== this.sampleRate) throw new Error(`응답 샘플레이트 ${value.sampleRate} ≠ ${this.sampleRate}`);
      if (![1, 2, 4].includes(value.numberOfChannels)) throw new Error(`응답 채널 ${value.numberOfChannels}`);
      node.normalizedAtAssign = node.normalize;
      buffer = value;
    } });
    this.convolvers.push(node);
    return node;
  }
  createDynamicsCompressor() {
    const node = new FakeNode(this);
    for (const key of ['threshold', 'knee', 'ratio', 'attack', 'release']) node[key] = new FakeParam(0);
    return node;
  }
  createOscillator() { return new FakeOscillator(this); }
  createBufferSource() { return new FakeBufferSource(this); }
  createBuffer(channels, length, rate) {
    if (length < 1) throw new Error('빈 버퍼');
    if (!(rate >= 3000 && rate <= 768000)) throw new Error(`지원하지 않는 샘플레이트 ${rate}`);
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate: rate, duration: length / rate, getChannelData: channel => data[channel] };
  }
  // 가짜 fetch가 담아 둔 주소로 길이를 정한다(징글은 실제 길이, 곡은 루프 길이, 장날 북은 120BPM 16박, 과수원 층은 120BPM 64박).
  decodeAudioData(data, ok) {
    const url = new TextDecoder().decode(new Uint8Array(data));
    const duration = FAKE_DURATIONS.find(([pattern]) => pattern.test(url))?.[1] ?? 34.29;
    const buffer = { duration, length: Math.round(duration * this.sampleRate), url, byteLength: data.byteLength, sampleRate: this.sampleRate };
    ok?.(buffer);
    return Promise.resolve(buffer);
  }
}

// createStereoPanner가 없는 옛 Safari 흉내
export class NoPannerContext extends FakeContext {}
NoPannerContext.prototype.createStereoPanner = undefined;

// ConvolverNode가 없거나(아주 옛 브라우저) 응답 버퍼를 거절하는 환경 흉내: 안개 믹스는 잔향 없이 동작해야 한다.
export class NoConvolverContext extends FakeContext {}
NoConvolverContext.prototype.createConvolver = undefined;

export const fetched = [];
export const fakeFetch = async url => {
  fetched.push(url);
  return { ok: true, arrayBuffer: async () => new TextEncoder().encode(url).buffer };
};

// 엔진의 실제 타이머(곡 정리·장날 북 안전장치 36초)가 테스트 프로세스를 붙잡지 않게 unref한다(발화는 그대로).
export const looseTimeout = (fn, ms) => {
  const timer = setTimeout(fn, ms);
  timer.unref?.();
  return timer;
};

// 잠금 해제된 엔진. advance(초)는 엔진 시계(쿨다운)와 컨텍스트 시간을 함께 흘린다.
export async function unlocked(options = {}) {
  let now = 0;
  const audio = createAudio({ AudioContext: FakeContext, fetch: fakeFetch, clock: () => now, setTimeout: looseTimeout, clearTimeout, ...options });
  await audio.unlock();
  const ctx = (options.AudioContext || FakeContext).last;
  return { audio, ctx, advance: seconds => { now += seconds * 1000; ctx.currentTime += seconds; } };
}
