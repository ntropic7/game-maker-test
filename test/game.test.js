import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_SCHEMA_VERSION,SCENES,createProfile,loadProfile,saveProfile,createGameForProfile,createGame,getScene,getVisibleAnchors,getOutcome,
  startScene,commitAnchor,advanceGame,restartScene,goToNextScene,recordResultProfile
} from '../src/game.js';

function play(sceneIndex,firstId,secondId){
  let state=startScene(createGame(sceneIndex));
  state=commitAnchor(state,firstId);state=advanceGame(state);
  state=commitAnchor(state,secondId);state=advanceGame(state);state=advanceGame(state);
  return state;
}

test('세 장면은 원인 세 개와 조합 결과 세 개를 제공한다',()=>{
  assert.equal(SCENES.length,3);
  for(const scene of SCENES){
    assert.equal(scene.anchors.length,3);assert.equal(scene.outcomes.length,3);
    assert.equal(Object.isFrozen(scene),true);assert.equal(Object.isFrozen(scene.anchors[0]),true);
    assert.equal(new Set(scene.outcomes.map(outcome=>[...outcome.pair].sort().join('|'))).size,3);
    for(const outcome of scene.outcomes)assert.equal(Object.keys(outcome.leadVariants).length,2);
  }
});

test('모든 18개 선택 순서는 결과에 도달하고 조합은 같아도 주도 연출이 달라진다',()=>{
  let paths=0;
  for(let sceneIndex=0;sceneIndex<SCENES.length;sceneIndex++){
    const ids=SCENES[sceneIndex].anchors.map(anchor=>anchor.id);
    for(const first of ids)for(const second of ids.filter(id=>id!==first)){
      const state=play(sceneIndex,first,second),outcome=getOutcome(state);paths++;
      assert.equal(state.phase,'result',`${sceneIndex}/${first}/${second}`);
      assert.equal(state.selectedAnchorIds.length,2);assert.equal(outcome.leadAnchorId,first);
      for(const flag of Object.keys(SCENES[sceneIndex].firstEffects[second].flags))assert.equal(state.sceneFlags[flag],true,`${sceneIndex}/${first}/${second}/${flag}`);
      const reversed=getOutcome(play(sceneIndex,second,first));
      assert.equal(reversed.id,outcome.id);assert.notEqual(reversed.variant.id,outcome.variant.id);
    }
  }
  assert.equal(paths,18);
});

test('첫 선택은 장면 플래그와 남은 연결점의 표시 위치와 결과 후보를 실제로 바꾼다',()=>{
  for(let sceneIndex=0;sceneIndex<SCENES.length;sceneIndex++)for(const anchor of SCENES[sceneIndex].anchors){
    const before=startScene(createGame(sceneIndex)),beforePositions=getVisibleAnchors(before).filter(item=>item.id!==anchor.id).map(({id,x,y})=>({id,x,y}));
    const after=commitAnchor(before,anchor.id),afterPositions=getVisibleAnchors(after).map(({id,x,y})=>({id,x,y}));
    assert.equal(after.phase,'reacting');assert.ok(Object.keys(after.sceneFlags).length>=2);assert.notDeepEqual(afterPositions,beforePositions);
    assert.equal(after.candidateOutcomeIds.length,2);assert.ok(after.restoreZone);
  }
});

test('단계 전이는 title → choosing → reacting → choosing → reacting → finale → result 순서다',()=>{
  const [first,second]=SCENES[0].anchors;
  let state=createGame(0);assert.equal(state.phase,'title');
  state=startScene(state);assert.equal(state.phase,'choosing');
  state=commitAnchor(state,first.id);assert.equal(state.phase,'reacting');assert.equal(state.reactionStep,1);
  state=advanceGame(state);assert.equal(state.phase,'choosing');
  state=commitAnchor(state,second.id);assert.equal(state.phase,'reacting');assert.equal(state.reactionStep,2);
  state=advanceGame(state);assert.equal(state.phase,'finale');
  state=advanceGame(state);assert.equal(state.phase,'result');assert.equal(advanceGame(state),state);
});

test('잘못된 원인, 같은 원인 반복, 반응 중 입력은 상태를 바꾸지 않는다',()=>{
  const initial=startScene(createGame(0)),firstId=SCENES[0].anchors[0].id;
  assert.equal(commitAnchor(initial,'missing-anchor'),initial);
  const reacted=commitAnchor(initial,firstId);assert.equal(commitAnchor(reacted,firstId),reacted);
  const choosing=advanceGame(reacted);assert.equal(commitAnchor(choosing,firstId),choosing);assert.equal(startScene(choosing),choosing);
});

test('같은 장면과 입력 순서는 상태와 이벤트까지 결정론적이다',()=>{
  const ids=SCENES[2].anchors.map(anchor=>anchor.id);assert.deepEqual(play(2,ids[2],ids[0]),play(2,ids[2],ids[0]));
});

test('다시 하기는 같은 장면의 빈 선택으로, 다음 사건은 다음 장면 제목으로 이동한다',()=>{
  const [first,second]=SCENES[1].anchors,state=play(1,first.id,second.id);
  const retried=restartScene(state);assert.equal(retried.phase,'choosing');assert.equal(retried.sceneId,state.sceneId);assert.deepEqual(retried.selectedAnchorIds,[]);
  const next=goToNextScene(state);assert.equal(next.phase,'title');assert.equal(next.sceneId,SCENES[2].id);assert.equal(goToNextScene(retried),retried);
});

test('프로필은 v4 저장을 안전하게 옮기고 결과 앨범과 순서 변형을 단조 누적한다',()=>{
  const migrated=loadProfile('{"schemaVersion":4,"bestScore":9876,"nextSeed":2,"districtRecords":{}}');
  assert.equal(migrated.schemaVersion,SAVE_SCHEMA_VERSION);assert.equal(migrated.nextSceneIndex,2);assert.deepEqual(migrated.outcomeAlbum,{});
  const scene=SCENES[2],first=play(2,scene.anchors[0].id,scene.anchors[1].id),reverse=play(2,scene.anchors[1].id,scene.anchors[0].id);
  const once=recordResultProfile(migrated,first),twice=recordResultProfile(once,reverse),again=recordResultProfile(twice,first);
  assert.equal(Object.keys(again.outcomeAlbum).length,1);assert.equal(again.outcomeAlbum[first.outcomeId].seenVariants.length,2);
  assert.deepEqual(again,twice);assert.equal(again.nextSceneIndex,0);assert.deepEqual(loadProfile(saveProfile(again)),again);
  assert.equal(createGameForProfile(again).sceneId,SCENES[0].id);assert.throws(()=>loadProfile('{"schemaVersion":2}'));
});

test('결과 앨범은 세 장면의 아홉 조합을 모두 별도 칸으로 기록한다',()=>{
  let profile=createProfile();
  for(let sceneIndex=0;sceneIndex<SCENES.length;sceneIndex++)for(const outcome of SCENES[sceneIndex].outcomes)profile=recordResultProfile(profile,play(sceneIndex,outcome.pair[0],outcome.pair[1]));
  assert.equal(Object.keys(profile.outcomeAlbum).length,9);for(const entry of Object.values(profile.outcomeAlbum))assert.equal(entry.seen,true);
});

test('게임 상태에는 제거 대상인 타이머·점수·위험·난이도·별·업그레이드가 없다',()=>{
  const forbidden=['elapsedMs','remainingMs','score','hazards','difficulty','starsCollected','upgradeChosen'];
  const state=createGame();for(const key of forbidden)assert.equal(key in state,false,key);
  assert.equal(getScene(state).id,SCENES[0].id);assert.equal(getOutcome(state),null);
});
