import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILDINGS,FINAL_SEALS,OFFLINE_CAP_MS,SAVE_SCHEMA_VERSION,TUNING,beginTrace,createGame,createProfile,endTrace,getAvailableTargets,getChapterStage,getFractureWarning,getObjective,getSnapshot,loadProfile,moveTrace,saveProfile,startGame,stepGame} from '../src/game.js';

const target=id=>BUILDINGS.find(item=>item.id===id);
const interpolate=(from,to,count=14)=>Array.from({length:count},(_,index)=>({x:from.x+(to.x-from.x)*(index+1)/count,y:from.y+(to.y-from.y)*(index+1)/count}));
function draw(state,targetId,via=[]){const heart=target('heart'),end=target(targetId);state=beginTrace(state,heart);let cursor=heart;for(const stop of [...via,end])for(const p of interpolate(cursor,stop)){state=moveTrace(state,p);cursor=p;}return endTrace(state);}
function teach(state,targetId,via=[]){state=draw(state,targetId,via);return draw(state,targetId,via);}
function tick(state,ms,dt=80){for(let elapsed=0;elapsed<ms;elapsed+=dt)state=stepGame(state,Math.min(dt,ms-elapsed));return state;}
function prepareChoice(){let state=startGame(createGame(createProfile(0),0));state=teach(state,'bakery');state=draw(state,'bakery');return state;}
function prepareRush(choice='bell'){let state=prepareChoice();state=teach(state,choice);return state;}

test('schema v12는 챕터 목표와 경로를 저장하고 이전 스키마는 새 1장으로 시작한다',()=>{
  let state=prepareRush();state=draw(state,'bakery');const profile=loadProfile(saveProfile(state,4000),4000);assert.equal(profile.schemaVersion,SAVE_SCHEMA_VERSION);assert.equal(profile.routes.length,2);assert.equal(profile.chapter.choice,'bell');assert.ok(profile.chapter.rushOrders>0);assert.equal(loadProfile('{"schemaVersion":11}',4000).routes.length,0);
});

test('첫 운행은 경로를 잠그고 둘째 운행은 기억점 세 개를 따라야 자동화된다',()=>{
  let state=startGame(createGame(createProfile(0),0));const bend={x:.72,y:.72};state=draw(state,'bakery',[bend]);const designed=[...state.routes[0].points];assert.equal(state.routes[0].manualRuns,1);assert.equal(getSnapshot(state).trainingMarkers.length,3);state=draw(state,'bakery');assert.equal(state.routes[0].automated,false);assert.equal(state.events.at(-1).reason,'training');state=draw(state,'bakery',[bend]);assert.equal(state.routes[0].automated,true);assert.deepEqual(state.routes[0].points,designed);assert.match(getObjective(state).title,/2\/5/);
});

test('나비 우회는 즉시 빛을 주고 잠긴 설계 경로의 자동 주기를 늦춘다',()=>{
  let direct=startGame(createGame(createProfile(0),0));direct=teach(direct,'bakery');let detour=startGame(createGame(createProfile(0),0));const motes=[...detour.motes];detour=teach(detour,'bakery',motes);assert.ok(detour.chapter.totalMotes>=1);assert.ok(detour.sparks>direct.sparks);assert.ok(getSnapshot(detour).routeIntervals.bakery>getSnapshot(direct).routeIntervals.bakery);
});

test('두 번째 자동 길 뒤 러시 주문은 자동 대기 없이 직접 운행과 새 길 학습으로 오른다',()=>{
  let state=prepareRush('bell');const start=state.chapter.rushOrders;state=draw(state,'bakery');assert.equal(state.chapter.rushOrders,start+2);assert.equal(state.events.findLast(item=>item.type==='express_delivery').rushAmount,2);assert.ok(state.events.some(item=>item.type==='rush_milestone'&&item.step===1));assert.match(getObjective(state).detail,/종탑 특급.*\+2/);while(state.sparks<12)state=draw(state,'bell');state=draw(state,'fountain');assert.ok(state.chapter.rushOrders>=start+2);assert.equal(state.routes.find(route=>route.targetId==='fountain').manualRuns,1);
});

test('종탑은 직접 특급 +2와 수동 돌봄, 분수는 직접 +1과 자동 보호로 행동 비용이 다르다',()=>{
  let bell=prepareRush('bell');assert.equal(bell.chapter.choice,'bell');assert.ok(getSnapshot(bell).intervalMs<TUNING.routeIntervalMs);const bellBefore=bell.chapter.rushOrders;bell=draw(bell,'bakery');assert.equal(bell.chapter.rushOrders,bellBefore+2);
  let fountain=prepareRush('fountain');assert.equal(fountain.chapter.choice,'fountain');const fountainBefore=fountain.chapter.rushOrders;fountain=draw(fountain,'bakery');assert.equal(fountain.chapter.rushOrders,fountainBefore+1);assert.match(getObjective(fountain).detail,/분수 안전.*\+1/);fountain=tick(fountain,TUNING.fractureDelayMs+80);assert.equal(fountain.chapter.crisisHandled,true);assert.equal(fountain.routes.some(route=>route.broken),false);assert.equal(fountain.nextFractureAt,Infinity);assert.ok(fountain.events.some(item=>item.type==='fracture_blocked'));
});

test('종탑 경로의 균열은 예고되고 한 번 수선하면 다시 반복되지 않는다',()=>{
  let state=prepareRush('bell');state=tick(state,TUNING.fractureDelayMs-TUNING.fractureWarningMs+80);assert.ok(getFractureWarning(state));assert.match(getObjective(state).title,/느슨/);state=tick(state,TUNING.fractureWarningMs);const broken=state.routes.find(route=>route.broken);assert.ok(broken);state=draw(state,broken.targetId,[broken.broken.point]);assert.equal(state.chapter.crisisHandled,true);assert.equal(state.routes.some(route=>route.broken),false);const breaks=state.events.filter(item=>item.type==='route_broken').length;state=tick(state,30000);assert.equal(state.events.filter(item=>item.type==='route_broken').length,breaks);
});

test('우체국은 세 자동 길과 러시 완료 뒤 봉인 세 개를 모두 지나야 챕터를 끝낸다',()=>{
  let state=prepareRush('fountain');state=tick(state,TUNING.fractureDelayMs+80);while(state.chapter.rushOrders<TUNING.rushGoal)state=draw(state,'bakery');while(state.sparks<12)state=draw(state,'bakery');state=teach(state,'bell');assert.equal(getChapterStage(state),5);assert.equal(getAvailableTargets(state).some(item=>item.id==='post'),true);state=draw(state,'post');assert.equal(state.phase,'playing');assert.equal(state.events.at(-1).reason,'final_seals');state=draw(state,'post',FINAL_SEALS);assert.equal(state.phase,'complete');assert.equal(state.chapter.completed,true);assert.equal(getChapterStage(state),6);assert.match(getObjective(state).title,/1장 완료/);assert.ok(state.chapter.badges.includes('market-mender'));const elapsed=state.elapsedMs;state=tick(state,10000);assert.equal(state.elapsedMs,elapsed);
});

test('오프라인 생산은 미완료 자동 경로만 최대 60초 정산하고 완료 뒤에는 멈춘다',()=>{
  let state=prepareRush('bell');const profile=JSON.parse(saveProfile(state,1000)),restored=createGame(profile,1000+OFFLINE_CAP_MS*3);assert.equal(restored.offlineSeconds,60);assert.ok(restored.offlineEarnings>0);profile.chapter.completed=true;const complete=createGame(profile,1000+OFFLINE_CAP_MS*3);assert.equal(complete.offlineEarnings,0);
});

test('챕터 진행은 1단계 목표에서 시작해 명시적 5단계 피날레로 이동한다',()=>{
  let state=startGame(createGame(createProfile(0),0));assert.equal(getChapterStage(state),1);assert.match(getObjective(state).detail,/짧은 길/);state=teach(state,'bakery');assert.equal(getChapterStage(state),2);assert.match(getObjective(state).detail,/종탑.*\+2.*분수.*\+1/);state=draw(state,'bakery');state=teach(state,'fountain');assert.equal(getChapterStage(state),3);assert.match(getObjective(state).title,/3\/5/);
});
