export const W = 6, H = 9;
export const N = 1, E = 2, S = 4, WST = 8, ALL = 15;
export const SAVE_SCHEMA_VERSION = 3;
export const HAND_SIZE = 3;
const DIRS = [[0, -1, N, S], [1, 0, E, WST], [0, 1, S, N], [-1, 0, WST, E]];
const key = (x, y) => `${x},${y}`;
const clone = value => JSON.parse(JSON.stringify(value));

export const PIECES = {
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

export function rotateCells(cells, times = 1) {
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
export function createGame(seed, variantIndex = 0) {
  const cells = new Map(seed.cells.map(item => [key(item.x, item.y), { ...item }]));
  const facilities = clone(seed.facilities).map((facility, index) => ({ ...facility, id: facility.id || `${seed.id}-facility-${index}` }));
  facilities.forEach(facility => addFacilityCells(cells, facility));
  const game = { schemaVersion: SAVE_SCHEMA_VERSION, seed: seed.id, variantIndex: ((variantIndex % (seed.supplyDecks?.length || 1)) + (seed.supplyDecks?.length || 1)) % (seed.supplyDecks?.length || 1), cells, facilities, hand: [], drawPile: buildDeck(seed, variantIndex), offers: [], turn: 0, turnLimit: seed.turnLimit ?? 10, rescued: 0, status: 'playing', undo: null, undoUsed: false, rerouteUsed: false, events: [], hazardGroups: clone(seed.hazardGroups || []), failureMode: seed.failureMode || 'two_deadlines' };
  drawOffers(game);
  game.events.push({ type: 'run_start', seed: seed.id, variant_index: game.variantIndex, tutorial: false, hand_card_ids: game.hand.map(card => card.id), offered_piece_ids: [...game.offers] });
  return game;
}
export function drawOffers(game) {
  while (game.hand.length < HAND_SIZE && game.drawPile.length) game.hand.push(game.drawPile.shift());
  refreshOffers(game); return game.hand;
}
export function getNextCards(game, count = 3) { return game.drawPile.slice(0, Math.max(0, count)); }
export function placement(game, cardOrPiece, rotation, ax, ay) {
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
export function reroute(game, handCardId, previewIndex) {
  const handIndex = game.hand.findIndex(card => card.id === handCardId);
  if (game.status !== 'playing' || game.rerouteUsed || handIndex < 0 || !Number.isInteger(previewIndex) || previewIndex < 0 || previewIndex >= game.drawPile.length) return { ok: false, reason: 'unavailable' };
  if (!game.undoUsed) game.undo = snapshot(game);
  const handCard = game.hand[handIndex], nextCard = game.drawPile[previewIndex];
  game.hand[handIndex] = nextCard; game.drawPile[previewIndex] = handCard; game.rerouteUsed = true; refreshOffers(game);
  game.events.push({ type: 'reroute_used', turn: game.turn, hand_card_id: handCard.id, received_card_id: nextCard.id, preview_index: previewIndex, hand_card_ids: game.hand.map(card => card.id) });
  return { ok: true, exchanged: { handCard, nextCard } };
}
export function applyPlacement(game, cardOrPiece, rotation, x, y) {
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
export function resolveTurn(game) {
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
export function checkNoMoves(game) { if (game.status === 'playing' && !hasAnyPlacement(game)) { game.status = 'lost'; game.events.push({ type: 'run_fail', reason: 'no_moves', turn: game.turn, rescued: game.rescued, duration_ms: null, offered_piece_ids: [...game.offers] }); return true; } return false; }
export function listLegalPlacements(game, cardOrPiece) { const options = []; for (let rotation = 0; rotation < 4; rotation++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (placement(game, cardOrPiece, rotation, x, y).legal) options.push({ rotation, x, y }); return options; }
export function hasAnyPlacement(game) { return game.hand.some(card => listLegalPlacements(game, card.id).length > 0); }
export function undo(game) { if (!game.undo || game.undoUsed) return false; const restored = deserialize(game.undo); restored.undo = null; restored.undoUsed = true; Object.assign(game, restored); game.events.push({ type: 'undo_used', turn: game.turn, undo_used: true }); return true; }
export function serialize(game) { return JSON.stringify({ ...game, schemaVersion: SAVE_SCHEMA_VERSION, cells: [...game.cells.values()] }); }
export function deserialize(text) {
  const raw = typeof text === 'string' ? JSON.parse(text) : text, validNumber = value => Number.isFinite(value);
  const validCards = cards => Array.isArray(cards) && cards.every(card => card && typeof card.id === 'string' && typeof card.pieceId === 'string' && PIECES[card.pieceId]);
  const allCards = raw && [...(raw.hand || []), ...(raw.drawPile || [])];
  const valid = raw && raw.schemaVersion === SAVE_SCHEMA_VERSION && typeof raw.seed === 'string' && Number.isInteger(raw.variantIndex) && Array.isArray(raw.cells) && raw.cells.every(c => c && validNumber(c.x) && validNumber(c.y) && typeof c.kind === 'string') && Array.isArray(raw.facilities) && raw.facilities.every(f => typeof f.id === 'string') && Array.isArray(raw.events) && validCards(raw.hand) && raw.hand.length <= HAND_SIZE && validCards(raw.drawPile) && new Set(allCards.map(card => card.id)).size === allCards.length && Array.isArray(raw.offers) && raw.offers.every(id => PIECES[id]) && raw.offers.join('|') === raw.hand.map(card => card.pieceId).join('|') && validNumber(raw.turn) && validNumber(raw.turnLimit) && validNumber(raw.rescued) && ['playing', 'won', 'lost'].includes(raw.status) && typeof raw.undoUsed === 'boolean' && typeof raw.rerouteUsed === 'boolean' && Array.isArray(raw.hazardGroups) && ['two_deadlines', 'any_deadline'].includes(raw.failureMode) && (raw.undo === null || typeof raw.undo === 'string');
  if (!valid) throw new Error('Unsupported or corrupted save'); return { ...raw, cells: new Map(raw.cells.map(c => [key(c.x, c.y), c])) };
}
export function getPowered(game) { return powerSet(game.cells); }
export function previewPlacement(game, cardOrPiece, rotation, x, y) { const candidate = placement(game, cardOrPiece, rotation, x, y); if (!candidate.legal) return { ...candidate, reachableFacilities: [], poweredGain: 0 }; const before = powerSet(game.cells).size, simulated = deserialize(serialize(game)); applyPlacement(simulated, candidate.card.id, rotation, x, y); const pieceEvent = [...simulated.events].reverse().find(e => e.type === 'piece_place'); return { ...candidate, reachableFacilities: pieceEvent?.reachable_facilities || [], poweredGain: Math.max(0, powerSet(simulated.cells).size - before) }; }
