import test from 'node:test';
import assert from 'node:assert/strict';

class FakeClassList {
  constructor() { this.values = new Set(); }
  add(...names) { names.forEach(name => { if (!name) throw new DOMException('The token provided must not be empty.', 'SyntaxError'); this.values.add(name); }); }
  contains(name) { return this.values.has(name); }
}

class FakeElement {
  constructor(id = '') {
    this.id = id;
    this.children = [];
    this.dataset = {};
    this.listeners = new Map();
    this.classList = new FakeClassList();
    this.disabled = false;
    this.hidden = false;
    this.open = false;
    this._innerHTML = '';
    this._textContent = '';
  }
  set innerHTML(value) { this._innerHTML = value; this.children = []; }
  get innerHTML() { return this._innerHTML; }
  set textContent(value) { this._textContent = String(value); }
  get textContent() { return this._textContent; }
  setAttribute(name, value) { this[name] = String(value); }
  append(child) { this.children.push(child); }
  addEventListener(type, listener) { this.listeners.set(type, listener); }
  click() { this.listeners.get('click')?.({ preventDefault() {} }); }
  showModal() { this.open = true; }
}

function createEnvironment() {
  const ids = Object.fromEntries([
    'help','districts','episode','mission-title','mission-story','district-mood','challenge-label','operator-card','operator-portrait','operator-line','music-toggle','sfx-toggle','board-title','fire-alert','operation-rule','event-toast','event-vfx','placement-count','turn-count','rescue-count','score-count','status','facilities','board','offers','next-cards','reroute','supply-plan','instruction','placement-rules',
    'rotate','hint','confirm','undo','retry','resume','export','help-dialog','result',
    'result-icon','result-title','result-stars','result-copy','result-goals','next-preview','result-retry','next-district'
  ].map(id => [id, new FakeElement(id)]));
  const cards = [new FakeElement('card-0'), new FakeElement('card-1'), new FakeElement('card-2')];
  const storage = new Map();
  globalThis.document = {
    body: { dataset: {} },
    visibilityState: 'visible',
    querySelector(selector) { return selector.startsWith('#') ? ids[selector.slice(1)] : null; },
    querySelectorAll(selector) { return selector === '.card' ? cards : []; },
    createElement() { return new FakeElement(); },
    addEventListener() {}
  };
  globalThis.window = { addEventListener() {} };
  globalThis.confirm = () => true;
  globalThis.localStorage = {
    getItem(key) { return storage.get(key) ?? null; },
    setItem(key, value) { storage.set(key, String(value)); },
    removeItem(key) { storage.delete(key); }
  };
  return { ids, storage };
}

test('actual UI module loads, reroutes without a turn, retries with supply B, and wins in seven turns', async () => {
  const { ids, storage } = createEnvironment();
  await import(`../src/bundle.js?ui-smoke=${Date.now()}`);
  assert.equal(ids.board.children.length, 54);
  assert.match(ids.facilities.innerHTML, /병원/);
  assert.match(ids.facilities.innerHTML, /소방서/);
  assert.match(ids.facilities.innerHTML, /주택/);
  assert.equal(ids['operator-portrait'].className, 'expression-calm');
  assert.match(ids['fire-alert'].textContent, /화재 2칸 확산 경보/);
  assert.match(ids['operation-rule'].textContent, /화재 2칸/);
  assert.equal(ids['supply-plan'].textContent, '공급 계획 A');
  assert.match(ids.offers.innerHTML, /현재 방향에서 배치 가능/);
  assert.doesNotMatch(ids.offers.innerHTML, />카드 v0-c0/);
  assert.match(ids['next-cards'].innerHTML, /다음 1/);
  assert.equal(ids['music-toggle']['aria-pressed'], 'true');
  assert.equal(ids['sfx-toggle']['aria-pressed'], 'true');
  ids['music-toggle'].click();
  assert.equal(ids['music-toggle']['aria-pressed'], 'false');
  ids['music-toggle'].click();
  assert.equal(ids['music-toggle']['aria-pressed'], 'true');
  assert(ids.board.children.some(cell => cell.classList.contains('available')), '첫 턴 배치 가능 칸이 보여야 한다');
  assert.equal(ids.confirm.disabled, true, '위치를 고르기 전에는 확정할 수 없어야 한다');
  assert.equal(ids['help-dialog'].open, false);
  assert.equal(storage.has('project-lightup-save-v4'), false, '첫 화면이 기존 저장을 덮어쓰면 안 된다');
  const turnBeforeReroute = ids['turn-count'].textContent;
  ids.reroute.click();
  assert.match(ids['event-toast'].textContent, /턴 소모 없음/);
  assert.equal(ids['turn-count'].textContent, turnBeforeReroute);
  assert.equal(ids.reroute.disabled, true, '리라우트는 한 번만 사용한다');
  ids.retry.click();
  assert.equal(ids['supply-plan'].textContent, '공급 계획 B');
  assert.equal(ids.reroute.disabled, false, '새 작전에서는 리라우트를 다시 사용할 수 있다');

  for (let turn = 1; turn <= 7; turn++) {
    assert(ids.board.children.some(cell => cell.classList.contains('available')), `${turn}턴은 추천을 누르기 전부터 합법 위치가 보여야 한다`);
    ids.hint.click();
    assert.equal(ids.confirm.disabled, false, `${turn}턴 추천 위치가 합법이어야 한다`);
    assert(ids.board.children.some(cell => cell.classList.contains('valid')), `${turn}턴 청록색 합법 미리보기가 보여야 한다`);
    ids.confirm.click();
    assert.match(ids['event-toast'].textContent, /전력 연결|구조|화재 진압/);
  }

  assert.equal(ids.result.hidden, false);
  assert.equal(ids['result-title'].textContent, '해솔동 복구 성공!');
  assert.equal(ids['rescue-count'].textContent, '3 / 3');
  assert.equal(ids['turn-count'].textContent, '3');
  assert.equal(ids['result-stars'].textContent, '★ ★ ☆');
  assert.equal(ids['operator-portrait'].className, 'expression-cheer');
  assert.equal(storage.has('project-lightup-save-v4'), true);
  assert.equal(storage.has('project-lightup-progress-v1'), true);
});
