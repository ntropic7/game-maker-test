/**
 * Lightweight, fully synthesized audio for Moment Menders.
 * Call `unlock()` from a player gesture before using the play methods. All
 * methods are safe no-ops when Web Audio is unavailable or sound is disabled.
 */
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const sceneVoices = {
  fountain: { root: 262, pad: 392 }, alley: { root: 220, pad: 330 }, birthday: { root: 294, pad: 440 }
};
const gestureNotes = {
  connect: [523, 659], swipe: [392, 587], hold: [330, 494], rhythm: [440, 554]
};

export class AudioManager {
  constructor({ musicEnabled = true, sfxEnabled = true, volume = 0.16 } = {}) {
    this.musicEnabled = Boolean(musicEnabled);
    this.sfxEnabled = Boolean(sfxEnabled);
    this.volume = clamp(Number(volume) || 0, 0, .3);
    this.context = null;
    this.master = null;
    this.scene = 'fountain';
    this.leadFlow = null;
    this.ambienceTimer = null;
    this.destroyed = false;
    this._onVisibility = () => {
      if (globalThis.document?.visibilityState === 'hidden') void this.suspend();
      else if (!this.destroyed && this.musicEnabled) void this.resume();
    };
    globalThis.document?.addEventListener?.('visibilitychange', this._onVisibility);
  }

  /** Create/resume the audio context; invoke only from a click, touch, or key gesture. */
  async unlock() {
    if (this.destroyed) return false;
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return false;
    try {
      if (!this.context) {
        this.context = new Context();
        this.master = this.context.createGain();
        this.master.gain.value = this.volume;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') await this.context.resume();
      this._scheduleAmbience();
      return this.context.state === 'running';
    } catch { return false; }
  }

  /** Change the scene bed; leadFlow supplies one distinct foreground layer. */
  setScene(scene = 'fountain', leadFlow = null) {
    this.scene = sceneVoices[scene] ? scene : 'fountain';
    this.leadFlow = leadFlow || null;
    this._stopAmbience();
    this._scheduleAmbience();
  }

  /** Play feedback for connect, swipe, hold, or rhythm. */
  playGesture(gesture) {
    if (!this._canSfx()) return false;
    const notes = gestureNotes[gesture] || gestureNotes.connect;
    this._tone(notes[0], 0, .07, 'triangle', .30);
    this._tone(notes[1], .055, .11, 'sine', .26);
    return true;
  }

  /** A short causally-linked response after a flow begins moving. */
  playPartial(flow = '') {
    if (!this._canSfx()) return false;
    const offset = flow === 'bell' || flow === 'clap' ? 90 : flow === 'water' ? 0 : 45;
    this._tone(510 + offset, 0, .08, 'sine', .28);
    this._tone(690 + offset, .08, .16, 'triangle', .24);
    return true;
  }

  /** The compact scene-release cue. The lead flow receives the final accent. */
  playFinale(leadFlow = this.leadFlow) {
    if (!this._canSfx()) return false;
    [523, 659, 784].forEach((note, index) => this._tone(note, index * .085, .22, 'sine', .30));
    const accent = leadFlow === 'water' || leadFlow === 'kite' || leadFlow === 'candle' ? 1047 : 880;
    this._tone(accent, .29, .34, 'triangle', .28);
    return true;
  }

  /** Update independent music and sound-effect preference flags. */
  setEnabled({ musicEnabled = this.musicEnabled, sfxEnabled = this.sfxEnabled } = {}) {
    this.musicEnabled = Boolean(musicEnabled);
    this.sfxEnabled = Boolean(sfxEnabled);
    if (!this.musicEnabled) this._stopAmbience();
    else this._scheduleAmbience();
  }

  async suspend() {
    this._stopAmbience();
    if (this.context?.state === 'running') { try { await this.context.suspend(); } catch {} }
  }
  async resume() { return this.unlock(); }
  async destroy() {
    this.destroyed = true;
    this._stopAmbience();
    globalThis.document?.removeEventListener?.('visibilitychange', this._onVisibility);
    if (this.context && this.context.state !== 'closed') { try { await this.context.close(); } catch {} }
    this.context = null; this.master = null;
  }

  _canAudio() { return this.context?.state === 'running' && this.master; }
  _canSfx() { return this.sfxEnabled && this._canAudio(); }
  _scheduleAmbience() {
    if (!this.musicEnabled || this.ambienceTimer || !this.context || this.context.state !== 'running' || this.destroyed) return;
    const voice = sceneVoices[this.scene];
    const loop = () => {
      if (!this.musicEnabled || !this.context || this.context.state !== 'running' || this.destroyed) return;
      this._tone(voice.root, 0, .65, 'sine', .055);
      this._tone(voice.pad, .35, .52, 'triangle', .035);
      // 첫 복구 선택만 전경 음으로 더해, 장면 전체를 두 벌 만들지 않고도 차이를 남긴다.
      if (this.leadFlow) this._tone(this.leadFlow === 'water' || this.leadFlow === 'kite' ? voice.pad * 2 : voice.root * 2, .72, .18, 'sine', .04);
      this.ambienceTimer = setTimeout(() => { this.ambienceTimer = null; loop(); }, 1150);
    };
    loop();
  }
  _stopAmbience() { if (this.ambienceTimer) clearTimeout(this.ambienceTimer); this.ambienceTimer = null; }
  _tone(frequency, delay, duration, type, gainValue) {
    if (!this._canAudio()) return null;
    try {
      const at = this.context.currentTime + delay, oscillator = this.context.createOscillator(), gain = this.context.createGain();
      oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime(Math.max(.0001, gainValue), at + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
      oscillator.connect(gain); gain.connect(this.master); oscillator.start(at); oscillator.stop(at + duration + .02);
      return oscillator;
    } catch { return null; }
  }
}

export const createAudioManager = options => new AudioManager(options);
