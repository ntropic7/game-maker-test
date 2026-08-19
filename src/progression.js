export const PROGRESS_SCHEMA_VERSION = 1;
export function emptyProgress(seedCount) { return { schemaVersion: PROGRESS_SCHEMA_VERSION, unlocked: 1, districts: Array.from({ length: seedCount }, () => ({ stars:[false,false,false], bestScore:0, bestTurns:null })) }; }
export function evaluateRun(game, seed) {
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
export function recordRun(progress, districtIndex, result) { const next=JSON.parse(JSON.stringify(progress)), record=next.districts[districtIndex]; record.stars=record.stars.map((earned,index)=>earned||result.stars[index]);record.bestScore=Math.max(record.bestScore,result.score);if(result.stars[0]){record.bestTurns=record.bestTurns==null?result.turns:Math.min(record.bestTurns,result.turns);next.unlocked=Math.min(next.districts.length,Math.max(next.unlocked,districtIndex+2));}return next; }
export function parseProgress(text, seedCount) { try { const raw=typeof text==='string'?JSON.parse(text):text;if(!raw||raw.schemaVersion!==PROGRESS_SCHEMA_VERSION||!Number.isInteger(raw.unlocked)||!Array.isArray(raw.districts)||raw.districts.length!==seedCount||raw.districts.some(item=>!Array.isArray(item.stars)||item.stars.length!==3||item.stars.some(star=>typeof star!=='boolean')))throw new Error('invalid');return raw;}catch{return emptyProgress(seedCount);} }
