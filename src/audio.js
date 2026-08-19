// Web Audio is optional: the game remains fully playable in browsers that do not provide it.
const MOTIFS = {
  sunny: {
    tempo: 0.46,
    wave: 'triangle',
    notes: [[0, 392, .13], [.5, 523, .11], [1, 587, .12], [1.5, 659, .14], [2, 587, .1], [2.5, 523, .1], [3, 440, .16], [3.5, 523, .12]]
  },
  market: {
    tempo: 0.38,
    wave: 'sine',
    notes: [[0, 294, .12], [.75, 349, .1], [1.5, 392, .12], [2.25, 349, .1], [3, 330, .13], [3.5, 294, .11]]
  },
  night: {
    tempo: 0.62,
    wave: 'sine',
    notes: [[0, 523, .24], [1, 659, .18], [2, 784, .2], [3, 659, .18], [4, 587, .24], [5, 523, .3]]
  }
};

const SFX = {
  select: [[660, 0, .06, 'sine', .42]],
  rotate: [[480, 0, .07, 'triangle', .4], [620, .055, .07, 'triangle', .35]],
  invalid: [[145, 0, .12, 'sawtooth', .3], [120, .07, .1, 'square', .2]],
  connect: [[392, 0, .1, 'triangle', .45], [587, .065, .13, 'sine', .42]],
  rescue: [[523, 0, .11, 'sine', .42], [659, .075, .13, 'sine', .4], [784, .15, .17, 'triangle', .35]],
  hospital: [[659, 0, .1, 'sine', .36], [784, .08, .16, 'sine', .38]],
  fire_station: [[196, 0, .12, 'square', .24], [392, .09, .15, 'triangle', .4], [587, .19, .18, 'sine', .34]],
  house: [[523, 0, .1, 'triangle', .33], [659, .08, .14, 'sine', .32]],
  reroute: [[330, 0, .08, 'triangle', .34], [440, .065, .08, 'triangle', .34], [554, .13, .1, 'triangle', .32]],
  win: [[523, 0, .13, 'sine', .38], [659, .1, .13, 'sine', .38], [784, .2, .22, 'triangle', .42]],
  fail: [[294, 0, .15, 'sawtooth', .24], [220, .11, .24, 'sine', .3]]
};

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export class AudioManager {
  constructor({ musicEnabled = true, sfxEnabled = true, masterVolume = 0.12 } = {}) {
    this.musicEnabled = Boolean(musicEnabled);
    this.sfxEnabled = Boolean(sfxEnabled);
    this.masterVolume = Math.max(0, Math.min(.25, masterVolume));
    this.context = null;
    this.master = null;
    this.musicTimer = null;
    this.musicNodes = [];
    this.motif = 'sunny';
    this.urgency = 0;
    this.lastSfx = new Map();
    this.destroyed = false;
    this.onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') void this.suspend();
      else if (this.context && this.musicEnabled) void this.resume();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  setMusicEnabled(enabled) { this.musicEnabled = Boolean(enabled); if (!this.musicEnabled) this.stopMusic(); else this.scheduleMusic(); }
  setSfxEnabled(enabled) { this.sfxEnabled = Boolean(enabled); }
  setEnabled({ musicEnabled = this.musicEnabled, sfxEnabled = this.sfxEnabled } = {}) { this.setMusicEnabled(musicEnabled); this.setSfxEnabled(sfxEnabled); }

  // Call this from a click, tap, or key handler. It is deliberately not called during module load.
  async unlock() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context || this.destroyed) return false;
    try {
      if (!this.context) {
        this.context = new Context();
        this.master = this.context.createGain();
        this.master.gain.value = this.masterVolume;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') await this.context.resume();
      this.scheduleMusic();
      return this.context.state === 'running';
    } catch { return false; }
  }

  async resume() { return this.unlock(); }
  async suspend() {
    this.stopMusic();
    if (this.context?.state === 'running') { try { await this.context.suspend(); } catch {} }
  }

  startMission(motif = 'sunny') {
    const nextMotif = MOTIFS[motif] ? motif : 'sunny';
    if (nextMotif === this.motif && this.musicTimer) return;
    this.motif = nextMotif;
    this.stopMusic();
    this.scheduleMusic();
  }

  setUrgency(level = 0) {
    const nextUrgency = Math.max(0, Math.min(1, Number(level) || 0));
    if (Math.abs(nextUrgency - this.urgency) < .05) return;
    this.urgency = nextUrgency;
    if (this.context?.state === 'running' && this.musicEnabled) this.scheduleMusic(true);
  }

  playSfx(name, { force = false } = {}) {
    if (!this.sfxEnabled || !SFX[name] || !this.context || this.context.state !== 'running') return false;
    const last = this.lastSfx.get(name) || -Infinity;
    if (!force && now() - last < 70) return false;
    this.lastSfx.set(name, now());
    for (const [frequency, delay, duration, wave, volume] of SFX[name]) this.tone(frequency, delay, duration, wave, volume);
    return true;
  }

  tone(frequency, delay, duration, wave = 'sine', volume = .4, target = this.master) {
    if (!this.context || this.context.state !== 'running' || !target) return null;
    const start = this.context.currentTime + delay;
    try {
      const oscillator = this.context.createOscillator(), gain = this.context.createGain();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(.0001, volume), start + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(gain).connect(target);
      oscillator.start(start); oscillator.stop(start + duration + .03);
      return oscillator;
    } catch { return null; }
  }

  scheduleMusic(restart = false) {
    if (restart) this.stopMusic();
    if (!this.musicEnabled || !this.context || this.context.state !== 'running' || this.musicTimer) return;
    const motif = MOTIFS[this.motif];
    const cycleSeconds = Math.max(...motif.notes.map(([beat, , duration]) => beat * motif.tempo + duration)) + .12;
    const playLoop = () => {
      if (!this.musicEnabled || !this.context || this.context.state !== 'running' || this.destroyed) return;
      // Every note from the prior cycle has finished before this point; retaining it would grow references forever.
      this.musicNodes = [];
      const base = this.context.currentTime + .035;
      for (const [beat, frequency, duration] of motif.notes) this.musicNodes.push(this.tone(frequency, beat * motif.tempo, duration, motif.wave, .055));
      if (this.motif === 'market') this.scheduleRain(base, motif.tempo * 4);
      if (this.motif === 'night') this.scheduleBell(base, motif.tempo * 3);
      if (this.urgency > 0) this.scheduleUrgency(base, motif.tempo * 4);
      this.musicNodes = this.musicNodes.filter(Boolean);
      this.musicTimer = setTimeout(() => { this.musicTimer = null; playLoop(); }, Math.max(500, cycleSeconds * 1000));
    };
    playLoop();
  }

  scheduleRain(base, length) {
    const count = 5;
    for (let i = 0; i < count; i++) this.tone(900 + i * 87, (base - this.context.currentTime) + i * length / count, .025, 'sine', .012);
  }
  scheduleBell(base, length) {
    this.tone(1047, base - this.context.currentTime + length * .35, .3, 'sine', .026);
    this.tone(784, base - this.context.currentTime + length * .55, .24, 'sine', .02);
  }
  scheduleUrgency(base, length) {
    const volume = .018 + this.urgency * .03;
    this.tone(92, base - this.context.currentTime, .07, 'sine', volume);
    this.tone(92, base - this.context.currentTime + length * .5, .07, 'sine', volume);
  }

  stopMusic() {
    if (this.musicTimer) { clearTimeout(this.musicTimer); this.musicTimer = null; }
    for (const node of this.musicNodes) { try { node?.stop(); } catch {} }
    this.musicNodes = [];
  }
  stop() { this.stopMusic(); }
  async destroy() {
    this.destroyed = true; this.stopMusic();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.context && this.context.state !== 'closed') { try { await this.context.close(); } catch {} }
    this.context = null; this.master = null;
  }
}

export const createAudioManager = options => new AudioManager(options);
