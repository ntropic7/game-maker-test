export const SAVE_SCHEMA_VERSION = 4;

export const DIFFICULTIES = Object.freeze({
  relaxed:{id:'relaxed',name:'편안한 길',durationMs:55_000,hazardSpeed:.8,starLifeMs:4_500},
  standard:{id:'standard',name:'표준 길',durationMs:45_000,hazardSpeed:1,starLifeMs:3_600},
  arcade:{id:'arcade',name:'아케이드 길',durationMs:40_000,hazardSpeed:1.18,starLifeMs:2_800}
});
export const RUN_DURATION_MS = DIFFICULTIES.standard.durationMs;

export const TUNING = Object.freeze({
  playerSpeedPerMs:.00022,overdriveSpeedMultiplier:1.3,overdriveDurationMs:4_000,
  baseRescueRadius:.058,rescueChargeMs:1_200,wideMultiplier:1.3,starRadius:.047,starScore:120,
  comboWindowMs:5_500,hitInvulnerableMs:1_000,shieldInvulnerableMs:900,hitPenalty:60,
  cleanWaveBonus:150,timeBonusPerSecond:15,hazardTelegraphMs:500
});

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const clone=value=>JSON.parse(JSON.stringify(value));
const resident=(id,name,x,y,kind,wave)=>({id,name,x,y,kind,wave});
const shard=(id,x,y,wave)=>({id,x,y,wave});

export const LAYOUTS=Object.freeze([
  {
    id:'lantern-lane',name:'등불 시장',ruleName:'회전 균열',background:'birthday-second-plaza.png',decor:'birthday-confetti.svg',
    nextEvent:'피오가 분수길의 멈춘 시계를 깨우러 날아가요.',
    residents:[
      resident('cat','시계 고양이',.52,.77,'resident',1),resident('parade','멈춘 행렬',.84,.78,'pio',1),
      resident('vendor','등불 상인',.25,.57,'nuri',2),resident('musician','악사 피오',.68,.48,'pio',2),
      resident('baker','빵집 누리',.22,.23,'nuri',3),resident('child','길 잃은 모아',.76,.20,'moa',3)
    ],
    shards:[shard('lantern-star-1',.34,.70,1),shard('lantern-star-2',.48,.40,2),shard('lantern-star-3',.48,.16,3)],
    hazards:[
      {id:'a',motion:'orbit',x:.51,y:.57,radius:.062,orbit:.08,speed:.0008,phase:0,offsetMs:650},
      {id:'b',motion:'orbit',x:.38,y:.38,radius:.065,orbit:.09,speed:-.0010,phase:2,offsetMs:1_500},
      {id:'c',motion:'orbit',x:.58,y:.33,radius:.06,orbit:.06,speed:.00125,phase:4,offsetMs:2_200}
    ]
  },
  {
    id:'fountain-loop',name:'달빛 분수길',ruleName:'맥동 균열',background:'frozen-fountain-square.png',decor:'fountain-sparkle.svg',
    nextEvent:'깨어난 물길이 바람 골목의 풍차로 이어져요.',
    residents:[
      resident('clock','광장 시계',.38,.78,'resident',1),resident('dog','졸린 강아지',.14,.68,'resident',1),
      resident('dancer','춤추는 모아',.70,.66,'moa',2),resident('duck','분수 오리',.16,.32,'resident',2),
      resident('courier','배달부 피오',.48,.19,'pio',3),resident('gardener','정원사',.80,.35,'nuri',3)
    ],
    shards:[shard('fountain-star-1',.61,.73,1),shard('fountain-star-2',.82,.43,2),shard('fountain-star-3',.68,.22,3)],
    hazards:[
      {id:'a',motion:'pulse',x:.39,y:.55,radius:.071,phase:1,offsetMs:700},
      {id:'b',motion:'pulse',x:.67,y:.47,radius:.073,phase:3,offsetMs:1_600},
      {id:'c',motion:'pulse',x:.48,y:.29,radius:.068,phase:5,offsetMs:2_300}
    ]
  },
  {
    id:'wind-alley',name:'바람 골목',ruleName:'왕복 균열',background:'windless-bakery-alley.png',decor:'alley-wind.svg',
    nextEvent:'모아의 밤시장 등불이 먼저 켜질 거예요.',
    residents:[
      resident('gate','축제 입구',.48,.82,'resident',1),resident('bird','멈춘 새',.18,.63,'pio',1),
      resident('cart','과일 수레',.76,.61,'nuri',2),resident('kite','연을 든 아이',.48,.39,'moa',2),
      resident('lantern','꺼진 등불',.19,.18,'resident',3),resident('baker','빵집 누리',.74,.24,'nuri',3)
    ],
    shards:[shard('alley-star-1',.70,.71,1),shard('alley-star-2',.23,.48,2),shard('alley-star-3',.45,.16,3)],
    hazards:[
      {id:'a',motion:'sweep',axis:'x',x:.48,y:.57,radius:.057,range:.24,phase:.5,offsetMs:650},
      {id:'b',motion:'sweep',axis:'y',x:.65,y:.43,radius:.06,range:.18,phase:2.5,offsetMs:1_500},
      {id:'c',motion:'sweep',axis:'x',x:.48,y:.35,radius:.055,range:.25,phase:4.5,offsetMs:2_200}
    ]
  }
]);

export const UPGRADES=Object.freeze({
  wide:{id:'wide',icon:'◉',name:'넓은 시간실',description:'구조 범위가 30% 넓어져요.'},
  shield:{id:'shield',icon:'✦',name:'유리별 보호막',description:'한 번 부딪혀도 콤보와 점수를 지켜요.'}
});

export function createProfile(){return{schemaVersion:SAVE_SCHEMA_VERSION,bestScore:0,nextSeed:0,hasCompletedRun:false,preferredDifficulty:'standard',districtRecords:{}};}

// 첫 완주 전에는 저장값이 손상되거나 조작돼도 반드시 표준 길로 시작한다.
export function createRunForProfile(profile){
  const safe=normalizeProfile(profile);
  return createRun(safe.nextSeed,safe.hasCompletedRun?safe.preferredDifficulty:'standard');
}

export function createRun(seed=0,difficulty='standard'){
  const safeSeed=Math.abs(Number.isInteger(seed)?seed:0),mode=DIFFICULTIES[difficulty]?difficulty:'standard',layout=LAYOUTS[safeSeed%LAYOUTS.length];
  return{
    schemaVersion:SAVE_SCHEMA_VERSION,seed:safeSeed,layoutId:layout.id,difficulty:mode,phase:'title',wave:1,
    elapsedMs:0,remainingMs:DIFFICULTIES[mode].durationMs,clockStarted:false,player:{x:.5,y:.9},target:{x:.5,y:.9},inputActive:false,
    chargingResidentId:null,rescueChargeMs:0,finaleRemainingMs:0,restoredIds:[],rescueOrder:[],score:0,combo:0,bestCombo:0,comboRemainingMs:0,
    trailWidth:1,shield:0,invulnerableMs:0,hits:0,waveHits:0,upgradeChosen:null,
    activeShard:null,starOfferedWaves:[],starsCollected:0,overdriveRemainingMs:0,overdriveActivations:0,
    events:[{type:'run_created',at:0,layoutId:layout.id,difficulty:mode},{type:'wave_started',at:0,wave:1}]
  };
}

export function getLayout(state){return LAYOUTS.find(layout=>layout.id===state.layoutId)||LAYOUTS[0];}
export function getDifficulty(state){return DIFFICULTIES[state.difficulty]||DIFFICULTIES.standard;}
export function getAvailableResidents(state){return getLayout(state).residents.filter(item=>item.wave<=state.wave&&!state.restoredIds.includes(item.id));}
export function getActiveHazards(state){const count=state.difficulty==='relaxed'?Math.max(1,state.wave-1):state.wave;return getLayout(state).hazards.slice(0,count);}
export function getUpgradeOffers(state){return state.phase==='upgrade'?Object.values(UPGRADES):[];}

export function setDifficulty(state,difficulty){
  if(state.phase!=='title'||!DIFFICULTIES[difficulty])return state;
  return{...state,difficulty,remainingMs:DIFFICULTIES[difficulty].durationMs,events:[...state.events,{type:'difficulty_selected',at:0,difficulty}]};
}
export function startRun(state){return state.phase==='title'?{...state,phase:'running',events:[...state.events,{type:'run_started',at:state.elapsedMs,difficulty:state.difficulty}]}:state;}
export function setThreadTarget(state,target,active=true){
  if(state.phase!=='running')return state;
  return{...state,inputActive:Boolean(active),clockStarted:state.clockStarted||Boolean(active),target:{x:clamp(Number(target?.x)||0,.04,.96),y:clamp(Number(target?.y)||0,.08,.94)}};
}
export function stopThread(state){return state.phase==='running'?{...state,inputActive:false,target:{...state.player}}:state;}

export function hazardSample(hazard,elapsedMs,difficulty='standard'){
  const mode=DIFFICULTIES[difficulty]||DIFFICULTIES.standard,scaled=Math.max(0,elapsedMs)*mode.hazardSpeed,cycle=3_000;
  const local=(scaled+(hazard.offsetMs||0))%cycle,progress=local/cycle,telegraph=local<TUNING.hazardTelegraphMs;
  let x=hazard.x,y=hazard.y,radius=hazard.radius;
  if(hazard.motion==='orbit'){
    const angle=(hazard.phase||0)+scaled*(hazard.speed||.001);x+=Math.cos(angle)*(hazard.orbit||0);y+=Math.sin(angle)*(hazard.orbit||0)*.62;
  }else if(hazard.motion==='sweep'){
    const offset=Math.cos(progress*Math.PI*2)*(hazard.range||.2);if(hazard.axis==='y')y+=offset;else x+=offset;
  }else if(hazard.motion==='pulse')radius*=.72+(1-Math.cos(progress*Math.PI*2))*.31;
  return{x,y,radius,active:!telegraph,telegraph,motion:hazard.motion,progress};
}
export function hazardPosition(hazard,elapsedMs,difficulty='standard'){const{x,y}=hazardSample(hazard,elapsedMs,difficulty);return{x,y};}

export function stepRun(state,{dtMs=0,target,inputActive}={}){
  if(state.phase==='finale'){
    const dt=clamp(Number.isFinite(dtMs)?dtMs:0,0,80),finaleRemainingMs=Math.max(0,state.finaleRemainingMs-dt);
    if(finaleRemainingMs)return{...state,finaleRemainingMs};
    return{...state,phase:'result',finaleRemainingMs:0,events:[...state.events,{type:'run_finished',at:state.elapsedMs,reason:'restored',timeBonus:state.finalTimeBonus,hits:state.hits}]};
  }
  if(state.phase!=='running')return state;
  // 긴 프레임에서도 이동체를 건너뛰지 않도록 프레임을 제한하고 충돌은 내부 구간으로 다시 샘플링한다.
  const dt=clamp(Number.isFinite(dtMs)?dtMs:0,0,80),control=target?setThreadTarget(state,target,inputActive??true):(inputActive===false?stopThread(state):state);
  const clockDt=control.clockStarted?dt:0,overdriveWasActive=control.overdriveRemainingMs>0;
  const vector={x:control.target.x-control.player.x,y:control.target.y-control.player.y},length=Math.hypot(vector.x,vector.y);
  // 질주가 프레임 중간에 끝나면 남은 구간은 정상 속도로 이동해 4초를 넘겨 지급하지 않는다.
  const boostedMs=Math.min(clockDt,control.overdriveRemainingMs),travelDistance=TUNING.playerSpeedPerMs*(dt+boostedMs*(TUNING.overdriveSpeedMultiplier-1));
  const travel=control.inputActive?Math.min(length,travelDistance):0;
  const player=length&&travel?{x:control.player.x+vector.x/length*travel,y:control.player.y+vector.y/length*travel}:control.player;
  const elapsedMs=control.elapsedMs+clockDt,overdriveRemainingMs=Math.max(0,control.overdriveRemainingMs-clockDt);
  let next={...control,player,elapsedMs,remainingMs:Math.max(0,getDifficulty(control).durationMs-elapsedMs),overdriveRemainingMs,comboRemainingMs:Math.max(0,control.comboRemainingMs-clockDt),invulnerableMs:Math.max(0,control.invulnerableMs-clockDt)};
  if(overdriveWasActive&&!overdriveRemainingMs)next={...next,events:[...next.events,{type:'overdrive_ended',at:control.elapsedMs+boostedMs}]};
  if(!next.comboRemainingMs&&next.combo)next={...next,combo:0};
  next=resolveShard(next,control.activeShard,clockDt);

  const radius=TUNING.baseRescueRadius*next.trailWidth,candidate=next.inputActive?getAvailableResidents(next).find(item=>distance(player,item)<=radius):null;
  if(candidate){
    const charge=next.chargingResidentId===candidate.id?next.rescueChargeMs+clockDt:clockDt;next={...next,chargingResidentId:candidate.id,rescueChargeMs:charge};
    if(charge>=TUNING.rescueChargeMs)next=applyRescue(next,candidate);
  }else{
    const charge=Math.max(0,next.rescueChargeMs-clockDt*1.5);next={...next,rescueChargeMs:charge,chargingResidentId:charge?next.chargingResidentId:null};
  }

  if(next.phase==='running'&&next.invulnerableMs===0){
    const steps=Math.max(1,Math.ceil(dt/20));let hit=null;
    for(let index=0;index<=steps&&!hit;index++){
      const ratio=index/steps,point={x:control.player.x+(player.x-control.player.x)*ratio,y:control.player.y+(player.y-control.player.y)*ratio},time=control.elapsedMs+clockDt*ratio;
      hit=getActiveHazards(next).find(hazard=>{const sample=hazardSample(hazard,time,next.difficulty);return sample.active&&distance(point,sample)<=sample.radius+.026;});
    }
    if(hit)next=applyHit(next,hit.id,hit.motion);
  }
  if(next.phase==='running'&&next.remainingMs<=0)return finishRun(next,'timeout');
  return next;
}

function resolveShard(state,previousShard,clockDt){
  if(!previousShard)return state;
  const remainingMs=Math.max(0,previousShard.remainingMs-clockDt),within=state.inputActive&&distance(state.player,previousShard)<=TUNING.starRadius;
  // 프레임 끝에서 이미 수명이 끝난 조각을 뒤늦게 수집하는 경계 역전을 막는다.
  if(!remainingMs)return expireShard({...state,activeShard:{...previousShard,remainingMs}},'timeout');
  if(within){
    const starsCollected=clamp(state.starsCollected+1,0,3),startsOverdrive=starsCollected===3&&state.overdriveActivations===0;
    let next={...state,activeShard:null,starsCollected,score:state.score+TUNING.starScore,events:[...state.events,{type:'star_collected',at:state.elapsedMs,starId:previousShard.id,wave:state.wave,starsCollected}]};
    if(startsOverdrive)next={...next,overdriveRemainingMs:TUNING.overdriveDurationMs,overdriveActivations:1,events:[...next.events,{type:'overdrive_started',at:state.elapsedMs,durationMs:TUNING.overdriveDurationMs}]};
    return next;
  }
  return{...state,activeShard:{...previousShard,remainingMs}};
}

function offerShard(state){
  if(state.starOfferedWaves.includes(state.wave))return state;
  const data=getLayout(state).shards.find(item=>item.wave===state.wave);if(!data)return state;
  const activeShard={...data,remainingMs:getDifficulty(state).starLifeMs};
  return{...state,activeShard,starOfferedWaves:[...state.starOfferedWaves,state.wave],events:[...state.events,{type:'star_route_offered',at:state.elapsedMs,starId:data.id,wave:state.wave,lifeMs:activeShard.remainingMs}]};
}
function expireShard(state,reason){
  if(!state.activeShard)return state;
  return{...state,activeShard:null,events:[...state.events,{type:'star_expired',at:state.elapsedMs,starId:state.activeShard.id,wave:state.wave,reason}]};
}

function applyRescue(state,rescued){
  const combo=state.combo+1;
  let next={...state,restoredIds:[...state.restoredIds,rescued.id],rescueOrder:[...state.rescueOrder,rescued.id],chargingResidentId:null,rescueChargeMs:0,combo,bestCombo:Math.max(state.bestCombo,combo),comboRemainingMs:TUNING.comboWindowMs,score:state.score+100*combo,events:[...state.events,{type:'resident_restored',at:state.elapsedMs,residentId:rescued.id,kind:rescued.kind,combo,wave:state.wave}]};
  const waveComplete=!getAvailableResidents(next).length;
  if(!waveComplete)return offerShard(next);
  next=expireShard(next,'wave_complete');
  const clean=next.waveHits===0;
  next={...next,score:next.score+(clean?TUNING.cleanWaveBonus:0),events:[...next.events,{type:'wave_cleared',at:next.elapsedMs,wave:next.wave,clean,bonus:clean?TUNING.cleanWaveBonus:0}]};
  if(next.wave===1)return{...next,phase:'upgrade',inputActive:false,target:{...next.player},events:[...next.events,{type:'upgrade_offered',at:next.elapsedMs,wave:1}]};
  if(next.wave===2)return advanceWave(next);
  return finishRun(next,'restored');
}
function advanceWave(state){const wave=state.wave+1;return{...state,wave,waveHits:0,events:[...state.events,{type:'wave_started',at:state.elapsedMs,wave}]};}
function applyHit(state,hazardId,motion){
  const blocked=state.shield>0;
  return{...state,shield:blocked?state.shield-1:state.shield,hits:state.hits+(blocked?0:1),waveHits:state.waveHits+(blocked?0:1),combo:blocked?state.combo:0,comboRemainingMs:blocked?state.comboRemainingMs:0,score:blocked?state.score:Math.max(0,state.score-TUNING.hitPenalty),invulnerableMs:blocked?TUNING.shieldInvulnerableMs:TUNING.hitInvulnerableMs,events:[...state.events,{type:blocked?'shield_blocked':'crack_hit',at:state.elapsedMs,hazardId,hazardMotion:motion,wave:state.wave}]};
}

export function chooseUpgrade(state,upgradeId){
  if(state.phase!=='upgrade'||!UPGRADES[upgradeId])return state;
  const patch=upgradeId==='wide'?{trailWidth:TUNING.wideMultiplier}:{shield:1};
  return advanceWave({...state,...patch,phase:'running',inputActive:false,target:{...state.player},upgradeChosen:upgradeId,events:[...state.events,{type:'upgrade_chosen',at:state.elapsedMs,upgradeId}]});
}
function finishRun(state,reason){
  let cleared=expireShard(state,'run_end');
  if(cleared.overdriveRemainingMs)cleared={...cleared,overdriveRemainingMs:0,events:[...cleared.events,{type:'overdrive_ended',at:cleared.elapsedMs,reason:'run_end'}]};
  const timeBonus=reason==='restored'?Math.ceil(cleared.remainingMs/1000)*TUNING.timeBonusPerSecond:0;
  if(reason==='restored')return{...cleared,phase:'finale',inputActive:false,target:{...cleared.player},finaleRemainingMs:2_800,finalTimeBonus:timeBonus,score:cleared.score+timeBonus,events:[...cleared.events,{type:'finale_started',at:cleared.elapsedMs,reason}]};
  return{...cleared,phase:'result',inputActive:false,score:cleared.score,events:[...cleared.events,{type:'run_finished',at:cleared.elapsedMs,reason,timeBonus:0,hits:cleared.hits}]};
}
export function resultGrade(state){
  if(state.phase!=='result'||state.restoredIds.length<6)return'다시 잇기';
  if(state.hits===0&&state.bestCombo>=5&&state.starsCollected===3)return'별빛 수선사';
  if(state.hits<=1)return'능숙한 수선사';return'따뜻한 수선사';
}

function sanitizeRecord(value){return{cleared:Boolean(value?.cleared),bestStars:clamp(Math.floor(Number(value?.bestStars)||0),0,3),bestCombo:Math.max(0,Math.floor(Number(value?.bestCombo)||0))};}
function normalizeProfile(value){
  const records={};for(const layout of LAYOUTS)if(value?.districtRecords?.[layout.id])records[layout.id]=sanitizeRecord(value.districtRecords[layout.id]);
  return{schemaVersion:SAVE_SCHEMA_VERSION,bestScore:Math.max(0,Number(value?.bestScore)||0),nextSeed:Math.max(0,Math.floor(Number(value?.nextSeed)||0)),hasCompletedRun:Boolean(value?.hasCompletedRun),preferredDifficulty:DIFFICULTIES[value?.preferredDifficulty]?value.preferredDifficulty:'standard',districtRecords:records};
}
export function recordRunProfile(profile,state){
  const base=normalizeProfile(profile),record=sanitizeRecord(base.districtRecords[state.layoutId]);
  return{...base,bestScore:Math.max(base.bestScore,state.score),hasCompletedRun:base.hasCompletedRun||state.restoredIds.length===6,districtRecords:{...base.districtRecords,[state.layoutId]:{cleared:record.cleared||state.restoredIds.length===6,bestStars:Math.max(record.bestStars,state.starsCollected),bestCombo:Math.max(record.bestCombo,state.bestCombo)}}};
}
export function saveProfile(profile){return JSON.stringify(normalizeProfile(profile));}
export function loadProfile(text){
  let value;try{value=JSON.parse(text);}catch{throw new Error('저장 기록을 읽을 수 없습니다.');}
  if(value?.schemaVersion===3&&Number.isFinite(value.bestScore)&&Number.isInteger(value.nextSeed))return normalizeProfile({...value,hasCompletedRun:value.bestScore>0});
  if(value?.schemaVersion!==SAVE_SCHEMA_VERSION||!Number.isFinite(value.bestScore)||!Number.isInteger(value.nextSeed))throw new Error('지원하지 않는 저장 기록입니다.');
  return clone(normalizeProfile(value));
}
