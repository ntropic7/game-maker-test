import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioManager } from '../src/audio.js';

class FakeNode { connect() { return this; } }
class FakeContext {
  constructor() { this.state = 'suspended'; this.currentTime = 0; this.destination = new FakeNode(); this.oscillators = []; }
  createGain() { const node = new FakeNode(); node.gain = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, value: 0 }; return node; }
  createOscillator() { const node = new FakeNode(); node.frequency = { setValueAtTime(value) { node.frequencyValue=value; } }; node.start = () => {}; node.stop = () => {}; this.oscillators.push(node); return node; }
  async resume() { this.state = 'running'; }
  async suspend() { this.state = 'suspended'; }
  async close() { this.state = 'closed'; }
}

test('audio stays safe without Web Audio', async () => {
  const saved = globalThis.AudioContext; delete globalThis.AudioContext;
  const audio = createAudioManager();
  assert.equal(await audio.unlock(), false);
  assert.equal(audio.playGesture('connect'), false);
  await audio.destroy(); globalThis.AudioContext = saved;
});

test('audio unlocks, varies a lead layer, obeys toggles, and destroys cleanly', async () => {
  const saved = globalThis.AudioContext; globalThis.AudioContext = FakeContext;
  const audio = createAudioManager();
  assert.equal(await audio.unlock(), true);
  audio.setScene('alley', 'kite');
  assert.equal(audio.scene, 'alley'); assert.equal(audio.leadFlow, 'kite');
  assert.equal(audio.playGesture('swipe'), true);
  assert.equal(audio.playPartial('kite'), true);
  audio.setIntensity(3); assert.equal(audio.intensity, 3);
  assert.equal(audio.playRunEvent('rescue', { residentKind:'moa', combo:3 }), true);
  assert.equal(audio.playRunEvent('star', { stars:2 }), true);
  assert.equal(audio.playRunEvent('overdrive'), true);
  for(const skillId of ['ring','dash','knot'])assert.equal(audio.playRunEvent('skill',{skillId}),true);
  assert.equal(audio.playRunEvent('memory_offer'),true);
  assert.equal(audio.playRunEvent('memory',{count:3}),true);
  assert.equal(audio.playRunEvent('near_miss'),true);
  for(const outcomeId of ['deferred','market-lit','courier-arrival','birthday-parade'])assert.equal(audio.playRunEvent('result',{outcomeId}),true);
  const warningStart=audio.context.oscillators.length;
  assert.equal(audio.playRunEvent('warning', { motion:'orbit' }), true);
  const orbit=audio.context.oscillators.slice(warningStart);
  assert.equal(audio.playRunEvent('warning', { motion:'pulse' }), true);
  const pulse=audio.context.oscillators.slice(warningStart+orbit.length);
  assert.equal(audio.playRunEvent('warning', { motion:'sweep' }), true);
  const sweep=audio.context.oscillators.slice(warningStart+orbit.length+pulse.length);
  assert.equal(orbit.length,2);assert.equal(pulse.length,1);assert.equal(sweep.length,2);
  assert.deepEqual(orbit.map(node=>[node.frequencyValue,node.type]),[[300,'square'],[360,'square']]);
  assert.deepEqual(pulse.map(node=>[node.frequencyValue,node.type]),[[190,'sine']]);
  assert.deepEqual(sweep.map(node=>[node.frequencyValue,node.type]),[[260,'sawtooth'],[520,'triangle']]);
  assert.equal(audio.playRunEvent('shield'), true);
  assert.equal(audio.playRunEvent('timeout'), true);
  const causalStart=audio.context.oscillators.length;
  assert.equal(audio.playSceneEvent('thread_start'),true);
  const anchorNotes={pinwheel:392,signal:523,'fruit-cart':330,'water-gate':262,bell:659,'stone-bridge':349,kite:440,oven:294,lantern:587};
  for(const [anchorId,root] of Object.entries(anchorNotes)){
    const start=audio.context.oscillators.length;
    assert.equal(audio.playSceneEvent('anchor_committed',{anchorId}),true);
    assert.equal(audio.context.oscillators[start].frequencyValue,root,`${anchorId} 고유 시작음`);
  }
  assert.equal(audio.playSceneEvent('scene_shift'),true);
  assert.equal(audio.playSceneEvent('finale',{leadId:'pinwheel'}),true);
  assert.ok(audio.context.oscillators.length>=causalStart+10);
  audio.setEnabled({ musicEnabled: false, sfxEnabled: false });
  assert.equal(audio.playFinale(), false);
  await audio.suspend(); assert.equal(audio.context.state, 'suspended');
  await audio.destroy(); assert.equal(audio.context, null);
  globalThis.AudioContext = saved;
});

test('v5 세 임무 사건은 Web Audio가 있을 때 서로 다른 음형을 안전하게 재생한다', async () => {
  const saved=globalThis.AudioContext;globalThis.AudioContext=FakeContext;
  try{
    const audio=createAudioManager();await audio.unlock();
    for(const [kind,detail] of [['route_segment',{branchId:'left'}],['water_pickup',{}],['water_delivered',{fill:3}],['courier_checkpoint',{}],['tail_boost',{}],['cargo_dropped',{}],['contract',{contractId:'timing'}]])assert.equal(audio.playMissionEvent(kind,detail),true,kind);
    assert.equal(audio.playMissionEvent('unknown'),false);assert.ok(audio.context.oscillators.length>=12);await audio.destroy();
  }finally{globalThis.AudioContext=saved;}
});

test('v6 현장 사건은 제안·안전·위험·fallback을 서로 다른 음형으로 전달한다',async()=>{
  const saved=globalThis.AudioContext;globalThis.AudioContext=FakeContext;
  try{
    const audio=createAudioManager();await audio.unlock();const start=audio.context.oscillators.length;
    assert.equal(audio.playIncidentEvent('offered'),true);assert.equal(audio.playIncidentEvent('chosen',{risk:'safe'}),true);assert.equal(audio.playIncidentEvent('chosen',{risk:'risky'}),true);assert.equal(audio.playIncidentEvent('fallback'),true);assert.equal(audio.playIncidentEvent('resolved',{missionKind:'water'}),true);assert.equal(audio.playIncidentEvent('unknown'),false);
    assert.ok(audio.context.oscillators.length>=start+10);await audio.destroy();
  }finally{globalThis.AudioContext=saved;}
});

test('v7 현장 기회는 따라가기·연속 수집·우회 구조와 완료를 구별한다',async()=>{
  const saved=globalThis.AudioContext;globalThis.AudioContext=FakeContext;
  try{
    const audio=createAudioManager();await audio.unlock();const start=audio.context.oscillators.length;
    assert.equal(audio.playOpportunityEvent('offered'),true);
    for(const type of ['follow','chain','detour']){assert.equal(audio.playOpportunityEvent('chosen',{type}),true);assert.equal(audio.playOpportunityEvent('step',{type,step:2}),true);assert.equal(audio.playOpportunityEvent('completed',{type}),true);}
    assert.equal(audio.playOpportunityEvent('ended',{type:'chain'}),true);assert.equal(audio.playOpportunityEvent('unknown'),false);assert.ok(audio.context.oscillators.length>=start+20);await audio.destroy();
  }finally{globalThis.AudioContext=saved;}
});

test('v8 구역 사건은 정식 명칭과 짧은 별칭을 구별하고 반복음을 억제한다', async () => {
  const saved=globalThis.AudioContext; globalThis.AudioContext=FakeContext;
  try {
    const audio=createAudioManager(); await audio.unlock();
    const cases=[
      ['thread_drawn',{district:'weave'}], ['cutter_telegraph',{district:'market'}], ['stop',{district:'market'}], ['thread_cut',{district:'market'}], ['thread_repaired',{district:'market'}], ['exit',{district:'market'}],
      ['wave',{district:'guard'}], ['water_caught',{district:'fountain'}], ['fracture_rejected',{district:'fountain'}], ['fracture_caught',{district:'fountain'}], ['stabilized',{district:'fountain'}],
      ['speed_mode',{district:'dash'}], ['lane',{district:'alley'}], ['invitation',{district:'alley'}], ['gust_telegraph',{district:'alley'}], ['invitation_dropped',{district:'alley'}], ['gust_avoided',{district:'alley'}], ['gust_hit',{district:'alley'}], ['tether_reconnected',{district:'alley'}], ['finish',{district:'alley'}]
    ];
    for (const [kind, detail] of cases) { audio.context.currentTime += 1; assert.equal(audio.playDistrictEvent(kind,detail),true,kind); }
    audio.context.currentTime += 1;
    assert.equal(audio.playDistrictEvent('lane',{district:'alley'}),true);
    assert.equal(audio.playDistrictEvent('lane',{district:'alley'}),false,'연속 차선 변경은 한 번만 알린다');
    assert.equal(audio.playDistrictEvent('lane',{district:'market'}),false,'구역과 사건이 맞아야 한다');
    assert.equal(audio.playDistrictEvent('unknown',{}),false);
    await audio.destroy();
  } finally { globalThis.AudioContext=saved; }
});

test('v9 성장 사건은 수동 운행·자동화·균열·성장 피날레를 구별한다',async()=>{
  const saved=globalThis.AudioContext;globalThis.AudioContext=FakeContext;
  try{
    const audio=createAudioManager();await audio.unlock();
    for(const kind of ['manual_delivery','mote_collected','route_automated','auto_delivery','route_broken','route_repaired','fracture_blocked','upgrade_unlocked','market_awakened']){audio.context.currentTime+=1;assert.equal(audio.playDistrictEvent(kind,{district:'market'}),true,kind);}
    assert.equal(audio.playDistrictEvent('route_automated',{district:'alley'}),false);await audio.destroy();
  }finally{globalThis.AudioContext=saved;}
});

test('v10 챕터 사건은 설계·확인·러시·봉인·클리어를 서로 다른 음형으로 재생한다',async()=>{
  const saved=globalThis.AudioContext;globalThis.AudioContext=FakeContext;
  try{
    const audio=createAudioManager();await audio.unlock();const start=audio.context.oscillators.length;
    for(const kind of ['route_designed','training_confirmed','express_delivery','rush_started','rush_order','rush_milestone','relay_ready','final_delivery','chapter_completed']){audio.context.currentTime+=1;assert.equal(audio.playDistrictEvent(kind,{district:'market'}),true,kind);}
    assert.ok(audio.context.oscillators.length>=start+20);assert.equal(audio.playDistrictEvent('chapter_completed',{district:'alley'}),false);await audio.destroy();
  }finally{globalThis.AudioContext=saved;}
});
