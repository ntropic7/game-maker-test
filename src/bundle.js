// 자동 생성 파일입니다. src/scenes.js, src/game.js, src/audio.js, src/app.js 수정 뒤 npm run build를 실행하세요.
'use strict';
const {SCENES,ALL_OUTCOMES}=(()=>{
const anchor=(id,name,x,y,shape,character,description)=>({id,name,x,y,shape,character,description});
const outcome=(id,name,pair,description,leadVariants)=>({id,name,pair,description,leadVariants});
const deepFreeze=value=>{
  if(value&&typeof value==='object'&&!Object.isFrozen(value)){
    Object.freeze(value);
    for(const child of Object.values(value))deepFreeze(child);
  }
  return value;
};

const SCENES=deepFreeze([
  {
    id:'lantern-market',name:'등불 시장',subtitle:'안개에 멈춘 축제 행렬',background:'lantern-market-v3.png',knot:{x:.5,y:.86},
    anchors:[
      anchor('pinwheel','바람개비',.22,.62,'spiral','pio','안개를 밀어 하늘길을 드러내요.'),
      anchor('signal','신호등',.78,.62,'lantern','moa','멈춘 행렬의 순서를 다시 밝혀요.'),
      anchor('fruit-cart','과일 수레',.5,.28,'cart','nuri','흩어진 과일로 광장 다리를 만들어요.')
    ],
    firstEffects:{
      'pinwheel':{flags:{fogShifted:true,paradeMoved:true},restoreZone:'sky',reaction:'안개가 오른쪽으로 밀리고 행렬이 지붕 위로 올라가요.',positions:{signal:{x:.7,y:.45},'fruit-cart':{x:.42,y:.2}}},
      signal:{flags:{signalsLit:true,paradeGathered:true},restoreZone:'street',reaction:'신호 불빛을 따라 행렬이 광장 중앙에 모여요.',positions:{pinwheel:{x:.3,y:.43},'fruit-cart':{x:.59,y:.21}}},
      'fruit-cart':{flags:{fruitBridgeBuilt:true,vendorsArrived:true},restoreZone:'bridge',reaction:'과일 상자가 다리가 되고 상인들이 건너와요.',positions:{pinwheel:{x:.3,y:.54},signal:{x:.69,y:.39}}}
    },
    outcomes:[
      outcome('lantern-sky-parade','하늘 행렬',['fruit-cart','pinwheel'],'과일 다리를 건넌 행렬이 바람을 타고 하늘로 올라가요.',{
        'pinwheel':{id:'lantern-sky-parade-pio',leadCharacter:'pio',line:'피오가 바람의 선두에서 행렬을 이끌어요.'},
        'fruit-cart':{id:'lantern-sky-parade-nuri',leadCharacter:'nuri',line:'누리가 과일 깃발을 펼쳐 행렬을 이끌어요.'}
      }),
      outcome('lantern-fruit-festival','과일 축제',['fruit-cart','signal'],'신호에 맞춰 수레가 열리고 광장에 과일 축제가 시작돼요.',{
        signal:{id:'lantern-fruit-festival-moa',leadCharacter:'moa',line:'모아의 신호에 맞춰 가판이 차례로 열려요.'},
        'fruit-cart':{id:'lantern-fruit-festival-nuri',leadCharacter:'nuri',line:'누리가 첫 과일 바구니를 주민에게 건네요.'}
      }),
      outcome('lantern-light-market','빛의 장터',['pinwheel','signal'],'바람개비가 신호의 빛을 골목마다 실어 나르며 장터를 밝혀요.',{
        'pinwheel':{id:'lantern-light-market-pio',leadCharacter:'pio',line:'피오가 빛바람을 만들어 어두운 골목까지 밝혀요.'},
        signal:{id:'lantern-light-market-moa',leadCharacter:'moa',line:'모아가 빛의 박자를 맞춰 장터를 깨워요.'}
      })
    ]
  },
  {
    id:'moon-fountain',name:'달빛 분수길',subtitle:'물이 멈춘 시계 광장',background:'frozen-fountain-square.png',knot:{x:.5,y:.86},
    anchors:[
      anchor('water-gate','물문',.2,.61,'gate','nuri','잠긴 수로를 열어 달빛 물길을 만들어요.'),
      anchor('bell','종',.8,.61,'bell','pio','잠든 주민을 맑은 울림으로 불러요.'),
      anchor('stone-bridge','돌다리',.5,.27,'bridge','moa','흩어진 돌을 모아 건널목을 만들어요.')
    ],
    firstEffects:{
      'water-gate':{flags:{canalOpened:true,ducksMoved:true},restoreZone:'canal',reaction:'수로가 열리고 오리들이 달빛 물길로 들어와요.',positions:{bell:{x:.7,y:.43},'stone-bridge':{x:.4,y:.19}}},
      bell:{flags:{bellRang:true,residentsGathered:true},restoreZone:'plaza',reaction:'종소리를 듣고 주민들이 분수 둘레에 모여요.',positions:{'water-gate':{x:.3,y:.42},'stone-bridge':{x:.6,y:.2}}},
      'stone-bridge':{flags:{crossingBuilt:true,dancersCrossed:true},restoreZone:'crossing',reaction:'돌다리가 이어지고 무용수들이 반대편으로 건너가요.',positions:{'water-gate':{x:.29,y:.52},bell:{x:.7,y:.38}}}
    },
    outcomes:[
      outcome('fountain-duck-parade','오리 행진',['stone-bridge','water-gate'],'열린 물길과 돌다리를 따라 오리 행진이 광장을 한 바퀴 돌아요.',{
        'water-gate':{id:'fountain-duck-parade-nuri',leadCharacter:'nuri',line:'누리가 물살을 조절해 오리 행진의 길을 만들어요.'},
        'stone-bridge':{id:'fountain-duck-parade-moa',leadCharacter:'moa',line:'모아가 돌다리 위에서 오리들을 맞이해요.'}
      }),
      outcome('fountain-mirror-dance','거울 무도회',['bell','stone-bridge'],'종이 울리자 물거울 위 돌다리가 달빛 무대로 변해요.',{
        bell:{id:'fountain-mirror-dance-pio',leadCharacter:'pio',line:'피오의 종소리가 무도회의 첫 박자가 돼요.'},
        'stone-bridge':{id:'fountain-mirror-dance-moa',leadCharacter:'moa',line:'모아가 달빛 무대의 첫 춤을 시작해요.'}
      }),
      outcome('fountain-clock-ensemble','시계 합주',['bell','water-gate'],'물방울과 종소리가 시계의 박자에 맞춰 합주를 시작해요.',{
        'water-gate':{id:'fountain-clock-ensemble-nuri',leadCharacter:'nuri',line:'누리가 물방울의 높낮이를 지휘해요.'},
        bell:{id:'fountain-clock-ensemble-pio',leadCharacter:'pio',line:'피오가 종으로 시계의 박자를 깨워요.'}
      })
    ]
  },
  {
    id:'wind-alley',name:'바람 골목',subtitle:'바람이 멈춘 빵집 거리',background:'windless-bakery-alley.png',knot:{x:.5,y:.86},
    anchors:[
      anchor('kite','연',.2,.6,'kite','moa','보이지 않던 바람길을 별빛 꼬리로 그려요.'),
      anchor('oven','화덕',.8,.61,'oven','nuri','식은 화덕과 닫힌 빵집을 따뜻하게 깨워요.'),
      anchor('lantern','등불',.5,.27,'lantern','pio','어두운 골목의 방향을 하나씩 밝혀요.')
    ],
    firstEffects:{
      kite:{flags:{windPathVisible:true,birdsReturned:true},restoreZone:'wind',reaction:'연 꼬리가 바람길을 그리고 새들이 골목으로 돌아와요.',positions:{oven:{x:.69,y:.44},lantern:{x:.41,y:.19}}},
      oven:{flags:{bakeryOpened:true,breadReady:true},restoreZone:'bakery',reaction:'화덕이 달아오르고 빵집 문이 활짝 열려요.',positions:{kite:{x:.3,y:.43},lantern:{x:.61,y:.2}}},
      lantern:{flags:{darknessCleared:true,nightStallsOpened:true},restoreZone:'night',reaction:'등불이 이어지며 어둠 속 야시장 가판이 나타나요.',positions:{kite:{x:.29,y:.51},oven:{x:.7,y:.39}}}
    },
    outcomes:[
      outcome('alley-star-kite-delivery','별연 배달',['kite','oven'],'따뜻한 빵 바구니가 별연을 타고 지붕 너머로 배달돼요.',{
        kite:{id:'alley-star-kite-delivery-moa',leadCharacter:'moa',line:'모아가 별연을 조종해 첫 빵을 띄워요.'},
        oven:{id:'alley-star-kite-delivery-nuri',leadCharacter:'nuri',line:'누리가 갓 구운 빵을 연 바구니에 실어요.'}
      }),
      outcome('alley-warm-night-market','따뜻한 야시장',['lantern','oven'],'화덕의 온기와 등불이 만나 골목 전체가 포근한 야시장이 돼요.',{
        oven:{id:'alley-warm-night-market-nuri',leadCharacter:'nuri',line:'누리가 따뜻한 빵 냄새로 주민을 불러요.'},
        lantern:{id:'alley-warm-night-market-pio',leadCharacter:'pio',line:'피오가 등불을 차례로 밝혀 가판을 열어요.'}
      }),
      outcome('alley-lantern-flight','등불 비행',['kite','lantern'],'바람길을 찾은 등불들이 별처럼 골목 위를 날아요.',{
        kite:{id:'alley-lantern-flight-moa',leadCharacter:'moa',line:'모아의 연이 등불 무리의 길잡이가 돼요.'},
        lantern:{id:'alley-lantern-flight-pio',leadCharacter:'pio',line:'피오가 첫 등불을 날려 밤하늘을 열어요.'}
      })
    ]
  }
]);

const ALL_OUTCOMES=deepFreeze(SCENES.flatMap(scene=>scene.outcomes.map(item=>({...item,sceneId:scene.id}))));

return {SCENES,ALL_OUTCOMES};
})();
const {SAVE_SCHEMA_VERSION,createProfile,saveProfile,loadProfile,createGame,createGameForProfile,getScene,getVisibleAnchors,getOutcome,startScene,commitAnchor,advanceGame,restartScene,goToNextScene,recordResultProfile}=(()=>{

const SAVE_SCHEMA_VERSION=5;

const clone=value=>JSON.parse(JSON.stringify(value));
const sceneIndexFor=value=>{
  if(typeof value==='string'){
    const index=SCENES.findIndex(scene=>scene.id===value);
    return index<0?0:index;
  }
  const number=Number.isInteger(value)?Math.abs(value):0;
  return number%SCENES.length;
};
const pairKey=ids=>[...ids].sort().join('|');
const allOutcomeIds=new Set(ALL_OUTCOMES.map(item=>item.id));
const variantsByOutcome=new Map(ALL_OUTCOMES.map(item=>[item.id,new Set(Object.values(item.leadVariants).map(variant=>variant.id))]));

function createProfile(){return{schemaVersion:SAVE_SCHEMA_VERSION,nextSceneIndex:0,outcomeAlbum:{}};}

function normalizeAlbum(value){
  const album={};
  for(const [outcomeId,entry] of Object.entries(value||{})){
    if(!allOutcomeIds.has(outcomeId))continue;
    const allowed=variantsByOutcome.get(outcomeId);
    const seenVariants=[...new Set(Array.isArray(entry?.seenVariants)?entry.seenVariants:[])].filter(id=>allowed.has(id)).sort();
    album[outcomeId]={seen:true,seenVariants};
  }
  return album;
}

function normalizeProfile(value){
  if(value?.schemaVersion===4||value?.schemaVersion===3){
    return{schemaVersion:SAVE_SCHEMA_VERSION,nextSceneIndex:sceneIndexFor(value.nextSeed),outcomeAlbum:{}};
  }
  if(value?.schemaVersion!==SAVE_SCHEMA_VERSION)return createProfile();
  return{schemaVersion:SAVE_SCHEMA_VERSION,nextSceneIndex:sceneIndexFor(value.nextSceneIndex),outcomeAlbum:normalizeAlbum(value.outcomeAlbum)};
}

function saveProfile(profile){return JSON.stringify(normalizeProfile(profile));}

function loadProfile(text){
  let value;
  try{value=JSON.parse(text);}catch{throw new Error('저장 기록을 읽을 수 없습니다.');}
  if(!value||![3,4,SAVE_SCHEMA_VERSION].includes(value.schemaVersion))throw new Error('지원하지 않는 저장 기록입니다.');
  return clone(normalizeProfile(value));
}

function createGame(sceneOrSeed=0){
  const sceneIndex=sceneIndexFor(sceneOrSeed),scene=SCENES[sceneIndex];
  return{
    schemaVersion:SAVE_SCHEMA_VERSION,seed:Number.isInteger(sceneOrSeed)?Math.abs(sceneOrSeed):sceneIndex,
    sceneIndex,sceneId:scene.id,phase:'title',selectedAnchorIds:[],leadAnchorId:null,
    sceneFlags:{},restoreZone:null,anchorPositions:Object.fromEntries(scene.anchors.map(anchor=>[anchor.id,{x:anchor.x,y:anchor.y}])),
    candidateOutcomeIds:scene.outcomes.map(outcome=>outcome.id),reactionStep:0,nextPhase:null,
    outcomeId:null,outcomeVariantId:null,events:[{type:'game_created',sceneId:scene.id}]
  };
}

function createGameForProfile(profile){return createGame(normalizeProfile(profile).nextSceneIndex);}

function getScene(stateOrId){
  const id=typeof stateOrId==='object'?stateOrId?.sceneId:stateOrId;
  return SCENES.find(scene=>scene.id===id)||SCENES[sceneIndexFor(typeof stateOrId==='number'?stateOrId:0)];
}

function getVisibleAnchors(state){
  const scene=getScene(state);
  return scene.anchors
    .filter(anchor=>!state.selectedAnchorIds.includes(anchor.id))
    .map(anchor=>({...anchor,...state.anchorPositions[anchor.id],moved:anchor.x!==state.anchorPositions[anchor.id].x||anchor.y!==state.anchorPositions[anchor.id].y}));
}

function getOutcome(state){
  if(!state||state.selectedAnchorIds.length!==2)return null;
  const scene=getScene(state),outcome=scene.outcomes.find(item=>pairKey(item.pair)===pairKey(state.selectedAnchorIds));
  if(!outcome)return null;
  const variant=outcome.leadVariants[state.leadAnchorId];
  return variant?{...outcome,leadAnchorId:state.leadAnchorId,variant}:null;
}

function startScene(state){
  if(state.phase!=='title')return state;
  return{...state,phase:'choosing',events:[...state.events,{type:'scene_started',sceneId:state.sceneId}]};
}

function commitAnchor(state,anchorId){
  if(state.phase!=='choosing'||state.selectedAnchorIds.length>=2)return state;
  const scene=getScene(state),anchor=scene.anchors.find(item=>item.id===anchorId);
  if(!anchor||state.selectedAnchorIds.includes(anchorId))return state;
  const choiceIndex=state.selectedAnchorIds.length+1,selectedAnchorIds=[...state.selectedAnchorIds,anchorId];
  if(choiceIndex===1){
    const effect=scene.firstEffects[anchorId],anchorPositions={...state.anchorPositions};
    for(const [id,position] of Object.entries(effect.positions))anchorPositions[id]={...position};
    const candidateOutcomeIds=scene.outcomes.filter(outcome=>outcome.pair.includes(anchorId)).map(outcome=>outcome.id);
    return{
      ...state,phase:'reacting',selectedAnchorIds,leadAnchorId:anchorId,
      sceneFlags:{...state.sceneFlags,...effect.flags},restoreZone:effect.restoreZone,anchorPositions,candidateOutcomeIds,
      reactionStep:1,nextPhase:'choosing',
      events:[...state.events,{type:'anchor_committed',anchorId,choiceIndex},{type:'scene_reacted',anchorId,choiceIndex,reaction:effect.reaction,restoreZone:effect.restoreZone}]
    };
  }
  // 결과 칸은 선택한 두 원인의 조합으로 정하고, 연출 주도권만 첫 선택으로 분기한다.
  const secondEffect=scene.firstEffects[anchorId];
  const provisional={...state,selectedAnchorIds,sceneFlags:{...state.sceneFlags,...secondEffect.flags},secondaryRestoreZone:secondEffect.restoreZone},resolved=getOutcome(provisional);
  return{
    ...provisional,phase:'reacting',reactionStep:2,nextPhase:'finale',outcomeId:resolved.id,outcomeVariantId:resolved.variant.id,
    candidateOutcomeIds:[resolved.id],
    events:[...state.events,{type:'anchor_committed',anchorId,choiceIndex},{type:'scene_reacted',anchorId,choiceIndex,reaction:secondEffect.reaction,restoreZone:secondEffect.restoreZone},{type:'outcome_committed',outcomeId:resolved.id,variantId:resolved.variant.id,leadAnchorId:state.leadAnchorId}]
  };
}

function advanceGame(state){
  if(state.phase==='reacting'){
    const phase=state.nextPhase;
    const event=phase==='choosing'?{type:'next_choice_opened',remainingAnchorIds:getVisibleAnchors(state).map(anchor=>anchor.id)}:{type:'finale_started',outcomeId:state.outcomeId,variantId:state.outcomeVariantId};
    return{...state,phase,nextPhase:null,events:[...state.events,event]};
  }
  if(state.phase==='finale')return{...state,phase:'result',events:[...state.events,{type:'result_opened',outcomeId:state.outcomeId,variantId:state.outcomeVariantId}]};
  return state;
}

function restartScene(state){
  const restarted=startScene(createGame(state.sceneId));
  return{...restarted,seed:state.seed,events:[...restarted.events,{type:'scene_restarted',sceneId:state.sceneId}]};
}

function goToNextScene(state){
  if(state.phase!=='result')return state;
  const next=createGame((state.sceneIndex+1)%SCENES.length);
  return{...next,events:[...next.events,{type:'next_scene_ready',fromSceneId:state.sceneId,sceneId:next.sceneId}]};
}

function recordResultProfile(profile,state){
  const base=normalizeProfile(profile);
  if(state.phase!=='result')return base;
  const outcome=getOutcome(state);
  if(!outcome)return base;
  const previous=base.outcomeAlbum[outcome.id]||{seen:true,seenVariants:[]};
  const seenVariants=[...new Set([...previous.seenVariants,outcome.variant.id])].sort();
  return{...base,nextSceneIndex:(state.sceneIndex+1)%SCENES.length,outcomeAlbum:{...base.outcomeAlbum,[outcome.id]:{seen:true,seenVariants}}};
}

return {SAVE_SCHEMA_VERSION,createProfile,saveProfile,loadProfile,createGame,createGameForProfile,getScene,getVisibleAnchors,getOutcome,startScene,commitAnchor,advanceGame,restartScene,goToNextScene,recordResultProfile};
})();
const {AudioManager,createAudioManager}=(()=>{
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

class AudioManager {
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

const createAudioManager = options => new AudioManager(options);

return {AudioManager,createAudioManager};
})();

const app=document.querySelector('#app'),canvas=document.createElement('canvas'),context=canvas.getContext('2d');
const reducedMotion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
const defaults={music:true,sfx:true,vibration:true};
const readJson=(key,fallback)=>{try{return{...fallback,...JSON.parse(localStorage.getItem(key))};}catch{return{...fallback};}};
const store=(key,value)=>{try{localStorage.setItem(key,value);return true;}catch{return false;}};
const settings=readJson('moment-menders-settings',defaults),audio=createAudioManager({musicEnabled:settings.music,sfxEnabled:settings.sfx});
const spritePaths={pio:'pio.svg',nuri:'nuri.svg',moa:'moa.svg'};
const sprites=Object.fromEntries(Object.entries(spritePaths).map(([id,file])=>{const image=new Image();image.src=`./assets/art/${file}`;return[id,image];}));
const nodeColors={spiral:'#8feaff',lantern:'#ffd76f',cart:'#ff9b75',gate:'#73d9ff',bell:'#ffe58d',bridge:'#d7b99a',kite:'#bca4ff',oven:'#ff9e70'};
const glyphs={spiral:'✦',lantern:'◈',cart:'▣',gate:'≋',bell:'◉',bridge:'⌒',kite:'◇',oven:'▤'};

function readProfile(){try{return loadProfile(localStorage.getItem('moment-menders-profile'));}catch{return createProfile();}}
let profile=readProfile(),state=createGameForProfile(profile),sceneImage=new Image(),decorImage=new Image();
let dragging=false,pointer={x:0,y:0},hoveredId=null,phaseTimer=0,lastNow=performance.now(),animationFrame=0,burst=[];

function template(){
  app.innerHTML=`<section class="game-shell">
    <header class="scene-head"><div class="scene-title"><small id="chapter">시간의 갈림길</small><strong id="scene-name"></strong></div><div class="head-actions"><span class="album-chip"><b id="album-count">0 / 9</b><small>순간 앨범</small></span><button class="icon-button" id="music" aria-label="음악 켜기 또는 끄기">${settings.music?'♫':'♩'}</button><button class="icon-button" id="sound" aria-label="효과음 켜기 또는 끄기">${settings.sfx?'🔊':'🔇'}</button></div></header>
    <div class="stage-wrap"><canvas class="game-canvas" aria-label="시간 매듭에서 원인 노드까지 한 획을 그어 장면을 바꾸는 게임"></canvas><div class="chapter-ribbon" id="ribbon"></div><div class="story-bubble" id="story"><img alt=""><div><b></b><span></span></div></div><div class="overlay" id="overlay"></div></div>
    <footer class="control-deck"><p class="instruction" id="instruction"></p><div class="choice-list" id="choice-list" aria-label="대체 연결 조작"></div></footer>
  </section>`;
  document.querySelector('.game-canvas').replaceWith(canvas);canvas.className='game-canvas';canvas.id='game-canvas';
  wireInput();wireSettings();resize();loadScene();renderOverlay();updateUi();
}

function loadScene(){
  const scene=getScene(state);sceneImage=new Image();sceneImage.src=`./assets/art/${scene.background}`;sceneImage.onload=draw;
  const decor={"lantern-market":'birthday-confetti.svg',"moon-fountain":'fountain-sparkle.svg',"wind-alley":'alley-wind.svg'}[scene.id];
  decorImage=new Image();decorImage.src=`./assets/decor/${decor}`;decorImage.onload=draw;audio.setScene(scene.id,state.leadAnchorId);
}

function wireSettings(){
  document.querySelector('#music').onclick=()=>{settings.music=!settings.music;audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});store('moment-menders-settings',JSON.stringify(settings));document.querySelector('#music').textContent=settings.music?'♫':'♩';};
  document.querySelector('#sound').onclick=()=>{settings.sfx=!settings.sfx;audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});store('moment-menders-settings',JSON.stringify(settings));document.querySelector('#sound').textContent=settings.sfx?'🔊':'🔇';};
}

function wireInput(){
  const point=event=>{const rect=canvas.getBoundingClientRect();return{x:(event.clientX-rect.left)/rect.width,y:(event.clientY-rect.top)/rect.height};};
  canvas.onpointerdown=event=>{
    if(state.phase!=='choosing')return;const next=point(event),origin=threadOrigin();
    if(distance(next,origin)>.15)return;
    event.preventDefault();void audio.unlock();audio.playSceneEvent('thread_start');dragging=true;pointer=next;hoveredId=null;canvas.setPointerCapture?.(event.pointerId);draw();
  };
  canvas.onpointermove=event=>{if(!dragging)return;pointer=point(event);hoveredId=nearestAnchor(pointer)?.id||null;draw();};
  const release=()=>{
    if(!dragging)return;dragging=false;const chosen=hoveredId;hoveredId=null;
    if(chosen)chooseAnchor(chosen);else audio.playSceneEvent('thread_cancel');draw();
  };
  canvas.onpointerup=release;canvas.onpointercancel=release;canvas.onlostpointercapture=release;
  addEventListener('blur',release);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')release();});
}

function chooseAnchor(anchorId){
  if(state.phase!=='choosing')return;const before=state;state=commitAnchor(state,anchorId);if(state===before)return;
  audio.playSceneEvent('anchor_committed',{anchorId});navigator.vibrate?.(settings.vibration?[18,22,32]:0);phaseTimer=state.reactionStep===1?1150:900;
  const anchor=getScene(state).anchors.find(item=>item.id===anchorId);burst.push({x:state.anchorPositions[anchorId].x,y:state.anchorPositions[anchorId].y,life:1,color:nodeColors[anchor.shape]});
  updateUi();
}

function nearestAnchor(point){
  let nearest=null,best=.13;for(const anchor of getVisibleAnchors(state)){const gap=distance(point,anchor);if(gap<best){best=gap;nearest=anchor;}}
  return nearest;
}
function distance(a,b){return Math.hypot(a.x-b.x,a.y-b.y);}
function threadOrigin(){
  const scene=getScene(state);if(!state.selectedAnchorIds.length)return scene.knot;
  const id=state.selectedAnchorIds.at(-1);return state.anchorPositions[id]||scene.knot;
}

function resize(){const rect=canvas.parentElement?.getBoundingClientRect();if(!rect)return;const ratio=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(rect.width*ratio);canvas.height=Math.round(rect.height*ratio);context.setTransform(ratio,0,0,ratio,0,0);draw();}

function loop(now){
  const dt=Math.min(80,now-lastNow);lastNow=now;
  burst.forEach(item=>item.life-=dt/700);burst=burst.filter(item=>item.life>0);
  if((state.phase==='reacting'||state.phase==='finale')&&phaseTimer>0){
    phaseTimer-=dt;if(phaseTimer<=0){const before=state.phase;state=advanceGame(state);if(before==='reacting'&&state.phase==='choosing')audio.playSceneEvent('scene_shift');if(state.phase==='finale'){const outcome=getOutcome(state);audio.playSceneEvent('finale',{leadId:outcome?.leadAnchorId});phaseTimer=3000;}if(state.phase==='result'){profile=recordResultProfile(profile,state);store('moment-menders-profile',saveProfile(profile));renderOverlay();}updateUi();}
  }
  draw();animationFrame=requestAnimationFrame(loop);
}

function updateUi(){
  const scene=getScene(state),outcome=getOutcome(state),selected=state.selectedAnchorIds.map(id=>scene.anchors.find(item=>item.id===id));
  document.querySelector('#scene-name').textContent=`${scene.name} · ${scene.subtitle}`;document.querySelector('#album-count').textContent=`${Object.keys(profile.outcomeAlbum).length} / 9`;
  const ribbon=document.querySelector('#ribbon');ribbon.className=`chapter-ribbon ${state.phase==='reacting'?'reaction':state.phase==='finale'?'finale':''}`;
  ribbon.textContent=state.phase==='choosing'?(selected.length?'첫 연결이 장면을 바꿨어요 · 하나를 더 선택':'시간 매듭에서 마음 가는 원인 하나를 연결'):state.phase==='reacting'?(state.reactionStep===1?scene.firstEffects[state.leadAnchorId].reaction:'두 원인이 만나 새로운 순간을 만듭니다'):state.phase==='finale'?outcome?.name||'순간이 흐르기 시작합니다':scene.subtitle;
  const speaker=selected[0]||scene.anchors[0],story=document.querySelector('#story'),image=story.querySelector('img');image.src=`./assets/art/${speaker.character}.svg`;image.alt=`${speaker.character} 캐릭터`;story.querySelector('b').textContent=characterName(speaker.character);
  story.querySelector('span').textContent=state.phase==='choosing'?(selected.length?scene.firstEffects[state.leadAnchorId].reaction:'세 원인 모두 맞는 선택이에요. 먼저 보고 싶은 변화를 골라요.'):state.phase==='reacting'?(state.reactionStep===1?'배경과 다음 연결점이 실제로 움직이고 있어요.':'두 선택이 하나의 장면으로 이어져요.'):outcome?.variant?.line||scene.subtitle;
  document.querySelector('#instruction').textContent=state.phase==='choosing'?'빛나는 매듭에서 원인까지 끌어 놓기 · 아래 버튼으로도 선택 가능':state.phase==='reacting'?'장면이 바뀌는 중입니다':state.phase==='finale'?'내가 고른 두 원인의 연쇄 결과':state.phase==='result'?'다른 첫 선택으로 다시 보면 결과가 달라집니다':'';
  const choices=document.querySelector('#choice-list');choices.innerHTML=state.phase==='choosing'?getVisibleAnchors(state).map(anchor=>`<button data-anchor="${anchor.id}" style="--node-color:${nodeColors[anchor.shape]||'#9ceeff'}">${anchor.name} 연결</button>`).join(''):'';
  choices.querySelectorAll('[data-anchor]').forEach(button=>button.onclick=()=>{void audio.unlock();chooseAnchor(button.dataset.anchor);});
}

function renderOverlay(){
  const overlay=document.querySelector('#overlay'),scene=getScene(state);
  if(state.phase==='title'){
    overlay.innerHTML=`<div class="panel"><span class="eyebrow">MOMENT MENDERS · 새 코어</span><h1>시간의 갈림길</h1><p class="promise"><b>정답을 찾는 퍼즐이 아닙니다.</b>세 원인 중 보고 싶은 두 순간을 직접 이어 장면의 다음 1초를 만드세요.</p><div class="branch-preview">${scene.anchors.map(anchor=>`<span><i>${glyphs[anchor.shape]}</i><small>${anchor.name}<br>${anchor.description}</small></span>`).join('')}</div><button class="primary" id="start">${scene.name}의 시간을 잇기</button><p>점수·타이머·실패 없음 · 선택에 따라 다음 연결점과 피날레가 실제로 바뀝니다</p></div>`;
    document.querySelector('#start').onclick=()=>{void audio.unlock();state=startScene(state);overlay.innerHTML='';updateUi();};
  }else if(state.phase==='result'){
    const outcome=getOutcome(state),selected=state.selectedAnchorIds.map(id=>scene.anchors.find(anchor=>anchor.id===id));
    overlay.innerHTML=`<div class="panel"><div class="outcome-mark">✦</div><span class="eyebrow">당신이 만든 다음 순간</span><h2>${outcome.name}</h2><p class="outcome-copy">${outcome.description}<br><b>${outcome.variant.line}</b></p><div class="choice-path"><span>${selected[0].name}</span><i>→</i><span>${selected[1].name}</span></div>${albumGrid()}<button class="primary" id="alternate">다른 첫 선택으로 다시 보기</button><button class="secondary" id="next">다음 사건으로 가기</button></div>`;
    document.querySelector('#alternate').onclick=()=>{audio.playSceneEvent('page');state=restartScene(state);phaseTimer=0;overlay.innerHTML='';updateUi();};
    document.querySelector('#next').onclick=()=>{audio.playSceneEvent('page');state=goToNextScene(state);phaseTimer=0;loadScene();renderOverlay();updateUi();};
  }else overlay.innerHTML='';
}

function albumGrid(){return`<div class="album-grid">${SCENES.flatMap(scene=>scene.outcomes.map(outcome=>{const seen=Boolean(profile.outcomeAlbum[outcome.id]);return`<span class="${seen?'seen':''}"><b>${seen?'✦':'◇'}</b>${seen?outcome.name:'아직 보지 못한 순간'}</span>`;})).join('')}</div>`;}
function characterName(id){return{pio:'피오',nuri:'누리',moa:'모아'}[id]||'수선단';}

function draw(){
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;if(!w||!h)return;const scene=getScene(state),progress=state.phase==='finale'?1-Math.max(0,phaseTimer)/3000:state.phase==='result'?1:0;
  context.clearRect(0,0,w,h);context.save();
  drawBackground(w,h,progress);drawSceneChanges(scene,w,h,progress);drawPermanentThreads(scene,w,h);drawCharacters(scene,w,h,progress);
  if(state.phase==='choosing'||state.phase==='reacting')drawAnchors(scene,w,h);
  if(dragging)drawLiveThread(w,h);drawBursts(w,h);if(state.phase==='finale'||state.phase==='result')drawFinale(scene,w,h,progress);context.restore();
}

function drawBackground(w,h,finale){
  if(sceneImage.complete&&sceneImage.naturalWidth){context.filter=finale?`grayscale(${.7*(1-finale)}) saturate(${.55+finale*.65}) brightness(${.66+finale*.32})`:'grayscale(.7) saturate(.55) brightness(.66)';context.drawImage(sceneImage,0,0,w,h);context.filter='none';}
  else{const gradient=context.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#42507a');gradient.addColorStop(1,'#10152a');context.fillStyle=gradient;context.fillRect(0,0,w,h);}
  context.fillStyle=`rgba(7,11,28,${.27*(1-finale)})`;context.fillRect(0,0,w,h);
  for(const id of state.selectedAnchorIds){const pos=state.anchorPositions[id],radius=Math.min(w,h)*(.31+finale*.12);context.save();context.beginPath();context.arc(pos.x*w,pos.y*h,radius,0,Math.PI*2);context.clip();if(sceneImage.complete&&sceneImage.naturalWidth){context.filter='saturate(1.2) brightness(1.04)';context.drawImage(sceneImage,0,0,w,h);context.filter='none';}context.fillStyle='rgba(255,205,103,.10)';context.fillRect(0,0,w,h);context.restore();}
}

function drawSceneChanges(scene,w,h,finale){
  const flags=state.sceneFlags,t=performance.now()*.001,still=reducedMotion?0:t;
  context.save();
  if(flags.fogShifted){context.fillStyle='rgba(225,244,255,.18)';for(let i=0;i<4;i++){context.beginPath();context.ellipse(w*(.62+i*.12+Math.sin(still+i)*.015),h*(.2+i*.08),w*.16,h*.055,0,0,Math.PI*2);context.fill();}}
  if(flags.paradeMoved||flags.paradeGathered||flags.residentsGathered){for(let i=0;i<5;i++)drawPerson(w*(.25+i*.12),h*(flags.paradeMoved?.33:.54)+Math.sin(still*2+i)*3,'#ffd27c');}
  if(flags.fruitBridgeBuilt||flags.vendorsArrived){for(let i=0;i<6;i++){context.fillStyle=i%2?'#f28b5d':'#ffd26f';context.fillRect(w*(.25+i*.09),h*(.48-i*.018),18,13);}}
  if(flags.canalOpened||flags.ducksMoved){context.strokeStyle='#72dcff';context.lineWidth=18;context.globalAlpha=.65;context.beginPath();context.moveTo(0,h*.57);context.quadraticCurveTo(w*.5,h*(.47+Math.sin(still)*.01),w,h*.58);context.stroke();}
  if(flags.bellRang){context.strokeStyle='#ffe48b';context.lineWidth=3;for(let i=0;i<3;i++){context.beginPath();context.arc(w*.52,h*.33,28+i*24+Math.sin(still*2)*3,0,Math.PI*2);context.stroke();}}
  if(flags.crossingBuilt||flags.dancersCrossed){for(let i=0;i<7;i++){context.fillStyle='#d9c6ae';context.beginPath();context.ellipse(w*(.2+i*.1),h*(.55-i*.015),28,13,-.1,0,Math.PI*2);context.fill();}}
  if(flags.windPathVisible||flags.birdsReturned){context.strokeStyle='#d6f6ff';context.lineWidth=6;context.setLineDash([13,12]);context.beginPath();context.moveTo(w*.08,h*.57);context.bezierCurveTo(w*.38,h*.25,w*.67,h*.5,w*.94,h*.2);context.stroke();context.setLineDash([]);}
  if(flags.bakeryOpened||flags.breadReady){const glow=context.createRadialGradient(w*.22,h*.43,5,w*.22,h*.43,w*.3);glow.addColorStop(0,'#ffd476aa');glow.addColorStop(1,'#ffaf5600');context.fillStyle=glow;context.fillRect(0,h*.18,w*.55,h*.55);}
  if(flags.darknessCleared||flags.nightStallsOpened){context.strokeStyle='#ffe28a';context.lineWidth=2;context.beginPath();context.moveTo(w*.08,h*.2);context.quadraticCurveTo(w*.5,h*.37,w*.94,h*.18);context.stroke();for(let i=0;i<7;i++){const x=w*(.12+i*.13),y=h*(.22+Math.sin(i)*.055);context.fillStyle='#ffd35f';context.beginPath();context.arc(x,y,7+finale*4,0,Math.PI*2);context.fill();}}
  context.restore();
}

function drawPerson(x,y,color){context.save();context.fillStyle=color;context.beginPath();context.arc(x,y-12,7,0,Math.PI*2);context.fill();context.fillRect(x-6,y-5,12,23);context.restore();}

function drawPermanentThreads(scene,w,h){
  if(!state.selectedAnchorIds.length)return;const points=[scene.knot,...state.selectedAnchorIds.map(id=>state.anchorPositions[id])];context.save();context.lineCap='round';context.lineJoin='round';context.shadowBlur=18;context.shadowColor='#8deaff';context.strokeStyle='#74e7ff';context.lineWidth=9;context.beginPath();points.forEach((point,index)=>index?context.lineTo(point.x*w,point.y*h):context.moveTo(point.x*w,point.y*h));context.stroke();context.shadowBlur=0;context.strokeStyle='#fff4ae';context.lineWidth=2.5;context.stroke();context.restore();
}

function drawCharacters(scene,w,h,finale){
  const chosen=state.selectedAnchorIds.map(id=>scene.anchors.find(anchor=>anchor.id===id));for(const [index,anchor] of chosen.entries()){const image=sprites[anchor.character],pos=state.anchorPositions[anchor.id],size=50+finale*16;if(image?.complete&&image.naturalWidth){context.save();context.translate(pos.x*w+(index?18:-18),pos.y*h-55-finale*18);context.beginPath();context.arc(0,0,size/2,0,Math.PI*2);context.clip();context.fillStyle='#304762';context.fillRect(-size/2,-size/2,size,size);context.drawImage(image,-size/2,-size/2,size,size);context.restore();context.strokeStyle='#ffe18a';context.lineWidth=3;context.beginPath();context.arc(pos.x*w+(index?18:-18),pos.y*h-55-finale*18,size/2+4,0,Math.PI*2);context.stroke();}}
}

function drawAnchors(scene,w,h){
  const visible=getVisibleAnchors(state),pulse=reducedMotion?0:Math.sin(performance.now()*.005)*3;for(const anchor of visible){const active=hoveredId===anchor.id,radius=active?43:37+pulse;context.save();context.translate(anchor.x*w,anchor.y*h);context.shadowBlur=active?28:15;context.shadowColor=nodeColors[anchor.shape]||'#9ceeff';context.fillStyle='rgba(13,25,47,.9)';context.strokeStyle=nodeColors[anchor.shape]||'#9ceeff';context.lineWidth=active?5:3;context.beginPath();context.arc(0,0,radius,0,Math.PI*2);context.fill();context.stroke();drawPictogram(anchor.shape,radius*.55);context.shadowBlur=0;context.fillStyle='#fff';context.font='800 12px Moment,sans-serif';context.textAlign='center';context.fillText(anchor.name,0,radius+18);if(anchor.moved){context.fillStyle='#ffe17a';context.font='700 9px Moment,sans-serif';context.fillText('장면 변화로 이동',0,radius+32);}context.restore();}
  const origin=threadOrigin();context.save();context.translate(origin.x*w,origin.y*h);context.shadowBlur=20;context.shadowColor='#ffe47a';context.fillStyle='#fff2a6';context.beginPath();context.arc(0,0,16+(reducedMotion?0:Math.sin(performance.now()*.006)*2),0,Math.PI*2);context.fill();context.strokeStyle='#79eaff';context.lineWidth=4;context.beginPath();context.arc(0,0,27,0,Math.PI*2);context.stroke();context.fillStyle='#17213a';context.font='800 9px Moment,sans-serif';context.textAlign='center';context.fillText('끌기',0,4);context.restore();
}

function drawPictogram(shape,size){context.save();context.strokeStyle='#fff4bd';context.fillStyle='#fff0a0';context.lineWidth=3;context.lineCap='round';if(shape==='spiral'){context.beginPath();for(let i=0;i<4;i++){const a=i*Math.PI/2;context.moveTo(0,0);context.lineTo(Math.cos(a)*size,Math.sin(a)*size);context.arc(Math.cos(a)*size*.58,Math.sin(a)*size*.58,size*.42,a+Math.PI,a+Math.PI*2);}context.stroke();}else if(shape==='lantern'){context.strokeRect(-size*.5,-size*.65,size,size*1.3);context.beginPath();context.moveTo(-size*.35,-size*.65);context.lineTo(0,-size);context.lineTo(size*.35,-size*.65);context.stroke();context.fillRect(-size*.2,-size*.2,size*.4,size*.5);}else if(shape==='cart'){context.strokeRect(-size*.8,-size*.55,size*1.45,size*.8);context.beginPath();context.arc(-size*.45,size*.5,size*.22,0,Math.PI*2);context.arc(size*.35,size*.5,size*.22,0,Math.PI*2);context.stroke();}else if(shape==='gate'){context.beginPath();context.moveTo(-size*.8,size*.7);context.lineTo(-size*.8,-size*.7);context.quadraticCurveTo(0,-size*1.1,size*.8,-size*.7);context.lineTo(size*.8,size*.7);context.stroke();}else if(shape==='bell'){context.beginPath();context.arc(0,-size*.15,size*.65,Math.PI,0);context.lineTo(size*.72,size*.55);context.lineTo(-size*.72,size*.55);context.closePath();context.stroke();context.beginPath();context.arc(0,size*.7,size*.15,0,Math.PI*2);context.fill();}else if(shape==='bridge'){context.beginPath();context.arc(0,size*.7,size*1.1,Math.PI,0);context.moveTo(-size,size*.7);context.lineTo(size,size*.7);context.stroke();}else if(shape==='kite'){context.rotate(Math.PI/4);context.strokeRect(-size*.55,-size*.55,size*1.1,size*1.1);context.rotate(-Math.PI/4);context.beginPath();context.moveTo(0,size*.8);context.quadraticCurveTo(size*.6,size*1.1,0,size*1.4);context.stroke();}else{context.strokeRect(-size*.75,-size*.7,size*1.5,size*1.4);context.beginPath();context.arc(0,size*.05,size*.42,Math.PI,0);context.stroke();}context.restore();}

function drawLiveThread(w,h){const origin=threadOrigin(),target=nearestAnchor(pointer)||pointer;context.save();context.lineCap='round';context.strokeStyle=hoveredId?'#ffe583':'#91edff';context.shadowBlur=18;context.shadowColor=context.strokeStyle;context.lineWidth=7;context.beginPath();context.moveTo(origin.x*w,origin.y*h);context.quadraticCurveTo((origin.x+target.x)*w/2+.06*w,(origin.y+target.y)*h/2,target.x*w,target.y*h);context.stroke();context.restore();}
function drawBursts(w,h){for(const item of burst){context.save();context.globalAlpha=item.life;context.strokeStyle=item.color;context.lineWidth=4;for(let i=0;i<3;i++){context.beginPath();context.arc(item.x*w,item.y*h,(1-item.life)*65+i*10,0,Math.PI*2);context.stroke();}context.restore();}}
function drawFinale(scene,w,h,progress){
  const outcome=getOutcome(state);context.save();
  if(decorImage.complete&&decorImage.naturalWidth){context.save();context.globalAlpha=.12+progress*.65;const size=Math.min(w,h)*(.38+progress*.12);context.translate(w/2,h*(.34-progress*.03));context.rotate(reducedMotion?0:(1-progress)*-.12);context.drawImage(decorImage,-size/2,-size/2,size,size);context.restore();}
  context.globalAlpha=.25+progress*.75;const time=reducedMotion?1:progress;
  if(/sky-parade|star-kite|lantern-flight/.test(outcome?.id||'')){
    for(let i=0;i<9;i++){const p=(time+i/9)%1,x=w*(.08+p*.84),y=h*(.65-Math.sin(p*Math.PI)*.48+i%2*.04);context.fillStyle=i%2?'#ffe27b':'#9cecff';context.save();context.translate(x,y);context.rotate(Math.PI/4);context.fillRect(-7,-7,14,14);context.restore();}
  }else if(/fruit-festival|warm-night-market|light-market/.test(outcome?.id||'')){
    for(let i=0;i<8;i++){const x=w*(.1+i*.115),y=h*(.3+Math.sin(i*1.7)*.08);context.fillStyle=i%3===0?'#ff8b6b':i%3===1?'#ffd96b':'#8ce8cf';context.beginPath();context.arc(x,y,8+progress*5,0,Math.PI*2);context.fill();context.fillStyle='#3a2740';context.fillRect(x-12,h*.63,24,44);}
  }else{
    context.strokeStyle='#a5edff';context.lineWidth=4;for(let ring=0;ring<4;ring++){context.globalAlpha=(.2+progress*.65)*(1-ring*.13);context.beginPath();context.arc(w*.5,h*.48,35+ring*38+time*12,0,Math.PI*2);context.stroke();}for(let i=0;i<6;i++)drawPerson(w*(.18+i*.13),h*(.59+Math.sin(i)*.025),i%2?'#ffe27c':'#9ceaff');
  }
  // 같은 조합도 첫 선택에 따라 주도 캐릭터의 위치와 색이 피날레 중심으로 이어진다.
  drawLeadSignature(scene,outcome,w,h,progress);
  context.restore();
}

function drawLeadSignature(scene,outcome,w,h,progress){
  if(!outcome)return;const anchor=scene.anchors.find(item=>item.id===outcome.leadAnchorId),pos=state.anchorPositions[outcome.leadAnchorId];if(!anchor||!pos)return;
  const color={pio:'#8feaff',nuri:'#ffad79',moa:'#d2afff'}[anchor.character]||'#ffe17a';
  context.save();context.globalAlpha=.35+progress*.65;context.strokeStyle=color;context.fillStyle=color;context.lineCap='round';context.lineWidth=4;
  context.beginPath();context.moveTo(pos.x*w,pos.y*h-42);context.quadraticCurveTo((pos.x*w+w*.5)/2,h*.22,w*.5,h*.34);context.stroke();
  context.translate(pos.x*w,pos.y*h-42);context.rotate(reducedMotion?0:progress*Math.PI);for(let ray=0;ray<8;ray++){context.rotate(Math.PI/4);context.beginPath();context.moveTo(25,0);context.lineTo(38+progress*10,0);context.stroke();}
  context.beginPath();for(let point=0;point<10;point++){const angle=-Math.PI/2+point*Math.PI/5,radius=point%2?8:17;const x=Math.cos(angle)*radius,y=Math.sin(angle)*radius;point?context.lineTo(x,y):context.moveTo(x,y);}context.closePath();context.fill();context.restore();
}

template();cancelAnimationFrame(animationFrame);animationFrame=requestAnimationFrame(loop);addEventListener('resize',resize);
globalThis.__momentMenders={getState:()=>state,choose:id=>{chooseAnchor(id);return state;},advance:()=>{state=advanceGame(state);updateUi();return state;}};
