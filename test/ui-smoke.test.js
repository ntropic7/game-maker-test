import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';
import { configureLocalBrowserLibraries } from '../scripts/playwright-env.mjs';

function serve(root) {
  return createServer(async (request, response) => {
    const path = normalize(new URL(request.url, 'http://local').pathname).replace(/^([.][.][\/])+/, '');
    const file = join(root, path === '/' ? 'index.html' : path);
    try {
      await stat(file);
      const mime = {
        '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
        '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png'
      };
      response.writeHead(200, { 'content-type': mime[extname(file)] || 'application/octet-stream' });
      response.end(await readFile(file));
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
}

async function openGame(t, viewport = { width: 390, height: 844 }, pause = true) {
  configureLocalBrowserLibraries();
  const server = serve(process.cwd());
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (error) {
    if (error.code === 'EPERM') {
      t.skip('로컬 포트 제한');
      return {};
    }
    throw error;
  }
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  await page.goto(`http://127.0.0.1:${server.address().port}`, { waitUntil: 'networkidle' });
  if (pause) await page.evaluate(() => window.__afterlight.pause());
  return { server, browser, page, errors };
}

const close = async ({ server, browser }) => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
};

test('첫 화면은 캐릭터와 한 개의 스테이지 목표, 출동 버튼을 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    const text = await env.page.locator('.panel').innerText();
    for (const phrase of ['새벽빛', 'STAGE 1-1', '불씨 과수원', '누리를 구출하세요']) assert.match(text, new RegExp(phrase));
    assert.equal(await env.page.locator('.act-track span').count(), 4);
    assert.equal(await env.page.getByRole('button', { name: '출동' }).isVisible(), true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('게임 방법은 그림과 익숙한 용어로 핵심 행동만 설명한다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '게임 방법', exact: true }).click();
    const guide = env.page.locator('#field-guide');
    assert.equal(await guide.isVisible(), true);
    const text = await guide.innerText();
    for (const phrase of ['주민 구조', '안전지대', '누리 구출', '자동 공격', '대시', '빛 조각', '붉은 경고']) assert.match(text, new RegExp(phrase));
    assert.equal(await guide.locator('.game-icon').count() >= 3, true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('전체 안내 출동은 저장 여부와 무관하게 피오의 첫 행동 안내를 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '출동' }).click();
    const coach = env.page.locator('#coach');
    assert.equal(await coach.isVisible(), true);
    assert.match(await coach.innerText(), /주민 세 명/);
    assert.match(await env.page.locator('#objective').innerText(), /주민 구조 0\/3/);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('주민을 이은 대시는 연결선 전체로 적을 쓸고 전용 버튼과 보상을 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '출동' }).click();
    const result = await env.page.evaluate(() => {
      const state = window.__afterlight.getState();
      state.act = 2;
      state.player.x = .5; state.player.y = .72; state.move = { x: 0, y: -1 };
      state.player.hp = 8; state.player.maxHp = 9;
      state.carried = 3; state.residentEffects = ['medic', 'mechanic', 'scout'];
      state.history = Array.from({ length: 50 }, (_, index) => ({ x: .5 - index * .01, y: .72 }));
      state.enemies = [
        { id: 'a', type: 'chaser', x: .42, y: .72, hp: 7, maxHp: 7, radius: .025, speed: 0, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 },
        { id: 'b', type: 'chaser', x: .34, y: .72, hp: 7, maxHp: 7, radius: .025, speed: 0, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 },
        { id: 'c', type: 'chaser', x: .26, y: .72, hp: 7, maxHp: 7, radius: .025, speed: 0, damage: 0, age: 0, attackMs: 9999, phase: 0, mode: 'chase', modeMs: 0, targetX: 0, targetY: 0 }
      ];
      state.signals = []; state.dashCooldownMs = 0;
      window.__afterlight.dash(); window.__afterlight.step(20);
      const snapshot = window.__afterlight.getSnapshot();
      return {
        active: snapshot.trailStrikeActive,
        hits: snapshot.trailStrikeCount,
        enemies: window.__afterlight.getState().enemies.length,
        hp: window.__afterlight.getState().player.hp,
        cooldown: window.__afterlight.getState().dashCooldownMs
      };
    });
    assert.equal(await env.page.locator('#dash-label').innerText(), '빛줄기 대시');
    assert.equal(result.active, true);
    assert.equal(result.hits, 3);
    assert.equal(result.enemies, 0);
    assert.equal(result.hp, 9);
    assert.ok(result.cooldown < 4000);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('첫 귀환의 성장 선택에는 이름과 함께 서로 다른 그림·즉시 결과가 보인다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.getByRole('button', { name: '출동' }).click();
    await env.page.evaluate(() => {
      const state = window.__afterlight.getState();
      state.player.x = .5; state.player.y = .52; state.carried = 3;
      state.trail = Array.from({ length: 3 }, () => ({ x: .5, y: .52 }));
      state.signals = [];
      window.__afterlight.step(20);
    });
    assert.equal(await env.page.locator('.choice').count(), 3);
    assert.equal(await env.page.locator('.choice .game-icon').count(), 3);
    const categories = await env.page.evaluate(() => window.__afterlight.getState().pendingChoices.map(id => {
      const attack = ['twin', 'pierce', 'bankshot'];
      const escort = ['orbit', 'trailguard', 'vital'];
      return attack.includes(id) ? 'attack' : escort.includes(id) ? 'escort' : 'mobility';
    }).sort());
    assert.deepEqual(categories, ['attack', 'escort', 'mobility']);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('2막 전에 세 호송 방식의 장점과 대가를 고르고 경로 보상을 비교한다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.phase = 'tactic'; state.act = 2; state.banked = 3;
      window.__afterlight.step(0);
    });
    const tacticText = await env.page.locator('.tactic-panel').innerText();
    for (const phrase of ['대열 좁히기', '공격 강화', '안전 강화', '공격 속도 -12%', '이동 속도 -8%']) assert.match(tacticText, new RegExp(phrase));
    await env.page.locator('[data-tactic="assault"]').click();
    const cards = env.page.locator('.route-card');
    assert.equal(await cards.count(), 2);
    const text = await env.page.locator('.route-panel').innerText();
    for (const phrase of ['안전한 길', '위험한 지름길', 'HP +2', '부품 +2', '위험 증가']) assert.match(text, new RegExp(phrase.replace('+', '\\+')));
    await env.page.locator('[data-route="bold"]').click();
    assert.equal(await env.page.evaluate(() => window.__afterlight.getState().routeChoice), 'bold');
    assert.equal(await env.page.evaluate(() => window.__afterlight.getState().world.rightLit), true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('3막 화면은 인물형 가족·불길·진행 게이지·열린 대문을 동시에 표시한다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.act = 3; state.guideStep = 5; state.world.gateOpen = true; state.world.leftLit = true;
      state.rescueSites = [
        { id: 'a', label: '가족 우선 · 회복/방패', x: .18, y: .4, count: 2, progressMs: 900, complete: false },
        { id: 'b', label: '수리소부터 확보 · 속도/부품', x: .82, y: .4, count: 3, progressMs: 0, complete: false }
      ];
      state.hazards = [{ x: .5, y: .3, radius: .07, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }];
      window.__afterlight.step(0);
    });
    assert.match(await env.page.locator('#objective').innerText(), /구조 지점 0\/2/);
    const pixels = await env.page.locator('#game-canvas').evaluate(canvas => {
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      return Array.from(data).filter((_, index) => index % 4 === 3 && data[index] > 0).length;
    });
    assert.ok(pixels > 10000);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('3막의 두 우선 선택은 선택 후 효과와 추가 위험을 화면에 각각 보여준다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    const choosePriority = async id => env.page.evaluate(priorityId => {
      window.__afterlight.reset();
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.act = 3; state.guideStep = 5; state.world.gateOpen = true;
      state.rescueSites = [
        { id: 'family-a', label: '가족 우선 · 회복/방패', x: .18, y: .4, count: 2, progressMs: 0, complete: false },
        { id: 'family-b', label: '수리소부터 확보 · 속도/부품', x: .82, y: .4, count: 3, progressMs: 0, complete: false }
      ];
      state.hazards = [
        { x: .2, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' },
        { x: .8, y: .56, radius: .05, warnMs: 0, liveMs: 999999, age: 1, type: 'fire' }
      ];
      state.enemies = []; state.signals = []; state.carried = 0; state.trail = [];
      const site = state.rescueSites.find(item => item.id === priorityId);
      state.player.x = site.x; state.player.y = site.y; state.player.invulnerableMs = 10000;
      for (let index = 0; index < 54; index++) window.__afterlight.step(50);
      const result = window.__afterlight.getState();
      return {
        familyFirst: result.familyFirst,
        shieldReady: result.shieldReady,
        materials: result.profile.materials,
        spitters: result.enemies.filter(enemy => enemy.type === 'spitter').length,
        hazards: result.hazards.length
      };
    }, id);

    const safety = await choosePriority('family-a');
    assert.equal(safety.familyFirst, 'family-a');
    assert.equal(safety.shieldReady, true);
    assert.equal(safety.hazards, 1);
    assert.match(await env.page.locator('#objective').innerText(), /구조 지점 1\/2/);

    const speed = await choosePriority('family-b');
    assert.equal(speed.familyFirst, 'family-b');
    assert.equal(speed.materials, 2);
    assert.equal(speed.spitters, 2);
    assert.match(await env.page.locator('#objective').innerText(), /구조 지점 1\/2/);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('4막은 세 불꽃 기둥 목표를 먼저 보여주고 보스 안내와 혼동되지 않는다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, true);
      const state = window.__afterlight.getState();
      state.act = 4; state.bossSpawned = true; state.bossUnlocked = false;
      state.rescueSites = [
        { id: 's1', kind: 'seal', label: '왼쪽 불씨 기둥', x: .18, y: .38, count: 0, progressMs: 0, complete: false },
        { id: 's2', kind: 'seal', label: '오른쪽 불씨 기둥', x: .82, y: .38, count: 0, progressMs: 0, complete: false },
        { id: 's3', kind: 'seal', label: '아래쪽 불씨 기둥', x: .5, y: .78, count: 0, progressMs: 0, complete: false }
      ];
      state.enemies = [{ id: 'boss', type: 'boss', x: .5, y: .3, hp: 600, maxHp: 600, speed: 0, radius: .067, damage: 2, age: 0, attackMs: 9999, phase: 0, mode: 'recover', modeMs: 9999, targetX: 0, targetY: 0 }];
      window.__afterlight.step(0);
    });
    const text = await env.page.locator('#objective').innerText();
    assert.match(text, /불꽃 기둥 끄기 0\/3/);
    assert.doesNotMatch(text, /훈련/);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

test('밤의 상황과 습격 예고는 HUD와 전장 경고로 즉시 구분된다', async t => {
  const env = await openGame(t);
  if (!env.page) return;
  try {
    await env.page.evaluate(() => {
      window.__afterlight.start(0, false, { conditionId: 'spreading-fire', seed: 9191 });
      const state = window.__afterlight.getState();
      state.act = 2;
      state.routeChoice = 'safe';
      state.patternOrder = ['crossfire'];
      state.patternIndex = 0;
      state.nextPatternAt = 0;
      state.signals = [];
      state.player.invulnerableMs = 10000;
      window.__afterlight.step(20);
    });
    const chip = env.page.locator('#condition-chip');
    assert.match(await chip.innerText(), /중앙에서 벗어나세요/);
    assert.equal(await chip.evaluate(element => element.classList.contains('warning')), true);
    assert.deepEqual(env.errors, []);
  } finally { await close(env); }
});

for (const viewport of [{ width: 360, height: 640 }, { width: 390, height: 844 }]) {
  test(`${viewport.width}x${viewport.height} 화면에서 핵심 UI가 잘리지 않고 버튼이 클릭된다`, async t => {
    const env = await openGame(t, viewport, false);
    if (!env.page) return;
    try {
      const box = await env.page.locator('#game-canvas').boundingBox();
      assert.ok(box.width > viewport.width - 30);
      assert.ok(box.height > 300);
      const bodySize = await env.page.locator('body').evaluate(element => ({ scroll: element.scrollHeight, client: element.clientHeight }));
      assert.ok(bodySize.scroll <= bodySize.client + 1, `body 높이 초과: ${JSON.stringify(bodySize)}`);
      await env.page.getByRole('button', { name: '출동' }).click();
      assert.equal(await env.page.evaluate(() => window.__afterlight.getState().phase), 'playing');
      assert.deepEqual(env.errors, []);
    } finally { await close(env); }
  });
}
