// 자동 생성 파일입니다. game.js, seeds.js, progression.js, audio.js, app.js를 수정한 뒤 npm run build를 실행하세요.
'use strict';
const W = 6, H = 9;
const N = 1, E = 2, S = 4, WST = 8, ALL = 15;
const SAVE_SCHEMA_VERSION = 3;
const HAND_SIZE = 3;
const DIRS = [[0, -1, N, S], [1, 0, E, WST], [0, 1, S, N], [-1, 0, WST, E]];
const key = (x, y) => `${x},${y}`;
const clone = value => JSON.parse(JSON.stringify(value));

const PIECES = {
  line: [{ x: 0, y: 0, ports: WST | E }, { x: 1, y: 0, ports: WST | E }, { x: 2, y: 0, ports: WST | E }],
  elbow: [{ x: 0, y: 0, ports: WST | E }, { x: 1, y: 0, ports: WST | S }, { x: 1, y: 1, ports: N | S }],
  corner: [{ x: 0, y: 0, ports: WST | E | S }, { x: 1, y: 0, ports: WST | E }, { x: 0, y: 1, ports: N | S }],
  tee: [{ x: 0, y: 0, ports: WST | E }, { x: 1, y: 0, ports: WST | E | S }, { x: 2, y: 0, ports: WST | E }, { x: 1, y: 1, ports: N | S }],
  zig: [{ x: 0, y: 0, ports: WST | E }, { x: 1, y: 0, ports: WST | S }, { x: 1, y: 1, ports: N | E }, { x: 2, y: 1, ports: WST | E }],
  stub: [{ x: 0, y: 0, ports: WST | E }, { x: 1, y: 0, ports: WST | S }],
  cross: [{ x: 0, y: 0, ports: WST | E | S }, { x: 1, y: 0, ports: WST | E | S }, { x: 0, y: 1, ports: WST | E | N }, { x: 1, y: 1, ports: WST | E | N }],
  fork: [{ x: 0, y: 0, ports: WST | E | S }, { x: 1, y: 0, ports: WST | E | S }, { x: 0, y: 1, ports: N | E | S }, { x: 1, y: 1, ports: N | WST | E }],
  fan: [{ x: 0, y: 0, ports: WST | E | S }, { x: 1, y: 0, ports: WST | E | S }, { x: 0, y: 1, ports: N | WST | E }, { x: 1, y: 1, ports: N | WST | S }]
};

function rotateCells(cells, times = 1) {
  let out = cells.map(c => ({ ...c }));
  for (let t = 0; t < (times % 4 + 4) % 4; t++) {
    const maxY = Math.max(...out.map(c => c.y));
    out = out.map(c => ({ ...c, x: maxY - c.y, y: c.x, ports: ((c.ports << 1) & ALL) | ((c.ports & WST) ? N : 0) }));
    const minX = Math.min(...out.map(c => c.x)), minY = Math.min(...out.map(c => c.y));
    out.forEach(c => { c.x -= minX; c.y -= minY; });
  }
  return out;
}
function powerSet(cells) {
  const start = [...cells.values()].find(c => c.kind === 'substation');
  if (!start) return new Set();
  const powered = new Set([key(start.x, start.y)]), queue = [start];
  while (queue.length) {
    const cell = queue.shift(), ports = cell.kind === 'substation' ? ALL : cell.ports || 0;
    for (const [dx, dy, mine, theirs] of DIRS) {
      if (!(ports & mine)) continue;
      const next = cells.get(key(cell.x + dx, cell.y + dy));
      if (next && ((next.kind === 'substation' ? ALL : next.ports || 0) & theirs) && !powered.has(key(next.x, next.y))) {
        powered.add(key(next.x, next.y)); queue.push(next);
      }
    }
  }
  return powered;
}
function refreshOffers(game) { game.offers = game.hand.map(card => card.pieceId); }
function cardFor(game, cardOrPiece) {
  return game.hand.find(card => card.id === cardOrPiece) || game.hand.find(card => card.pieceId === cardOrPiece) || null;
}
function addFacilityCells(cells, facility) {
  const footprint = facility.cells || [{ x: facility.x, y: facility.y, entryMask: facility.entryMask }];
  for (const point of footprint) {
    const x = point.x, y = point.y, existing = cells.get(key(x, y)) || {};
    cells.set(key(x, y), { ...existing, x, y, kind: 'facility', facilityId: facility.id, ports: point.entryMask ?? facility.entryMask ?? existing.ports ?? 0 });
  }
}
function buildDeck(seed, variantIndex) {
  const variants = seed.supplyDecks?.length ? seed.supplyDecks : [seed.pieceSequence || Object.keys(PIECES)];
  const chosen = variants[((variantIndex % variants.length) + variants.length) % variants.length];
  return chosen.map((pieceId, index) => ({ id: `v${((variantIndex % variants.length) + variants.length) % variants.length}-c${index}`, pieceId }));
}
function createGame(seed, variantIndex = 0) {
  const cells = new Map(seed.cells.map(item => [key(item.x, item.y), { ...item }]));
  const facilities = clone(seed.facilities).map((facility, index) => ({ ...facility, id: facility.id || `${seed.id}-facility-${index}` }));
  facilities.forEach(facility => addFacilityCells(cells, facility));
  const game = { schemaVersion: SAVE_SCHEMA_VERSION, seed: seed.id, variantIndex: ((variantIndex % (seed.supplyDecks?.length || 1)) + (seed.supplyDecks?.length || 1)) % (seed.supplyDecks?.length || 1), cells, facilities, hand: [], drawPile: buildDeck(seed, variantIndex), offers: [], turn: 0, turnLimit: seed.turnLimit ?? 10, rescued: 0, status: 'playing', undo: null, undoUsed: false, rerouteUsed: false, events: [], hazardGroups: clone(seed.hazardGroups || []), failureMode: seed.failureMode || 'two_deadlines' };
  drawOffers(game);
  game.events.push({ type: 'run_start', seed: seed.id, variant_index: game.variantIndex, tutorial: false, hand_card_ids: game.hand.map(card => card.id), offered_piece_ids: [...game.offers] });
  return game;
}
function drawOffers(game) {
  while (game.hand.length < HAND_SIZE && game.drawPile.length) game.hand.push(game.drawPile.shift());
  refreshOffers(game); return game.hand;
}
function getNextCards(game, count = 3) { return game.drawPile.slice(0, Math.max(0, count)); }
function placement(game, cardOrPiece, rotation, ax, ay) {
  const card = cardFor(game, cardOrPiece), pieceId = card?.pieceId || cardOrPiece;
  const shape = PIECES[pieceId] || [];
  const cells = rotateCells(shape, rotation).map(c => ({ ...c, x: c.x + ax, y: c.y + ay }));
  const powered = powerSet(game.cells), checks = { inBounds: true, empty: true, connected: false, offered: Boolean(card) };
  let contact = false;
  for (const c of cells) {
    if (c.x < 0 || c.x >= W || c.y < 0 || c.y >= H) checks.inBounds = false;
    if (game.cells.has(key(c.x, c.y))) checks.empty = false;
    for (const [dx, dy, mine, theirs] of DIRS) if (c.ports & mine) {
      const n = game.cells.get(key(c.x + dx, c.y + dy));
      if (n && powered.has(key(n.x, n.y)) && ((n.kind === 'substation' ? ALL : n.ports || 0) & theirs)) contact = true;
    }
  }
  checks.connected = contact;
  return { legal: game.status === 'playing' && cells.length > 0 && checks.offered && checks.inBounds && checks.empty && checks.connected, cells, powered, contact, checks, card, pieceId };
}
function snapshot(game) { return serialize({ ...game, undo: null }); }
function reroute(game, handCardId, previewIndex) {
  const handIndex = game.hand.findIndex(card => card.id === handCardId);
  if (game.status !== 'playing' || game.rerouteUsed || handIndex < 0 || !Number.isInteger(previewIndex) || previewIndex < 0 || previewIndex >= game.drawPile.length) return { ok: false, reason: 'unavailable' };
  if (!game.undoUsed) game.undo = snapshot(game);
  const handCard = game.hand[handIndex], nextCard = game.drawPile[previewIndex];
  game.hand[handIndex] = nextCard; game.drawPile[previewIndex] = handCard; game.rerouteUsed = true; refreshOffers(game);
  game.events.push({ type: 'reroute_used', turn: game.turn, hand_card_id: handCard.id, received_card_id: nextCard.id, preview_index: previewIndex, hand_card_ids: game.hand.map(card => card.id) });
  return { ok: true, exchanged: { handCard, nextCard } };
}
function applyPlacement(game, cardOrPiece, rotation, x, y) {
  const result = placement(game, cardOrPiece, rotation, x, y); if (!result.legal) return { ok: false, reason: 'illegal' };
  if (!game.undoUsed) game.undo = snapshot(game);
  const crisisBefore = game.facilities.map(f => ({ id: f.id, type: f.type, crisis: f.crisis }));
  result.cells.forEach(cell => game.cells.set(key(cell.x, cell.y), { ...cell, kind: 'piece' }));
  game.turn++;
  const pieceEvent = { type: 'piece_place', turn: game.turn, piece: result.pieceId, card_id: result.card.id, rotation, x, y, offered_piece_ids: [...game.offers], crisis_before: crisisBefore, undo_used: game.undoUsed };
  game.events.push(pieceEvent);
  game.hand.splice(game.hand.indexOf(result.card), 1); refreshOffers(game);
  const outcome = resolveTurn(game);
  pieceEvent.crisis_after = game.facilities.map(f => ({ id: f.id, type: f.type, crisis: f.crisis })); pieceEvent.powered_count = powerSet(game.cells).size; pieceEvent.reachable_facilities = outcome.reachableFacilities;
  if (game.status === 'playing') { drawOffers(game); checkNoMoves(game); }
  return { ok: true, outcome };
}
function cellsForFacility(game, facility) { return [...game.cells.values()].filter(cell => cell.facilityId === facility.id); }
function clearHazards(game, groupId) {
  const group = game.hazardGroups.find(item => item.id === groupId) || game.hazardGroups.find(item => item.type === 'fire');
  const targets = group?.cells || [...game.cells.values()].filter(cell => cell.kind === 'fire').map(cell => ({ x: cell.x, y: cell.y }));
  targets.forEach(({ x, y }) => { const cell = game.cells.get(key(x, y)); if (cell?.kind === 'fire' || cell?.hazardGroupId === group?.id) game.cells.delete(key(x, y)); });
}
function resolveTurn(game) {
  const powered = powerSet(game.cells);
  const reached = game.facilities.filter(f => !f.rescued && cellsForFacility(game, f).some(cell => powered.has(key(cell.x, cell.y)))).sort((a, b) => ['hospital', 'fire_station', 'house'].indexOf(a.type) - ['hospital', 'fire_station', 'house'].indexOf(b.type));
  for (const f of reached) {
    const crisisBefore = f.crisis; f.rescued = true; game.rescued++;
    game.events.push({ type: 'facility_rescue', facility: f.type, facility_id: f.id, turn: game.turn, crisis_before: crisisBefore, crisis_after: f.crisis });
    if (f.type === 'hospital') {
      game.facilities.filter(other => !other.rescued).forEach(other => { other.crisis += 2; });
      cellsForFacility(game, f).forEach(cell => { cell.ports = ALL; cell.kind = 'facility'; });
    }
    if (f.type === 'fire_station') clearHazards(game, f.hazardGroupId);
    if (f.type === 'house') cellsForFacility(game, f).forEach(cell => game.cells.delete(key(cell.x, cell.y)));
  }
  game.facilities.filter(f => !f.rescued).forEach(f => { f.crisis = Math.max(0, f.crisis - 1); });
  const reachableFacilities = reached.map(f => f.type);
  if (game.facilities.every(f => f.rescued)) { game.status = 'won'; game.events.push({ type: 'run_complete', turn: game.turn, turns: game.turn, rescued: game.rescued, duration_ms: null, reachable_facilities: reachableFacilities }); return { reachableFacilities }; }
  const deadlineCount = game.facilities.filter(f => !f.rescued && f.crisis <= 0).length;
  if ((game.failureMode === 'any_deadline' && deadlineCount >= 1) || (game.failureMode !== 'any_deadline' && deadlineCount >= 2)) { game.status = 'lost'; game.events.push({ type: 'run_fail', reason: 'crisis', turn: game.turn, rescued: game.rescued, duration_ms: null, reachable_facilities: reachableFacilities }); return { reachableFacilities }; }
  if (game.turn >= game.turnLimit) { game.status = 'lost'; game.events.push({ type: 'run_fail', reason: 'turn_limit', turn: game.turn, rescued: game.rescued, duration_ms: null, reachable_facilities: reachableFacilities }); }
  return { reachableFacilities };
}
function checkNoMoves(game) { if (game.status === 'playing' && !hasAnyPlacement(game)) { game.status = 'lost'; game.events.push({ type: 'run_fail', reason: 'no_moves', turn: game.turn, rescued: game.rescued, duration_ms: null, offered_piece_ids: [...game.offers] }); return true; } return false; }
function listLegalPlacements(game, cardOrPiece) { const options = []; for (let rotation = 0; rotation < 4; rotation++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (placement(game, cardOrPiece, rotation, x, y).legal) options.push({ rotation, x, y }); return options; }
function hasAnyPlacement(game) { return game.hand.some(card => listLegalPlacements(game, card.id).length > 0); }
function undo(game) { if (!game.undo || game.undoUsed) return false; const restored = deserialize(game.undo); restored.undo = null; restored.undoUsed = true; Object.assign(game, restored); game.events.push({ type: 'undo_used', turn: game.turn, undo_used: true }); return true; }
function serialize(game) { return JSON.stringify({ ...game, schemaVersion: SAVE_SCHEMA_VERSION, cells: [...game.cells.values()] }); }
function deserialize(text) {
  const raw = typeof text === 'string' ? JSON.parse(text) : text, validNumber = value => Number.isFinite(value);
  const validCards = cards => Array.isArray(cards) && cards.every(card => card && typeof card.id === 'string' && typeof card.pieceId === 'string' && PIECES[card.pieceId]);
  const allCards = raw && [...(raw.hand || []), ...(raw.drawPile || [])];
  const valid = raw && raw.schemaVersion === SAVE_SCHEMA_VERSION && typeof raw.seed === 'string' && Number.isInteger(raw.variantIndex) && Array.isArray(raw.cells) && raw.cells.every(c => c && validNumber(c.x) && validNumber(c.y) && typeof c.kind === 'string') && Array.isArray(raw.facilities) && raw.facilities.every(f => typeof f.id === 'string') && Array.isArray(raw.events) && validCards(raw.hand) && raw.hand.length <= HAND_SIZE && validCards(raw.drawPile) && new Set(allCards.map(card => card.id)).size === allCards.length && Array.isArray(raw.offers) && raw.offers.every(id => PIECES[id]) && raw.offers.join('|') === raw.hand.map(card => card.pieceId).join('|') && validNumber(raw.turn) && validNumber(raw.turnLimit) && validNumber(raw.rescued) && ['playing', 'won', 'lost'].includes(raw.status) && typeof raw.undoUsed === 'boolean' && typeof raw.rerouteUsed === 'boolean' && Array.isArray(raw.hazardGroups) && ['two_deadlines', 'any_deadline'].includes(raw.failureMode) && (raw.undo === null || typeof raw.undo === 'string');
  if (!valid) throw new Error('Unsupported or corrupted save'); return { ...raw, cells: new Map(raw.cells.map(c => [key(c.x, c.y), c])) };
}
function getPowered(game) { return powerSet(game.cells); }
function previewPlacement(game, cardOrPiece, rotation, x, y) { const candidate = placement(game, cardOrPiece, rotation, x, y); if (!candidate.legal) return { ...candidate, reachableFacilities: [], poweredGain: 0 }; const before = powerSet(game.cells).size, simulated = deserialize(serialize(game)); applyPlacement(simulated, candidate.card.id, rotation, x, y); const pieceEvent = [...simulated.events].reverse().find(e => e.type === 'piece_place'); return { ...candidate, reachableFacilities: pieceEvent?.reachable_facilities || [], poweredGain: Math.max(0, powerSet(simulated.cells).size - before) }; }


const traceA = [['fork',0,3,2],['corner',2,1,3],['fan',0,1,1],['tee',2,3,0],['line',1,3,5],['elbow',0,4,4],['cross',3,4,6]];
const alternativeA = [['line',1,3,5],['corner',3,3,2],['fork',3,1,3],['fan',0,1,1],['zig',1,0,5],['elbow',0,4,4],['cross',3,4,6]];
const traceB = [['fork',2,3,3],['corner',0,1,3],['fan',0,3,1],['tee',3,2,5],['zig',0,0,1],['line',3,1,5]];
const alternativeB = [['fan',0,1,2],['stub',1,3,3],['fork',0,3,1],['line',0,0,1],['corner',0,0,4],['zig',3,1,5]];
const traceC = [['fork',1,2,5],['corner',1,1,7],['fan',1,3,7],['tee',3,1,3],['zig',1,3,1],['stub',3,4,5]];
const alternativeC = [['fan',3,3,5],['corner',1,2,7],['fork',2,4,3],['zig',1,3,1],['elbow',3,1,4],['stub',1,1,6]];
const deck = order => Array.from({ length: 4 }, () => order).flat();
const supplyA = deck(['fork','line','elbow','corner','fan','tee','zig','stub','cross']);
const supplyB = deck(['fan','stub','line','corner','fork','zig','elbow','tee','cross']);
const baseCells = (sub, rubble) => [{ x:sub[0], y:sub[1], kind:'substation' }, ...rubble.map(([x,y]) => ({x,y,kind:'rubble'}))];

const SEEDS = [
  { id:'neighborhood-a', name:'해솔동', episode:'1', theme:'sunny', mood:'햇살 주택가 · 골목 화재', callout:'화재를 지우면 다음 전선이 지나갈 칸이 열립니다.', title:'첫 불빛', story:'소방서를 깨워 두 칸의 화재를 지우고 골목을 잇습니다.', challenge:{kind:'turns',value:8,label:'8턴 안에 복구'}, turnLimit:10,
    cells:[...baseCells([3,4], [[0,0],[5,2],[2,6]]), {x:3,y:0,kind:'fire',hazardGroupId:'a-fire'}, {x:3,y:1,kind:'fire',hazardGroupId:'a-fire'}],
    facilities:[{id:'a-fire',type:'fire_station',x:5,y:3,entryMask:WST,hazardGroupId:'a-fire',crisis:7,priority:0},{id:'a-hospital',type:'hospital',x:0,y:1,entryMask:E,crisis:9,priority:1},{id:'a-house',type:'house',x:4,y:8,entryMask:N,crisis:11,priority:2}],
    hazardGroups:[{id:'a-fire',type:'fire',cells:[{x:3,y:0},{x:3,y:1}]}], supplyDecks:[supplyA,supplyB], winningTrace:traceA, alternativeTrace:alternativeA },
  { id:'neighborhood-b', name:'푸른시장', episode:'2', theme:'market', mood:'비 내리는 시장 · 병원 골든타임', callout:'병원을 먼저 살리면 다른 시설의 위기 시간이 늘어납니다.', title:'골든타임', story:'병원의 마지막 전력을 되살려 다른 시설에 시간을 보탭니다.', challenge:{kind:'reroute',label:'리라우트 없이 복구'}, turnLimit:10, failureMode:'any_deadline',
    cells:[...baseCells([2,4], [[1,0],[5,2],[0,6],[3,8]]), {x:0,y:0,kind:'fire',hazardGroupId:'b-fire'}],
    facilities:[{id:'b-hospital',type:'hospital',x:0,y:3,entryMask:E,crisis:8,priority:0},{id:'b-house',type:'house',x:5,y:1,entryMask:WST,crisis:2,priority:1},{id:'b-fire',type:'fire_station',x:1,y:8,entryMask:N,hazardGroupId:'b-fire',crisis:8,priority:2}],
    hazardGroups:[{id:'b-fire',type:'fire',cells:[{x:0,y:0}]}], supplyDecks:[supplyA,supplyB], winningTrace:traceB, alternativeTrace:alternativeB },
  { id:'neighborhood-c', name:'별빛골목', episode:'3', theme:'night', mood:'밤 골목 · 주민 대피', callout:'주택 두 칸이 비면 새로운 우회로가 열립니다.', title:'집으로 가는 길', story:'두 칸을 차지한 주택을 구조해 막힌 골목을 동시에 엽니다.', challenge:{kind:'first_rescue',value:'house',label:'주택을 가장 먼저 구조'}, turnLimit:10,
    cells:[...baseCells([3,4], [[1,8],[5,6],[0,4]]), {x:0,y:8,kind:'fire',hazardGroupId:'c-fire'}],
    facilities:[{id:'c-house',type:'house',x:5,y:5,entryMask:WST,crisis:7,priority:0,cells:[{x:5,y:5,entryMask:WST},{x:5,y:4,entryMask:WST}]},{id:'c-fire',type:'fire_station',x:0,y:7,entryMask:E,hazardGroupId:'c-fire',crisis:9,priority:1},{id:'c-hospital',type:'hospital',x:4,y:0,entryMask:S,crisis:11,priority:2}],
    hazardGroups:[{id:'c-fire',type:'fire',cells:[{x:0,y:8}]}], supplyDecks:[supplyA,supplyB], winningTrace:traceC, alternativeTrace:alternativeC }
];

const PROGRESS_SCHEMA_VERSION = 1;
function emptyProgress(seedCount) { return { schemaVersion: PROGRESS_SCHEMA_VERSION, unlocked: 1, districts: Array.from({ length: seedCount }, () => ({ stars:[false,false,false], bestScore:0, bestTurns:null })) }; }
function evaluateRun(game, seed) {
  // 재도전 전 기록은 분석 로그로 남기되, 별 판정은 마지막 run_start 이후 행동만 사용한다.
  const lastRunStart = game.events.map(event => event.type).lastIndexOf('run_start');
  const runEvents = game.events.slice(Math.max(0, lastRunStart));
  const won = game.status === 'won', rescues = runEvents.filter(event => event.type === 'facility_rescue'), usedHint = runEvents.some(event => event.type === 'hint_used'), usedUndo = runEvents.some(event => event.type === 'undo_used'), usedReroute = runEvents.some(event => event.type === 'reroute_used');
  let challenge = false;
  if (seed.challenge.kind === 'turns') challenge = won && game.turn <= seed.challenge.value;
  if (seed.challenge.kind === 'first_rescue') challenge = won && rescues[0]?.facility === seed.challenge.value;
  if (seed.challenge.kind === 'reroute') challenge = won && !usedReroute;
  const independent = won && !usedHint && !usedUndo;
  const stars = [won, challenge, independent], score = won ? 1000 + game.rescued * 300 + Math.max(0, game.turnLimit - game.turn) * 100 - (usedHint ? 150 : 0) - (usedUndo ? 100 : 0) - (usedReroute ? 50 : 0) : game.rescued * 200;
  return { stars, starCount:stars.filter(Boolean).length, score:Math.max(0,score), usedHint, usedUndo, usedReroute, rescueOrder:rescues.map(event=>event.facility) };
}
function recordRun(progress, districtIndex, result) { const next=JSON.parse(JSON.stringify(progress)), record=next.districts[districtIndex]; record.stars=record.stars.map((earned,index)=>earned||result.stars[index]);record.bestScore=Math.max(record.bestScore,result.score);if(result.stars[0]){record.bestTurns=record.bestTurns==null?result.turns:Math.min(record.bestTurns,result.turns);next.unlocked=Math.min(next.districts.length,Math.max(next.unlocked,districtIndex+2));}return next; }
function parseProgress(text, seedCount) { try { const raw=typeof text==='string'?JSON.parse(text):text;if(!raw||raw.schemaVersion!==PROGRESS_SCHEMA_VERSION||!Number.isInteger(raw.unlocked)||!Array.isArray(raw.districts)||raw.districts.length!==seedCount||raw.districts.some(item=>!Array.isArray(item.stars)||item.stars.length!==3||item.stars.some(star=>typeof star!=='boolean')))throw new Error('invalid');return raw;}catch{return emptyProgress(seedCount);} }

// Web Audio is optional: the game remains fully playable in browsers that do not provide it.
const MOTIFS = {
  sunny: {
    tempo: 0.46,
    wave: 'triangle',
    notes: [[0, 392, .13], [.5, 523, .11], [1, 587, .12], [1.5, 659, .14], [2, 587, .1], [2.5, 523, .1], [3, 440, .16], [3.5, 523, .12]]
  },
  market: {
    tempo: 0.38,
    wave: 'sine',
    notes: [[0, 294, .12], [.75, 349, .1], [1.5, 392, .12], [2.25, 349, .1], [3, 330, .13], [3.5, 294, .11]]
  },
  night: {
    tempo: 0.62,
    wave: 'sine',
    notes: [[0, 523, .24], [1, 659, .18], [2, 784, .2], [3, 659, .18], [4, 587, .24], [5, 523, .3]]
  }
};

const SFX = {
  select: [[660, 0, .06, 'sine', .42]],
  rotate: [[480, 0, .07, 'triangle', .4], [620, .055, .07, 'triangle', .35]],
  invalid: [[145, 0, .12, 'sawtooth', .3], [120, .07, .1, 'square', .2]],
  connect: [[392, 0, .1, 'triangle', .45], [587, .065, .13, 'sine', .42]],
  rescue: [[523, 0, .11, 'sine', .42], [659, .075, .13, 'sine', .4], [784, .15, .17, 'triangle', .35]],
  hospital: [[659, 0, .1, 'sine', .36], [784, .08, .16, 'sine', .38]],
  fire_station: [[196, 0, .12, 'square', .24], [392, .09, .15, 'triangle', .4], [587, .19, .18, 'sine', .34]],
  house: [[523, 0, .1, 'triangle', .33], [659, .08, .14, 'sine', .32]],
  reroute: [[330, 0, .08, 'triangle', .34], [440, .065, .08, 'triangle', .34], [554, .13, .1, 'triangle', .32]],
  win: [[523, 0, .13, 'sine', .38], [659, .1, .13, 'sine', .38], [784, .2, .22, 'triangle', .42]],
  fail: [[294, 0, .15, 'sawtooth', .24], [220, .11, .24, 'sine', .3]]
};

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

class AudioManager {
  constructor({ musicEnabled = true, sfxEnabled = true, masterVolume = 0.12 } = {}) {
    this.musicEnabled = Boolean(musicEnabled);
    this.sfxEnabled = Boolean(sfxEnabled);
    this.masterVolume = Math.max(0, Math.min(.25, masterVolume));
    this.context = null;
    this.master = null;
    this.musicTimer = null;
    this.musicNodes = [];
    this.motif = 'sunny';
    this.urgency = 0;
    this.lastSfx = new Map();
    this.destroyed = false;
    this.onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') void this.suspend();
      else if (this.context && this.musicEnabled) void this.resume();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  setMusicEnabled(enabled) { this.musicEnabled = Boolean(enabled); if (!this.musicEnabled) this.stopMusic(); else this.scheduleMusic(); }
  setSfxEnabled(enabled) { this.sfxEnabled = Boolean(enabled); }
  setEnabled({ musicEnabled = this.musicEnabled, sfxEnabled = this.sfxEnabled } = {}) { this.setMusicEnabled(musicEnabled); this.setSfxEnabled(sfxEnabled); }

  // Call this from a click, tap, or key handler. It is deliberately not called during module load.
  async unlock() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context || this.destroyed) return false;
    try {
      if (!this.context) {
        this.context = new Context();
        this.master = this.context.createGain();
        this.master.gain.value = this.masterVolume;
        this.master.connect(this.context.destination);
      }
      if (this.context.state === 'suspended') await this.context.resume();
      this.scheduleMusic();
      return this.context.state === 'running';
    } catch { return false; }
  }

  async resume() { return this.unlock(); }
  async suspend() {
    this.stopMusic();
    if (this.context?.state === 'running') { try { await this.context.suspend(); } catch {} }
  }

  startMission(motif = 'sunny') {
    const nextMotif = MOTIFS[motif] ? motif : 'sunny';
    if (nextMotif === this.motif && this.musicTimer) return;
    this.motif = nextMotif;
    this.stopMusic();
    this.scheduleMusic();
  }

  setUrgency(level = 0) {
    const nextUrgency = Math.max(0, Math.min(1, Number(level) || 0));
    if (Math.abs(nextUrgency - this.urgency) < .05) return;
    this.urgency = nextUrgency;
    if (this.context?.state === 'running' && this.musicEnabled) this.scheduleMusic(true);
  }

  playSfx(name, { force = false } = {}) {
    if (!this.sfxEnabled || !SFX[name] || !this.context || this.context.state !== 'running') return false;
    const last = this.lastSfx.get(name) || -Infinity;
    if (!force && now() - last < 70) return false;
    this.lastSfx.set(name, now());
    for (const [frequency, delay, duration, wave, volume] of SFX[name]) this.tone(frequency, delay, duration, wave, volume);
    return true;
  }

  tone(frequency, delay, duration, wave = 'sine', volume = .4, target = this.master) {
    if (!this.context || this.context.state !== 'running' || !target) return null;
    const start = this.context.currentTime + delay;
    try {
      const oscillator = this.context.createOscillator(), gain = this.context.createGain();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(.0001, volume), start + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(gain).connect(target);
      oscillator.start(start); oscillator.stop(start + duration + .03);
      return oscillator;
    } catch { return null; }
  }

  scheduleMusic(restart = false) {
    if (restart) this.stopMusic();
    if (!this.musicEnabled || !this.context || this.context.state !== 'running' || this.musicTimer) return;
    const motif = MOTIFS[this.motif];
    const cycleSeconds = Math.max(...motif.notes.map(([beat, , duration]) => beat * motif.tempo + duration)) + .12;
    const playLoop = () => {
      if (!this.musicEnabled || !this.context || this.context.state !== 'running' || this.destroyed) return;
      // Every note from the prior cycle has finished before this point; retaining it would grow references forever.
      this.musicNodes = [];
      const base = this.context.currentTime + .035;
      for (const [beat, frequency, duration] of motif.notes) this.musicNodes.push(this.tone(frequency, beat * motif.tempo, duration, motif.wave, .055));
      if (this.motif === 'market') this.scheduleRain(base, motif.tempo * 4);
      if (this.motif === 'night') this.scheduleBell(base, motif.tempo * 3);
      if (this.urgency > 0) this.scheduleUrgency(base, motif.tempo * 4);
      this.musicNodes = this.musicNodes.filter(Boolean);
      this.musicTimer = setTimeout(() => { this.musicTimer = null; playLoop(); }, Math.max(500, cycleSeconds * 1000));
    };
    playLoop();
  }

  scheduleRain(base, length) {
    const count = 5;
    for (let i = 0; i < count; i++) this.tone(900 + i * 87, (base - this.context.currentTime) + i * length / count, .025, 'sine', .012);
  }
  scheduleBell(base, length) {
    this.tone(1047, base - this.context.currentTime + length * .35, .3, 'sine', .026);
    this.tone(784, base - this.context.currentTime + length * .55, .24, 'sine', .02);
  }
  scheduleUrgency(base, length) {
    const volume = .018 + this.urgency * .03;
    this.tone(92, base - this.context.currentTime, .07, 'sine', volume);
    this.tone(92, base - this.context.currentTime + length * .5, .07, 'sine', volume);
  }

  stopMusic() {
    if (this.musicTimer) { clearTimeout(this.musicTimer); this.musicTimer = null; }
    for (const node of this.musicNodes) { try { node?.stop(); } catch {} }
    this.musicNodes = [];
  }
  stop() { this.stopMusic(); }
  async destroy() {
    this.destroyed = true; this.stopMusic();
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibilityChange);
    if (this.context && this.context.state !== 'closed') { try { await this.context.close(); } catch {} }
    this.context = null; this.master = null;
  }
}

const createAudioManager = options => new AudioManager(options);


const saveKey = 'project-lightup-save-v4';
const progressKey = 'project-lightup-progress-v1';
const audioKey = 'project-lightup-audio-v1';
const $ = selector => document.querySelector(selector);
const pieceNames = {
  line:['직선 전선','양끝으로 이어지는 3칸'], elbow:['굽은 전선','서쪽에서 남쪽으로 이어지는 길'], corner:['갈림 전선','세 방향으로 확장하는 분기'],
  tee:['삼거리 전선','좌·우·아래로 계속 확장'], zig:['지그재그','비껴 가며 양끝으로 연결'], stub:['짧은 굽이','두 칸으로 방향을 전환'],
  cross:['광장 전선','네 칸을 묶는 조각'], fork:['분배기','넓게 퍼지는 4칸'], fan:['역분배기','반대로 퍼지는 4칸']
};
const facilityMeta = {
  hospital:{ name:'병원', effect:'다른 시설 위기 +2' }, fire_station:{ name:'소방서', effect:'화재 2칸 제거' }, house:{ name:'주택', effect:'두 칸 골목 동시 개방' }
};
const iconFiles = {
  hospital:'facility-hospital.svg', fire_station:'facility-fire-station.svg', house:'facility-house.svg',
  substation:'map-substation.svg', fire:'map-fire.svg', rubble:'map-rubble.svg', star:'ui-star.svg'
};
const icon = (type, label = '') => `<img class="game-icon icon-${type}" src="assets/icons/${iconFiles[type]}" alt="${label}">`;

let districtIndex = 0;
let currentSeed = SEEDS[districtIndex];
let progress = loadProgress();
let game;
let selectedCardId = null;
let rotation = 0;
let anchor = null;
let highlightedHint = null;
let lastPreviewKey = '';
let feedbackTimer = null;
let runStartedAt = Date.now();
let audioSettings;
try { audioSettings = JSON.parse(localStorage.getItem(audioKey) || '{}'); } catch { audioSettings = {}; }
const audio = createAudioManager({ musicEnabled: audioSettings.music !== false, sfxEnabled: audioSettings.sfx !== false });

function loadProgress() { return parseProgress(localStorage.getItem(progressKey), SEEDS.length); }
function saveProgress() { try { localStorage.setItem(progressKey, JSON.stringify(progress)); } catch {} }
function save() { try { localStorage.setItem(saveKey, JSON.stringify({ districtIndex, game: serialize(game) })); } catch {} }

function unlockAudio() { void audio.unlock(); }
function playSfx(name) { void audio.unlock().then(() => audio.playSfx(name)); }
function persistAudio() { try { localStorage.setItem(audioKey, JSON.stringify({ music: audio.musicEnabled, sfx: audio.sfxEnabled })); } catch {} }
const selectedCard = () => game.hand.find(card => card.id === selectedCardId) || game.hand[0] || null;

function clearTransientFeedback() {
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer = null;
  const toast = $('#event-toast'), vfx = $('#event-vfx');
  if (toast) { toast.textContent = ''; toast.className = 'event-toast'; }
  if (vfx) { vfx.innerHTML = ''; vfx.className = 'event-vfx'; }
}

function latestEvent(type) { return [...game.events].reverse().find(event => event.type === type); }

function operatorState() {
  const rescuedNow = latestEvent('facility_rescue');
  const unresolved = game.facilities.filter(facility => !facility.rescued);
  const urgent = unresolved.some(facility => facility.crisis <= 3) || game.turnLimit - game.turn <= 3;
  if (game.status === 'won' || rescuedNow?.turn === game.turn) return 'cheer';
  if (game.status === 'lost' || urgent || game.turn > 0) return 'alert';
  return 'calm';
}

function operatorDialogue() {
  if (game.status === 'won') return `해냈어요! ${currentSeed.name}의 불빛이 모두 돌아왔어요.`;
  if (game.status === 'lost') return '아직 끝난 건 아니에요. 연결 순서를 바꿔 다시 진입해요.';
  const rescuedNow = latestEvent('facility_rescue');
  if (rescuedNow?.turn === game.turn) {
    if (rescuedNow.facility === 'fire_station') return '소방서 전력 복구! 방수 장비가 켜졌어요. 화재를 완전히 진압합니다!';
    if (rescuedNow.facility === 'hospital') return '병원 전력이 돌아왔어요! 비상 대응 시간이 조금 늘어났습니다.';
    return '주택 구조 완료! 주민들이 밝아진 골목으로 나오고 있어요.';
  }
  const unresolved = game.facilities.filter(facility => !facility.rescued);
  const danger = [...unresolved].sort((a,b) => a.crisis - b.crisis)[0];
  if (danger?.crisis <= 3) return `${facilityMeta[danger.type].name}이 위험해요. 앞으로 ${danger.crisis}턴, 연결을 서둘러요!`;
  if (game.turn === 0) return currentSeed.callout;
  const lines = ['좋아요, 전력이 골목 안쪽으로 퍼지고 있어요.', '포트 끝이 맞닿는지 확인해요. 다음 연결이 길을 결정합니다.', '전력 흐름 안정적이에요. 이제 구조 대상 쪽으로 꺾어 볼까요?'];
  return lines[(game.turn - 1) % lines.length];
}

function preferredCommand() {
  const trace = game.variantIndex === 1 ? currentSeed.alternativeTrace : currentSeed.winningTrace;
  const command = trace?.[game.turn];
  if (!command) return null;
  const card = game.hand.find(item => item.pieceId === command[0]);
  return card && placement(game, card.id, command[1], command[2], command[3]).legal ? [card.id, ...command.slice(1)] : null;
}

// 선택 직후부터 실제로 놓을 수 있는 방향을 보여줘, 추천 버튼이 가능성을 만들어내는 것처럼 보이지 않게 한다.
function choosePlayableState(preferTrace = true) {
  const preferred = preferTrace ? preferredCommand() : null;
  if (preferred) {
    if (game.hand.some(card => card.id === preferred[0])) { selectedCardId = preferred[0]; rotation = preferred[1]; return; }
  }
  const candidates = game.hand.map(card => ({ card, options:listLegalPlacements(game, card.id) })).filter(item => item.options.length);
  if (!candidates.length) { selectedCardId = game.hand[0]?.id || null; rotation = 0; return; }
  candidates.sort((a,b) => b.options.length - a.options.length);
  selectedCardId = candidates[0].card.id;
  rotation = candidates[0].options[0].rotation;
}

function portHtml(mask, live = false) {
  return `<i class="ports ${live ? 'live' : ''}" aria-hidden="true"><b class="n ${mask & N ? 'on' : ''}"></b><b class="e ${mask & E ? 'on' : ''}"></b><b class="s ${mask & S ? 'on' : ''}"></b><b class="w ${mask & WST ? 'on' : ''}"></b></i>`;
}

function cellPresentation(cell) {
  if (!cell) return { mark:'', name:'빈 땅', type:null };
  if (cell.kind === 'substation') return { mark:icon('substation','변전소'), name:'변전소', type:'substation' };
  if (cell.kind === 'rubble') return { mark:icon('rubble','잔해'), name:'잔해', type:'rubble' };
  if (cell.kind === 'fire') return { mark:icon('fire','화재'), name:'화재', type:'fire' };
  if (cell.kind === 'facility') {
    const facility = game.facilities.find(item => item.id === cell.facilityId) || game.facilities.find(item => item.x === cell.x && item.y === cell.y);
    return facility ? { mark:icon(facility.type,facilityMeta[facility.type].name), name:facilityMeta[facility.type].name, type:facility.type } : { mark:'', name:'시설', type:null };
  }
  return { mark:'', name:'전선', type:'piece' };
}

function pieceView(pieceId, turns) {
  const cells = rotateCells(PIECES[pieceId], turns);
  const maxX = Math.max(...cells.map(cell => cell.x)), maxY = Math.max(...cells.map(cell => cell.y));
  const size = Math.min(19, Math.floor(54 / Math.max(maxX + 1, maxY + 1)));
  return `<span class="piece-view" aria-hidden="true">${cells.map(cell => `<i class="piece-bit" style="width:${size}px;height:${size}px;left:${3 + cell.x * size}px;top:${3 + cell.y * size}px">${portHtml(cell.ports,true)}</i>`).join('')}</span>`;
}

function legalAnchors(cardId, turns = rotation) {
  return new Set(listLegalPlacements(game,cardId).filter(option => option.rotation === turns).map(option => `${option.x},${option.y}`));
}

function start(index = districtIndex, priorEvents = [], persist = true, variantIndex = 0) {
  clearTransientFeedback();
  districtIndex = index;
  currentSeed = SEEDS[districtIndex];
  game = createGame(currentSeed, variantIndex);
  game.events = [...priorEvents, { type:'district_start', district:currentSeed.id, index:districtIndex }, ...game.events];
  choosePlayableState();
  anchor = null; highlightedHint = null; lastPreviewKey = ''; runStartedAt = Date.now();
  if (persist) save();
  render();
}

function logPreview(preview) {
  if (!anchor) return;
  const previewKey = `${game.turn}:${selectedCardId}:${rotation}:${anchor.x},${anchor.y}`;
  if (previewKey === lastPreviewKey) return;
  game.events.push({ type:'piece_preview', turn:game.turn + 1, card_id:selectedCardId, piece:preview.pieceId, rotation, anchor:{...anchor}, legal:preview.legal, hand_card_ids:game.hand.map(card=>card.id) });
  lastPreviewKey = previewKey;
}

function renderDistricts() {
  $('#districts').innerHTML = SEEDS.map((seed,index) => {
    const record = progress.districts[index];
    const locked = index >= progress.unlocked;
    const starCount = record.stars.filter(Boolean).length;
    return `<button class="district ${index === districtIndex ? 'active' : ''}" data-index="${index}" ${locked ? 'disabled' : ''} aria-label="${locked ? '잠김, ' : ''}${seed.name}, 별 ${starCount}개">
      <span>${locked ? '잠김' : seed.episode}</span><b>${seed.name}</b><small>${record.stars.map(star => star ? '★' : '☆').join('')}</small>
    </button>`;
  }).join('');
  document.querySelectorAll('.district:not(:disabled)').forEach(button => button.addEventListener('click', () => {
    const index = Number(button.dataset.index);
    if (index !== districtIndex && confirm(`${SEEDS[index].name} 작전을 시작할까요? 현재 작전은 새로 시작됩니다.`)) start(index, [{ type:'district_select', district:SEEDS[index].id }]);
  }));
}

function renderBriefing() {
  document.body.dataset.theme = currentSeed.theme;
  $('#episode').textContent = `EPISODE ${currentSeed.episode} · ${currentSeed.name}`;
  $('#mission-title').textContent = currentSeed.title;
  $('#mission-story').textContent = currentSeed.story;
  $('#district-mood').textContent = currentSeed.mood;
  $('#challenge-label').textContent = currentSeed.challenge.label;
  const expression = operatorState(), portrait = $('#operator-portrait'), operatorCard = $('#operator-card');
  portrait.className = `expression-${expression}`;
  portrait.alt = `현장 지휘관 미나의 ${expression === 'cheer' ? '기뻐하는' : expression === 'alert' ? '긴장한' : '평온한'} 표정`;
  operatorCard.className = `operator-card expression-${expression}`;
  $('#operator-line').textContent = operatorDialogue();
  const fire = [...game.cells.values()].find(cell => cell.kind === 'fire');
  const fireStation = game.facilities.find(facility => facility.type === 'fire_station');
  const fireAlert = $('#fire-alert');
  const house = game.facilities.find(facility => facility.type === 'house');
  fireAlert.textContent = currentSeed.id === 'neighborhood-a' && fire && fireStation && !fireStation.rescued ? `화재 2칸 확산 경보 · 소방서 위기까지 ${fireStation.crisis}턴` : currentSeed.id === 'neighborhood-b' ? '골든타임 경보 · 시설 하나라도 0턴이면 작전 종료' : house && !house.rescued ? '막힌 2칸 주택 · 구조하면 두 칸 골목이 함께 열립니다' : '';
  const urgent = game.facilities.some(facility => !facility.rescued && facility.crisis <= 3);
  document.body.dataset.danger = urgent ? 'urgent' : 'stable';
  $('#board-title').textContent = `${currentSeed.name} 전력 지도`;
  $('#operation-rule').textContent = currentSeed.id === 'neighborhood-a' ? '작전 규칙 · 소방서를 연결하면 지도 위 화재 2칸이 동시에 사라집니다.' : currentSeed.id === 'neighborhood-b' ? '작전 규칙 · 어떤 시설이든 위기 0이면 즉시 실패합니다. 병원은 다른 시설에 +2턴.' : '작전 규칙 · 두 칸짜리 주택을 구조하면 두 칸 모두 비어 골목이 열립니다.';
  $('#supply-plan').textContent = `공급 계획 ${String.fromCharCode(65 + game.variantIndex)}`;
  audio.startMission(currentSeed.theme === 'sunny' ? 'sunny' : currentSeed.theme === 'market' ? 'market' : 'night');
  audio.setUrgency(urgent ? .85 : Math.max(0, (3 - (game.turnLimit - game.turn)) / 3));
}

function renderAudioToggles() {
  const music = $('#music-toggle'), sfx = $('#sfx-toggle');
  music.textContent = audio.musicEnabled ? '♫ 음악 켬' : '♫ 음악 끔'; music.setAttribute('aria-pressed', String(audio.musicEnabled));
  sfx.textContent = audio.sfxEnabled ? '♪ 효과음 켬' : '♪ 효과음 끔'; sfx.setAttribute('aria-pressed', String(audio.sfxEnabled));
}

function renderFacilities(preview) {
  $('#facilities').innerHTML = game.facilities.map(facility => {
    const meta = facilityMeta[facility.type];
    const incoming = preview?.reachableFacilities.includes(facility.type);
    const width = facility.rescued ? 100 : Math.max(0,Math.min(100,facility.crisis / 11 * 100));
    return `<article class="facility facility-${facility.type} ${facility.rescued ? 'rescued' : ''} ${incoming ? 'incoming' : ''}">
      <div class="facility-top"><span class="facility-icon">${icon(facility.type,meta.name)}</span><b>${meta.name}</b></div>
      <small>${facility.rescued ? '구조 완료' : `위기까지 ${facility.crisis}턴`}</small><div class="crisis-track"><i style="width:${width}%"></i></div>
    </article>`;
  }).join('');
}

function renderBoard(preview) {
  const card = selectedCard(), board = $('#board'), powered = getPowered(game), available = legalAnchors(card?.id);
  board.innerHTML = '';
  for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
    const key=`${x},${y}`, cell=game.cells.get(key), previewCell=preview?.cells.find(candidate=>candidate.x===x&&candidate.y===y), presentation=cellPresentation(cell);
    const button=document.createElement('button'); button.type='button'; button.className='cell'; button.setAttribute('role','gridcell');
    if (!cell) button.classList.add('empty');
    if (available.has(key)) { button.classList.add('available'); button.innerHTML='<span class="anchor-label">놓기</span>'; }
    if (highlightedHint && highlightedHint.x===x && highlightedHint.y===y) button.classList.add('hinted');
    if (cell) { const live=powered.has(key); button.classList.add(cell.kind); if(presentation.type) button.classList.add(`cell-${presentation.type}`); if(live) button.classList.add('powered'); button.innerHTML=`<span class="mark">${presentation.mark}</span>${cell.ports?portHtml(cell.ports,live):''}${cell.kind!=='piece'?`<span class="cell-name">${presentation.name}</span>`:''}`; }
    if (previewCell) { button.classList.add('preview',preview.legal?'valid':'invalid'); button.innerHTML=`<span class="mark preview-mark">${preview.legal?'＋':'×'}</span>${portHtml(previewCell.ports,preview.legal)}`; }
    button.setAttribute('aria-label',`${x+1}열 ${y+1}행, ${presentation.name}${available.has(key)?', 배치 시작 가능':''}`);
    button.addEventListener('click',()=>{ anchor={x,y}; highlightedHint=null; render(); });
    board.append(button);
  }
  $('#placement-count').textContent = `노란 시작점 ${available.size}곳 · 전체 회전 ${listLegalPlacements(game,card?.id).length}곳`;
}

function renderOffers() {
  const preferred = preferredCommand();
  $('#offers').innerHTML = game.hand.map((card,index) => {
    const [name,description]=pieceNames[card.pieceId], isSelected=card.id===selectedCardId, shownRotation=isSelected?rotation:0, count=legalAnchors(card.id,shownRotation).size;
    return `<button type="button" class="card ${isSelected?'selected':''}" data-card-id="${card.id}" aria-pressed="${isSelected}">${pieceView(card.pieceId,shownRotation)}<span class="card-copy">${card.id===preferred?.[0]?'<em>미나 추천</em>':''}<b>${name}</b><small>${description}</small><span class="option-count">현재 방향에서 배치 가능 ${count}곳</span></span></button>`;
  }).join('');
  document.querySelectorAll('.card').forEach(card=>card.addEventListener('click',()=>{
    selectedCardId=card.dataset.cardId; const options=listLegalPlacements(game,selectedCardId); rotation=options[0]?.rotation??0;
    anchor=null; highlightedHint=null; lastPreviewKey=''; playSfx('select'); render();
  }));
  const next = getNextCards(game,3);
  $('#next-cards').innerHTML = next.map((card,index) => `<button type="button" class="next-card" data-index="${index}" title="선택한 현재 부품과 이 부품을 교환" aria-label="다음 ${index + 1}, ${pieceNames[card.pieceId][0]}, 눌러서 리라우트 교환" ${game.rerouteUsed ? 'disabled' : ''}><small>다음 ${index + 1}</small><b>${pieceNames[card.pieceId][0]}</b><span>눌러서 교환</span></button>`).join('') || '<p class="empty-next">다음 공급 없음</p>';
  document.querySelectorAll('.next-card:not(:disabled)').forEach(button => button.addEventListener('click', () => useReroute(Number(button.dataset.index))));
}

function instructionFor(preview) {
  if (game.status!=='playing') return game.status==='won'?'구역 복구가 끝났습니다. 획득한 별과 다음 작전을 확인하세요.':'작전이 끝났습니다. 다른 조각과 구조 순서로 다시 시도해 보세요.';
  const card = selectedCard(), currentCount=legalAnchors(card?.id).size, total=listLegalPlacements(game,card?.id).length;
  if (!anchor && currentCount===0 && total>0) return '이 방향에는 놓을 곳이 없습니다. 회전하면 가능한 위치가 나타납니다.';
  if (!anchor) return `노란색은 전기가 아니라 ‘놓기 시작점’입니다. 조각 전체가 빈칸에 들어가고 청록 전력선과 포트가 맞는 ${currentCount}곳만 표시됩니다.`;
  if (!preview?.legal) return '아래 판정표에서 실패한 조건을 확인하세요. 회전하거나 다른 노란 시작점을 선택하면 됩니다.';
  if (preview.reachableFacilities.length) return `${preview.reachableFacilities.map(type=>facilityMeta[type].name).join(', ')} 구조! 전력 칸 +${preview.poweredGain}. 연결을 확정하세요.`;
  return `전력 칸이 ${preview.poweredGain}칸 늘어납니다. 방향을 확인하고 연결하세요.`;
}

function renderPlacementRules(preview) {
  const rules = [
    ['inBounds','맵 안에 조각 전체가 들어감'], ['empty','시설·잔해·전선과 겹치지 않음'], ['connected','청록 전력선과 포트가 서로 맞닿음']
  ];
  $('#placement-rules').innerHTML = rules.map(([key,label]) => {
    const state = !preview ? 'waiting' : preview.checks[key] ? 'pass' : 'fail';
    return `<li class="${state}"><span>${state==='pass'?'✓':state==='fail'?'×':'·'}</span>${label}</li>`;
  }).join('');
}

function currentResult() { return { ...evaluateRun(game,currentSeed), turns:game.turn }; }
function renderResult() {
  const panel=$('#result'); if(game.status==='playing'){panel.hidden=true;return;}
  const result=currentResult(), won=game.status==='won';
  $('#result-icon').innerHTML=won?icon('star','성공'):'×'; $('#result-title').textContent=won?`${currentSeed.name} 복구 성공!`:'복구 작전 실패';
  $('#result-stars').textContent=result.stars.map(star=>star?'★':'☆').join(' ');
  $('#result-copy').textContent=won?`${game.turn}턴 · ${result.score}점 · 구조 순서 ${result.rescueOrder.map(type=>facilityMeta[type].name).join(' → ')}`:`${game.rescued}곳 구조 · ${result.score}점. 시설 위기와 회전별 가능 수를 확인해 보세요.`;
  $('#result-goals').innerHTML=`<li class="${result.stars[0]?'done':''}">구역 복구</li><li class="${result.stars[1]?'done':''}">${currentSeed.challenge.label}</li><li class="${result.stars[2]?'done':''}">추천·되돌리기 없이 복구</li>`;
  const canNext=won && districtIndex+1<SEEDS.length; $('#next-district').hidden=!canNext;
  const nextPreview=$('#next-preview'); nextPreview.hidden=!canNext;
  if(canNext){const next=SEEDS[districtIndex+1], rule=next.id==='neighborhood-b'?'시설 하나라도 0이면 즉시 종료 · 병원 +2턴':next.id==='neighborhood-c'?'두 칸 주택을 구조하면 골목 두 칸 동시 개방':'소방서가 화재 두 칸 제거';$('#next-district').textContent=`다음: ${next.name}`;nextPreview.dataset.theme=next.theme;nextPreview.innerHTML=`<small>다음 지역 예고 · 새 작전 규칙</small><b>${next.name} · ${next.title}</b><p>${next.mood}</p><span>${rule} · 목표: ${next.challenge.label}</span>`;}
  panel.hidden=false;
}

function render() {
  const card = selectedCard(), preview=anchor && card?previewPlacement(game,card.id,rotation,anchor.x,anchor.y):null; if(preview)logPreview(preview);
  renderDistricts(); renderBriefing(); renderFacilities(preview); renderBoard(preview); renderOffers(); renderPlacementRules(preview);
  $('#turn-count').textContent=String(Math.max(0,game.turnLimit-game.turn)); $('#rescue-count').textContent=`${game.rescued} / ${game.facilities.length}`;
  $('#score-count').textContent=String(currentResult().score); $('#status').textContent=game.status==='playing'?(game.rescued?'연결 성공! 다음 구조 목표를 선택하세요.':'변전소에서 첫 전선을 시작하세요.'):(game.status==='won'?'모든 시설 구조 완료':'복구 작전 종료');
  $('#instruction').textContent=instructionFor(preview); $('#confirm').disabled=!preview?.legal||game.status!=='playing'; $('#rotate').disabled=game.status!=='playing'; $('#hint').disabled=game.status!=='playing'; $('#undo').disabled=!game.undo||game.undoUsed; $('#reroute').disabled=game.rerouteUsed || !card || !getNextCards(game,3).length || game.status!=='playing'; renderAudioToggles(); renderResult();
}

// 보드가 다시 그려진 뒤 새 전력 칸에 짧은 펄스를 붙여, 실제 규칙 결과와 화면 효과가 어긋나지 않게 한다.
function showConnectionFeedback(cells, rescues, fireTarget) {
  const board = $('#board');
  for (const cell of cells) board.children[cell.y * W + cell.x]?.classList.add('power-pulse');
  const center = cells.reduce((sum,cell) => ({ x:sum.x + cell.x, y:sum.y + cell.y }), {x:0,y:0});
  center.x = (center.x / cells.length + .5) / W * 100; center.y = (center.y / cells.length + .5) / H * 100;
  const fireOut = rescues.includes('fire_station');
  const vfx = $('#event-vfx'), toast = $('#event-toast');
  const origin = fireOut && fireTarget ? { x:(fireTarget.x + .5) / W * 100, y:(fireTarget.y + .5) / H * 100 } : center;
  vfx.className = `event-vfx ${fireOut ? 'fire-out' : ''}`;
  vfx.innerHTML = Array.from({length:fireOut ? 14 : 10},(_,index) => `<i style="--x:${origin.x}%;--y:${origin.y}%;--r:${index * (360 / (fireOut ? 14 : 10))}deg"></i>`).join('');
  const labels = rescues.map(type => facilityMeta[type].name);
  toast.textContent = fireOut ? '소방서 구조 · 화재 진압!' : labels.length ? `${labels.join(' · ')} 구조 성공!` : `전력 연결 +${cells.length}`;
  toast.className = `event-toast show ${fireOut ? 'fire-out' : ''}`;
  playSfx(rescues.includes('fire_station') ? 'fire_station' : rescues.includes('hospital') ? 'hospital' : rescues.includes('house') ? 'house' : 'connect');
  if (rescues.length) audio.playSfx('rescue');
  if (game.status === 'won') audio.playSfx('win');
  if (game.status === 'lost') audio.playSfx('fail');
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => { vfx.innerHTML=''; toast.className='event-toast'; feedbackTimer=null; }, 1200);
}

function findHint() {
  const preferred=preferredCommand(); if(preferred)return preferred;
  for(const card of game.hand){const option=listLegalPlacements(game,card.id)[0];if(option)return[card.id,option.rotation,option.x,option.y];}
  return null;
}

function useReroute(previewIndex = 0) {
  const card = selectedCard(); if (!card) return;
  unlockAudio(); const result = reroute(game, card.id, previewIndex);
  if (!result.ok) { playSfx('invalid'); return; }
  selectedCardId = result.exchanged.nextCard.id; anchor=null; highlightedHint=null; lastPreviewKey=''; save(); playSfx('reroute');
  const toast=$('#event-toast');
  toast.textContent = `리라우트 · ${pieceNames[result.exchanged.handCard.pieceId][0]} → ${pieceNames[result.exchanged.nextCard.pieceId][0]} (턴 소모 없음)`;
  toast.className='event-toast show reroute';
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackTimer=setTimeout(()=>{toast.textContent='';toast.className='event-toast';feedbackTimer=null;},1200);
  render();
}
function retryGame() { const nextVariant=(game.variantIndex + 1) % (currentSeed.supplyDecks?.length || 1); start(districtIndex,[...game.events,{type:'district_replay',district:currentSeed.id,previous_result:game.status,next_variant_index:nextVariant}],true,nextVariant); }
function showHelp(){const dialog=$('#help-dialog');if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');}

$('#help').addEventListener('click',showHelp);
$('#music-toggle').addEventListener('click',()=>{unlockAudio();audio.setMusicEnabled(!audio.musicEnabled);persistAudio();renderAudioToggles();});
$('#sfx-toggle').addEventListener('click',()=>{unlockAudio();audio.setSfxEnabled(!audio.sfxEnabled);persistAudio();if(audio.sfxEnabled) audio.playSfx('select');renderAudioToggles();});
$('#reroute').addEventListener('click',()=>useReroute(0));
$('#rotate').addEventListener('click',()=>{playSfx('rotate');rotation=(rotation+1)%4;const card=selectedCard();if(anchor&&card&&!placement(game,card.id,rotation,anchor.x,anchor.y).legal)anchor=null;highlightedHint=null;render();});
$('#hint').addEventListener('click',()=>{const hint=findHint();if(!hint)return;selectedCardId=hint[0];rotation=hint[1];anchor={x:hint[2],y:hint[3]};highlightedHint={x:hint[2],y:hint[3]};game.events.push({type:'hint_used',turn:game.turn+1,card_id:hint[0],rotation,anchor:{...anchor}});render();});
$('#confirm').addEventListener('click',()=>{
  if(!anchor)return;
  const card=selectedCard(); if(!card)return; unlockAudio(); const feedbackPreview=previewPlacement(game,card.id,rotation,anchor.x,anchor.y);
  const activeFires = [...game.cells.values()].filter(cell => cell.kind === 'fire');
  const fireTarget = activeFires.length ? activeFires.reduce((sum,cell) => ({x:sum.x + cell.x / activeFires.length,y:sum.y + cell.y / activeFires.length}), {x:0,y:0}) : null;
  const applied=applyPlacement(game,card.id,rotation,anchor.x,anchor.y);
  if(applied.ok){
    const terminal=[...game.events].reverse().find(event=>event.type==='run_complete'||event.type==='run_fail');if(terminal&&terminal.duration_ms==null)terminal.duration_ms=Date.now()-runStartedAt;
    if(game.status!=='playing'){const result=currentResult();progress=recordRun(progress,districtIndex,result);game.events.push({type:'district_complete',district:currentSeed.id,stars:result.starCount,score:result.score});saveProgress();}
    choosePlayableState();anchor=null;highlightedHint=null;lastPreviewKey='';save();render();showConnectionFeedback(feedbackPreview.cells,applied.outcome.reachableFacilities,fireTarget);
  }
});
$('#undo').addEventListener('click',()=>{if(undo(game)){choosePlayableState();anchor=null;highlightedHint=null;save();render();}});
$('#retry').addEventListener('click',retryGame); $('#result-retry').addEventListener('click',retryGame);
$('#next-district').addEventListener('click',()=>{const next=districtIndex+1;start(next,[...game.events,{type:'next_district',district:SEEDS[next].id}]);});
$('#resume').addEventListener('click',()=>{try{const stored=JSON.parse(localStorage.getItem(saveKey));if(!stored||!SEEDS[stored.districtIndex])throw new Error('save');districtIndex=stored.districtIndex;currentSeed=SEEDS[districtIndex];game=deserialize(stored.game);if(game.seed!==currentSeed.id)throw new Error('seed');choosePlayableState();anchor=null;runStartedAt=Date.now();render();}catch{localStorage.removeItem(saveKey);start();}});
$('#export').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(game.events,null,2)],{type:'application/json'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=`${currentSeed.id}-playtest.json`;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),0);});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')save();});window.addEventListener('pagehide',save);

if(!progress)progress=emptyProgress(SEEDS.length);
start(0,[],false);setTimeout(showHelp,100);
