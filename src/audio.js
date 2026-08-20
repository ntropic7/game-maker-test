/**
 * Lightweight, fully synthesized audio for Moment Menders.
 * Call `unlock()` from a player gesture before using the play methods. All
 * methods are safe no-ops when Web Audio is unavailable or sound is disabled.
 */
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const sceneVoices = {
  'moon-fountain': { root: 262, pad: 392 }, 'wind-alley': { root: 220, pad: 330 }, 'lantern-market': { root: 294, pad: 440 },
  fountain: { root: 262, pad: 392 }, alley: { root: 220, pad: 330 }, birthday: { root: 294, pad: 440 }
};
const gestureNotes = {
  connect: [523, 659], swipe: [392, 587], hold: [330, 494], rhythm: [440, 554]
};
const rescueRoots = { pio: 620, nuri: 520, moa: 700, resident: 570 };
const anchorVoices = {
  pinwheel:[392,587,'triangle'],signal:[523,784,'square'],'fruit-cart':[330,494,'sine'],
  'water-gate':[262,523,'sine'],bell:[659,880,'triangle'],'stone-bridge':[349,466,'square'],
  kite:[440,660,'triangle'],oven:[294,440,'sine'],lantern:[587,880,'sine']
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
    this.intensity = 1;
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
    const accent = ({pio:1047,nuri:932,moa:1175,resident:880})[leadFlow] || 880;
    this._tone(accent, .29, .34, 'triangle', .28);
    return true;
  }

  /** v3의 한 획, 장면 변화, 피날레를 서로 다른 음형으로 직접 연결한다. */
  playSceneEvent(kind, detail = {}) {
    if (!this._canSfx()) return false;
    if (kind === 'thread_start') {
      this._tone(420,0,.05,'sine',.10);this._tone(620,.045,.08,'triangle',.08);
    } else if (kind === 'thread_cancel') {
      this._tone(190,0,.08,'sine',.08);
    } else if (kind === 'anchor_committed') {
      const [root,answer,type]=anchorVoices[detail.anchorId]||[440,660,'triangle'];
      this._tone(root,0,.10,type,.22);this._tone(answer,.075,.18,'sine',.18);
    } else if (kind === 'scene_shift') {
      [392,523,659].forEach((note,index)=>this._tone(note,index*.055,.18,index===1?'triangle':'sine',.14));
    } else if (kind === 'finale') {
      const voice=anchorVoices[detail.leadId]||[523,784,'triangle'];
      [voice[0],voice[1],voice[1]*1.25].forEach((note,index)=>this._tone(note,index*.09,.30,index===1?'triangle':'sine',.22));
    } else if (kind === 'page') {
      this._tone(520,0,.08,'triangle',.12);this._tone(720,.06,.12,'sine',.10);
    } else return false;
    return true;
  }

  /** 한 런의 인과 사건을 짧고 서로 다른 음형으로 전달한다. */
  playRunEvent(kind, detail = {}) {
    if (!this._canSfx()) return false;
    if (kind === 'rescue') {
      const root = rescueRoots[detail.residentKind] || rescueRoots.resident;
      const rise = Math.min(5, Math.max(1, Number(detail.combo) || 1)) * 24;
      this._tone(root + rise, 0, .09, 'sine', .25);
      this._tone(root * 1.28 + rise, .07, .15, 'triangle', .20);
    } else if (kind === 'wave') {
      [392,494,587].forEach((note,index)=>this._tone(note*this.intensity,index*.055,.16,'triangle',.18));
    } else if (kind === 'upgrade') {
      this._tone(detail.upgradeId === 'shield' ? 440 : 590,0,.12,'sine',.24);
      this._tone(detail.upgradeId === 'shield' ? 660 : 780,.09,.18,'triangle',.20);
    } else if (kind === 'hit') {
      this._tone(155,0,.18,'sawtooth',.18);
    } else if (kind === 'shield') {
      this._tone(660,0,.22,'sine',.24); this._tone(990,.04,.18,'triangle',.16);
    } else if (kind === 'star_offer') {
      this._tone(740,0,.07,'sine',.12);
    } else if (kind === 'star') {
      const step=Math.min(3,Math.max(1,Number(detail.stars)||1));
      this._tone(680+step*85,0,.09,'sine',.24);this._tone(900+step*90,.065,.13,'triangle',.18);
    } else if (kind === 'overdrive') {
      [660,880,1175].forEach((note,index)=>this._tone(note,index*.055,.22,'triangle',.20));
    } else if (kind === 'warning') {
      // 작은 휴대폰 스피커에서도 세 위험을 피치뿐 아니라 리듬과 음색으로 구별한다.
      if(detail.motion==='orbit'){
        this._tone(300,0,.055,'square',.12);this._tone(360,.085,.055,'square',.10);
      }else if(detail.motion==='pulse'){
        this._tone(190,0,.16,'sine',.15);
      }else{
        this._tone(260,0,.07,'sawtooth',.10);this._tone(520,.075,.11,'triangle',.12);
      }
    } else if (kind === 'timeout') {
      this._tone(330,0,.18,'sine',.18); this._tone(247,.12,.28,'sine',.14);
    } else return false;
    return true;
  }

  setIntensity(wave = 1) {
    this.intensity = clamp(Math.round(Number(wave) || 1),1,3);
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
      // 파동이 올라갈수록 한 음층만 더해 긴장도를 높이고 모바일 스피커의 혼탁함은 피한다.
      if (this.intensity >= 2) this._tone(voice.root*1.5,.68,.16,'sine',.035);
      if (this.intensity >= 3) this._tone(voice.pad*1.5,.88,.13,'triangle',.028);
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
