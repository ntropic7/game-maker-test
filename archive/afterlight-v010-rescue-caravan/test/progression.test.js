import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createProfile,startRun,stepGame,requestUpgrade,chooseUpgrade,buyTraining,selectContract,saveProfile,loadProfile,upgradeComparison,contractProgress} from '../src/game.js';

test('후반 빛 조각은 다음 레벨에서 막히지 않고 선택권으로 남는다',()=>{
 let s=startRun(createGame(createProfile(0),0),0);
 s={...s,act:3,signals:[],xp:2,nextXp:3,drops:[{id:'a',x:s.player.x,y:s.player.y,age:0,value:2}]};
 s=stepGame(s,50);assert.equal(s.phase,'playing');assert.equal(s.level,2);assert.equal(s.readyUpgrades,1);assert.equal(s.xp,1);
 const before=s.runMs;s=requestUpgrade(s);assert.equal(s.phase,'upgrade');assert.equal(s.readyUpgrades,0);assert.equal(stepGame(s,50).runMs,before);
 const id=s.pendingChoices[0];s=chooseUpgrade(s,id);assert.equal(s.phase,'playing');assert.ok(s.upgrades.includes(id));assert.equal(requestUpgrade(s),s);
});

test('영구 강화는 정해진 비용과 상한을 지키고 저장 후 새 출동에 반영된다',()=>{
 let s=createGame({...createProfile(0),materials:60},0);
 s=buyTraining(s,'health');assert.equal(s.profile.materials,54);s=buyTraining(s,'health');assert.equal(s.profile.materials,44);s=buyTraining(s,'health');assert.equal(s.profile.materials,30);
 assert.equal(buyTraining(s,'health'),s);s=buyTraining(s,'lantern');assert.equal(s.profile.materials,24);
 const saved=loadProfile(saveProfile(s,1234),1234);assert.equal(saved.training.health,3);assert.equal(saved.training.lantern,1);
 s=startRun(createGame(saved,1234),0);assert.equal(s.player.maxHp,15);assert.equal(s.burstPower,1);assert.equal(buyTraining(s,'health'),s);
});

test('부품 부족·잘못된 강화는 구매할 수 없고 이전 저장은 0단계로 유지된다',()=>{
 let s=createGame(createProfile(0),0);assert.equal(buyTraining(s,'health'),s);assert.equal(buyTraining(s,'invalid'),s);
 const old=loadProfile(JSON.stringify({schemaVersion:60,materials:12,training:{health:999,lantern:-1}}),0);assert.equal(old.training.health,3);assert.equal(old.training.lantern,0);assert.equal(old.materials,12);
});

test('능력 비교의 수치는 선택 이후 상태와 맞는다',()=>{
 let s=startRun(createGame(createProfile(0),0),0);s={...s,phase:'upgrade',pendingChoices:['vital'],resumePhase:'playing'};
 assert.deepEqual(upgradeComparison(s,'vital'),['최대 체력 12','최대 체력 14']);s=chooseUpgrade(s,'vital');assert.equal(s.player.maxHp,14);
 assert.deepEqual(upgradeComparison(s,'twin'),['추가 탄환 0발','추가 탄환 1발']);
});

test('추가 목표는 다음 출동에 고정되며 전투 중 바꿀 수 없다',()=>{
 let s=selectContract(createGame(createProfile(0),0),'rescue');s=startRun(s,0);assert.equal(s.contractId,'rescue');assert.equal(selectContract(s,'supply'),s);
 assert.equal(contractProgress({...s,banked:13}).complete,false);assert.equal(contractProgress({...s,banked:14}).complete,true);
});

test('추가 목표 달성 보상은 클리어 때만 지급되고 완료 이후 중복되지 않는다',()=>{
 let s=startRun(selectContract(createGame(createProfile(0),0),'burst'),0);
 s={...s,act:4,burstsUsed:6,bossUnlocked:true,signals:[],enemies:[{id:'boss',type:'boss',x:.8,y:.2,hp:0,maxHp:500,speed:0,radius:.05,age:0,attackMs:99999,mode:'recover',modeMs:99999,damage:1}],player:{...s.player,invulnerableMs:999999}};
 const before=s.profile.materials;s=stepGame(s,50);assert.equal(s.contractReward,5);assert.equal(s.profile.materials,before+14);assert.ok(s.profile.completedContracts.includes('burst'));
 const paid=s.profile.materials;s=stepGame(s,50);assert.equal(s.profile.materials,paid);
});
