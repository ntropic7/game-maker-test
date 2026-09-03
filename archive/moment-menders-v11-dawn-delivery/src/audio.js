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
const districtEventAliases = {
  stop: 'parade_stop_visited', exit: 'parade_exited', wave: 'wave_telegraph', stabilized: 'fountain_stabilized',
  speed_mode: 'speed_mode_changed', lane: 'lane_changed', invitation: 'invitation_collected', finish: 'delivery_finished'
};
const districtAliases = { weave:'market', guard:'fountain', dash:'alley', 'lantern-market':'market', 'moon-fountain':'fountain', 'wind-alley':'alley' };
const districtEventVoices = {
  thread_drawn: { district:'market', notes:[[392,0,.055,'triangle',.13],[392,.12,.055,'triangle',.11]], priority:1, cooldown:.12 },
  cutter_telegraph: { district:'market', notes:[[280,0,.045,'square',.10],[280,.10,.045,'square',.10],[420,.20,.07,'triangle',.11]], priority:2, cooldown:.5 },
  parade_stop_visited: { district:'market', notes:[[523,0,.07,'sine',.15],[659,.09,.08,'triangle',.13]], priority:1, cooldown:.32 },
  thread_cut: { district:'market', notes:[[235,0,.12,'square',.13]], priority:3, cooldown:.05 },
  thread_repaired: { district:'market', notes:[[392,0,.07,'sine',.16],[587,.07,.09,'triangle',.15],[784,.15,.12,'sine',.13]], priority:2, cooldown:.12 },
  parade_exited: { district:'market', notes:[[523,0,.12,'triangle',.16],[659,.09,.14,'sine',.14],[784,.18,.22,'triangle',.15]], priority:2, cooldown:.2 },
  manual_delivery: { district:'market', notes:[[494,0,.06,'triangle',.13],[659,.06,.10,'sine',.12]], priority:1, cooldown:.18 },
  route_designed: { district:'market', notes:[[440,0,.07,'triangle',.13],[587,.07,.12,'sine',.12]], priority:1, cooldown:.18 },
  training_confirmed: { district:'market', notes:[[523,0,.06,'sine',.14],[659,.06,.08,'triangle',.13],[784,.13,.15,'sine',.12]], priority:2, cooldown:.16 },
  express_delivery: { district:'market', notes:[[587,0,.045,'triangle',.12],[880,.05,.09,'sine',.12]], priority:1, cooldown:.14 },
  mote_collected: { district:'market', notes:[[880,0,.045,'sine',.10],[1175,.04,.08,'triangle',.11]], priority:1, cooldown:.12 },
  route_automated: { district:'market', notes:[[392,0,.08,'sine',.15],[523,.07,.11,'triangle',.15],[784,.15,.20,'sine',.14]], priority:2, cooldown:.2 },
  rush_started: { district:'market', notes:[[330,0,.06,'square',.10],[494,.08,.06,'triangle',.12],[659,.16,.10,'triangle',.14]], priority:3, cooldown:.3 },
  rush_order: { district:'market', notes:[[784,0,.035,'sine',.06]], priority:1, cooldown:.28 },
  rush_milestone: { district:'market', notes:[[523,0,.07,'sine',.12],[659,.07,.10,'triangle',.13],[880,.15,.16,'sine',.12]], priority:2, cooldown:.25 },
  auto_delivery: { district:'market', notes:[[740,0,.04,'sine',.07]], priority:1, cooldown:.55 },
  route_broken: { district:'market', notes:[[245,0,.11,'square',.14],[180,.08,.16,'sine',.11]], priority:3, cooldown:.1 },
  route_repaired: { district:'market', notes:[[392,0,.07,'sine',.15],[587,.06,.11,'triangle',.14],[880,.14,.18,'sine',.13]], priority:2, cooldown:.12 },
  fracture_blocked: { district:'market', notes:[[660,0,.12,'sine',.14],[990,.06,.18,'triangle',.13]], priority:3, cooldown:.15 },
  upgrade_unlocked: { district:'market', notes:[[440,0,.08,'triangle',.13],[660,.08,.12,'sine',.14],[880,.16,.20,'triangle',.13]], priority:2, cooldown:.2 },
  market_awakened: { district:'market', notes:[[392,0,.14,'sine',.15],[523,.08,.18,'triangle',.15],[659,.17,.22,'sine',.14],[880,.27,.30,'triangle',.16]], priority:3, cooldown:.3 },
  relay_ready: { district:'market', notes:[[440,0,.08,'sine',.14],[587,.07,.10,'triangle',.14],[740,.14,.13,'sine',.14],[988,.23,.24,'triangle',.15]], priority:3, cooldown:.3 },
  final_delivery: { district:'market', notes:[[523,0,.08,'triangle',.14],[659,.07,.10,'triangle',.14],[784,.14,.13,'sine',.15]], priority:3, cooldown:.2 },
  chapter_completed: { district:'market', notes:[[392,0,.16,'sine',.15],[523,.08,.20,'triangle',.15],[659,.17,.24,'sine',.16],[784,.27,.28,'triangle',.16],[1047,.40,.44,'sine',.17]], priority:4, cooldown:.5 },
  wave_telegraph: { district:'fountain', notes:[[196,0,.15,'sine',.10]], priority:1, cooldown:.42 },
  water_caught: { district:'fountain', notes:[[740,0,.055,'sine',.14],[988,.055,.09,'sine',.12]], priority:1, cooldown:.18 },
  water_missed: { district:'fountain', notes:[[300,0,.11,'sine',.09]], priority:2, cooldown:.18 },
  fracture_rejected: { district:'fountain', notes:[[220,0,.11,'square',.13],[165,.10,.12,'sine',.10]], priority:3, cooldown:.12 },
  fracture_caught: { district:'fountain', notes:[[523,0,.07,'triangle',.15],[784,.065,.15,'sine',.14]], priority:2, cooldown:.12 },
  level_drained: { district:'fountain', notes:[[440,0,.09,'sine',.12],[330,.08,.14,'sine',.10]], priority:2, cooldown:.2 },
  fountain_stabilized: { district:'fountain', notes:[[392,0,.12,'sine',.15],[523,.09,.15,'sine',.14],[659,.18,.25,'triangle',.16]], priority:2, cooldown:.25 },
  speed_mode_changed: { district:'alley', notes:[[330,0,.05,'sawtooth',.10],[495,.045,.07,'triangle',.12]], priority:1, cooldown:.28 },
  lane_changed: { district:'alley', notes:[[440,0,.055,'triangle',.12]], priority:1, cooldown:.14 },
  invitation_collected: { district:'alley', notes:[[660,0,.06,'sine',.13],[880,.055,.10,'triangle',.13]], priority:1, cooldown:.2 },
  gust_telegraph: { district:'alley', notes:[[260,0,.06,'sawtooth',.09],[390,.08,.06,'triangle',.10]], priority:2, cooldown:.35 },
  invitation_dropped: { district:'alley', notes:[[620,0,.06,'triangle',.11],[310,.06,.14,'sine',.12]], priority:2, cooldown:.12 },
  gust_avoided: { district:'alley', notes:[[780,0,.045,'triangle',.10],[1040,.05,.08,'sine',.11]], priority:1, cooldown:.18 },
  gust_hit: { district:'alley', notes:[[170,0,.13,'sawtooth',.15]], priority:3, cooldown:.1 },
  tether_broken: { district:'alley', notes:[[250,0,.1,'square',.13],[190,.08,.14,'sine',.10]], priority:3, cooldown:.12 },
  tether_reconnected: { district:'alley', notes:[[392,0,.07,'sine',.14],[587,.06,.1,'triangle',.14]], priority:2, cooldown:.12 },
  delivery_finished: { district:'alley', notes:[[440,0,.08,'triangle',.14],[660,.07,.1,'sine',.15],[880,.15,.20,'triangle',.16]], priority:2, cooldown:.25 }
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
    this.districtLastPlayed = new Map();
    this.districtPriorityUntil = 0;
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
    } else if (kind === 'skill') {
      const voice={ring:[392,523,'sine'],dash:[587,880,'triangle'],knot:[330,660,'square']}[detail.skillId]||[440,660,'triangle'];
      this._tone(voice[0],0,.11,voice[2],.22);this._tone(voice[1],.075,.2,'sine',.18);
    } else if (kind === 'hit') {
      this._tone(155,0,.18,'sawtooth',.18);
    } else if (kind === 'shield') {
      this._tone(660,0,.22,'sine',.24); this._tone(990,.04,.18,'triangle',.16);
    } else if (kind === 'star_offer') {
      this._tone(740,0,.07,'sine',.12);
    } else if (kind === 'memory_offer') {
      this._tone(720,0,.06,'sine',.10);this._tone(810,.05,.08,'triangle',.08);
    } else if (kind === 'star') {
      const step=Math.min(3,Math.max(1,Number(detail.stars)||1));
      this._tone(680+step*85,0,.09,'sine',.24);this._tone(900+step*90,.065,.13,'triangle',.18);
    } else if (kind === 'memory') {
      const step=Math.min(3,Math.max(1,Number(detail.count)||1));
      [640,760,900].slice(0,step).forEach((note,index)=>this._tone(note+step*35,index*.055,.16,index===step-1?'triangle':'sine',.18));
    } else if (kind === 'near_miss') {
      this._tone(980,0,.045,'triangle',.11);this._tone(1240,.04,.08,'sine',.09);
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
    } else if (kind === 'result') {
      const layers={deferred:1,'market-lit':2,'courier-arrival':3,'birthday-parade':4}[detail.outcomeId]||1;
      [392,523,659,880].slice(0,layers).forEach((note,index)=>this._tone(note,index*.075,.28,index===layers-1?'triangle':'sine',.18));
    } else return false;
    return true;
  }

  /** v5의 세 임무는 같은 드래그를 쓰므로, 목표 사건의 음형으로 장소의 행동 차이를 알려 준다. */
  playMissionEvent(kind, detail = {}) {
    if (!this._canSfx()) return false;
    if (kind === 'route_segment') {
      const side=detail.branchId==='right'?35:-35;
      this._tone(520+side,0,.09,'triangle',.22);this._tone(690+side,.075,.18,'sine',.18);
    } else if (kind === 'route_complete') {
      [440,587,784].forEach((note,index)=>this._tone(note,index*.07,.24,'triangle',.2));
    } else if (kind === 'water_pickup') {
      this._tone(760,0,.06,'sine',.16);this._tone(980,.05,.11,'sine',.12);
    } else if (kind === 'water_delivered') {
      const fill=Math.max(1,Math.min(3,Number(detail.fill)||1));
      [392,523,659].slice(0,fill).forEach((note,index)=>this._tone(note,index*.055,.2,'sine',.18));
    } else if (kind === 'water_dropped') {
      this._tone(260,0,.12,'sine',.13);this._tone(190,.08,.16,'triangle',.09);
    } else if (kind === 'courier_checkpoint') {
      this._tone(560,0,.06,'triangle',.16);this._tone(840,.045,.12,'triangle',.14);
    } else if (kind === 'tail_boost') {
      this._tone(440,0,.05,'sawtooth',.10);this._tone(880,.05,.16,'triangle',.18);
    } else if (kind === 'cargo_picked') {
      this._tone(470,0,.08,'square',.12);this._tone(705,.07,.13,'sine',.15);
    } else if (kind === 'cargo_dropped') {
      this._tone(210,0,.16,'square',.14);
    } else if (kind === 'contract') {
      const roots={echo:620,unbroken:520,timing:720};
      const root=roots[detail.contractId]||620;this._tone(root,0,.07,'sine',.13);this._tone(root*1.5,.06,.14,'triangle',.12);
    } else return false;
    return true;
  }

  /** v6 현장 요청은 등장·안전 선택·위험 선택·자동 안전 전환을 리듬까지 다르게 들려준다. */
  playIncidentEvent(kind, detail = {}) {
    if (!this._canSfx()) return false;
    if (kind === 'offered') {
      this._tone(440,0,.08,'triangle',.14);this._tone(660,.09,.08,'triangle',.14);this._tone(520,.22,.14,'sine',.10);
    } else if (kind === 'chosen') {
      if (detail.risk === 'risky') { this._tone(520,0,.07,'sawtooth',.14);this._tone(780,.06,.13,'triangle',.18); }
      else { this._tone(420,0,.10,'sine',.16);this._tone(560,.09,.20,'sine',.14); }
    } else if (kind === 'fallback') {
      this._tone(360,0,.10,'sine',.10);this._tone(480,.09,.16,'triangle',.10);
    } else if (kind === 'resolved') {
      const root={route:520,water:620,escort:460}[detail.missionKind]||520;
      this._tone(root,0,.08,'triangle',.16);this._tone(root*1.25,.07,.16,'sine',.15);
    } else return false;
    return true;
  }

  /** v7 현장 기회는 행동 종류와 성공 효과를 리듬으로 구별해, 화면을 보지 않아도 진행을 느끼게 한다. */
  playOpportunityEvent(kind, detail = {}) {
    if (!this._canSfx()) return false;
    const type=detail.type||'follow';
    if(kind==='offered'){
      this._tone(720,0,.05,'triangle',.10);this._tone(540,.08,.05,'triangle',.10);this._tone(720,.16,.08,'triangle',.10);
    }else if(kind==='chosen'){
      const root={follow:460,chain:660,detour:380}[type]||460;
      this._tone(root,0,.08,type==='detour'?'square':'triangle',.16);this._tone(root*1.5,.07,.14,'sine',.14);
    }else if(kind==='step'){
      const step=Math.max(1,Math.min(3,Number(detail.step)||1)),root={follow:520,chain:680,detour:440}[type]||520;
      this._tone(root+step*55,0,.07,step===3?'triangle':'sine',.14);
    }else if(kind==='completed'){
      const root={follow:523,chain:659,detour:440}[type]||523;
      [root,root*1.25,root*1.5].forEach((note,index)=>this._tone(note,index*.055,.20,index===2?'triangle':'sine',.18));
    }else if(kind==='ended'){
      this._tone(300,0,.10,'sine',.08);this._tone(240,.08,.14,'triangle',.07);
    }else return false;
    return true;
  }

  /** v8 구역 사건을 하나의 안정 API로 합성한다. detail.district는 호출 측 검증용이며, 음색 선택은 사건명으로 고정된다. */
  playDistrictEvent(kind, detail = {}) {
    if (!this._canSfx()) return false;
    const event = districtEventAliases[kind] || kind;
    const voice = districtEventVoices[event];
    const district = districtAliases[detail.district] || detail.district;
    if (!voice || (district && district !== voice.district)) return false;
    const now = Number(this.context.currentTime) || 0;
    const last = this.districtLastPlayed.get(event) ?? -Infinity;
    // 이동·획득 같은 연속 입력은 한 번의 짧은 확인음만 남기고, 충돌·절단은 즉시 우선한다.
    if (voice.priority === 1 && (now < this.districtPriorityUntil || now - last < voice.cooldown)) return false;
    this.districtLastPlayed.set(event, now);
    if (voice.priority >= 3) this.districtPriorityUntil = now + .06;
    voice.notes.forEach(([frequency, delay, duration, type, gain]) => this._tone(frequency, delay, duration, type, gain));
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
