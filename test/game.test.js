import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL, E, WST, PIECES, SAVE_SCHEMA_VERSION, createGame, placement, listLegalPlacements, getNextCards, reroute, applyPlacement, resolveTurn, checkNoMoves, serialize, deserialize, undo, previewPlacement } from '../src/game.js';
import { SEEDS } from '../src/seeds.js';
import { evaluateRun } from '../src/progression.js';

const seed = (extra = {}) => ({ id:'test', supplyDecks:[['line','elbow','corner','tee','zig','stub']], cells:[{x:0,y:4,kind:'substation'}], facilities:[], ...extra });
const play = (game, trace) => { for (const [piece, rotation, x, y] of trace) { const card=game.hand.find(item=>item.pieceId===piece); assert(card,`missing ${piece}`); assert(placement(game,card.id,rotation,x,y).legal,`${piece} at ${x},${y}`); assert(applyPlacement(game,card.id,rotation,x,y).ok); } };

test('schema 3 keeps a deterministic visible hand and ordered next cards', () => {
  const a=createGame(seed()), b=createGame(seed()); assert.equal(SAVE_SCHEMA_VERSION,3); assert.equal(a.hand.length,3); assert.deepEqual(a.hand,b.hand); assert.deepEqual(getNextCards(a,3).map(c=>c.pieceId),['tee','zig','stub']); assert.deepEqual(a.offers,a.hand.map(c=>c.pieceId)); assert(new Set(a.hand.map(c=>c.id)).size===3);
});
test('card IDs consume exactly the selected duplicate card while piece IDs remain compatible', () => {
  const g=createGame(seed({supplyDecks:[['line','line','corner','tee','zig']]})); const selected=g.hand[1]; assert.equal(selected.pieceId,'line'); assert(applyPlacement(g,selected.id,0,1,4).ok); assert(!g.hand.some(c=>c.id===selected.id)); assert(g.hand.some(c=>c.pieceId==='line')); assert(listLegalPlacements(g,'line').every(p=>placement(g,'line',p.rotation,p.x,p.y).legal));
});
test('reroute swaps an exact hand card with exact visible next card once without ticking', () => {
  const g=createGame(seed()), handCard=g.hand[1], next=getNextCards(g,3)[2]; const result=reroute(g,handCard.id,2); assert(result.ok); assert.equal(g.turn,0); assert.equal(g.hand[1].id,next.id); assert.equal(g.drawPile[2].id,handCard.id); assert.equal(g.rerouteUsed,true); assert.equal(g.events.at(-1).type,'reroute_used'); assert.equal(reroute(g,g.hand[0].id,0).ok,false); assert(undo(g)); assert.equal(g.rerouteUsed,false); assert.equal(g.undoUsed,true); assert.equal(g.hand[1].id,handCard.id);
});
test('reroute is part of save state and preview never mutates it', () => { const g=createGame(seed()); reroute(g,g.hand[0].id,0); const round=deserialize(serialize(g)); assert.equal(round.rerouteUsed,true); const before=serialize(g); previewPlacement(g,g.hand[0].id,0,1,4); assert.equal(serialize(g),before); });
test('schema 2 is rejected instead of unsafe migration', () => assert.throws(()=>deserialize('{"schemaVersion":2}'),/Unsupported/));
test('three polished seeds have distinct verified routes paired to their two supply variants', () => {
  assert.equal(SEEDS.length,3); for(const s of SEEDS){assert.equal(s.supplyDecks.length,2,s.id);for(const trace of [s.winningTrace,s.alternativeTrace]){assert(trace.length>=6&&trace.length<=8,s.id);assert(new Set(trace.map(command=>command[0])).size>=6,`${s.id} piece variety`);}assert(s.alternativeTrace.slice(0,3).some((command,index)=>command.some((value,part)=>value!==s.winningTrace[index]?.[part])),`${s.id} differs early`);for(const [variant,trace] of [[0,s.winningTrace],[1,s.alternativeTrace]]){const g=createGame(s,variant);assert.equal(g.variantIndex,variant);play(g,trace);assert.equal(g.status,'won',`${s.id} v${variant}`);}}
});
test('fire station clears its complete data-driven two-cell fire group and opens later placement', () => {
  const s=SEEDS[0],g=createGame(s); play(g,s.winningTrace.slice(0,1)); assert(g.facilities.find(f=>f.id==='a-fire').rescued); assert.equal(g.cells.has('3,0'),false); assert.equal(g.cells.has('3,1'),false); play(g,s.winningTrace.slice(1,3)); const next=s.winningTrace[3],card=g.hand.find(item=>item.pieceId===next[0]); assert(card); assert(placement(g,card.id,next[1],next[2],next[3]).legal); const blocked=deserialize(serialize(g)); blocked.cells.set('3,0',{x:3,y:0,kind:'fire',hazardGroupId:'a-fire'}); blocked.cells.set('3,1',{x:3,y:1,kind:'fire',hazardGroupId:'a-fire'}); assert.equal(placement(blocked,card.id,next[1],next[2],next[3]).legal,false);
});
test('hospital uses a single zero deadline and grants two before the normal tick to other unresolved facilities', () => {
  const g=createGame(seed({failureMode:'any_deadline',cells:[{x:0,y:0,kind:'substation'}],facilities:[{id:'hospital',type:'hospital',x:1,y:0,entryMask:WST,crisis:1},{id:'house',type:'house',x:5,y:5,entryMask:E,crisis:4}]})); resolveTurn(g); assert.equal(g.status,'playing'); assert.equal(g.facilities.find(f=>f.id==='hospital').rescued,true); assert.equal(g.facilities.find(f=>f.id==='house').crisis,5); const fail=createGame(seed({failureMode:'any_deadline',facilities:[{id:'one',type:'house',x:5,y:5,crisis:1}]}));resolveTurn(fail);assert.equal(fail.status,'lost');
});
test('two-cell house footprint blocks both cells and opens both on rescue', () => {
  const g=createGame(seed({cells:[{x:0,y:0,kind:'substation'}],facilities:[{id:'home',type:'house',x:1,y:0,entryMask:WST,crisis:5,cells:[{x:1,y:0,entryMask:WST},{x:1,y:1,entryMask:WST}]}]})); assert(g.cells.has('1,0')&&g.cells.has('1,1')); resolveTurn(g); assert.equal(g.status,'won'); assert(!g.cells.has('1,0')&&!g.cells.has('1,1'));
});
test('success takes precedence over deadline failure and no moves examines the hand', () => {
  const won=createGame(seed({cells:[{x:0,y:0,kind:'substation'}],facilities:[{id:'home',type:'house',x:1,y:0,entryMask:WST,crisis:0}]}));resolveTurn(won);assert.equal(won.status,'won'); const cells=[];for(let y=0;y<9;y++)for(let x=0;x<6;x++)cells.push({x,y,kind:x===0&&y===0?'substation':'rubble'});const stuck=createGame(seed({cells,facilities:[{id:'home',type:'house',x:5,y:8,entryMask:WST,crisis:9}]}));assert(checkNoMoves(stuck));assert.equal(stuck.events.at(-1).reason,'no_moves');
});
test('progression has the reroute challenge star rule', () => { const g=createGame(SEEDS[1]); g.status='won';g.rescued=3; assert.equal(evaluateRun(g,SEEDS[1]).stars[1],true);g.events.push({type:'reroute_used'});assert.equal(evaluateRun(g,SEEDS[1]).stars[1],false); });
test('progression ignores actions from an earlier retry when scoring the current run', () => { const g=createGame(SEEDS[1]); g.events.unshift({type:'reroute_used'}); g.status='won'; g.rescued=3; assert.equal(evaluateRun(g,SEEDS[1]).usedReroute,false); });
test('each operation has an achievable bonus goal and starlight supply B changes the rescue order', () => {
  for (const [index,variant,trace] of [[0,0,SEEDS[0].winningTrace],[1,0,SEEDS[1].winningTrace],[2,1,SEEDS[2].alternativeTrace]]) { const g=createGame(SEEDS[index],variant); play(g,trace); assert.equal(evaluateRun(g,SEEDS[index]).stars[1],true,SEEDS[index].id); }
  const primary=createGame(SEEDS[2],0); play(primary,SEEDS[2].winningTrace); assert.notEqual(evaluateRun(primary,SEEDS[2]).rescueOrder[0],'house');
});
