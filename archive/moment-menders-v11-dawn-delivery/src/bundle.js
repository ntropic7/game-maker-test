// 자동 생성 파일입니다. src/scenes.js, src/game.js, src/audio.js, src/app.js 수정 뒤 npm run build를 실행하세요.
'use strict';
const {BUILDINGS,FINAL_SEALS,BUILDING_BY_ID,WORLD,DISTRICTS,CONTRACTS}=(()=>{
const freeze=value=>{if(value&&typeof value==='object'&&!Object.isFrozen(value)){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};

const BUILDINGS=freeze([
  {id:'heart',name:'시계심장',x:.50,y:.86,kind:'heart',resident:'피오',cost:0,manualRequired:0,yield:0},
  {id:'bakery',name:'달빵집',x:.22,y:.57,kind:'bakery',resident:'누리',cost:0,manualRequired:2,yield:2},
  {id:'bell',name:'종탑',x:.50,y:.20,kind:'bell',resident:'종지기',cost:6,manualRequired:2,yield:3,upgrade:'speed'},
  {id:'fountain',name:'달빛 분수',x:.78,y:.48,kind:'fountain',resident:'모아',cost:6,manualRequired:2,yield:3,upgrade:'shield'},
  {id:'post',name:'새벽 우체국',x:.80,y:.18,kind:'post',resident:'로아',cost:0,manualRequired:1,yield:0,future:true,final:true}
]);

const FINAL_SEALS=freeze([
  {id:'bread',name:'달빵 봉인',x:.31,y:.62},
  {id:'bell',name:'종빛 봉인',x:.50,y:.40},
  {id:'water',name:'물결 봉인',x:.69,y:.43}
]);

const BUILDING_BY_ID=freeze(Object.fromEntries(BUILDINGS.map(item=>[item.id,item])));
const WORLD=freeze({
  id:'lantern-market',name:'시간실 야시장',background:'lantern-market-v3.png',heartId:'heart',
  chapter:{id:'dawn-post',number:1,name:'새벽 긴급 배달',goal:'누리가 쓴 모아의 생일 초대장을 새벽 첫차 전에 보내세요',next:'2장 · 비 내리는 역전 — 도착한 초대장을 지키려다 비에 갇힌 피오를 도와요'},
  choiceText:{bell:'빠른 종길 · 모든 자동 운행 25% 가속',fountain:'안전한 물길 · 경로마다 첫 절단 자동 방어'},
  nextChapter:'새벽 우체국 · 다음 장에서 새로운 주민 요청 개방'
});

// 자산 검사와 이전 공개 API가 단일 통합 구역에서도 안정적으로 동작하도록 한 구역 목록을 유지한다.
const DISTRICTS=freeze([{id:WORLD.id,name:WORLD.name,background:WORLD.background}]);
const CONTRACTS=freeze({});

return {BUILDINGS,FINAL_SEALS,BUILDING_BY_ID,WORLD,DISTRICTS,CONTRACTS};
})();
const {SAVE_SCHEMA_VERSION,OFFLINE_CAP_MS,TUNING,createProfile,loadProfile,createGame,saveProfile,startGame,beginTrace,moveTrace,getChapterStage,getChapterProgress,getAvailableTargets,getTrainingMarkers,endTrace,cancelTrace,getFractureWarning,stepGame,getObjective,getCourierPositions,getSnapshot}=(()=>{

const SAVE_SCHEMA_VERSION=12;
const OFFLINE_CAP_MS=60000;
const TUNING=Object.freeze({maxDtMs:80,routeIntervalMs:2400,speedUpgradeMultiplier:.75,fractureDelayMs:5200,fractureWarningMs:2600,targetRadius:.105,traceStartRadius:.13,trainingRadius:.072,sealRadius:.065,rushGoal:6});

const clamp=(value,min,max)=>Math.max(min,Math.min(max,Number.isFinite(+value)?+value:min));
const point=value=>({x:clamp(value?.x,.02,.98),y:clamp(value?.y,.03,.97)});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const copy=value=>JSON.parse(JSON.stringify(value));
const unique=list=>[...new Set(list)];
const event=(state,type,detail={})=>({...state,events:[...state.events,{type,at:state.elapsedMs,...detail}]});
const pathLength=points=>points.slice(1).reduce((sum,item,index)=>sum+distance(points[index],item),0);
const routeYield=route=>BUILDING_BY_ID[route.targetId]?.yield||1;
const requiredRuns=targetId=>BUILDING_BY_ID[targetId]?.manualRequired||2;
const coreRoutes=state=>state.routes.filter(route=>['bakery','bell','fountain'].includes(route.targetId));
const automatedCount=state=>coreRoutes(state).filter(route=>route.automated).length;
const specialRoutes=state=>state.routes.filter(route=>['bell','fountain'].includes(route.targetId));
const moteSets=[[{x:.68,y:.75},{x:.35,y:.50}],[{x:.72,y:.64},{x:.18,y:.73}],[{x:.34,y:.82},{x:.61,y:.54}],[{x:.67,y:.68},{x:.31,y:.46}]];
const motesFor=manualTrips=>copy(moteSets[Math.max(0,manualTrips)%moteSets.length]);

function normalizeRoute(route={}){
  const target=BUILDING_BY_ID[route.targetId];if(!target||target.id==='heart'||target.future)return null;
  const points=Array.isArray(route.points)?route.points.map(point):[];
  if(points.length<2)points.push(point(BUILDING_BY_ID.heart),point(target));
  return{id:`route-${target.id}`,targetId:target.id,points,manualRuns:Math.max(0,Math.floor(route.manualRuns||0)),automated:Boolean(route.automated),deliveries:Math.max(0,Math.floor(route.deliveries||0)),progress:clamp(route.progress,0,.999),broken:route.broken?{point:point(route.broken.point)}:null,shieldUsed:Boolean(route.shieldUsed)};
}

function normalizeChapter(chapter={}){
  return{id:'dawn-post',rushOrders:Math.max(0,Math.floor(chapter.rushOrders||0)),crisisHandled:Boolean(chapter.crisisHandled),choice:['bell','fountain'].includes(chapter.choice)?chapter.choice:null,completed:Boolean(chapter.completed),completedAtMs:Math.max(0,Math.floor(chapter.completedAtMs||0)),badges:Array.isArray(chapter.badges)?unique(chapter.badges.filter(Boolean)):[],totalMotes:Math.max(0,Math.floor(chapter.totalMotes||0))};
}

function routeInterval(state,route){const base=TUNING.routeIntervalMs*(state.upgrades.includes('speed')?TUNING.speedUpgradeMultiplier:1);if(!route)return base;const direct=distance(BUILDING_BY_ID.heart,BUILDING_BY_ID[route.targetId]);return base*clamp(pathLength(route.points)/direct,1,1.8);}

function createProfile(now=Date.now()){return{schemaVersion:SAVE_SCHEMA_VERSION,sparks:0,townLevel:0,routes:[],upgrades:[],totalDeliveries:0,manualTrips:0,motes:motesFor(0),chapter:normalizeChapter(),lastSeenAt:Math.max(0,Number(now)||0),tutorialSeen:false};}

function loadProfile(text,now=Date.now()){
  let value;try{value=JSON.parse(text);}catch{return createProfile(now);}if(value?.schemaVersion!==SAVE_SCHEMA_VERSION)return createProfile(now);
  const routes=(Array.isArray(value.routes)?value.routes:[]).map(normalizeRoute).filter(Boolean),manualTrips=Math.max(0,Math.floor(value.manualTrips||0));
  return{schemaVersion:SAVE_SCHEMA_VERSION,sparks:Math.max(0,Math.floor(value.sparks||0)),townLevel:routes.filter(item=>item.automated).length,routes,upgrades:unique((Array.isArray(value.upgrades)?value.upgrades:[]).filter(item=>['speed','shield'].includes(item))),totalDeliveries:Math.max(0,Math.floor(value.totalDeliveries||0)),manualTrips,motes:Array.isArray(value.motes)?value.motes.map(point):motesFor(manualTrips),chapter:normalizeChapter(value.chapter),lastSeenAt:Math.max(0,Number(value.lastSeenAt)||Number(now)||0),tutorialSeen:Boolean(value.tutorialSeen)};
}

function createGame(profile=createProfile(),now=Date.now()){
  const base=loadProfile(JSON.stringify(profile),now),awayMs=clamp((Number(now)||0)-base.lastSeenAt,0,OFFLINE_CAP_MS),active=base.chapter.completed?[]:base.routes.filter(route=>route.automated&&!route.broken),offlineCycles=active.map(route=>Math.floor(awayMs/routeInterval(base,route))),offlineEarnings=active.reduce((sum,route,index)=>sum+offlineCycles[index]*routeYield(route),0),offlineDeliveries=offlineCycles.reduce((sum,value)=>sum+value,0),routes=base.routes.map(route=>({...route,progress:0}));
  let state={schemaVersion:SAVE_SCHEMA_VERSION,phase:'title',elapsedMs:0,sparks:base.sparks+offlineEarnings,townLevel:routes.filter(route=>route.automated).length,routes,upgrades:[...base.upgrades],totalDeliveries:base.totalDeliveries+offlineDeliveries,manualTrips:base.manualTrips,motes:copy(base.motes),chapter:normalizeChapter(base.chapter),trace:null,events:[],offlineEarnings,offlineSeconds:Math.floor(awayMs/1000),nextFractureAt:Infinity,celebrated:base.chapter.completed};
  if(automatedCount(state)>=2&&!state.chapter.crisisHandled&&!state.chapter.completed)state.nextFractureAt=TUNING.fractureDelayMs;if(offlineEarnings)state=event(state,'offline_collected',{amount:offlineEarnings,seconds:state.offlineSeconds});return state;
}

function saveProfile(state,now=Date.now()){return JSON.stringify({schemaVersion:SAVE_SCHEMA_VERSION,sparks:Math.floor(state.sparks),townLevel:automatedCount(state),routes:state.routes.map(route=>({...route,progress:0})),upgrades:[...state.upgrades],totalDeliveries:state.totalDeliveries,manualTrips:state.manualTrips,motes:copy(state.motes),chapter:copy(state.chapter),lastSeenAt:Math.max(0,Number(now)||0),tutorialSeen:true});}

const startGame=state=>state.phase==='title'?event({...state,phase:state.chapter.completed?'complete':'playing'},'game_started'):state;

function beginTrace(state,target){if(state.phase!=='playing')return state;const start=BUILDING_BY_ID.heart,p=point(target);if(distance(p,start)>TUNING.traceStartRadius)return event(state,'trace_wrong_start');return event({...state,trace:{points:[p]}},'trace_started');}
function moveTrace(state,target){if(state.phase!=='playing'||!state.trace)return state;const p=point(target),last=state.trace.points.at(-1);return distance(p,last)<.008?state:{...state,trace:{points:[...state.trace.points,p]}};}

function getChapterStage(state){if(state.chapter.completed)return 6;if(!state.routes.find(route=>route.targetId==='bakery')?.automated)return 1;if(!specialRoutes(state).some(route=>route.automated))return 2;if(state.chapter.rushOrders<TUNING.rushGoal||!state.chapter.crisisHandled)return 3;if(automatedCount(state)<3)return 4;return 5;}
function getChapterProgress(state){const stage=getChapterStage(state);return{stage:Math.min(stage,5),completedSteps:stage===6?5:stage-1,totalSteps:5,complete:stage===6};}

function targetCost(state,targetId){if(targetId==='bakery'||targetId==='post')return 0;const other=specialRoutes(state).length;return BUILDING_BY_ID[targetId].cost+other*6;}
function getAvailableTargets(state){const stage=getChapterStage(state),bakeryReady=state.routes.find(route=>route.targetId==='bakery')?.automated;return BUILDINGS.filter(building=>building.id!=='heart'&&((building.id==='bakery')||(bakeryReady&&!building.future)||(building.id==='post'&&stage===5))).map(building=>({...building,cost:targetCost(state,building.id),affordable:state.sparks>=targetCost(state,building.id),route:copy(state.routes.find(route=>route.targetId===building.id)||null)}));}

function nearestTraceTarget(state,end){return getAvailableTargets(state).filter(target=>distance(target,end)<=TUNING.targetRadius).sort((a,b)=>distance(a,end)-distance(b,end))[0]||null;}
function traceTouches(trace,target,radius=.07){return trace.some(item=>distance(item,target)<=radius);}
function sampledPath(points){return [.25,.5,.75].map(ratio=>points[Math.min(points.length-1,Math.floor((points.length-1)*ratio))]);}
function getTrainingMarkers(state){const route=state.routes.find(item=>!item.automated&&item.manualRuns===1);return route?sampledPath(route.points).map((item,index)=>({...item,index,targetId:route.targetId})):[];}
function traceFollowsRoute(trace,route){return sampledPath(route.points).every(marker=>traceTouches(trace,marker,TUNING.trainingRadius));}

function addRushOrders(state,count){
  if(automatedCount(state)<2||state.chapter.completed||count<=0)return state;const before=state.chapter.rushOrders,after=Math.min(TUNING.rushGoal,before+count),chapter={...state.chapter,rushOrders:after};if(after<=before)return state;let next=event({...state,chapter},'rush_order',{amount:after-before,total:after});for(const threshold of [2,4,6])if(before<threshold&&after>=threshold)next=event(next,'rush_milestone',{step:threshold/2,total:threshold});return next;
}

function completeChapter(state){const choice=state.chapter.choice,badges=['market-mender',choice==='bell'?'bell-runner':'moon-guardian'];if(state.chapter.totalMotes>=4)badges.push('butterfly-keeper');const chapter={...state.chapter,completed:true,completedAtMs:state.elapsedMs,badges};return event({...state,chapter,phase:'complete',celebrated:true,trace:null,nextFractureAt:Infinity},'chapter_completed',{badges,choice});}

function endTrace(state){
  if(state.phase!=='playing'||!state.trace)return state;const trace=state.trace.points,end=trace.at(-1),target=nearestTraceTarget(state,end);let next={...state,trace:null};if(!target||trace.length<4)return event(next,'trace_failed',{reason:'target'});
  if(target.id==='post'){if(getChapterStage(next)!==5)return event(next,'trace_failed',{reason:'post_locked'});const missing=FINAL_SEALS.filter(seal=>!traceTouches(trace,seal,TUNING.sealRadius)).map(seal=>seal.id);return missing.length?event(next,'trace_failed',{reason:'final_seals',missing}):completeChapter(event(next,'final_delivery',{targetId:'post'}));}
  let route=next.routes.find(item=>item.targetId===target.id);if(!route){const cost=targetCost(next,target.id);if(next.sparks<cost)return event(next,'trace_failed',{reason:'cost',targetId:target.id,cost});route=normalizeRoute({targetId:target.id,points:trace,manualRuns:0});next={...next,sparks:next.sparks-cost,routes:[...next.routes,route]};next=event(next,'route_opened',{targetId:target.id,cost});}route=next.routes.find(item=>item.targetId===target.id);
  if(route.broken){if(!traceTouches(trace,route.broken.point))return event(next,'trace_failed',{reason:'repair',targetId:target.id});const updated={...route,broken:null,progress:0,deliveries:route.deliveries+1};next={...next,routes:next.routes.map(item=>item.targetId===target.id?updated:item),sparks:next.sparks+routeYield(route),totalDeliveries:next.totalDeliveries+1,chapter:{...next.chapter,crisisHandled:true},nextFractureAt:Infinity};next=addRushOrders(next,1);return event(next,'route_repaired',{targetId:target.id,amount:routeYield(route)});}
  const collected=next.motes.filter(mote=>traceTouches(trace,mote,.045)).length,earned=routeYield(route)+collected,manualTrips=next.manualTrips+1,chapter={...next.chapter,totalMotes:next.chapter.totalMotes+collected};
  if(route.automated){const updated={...route,deliveries:route.deliveries+1,progress:0},rushAmount=next.chapter.choice==='bell'?2:1;next={...next,routes:next.routes.map(item=>item.targetId===target.id?updated:item),sparks:next.sparks+earned,totalDeliveries:next.totalDeliveries+1,manualTrips,motes:motesFor(manualTrips),chapter};next=addRushOrders(next,rushAmount);next=event(next,'express_delivery',{targetId:target.id,amount:earned,rushAmount});if(collected)next=event(next,'mote_collected',{count:collected});return next;}
  if(route.manualRuns===1&&!traceFollowsRoute(trace,route))return event(next,'trace_failed',{reason:'training',targetId:target.id});
  const designing=route.manualRuns===0,manualRuns=route.manualRuns+1,automated=manualRuns>=requiredRuns(target.id),updated={...route,points:designing?trace:route.points,manualRuns,automated,deliveries:route.deliveries+1,progress:0};next={...next,routes:next.routes.map(item=>item.targetId===target.id?updated:item),sparks:next.sparks+earned,totalDeliveries:next.totalDeliveries+1,manualTrips,motes:motesFor(manualTrips),chapter};next=addRushOrders(next,automatedCount(next)>=2?1:0);next=event(next,designing?'route_designed':'training_confirmed',{targetId:target.id,amount:earned,manualRuns});if(collected)next=event(next,'mote_collected',{count:collected});
  if(automated){next={...next,townLevel:automatedCount(next)};next=event(next,'route_automated',{targetId:target.id});const upgrade=BUILDING_BY_ID[target.id].upgrade;if(upgrade&&!next.upgrades.includes(upgrade)){const firstChoice=!next.chapter.choice;next={...next,upgrades:[...next.upgrades,upgrade],chapter:{...next.chapter,choice:next.chapter.choice||target.id}};next=event(next,'upgrade_unlocked',{upgrade,targetId:target.id});if(firstChoice)next=event(next,'growth_chosen',{targetId:target.id});}if(automatedCount(next)===2&&!next.chapter.crisisHandled){next={...next,nextFractureAt:next.elapsedMs+TUNING.fractureDelayMs};next=event(next,'rush_started');}if(automatedCount(next)===3)next=event(next,'relay_ready');}
  return next;
}

function cancelTrace(state){return state.trace?event({...state,trace:null},'trace_cancelled'):state;}

function applyAutomatedDeliveries(state,dt){let next=state;const updated=[];for(const route of next.routes){if(!route.automated||route.broken){updated.push(route);continue;}let progress=route.progress+dt/routeInterval(next,route),deliveries=0;while(progress>=1){progress-=1;deliveries++;}updated.push({...route,progress,deliveries:route.deliveries+deliveries});if(deliveries){const amount=deliveries*routeYield(route);next=event({...next,sparks:next.sparks+amount,totalDeliveries:next.totalDeliveries+deliveries},'auto_delivery',{targetId:route.targetId,amount,count:deliveries});next=addRushOrders(next,deliveries);}}return{...next,routes:updated};}

function getFractureWarning(state){if(state.chapter.completed||state.chapter.crisisHandled)return null;const remainingMs=state.nextFractureAt-state.elapsedMs,route=state.routes.find(item=>item.automated&&!item.broken);return route&&remainingMs>0&&remainingMs<=TUNING.fractureWarningMs?{targetId:route.targetId,remainingMs}:null;}
function fracture(state){if(state.chapter.completed||state.chapter.crisisHandled||state.elapsedMs<state.nextFractureAt)return state;const route=state.routes.find(item=>item.automated&&!item.broken);if(!route)return state;if(state.upgrades.includes('shield')){const routes=state.routes.map(item=>item.targetId===route.targetId?{...item,shieldUsed:true}:item),chapter={...state.chapter,crisisHandled:true};return event({...state,routes,chapter,nextFractureAt:Infinity},'fracture_blocked',{targetId:route.targetId});}const index=Math.max(1,Math.min(route.points.length-2,Math.floor(route.points.length*.58))),broken={point:{...route.points[index]}},routes=state.routes.map(item=>item.targetId===route.targetId?{...item,broken,progress:0}:item);return event({...state,routes,nextFractureAt:Infinity},'route_broken',{targetId:route.targetId});}
function stepGame(state,dtMs=16){if(state.phase!=='playing')return state;const dt=clamp(dtMs,0,TUNING.maxDtMs),advanced={...state,elapsedMs:state.elapsedMs+dt};return fracture(applyAutomatedDeliveries(advanced,dt));}

function getObjective(state){
  const stage=getChapterStage(state),bakery=state.routes.find(route=>route.targetId==='bakery'),broken=state.routes.find(route=>route.broken),warning=getFractureWarning(state),learning=state.routes.find(route=>!route.automated),remaining=BUILDINGS.find(building=>['bell','fountain'].includes(building.id)&&!state.routes.some(route=>route.targetId===building.id));
  if(stage===6)return{title:'1장 완료 · 새벽 긴급 배달 성공',detail:WORLD.chapter.next,targetId:null,complete:true,stage};
  if(broken)return{title:`3/5 ${BUILDING_BY_ID[broken.targetId].name} 실을 붙들어 주세요`,detail:'이 길만 잠시 쉬고 있어요. 빛은 잃지 않습니다. X를 지나 다시 이어 주세요.',targetId:broken.targetId,danger:true,stage};
  if(warning)return{title:`3/5 ${BUILDING_BY_ID[warning.targetId].name} 실이 느슨해져요`,detail:`${Math.ceil(warning.remainingMs/1000)}초 뒤 이 주민만 잠시 쉬어요. 현재 배달을 마치거나 돌볼 준비를 하세요.`,targetId:warning.targetId,warning:true,stage};
  if(stage===1){if(!bakery)return{title:'1/5 달빵집 길 설계',detail:'짧은 길은 자동이 빠르고, 시간나비 우회는 지금 빛을 더 줍니다.',targetId:'bakery',stage};return{title:'1/5 기억점 확인 운행',detail:'처음 설계한 길의 빛나는 기억점 3개를 따라 달빵집까지 가르치세요.',targetId:'bakery',training:true,stage};}
  if(stage===2){if(learning)return{title:`2/5 ${BUILDING_BY_ID[learning.targetId].name} 확인 운행`,detail:'기억점 3개를 따라가면 선택한 성장 효과가 켜집니다.',targetId:learning.targetId,training:true,stage};return{title:'2/5 첫 성장 선택',detail:'종탑: 직접 특급 +2·직접 돌봄 · 분수: 직접 +1·자동 보호. 먼저 연 길은 빛 6.',targetId:null,stage};}
  if(stage===3){const handled=state.chapter.crisisHandled?'완료':'0/1',orders=`${state.chapter.rushOrders}/${TUNING.rushGoal}`,letter=Math.floor(state.chapter.rushOrders/2),choiceRule=state.chapter.choice==='bell'?'종탑 특급: 직접 운행 +2 · 느슨한 길은 직접 돌봄':'분수 안전: 직접 운행 +1 · 느슨한 길 자동 보호';if(learning)return{title:`3/5 편지 준비 ${letter}/3 · 주문 ${orders}`,detail:`${choiceRule}. ${BUILDING_BY_ID[learning.targetId].name} 확인도 주문 +1입니다.`,targetId:learning.targetId,training:true,stage};return{title:`3/5 야시장 편지 준비 ${letter}/3`,detail:`주문 ${orders} · ${choiceRule}. ${remaining?.name||'기존 길'}도 지금 가르칠 수 있어요.`,targetId:remaining?.id||null,stage};}
  if(stage===4){if(learning)return{title:`4/5 ${BUILDING_BY_ID[learning.targetId].name} 확인 운행`,detail:'마지막 자동 길을 완성하면 우체국 중계 봉인 3개가 켜집니다.',targetId:learning.targetId,training:true,stage};return{title:'4/5 마지막 시설 복구',detail:`${remaining?.name||'남은 시설'} 길을 설계하고 확인 운행해 세 자동 길을 완성하세요.`,targetId:remaining?.id||null,stage};}
  return{title:'5/5 새벽 우체국 긴급 배달',detail:'시계심장에서 빵·종·물결 봉인 3개를 모두 지나 우체국까지 한 획으로 이으세요.',targetId:'post',final:true,stage};
}

function getCourierPositions(state){return state.routes.filter(route=>route.automated&&!route.broken).map(route=>{const scaled=route.progress*(route.points.length-1),index=Math.min(route.points.length-2,Math.floor(scaled)),ratio=scaled-index,a=route.points[index],b=route.points[index+1];return{targetId:route.targetId,x:a.x+(b.x-a.x)*ratio,y:a.y+(b.y-a.y)*ratio};});}
function getSnapshot(state){return copy({...state,chapterStage:getChapterStage(state),chapterProgress:getChapterProgress(state),availableTargets:getAvailableTargets(state),objective:getObjective(state),fractureWarning:getFractureWarning(state),trainingMarkers:getTrainingMarkers(state),finalSeals:getChapterStage(state)===5?FINAL_SEALS:[],couriers:getCourierPositions(state),intervalMs:routeInterval(state),routeIntervals:Object.fromEntries(state.routes.map(route=>[route.targetId,routeInterval(state,route)]))});}

return {SAVE_SCHEMA_VERSION,OFFLINE_CAP_MS,TUNING,createProfile,loadProfile,createGame,saveProfile,startGame,beginTrace,moveTrace,getChapterStage,getChapterProgress,getAvailableTargets,getTrainingMarkers,endTrace,cancelTrace,getFractureWarning,stepGame,getObjective,getCourierPositions,getSnapshot};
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

const createAudioManager = options => new AudioManager(options);

return {AudioManager,createAudioManager};
})();

const app=document.querySelector('#app'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
const SAVE_KEY='moment-menders-chapter-v1',SETTINGS_KEY='moment-menders-settings';
const defaults={music:true,sfx:true,vibration:true};
const readSettings=()=>{try{return{...defaults,...JSON.parse(localStorage.getItem(SETTINGS_KEY))};}catch{return{...defaults};}};
const settings=readSettings(),audio=createAudioManager({musicEnabled:settings.music,sfxEnabled:settings.sfx});
const background=new Image();background.src=`./assets/art/${WORLD.background}`;
const portraits=Object.fromEntries(['pio','nuri','moa','resident-silhouette'].map(name=>{const image=new Image();image.src=`./assets/art/${name}.svg`;return[name,image];}));

function readProfile(){try{return loadProfile(localStorage.getItem(SAVE_KEY),Date.now());}catch{return createProfile();}}
let state=createGame(readProfile(),Date.now()),previous=performance.now(),frame=0,autoLoop=true,lastEventCount=0,saveAccumulator=0,toastUntil=0,restorationBeat={until:0,targetId:null};

const buildingById=id=>BUILDINGS.find(item=>item.id===id);
const routeByTarget=id=>state.routes.find(item=>item.targetId===id);
const portraitFor=id=>id==='bakery'?'nuri':id==='fountain'?'moa':id==='bell'?'resident-silhouette':'pio';

function template(){
  app.innerHTML=`<section class="game-shell">
    <header class="hud">
      <div class="brand"><small>MOMENT MENDERS · CHAPTER 1</small><strong>새벽 긴급 배달</strong><span id="growth-label">진행 0/5</span></div>
      <div class="resource"><i>✦</i><span><b id="sparks">0</b><small>시간빛</small></span></div>
      <div class="automation"><b id="auto-count">0</b><small>자동 길</small></div>
    </header>
    <div class="stage-wrap" id="stage">
      <canvas id="game-canvas" aria-label="세 자동 길을 가르치고 중계 봉인을 이어 새벽 우체국 긴급 배달을 완수하는 성장 게임"></canvas>
      <div class="objective" id="objective"><em>최종 목표 · 우체국 긴급 배달</em><b></b><span></span></div>
      <div class="toast" id="toast"></div>
      <div class="story" id="story"><img alt="주민 반응"><span></span></div>
      <div class="overlay" id="overlay"></div>
    </div>
    <footer>
      <div class="growth-track"><span id="growth-nodes"><i>1</i><i>2</i><i>3</i><i>4</i><i>5</i></span><b id="growth-fill"></b></div>
      <div class="footer-row"><span id="hint">● 시계심장에서 시작해 건물까지 한 번에 그으세요</span><button id="music" aria-label="음악 켜기 또는 끄기">${settings.music?'♫':'♩'}</button><button id="sound" aria-label="효과음 켜기 또는 끄기">${settings.sfx?'🔊':'🔇'}</button><button id="reset" aria-label="시장 새로 시작">↺</button></div>
    </footer>
  </section>`;
  document.querySelector('#game-canvas').replaceWith(canvas);canvas.id='game-canvas';wireInput();wireButtons();resize();renderOverlay();updateHud();draw();frame=requestAnimationFrame(loop);
}

function persist(){try{localStorage.setItem(SAVE_KEY,saveProfile(state,Date.now()));}catch{}}

function wireInput(){
  const getPoint=event=>{const box=canvas.getBoundingClientRect();return{x:(event.clientX-box.left)/box.width,y:(event.clientY-box.top)/box.height};};
  canvas.onpointerdown=event=>{if(state.phase!=='playing')return;event.preventDefault();void audio.unlock();canvas.setPointerCapture?.(event.pointerId);state=beginTrace(state,getPoint(event));handleEvents();draw();};
  canvas.onpointermove=event=>{if(state.phase==='playing'&&state.trace){state=moveTrace(state,getPoint(event));draw();}};
  canvas.onpointerup=event=>{if(!state.trace)return;state=moveTrace(state,getPoint(event));state=endTrace(state);handleEvents();persist();updateHud();draw();};
  canvas.onpointercancel=()=>{state=cancelTrace(state);draw();};canvas.onlostpointercapture=canvas.onpointercancel;
}

function wireButtons(){
  document.querySelector('#music').onclick=()=>toggle('music','♫','♩');document.querySelector('#sound').onclick=()=>toggle('sfx','🔊','🔇');
  document.querySelector('#reset').onclick=()=>showReset();
}

function toggle(key,on,off){settings[key]=!settings[key];audio.setEnabled({musicEnabled:settings.music,sfxEnabled:settings.sfx});localStorage.setItem(SETTINGS_KEY,JSON.stringify(settings));document.querySelector(key==='music'?'#music':'#sound').textContent=settings[key]?on:off;}

function renderOverlay(){
  const overlay=document.querySelector('#overlay');
  if(state.phase==='complete'){renderClearOverlay(overlay);return;}
  if(state.phase!=='title'){overlay.innerHTML='';return;}
  const returning=state.routes.length>0,offline=state.offlineEarnings?`<div class="offline"><b>주민들이 ${state.offlineSeconds}초 동안 길을 지켰어요</b><span>자동 운행으로 시간빛 +${state.offlineEarnings}</span></div>`:'';
  const progress=getChapterProgress(state);
  overlay.innerHTML=`<div class="panel"><span class="eyebrow">CHAPTER 1 · DAWN DELIVERY</span><h1>${returning?'긴급 배달을 이어서':'새벽이 오기 전<br>우체국을 깨워 주세요'}</h1><div class="chapter-goal"><b>이번 장의 끝</b><span>${WORLD.chapter.goal}</span><strong>${progress.completedSteps}/5 단계</strong></div><p>길을 설계하고, 기억점을 따라 주민에게 가르치세요. 세 자동 길의 봉인을 한 획으로 잇는 순간 1장이 끝납니다.</p>${offline}<div class="promise"><span><i>1</i><b>길 설계</b><small>빠른 길과 나비 우회 선택</small></span><span><i>2</i><b>자동화·위기</b><small>주문과 균열을 함께 처리</small></span><span><i>3</i><b>최종 배달</b><small>봉인 3개를 이어 우체국으로</small></span></div><button class="primary" id="start">${state.chapter.completed?'1장 결과 보기':returning?'긴급 배달 계속하기':'1장 시작하기'}</button><small>완료 조건: 달빵집 → 성장 선택 → 러시 → 세 자동 길 → 우체국</small></div>`;
  overlay.querySelector('#start').onclick=()=>{void audio.unlock();audio.setScene('lantern-market');state=startGame(state);lastEventCount=state.events.length-1;if(state.phase==='complete'){renderOverlay();return;}overlay.innerHTML='';flash('1/5 달빵집 길부터 설계하세요','guide');showStory('pio','피오: 누리가 모아에게 쓴 생일 초대장이에요. 새벽 첫차 전에 보내요!');updateHud();};
}

function renderClearOverlay(overlay){
  const choice=state.chapter.choice==='bell'?'종탑 · 모든 주문 25% 가속':'달빛 분수 · 첫 균열 자동 방어',badgeNames={'market-mender':'야시장 수선사','bell-runner':'종빛 배달단','moon-guardian':'달빛 수호단','butterfly-keeper':'시간나비 친구'};
  overlay.innerHTML=`<div class="panel clear-panel"><span class="eyebrow">CHAPTER CLEAR</span><h1>1장 완료<br>모아의 초대장 출발!</h1><p>누리가 쓴 생일 초대장이 새벽 첫차에 올랐습니다. 역전에서 기다리는 모아에게, 당신이 가르친 세 길의 빛이 함께 갑니다.</p><div class="clear-stats"><span><b>3</b><small>가르친 자동 길</small></span><span><b>${state.chapter.rushOrders}</b><small>준비한 주문</small></span><span><b>${state.chapter.totalMotes}</b><small>시간나비</small></span></div><div class="choice-recap"><b>내가 먼저 고른 성장</b><span>${choice}</span></div><div class="badge-list">${state.chapter.badges.map(id=>`<span>✦ ${badgeNames[id]||id}</span>`).join('')}</div><div class="next-chapter"><b>초대장이 도착한 뒤</b><span>${WORLD.chapter.next}</span></div><button class="primary" id="view-market">완성한 야시장 보기</button><button id="replay">1장 다시 하기</button></div>`;
  overlay.querySelector('#view-market').onclick=()=>{overlay.innerHTML='';};overlay.querySelector('#replay').onclick=()=>restartChapter();
}

function restartChapter(){localStorage.removeItem(SAVE_KEY);state=createGame(createProfile(),Date.now());lastEventCount=0;renderOverlay();updateHud();draw();}

function showReset(){
  const overlay=document.querySelector('#overlay');overlay.innerHTML=`<div class="panel compact"><h2>시장을 처음부터 키울까요?</h2><p>지금 만든 경로와 시간빛이 초기화됩니다.</p><div class="actions"><button id="cancel-reset">계속하기</button><button class="danger-button" id="confirm-reset">새로 시작</button></div></div>`;
  overlay.querySelector('#cancel-reset').onclick=()=>{renderOverlay();};overlay.querySelector('#confirm-reset').onclick=()=>restartChapter();
}

const eventCopy={
  trace_wrong_start:['시계심장에서 실을 잡아 주세요','warning'],trace_failed:['목표 경로를 다시 확인해 주세요','warning'],
  route_designed:['길 설계 완료 · 이제 기억점 3개를 따라 확인하세요','success'],training_confirmed:['확인 운행 성공 · 주민이 길을 배웠어요','success'],route_automated:['자동 길 완성 · 주민이 같은 궤적을 달립니다!','automation'],express_delivery:['직접 긴급 운행 · 편지 주문 즉시 처리','success'],
  mote_collected:['시간나비 회수 · 굽은 길의 보너스 시간빛!','success'],
  auto_delivery:['자동 주문 처리 · 편지 준비 진행','auto'],rush_started:['야시장 주문 시작 · 길을 가르치며 초대장을 준비해요','upgrade'],rush_milestone:['야시장 등불과 초대장이 한 단계 준비됐어요','automation'],route_broken:['길 하나가 잠시 쉬어요 · 빛은 잃지 않아요','warning'],route_repaired:['실을 돌봤어요 · 주민과 등불이 다시 움직여요','success'],
  fracture_blocked:['달빛 분수가 균열을 자동 방어했어요','shield'],upgrade_unlocked:['선택한 성장 효과가 러시에 적용됩니다','upgrade'],relay_ready:['세 중계 봉인 점등 · 우체국 준비 완료!','finale'],final_delivery:['긴급 편지가 새벽으로 출발합니다!','finale'],chapter_completed:['1장 완료 · 새벽 긴급 배달 성공!','finale']
};

function handleEvents(){
  const events=state.events.slice(lastEventCount);lastEventCount=state.events.length;
  for(const item of events){
    audio.playDistrictEvent?.(item.type,{...item,district:'market'});
    let copy=eventCopy[item.type];if(item.type==='express_delivery')copy=[`직접 운행 · 주문 +${item.rushAmount||1}`,'success'];if(item.type==='trace_failed'&&item.reason==='training')copy=['기억점 3개를 모두 지나 처음 설계한 길을 따라가세요','warning'];if(item.type==='trace_failed'&&item.reason==='final_seals')copy=[`중계 봉인 ${item.missing.length}개가 남았습니다`,'warning'];if(copy&&(item.type!=='auto_delivery'||performance.now()>toastUntil))flash(copy[0],copy[1]);
    if(['route_designed','training_confirmed','route_automated','rush_started','rush_milestone','route_broken','route_repaired','fracture_blocked','upgrade_unlocked','relay_ready','chapter_completed'].includes(item.type))react(item);
    if(['route_automated','rush_started','route_broken','route_repaired','upgrade_unlocked','relay_ready','chapter_completed'].includes(item.type))navigator.vibrate?.(settings.vibration?[20,35,20]:0);
    if(['route_repaired','fracture_blocked'].includes(item.type))restorationBeat={until:performance.now()+1800,targetId:item.targetId};if(item.type==='chapter_completed'){persist();setTimeout(()=>renderOverlay(),700);}
  }
  updateHud();
}

function react(item){
  const building=buildingById(item.targetId),name=building?.name||'시장';
  if(item.type==='route_designed')showStory(portraitFor(item.targetId),`${building?.resident||'주민'}: 좋아요! 빛나는 기억점을 따라 한 번만 가르쳐 주세요.`);
  if(item.type==='training_confirmed')showStory(portraitFor(item.targetId),`${building?.resident||'주민'}: 기억점 세 곳을 모두 배웠어요!`);
  if(item.type==='route_automated')showStory(portraitFor(item.targetId),`${building.resident}: 이제 이 길은 제가 달릴게요. 다음 건물을 부탁해요!`);
  if(item.type==='rush_started')showStory('pio','피오: 주문을 나르는 동안 초대장도 준비해요. 새 길을 가르쳐도 좋아요!');
  if(item.type==='rush_milestone'&&item.step===1)showStory('nuri','누리: 달빵 향을 편지에 담았어요. 모아가 금방 알아볼 거예요.');
  if(item.type==='rush_milestone'&&item.step===2)showStory('resident-silhouette','종지기: 새벽 첫차 시간에 맞춰 종빛 도장을 찍었어요.');
  if(item.type==='rush_milestone'&&item.step===3)showStory('pio','피오: 초대장 준비 완료! 이제 세 길의 봉인만 모으면 돼요.');
  if(item.type==='route_broken')showStory('pio','피오: 이 길만 잠시 쉬고 있어요. 잃는 건 없으니 천천히 실을 붙들어 주세요.');
  if(item.type==='route_repaired')showStory('pio','피오: 고마워요! 주민과 등불이 다시 따뜻하게 움직여요.');
  if(item.type==='upgrade_unlocked')showStory(portraitFor(item.targetId),item.upgrade==='speed'?'종지기: 종소리에 맞춰 모든 주민이 더 빨리 달려요!':'모아: 달빛 물결이 경로마다 첫 균열을 감싸요!');
  if(item.type==='fracture_blocked')showStory('moa','모아: 물결 매듭이 한 번은 스스로 길을 지켜 줄 거예요.');
  if(item.type==='relay_ready')showStory('nuri','누리: 세 길의 봉인이 켜졌어요. 모두 이어 우체국으로 보내요!');
  if(item.type==='chapter_completed')showStory('pio','피오: 첫 편지가 출발했어요. 새벽 긴급 배달 성공이에요!');
}

function flash(text,kind='guide'){const toast=document.querySelector('#toast');toast.textContent=text;toast.className=`toast show ${kind}`;toastUntil=performance.now()+1700;setTimeout(()=>{if(performance.now()>=toastUntil)toast.className='toast';},1750);}
function showStory(portrait,text){const story=document.querySelector('#story');story.querySelector('img').src=`./assets/art/${portrait}.svg`;story.querySelector('span').textContent=text;story.classList.add('show');setTimeout(()=>story.classList.remove('show'),3200);}

function updateHud(){
  const objective=getObjective(state),automated=state.routes.filter(route=>route.automated).length,progress=getChapterProgress(state);
  document.querySelector('#sparks').textContent=Math.floor(state.sparks);document.querySelector('#auto-count').textContent=automated;document.querySelector('#growth-label').textContent=`1장 진행 ${progress.completedSteps}/5`;
  document.querySelector('#growth-fill').style.width=`${progress.completedSteps/5*100}%`;[...document.querySelectorAll('#growth-nodes i')].forEach((node,index)=>node.classList.toggle('lit',index<progress.completedSteps));
  const box=document.querySelector('#objective'),letterStep=Math.floor(state.chapter.rushOrders/2);box.querySelector('em').textContent=getChapterStage(state)===3?`모아의 생일 초대장 · 준비 ${letterStep}/3`:'최종 목표 · 모아의 생일 초대장을 우체국으로';box.querySelector('b').textContent=objective.title;box.querySelector('span').textContent=objective.detail;box.classList.toggle('danger',Boolean(objective.danger));
  box.classList.toggle('warning',Boolean(objective.warning));
  document.querySelector('#hint').textContent=objective.danger?'X를 지나 끊긴 건물까지 다시 그으세요':objective.warning?'⚠ 현재 운행을 마칠지 수선을 준비할지 선택하세요':objective.training?'◆ 빛나는 기억점 1→2→3을 따라 확인 운행':objective.final?'★ 봉인 3개를 모두 지나 우체국까지 한 획':'● 시계심장에서 현재 목표까지 한 번에 그으세요';
}

function resize(){const box=canvas.parentElement?.getBoundingClientRect();if(!box)return;const ratio=Math.min(2,devicePixelRatio||1);canvas.width=Math.round(box.width*ratio);canvas.height=Math.round(box.height*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);draw();}

function loop(now){
  const dt=Math.min(80,Math.max(0,now-previous));previous=now;if(state.phase==='playing'){state=stepGame(state,dt);handleEvents();saveAccumulator+=dt;if(saveAccumulator>=1000){saveAccumulator=0;persist();}}draw();if(autoLoop)frame=requestAnimationFrame(loop);
}

function path(points,w,h){ctx.beginPath();points.forEach((p,index)=>index?ctx.lineTo(p.x*w,p.y*h):ctx.moveTo(p.x*w,p.y*h));}
function label(text,x,y,color='#fff'){ctx.font='800 11px Moment,sans-serif';ctx.textAlign='center';const width=Math.max(48,ctx.measureText(text).width+14);ctx.fillStyle='rgba(6,14,29,.9)';ctx.fillRect(x-width/2,y-13,width,20);ctx.fillStyle=color;ctx.fillText(text,x,y+2);}

function draw(){
  const box=canvas.getBoundingClientRect(),w=box.width,h=box.height;if(!w||!h)return;ctx.clearRect(0,0,w,h);drawBackground(w,h);drawRushMilestones(w,h);drawRoutes(w,h);drawMotes(w,h);drawTrainingMarkers(w,h);drawFinalSeals(w,h);drawBuildings(w,h);drawCouriers(w,h);drawRestorationBeat(w,h);drawTrace(w,h);
}

function drawBackground(w,h){
  const level=state.routes.filter(route=>route.automated).length;if(background.complete&&background.naturalWidth){ctx.filter=`saturate(${.55+level*.16}) brightness(${.48+level*.1})`;ctx.drawImage(background,0,0,w,h);ctx.filter='none';}else{const gradient=ctx.createLinearGradient(0,0,0,h);gradient.addColorStop(0,'#334362');gradient.addColorStop(1,'#101427');ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);}ctx.fillStyle=`rgba(7,10,25,${.46-level*.1})`;ctx.fillRect(0,0,w,h);
  if(level){ctx.globalAlpha=.16+level*.07;for(let index=0;index<12+level*5;index++){const x=(index*83+state.elapsedMs*.015)%w,y=(index*137)%h;ctx.fillStyle=index%2?'#ffe28a':'#8beee5';ctx.beginPath();ctx.arc(x,y,1.5+(index%3),0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
}

function drawRushMilestones(w,h){
  const lit=Math.floor(state.chapter.rushOrders/2),spots=[{x:.10,y:.34,color:'#ffd27a'},{x:.88,y:.67,color:'#ffb878'},{x:.63,y:.30,color:'#fff0a0'}];for(let index=0;index<lit;index++){const spot=spots[index],x=spot.x*w,y=spot.y*h,glow=ctx.createRadialGradient(x,y,2,x,y,42);glow.addColorStop(0,`${spot.color}cc`);glow.addColorStop(1,'rgba(255,210,110,0)');ctx.fillStyle=glow;ctx.beginPath();ctx.arc(x,y,42,0,Math.PI*2);ctx.fill();ctx.fillStyle=spot.color;ctx.strokeStyle='#fff0bc';ctx.lineWidth=2;ctx.fillRect(x-7,y-9,14,17);ctx.strokeRect(x-7,y-9,14,17);ctx.beginPath();ctx.moveTo(x-5,y-9);ctx.lineTo(x,y-15);ctx.lineTo(x+5,y-9);ctx.stroke();}}

function drawRestorationBeat(w,h){
  if(performance.now()>=restorationBeat.until)return;const building=buildingById(restorationBeat.targetId);if(!building)return;const ratio=1-(restorationBeat.until-performance.now())/1800,x=building.x*w,y=building.y*h,radius=32+ratio*85;ctx.save();ctx.globalAlpha=1-ratio;ctx.strokeStyle='#fff1a0';ctx.lineWidth=7*(1-ratio)+2;ctx.shadowBlur=22;ctx.shadowColor='#ffe083';ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);ctx.stroke();for(let index=0;index<8;index++){const angle=index*Math.PI/4+ratio,px=x+Math.cos(angle)*radius*.72,py=y+Math.sin(angle)*radius*.72;ctx.fillStyle=index%2?'#8ff0d0':'#ffe083';ctx.beginPath();ctx.arc(px,py,4*(1-ratio)+1,0,Math.PI*2);ctx.fill();}ctx.restore();}

function drawRoutes(w,h){
  const warning=getFractureWarning(state);
  for(const route of state.routes){const warned=warning?.targetId===route.targetId;ctx.save();path(route.points,w,h);ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=route.broken?'rgba(255,91,124,.35)':warned?'rgba(255,177,78,.38)':route.automated?'rgba(105,244,208,.26)':'rgba(255,214,105,.22)';ctx.lineWidth=18;ctx.stroke();path(route.points,w,h);ctx.strokeStyle=route.broken?'#ff6684':warned?'#ffb14e':route.automated?'#91f3d4':'#ffe17c';ctx.lineWidth=route.automated?5:4;if(route.broken||warned)ctx.setLineDash([10,9]);ctx.shadowBlur=route.automated?16:8;ctx.shadowColor=ctx.strokeStyle;ctx.stroke();ctx.setLineDash([]);ctx.shadowBlur=0;
    if(route.broken){const x=route.broken.point.x*w,y=route.broken.point.y*h;ctx.strokeStyle='#ff8b9f';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(x-17,y-17);ctx.lineTo(x+17,y+17);ctx.moveTo(x+17,y-17);ctx.lineTo(x-17,y+17);ctx.stroke();label('길을 붙들어 주세요',x,y-25,'#ffd0d8');}
    if(warned){const middle=route.points[Math.floor(route.points.length*.58)];label(`실이 느슨해져요 ${Math.ceil(warning.remainingMs/1000)}초`,middle.x*w,middle.y*h-25,'#ffe0ad');}
    ctx.restore();}
}

function drawMotes(w,h){const objective=getObjective(state);if(objective.training||objective.final)return;for(const [index,mote] of state.motes.entries()){const x=mote.x*w,y=mote.y*h,pulse=1+Math.sin(state.elapsedMs*.006+index)*.18;ctx.save();ctx.translate(x,y);ctx.scale(pulse,pulse);ctx.shadowBlur=18;ctx.shadowColor='#fff09a';ctx.fillStyle='#fff3a8';ctx.beginPath();ctx.ellipse(-6,0,7,4,-.5,0,Math.PI*2);ctx.ellipse(6,0,7,4,.5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#8ff0d0';ctx.beginPath();ctx.arc(0,0,3,0,Math.PI*2);ctx.fill();ctx.restore();label('+1',x,y-15,'#fff2a0');}}

function drawTrainingMarkers(w,h){for(const marker of getSnapshot(state).trainingMarkers){const x=marker.x*w,y=marker.y*h,pulse=13+Math.sin(state.elapsedMs*.009+marker.index)*3;ctx.save();ctx.shadowBlur=18;ctx.shadowColor='#fff3a0';ctx.fillStyle='#192744';ctx.strokeStyle='#fff1a0';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,pulse,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#fff7c2';ctx.font='900 13px Moment,sans-serif';ctx.textAlign='center';ctx.fillText(String(marker.index+1),x,y+5);ctx.restore();}}

function drawFinalSeals(w,h){for(const [index,seal] of getSnapshot(state).finalSeals.entries()){const x=seal.x*w,y=seal.y*h,pulse=18+Math.sin(state.elapsedMs*.008+index)*3;ctx.save();ctx.shadowBlur=24;ctx.shadowColor=index===0?'#ffd27d':index===1?'#fff1a0':'#8feeff';ctx.fillStyle='rgba(20,34,60,.9)';ctx.strokeStyle=ctx.shadowColor;ctx.lineWidth=5;ctx.beginPath();ctx.arc(x,y,pulse,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#fff';ctx.font='900 14px Moment,sans-serif';ctx.textAlign='center';ctx.fillText(String(index+1),x,y+5);ctx.restore();label(seal.name,x,y-28,index===2?'#aaf4ff':'#fff0a0');}}

function drawBuildings(w,h){
  const available=getAvailableTargets(state),time=state.elapsedMs/1000,snapshot=getSnapshot(state),chapterStage=getChapterStage(state);
  for(const building of BUILDINGS){const x=building.x*w,y=building.y*h,route=routeByTarget(building.id),target=available.find(item=>item.id===building.id),restored=route?.automated,learning=route&&!restored,locked=building.id!=='heart'&&!target,pulse=1+Math.sin(time*4+building.x*7)*.04;ctx.save();ctx.translate(x,y);ctx.scale(pulse,pulse);ctx.globalAlpha=locked?.32:1;
    if(building.kind==='heart')drawHeart(0,0);else if(building.kind==='bakery')drawBakery(0,0,restored);else if(building.kind==='bell')drawBell(0,0,restored);else if(building.kind==='fountain')drawFountain(0,0,restored);else drawPost(0,0);ctx.restore();ctx.globalAlpha=1;
    if(building.id==='heart'){label('여기서 시작',x,y+48,'#fff0a0');continue;}
    const required=building.manualRequired,seconds=route?((snapshot.routeIntervals[building.id]||0)/1000).toFixed(1):0,effect=building.kind==='bell'?' · 특급+2·직접돌봄':building.kind==='fountain'?' · +1·자동보호':'',status=building.future?(chapterStage===5?'최종 목표 · 봉인 3개':state.chapter.completed?'1장 배달 완료':'최종 목표 · 5단계'):locked?'아직 잠김':route?.broken?'길을 돌봐 주세요':restored?`자동 ${seconds}초${effect}`:learning?route.manualRuns===1?'기억점 확인 필요':`길 설계 ${route.manualRuns}/${required}`:building.id==='bakery'?'무료 · 첫 설계':`빛 ${target.cost}${effect}`;label(building.name,x,y+45,restored?'#9bf0cf':building.future&&chapterStage>=5?'#ffe17b':locked?'#8da0b5':'#ffe17b');label(status,x,y+64,route?.broken?'#ffd0d8':restored?'#9bf0cf':target&&!target.affordable?'#ffb078':'#dce8ef');
    if(target&&!route){ctx.strokeStyle=target.affordable?'#ffe27c':'#8a7280';ctx.lineWidth=3;ctx.setLineDash([7,6]);ctx.beginPath();ctx.arc(x,y,43+Math.sin(time*4)*3,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
    if(restored&&portraits[portraitFor(building.id)]?.complete)ctx.drawImage(portraits[portraitFor(building.id)],x+23,y-16,28,28);
  }
}

function drawHeart(x,y){ctx.shadowBlur=22;ctx.shadowColor='#ffe27c';ctx.fillStyle='#fff0a0';ctx.strokeStyle='#fff8d0';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y,25,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#7d5a35';ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fff0a0';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-9);ctx.moveTo(x,y);ctx.lineTo(x+8,y+4);ctx.stroke();ctx.shadowBlur=0;}
function drawBakery(x,y,on){ctx.fillStyle=on?'#ffd789':'#34455a';ctx.strokeStyle=on?'#fff0b0':'#8394a5';ctx.lineWidth=3;ctx.fillRect(x-28,y-18,56,38);ctx.strokeRect(x-28,y-18,56,38);ctx.fillStyle=on?'#ff9b72':'#526174';ctx.beginPath();ctx.moveTo(x-35,y-18);ctx.lineTo(x,y-43);ctx.lineTo(x+35,y-18);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=on?'#fff3b0':'#647386';ctx.beginPath();ctx.arc(x,y+4,11,Math.PI,0);ctx.fill();}
function drawBell(x,y,on){ctx.fillStyle=on?'#ffe384':'#3c4b61';ctx.strokeStyle=on?'#fff3b6':'#7f91a5';ctx.lineWidth=3;ctx.fillRect(x-21,y-27,42,48);ctx.strokeRect(x-21,y-27,42,48);ctx.beginPath();ctx.moveTo(x-28,y-27);ctx.lineTo(x,y-50);ctx.lineTo(x+28,y-27);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=on?'#b16c46':'#59677a';ctx.beginPath();ctx.arc(x,y-8,10,Math.PI,0);ctx.fill();ctx.fillRect(x-2,y-8,4,13);}
function drawFountain(x,y,on){ctx.fillStyle=on?'rgba(121,232,255,.75)':'rgba(62,78,98,.8)';ctx.strokeStyle=on?'#9cf3ff':'#8394a8';ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(x,y+10,34,15,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(x,y+4);ctx.quadraticCurveTo(x-20,y-20,x,y-36);ctx.quadraticCurveTo(x+20,y-20,x,y+4);ctx.fill();ctx.stroke();}
function drawPost(x,y){const ready=getChapterStage(state)>=5;ctx.fillStyle=ready?'#745d82':'#27364b';ctx.strokeStyle=ready?'#ffe08a':'#718197';ctx.lineWidth=3;ctx.fillRect(x-25,y-22,50,43);ctx.strokeRect(x-25,y-22,50,43);ctx.beginPath();ctx.moveTo(x-31,y-22);ctx.lineTo(x,y-43);ctx.lineTo(x+31,y-22);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle=ready?'#fff1b1':'#657589';ctx.fillRect(x-13,y-12,26,18);ctx.strokeRect(x-13,y-12,26,18);ctx.beginPath();ctx.moveTo(x-13,y-12);ctx.lineTo(x,y);ctx.lineTo(x+13,y-12);ctx.stroke();}

function drawCouriers(w,h){const snapshot=getSnapshot(state);for(const courier of snapshot.couriers){const x=courier.x*w,y=courier.y*h;ctx.shadowBlur=16;ctx.shadowColor='#9bf0d0';ctx.fillStyle='#eaffb4';ctx.strokeStyle='#7be9cf';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#183047';ctx.beginPath();ctx.arc(x-3,y-2,1.5,0,Math.PI*2);ctx.arc(x+3,y-2,1.5,0,Math.PI*2);ctx.fill();}}
function drawTrace(w,h){if(!state.trace)return;path(state.trace.points,w,h);ctx.strokeStyle='#fff7c2';ctx.lineWidth=6;ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowBlur=20;ctx.shadowColor='#ffe06b';ctx.stroke();ctx.shadowBlur=0;const end=state.trace.points.at(-1);ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(end.x*w,end.y*h,11,0,Math.PI*2);ctx.stroke();}

template();addEventListener('resize',resize);addEventListener('beforeunload',persist);document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){state=cancelTrace(state);persist();}});
globalThis.__momentMenders={
  getState:()=>state,getSnapshot:()=>getSnapshot(state),getObjective:()=>getObjective(state),getTargets:()=>getAvailableTargets(state),
  pause:()=>{autoLoop=false;cancelAnimationFrame(frame);return state;},step:ms=>{state=stepGame(state,ms);handleEvents();updateHud();draw();return state;},start:()=>{state=startGame(state);renderOverlay();return state;},reset:()=>{state=createGame(createProfile(),Date.now());return state;}
};
