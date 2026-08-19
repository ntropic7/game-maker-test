import { createGame, applyPlacement, listLegalPlacements, serialize, deserialize, getPowered } from '../src/game.js';
import { SEEDS } from '../src/seeds.js';

const decks = [
  ['fork','line','elbow','corner','fan','tee','zig','stub','cross'],
  ['fan','stub','line','corner','fork','zig','elbow','tee','cross'],
  ['corner','line','fan','stub','fork','elbow','zig','tee','cross']
].map(order => Array.from({ length: 4 }, () => order).flat());

function stateKey(game) {
  const cells = [...game.cells.values()].map(cell => `${cell.x},${cell.y},${cell.kind},${cell.ports || 0}`).sort().join('|');
  const facilities = game.facilities.map(facility => `${facility.id}:${facility.rescued ? 1 : 0}:${facility.crisis}`).join('|');
  return `${cells}#${facilities}#${game.hand.map(card => card.pieceId).join(',')}#${game.drawPile.map(card => card.pieceId).join(',')}`;
}

function score(game, trace) {
  const unresolved = game.facilities.filter(facility => !facility.rescued);
  const powered = getPowered(game).size;
  const diversity = new Set(trace.map(command => command[0])).size;
  const crisis = unresolved.reduce((sum, facility) => sum + facility.crisis, 0);
  return game.rescued * 100000 + diversity * 2500 + powered * 50 + crisis * 5 - trace.length * 20;
}

function promisingOptions(game, card) {
  const facilities = game.facilities.filter(facility => !facility.rescued);
  return listLegalPlacements(game, card.id).map(option => {
    const distance = facilities.length ? Math.min(...facilities.map(facility => Math.abs(option.x - facility.x) + Math.abs(option.y - facility.y))) : 0;
    return { ...option, distance };
  }).sort((a,b) => a.distance - b.distance).slice(0, 6);
}

for (const seed of SEEDS) {
  for (const [deckIndex, supplyDeck] of decks.entries()) {
    const searchSeed = { ...seed, supplyDecks:[supplyDeck] };
    let beam = [{ game:createGame(searchSeed), trace:[] }], winner = null;
    for (let depth = 0; depth < 10 && !winner; depth++) {
      const next = [], seen = new Set();
      for (const node of beam) {
        for (const card of node.game.hand) {
          for (const option of promisingOptions(node.game, card)) {
            const game = deserialize(serialize(node.game));
            const placed = applyPlacement(game, card.id, option.rotation, option.x, option.y);
            if (!placed.ok) continue;
            const trace = [...node.trace, [card.pieceId, option.rotation, option.x, option.y]];
            if (game.status === 'won') { if (trace.length >= 6) winner = { game, trace }; continue; }
            if (game.status !== 'playing') continue;
            const key = stateKey(game); if (seen.has(key)) continue; seen.add(key);
            next.push({ game, trace });
          }
          if (winner) break;
        }
        if (winner) break;
      }
      next.sort((a,b) => score(b.game,b.trace) - score(a.game,a.trace));
      beam = next.slice(0, 100);
    }
    if (winner) {
      console.log(JSON.stringify({ seed:seed.id, deckIndex, turns:winner.trace.length, pieces:[...new Set(winner.trace.map(command => command[0]))], trace:winner.trace }));
    }
  }
}
