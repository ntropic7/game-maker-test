import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTIES, LAYOUTS, RUN_DURATION_MS, TUNING, createProfile, createRun, createRunForProfile, startRun, stepRun, chooseUpgrade,
  getLayout, getAvailableResidents, getActiveHazards, getUpgradeOffers, hazardPosition, hazardSample,
  setDifficulty, setThreadTarget, stopThread, resultGrade, recordRunProfile, saveProfile, loadProfile
} from '../src/game.js';

function moveTo(state,target) {
  for(let index=0;index<180&&state.phase==='running'&&!state.restoredIds.includes(target.id);index++)state=stepRun(state,{dtMs:50,target,inputActive:true});
  return stopThread(state);
}

function moveToShard(state) {
  for(let index=0;index<180&&state.phase==='running'&&state.activeShard;index++)state=stepRun(state,{dtMs:50,target:state.activeShard,inputActive:true});
  return stopThread(state);
}

function finishLayout(seed,upgrade='wide',difficulty='standard',collectStars=false) {
  let state=startRun(createRun(seed,difficulty));
  for(let wave=1;wave<=3;wave++){
    const targets=getLayout(state).residents.filter(item=>item.wave===wave);
    state=moveTo(state,targets[0]);if(collectStars)state=moveToShard(state);state=moveTo(state,targets[1]);
    if(state.phase==='upgrade')state=chooseUpgrade(state,upgrade);
  }
  while(state.phase==='finale')state=stepRun(state,{dtMs:80});
  return state;
}

test('세 구역은 2-2-2 파동과 서로 다른 동선·배경을 제공한다',()=>{
  assert.equal(LAYOUTS.length,3); assert.equal(new Set(LAYOUTS.map(item=>item.background)).size,3);
  for(const layout of LAYOUTS)assert.deepEqual([1,2,3].map(wave=>layout.residents.filter(item=>item.wave===wave).length),[2,2,2]);
  assert.equal(new Set(LAYOUTS.map(item=>item.residents.map(r=>`${r.x},${r.y}`).join('|'))).size,3);
  assert.deepEqual(LAYOUTS.map(item=>item.hazards[0].motion),['orbit','pulse','sweep']);
  for(const layout of LAYOUTS)assert.deepEqual(layout.shards.map(item=>item.wave),[1,2,3]);
});

test('모든 구조 목표는 세 난이도의 활성 균열이 지나가도 안전하게 실을 둘 자리가 남는다',()=>{
  for(const difficulty of Object.keys(DIFFICULTIES))for(const layout of LAYOUTS)for(const target of layout.residents)for(const hazard of layout.hazards.slice(0,target.wave)){
    let margin=Infinity;for(let time=0;time<=DIFFICULTIES[difficulty].durationMs;time+=100){const sample=hazardSample(hazard,time,difficulty);if(sample.active)margin=Math.min(margin,Math.hypot(target.x-sample.x,target.y-sample.y)-sample.radius);}
    assert.ok(margin+TUNING.baseRescueRadius>.026,`${difficulty}/${layout.id}/${target.id}/${hazard.id}`);
  }
});

test('세 위험 문법은 시간 기반으로 결정되며 피해 전 예고 구간이 있다',()=>{
  for(const layout of LAYOUTS)for(const hazard of layout.hazards){
    assert.deepEqual(hazardSample(hazard,1234,'arcade'),hazardSample(hazard,1234,'arcade'));
    const telegraph=Array.from({length:40},(_,index)=>hazardSample(hazard,index*100,'standard')).find(sample=>sample.telegraph);
    assert.ok(telegraph);assert.equal(telegraph.active,false);
  }
});

test('첫 파동 밖의 주민은 미리 구조할 수 없고 파동마다 균열이 하나씩 늘어난다',()=>{
  let state=startRun(createRun(0)),layout=getLayout(state),locked=layout.residents.find(item=>item.wave===3);
  assert.equal(getAvailableResidents(state).length,2); assert.equal(getActiveHazards(state).length,1);
  state=moveTo(state,locked); assert.equal(state.restoredIds.includes(locked.id),false);
  for(const target of layout.residents.filter(item=>item.wave===1))state=moveTo(state,target);
  assert.equal(state.phase,'upgrade'); assert.equal(getUpgradeOffers(state).length,2);
  state=chooseUpgrade(state,'wide'); assert.equal(state.wave,2); assert.equal(getActiveHazards(state).length,2);
});

test('손을 떼면 실이 즉시 멈추고 마지막 목표로 자동 이동하지 않는다',()=>{
  let state=startRun(createRun(0)); state=setThreadTarget(state,{x:.1,y:.1},true); state=stepRun(state,{dtMs:80});
  state=stopThread(state); const stopped={...state.player}; state=stepRun(state,{dtMs:500});
  assert.deepEqual(state.player,stopped); assert.equal(state.inputActive,false);
});

test('시작 화면을 닫아도 첫 실제 터치 전에는 제한 시간과 균열이 움직이지 않는다',()=>{
  let state=startRun(createRun(0));const hazard=getActiveHazards(state)[0],before=hazardPosition(hazard,state.elapsedMs);
  for(let index=0;index<20;index++)state=stepRun(state,{dtMs:80});
  assert.equal(state.elapsedMs,0);assert.equal(state.remainingMs,RUN_DURATION_MS);assert.deepEqual(hazardPosition(hazard,state.elapsedMs),before);
  state=setThreadTarget(state,{...state.player},true);state=stepRun(state,{dtMs:80});
  assert.equal(state.clockStarted,true);assert.equal(state.elapsedMs,80);assert.equal(state.remainingMs,RUN_DURATION_MS-80);
});

test('첫 완주 전 표준 길을 쓰고 선택한 난이도는 런 도중 바뀌지 않는다',()=>{
  const tampered={...createProfile(),preferredDifficulty:'arcade'};
  assert.equal(createRunForProfile(tampered).difficulty,'standard');
  assert.equal(createRunForProfile({...tampered,hasCompletedRun:true}).difficulty,'arcade');
  let state=createRun(0);assert.equal(state.difficulty,'standard');assert.equal(state.remainingMs,RUN_DURATION_MS);
  state=setDifficulty(state,'relaxed');assert.equal(state.difficulty,'relaxed');assert.equal(state.remainingMs,DIFFICULTIES.relaxed.durationMs);
  state=startRun(state);assert.equal(setDifficulty(state,'arcade').difficulty,'relaxed');
  assert.ok(DIFFICULTIES.relaxed.hazardSpeed<=DIFFICULTIES.standard.hazardSpeed);assert.ok(DIFFICULTIES.relaxed.starLifeMs>=DIFFICULTIES.standard.starLifeMs);
});

test('파동 첫 구조는 선택 별조각 하나를 열고 수집과 만료는 한 번만 처리한다',()=>{
  let state=startRun(createRun(0,'standard')),first=getLayout(state).residents[0];state=moveTo(state,first);
  assert.ok(state.activeShard);assert.equal(state.events.filter(event=>event.type==='star_route_offered').length,1);
  state=moveToShard(state);assert.equal(state.activeShard,null);assert.equal(state.starsCollected,1);assert.equal(state.score>=TUNING.starScore,true);
  assert.equal(state.events.filter(event=>event.type==='star_collected').length,1);
  state=moveTo(state,getLayout(state).residents[1]);state=chooseUpgrade(state,'wide');state=moveTo(state,getLayout(state).residents[2]);
  assert.ok(state.activeShard);for(let index=0;index<100&&state.activeShard;index++)state=stepRun(state,{dtMs:80});
  assert.equal(state.activeShard,null);assert.equal(state.events.filter(event=>event.type==='star_expired').length,1);
});

test('별조각 수명과 수집이 같은 프레임에 겹치면 만료가 한 번만 확정된다',()=>{
  let state=startRun(createRun(0,'standard'));
  state={...state,clockStarted:true,player:{x:.50,y:.90},target:{x:.50,y:.90},inputActive:true,
    activeShard:{id:'boundary-star',x:.50,y:.88,wave:1,remainingMs:10}};
  state=stepRun(state,{dtMs:80,target:{x:.50,y:.88},inputActive:true});
  assert.equal(state.activeShard,null);assert.equal(state.starsCollected,0);
  assert.equal(state.events.filter(event=>event.type==='star_expired'&&event.starId==='boundary-star').length,1);
  assert.equal(state.events.filter(event=>event.type==='star_collected'&&event.starId==='boundary-star').length,0);
});

test('세 번째 별조각은 별빛 질주를 정확히 한 번 켜고 이동 속도만 높인다',()=>{
  let state=startRun(createRun(0,'relaxed'));
  for(let wave=1;wave<=3;wave++){
    const targets=getLayout(state).residents.filter(item=>item.wave===wave);state=moveTo(state,targets[0]);state=moveToShard(state);
    if(wave<3){state=moveTo(state,targets[1]);if(state.phase==='upgrade')state=chooseUpgrade(state,'wide');}
  }
  assert.equal(state.starsCollected,3);assert.equal(state.overdriveActivations,1);assert.ok(state.overdriveRemainingMs>0);
  assert.equal(state.events.filter(event=>event.type==='overdrive_started').length,1);
  const target={x:.9,y:state.player.y},normal={...state,overdriveRemainingMs:0},fast=stepRun(state,{dtMs:80,target,inputActive:true}),slow=stepRun(normal,{dtMs:80,target,inputActive:true});
  assert.ok(fast.player.x-state.player.x>slow.player.x-state.player.x);
  const finished=finishLayout(0,'wide','relaxed',true);assert.equal(finished.events.filter(event=>event.type==='overdrive_started').length,1);assert.equal(finished.events.filter(event=>event.type==='overdrive_ended').length,1);
});

test('별빛 질주는 정확히 4초까지만 가속하고 종료 시각을 프레임 끝으로 늦추지 않는다',()=>{
  const base=startRun(createRun(0,'standard'));
  const state={...base,clockStarted:true,elapsedMs:5_000,remainingMs:40_000,player:{x:.1,y:.9},target:{x:.9,y:.9},inputActive:true,overdriveRemainingMs:10,invulnerableMs:500};
  const next=stepRun(state,{dtMs:80,target:{x:.9,y:.9},inputActive:true});
  const expected=TUNING.playerSpeedPerMs*(80+10*(TUNING.overdriveSpeedMultiplier-1));
  assert.ok(Math.abs((next.player.x-state.player.x)-expected)<1e-12);
  assert.equal(next.events.filter(event=>event.type==='overdrive_ended').length,1);
  assert.equal(next.events.find(event=>event.type==='overdrive_ended').at,5_010);
});

test('첫 파동 뒤 한 번만 업그레이드하고 넓은 실은 구조 범위를 바꾼다',()=>{
  let state=startRun(createRun(0)),layout=getLayout(state);
  for(const target of layout.residents.filter(item=>item.wave===1))state=moveTo(state,target);
  state=chooseUpgrade(state,'wide'); assert.equal(state.trailWidth,TUNING.wideMultiplier);
  for(const target of layout.residents.filter(item=>item.wave===2))state=moveTo(state,target);
  assert.equal(state.phase,'running'); assert.equal(state.wave,3); assert.equal(state.events.filter(event=>event.type==='upgrade_offered').length,1);
});

test('업그레이드 선택 뒤에는 새 포인터 입력 전까지 자동 이동하지 않는다',()=>{
  let state=startRun(createRun(0));for(const target of getLayout(state).residents.filter(item=>item.wave===1))state=moveTo(state,target);
  state=chooseUpgrade(state,'wide');const stopped={...state.player};for(let index=0;index<10;index++)state=stepRun(state,{dtMs:50});
  assert.deepEqual(state.player,stopped);assert.equal(state.inputActive,false);
});

test('보호막은 한 번의 충돌에서 점수와 콤보를 보존하고 소모된다',()=>{
  let state=startRun(createRun(0));
  for(const target of getLayout(state).residents.filter(item=>item.wave===1))state=moveTo(state,target);
  state=chooseUpgrade(state,'shield'); const hazard=getActiveHazards(state)[0],position=hazardPosition(hazard,state.elapsedMs);
  state={...state,player:position,target:position,inputActive:false,combo:2,comboRemainingMs:3000,score:500,invulnerableMs:0};
  state=stepRun(state,{dtMs:0}); assert.equal(state.shield,0); assert.equal(state.combo,2); assert.equal(state.score,500);
  assert.equal(state.events.at(-1).type,'shield_blocked');
  state=stepRun(state,{dtMs:TUNING.shieldInvulnerableMs});const secondPosition=hazardPosition(hazard,state.elapsedMs);
  state={...state,player:secondPosition,target:secondPosition,inputActive:false,invulnerableMs:0};state=stepRun(state,{dtMs:0});
  assert.equal(state.combo,0);assert.equal(state.score,440);assert.equal(state.events.at(-1).type,'crack_hit');
});

test('모든 레이아웃·난이도·업그레이드 경로는 제한 시간 안에 완주 가능하다',()=>{
  for(let seed=0;seed<LAYOUTS.length;seed++)for(const difficulty of Object.keys(DIFFICULTIES))for(const upgrade of ['wide','shield']){
    const state=finishLayout(seed,upgrade,difficulty);assert.equal(state.phase,'result',`${seed}/${difficulty}/${upgrade}`);
    assert.equal(state.restoredIds.length,6);assert.ok(state.elapsedMs>=12_000&&state.elapsedMs<DIFFICULTIES[difficulty].durationMs);assert.equal(state.events.at(-1).reason,'restored');
  }
});

test('모든 구역과 난이도에서 세 별조각 우회 경로도 제한 시간 안에 완주 가능하다',()=>{
  for(let seed=0;seed<LAYOUTS.length;seed++)for(const difficulty of Object.keys(DIFFICULTIES)){
    const state=finishLayout(seed,'wide',difficulty,true);assert.equal(state.restoredIds.length,6,`${seed}/${difficulty}`);assert.equal(state.starsCollected,3,`${seed}/${difficulty}`);assert.equal(state.overdriveActivations,1,`${seed}/${difficulty}`);
  }
  for(let seed=0;seed<LAYOUTS.length;seed++)assert.equal(finishLayout(seed,'wide','standard',false).starsCollected,0,`직행 ${seed}`);
});

test('보호막 직행은 모든 구역에서 소프트락 없이 완주하고 한 번만 소모된다',()=>{
  for(let seed=0;seed<LAYOUTS.length;seed++){const state=finishLayout(seed,'shield');assert.equal(state.restoredIds.length,6,`seed ${seed}`);assert.ok(state.events.filter(event=>event.type==='shield_blocked').length<=1,`seed ${seed}`);}
});

test('완주 뒤 2.8초 피날레가 유지된 뒤에만 결과가 열린다',()=>{
  let state=startRun(createRun(0));for(let wave=1;wave<=3;wave++){for(const target of getLayout(state).residents.filter(item=>item.wave===wave))state=moveTo(state,target);if(state.phase==='upgrade')state=chooseUpgrade(state,'wide');}
  assert.equal(state.phase,'finale');assert.equal(state.finaleRemainingMs,2800);for(let index=0;index<34;index++)state=stepRun(state,{dtMs:80});assert.equal(state.phase,'finale');state=stepRun(state,{dtMs:80});assert.equal(state.phase,'result');
});

test('같은 시드와 입력 순서는 상태와 이벤트까지 결정론적이다',()=>{
  assert.deepEqual(finishLayout(2,'wide'),finishLayout(2,'wide'));
});

test('시간 종료는 따뜻한 실패 문구로 끝나며 소프트락하지 않는다',()=>{
  let state=startRun(createRun());state=setThreadTarget(state,{...state.player},true);state=stopThread(state);for(let index=0;index<1000&&state.phase==='running';index++)state=stepRun(state,{dtMs:80});
  assert.equal(state.phase,'result'); assert.equal(state.remainingMs,0); assert.equal(state.events.at(-1).reason,'timeout'); assert.equal(resultGrade(state),'다시 잇기');
});

test('프로필은 이전 저장을 마이그레이션하고 구역 최고 기록만 단조 증가시킨다',()=>{
  const migrated=loadProfile('{"schemaVersion":3,"bestScore":1234,"nextSeed":2}');assert.equal(migrated.schemaVersion,4);assert.equal(migrated.bestScore,1234);
  const run=finishLayout(1,'wide','arcade',true),recorded=recordRunProfile(createProfile(),run),again=recordRunProfile(recorded,{...run,starsCollected:1,bestCombo:2,score:10});
  assert.equal(again.districtRecords['fountain-loop'].bestStars,3);assert.equal(again.districtRecords['fountain-loop'].bestCombo,run.bestCombo);
  assert.deepEqual(loadProfile(saveProfile(again)),again);assert.throws(()=>loadProfile('{"bestScore":1}'));
});
