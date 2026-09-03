import {BUILDINGS,BUILDING_BY_ID,FINAL_SEALS,WORLD,DISTRICTS,CONTRACTS} from './scenes.js';
export {BUILDINGS,FINAL_SEALS,WORLD,DISTRICTS,CONTRACTS} from './scenes.js';

export const SAVE_SCHEMA_VERSION=12;
export const OFFLINE_CAP_MS=60000;
export const TUNING=Object.freeze({maxDtMs:80,routeIntervalMs:2400,speedUpgradeMultiplier:.75,fractureDelayMs:5200,fractureWarningMs:2600,targetRadius:.105,traceStartRadius:.13,trainingRadius:.072,sealRadius:.065,rushGoal:6});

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

export function createProfile(now=Date.now()){return{schemaVersion:SAVE_SCHEMA_VERSION,sparks:0,townLevel:0,routes:[],upgrades:[],totalDeliveries:0,manualTrips:0,motes:motesFor(0),chapter:normalizeChapter(),lastSeenAt:Math.max(0,Number(now)||0),tutorialSeen:false};}

export function loadProfile(text,now=Date.now()){
  let value;try{value=JSON.parse(text);}catch{return createProfile(now);}if(value?.schemaVersion!==SAVE_SCHEMA_VERSION)return createProfile(now);
  const routes=(Array.isArray(value.routes)?value.routes:[]).map(normalizeRoute).filter(Boolean),manualTrips=Math.max(0,Math.floor(value.manualTrips||0));
  return{schemaVersion:SAVE_SCHEMA_VERSION,sparks:Math.max(0,Math.floor(value.sparks||0)),townLevel:routes.filter(item=>item.automated).length,routes,upgrades:unique((Array.isArray(value.upgrades)?value.upgrades:[]).filter(item=>['speed','shield'].includes(item))),totalDeliveries:Math.max(0,Math.floor(value.totalDeliveries||0)),manualTrips,motes:Array.isArray(value.motes)?value.motes.map(point):motesFor(manualTrips),chapter:normalizeChapter(value.chapter),lastSeenAt:Math.max(0,Number(value.lastSeenAt)||Number(now)||0),tutorialSeen:Boolean(value.tutorialSeen)};
}

export function createGame(profile=createProfile(),now=Date.now()){
  const base=loadProfile(JSON.stringify(profile),now),awayMs=clamp((Number(now)||0)-base.lastSeenAt,0,OFFLINE_CAP_MS),active=base.chapter.completed?[]:base.routes.filter(route=>route.automated&&!route.broken),offlineCycles=active.map(route=>Math.floor(awayMs/routeInterval(base,route))),offlineEarnings=active.reduce((sum,route,index)=>sum+offlineCycles[index]*routeYield(route),0),offlineDeliveries=offlineCycles.reduce((sum,value)=>sum+value,0),routes=base.routes.map(route=>({...route,progress:0}));
  let state={schemaVersion:SAVE_SCHEMA_VERSION,phase:'title',elapsedMs:0,sparks:base.sparks+offlineEarnings,townLevel:routes.filter(route=>route.automated).length,routes,upgrades:[...base.upgrades],totalDeliveries:base.totalDeliveries+offlineDeliveries,manualTrips:base.manualTrips,motes:copy(base.motes),chapter:normalizeChapter(base.chapter),trace:null,events:[],offlineEarnings,offlineSeconds:Math.floor(awayMs/1000),nextFractureAt:Infinity,celebrated:base.chapter.completed};
  if(automatedCount(state)>=2&&!state.chapter.crisisHandled&&!state.chapter.completed)state.nextFractureAt=TUNING.fractureDelayMs;if(offlineEarnings)state=event(state,'offline_collected',{amount:offlineEarnings,seconds:state.offlineSeconds});return state;
}

export function saveProfile(state,now=Date.now()){return JSON.stringify({schemaVersion:SAVE_SCHEMA_VERSION,sparks:Math.floor(state.sparks),townLevel:automatedCount(state),routes:state.routes.map(route=>({...route,progress:0})),upgrades:[...state.upgrades],totalDeliveries:state.totalDeliveries,manualTrips:state.manualTrips,motes:copy(state.motes),chapter:copy(state.chapter),lastSeenAt:Math.max(0,Number(now)||0),tutorialSeen:true});}

export const startGame=state=>state.phase==='title'?event({...state,phase:state.chapter.completed?'complete':'playing'},'game_started'):state;

export function beginTrace(state,target){if(state.phase!=='playing')return state;const start=BUILDING_BY_ID.heart,p=point(target);if(distance(p,start)>TUNING.traceStartRadius)return event(state,'trace_wrong_start');return event({...state,trace:{points:[p]}},'trace_started');}
export function moveTrace(state,target){if(state.phase!=='playing'||!state.trace)return state;const p=point(target),last=state.trace.points.at(-1);return distance(p,last)<.008?state:{...state,trace:{points:[...state.trace.points,p]}};}

export function getChapterStage(state){if(state.chapter.completed)return 6;if(!state.routes.find(route=>route.targetId==='bakery')?.automated)return 1;if(!specialRoutes(state).some(route=>route.automated))return 2;if(state.chapter.rushOrders<TUNING.rushGoal||!state.chapter.crisisHandled)return 3;if(automatedCount(state)<3)return 4;return 5;}
export function getChapterProgress(state){const stage=getChapterStage(state);return{stage:Math.min(stage,5),completedSteps:stage===6?5:stage-1,totalSteps:5,complete:stage===6};}

function targetCost(state,targetId){if(targetId==='bakery'||targetId==='post')return 0;const other=specialRoutes(state).length;return BUILDING_BY_ID[targetId].cost+other*6;}
export function getAvailableTargets(state){const stage=getChapterStage(state),bakeryReady=state.routes.find(route=>route.targetId==='bakery')?.automated;return BUILDINGS.filter(building=>building.id!=='heart'&&((building.id==='bakery')||(bakeryReady&&!building.future)||(building.id==='post'&&stage===5))).map(building=>({...building,cost:targetCost(state,building.id),affordable:state.sparks>=targetCost(state,building.id),route:copy(state.routes.find(route=>route.targetId===building.id)||null)}));}

function nearestTraceTarget(state,end){return getAvailableTargets(state).filter(target=>distance(target,end)<=TUNING.targetRadius).sort((a,b)=>distance(a,end)-distance(b,end))[0]||null;}
function traceTouches(trace,target,radius=.07){return trace.some(item=>distance(item,target)<=radius);}
function sampledPath(points){return [.25,.5,.75].map(ratio=>points[Math.min(points.length-1,Math.floor((points.length-1)*ratio))]);}
export function getTrainingMarkers(state){const route=state.routes.find(item=>!item.automated&&item.manualRuns===1);return route?sampledPath(route.points).map((item,index)=>({...item,index,targetId:route.targetId})):[];}
function traceFollowsRoute(trace,route){return sampledPath(route.points).every(marker=>traceTouches(trace,marker,TUNING.trainingRadius));}

function addRushOrders(state,count){
  if(automatedCount(state)<2||state.chapter.completed||count<=0)return state;const before=state.chapter.rushOrders,after=Math.min(TUNING.rushGoal,before+count),chapter={...state.chapter,rushOrders:after};if(after<=before)return state;let next=event({...state,chapter},'rush_order',{amount:after-before,total:after});for(const threshold of [2,4,6])if(before<threshold&&after>=threshold)next=event(next,'rush_milestone',{step:threshold/2,total:threshold});return next;
}

function completeChapter(state){const choice=state.chapter.choice,badges=['market-mender',choice==='bell'?'bell-runner':'moon-guardian'];if(state.chapter.totalMotes>=4)badges.push('butterfly-keeper');const chapter={...state.chapter,completed:true,completedAtMs:state.elapsedMs,badges};return event({...state,chapter,phase:'complete',celebrated:true,trace:null,nextFractureAt:Infinity},'chapter_completed',{badges,choice});}

export function endTrace(state){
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

export function cancelTrace(state){return state.trace?event({...state,trace:null},'trace_cancelled'):state;}

function applyAutomatedDeliveries(state,dt){let next=state;const updated=[];for(const route of next.routes){if(!route.automated||route.broken){updated.push(route);continue;}let progress=route.progress+dt/routeInterval(next,route),deliveries=0;while(progress>=1){progress-=1;deliveries++;}updated.push({...route,progress,deliveries:route.deliveries+deliveries});if(deliveries){const amount=deliveries*routeYield(route);next=event({...next,sparks:next.sparks+amount,totalDeliveries:next.totalDeliveries+deliveries},'auto_delivery',{targetId:route.targetId,amount,count:deliveries});next=addRushOrders(next,deliveries);}}return{...next,routes:updated};}

export function getFractureWarning(state){if(state.chapter.completed||state.chapter.crisisHandled)return null;const remainingMs=state.nextFractureAt-state.elapsedMs,route=state.routes.find(item=>item.automated&&!item.broken);return route&&remainingMs>0&&remainingMs<=TUNING.fractureWarningMs?{targetId:route.targetId,remainingMs}:null;}
function fracture(state){if(state.chapter.completed||state.chapter.crisisHandled||state.elapsedMs<state.nextFractureAt)return state;const route=state.routes.find(item=>item.automated&&!item.broken);if(!route)return state;if(state.upgrades.includes('shield')){const routes=state.routes.map(item=>item.targetId===route.targetId?{...item,shieldUsed:true}:item),chapter={...state.chapter,crisisHandled:true};return event({...state,routes,chapter,nextFractureAt:Infinity},'fracture_blocked',{targetId:route.targetId});}const index=Math.max(1,Math.min(route.points.length-2,Math.floor(route.points.length*.58))),broken={point:{...route.points[index]}},routes=state.routes.map(item=>item.targetId===route.targetId?{...item,broken,progress:0}:item);return event({...state,routes,nextFractureAt:Infinity},'route_broken',{targetId:route.targetId});}
export function stepGame(state,dtMs=16){if(state.phase!=='playing')return state;const dt=clamp(dtMs,0,TUNING.maxDtMs),advanced={...state,elapsedMs:state.elapsedMs+dt};return fracture(applyAutomatedDeliveries(advanced,dt));}

export function getObjective(state){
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

export function getCourierPositions(state){return state.routes.filter(route=>route.automated&&!route.broken).map(route=>{const scaled=route.progress*(route.points.length-1),index=Math.min(route.points.length-2,Math.floor(scaled)),ratio=scaled-index,a=route.points[index],b=route.points[index+1];return{targetId:route.targetId,x:a.x+(b.x-a.x)*ratio,y:a.y+(b.y-a.y)*ratio};});}
export function getSnapshot(state){return copy({...state,chapterStage:getChapterStage(state),chapterProgress:getChapterProgress(state),availableTargets:getAvailableTargets(state),objective:getObjective(state),fractureWarning:getFractureWarning(state),trainingMarkers:getTrainingMarkers(state),finalSeals:getChapterStage(state)===5?FINAL_SEALS:[],couriers:getCourierPositions(state),intervalMs:routeInterval(state),routeIntervals:Object.fromEntries(state.routes.map(route=>[route.targetId,routeInterval(state,route)]))});}
