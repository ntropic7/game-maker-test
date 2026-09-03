import { SCENES, SCENE_BY_ID } from './scenes.js';

export const SAVE_SCHEMA_VERSION = 1;
export const HINT_DELAY_MS = 6000;
const clone = value => JSON.parse(JSON.stringify(value));
const event = (state, type, detail = {}) => ({ type, at: state.clockMs, ...detail });
const sceneAt = state => SCENE_BY_ID[state.currentSceneId] || null;
const flowAt = (scene, flowId) => scene?.flows.find(flow => flow.id === flowId) || null;

export function createGame() {
  const first = SCENES[0];
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    currentSceneId: first.id,
    unlockedSceneIds: [first.id],
    scenes: Object.fromEntries(SCENES.map(scene => [scene.id, { completedFlowIds: [], leadFlow: null, complete: false, finaleVariant: null }])),
    timeLights: 0,
    status: 'playing',
    clockMs: 0,
    lastProgressAt: 0,
    events: [ { type: 'scene_started', at: 0, sceneId: first.id } ]
  };
}

export function getScene(state, sceneId = state.currentSceneId) { return SCENE_BY_ID[sceneId] || null; }
export function getSceneProgress(state, sceneId = state.currentSceneId) { return state.scenes[sceneId] || null; }
export function getAvailableFlows(state, sceneId = state.currentSceneId) {
  const scene = getScene(state, sceneId), progress = getSceneProgress(state, sceneId);
  if (!scene || !progress || progress.complete) return [];
  return scene.flows.filter(flow => !progress.completedFlowIds.includes(flow.id) && flow.requires.every(id => progress.completedFlowIds.includes(id)));
}

export function selectClue(state, flowId) {
  const flow = getAvailableFlows(state).find(candidate => candidate.id === flowId);
  if (!flow) return state;
  return { ...state, events: [...state.events, event(state, 'clue_selected', { sceneId: state.currentSceneId, flowId })] };
}

// 포인터 이벤트는 UI가 누적해 전달하고, 엔진은 완료 여부만 결정한다.
export function pointerProgress(gesture, points = [], heldMs = 0, beats = 0) {
  if (!['connect', 'swipe', 'hold', 'rhythm'].includes(gesture)) return 0;
  if (gesture === 'hold') return Math.min(1, Math.max(0, heldMs / 500));
  if (gesture === 'rhythm') return Math.min(1, Math.max(0, beats / 3));
  return points.length >= 2 ? 1 : 0;
}

export function hintFor(state, nowMs = state.clockMs) {
  if (state.status !== 'playing' || nowMs - state.lastProgressAt < HINT_DELAY_MS) return null;
  const flow = getAvailableFlows(state)[0];
  return flow ? { sceneId: state.currentSceneId, flowId: flow.id, gesture: flow.gesture } : null;
}

export function advanceTime(state, elapsedMs) {
  const safeElapsed = Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
  const next = { ...state, clockMs: state.clockMs + safeElapsed };
  const hint = hintFor(next);
  if (!hint || state.events.some(item => item.type === 'hint_shown' && item.sceneId === hint.sceneId && item.flowId === hint.flowId)) return next;
  return { ...next, events: [...next.events, event(next, 'hint_shown', hint)] };
}

export function applyGesture(state, input) {
  const scene = sceneAt(state), progress = getSceneProgress(state);
  const flow = flowAt(scene, input?.flowId);
  const complete = input?.progress === undefined ? pointerProgress(input?.gesture, input?.points, input?.heldMs, input?.beats) >= 1 : input.progress >= 1;
  const available = getAvailableFlows(state).some(candidate => candidate.id === flow?.id);
  if (state.status !== 'playing' || !flow || !available || input.gesture !== flow.gesture || !complete) {
    return { ...state, events: [...state.events, event(state, 'gesture_missed', { sceneId: state.currentSceneId, flowId: input?.flowId || null })] };
  }
  const leadFlow = progress.leadFlow || (scene.leadChoices.includes(flow.id) ? flow.id : null);
  const completedFlowIds = [...progress.completedFlowIds, flow.id];
  let updatedProgress = { ...progress, completedFlowIds, leadFlow };
  let next = {
    ...state,
    scenes: { ...state.scenes, [scene.id]: updatedProgress },
    lastProgressAt: state.clockMs,
    events: [
      ...state.events,
      ...(progress.leadFlow === null && leadFlow ? [event(state, 'lead_flow_chosen', { sceneId: scene.id, leadFlow })] : []),
      event(state, 'gesture_completed', { sceneId: scene.id, flowId: flow.id, gesture: flow.gesture }),
      event(state, 'partial_motion_seen', { sceneId: scene.id, flowId: flow.id })
    ]
  };
  if (completedFlowIds.length !== scene.flows.length) return next;
  const finaleVariant = leadFlow || scene.leadChoices[0];
  updatedProgress = { ...updatedProgress, complete: true, finaleVariant };
  const sceneIndex = SCENES.findIndex(item => item.id === scene.id);
  const nextScene = SCENES[sceneIndex + 1];
  next = {
    ...next,
    scenes: { ...next.scenes, [scene.id]: updatedProgress },
    timeLights: state.timeLights + 1,
    unlockedSceneIds: nextScene && !state.unlockedSceneIds.includes(nextScene.id) ? [...state.unlockedSceneIds, nextScene.id] : state.unlockedSceneIds,
    status: nextScene ? 'scene_complete' : 'finished',
    events: [...next.events, event(next, 'lead_variant_seen', { sceneId: scene.id, leadFlow: finaleVariant }), event(next, 'scene_completed', { sceneId: scene.id, finaleVariant }), event(next, 'finale_started', { sceneId: scene.id, finaleVariant })]
  };
  return next;
}

export function markFinaleSeen(state) {
  const progress = getSceneProgress(state);
  if (!progress?.complete || state.events.some(item => item.type === 'finale_seen' && item.sceneId === state.currentSceneId)) return state;
  return { ...state, events: [...state.events, event(state, 'finale_seen', { sceneId: state.currentSceneId, finaleVariant: progress.finaleVariant })] };
}

export function goToNextScene(state) {
  const index = SCENES.findIndex(scene => scene.id === state.currentSceneId), target = SCENES[index + 1];
  if (state.status !== 'scene_complete' || !target || !state.unlockedSceneIds.includes(target.id)) return state;
  return { ...state, currentSceneId: target.id, status: 'playing', lastProgressAt: state.clockMs, events: [...state.events, event(state, 'next_scene_accepted', { sceneId: target.id }), event(state, 'scene_started', { sceneId: target.id })] };
}

export function restartScene(state) {
  const scene = sceneAt(state), progress = getSceneProgress(state), fresh = { completedFlowIds: [], leadFlow: null, complete: false, finaleVariant: null };
  // 완료 장면을 재시작할 때 불빛을 회수해 반복 완료로 중복 획득하지 못하게 한다.
  const timeLights = progress?.complete ? Math.max(0, state.timeLights - 1) : state.timeLights;
  return { ...state, status: 'playing', timeLights, scenes: { ...state.scenes, [scene.id]: fresh }, lastProgressAt: state.clockMs, events: [...state.events, event(state, 'scene_restarted', { sceneId: scene.id })] };
}

export function resetGame() { return createGame(); }
export function saveGame(state) { return JSON.stringify({ ...state, schemaVersion: SAVE_SCHEMA_VERSION }); }

export function loadGame(text) {
  let raw;
  try { raw = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new Error('Unsupported or corrupted save'); }
  const ids = new Set(SCENES.map(scene => scene.id));
  const validProgress = raw?.scenes && typeof raw.scenes === 'object' && SCENES.every(scene => {
    const item = raw.scenes[scene.id];
    return item && Array.isArray(item.completedFlowIds) && item.completedFlowIds.every(id => scene.flows.some(flow => flow.id === id)) && (item.leadFlow === null || scene.leadChoices.includes(item.leadFlow)) && typeof item.complete === 'boolean' && (item.finaleVariant === null || scene.leadChoices.includes(item.finaleVariant));
  });
  const valid = raw && raw.schemaVersion === SAVE_SCHEMA_VERSION && ids.has(raw.currentSceneId) && Array.isArray(raw.unlockedSceneIds) && raw.unlockedSceneIds.every(id => ids.has(id)) && validProgress && Number.isInteger(raw.timeLights) && raw.timeLights >= 0 && ['playing', 'scene_complete', 'finished'].includes(raw.status) && Number.isFinite(raw.clockMs) && Number.isFinite(raw.lastProgressAt) && Array.isArray(raw.events);
  if (!valid) throw new Error('Unsupported or corrupted save');
  const restored = clone(raw);
  return { ...restored, events: [...restored.events, event(restored, 'session_resumed', { sceneId: restored.currentSceneId })] };
}
