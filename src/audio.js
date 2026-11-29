export function createAudioManager(){
  let musicElement = null, musicAnalyser = null, musicError = '', mediaConnected = false, track = 'rescue';
  let musicVolume = .85, effectVolume = .35;
  const prepareTrack = () => {
    if (musicElement || typeof globalThis.Audio !== 'function') return;
    musicElement = new Audio(`assets/audio/afterlight-${track}-theme.wav`);
    musicElement.loop = true; musicElement.preload = 'auto';
    musicElement.addEventListener('error', () => { musicError = '음악을 불러오지 못했어요. 다시 눌러 주세요.'; });
  };
  const playTrack = () => {
    prepareTrack();
    if (!musicElement || !musicEnabled || !musicRequested) return;
    const ctx = ensure();
    if(musicBus)musicBus.gain.value=musicVolume;
    if(sfxBus)sfxBus.gain.value=effectVolume;
    // file://로 직접 연 경우 미디어 소스 연결의 교차 출처 무음을 피하고 기본 재생기를 쓴다.
    if (ctx?.createMediaElementSource && globalThis.location?.protocol !== 'file:' && !mediaConnected) {
      ctx.createMediaElementSource(musicElement).connect(musicBus);
      musicAnalyser = ctx.createAnalyser(); musicAnalyser.fftSize = 512;
      musicBus.connect(musicAnalyser); mediaConnected = true;
    }
    if(!mediaConnected)musicElement.volume=.65*musicVolume;
    const attempt = musicElement.play();
    attempt?.then(() => { musicError = ''; }).catch(error => { if(error.name!=='AbortError') musicError = '음악 재생을 눌러 주세요.'; });
  };
  let context=null,master=null,musicBus=null,sfxBus=null,musicTimer=0,musicEnabled=true,sfxEnabled=true,musicRequested=false,step=0,intensity={act:0,formationTier:0,boss:false,enraged:false,cutter:false,conditionId:'crosswind',tacticId:null,pattern:false};const lastPlayed=new Map();
  const ensure=()=>{if(context)return context;const AudioContext=globalThis.AudioContext||globalThis.webkitAudioContext;if(!AudioContext)return null;context=new AudioContext();master=context.createGain();musicBus=context.createGain();sfxBus=context.createGain();master.gain.value=.65;musicBus.gain.value=.85;sfxBus.gain.value=.35;musicBus.connect(master);sfxBus.connect(master);master.connect(context.destination);return context;};
  const tone=(frequency,duration=.09,type='sine',volume=.16,delay=0,bus='sfx')=>{const ctx=ensure();if(!ctx||(bus==='sfx'?!sfxEnabled:!musicEnabled))return;const osc=ctx.createOscillator(),gain=ctx.createGain(),at=ctx.currentTime+delay;osc.type=type;osc.frequency.setValueAtTime(frequency,at);gain.gain.setValueAtTime(.0001,at);gain.gain.exponentialRampToValueAtTime(volume,at+.012);gain.gain.exponentialRampToValueAtTime(.0001,at+duration);osc.connect(gain);gain.connect(bus==='music'?musicBus:sfxBus);osc.start(at);osc.stop(at+duration+.02);};
  const allowed=(name,cooldown)=>{const now=Date.now(),before=lastPlayed.get(name)||0;if(now-before<cooldown)return false;lastPlayed.set(name,now);return true;};
  const play=name=>{const cooldown=['signal_collected','player_shot','orbit_pulse'].includes(name)?70:['player_hit','trail_cut','dash_hit'].includes(name)?180:name.startsWith('boss_')?350:0;if(!allowed(name,cooldown))return;
    if(name==='upgrade_ready'){[523,784,1047].forEach((n,i)=>tone(n,.16,'sine',.09,i*.1));}
    else if(name==='training_purchased'){[330,440,660,880].forEach((n,i)=>tone(n,.2,'triangle',.12,i*.09));}
    else if(name==='contract_completed'){[523,659,784,1047].forEach((n,i)=>tone(n,.25,'sine',.1,i*.12));}
    else if(name==='repair_part_collected'){tone(660,.08,'triangle',.1);tone(990,.13,'sine',.1,.06);}
    else if(name==='relay_wave'){[220,165,220].forEach((n,i)=>tone(n,.12,'triangle',.11,i*.16));}
    else if(name==='relay_completed'){[523,659,784,1047].forEach((n,i)=>tone(n,.3,'sine',.12,i*.12));}
    else if(name==='burst_modified'){[262,392,523,784,1047].forEach((n,i)=>tone(n,.24,'triangle',.14,i*.09));}
    else if(name==='lantern_burst'){tone(64,.5,'sawtooth',.22);[392,523,784,1047].forEach((n,i)=>tone(n,.32,'triangle',.15,i*.035));}
    else if(name==='supply_claimed'){[523,659,784,1047].forEach((n,i)=>tone(n,.17,'triangle',.12,i*.08));}
    else if(name==='supply_arrived'){tone(784,.14,'sine',.1);tone(1047,.2,'sine',.1,.18);}
    else if(name==='signal_collected'){tone(620,.05,'sine',.1);tone(820,.07,'triangle',.08,.035);}
    else if(name==='formation_reached'){const tier=Math.max(1,intensity.formationTier);[0,1,2].slice(0,tier).forEach((_,i)=>tone(440+i*110,.13,'triangle',.14,i*.045));}
    else if(name==='heroic_return'){[392,494,587,784].forEach((n,i)=>tone(n,.18,'triangle',.16,i*.055));}
    else if(name==='signals_banked'){tone(330,.13,'triangle',.18);tone(494,.16,'triangle',.14,.07);tone(660,.2,'sine',.11,.14);}
    else if(name==='route_chosen'){[294,440,587].forEach((n,i)=>tone(n,.16,'triangle',.14,i*.065));}
    else if(name==='run_started'){[196,294,392].forEach((n,i)=>tone(n,.18,'sine',.08,i*.08));}
    else if(name==='tactic_chosen'){[330,440,660].forEach((n,i)=>tone(n,.13,'triangle',.12,i*.055));}
    else if(name==='resident_role_triggered'){tone(740,.07,'sine',.1);tone(988,.13,'triangle',.1,.05);}
    else if(name==='light_collected'){tone(880,.045,'sine',.065);tone(1175,.07,'triangle',.055,.025);}
    else if(name==='enemy_defeated'){tone(150,.035,'square',.06);tone(520,.055,'triangle',.045,.02);}
    else if(name==='pattern_warned'){tone(160,.07,'square',.1);tone(120,.11,'sawtooth',.09,.12);tone(160,.07,'square',.08,.28);}
    else if(name==='pattern_released'){tone(96,.16,'sawtooth',.14);tone(192,.09,'square',.08,.04);}
    else if(name==='dasher_charge_started'){tone(240,.05,'square',.08);tone(760,.08,'sawtooth',.09,.04);}
    else if(name==='family_act_started'){tone(220,.12,'triangle',.11);tone(330,.2,'triangle',.14,.1);tone(494,.24,'sine',.12,.2);}
    else if(name==='family_joined'){[523,659,784].forEach((n,i)=>tone(n,.18,'sine',.13,i*.06));}
    else if(name==='family_priority_chosen'){tone(349,.12,'triangle',.12);tone(523,.18,'triangle',.14,.08);tone(698,.18,'sine',.11,.16);}
    else if(name==='boss_seal_lit'){tone(247,.12,'triangle',.12);tone(494,.22,'sine',.14,.08);}
    else if(name==='boss_shield_broken'){[220,330,440,660].forEach((n,i)=>tone(n,.22,'triangle',.16,i*.07));}
    else if(name==='upgrade_chosen'){tone(392,.12,'triangle',.18);tone(587,.18,'triangle',.15,.08);}
    else if(name==='cutter_arrived'||name==='cutter_targeted'){tone(1260,.035,'square',.08);tone(790,.07,'square',.08,.045);}
    else if(name==='rescue_dash'){tone(190,.08,'sawtooth',.1);tone(720,.14,'triangle',.14,.035);}
    else if(name==='trail_strike_started'){tone(170,.08,'sawtooth',.12);tone(760,.18,'triangle',.14,.03);tone(1120,.12,'sine',.08,.08);}
    else if(name==='trail_strike_hit'){tone(125,.045,'square',.11);tone(840,.07,'triangle',.1,.018);}
    else if(name==='trail_combo'){[523,659,784,1047].forEach((n,i)=>tone(n,.15,'triangle',.12,i*.035));}
    else if(name==='training_ambush_started'){tone(180,.07,'square',.09);tone(135,.12,'sawtooth',.1,.1);}
    else if(name==='dash_hit'||name==='boss_countered'){tone(130,.065,'square',.12);tone(920,.09,'triangle',.13,.025);}
    else if(name==='orbit_pulse')tone(960,.045,'sine',.045);
    else if(name==='player_hit'||name==='trail_cut'||name==='formation_broken')tone(name==='trail_cut'?92:115,.17,'sawtooth',.19);
    else if(name==='shield_blocked')tone(920,.16,'sine',.15);
    else if(name==='hazard_warned'){tone(310,.045,'square',.07);tone(260,.045,'square',.06,.09);}
    else if(name==='boss_charge_warned')tone(104,.28,'sawtooth',.16);
    else if(name==='boss_rake_warned'){tone(980,.045,'square',.09);tone(190,.22,'sawtooth',.13,.08);}
    else if(name==='boss_arrived'||name==='boss_enraged'){tone(82,.35,'sawtooth',.2);tone(62,.45,'square',.1,.12);}
    else if(name==='boss_finale'){tone(92,.18,'sawtooth',.18);tone(138,.18,'square',.14,.13);tone(69,.4,'sawtooth',.12,.26);}
    else if(name==='boss_defeated'||name==='zone_cleared'){[294,392,494,587].forEach((n,i)=>tone(n,.24,'triangle',.15,i*.1));}
    else if(name==='gear_chosen'||name==='patrol_materials')tone(520,.2,'square',.12);
  };
  // 같은 선율을 유지하되 밤의 상황과 호송 방식에 따라 리듬과 음색이 달라지게 한다.
  const musicTick=()=>{if(!musicEnabled||!musicRequested)return;const act=Math.max(1,intensity.act||1),conditionShift=intensity.conditionId==='spreading-fire'?1.06:intensity.conditionId==='ambush-night'?.89:1,root=[147,147,165,175,110][act]*conditionShift,scale=intensity.boss?[1,1.06,1.33,1.5,1.78]:[1,1.12,1.33,1.5,1.78],active=act>=3||step%2===0;if(active){tone(root*scale[step%scale.length],act===4?.24:.34,'triangle',act===4?.068:.052,0,'music');tone(root/2,.2,act===4?'sawtooth':'sine',.038,0,'music');}if(act>=2&&step%4===0)tone(root*.75,.11,'square',.018,0,'music');if(intensity.formationTier>=1&&step%2===1)tone(root*2,.12,'sine',.025,0,'music');if(intensity.formationTier>=2&&step%4===2)tone(root*2.66,.09,'triangle',.025,0,'music');if(intensity.formationTier>=3)tone(root*(step%2?3:2.25),.07,'sine',.02,0,'music');if(intensity.tacticId==='compact'&&step%4===1)tone(root*.5,.14,'sine',.024,0,'music');if(intensity.tacticId==='assault'&&step%2===0)tone(root*2.25,.055,'square',.021,0,'music');if(intensity.tacticId==='beacon'&&step%4===3)tone(root*3,.18,'sine',.022,0,'music');if(intensity.pattern)tone(step%2?880:660,.035,'square',.024,0,'music');if(intensity.cutter&&step%3===0)tone(1220,.025,'square',.018,0,'music');if(intensity.enraged&&step%2===0)tone(74,.1,'sawtooth',.026,0,'music');step++;};
  const startMusic=()=>{musicRequested=true;const ctx=ensure();if(!ctx||!musicEnabled)return;if(ctx.state==='suspended')ctx.resume?.();prepareTrack();if(musicElement){playTrack();return;}if(!musicTimer){musicTick();musicTimer=setInterval(musicTick,320);}};
  const pause=()=>{clearInterval(musicTimer);musicTimer=0;musicElement?.pause();context?.suspend?.();},resume=()=>{const ctx=ensure();ctx?.resume?.();if(musicRequested&&musicEnabled){if(musicElement)playTrack();else if(!musicTimer){musicTick();musicTimer=setInterval(musicTick,320);}}},stopMusic=()=>{clearInterval(musicTimer);musicTimer=0;musicRequested=false;musicElement?.pause();};
  const diagnostics=()=>{let rms=0;if(musicAnalyser){const samples=new Float32Array(musicAnalyser.fftSize);musicAnalyser.getFloatTimeDomainData(samples);rms=Math.sqrt(samples.reduce((sum,value)=>sum+value*value,0)/samples.length);}return{context:context?.state||'idle',time:musicElement?.currentTime||0,paused:musicElement?.paused??true,rms,error:musicError,enabled:musicEnabled,track,musicVolume,effectVolume};};
  const setIntensity=value=>{
    intensity={...intensity,...value};
    const desired=['title','outpost','workshop','upgrade','gear','complete'].includes(intensity.phase)?'rest':intensity.act===4?'battle':'rescue';
    if(desired===track)return;
    track=desired;
    // 노드는 재사용하고 곡만 교체한다. 꺼 둔 음악이 장면 전환으로 다시 켜지면 안 된다.
    if(musicElement){musicElement.src=`assets/audio/afterlight-${track}-theme.wav`;if(musicEnabled&&musicRequested)playTrack();}
  };
  const setVolume=(bus,value)=>{
    const volume=Math.max(0,Math.min(1,Number(value)||0));
    if(bus==='music'){musicVolume=volume;if(musicBus)musicBus.gain.value=volume;if(musicElement&&!mediaConnected)musicElement.volume=volume*.65;}
    if(bus==='sfx'){effectVolume=volume;if(sfxBus)sfxBus.gain.value=volume;}
  };
  return{play,startMusic,stopMusic,diagnostics,setIntensity,setVolume,pause,resume,toggle(){musicEnabled=!musicEnabled;sfxEnabled=musicEnabled;if(!musicEnabled)pause();else resume();return musicEnabled;},toggleMusic(){musicEnabled=!musicEnabled;if(!musicEnabled){clearInterval(musicTimer);musicTimer=0;musicElement?.pause();}else resume();return musicEnabled;},toggleSfx(){sfxEnabled=!sfxEnabled;return sfxEnabled;},isEnabled:()=>musicEnabled||sfxEnabled,isMusicEnabled:()=>musicEnabled,isSfxEnabled:()=>sfxEnabled};
}
