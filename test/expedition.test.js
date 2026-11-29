import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createProfile,startRun,chooseRoute,stepGame,chooseUpgrade,chooseBurstMod,activateBurst,getObjective} from '../src/game.js';

const route=()=>chooseRoute({...startRun(createGame(createProfile(0),0),0),phase:'route',act:2,banked:3},'safe');
const tick=(state,ms)=>{for(let elapsed=0;elapsed<ms&&state.phase==='playing';elapsed+=50)state=stepGame(state,50);return state;};

test('초소 밖에서는 수리가 멈추고 누적 진행을 잃지 않는다',()=>{
  let s=route();s={...s,signals:[],enemies:[],player:{...s.player,x:.22,y:.34}};
  s=tick(s,1000);assert.equal(s.relays[0].progressMs,1000);
  s=tick({...s,player:{...s.player,x:.5,y:.85}},1000);assert.equal(s.relays[0].progressMs,1000);
  assert.match(getObjective(s).title,/구조 작전/);
});

test('초소 습격은 임계점마다 한 번, 적이 남으면 수리가 끝나도 완료되지 않는다',()=>{
  let s=route();s={...s,signals:[],enemies:[],spawnMs:-99999,nextPatternAt:999999,player:{...s.player,x:.22,y:.34,invulnerableMs:999999},relays:s.relays.map((r,i)=>i? r:{...r,progressMs:1950})};
  s=stepGame(s,50);assert.equal(s.events.filter(e=>e.type==='relay_wave').length,1);
  s=stepGame(s,50);assert.equal(s.events.filter(e=>e.type==='relay_wave').length,1);
  s={...s,relays:s.relays.map((r,i)=>i?r:{...r,progressMs:26000,waves:3})};
  s=stepGame(s,50);assert.equal(s.relays[0].complete,false);
  s=stepGame({...s,enemies:[]},50);assert.equal(s.relays[0].complete,true);assert.equal(s.phase,'upgrade');
  const completed=s.events.filter(e=>e.type==='relay_completed').length;
  s=chooseUpgrade(s,s.pendingChoices[0]);s=stepGame(s,50);assert.equal(s.events.filter(e=>e.type==='relay_completed').length,completed);
});

test('귀환은 초소를 건너뛰지 못하며 개조 선택은 전투를 멈추고 한 번만 적용한다',()=>{
  let s=route();s={...s,enemies:[],signals:[],carried:4,player:{...s.player,x:.5,y:.52}};
  s=stepGame(s,50);assert.equal(s.act,2);assert.equal(s.carried,4);
  s={...s,relays:s.relays.map(r=>({...r,complete:true}))};s=stepGame(s,50);
  if(s.phase==='upgrade')s=chooseUpgrade(s,s.pendingChoices[0]);
  assert.equal(s.phase,'workshop');assert.deepEqual(stepGame(s,50),s);
  assert.equal(chooseBurstMod(s,'bad'),s);
  s=chooseBurstMod(s,'heal');assert.equal(s.act,3);assert.equal(s.burstMod,'heal');assert.equal(s.lanternCharge,100);
  assert.equal(chooseBurstMod(s,'chain'),s);
});

test('세 개조는 이후 실제 폭발의 피해·회복·재사용에 서로 다르게 반영된다',()=>{
  const base={...route(),lanternCharge:100,dashCooldownMs:3000,player:{x:.5,y:.5,hp:3,maxHp:12,invulnerableMs:0},enemies:[{id:'far',x:.89,y:.5,hp:100,type:'chaser'}]};
  const chain=activateBurst({...base,burstMod:'chain'});assert.equal(chain.enemies[0].hp,45);assert.equal(chain.player.hp,3);
  const heal=activateBurst({...base,burstMod:'heal'});assert.equal(heal.enemies[0].hp,100);assert.equal(heal.player.hp,6);assert.equal(heal.lanternCharge,0);
  const quick=activateBurst({...base,burstMod:'quick'});assert.equal(quick.player.hp,3);assert.equal(quick.lanternCharge,35);assert.equal(quick.dashCooldownMs,0);
});

test('다리는 자재 3개가 있어야 수리되고 수레는 곁에 있을 때만 전진한다',()=>{
  let s=route();s={...s,signals:[],enemies:[],spawnMs:-999999,nextPatternAt:999999,relays:s.relays.map((r,i)=>i===0?{...r,complete:true}:r),player:{...s.player,x:.78,y:.72,invulnerableMs:999999}};
  s=stepGame(s,50);assert.equal(s.relays[1].progressMs,0);
  for(const part of s.relays[1].parts)s=stepGame({...s,player:{...s.player,...part}},50);
  assert.equal(s.relays[1].parts.filter(p=>p.collected).length,3);
  s=stepGame({...s,player:{...s.player,x:.78,y:.72}},50);assert.equal(s.relays[1].progressMs,50);
  s={...s,relays:s.relays.map((r,i)=>i<2?{...r,complete:true}:r),player:{...s.player,x:.5,y:.28}};
  const before=s.relays[2].x;s=stepGame(s,50);assert.notEqual(s.relays[2].x,before);
  const stopped=s.relays[2].x;s=stepGame({...s,player:{...s.player,x:.1,y:.9}},50);assert.equal(s.relays[2].x,stopped);
});
