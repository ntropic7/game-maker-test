// 브라우저 UI 테스트(헤드리스 Chromium). 실행: npm run build && node scripts/node20.mjs test/ui.test.mjs
// 브라우저 테스트는 입력 경로(포인터·setInput·autoplay·fastForward)만 쓴다. 상태 주입은 test/core(Node)에서만 한다.
// 주의: 헤드리스 결과는 실제 휴대폰 터치·성능·오디오를 증명하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../scripts/browser.mjs';

const ready = page => page.waitForFunction(() => window.__afterlight && document.querySelector('#start-btn'));

async function open(options = {}, { initScript = null, reset = true } = {}) {
  const env = await launch(options);
  if (initScript) await env.page.addInitScript(initScript);
  await env.page.goto(env.url, { waitUntil: 'networkidle' });
  await ready(env.page);
  if (reset) await env.page.evaluate(() => window.__afterlight.resetProfile());
  return env;
}

const visible = (page, selector) => page.evaluate(sel => {
  const el = document.querySelector(sel);
  if (!el) return false;
  const style = getComputedStyle(el);
  const rect = el.getBoundingClientRect();
  return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0 && !el.closest('[hidden]');
}, selector);

// 봇으로 카드 직전까지(cards:false면 fastForward가 카드 단계에서 멈춘다).
const forwardToCards = page => page.evaluate(() => {
  const a = window.__afterlight;
  for (let i = 0; i < 400; i++) {
    const hud = a.fastForward(0.25);
    if (!hud || hud.phase === 'cards' || hud.phase === 'ended') return hud && hud.phase;
  }
  return a.state.phase;
});

// 봇이 카드까지 고르며 판 끝(결과 화면)까지.
const forwardToEnd = page => page.evaluate(() => {
  const a = window.__afterlight;
  a.autoplay('balanced');
  for (let i = 0; i < 800 && a.scene === 'night'; i++) a.fastForward(1);
  return { scene: a.scene, result: a.summary()?.result, time: a.summary()?.time };
});

// 레벨업 튐(scale) 같은 일시 애니메이션이 끝난 뒤의 배치를 잰다(애니메이션 중 3px 넘침은 별도 관찰로 기록).
// 숨은 요소(hidden·visibility: hidden)는 missing으로 돌려준다.
const rects = (page, selectors) => page.evaluate(list => (document.getAnimations().forEach(a => { try { a.finish(); } catch {} }), list).map(sel => {
  const el = document.querySelector(sel);
  // 숨긴 것(hidden 속성, 또는 다른 띠가 뜬 동안 visibility: hidden으로 물러난 힌트)은 배치에서 뺀다
  if (!el || el.closest('[hidden]') || getComputedStyle(el).visibility === 'hidden') return { sel, missing: true };
  const r = el.getBoundingClientRect();
  return { sel, x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
}), selectors);

const overlap = (a, b) => a.x < b.right - 0.5 && b.x < a.right - 0.5 && a.y < b.bottom - 0.5 && b.y < a.bottom - 0.5;

function assertLayout(list, width, height, label) {
  const present = list.filter(r => !r.missing && r.w > 0);
  for (const r of present) {
    assert.ok(r.x >= -0.5 && r.y >= -0.5 && r.right <= width + 0.5 && r.bottom <= height + 0.5, `${label}: ${r.sel} 화면 밖 ${JSON.stringify(r)}`);
  }
  for (let i = 0; i < present.length; i++) {
    for (let j = i + 1; j < present.length; j++) {
      assert.ok(!overlap(present[i], present[j]), `${label}: ${present[i].sel} ↔ ${present[j].sel} 겹침 ${JSON.stringify([present[i], present[j]])}`);
    }
  }
  return present.length;
}

const HUD_PARTS = ['#hearts', '#guard-mark', '#dawn', '#deep-chip', '#line-pill', '#mission-chip', '#pause-btn', '#lh-chip', '#beacon', '#bag-strip', '#elites', '#midboss-row', '#boss-row', '#hint', '#wave-banner', '#night-card'];
// 오너 프로필(브리핑): 튜토리얼을 마치고 금빛 도감 5/7, 장날을 봤다. v0.13을 켜는 순간 안개 나루가 열린다.
const OWNER = { version: 1, runs: 2, tutorialDone: true, gold: { split: true, tailLantern: true, knot: true, echo: true, cannon: true }, events: { market: true } };

// 저장소에 프로필을 쓰고 다시 불러온다(브라우저 테스트는 상태 주입 대신 저장소 경로만 쓴다).
async function withProfile(page, profile) {
  await page.evaluate(p => localStorage.setItem('afterlight-lantern-v1', JSON.stringify(p)), profile);
  await page.reload({ waitUntil: 'networkidle' });
  await ready(page);
}


// 가로 넘침: 문서 폭이 화면보다 넓거나, 보이는 요소(캔버스 제외)가 화면 왼쪽·오른쪽 밖으로 나간 것.
// 진행 중 애니메이션(튐·떨어짐)의 순간 변형은 빼고 배치만 잰다(cancel = 기본 상태).
const overflowX = page => page.evaluate(() => {
  document.getAnimations().forEach(a => { try { a.cancel(); } catch {} });
  const w = innerWidth;
  const bad = [];
  if (document.documentElement.scrollWidth > w + 0.5) bad.push(`document ${document.documentElement.scrollWidth}`);
  for (const el of document.querySelectorAll('#app *')) {
    if (el.tagName === 'CANVAS' || el.closest('[hidden]')) continue;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    if (r.left < -0.5 || r.right > w + 0.5) bad.push(`${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${el.classList.length ? `.${[...el.classList].join('.')}` : ''} ${Math.round(r.left)}~${Math.round(r.right)}`);
  }
  return bad.slice(0, 8);
});

// 한 evaluate 안에서(렌더 루프가 끼어들지 않게) 봇으로 조건이 맞을 때까지 진행한다. 결정적이다(같은 시드·같은 걸음).
// keepAlive: 화면 검사용 테스트에서 봇이 먼저 쓰러져 검사할 장면에 못 닿지 않게 하트를 채운다(판정 테스트에는 쓰지 않는다).
// read: 조건이 맞은 그 순간(같은 JS 턴, 실시간 루프가 끼어들기 전)에 읽을 식(hud, state를 쓸 수 있다)
const runUntil = (page, options) => page.evaluate(({ start, bot, until, limit, keepAlive, read }) => {
  const a = window.__afterlight;
  if (start) a.start(start);
  a.autoplay(bot);
  // eslint-disable-next-line no-new-func
  const test = new Function('hud', 'state', `return (${until});`);
  // eslint-disable-next-line no-new-func
  const reader = read ? new Function('hud', 'state', `return (${read});`) : null;
  for (let i = 0; i < limit; i++) {
    if (keepAlive && a.state && a.state.player) a.state.player.hearts = a.state.player.maxHearts;
    const hud = a.fastForward(0.1);
    if (!hud || a.scene !== 'night') break;
    if (test(hud, a.state)) {
      a.autoplay(null);
      return { ok: true, hud, read: reader ? reader(hud, a.state) : null };
    }
  }
  a.autoplay(null);
  return { ok: false, hud: a.hud() };
}, { limit: 3000, keepAlive: false, read: null, ...options });

test('타이틀이 콘솔·페이지 오류 없이 뜨고, 출동하면 HUD가 보인다', async () => {
  const env = await open();
  try {
    assert.equal(await env.page.evaluate(() => window.__afterlight.scene), 'title');
    assert.ok(await visible(env.page, '.title-screen'));
    await env.page.click('#start-btn');
    await env.page.waitForTimeout(300);
    assert.equal(await env.page.evaluate(() => window.__afterlight.scene), 'night');
    assert.ok(await visible(env.page, '#hud'), 'HUD 보임');
    assert.ok(await visible(env.page, '#pause-btn'));
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('캔버스를 실제 포인터로 끌면 피오가 움직이고, 첫 판 안내 문구가 뜬다', async () => {
  const env = await open();
  const { page } = env;
  try {
    await page.click('#start-btn');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__afterlight.hud().hint), '끌어서 움직여 봐');
    assert.ok(await visible(page, '#hint'), '안내 문구 보임');
    const before = await page.evaluate(() => ({ ...window.__afterlight.state.player }));
    const box = await page.locator('#stage').boundingBox();
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height * 0.6;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(cx + i * 8, cy - i * 4);
    await page.waitForTimeout(700);
    const during = await page.evaluate(() => ({ ...window.__afterlight.state.player }));
    await page.mouse.up();
    assert.ok(during.x - before.x > 20, `오른쪽 이동 ${before.x} → ${during.x}`);
    assert.ok(before.y - during.y > 5, `위쪽 이동 ${before.y} → ${during.y}`);
    assert.ok(during.moving, '이동 중 표시');
    await page.waitForTimeout(400);
    const after = await page.evaluate(() => ({ ...window.__afterlight.state.player }));
    assert.ok(Math.hypot(after.vx, after.vy) < 12, '손을 떼면 멈춘다');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('첫 귀환 폭발 뒤 카드가 아래쪽 창(넓은 카드 세로 목록)에 열리고, 고르면 닫히며 timeScale 1로 돌아온다', async () => {
  const env = await open();
  const { page } = env;
  try {
    await page.click('#start-btn');
    await page.evaluate(() => window.__afterlight.autoplay('balanced', { cards: false }));
    const phase = await forwardToCards(page);
    assert.equal(phase, 'cards');
    const info = await page.evaluate(() => ({ t: window.__afterlight.state.t, burst: window.__afterlight.summary().firstBurstAt, ts: window.__afterlight.state.timeScale }));
    assert.ok(info.burst !== null && info.burst <= info.t, '카드보다 폭발이 먼저');
    assert.equal(info.ts, 0.1);
    await page.waitForTimeout(450);
    assert.ok(await visible(page, '#cards'), '카드 패널 보임');
    const [panel] = await rects(page, ['#cards']);
    const height = await page.evaluate(() => innerHeight);
    const buttons = await page.$$eval('#cards [data-card]', list => list.map(b => { const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height, w: r.width }; }));
    const [lh] = await rects(page, ['#lh-chip']);
    assert.ok(buttons.length >= 2, `카드 ${buttons.length}장`);
    // v0.20: 설명이 들어갈 넓은 카드를 세로로 쌓는다. 창은 아래쪽 절반 남짓, HUD 첫 두 줄(하트·줄·레벨·새벽 바)은 덮지 않는다
    assert.ok(buttons[0].top >= height * 0.4, `첫 카드 윗변 ${buttons[0].top}: 화면 위쪽 40%는 판이 보인다`);
    for (const b of buttons) assert.ok(b.top >= lh.bottom && b.bottom <= height + 0.5 && b.h >= 56 && b.w >= 300, `카드 자리·크기 ${JSON.stringify(b)}`);
    for (let i = 1; i < buttons.length; i++) assert.ok(buttons[i].top >= buttons[i - 1].bottom, '카드는 위에서 아래로 한 줄씩');
    assert.ok(panel.bottom <= height + 0.5);
    await page.click('#cards [data-card]');
    // 등불 점화 연출(0.24초) 뒤에 선택이 반영된다.
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => ({ phase: window.__afterlight.state.phase, ts: window.__afterlight.state.timeScale, cards: window.__afterlight.summary().cards }));
    assert.equal(after.phase, 'playing');
    assert.equal(after.ts, 1);
    assert.equal(after.cards.length, 1);
    assert.equal(await visible(page, '#cards'), false, '카드 패널 닫힘');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('일시정지 버튼 → 패널 → 계속하기, 탭 숨김(visibilitychange)은 자동 일시정지', async () => {
  const env = await open();
  const { page } = env;
  try {
    await page.click('#start-btn');
    await page.waitForTimeout(300);
    await page.click('#pause-btn');
    assert.ok(await visible(page, '.pause-sheet'), '일시정지 패널');
    const t0 = await page.evaluate(() => window.__afterlight.state.t);
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.__afterlight.state.t), t0, '정지 중 시간 멈춤');
    await page.click('#resume-btn');
    await page.waitForTimeout(400);
    assert.equal(await visible(page, '.pause-sheet'), false);
    assert.ok(await page.evaluate(() => window.__afterlight.state.t) > t0, '재개 후 시간 흐름');

    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.ok(await visible(page, '.pause-sheet'), '숨김 시 자동 일시정지');
    const t1 = await page.evaluate(() => window.__afterlight.state.t);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.__afterlight.state.t), t1, '다시 보여도 스스로 재개하지 않는다(사용자가 계속하기)');
    assert.ok(await visible(page, '.pause-sheet'));
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('한 판 완주 → 결과 화면(캐릭터 단추·질문 5개·기록 복사) → 답이 기록에 남고 → 마을의 캐릭터 고르기', async () => {
  const env = await open();
  const { page } = env;
  try {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: env.url });
    await page.click('#start-btn');
    const end = await forwardToEnd(page);
    assert.equal(end.scene, 'result', JSON.stringify(end));
    // 결과는 새벽 연출(2.4초) 뒤에 뜬다. 부하가 큰 기계에서도 기다릴 수 있게 넉넉히 둔다.
    await page.waitForSelector('.result-screen', { timeout: 15000 });
    assert.ok(await visible(page, '.result-screen'));
    // v0.19: 방금 한 캐릭터 "다시"가 주 단추, 다른 캐릭터 둘이 옆에. 밤 고르기(얼굴 카드·밤 타일)·옛 도감 줄은 없다.
    assert.ok(await visible(page, '#go-pio.again'), '피오 다시');
    assert.match(await page.textContent('#go-pio'), /피오 다시/);
    assert.ok((await visible(page, '#go-daol')) && (await visible(page, '#go-dodam')), '다른 캐릭터 단추');
    assert.equal(await page.getAttribute('#go-pio', 'data-night'), 'orchard', '언제나 1탄');
    assert.equal(await page.locator('#face-card, #night-tile, #night-locked, .result-codex, #again-btn').count(), 0, '밤 고르기·옛 도감 줄 없음');
    // v0.20: 랭크가 있으면 제목은 등급 제목(작가 §5.3), 어떻게 끝났나는 그 아래 작은 줄
    assert.match(await page.textContent('#result-outcome'), end.result === 'dawn' ? /새벽이 밝았어!/ : /(등불이 꺼졌어…|등대가 꺼졌어…)/);
    assert.match(await page.textContent('#result-title'), /^(눈부신 새벽이야!|멋지게 해냈어!|잘 버텼어!|아슬아슬했어!|긴 밤이었어…)$/);
    assert.equal(await page.getAttribute('#rank-stamp', 'data-grade'), await page.evaluate(() => window.__afterlight.summary().rank.grade));
    assert.deepEqual(await page.$$eval('.result-screen .question', list => list.map(q => q.dataset.q)), ['v1', 'v2', 'v3', 'x1', 'x3']);
    assert.match(await page.textContent('.question[data-q="x3"]'), /바로 한 판 더 하고 싶나요\?/, '한 판 더 문구 유지(기록 비교)');
    assert.match(await page.textContent('.question[data-q="v2"]'), /아이템/);
    await page.click('#survey-toggle');
    assert.ok(await visible(page, '#copy-btn'));
    await page.click('.question[data-q="v1"] [data-answer="yes"]');
    await page.click('.question[data-q="v2"] [data-answer="no"]');
    await page.click('.question[data-q="x3"] [data-answer="yes"]');
    assert.equal(await page.textContent('#survey-count'), '3/5');
    const saved = await page.evaluate(() => {
      const profile = JSON.parse(localStorage.getItem('afterlight-lantern-v1'));
      return { mem: window.__afterlight.profile.history.at(-1), disk: profile.history.at(-1), runs: profile.runs };
    });
    assert.deepEqual(saved.mem.answers, { v1: true, v2: false, x3: true });
    assert.deepEqual(saved.disk.answers, { v1: true, v2: false, x3: true }, '저장소에도 기록');
    // 마음을 바꾸면 마지막 답으로 바뀐다.
    await page.click('.question[data-q="v2"] [data-answer="yes"]');
    assert.equal(await page.evaluate(() => window.__afterlight.profile.history.at(-1).answers.v2), true);
    assert.equal(await page.getAttribute('.question[data-q="v2"] [data-answer="yes"]', 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('.question[data-q="v2"] [data-answer="no"]', 'aria-pressed'), 'false');
    assert.equal(saved.runs, 1);
    await page.click('#copy-btn');
    await page.waitForTimeout(300);
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => null));
    const fallback = await page.evaluate(() => document.querySelector('#copy-text')?.value || null);
    const log = JSON.parse(clip || fallback);
    assert.equal(log.summary.result, end.result);
    assert.ok(Array.isArray(log.summary.bankLog) && log.summary.bankLog.length > 0, '로그에 맡기기 기록');
    assert.ok('frames' in log && 'quality' in log && 'deathCause' in log.summary && Array.isArray(log.summary.dropLog) && Array.isArray(log.summary.cards), '로그 필수 필드');
    assert.deepEqual(log.answers, { v1: true, v2: true, x3: true });
    assert.deepEqual(log.history.at(-1).answers, { v1: true, v2: true, x3: true });
    await page.click('#village-btn');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__afterlight.scene), 'title');
    // 마을: 캐릭터 세 칸(방금 한 피오가 골라져 있다) → "피오로 출발", 2탄(1탄 새벽 1번이면 열림), 도감 줄 · 도전 과제
    assert.ok(await visible(page, '#char-pick'), '캐릭터 고르기');
    assert.equal(await page.getAttribute('#char-pio', 'aria-pressed'), 'true');
    assert.match(await page.textContent('#start-btn'), /피오로 출동/);
    assert.equal(await page.getAttribute('#start-btn', 'data-night'), 'orchard');
    const ferryOpen = await page.evaluate(() => (window.__afterlight.profile.nights?.orchard?.clears || 0) > 0);
    assert.equal(await page.$eval('#stage-ferry', el => el.tagName), ferryOpen ? 'BUTTON' : 'SPAN', '1탄 새벽을 맞았으면 2탄이 열린다');
    if (!ferryOpen) assert.match((await page.textContent('#stage-ferry')).replace(/\s+/g, ' '), /2탄 ?안개 나루 ?1탄에서 새벽을 맞으면 열려/);
    assert.ok(await visible(page, '#codex-btn'), '도감 줄');
    assert.ok(await visible(page, '#achv-btn'), '도전 과제 단추');
    assert.equal(await page.locator('#title-codex, #night-tile, #night-locked, .face-card, #lab').count(), 0, '옛 밤 카드·도감 띠 없음');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('localStorage 접근이 막혀도(접근 시 예외) 시작하고 끝까지 간다', async () => {
  const env = await open({}, {
    initScript: () => {
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
    },
    reset: false,
  });
  const { page } = env;
  try {
    await page.click('#start-btn');
    const end = await forwardToEnd(page);
    assert.equal(end.scene, 'result', JSON.stringify(end));
    await page.waitForSelector('.result-screen', { timeout: 15000 });
    await page.click('#survey-toggle');
    await page.click('.question[data-q="v1"] [data-answer="yes"]');
    assert.deepEqual(await page.evaluate(() => window.__afterlight.profile.history.at(-1).answers), { v1: true });
    await page.click('#village-btn');
    assert.equal(await page.evaluate(() => window.__afterlight.profile.runs), 1, '메모리 저장으로 판 사이 기억 유지');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('localStorage에 깨진 JSON이 있어도 기본 프로필로 시작한다', async () => {
  const env = await open({}, {
    initScript: () => { try { localStorage.setItem('afterlight-lantern-v1', '{"version":1,"runs":'); } catch {} },
    reset: false,
  });
  try {
    assert.equal(await env.page.evaluate(() => window.__afterlight.profile.runs), 0);
    await env.page.click('#start-btn');
    assert.equal(await env.page.evaluate(() => window.__afterlight.state.firstNight), true);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// artifact-page.html은 과제가 정한 배포 조각(<main id="app">, class 없음) 그대로다. .app 규칙이 클래스에만 걸려 있어
// #app 높이가 0이 되는 결함(QA 보고 D1)이 있으므로 고쳐질 때까지 todo로 실행한다. class="app"을 붙인 조각은 통과해야 한다.
for (const [fixture] of [
  ['test/fixtures/artifact-page.html', 'D1: <main id="app">만으로는 #app 높이 0 — style.css의 .app 규칙이 #app에 적용되지 않음'],
  ['test/fixtures/artifact-page-app-class.html', false],
]) test(`아티팩트 포장(${fixture.split('/').pop()})에서도 오류 없이 뜨고 HUD 글꼴이 Afterlight다`, async () => {
  const env = await open({ wrappedPage: fixture });
  const { page } = env;
  try {
    await page.click('#start-btn');
    await page.waitForTimeout(300);
    assert.ok(await visible(page, '#hud'));
    const font = await page.evaluate(async () => {
      await document.fonts.ready;
      const family = getComputedStyle(document.querySelector('#line-count')).fontFamily;
      const loaded = [...document.fonts].filter(f => /Afterlight/.test(f.family) && f.status === 'loaded').length;
      const app = document.querySelector('#app').getBoundingClientRect();
      const canvas = document.querySelector('#stage');
      return { family, loaded, appW: app.width, appH: app.height, canvasW: canvas.width, canvasH: canvas.height };
    });
    assert.match(font.family, /^Afterlight\b/, `HUD 글꼴 ${font.family}`);
    assert.ok(font.loaded >= 1, '웹폰트 로드');
    assert.ok(font.appW >= 380 && font.appH >= 830, `#app 크기 ${font.appW}×${font.appH}`);
    // 렌더 배율은 상한 1.5이고 느린 환경에서는 1까지 자동으로 내려간다. 0이 아니라 화면 크기 이상이면 된다(D1 회귀 방지).
    assert.ok(font.canvasH >= 843, `캔버스 백버퍼 ${font.canvasW}×${font.canvasH}`);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

for (const [width, height] of [[360, 640], [390, 844]]) {
  test(`${width}×${height}: HUD·카드가 화면 안에 있고 서로 겹치지 않는다(시작·카드·보스)`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    try {
      await page.click('#start-btn');
      await page.waitForTimeout(300);
      assertLayout(await rects(page, HUD_PARTS), width, height, '시작');
      await page.evaluate(() => window.__afterlight.autoplay('balanced', { cards: false }));
      assert.equal(await forwardToCards(page), 'cards');
      await page.waitForTimeout(450);
      const cardSelectors = await page.$$eval('#cards [data-card]', list => list.map((_, i) => `#cards [data-card]:nth-of-type(${i + 1})`));
      const list = await rects(page, [...HUD_PARTS, '.cards-title', ...cardSelectors]);
      assertLayout(list, width, height, '카드');
      // v0.20: 설명이 들어간 넓은 카드 셋을 세로로 쌓는다. 화면 위쪽 35%(HUD와 판)는 늘 보인다(겹침은 assertLayout이 본다)
      const lowest = Math.min(...list.filter(r => r.sel.startsWith('#cards') && !r.missing).map(r => r.y));
      assert.ok(lowest >= height * 0.35 - 0.5, `카드 창 윗변 ${lowest} / 위쪽 35% ${(height * 0.35).toFixed(0)}`);
      await page.click('#cards [data-card]');
      // 보스 막대가 뜬 HUD
      await page.evaluate(() => {
        const a = window.__afterlight;
        a.autoplay('balanced');
        for (let i = 0; i < 400 && a.scene === 'night' && !(a.hud().bossHp > 0); i++) a.fastForward(1);
      });
      await page.waitForTimeout(300);
      if (await page.evaluate(() => window.__afterlight.scene === 'night')) {
        assert.ok(await visible(page, '#boss-row'), '보스 막대');
        assertLayout(await rects(page, HUD_PARTS), width, height, '보스');
      }
      const pause = (await rects(page, ['#pause-btn']))[0];
      assert.ok(pause.w >= 40 && pause.h >= 40, `일시정지 버튼 터치 크기 ${pause.w}×${pause.h}`);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('카드 중 일시정지·재시작, 판 중 창 크기 변경, 빠른 출동/마을 반복에서 오류가 없다', async () => {
  const env = await open();
  const { page } = env;
  try {
    await page.click('#start-btn');
    await page.evaluate(() => window.__afterlight.autoplay('balanced', { cards: false }));
    assert.equal(await forwardToCards(page), 'cards');
    await page.waitForTimeout(400);
    // 카드 중 일시정지 → 재시작
    await page.evaluate(() => window.__afterlight.pause(true));
    assert.ok(await visible(page, '.pause-sheet'));
    await page.click('#restart-btn');
    await page.waitForTimeout(200);
    const restarted = await page.evaluate(() => ({ phase: window.__afterlight.state.phase, t: window.__afterlight.state.t, cards: !document.querySelector('#cards').hidden }));
    assert.equal(restarted.phase, 'playing');
    assert.ok(restarted.t < 1);
    assert.equal(restarted.cards, false, '재시작 뒤 카드 패널 닫힘');
    // 판 중 크기 변경
    await page.evaluate(() => window.__afterlight.fastForward(20));
    for (const [w, h] of [[360, 640], [844, 390], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
    }
    const canvas = await page.evaluate(() => ({ w: document.querySelector('#stage').width, h: document.querySelector('#stage').height }));
    assert.ok(canvas.w > 0 && canvas.h >= 844, `크기 변경 후 캔버스 ${canvas.w}×${canvas.h}`);
    // 빠른 출동/마을 반복
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => { window.__afterlight.title(); window.__afterlight.start(); });
    }
    await page.evaluate(() => window.__afterlight.title());
    await page.click('#start-btn');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__afterlight.scene), 'night');
    assert.equal(await page.evaluate(() => window.__afterlight.profile.runs), 0, '중도 이탈은 판 수에 안 셈');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// ── v0.12 금빛 귀환 UI ──

for (const [width, height] of [[360, 640], [390, 844]]) {
  test(`${width}×${height}: 금빛 등불 창(debug.offerGold)은 아래쪽 창에 금빛 카드 3장·띠(진화·선물·덤)로 열리고, 숫자키로 고르면 닫힌다`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    try {
      await page.evaluate(() => window.__afterlight.start({ firstNight: false, event: 'market', seed: 5 }));
      await page.waitForTimeout(300);
      const ids = await page.evaluate(() => window.__afterlight.debug.offerGold(['bori']));
      assert.ok(Array.isArray(ids) && ids.length === 3, `금빛 창 카드 ${JSON.stringify(ids)}`);
      assert.ok(ids.includes('gold:bread'), `보리와 함께 온 금빛 창에는 잔칫상 ${JSON.stringify(ids)}`);
      await page.waitForTimeout(700);
      assert.ok(await visible(page, '#cards.gold'), '금빛 창 보임');
      assert.match(await page.textContent('#cards .cards-title'), /금빛 등불/);
      assert.equal(await page.evaluate(() => window.__afterlight.hud().offerGold), true);
      const cards = await page.$$eval('#cards [data-card]', list => list.map(b => {
        const r = b.getBoundingClientRect();
        return { id: b.dataset.card, gold: b.classList.contains('gold'), tag: b.querySelector('.lc-tag')?.textContent.trim() || '', icon: Boolean(b.querySelector('.lc-glass svg :is(path, circle, rect), .lc-ticket > svg:last-child :is(path, circle, rect)')), top: r.top, bottom: r.bottom, w: r.width, h: r.height };
      }));
      assert.equal(cards.length, 3);
      for (const card of cards) {
        assert.ok(card.gold, `${card.id} 금빛 등불`);
        assert.ok(card.icon, `${card.id} 아이콘`);
        assert.ok(card.top >= height * 0.35 - 0.5 && card.bottom <= height + 0.5, `${card.id} 아래쪽 창 ${card.top}~${card.bottom}`);
        assert.ok(card.w >= 44 && card.h >= 44, `${card.id} 터치 크기 ${card.w}×${card.h}`);
        // 금빛 띠는 세 말만 쓴다(검토 회의 P0-4): 진화 · ○○의 선물 · 덤
        if (card.id.startsWith('evo:')) assert.equal(card.tag, '진화', `${card.id} 띠 ${card.tag}`);
        else if (card.id.startsWith('gold:')) assert.match(card.tag, /^.+의 선물$/, `${card.id} 띠 ${card.tag}`);
        else assert.equal(card.tag, '덤', `${card.id} 띠 ${card.tag}`);
      }
      const cardSelectors = cards.map((_, i) => `#cards [data-card]:nth-of-type(${i + 1})`);
      assertLayout(await rects(page, [...HUD_PARTS, '.cards-title', ...cardSelectors]), width, height, '금빛 창');
      assert.deepEqual(await overflowX(page), [], '금빛 창 가로 넘침');
      // 숫자키로 잔칫상을 고르면 창이 닫히고, 하트 옆에 목도리가 걸린다.
      await page.keyboard.press(`Digit${ids.indexOf('gold:bread') + 1}`);
      await page.waitForTimeout(700);
      const after = await page.evaluate(() => ({ phase: window.__afterlight.state.phase, ts: window.__afterlight.state.timeScale, guard: window.__afterlight.hud().guard, cards: window.__afterlight.summary().cards }));
      assert.equal(after.phase, 'playing');
      assert.equal(after.ts, 1);
      assert.equal(after.guard, true);
      assert.ok(after.cards.includes('gold:bread'), JSON.stringify(after.cards));
      assert.equal(await visible(page, '#cards'), false, '창 닫힘');
      assert.ok(await visible(page, '#guard-mark'), '하트 옆 목도리');
      assertLayout(await rects(page, HUD_PARTS), width, height, '목도리');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('같은 맡기기에 레벨업이 있으면 금빛 창이 먼저, 이어서 일반 등불 창이 열린다', async () => {
  const env = await open();
  const { page } = env;
  try {
    // 맡기기 정산 직후(레벨업은 쌓였고 창은 아직) 금빛 창을 연다.
    const opened = await page.evaluate(() => {
      const a = window.__afterlight;
      a.start({ firstNight: false, event: 'market', seed: 7 });
      a.autoplay('balanced', { cards: false });
      for (let i = 0; i < 30000; i++) {
        a.fastForward(1 / 60);
        const s = a.state;
        if (!s || a.scene !== 'night') return 'ended';
        if (s.phase === 'cards') return 'missed';
        if (s.phase === 'playing' && s.cards.pendingLevels > 0 && !s.cards.offer) {
          a.autoplay(null);
          return a.debug.offerGold(['dodam']);
        }
      }
      return 'timeout';
    });
    assert.ok(Array.isArray(opened), `금빛 창 열기 ${JSON.stringify(opened)}`);
    await page.waitForTimeout(500);
    assert.ok(await visible(page, '#cards.gold'), '금빛 창 먼저');
    await page.evaluate(() => window.__afterlight.card(0));
    await page.waitForTimeout(500);
    const next = await page.evaluate(() => ({ phase: window.__afterlight.state.phase, gold: window.__afterlight.state.cards.offerGold }));
    assert.equal(next.phase, 'cards', '이어서 일반 창');
    assert.equal(next.gold, false);
    assert.ok(await visible(page, '#cards'), '일반 창 보임');
    assert.equal(await page.evaluate(() => document.querySelector('#cards').classList.contains('gold')), false, '일반 창은 금테가 아님');
    assert.match(await page.textContent('#cards .cards-title'), /^(레벨 업!|선물이 왔어!)$/);
    // 쌓인 레벨업 수만큼 일반 창이 이어질 수 있다. 다 고르면 판으로 돌아온다.
    const back = await page.evaluate(() => {
      const a = window.__afterlight;
      for (let i = 0; i < 6 && a.state.phase === 'cards'; i++) {
        if (a.state.cards.offerGold) return 'gold-again';
        a.card(0);
      }
      return a.state.phase;
    });
    assert.equal(back, 'playing');
    await page.waitForTimeout(400);
    assert.equal(await visible(page, '#cards'), false, '창 닫힘');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('360×640 HUD: 새벽 바 사건 "?"(hud.event.at) → 사건 아이콘, 물결·우두머리·중간 보스 표식, 화자 얼굴 팁, 줄 칩 금테와 "따라옴 N", 손주 카운터', async () => {
  const env = await open({ width: 360, height: 640 });
  const { page } = env;
  try {
    // 판 시작부터 사건 시각(v0.19 과수원 3:30) 자리에 "?". 보스 표식은 hud.bossDue(5:00) 자리(84%)
    await page.evaluate(() => window.__afterlight.start({ firstNight: false, event: 'market', seed: 21 }));
    await page.waitForTimeout(250);
    const mark = await page.evaluate(() => {
      const el = document.querySelector('#dawn-event');
      const track = el.parentElement.getBoundingClientRect();
      const center = node => { const r = node.getBoundingClientRect(); return (r.left + r.width / 2 - track.left) / track.width; };
      const hud = window.__afterlight.hud();
      const marks = [...document.querySelectorAll('#dawn-marks .dmark')];
      return {
        hidden: el.hidden, cls: el.className, pos: center(el), expected: (0.84 * hud.event.at) / hud.bossDue,
        kinds: marks.map(m => m.classList[1]),
        firstWave: marks.length ? Math.abs(center(marks[0]) - (0.84 * hud.marks[0].at) / hud.bossDue) : 1,
      };
    });
    assert.equal(mark.hidden, false, '사건 표식 보임');
    assert.match(mark.cls, /scheduled/);
    assert.ok(Math.abs(mark.pos - mark.expected) < 0.02, `사건 시각 자리 ${mark.pos} ≈ ${mark.expected}`);
    assert.ok(mark.kinds.filter(k => k === 'wave').length >= 3 && mark.kinds.includes('midboss') && mark.kinds.includes('elite'), `새벽 바 표식(물결·우두머리·중간 보스) ${JSON.stringify(mark.kinds)}`);
    assert.ok(mark.firstWave < 0.03, `첫 물결 표식 자리 ${mark.firstWave}`);
    // 사건 예고: 표식이 북(장날)으로 뒤집히고, 팁 줄 앞에 진행자 랑의 얼굴(조건이 맞은 그 순간에 읽는다)
    const announce = await runUntil(page, {
      start: { firstNight: false, event: 'market', seed: 21 }, bot: 'lure', keepAlive: true,
      until: 'hud.phase === "playing" && hud.hintSpeaker === "rang" && !document.querySelector("#hint").hidden',
      read: `({ cls: document.querySelector('#dawn-event').className, svg: Boolean(document.querySelector('#dawn-event svg')), speech: document.querySelector('#hint').classList.contains('speech'), face: Boolean(document.querySelector('#hint .hint-face svg')), text: document.querySelector('#hint').textContent, past: document.querySelectorAll('#dawn-marks .dmark.past').length })`,
    });
    assert.ok(announce.ok, `장날 예고를 못 찾음 ${JSON.stringify(announce.hud && { t: announce.hud.t, hint: announce.hud.hint })}`);
    const tip = announce.read;
    assert.ok(tip.past >= 3, `지나간 표식은 흐려진다 ${tip.past}`);
    assert.match(tip.cls, /market (announce|active)/);
    assert.ok(tip.svg, '사건 아이콘');
    assert.ok(tip.speech && tip.face, `화자 얼굴 ${JSON.stringify(tip)}`);
    assert.match(tip.text, /랑/);
    // 유인: 줄이 금빛 문턱 이상(금테)이고 적 6마리 이상이 따라오면 둘째 줄 "따라옴 N".
    // "따라옴"은 0.25초마다만 갱신하므로, 그 순간 시뮬레이션을 멈춘 채 0.26초 기다렸다가 HUD를 다시 그린다(한 evaluate 안에서 결정적으로).
    const chip = await page.evaluate(() => {
      const a = window.__afterlight;
      a.start({ firstNight: false, event: 'market', seed: 21 });
      a.autoplay('lure');
      for (let i = 0; i < 3000; i++) {
        const hud = a.fastForward(0.1);
        if (!hud || a.scene !== 'night') break;
        if (hud.phase === 'playing' && hud.lineN >= hud.goldN && hud.following >= 6) {
          a.autoplay(null);
          const until = performance.now() + 260;
          while (performance.now() < until) { /* 갱신 간격 대기 */ }
          a.fastForward(0);
          const sub = document.querySelector('#line-sub');
          return { ok: true, t: hud.t, gold: document.querySelector('#line-pill').classList.contains('gold'), sub: sub.hidden ? '' : sub.textContent };
        }
      }
      a.autoplay(null);
      return { ok: false };
    });
    assert.ok(chip.ok, '금테·따라옴 순간을 못 찾음');
    assert.ok(chip.gold, '줄 칩 금테');
    assert.match(chip.sub, /따라옴 \d+/);
    assertLayout(await rects(page, HUD_PARTS), 360, 640, '금테·따라옴');
    assert.deepEqual(await overflowX(page), [], 'HUD 가로 넘침');
    // 손주들 진행 중: 아이를 찾으면 줄 칩 둘째 줄이 "손주 N/4", 표식은 아이 아이콘
    const kids = await runUntil(page, { start: { firstNight: false, event: 'grandkids', seed: 9 }, bot: 'greedy', keepAlive: true, until: 'hud.phase === "playing" && hud.event && hud.event.stage === "active" && hud.event.kidsFound >= 1' });
    assert.ok(kids.ok, `손주를 못 찾음 ${JSON.stringify(kids.hud?.event)}`);
    assert.match(await page.textContent('#line-sub'), /손주 \d\/4/);
    assert.match(await page.evaluate(() => document.querySelector('#dawn-event').className), /grandkids active/);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('360×640: 실제 금빛 귀환 배너는 위쪽 띠의 금빛 명판이고, 0인 항목 없이 화면 폭 안에 든다', async () => {
  const env = await open({ width: 360, height: 640 });
  const { page } = env;
  try {
    const found = await runUntil(page, { start: { firstNight: false, event: 'market', seed: 21 }, bot: 'lure', until: 'document.querySelector("#bank-banner").classList.contains("gold")' });
    assert.ok(found.ok, '금빛 귀환이 일어나지 않음');
    const banner = await page.evaluate(() => {
      document.getAnimations().forEach(a => { try { a.cancel(); } catch {} });
      const b = document.querySelector('#bank-banner');
      const r = b.getBoundingClientRect();
      return { text: b.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    });
    assert.match(banner.text, /(금빛|눈부신) 귀환!/);
    assert.doesNotMatch(banner.text, /(?<![0-9])0명|적 0(?![0-9])|×0(?![0-9])|\+0 빛/, `0인 항목 생략: ${banner.text}`);
    assert.ok(banner.left >= -0.5 && banner.right <= 360.5, `배너 폭 ${banner.left}~${banner.right}`);
    assert.ok(banner.top >= 640 * 0.15 && banner.bottom <= 640 * 0.4, `배너는 위쪽 띠 ${banner.top}~${banner.bottom}`);
    assert.deepEqual(await overflowX(page), []);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

for (const [width, height] of [[360, 640], [390, 844]]) {
  test(`${width}×${height}: 결과(승리·쓰러짐)는 캐릭터 단추가 첫 화면에 보이고, 가로로 넘치지 않으며, 마을은 캐릭터 고르기다`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    const check = async label => {
      await page.waitForSelector('.result-screen', { timeout: 15000 });
      await page.waitForTimeout(300);
      const info = await page.evaluate(() => ({
        // v0.20 랭크가 있으면 어떻게 끝났나는 #result-outcome(제목은 등급 제목)
        title: (document.querySelector('#result-outcome') || document.querySelector('#result-title'))?.textContent.trim() || '',
        defeat: document.querySelector('.result-defeat')?.textContent.trim() || '',
        buttons: [...document.querySelectorAll('#char-go .char-go')].map(b => b.id),
      }));
      assert.ok(info.title.length > 0, `${label}: 제목`);
      assert.equal(info.buttons.length, 3, `${label}: 캐릭터 단추 셋 ${JSON.stringify(info.buttons)}`);
      assert.deepEqual(await overflowX(page), [], `${label}: 가로 넘침`);
      // 주 단추(방금 한 캐릭터 다시)는 스크롤 없이 첫 화면에 보이고 엄지로 누를 만하다
      for (const b of await rects(page, [`#${info.buttons[0]}`, `#${info.buttons[1]}`, `#${info.buttons[2]}`])) {
        assert.ok(!b.missing && b.h >= 44 && b.bottom <= height + 0.5 && b.y >= 0, `${label}: ${b.sel} 터치 크기·위치 ${JSON.stringify(b)}`);
      }
      // 마을로·질문 줄은 결과 안에서 스크롤하면 닿는다
      await page.evaluate(() => { const s = document.querySelector('#result-scroll'); s.scrollTop = s.scrollHeight; });
      for (const b of await rects(page, ['#village-btn', '#survey-toggle'])) {
        assert.ok(!b.missing && b.h >= 44 && b.bottom <= height + 0.5, `${label}: ${b.sel} ${JSON.stringify(b)}`);
      }
      return info;
    };
    try {
      // 첫 판(튜토리얼): 유인 봇으로 끝까지
      await page.evaluate(() => { const a = window.__afterlight; a.start(); a.autoplay('lure'); for (let i = 0; i < 900 && a.scene === 'night'; i++) a.fastForward(1); a.autoplay(null); });
      await check('첫 판');
      // 둘째 판: 입력 없이 두면 쓰러진다(쓰러지면 원인별 힌트)
      await page.evaluate(() => { const a = window.__afterlight; a.title(); a.start(); for (let i = 0; i < 900 && a.scene === 'night'; i++) a.fastForward(1); });
      const result = await page.evaluate(() => window.__afterlight.summary()?.result);
      const second = await check(`둘째 판(${result})`);
      if (result === 'fallen') {
        assert.ok(second.defeat.length > 0, '쓰러지면 패배 힌트');
        assert.match(second.title, /(등불이 꺼졌어…|등대가 꺼졌어…)/);
      }
      // 마을: 캐릭터 세 칸 + 출발 단추, 가로 넘침 없음
      await page.click('#village-btn');
      await page.waitForTimeout(400);
      assert.ok(await visible(page, '#start-btn.start-char'), '고른 캐릭터의 출동 단추');
      assert.equal(await page.locator('#char-tiles .char-tile').count(), 3);
      assert.deepEqual(await overflowX(page), [], '시작 화면 가로 넘침');
      const list = await rects(page, ['#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#stage-row', '#codex-btn', '#achv-btn']);
      for (const r of list) assert.ok(!r.missing && r.bottom <= height + 0.5, `${r.sel} 위치 ${JSON.stringify(r)}`);
      for (const r of list.filter(item => item.sel !== '#stage-row')) assert.ok(r.h >= 44, `${r.sel} 터치 크기 ${JSON.stringify(r)}`);
      assertLayout(list, width, height, `${width}×${height} 마을`);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// ── v0.19 순수 함수: 조사·질문·캐릭터 기록·종류와 단계 글·처치 몫·도감 수·아이템 그림 ──
test('순수 함수(v0.19): 조사, 질문 5개, 캐릭터 기록 줄, 종류·단계 글, 진화 짝, 처치 몫, 도감 수, 결과 제목', async () => {
  const { uiToward, uiSurveyAnswered, UI_SURVEY, uiCharRecordLines, uiCharRecord, uiResultTitle, uiRunBagParts, uiLastChar, uiStartData } = await import('../src/ui/result.js');
  const { uiCatOf, uiCatLabel, uiLevelInfo, uiCauseShare, uiFoundCounts, uiFoundLine, uiPairName, uiItemIconName, uiBagKey } = await import('../src/ui/bag.js');
  const { ITEMS, EVOLUTIONS } = await import('../src/core/items.js');
  const { ICONS, UI_ICON_ALIAS } = await import('../src/ui/icons.js');
  assert.deepEqual(['피오', '다올', '도담', '마을', '불씨 과수원'].map(uiToward), ['피오로', '다올로', '도담으로', '마을로', '불씨 과수원으로']);
  assert.deepEqual(UI_SURVEY.map(q => q.id), ['v1', 'v2', 'v3', 'x1', 'x3']);
  assert.equal(UI_SURVEY.find(q => q.id === 'x3').text, '바로 한 판 더 하고 싶나요?', 'x3 문구는 그대로(기록 비교)');
  assert.equal(UI_SURVEY.find(q => q.id === 'x1').text, '하는 내내 빠져들었나요?');
  assert.equal(uiSurveyAnswered({ v1: true, v2: false, x3: 'yes' }), 2, 'false도 답, 형식이 틀리면 안 센다');
  // 종류: cat이 먼저, 없으면 옛 kind·아이템 정의로
  assert.deepEqual([{ cat: 'gear' }, { kind: 'evolve', id: 'evo:tailLantern' }, { kind: 'goldGift', id: 'gold:bread' }, { id: 'echo' }, { id: 'rest' }, { id: 'wick', kind: 'wick' }, { id: 'turret', weapon: true }, { id: 'threadLong', experiment: 'thread' }].map(uiCatOf),
    ['gear', 'evolution', 'gift', 'lighthouse', 'instant', 'instant', 'weapon', 'weapon']);
  assert.equal(uiCatLabel('gift', { from: 'bori' }), '보리의 선물');
  assert.equal(uiCatLabel('instant'), '즉시', 'PM 결정: 즉시 아이템 띠는 "즉시"');
  // 단계 글: 새 무기·새 장비·새로 / N단계 → N+1단계 / 마지막은 "최대" / 한 번·선물은 없음 / 진화
  assert.equal(uiLevelInfo({ id: 'firefly', level: 1, isNew: true }).text, '새 무기!');
  assert.equal(uiLevelInfo({ id: 'boots', level: 1 }).text, '새 장비!');
  assert.equal(uiLevelInfo({ id: 'whistle', level: 1 }).text, '새로!');
  const up = uiLevelInfo({ id: 'firefly', level: 2, max: 3 });
  assert.deepEqual([up.text, up.step, up.cls], ['1단계에서 2단계', '1-2', 'up']);
  assert.match(up.html, /^1<i class="ic-arrow"[^>]*><svg[^]*<\/svg><\/i>2단계$/, '화살표는 아이콘(글꼴에 →가 없다)');
  const top = uiLevelInfo({ id: 'firefly', level: 3 });
  assert.deepEqual([top.text, top.step, top.cls], ['2단계에서 3단계, 최대', '2-3', 'max'], 'max가 없으면 아이템 정의에서');
  assert.match(top.html, /3단계<b class="lv-top">최대!<\/b>$/);
  for (const info of [up, top, uiLevelInfo({ id: 'boots', level: 1 })]) assert.doesNotMatch(info.html + info.text, /[→✓★●○♥✕]/, '글꼴에 없는 글자를 쓰지 않는다');
  assert.equal(uiLevelInfo({ id: 'rice', cat: 'instant' }), null);
  assert.equal(uiLevelInfo({ id: 'gold:bread', kind: 'goldGift' }), null);
  assert.equal(uiLevelInfo({ id: 'evo:split', cat: 'evolution' }).text, '진화!');
  assert.equal(uiPairName({ evoFor: 'split' }), '빛탄');
  assert.equal(uiPairName({}), '');
  // 처치 몫: 원인 → 아이템(빛탄 = shot·star), 큰 순서, 0·모르는 원인은 "나머지"
  const share = uiCauseShare({ shot: 50, star: 10, firefly: 30, burst: 10, mystery: 0 });
  assert.deepEqual(share.map(row => [row.id, row.name, row.pct]), [['split', '빛탄', 60], ['firefly', '반딧불', 30], ['burst', '등대 폭발', 10]]);
  assert.deepEqual(uiCauseShare({ shot: 1, firefly: 1, orbit: 1, meteor: 1, cannon: 1, tail: 1 }, 4).map(row => row.name).slice(-1), ['나머지']);
  assert.deepEqual(uiCauseShare({}), []);
  assert.deepEqual(uiCauseShare(null), []);
  // 아이템·진화 그림은 모두 제 그림이 있다(하트로 떨어지지 않음)
  for (const item of [...ITEMS, ...EVOLUTIONS]) {
    const name = uiItemIconName(item, item.cat);
    assert.ok(ICONS[name] || ICONS[UI_ICON_ALIAS[name]], `${item.id}: 그림 ${name}`);
    assert.notEqual(name, 'heart', `${item.id}: 하트로 떨어지지 않음`);
  }
  // 도감 수: 진화 12 · 몬스터 11 · 아이템 28(한 번 제외)
  const counts = uiFoundCounts({ found: { evolutions: { split: true }, monsters: { moth: true, beetle: true }, items: { split: true, rice: true } } });
  assert.deepEqual(counts, { evolutions: { lit: 1, total: 12 }, monsters: { lit: 2, total: 11 }, items: { lit: 1, total: 28 } });
  assert.equal(uiFoundLine(counts), '진화 1/12 · 몬스터 2/11 · 아이템 1/28');
  assert.deepEqual(uiFoundCounts(null).items, { lit: 0, total: 28 });
  // 캐릭터 기록 줄(시작 화면 칸)
  assert.deepEqual(uiCharRecordLines({ runs: 3, clears: 2, fastestDawn: 291 }), ['새벽 2번', '최고 4:51']);
  assert.deepEqual(uiCharRecordLines({ runs: 2, clears: 0, bestLevel: 9 }), ['2판', '최고 레벨 9']);
  assert.equal(uiCharRecordLines({ runs: 0 }), null);
  assert.equal(uiCharRecord({ characters: { daol: { runs: 0 } }, history: [{ experiment: 'weaver' }, { experiment: 'weaver' }] }, 'daol').runs, 2, '예전 판 기록도 센다');
  assert.equal(uiLastChar({ history: [{ experiment: null }, { experiment: 'builder' }] }), 'dodam');
  assert.equal(uiLastChar({ history: [] }), 'pio');
  assert.match(uiStartData('dodam', { history: [] }, 'title'), /data-experiment="builder" data-intro="1"/, '처음 하는 도담은 설명 카드부터');
  assert.doesNotMatch(uiStartData('pio', { history: [] }, 'title'), /data-experiment|data-intro/);
  assert.match(uiStartData('daol', { history: [{ experiment: 'weaver' }] }, 'retry'), /data-night="orchard" data-path="retry" data-char="daol" data-experiment="weaver"$/);
  // 결과 제목: 새벽 / 등대가 꺼졌어 / 캐릭터가 쓰러졌어(조사)
  assert.equal(uiResultTitle({ result: 'dawn' }), '새벽이 밝았어!');
  assert.equal(uiResultTitle({ result: 'fallen', deathCause: 'lighthouse', character: 'pio' }), '등대가 꺼졌어…');
  assert.equal(uiResultTitle({ result: 'fallen', character: 'daol', deathCause: 'moth' }), '등불이 꺼졌어…');
  // 진화 보상 한 줄(조사): 반딧불이 도깨비 반딧불로 / 빛탄이 별가루 부채로 / 포탑이 불새 포탑으로
  const { uiEvoSentence } = await import('../src/ui/bag.js');
  assert.equal(uiEvoSentence({ id: 'evo:firefly', name: '도깨비 반딧불' }), '반딧불이 도깨비 반딧불로 진화했어!');
  assert.equal(uiEvoSentence({ id: 'evo:split', name: '별가루 부채' }), '빛탄이 별가루 부채로 진화했어!');
  assert.equal(uiEvoSentence({ id: 'evo:turret', evo: { weapon: 'turret' }, name: '불새 포탑' }), '포탑이 불새 포탑으로 진화했어!');
  // 이번 판 가방: 한 번 아이템은 빼고, 종류 순서, 진화는 이름표로
  const bag = uiRunBagParts({ items: { flint: 1, split: 3, rice: 1, cannon: 2 }, evolutions: ['split'] });
  assert.deepEqual(bag.parts.map(part => [part.id, part.level, part.evolved]), [['split', 3, true], ['flint', 1, false], ['cannon', 2, false]]);
  assert.deepEqual(bag.evolutions.map(item => item.name), ['별가루 부채']);
  assert.deepEqual(uiRunBagParts({ weapons: { firefly: 2 } }).parts.map(part => part.id), ['firefly'], '옛 요약(weapons)도 받는다');
  assert.equal(uiBagKey({ weapons: [{ id: 'split', level: 2, evoReady: true }], gear: [] }), 'split:2r|//');
});

test('순수 함수(v0.20): 설명·수치 줄(빈칸 숨김), 읽어 주기 글, 랭크 귀띔, 캐릭터 최고 랭크, 결과 랭크 조각', async () => {
  const { uiTextOf, uiNumbers, uiSentences, uiCardMarkup } = await import('../src/ui/bag.js');
  const { uiRankHint, uiCharRecord, uiCharTiles, uiResultMarkup, UI_RANK_GRADES, UI_RANK_TITLE, uiRankPartText } = await import('../src/ui/result.js');
  assert.deepEqual([uiTextOf('  가  '), uiTextOf(''), uiTextOf('   '), uiTextOf(null), uiTextOf(3)], ['가', '', '', '', '']);
  // 수치: 지금 → 고른 뒤(화살표는 아이콘), 같거나 지금이 없으면 고른 뒤만, 고른 뒤가 없으면 빈칸.
  // " · "로 나뉜 항목을 이름으로 짝지어 바뀐 숫자만 "지금 → 고른 뒤", 그대로인 항목은 한 번, 새 항목은 굵게
  const both = uiNumbers('2마리', '3마리');
  assert.match(both.html, /^<span class="ln-seg ln-diff"><span class="ln-now">2<\/span><i class="ic-arrow"[^>]*><svg[^]*<\/svg><\/i><b class="ln-next">3<\/b>마리<\/span>$/);
  const segs = html => [...html.matchAll(/<span class="ln-seg([^"]*)">([^]*?)<\/span>(?=<span class="ln-seg|$)/g)].map(m => [m[1].trim() || 'new', m[2].replace(/<i class="ic-arrow"[^]*?<\/i>/g, '→').replace(/<[^>]+>/g, '')]);
  assert.deepEqual(segs(uiNumbers('3갈래 · 한 발 피해 7', '5갈래 · 한 발 피해 7').html), [['ln-diff', '3→5갈래'], ['ln-same', '한 발 피해 7']]);
  assert.deepEqual(segs(uiNumbers('3개 · 반경 66 · 피해 16', '4개 · 반경 74 · 피해 20 · 밀쳐냄').html), [['ln-diff', '3→4개'], ['ln-diff', '반경 66→74'], ['ln-diff', '피해 16→20'], ['new', '밀쳐냄']]);
  assert.deepEqual(segs(uiNumbers('2.5초마다 · 사거리 300 · 피해 30', '포 2문 · 2.5초마다 · 피해 30').html), [['new', '포 2문'], ['ln-same', '2.5초마다'], ['ln-same', '피해 30']], '없어진 항목은 뺀다');
  assert.deepEqual(segs(uiNumbers('주민 1명당 준비 −6% · 최대 −50%', '주민 1명당 준비 −8% · 최대 −50%').html), [['ln-diff', '주민 1명당 준비 −6→8%'], ['ln-same', '최대 −50%']]);
  assert.deepEqual([both.text, both.both], ['지금 2마리, 고르면 3마리', true]);
  assert.deepEqual(uiNumbers(null, '3마리'), { html: '<b class="ln-next">3마리</b>', text: '3마리', both: false });
  assert.deepEqual(uiNumbers('3마리', '3마리'), { html: '<b class="ln-next">3마리</b>', text: '3마리', both: false });
  assert.deepEqual(uiNumbers('2마리', null), { html: '', text: '', both: false });
  assert.equal(uiSentences(['1번 카드, 무기', '빛탄', '새 무기!', '', '쏴.', '끝']), '1번 카드, 무기. 빛탄. 새 무기! 쏴. 끝');
  // 카드 줄(작가 §5.5): 이번 단계 한 줄 → 수치 → 설명. 설명은 자리가 남을 때만(올리는 카드의 "지금 → 고른 뒤" 수치가 있으면 뺀다)
  const parts = card => { const html = uiCardMarkup(card, 0, { gear: new Set() }); const order = ['lc-line', 'lc-nums', 'lc-desc'].map(cls => [cls, html.indexOf(`class="${cls}"`)]).filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1]).map(([cls]) => cls); return [...order, ...(html.includes('class="ln-now"') ? ['ln-now'] : [])]; };
  const base = { id: 'firefly', cat: 'weapon', name: '반딧불', icon: 'firefly', level: 2, max: 3, line: '반딧불 3마리' };
  assert.deepEqual(parts({ ...base, desc: '쫓아가 맞혀.', nowDetail: '2마리', detail: '3마리' }), ['lc-line', 'lc-nums', 'ln-now'], '올리는 카드: 설명 대신 지금 → 고른 뒤');
  assert.deepEqual(parts({ ...base, isNew: true, level: 1, desc: '쫓아가 맞혀.', nowDetail: null, detail: '2마리' }), ['lc-line', 'lc-nums', 'lc-desc'], '새 카드: 한 줄 → 수치 → 설명');
  assert.deepEqual(parts({ ...base, desc: '쫓아가 맞혀.', detail: null }), ['lc-line', 'lc-desc']);
  assert.deepEqual(parts({ ...base, desc: null, detail: '3마리' }), ['lc-line', 'lc-nums']);
  assert.deepEqual(parts({ ...base, desc: null, detail: null, nowDetail: null }), ['lc-line']);
  assert.deepEqual(parts({ ...base, desc: '   ', detail: '' }), ['lc-line'], '빈 글자도 숨긴다');
  assert.doesNotMatch(uiCardMarkup({ ...base, desc: '쫓아가 맞혀.', nowDetail: '2마리', detail: '3마리' }, 0, {}).replace(/<[^>]+>/g, ''), /[→✓★●○♥✕]/);
  // 다음 판 한 줄(작가 §5.3): 잃은 점수(max − score)가 가장 큰 항목(같으면 앞 항목), S면 숨김
  const P = (id, max, score, note = '') => ({ id, label: { rescue: '구조', dawn: '새벽', gold: '금빛 귀환', beacon: '등대', safe: '무사', growth: '성장' }[id], max, score, note });
  assert.equal(uiRankHint({ grade: 'B', score: 78, parts: [P('rescue', 35, 33), P('dawn', 20, 9), P('gold', 15, 15)] }), '구조 목표를 채우고 누리를 데려가야 새벽이 와.');
  assert.equal(uiRankHint({ grade: 'C', score: 50, parts: [P('rescue', 35, 10), P('dawn', 20, 20), P('gold', 15, 10)] }), '주민을 더 많이 데려와 맡겨 봐.');
  assert.equal(uiRankHint({ grade: 'A', score: 80, parts: [P('beacon', 10, 5), P('safe', 10, 5)] }), '빛갉이가 붙으면 먼저 떼어 내. 등대가 먼저야.', '같으면 앞 항목');
  assert.deepEqual(['gold', 'safe', 'growth'].map(id => uiRankHint({ grade: 'D', parts: [P(id, 10, 0)] })), ['주민과 적을 함께 끌고 와 금빛 귀환을 노려.', '빨간 예고가 보이면 먼저 비켜.', '상자를 열어 무기를 진화시켜 봐.']);
  assert.equal(uiRankHint({ grade: 'S', score: 95, parts: [P('safe', 10, 6)] }), '', 'S면 숨김');
  assert.equal(uiRankHint({ grade: 'A', score: 99, parts: [P('safe', 10, 10)] }), '');
  assert.equal(uiRankHint(null), '');
  assert.deepEqual(UI_RANK_GRADES, ['S', 'A', 'B', 'C', 'D']);
  assert.deepEqual(Object.values(UI_RANK_TITLE), ['눈부신 새벽이야!', '멋지게 해냈어!', '잘 버텼어!', '아슬아슬했어!', '긴 밤이었어…']);
  assert.equal(uiRankPartText(P('rescue', 35, 28, '72명')), '구조 28/35 · 72명', '작가 형식');
  assert.equal(uiRankPartText(P('growth', 10, 9.5, '레벨 16 · 진화 2')), '성장 9.5/10 · 레벨 16 · 진화 2');
  // 캐릭터 최고 랭크: 저장된 값만(모르는 글자는 없음), 칸에 작은 도장 + 읽기 도우미
  assert.equal(uiCharRecord({ characters: { pio: { runs: 2, bestRank: 'A', bestScore: 80 } }, history: [] }, 'pio').bestRank, 'A');
  assert.equal(uiCharRecord({ characters: { pio: { runs: 2, bestRank: 'Z' } }, history: [] }, 'pio').bestRank, null);
  const tiles = uiCharTiles({ characters: { pio: { runs: 3, clears: 1, fastestDawn: 300, bestRank: 'S', bestScore: 91 }, daol: { runs: 1 } }, history: [] }, 'pio');
  assert.match(tiles, /<span class="ct-name" aria-hidden="true">피오<b class="ct-rank grade-S">S<\/b><em>탄막<\/em><\/span>/, '이름 옆 작은 도장');
  assert.match(tiles, /aria-label="피오, [^"]*최고 랭크 S, 91점"/);
  assert.equal((tiles.match(/ct-rank/g) || []).length, 1, '랭크가 없는 캐릭터는 도장 없음');
  // 결과 랭크 조각: 도장 · 점수 · 최고 기록 · 항목 6개 · 귀띔. 랭크가 없는 옛 요약은 예전 제목 그림
  const rank = { grade: 'B', score: 63, goal: 50, rescued: 40, missionMet: false, parts: [P('rescue', 35, 15.6), P('dawn', 20, 20), P('gold', 15, 10), P('beacon', 10, 8), P('safe', 10, 6), P('growth', 10, 3.5)] };
  const html = uiResultMarkup({ summary: { result: 'dawn', time: 300, banked: 40, character: 'pio', rank, mission: { rescued: 40, goal: 50, done: false } }, answers: {}, result: { found: { rankRecord: true, rankBefore: { grade: 'C', score: 50 } } } });
  assert.match(html, /id="rank-stamp" data-grade="B" role="img" aria-label="랭크 B, 63점"/);
  assert.match(html, /<span class="rs-cap" aria-hidden="true">랭크<\/span>/);
  assert.match(html, /<b class="rank-score" id="rank-score" data-score="63">63<\/b>점/);
  assert.match(html, /<h2 id="result-title" class="grade-title" tabindex="-1">잘 버텼어!<\/h2>/);
  assert.match(html, /<i class="rb-star"><\/i>신기록!/);
  assert.match(html, /<span class="rank-before" id="rank-before">지난 최고 C<\/span>/);
  assert.equal((html.match(/class="rk-part/g) || []).length, 6);
  assert.match(html, /<span class="rank-goal">구조 목표 40\/50<\/span>/);
  assert.ok(html.indexOf('id="rank-stamp"') < html.indexOf('id="result-title"'), '도장이 제목보다 먼저');
  assert.ok(html.indexOf('id="rank-parts"') < html.indexOf('id="char-go"') || !html.includes('id="char-go"'), '항목 막대가 캐릭터 단추보다 먼저');
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ''), /[→✓★●○♥✕]/);
  const old = uiResultMarkup({ summary: { result: 'dawn', time: 300, banked: 40, character: 'pio' }, answers: {}, result: {} });
  assert.doesNotMatch(old, /rank-stamp|rank-parts|rank-score/);
  assert.match(old, /result-sigil/);
});

test('360×640 나루 HUD: 밤 이름표 → 너울 말풍선 → 배다리 ✕(줄 칩 둘째 줄) → 해오라기 막대 이름표, 겹침·가로 넘침 없음', async () => {
  const env = await open({ width: 360, height: 640 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    // 판 시작: 밤 이름표(힌트 자리, 잠깐)
    await page.evaluate(() => { const a = window.__afterlight; a.start({ night: 'ferry', firstNight: false, event: 'fogBridge', seed: 11 }); a.fastForward(0.05); });
    assert.ok(await visible(page, '#night-card'), '밤 이름표');
    assert.match(await page.textContent('#night-card'), /안개 나루/);
    assertLayout(await rects(page, HUD_PARTS), 360, 640, '나루 시작');
    // 130초 예고: 너울의 얼굴이 붙은 말풍선
    const announce = await runUntil(page, { bot: 'balanced', keepAlive: true, until: 'hud.phase === "playing" && hud.hintSpeaker === "neoul"' });
    assert.ok(announce.ok, `너울 예고를 못 찾음 ${JSON.stringify(announce.hud && { t: announce.hud.t, hint: announce.hud.hint })}`);
    const tip = await page.evaluate(() => ({ speech: document.querySelector('#hint').classList.contains('speech'), face: Boolean(document.querySelector('#hint .hint-face svg path')), text: document.querySelector('#hint').textContent, card: document.querySelector('#night-card').hidden }));
    assert.ok(tip.speech && tip.face, `너울 얼굴 ${JSON.stringify(tip)}`);
    assert.match(tip.text, /너울/);
    assert.ok(tip.card, '힌트가 뜨면 밤 이름표는 물러나 있다');
    // 140~172초: 배다리가 닫히면 줄 칩 둘째 줄 "배다리 ✕", 새벽 바 사건 표식은 밧줄 다리
    const closed = await runUntil(page, { bot: 'balanced', keepAlive: true, until: 'hud.phase === "playing" && hud.crossings && hud.crossings.some(c => c.id === "pontoon" && !c.open)' });
    assert.ok(closed.ok, '배다리 닫힘을 못 찾음');
    assert.equal((await page.textContent('#line-sub')).trim(), '배다리');
    assert.ok(await page.evaluate(() => Boolean(document.querySelector('#line-sub .ls-x svg'))), '닫힘 표시는 ✕ 글자 대신 아이콘(글꼴에 없다)');
    assert.match(await page.getAttribute('#line-pill', 'aria-label'), /배다리 닫힘/);
    assert.match(await page.evaluate(() => document.querySelector('#dawn-event').className), /fogBridge active/);
    assertLayout(await rects(page, HUD_PARTS), 360, 640, '배다리 닫힘');
    assert.deepEqual(await overflowX(page), [], '배다리 닫힘 가로 넘침');
    // 배다리가 다시 열리면 "배다리 ✕"가 사라진다
    const reopened = await runUntil(page, { bot: 'balanced', keepAlive: true, until: 'hud.phase === "playing" && hud.crossings.every(c => c.open)' });
    assert.ok(reopened.ok);
    assert.doesNotMatch(await page.evaluate(() => { const el = document.querySelector('#line-sub'); return el.hidden ? '' : el.textContent; }), /배다리/);
    // 220초: 해오라기 — 막대는 해오라기 아이콘·이름표, 새벽 바 보스 표식도 해오라기
    const heron = await runUntil(page, { bot: 'balanced', keepAlive: true, until: 'hud.bossType === "heron" && hud.bossHp > 0' });
    assert.ok(heron.ok, '해오라기 등장을 못 찾음');
    assert.equal(await page.getAttribute('#boss-row', 'data-boss'), 'heron');
    assert.match(await page.getAttribute('#boss-row', 'aria-label'), /안개 해오라기/);
    assert.equal(await page.textContent('#boss-name'), '안개 해오라기');
    assert.ok(await page.evaluate(() => document.querySelector('#dawn-boss').classList.contains('heron')), '새벽 바 보스 표식');
    // 이름표는 등장 뒤 잠깐(힌트·배너가 있으면 조용해진 뒤) 펼쳐진다
    await page.waitForSelector('#boss-row.named', { timeout: 10000 });
    assertLayout(await rects(page, HUD_PARTS), 360, 640, '해오라기');
    assert.deepEqual(await overflowX(page), [], '해오라기 가로 넘침');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// ───────────────────────── 하네스: 게임 없이 createUI만 올려 핸들러 인자·화면을 결정적으로 검사한다 ─────────────────────────
// (PM이 core·main을 맞추기 전에도 UI 계약을 못 박는다). v0.19 HUD·카드·상자·결과 데이터는 설계 §4~§7의 계약 모양으로 가짜를 만든다.
const EXP_PROFILE_JS = `
  const base = loadProfile({ getItem: () => null });
  const make = (history, extra = {}) => ({ ...base, runs: 3, tutorialDone: true, met: { bori: true }, history, ...extra });
  window.makeProfile = make;
  const it = (id, level, extra = {}) => {
    const def = ITEM_BY_ID[id];
    return { id, name: def.name, icon: def.icon, level, max: def.max, line: level > 0 ? itemLine(def, level, 'pio') : null, next: level < def.max ? itemLine(def, level + 1, 'pio') : null, evolved: false, evoReady: false, evoGear: EVOLUTION_BY_WEAPON[id] ? EVOLUTION_BY_WEAPON[id].gear : undefined, ...extra };
  };
  window.it = it;
  // 피오 가방: 빛탄 3(진화 준비: 부싯돌 있음) · 반딧불 2 · 회전 등불 0 · 별똥 1 / 부싯돌 1 · 가벼운 신 2 / 등대 포 1 / 꼬리 등불 1
  window.fakeItems = (late = false) => ({
    weapons: late ? [it('split', 3, { evolved: true }), it('firefly', 3, { evoReady: true }), it('orbit', 1), it('meteor', 2)] : [it('split', 3, { evoReady: true }), it('firefly', 2), it('orbit', 0), it('meteor', 1)],
    gear: late ? [it('flint', 2), it('bottle', 1), it('boots', 2), it('bell', 1)] : [it('flint', 1), it('boots', 2)],
    lighthouse: [it('cannon', 1)],
    caravan: [it('tailLantern', 1)],
    gifts: late ? [{ id: 'gold:cannon', name: '쌍둥이 포', icon: 'gold-cannon', from: 'dodam', line: '등대 포 두 문' }] : [],
  });
  window.snap = (extra = {}) => ({
    phase: 'playing', t: 95, hearts: 4, maxHearts: 5, line: 3, lineN: 3, lineMax: 12, goldN: 8, level: 6, levelProgress: 0.4, nightProgress: 0.4,
    bossHp: null, hint: null, hintSpeaker: null, firstNight: false, event: null, crossings: null, following: 0, bossType: null,
    night: { id: 'orchard', name: '불씨 과수원' }, character: 'pio', rerolls: 2,
    beacon: { hp: 24, maxHp: 30, low: false, gnawers: 0 }, items: window.fakeItems(), wave: null, midboss: null, elites: [],
    byCause: { shot: 120, firefly: 60, meteor: 20, burst: 40 },
    ...extra,
  });
`;

// 게임 없이 UI만 올린 페이지. window.calls에 핸들러 호출이 쌓인다.
async function openHarness(options = {}) {
  const env = await launch(options);
  const { page } = env;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no"><link rel="stylesheet" href="/src/style.css"></head>
    <body><main id="app" class="app"></main><script type="module">
      import { createUI } from '/src/ui/ui.js';
      import { loadProfile } from '/src/save.js';
      import { ITEM_BY_ID, itemLine, EVOLUTION_BY_WEAPON } from '/src/core/items.js';
      ${EXP_PROFILE_JS}
      window.calls = [];
      window.cues = [];
      window.answers = {};
      window.ui = createUI(document.getElementById('app'), {
        onStart: (...args) => window.calls.push(['start', ...args]),
        onAnswer: (...args) => window.calls.push(['answer', ...args]),
        onQuit: () => window.calls.push(['quit']),
        onPause: () => window.calls.push(['pause']),
        onCard: id => window.calls.push(['card', id]),
        reroll: () => window.calls.push(['reroll']),
        claimChest: () => window.calls.push(['claim']),
        onStartGift: (...args) => window.calls.push(['gift', ...args]),
        playCue: cue => window.cues.push(cue),
        onToggle: (...args) => window.calls.push(['toggle', ...args]),
        getLog: () => '{"harness":true}',
        onResume() {}, onRestart() {},
      });
      window.harnessReady = true;
    </script></body></html>`;
  await page.route(`${env.url}harness.html`, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: html }));
  await page.goto(`${env.url}harness.html`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.harnessReady);
  return env;
}

const expHistory = (...ids) => ids.map(id => ({ at: 1, result: 'dawn', time: 180, banked: 3, night: 'orchard', experiment: id }));
const showHarnessTitle = (page, history, extra = {}) => page.evaluate(({ h, e }) => window.ui.showTitle(window.makeProfile(h, e)), { h: history, e: extra });
const calls = page => page.evaluate(() => window.calls);
const clearCalls = page => page.evaluate(() => { window.calls.length = 0; });
const EXP_SIZES = [[360, 640], [411, 829]];

// v0.19 시작 화면: 캐릭터 세 칸이 출발의 중심. 320~430 폭에서 칸·출발 단추·스테이지 줄·도감 줄이 겹치지 않고 화면 안에 든다.
for (const [width, height] of [[320, 568], [360, 640], [412, 915], [430, 932]]) {
  test(`${width}×${height} 하네스 시작 화면(v0.19): 캐릭터 세 칸 → 고른 캐릭터의 출발 단추, 2탄 준비 중, 도감 줄, 44px 이상, 겹침·가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      await showHarnessTitle(page, expHistory(null, 'weaver'), { characters: { pio: { runs: 4, clears: 2, fastestDawn: 291, bestLevel: 13 }, daol: { runs: 1, clears: 0, fastestDawn: null, bestLevel: 8 }, dodam: { runs: 0, clears: 0, fastestDawn: null, bestLevel: 0 } } });
      assert.deepEqual(await page.$$eval('#char-tiles .char-tile', list => list.map(tile => tile.id)), ['char-pio', 'char-daol', 'char-dodam']);
      const text = sel => page.textContent(sel).then(t => t.replace(/\s+/g, ' ').trim());
      assert.match(await text('#char-pio'), /^피오 ?탄막 ?새벽 2번 ?최고 4:51$/, '피오 칸: 이름·방식·기록');
      assert.match(await text('#char-daol'), /^다올 ?장판 ?1판 ?최고 레벨 8$/);
      assert.match(await text('#char-dodam'), /^도담 ?설치 ?아직 안 함$/, '안 해 본 캐릭터는 "아직 안 함"');
      assert.equal(await page.getAttribute('#char-daol', 'aria-pressed'), 'true', '마지막에 한 캐릭터(다올)가 골라져 있다');
      assert.match(await text('#start-btn'), /^다올로 출동$/);
      assert.deepEqual(await page.$eval('#start-btn', b => [b.dataset.night, b.dataset.path, b.dataset.experiment || null, b.dataset.intro || null]), ['orchard', 'title', 'weaver', null]);
      assert.match(await text('#char-desc'), /^다올 ?빛실로 휘감아 태우는 아이$/);
      assert.match(await text('#char-title'), /^캐릭터 ?오늘은 누가 나갈까\?$/);
      assert.ok(await visible(page, '#char-info'), '캐릭터 정보(i)');
      // 2탄(v0.20): 1탄 새벽 전에는 누를 수 없는 칸, 열리는 조건을 적는다
      assert.equal(await page.$eval('#stage-ferry', el => el.tagName), 'SPAN');
      assert.equal(await page.getAttribute('#stage-ferry', 'aria-label'), '2탄 안개 나루, 잠김. 1탄에서 새벽을 맞으면 열려');
      assert.equal(await page.getAttribute('#stage-orchard', 'aria-pressed'), 'true', '1탄이 골라져 있다');
      assert.equal(await page.locator('.deep-pill, #gift-row').count(), 0, '깊은 밤·시작 선물은 아직 없다');
      assert.match(await text('#codex-btn'), /도감.*진화 ?0\/12.*몬스터 ?0\/11.*아이템 ?0\/28/);
      assert.equal(await page.locator('#lab, #night-tile, #night-locked, #title-codex, .face-card, .records').count(), 0, '옛 밤 카드·도감 띠·기록 줄 없음(기록은 도감 안)');
      const list = await rects(page, ['#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#char-info', '#stage-row', '#codex-btn', '#achv-btn']);
      // 스테이지 줄은 누르는 곳이 아니다(알림판): 터치 크기 검사에서 뺀다
      for (const r of list.filter(item => item.sel !== '#stage-row')) assert.ok(!r.missing && r.h >= 44 && r.w >= 44, `${r.sel} 터치 크기 ${JSON.stringify(r)}`);
      assertLayout(list, width, height, `${width}×${height} 시작 화면`);
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      const [pio, , , start, , stage, codexRow, achv] = list;
      assert.ok(pio.bottom <= start.y && start.bottom <= stage.y && stage.bottom <= codexRow.y, '칸 → 출발 → 스테이지 → 도감 순서');
      assert.ok(Math.abs(achv.y - codexRow.y) <= 1 && achv.x >= codexRow.right, '도전 과제 단추는 도감 줄 오른쪽');
      // 첫 실행은 그대로: 출동 단추 하나(피오의 튜토리얼 밤), 캐릭터 고르기 없음
      await page.evaluate(() => { const p = window.makeProfile([]); p.runs = 0; p.tutorialDone = false; window.ui.showTitle(p); });
      assert.equal(await page.locator('#char-pick').count(), 0);
      assert.equal((await page.textContent('#start-btn')).trim(), '출동');
      assert.deepEqual(await page.$eval('#start-btn', b => [b.dataset.night, b.dataset.path, b.dataset.experiment || null]), ['orchard', 'title', null]);
      assert.deepEqual(await overflowX(page), [], '첫 실행 가로 넘침');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('하네스 시작 화면: 칸을 누르면 고르기만 하고, 출발 단추가 그 캐릭터로 onStart(orchard, title, 실험). 처음 하는 다올·도담은 설명 카드부터, "?"는 설명만', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory());
    assert.equal(await page.getAttribute('#char-pio', 'aria-pressed'), 'true', '기록이 없으면 피오');
    assert.equal(await page.locator('#char-info').count(), 1, '피오도 정보 보기(i)');
    // 도담 칸: 누르면 고르기만(출발하지 않는다)
    await page.click('#char-dodam');
    assert.deepEqual(await calls(page), []);
    assert.equal(await page.getAttribute('#char-dodam', 'aria-pressed'), 'true');
    assert.equal(await page.getAttribute('#char-pio', 'aria-pressed'), 'false');
    assert.match(await page.textContent('#start-btn'), /도담으로 출동/);
    assert.equal(await page.getAttribute('#start-btn', 'data-intro'), '1', '처음 하는 도담');
    // 처음이면 출발 → 설명 카드 → "시작"(두 번 눌러도 한 번)
    await page.click('#start-btn');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), 'builder');
    assert.deepEqual(await calls(page), [], '설명 카드가 떠 있는 동안은 출발 전');
    assert.equal((await page.textContent('#exp-intro-title')).trim(), '도담');
    assert.match(await page.textContent('#exp-intro-line'), /멈춰 서면 그 자리에 포탑을 뚝딱/);
    assert.equal((await page.textContent('#exp-intro-rule')).replace(/\s+/g, ' ').trim(), '뚝딱. 됐다. · 멈추면 포탑, 걸으면 지뢰');
    assert.equal((await page.textContent('#exp-intro-start')).trim(), '출동');
    assert.doesNotMatch(await page.textContent('#exp-intro'), /쏘지 않|사격 없음|탄막 대신/, '못 하는 것 대신 하는 것을 말한다');
    await page.evaluate(() => { const b = document.querySelector('#exp-intro-start'); b.click(); b.click(); });
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', 'builder']]);
    assert.equal(await page.evaluate(() => window.ui.introOpen()), null);
    // 한 번 해 본 뒤에는 설명 없이 바로. 고른 캐릭터는 마을을 오가도 그대로다
    await clearCalls(page);
    await showHarnessTitle(page, expHistory('builder'));
    assert.equal(await page.getAttribute('#char-dodam', 'aria-pressed'), 'true');
    await page.click('#start-btn');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), null);
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', 'builder']]);
    // 피오: 실험 없이 1탄
    await clearCalls(page);
    await showHarnessTitle(page, expHistory('builder'));
    await page.click('#char-pio');
    await page.click('#start-btn');
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', undefined]]);
    // 다올 정보(i) → 시트의 "움직이는 설명 보기" → 설명 카드. 뒤로·Esc는 닫기만(누른 단추로 포커스가 돌아간다). 설명 카드의 "시작"은 다올로 출발
    await clearCalls(page);
    await showHarnessTitle(page, expHistory('weaver'));
    await page.click('#char-daol');
    const openDaolIntro = async () => { await page.click('#char-info'); await page.click('#info-intro'); };
    await openDaolIntro();
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), null, '설명 카드로 넘어가면 시트는 닫힌다');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), 'weaver');
    assert.match(await page.textContent('#exp-intro-line'), /^지나간 자리에 빛실이 남아\./);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'char-info');
    await openDaolIntro();
    await page.click('#exp-intro-back');
    assert.deepEqual(await calls(page), [], '닫기만 하면 출발하지 않는다');
    await openDaolIntro();
    await page.click('#exp-intro-start');
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', 'weaver']]);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('하네스 도감: 도감 줄 → 기록 · 진화 12(못 본 것은 ???, 만드는 법 귀띔) · 몬스터 11 · 아이템 28, 닫기·Esc', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory(null), {
      records: { fastestDawn: 291, maxLine: 12, maxBurstKills: 40, goldReturns: 3, maxK: 20 },
      found: { evolutions: { split: true }, monsters: { moth: true, gnawer: true }, items: { split: true, flint: true } },
    });
    assert.match((await page.textContent('#codex-btn')).replace(/\s+/g, ''), /진화1\/12몬스터2\/11아이템2\/28/);
    await page.click('#codex-btn');
    assert.equal(await page.evaluate(() => window.ui.codexOpen()), true);
    const info = await page.evaluate(() => {
      const block = key => document.querySelector(`#codex [data-codex="${key}"]`);
      const items = key => [...block(key).querySelectorAll('.cx-item')];
      return {
        evo: items('evolutions').length, evoLit: items('evolutions').filter(el => el.classList.contains('lit')).length,
        evoText: block('evolutions').textContent, mon: items('monsters').length, monLit: items('monsters').filter(el => el.classList.contains('lit')).map(el => el.textContent.trim()),
        item: items('items').length, itemLit: items('items').filter(el => el.classList.contains('lit')).length,
        records: document.querySelector('#codex .records')?.textContent.replace(/\s+/g, ' ') || '',
        scroll: (() => { const b = document.querySelector('#codex-body'); return b.scrollHeight > b.clientHeight; })(),
      };
    });
    assert.deepEqual([info.evo, info.evoLit, info.mon, info.item, info.itemLit], [12, 1, 11, 28, 2]);
    assert.match(info.evoText, /별가루 부채/);
    assert.match(info.evoText, /\?\?\?/);
    assert.match(info.evoText, /반딧불 \+ 긴 심지/, '아직 못 본 진화도 만드는 법은 보인다');
    assert.deepEqual(info.monLit, ['나방', '빛갉이']);
    assert.match(info.records, /4:51 ?가장 빠른 새벽/);
    assert.match(info.records, /3번 ?가장 많은 금빛/);
    assert.ok(info.scroll, '긴 목록은 도감 안에서 스크롤된다');
    const [card] = await rects(page, ['.codex-card']);
    assert.ok(card.y >= 0 && card.bottom <= 640.5 && card.x >= 0 && card.right <= 360.5, `도감 카드가 화면 안 ${JSON.stringify(card)}`);
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    await page.click('#codex-close');
    assert.equal(await page.evaluate(() => window.ui.codexOpen()), false);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'codex-btn');
    await page.click('#codex-btn');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.ui.codexOpen()), false);
    assert.deepEqual(await calls(page), [], '도감은 출발하지 않는다');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// v0.19 HUD: 등대 불빛(위험이면 빨갛게, 빛갉이 수) · 가방 줄(무기 4 · 장비 4, 진화 준비·진화함) · 우두머리 · 중간 보스 · 물결 띠.
// "사격 없음"·실험 칩은 없다(캐릭터 설명이 대신한다).
for (const [width, height] of [[320, 568], [360, 640], [412, 915]]) {
  test(`${width}×${height} 하네스 HUD(v0.19): 등대 불빛·가방 줄·우두머리·중간 보스·물결 띠가 겹치지 않고, "사격 없음"·실험 칩은 없다`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const update = extra => page.evaluate(e => window.ui.updateHud(window.snap(e)), extra);
    try {
      await page.evaluate(() => window.ui.showHud(true));
      await update({ experiment: 'builder', autoFire: false });
      assert.equal(await page.locator('#exp-chip, #nofire-chip, #exp-tags').count(), 0, '실험 칩·사격 없음 칩이 없다');
      assert.doesNotMatch(await page.textContent('#hud'), /사격 없음/);
      // 등대 불빛
      assert.ok(await visible(page, '#beacon'), '등대 불빛 게이지');
      assert.match(await page.getAttribute('#beacon', 'aria-label'), /^등대 불빛 24\/30$/);
      assert.equal(await page.evaluate(() => document.querySelector('#beacon-fill').style.width), '80%');
      assert.ok(!(await visible(page, '#beacon-gnaw')), '빛갉이가 없으면 딱지 없음');
      // 가방 줄: 무기 4칸(없는 회전 등불은 흐림, 빛탄은 진화 준비 맥박) + 장비 2칸 + 빈 칸 2
      assert.ok(await visible(page, '#bag-strip'));
      const strip = await page.evaluate(() => ({
        w: [...document.querySelectorAll('#bag-strip .bs-slot.w')].map(el => [el.dataset.item, el.classList.contains('none'), el.classList.contains('ready'), el.querySelectorAll('.bs-pips i.on').length]),
        g: [...document.querySelectorAll('#bag-strip .bs-slot.g')].map(el => el.dataset.item || 'empty'),
        label: document.querySelector('#bag-strip').getAttribute('aria-label'),
      }));
      assert.deepEqual(strip.w, [['split', false, true, 3], ['firefly', false, false, 2], ['orbit', true, false, 0], ['meteor', false, false, 1]]);
      assert.deepEqual(strip.g, ['flint', 'boots', 'empty', 'empty']);
      assert.match(strip.label, /^가방 열기\. 빛탄 3단계, 반딧불 2단계, 별똥별 1단계, 부싯돌 1단계, 날쌘 짚신 2단계\. 진화 준비: 빛탄$/);
      assert.match(await page.getAttribute('#pause-btn', 'aria-label'), /^잠깐 멈춤$/);
      const [bag] = await rects(page, ['#bag-strip']);
      assert.ok(bag.h >= 30, `가방 줄 높이 ${bag.h}`);
      assertLayout(await rects(page, HUD_PARTS), width, height, '가방 줄');
      // 가방 줄을 누르면 멈춤(가방 화면은 멈춤 화면이 연다)
      await page.click('#bag-strip');
      assert.deepEqual(await calls(page), [['pause']]);
      // 위험: 빨갛게 깜빡 + 빛갉이 3 딱지, 중간 보스 막대 + 우두머리 + 물결 예고(힌트는 물결이 뜬 동안 숨는다)
      await update({ t: 172, beacon: { hp: 9, maxHp: 30, low: true, gnawers: 3 }, items: await page.evaluate(() => window.fakeItems(true)), midboss: { name: '왕밤송이', hp: 0.6, phase2: false }, elites: [{ kind: 'moth', hp: 0.5 }], wave: { index: 3, kind: 'stream', warning: true, active: false }, hint: '등대를 지켜!' });
      assert.ok(await page.evaluate(() => document.querySelector('#beacon').classList.contains('low')), '위험 표시');
      assert.equal((await page.textContent('#beacon-gnaw')).trim(), '3');
      assert.match(await page.getAttribute('#beacon', 'aria-label'), /^등대 불빛 9\/30, 빛갉이 3마리가 갉는 중, 꺼질 것 같아$/);
      assert.ok(await visible(page, '#midboss-row'), '중간 보스 막대');
      assert.equal((await page.textContent('#midboss-name')).trim(), '왕밤송이');
      assert.equal(await page.evaluate(() => document.querySelector('#midboss-fill').style.width), '60%');
      assert.ok(await visible(page, '#elites .elite-chip'), '우두머리 체력');
      assert.ok(await visible(page, '#wave-banner'), '물결 띠');
      assert.equal((await page.textContent('#wave-banner')).trim(), '나방 떼가 돌진한다!');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-danger')));
      assert.ok(!(await visible(page, '#hint')), '물결 띠가 뜬 동안 힌트는 숨는다');
      assert.equal(await page.locator('#bag-strip .bs-slot.evolved').count(), 1, '진화한 빛탄은 별 테');
      assert.equal(await page.locator('#bag-strip .bs-slot.ready').count(), 1, '반딧불 진화 준비');
      assertLayout(await rects(page, HUD_PARTS), width, height, '위험·중간 보스·물결');
      assert.deepEqual(await overflowX(page), [], 'HUD 가로 넘침');
      // 다른 물결 예고는 다른 말, "몰려온다"(surge)는 청록 안내색. 물결이 시작되면 띠는 물러나고 힌트(시작 안내)가 돌아온다
      await update({ wave: { index: 1, kind: 'ring', warning: true, active: false }, hint: '틈으로 빠져나가!' });
      assert.equal((await page.textContent('#wave-banner')).trim(), '나방이 에워싼다!');
      await update({ wave: { index: 2, kind: 'surge', warning: true, active: false }, hint: '틈으로 빠져나가!' });
      assert.equal((await page.textContent('#wave-banner')).trim(), '나방이 몰려온다!');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-info')));
      await update({ wave: { index: 2, kind: 'surge', warning: false, active: true }, hint: '등대로 끌고 가!', hintTone: 'info' });
      assert.ok(!(await visible(page, '#wave-banner')), '물결이 시작되면 띠 없음');
      assert.ok(await visible(page, '#hint'), '힌트가 돌아온다');
      assert.ok(await page.evaluate(() => document.querySelector('#hint').classList.contains('guide')), 'hud.hintTone info → 청록 안내');
      await update({ hint: '상자가 떨어졌어!', hintTone: 'gold' });
      assert.ok(await page.evaluate(() => document.querySelector('#hint').classList.contains('golden')), 'hud.hintTone gold → 금빛');
      // 사건 → 경고 띠(main.js가 ui.handleEvent로 넘긴다): 대장 등장 · 중간 보스 쓰러짐 · 등대 위험
      await page.evaluate(() => window.ui.handleEvent({ type: 'eliteSpawn', kind: 'burr', x: 10, y: 10 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '밤송이 대장이 나타났다!');
      await page.evaluate(() => window.ui.handleEvent({ type: 'midbossKilled', x: 1, y: 1 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '왕밤송이를 쓰러뜨렸다!');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-plain')));
      await page.evaluate(() => window.ui.handleEvent({ type: 'lighthouseLow' }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '등대가 꺼져 간다!');
      await page.evaluate(() => window.ui.handleEvent({ type: 'bankResult', count: 3 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '등대가 꺼져 간다!', '모르는 사건은 띠를 바꾸지 않는다');
      assertLayout(await rects(page, HUD_PARTS), width, height, '경고 띠');
      // 보스가 오면 보스 막대도 겹치지 않는다(중간 보스는 사라짐)
      await update({ bossHp: 0.8, bossType: 'beetle', midboss: null, elites: [], hint: '돌등에 뿔을 박게 해!' });
      assert.ok(await visible(page, '#boss-row'));
      assert.ok(!(await visible(page, '#midboss-row')));
      assertLayout(await rects(page, HUD_PARTS), width, height, '보스');
      // 등대 불빛·가방이 없는 판(옛 코어)이면 둘 다 숨고 셋째 줄도 자리를 비운다
      await update({ beacon: null, items: null, elites: [], bossHp: null });
      assert.ok(!(await visible(page, '#beacon')) && !(await visible(page, '#bag-strip')));
      assert.equal(await page.evaluate(() => document.querySelector('#hud').classList.contains('row3-on')), false);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('하네스 멈춤: 가방 탭(종류별 묶음 · 지금/다음 · 진화 짝 ✓)이 먼저, 설정 탭, 계속하기·처음부터·마을로는 늘 보인다', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap()); window.ui.showPause({ music: true, sfx: false, shake: true }); });
    assert.equal((await page.textContent('#pause-title')).trim(), '잠깐 멈춤');
    assert.equal(await page.getAttribute('#tab-bag', 'aria-selected'), 'true');
    assert.ok(await visible(page, '#pane-bag'));
    assert.ok(!(await visible(page, '#pane-set')));
    const bag = await page.evaluate(() => {
      const row = id => document.querySelector(`#pane-bag .bg-item[data-item="${id}"]`);
      const t = el => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
      return {
        groups: [...document.querySelectorAll('#pane-bag .bag-group')].map(g => g.dataset.group),
        split: t(row('split')), firefly: t(row('firefly')), orbit: t(row('orbit')), meteor: t(row('meteor')), flint: t(row('flint')),
        orbitNone: row('orbit').classList.contains('none'), splitReady: row('split').classList.contains('ready'),
        gearCount: t(document.querySelector('[data-group="gear"] .bag-count')),
        share: [...document.querySelectorAll('#bag-share .ks-row')].map(r => t(r.querySelector('.ks-name'))),
      };
    });
    assert.deepEqual(bag.groups, ['weapon', 'gear', 'lighthouse', 'caravan']);
    assert.match(bag.split, /빛탄.*진화 준비!.*지금 ?빛탄 5갈래.*다음 ?최대.*진화 짝 ?부싯돌 ?별가루 부채.*상자나 금빛 귀환에서 진화/);
    assert.ok(bag.splitReady);
    assert.match(bag.firefly, /지금 ?반딧불 3마리, 더 자주.*다음 ?꿰뚫는 반딧불 4마리.*진화 짝 ?긴 심지 ?아직 ?도깨비 반딧불/);
    assert.ok(bag.orbitNone);
    assert.match(bag.orbit, /회전 등불.*아직 없음.*얻으면 ?둘레를 도는 등불 2개/);
    assert.match(bag.flint, /부싯돌.*빛탄 진화 짝.*지금 ?공격력 \+10%.*다음 ?공격력 \+20%/);
    // 갖춤·화살표는 아이콘(글꼴에 ✓·→가 없다), 읽기 도우미에는 "갖춤 / 아직"
    const pairs = await page.evaluate(() => ['split', 'firefly'].map(id => { const p = document.querySelector(`#pane-bag .bg-item[data-item="${id}"] .bg-evo`); return [Boolean(p.querySelector('.ic-check svg')), Boolean(p.querySelector('.ic-arrow svg')), p.getAttribute('aria-label')]; }));
    assert.deepEqual(pairs, [[true, true, '진화 짝 부싯돌, 갖춤. 진화하면 별가루 부채'], [false, true, '진화 짝 긴 심지, 아직. 진화하면 도깨비 반딧불']]);
    assert.doesNotMatch(await page.textContent('#pane-bag'), /[→✓★●○♥✕]/, '글꼴에 없는 글자를 쓰지 않는다');
    assert.equal(bag.gearCount, '2/4');
    assert.deepEqual(bag.share, ['빛탄', '반딧불', '등대 폭발', '별똥별']);
    for (const sel of ['#resume-btn', '#restart-btn', '#quit-btn']) assert.ok(await visible(page, sel), `${sel} 가방 탭에서도 보인다`);
    const list = await rects(page, ['.pause-sheet', '#resume-btn', '#restart-btn', '#quit-btn']);
    for (const r of list) assert.ok(r.y >= 0 && r.bottom <= 640.5, `${r.sel} 화면 안 ${JSON.stringify(r)}`);
    assert.ok(await page.evaluate(() => { const p = document.querySelector('#pane-bag'); return getComputedStyle(p).overflowY === 'auto'; }), '가방은 안에서 스크롤');
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    // 설정 탭
    await page.click('#tab-set');
    assert.ok(await visible(page, '#pane-set'));
    assert.ok(!(await visible(page, '#pane-bag')));
    assert.deepEqual(await page.$$eval('#pane-set [data-toggle]', l => l.map(b => b.dataset.toggle)), ['music', 'sfx', 'shake', 'vibrate'], '진동 스위치(v0.20)');
    assert.equal(await page.getAttribute('[data-toggle="sfx"]', 'aria-checked'), 'false');
    for (const sel of ['#resume-btn', '#restart-btn', '#quit-btn']) assert.ok(await visible(page, sel));
    // 진화하고 선물을 받은 뒤: "진화와 선물" 묶음
    await page.evaluate(() => { window.ui.updateHud(window.snap({ items: window.fakeItems(true) })); window.ui.showPause({ music: true, sfx: true, shake: true }); });
    const late = await page.evaluate(() => ({
      groups: [...document.querySelectorAll('#pane-bag .bag-group')].map(g => g.dataset.group),
      special: document.querySelector('[data-group="evolution"]').textContent.replace(/\s+/g, ' '),
      split: document.querySelector('#pane-bag .bg-item[data-item="split"]').textContent.replace(/\s+/g, ' '),
    }));
    assert.deepEqual(late.groups, ['weapon', 'gear', 'lighthouse', 'caravan', 'evolution']);
    assert.match(late.special, /받은 것.*별가루 부채.*빛탄에서 진화.*쌍둥이 포.*도담의 선물/);
    assert.match(late.split, /별가루 부채.*진화 완료.*지금 ?꿰뚫고 별가루를 흩뿌리는 빛탄/);
    // v0.20 설명·수치: 무엇을 하는지(desc), 지금·다음 단계 수치(detail · nextDetail), 진화하면(evoDesc). 빈칸은 숨긴다
    await page.evaluate(() => {
      const items = window.fakeItems(true);
      items.weapons[0] = { ...items.weapons[0], evoDesc: '빛탄이 적을 꿰뚫고, 다섯 번 맞힐 때마다 별가루가 흩어져.' };
      items.weapons[2] = { ...items.weapons[2], desc: '둘레를 도는 등불이 닿는 적을 때려.', detail: '2개 · 반경 60 · 피해 16', nextDetail: '3개 · 반경 66 · 피해 16', evoDesc: '등불이 여섯 개로 늘어 숨 쉬듯 커졌다 작아져.' };
      items.gear[0] = { ...items.gear[0], desc: '주는 피해가 세져.', detail: '주는 피해 ×1.2', nextDetail: '주는 피해 ×1.3' };
      window.ui.updateHud(window.snap({ items }));
      window.ui.showPause({ music: true, sfx: true, shake: true });
    });
    const described = await page.evaluate(() => {
      const row = id => document.querySelector(`#pane-bag .bg-item[data-item="${id}"]`);
      const all = (el, sel) => [...el.querySelectorAll(sel)].map(n => n.textContent.replace(/\s+/g, ' ').trim());
      return Object.fromEntries(['split', 'orbit', 'flint', 'meteor'].map(id => [id, { desc: all(row(id), '.bg-desc'), nums: all(row(id), '.bg-num') }]));
    });
    assert.deepEqual(described.split, { desc: ['빛탄이 적을 꿰뚫고, 다섯 번 맞힐 때마다 별가루가 흩어져.'], nums: [] }, '진화한 무기는 진화 설명');
    assert.deepEqual(described.orbit, { desc: ['둘레를 도는 등불이 닿는 적을 때려.', '햇무리: 등불이 여섯 개로 늘어 숨 쉬듯 커졌다 작아져.'], nums: ['2개 · 반경 60 · 피해 16', '3개 · 반경 66 · 피해 16'] });
    assert.deepEqual(described.flint, { desc: ['주는 피해가 세져.'], nums: ['주는 피해 ×1.2', '주는 피해 ×1.3'] });
    assert.deepEqual(described.meteor, { desc: [], nums: [] }, '설명이 없으면 줄을 숨긴다');
    assert.doesNotMatch(await page.textContent('#pane-bag'), /[→✓★●○♥✕]/);
    assert.deepEqual(await overflowX(page), [], '설명 든 가방 가로 넘침');
    // 가방 자료가 없는 판이면 설정 탭이 먼저
    await page.evaluate(() => { window.ui.showHud(true); window.ui.showPause({ music: true, sfx: true, shake: true }); });
    assert.equal(await page.getAttribute('#tab-set', 'aria-selected'), 'true');
    assert.ok(await visible(page, '#pane-set'));
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// 설명 카드: 320~411 폭에서 카드·그림·버튼이 화면 안에 들고(스크롤 없이), 버튼은 크고, 가로로 넘치지 않는다.
// 그림은 움직이고(애니메이션), 동작 줄이기 설정이면 멈춘 한 장(방향 표시 포함)이 된다. 시작 화면의 "?"로 연다.
// 그림마다 꼭 있어야 하는 부품: 다올(빛실 그림) = 등불·나방·실, 도담 = 도담·나방·포탑 머리·지뢰·탄
const INTRO_PARTS = { weaver: ['.xi-pio', '.xi-moth', '.xi-thread'], builder: ['.xd-dodam', '.xd-moth', '.xd-t-head', '.xd-m-dome', '.xd-shot'] };
const INTRO_CHAR = { weaver: 'daol', builder: 'dodam' };
const openIntroFor = async (page, id) => {
  await page.click(`#char-${INTRO_CHAR[id]}`);
  await page.click('#char-info');
  await page.click('#info-intro');
};
for (const [width, height] of [[320, 568], [360, 640], [411, 829]]) {
  test(`${width}×${height} 하네스 설명 카드(다올·도담): 화면 안 배치, 큰 버튼, 움직이는 그림 / 동작 줄이기면 정지 그림`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      await showHarnessTitle(page, expHistory('weaver', 'builder'));
      for (const id of ['weaver', 'builder']) {
        await openIntroFor(page, id);
        await page.waitForTimeout(400);
        const info = await page.evaluate(parts => {
          const card = document.querySelector('.xi-card');
          const stage = document.querySelector('.xi-stage').getBoundingClientRect();
          return {
            scroll: card.scrollHeight - card.clientHeight,
            stage: { w: stage.width, h: stage.height },
            anims: document.getAnimations().filter(a => a.effect?.target?.closest?.('#exp-intro svg') && a.playState === 'running').length,
            parts: parts.map(sel => document.querySelectorAll(`#exp-intro ${sel}`).length),
          };
        }, INTRO_PARTS[id]);
        assert.ok(info.scroll <= 1, `${id}: 카드가 스크롤 없이 들어온다(${info.scroll}px)`);
        assert.ok(info.stage.w >= 200 && info.stage.h >= 120, `${id}: 그림 크기 ${JSON.stringify(info.stage)}`);
        assert.ok(info.anims >= 8, `${id}: 그림이 움직인다(애니메이션 ${info.anims}개)`);
        assert.ok(info.parts.every(n => n >= 1), `${id}: 그림 부품 ${INTRO_PARTS[id].join(' ')} ${JSON.stringify(info.parts)}`);
        const list = await rects(page, ['.xi-title', '.xi-stage', '#exp-intro-line', '#exp-intro-rule', '#exp-intro-back', '#exp-intro-start']);
        assertLayout(list, width, height, `${width}×${height} 설명 카드 ${id}`);
        const [back, go] = list.slice(-2);
        assert.ok(go.h >= 56 && go.w >= 150 && back.h >= 56 && back.w >= 80, `${id}: 버튼 크기 ${JSON.stringify([back, go])}`);
        assert.ok(go.bottom >= height * 0.75, `${id}: 출동 단추는 엄지가 닿는 아래쪽 ${go.bottom}`);
        assert.deepEqual(await overflowX(page), [], `${id}: 가로 넘침`);
        await page.click('#exp-intro-back');
      }
      // 동작 줄이기: 그림 애니메이션 없음, 다올(빛실 그림)은 다 그린 고리 + 방향 표시
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openIntroFor(page, 'weaver');
      const still = await page.evaluate(() => ({
        anims: document.getAnimations().filter(a => a.effect?.target?.closest?.('#exp-intro svg')).length,
        chev: getComputedStyle(document.querySelector('.xi-chev')).display,
        dash: getComputedStyle(document.querySelector('.xi-thread')).strokeDashoffset,
        moth: getComputedStyle(document.querySelector('.xi-moth')).opacity,
      }));
      assert.equal(still.anims, 0, `다올 정지 그림 ${JSON.stringify(still)}`);
      assert.notEqual(still.chev, 'none', '다올 방향 표시');
      assert.match(still.dash, /^0(px)?$/, `고리를 다 그린 채 ${still.dash}`);
      assert.equal(still.moth, '1');
      await page.click('#exp-intro-back');
      // 도담 정지 그림: 다 걸은 도담 + 발자취 + 설치물 셋(크기 그대로) + 날아가는 탄 + 방향 표시, 펑은 숨김
      await openIntroFor(page, 'builder');
      const stillD = await page.evaluate(() => {
        const css = sel => getComputedStyle(document.querySelector(`#exp-intro ${sel}`));
        const box = sel => { const r = document.querySelector(`#exp-intro ${sel}`).getBoundingClientRect(); return { w: r.width, h: r.height }; };
        return {
          anims: document.getAnimations().filter(a => a.effect?.target?.closest?.('#exp-intro svg')).length,
          chev: css('.xd-chev').display,
          dash: css('.xd-trail').strokeDashoffset,
          moths: [...document.querySelectorAll('#exp-intro .xd-moth')].map(m => getComputedStyle(m).opacity),
          builds: [...document.querySelectorAll('#exp-intro .xd-pop')].map(el => el.getBoundingClientRect().height),
          shot: css('.xd-shot').opacity,
          boom: css('.xd-boom').opacity,
          dodam: box('.xd-dodam'),
        };
      });
      assert.equal(stillD.anims, 0, `도담 정지 그림 ${JSON.stringify(stillD)}`);
      assert.notEqual(stillD.chev, 'none', '도담 방향 표시');
      assert.match(stillD.dash, /^0(px)?$/, `발자취를 다 그린 채 ${stillD.dash}`);
      assert.deepEqual(stillD.moths, ['1', '1', '1'], '나방 셋');
      assert.ok(stillD.builds.length === 3 && stillD.builds.every(h => h >= 6), `설치물 셋이 보인다 ${JSON.stringify(stillD.builds)}`);
      assert.equal(stillD.shot, '1', '탄이 보인다');
      assert.equal(stillD.boom, '0', '정지 그림에는 펑 없음');
      assert.ok(stillD.dodam.w >= 20 && stillD.dodam.h >= 30, `도담 크기 ${JSON.stringify(stillD.dodam)}`);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of EXP_SIZES) {
  // v0.15 B "손을 떼면 펑!": heat.hint 또는 연습(B) 준비에서만, 판이 진행 중일 때만 보인다. 아래쪽 1/3, 28px 이상,
  // 다른 HUD와 겹치지 않고, 켜고 꺼도 다른 HUD 자리가 그대로다(배치 밀림 없음).
  test(`${width}×${height} 하네스 HUD: "손을 떼면 펑!"은 hud.heat.hint·연습 준비를 따라 아래쪽 1/3에 크게 뜨고, 다른 HUD를 밀지 않는다`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      const snapshot = extra => ({
        phase: 'playing', t: 12, hearts: 5, maxHearts: 5, line: 2, lineMax: 6, level: 1, levelProgress: 0.3, nightProgress: 0.1,
        bossHp: null, hint: null, hintSpeaker: null, firstNight: false, event: null, crossings: null, following: 0,
        night: { id: 'orchard', name: '불씨 과수원' }, bossType: null, experiment: 'graze', autoFire: false,
        heat: { value: 10, ready: false, hint: false }, practice: null, ...extra,
      });
      const on = () => page.evaluate(() => document.querySelector('#lift-cue').classList.contains('on'));
      await page.evaluate(() => window.ui.showHud(true));
      await page.evaluate(s => window.ui.updateHud(s), snapshot({}));
      assert.equal(await on(), false);
      assert.ok(!(await visible(page, '#lift-cue')), '평소에는 안 보인다');
      // 웹폰트가 늦게 붙으면 칩 폭이 1~2px 바뀐다(안내 때문이 아님): 글꼴이 다 붙은 뒤의 자리를 기준으로 삼는다
      await page.evaluate(async () => { await document.fonts.load('800 22px Afterlight'); await document.fonts.ready; });
      await page.waitForTimeout(100);
      const before = await rects(page, HUD_PARTS);
      // 준비된 채 손을 안 떼면(heat.hint)
      await page.evaluate(s => window.ui.updateHud(s), snapshot({ heat: { value: 40, ready: true, hint: true } }));
      await page.waitForTimeout(300);
      assert.equal(await on(), true);
      assert.ok(await visible(page, '#lift-cue'), 'heat.hint → 보인다');
      assert.equal((await page.textContent('#lift-cue')).trim(), '손을 떼면 펑!');
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#lift-cue .lift-icon svg .lift-finger'))), '엄지 그림');
      const font = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#lift-cue .lift-text')).fontSize));
      assert.ok(font >= 28, `글자 ${font}px ≥ 28`);
      const [cue] = await rects(page, ['#lift-cue']);
      assert.ok(cue.y >= height * 2 / 3 - 0.5 && cue.bottom <= height * 0.92, `아래쪽 1/3 ${cue.y}~${cue.bottom} / ${height}`);
      assert.ok(Math.abs(cue.x + cue.w / 2 - width / 2) < 1.5, `가운데 ${cue.x + cue.w / 2}`);
      assert.ok(cue.x >= -0.5 && cue.right <= width + 0.5, `화면 폭 안 ${cue.x}~${cue.right}`);
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#lift-cue')).pointerEvents), 'none', '엄지 입력을 가로채지 않는다');
      const during = await rects(page, HUD_PARTS);
      assert.deepEqual(during, before, '켜져도 다른 HUD 자리 그대로');
      assertLayout(await rects(page, [...HUD_PARTS, '#lift-cue']), width, height, '손을 떼면 펑');
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      // 손을 떼면(hint 꺼짐) 바로 숨는다
      await page.evaluate(s => window.ui.updateHud(s), snapshot({ heat: { value: 0, ready: false, hint: false } }));
      assert.equal(await on(), false);
      await page.waitForTimeout(250);
      assert.ok(!(await visible(page, '#lift-cue')), 'hint 꺼짐 → 숨는다');
      assert.deepEqual(await rects(page, HUD_PARTS), before, '꺼져도 다른 HUD 자리 그대로');
      // 연습 무리(B)에서 준비되면 heat.hint 없이도 뜬다. A 연습·보여 주기 단계에서는 뜨지 않는다
      await page.evaluate(s => window.ui.updateHud(s), snapshot({ practice: { kind: 'graze', phase: 'ready', left: 8, count: 8 } }));
      assert.equal(await on(), true, '연습 B 준비 → 뜬다');
      await page.evaluate(s => window.ui.updateHud(s), snapshot({ practice: { kind: 'graze', phase: 'show', left: 8, count: 8 } }));
      assert.equal(await on(), false, '연습 B 보여 주기 → 안 뜬다');
      await page.evaluate(s => window.ui.updateHud(s), snapshot({ experiment: 'thread', heat: null, practice: { kind: 'thread', phase: 'ready', left: 8, count: 8 } }));
      assert.equal(await on(), false, '연습 A → 안 뜬다');
      // 카드 고르는 중에는 숨긴다(카드가 하단 1/3을 쓴다)
      await page.evaluate(s => window.ui.updateHud(s), snapshot({ phase: 'cards', heat: { value: 40, ready: true, hint: true } }));
      assert.equal(await on(), false, '카드 중 → 안 뜬다');
      await page.evaluate(s => window.ui.updateHud(s), snapshot({ heat: { value: 40, ready: true, hint: true } }));
      assert.equal(await on(), true);
      // 판이 바뀌면(HUD 다시 켜기) 꺼진 채로 시작한다
      await page.evaluate(() => window.ui.showHud(true));
      assert.equal(await on(), false, '새 판은 꺼진 채');
    } finally {
      await env.close();
    }
  });
}

// v0.20 레벨업 카드: 넓은 카드 셋을 세로로 쌓는다. 한 장 = 작은 등불(종류 받침·즉시는 표·진화는 원래 무기 그림) +
// 종류 띠 · 이름 · 단계 변화(새 무기! / 1→2단계 / 2→3단계 최대!, 화살표는 아이콘) / 이번 단계 한 줄 / 수치(지금 → 고른 뒤, 작은 글씨) /
// 설명(자리가 남을 때만: 올리는 카드는 빼고 가방에서 본다, 작가 §5.5) / 진화 짝. 설명·수치가 null이면 그 줄을 숨긴다. 머리 줄 = 제목 + 다시 뽑기(N).
// 글꼴에 → ✓ ★ ● ○ ♥ ✕가 없다: 카드 글자에 이 글자들이 없어야 한다.
const OFFER_MIXED = [
  { id: 'firefly', cat: 'weapon', name: '반딧불', icon: 'firefly', level: 3, max: 3, isNew: false, line: '반딧불 4마리, 꿰뚫기', now: '반딧불 3마리, 더 자주', desc: '적을 끝까지 쫓아가 맞히는 반딧불을 날려 보내.', nowDetail: '3마리 · 1.2초마다 · 피해 12', detail: '4마리 · 1.2초마다 · 피해 14 · 꿰뚫음' },
  { id: 'bottle', cat: 'gear', name: '반딧불 병', icon: 'bottle', level: 1, max: 3, isNew: true, line: '지속 시간 +15%', evoFor: 'firefly', desc: '무기 효과가 더 오래가.', detail: '지속 시간 ×1.15', nowDetail: null },
  { id: 'rice', cat: 'instant', name: '주먹밥', icon: 'rice', line: '하트 2개 회복', desc: '따끈한 주먹밥. 바로 먹고 하트를 채워.' },
];
const OFFER_EVO = [
  { id: 'evo:split', cat: 'evolution', name: '별가루 부채', icon: 'evo-split', line: '빛탄이 꿰뚫고 별가루가 흩어짐', desc: null, evo: { weapon: 'split', gear: 'flint' } },
  { id: 'cannon', cat: 'lighthouse', name: '등대 포', icon: 'cannon', level: 2, max: 3, isNew: false, line: '더 자주 쏨', desc: null, detail: null, nowDetail: null },
  { id: 'whistle', cat: 'caravan', name: '호루라기', icon: 'whistle', level: 1, max: 2, isNew: true, line: '길 잃은 주민이 먼저 다가옴' },
];
for (const [width, height] of [[320, 568], [360, 640], [360, 740], [412, 915]]) {
  test(`${width}×${height} 하네스 카드(v0.20): 세로 넓은 카드 · 종류 띠 · 단계 변화 · 설명 · 수치(지금 → 고른 뒤) · 진화 짝, 빈 설명은 숨김, 다시 뽑기(N), 가로 넘침 없음`, async () => {
    const { ICONS } = await import('../src/ui/icons.js');
    const env = await openHarness({ width, height });
    const { page } = env;
    const paths = markup => [...markup.matchAll(/ d="([^"]+)"/g)].map(m => m[1]);
    const read = () => page.evaluate(() => (document.getAnimations().forEach(a => { try { a.finish(); } catch {} }), [...document.querySelectorAll('#cards [data-card]')].map(b => {
      const t = sel => b.querySelector(sel)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
      return {
        id: b.dataset.card, cat: b.dataset.cat, tag: t('.lc-tag') || '', name: t('.lc-name'), lv: b.querySelector('.lc-lv')?.dataset.step || '', lvText: b.querySelector('.lc-lv')?.textContent.replace(/\s+/g, '') || '', arrow: Boolean(b.querySelector('.lc-lv .ic-arrow svg')), text: b.textContent,
        desc: t('.lc-desc'), line: t('.lc-line'), next: t('.lc-nums > .ln-next'), numsArrow: Boolean(b.querySelector('.lc-nums .ic-arrow svg')),
        segs: [...b.querySelectorAll('.lc-nums .ln-seg')].map(seg => { const c = seg.cloneNode(true); c.querySelectorAll('.ic-arrow').forEach(a => a.replaceWith('→')); return c.textContent; }),
        lvCls: b.querySelector('.lc-lv')?.className || '', pair: b.querySelector('.lc-pair')?.innerText.replace(/\s+/g, ' ').trim() || '', ticket: Boolean(b.querySelector('.lc-ticket')),
        from: Boolean(b.querySelector('.lc-evo-from svg')), label: b.getAttribute('aria-label'), base: getComputedStyle(b.querySelector('.lc-base') || b).clipPath,
        d: [...b.querySelectorAll('.lc-glass > svg path, .lc-ticket > svg:last-child path')].map(p => p.getAttribute('d')),
        box: (r => ({ y: r.top, bottom: r.bottom, x: r.left, right: r.right, w: r.width, h: r.height }))(b.getBoundingClientRect()),
        // 글 줄이 카드 밖(오른쪽)으로 새지 않는다
        spill: [...b.querySelectorAll('.lc-body > *')].some(el => el.getBoundingClientRect().right > b.getBoundingClientRect().right + 0.5),
      };
    })));
    try {
      await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap({ phase: 'cards', rerolls: 2 })); });
      await page.evaluate(o => window.ui.showCards(o), OFFER_MIXED);
      await page.waitForTimeout(100);
      assert.equal((await page.textContent('#cards .cards-title')).trim(), '레벨 업!');
      let cards = await read();
      assert.deepEqual(cards.map(c => [c.cat, c.tag, c.name]), [['weapon', '무기', '반딧불'], ['gear', '장비', '반딧불 병'], ['instant', '즉시', '주먹밥']]);
      assert.deepEqual(cards.map(c => c.lv), ['2-3', 'new', ''], '단계 변화(즉시는 없음)');
      assert.deepEqual(cards.map(c => c.lvText), ['23단계최대!', '새장비!', ''], '"2→3단계 최대!"(화살표는 아이콘)');
      assert.ok(cards[0].arrow, '화살표 아이콘');
      assert.match(cards[0].lvCls, /\bmax\b/);
      // 올리는 카드: 이번 단계 한 줄 + 수치(지금 → 고른 뒤). 설명은 자리를 비켜 준다(가방에서 본다)
      assert.deepEqual([cards[0].line, cards[0].segs, cards[0].numsArrow, cards[0].desc], ['반딧불 4마리, 꿰뚫기', ['3→4마리', '1.2초마다', '피해 12→14', '꿰뚫음'], true, null], '바뀐 숫자만 지금 → 고른 뒤');
      // 새 카드: 한 줄 + 고른 뒤 수치 + 설명
      assert.deepEqual([cards[1].line, cards[1].segs, cards[1].next, cards[1].desc], ['지속 시간 +15%', [], '지속 시간 ×1.15', '무기 효과가 더 오래가.']);
      // 수치가 없으면 한 줄 + 설명
      assert.deepEqual([cards[2].line, cards[2].next, cards[2].desc], ['하트 2개 회복', null, '따끈한 주먹밥. 바로 먹고 하트를 채워.']);
      // 줄 순서: 이름 줄 → 한 줄 → 수치 → 설명
      assert.deepEqual(await page.$$eval('#cards [data-card="bottle"] .lc-body > *', l => l.map(el => el.className.split(' ')[0])), ['lc-head', 'lc-line', 'lc-nums', 'lc-desc', 'lc-pair']);
      for (const c of cards) assert.doesNotMatch(c.text, /[→✓★●○♥✕]/, `${c.id}: 글꼴에 없는 글자를 쓰지 않는다`);
      assert.match(cards[1].pair, width <= 340 ? /^반딧불 짝$/ : /^반딧불 진화 짝$/);
      assert.equal(cards[0].label, '1번 카드, 무기. 반딧불. 2단계에서 3단계, 최대. 반딧불 4마리, 꿰뚫기. 지금 3마리 · 1.2초마다 · 피해 12, 고르면 4마리 · 1.2초마다 · 피해 14 · 꿰뚫음');
      assert.equal(cards[1].label, '2번 카드, 장비. 반딧불 병. 새 장비! 지속 시간 +15%. 지속 시간 ×1.15. 무기 효과가 더 오래가. 반딧불 진화 짝');
      assert.equal(cards[2].label, '3번 카드, 즉시. 주먹밥. 하트 2개 회복. 따끈한 주먹밥. 바로 먹고 하트를 채워.');
      assert.ok(cards[2].ticket, '즉시 카드는 표 모양');
      assert.match(cards[0].base, /polygon/, '무기 받침은 칼날 모양');
      const [lh] = await rects(page, ['#lh-chip']);
      for (const [k, c] of cards.entries()) {
        assert.deepEqual(c.d, paths(ICONS[OFFER_MIXED[k].icon]), `${c.id}: 제 그림`);
        assert.ok(c.box.y >= lh.bottom && c.box.bottom <= height + 0.5, `${c.id} HUD 첫 두 줄 아래, 화면 안 ${JSON.stringify(c.box)}`);
        assert.ok(c.box.x >= -0.5 && c.box.right <= width + 0.5 && c.box.w >= width - 40 && c.box.h >= 56, `${c.id} 넓은 카드·터치 크기 ${JSON.stringify(c.box)}`);
        assert.ok(!c.spill, `${c.id}: 글이 카드 밖으로 새지 않는다`);
        if (k) assert.ok(c.box.y >= cards[k - 1].box.bottom, `${c.id}: 세로로 한 장씩`);
      }
      // 360×740(기준 화면): 설명이 든 카드 셋이 화면 아래쪽 55% 안에 든다(위쪽은 판이 보인다)
      if (height >= 700) assert.ok(cards[0].box.y >= height * 0.45, `카드 창 높이 ${height - cards[0].box.y}px`);
      // 다시 뽑기(2): 머리 줄 오른쪽, 누르면 handlers.reroll, 카드는 잠긴다
      assert.ok(await visible(page, '#reroll-btn'));
      assert.match((await page.textContent('#reroll-btn')).replace(/\s+/g, ''), /다시뽑기2/);
      assert.equal(await page.getAttribute('#reroll-btn', 'aria-label'), '다시 뽑기, 2번 남음');
      const [reroll] = await rects(page, ['#reroll-btn']);
      assert.ok(reroll.y >= lh.bottom && reroll.bottom <= cards[0].box.y + 0.5 && reroll.h >= 28 && reroll.x >= 0 && reroll.right <= width + 0.5, `다시 뽑기 자리(카드 위 머리 줄) ${JSON.stringify(reroll)}`);
      for (const c of cards) assert.ok(!overlap(reroll, c.box), `다시 뽑기가 ${c.id} 카드를 덮지 않는다 ${JSON.stringify([reroll, c.box])}`);
      const titleText = await page.evaluate(() => { const range = document.createRange(); range.selectNodeContents(document.querySelector('#cards .cards-title')); const r = range.getBoundingClientRect(); return { x: r.left, right: r.right, y: r.top, bottom: r.bottom }; });
      assert.ok(!overlap(reroll, titleText), `다시 뽑기가 제목 글자를 덮지 않는다 ${JSON.stringify([reroll, titleText])}`);
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      await page.click('#reroll-btn');
      assert.deepEqual(await calls(page), [['reroll']]);
      assert.ok(await page.evaluate(() => document.querySelector('#cards').classList.contains('rerolling')));
      await page.evaluate(() => document.querySelector('#cards [data-card]').click());
      await page.waitForTimeout(350);
      assert.deepEqual(await calls(page), [['reroll']], '다시 뽑는 중에는 카드가 눌리지 않는다');
      // 남은 수가 0이면 숨는다(HUD 값이 바뀌면 열린 창의 단추도 고친다). 설명·수치가 모두 없는 카드는 이번 단계 한 줄만
      await page.evaluate(o => window.ui.showCards(o), OFFER_EVO);
      await page.evaluate(() => window.ui.updateHud(window.snap({ phase: 'cards', rerolls: 0 })));
      assert.ok(!(await visible(page, '#reroll-btn')), '0이면 숨김');
      cards = await read();
      assert.deepEqual(cards.map(c => [c.cat, c.tag, c.lv, c.lvText]), [['evolution', '진화', 'evo', '진화!'], ['lighthouse', '등대', '1-2', '12단계'], ['caravan', '구조대', 'new', '새로!']]);
      assert.deepEqual(cards.map(c => [c.desc, c.line, c.next]), [[null, '빛탄이 꿰뚫고 별가루가 흩어짐', null], [null, '더 자주 쏨', null], [null, '길 잃은 주민이 먼저 다가옴', null]], '빈 설명·수치는 숨긴다');
      assert.equal(await page.locator('#cards .lc-desc, #cards .lc-nums').count(), 0);
      assert.ok(cards[0].from, '진화 카드: 원래 무기(빛탄) 그림 → 진화 그림');
      assert.deepEqual(cards[0].d, paths(ICONS['evo-split']));
      assert.match(await page.evaluate(() => getComputedStyle(document.querySelector('.lantern-card.cat-evolution')).boxShadow), /255, 226, 122/, '진화 카드 금테');
      for (const c of cards) assert.ok(c.box.y >= lh.bottom && c.box.bottom <= height + 0.5 && !c.spill, `${c.id} 자리 ${JSON.stringify(c.box)}`);
      // 고르면 점화 뒤 onCard
      await clearCalls(page);
      await page.click('#cards [data-card="cannon"]');
      await page.waitForTimeout(400);
      assert.deepEqual(await calls(page), [['card', 'cannon']]);
      // 금빛 창: 다시 뽑기 없음, 금빛 카드 셋, 선물 띠는 "보리의 선물"(받침은 선물이 바꾸는 종류), 진화 설명
      await page.evaluate(() => window.ui.hideCards());
      await page.evaluate(() => window.ui.updateHud(window.snap({ phase: 'cards', rerolls: 2 })));
      await page.evaluate(() => window.ui.showCards([
        { id: 'evo:split', cat: 'evolution', name: '별가루 부채', icon: 'evo-split', line: '빛탄이 꿰뚫고 별가루가 흩어짐', desc: '빛탄이 적을 꿰뚫고, 다섯 번 맞힐 때마다 별가루가 흩어져.', evo: { weapon: 'split', gear: 'flint' }, gold: true },
        { id: 'gold:bread', kind: 'goldGift', cat: 'gift', effectCat: 'gear', from: 'bori', name: '잔칫상', icon: 'gold-bread', line: '하트 +1, 한 번 버팀', gold: true },
        { id: 'wick', kind: 'wick', name: '금빛 심지', icon: 'wick', line: '하트 +1, 등대 바로 충전', gold: true },
      ]));
      assert.equal(await page.locator('#reroll-btn').count(), 0, '금빛 창에는 다시 뽑기 없음');
      assert.equal(await page.locator('#cards .lantern-card.gold').count(), 3);
      cards = await read();
      assert.deepEqual(cards.map(c => c.tag), ['진화', '보리의 선물', '덤'], '금빛 꼬리표는 진화 · 선물 · 덤');
      assert.deepEqual([cards[0].line, cards[0].desc], ['빛탄이 꿰뚫고 별가루가 흩어짐', '빛탄이 적을 꿰뚫고, 다섯 번 맞힐 때마다 별가루가 흩어져.'], '진화 카드: 한 줄 + "진화하면 무엇이 달라지나"(desc)');
      assert.ok(await page.evaluate(() => document.querySelector('#cards [data-card="gold:bread"]').classList.contains('eff-gear')), '선물 받침은 effectCat(장비) 모양');
      assert.match(await page.textContent('#cards .cards-title'), /금빛 등불/);
      assert.equal((await page.textContent('#cards .gold-sub')).trim(), '금빛 귀환 보상');
      for (const c of cards) assert.ok(c.box.bottom <= height + 0.5 && !c.spill, `금빛 ${c.id} 자리 ${JSON.stringify(c.box)}`);
      assert.deepEqual(await overflowX(page), [], '금빛 창 가로 넘침');
      // 이름 있는 주민의 선물이 끼면 제목이 바뀐다
      await page.evaluate(() => window.ui.hideCards());
      await page.evaluate(() => window.ui.showCards([{ id: 'gift:cannon', kind: 'gift', cat: 'gift', from: 'dodam', name: '등대 포 손질', icon: 'cannon', line: '등대 포 +1단계' }, { id: 'meteor', cat: 'weapon', name: '별똥', icon: 'meteor', level: 1, max: 3, isNew: true, line: '가끔 별똥이 적을 덮침' }]));
      assert.equal((await page.textContent('#cards .cards-title')).trim(), '선물이 왔어!');
      assert.deepEqual((await read()).map(c => [c.tag, c.lvText]), [['도담의 선물', ''], ['무기', '새무기!']]);
      // 이 카드로 최대가 되는 무기 + 짝 장비를 이미 가졌으면 "진화 준비!"(빛탄 + 부싯돌)
      await page.evaluate(() => window.ui.hideCards());
      await page.evaluate(() => window.ui.showCards([{ id: 'split', cat: 'weapon', name: '빛탄', icon: 'split', level: 3, max: 3, line: '빛탄 5갈래' }, { id: 'orbit', cat: 'weapon', name: '회전 등불', icon: 'orbit', level: 3, max: 3, line: '등불 4개, 닿으면 밀쳐냄' }]));
      assert.deepEqual(await page.$$eval('#cards [data-card]', l => l.map(b => b.querySelector('.lc-pair.ready')?.textContent.trim() || '')), ['진화 준비!', ''], '큰 불씨가 없으면 회전 등불은 준비 아님');
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// v0.19 상자: phase 'chest'면 그림이 룰렛처럼 돌다가 멈추고(도는 동안 누르면 바로 멈춤), 보상 카드 + 받기(claimChest 한 번).
test('하네스 상자: 룰렛 → 보상 카드(설명·수치, 빈칸은 숨김) → 받기(claimChest 한 번), 금빛 상자 셋·진화 축하, 판으로 돌아오면 닫힘, 동작 줄이기면 바로 보인다', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  const chest = (gold, rewards) => page.evaluate(({ g, r }) => window.ui.updateHud(window.snap({ phase: 'chest', chest: { gold: g, rewards: r } })), { g: gold, r: rewards });
  try {
    await page.evaluate(() => window.ui.showHud(true));
    await chest(false, [{ id: 'firefly', cat: 'weapon', kind: 'level', level: 3, name: '반딧불', icon: 'firefly', line: '반딧불 4마리, 꿰뚫기' }]);
    assert.ok(await visible(page, '#chest'), '상자 열림');
    assert.equal((await page.textContent('#chest-title')).trim(), '상자');
    assert.equal((await page.textContent('#chest-sub')).trim(), '두근두근…', '도는 동안');
    assert.equal(await page.getAttribute('#chest-claim', 'disabled'), '', '도는 동안 받기는 꺼져 있다');
    await page.waitForFunction(() => !document.querySelector('#chest-claim').disabled, null, { timeout: 4000 });
    assert.ok(await page.evaluate(() => document.querySelector('#chest').classList.contains('stage-land')));
    assert.equal((await page.textContent('#chest .cs-card')).replace(/\s+/g, ''), '무기반딧불23단계최대!반딧불4마리,꿰뚫기');
    assert.ok(await page.evaluate(() => Boolean(document.querySelector('#chest .cs-lv .ic-arrow svg'))), '화살표 아이콘');
    assert.equal((await page.textContent('#chest-sub')).trim(), '', '멈추면 두근두근은 사라진다');
    assert.match(await page.getAttribute('#chest-claim', 'aria-label'), /^받기\. 상자 보상: 반딧불 2단계에서 3단계, 최대$/);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'chest-claim', '받기에 포커스');
    const list = await rects(page, ['.chest-panel', '#chest-claim']);
    for (const r of list) assert.ok(r.y >= 0 && r.bottom <= 640.5 && r.x >= 0 && r.right <= 360.5, `${r.sel} 화면 안 ${JSON.stringify(r)}`);
    assert.ok(list[1].h >= 54, '받기 단추가 크다');
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    // 같은 상자 값이 매 프레임 와도 다시 열지 않는다
    await chest(false, [{ id: 'firefly', cat: 'weapon', kind: 'level', level: 3, name: '반딧불', icon: 'firefly', line: '반딧불 4마리, 꿰뚫기' }]);
    assert.ok(await page.evaluate(() => !document.querySelector('#chest-claim').disabled), '다시 돌지 않는다');
    await page.evaluate(() => { const b = document.querySelector('#chest-claim'); b.click(); b.click(); });
    assert.deepEqual(await calls(page), [['claim']], '받기는 한 번만');
    await page.evaluate(() => window.ui.updateHud(window.snap({ phase: 'playing', chest: null })));
    await page.waitForTimeout(300);
    assert.ok(!(await visible(page, '#chest')), '판으로 돌아오면 닫힘');
    // 금빛 상자: 진화 + 단계 둘. 도는 동안 화면을 누르면 바로 멈춘다
    await clearCalls(page);
    await chest(true, [
      { id: 'evo:firefly', cat: 'evolution', kind: 'evolution', name: '도깨비 반딧불', icon: 'evo-firefly', line: '반딧불이 닿으면 펑 터짐', desc: '반딧불이 두 마리 늘고, 맞히면 그 자리에서 펑 터져.' },
      { id: 'meteor', cat: 'weapon', kind: 'level', level: 2, name: '별똥', icon: 'meteor', line: '별똥 2개씩, 더 자주', desc: '근처 적에게 별똥별을 떨어뜨려. 그림자가 진 자리가 펑!', detail: '2초마다 2개 · 반경 44 · 피해 34' },
      { id: 'boots', cat: 'gear', kind: 'level', level: 3, name: '가벼운 신', icon: 'boots', line: '이동 속도 +24%', desc: null, detail: null },
    ]);
    assert.ok(await page.evaluate(() => document.querySelector('#chest').classList.contains('gold')), '금빛 상자');
    assert.equal((await page.textContent('#chest-title')).trim(), '금빛 상자');
    assert.equal(await page.locator('#chest .chest-slot').count(), 3);
    assert.equal(await page.locator('#chest .chest-slot.evo').count(), 1, '진화 보상 축하 칸');
    await page.waitForTimeout(150);
    await page.mouse.click(180, 120);
    await page.waitForFunction(() => !document.querySelector('#chest-claim').disabled, null, { timeout: 1500 });
    assert.deepEqual(await page.$$eval('#chest .cs-lv', l => l.map(el => el.textContent.replace(/\s+/g, ''))), ['진화!', '12단계', '23단계최대!']);
    assert.equal((await page.textContent('#chest .chest-slot.evo .cs-line')).trim(), '반딧불이 도깨비 반딧불로 진화했어!');
    assert.equal((await page.textContent('#chest-sub')).trim(), '진화!', '진화면 크게 "진화!"');
    // v0.20 설명(무엇을 하는지)과 받은 단계 수치. 빈칸(null)은 그리지 않는다
    assert.deepEqual(await page.$$eval('#chest .chest-slot', l => l.map(el => [el.querySelector('.cs-desc')?.textContent.trim() || null, el.querySelector('.cs-num')?.textContent.trim() || null])),
      [['반딧불이 두 마리 늘고, 맞히면 그 자리에서 펑 터져.', null], ['근처 적에게 별똥별을 떨어뜨려. 그림자가 진 자리가 펑!', '2초마다 2개 · 반경 44 · 피해 34'], [null, null]]);
    assert.match(await page.getAttribute('#chest-claim', 'aria-label'), /^받기\. 상자 보상: 도깨비 반딧불 진화!, 별똥 1단계에서 2단계, 2초마다 2개 · 반경 44 · 피해 34, 가벼운 신 2단계에서 3단계, 최대$/);
    for (const r of await rects(page, ['.chest-panel', '#chest-claim', '#chest .chest-rewards'])) assert.ok(r.y >= 0 && r.bottom <= 640.5 && r.x >= 0 && r.right <= 360.5, `설명이 든 금빛 상자 ${r.sel} 화면 안 ${JSON.stringify(r)}`);
    const [claimBox, rewardsBox] = await rects(page, ['#chest-claim', '#chest .chest-rewards']);
    assert.ok(rewardsBox.bottom <= claimBox.y + 0.5, `받기 단추가 보상 글을 덮지 않는다 ${JSON.stringify([rewardsBox, claimBox])}`);
    assert.doesNotMatch(await page.textContent('#chest'), /[→✓★●○♥✕]/);
    assert.deepEqual(await overflowX(page), [], '금빛 상자 가로 넘침');
    await page.click('#chest-claim');
    assert.deepEqual(await calls(page), [['claim']]);
    // 동작 줄이기: 돌지 않고 바로 보상과 받기
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => window.ui.updateHud(window.snap({ phase: 'playing' })));
    await chest(false, [{ id: 'rice', cat: 'instant', kind: 'instant', name: '주먹밥', icon: 'rice', line: '하트 2개 회복' }]);
    await page.waitForTimeout(50);
    assert.ok(await page.evaluate(() => !document.querySelector('#chest-claim').disabled && document.querySelector('#chest').classList.contains('stage-land')), '바로 보인다');
    assert.equal(await page.locator('#chest .cs-lv').count(), 0, '한 번 보상은 단계 글 없음');
    // 판이 바뀌면(HUD 다시 켜기) 닫힌다
    await page.evaluate(() => window.ui.showHud(true));
    assert.ok(!(await visible(page, '#chest')));
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// v0.19 결과: 어떻게 끝났나(새벽 / 등대가 꺼졌어 / ○○가 쓰러졌어) · 새로 발견(진화 먼저) · 이번 판 가방 · 무기별 처치 · 상자·등롱 · 캐릭터 단추 · 도감 수
const RESULT_WIN = {
  summary: { result: 'dawn', time: 362, banked: 23, character: 'pio', items: { split: 3, firefly: 3, meteor: 2, flint: 2, boots: 1, cannon: 1, tailLantern: 2, rice: 1 }, evolutions: ['split'], chests: 3, lanternsLit: 4, golds: 2, midbossDefeatedAt: 189, byCause: { shot: 182, star: 60, firefly: 96, meteor: 41, cannon: 18, burst: 64 }, deathCause: null },
  result: { scene: '6:02 · 누리와 주민 23명이 돌아왔어', records: { golds: 2 }, found: { evolutions: { lit: 2, total: 12 }, monsters: { lit: 9, total: 11 }, items: { lit: 15, total: 28 }, newly: [{ type: 'items', id: 'meteor', name: '별똥' }, { type: 'evolutions', id: 'split', name: '별가루 부채' }, { type: 'monsters', id: 'kingBurr', name: '왕밤송이' }] } },
};
const RESULT_LIGHTHOUSE = {
  summary: { result: 'fallen', time: 228, banked: 11, character: 'dodam', items: { turret: 3, mine: 1, scarecrow: 1, oil: 1, sturdy: 1 }, evolutions: [], chests: 1, lanternsLit: 0, golds: 0, byCause: { turret: 140, mine: 22, hammer: 30, scarecrow: 12, burst: 40 }, deathCause: 'lighthouse', stolen: 1 },
  result: { defeatHint: '빛갉이가 등대에 붙으면 먼저 떼어 내', found: { evolutions: { lit: 2, total: 12 }, monsters: { lit: 9, total: 11 }, items: { lit: 16, total: 28 }, newly: [] } },
};
// 결과를 띄우고, 같은 순간(헛탭 방지 0.6초 전)에 다른 캐릭터 단추를 눌러 본다: 켜지기 전에는 눌리지 않아야 한다.
const showResultCase = (page, data, history = []) => page.evaluate(({ d, h }) => {
  const profile = window.makeProfile(h);
  window.ui.showResult(d.summary, [], window.answers, null, { ...d.result, profile });
  const before = window.calls.length;
  const other = document.querySelectorAll('#char-go .char-go')[1];
  if (other) other.click();
  return window.calls.length - before;
}, { d: data, h: history });

for (const [width, height] of [[320, 568], [360, 640], [412, 915]]) {
  test(`${width}×${height} 하네스 결과(v0.19): 새로 발견 · 이번 판 가방 · 무기별 처치 · 상자·등롱 · 캐릭터 단추 · 도감 수, 등대가 꺼졌어, 가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      assert.equal(await showResultCase(page, RESULT_WIN, expHistory(null, 'weaver')), 0, '결과가 뜬 직후(켜지기 전)에는 캐릭터 단추가 눌리지 않는다');
      const win = await page.evaluate(() => {
        const t = sel => document.querySelector(sel)?.textContent.replace(/\s+/g, ' ').trim() || '';
        return {
          title: t('#result-title'), scene: t('#result-scene'),
          found: [...document.querySelectorAll('#found-new .fn-chip')].map(el => [el.className.match(/type-(\w+)/)[1], el.textContent.trim()]),
          slots: [...document.querySelectorAll('#result-bag .rb-slot')].map(el => [el.dataset.item, el.classList.contains('evolved')]),
          evos: [...document.querySelectorAll('#result-bag .rb-evo')].map(el => el.textContent.trim()),
          share: [...document.querySelectorAll('#result-share .ks-row')].map(el => [el.querySelector('.ks-name').textContent, el.querySelector('.ks-pct').textContent]),
          stats: [...document.querySelectorAll('#result-stats .rs-part')].map(el => el.textContent.trim()), counts: t('#result-found'),
          buttons: [...document.querySelectorAll('#char-go .char-go')].map(b => [b.id, b.classList.contains('again'), b.querySelector('.cg-text b').textContent.trim(), b.dataset.experiment || null]),
          questions: [...document.querySelectorAll('.question')].map(q => q.dataset.q),
        };
      });
      assert.equal(win.title, '새벽이 밝았어!');
      assert.equal(await page.locator('#rank-stamp, #rank-parts, #rank-score').count(), 0, '랭크가 없는 요약(옛 코어)이면 도장·항목 없음');
      assert.equal(win.scene, '6:02 · 누리와 주민 23명이 돌아왔어');
      assert.deepEqual(win.found, [['evolutions', '별가루 부채'], ['monsters', '왕밤송이'], ['items', '별똥']], '진화가 먼저');
      assert.deepEqual(win.slots, [['split', true], ['firefly', false], ['meteor', false], ['flint', false], ['boots', false], ['cannon', false], ['tailLantern', false]], '한 번 아이템(주먹밥)은 가방에 없다');
      assert.deepEqual(win.evos, ['별가루 부채']);
      assert.deepEqual(win.share, [['빛탄', '52%'], ['반딧불', '21%'], ['등대 폭발', '14%'], ['별똥별', '9%'], ['나머지', '4%']], '빛탄 = shot + star');
      assert.deepEqual(win.stats, ['상자 3개', '등롱 4개', '금빛 귀환 2번', '왕밤송이 3:09']);
      assert.match(win.counts, /^도감 ?진화 2\/12 · 몬스터 9\/11 · 아이템 15\/28$/);
      assert.deepEqual(win.buttons, [['go-pio', true, '피오 다시', null], ['go-daol', false, '다올', 'weaver'], ['go-dodam', false, '도담', 'builder']]);
      assert.deepEqual(win.questions, ['v1', 'v2', 'v3', 'x1', 'x3']);
      assert.equal(await page.textContent('#result-share .ks-title'), '이번 판 처치');
      assert.doesNotMatch(await page.textContent('.result-screen'), /[→✓★●○♥✕]/);
      assert.deepEqual(await overflowX(page), [], '승리 결과 가로 넘침');
      // 주 단추(피오 다시)는 첫 화면에, 0.6초 뒤에 켜진다(헛탭 방지). 다올은 해 봤으니 바로, 도담은 처음이라 설명 카드부터
      const [again] = await rects(page, ['#go-pio']);
      assert.ok(again.bottom <= height + 0.5 && again.h >= 44, `피오 다시 ${JSON.stringify(again)}`);
      await page.waitForSelector('#go-daol.armed', { timeout: 3000 });
      await page.click('#go-dodam');
      assert.equal(await page.evaluate(() => window.ui.introOpen()), 'builder', '처음 하는 도담');
      await page.click('#exp-intro-back');
      await page.click('#go-daol');
      assert.deepEqual(await calls(page), [['start', 'orchard', 'retry', 'weaver']]);
      // 등대가 꺼져 진 판(도담): 제목·탑 그림, 도담 다시, 새로 발견 없음, 부엉이 줄
      await clearCalls(page);
      await showResultCase(page, RESULT_LIGHTHOUSE, expHistory('builder'));
      const lose = await page.evaluate(() => ({
        title: document.querySelector('#result-title').textContent.trim(),
        cls: document.querySelector('.result-screen').className,
        defeat: document.querySelector('.result-defeat')?.textContent.trim() || '',
        found: document.querySelectorAll('#found-new').length,
        stats: [...document.querySelectorAll('#result-stats .rs-part')].map(el => el.textContent.trim()),
        first: document.querySelector('#char-go .char-go').id,
        share: document.querySelector('#result-share .ks-name').textContent,
      }));
      assert.equal(lose.title, '등대가 꺼졌어…');
      assert.equal((await page.textContent('#result-scene')).trim(), '3:48까지 버텼어. 맡긴 주민은 모두 무사해.');
      assert.match(lose.cls, /lose lighthouse/);
      assert.equal(lose.defeat, '빛갉이가 등대에 붙으면 먼저 떼어 내');
      assert.equal(lose.found, 0);
      assert.deepEqual(lose.stats, ['상자 1개', '부엉이에게 빼앗긴 주민 1명']);
      assert.equal(lose.first, 'go-dodam');
      assert.equal(lose.share, '포탑');
      assert.deepEqual(await overflowX(page), [], '등대 결과 가로 넘침');
      // 하트로 쓰러진 다올
      await showResultCase(page, { summary: { ...RESULT_LIGHTHOUSE.summary, character: 'daol', deathCause: 'moth', items: {}, byCause: {} }, result: { found: { evolutions: { lit: 0, total: 12 }, monsters: { lit: 0, total: 11 }, items: { lit: 0, total: 28 }, newly: [] } } });
      assert.equal((await page.textContent('#result-title')).trim(), '등불이 꺼졌어…');
      assert.equal(await page.locator('#result-bag, #result-share').count(), 0, '가방·처치 기록이 없으면 그 묶음을 그리지 않는다');
      // 질문: 펼치면 다섯, 답은 onAnswer(id, true/false)
      await page.click('#survey-toggle');
      await page.click('.question[data-q="v3"] [data-answer="no"]');
      assert.deepEqual((await calls(page)).filter(c => c[0] === 'answer'), [['answer', 'v3', false]]);
      assert.equal(await page.textContent('#survey-count'), '1/5');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// v0.20 구조 목표 칩(작가 §5.1): 줄 칩에 붙은 칸 "구조 18/50"(사람 그림 · 얇은 막대), 채우면 금빛 "달성"(체크) + "구조 53", 누리가 기다리면 누리 얼굴 + "7명만 더"가 숨 쉰다.
// 달성·막힘 사건은 경고 띠(금빛 명판 · 누리 얼굴)로 알린다. hud.mission이 없으면(옛 코어) 칩도 없다.
for (const [width, height] of [[320, 568], [360, 740], [412, 915]]) {
  test(`${width}×${height} 하네스 구조 목표 칩(v0.20): 보통 · 달성(체크) · 누리가 기다려, 달성·막힘 띠, 줄 칩 옆에 겹침 없이`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const update = extra => page.evaluate(e => window.ui.updateHud(window.snap(e)), extra);
    const chip = () => page.evaluate(() => {
      const el = document.querySelector('#mission-chip');
      const shown = sel => { const n = el.querySelector(sel); return Boolean(n) && getComputedStyle(n).display !== 'none'; };
      return { hidden: el.hidden, cls: el.className, top: shown('#mission-top') ? el.querySelector('#mission-top').textContent.trim() : null, main: el.querySelector('#mission-main').textContent.replace(/\s+/g, ''), check: Boolean(el.querySelector('.mc-check svg')), people: Boolean(el.querySelector('.mc-ic svg')), face: shown('#mission-face'), fill: el.querySelector('#mission-fill').style.width, label: el.getAttribute('aria-label') };
    });
    try {
      await page.evaluate(() => window.ui.showHud(true));
      await update({});
      assert.equal((await chip()).hidden, true, 'hud.mission이 없으면 칩 없음');
      // 보통: "구조 18/50"
      await update({ mission: { rescued: 18, goal: 50, done: false, waiting: false, need: 32 } });
      let c = await chip();
      assert.deepEqual([c.hidden, c.top, c.main, c.check, c.people, c.face, c.fill, c.label], [false, '구조', '18/50', false, true, false, '36%', '구조 18명, 목표 50명']);
      assert.ok(await visible(page, '#line-pill'), '줄 칩(줄 인원)은 그대로 보인다');
      assert.equal((await page.textContent('#line-count')).trim(), '3');
      assertLayout(await rects(page, HUD_PARTS), width, height, '구조 목표 보통');
      const [line, mission, pause] = await rects(page, ['#line-pill', '#mission-chip', '#pause-btn']);
      assert.ok(mission.x >= line.right - 0.5 && mission.x - line.right <= 4 && Math.abs(mission.y - line.y) <= 1.5, `줄 칩에 붙어 한 캡슐처럼 ${JSON.stringify([line, mission])}`);
      assert.ok(pause.x >= mission.right, '멈춤 단추는 그 오른쪽');
      // 깊은 밤 판(hud.difficulty 'deep'): 새벽 바 앞에 보랏빛 칩, 보통 밤이면 없다
      assert.ok(!(await visible(page, '#deep-chip')), '보통 밤은 칩 없음');
      await update({ difficulty: 'deep', mission: { rescued: 18, goal: 60, done: false, waiting: false, need: 42 } });
      assert.ok(await visible(page, '#deep-chip'), '깊은 밤 칩');
      assert.equal(await page.getAttribute('#deep-chip', 'aria-label'), '깊은 밤');
      const [deepBox, dawnBox] = await rects(page, ['#deep-chip', '#dawn']);
      assert.ok(deepBox.right <= dawnBox.x + 0.5 && Math.abs((deepBox.y + deepBox.h / 2) - (dawnBox.y + dawnBox.h / 2)) <= 3, `새벽 바 바로 앞 ${JSON.stringify([deepBox, dawnBox])}`);
      assert.ok(dawnBox.w >= 60, `새벽 바가 너무 줄지 않는다 ${dawnBox.w}`);
      assertLayout(await rects(page, HUD_PARTS), width, height, '깊은 밤');
      assert.deepEqual(await overflowX(page), [], '깊은 밤 가로 넘침');
      await update({ difficulty: 'normal', mission: { rescued: 18, goal: 50, done: false, waiting: false, need: 32 } });
      assert.ok(!(await visible(page, '#deep-chip')));
      // 하나 더 맡기면 튐(달성 전)
      await update({ mission: { rescued: 19, goal: 50, done: false, waiting: false, need: 31 } });
      assert.match((await chip()).cls, /\bbump\b/);
      // 달성: 금빛 + 체크 아이콘(처음 채운 순간 반짝), 사건 → 금빛 띠
      await update({ mission: { rescued: 50, goal: 50, done: true, waiting: false, need: 0 } });
      c = await chip();
      assert.match(c.cls, /\bdone\b/);
      assert.match(c.cls, /\bding\b/, '처음 채운 순간 반짝');
      assert.doesNotMatch(c.cls, /\bbump\b/, '일회성 연출은 하나만');
      assert.deepEqual([c.top, c.main, c.check, c.face, c.label], ['달성', '구조50', true, false, '구조 50명, 목표 달성']);
      // 달성 뒤에도 수는 계속 오른다
      await update({ mission: { rescued: 53, goal: 50, done: true, waiting: false, need: 0 } });
      assert.deepEqual([(await chip()).main, (await chip()).label], ['구조53', '구조 53명, 목표 달성']);
      await page.evaluate(() => window.ui.handleEvent({ type: 'missionDone', goal: 50, rescued: 50, x: 0, y: 0 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '구조 목표 50명 달성!');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-gold')), '금빛 띠');
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#wave-banner .wb-icon svg'))), '체크는 아이콘');
      assertLayout(await rects(page, HUD_PARTS), width, height, '구조 목표 달성');
      assert.deepEqual(await overflowX(page), [], '달성 가로 넘침');
      // 누리가 기다려(목표 전에 누리를 데려옴): 청록 숨쉬기, 사건 → 누리 얼굴 띠
      await update({ mission: { rescued: 43, goal: 50, done: false, waiting: true, need: 7 } });
      c = await chip();
      assert.match(c.cls, /\bwaiting\b/);
      assert.doesNotMatch(c.cls, /\bdone\b/);
      assert.deepEqual([c.top, c.main, c.check, c.face, c.label], [null, '7명만더', false, true, '누리가 등대에서 기다려. 주민 7명만 더']);
      assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#mission-chip')).animationName.includes('mission-wait')), '숨 쉬듯 깜빡');
      await page.evaluate(() => window.ui.handleEvent({ type: 'dawnBlocked', need: 7, goal: 50, x: 0, y: 0 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '주민 7명만 더 데려와 줘!');
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#wave-banner .wb-face svg'))), '누리 얼굴');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-info')));
      assertLayout(await rects(page, HUD_PARTS), width, height, '누리가 기다려');
      // 도담 판: 누리는 어른 도담에게 해요체(작가 §5.2)
      await update({ character: 'dodam', mission: { rescued: 44, goal: 50, done: false, waiting: true, need: 6 } });
      await page.evaluate(() => window.ui.handleEvent({ type: 'dawnBlocked', need: 6, goal: 50, x: 0, y: 0 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '주민 6명만 더 데려와 줘요!');
      await update({ character: 'pio', mission: { rescued: 43, goal: 50, done: false, waiting: true, need: 7 } });
      assert.deepEqual(await overflowX(page), [], '기다림 가로 넘침');
      // 줄 칩 둘째 줄(따라옴 N)과 하트 다섯이 함께 있어도 한 줄 안에서 겹치지 않는다(하트 칸은 줄어들 뿐 숨지 않는다)
      await update({ following: 3, mission: { rescued: 43, goal: 50, done: false, waiting: true, need: 7 } });
      assertLayout(await rects(page, HUD_PARTS), width, height, '따라옴 + 기다림');
      const hearts = await page.evaluate(() => [...document.querySelectorAll('#hearts .heart')].map(h => Math.round(h.getBoundingClientRect().width)));
      assert.ok(hearts.length === 5 && hearts.every(w => w >= 12), `하트 칸 ${hearts}`);
      assert.doesNotMatch(await page.textContent('#hud'), /[→✓★●○♥✕]/);
      // 새 판(HUD 다시 켜기)은 첫 HUD 값이 올 때 다시 그린다. 첫 판 목표는 30
      await page.evaluate(() => window.ui.showHud(true));
      assert.equal((await chip()).hidden, true);
      await update({ mission: { rescued: 0, goal: 30, done: false, waiting: false, need: 30 } });
      c = await chip();
      assert.deepEqual([c.hidden, c.main, c.cls.includes('waiting'), c.cls.includes('done')], [false, '0/30', false, false]);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// v0.20 랭크: 결과 머리 왼쪽의 큰 등급 도장(첫눈에 들어온다) · 점수(0에서 올라간다) · 최고 기록(전에는 X) · 구조 목표 · 항목 6개 막대 · 귀띔.
const RANK_PARTS_S = [{ id: 'rescue', label: '구조', max: 35, score: 32.3, note: '83명' }, { id: 'dawn', label: '새벽', max: 20, score: 20, note: '새벽 맞음' }, { id: 'gold', label: '금빛 귀환', max: 15, score: 15, note: '3번' }, { id: 'beacon', label: '등대', max: 10, score: 9, note: '불빛 27/30' }, { id: 'safe', label: '무사', max: 10, score: 8, note: '하트 1개 잃음' }, { id: 'growth', label: '성장', max: 10, score: 9.5, note: '진화 2 · 레벨 16' }];
const RANK_PARTS_C = [{ id: 'rescue', label: '구조', max: 35, score: 12.4, note: '32명' }, { id: 'dawn', label: '새벽', max: 20, score: 7.6, note: '3:48 버팀' }, { id: 'gold', label: '금빛 귀환', max: 15, score: 5, note: '1번' }, { id: 'beacon', label: '등대', max: 10, score: 6, note: '불빛 18/30' }, { id: 'safe', label: '무사', max: 10, score: 10, note: '하트 그대로' }, { id: 'growth', label: '성장', max: 10, score: 4.5, note: '진화 0 · 레벨 14' }];
for (const [width, height] of [[320, 568], [360, 740], [412, 915]]) {
  test(`${width}×${height} 하네스 결과 랭크(v0.20): 큰 등급 도장이 먼저 · 등급 제목 · 점수가 올라감 · 신기록·지난 최고 · 항목 6개 막대 · 다음 판 한 줄(S는 숨김), 동작 줄이기면 바로`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const show = (summary, result) => page.evaluate(({ s, r }) => window.ui.showResult(s, [], window.answers, null, { ...r, profile: window.makeProfile([]) }), { s: summary, r: result });
    const read = () => page.evaluate(() => {
      const t = sel => document.querySelector(sel)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
      return {
        grade: document.querySelector('#rank-stamp')?.dataset.grade || null, stamp: [t('.rs-cap'), t('.rs-grade'), t('.rs-score')], stampLabel: document.querySelector('#rank-stamp')?.getAttribute('aria-label') || null, sparks: document.querySelectorAll('#rank-stamp .rs-spark').length, cls: document.querySelector('.result-screen').className,
        title: t('#result-title'), outcome: t('#result-outcome'),
        score: t('#rank-score'), best: t('#rank-new'), before: t('#rank-before'), hint: t('#rank-hint'), goal: t('.rank-goal'), goalMet: Boolean(document.querySelector('.rank-goal.met')),
        parts: [...document.querySelectorAll('#rank-parts .rk-part')].map(el => [el.dataset.part, el.querySelector('.rk-label').textContent.trim(), el.querySelector('.rk-score').textContent.replace(/\s+/g, ''), el.querySelector('.rk-note')?.textContent.trim() || null, el.querySelector('.rk-bar em').style.getPropertyValue('--w')]),
        partsLabel: document.querySelector('#rank-parts .rank-parts')?.getAttribute('aria-label') || null,
        rankLabel: t('#result-rank-label'), sigil: document.querySelectorAll('.result-sigil').length,
      };
    });
    try {
      const win = { ...RESULT_WIN.summary, banked: 83, mission: { rescued: 83, goal: 50, done: true }, rank: { grade: 'S', score: 94, parts: RANK_PARTS_S, goal: 50, rescued: 83, missionMet: true } };
      const winResult = { ...RESULT_WIN.result, found: { ...RESULT_WIN.result.found, rankRecord: true, rankBefore: { grade: 'A', score: 81 } } };
      await show(win, winResult);
      assert.ok(Number(await page.textContent('#rank-score')) < 94, '점수는 도장이 찍힌 뒤 0에서 올라간다');
      await page.waitForFunction(() => document.querySelector('#rank-score').textContent === '94', null, { timeout: 4000 });
      let r = await read();
      assert.deepEqual([r.grade, r.stamp, r.stampLabel, r.sparks, r.score], ['S', ['랭크', 'S', '94점'], '랭크 S, 94점', 3, '94']);
      assert.match(r.cls, /\bhas-rank rank-S\b/);
      assert.deepEqual([r.title, r.outcome], ['눈부신 새벽이야!', '새벽이 밝았어!'], '도장 옆 등급 제목, 어떻게 끝났나는 작은 줄');
      assert.deepEqual([r.best, r.before], ['신기록!', '지난 최고 A']);
      assert.deepEqual([r.goal, r.goalMet], ['구조 목표 83/50', true]);
      assert.deepEqual(r.parts, [['rescue', '구조', '32.3/35', '83명', '92%'], ['dawn', '새벽', '20/20', '새벽 맞음', '100%'], ['gold', '금빛 귀환', '15/15', '3번', '100%'], ['beacon', '등대', '9/10', '불빛 27/30', '90%'], ['safe', '무사', '8/10', '하트 1개 잃음', '80%'], ['growth', '성장', '9.5/10', '진화 2 · 레벨 16', '95%']]);
      assert.equal(r.hint, null, 'S면 다음 판 한 줄을 숨긴다');
      assert.equal(r.partsLabel, '구조 32.3/35 · 83명, 새벽 20/20 · 새벽 맞음, 금빛 귀환 15/15 · 3번, 등대 9/10 · 불빛 27/30, 무사 8/10 · 하트 1개 잃음, 성장 9.5/10 · 진화 2 · 레벨 16');
      assert.equal(r.rankLabel, '랭크 S, 94점. 신기록! 지난 최고 A.');
      assert.equal(r.sigil, 1, '어떻게 끝났나 줄의 작은 그림');
      // 첫눈에: 도장이 화면 위쪽(30% 안), 제목 글자보다 크고 그 왼쪽, 항목 막대는 그 아래, 다시 하기 단추는 첫 화면 안
      const [stamp, title, partsBox, again] = await rects(page, ['#rank-stamp', '#result-title', '#rank-parts', '#char-go .char-go']);
      const sizes = await page.evaluate(() => [parseFloat(getComputedStyle(document.querySelector('.rs-grade')).fontSize), parseFloat(getComputedStyle(document.querySelector('#result-title')).fontSize)]);
      const [titleBox] = await rects(page, ['#result-title']);
      assert.ok(Math.abs((titleBox.y + titleBox.h / 2) - (stamp.y + stamp.h / 2)) <= stamp.h, '등급 제목은 도장 옆');
      assert.ok(stamp.y >= -0.5 && stamp.bottom <= height * 0.3 && stamp.h >= 72 && stamp.w >= 72 && sizes[0] >= sizes[1] * 2, `도장 ${JSON.stringify([stamp, title, sizes])}`);
      assert.ok(stamp.right <= title.x + 0.5, '도장은 제목 왼쪽');
      assert.ok(partsBox.y >= stamp.bottom - 0.5 && partsBox.right <= width + 0.5, `항목은 도장 아래 ${JSON.stringify(partsBox)}`);
      assert.ok(again.bottom <= height + 0.5, `다시 하기 단추는 첫 화면 안 ${JSON.stringify(again)}`);
      assert.doesNotMatch(await page.textContent('.result-screen'), /[→✓★●○♥✕]/);
      assert.deepEqual(await overflowX(page), [], 'S 결과 가로 넘침');
      // C(진 판): 꼬리표 없음, 목표 못 채움, 귀띔은 가장 모자란 항목(금빛 귀환 5/15)
      const lose = { ...RESULT_LIGHTHOUSE.summary, banked: 32, mission: { rescued: 32, goal: 50, done: false }, rank: { grade: 'C', score: 46, parts: RANK_PARTS_C, goal: 50, rescued: 32, missionMet: false } };
      await show(lose, { ...RESULT_LIGHTHOUSE.result, found: { ...RESULT_LIGHTHOUSE.result.found, rankRecord: false, rankBefore: { grade: 'B', score: 64 } } });
      await page.waitForFunction(() => document.querySelector('#rank-score').textContent === '46', null, { timeout: 4000 });
      r = await read();
      assert.deepEqual([r.grade, r.sparks, r.best, r.before, r.goal, r.goalMet, r.rankLabel], ['C', 0, null, '지난 최고 B', '구조 목표 32/50', false, '랭크 C, 46점. 지난 최고 B.']);
      assert.deepEqual([r.title, r.outcome], ['아슬아슬했어!', '등대가 꺼졌어…']);
      assert.equal(r.hint, '다음 판 주민을 더 많이 데려와 맡겨 봐.', '잃은 점수가 가장 큰 항목(구조 −22.6)');
      assert.match(r.cls, /lose lighthouse has-rank rank-C/);
      assert.equal((await page.textContent('.result-defeat')).trim(), '빛갉이가 등대에 붙으면 먼저 떼어 내', '진 까닭 한 줄은 그대로');
      assert.deepEqual(await overflowX(page), [], 'C 결과 가로 넘침');
      // 동작 줄이기: 도장·막대·점수가 바로 제자리
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.evaluate(() => { window.cues.length = 0; });
      await show(win, winResult);
      assert.equal((await page.textContent('#rank-score')).trim(), '94', '동작 줄이기면 바로 점수');
      assert.deepEqual(await page.evaluate(() => window.cues), [{ type: 'rankReveal', grade: 'S' }], '동작 줄이기면 도장이 바로 놓이고 소리도 지금');
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('#rank-stamp')).opacity), '1');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('하네스 시작 화면(v0.20): 캐릭터 이름 옆에 최고 랭크 작은 도장(없으면 없음), 읽기 도우미에도 최고 랭크·점수', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory(null, 'weaver'), { characters: { pio: { runs: 4, clears: 2, fastestDawn: 291, bestLevel: 13, bestRank: 'S', bestScore: 92 }, daol: { runs: 1, clears: 0, fastestDawn: null, bestLevel: 8, bestRank: 'C', bestScore: 50 }, dodam: { runs: 0, clears: 0, fastestDawn: null, bestLevel: 0, bestRank: null, bestScore: 0 } } });
    const ranks = await page.$$eval('#char-tiles .char-tile', list => list.map(tile => [tile.id, tile.querySelector('.ct-rank')?.textContent.trim() || null, /grade-[SABCD]/.test(tile.querySelector('.ct-rank')?.className || '')]));
    assert.deepEqual(ranks, [['char-pio', 'S', true], ['char-daol', 'C', true], ['char-dodam', null, false]]);
    assert.match(await page.getAttribute('#char-pio', 'aria-label'), /최고 랭크 S, 92점$/);
    assert.doesNotMatch(await page.getAttribute('#char-dodam', 'aria-label'), /랭크/);
    assert.match((await page.textContent('#char-pio .ct-rec')).replace(/\s+/g, ' ').trim(), /^새벽 2번 ?최고 4:51$/, '기록 줄은 그대로');
    // 도장은 이름 바로 옆(같은 줄, 오른쪽), 칸 안에 들고 기록 줄을 가리지 않는다
    const box = await page.evaluate(() => [...document.querySelectorAll('.char-tile .ct-rank')].map(badge => {
      const tile = badge.closest('.char-tile').getBoundingClientRect();
      const b = badge.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(badge.parentElement.firstChild);
      const name = range.getBoundingClientRect();
      const rec = badge.closest('.char-tile').querySelector('.ct-rec').getBoundingClientRect();
      return { inside: b.left >= tile.left - 0.5 && b.right <= tile.right + 0.5, besideName: b.left >= name.right - 1 && b.left - name.right <= 8 && Math.abs((b.top + b.bottom) / 2 - (name.top + name.bottom) / 2) <= 4, overRec: b.bottom > rec.top && b.top < rec.bottom };
    }));
    assert.deepEqual(box, [{ inside: true, besideName: true, overRec: false }, { inside: true, besideName: true, overRec: false }]);
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// ───────── v0.20(M2) 한 판 더: 2탄 · 깊은 밤 · 시작 선물 · 도전 과제 · 캐릭터 정보 · 진동 ─────────
// 1탄 새벽 2번(2탄 열림), 1탄 깊은 밤 열림(최고 A), 도전 과제 3개(시작 선물 짚신·기름·누비옷 열림), 피오는 짚신을 골라 둠
const M2_PROFILE = {
  nights: { orchard: { runs: 3, clears: 2 }, ferry: { runs: 1, clears: 0 } },
  deep: { orchard: { runs: 1, clears: 1, bestRank: 'A', bestScore: 81 }, ferry: { runs: 0, clears: 0, bestRank: null, bestScore: 0 } },
  achievements: { firstDawn: true, firstEvo: true, noHit: true },
  startGift: { pio: 'boots', daol: null, dodam: null },
  totalRescued: 230,
  characters: { pio: { runs: 4, clears: 2, fastestDawn: 291, bestLevel: 13, bestRank: 'A', bestScore: 81 }, daol: { runs: 1, clears: 0, fastestDawn: null, bestLevel: 8 }, dodam: { runs: 0, clears: 0, fastestDawn: null, bestLevel: 0 } },
};
for (const [width, height] of [[320, 568], [360, 640], [412, 915]]) {
  test(`${width}×${height} 하네스 시작 화면(M2): 2탄 칸 고르기 · 깊은 밤 달 단추(최고 랭크) · 시작 선물 고르기 → onStart(밤, 경로, 실험, { difficulty }), 겹침·가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
    try {
      await showHarnessTitle(page, expHistory(null), M2_PROFILE);
      // 스테이지: 1탄이 골라져 있고 2탄은 눌리는 칸, 깊은 밤은 1탄만(최고 A)
      assert.deepEqual(await page.$$eval('#stage-row .stage-tile', l => l.map(el => [el.id, el.tagName, el.getAttribute('aria-pressed')])), [['stage-orchard', 'BUTTON', 'true'], ['stage-ferry', 'BUTTON', 'false']]);
      assert.equal(await page.locator('#deep-ferry').count(), 0, '2탄 깊은 밤은 2탄 새벽 뒤에');
      assert.equal(await page.getAttribute('#deep-orchard', 'aria-checked'), 'false');
      assert.equal(await page.getAttribute('#deep-orchard', 'aria-label'), '불씨 과수원 깊은 밤, 최고 랭크 A');
      assert.equal((await t('#deep-orchard .dp-rank')), 'A');
      assert.equal(await t('#start-btn .sb-sub'), '1탄 불씨 과수원', '2탄이 열리면 출발 단추에 밤 이름');
      // 시작 선물: 없음 + 열린 셋(짚신 · 기름 · 누비옷), 피오는 짚신(고른 칸만 이름을 펼친다)
      assert.deepEqual(await page.$$eval('#gift-row [data-gift]', l => l.map(b => [b.dataset.gift, b.getAttribute('aria-pressed')])), [['', 'false'], ['boots', 'true'], ['oil', 'false'], ['coat', 'false']]);
      assert.equal(await t('#gift-row .gift-chip.on'), '날쌘 짚신');
      assert.match(await page.getAttribute('#gift-row [data-gift="oil"]', 'aria-label'), /^시작 선물 등잔 기름\. .+/, '그림만 있는 칸도 읽기 도우미에 이름과 설명');
      const layout = async label => {
        const list = await rects(page, ['#char-pio', '#char-daol', '#char-dodam', '#gift-row', '#start-btn', '#char-info', '#stage-orchard', '#stage-ferry', '#codex-btn', '#achv-btn']);
        for (const r of list) assert.ok(!r.missing, `${label}: ${r.sel} 보임`);
        for (const r of list.filter(item => !['#gift-row'].includes(item.sel))) assert.ok(r.h >= 44 && r.w >= 44, `${label}: ${r.sel} 터치 크기 ${JSON.stringify(r)}`);
        assertLayout(list, width, height, label);
        const chips = await page.$$eval('#gift-row [data-gift], .deep-pill', l => l.map(el => { const r = el.getBoundingClientRect(); return { id: el.dataset.gift ?? el.id, w: r.width, h: r.height, right: r.right }; }));
        for (const c of chips) assert.ok(c.right <= width + 0.5, `${label}: ${c.id} 화면 안`);
        assert.deepEqual(await overflowX(page), [], `${label} 가로 넘침`);
      };
      await layout(`${width}×${height} M2 시작 화면`);
      // 선물 고르기: 누르면 onStartGift(캐릭터, id), "없음"은 null
      await page.click('#gift-row [data-gift="oil"]');
      assert.deepEqual(await calls(page), [['gift', 'pio', 'oil']]);
      assert.equal(await t('#gift-row .gift-chip.on'), '등잔 기름');
      await page.click('#gift-row [data-gift=""]');
      assert.deepEqual((await calls(page)).at(-1), ['gift', 'pio', null]);
      assert.equal(await page.getAttribute('#gift-row [data-gift=""]', 'aria-pressed'), 'true');
      // 2탄 칸 → 출발 단추가 2탄으로
      await page.click('#stage-ferry');
      assert.equal(await page.getAttribute('#stage-ferry', 'aria-pressed'), 'true');
      assert.equal(await page.getAttribute('#start-btn', 'data-night'), 'ferry');
      assert.equal(await t('#start-btn .sb-sub'), '2탄 안개 나루');
      // 1탄 깊은 밤 켜기 → 1탄이 함께 골라지고 칸·출발 단추가 보랏빛, 출발하면 { difficulty: 'deep' }
      await page.click('#deep-orchard');
      assert.equal(await page.getAttribute('#deep-orchard', 'aria-checked'), 'true');
      assert.equal(await page.getAttribute('#stage-orchard', 'aria-pressed'), 'true');
      assert.ok(await page.evaluate(() => document.querySelector('.stage-cell[data-night="orchard"]').classList.contains('deep')));
      assert.deepEqual(await page.$eval('#start-btn', b => [b.dataset.night, b.dataset.difficulty, b.classList.contains('deep')]), ['orchard', 'deep', true]);
      assert.equal(await t('#start-btn .sb-sub'), '1탄 불씨 과수원 · 깊은 밤');
      await layout(`${width}×${height} 깊은 밤`);
      // 다른 캐릭터로 바꿔도 밤·깊은 밤은 그대로(선물은 캐릭터마다)
      await page.click('#char-dodam');
      assert.deepEqual(await page.$eval('#start-btn', b => [b.dataset.night, b.dataset.difficulty]), ['orchard', 'deep']);
      assert.equal(await page.getAttribute('#gift-row [data-gift=""]', 'aria-pressed'), 'true', '도담은 고른 선물이 없다');
      await page.click('#char-pio');
      await clearCalls(page);
      await page.click('#start-btn');
      assert.deepEqual(await calls(page), [['start', 'orchard', 'title', undefined, { difficulty: 'deep' }]]);
      // 깊은 밤을 끄면 예전처럼 세 인자
      await showHarnessTitle(page, expHistory(null), M2_PROFILE);
      await page.click('#deep-orchard');
      await clearCalls(page);
      await page.click('#start-btn');
      assert.deepEqual(await calls(page), [['start', 'orchard', 'title', undefined]], '다시 누르면 꺼진다(마을을 오가도 기억)');
      assert.doesNotMatch(await page.textContent('#screen'), /[→✓★●○♥✕]/);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('하네스 도전 과제(M2): 시작 화면 트로피 단추 → 목록 20(달성 체크 · 진행 막대 · 보상 꼬리표) · Esc, 멈춤의 "도전" 탭, 결과의 달성 축하', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory(null), M2_PROFILE);
    assert.match((await page.textContent('#achv-btn')).replace(/\s+/g, ''), /^도전3\/20$/);
    assert.equal(await page.getAttribute('#achv-btn', 'aria-label'), '도전 과제 열기. 20개 중 3개 달성');
    await page.click('#achv-btn');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'achv');
    assert.equal(await page.evaluate(() => window.ui.codexOpen()), false, '도감과는 다른 판');
    const view = await page.evaluate(() => ({
      title: document.querySelector('#codex-title').textContent.trim(),
      sum: document.querySelector('#achv-sum').textContent.replace(/\s+/g, ' ').trim(),
      items: [...document.querySelectorAll('#achv-list .av-item')].map(li => [li.dataset.achv, li.classList.contains('done'), li.querySelector('.av-reward')?.textContent.trim() || '', li.querySelector('.av-progress small')?.textContent.trim() || null, li.querySelector('.av-bar em')?.style.width || null]),
    }));
    assert.equal(view.title, '도전 과제');
    assert.match(view.sum, /^3\/20 달성 ?시작 선물 3\/7$/);
    assert.equal(view.items.length, 20);
    assert.deepEqual(view.items.filter(i => i[1]).map(i => i[0]), ['firstDawn', 'firstEvo', 'noHit']);
    assert.deepEqual(view.items.find(i => i[0] === 'firstDawn').slice(2, 4), ['시작 선물: 날쌘 짚신', null]);
    assert.deepEqual(view.items.find(i => i[0] === 'owlGuard').slice(1, 3), [false, '칭호: 도둑 잡이']);
    assert.deepEqual(view.items.find(i => i[0] === 'rescued500').slice(3), ['230/500', '46%'], '누적 과제는 진행 막대');
    assert.match(view.items.find(i => i[0] === 'codexHalf')[3], /^\d+%\/50%$/, '도감 절반은 퍼센트');
    assert.match(await page.getAttribute('#achv-list [data-achv="noHit"]', 'aria-label'), /^무사 귀환\. 하트를 하나도 잃지 않고 새벽\. 달성\. 시작 선물: 솜 누비옷$/);
    assert.doesNotMatch(await page.textContent('#codex'), /[→✓★●○♥✕]/);
    assert.deepEqual(await overflowX(page), [], '도전 과제 판 가로 넘침');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'achv-btn');
    // 멈춤: [가방 | 도전 | 설정], 도전 탭은 같은 목록
    await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap()); window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }); });
    assert.deepEqual(await page.$$eval('.ps-tabs [role="tab"]', l => l.map(b => b.id)), ['tab-bag', 'tab-achv', 'tab-set']);
    await page.click('#tab-achv');
    assert.ok(await visible(page, '#pane-achv'));
    assert.ok(!(await visible(page, '#pane-bag')));
    assert.equal(await page.locator('#pane-achv .av-item').count(), 20);
    for (const sel of ['#resume-btn', '#restart-btn', '#quit-btn']) assert.ok(await visible(page, sel), `${sel} 도전 탭에서도 보인다`);
    // 설정 탭: 진동 스위치를 누르면 onToggle('vibrate', false)
    await page.click('#tab-set');
    await clearCalls(page);
    await page.click('[data-toggle="vibrate"]');
    assert.deepEqual(await calls(page), [['toggle', 'vibrate', false]]);
    assert.equal(await page.getAttribute('[data-toggle="vibrate"]', 'aria-checked'), 'false');
    // 결과: 새로 달성한 과제를 축하 띠로(보상: 시작 선물 해금 · 칭호)
    await page.evaluate(() => window.ui.showResult({ result: 'dawn', time: 300, banked: 62, character: 'pio', night: 'orchard', rank: { grade: 'A', score: 80, parts: [], goal: 50, rescued: 62, missionMet: true } }, [], {}, null, {
      profile: window.makeProfile([]),
      achievements: { newly: [{ id: 'firstDawn', name: '첫 새벽', line: '새벽을 처음 맞이하기', reward: { gift: 'boots' } }, { id: 'owlGuard', name: '도둑 잡이', line: '부엉이에게 한 명도 뺏기지 않고 새벽', reward: { title: '도둑 잡이' } }], done: 5, total: 20, gifts: ['boots'] },
    }));
    const fresh = await page.evaluate(() => ({
      head: document.querySelector('#achv-new-title').textContent.replace(/\s+/g, ' ').trim(),
      rows: [...document.querySelectorAll('#achv-new .an-item')].map(li => [li.querySelector('b').textContent, li.querySelector('.an-line').textContent, li.querySelector('.an-reward').textContent.trim(), li.querySelector('.an-reward').classList.contains('gift')]),
    }));
    assert.equal(fresh.head, '도전 과제 달성!5/20');
    // 소리: 도장이 종이에 닿는 순간(0.66초 뒤) 랭크 소리, 띠가 뜨는 순간(1.3초) 달성 소리 한 번
    assert.deepEqual(await page.evaluate(() => window.cues), [{ type: 'rankReveal', grade: 'A', delay: 0.66 }]);
    await page.waitForFunction(() => window.cues.length >= 2, null, { timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => window.cues[1]), { type: 'achievementUnlocked', count: 2 });
    assert.deepEqual(fresh.rows, [['첫 새벽', '새벽을 처음 맞이하기', '시작 선물 해금: 날쌘 짚신', true], ['도둑 잡이', '부엉이에게 한 명도 뺏기지 않고 새벽', '칭호: 도둑 잡이', false]]);
    const [stamp, achv, again] = await rects(page, ['#rank-stamp', '#achv-new', '#go-pio']);
    assert.ok(stamp.bottom <= again.y && again.bottom <= achv.y, '도장 → 다시 하기(늘 첫 화면) → 달성 축하 순서');
    assert.ok(achv.bottom <= 640.5, `달성 축하도 첫 화면 안 ${JSON.stringify(achv)}`);
    assert.deepEqual(await overflowX(page), [], '결과 가로 넘침');
    // 새로 달성한 것이 없으면 띠도 소리도 없다(랭크가 없는 옛 요약이면 랭크 소리도 없다)
    await page.evaluate(() => { window.cues.length = 0; window.ui.showResult({ result: 'fallen', time: 120, banked: 10, character: 'pio' }, [], {}, null, { profile: window.makeProfile([]), achievements: { newly: [], done: 5, total: 20, gifts: [] } }); });
    assert.equal(await page.locator('#achv-new').count(), 0);
    await page.waitForTimeout(1500);
    assert.deepEqual(await page.evaluate(() => window.cues), []);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('하네스 캐릭터 정보(M2): 정보(i) → 플레이 요령 · 무기 넷(설명 · 단계별 한 줄과 수치) · 진화와 짝 장비, 다올·도담은 움직이는 설명으로', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory(null), M2_PROFILE);
    await page.click('#char-pio');
    await page.click('#char-info');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'info:pio');
    const sheet = await page.evaluate(() => ({
      title: document.querySelector('#codex-title').textContent.trim(),
      tips: [...document.querySelectorAll('.info-tips li')].map(li => li.textContent.trim()),
      weapons: [...document.querySelectorAll('.iw-card')].map(card => ({
        id: card.dataset.item, name: card.querySelector('.iw-head b').textContent, start: Boolean(card.querySelector('.iw-start')),
        desc: Boolean(card.querySelector('.iw-desc')), levels: card.querySelectorAll('.iw-levels li').length,
        evo: card.querySelector('.iw-evo-head b')?.textContent || null, pair: card.querySelector('.iw-pair b')?.textContent || null,
      })),
      intro: Boolean(document.querySelector('#info-intro')),
    }));
    assert.equal(sheet.title, '피오 정보');
    assert.ok(sheet.tips.length >= 1, '플레이 요령');
    assert.deepEqual(sheet.weapons.map(w => [w.id, w.start, w.levels]), [['split', true, 3], ['firefly', false, 3], ['orbit', false, 3], ['meteor', false, 3]]);
    assert.deepEqual(sheet.weapons.map(w => w.evo), ['별가루 부채', '도깨비 반딧불', '햇무리', '유성우']);
    assert.ok(sheet.weapons.every(w => w.pair), '진화마다 짝 장비');
    assert.equal(sheet.intro, false, '피오는 움직이는 설명 카드가 없다');
    assert.doesNotMatch(await page.textContent('#codex'), /[→✓★●○♥✕]/);
    assert.deepEqual(await overflowX(page), [], '정보 시트 가로 넘침');
    assert.ok(await page.evaluate(() => { const b = document.querySelector('#codex-body'); return getComputedStyle(b).overflowY === 'auto'; }), '길면 안에서 스크롤');
    await page.click('#codex-close');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'char-info');
    // 도담: 무기 넷(포탑부터) + 움직이는 설명 보기 → 설명 카드
    await page.click('#char-dodam');
    await page.click('#char-info');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'info:dodam');
    assert.deepEqual(await page.$$eval('.iw-card', l => l.map(c => c.dataset.item)), ['turret', 'mine', 'totem', 'scarecrow']);
    await page.click('#info-intro');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), 'builder');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// 아이콘 문법(v0.19 새 아이콘 포함): 서로 다르고, 선만 쓰고(fill 없음), 별명은 있는 그림을 가리킨다.
test('아이콘 문법: 모든 아이콘은 서로 다르고 선만 쓴다, 별명은 있는 그림을 가리킨다, 새 HUD·아이템 그림이 모두 있다', async () => {
  const { ICONS, UI_ICON_ALIAS, uiHasIcon } = await import('../src/ui/icons.js');
  const names = Object.keys(ICONS);
  assert.equal(new Set(names.map(name => ICONS[name])).size, names.length, '아이콘끼리 겹치지 않는다');
  for (const name of names) assert.doesNotMatch(ICONS[name], /fill="(?!none)/, `${name}: 선만 쓰는 아이콘 문법`);
  for (const [alias, target] of Object.entries(UI_ICON_ALIAS)) assert.ok(ICONS[target], `${alias} → ${target}`);
  for (const name of ['chest', 'crown', 'gnawer', 'mote', 'reroll', 'bag', 'check', 'cross', 'book', 'burr', 'moth', 'wideLight', 'longLine', 'tailLantern', 'blaze', 'evo-silk', 'evo-blaze']) assert.ok(uiHasIcon(name), `${name} 그림`);
});

// 통합: 실제 게임(main.js)에서 캐릭터 칸이 보이고, 출동 단추로 1탄에 나간다(나루가 열린 오너 프로필이어도 2탄은 준비 중).
for (const [width, height] of [[320, 568], ...EXP_SIZES]) {
  test(`${width}×${height} 통합 시작 화면(오너 프로필): 캐릭터 칸 셋 · 출동 단추 · 2탄(열림) · 도감 줄 · 도전 과제, 겹침·가로 넘침 없음`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    try {
      await withProfile(page, OWNER);
      for (const sel of ['#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#stage-ferry', '#codex-btn', '#achv-btn']) assert.ok(await visible(page, sel), `${sel} 보임`);
      assert.equal(await page.$eval('#stage-ferry', el => el.tagName), 'BUTTON', '금빛 도감 5/7이면 2탄이 열린 칸');
      const list = await rects(page, ['#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#stage-row', '#codex-btn', '#achv-btn']);
      for (const r of list.filter(item => item.sel !== '#stage-row')) assert.ok(r.h >= 44, `${r.sel} 높이 ${r.h}`);
      assertLayout(list, width, height, `통합 ${width}×${height}`);
      assert.equal(await page.getAttribute('#start-btn', 'data-night'), 'orchard', '나루가 열려도 처음 고른 밤은 1탄');
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('통합: 피오로 출동하면 실험 없는 과수원 판이 바로 시작되고, HUD에 실험 칩·"사격 없음"이 없다', async () => {
  const env = await open({ width: 390, height: 844 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    await page.click('#char-pio');
    await page.click('#start-btn');
    await page.waitForFunction(() => window.__afterlight.scene === 'night', null, { timeout: 5000 });
    const core = await page.evaluate(() => ({ night: window.__afterlight.state.night.id, experiment: window.__afterlight.state.experiment, character: window.__afterlight.hud().character, intro: document.querySelector('#exp-intro').hidden }));
    assert.deepEqual(core, { night: 'orchard', experiment: null, character: 'pio', intro: true });
    await page.evaluate(() => window.__afterlight.fastForward(0.2));
    assert.equal(await page.locator('#exp-chip, #nofire-chip, #exp-tags').count(), 0);
    // v0.20 구조 목표 칩: 실제 hud.mission(맡긴 수 / 목표)
    const mission = await page.evaluate(() => window.__afterlight.hud().mission);
    assert.ok(mission && mission.goal > 0, `hud.mission ${JSON.stringify(mission)}`);
    assert.ok(await visible(page, '#mission-chip'), '구조 목표 칩');
    assert.equal((await page.textContent('#mission-main')).replace(/\s+/g, ''), `${mission.rescued}/${mission.goal}`);
    assert.equal(await page.getAttribute('#mission-chip', 'aria-label'), `구조 ${mission.rescued}명, 목표 ${mission.goal}명`, '작가 §5.1 읽기 도우미');
    assertLayout(await rects(page, HUD_PARTS), 390, 844, '피오 HUD(구조 목표)');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('통합(M2): 2탄이 열린 오너 프로필에서 2탄 칸 → 출동하면 안개 나루 판이 시작되고 구조 목표 칩이 보인다', async () => {
  const env = await open({ width: 390, height: 844 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    await page.click('#char-pio');
    await page.click('#stage-ferry');
    assert.equal(await page.getAttribute('#start-btn', 'data-night'), 'ferry');
    await page.click('#start-btn');
    await page.waitForFunction(() => window.__afterlight.scene === 'night', null, { timeout: 5000 });
    await page.evaluate(() => window.__afterlight.fastForward(0.3));
    assert.equal(await page.evaluate(() => window.__afterlight.state.night.id), 'ferry');
    assert.ok(await visible(page, '#mission-chip'));
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('통합: 다올 칸 → 출동 → (처음이라) 설명 카드 → 출동이면 다올 판이 시작되고, HUD에 "사격 없음"이 없다', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    await page.click('#char-daol');
    await page.click('#start-btn');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__afterlight.scene), 'title', '설명 카드가 떠 있는 동안은 아직 마을');
    assert.ok(await visible(page, '#exp-intro'), '처음 하는 다올은 설명 카드부터');
    await page.click('#exp-intro-start');
    await page.waitForFunction(() => window.__afterlight.scene === 'night', null, { timeout: 5000 });
    assert.ok(await visible(page, '#hud'), 'HUD');
    assert.ok(!(await visible(page, '#exp-intro')), '판이 시작되면 설명 카드는 없다');
    const core = await page.evaluate(() => ({ experiment: window.__afterlight.state?.experiment ?? null, night: window.__afterlight.state.night.id, hud: window.__afterlight.hud()?.experiment ?? null }));
    assert.deepEqual(core, { experiment: 'weaver', night: 'orchard', hud: 'weaver' });
    await page.evaluate(() => window.__afterlight.fastForward(0.2));
    assert.equal(await page.locator('#exp-chip, #nofire-chip').count(), 0);
    assert.doesNotMatch(await page.textContent('#hud'), /사격 없음/);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// 도담: 칸 → 출동 → 설명 카드 → 도담 판(state.experiment builder, hud.character dodam). 판 중 레벨업 창에 무기 카드가 오면
// 종류 띠 "무기"와 단계 글(포탑은 1단계로 시작해 1→2단계, 새 무기는 "새 무기!")이 붙는다(일반 카드를 상한까지 채워 무기 카드만 남긴다).
test('통합: 도담 칸 → 출동 → 설명 카드 → 도담 판, 레벨업 무기 카드에 종류 띠·단계 글이 붙는다', async () => {
  const env = await open({ width: 390, height: 844 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    await page.click('#char-dodam');
    await page.click('#start-btn');
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__afterlight.scene), 'title');
    assert.equal((await page.textContent('#exp-intro-title')).trim(), '도담');
    await page.click('#exp-intro-start');
    await page.waitForFunction(() => window.__afterlight.scene === 'night', null, { timeout: 5000 });
    await page.evaluate(() => window.__afterlight.fastForward(0.5));
    const core = await page.evaluate(() => { const h = window.__afterlight.hud(); return { experiment: window.__afterlight.state.experiment, character: h.character }; });
    assert.deepEqual(core, { experiment: 'builder', character: 'dodam' });
    assert.equal(await page.locator('#exp-chip, #nofire-chip').count(), 0);
    assertLayout(await rects(page, HUD_PARTS), 390, 844, '도담 HUD');
    const offer = await page.evaluate(() => {
      const a = window.__afterlight;
      const s = a.state;
      for (const id of Object.keys(s.cards.owned)) if (!['turret', 'mine', 'totem'].includes(id)) s.cards.owned[id] = 9;
      s.cards.pendingLevels = 1;
      for (let i = 0; i < 40 && s.phase !== 'cards'; i++) a.fastForward(0.1);
      return (s.cards.offer || []).map(card => card.id);
    });
    assert.deepEqual([...offer].sort(), ['mine', 'totem', 'turret'], JSON.stringify(offer));
    await page.waitForSelector('#cards [data-card="turret"] .lc-lv');
    const plates = await page.$$eval('#cards [data-card]', list => Object.fromEntries(list.map(b => [b.dataset.card, [b.querySelector('.lc-tag')?.textContent.trim(), b.querySelector('.lc-lv')?.dataset.step]])));
    assert.deepEqual(plates, { turret: ['무기', '1-2'], mine: ['무기', 'new'], totem: ['무기', 'new'] }, '포탑은 1단계로 시작해 카드는 1→2단계');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('통합: B 판 연습 무리를 사람처럼 지나가 불씨가 준비되면 "손을 떼면 펑!"이 뜨고, 떼면 사라진다', async (t) => {
  const env = await open({ width: 390, height: 844 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    const started = await page.evaluate(() => { window.__afterlight.start({ experiment: 'graze', seed: 3 }); return window.__afterlight.state?.experiment || null; });
    if (started !== 'graze' || !('practice' in (await page.evaluate(() => window.__afterlight.hud())))) {
      t.diagnostic('코어에 v0.15 연습 무리 없음: 건너뜀');
      return;
    }
    // 입구 → 출구로 지나가고(입력 덮어쓰기 = 실제 이동 경로), 준비되면 멈춘다(손은 떼지 않는다)
    const ready = await page.evaluate(() => {
      const a = window.__afterlight;
      let stage = 0;
      for (let i = 0; i < 400; i++) {
        const s = a.state;
        const pr = s.practice;
        if (pr && pr.phase === 'ready') { a.setInput({ x: 0, y: 0 }); return { ok: true, hud: a.fastForward(0) }; }
        if (pr && pr.phase === 'show') {
          const tx = stage === 0 ? pr.ax : pr.bx;
          const ty = stage === 0 ? pr.ay : pr.by;
          const d = Math.hypot(tx - s.player.x, ty - s.player.y) || 1;
          if (d < 10) stage = 1;
          a.setInput({ x: (tx - s.player.x) / d, y: (ty - s.player.y) / d });
        } else a.setInput({ x: 0, y: 0 });
        a.fastForward(0.05);
      }
      return { ok: false, hud: a.hud() };
    });
    assert.ok(ready.ok, `연습 준비에 못 닿음 ${JSON.stringify(ready.hud?.practice)}`);
    assert.ok(await page.evaluate(() => document.querySelector('#lift-cue').classList.contains('on')), '"손을 떼면 펑!" 켜짐');
    await page.waitForTimeout(300);
    assert.ok(await visible(page, '#lift-cue'));
    assert.equal(await page.locator('#nofire-chip').count(), 0, '"사격 없음" 칩은 없다');
    // 떼기: 뗀 순간은 실제 프레임 루프가 한 걸음에 싣는다(fastForward는 싣지 않는다) → 불씨가 터지고 안내가 사라진다
    await page.evaluate(() => window.__afterlight.setInput({ x: 0, y: 0, released: true }));
    await page.waitForFunction(() => !document.querySelector('#lift-cue').classList.contains('on'), null, { timeout: 4000 });
    const after = await page.evaluate(() => ({ heat: window.__afterlight.hud().heat, releases: window.__afterlight.summary().experiment.releases }));
    assert.ok(after.releases >= 1, `떼기 1번 ${JSON.stringify(after)}`);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('통합: 디버그 start({ experiment: weaver })로 시작한 다올 판이 끝나면 결과(다올 다시 · 질문 5개 · 처치 몫)가 뜨고 답이 저장된다', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    assert.equal(await page.evaluate(() => { window.__afterlight.start({ experiment: 'weaver', night: 'orchard' }); return window.__afterlight.state?.experiment || null; }), 'weaver');
    const end = await forwardToEnd(page);
    assert.equal(end.scene, 'result', JSON.stringify(end));
    await page.waitForSelector('.result-screen', { timeout: 15000 });
    assert.ok(await visible(page, '#go-daol.again'), '다올 다시');
    assert.deepEqual(await page.$$eval('#char-go .char-go', list => list.map(b => b.id)), ['go-daol', 'go-pio', 'go-dodam']);
    assert.equal(await page.locator('.result-screen .question').count(), 5);
    assert.equal(await page.getAttribute('.result-screen .question:first-of-type', 'data-q'), 'v1');
    assert.equal(await page.locator('#face-card, .night-tile, #result-exp-stats').count(), 0);
    const byCause = await page.evaluate(() => window.__afterlight.summary().byCause);
    if (Object.values(byCause).some(n => n > 0)) assert.ok(await visible(page, '#result-share'), '처치 몫');
    // v0.20 랭크(실제 summary.rank): 등급 도장 · 항목 6개(코어의 이름 그대로) · 점수
    const rank = await page.evaluate(() => window.__afterlight.summary().rank);
    assert.ok(rank && ['S', 'A', 'B', 'C', 'D'].includes(rank.grade), `summary.rank ${JSON.stringify(rank)}`);
    assert.equal(await page.getAttribute('#rank-stamp', 'data-grade'), rank.grade);
    assert.deepEqual(await page.$$eval('#rank-parts .rk-label', list => list.map(el => el.textContent.trim())), rank.parts.map(part => part.label));
    await page.waitForFunction(score => document.querySelector('#rank-score')?.textContent === String(score), rank.score, { timeout: 4000 });
    const best = await page.evaluate(() => window.__afterlight.profile.characters.daol.bestRank);
    assert.equal(best, rank.grade, '처음 랭크는 최고 기록으로 저장(코어)');
    assert.ok(await visible(page, '#rank-new'), '처음 받은 랭크는 신기록!');
    assert.equal(await page.textContent('#result-title'), { S: '눈부신 새벽이야!', A: '멋지게 해냈어!', B: '잘 버텼어!', C: '아슬아슬했어!', D: '긴 밤이었어…' }[rank.grade]);
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    await page.click('#survey-toggle');
    await page.click('.question[data-q="x1"] [data-answer="yes"]');
    await page.click('.question[data-q="v3"] [data-answer="no"]');
    const saved = await page.evaluate(() => ({ mem: window.__afterlight.profile.history.at(-1).answers, disk: JSON.parse(localStorage.getItem('afterlight-lantern-v1')).history.at(-1).answers }));
    assert.deepEqual(saved.mem, { x1: true, v3: false });
    assert.deepEqual(saved.disk, { x1: true, v3: false }, '저장소에도');
    // 마을로 돌아가면 다올 칸에 최고 랭크 도장
    await page.evaluate(() => window.__afterlight.title());
    await page.waitForSelector('#char-daol');
    assert.equal((await page.textContent('#char-daol .ct-rank')).trim(), best);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// 도담 판을 끝까지(봇) → 결과: 단추는 도담 "다시" + 피오·다올, 처치 몫에 포탑(포탑 처치가 있으면).
test('통합: 디버그 start({ experiment: builder })로 시작한 도담 판이 끝나면 결과(도담 다시 + 피오·다올, 처치 몫에 포탑)가 뜬다', async () => {
  const env = await open({ width: 390, height: 844 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    assert.equal(await page.evaluate(() => { window.__afterlight.start({ experiment: 'builder', night: 'orchard', seed: 7 }); return window.__afterlight.state?.experiment || null; }), 'builder');
    const end = await forwardToEnd(page);
    assert.equal(end.scene, 'result', JSON.stringify(end));
    await page.waitForSelector('.result-screen.char-dodam', { timeout: 15000 });
    const summary = await page.evaluate(() => { const s = window.__afterlight.summary(); return { byCause: s.byCause, character: s.character }; });
    assert.equal(summary.character, 'dodam');
    assert.deepEqual(await page.$$eval('#char-go .char-go b', list => list.map(b => b.textContent.trim())), ['도담 다시', '피오', '다올']);
    if (summary.byCause.turret > 0) assert.match(await page.textContent('#result-share'), /포탑/);
    assert.equal(await page.getAttribute('.result-screen .question:first-of-type', 'data-q'), 'v1');
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});
