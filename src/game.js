import {ALL_OUTCOMES,SCENES} from './scenes.js';

export {SCENES} from './scenes.js';
export const SAVE_SCHEMA_VERSION=5;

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

export function createProfile(){return{schemaVersion:SAVE_SCHEMA_VERSION,nextSceneIndex:0,outcomeAlbum:{}};}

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

export function saveProfile(profile){return JSON.stringify(normalizeProfile(profile));}

export function loadProfile(text){
  let value;
  try{value=JSON.parse(text);}catch{throw new Error('저장 기록을 읽을 수 없습니다.');}
  if(!value||![3,4,SAVE_SCHEMA_VERSION].includes(value.schemaVersion))throw new Error('지원하지 않는 저장 기록입니다.');
  return clone(normalizeProfile(value));
}

export function createGame(sceneOrSeed=0){
  const sceneIndex=sceneIndexFor(sceneOrSeed),scene=SCENES[sceneIndex];
  return{
    schemaVersion:SAVE_SCHEMA_VERSION,seed:Number.isInteger(sceneOrSeed)?Math.abs(sceneOrSeed):sceneIndex,
    sceneIndex,sceneId:scene.id,phase:'title',selectedAnchorIds:[],leadAnchorId:null,
    sceneFlags:{},restoreZone:null,anchorPositions:Object.fromEntries(scene.anchors.map(anchor=>[anchor.id,{x:anchor.x,y:anchor.y}])),
    candidateOutcomeIds:scene.outcomes.map(outcome=>outcome.id),reactionStep:0,nextPhase:null,
    outcomeId:null,outcomeVariantId:null,events:[{type:'game_created',sceneId:scene.id}]
  };
}

export function createGameForProfile(profile){return createGame(normalizeProfile(profile).nextSceneIndex);}

export function getScene(stateOrId){
  const id=typeof stateOrId==='object'?stateOrId?.sceneId:stateOrId;
  return SCENES.find(scene=>scene.id===id)||SCENES[sceneIndexFor(typeof stateOrId==='number'?stateOrId:0)];
}

export function getVisibleAnchors(state){
  const scene=getScene(state);
  return scene.anchors
    .filter(anchor=>!state.selectedAnchorIds.includes(anchor.id))
    .map(anchor=>({...anchor,...state.anchorPositions[anchor.id],moved:anchor.x!==state.anchorPositions[anchor.id].x||anchor.y!==state.anchorPositions[anchor.id].y}));
}

export function getOutcome(state){
  if(!state||state.selectedAnchorIds.length!==2)return null;
  const scene=getScene(state),outcome=scene.outcomes.find(item=>pairKey(item.pair)===pairKey(state.selectedAnchorIds));
  if(!outcome)return null;
  const variant=outcome.leadVariants[state.leadAnchorId];
  return variant?{...outcome,leadAnchorId:state.leadAnchorId,variant}:null;
}

export function startScene(state){
  if(state.phase!=='title')return state;
  return{...state,phase:'choosing',events:[...state.events,{type:'scene_started',sceneId:state.sceneId}]};
}

export function commitAnchor(state,anchorId){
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

export function advanceGame(state){
  if(state.phase==='reacting'){
    const phase=state.nextPhase;
    const event=phase==='choosing'?{type:'next_choice_opened',remainingAnchorIds:getVisibleAnchors(state).map(anchor=>anchor.id)}:{type:'finale_started',outcomeId:state.outcomeId,variantId:state.outcomeVariantId};
    return{...state,phase,nextPhase:null,events:[...state.events,event]};
  }
  if(state.phase==='finale')return{...state,phase:'result',events:[...state.events,{type:'result_opened',outcomeId:state.outcomeId,variantId:state.outcomeVariantId}]};
  return state;
}

export function restartScene(state){
  const restarted=startScene(createGame(state.sceneId));
  return{...restarted,seed:state.seed,events:[...restarted.events,{type:'scene_restarted',sceneId:state.sceneId}]};
}

export function goToNextScene(state){
  if(state.phase!=='result')return state;
  const next=createGame((state.sceneIndex+1)%SCENES.length);
  return{...next,events:[...next.events,{type:'next_scene_ready',fromSceneId:state.sceneId,sceneId:next.sceneId}]};
}

export function recordResultProfile(profile,state){
  const base=normalizeProfile(profile);
  if(state.phase!=='result')return base;
  const outcome=getOutcome(state);
  if(!outcome)return base;
  const previous=base.outcomeAlbum[outcome.id]||{seen:true,seenVariants:[]};
  const seenVariants=[...new Set([...previous.seenVariants,outcome.variant.id])].sort();
  return{...base,nextSceneIndex:(state.sceneIndex+1)%SCENES.length,outcomeAlbum:{...base.outcomeAlbum,[outcome.id]:{seen:true,seenVariants}}};
}
