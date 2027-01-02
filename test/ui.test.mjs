// 브라우저 UI 테스트(헤드리스 Chromium). 실행: npm run build && node scripts/node20.mjs test/ui.test.mjs
// 브라우저 테스트는 입력 경로(포인터·setInput·autoplay·fastForward)만 쓴다. 상태 주입은 test/core(Node)에서만 한다.
// 주의: 헤드리스 결과는 실제 휴대폰 터치·성능·오디오를 증명하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { launch } from '../scripts/browser.mjs';

const ready = page => page.waitForFunction(() => window.__afterlight && document.querySelector('#start-btn'));

// v0.23: 처음 보는 것 카드(판을 멈춘다)는 기본으로 끈다(봇 · 테스트는 카드 없이 지금처럼 돈다, 지시서 §2). 카드를 보는 테스트만 { meet: true }
// v0.26: 줄거리(처음 켰을 때 시작 화면 위에 저절로 열린다)도 기본으로 끈다. 줄거리를 보는 테스트만 { story: true }
async function open(options = {}, { initScript = null, reset = true, meet = false, story = false } = {}) {
  const env = await launch(options);
  if (initScript) await env.page.addInitScript(initScript);
  await env.page.goto(env.url, { waitUntil: 'networkidle' });
  await ready(env.page);
  if (reset) await env.page.evaluate(() => window.__afterlight.resetProfile());
  if (!meet) await env.page.evaluate(() => window.__afterlight.setMeet(false));
  if (!story) await env.page.evaluate(() => window.__afterlight.setStory(false));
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

// 손을 뗀 채로 쓰러질 때까지(입력 없음). 레벨업 · 상자 창은 입력이 없으면 fastForward가 창 앞에서 멈추므로 그 한 걸음만 봇이 고르고 받는다
const FALL_JS = `for (let i = 0; i < 1800 && a.scene === 'night'; i++) {
  if (a.state.phase === 'cards' || a.state.phase === 'chest') { a.autoplay('balanced'); a.fastForward(1 / 60); a.autoplay(null); continue; }
  a.fastForward(1);
}`;
// 봇이 카드까지 고르며 판 끝(결과 화면)까지. v0.21: 10분 판(보스 9:00)에 새벽 조건(누리 + 구조 목표)이 있어 봇이 800초 안에
// 못 끝내기도 한다 → 그때는 손을 떼어 쓰러지게 한다(결과 화면 검사가 목적)
const forwardToEnd = page => page.evaluate(fall => {
  const a = window.__afterlight;
  a.autoplay('balanced');
  for (let i = 0; i < 800 && a.scene === 'night'; i++) a.fastForward(1);
  // 마지막 보스를 잡은 뒤에는 적이 없다(누리를 데려다주는 일만 남는다). 손을 떼면 쓰러질 수 없으니 봇이 마저 데려다준다
  for (let i = 0; i < 240 && a.scene === 'night' && a.state.boss && a.state.boss.state === 'dead'; i++) a.fastForward(1);
  a.autoplay(null);
  // eslint-disable-next-line no-new-func
  new Function('a', fall)(a);
  return { scene: a.scene, result: a.summary()?.result, time: a.summary()?.time };
}, FALL_JS);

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

// v0.21: 일어서기 표(#revive-mark) · 휴식 칩(#breath-chip)도 HUD 부품이다(보일 때만 겹침 검사에 든다)
// v0.22: 지금 맡기세요!(#boss-in, 휴식 자리) · 빛 강화 이름표(#infuse-chip)
// v0.23: 지금 할 일 줄(#objective, 위쪽 HUD 아래 고정 한 줄)
const HUD_PARTS = ['#hearts', '#guard-mark', '#revive-mark', '#dawn', '#deep-chip', '#line-pill', '#mission-chip', '#pause-btn', '#lh-chip', '#beacon', '#bag-strip', '#elites', '#midboss-row', '#boss-row', '#objective', '#hint', '#wave-banner', '#night-card', '#breath-chip', '#boss-in', '#infuse-chip'];
// 오너 프로필(브리핑): 튜토리얼을 마치고 금빛 도감 5/7, 장날을 봤다.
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
// settle: 조건이 맞으면 판은 세워 둔 채 이만큼(ms) 기다렸다가 HUD를 다시 그리고 읽는다. 배너는 실제 시간으로 사라지는데 빨리감기는 수십 배라,
// 몇 초 전의 배너가 지금 안내를 덮은 것처럼 보일 수 있다(실제 속도에서는 이미 끝난 배너)
const runUntil = (page, options) => page.evaluate(({ start, bot, until, limit, keepAlive, read, settle }) => {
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
      if (settle) {
        const end = performance.now() + settle;
        while (performance.now() < end) { /* 실제 시간 배너가 끝나기를 기다린다 */ }
        a.fastForward(0);
      }
      return { ok: true, hud, read: reader ? reader(hud, a.state) : null };
    }
  }
  a.autoplay(null);
  return { ok: false, hud: a.hud() };
}, { limit: 3000, keepAlive: false, read: null, settle: 0, ...options });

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
    assert.equal(await page.evaluate(() => window.__afterlight.hud().hint), null, 'v0.28: 같은 말을 두 자리에 띄우지 않는다');
    // v0.23 첫 판 안내 단계 글은 "지금 할 일" 줄(그 일을 할 때까지 남는다). 안내 줄(팁)과 자리가 다르다
    assert.ok(await visible(page, '#objective'), '지금 할 일 줄 보임');
    assert.match(await page.textContent('#objective'), /화면을 끌어서 움직이세요/);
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

test('첫 귀환 폭발 뒤 카드 셋이 아래쪽 창에 나란히 열리고, 고르면 닫히며 timeScale 1로 돌아온다', async () => {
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
    const buttons = await page.$$eval('#cards [data-card]', list => list.map(b => { const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height, w: r.width }; }));
    const [lh] = await rects(page, ['#lh-chip']);
    assert.ok(buttons.length >= 2, `카드 ${buttons.length}장`);
    // v0.30: 가로로 넓은 카드 셋을 위아래로 쌓는다. 위쪽 40%는 판이 보이고, HUD 첫 두 줄(하트·줄·레벨·새벽 바)은 덮지 않는다
    assert.ok(buttons[0].top >= height * 0.4, `첫 카드 윗변 ${buttons[0].top}: 화면 위쪽 40%는 판이 보인다`);
    for (const b of buttons) assert.ok(b.top >= lh.bottom && b.bottom <= height + 0.5 && b.h >= 84 && b.w >= 280, `카드 자리·크기 ${JSON.stringify(b)}`);
    for (let i = 1; i < buttons.length; i++) assert.ok(buttons[i].top >= buttons[i - 1].bottom + 6 && Math.abs(buttons[i].left - buttons[0].left) <= 1, '카드는 위에서 아래로');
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

test('한 판 완주 → 결과 화면(다시 출동·마을로·기록 복사) → 마을 → 나가면 캐릭터 고르기', async () => {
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
    // v0.21: 아래 단추 둘 = 마을로 · 다시 출동(방금 한 캐릭터). 다른 캐릭터는 마을을 지나 시작 화면에서. 밤 고르기·옛 도감 줄은 없다.
    assert.ok(await visible(page, '#go-pio.again'), '다시 출동');
    // v0.33 과수원 1단계를 깼으면 길의 다음 칸(갯마을 1단계)으로 단추가 바로 이어진다
    assert.match(await page.textContent('#go-pio'), end.result === 'dawn' ? /갯마을 1단계/ : /다시 출동/);
    assert.ok(await visible(page, '#village-btn'), '마을로');
    assert.equal(await page.locator('#go-daol, #go-dodam').count(), 0, '다른 캐릭터 단추는 결과에 없다');
    const nextNight = end.result === 'dawn' ? 'shore' : 'orchard';
    assert.equal(await page.getAttribute('#go-pio', 'data-night'), nextNight);
    assert.equal(await page.locator('#face-card, #night-tile, #night-locked, .result-codex, #again-btn').count(), 0, '밤 고르기·옛 도감 줄 없음');
    // v0.28: 맨 위 제목은 어떻게 끝났나 한마디, 등급은 도장이 말한다(등급을 풀어 쓴 말은 없다)
    assert.match(await page.textContent('#result-title'), end.result === 'dawn' ? /^\s*클리어!\s*$/ : /^\s*(쓰러졌습니다|등대가 꺼졌습니다)\s*$/);
    assert.equal(await page.locator('#rank-title, #rank-hint').count(), 0);
    assert.equal(await page.getAttribute('#rank-stamp', 'data-grade'), await page.evaluate(() => window.__afterlight.summary().rank.grade));
    assert.equal(await page.locator('.result-screen .question, #survey-toggle').count(), 0, 'v0.37 테스트 질문은 묻지 않는다');
    assert.doesNotMatch(await page.textContent('.result-screen'), /껍데기|망태/);
    assert.ok(await visible(page, '#copy-btn'), '판 기록 복사 단추');
    const saved = await page.evaluate(() => {
      const profile = JSON.parse(localStorage.getItem('afterlight-lantern-v1'));
      return { mem: window.__afterlight.profile.history.at(-1), disk: profile.history.at(-1), runs: profile.runs };
    });
    assert.equal(saved.mem.at, saved.disk.at, '저장소에도 기록');
    assert.equal(saved.runs, 1);
    await page.click('#copy-btn');
    await page.waitForTimeout(300);
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => null));
    const fallback = await page.evaluate(() => document.querySelector('#copy-text')?.value || null);
    const log = JSON.parse(clip || fallback);
    assert.equal(log.summary.result, end.result);
    assert.ok(Array.isArray(log.summary.bankLog) && log.summary.bankLog.length > 0, '로그에 맡기기 기록');
    assert.ok('frames' in log && 'quality' in log && 'deathCause' in log.summary && Array.isArray(log.summary.dropLog) && Array.isArray(log.summary.cards), '로그 필수 필드');
    // v0.22 기록 복사: 마지막 판 summary는 그대로, history는 짧은 꼴(at · char · result · time · act · rescued · kills · level · rank · shards · version · answers)
    assert.ok(Object.keys(log.history.at(-1)).every(key => ['at', 'char', 'result', 'time', 'act', 'rescued', 'kills', 'level', 'rank', 'shards', 'version', 'answers', 'step', 'embers'].includes(key)), JSON.stringify(log.history.at(-1)));
    assert.equal(log.history.at(-1).result, end.result);
    // v0.21 마을로 → 마을 화면(훈련장이 열려 있다) → 나가기 → 시작 화면
    await page.click('#village-btn');
    await page.waitForSelector('#village', { timeout: 3000 });
    assert.equal(await page.evaluate(() => window.__afterlight.scene), 'village');
    assert.equal(await page.getAttribute('#vtab-training', 'aria-selected'), 'true');
    assert.ok(await visible(page, '#train-list'), '첫 판 뒤 훈련장이 열려 있다');
    await page.click('#village-leave');
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__afterlight.scene), 'title');
    // 시작 화면: 캐릭터 세 칸(방금 한 피오가 골라져 있다) → "피오로 출발", 마을 단추, 단계 줄, 도감 줄 · 도전 과제
    assert.ok(await visible(page, '#char-pick'), '캐릭터 고르기');
    assert.ok(await visible(page, '#title-village'), '마을 단추');
    assert.equal(await page.getAttribute('#char-pio', 'aria-pressed'), 'true');
    assert.match(await page.getAttribute('#start-btn', 'aria-label'), /^피오로 .+ 1단계 출동$/);
    assert.equal(await page.getAttribute('#start-btn', 'data-night'), nextNight, '깼으면 다음 마을이 골라져 있다');
    // v0.33 길: 두 마을의 1단계를 모두 깨야 2단계가 열린다. 과수원만 깼으면 단계는 그대로 1단계, 갯마을이 열렸다
    assert.deepEqual(await page.$$eval('#step-row .step-node', l => l.map(b => [b.id, b.classList.contains('locked')])), [1, 2, 3, 4, 5].map(n => [`step-${n}`, n > 1]));
    assert.match((await page.textContent('#stage-orchard')).replace(/\s+/g, ' '), /과수원/);
    assert.equal(await page.$eval('#stage-shore', b => b.classList.contains('locked')), end.result !== 'dawn');
    assert.ok(await visible(page, '#codex-btn'), '도감 줄');
    assert.ok(await visible(page, '#achv-btn'), '도전 과제 단추');
    assert.equal(await page.locator('#title-codex, #night-tile, #night-locked, .face-card, #lab').count(), 0, '옛 밤 카드·도감 띠 없음');
    // v0.22 판 기록(실제 저장): 방금 판 한 줄 → 결과 화면을 그 기록으로 → 뒤로
    await page.click('#records-btn');
    assert.equal(await page.locator('#records-list .rec-row').count(), 1);
    assert.match(await page.getAttribute('#record-0', 'aria-label'), new RegExp(end.result === 'dawn' ? '클리어' : '실패'));
    // v0.23 결과 화면을 닫은 뒤에도 기록 화면에서 같은 글을 복사한다(판이 끝날 때 저장한 기록)
    assert.equal(await page.evaluate(() => window.__afterlight.runLogs().length), 1, '판 기록 저장');
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.click('#records-copy');
    await page.waitForTimeout(300);
    const later = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
    assert.equal(later.summary.result, end.result);
    assert.equal(later.summary.bankLog.length, log.summary.bankLog.length, '결과 화면 복사와 같은 판 요약');
    await page.click('#record-0');
    await page.waitForSelector('.result-screen.record');
    assert.match(await page.textContent('#result-title'), end.result === 'dawn' ? /^\s*클리어!\s*$/ : /^\s*(쓰러졌습니다|등대가 꺼졌습니다)\s*$/);
    await page.evaluate(() => navigator.clipboard.writeText(''));
    await page.click('#record-copy');
    await page.waitForTimeout(300);
    const one = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
    assert.deepEqual([one.summary.time, one.summary.result], [log.summary.time, log.summary.result], '이 판 기록 복사');
    await page.click('#record-back');
    assert.ok(await visible(page, '#records-list'));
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
    await page.click('#village-btn');
    assert.equal(await page.evaluate(() => window.__afterlight.profile.runs), 1, '메모리 저장으로 판 사이 기억 유지');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('첫 판 안내 다시 하기(v0.22 PM): 튜토리얼을 마친 저장에서 설명서 → 다시 하기 → 피오 첫 판(사건 없음 · 첫 판 안내), 저장의 튜토리얼 끝 표시와 판 수는 그대로', async () => {
  const env = await open();
  const { page } = env;
  try {
    await withProfile(page, { ...OWNER, char: 'daol' });
    await page.click('#manual-btn');
    await page.click('#manual-replay');
    await page.waitForFunction(() => window.__afterlight.state && window.__afterlight.state.phase !== 'ended');
    const got = await page.evaluate(() => {
      const s = window.__afterlight.state;
      return { firstNight: s.firstNight, night: s.night.id, event: s.options.event, experiment: s.experiment, done: window.__afterlight.profile.tutorialDone, runs: window.__afterlight.profile.runs, codexHidden: document.querySelector('#codex')?.hidden ?? true };
    });
    assert.equal(got.firstNight, true);
    assert.equal(got.night, 'orchard');
    assert.equal(got.event, null);
    assert.equal(got.experiment, null, '피오 판(다올을 골라 두었어도)');
    assert.equal(got.done, true);
    assert.equal(got.runs, 2);
    assert.equal(got.codexHidden, true, '설명서는 닫혔다');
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
      // 보스 막대가 뜬 HUD. v0.22: 장수풍뎅이는 3막에서만 온다(1 · 2막 보스를 쓰러뜨려야 막이 넘어가고, 시간 건너뛰기로는 안 온다).
      // 테스트 도우미 toBoss가 1 · 2막 보스를 쓰러뜨려 넘기고(사이의 창은 첫 카드) 3막에서 장수풍뎅이를 부른다
      const boss = await page.evaluate(() => {
        const a = window.__afterlight;
        a.autoplay(null);
        const done = a.debug.toBoss();
        return { scene: a.scene, t: a.state.t, act: a.state.act, phase: a.state.phase, done, bossHp: a.hud()?.bossHp ?? null, bossType: a.hud()?.bossType ?? null };
      });
      assert.equal(boss.scene, 'night', `보스까지 판이 이어진다 ${JSON.stringify(boss)}`);
      assert.ok(boss.bossHp > 0 && boss.bossType === 'beetle' && boss.act === 3 && boss.phase === 'playing', `보스 등장 ${JSON.stringify(boss)}`);
      await page.waitForTimeout(300);
      assert.ok(await visible(page, '#boss-row'), '보스 막대');
      assertLayout(await rects(page, HUD_PARTS), width, height, '보스');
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
  test(`${width}×${height}: 황금 카드 창(debug.offerGold)은 카드 셋(이름 있는 주민의 선물 하나 + 두 단계씩)으로 아래쪽에 열리고, 숫자키로 고르면 닫힌다`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    try {
      await page.evaluate(() => window.__afterlight.start({ firstNight: false, event: 'market', seed: 5 }));
      await page.waitForSelector('#cards.kit-start .kc-card', { timeout: 8000 });
      await page.evaluate(() => window.__afterlight.card(0));
      await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
      const ids = await page.evaluate(() => window.__afterlight.debug.offerGold(['bori']));
      assert.ok(Array.isArray(ids) && ids.length === 3, `황금 카드 ${JSON.stringify(ids)}`);
      assert.ok(ids.includes('gold:bread'), `보리와 함께 온 황금 창에는 잔칫상 ${JSON.stringify(ids)}`);
      await page.waitForTimeout(700);
      assert.ok(await visible(page, '#cards.kit-gold'), '황금 창 보임');
      assert.equal((await page.textContent('#cards .kc-title')).trim(), '황금 카드');
      assert.equal(await page.evaluate(() => window.__afterlight.hud().offerGold), true);
      const cards = await page.$$eval('#cards [data-card]', list => list.map(b => {
        const r = b.getBoundingClientRect();
        const pips = [...b.querySelectorAll('.kc-pips i')];
        return { id: b.dataset.card, cat: b.dataset.cat, gold: b.classList.contains('gold'), tag: b.querySelector('.kc-tag')?.textContent.trim() || '', fresh: pips.filter(i => i.classList.contains('new')).length, top: r.top, bottom: r.bottom, w: r.width, h: r.height };
      }));
      assert.equal(cards.length, 3);
      for (const card of cards) {
        assert.ok(card.gold, `${card.id} 금테`);
        assert.ok(card.top >= height * 0.35 - 0.5 && card.bottom <= height + 0.5, `${card.id} 아래쪽 창 ${card.top}~${card.bottom}`);
        assert.ok(card.w >= width - 40 && card.h >= 84, `${card.id} 크기 ${card.w}×${card.h}`);
        if (card.id.startsWith('gold:')) assert.equal(card.tag, '선물', `${card.id} 띠 ${card.tag}`);
        else assert.equal(card.fresh, 2, `${card.id}: 두 단계씩 오른다`);
      }
      const cardSelectors = cards.map((_, i) => `#cards [data-card]:nth-of-type(${i + 1})`);
      assertLayout(await rects(page, [...HUD_PARTS, '.kc-title', ...cardSelectors]), width, height, '황금 창');
      assert.deepEqual(await overflowX(page), [], '황금 창 가로 넘침');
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

test('황금 카드 창은 기다리던 레벨 업 창 하나를 대신하고, 더 쌓여 있으면 레벨 업 창이 이어서 열린다(v0.28: 창이 잇달아 뜨지 않게)', async () => {
  const env = await open();
  const { page } = env;
  const opened = waiting => page.evaluate(n => {
    const a = window.__afterlight;
    a.start({ firstNight: false, event: null, seed: 7 });
    a.autoplay(null);
    const s = a.state;
    s.draft.start = false; // 첫 무기 창은 건너뛴다
    a.debug.jump(0.2);
    s.cards.owned.swatter = 1;
    s.cards.pendingLevels = n;
    a.debug.offerGold(['dodam']);
    return [s.phase, s.cards.offerGold];
  }, waiting);
  try {
    assert.deepEqual(await opened(1), ['cards', true], '황금 창 먼저');
    await page.waitForSelector('#cards.kit-gold .kc-card', { timeout: 4000 });
    await page.evaluate(() => window.__afterlight.card(0));
    await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 4000 });
    assert.equal(await page.evaluate(() => window.__afterlight.state.cards.pendingLevels), 0, '기다리던 창 하나를 대신했다');
    assert.deepEqual(await opened(2), ['cards', true]);
    await page.waitForSelector('#cards.kit-gold .kc-card', { timeout: 4000 });
    await page.evaluate(() => window.__afterlight.card(0));
    await page.waitForSelector('#cards.kit-level .kc-card', { timeout: 6000 });
    const next = await page.evaluate(() => ({ gold: window.__afterlight.state.cards.offerGold, cls: document.querySelector('#cards').classList.contains('kit-gold') }));
    assert.deepEqual(next, { gold: false, cls: false }, '이어서 열린 창은 보통 창');
    assert.match((await page.textContent('#cards .kc-title')).trim(), /^레벨 (업|\d+)$/);
    await page.evaluate(() => window.__afterlight.card(0));
    await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 4000 });
    await page.waitForTimeout(400);
    assert.equal(await visible(page, '#cards'), false, '창 닫힘');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('360×640 HUD: 새벽 바 사건 "?"(hud.event.at, v0.22 막 막대 안) → 사건 아이콘, 화자 얼굴 팁, 줄 칩 금테와 "따라옴 N", 손주 카운터', async () => {
  const env = await open({ width: 360, height: 640 });
  const { page } = env;
  try {
    // v0.22 과수원은 막 막대(막 셋, 칸 끝에 그 막 보스)가 옛 새벽 바(채움 · 물결 · 우두머리 · 중간 보스 · 보스 표식)를 대신한다.
    // 사건 "?"는 막 막대 안에 작게: 사건 시각(hud.event.at, 판 시계 4:20 — 막과 상관없이 그 시각에 온다)이 올 것으로 보이는 막 칸.
    // 판 시작에는 2막 칸(1막 보스 2:50, 2막 시작은 명목 간격대로 3:40으로 본다 → 2막 칸 40/180 ≈ 22%)
    await page.evaluate(() => window.__afterlight.start({ firstNight: false, event: 'market', seed: 21 }));
    await page.waitForTimeout(250);
    const mark = await page.evaluate(() => {
      const el = document.querySelector('#dawn-event');
      const segs = [...document.querySelectorAll('#dawn-acts .dn-seg')];
      const box = node => node.getBoundingClientRect();
      const r = box(el);
      const center = r.left + r.width / 2;
      const s2 = segs[1] ? box(segs[1]) : null;
      return {
        acts: document.querySelector('#dawn').classList.contains('acts'),
        states: segs.map(node => node.className.replace('dn-seg ', '')),
        hidden: el.hidden, display: getComputedStyle(el).display, cls: el.className,
        seg: segs.findIndex(node => { const b = box(node); return center >= b.left && center <= b.right; }) + 1,
        frac: s2 ? (center - s2.left) / s2.width : null,
        mark: [r.left, r.right], bosses: segs.map(node => { const b = box(node.querySelector('.dn-boss')); return [b.left, b.right]; }),
        old: getComputedStyle(document.querySelector('#dawn-marks')).display,
        label: document.querySelector('#dawn').getAttribute('aria-label'),
      };
    });
    assert.ok(mark.acts, '과수원은 막 막대');
    assert.deepEqual(mark.states, ['now', 'later', 'later']);
    assert.equal(mark.old, 'none', '옛 표식(물결 · 우두머리 · 중간 보스)은 막 막대가 대신한다');
    assert.ok(!mark.hidden && mark.display !== 'none', `사건 표식은 막 막대 안에 보인다 ${JSON.stringify(mark)}`);
    assert.match(mark.cls, /\bmarket scheduled\b/);
    assert.equal(mark.seg, 2, `사건은 2막 칸 ${JSON.stringify(mark)}`);
    assert.ok(mark.frac > 0.1 && mark.frac < 0.45, `2막 칸 안 자리 ${mark.frac}`);
    assert.ok(mark.bosses.every(([l, r]) => mark.mark[1] <= l + 0.5 || mark.mark[0] >= r - 0.5), `칸 끝 보스 그림과 겹치지 않는다 ${JSON.stringify(mark)}`);
    assert.match(mark.label, /^1막, 보스까지 \d+%, 사건 예정$/, '읽기 도우미: 막 · 보스까지 · 사건');
    // 사건 예고: 표식이 북(장날)으로 뒤집히고, 팁 줄 앞에 진행자 랑의 얼굴(조건이 맞은 그 순간에 읽는다)
    const announce = await runUntil(page, {
      start: { firstNight: false, event: 'market', seed: 21 }, bot: 'lure', keepAlive: true,
      // v0.23 안내 줄은 고르기(2.2초)를 거쳐 뜬다. 바로 앞에 터진 대폭발 배너(3초)가 안내를 가리므로 배너가 끝나기를 기다렸다가 읽는다
      until: 'hud.phase === "playing" && hud.event && hud.event.stage === "announce" && hud.hint && hud.hintSpeaker === "rang"', settle: 3200,
      read: `({ cls: document.querySelector('#dawn-event').className, svg: Boolean(document.querySelector('#dawn-event svg')), display: getComputedStyle(document.querySelector('#dawn-event')).display, speech: document.querySelector('#hint').classList.contains('speech'), face: Boolean(document.querySelector('#hint .hint-face svg')), text: document.querySelector('#hint').textContent, label: document.querySelector('#dawn').getAttribute('aria-label') })`,
    });
    assert.ok(announce.ok, `장날 예고를 못 찾음 ${JSON.stringify(announce.hud && { t: announce.hud.t, hint: announce.hud.hint })}`);
    const tip = announce.read;
    assert.notEqual(tip.display, 'none', '예고: 막 막대 안 사건 표식');
    assert.match(tip.cls, /market (announce|active)/);
    assert.match(tip.label, /, 사건 장날( 진행 중)?$/, '읽기 도우미: 사건 이름');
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
    assert.match(chip.sub, /^\d+$/, '따라오는 적은 수만');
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
    assert.match(banner.text, /^대폭발( ×2)?주민 \d+/);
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
  test(`${width}×${height}: 결과(승리·쓰러짐)는 아래 단추 둘(마을로 · 다시 출동)이 첫 화면에 보이고, 가로로 넘치지 않으며, 마을을 나가면 캐릭터 고르기다`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    const check = async label => {
      await page.waitForSelector('.result-screen', { timeout: 30000 }); // v0.31: 깬 순간의 장면(3.7초)이 먼저 지나간다
      await page.waitForTimeout(300);
      const info = await page.evaluate(() => ({
        title: document.querySelector('#result-title')?.textContent.trim() || '',
        defeat: document.querySelector('.result-defeat')?.textContent.trim() || '',
        buttons: [...document.querySelectorAll('#char-go .char-go')].map(b => b.id),
      }));
      assert.ok(info.title.length > 0, `${label}: 제목`);
      assert.equal(info.buttons.length, 1, `${label}: 다시 출동 하나 ${JSON.stringify(info.buttons)}`);
      assert.deepEqual(await overflowX(page), [], `${label}: 가로 넘침`);
      // v0.21 아래 단추 둘(시트 아래에 붙어 있다)은 스크롤 없이 첫 화면에 보이고 엄지로 누를 만하다
      for (const b of await rects(page, [`#${info.buttons[0]}`, '#village-btn'])) {
        assert.ok(!b.missing && b.h >= 44 && b.bottom <= height + 0.5 && b.y >= 0, `${label}: ${b.sel} 터치 크기·위치 ${JSON.stringify(b)}`);
      }
      // 끝까지 내려도 단추 둘은 그대로 보인다
      await page.evaluate(() => { const s = document.querySelector('#result-scroll'); s.scrollTop = s.scrollHeight; });
      for (const b of await rects(page, ['#village-btn', `#${info.buttons[0]}`])) {
        assert.ok(!b.missing && b.h >= 44 && b.bottom <= height + 0.5, `${label}: ${b.sel} ${JSON.stringify(b)}`);
      }
      return info;
    };
    try {
      // 첫 판(튜토리얼): 유인 봇으로 끝까지
      // v0.21: 봇이 900초 안에 못 끝내면(10분 판 · 새벽 조건) 손을 떼어 쓰러지게 한다(FALL_JS)
      await page.evaluate(fall => { const a = window.__afterlight; a.start(); a.autoplay('lure'); for (let i = 0; i < 900 && a.scene === 'night'; i++) a.fastForward(1); a.autoplay(null); new Function('a', fall)(a); }, FALL_JS);
      await check('첫 판');
      // 둘째 판: 입력 없이 두면 쓰러진다(쓰러지면 원인별 힌트)
      // v0.21: 손을 뗀 채로도 레벨업 · 상자 창은 열린다(자동 사격 처치 · 막 선물): FALL_JS가 창만 봇이 한 걸음 안에서 고르고 받는다
      await page.evaluate(fall => { const a = window.__afterlight; a.title(); a.start(); new Function('a', fall)(a); }, FALL_JS);
      const result = await page.evaluate(() => window.__afterlight.summary()?.result);
      const second = await check(`둘째 판(${result})`);
      if (result === 'fallen') {
        assert.ok(second.defeat.length > 0, '쓰러지면 패배 힌트');
        assert.match(second.title, /^(쓰러졌습니다|등대가 꺼졌습니다)$/);
      }
      // v0.21 마을로 → 마을 화면(가로 넘침 없음, 아래 단추 줄은 화면 안) → 나가기 → 시작 화면: 캐릭터 세 칸 + 출발 단추
      await page.click('#village-btn');
      await page.waitForSelector('#village', { timeout: 3000 });
      await page.waitForTimeout(300);
      assert.deepEqual(await overflowX(page), [], '마을 화면 가로 넘침');
      const foot = await rects(page, ['#village-leave', '#vtab-training', '#vtab-forge', '#vtab-tower']);
      for (const r of foot) assert.ok(!r.missing && r.h >= 44 && r.bottom <= height + 0.5, `${r.sel} 엄지 자리 ${JSON.stringify(r)}`);
      assertLayout(foot, width, height, `${width}×${height} 마을 아래 줄`);
      await page.click('#village-leave');
      await page.waitForTimeout(400);
      assert.ok(await visible(page, '#start-btn.start-char'), '고른 캐릭터의 출동 단추');
      assert.equal(await page.locator('#char-tiles .char-tile').count(), 3);
      assert.deepEqual(await overflowX(page), [], '시작 화면 가로 넘침');
      const list = await rects(page, ['#title-village', '#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#stage-row', '#codex-btn', '#achv-btn']);
      for (const r of list) assert.ok(!r.missing && r.bottom <= height + 0.5, `${r.sel} 위치 ${JSON.stringify(r)}`);
      for (const r of list.filter(item => item.sel !== '#stage-row')) assert.ok(r.h >= 44, `${r.sel} 터치 크기 ${JSON.stringify(r)}`);
      assertLayout(list, width, height, `${width}×${height} 마을`);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// ── v0.19 순수 함수: 조사·캐릭터 기록·종류와 단계 글·처치 몫·도감 수·아이템 그림 ──
test('순수 함수(v0.19): 조사, 캐릭터 기록 줄, 종류·단계 글, 진화 짝, 처치 몫, 도감 수, 결과 제목', async () => {
  const { uiToward, uiCharRecordLines, uiCharRecord, uiResultTitle, uiRunBagParts, uiLastChar, uiStartData } = await import('../src/ui/result.js');
  const { uiCatOf, uiCatLabel, uiLevelInfo, uiCauseShare, uiFoundCounts, uiFoundLine, uiPairName, uiItemIconName, uiBagKey } = await import('../src/ui/bag.js');
  const { ITEMS, EVOLUTIONS } = await import('../src/core/items.js');
  const { ICONS, UI_ICON_ALIAS } = await import('../src/ui/icons.js');
  assert.deepEqual(['피오', '다올', '도담', '마을', '불씨 과수원'].map(uiToward), ['피오로', '다올로', '도담으로', '마을로', '불씨 과수원으로']);
  // 종류: cat이 먼저, 없으면 옛 kind·아이템 정의로
  assert.deepEqual([{ cat: 'gear' }, { kind: 'evolve', id: 'evo:tailLantern' }, { kind: 'goldGift', id: 'gold:bread' }, { id: 'echo' }, { id: 'rest' }, { id: 'wick', kind: 'wick' }, { id: 'turret', weapon: true }, { id: 'threadLong', experiment: 'thread' }].map(uiCatOf),
    ['gear', 'evolution', 'gift', 'lighthouse', 'instant', 'instant', 'weapon', 'weapon']);
  assert.equal(uiCatLabel('gift', { from: 'bori' }), '보리의 선물');
  assert.equal(uiCatLabel('instant'), '소모품', 'PM 결정: 즉시 아이템 띠는 "즉시"');
  // 단계 글: 새 무기·새 장비·새로 / N단계 → N+1단계 / 마지막은 "최대" / 한 번·선물은 없음 / 진화
  assert.equal(uiLevelInfo({ id: 'firefly', level: 1, isNew: true }).text, '새 무기');
  assert.equal(uiLevelInfo({ id: 'boots', level: 1 }).text, '새 장비');
  assert.equal(uiLevelInfo({ id: 'whistle', level: 1 }).text, '새로');
  const up = uiLevelInfo({ id: 'firefly', level: 2, max: 3 });
  assert.deepEqual([up.text, up.step, up.cls], ['1단계에서 2단계', '1-2', 'up']);
  assert.match(up.html, /^1<i class="ic-arrow"[^>]*><svg[^]*<\/svg><\/i>2단계$/, '화살표는 아이콘(글꼴에 →가 없다)');
  // v0.21: 무기는 5단계(ITEM_BY_ID.max). 3단계는 이제 최대가 아니다
  assert.equal(uiLevelInfo({ id: 'firefly', level: 3 }).cls, 'up', '3단계는 최대가 아니다(v0.21 5단계)');
  const top = uiLevelInfo({ id: 'firefly', level: 5 });
  assert.deepEqual([top.text, top.step, top.cls], ['4단계에서 5단계, 최대', '4-5', 'max'], 'max가 없으면 아이템 정의에서');
  assert.match(top.html, /5단계<b class="lv-top">최대<\/b>$/);
  for (const info of [up, top, uiLevelInfo({ id: 'boots', level: 1 })]) assert.doesNotMatch(info.html + info.text, /[→✓★●○♥✕]/, '글꼴에 없는 글자를 쓰지 않는다');
  assert.equal(uiLevelInfo({ id: 'rice', cat: 'instant' }), null);
  assert.equal(uiLevelInfo({ id: 'gold:bread', kind: 'goldGift' }), null);
  assert.equal(uiLevelInfo({ id: 'evo:split', cat: 'evolution' }).text, '진화');
  assert.equal(uiPairName({ evoFor: 'split' }), '빛탄');
  assert.equal(uiPairName({}), '');
  // 처치 몫: 원인 → 아이템(빛탄 = shot·star), 큰 순서, 0·모르는 원인은 "나머지"
  const share = uiCauseShare({ shot: 50, star: 10, firefly: 30, burst: 10, mystery: 0 });
  assert.deepEqual(share.map(row => [row.id, row.name, row.pct]), [['split', '빛탄', 60], ['firefly', '반딧불', 30], ['burst', '등대', 10]]);
  assert.deepEqual(uiCauseShare({ shot: 1, firefly: 1, orbit: 1, meteor: 1, cannon: 1, tail: 1 }, 4).map(row => row.name).slice(-1), ['기타']);
  assert.deepEqual(uiCauseShare({}), []);
  assert.deepEqual(uiCauseShare(null), []);
  // 아이템·진화 그림은 모두 제 그림이 있다(하트로 떨어지지 않음)
  for (const item of [...ITEMS, ...EVOLUTIONS]) {
    const name = uiItemIconName(item, item.cat);
    assert.ok(ICONS[name] || ICONS[UI_ICON_ALIAS[name]], `${item.id}: 그림 ${name}`);
    assert.notEqual(name, 'heart', `${item.id}: 하트로 떨어지지 않음`);
  }
  // 도감 수: 진화 222(v0.39 무기 37 × 속성 6) · 몬스터 35(과수원 15 · 바다 16 · 모든 마을 4) · 아이템 62(무기 37 · 전설 3 · 속성 6 · 장비와 마을 16, 한 번 쓰는 것 제외)
  const counts = uiFoundCounts({ found: { evolutions: { split: true }, fusions: { 'gong:flame': true }, monsters: { moth: true, beetle: true }, items: { split: true, rice: true } } });
  assert.deepEqual(counts, { evolutions: { lit: 1, total: 222 }, monsters: { lit: 2, total: 35 }, items: { lit: 1, total: 62 } });
  assert.equal(uiFoundLine(counts), '진화 1/222 · 몬스터 2/35 · 아이템 1/62');
  assert.deepEqual(uiFoundCounts(null).items, { lit: 0, total: 62 });
  // 캐릭터 기록 줄(시작 화면 칸)
  assert.deepEqual(uiCharRecordLines({ runs: 3, clears: 2, fastestDawn: 291 }), ['클리어 2번', '최고 4:51']);
  assert.deepEqual(uiCharRecordLines({ runs: 2, clears: 0, bestLevel: 9 }), ['2판', '최고 레벨 9']);
  assert.equal(uiCharRecordLines({ runs: 0 }), null);
  assert.equal(uiCharRecord({ characters: { daol: { runs: 0 } }, history: [{ experiment: 'weaver' }, { experiment: 'weaver' }] }, 'daol').runs, 2, '예전 판 기록도 센다');
  assert.equal(uiLastChar({ history: [{ experiment: null }, { experiment: 'builder' }] }), 'dodam');
  assert.equal(uiLastChar({ history: [] }), 'pio');
  assert.match(uiStartData('dodam', { history: [] }, 'title'), /data-experiment="builder" data-intro="1"/, '처음 하는 도담은 설명 카드부터');
  assert.doesNotMatch(uiStartData('pio', { history: [] }, 'title'), /data-experiment|data-intro/);
  assert.match(uiStartData('daol', { history: [{ experiment: 'weaver' }] }, 'retry'), /data-night="orchard" data-path="retry" data-char="daol" data-experiment="weaver"$/);
  // 결과 제목: 클리어 / 등대가 꺼졌다 / 쓰러졌다
  assert.equal(uiResultTitle({ result: 'dawn' }), '클리어!');
  assert.equal(uiResultTitle({ result: 'fallen', deathCause: 'lighthouse', character: 'pio' }), '등대가 꺼졌습니다');
  assert.equal(uiResultTitle({ result: 'fallen', character: 'daol', deathCause: 'moth' }), '쓰러졌습니다');
  // 진화 보상 한 줄: 이름만
  const { uiEvoSentence } = await import('../src/ui/bag.js');
  assert.equal(uiEvoSentence({ id: 'evo:firefly', name: '도깨비 반딧불' }), '도깨비 반딧불 진화');
  assert.equal(uiEvoSentence({ id: 'evo:split', name: '별가루 부채' }), '별가루 부채 진화');
  assert.equal(uiEvoSentence({ id: 'evo:turret', evo: { weapon: 'turret' }, name: '불새 포탑' }), '불새 포탑 진화');
  // 이번 판 가방: 한 번 아이템은 빼고, 종류 순서, 진화는 이름표로
  const bag = uiRunBagParts({ items: { flint: 1, split: 3, rice: 1, cannon: 2 }, evolutions: ['split'] });
  assert.deepEqual(bag.parts.map(part => [part.id, part.level, part.evolved]), [['split', 3, true], ['flint', 1, false], ['cannon', 2, false]]);
  assert.deepEqual(bag.evolutions.map(item => item.name), ['별가루 부채']);
  assert.deepEqual(uiRunBagParts({ weapons: { firefly: 2 } }).parts.map(part => part.id), ['firefly'], '옛 요약(weapons)도 받는다');
  assert.equal(uiBagKey({ weapons: [{ id: 'split', level: 2, evoReady: true }], gear: [] }), 'split:2r|//');
});

test('순수 함수(v0.20): 설명·수치 줄(빈칸 숨김), 읽어 주기 글, 캐릭터 최고 랭크, 결과 랭크 조각', async () => {
  const { uiTextOf, uiNumbers, uiSentences, uiCardMarkup } = await import('../src/ui/bag.js');
  const { uiCharRecord, uiCharTiles, uiResultMarkup, UI_RANK_GRADES, uiRankPartText } = await import('../src/ui/result.js');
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
  const P = (id, max, score, note = '') => ({ id, label: { rescue: '구조', dawn: '새벽', gold: '금빛 귀환', beacon: '등대', safe: '무사', growth: '성장' }[id], max, score, note });
  assert.deepEqual(UI_RANK_GRADES, ['S', 'A', 'B', 'C', 'D']);
  assert.equal(uiRankPartText(P('rescue', 35, 28, '72명')), '구조 28/35 · 72명', '작가 형식');
  assert.equal(uiRankPartText(P('growth', 10, 9.5, '레벨 16 · 진화 2')), '성장 9.5/10 · 레벨 16 · 진화 2');
  // 캐릭터 최고 랭크: 저장된 값만(모르는 글자는 없음), 칸에 작은 도장 + 읽기 도우미
  assert.equal(uiCharRecord({ characters: { pio: { runs: 2, bestRank: 'A', bestScore: 80 } }, history: [] }, 'pio').bestRank, 'A');
  assert.equal(uiCharRecord({ characters: { pio: { runs: 2, bestRank: 'Z' } }, history: [] }, 'pio').bestRank, null);
  const tiles = uiCharTiles({ characters: { pio: { runs: 3, clears: 1, fastestDawn: 300, bestRank: 'S', bestScore: 91 }, daol: { runs: 1 } }, history: [] }, 'pio');
  assert.match(tiles, /<span class="ct-name" aria-hidden="true">피오<b class="ct-rank grade-S">S<\/b><em>탄막<\/em><\/span>/, '이름 옆 작은 도장');
  assert.match(tiles, /aria-label="피오, [^"]*최고 랭크 S, 91점"/);
  assert.equal((tiles.match(/ct-rank/g) || []).length, 1, '랭크가 없는 캐릭터는 도장 없음');
  // 결과 랭크 조각: 도장 · 점수 · 최고 기록 · 항목 6개(v0.28: 등급 칭찬 말과 귀띔은 뺐다). 랭크가 없는 옛 요약은 예전 제목 그림
  const rank = { grade: 'B', score: 63, goal: 50, rescued: 40, missionMet: false, parts: [P('rescue', 35, 15.6), P('dawn', 20, 20), P('gold', 15, 10), P('beacon', 10, 8), P('safe', 10, 6), P('growth', 10, 3.5)] };
  const html = uiResultMarkup({ summary: { result: 'dawn', time: 300, banked: 40, character: 'pio', rank, mission: { rescued: 40, goal: 50, done: false } }, result: { found: { rankRecord: true, rankBefore: { grade: 'C', score: 50 } } } });
  assert.match(html, /id="rank-stamp" data-grade="B" role="img" aria-label="랭크 B, 63점"/);
  assert.match(html, /<span class="rs-cap" aria-hidden="true">랭크<\/span>/);
  assert.match(html, /<b class="rank-score" id="rank-score" data-score="63">63<\/b>점/);
  // 맨 위 제목(#result-title)은 어떻게 끝났나
  assert.doesNotMatch(html, /grade-title|rank-title|rank-hint/);
  assert.match(html, /<h2 id="result-title" tabindex="-1"><span class="gx" data-t="클리어!">클리어!<\/span><\/h2>/);
  assert.match(html, /<canvas class="rh-art" id="result-art" data-kind="win" data-char="pio"/, 'v0.29 머리 그림: 어떻게 끝났나 + 그 캐릭터');
  assert.match(html, /<i class="rb-star"><\/i>최고 기록/);
  assert.match(html, /<span class="rank-before" id="rank-before">지난 최고 C<\/span>/);
  assert.equal((html.match(/class="rk-part/g) || []).length, 6);
  assert.match(html, /<span class="rank-goal">구출 목표 40\/50<\/span>/);
  assert.ok(html.indexOf('id="result-title"') < html.indexOf('id="rank-stamp"'), 'v0.21: 얼마나 갔나(제목)가 먼저, 도장은 차례의 끝');
  assert.ok(html.indexOf('id="rank-parts"') < html.indexOf('id="char-go"') || !html.includes('id="char-go"'), '항목 막대가 캐릭터 단추보다 먼저');
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ''), /[→✓★●○♥✕]/);
  const old = uiResultMarkup({ summary: { result: 'dawn', time: 300, banked: 40, character: 'pio' }, result: {} });
  assert.doesNotMatch(old, /rank-stamp|rank-parts|rank-score/);
  assert.match(old, /id="result-art" data-kind="win"/);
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
  // 피오 가방: 빛탄 5(최대, 진화 준비: 부싯돌 있음) · 반딧불 2 · 회전 등불 0 · 별똥 1 / 부싯돌 1 · 가벼운 신 2 / 등대 포 1 / 꼬리 등불 1
  window.fakeItems = (late = false) => ({
    // v0.21 무기 5단계: 진화 준비·진화는 최대(5단계)에서
    weapons: late ? [it('split', 5, { evolved: true }), it('firefly', 5, { evoReady: true }), it('orbit', 1), it('meteor', 2)] : [it('split', 5, { evoReady: true }), it('firefly', 2), it('orbit', 0), it('meteor', 1)],
    gear: late ? [it('flint', 2), it('bottle', 1), it('boots', 2), it('bell', 1)] : [it('flint', 1), it('boots', 2)],
    lighthouse: [it('cannon', 1)],
    caravan: [it('tailLantern', 1)],
    gifts: late ? [{ id: 'gold:cannon', name: '쌍둥이 포', icon: 'gold-cannon', from: 'dodam', line: '등대 포 두 문' }] : [],
  });
  window.snap = (extra = {}) => ({
    phase: 'playing', t: 95, hearts: 4, maxHearts: 5, line: 3, lineN: 3, lineMax: 12, goldN: 8, level: 6, levelProgress: 0.4, nightProgress: 0.4,
    bossHp: null, hint: null, hintSpeaker: null, firstNight: false, event: null, crossings: null, following: 0, bossType: null,
    night: { id: 'orchard', name: '과수원 마을' }, character: 'pio', rerolls: 2,
    beacon: { hp: 24, maxHp: 30, low: false, gnawers: 0 }, items: window.fakeItems(), wave: null, midboss: null, elites: [],
    byCause: { shot: 120, firefly: 60, meteor: 20, burst: 40 },
    ...extra,
  });
`;

// 게임 없이 UI만 올린 페이지. window.calls에 핸들러 호출이 쌓인다.
// v0.40 알림 띠는 줄을 선다(저마다 적어도 1.3초): 그 글이 뜰 때까지 기다린다
const waitBand = (page, text) => page.waitForFunction(want => { const el = document.querySelector('#wave-banner'); return !el.hidden && el.textContent.trim() === want; }, text, { timeout: 8000 });

async function openHarness(options = {}) {
  const env = await launch(options);
  const { page } = env;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no"><link rel="stylesheet" href="/src/style.css"></head>
    <body><main id="app" class="app"></main><script type="module">
      import { createUI } from '/src/ui/ui.js';
      import { loadProfile } from '/src/save.js';
      import { ITEM_BY_ID, itemLine, EVOLUTION_BY_WEAPON } from '/src/core/items.js';
      import { buyTraining, buyWeapon, buyEvo, forgeWeapon } from '/src/growth.js';
      ${EXP_PROFILE_JS}
      window.calls = [];
      window.cues = [];
      // v0.21 마을: main.js처럼 사기·풀기는 성장 함수(growth.js)가 새 프로필을 돌려주고, 하네스는 그것을 지금 프로필로 둔다
      window.current = null;
      const growthCommit = (kind, args, r) => {
        if (r && r.ok) window.current = r.profile;
        window.calls.push([kind, ...args, Boolean(r && r.ok)]);
        return r;
      };
      const rawUI = createUI(document.getElementById('app'), {
        onStart: (...args) => window.calls.push(['start', ...args]),
        onQuit: () => window.calls.push(['quit']),
        onPause: () => window.calls.push(['pause']),
        onCard: id => window.calls.push(['card', id]),
        reroll: () => window.calls.push(['reroll']),
        claimChest: () => window.calls.push(['claim']),
        playCue: cue => window.cues.push(cue),
        onToggle: (...args) => window.calls.push(['toggle', ...args]),
        onTrain: id => growthCommit('train', [id], buyTraining(window.current, id)),
        onBuyWeapon: (char, id) => growthCommit('buy', [char, id], buyWeapon(window.current, char, id)),
        onBuyEvo: () => growthCommit('evo', [], buyEvo(window.current)),
        onForge: (char, id) => growthCommit('forge', [char, id], forgeWeapon(window.current, char, id)),
        onSeen: key => window.calls.push(['seen', key]),
        onVillage: open => window.calls.push(['village', open]),
        onReplayTutorial: () => window.calls.push(['replayTutorial']),
        onMeetDone: key => window.calls.push(['meetDone', key]),
        getLog: () => '{"harness":true}',
        onResume: () => window.calls.push(['resume']), onRestart() {},
      });
      // 화면에 넘긴 프로필을 지금 프로필로 기억한다(main.js의 profile 자리)
      window.ui = {
        ...rawUI,
        showTitle: p => { window.current = p; return rawUI.showTitle(p); },
        showVillage: p => { window.current = p; return rawUI.showVillage(p); },
        showResult: (s, l, v, r) => { if (r && r.profile) window.current = r.profile; return rawUI.showResult(s, l, v, r); },
      };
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
  test(`${width}×${height} 하네스 시작 화면(v0.19): 캐릭터 세 칸 → 고른 캐릭터의 출발 단추, 도감 줄, 44px 이상, 겹침·가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      await showHarnessTitle(page, expHistory(null, 'weaver'), { characters: { pio: { runs: 4, clears: 2, fastestDawn: 291, bestLevel: 13 }, daol: { runs: 1, clears: 0, fastestDawn: null, bestLevel: 8 }, dodam: { runs: 0, clears: 0, fastestDawn: null, bestLevel: 0 } } });
      assert.deepEqual(await page.$$eval('#char-tiles .char-tile', list => list.map(tile => tile.id)), ['char-pio', 'char-daol', 'char-dodam']);
      const text = sel => page.textContent(sel).then(t => t.replace(/\s+/g, ' ').trim());
      assert.match(await text('#char-pio'), /^피오 ?탄막 ?클리어 2번 ?최고 4:51$/, '피오 칸: 이름·방식·기록');
      assert.match(await text('#char-daol'), /^다올 ?근거리 ?1판 ?최고 레벨 8$/);
      assert.match(await text('#char-dodam'), /^도담 ?설치 ?아직 안 함$/, '안 해 본 캐릭터는 "아직 안 함"');
      assert.equal(await page.getAttribute('#char-daol', 'aria-pressed'), 'true', '마지막에 한 캐릭터(다올)가 골라져 있다');
      assert.match(await text('#start-btn'), /^과수원 1단계 출동$/, '단추가 어디로 가는지 말한다(오너 테스트 #15 "몰랐는데 내가2단계더라?")');
      assert.equal(await page.getAttribute('#start-btn', 'aria-label'), '다올로 과수원 1단계 출동');
      assert.deepEqual(await page.$eval('#start-btn', b => [b.dataset.night, b.dataset.path, b.dataset.experiment || null, b.dataset.intro || null]), ['orchard', 'title', 'weaver', null]);
      assert.match(await text('#char-desc'), /^다올 ?장판을 깔고 가까이서 벱니다$/);
      assert.match(await text('#char-title'), /^캐릭터$/);
      assert.ok(await visible(page, '#char-info'), '캐릭터 정보(i)');
      // v0.27 단계 고르기: 옛 새벽 기록(이 프로필은 밤 기록이 없다)만으로는 1단계부터. 잠긴 단계는 눌러도 골라지지 않는다
      assert.deepEqual(await page.$$eval('#step-row .step-node', l => l.map(b => [b.id, b.getAttribute('aria-pressed'), b.getAttribute('aria-disabled')])), [['step-1', 'true', null], ['step-2', 'false', 'true'], ['step-3', 'false', 'true'], ['step-4', 'false', 'true'], ['step-5', 'false', 'true']]);
      assert.match(await page.getAttribute('#step-2', 'aria-label'), /^2단계 폭풍우 치는 밤, 잠김\. 과수원 1단계를 먼저 클리어/);
      // v0.21 마을 단추(첫 판 뒤): 이름 · 가진 엽전, 새로 할 수 있는 게 없으면 점 없음
      assert.match(await text('#title-village'), /^마을 ?0$/);
      assert.equal(await page.locator('#title-village .vb-dot').count(), 0);
      assert.match(await text('#step-line'), /^1단계 맑은 밤/, '고른 단계의 이름');
      assert.equal(await page.locator('.deep-pill, #gift-row').count(), 0, '옛 깊은 밤 단추 · 옛 시작 선물 줄은 없다');
      assert.equal(await page.getAttribute('#start-shop', 'aria-label'), '시작 아이템 고르기', 'v0.32 시작 아이템은 엽전으로 산다');
      assert.match(await text('#codex-btn'), /^도감 ?0\/319$/, 'v0.29 단추에는 모은 수 하나만(진화 222 + 몬스터 35 + 아이템 62)');
      assert.match(await page.getAttribute('#codex-btn', 'aria-label'), /진화 ?0\/222.*몬스터 ?0\/35.*아이템 ?0\/62/, '읽기 도우미에는 갈래마다');
      assert.equal(await page.locator('#lab, #night-tile, #night-locked, #title-codex, .face-card, .records').count(), 0, '옛 밤 카드·도감 띠·기록 줄 없음(기록은 도감 안)');
      const list = await rects(page, ['#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#char-info', '#stage-row', '#codex-btn', '#achv-btn', '#title-village']);
      // 스테이지 줄은 누르는 곳이 아니다(알림판): 터치 크기 검사에서 뺀다
      for (const r of list.filter(item => item.sel !== '#stage-row')) assert.ok(!r.missing && r.h >= 44 && r.w >= 44, `${r.sel} 터치 크기 ${JSON.stringify(r)}`);
      assertLayout(list, width, height, `${width}×${height} 시작 화면`);
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      const [pio, , , start, , stage, codexRow, achv, villageRow] = list;
      assert.ok(pio.bottom <= stage.y && stage.bottom <= start.y && start.bottom <= villageRow.y, '칸 → 단계 → 출발 → 마을 · 도감 · 도전 줄');
      assert.ok(Math.abs(achv.y - codexRow.y) <= 1 && Math.abs(villageRow.y - codexRow.y) <= 1 && codexRow.x >= villageRow.right && achv.x >= codexRow.right, 'v0.29 맨 아랫줄: 마을 · 도감 · 도전');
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
    assert.match(await page.getAttribute('#start-btn', 'aria-label'), /^도담으로 .+ 출동$/);
    assert.equal(await page.getAttribute('#start-btn', 'data-intro'), '1', '처음 하는 도담');
    // 처음이면 출발 → 설명 카드 → "시작"(두 번 눌러도 한 번)
    await page.click('#start-btn');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), 'builder');
    assert.deepEqual(await calls(page), [], '설명 카드가 떠 있는 동안은 출발 전');
    assert.equal((await page.textContent('#exp-intro-title')).trim(), '도담');
    assert.match(await page.textContent('#exp-intro-line'), /걸어가면서도 포탑을 세우고/);
    assert.equal(await page.locator('#exp-intro-rule').count(), 0, 'v0.28: 글은 한 줄이면 된다');
    assert.equal((await page.textContent('#exp-intro-start')).trim(), '출동');
    assert.doesNotMatch(await page.textContent('#exp-intro'), /쏘지 않|사격 없음|탄막 대신/, '못 하는 것 대신 하는 것을 말한다');
    await page.evaluate(() => { const b = document.querySelector('#exp-intro-start'); b.click(); b.click(); });
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', 'builder', { step: 1 }]]);
    assert.equal(await page.evaluate(() => window.ui.introOpen()), null);
    // 한 번 해 본 뒤에는 설명 없이 바로. 고른 캐릭터는 마을을 오가도 그대로다
    await clearCalls(page);
    await showHarnessTitle(page, expHistory('builder'));
    assert.equal(await page.getAttribute('#char-dodam', 'aria-pressed'), 'true');
    await page.click('#start-btn');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), null);
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', 'builder', { step: 1 }]]);
    // 피오: 실험 없이 1탄
    await clearCalls(page);
    await showHarnessTitle(page, expHistory('builder'));
    await page.click('#char-pio');
    await page.click('#start-btn');
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', undefined, { step: 1 }]]);
    // 다올 정보(i) → 시트의 "움직이는 설명 보기" → 설명 카드. 뒤로·Esc는 닫기만(누른 단추로 포커스가 돌아간다). 설명 카드의 "시작"은 다올로 출발
    await clearCalls(page);
    await showHarnessTitle(page, expHistory('weaver'));
    await page.click('#char-daol');
    const openDaolIntro = async () => { await page.click('#char-info'); await page.click('#info-intro'); };
    await openDaolIntro();
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), null, '설명 카드로 넘어가면 시트는 닫힌다');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), 'weaver');
    assert.match(await page.textContent('#exp-intro-line'), /실/);
    assert.doesNotMatch(await page.textContent('#exp-intro'), /요[.\s]|!/);
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.ui.introOpen()), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'char-info');
    await openDaolIntro();
    await page.click('#exp-intro-back');
    assert.deepEqual(await calls(page), [], '닫기만 하면 출발하지 않는다');
    await openDaolIntro();
    await page.click('#exp-intro-start');
    assert.deepEqual(await calls(page), [['start', 'orchard', 'title', 'weaver', { step: 1 }]]);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('하네스 도감(v0.28): 도감 줄 → 진화 222칸(무기 37 × 속성 6, 만든 조합만 켜진다) · 아이템 62(못 얻은 것은 그림자) · 만난 몬스터와 규칙만 글로, 나머지는 칩으로, 닫기·Esc', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory(null), {
      records: { fastestDawn: 291, maxLine: 12, maxBurstKills: 40, goldReturns: 3, maxK: 20 },
      found: { fusions: { 'split:thunder': true, 'split:frost': true, 'top:blast': true }, monsters: { moth: true, gnawer: true }, items: { split: true, flint: true, top: true } },
    });
    assert.match((await page.textContent('#codex-btn')).replace(/\s+/g, ''), /^도감8\/319$/);
    await page.click('#codex-btn');
    assert.equal(await page.evaluate(() => window.ui.codexOpen()), true);
    const info = await page.evaluate(() => {
      const block = key => document.querySelector(`#codex [data-codex="${key}"]`);
      const lit = key => [...block(key).querySelectorAll('.cx-item.lit')];
      const rest = key => block(key).querySelector('.cx-rest');
      return {
        weapons: block('evolutions').querySelectorAll('.kx-row').length, seen: [...block('evolutions').querySelectorAll('.kx-row:not(.unseen)')].map(li => li.getAttribute('aria-label')),
        els: [...block('evolutions').querySelectorAll('.kx-row')].every(li => li.querySelectorAll('.kx-els > *').length === 6), on: block('evolutions').querySelectorAll('.kx-els > .on').length,
        items: block('items').querySelectorAll('.kb-tile').length, itemsOn: block('items').querySelectorAll('.kb-tile:not(.unseen)').length,
        mon: lit('monsters').map(el => [el.querySelector('.cx-text b').textContent.trim(), ...[...el.querySelectorAll('.cx-what, .cx-how')].map(x => x.textContent.trim())]),
        monRest: [...block('monsters').querySelectorAll('.kx-group')].map(box => { const left = box.querySelector('.cx-rest'); return [box.dataset.village, box.querySelector('.cx-char').textContent, left.querySelectorAll('i').length, left.getAttribute('aria-label')]; }),
        rules: lit('rules').map(el => [el.dataset.meet, el.querySelector('.cx-what').textContent.trim()]),
        ruleRest: rest('rules') && rest('rules').querySelectorAll('i').length,
        records: document.querySelector('#codex .records')?.textContent.replace(/\s+/g, ' ') || '', text: document.querySelector('#codex').innerText,
        scroll: (() => { const b = document.querySelector('#codex-body'); return b.scrollHeight > b.clientHeight; })(),
      };
    });
    assert.deepEqual([info.weapons, info.els, info.on, info.items, info.itemsOn], [37, true, 3, 62, 3]);
    assert.deepEqual([...info.seen].sort(), ['탄환, 진화 2/6', '풍차, 진화 1/6']);
    // 도감과 처음 보는 것 카드는 한 표(meetCards.js): 만난 몬스터는 그 카드의 글, 못 만난 것은 칩만
    const { uiMeetCard } = await import('../src/ui/meetCards.js');
    const words = id => { const c = uiMeetCard(id); return [c.name, c.what, c.how].filter(Boolean); };
    assert.deepEqual(info.mon, [words('moth'), words('gnawer')]);
    // v0.33 몬스터는 마을마다 묶는다: 못 본 수가 마을별로 보인다
    const { MONSTER_GROUPS, nightName } = await import('../src/save.js');
    assert.deepEqual(info.monRest, MONSTER_GROUPS.map(({ id, kinds }) => {
      const met = kinds.filter(kind => kind === 'moth' || kind === 'gnawer').length;
      return [id, `${id === 'any' ? '모든 마을' : nightName(id)} ${met}/${kinds.length}`, kinds.length - met, `못 본 것 ${kinds.length - met}`];
    }));
    // 규칙과 물건: 판을 해 봤으면 사람 · 맡기기 · 구조 목표, 금빛을 봤으면 대폭발. 나머지는 칩
    assert.deepEqual(info.rules, ['lost', 'bank', 'goal', 'gold'].map(id => [id, uiMeetCard(id).what]));
    assert.equal(info.ruleRest, 13); // v0.38 바다의 규칙 둘(등대 불빛 · 돌거북)이 들어 있다
    assert.match(info.records, /4:51 ?최단 클리어/);
    assert.match(info.records, /3번 ?최다 대폭발/);
    assert.match(info.records, /×40 ?최대 폭발/);
    assert.doesNotMatch(info.text, /[→✓★●○♥✕]|요\./);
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
      assert.ok(await visible(page, '#beacon'), '등대 체력 게이지');
      assert.match(await page.getAttribute('#beacon', 'aria-label'), /^등대 체력 24\/30$/);
      assert.equal(await page.evaluate(() => document.querySelector('#beacon-fill').style.width), '80%');
      assert.ok(!(await visible(page, '#beacon-gnaw')), '빛갉이가 없으면 딱지 없음');
      // 가방 줄: 무기 4칸(없는 회전 등불은 흐림, 빛탄은 진화 준비 맥박) + 장비 2칸 + 빈 칸 2
      assert.ok(await visible(page, '#bag-strip'));
      const strip = await page.evaluate(() => ({
        w: [...document.querySelectorAll('#bag-strip .bs-slot.w')].map(el => [el.dataset.item, el.classList.contains('none'), el.classList.contains('ready'), el.querySelectorAll('.bs-pips i.on').length]),
        g: [...document.querySelectorAll('#bag-strip .bs-slot.g')].map(el => el.dataset.item || 'empty'),
        label: document.querySelector('#bag-strip').getAttribute('aria-label'),
      }));
      assert.deepEqual(strip.w, [['split', false, true, 5], ['firefly', false, false, 2], ['orbit', true, false, 0], ['meteor', false, false, 1]]);
      assert.deepEqual(strip.g, ['flint', 'boots', 'empty', 'empty']);
      assert.match(strip.label, /^가방 열기\. 빛탄 5단계, 반딧불 2단계, 별똥별 1단계, 숫돌 1단계, 장화 2단계\. 진화 가능: 빛탄$/);
      assert.match(await page.getAttribute('#pause-btn', 'aria-label'), /^일시정지$/);
      const [bag] = await rects(page, ['#bag-strip']);
      assert.ok(bag.h >= 30, `가방 줄 높이 ${bag.h}`);
      assertLayout(await rects(page, HUD_PARTS), width, height, '가방 줄');
      // 가방 줄을 누르면 멈춤(가방 화면은 멈춤 화면이 연다)
      await page.click('#bag-strip');
      assert.deepEqual(await calls(page), [['pause']]);
      // 위험: 빨갛게 깜빡 + 빛갉이 3 딱지, 중간 보스 막대 + 우두머리 + 물결 예고(힌트는 물결이 뜬 동안 숨는다)
      // v0.27 우두머리 칩은 보스가 없을 때만(보스전에는 가방 · 우두머리 줄이 물러나 보스 막대만 남는다)
      await update({ t: 150, items: await page.evaluate(() => window.fakeItems(true)), elites: [{ kind: 'moth', hp: 0.5 }] });
      assert.ok(await visible(page, '#elites .elite-chip'), '우두머리 체력');
      assertLayout(await rects(page, HUD_PARTS), width, height, '우두머리');
      await update({ t: 172, beacon: { hp: 9, maxHp: 30, low: true, gnawers: 3 }, items: await page.evaluate(() => window.fakeItems(true)), midboss: { name: '왕밤송이', hp: 0.6, phase2: false }, elites: [{ kind: 'moth', hp: 0.5 }], wave: { index: 3, kind: 'stream', warning: true, active: false }, hint: '등대를 지켜!' });
      assert.ok(await page.evaluate(() => document.querySelector('#beacon').classList.contains('low')), '위험 표시');
      assert.equal((await page.textContent('#beacon-gnaw')).trim(), '3');
      assert.match(await page.getAttribute('#beacon', 'aria-label'), /^등대 체력 9\/30, 등대벌레 3마리, 위험$/);
      assert.ok(await visible(page, '#midboss-row'), '중간 보스 막대');
      assert.equal((await page.textContent('#midboss-name')).trim(), '왕밤송이');
      assert.equal(await page.evaluate(() => document.querySelector('#midboss-fill').style.width), '60%');
      assert.ok(!(await visible(page, '#elites')) && !(await visible(page, '#bag-strip')), '보스전에는 셋째 줄이 물러난다');
      assert.ok(await visible(page, '#wave-banner'), '물결 띠');
      assert.equal((await page.textContent('#wave-banner')).trim(), '나방 떼가 몰려옵니다!');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-danger')));
      assert.ok(!(await visible(page, '#hint')), '물결 띠가 뜬 동안 힌트는 숨는다');
      assert.equal(await page.locator('#bag-strip .bs-slot.evolved').count(), 1, '진화한 빛탄은 별 테');
      assert.equal(await page.locator('#bag-strip .bs-slot.ready').count(), 1, '반딧불 진화 준비');
      assertLayout(await rects(page, HUD_PARTS), width, height, '위험·중간 보스·물결');
      assert.deepEqual(await overflowX(page), [], 'HUD 가로 넘침');
      // v0.28 물결 띠는 이름만(어떻게 오는지는 화면이 보여 준다), 등대로 끌고 갈 물결(surge)은 청록 안내색. 물결이 시작되면 띠는 물러나고 힌트가 돌아온다
      await update({ wave: { index: 1, kind: 'ring', warning: true, active: false }, hint: '틈으로 빠져나가!' });
      assert.equal((await page.textContent('#wave-banner')).trim(), '나방 떼가 몰려옵니다!');
      await update({ wave: { index: 2, kind: 'surge', warning: true, active: false }, hint: '틈으로 빠져나가!' });
      assert.equal((await page.textContent('#wave-banner')).trim(), '나방 떼가 몰려옵니다!');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-info')));
      await update({ wave: { index: 2, kind: 'surge', warning: false, active: true }, hint: '등대로 끌고 가!', hintTone: 'info' });
      assert.ok(!(await visible(page, '#wave-banner')), '물결이 시작되면 띠 없음');
      assert.ok(await visible(page, '#hint'), '힌트가 돌아온다');
      assert.ok(await page.evaluate(() => document.querySelector('#hint').classList.contains('guide')), 'hud.hintTone info → 청록 안내');
      await update({ hint: '상자가 떨어졌어!', hintTone: 'gold' });
      assert.ok(await page.evaluate(() => document.querySelector('#hint').classList.contains('golden')), 'hud.hintTone gold → 금빛');
      // 사건 → 경고 띠(main.js가 ui.handleEvent로 넘긴다): 대장 이름 · 보스 처치는 조용히 · 등대 위험
      await page.evaluate(() => window.ui.handleEvent({ type: 'eliteSpawn', kind: 'burr', x: 10, y: 10 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '대장 밤송이 등장!');
      await page.evaluate(() => window.ui.handleEvent({ type: 'midbossKilled', x: 1, y: 1 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '대장 밤송이 등장!', 'v0.28: 보이는 일(보스 처치)은 띠로 다시 말하지 않는다');
      await page.evaluate(() => window.ui.handleEvent({ type: 'lighthouseLow' }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '등대가 위험합니다!');
      await page.evaluate(() => window.ui.handleEvent({ type: 'bankResult', count: 3 }));
      assert.equal((await page.textContent('#wave-banner')).trim(), '등대가 위험합니다!', '모르는 사건은 띠를 바꾸지 않는다');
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
    assert.equal((await page.textContent('#pause-title')).trim(), '일시정지');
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
        gearCount: t(document.querySelector('[data-group="gear"] .bag-count')), villageCount: [...document.querySelectorAll('[data-group="lighthouse"] .bag-count, [data-group="caravan"] .bag-count')].map(t),
        share: [...document.querySelectorAll('#bag-share .ks-row')].map(r => t(r.querySelector('.ks-name'))),
      };
    });
    assert.deepEqual(bag.groups, ['weapon', 'gear', 'lighthouse', 'caravan']);
    assert.match(bag.split, /빛탄.*진화 가능.*지금 ?굵은 빛탄 7갈래.*다음 ?최대.*진화 짝 ?숫돌 ?별가루 부채.*상자나 대폭발에서 진화/);
    assert.ok(bag.splitReady);
    assert.match(bag.firefly, /지금 ?반딧불 3마리, 더 자주.*다음 ?꿰뚫는 반딧불 4마리.*진화 짝 ?모래시계 ?아직 ?도깨비 반딧불/);
    assert.ok(bag.orbitNone);
    assert.match(bag.orbit, /회전 등불.*아직 없음.*얻으면 ?주변을 도는 등불 2개/);
    assert.match(bag.flint, /숫돌.*빛탄 진화 짝.*지금 ?공격력 \+10%.*다음 ?공격력 \+20%/);
    // 갖춤·화살표는 아이콘(글꼴에 ✓·→가 없다), 읽기 도우미에는 "갖춤 / 아직"
    const pairs = await page.evaluate(() => ['split', 'firefly'].map(id => { const p = document.querySelector(`#pane-bag .bg-item[data-item="${id}"] .bg-evo`); return [Boolean(p.querySelector('.ic-check svg')), Boolean(p.querySelector('.ic-arrow svg')), p.getAttribute('aria-label')]; }));
    assert.deepEqual(pairs, [[true, true, '진화 짝 숫돌, 갖춤. 진화하면 별가루 부채'], [false, true, '진화 짝 모래시계, 아직. 진화하면 도깨비 반딧불']]);
    assert.doesNotMatch(await page.textContent('#pane-bag'), /[→✓★●○♥✕]/, '글꼴에 없는 글자를 쓰지 않는다');
    assert.equal(bag.gearCount, '2/4');
    assert.deepEqual(bag.villageCount, ['주민과 합쳐 2/4종류'], 'v0.27 등대 · 구조대는 합쳐서 네 종류까지');
    assert.deepEqual(bag.share, ['빛탄', '반딧불', '등대', '별똥별']);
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
      items.weapons[0] = { ...items.weapons[0], evoDesc: '빛탄이 적을 꿰뚫고, 5번 맞힐 때마다 별가루가 흩어져요.' };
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
    assert.deepEqual(described.split, { desc: ['빛탄이 적을 꿰뚫고, 5번 맞힐 때마다 별가루가 흩어져요.'], nums: [] }, '진화한 무기는 진화 설명');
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
// 그림(v0.29 introArt.js, 캔버스)은 판 안 캐릭터가 움직이고, 동작 줄이기 설정이면 멈춘 한 장이 된다. 시작 화면의 "?"로 연다.
const introFrame = page => page.evaluate(() => {
  const c = document.querySelector('#exp-intro .xi-art');
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let hash = 0;
  let solid = 0;
  const seen = new Set();
  for (let i = 0; i < d.length; i += 52) {
    hash = (hash * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) >>> 0;
    solid += d[i + 3] === 255 ? 1 : 0;
    seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
  }
  return { hash, solid: solid / Math.ceil(d.length / 52), colors: seen.size };
});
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
        const first = await introFrame(page);
        const info = await page.evaluate(() => {
          const card = document.querySelector('.xi-card');
          const stage = document.querySelector('.xi-stage').getBoundingClientRect();
          return {
            scroll: card.scrollHeight - card.clientHeight,
            stage: { w: stage.width, h: stage.height },
            label: document.querySelector('.xi-stage').getAttribute('aria-label') || '',
          };
        });
        assert.ok(info.scroll <= 1, `${id}: 카드가 스크롤 없이 들어온다(${info.scroll}px)`);
        assert.ok(info.stage.w >= 200 && info.stage.h >= 120, `${id}: 그림 크기 ${JSON.stringify(info.stage)}`);
        await page.waitForTimeout(350);
        const later = await introFrame(page);
        assert.ok(first.solid > 0.999 && first.colors > 60, `${id}: 그림이 칸을 채운다 ${JSON.stringify(first)}`);
        assert.notEqual(first.hash, later.hash, `${id}: 그림이 움직인다`);
        assert.match(info.label, id === 'weaver' ? /실.*불탑니다/ : /포탑.*망치/, `${id}: 그림 설명 글`);
        const list = await rects(page, ['.xi-title', '.xi-stage', '#exp-intro-line', '#exp-intro-rule', '#exp-intro-back', '#exp-intro-start']);
        assertLayout(list, width, height, `${width}×${height} 설명 카드 ${id}`);
        const [back, go] = list.slice(-2);
        assert.ok(go.h >= 56 && go.w >= 150 && back.h >= 56 && back.w >= 80, `${id}: 버튼 크기 ${JSON.stringify([back, go])}`);
        assert.ok(go.bottom >= height * 0.75, `${id}: 출동 단추는 엄지가 닿는 아래쪽 ${go.bottom}`);
        assert.deepEqual(await overflowX(page), [], `${id}: 가로 넘침`);
        await page.click('#exp-intro-back');
      }
      // 동작 줄이기: 멈춘 한 장. 두 캐릭터의 그림은 서로 다르다
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const still = {};
      for (const id of ['weaver', 'builder']) {
        await openIntroFor(page, id);
        still[id] = await introFrame(page);
        await page.waitForTimeout(300);
        assert.equal((await introFrame(page)).hash, still[id].hash, `${id}: 정지 그림`);
        assert.ok(still[id].solid > 0.999 && still[id].colors > 60, `${id}: 정지 그림도 칸을 채운다 ${JSON.stringify(still[id])}`);
        await page.click('#exp-intro-back');
      }
      assert.notEqual(still.weaver.hash, still.builder.hash);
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
        night: { id: 'orchard', name: '과수원 마을' }, bossType: null, experiment: 'graze', autoFire: false,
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
      assert.equal((await page.textContent('#lift-cue')).trim(), '손을 떼면 폭발');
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
  { id: 'firefly', cat: 'weapon', name: '반딧불', icon: 'firefly', level: 3, max: 3, isNew: false, line: '반딧불 4마리, 꿰뚫기', now: '반딧불 3마리, 더 자주', desc: '적을 끝까지 쫓아가는 반딧불을 날려요.', nowDetail: '3마리 · 1.2초마다 · 피해 12', detail: '4마리 · 1.2초마다 · 피해 14 · 꿰뚫음' },
  { id: 'bottle', cat: 'gear', name: '반딧불 병', icon: 'bottle', level: 1, max: 3, isNew: true, line: '지속 시간 +15%', evoFor: 'firefly', desc: '무기 효과가 더 오래가요.', detail: '지속 시간 ×1.15', nowDetail: null },
  { id: 'rice', cat: 'instant', name: '주먹밥', icon: 'rice', line: '하트 2개 회복', desc: '먹으면 바로 하트를 채워요.' },
];
const OFFER_EVO = [
  { id: 'evo:split', cat: 'evolution', name: '별가루 부채', icon: 'evo-split', line: '빛탄이 꿰뚫고 별가루가 흩어짐', desc: null, evo: { weapon: 'split', gear: 'flint' } },
  { id: 'cannon', cat: 'lighthouse', name: '등대 포', icon: 'cannon', level: 2, max: 3, isNew: false, line: '더 자주 쏨', desc: null, detail: null, nowDetail: null },
  { id: 'whistle', cat: 'caravan', name: '호루라기', icon: 'whistle', level: 1, max: 2, isNew: true, line: '길 잃은 주민이 먼저 다가옴' },
];
for (const [width, height] of [[320, 568], [360, 640], [360, 740], [412, 915]]) {
  test(`${width}×${height} 하네스 카드(v0.20): 세로 넓은 카드 · 종류 띠 · 단계 변화 · 설명 · 수치(지금 → 고른 뒤) · 진화 짝, 빈 설명은 숨김, 다시 뽑기(N), 가로 넘침 없음`, async () => {
    const { icon } = await import('../src/ui/icons.js');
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
      assert.equal((await page.textContent('#cards .cards-title')).trim(), '레벨 업');
      let cards = await read();
      assert.deepEqual(cards.map(c => [c.cat, c.tag, c.name]), [['weapon', '무기', '반딧불'], ['gear', '장비', '반딧불 병'], ['instant', '소모품', '주먹밥']]);
      assert.deepEqual(cards.map(c => c.lv), ['2-3', 'new', ''], '단계 변화(즉시는 없음)');
      assert.deepEqual(cards.map(c => c.lvText), ['23단계최대', '새장비', ''], '"2→3단계 최대"(화살표는 아이콘)');
      assert.ok(cards[0].arrow, '화살표 아이콘');
      assert.match(cards[0].lvCls, /\bmax\b/);
      // 올리는 카드: 이번 단계 한 줄 + 수치(지금 → 고른 뒤). 설명은 자리를 비켜 준다(가방에서 본다)
      assert.deepEqual([cards[0].line, cards[0].segs, cards[0].numsArrow, cards[0].desc], ['반딧불 4마리, 꿰뚫기', ['3→4마리', '1.2초마다', '피해 12→14', '꿰뚫음'], true, null], '바뀐 숫자만 지금 → 고른 뒤');
      // 새 카드: 한 줄 + 고른 뒤 수치 + 설명
      assert.deepEqual([cards[1].line, cards[1].segs, cards[1].next, cards[1].desc], ['지속 시간 +15%', [], '지속 시간 ×1.15', '무기 효과가 더 오래가요.']);
      // 수치가 없으면 한 줄 + 설명
      assert.deepEqual([cards[2].line, cards[2].next, cards[2].desc], ['하트 2개 회복', null, '먹으면 바로 하트를 채워요.']);
      // 줄 순서: 이름 줄 → 한 줄 → 수치 → 설명
      assert.deepEqual(await page.$$eval('#cards [data-card="bottle"] .lc-body > *', l => l.map(el => el.className.split(' ')[0])), ['lc-head', 'lc-line', 'lc-nums', 'lc-desc', 'lc-pair']);
      for (const c of cards) assert.doesNotMatch(c.text, /[→✓★●○♥✕]/, `${c.id}: 글꼴에 없는 글자를 쓰지 않는다`);
      assert.match(cards[1].pair, width <= 340 ? /^반딧불 짝$/ : /^반딧불 진화 짝$/);
      assert.equal(cards[0].label, '1번 카드, 무기. 반딧불. 2단계에서 3단계, 최대. 반딧불 4마리, 꿰뚫기. 지금 3마리 · 1.2초마다 · 피해 12, 고르면 4마리 · 1.2초마다 · 피해 14 · 꿰뚫음');
      assert.equal(cards[1].label, '2번 카드, 장비. 반딧불 병. 새 장비. 지속 시간 +15%. 지속 시간 ×1.15. 무기 효과가 더 오래가요. 반딧불 진화 짝');
      assert.equal(cards[2].label, '3번 카드, 소모품. 주먹밥. 하트 2개 회복. 먹으면 바로 하트를 채워요.');
      assert.ok(cards[2].ticket, '즉시 카드는 표 모양');
      assert.match(cards[0].base, /polygon/, '무기 받침은 칼날 모양');
      const [lh] = await rects(page, ['#lh-chip']);
      for (const [k, c] of cards.entries()) {
        assert.deepEqual(c.d, paths(icon(OFFER_MIXED[k].icon)), `${c.id}: 제 그림`);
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
      assert.deepEqual(cards.map(c => [c.cat, c.tag, c.lv, c.lvText]), [['evolution', '진화', 'evo', '진화'], ['lighthouse', '등대', '1-2', '12단계'], ['caravan', '주민', 'new', '새로']]);
      assert.deepEqual(cards.map(c => [c.desc, c.line, c.next]), [[null, '빛탄이 꿰뚫고 별가루가 흩어짐', null], [null, '더 자주 쏨', null], [null, '길 잃은 주민이 먼저 다가옴', null]], '빈 설명·수치는 숨긴다');
      assert.equal(await page.locator('#cards .lc-desc, #cards .lc-nums').count(), 0);
      assert.ok(cards[0].from, '진화 카드: 원래 무기(빛탄) 그림 → 진화 그림');
      assert.deepEqual(cards[0].d, paths(icon('evo-split')));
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
        { id: 'evo:split', cat: 'evolution', name: '별가루 부채', icon: 'evo-split', line: '빛탄이 꿰뚫고 별가루가 흩어짐', desc: '빛탄이 적을 꿰뚫고, 5번 맞힐 때마다 별가루가 흩어져요.', evo: { weapon: 'split', gear: 'flint' }, gold: true },
        { id: 'gold:bread', kind: 'goldGift', cat: 'gift', effectCat: 'gear', from: 'bori', name: '잔칫상', icon: 'gold-bread', line: '하트 +1, 한 번 버팀', gold: true },
        { id: 'wick', kind: 'wick', name: '금빛 심지', icon: 'wick', line: '하트 +1, 등대 바로 충전', gold: true },
      ]));
      assert.equal(await page.locator('#reroll-btn').count(), 0, '금빛 창에는 다시 뽑기 없음');
      assert.equal(await page.locator('#cards .lantern-card.gold').count(), 3);
      cards = await read();
      assert.deepEqual(cards.map(c => c.tag), ['진화', '보리의 선물', '보너스'], '금빛 꼬리표는 진화 · 선물 · 덤');
      assert.deepEqual([cards[0].line, cards[0].desc], ['빛탄이 꿰뚫고 별가루가 흩어짐', '빛탄이 적을 꿰뚫고, 5번 맞힐 때마다 별가루가 흩어져요.'], '진화 카드: 한 줄 + "진화하면 무엇이 달라지나"(desc)');
      assert.ok(await page.evaluate(() => document.querySelector('#cards [data-card="gold:bread"]').classList.contains('eff-gear')), '선물 받침은 effectCat(장비) 모양');
      assert.match(await page.textContent('#cards .cards-title'), /황금 카드/);
      assert.equal(await page.locator('#cards .gold-sub').count(), 0, 'v0.28: 제목 한 줄이면 된다');
      for (const c of cards) assert.ok(c.box.bottom <= height + 0.5 && !c.spill, `금빛 ${c.id} 자리 ${JSON.stringify(c.box)}`);
      assert.deepEqual(await overflowX(page), [], '금빛 창 가로 넘침');
      // 이름 있는 주민의 선물이 끼면 제목이 바뀐다
      await page.evaluate(() => window.ui.hideCards());
      await page.evaluate(() => window.ui.showCards([{ id: 'gift:cannon', kind: 'gift', cat: 'gift', from: 'dodam', name: '등대 포 손질', icon: 'cannon', line: '등대 포 +1단계' }, { id: 'meteor', cat: 'weapon', name: '별똥', icon: 'meteor', level: 1, max: 3, isNew: true, line: '가끔 별똥이 적을 덮침' }]));
      assert.equal((await page.textContent('#cards .cards-title')).trim(), '선물');
      assert.deepEqual((await read()).map(c => [c.tag, c.lvText]), [['도담의 선물', ''], ['무기', '새무기']]);
      // 이 카드로 최대가 되는 무기 + 짝 장비를 이미 가졌으면 "진화 가능"(빛탄 + 숫돌)
      await page.evaluate(() => window.ui.hideCards());
      await page.evaluate(() => window.ui.showCards([{ id: 'split', cat: 'weapon', name: '빛탄', icon: 'split', level: 3, max: 3, line: '빛탄 5갈래' }, { id: 'orbit', cat: 'weapon', name: '회전 등불', icon: 'orbit', level: 3, max: 3, line: '등불 4개, 닿으면 밀쳐냄' }]));
      assert.deepEqual(await page.$$eval('#cards [data-card]', l => l.map(b => b.querySelector('.lc-pair.ready')?.textContent.trim() || '')), ['진화 가능', ''], '짝 장비가 없으면 회전 등불은 아직');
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
  const chest = (gold, rewards) => page.evaluate(({ g, r }) => { window.ui.updateHud(window.snap({ phase: 'chest', chest: { gold: g, rewards: r } })); return { sub: document.querySelector('#chest-sub').textContent.trim(), off: document.querySelector('#chest-claim').disabled }; }, { g: gold, r: rewards });
  try {
    await page.evaluate(() => window.ui.showHud(true));
    // v0.21 무기 5단계: 최대는 5단계. 도는 동안의 모습은 여는 순간에 같이 읽는다(기계가 붐비면 읽는 사이에 룰렛이 멈춘다)
    const spin = await chest(false, [{ id: 'firefly', cat: 'weapon', kind: 'level', level: 5, name: '반딧불', icon: 'firefly', line: '반딧불 6마리, 더 자주' }]);
    assert.ok(await visible(page, '#chest'), '상자 열림');
    assert.equal((await page.textContent('#chest-title')).trim(), '상자');
    assert.deepEqual(spin, { sub: '', off: true }, '도는 동안 글은 없고 받기는 꺼져 있다');
    await page.waitForFunction(() => !document.querySelector('#chest-claim').disabled, null, { timeout: 4000 });
    assert.ok(await page.evaluate(() => document.querySelector('#chest').classList.contains('stage-land')));
    assert.equal((await page.textContent('#chest .cs-card')).replace(/\s+/g, ''), '무기반딧불45단계최대반딧불6마리,더자주');
    assert.ok(await page.evaluate(() => Boolean(document.querySelector('#chest .cs-lv .ic-arrow svg'))), '화살표 아이콘');
    assert.equal((await page.textContent('#chest-sub')).trim(), '', '멈추면 두근두근은 사라진다');
    assert.match(await page.getAttribute('#chest-claim', 'aria-label'), /^받기\. 상자 보상: 반딧불 4단계에서 5단계, 최대$/);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'chest-claim', '받기에 포커스');
    const list = await rects(page, ['.chest-panel', '#chest-claim']);
    for (const r of list) assert.ok(r.y >= 0 && r.bottom <= 640.5 && r.x >= 0 && r.right <= 360.5, `${r.sel} 화면 안 ${JSON.stringify(r)}`);
    assert.ok(list[1].h >= 54, '받기 단추가 크다');
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    // 같은 상자 값이 매 프레임 와도 다시 열지 않는다
    await chest(false, [{ id: 'firefly', cat: 'weapon', kind: 'level', level: 5, name: '반딧불', icon: 'firefly', line: '반딧불 6마리, 더 자주' }]);
    assert.ok(await page.evaluate(() => !document.querySelector('#chest-claim').disabled), '다시 돌지 않는다');
    await page.evaluate(() => { const b = document.querySelector('#chest-claim'); b.click(); b.click(); });
    assert.deepEqual(await calls(page), [['claim']], '받기는 한 번만');
    await page.evaluate(() => window.ui.updateHud(window.snap({ phase: 'playing', chest: null })));
    await page.waitForTimeout(300);
    assert.ok(!(await visible(page, '#chest')), '판으로 돌아오면 닫힘');
    // 금빛 상자: 진화 + 단계 둘. 도는 동안 화면을 누르면 바로 멈춘다
    await clearCalls(page);
    await chest(true, [
      { id: 'evo:firefly', cat: 'evolution', kind: 'evolution', name: '도깨비 반딧불', icon: 'evo-firefly', line: '반딧불이 닿으면 펑 터짐', desc: '반딧불이 2마리 늘고, 맞힌 자리에서 터져요.' },
      { id: 'meteor', cat: 'weapon', kind: 'level', level: 2, name: '별똥', icon: 'meteor', line: '별똥 2개씩, 더 자주', desc: '근처 적에게 별똥별을 떨어뜨려요. 그림자가 생긴 자리에 떨어져요.', detail: '2초마다 2개 · 반경 44 · 피해 34' },
      { id: 'boots', cat: 'gear', kind: 'level', level: 3, name: '가벼운 신', icon: 'boots', line: '이동 속도 +24%', desc: null, detail: null },
    ]);
    assert.ok(await page.evaluate(() => document.querySelector('#chest').classList.contains('gold')), '금빛 상자');
    assert.equal((await page.textContent('#chest-title')).trim(), '황금 상자');
    assert.equal(await page.locator('#chest .chest-slot').count(), 3);
    assert.equal(await page.locator('#chest .chest-slot.evo').count(), 1, '진화 보상 축하 칸');
    await page.waitForTimeout(150);
    await page.mouse.click(180, 120);
    await page.waitForFunction(() => !document.querySelector('#chest-claim').disabled, null, { timeout: 1500 });
    assert.deepEqual(await page.$$eval('#chest .cs-lv', l => l.map(el => el.textContent.replace(/\s+/g, ''))), ['진화', '12단계', '23단계최대']);
    assert.equal((await page.textContent('#chest .chest-slot.evo .cs-line')).trim(), '도깨비 반딧불 진화');
    assert.equal((await page.textContent('#chest-sub')).trim(), '진화', '진화면 크게 "진화"');
    // v0.20 설명(무엇을 하는지)과 받은 단계 수치. 빈칸(null)은 그리지 않는다
    assert.deepEqual(await page.$$eval('#chest .chest-slot', l => l.map(el => [el.querySelector('.cs-desc')?.textContent.trim() || null, el.querySelector('.cs-num')?.textContent.trim() || null])),
      [['반딧불이 2마리 늘고, 맞힌 자리에서 터져요.', null], ['근처 적에게 별똥별을 떨어뜨려요. 그림자가 생긴 자리에 떨어져요.', '2초마다 2개 · 반경 44 · 피해 34'], [null, null]]);
    assert.match(await page.getAttribute('#chest-claim', 'aria-label'), /^받기\. 상자 보상: 도깨비 반딧불 진화, 별똥 1단계에서 2단계, 2초마다 2개 · 반경 44 · 피해 34, 가벼운 신 2단계에서 3단계, 최대$/);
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
// 결과를 띄우고, 같은 순간(헛탭 방지 0.6초 전)에 다시 출동 단추를 눌러 본다: 켜지기 전에는 눌리지 않아야 한다.
const showResultCase = (page, data, history = []) => page.evaluate(({ d, h }) => {
  const profile = window.makeProfile(h);
  window.ui.showResult(d.summary, [], null, { ...d.result, profile });
  const before = window.calls.length;
  const again = document.querySelector('#char-go .char-go');
  if (again) again.click();
  return window.calls.length - before;
}, { d: data, h: history });

for (const [width, height] of [[320, 568], [360, 640], [412, 915]]) {
  test(`${width}×${height} 하네스 결과(v0.19): 새로 발견 · 이번 판 가방 · 무기별 처치 · 상자·등롱 · 다시 출동 · 도감 수, 등대가 꺼졌어, 가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      assert.equal(await showResultCase(page, RESULT_WIN, expHistory(null, 'weaver')), 0, '결과가 뜬 직후(켜지기 전)에는 다시 출동이 눌리지 않는다');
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
        };
      });
      assert.equal(win.title, '클리어!');
      assert.equal(await page.locator('#rank-stamp, #rank-parts, #rank-score').count(), 0, '랭크가 없는 요약(옛 코어)이면 도장·항목 없음');
      assert.equal(win.scene, '6:02 · 누리와 주민 23명이 돌아왔어');
      assert.deepEqual(win.found, [['evolutions', '별가루 부채'], ['items', '별똥'], ['monsters', '왕밤송이']], '진화가 먼저, 다음은 이번 판에 처음 써 본 아이템');
      assert.deepEqual(win.slots, [['split', true], ['firefly', false], ['meteor', false], ['flint', false], ['boots', false], ['cannon', false], ['tailLantern', false]], '한 번 아이템(주먹밥)은 가방에 없다');
      assert.deepEqual(win.evos, ['별가루 부채']);
      assert.deepEqual(win.share, [['빛탄', '52%'], ['반딧불', '21%'], ['등대', '14%'], ['별똥별', '9%'], ['기타', '4%']], '빛탄 = shot + star');
      assert.deepEqual(win.stats, ['상자 3개', '가로등 4개', '대폭발 2번', '왕밤송이 3:09']);
      assert.match(win.counts, /^도감 ?진화 2\/12 · 몬스터 9\/11 · 아이템 15\/28$/);
      assert.deepEqual(win.buttons, [['go-pio', true, '다시 출동', null]], 'v0.21: 다른 캐릭터는 마을을 지나 시작 화면에서');
      assert.equal(await page.textContent('#result-share .ks-title'), '이번 판 처치');
      assert.doesNotMatch(await page.textContent('.result-screen'), /[→✓★●○♥✕]/);
      assert.deepEqual(await overflowX(page), [], '승리 결과 가로 넘침');
      // 주 단추(다시 출동)는 첫 화면에(시트 아래에 붙어 있다), 0.6초 뒤에 켜진다(헛탭 방지)
      const [again, villageBtn] = await rects(page, ['#go-pio', '#village-btn']);
      assert.ok(again.bottom <= height + 0.5 && again.h >= 44, `다시 출동 ${JSON.stringify(again)}`);
      assert.ok(villageBtn.bottom <= height + 0.5 && villageBtn.h >= 44 && villageBtn.right <= again.x + 0.5, `마을로는 왼쪽 ${JSON.stringify(villageBtn)}`);
      await page.waitForSelector('#go-pio.armed', { timeout: 3000 });
      await page.click('#go-pio');
      assert.deepEqual(await calls(page), [['start', 'orchard', 'retry', undefined, { step: 1 }]]);
      // 등대가 꺼져 진 판(도담): 제목·탑 그림, 도담으로 다시 출동, 새로 발견 없음, 부엉이 줄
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
      assert.equal(lose.title, '등대가 꺼졌습니다');
      // 막을 모르는 옛 요약은 버틴 시간만
      assert.equal((await page.textContent('#result-scene')).trim(), '3:48');
      assert.match(lose.cls, /lose lighthouse/);
      assert.equal(lose.defeat, '빛갉이가 등대에 붙으면 먼저 떼어 내');
      assert.equal(lose.found, 0);
      assert.deepEqual(lose.stats, ['상자 1개', '납치된 주민 1명']);
      assert.equal(lose.first, 'go-dodam');
      assert.equal(lose.share, '포탑');
      assert.deepEqual(await overflowX(page), [], '등대 결과 가로 넘침');
      // 하트로 쓰러진 다올
      await showResultCase(page, { summary: { ...RESULT_LIGHTHOUSE.summary, character: 'daol', deathCause: 'moth', items: {}, byCause: {} }, result: { found: { evolutions: { lit: 0, total: 12 }, monsters: { lit: 0, total: 11 }, items: { lit: 0, total: 28 }, newly: [] } } });
      assert.equal((await page.textContent('#result-title')).trim(), '쓰러졌습니다');
      assert.equal(await page.locator('#result-bag, #result-share').count(), 0, '가방·처치 기록이 없으면 그 묶음을 그리지 않는다');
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
      assert.deepEqual([c.hidden, c.top, c.main, c.check, c.people, c.face, c.fill, c.label], [false, '구출', '18/50', false, true, false, '36%', '구출 18명, 목표 50명']);
      assert.ok(await visible(page, '#line-pill'), '줄 칩(줄 인원)은 그대로 보인다');
      assert.equal((await page.textContent('#line-count')).trim(), '3');
      assertLayout(await rects(page, HUD_PARTS), width, height, '구조 목표 보통');
      const [line, mission, pause] = await rects(page, ['#line-pill', '#mission-chip', '#pause-btn']);
      assert.ok(mission.x >= line.right - 0.5 && mission.x - line.right <= 4 && Math.abs(mission.y - line.y) <= 1.5, `줄 칩에 붙어 한 캡슐처럼 ${JSON.stringify([line, mission])}`);
      assert.ok(pause.x >= mission.right, '멈춤 단추는 그 오른쪽');
      // v0.27 새벽 바 앞에 단계 칩(그림 + N단계). v0.39 1단계에도 있다
      assert.ok(await visible(page, '#deep-chip'), '1단계 칩');
      assert.equal(await page.getAttribute('#deep-chip', 'aria-label'), '1단계 맑은 밤');
      await update({ step: 5, difficulty: 'deep', mission: { rescued: 18, goal: 60, done: false, waiting: false, need: 42 } });
      assert.ok(await visible(page, '#deep-chip'), '5단계 칩');
      assert.equal(await page.getAttribute('#deep-chip', 'aria-label'), '5단계 붉은 달 뜬 밤');
      assert.equal((await page.textContent('#deep-chip')).trim(), '5단계');
      const [deepBox, dawnBox] = await rects(page, ['#deep-chip', '#dawn']);
      assert.ok(deepBox.right <= dawnBox.x + 0.5 && Math.abs((deepBox.y + deepBox.h / 2) - (dawnBox.y + dawnBox.h / 2)) <= 3, `새벽 바 바로 앞 ${JSON.stringify([deepBox, dawnBox])}`);
      assert.ok(dawnBox.w >= 60, `새벽 바가 너무 줄지 않는다 ${dawnBox.w}`);
      assertLayout(await rects(page, HUD_PARTS), width, height, '5단계');
      assert.deepEqual(await overflowX(page), [], '5단계 가로 넘침');
      await update({ step: 1, difficulty: 'normal', mission: { rescued: 18, goal: 50, done: false, waiting: false, need: 32 } });
      assert.equal((await page.textContent('#deep-chip')).trim(), '1단계');
      // 하나 더 맡기면 튐(달성 전)
      await update({ mission: { rescued: 19, goal: 50, done: false, waiting: false, need: 31 } });
      assert.match((await chip()).cls, /\bbump\b/);
      // 달성: 금빛 + 체크 아이콘(처음 채운 순간 반짝), 사건 → 금빛 띠
      await update({ mission: { rescued: 50, goal: 50, done: true, waiting: false, need: 0 } });
      c = await chip();
      assert.match(c.cls, /\bdone\b/);
      assert.match(c.cls, /\bding\b/, '처음 채운 순간 반짝');
      assert.doesNotMatch(c.cls, /\bbump\b/, '일회성 연출은 하나만');
      assert.deepEqual([c.top, c.main, c.check, c.face, c.label], ['달성', '구출50', true, false, '구출 50명, 목표 달성']);
      // 달성 뒤에도 수는 계속 오른다
      await update({ mission: { rescued: 53, goal: 50, done: true, waiting: false, need: 0 } });
      assert.deepEqual([(await chip()).main, (await chip()).label], ['구출53', '구출 53명, 목표 달성']);
      await page.evaluate(() => window.ui.handleEvent({ type: 'missionDone', goal: 50, rescued: 50, x: 0, y: 0 }));
      await waitBand(page, '구출 목표 달성!');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-gold')), '금빛 띠');
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#wave-banner .wb-icon svg'))), '체크는 아이콘');
      assertLayout(await rects(page, HUD_PARTS), width, height, '구출 목표 달성!');
      assert.deepEqual(await overflowX(page), [], '달성 가로 넘침');
      // 누리가 기다려(목표 전에 누리를 데려옴): 청록 숨쉬기, 사건 → 누리 얼굴 띠
      await update({ mission: { rescued: 43, goal: 50, done: false, waiting: true, need: 7 } });
      c = await chip();
      assert.match(c.cls, /\bwaiting\b/);
      assert.doesNotMatch(c.cls, /\bdone\b/);
      assert.deepEqual([c.top, c.main, c.check, c.face, c.label], [null, '7명더', false, true, '주민 7명 더 필요']);
      assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('#mission-chip')).animationName.includes('mission-wait')), '숨 쉬듯 깜빡');
      await page.evaluate(() => window.ui.handleEvent({ type: 'dawnBlocked', need: 7, goal: 50, x: 0, y: 0 }));
      await waitBand(page, '주민을 7명 더 데려와야 합니다');
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#wave-banner .wb-face svg'))), '누리 얼굴');
      assert.ok(await page.evaluate(() => document.querySelector('#wave-banner').classList.contains('tone-info')));
      assertLayout(await rects(page, HUD_PARTS), width, height, '누리가 기다려');
      // 도담 판도 같은 띠(v0.28: 이름과 수만 있어 말투를 나눌 것이 없다)
      await update({ character: 'dodam', mission: { rescued: 44, goal: 50, done: false, waiting: true, need: 6 } });
      await page.evaluate(() => window.ui.handleEvent({ type: 'dawnBlocked', need: 6, goal: 50, x: 0, y: 0 }));
      await waitBand(page, '주민을 6명 더 데려와야 합니다');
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
  test(`${width}×${height} 하네스 결과 랭크(v0.20·v0.21 차례): 큰 등급 도장 · 점수가 올라감 · 최고 기록·지난 최고 · 항목 6개 막대(등급을 말로 다시 하지 않는다), 동작 줄이기면 바로`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    // 띄운 그 순간(같은 JS 턴)의 점수 글자를 돌려준다(느린 기계에서 다음 호출 전에 오름이 끝나도 "0에서 올라간다"를 잰다)
    const show = (summary, result) => page.evaluate(({ s, r }) => {
      window.ui.showResult(s, [], null, { ...r, profile: window.makeProfile([]) });
      return document.querySelector('#rank-score')?.textContent ?? null;
    }, { s: summary, r: result });
    const read = () => page.evaluate(() => {
      const t = sel => document.querySelector(sel)?.textContent.replace(/\s+/g, ' ').trim() ?? null;
      return {
        grade: document.querySelector('#rank-stamp')?.dataset.grade || null, stamp: [t('.rs-cap'), t('.rs-grade'), t('.rs-score')], stampLabel: document.querySelector('#rank-stamp')?.getAttribute('aria-label') || null, sparks: document.querySelectorAll('#rank-stamp .rs-spark').length, cls: document.querySelector('.result-screen').className,
        words: document.querySelectorAll('#rank-title, #rank-hint').length, outcome: t('#result-title'),
        score: t('#rank-score'), best: t('#rank-new'), before: t('#rank-before'), goal: t('.rank-goal'), goalMet: Boolean(document.querySelector('.rank-goal.met')),
        parts: [...document.querySelectorAll('#rank-parts .rk-part')].map(el => [el.dataset.part, el.querySelector('.rk-label').textContent.trim(), el.querySelector('.rk-score').textContent.replace(/\s+/g, ''), el.querySelector('.rk-note')?.textContent.trim() || null, el.querySelector('.rk-bar em').style.getPropertyValue('--w')]),
        partsLabel: document.querySelector('#rank-parts .rank-parts')?.getAttribute('aria-label') || null,
        rankLabel: t('#result-rank-label'), art: (c => { const at = (x, y) => [...c.getContext('2d').getImageData(Math.round(c.width * x), Math.round(c.height * y), 1, 1).data]; return { kind: c.dataset.kind, painted: c.width > 100 && at(0.5, 0.5)[3] === 255 && at(0.05, 0.1)[3] === 255 }; })(document.querySelector('#result-art')),
      };
    });
    try {
      const win = { ...RESULT_WIN.summary, banked: 83, mission: { rescued: 83, goal: 50, done: true }, rank: { grade: 'S', score: 94, parts: RANK_PARTS_S, goal: 50, rescued: 83, missionMet: true } };
      const winResult = { ...RESULT_WIN.result, found: { ...RESULT_WIN.result.found, rankRecord: true, rankBefore: { grade: 'A', score: 81 } } };
      const firstScore = await show(win, winResult);
      assert.ok(Number(firstScore) < 94, `점수는 도장이 찍힌 뒤 0에서 올라간다 ${firstScore}`);
      await page.waitForFunction(() => document.querySelector('#rank-score').textContent === '94', null, { timeout: 4000 });
      let r = await read();
      assert.deepEqual([r.grade, r.stamp, r.stampLabel, r.sparks, r.score], ['S', ['랭크', 'S', '94점'], '랭크 S, 94점', 3, '94']);
      assert.match(r.cls, /\bhas-rank rank-S\b/);
      assert.deepEqual([r.words, r.outcome], [0, '클리어!'], 'v0.28: 등급은 도장이 말한다. 맨 위 제목은 어떻게 끝났나');
      assert.deepEqual([r.best, r.before], ['최고 기록', '지난 최고 A']);
      assert.deepEqual([r.goal, r.goalMet], ['구출 목표 83/50', true]);
      assert.deepEqual(r.parts, [['rescue', '구조', '32.3/35', '83명', '92%'], ['dawn', '새벽', '20/20', '새벽 맞음', '100%'], ['gold', '금빛 귀환', '15/15', '3번', '100%'], ['beacon', '등대', '9/10', '불빛 27/30', '90%'], ['safe', '무사', '8/10', '하트 1개 잃음', '80%'], ['growth', '성장', '9.5/10', '진화 2 · 레벨 16', '95%']]);
      assert.equal(r.partsLabel, '구조 32.3/35 · 83명, 새벽 20/20 · 새벽 맞음, 금빛 귀환 15/15 · 3번, 등대 9/10 · 불빛 27/30, 무사 8/10 · 하트 1개 잃음, 성장 9.5/10 · 진화 2 · 레벨 16');
      assert.equal(r.rankLabel, '랭크 S, 94점. 최고 기록. 지난 최고 A.');
      assert.deepEqual(r.art, { kind: 'win', painted: true }, 'v0.29 머리 그림(클리어: 새벽과 주민)');
      // v0.21 차례: 맨 위는 어떻게 끝났나(막 줄 · 제목), 도장은 그 아래(엽전 뒤). 항목 막대는 그 아래,
      // 단추 둘은 시트 아래에 붙어 첫 화면 안. 엽전 없는 이 요약에서는 도장도 첫 화면에 든다
      const [stamp, side, partsBox, again, head] = await rects(page, ['#rank-stamp', '#rank-new', '#rank-parts', '#char-go .char-go', '#result-title']);
      assert.ok(head.bottom <= stamp.y + 0.5, `제목(어떻게 끝났나)이 도장보다 위 ${JSON.stringify([head, stamp])}`);
      assert.ok(stamp.y >= -0.5 && stamp.bottom <= height + 0.5 && stamp.h >= 72 && stamp.w >= 72, `도장 ${JSON.stringify(stamp)}`);
      assert.ok(stamp.right <= side.x + 0.5 && side.right <= width + 0.5, `최고 기록은 도장 오른쪽 ${JSON.stringify([stamp, side])}`);
      assert.ok(partsBox.y >= stamp.bottom - 0.5 && partsBox.right <= width + 0.5, `항목은 도장 아래 ${JSON.stringify(partsBox)}`);
      assert.ok(again.bottom <= height + 0.5, `다시 하기 단추는 첫 화면 안 ${JSON.stringify(again)}`);
      assert.doesNotMatch(await page.textContent('.result-screen'), /[→✓★●○♥✕]/);
      assert.deepEqual(await overflowX(page), [], 'S 결과 가로 넘침');
      // C(진 판): 꼬리표 없음, 목표 못 채움
      const lose = { ...RESULT_LIGHTHOUSE.summary, banked: 32, mission: { rescued: 32, goal: 50, done: false }, rank: { grade: 'C', score: 46, parts: RANK_PARTS_C, goal: 50, rescued: 32, missionMet: false } };
      await show(lose, { ...RESULT_LIGHTHOUSE.result, found: { ...RESULT_LIGHTHOUSE.result.found, rankRecord: false, rankBefore: { grade: 'B', score: 64 } } });
      await page.waitForFunction(() => document.querySelector('#rank-score').textContent === '46', null, { timeout: 4000 });
      r = await read();
      assert.deepEqual([r.grade, r.sparks, r.best, r.before, r.goal, r.goalMet, r.rankLabel], ['C', 0, null, '지난 최고 B', '구출 목표 32/50', false, '랭크 C, 46점. 지난 최고 B.']);
      assert.deepEqual([r.words, r.outcome], [0, '등대가 꺼졌습니다']);
      assert.deepEqual(r.art, { kind: 'tower', painted: true }, '진 판의 머리 그림은 까닭을 따른다(불 꺼진 등대)');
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

test('하네스 시작 화면(v0.20): 캐릭터 칸 오른쪽 위에 최고 랭크 작은 도장(없으면 없음), 읽기 도우미에도 최고 랭크·점수', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory(null, 'weaver'), { characters: { pio: { runs: 4, clears: 2, fastestDawn: 291, bestLevel: 13, bestRank: 'S', bestScore: 92 }, daol: { runs: 1, clears: 0, fastestDawn: null, bestLevel: 8, bestRank: 'C', bestScore: 50 }, dodam: { runs: 0, clears: 0, fastestDawn: null, bestLevel: 0, bestRank: null, bestScore: 0 } } });
    const ranks = await page.$$eval('#char-tiles .char-tile', list => list.map(tile => [tile.id, tile.querySelector('.ct-rank')?.textContent.trim() || null, /grade-[SABCD]/.test(tile.querySelector('.ct-rank')?.className || '')]));
    assert.deepEqual(ranks, [['char-pio', 'S', true], ['char-daol', 'C', true], ['char-dodam', null, false]]);
    assert.match(await page.getAttribute('#char-pio', 'aria-label'), /최고 랭크 S, 92점$/);
    assert.doesNotMatch(await page.getAttribute('#char-dodam', 'aria-label'), /랭크/);
    assert.match((await page.textContent('#char-pio .ct-rec')).replace(/\s+/g, ' ').trim(), /^클리어 2번 ?최고 4:51$/, '기록 줄은 그대로');
    // v0.29 도장은 칸 오른쪽 위 모서리: 칸 안에 들고 이름과 기록 줄을 가리지 않는다
    const box = await page.evaluate(() => [...document.querySelectorAll('.char-tile .ct-rank')].map(badge => {
      const tile = badge.closest('.char-tile').getBoundingClientRect();
      const b = badge.getBoundingClientRect();
      const name = badge.closest('.char-tile').querySelector('.ct-name').getBoundingClientRect();
      const rec = badge.closest('.char-tile').querySelector('.ct-rec').getBoundingClientRect();
      return { inside: b.left >= tile.left - 0.5 && b.right <= tile.right + 0.5 && b.top >= tile.top - 0.5, corner: tile.right - b.right <= 10 && b.top - tile.top <= 10, overText: b.bottom > Math.min(name.top, rec.top) };
    }));
    assert.deepEqual(box, [{ inside: true, corner: true, overText: false }, { inside: true, corner: true, overText: false }]);
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// ───────── v0.20(M2) 한 판 더: 단계 · 시작 아이템(v0.32 엽전으로 산다) · 도전 과제 · 캐릭터 정보 · 진동 ─────────
// 과수원 새벽 2번, 깊은 밤 열림(최고 A), 도전 과제 3개(시작 아이템 장화 · 톱니바퀴 · 패딩 열림)
const M2_PROFILE = {
  nights: { orchard: { runs: 3, clears: 2 } },
  deep: { orchard: { runs: 1, clears: 1, bestRank: 'A', bestScore: 81 } },
  achievements: { firstDawn: true, firstEvo: true, noHit: true },
  totalRescued: 230,
  characters: { pio: { runs: 4, clears: 2, fastestDawn: 291, bestLevel: 13, bestRank: 'A', bestScore: 81 }, daol: { runs: 1, clears: 0, fastestDawn: null, bestLevel: 8 }, dodam: { runs: 0, clears: 0, fastestDawn: null, bestLevel: 0 } },
  // v0.21 마을: 망루가 열렸다(깊은 밤은 망루가 열린 뒤에만)
  meta: { shards: 0, buildings: { training: true, forge: false, tower: true } },
};
for (const [width, height] of [[320, 568], [360, 640], [411, 829], [749, 702]]) {
  test(`${width}×${height} 하네스 시작 화면(v0.27): 단계 다섯(깬 단계 · 도전할 단계 · 잠긴 단계)과 새 몹 · 페널티 · 첫 클리어 보상 · 시작 아이템 사기 → onStart(밤, 경로, 실험, { step, items }), 겹침·가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
    const nodes = () => page.$$eval('#step-row .step-node', l => l.map(b => (b.classList.contains('locked') ? 'lock' : b.classList.contains('done') ? 'done' : 'open') + (b.classList.contains('on') ? '*' : '')).join(' '));
    try {
      const profile = { ...M2_PROFILE, meta: { ...M2_PROFILE.meta, shards: 195 }, steps: { orchard: { best: 2, sel: 3 }, shore: { best: 2, sel: 2 } } };
      await showHarnessTitle(page, expHistory(null), profile);
      // 2단계까지 깼다: 1·2 깸, 3 도전(골라져 있음), 4·5 잠김
      assert.equal(await nodes(), 'done done open* lock lock');
      assert.match(await t('#step-line'), /^3단계 별똥별 밤 ?새 몬스터 ?별벌레$/);
      assert.match(await t('#step-penalty'), /^페널티 ?별똥별에 맞으면 하트를 잃습니다$/);
      assert.match(await t('#step-prize'), /^첫 클리어 ?800 ?보스 능력 2$/);
      assert.match(await t('#start-btn .sb-sub'), /^적 체력 \+\d+% · 엽전 1\.6배$/);
      assert.equal(await page.getAttribute('#start-btn', 'data-step'), '3');
      // 시작 아이템: 처음에는 빈 칸 셋과 "고르기"
      assert.equal(await page.getAttribute('#start-shop', 'aria-label'), '시작 아이템 고르기');
      assert.equal(await page.locator('#start-shop .ss-slot.on').count(), 0);
      const layout = async label => {
        const list = await rects(page, ['#char-pio', '#char-daol', '#char-dodam', '#start-shop', '#start-btn', '#char-info', '#stage-row', '#codex-btn', '#achv-btn']);
        for (const r of list) assert.ok(!r.missing, `${label}: ${r.sel} 보임`);
        for (const r of list.filter(item => !['#start-shop', '#stage-row'].includes(item.sel))) assert.ok(r.h >= 44 && r.w >= 44, `${label}: ${r.sel} 터치 크기 ${JSON.stringify(r)}`);
        assertLayout(list, width, height, label);
        const chips = await page.$$eval('#start-shop, .step-node', l => l.map(el => { const r = el.getBoundingClientRect(); return { id: el.id, w: r.width, h: r.height, right: r.right }; }));
        // 단계 칸은 누르는 자리가 그림보다 넓다(.step-node::before가 둘레로 4~5px씩 더 받는다)
        for (const c of chips) { const pad = /^step-/.test(c.id) ? 8 : 0; assert.ok(c.right <= width + 0.5 && c.h + pad >= 34 && c.w + pad >= 34, `${label}: ${c.id} 화면 안 · 누를 만한 크기 ${JSON.stringify(c)}`); }
        assert.deepEqual(await overflowX(page), [], `${label} 가로 넘침`);
      };
      await layout(`${width}×${height} 단계 고르기`);
      // 시작 아이템 창: 엽전 195로 셋까지 담는다. 못 사는 것 · 잠긴 것은 까닭을 알려 주고, 값은 출동할 때 치른다
      const toast = async () => (await page.textContent('#toast')).trim();
      const shopItem = id => page.click(`#shop-list [data-shop="${id}"]`, { force: true }); // 잠긴 것은 aria-disabled라 force로 누른다
      await page.click('#start-shop');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'shop');
      const shop = await page.$$eval('#shop-list [data-shop]', l => l.map(b => [b.dataset.shop, b.classList.contains('locked') ? 'lock' : b.classList.contains('poor') ? 'poor' : 'open']));
      assert.equal(shop.length, 11);
      assert.deepEqual(shop.filter(i => i[1] === 'poor').map(i => i[0]), ['startRevive'], '값이 모자란 것');
      assert.deepEqual(shop.filter(i => i[1] === 'lock').map(i => i[0]), ['bell', 'flint', 'bigEmber', 'bottle'], '도전 과제로 여는 장비');
      await shopItem('startRevive');
      assert.equal(await toast(), '엽전이 모자랍니다');
      await shopItem('bell');
      assert.match(await toast(), /^도전 과제: /);
      for (const id of ['boots', 'oil', 'startWeapon']) await shopItem(id);
      assert.match(await t('#shop-ok'), /^확인 ?190$/);
      await shopItem('startReroll');
      assert.equal(await toast(), '3개까지 가져갈 수 있습니다');
      assert.deepEqual(await page.$$eval('#shop-list [aria-pressed="true"]', l => l.map(b => b.dataset.shop).sort()), ['boots', 'oil', 'startWeapon']);
      assert.deepEqual(await overflowX(page), [], '시작 아이템 창 가로 넘침');
      await page.click('#shop-ok');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
      assert.equal(await page.locator('#start-shop .ss-slot.on').count(), 3);
      assert.match(await t('#start-shop .ss-cost'), /190$/);
      assert.deepEqual(await calls(page), [], '담기만 해서는 엽전을 쓰지 않는다');
      // 잠긴 단계: 골라지지 않고 여는 조건만 알려 준다
      await page.click('#step-4', { force: true });
      assert.equal(await nodes(), 'done done open* lock lock');
      assert.equal((await page.textContent('#toast')).trim(), '과수원 3단계를 먼저 클리어하세요', '길에서 다음에 깰 밤을 알려 준다');
      // 깬 단계로 바꾸면 출발 단추 · 규칙 줄이 함께 바뀐다
      await page.click('#step-2');
      assert.equal(await nodes(), 'done done* open lock lock');
      assert.match(await t('#step-line'), /^2단계 폭풍우 치는 밤/);
      assert.equal(await page.locator('#step-prize').count(), 0, '이미 깬 단계는 상 안내가 없다');
      assert.equal(await page.getAttribute('#start-btn', 'data-step'), '2');
      // 다른 캐릭터로 바꿔도 단계와 담은 것은 그대로
      await page.click('#char-dodam');
      assert.equal(await page.getAttribute('#start-btn', 'data-step'), '2');
      assert.equal(await page.locator('#start-shop .ss-slot.on').count(), 3);
      await page.click('#char-pio');
      await clearCalls(page);
      await page.click('#start-btn');
      assert.deepEqual((await calls(page)).at(-1), ['start', 'orchard', 'title', undefined, { step: 2, items: ['boots', 'oil', 'startWeapon'] }]);
      // 모두 깬 사람: 5단계 붉은 달 밤(출발 단추가 붉은 꼴)
      await showHarnessTitle(page, expHistory(null), { ...profile, steps: { orchard: { best: 4, sel: 5 }, shore: { best: 4, sel: 4 } } });
      assert.equal(await nodes(), 'done done done done open*');
      assert.equal(await page.getAttribute('#start-btn', 'data-step'), '5');
      assert.ok(await page.$eval('#start-btn', b => b.classList.contains('deep')));
      await layout(`${width}×${height} 5단계`);
      assert.doesNotMatch(await page.textContent('#screen'), /[→✓★●○♥✕]/);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('하네스 도전 과제(M2): 시작 화면 트로피 단추 → 목록 22(두 마을의 과제, 달성 체크 · 진행 막대 · 보상 꼬리표) · Esc, 멈춤의 "도전" 탭, 결과의 달성 축하', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await showHarnessTitle(page, expHistory(null), M2_PROFILE);
    assert.match((await page.textContent('#achv-btn')).replace(/\s+/g, ''), /^도전3\/22$/);
    assert.equal(await page.getAttribute('#achv-btn', 'aria-label'), '도전 과제 열기. 22개 중 3개 달성');
    await page.click('#achv-btn');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'achv');
    assert.equal(await page.evaluate(() => window.ui.codexOpen()), false, '도감과는 다른 판');
    const view = await page.evaluate(() => ({
      title: document.querySelector('#codex-title').textContent.trim(),
      sum: document.querySelector('#achv-sum').textContent.replace(/\s+/g, ' ').trim(),
      items: [...document.querySelectorAll('#achv-list .av-item')].map(li => [li.dataset.achv, li.classList.contains('done'), li.querySelector('.av-reward')?.textContent.trim() || '', li.querySelector('.av-progress small')?.textContent.trim() || null, li.querySelector('.av-bar em')?.style.width || null]),
    }));
    assert.equal(view.title, '도전 과제');
    assert.match(view.sum, /^3\/22 달성 ?시작 아이템 3\/7$/);
    assert.equal(view.items.length, 22);
    assert.ok(view.items.some(i => i[0] === 'shoreDawn'), '갯마을 과제');
    assert.deepEqual(view.items.filter(i => i[1]).map(i => i[0]), ['firstDawn', 'firstEvo', 'noHit']);
    assert.deepEqual(view.items.find(i => i[0] === 'firstDawn').slice(2, 4), ['시작 아이템: 장화', null]);
    assert.deepEqual(view.items.find(i => i[0] === 'owlGuard').slice(1, 3), [false, '칭호: 부엉이 사냥꾼']);
    assert.deepEqual(view.items.find(i => i[0] === 'rescued500').slice(3), ['230/500', '46%'], '누적 과제는 진행 막대');
    assert.match(view.items.find(i => i[0] === 'codexHalf')[3], /^\d+%\/50%$/, '도감 절반은 퍼센트');
    assert.match(await page.getAttribute('#achv-list [data-achv="noHit"]', 'aria-label'), /^한 대도 안 맞음\. 하트를 잃지 않고 클리어하기\. 달성\. 시작 아이템: 패딩$/);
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
    assert.equal(await page.locator('#pane-achv .av-item').count(), 22);
    for (const sel of ['#resume-btn', '#restart-btn', '#quit-btn']) assert.ok(await visible(page, sel), `${sel} 도전 탭에서도 보인다`);
    // 설정 탭: 진동 스위치를 누르면 onToggle('vibrate', false)
    await page.click('#tab-set');
    await clearCalls(page);
    await page.click('[data-toggle="vibrate"]');
    assert.deepEqual(await calls(page), [['toggle', 'vibrate', false]]);
    assert.equal(await page.getAttribute('[data-toggle="vibrate"]', 'aria-checked'), 'false');
    // 결과: 새로 달성한 과제를 축하 띠로(보상: 시작 아이템 해금 · 칭호)
    await page.evaluate(() => window.ui.showResult({ result: 'dawn', time: 300, banked: 62, character: 'pio', night: 'orchard', rank: { grade: 'A', score: 80, parts: [], goal: 50, rescued: 62, missionMet: true } }, [], null, {
      profile: window.makeProfile([]),
      achievements: { newly: [{ id: 'firstDawn', name: '첫 클리어', line: '새벽을 처음 맞이하기', reward: { gift: 'boots' } }, { id: 'owlGuard', name: '부엉이 사냥꾼', line: '부엉이에게 주민을 뺏기지 않고 새벽까지', reward: { title: '부엉이 사냥꾼' } }], done: 5, total: 19, gifts: ['boots'] },
    }));
    const fresh = await page.evaluate(() => ({
      head: document.querySelector('#achv-new-title').textContent.replace(/\s+/g, ' ').trim(),
      rows: [...document.querySelectorAll('#achv-new .an-item')].map(li => [li.querySelector('b').textContent, li.querySelector('.an-line').textContent, li.querySelector('.an-reward').textContent.trim(), li.querySelector('.an-reward').classList.contains('gift')]),
    }));
    assert.equal(fresh.head, '도전 과제 달성5/19');
    // 소리: 도장이 종이에 닿는 순간(0.66초 뒤) 랭크 소리, 띠가 뜨는 순간(1.3초) 달성 소리 한 번
    assert.deepEqual(await page.evaluate(() => window.cues), [{ type: 'rankReveal', grade: 'A', delay: 0.66 }]);
    await page.waitForFunction(() => window.cues.length >= 2, null, { timeout: 3000 });
    assert.deepEqual(await page.evaluate(() => window.cues[1]), { type: 'achievementUnlocked', count: 2 });
    assert.deepEqual(fresh.rows, [['첫 클리어', '새벽을 처음 맞이하기', '시작 아이템 해금: 장화', true], ['부엉이 사냥꾼', '부엉이에게 주민을 뺏기지 않고 새벽까지', '칭호: 부엉이 사냥꾼', false]]);
    // v0.21: 다시 출동은 시트 아래에 붙어 늘 보이고, 달성 축하는 도장 아래 · 단추 줄 위(첫 화면 안)
    const [stamp, achv, again] = await rects(page, ['#rank-stamp', '#achv-new', '#go-pio']);
    assert.ok(stamp.bottom <= achv.y && achv.bottom <= again.y + 0.5, `도장 → 달성 축하 → (아래 단추 줄) 순서 ${JSON.stringify([stamp, achv, again])}`);
    assert.ok(again.bottom <= 640.5, `다시 출동도 첫 화면 안 ${JSON.stringify(again)}`);
    assert.deepEqual(await overflowX(page), [], '결과 가로 넘침');
    // 새로 달성한 것이 없으면 띠도 소리도 없다(랭크가 없는 옛 요약이면 랭크 소리도 없다)
    await page.evaluate(() => { window.cues.length = 0; window.ui.showResult({ result: 'fallen', time: 120, banked: 10, character: 'pio' }, [], null, { profile: window.makeProfile([]), achievements: { newly: [], done: 5, total: 19, gifts: [] } }); });
    assert.equal(await page.locator('#achv-new').count(), 0);
    await page.waitForTimeout(1500);
    assert.deepEqual(await page.evaluate(() => window.cues), []);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

test('하네스 캐릭터 정보(v0.36): 정보(i) → 기본 무기 · 전설(움직이는 그림 · 한 줄)과 줍는 내 무기 칸(아직 안 산 것은 값), 못 찾은 전설은 ???, 다올·도담은 조작 보기로', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  const sheetOf = () => page.evaluate(() => ({
    title: document.querySelector('#codex-title').textContent.trim(),
    heads: [...document.querySelectorAll('#codex-body h3')].map(h => h.textContent.replace(/\s+/g, ' ').trim()),
    own: [...document.querySelectorAll('#codex-body .kb-info.small')].map(li => [li.dataset.item, li.dataset.seal, li.querySelector('.kb-name b').textContent, li.querySelector('.kb-what').textContent.trim(), Boolean(li.querySelector('.iw-legend:not(.base)'))]),
    tiles: [...document.querySelectorAll('#codex-body .kb-tile')].map(li => [li.dataset.item, li.dataset.seal, li.querySelector('.kb-cost')?.textContent.trim() || null]),
    intro: document.querySelector('#info-intro')?.textContent.trim() || null, text: document.querySelector('#codex').innerText,
  }));
  try {
    await showHarnessTitle(page, expHistory(null), { ...M2_PROFILE, meta: { ...M2_PROFILE.meta, arms: ['meteor'], pool: ['ringshot'] } });
    await page.click('#char-pio');
    await page.click('#char-info');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'info:pio');
    let sheet = await sheetOf();
    assert.equal(sheet.title, '피오 정보');
    assert.deepEqual(sheet.heads.slice(0, 3), ['기본 무기', '주워 쓰는 무기 7/11', '전설 무기'], 'v0.39 함께 쓰는 무기 칸은 없다');
    // 들고 시작하는 무기와 전설(못 찾았으면 이름을 가리고 어디서 나오는지만)
    assert.deepEqual(sheet.own.map(w => [w[0], w[1], w[2], w[4]]), [['split', 'open', '탄환', false], ['milkyway', 'unknown', '???', true]]);
    assert.equal(sheet.own[1][3], '마지막 보스를 잡으면 나옵니다');
    // 줍는 내 무기 열하나: 처음부터 여섯 + 산 운석. 아직 안 산 것은 값(상자에서 만나 본 고리탄은 반값)
    assert.equal(sheet.tiles.length, 11);
    assert.deepEqual(sheet.tiles.filter(t => t[1] === 'open').map(t => t[0]).sort(), ['boomerang', 'firefly', 'gatling', 'grenade', 'meteor', 'scatter', 'snipe']);
    assert.ok(sheet.tiles.every(t => (t[1] === 'sale') === /^[\d,]+$/.test(t[2] || '')), JSON.stringify(sheet.tiles));
    assert.equal(sheet.tiles.find(t => t[0] === 'ringshot')[2], '450');
    assert.equal(sheet.intro, null, '피오는 조작 보기가 없다');
    assert.doesNotMatch(sheet.text, /[→✓★●○♥✕]|[!…]|요[.\s]/);
    for (const n of await canvasInk(page, '#codex canvas.kc-art')) assert.ok(n >= 5, `무기 그림(색 ${n}가지)`);
    assert.deepEqual(await overflowX(page), [], '정보 시트 가로 넘침');
    assert.ok(await page.evaluate(() => { const b = document.querySelector('#codex-body'); return getComputedStyle(b).overflowY === 'auto'; }), '길면 안에서 스크롤');
    await page.click('#codex-close');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'char-info');
    // 전설을 찾은 뒤에는 이름과 하는 일이 보인다
    await showHarnessTitle(page, expHistory(null), { ...M2_PROFILE, meta: { ...M2_PROFILE.meta, weapons: { pio: { found: ['milkyway'], open: [] } } } });
    await page.click('#char-pio');
    await page.click('#char-info');
    sheet = await sheetOf();
    assert.deepEqual(sheet.own[1].slice(0, 3), ['milkyway', 'sale', '은하수']);
    assert.notEqual(sheet.own[1][3], '마지막 보스를 잡으면 나옵니다');
    await page.click('#codex-close');
    // 도담: 포탑 · 전설(불꽃 요새)과 줍는 설치 무기 열하나 + 조작 보기 → 설명 카드
    await page.click('#char-dodam');
    await page.click('#char-info');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'info:dodam');
    sheet = await sheetOf();
    assert.deepEqual([sheet.own.map(w => w[0]), sheet.tiles.length], [['turret', 'fireTower'], 11]);
    assert.equal(sheet.intro, '조작 보기');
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

// 통합: 실제 게임(main.js)에서 캐릭터 칸이 보이고, 출동 단추로 고른 마을에 나간다.
for (const [width, height] of [[320, 568], ...EXP_SIZES]) {
  test(`${width}×${height} 통합 시작 화면(오너 프로필): 마을 단추 · 캐릭터 칸 셋 · 출동 단추 · 단계 · 도감 줄 · 도전 과제, 겹침·가로 넘침 없음`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    try {
      await withProfile(page, OWNER);
      for (const sel of ['#title-village', '#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#step-row', '#codex-btn', '#achv-btn']) assert.ok(await visible(page, sel), `${sel} 보임`);
      const list = await rects(page, ['#title-village', '#char-pio', '#char-daol', '#char-dodam', '#start-btn', '#stage-row', '#codex-btn', '#achv-btn']);
      for (const r of list.filter(item => item.sel !== '#stage-row')) assert.ok(r.h >= 44, `${r.sel} 높이 ${r.h}`);
      assertLayout(list, width, height, `통합 ${width}×${height}`);
      assert.equal(await page.getAttribute('#start-btn', 'data-night'), 'orchard');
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
    assert.equal(await page.getAttribute('#mission-chip', 'aria-label'), `구출 ${mission.rescued}명, 목표 ${mission.goal}명`, '작가 §5.1 읽기 도우미');
    assertLayout(await rects(page, HUD_PARTS), 390, 844, '피오 HUD(구조 목표)');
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

// 도담: 칸 → 출동 → 설명 카드 → 도담 판(state.experiment builder, hud.character dodam). v0.39: 첫 창은 내 새 무기 · 속성 · 장비 한 장씩이고,
// 레벨 업 창의 무기 카드에는 종류 띠("새 무기")와 단계 점(지금 단계 + 이번에 켜지는 점)이 붙는다.
test('통합: 도담 칸 → 출동 → 설명 카드 → 도담 판, 첫 창 → 레벨 업 창의 카드 셋은 늘 서로 다른 종류이고, 종류 띠와 단계 점이 붙는다. 무기는 도담의 것만 나온다', async () => {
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
    assert.deepEqual(await page.evaluate(() => ['turret', 'mine', 'totem', 'scarecrow', 'fireTower'].filter(id => window.__afterlight.state.meta.open.includes(id))), ['turret', 'mine', 'totem', 'scarecrow'], '도담 무기는 모두 열려 있고 전설 불꽃 요새만 잠겼다');
    assert.equal(await page.locator('#exp-chip, #nofire-chip').count(), 0);
    assertLayout(await rects(page, HUD_PARTS), 390, 844, '도담 HUD');
    // 첫 창: 무기 · 속성 · 장비가 한 장씩(오너 테스트 #15 "카드세개에 어떤 종류던 한종류씩 세종류만"). 포탑은 처음부터 갖고 있어 안 나온다
    await page.waitForSelector('#cards.kit-start .kc-card', { timeout: 8000 });
    const { KIT_WEAPONS } = await import('../src/core/kit.js');
    const DODAM_OWN = KIT_WEAPONS.filter(item => item.chars[0] === 'dodam').map(item => item.id);
    const plates = () => page.$$eval('#cards [data-card]', list => list.map(b => [b.dataset.card, b.dataset.cat, b.querySelector('.kc-tag')?.textContent.trim() || '', b.querySelectorAll('.kc-pips i.on:not(.new)').length, b.querySelectorAll('.kc-pips i.new').length]));
    const first = await plates();
    assert.deepEqual(first.map(c => c[2]).sort(), ['무기', '속성', '장비'], JSON.stringify(first));
    const gun = first.find(c => c[1] === 'weapon');
    assert.ok(DODAM_OWN.includes(gun[0]) && gun[0] !== 'turret', gun[0]);
    await page.evaluate(() => window.__afterlight.card(0));
    await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
    // 레벨 업 창: 포탑은 1단계로 시작해 점 하나가 켜져 있고 하나가 새로 켜진다. 종류(무기 · 속성)는 가진 것에도 적힌다
    const offered = await page.evaluate(() => {
      const a = window.__afterlight;
      const s = a.state;
      const seen = new Set();
      for (let n = 0; n < 14; n++) {
        s.cards.pendingLevels = 1;
        for (let i = 0; i < 60 && s.phase !== 'cards'; i++) { s.player.hearts = s.player.maxHearts; a.fastForward(0.1); }
        for (const card of s.cards.offer || []) seen.add(card.id);
        if ((s.cards.offer || []).some(card => card.id === 'turret')) break;
        a.card(0);
      }
      return { seen: [...seen], phase: s.phase };
    });
    assert.equal(offered.phase, 'cards', JSON.stringify(offered));
    await page.waitForSelector('#cards.kit-level .kc-card', { timeout: 5000 });
    const level3 = await plates();
    assert.equal(new Set(level3.map(c => c[2])).size, 3, `세 장은 서로 다른 종류 ${JSON.stringify(level3)}`);
    assert.ok(offered.seen.filter(id => KIT_WEAPONS.some(item => item.id === id)).every(id => DODAM_OWN.includes(id)), `도담의 무기만 ${offered.seen}`);
    for (const [id, cat, tag, on, fresh] of level3) {
      const level = await page.evaluate(i => window.__afterlight.state.cards.owned[i] || 0, id);
      if (cat !== 'weapon' && cat !== 'element') continue;
      assert.equal(tag, cat === 'element' ? '속성' : '무기', `${id} 종류 "${tag}"`);
      if (level) assert.deepEqual([on, fresh], [level, 1], `${id}: 지금 ${level}단계 + 새 점 하나`);
    }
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
    const started = await page.evaluate(() => { window.__afterlight.start({ experiment: 'graze', seed: 3, embers: null }); return window.__afterlight.state?.experiment || null; });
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

test('통합: 디버그 start({ experiment: weaver })로 시작한 다올 판이 끝나면 결과(다올로 다시 출동 · 처치 몫)가 뜬다', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page } = env;
  try {
    await withProfile(page, OWNER);
    assert.equal(await page.evaluate(() => { window.__afterlight.start({ experiment: 'weaver', night: 'orchard' }); return window.__afterlight.state?.experiment || null; }), 'weaver');
    const end = await forwardToEnd(page);
    assert.equal(end.scene, 'result', JSON.stringify(end));
    await page.waitForSelector('.result-screen', { timeout: 15000 });
    assert.ok(await visible(page, '#go-daol.again'), '다올로 다시 출동');
    assert.deepEqual(await page.$$eval('#char-go .char-go', list => list.map(b => [b.id, b.dataset.experiment])), [['go-daol', 'weaver']]);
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
    assert.ok(await visible(page, '#rank-new'), '처음 받은 랭크는 최고 기록');
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    // 마을로 돌아가면 다올 칸에 최고 랭크 도장
    await page.evaluate(() => window.__afterlight.title());
    await page.waitForSelector('#char-daol');
    assert.equal((await page.textContent('#char-daol .ct-rank')).trim(), best);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// 도담 판을 끝까지(봇) → 결과: 단추는 도담으로 다시 출동 + 마을로, 처치 몫에 포탑(포탑 처치가 있으면).
test('통합: 디버그 start({ experiment: builder })로 시작한 도담 판이 끝나면 결과(도담으로 다시 출동 + 마을로, 처치 몫에 포탑)가 뜬다', async () => {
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
    assert.deepEqual(await page.$$eval('#char-go .char-go', list => list.map(b => [b.id, b.querySelector('b').textContent.trim()])), [['go-dodam', end.result === 'dawn' ? '갯마을 1단계' : '다시 출동']], '봇이 과수원 1단계를 깨면 다음 마을로 간다');
    assert.ok(await visible(page, '#village-btn'), '마을로');
    if (summary.byCause.turret > 0) assert.match(await page.textContent('#result-share'), /포탑|공성포/);
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// ───────────────── v0.21 성장과 10분 한 판: 마을 · 결과 차례 · 판 안 막·봉인·둥지 · 전설 · 5단계 ─────────────────
// 설계 afterlight-v021-growth.md §6 · §10, 글 afterlight-v021-copy.md(GROWTH_COPY). 판 밖 규칙은 growth.js 계약(§10.3)으로만 부른다.
const V21_PROFILE = {
  runs: 6, clears: 1, totalRescued: 140,
  met: { bori: true, dodam: true, rang: true, nuri: true },
  nights: { orchard: { runs: 6, clears: 1 } },
  characters: { pio: { runs: 4, clears: 1, fastestDawn: 571, bestLevel: 24, bestRank: 'B', bestScore: 64 }, daol: { runs: 2, clears: 0, fastestDawn: null, bestLevel: 14, bestRank: 'C', bestScore: 41 }, dodam: { runs: 0, clears: 0, fastestDawn: null, bestLevel: 0 } },
  meta: { shards: 130, people: 128, train: { heart: 1, power: 2, revive: 1 }, weapons: { pio: { found: [], open: [] }, daol: { found: [], open: [] }, dodam: { found: [], open: [] } }, pool: ['meteor'], forge: {}, buildings: { training: true, forge: true, tower: true }, seen: {} },
};
const v21Profile = (page, extra = {}) => page.evaluate(({ p, e }) => window.makeProfile([{ at: 1, result: 'dawn', time: 571, banked: 70, night: 'orchard', experiment: null }], { ...p, ...e, meta: { ...p.meta, ...(e.meta || {}) } }), { p: V21_PROFILE, e: extra });

test('순수 함수(v0.21): 글틀 채우기(조사) · 막 큰 글씨 · 결과 성장 몫 · 도달 줄 · 가장 멀리 · 다음 목표 차례 · 특기 묶음 · 성장 계약 · 봉인 무기 보이기', async () => {
  const { uiFill, uiIsLegend, uiSealedLook, uiStripWeapons } = await import('../src/ui/bag.js');
  const banner = await import('../src/ui/banner.js');
  const { uiActBannerModel } = banner;
  const { uiResultGrowth, uiReachLine, uiReachBest, uiNextGoal, uiResultSeq } = await import('../src/ui/result.js');
  const { uiTrainGroupOf, uiTrainMax, uiVillagePanel, uiVillageBuys } = await import('../src/ui/village.js');
  const { uiForgeEntries } = await import('../src/ui/forge.js');
  const { GROWTH_COPY } = await import('../src/core/growthCopy.js');
  const growth = await import('../src/growth.js');
  const { loadProfile } = await import('../src/save.js');
  // 조사는 앞 글자 받침으로(작가가 조사째 고쳐 쓸 수 있게)
  assert.equal(uiFill('{who}{이/가} 떨궈.', { who: '왕거미' }), '왕거미가 떨궈.');
  assert.equal(uiFill('{who}{이/가} 떨궈.', { who: '장수풍뎅이' }), '장수풍뎅이가 떨궈.');
  assert.equal(uiFill('{name}{을/를} 풀었어', { name: '톱날' }), '톱날을 풀었어');
  assert.deepEqual(['다올', '도담', '피오'].map(x => uiFill('{x}{으로/로}', { x })), ['다올로', '도담으로', '피오로']);
  assert.equal(uiFill('{n}막 {act} · {time}', { n: 2, act: '달밤', time: '5:12' }), '2막 달밤 · 5:12');
  assert.equal(uiFill('모르는 {열쇠}는 그대로', {}), '모르는 {열쇠}는 그대로');
  // 막 큰 글씨: v0.28 큰 글씨 "2막" · 작은 글씨는 그 막에 새로 나오는 적, 2초
  assert.deepEqual(uiActBannerModel({ act: 2, name: '2막' }), { act: 2, big: '2막', sub: '거미 등장', label: '2막', ms: 2000 });
  assert.equal(uiActBannerModel({ act: 3 }).sub, GROWTH_COPY.acts[3].sub.orchard);
  assert.deepEqual(uiActBannerModel({ act: 2, sea: '해무 바다' }, 'shore'), { act: 2, big: '해무 바다', sub: '', label: '해무 바다', ms: 2000, sea: true }, 'v0.35 바다에서는 막 번호 대신 바다의 이름');
  // 부엉이 둥지 방향은 캔버스(sealFx 가장자리 배지)가 그린다: UI 쪽 계산은 없앴다(겹쳐 그리지 않게)
  assert.equal(banner.uiEdgeArrow, undefined);
  // 못 연 무기 보이기(옛 가방): 찾음 → 이름 + 어디서 여나 · 못 찾은 전설 → 그림자 "???"
  assert.deepEqual(uiSealedLook('milkyway', false), { found: false, legend: true, secret: true, name: '???', word: '미발견', line: '마지막 보스를 잡으면 나옵니다' });
  assert.deepEqual([uiSealedLook('milkyway', true).name, uiSealedLook('milkyway', true).line], ['은하수', '대장간에서 구매']);
  // 가방 줄 무기 칸 넷(WEAPON_SLOTS): 가진 무기 → 열린 무기 → 봉인 차례로 고르고, 보이는 순서는 무기 차례 그대로
  const w5 = (levels, sealed) => ['split', 'firefly', 'orbit', 'meteor', 'milkyway'].map((id, i) => ({ id, level: levels[i], sealed: sealed.includes(id) }));
  assert.deepEqual(uiStripWeapons(w5([1, 0, 0, 0, 0], ['orbit', 'meteor', 'milkyway'])).map(w => w.id), ['split', 'firefly', 'orbit', 'meteor']);
  assert.deepEqual(uiStripWeapons(w5([3, 2, 0, 0, 1], ['orbit', 'meteor'])).map(w => w.id), ['split', 'firefly', 'orbit', 'milkyway'], '가진 전설이 칸을 얻는다');
  assert.deepEqual(uiStripWeapons(w5([3, 0, 2, 1, 4], [])).map(w => w.id), ['split', 'orbit', 'meteor', 'milkyway'], '가진 무기 넷이면 안 가진 것이 빠진다');
  // 결과 성장 몫: applyRun growth가 먼저, 없으면 요약의 shards
  assert.equal(uiResultGrowth({}, {}), null);
  const g1 = uiResultGrowth({ shards: { total: 50, parts: [{ id: 'time', n: 300, amount: 50 }] } }, {});
  assert.deepEqual([g1.total, g1.parts.length, g1.people, g1.seals, g1.opened], [50, 1, 0, [], []]);
  const g2 = uiResultGrowth({}, { growth: { shards: 146, parts: [{ id: 'villagers', n: 34, amount: 34 }, { id: 'kills', amount: 0 }], people: 34, newSeals: ['meteor', { weapon: 'milkyway' }], opened: ['forge', 'nope'] } });
  assert.deepEqual([g2.total, g2.parts.map(p => p.id), g2.people, g2.seals, g2.opened], [146, ['villagers'], 34, ['meteor', 'milkyway'], ['forge']]);
  assert.ok(uiResultSeq(g2) > uiResultSeq({ ...g2, seals: [] }) && uiResultSeq(null) === 0, '봉인이 있으면 도장이 그만큼 늦게');
  // 도달 줄(작가 §4): 막별 줄, 새벽 판은 없다
  assert.equal(uiReachLine({ result: 'fallen', act: 1, time: 168 }), '1막 · 2:48');
  assert.equal(uiReachLine({ result: 'fallen', act: 2, time: 312 }), '2막 · 5:12');
  assert.equal(uiReachLine({ result: 'fallen', act: 3, time: 483 }), '3막 · 8:03');
  assert.equal(uiReachLine({ result: 'dawn', act: 3, time: 600 }), '');
  assert.equal(uiReachLine({ result: 'fallen', time: 200 }), '', '막을 모르는 옛 요약');
  // 가장 멀리: 지난 판들보다 멀면(막이 모든 기록에 있으면 막 → 시간), 첫 판·새벽을 본 적이 있으면 없음
  const hist = (...entries) => ({ profile: { history: entries } });
  assert.equal(uiReachBest({ result: 'fallen', act: 2, time: 300 }, hist({ act: 1, time: 400 }, { act: 2, time: 300 })), true);
  assert.equal(uiReachBest({ result: 'fallen', act: 1, time: 300 }, hist({ act: 2, time: 200 }, { act: 1, time: 300 })), false);
  assert.equal(uiReachBest({ result: 'fallen', act: 2, time: 300 }, hist({ time: 320 }, { time: 300 })), false, '막이 없는 옛 기록은 시간으로');
  assert.equal(uiReachBest({ result: 'fallen', act: 2, time: 300 }, hist({ time: 300 })), false, '첫 판은 꼬리표 없음');
  assert.equal(uiReachBest({ result: 'fallen', act: 2, time: 300 }, hist({ result: 'dawn', time: 500 }, { time: 300 })), false);
  assert.equal(uiReachBest({ result: 'fallen', act: 1, time: 10 }, { growth: { best: true }, profile: { history: [] } }), true, 'core가 주면 그 값');
  // 다음 목표 차례(v0.36): 망루 → 이번 판에 가장 많이 때린 무기 강화 → 진화 횟수 → 살 수 있는 무기(전설 먼저, 그다음 비싼 것) → 배울 훈련 → 쓰러진 자리
  const base = loadProfile({ getItem: () => null });
  // arms: [] = v0.36에 새로 시작한 저장(없으면 옛 저장으로 보고 쓰던 무기를 모두 남긴다)
  const prof = meta => ({ ...base, runs: 3, tutorialDone: true, meta: { arms: [], buildings: { training: true, forge: true, tower: false }, ...meta } });
  const fallen2 = { result: 'fallen', act: 2, time: 300, character: 'pio' };
  const gOf = (extra = {}) => ({ total: 0, parts: [], people: 0, seals: [], opened: [], ...extra });
  assert.equal(uiNextGoal({ result: 'dawn', act: 3, character: 'pio' }, { profile: prof({ shards: 999 }) }, gOf({ opened: ['tower'] })), GROWTH_COPY.result.next.tower);
  assert.equal(uiNextGoal({ ...fallen2, items: { grenade: 3, split: 2 }, byWeapon: { grenade: { dmg: 90 }, split: { dmg: 10 } } }, { profile: prof({ shards: 200 }) }, gOf()), '대장간에서 유탄 강화 가능!');
  assert.equal(uiNextGoal({ ...fallen2, items: { bubble: 3, split: 2 }, byWeapon: { bubble: { dmg: 90 }, split: { dmg: 10 } } }, { profile: prof({ shards: 200 }) }, gOf()), '대장간에서 탄환 강화 가능!', '아직 안 산 무기(상자에서 주운 중력구)는 강화할 수 없다');
  assert.equal(uiNextGoal(fallen2, { profile: prof({ shards: 3000 }) }, gOf()), '대장간에서 진화 횟수를 늘릴 수 있습니다');
  assert.equal(uiNextGoal(fallen2, { profile: prof({ shards: 3000, evo: 3, weapons: { pio: { found: ['milkyway'], open: [] } } }) }, gOf()), '대장간에서 은하수 구매 가능!', '진화 횟수를 다 샀으면 전설부터');
  assert.equal(uiNextGoal(fallen2, { profile: prof({ shards: 1300 }) }, gOf()), '대장간에서 고리탄 구매 가능!', '살 수 있는 가장 비싼 내 무기');
  const { META } = await import('../src/core/config.js');
  const price = id => META.train.find(item => item.id === id).cost[0]; // 값은 표에서 읽는다(v0.33에서 20% 올렸다)
  assert.equal(uiNextGoal(fallen2, { profile: prof({ shards: Math.min(...META.train.filter(item => !item.char || item.char === 'pio').map(item => item.cost[0])) }) }, gOf()), GROWTH_COPY.result.next.train);
  assert.equal(uiNextGoal(fallen2, { profile: prof({ shards: 0 }) }, gOf()), '왕거미를 잡으면 3막으로 넘어갑니다');
  const sunk = { ...fallen2, night: 'shore', voyage: { stage: 2, at: 'kingOcto', saved: 60, swept: 4, parts: [] } };
  assert.equal(uiNextGoal(sunk, { profile: prof({ shards: 0 }) }, gOf()), '대왕문어를 잡으면 더 먼 바다로 나아갑니다', '그 마을의 보스 이름. 바다에는 막 번호가 없다');
  assert.equal(uiNextGoal({ ...sunk, act: 3 }, { profile: prof({ shards: 0 }) }, gOf()), '이무기만 잡으면 클리어!');
  assert.equal(uiNextGoal({ ...fallen2, act: 3, bossAt: 540 }, { profile: prof({ shards: 0 }) }, gOf()), '장수풍뎅이만 잡으면 클리어!');
  assert.equal(uiNextGoal({ ...fallen2, act: 1 }, { profile: prof({ shards: 0 }) }, gOf()), '왕밤송이를 잡으면 2막으로 넘어갑니다');
  // 특기 묶음: 캐릭터 id로 시작하는 특기 · 그 밖은 공통
  assert.deepEqual(['heart', 'power', 'pioRate', 'daolField', 'dodamExtra'].map(uiTrainGroupOf), ['common', 'common', 'pio', 'daol', 'dodam']);
  // 성장 계약(stub 또는 core-m): 다음 비용 · 사기(새 프로필) · 해방 · 살 수 있는 수
  const p0 = prof({ shards: 2000 });
  assert.equal(growth.trainCost(p0, 'heart'), price('heart'));
  assert.equal(growth.trainCost(p0, 'pioExtra'), price('pioExtra'), '특기도 같은 계약');
  const bought = growth.buyTraining(p0, 'pioExtra');
  assert.ok(bought.ok && bought.profile !== p0 && bought.profile.meta.shards === 2000 - price('pioExtra') && bought.profile.meta.train.pioExtra === 1);
  assert.equal(p0.meta.shards, 2000, '순수 함수(원래 프로필은 그대로)');
  assert.equal(growth.buyTraining(prof({ shards: 10 }), 'heart').ok, false);
  assert.deepEqual([uiTrainMax(p0, 'heart'), uiTrainMax(p0, 'power'), uiTrainMax(p0, 'pioExtra'), uiTrainMax(p0, 'revive')], [3, 5, 2, 1]);
  // v0.39 대장간 묶음은 캐릭터 셋뿐이다(함께 쓰는 무기가 없다, 오너 테스트 #15). 처음부터 있는 무기 일곱, 나머지는 엽전으로 산다(값은 kit.js KIT_WEAPONS의 price). 끝은 전설
  assert.deepEqual(uiForgeEntries(p0, 'dodam').map(e => `${e.id}:${e.state}`), ['turret:open', 'totem:open', 'anvil:open', 'ballista:open', 'pylon:open', 'spikes:open', 'landmine:open', 'top:sale', 'scarecrow:sale', 'flamer:sale', 'lamp:sale', 'cart:sale', 'fireTower:unknown']);
  assert.deepEqual(['pio', 'daol', 'dodam'].map(char => uiForgeEntries(p0, char).length), [13, 14, 13]);
  assert.deepEqual(uiForgeEntries(p0, 'daol').filter(e => e.state === 'sale').map(e => `${e.id}:${e.cost}`), ['spray:300', 'orbit:500', 'gong:700', 'hoop:900', 'kite:1000', 'flail:1200']);
  const met = prof({ shards: 2000, pool: ['hoop'] });
  assert.deepEqual(uiForgeEntries(met, 'daol').filter(e => e.id === 'hoop').map(e => [e.cost, e.full, e.canBuy]), [[450, 900, true]], '무기 상자에서 만나 본 무기는 반값');
  const pu = prof({ shards: 3400, weapons: { pio: { found: ['milkyway'], open: [] } } });
  assert.equal(growth.canBuyWeapon(pu, 'pio', 'milkyway'), true);
  assert.equal(growth.canBuyWeapon(pu, 'daol', 'moonHalo'), false, '못 찾은 전설은 못 산다');
  const un = growth.buyWeapon(pu, 'pio', 'milkyway');
  assert.ok(un.ok && un.profile.meta.weapons.pio.open.includes('milkyway') && growth.metaFor(un.profile, 'pio').open.includes('milkyway'));
  const hoop = growth.buyWeapon(pu, 'daol', 'hoop');
  assert.ok(hoop.ok && hoop.profile.meta.shards === 2500 && hoop.profile.meta.arms.includes('hoop'));
  assert.deepEqual(['pio', 'daol', 'dodam'].map(char => growth.forgeWeapons(hoop.profile, char).find(e => e.id === 'hoop')?.state), [undefined, 'open', undefined], '무기는 한 캐릭터의 것이다');
  assert.equal(growth.buyWeapon(pu, 'pio', 'hoop').reason, 'unknown', '다른 캐릭터의 무기는 살 수 없다');
  assert.ok(growth.affordableCount(pu) >= 1 && growth.affordableCount(prof({ shards: 0 })) === 0);
  // 할 수 있는 것: 가진 무기 강화(200엽전)와 살 수 있는 무기. 3,400이면 내 무기 모두(피오는 찾은 전설까지)
  assert.deepEqual(uiVillageBuys(pu).chars, { pio: 13, daol: 13, dodam: 12 });
  // 진화 횟수: 처음 두 번 → 3,000 · 8,000 · 20,000(제한 없음). 대장간이 열려야 산다
  assert.deepEqual(growth.evoState(p0), { max: 2, next: 3, cost: 3000, canBuy: false });
  const evo1 = growth.buyEvo(prof({ shards: 31000 }));
  assert.deepEqual([evo1.ok, evo1.profile.meta.shards, growth.evoState(evo1.profile)], [true, 28000, { max: 3, next: 4, cost: 8000, canBuy: true }]);
  const evo3 = growth.buyEvo(growth.buyEvo(evo1.profile).profile);
  assert.deepEqual([evo3.ok, evo3.profile.meta.shards, growth.evoState(evo3.profile)], [true, 0, { max: null, next: null, cost: null, canBuy: false }]);
  assert.equal(growth.buyEvo(evo3.profile).reason, 'max');
  assert.equal(growth.buyEvo(prof({ shards: 5000, buildings: { training: true, forge: false, tower: false } })).reason, 'locked');
  // 잠긴 건물: 작가의 열리는 조건 한 줄
  const locked = uiVillagePanel(prof({ buildings: { training: true, forge: false, tower: false } }), { tab: 'forge' });
  assert.match(locked, new RegExp(`id="locked-line">${GROWTH_COPY.buildings.forge.locked}<`));
  assert.equal(uiIsLegend({ id: 'split' }), false);
});

test('하네스 마을(v0.36): 시작 화면 마을 단추(점) → 마을(그림 칸 · 엽전 · 식구) → 훈련 배우기(확인 → 구매, 엽전 줄어듦, 소리) · 모자람 · 최대 · 특기 → 대장간(진화 횟수 · 가진 무기 · 파는 무기 · 큰 창에서 사기) → 망루(기록 · 도전 과제) → 잠긴 건물 조건 줄 → 나가기', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
  try {
    const profile = await v21Profile(page, { meta: { arms: [], shards: 990, train: { heart: 1, power: 1, revive: 1 } } });
    await page.evaluate(p => window.ui.showTitle(p), profile);
    // 시작 화면: 마을 단추 · 가진 엽전 · 새로 할 수 있는 게 있으면 금빛 점
    assert.match(await t('#title-village'), /^마을 ?990$/);
    assert.equal(await page.locator('#title-village .vb-dot').count(), 1);
    assert.match(await page.getAttribute('#title-village', 'aria-label'), /^마을, 구매 가능 \d+개$/);
    await page.click('#title-village');
    await page.waitForSelector('#village');
    assert.equal(await page.evaluate(() => window.ui.villageOpen()), 'training');
    // v0.22 마을 첫 안내(§8.4) "훈련 하나 사 보기"는 이미 훈련을 배운 플레이어에겐 안 나온다(coachTrain 없음)
    assert.deepEqual((await calls(page)).filter(c => c[0] === 'village' || c[0] === 'seen'), [['seen', 'village'], ['village', true]]);
    assert.equal(await page.locator('#village-first').count(), 0, 'v0.28: 첫 방문 설명 줄은 없다(그림과 악사 랑이 맞이한다)');
    assert.equal(await page.getAttribute('#village-shards', 'aria-label'), '엽전 990개');
    assert.equal(await page.getAttribute('#village-people', 'aria-label'), '마을 주민 128명');
    assert.equal(await t('#village-title'), '등대 마을');
    assert.ok(await page.evaluate(() => document.querySelector('#village-art').width > 0), '마을 그림 칸이 그려진다');
    assert.match(await t('#village-keeper'), /^랑 /);
    // 훈련 9종(모두) → 첫 탭 "배울까요?"(확인) → 두 번째 탭에 배운다: 엽전 990 → 390(값 600), 단계 점 1 → 2, 소리 cue 'train'
    assert.equal(await page.locator('#train-list .tr-row').count(), 9);
    assert.match(await page.getAttribute('#train-power', 'class'), /\bcan\b/);
    await page.click('#train-power');
    assert.match(await page.getAttribute('#train-power', 'class'), /\bask\b/);
    assert.match(await t('#train-power .tr-cost'), /한 번 더 누르기 ?600/);
    assert.equal((await calls(page)).filter(c => c[0] === 'train').length, 0, '확인만 하고 아직 안 샀다');
    await page.click('#train-power');
    assert.deepEqual((await calls(page)).filter(c => c[0] === 'train'), [['train', 'power', true]]);
    assert.deepEqual(await page.evaluate(() => window.cues.at(-1)), { type: 'train', id: 'power', level: 2, cost: 600 });
    await page.waitForFunction(() => document.querySelector('#village-shards b').textContent === '390', null, { timeout: 2000 });
    assert.equal(await page.getAttribute('#village-shards', 'aria-label'), '엽전 390개');
    assert.equal(await page.locator('#train-power .tr-pips i.on').count(), 2);
    assert.equal(await page.locator('#train-power .tr-pips i').count(), 5);
    assert.match(await t('#village-keeper'), /오, 금방 배우네/, '배운 뒤 랑의 한마디');
    // 모자라면 회색: 눌러도 사지 않고 "엽전 부족"
    assert.match(await page.getAttribute('#train-heart', 'class'), /\bshort\b/);
    await page.click('#train-heart');
    assert.equal((await calls(page)).filter(c => c[0] === 'train').length, 1);
    assert.equal(await t('#toast'), '엽전 부족');
    // 다 올린 훈련은 "최대"
    assert.match(await page.getAttribute('#train-revive', 'class'), /\bmax\b/);
    assert.match(await t('#train-revive .tr-cost'), /최대/);
    // 확인 상태는 다른 곳을 누르면 풀린다
    await page.click('#train-reach');
    assert.match(await page.getAttribute('#train-reach', 'class'), /\bask\b/);
    await page.click('#village-keeper');
    assert.doesNotMatch(await page.getAttribute('#train-reach', 'class'), /\bask\b/);
    // 끌림까지 사면 190이 남는다(아래 대장간의 200이 모자라게)
    await page.click('#train-reach');
    await page.click('#train-reach');
    await page.waitForFunction(() => document.querySelector('#village-shards b').textContent === '190', null, { timeout: 2000 });
    // 특기 묶음: 피오 특기 3종
    await page.click('#tgroup-pio');
    assert.deepEqual(await page.$$eval('#train-list .tr-row', l => l.map(b => b.id)), ['train-pioRate', 'train-pioReach', 'train-pioExtra']);
    assert.equal(await t('.vl-role'), '피오 전용');
    assert.match(await t('#train-pioExtra .tr-line'), /^탄환 \+1발$/, '단계마다 다른 줄(levels)');
    // 대장간: 처음 열면 모루의 자기소개, 방금 한 캐릭터의 무기부터
    await page.click('#vtab-forge');
    // v0.22: 대장간이 처음 열리면 강화 안내 한 번(coachForge)
    assert.deepEqual((await calls(page)).filter(c => c[0] === 'seen').map(c => c[1]), ['village', 'forge', 'coachForge']);
    assert.match(await t('#village-keeper'), /^모루 여기가 내 대장간이야/);
    assert.deepEqual(await page.$$eval('#forge-chars button', l => l.map(b => [b.id, b.getAttribute('aria-pressed')])), [['fchar-pio', 'true'], ['fchar-daol', 'false'], ['fchar-dodam', 'false']], '묶음은 캐릭터 셋, 방금 한 피오부터');
    // 진화 횟수: 맨 위 칸. 처음은 두 번, 다음 값 3,000(모자라면 회색, 눌러도 안 산다)
    assert.equal(await page.getAttribute('#evo-card', 'aria-label'), '진화 횟수 한 판에 2번');
    assert.match(await page.getAttribute('#evo-buy', 'class'), /\bshort\b/);
    assert.match(await t('#evo-buy'), /3,000$/);
    await page.click('#evo-buy');
    assert.equal(await t('#village-keeper'), '모루 엽전이 모자란데?');
    // 가진 무기는 별 다섯 칸, 파는 무기는 값(상자에서 만나 본 무기는 반값). 파는 것은 싼 것부터
    const shelf = id => page.$$eval(`#${id} .fw-item`, l => l.map(li => [li.dataset.weapon, li.dataset.state, li.querySelector('.fu-price b')?.textContent || li.querySelector('.fw-lock')?.textContent.trim() || li.querySelectorAll('.st.on').length, li.querySelector('.fw-half')?.textContent || null]));
    assert.deepEqual(await shelf('forge-mine'), ['split', 'scatter', 'snipe', 'gatling', 'grenade', 'boomerang', 'firefly'].map(id => [id, 'open', 0, null]));
    assert.deepEqual(await shelf('forge-sale'), [['pong', 'sale', '700', null], ['ringshot', 'sale', '900', null], ['meteor', 'sale', '1,100', '반값'], ['twin', 'sale', '1,500', null], ['bubble', 'sale', '1,600', null], ['milkyway', 'unknown', '마지막 보스를 잡으면 나옵니다', '전설']]);
    // 모자란 무기: 큰 창은 열리고(무엇을 하는 무기인지 보고 고른다) 사기 단추를 눌러도 안 산다
    await page.click('#fw-open-pong');
    assert.equal(await t('#fd-name'), '연쇄탄');
    assert.equal(await page.locator('#forge-sheet canvas.kc-art').count(), 2, '지금 모습과 진화한 모습');
    assert.equal(await page.locator('#fd-stars .fd-star').count(), 5);
    assert.match(await page.getAttribute('#fd-buy', 'class'), /\bshort\b/, '엽전 190 < 700');
    await page.click('#fd-buy');
    assert.equal(await t('#toast'), '엽전 부족');
    assert.equal((await calls(page)).filter(c => c[0] === 'buy').length, 0);
    await page.click('#fd-close');
    assert.equal(await page.locator('#forge-sheet').count(), 0);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'fw-open-pong', '닫으면 누르던 칸으로');
    // 못 찾은 전설: 이름을 가리고 어디서 나오는지만. 눌러도 안 열린다
    assert.equal(await t('#forge-milkyway .fw-name'), '???');
    await page.click('#fw-open-milkyway', { force: true });
    assert.equal(await page.locator('#forge-sheet').count(), 0);
    // 가진 무기: 강화 단추(엽전 190 < 200)
    await page.click('#fw-open-split');
    assert.match(await page.getAttribute('#fd-up', 'class'), /\bshort\b/, '엽전 190 < 200');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#forge-sheet').count(), 0, 'Esc는 큰 창만 닫는다');
    assert.equal(await page.evaluate(() => window.ui.villageOpen()), 'forge');
    // 전설을 찾은 부자: 다시 열면 대장간 탭을 기억한다 → 무기 사기(한 번 누르면 산다) → 가진 무기로 옮겨 가고 소리 cue 'unseal'
    const rich = await v21Profile(page, { meta: { arms: [], shards: 7900, weapons: { ...V21_PROFILE.meta.weapons, pio: { found: ['milkyway'], open: [] } } } });
    await page.evaluate(p => window.ui.showVillage(p), rich);
    assert.equal(await page.evaluate(() => window.ui.villageOpen()), 'forge');
    await page.click('#fchar-daol');
    await page.click('#fw-open-flail');
    await page.click('#fd-buy');
    assert.deepEqual((await calls(page)).filter(c => c[0] === 'buy'), [['buy', 'daol', 'flail', true]]);
    assert.deepEqual(await page.evaluate(() => window.cues.at(-1)), { type: 'unseal', char: 'daol', weapon: 'flail', legend: false, cost: 1200 });
    assert.equal(await page.getAttribute('#forge-sheet', 'data-state'), 'open', '산 자리에서 바로 강화할 수 있다');
    assert.ok(await visible(page, '#fd-up'));
    await page.click('#fd-close');
    assert.ok((await shelf('forge-mine')).some(w => w[0] === 'flail') && !(await shelf('forge-sale')).some(w => w[0] === 'flail'));
    // 전설: 엽전 3,000을 쓰기 전에 무엇을 하는 무기인지 보인다
    await page.click('#fchar-pio');
    assert.deepEqual((await shelf('forge-sale')).at(-1), ['milkyway', 'sale', '3,000', '전설'], 'v0.32 네 자리 값은 쉼표를 넣는다');
    await page.click('#fw-open-milkyway');
    assert.match(await t('#forge-sheet .fd-show'), /빛줄기가 내 주위를 돌면서 적을 꿰뚫습니다/);
    await page.click('#fd-buy');
    assert.deepEqual(await page.evaluate(() => window.cues.at(-1)), { type: 'unseal', char: 'pio', weapon: 'milkyway', legend: true, cost: 3000 });
    await page.click('#fd-close');
    assert.equal(await page.getAttribute('#forge-milkyway', 'data-state'), 'open');
    // 진화 횟수: 비싸서 두 번 누른다. 7,900 - 1,200 - 3,000 = 3,700 → 세 번째 진화 3,000 → 700
    await page.click('#evo-buy');
    assert.match(await t('#evo-buy'), /한 번 더 누르기/);
    assert.equal((await calls(page)).filter(c => c[0] === 'evo').length, 0, '확인만 하고 아직 안 샀다');
    await page.click('#evo-buy');
    assert.deepEqual((await calls(page)).filter(c => c[0] === 'evo'), [['evo', true]]);
    assert.equal(await page.getAttribute('#evo-card', 'aria-label'), '진화 횟수 한 판에 3번');
    assert.equal(await page.locator('#evo-card .fe-pips .on').count(), 2);
    assert.match(await t('#evo-buy'), /8,000$/, '다음 값');
    await page.waitForFunction(() => document.querySelector('#village-shards b').textContent === '700', null, { timeout: 2000 });
    // 옛 저장(무기를 엽전으로 풀던 v0.27)은 쓴 엽전을 돌려받는다: 대장간에 한 줄
    const old = await v21Profile(page, { meta: { shards: 40, refund: 160 } });
    await page.evaluate(p => window.ui.showVillage(p), old);
    assert.match(await t('#forge-refund'), /^무기가 개편되어 엽전 160개를 돌려받았습니다$/);
    await page.evaluate(p => window.ui.showVillage(p), rich);
    // 다른 캐릭터: 도담을 고르면 모루가 제자를 반긴다
    await page.click('#fchar-dodam');
    assert.match(await t('#village-keeper'), /도담이 왔냐/);
    assert.deepEqual([...await shelf('forge-mine'), ...await shelf('forge-sale')].map(w => w[0]), ['turret', 'totem', 'anvil', 'ballista', 'pylon', 'spikes', 'landmine', 'top', 'scarecrow', 'flamer', 'lamp', 'cart', 'fireTower']);
    // 망루: 기록 셋 · 도전 과제(판이 위에 열리고 Esc는 판만 닫는다)
    await page.click('#vtab-tower');
    assert.equal(await page.locator('#tower-deep').count(), 0, 'v0.27: 깊은 밤은 5단계가 되었다(망루는 기록 · 도전 과제)');
    assert.equal(await page.locator('#tower-records tbody tr').count(), 3);
    assert.match(await t('#tower-records tr[data-char="pio"]'), /피오 ?클리어 · 9:31 ?B ?64/);
    await page.click('#tower-achv');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'achv');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
    assert.equal(await page.evaluate(() => window.ui.villageOpen()), 'tower', 'Esc는 도전 과제 판만 닫는다');
    assert.deepEqual(await overflowX(page), [], '마을 가로 넘침');
    const foot = await rects(page, ['#village-leave', '#vtab-training', '#vtab-forge', '#vtab-tower']);
    for (const r of foot) assert.ok(!r.missing && r.h >= 44 && r.bottom <= 640.5 && r.y >= 640 * 0.75, `${r.sel} 아래쪽 엄지 자리 ${JSON.stringify(r)}`);
    assertLayout(foot, 360, 640, '마을 아래 줄');
    // 나가기 → 시작 화면
    await clearCalls(page);
    await page.click('#village-leave');
    assert.deepEqual(await calls(page), [['village', false]]);
    assert.equal(await page.evaluate(() => window.ui.villageOpen()), null);
    // 잠긴 건물: 탭은 눌리고 열리는 조건 한 줄(작가 locked)
    const lockedProfile = await v21Profile(page, { meta: { buildings: { training: true, forge: false, tower: false }, seen: { village: true } } });
    await page.evaluate(p => window.ui.showVillage(p), lockedProfile);
    assert.equal(await page.locator('#village-first').count(), 0, '설명 줄 없음');
    await page.click('#vtab-forge');
    assert.match(await page.getAttribute('#vtab-forge', 'class'), /\blocked\b/);
    assert.equal(await t('#locked-line'), '대장장이 모루를 구하면 열립니다', 'PM 결정 D1: 대장간은 모루를 구하면 열린다');
    await page.click('#vtab-tower');
    assert.equal(await t('#locked-line'), '한 번 클리어하면 열립니다');
    // Esc도 나가기
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.ui.villageOpen()), null);
    assert.ok(await visible(page, '#char-pick'));
    assert.doesNotMatch(await page.textContent('#screen'), /[→✓★●○♥✕]/);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

for (const [width, height] of [[320, 568], [411, 829], [749, 702]]) {
  test(`${width}×${height} 하네스 마을 배치(v0.21): 훈련장 · 대장간 · 망루 · 잠김이 화면 안, 엄지 자리 단추 44px 이상, 겹침·가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      const profile = await v21Profile(page, { meta: { shards: 500 } });
      await page.evaluate(p => window.ui.showVillage(p), profile);
      await page.waitForSelector('#village');
      for (const tab of ['training', 'forge', 'tower']) {
        await page.click(`#vtab-${tab}`);
        assert.deepEqual(await overflowX(page), [], `${tab} 가로 넘침`);
        const list = await rects(page, ['#village-shards', '#village-title', '#village-people', '#village-leave', '#vtab-training', '#vtab-forge', '#vtab-tower']);
        assertLayout(list, width, height, `${width}×${height} ${tab}`);
        for (const r of list.slice(3)) assert.ok(r.h >= 44 && r.w >= 44, `${tab}: ${r.sel} ${JSON.stringify(r)}`);
        // 건물 안은 스크롤된다(아래 단추 줄과 겹치지 않는다)
        const body = await page.evaluate(() => { const b = document.querySelector('#village-body').getBoundingClientRect(); const f = document.querySelector('.vl-foot').getBoundingClientRect(); return { bottom: b.bottom, foot: f.top }; });
        assert.ok(body.bottom <= body.foot + 0.5, `${tab}: 건물 안이 단추 줄 위에서 끝난다 ${JSON.stringify(body)}`);
      }
      // 줄 단추(훈련 · 해방)도 44px 이상
      await page.click('#vtab-training');
      const row = (await rects(page, ['#train-heart']))[0];
      assert.ok(row.h >= 44 && row.right <= width + 0.5, `훈련 줄 ${JSON.stringify(row)}`);
      await page.click('#vtab-forge');
      for (const group of ['pio', 'daol', 'dodam']) {
        await page.click(`#fchar-${group}`);
        const cells = await page.$$eval('#forge-list .fw-item', l => l.map(li => {
          const box = li.getBoundingClientRect();
          const b = li.querySelector('.fw-card').getBoundingClientRect();
          const name = li.querySelector('.fw-name');
          return { id: li.dataset.weapon, x: box.left, right: box.right, btn: [b.width, b.height], cut: name.scrollWidth - name.clientWidth, spill: [...li.querySelectorAll('*')].filter(el => !el.closest('.fw-up, .fw-half')).some(el => { const e = el.getBoundingClientRect(); return e.width > 0 && (e.right > box.right + 1 || e.left < box.left - 1); }),
            tags: [...li.querySelectorAll('.fw-up, .fw-half')].every(el => { const e = el.getBoundingClientRect(); return e.left >= 0 && e.right <= innerWidth && e.right <= box.right + 8 && e.left >= box.left - 8; }) }; // 귀퉁이 딱지는 조금 튀어나온다
        }));
        for (const c of cells) {
          assert.ok(c.x >= -0.5 && c.right <= width + 0.5 && !c.spill && c.tags && c.cut <= 1, `${group} ${JSON.stringify(c)}`);
          assert.ok(c.btn[0] >= 44 && c.btn[1] >= 44, `${group} ${c.id} 무기 칸 ${c.btn}`);
        }
        // 큰 창: 머리 줄 · 그림 · 별 다섯 줄 · 단추 줄이 화면 안(넘치면 가운데만 스크롤)
        await page.click(`#forge-list .fw-item[data-state="open"] .fw-card`);
        const sheet = await rects(page, ['#fd-name', '#fd-close', '#fd-look-0', '#fd-look-2', '#fd-try', '#fd-up']);
        for (const r of sheet) assert.ok(!r.missing && r.x >= -0.5 && r.right <= width + 0.5 && r.y >= -0.5 && r.bottom <= height + 0.5, `${group} 큰 창 ${JSON.stringify(r)}`);
        for (const r of sheet.filter(item => /close|try|up/.test(item.sel))) assert.ok(r.h >= 44 && r.w >= 44, `${group} 큰 창 단추 ${JSON.stringify(r)}`);
        assert.deepEqual(await overflowX(page), [], `큰 창 ${group} 가로 넘침`);
        await page.click('#fd-close');
        assert.deepEqual(await overflowX(page), [], `대장간 ${group} 가로 넘침`);
      }
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// 결과(v0.21): 쓰러진 2막 판. 엽전 항목 넷 · 식구 34 · 대장간 열림 · 별똥별 봉인, 지금 풀 수 있으니 다음 목표는 대장간
const V21_RESULT = {
  summary: { result: 'fallen', time: 372, banked: 34, kills: 412, act: 2, character: 'pio', deathCause: 'moth', midbossDefeatedAt: 190, night: 'orchard', mission: { rescued: 34, goal: 90, done: false }, byCause: { shot: 200, firefly: 80 }, items: { split: 3, firefly: 3, flint: 1 } },
  growth: { shards: 146, parts: [{ id: 'villagers', n: 34, amount: 34 }, { id: 'time', n: 372, amount: 62 }, { id: 'kills', n: 412, amount: 20 }, { id: 'midboss', n: 1, amount: 30 }], people: 34, newSeals: ['meteor'], opened: ['forge'] },
};
for (const [width, height] of [[320, 568], [390, 844]]) {
  test(`${width}×${height} 하네스 결과(v0.21): 도달 줄(가장 멀리) → 받은 엽전 항목이 하나씩 · 합계 → 마을 주민 +N · 대장간 열림 → 찾은 봉인 → 도장(늦게) → 다음 목표, 마을로(점) → 마을, 동작 줄이기면 바로`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
    const show = (summary, growth, meta = {}, history = [{ at: 1, result: 'fallen', time: 300, experiment: null }, { at: 2, result: 'fallen', time: 372, experiment: null }]) => page.evaluate(({ s, g, m, h }) => {
      window.cues.length = 0;
      const profile = window.makeProfile(h, { meta: { shards: 246, buildings: { training: true, forge: true, tower: false }, weapons: { pio: { found: ['meteor'], open: [] } }, seen: { village: true }, ...m } });
      window.ui.showResult(s, [], null, { profile, growth: g, defeatHint: '빨간 원이 다 차기 전에 밖으로 피하세요.', found: { evolutions: { lit: 0, total: 12 }, monsters: { lit: 4, total: 11 }, items: { lit: 6, total: 28 }, newly: [], rankRecord: false } });
    }, { s: summary, g: growth, m: meta, h: history });
    try {
      await show({ ...V21_RESULT.summary, rank: { grade: 'C', score: 46, parts: RANK_PARTS_C, goal: 90, rescued: 34, missionMet: false } }, V21_RESULT.growth);
      // 1. 얼마나 갔나: 막 줄(1막 · 2막까지 불) · 제목(어떻게 끝났나) · 도달 줄 + 가장 멀리
      assert.equal(await t('#result-title'), '쓰러졌습니다');
      assert.match(await t('#result-reach'), /^2막 · 6:12 ?최고 기록$/);
      assert.equal(await t('#reach-best'), '최고 기록');
      assert.deepEqual(await page.$$eval('#result-acts .at-seg', l => l.map(el => [el.textContent, el.classList.contains('on'), el.classList.contains('now')])), [['1막', true, false], ['2막', true, true], ['3막', false, false]]);
      assert.equal(await page.locator('#result-scene').count(), 0, '"맡긴 주민은 모두 무사해."는 도달 줄이 대신한다');
      // 2. 받은 엽전: 항목 넷이 하나씩(늦어지는 애니메이션), 합계는 0에서 146까지
      assert.deepEqual(await page.$$eval('#result-shards .sb-part', l => l.map(li => [li.dataset.part, li.querySelector('.sb-label').textContent, li.querySelector('.sb-n')?.textContent || '', li.querySelector('.sb-amt').textContent])), [['villagers', '구출', '34명', '+34'], ['time', '버틴 시간', '6:12', '+62'], ['kills', '처치', '412', '+20'], ['midboss', '중간 보스', '', '+30']]);
      const delays = await page.$$eval('#result-shards .sb-part', l => l.map(li => parseFloat(getComputedStyle(li).animationDelay)));
      assert.ok(delays.every((d, i) => i === 0 || d > delays[i - 1]), `하나씩 차오른다 ${delays}`);
      assert.match(await page.getAttribute('#result-shards', 'aria-label'), /^엽전 146개: 구출 34, 버틴 시간 62, 처치 20, 중간 보스 30$/);
      await page.waitForFunction(() => document.querySelector('#shards-total').textContent === '+146', null, { timeout: 4000 });
      // 3·4. 마을 주민 · 열린 건물 · 상자로 만나 본 무기(대장간 값이 반값)
      assert.equal(await t('#result-people'), '마을 주민 +34');
      assert.equal(await t('#result-gains .gain-open'), '대장간이 열렸습니다!');
      assert.equal(await t('#result-seals .sf-title'), '이제 반값에 살 수 있습니다');
      assert.deepEqual(await page.$$eval('#result-seals .sf-chip', l => l.map(el => [el.dataset.weapon, el.textContent.trim()])), [['meteor', '운석']]);
      // 5. 랭크 도장은 차례의 끝: 화면에서도 아래, 소리는 엽전·봉인이 다 찬 뒤
      const order = await rects(page, ['#result-title', '#result-shards', '#result-gains', '#result-seals', '#rank-stamp']);
      for (let i = 1; i < order.length; i++) assert.ok(order[i].y >= order[i - 1].bottom - 0.5, `차례 ${order[i - 1].sel} → ${order[i].sel}`);
      const seq = Number(await page.getAttribute('.result-screen', 'data-seq'));
      assert.ok(seq > 1, `도장 앞 기다림 ${seq}`);
      assert.deepEqual(await page.evaluate(() => window.cues), [{ type: 'rankReveal', grade: 'C', delay: Math.round((0.66 + seq) * 100) / 100 }]);
      // 6. 다음 목표 한 줄: 이번 판에 쓴 무기를 지금 강화할 수 있다
      assert.equal(await t('#result-next'), '대장간에서 탄환 강화 가능!');
      // 단추 둘: 마을로(새로 할 게 있으면 금빛 점) · 다시 출동, 시트 아래에 붙어 첫 화면 안
      assert.match(await page.getAttribute('#village-btn', 'class'), /\bhas-buy\b/);
      assert.match(await page.getAttribute('#village-btn', 'aria-label'), /^마을, 구매 가능 \d+개$/);
      for (const r of await rects(page, ['#village-btn', '#go-pio'])) assert.ok(!r.missing && r.h >= 44 && r.bottom <= height + 0.5, `${r.sel} ${JSON.stringify(r)}`);
      assert.deepEqual(await overflowX(page), [], '결과 가로 넘침');
      assert.doesNotMatch(await page.textContent('.result-screen'), /[→✓★●○♥✕]/);
      // 마을로 → 판 정리(onQuit) + 마을 화면
      await clearCalls(page);
      await page.click('#village-btn');
      // v0.22: 아직 훈련을 안 배웠고 살 수 있으면 마을 첫 안내(coachTrain)를 한 번 적는다
      assert.deepEqual(await calls(page), [['quit'], ['seen', 'coachTrain'], ['village', true]]);
      assert.equal(await page.evaluate(() => window.ui.villageOpen()), 'training');
      // 클리어한 판: 제목 "클리어", 도달 줄 없이 부제, 막 줄은 해까지, 망루가 막 열렸으면 다음 목표는 망루
      await show({ ...V21_RESULT.summary, result: 'dawn', act: 3, time: 571, deathCause: null }, { ...V21_RESULT.growth, newSeals: [], opened: ['tower'] });
      assert.equal(await t('#result-title'), '클리어!');
      assert.equal(await page.locator('#result-reach').count(), 0);
      assert.equal(await t('#result-scene'), '주민 34명 구출 · 9:31');
      assert.match(await page.getAttribute('#result-acts', 'class'), /\bdawn\b/);
      assert.equal(await t('#result-next'), '망루가 열렸습니다. 기록과 도전 과제를 볼 수 있습니다.');
      // 1막에서 쓰러진 첫 판: 살 게 없으면 다음 목표는 쓰러진 자리, 마을로에 점 없음
      await show({ ...V21_RESULT.summary, act: 1, time: 168 }, { shards: 58, parts: [{ id: 'villagers', n: 8, amount: 8 }, { id: 'time', n: 168, amount: 28 }, { id: 'first', n: 1, amount: 30 }], people: 8, newSeals: [], opened: [] }, { shards: 0, weapons: {} }, [{ at: 1, result: 'fallen', time: 168, experiment: null }]);
      assert.equal(await t('#result-reach'), '1막 · 2:48', '첫 판은 최고 기록 꼬리표 없음');
      assert.deepEqual(await page.$$eval('#result-shards .sb-label', l => l.map(el => el.textContent)), ['구출', '버틴 시간', '첫 판']);
      assert.equal(await t('#result-next'), '왕밤송이를 잡으면 2막으로 넘어갑니다');
      assert.doesNotMatch(await page.getAttribute('#village-btn', 'class'), /\bhas-buy\b/);
      assert.equal(await page.locator('#result-seals').count(), 0);
      // 동작 줄이기: 합계·도장이 바로, 소리도 지금
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await show({ ...V21_RESULT.summary, rank: { grade: 'C', score: 46, parts: RANK_PARTS_C, goal: 90, rescued: 34, missionMet: false } }, V21_RESULT.growth);
      assert.equal(await t('#shards-total'), '+146');
      assert.deepEqual(await page.evaluate(() => window.cues), [{ type: 'rankReveal', grade: 'C' }]);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [360, 640]]) {
  test(`${width}×${height} 하네스 판 안(v0.21): 막 전환 큰 글씨(2초) · 휴식 N · 막 선물 창 제목 · 누리 한마디 · 쉼 끝 경고 · 줄의 봉인 칩 · 봉인·둥지·일어서기 안내 · 하트 두 줄(v0.24, 숫자 없음), 겹침·가로 넘침 없음(둥지 방향은 캔버스)`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const update = extra => page.evaluate(e => window.ui.updateHud(window.snap(e)), extra);
    const band = () => page.evaluate(() => { const el = document.querySelector('#wave-banner'); return el.hidden ? null : { text: el.textContent.trim(), tone: (el.className.match(/tone-(\w+)/) || [])[1], face: Boolean(el.querySelector('.wb-face')) }; });
    const event = e => page.evaluate(ev => window.ui.handleEvent(ev), e);
    try {
      await page.evaluate(() => window.ui.showHud(true));
      // 줄의 봉인: 줄 칩의 등불 자리에 봉인 칩(읽기 도우미 "줄에 봉인 상자 1개"), 전설이 섞이면 금빛 · 수
      await update({ seals: ['orbit'], revives: 1 });
      assert.ok(await visible(page, '#seal-chip'));
      assert.match(await page.getAttribute('#line-pill', 'class'), /\bhas-seal\b/);
      assert.match(await page.getAttribute('#line-pill', 'aria-label'), /줄에 무기 상자 1개$/);
      await update({ seals: ['orbit', 'milkyway'], revives: 1 });
      assert.match(await page.getAttribute('#line-pill', 'class'), /\blegend-seal\b/);
      assert.equal(await page.textContent('#seal-chip b'), '2');
      // 일어서기 남은 수: 하트 옆 작은 해(읽기 도우미)
      assert.ok(await visible(page, '#revive-mark'));
      assert.equal(await page.getAttribute('#revive-mark', 'aria-label'), '부활 1번 남음');
      const parts = HUD_PARTS; // v0.21 일어서기 표 · 휴식 칩 포함
      assertLayout(await rects(page, parts), width, height, '봉인 · 일어서기');
      // 막 전환: 가운데 큰 글씨 "2막" + 이 막에 새로 나오는 적, 2초 뒤 사라진다
      await event({ type: 'actChange', act: 2, name: '2막' });
      assert.deepEqual(await page.evaluate(() => [document.querySelector('#act-banner .ab-big')?.textContent, document.querySelector('#act-banner .ab-sub')?.textContent, document.querySelector('#act-banner').getAttribute('aria-label')]), ['2막', '거미 등장', '2막']);
      assert.ok(await visible(page, '#act-banner'));
      // 휴식: 이름표 + 남은 초(hud.actBreak)
      await event({ type: 'actBreak', act: 2, dur: 10 });
      await update({ seals: ['orbit'], revives: 1, actBreak: 9.2 });
      assert.equal((await page.textContent('#breath-chip')).replace(/\s+/g, ''), '휴식10');
      assert.equal(await page.getAttribute('#breath-chip', 'aria-label'), '휴식, 10초 남음');
      assertLayout(await rects(page, parts), width, height, '휴식');
      assert.deepEqual(await overflowX(page), [], '휴식 가로 넘침');
      await page.waitForFunction(() => document.querySelector('#act-banner').hidden, null, { timeout: 3500 });
      // 막 선물(옛 규칙 판): actGift 뒤 첫 카드 창 제목은 "2막 선물"
      await event({ type: 'actGift', act: 2 });
      await page.evaluate(() => window.ui.showCards([{ id: 'meteor', name: '별똥별', cat: 'weapon', level: 1, max: 5, line: '적에게 떨어지는 별똥별' }, { id: 'boots', name: '날쌘 짚신', cat: 'gear', level: 1, max: 3, line: '이동 속도 +8%' }], { rerolls: 1 }));
      assert.match((await page.textContent('#cards .cards-title')).replace(/\s+/g, ' '), /^\s*2막 보상\s*$/);
      assert.equal(await page.getAttribute('#cards', 'aria-label'), '2막 보상 고르기');
      await page.evaluate(() => window.ui.hideCards());
      // v0.25: 막 사이 누리 한마디는 뺐다(판 중 말 줄이기). 막 선물 창을 닫아도 누리 띠가 뜨지 않는다
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => Boolean(document.querySelector('#wave-banner .wb-face'))), false, '누리 한마디 없음');
      // 다음 카드 창은 다시 "레벨 업"
      await page.evaluate(() => window.ui.showCards([{ id: 'meteor', name: '별똥별', cat: 'weapon', level: 2, max: 5, line: '별똥별 2개씩, 더 자주' }]));
      assert.equal((await page.textContent('#cards .cards-title')).trim(), '레벨 업');
      await page.evaluate(() => window.ui.hideCards());
      // v0.28: 쉼이 끝날 때 같은 말("거미 출현")을 띠로 한 번 더 하지 않는다(쉼이 시작될 때 크게 보였다)
      await update({ seals: ['orbit'], revives: 1, actBreak: 0 });
      assert.ok(!(await visible(page, '#breath-chip')));
      assert.ok(!(await visible(page, '#wave-banner')), '쉼이 끝날 때 띠가 없다');
      // 띠에는 이름과 수만: 무기 상자 떨굼 · 맡김(무기 이름) · 잃음, 둥지(무기 상자든 주민이든 빼앗긴 것이라 붉은빛). 부활은 화면이 보여 주므로 띠가 없다(앞 띠가 그대로)
      const cases = [
        [{ type: 'sealDrop', weapon: 'meteor', legend: false, x: 100, y: 200 }, { text: '무기 상자 발견!', tone: 'gold', face: false }],
        [{ type: 'sealBanked', weapon: 'orbit', legend: false }, { text: '위성 획득!', tone: 'gold', face: false }],
        [{ type: 'sealDrop', weapon: 'milkyway', legend: true, x: 300, y: 200 }, { text: '전설 상자 발견!', tone: 'gold', face: false }],
        [{ type: 'nestDrop', x: 10, y: 600, seal: 'meteor' }, { text: '무기 상자를 빼앗겼습니다!', tone: 'danger', face: false }], // v0.40 빼앗긴 것은 금빛이 아니다
        [{ type: 'nestDrop', x: 20, y: 700, seal: null }, { text: '주민이 납치됐습니다!', tone: 'danger', face: false }],
        [{ type: 'sealLost', weapon: 'meteor' }, { text: '무기 상자를 빼앗겼습니다!', tone: 'danger', face: false }],
        [{ type: 'revive', x: 50, y: 60 }, { text: '무기 상자를 빼앗겼습니다!', tone: 'danger', face: false }],
      ];
      for (const [ev, want] of cases) {
        await event(ev);
        await waitBand(page, want.text);
        assert.deepEqual(await band(), want, ev.type);
      }
      // 코어 안내 줄: 주인공 말은 캐릭터 얼굴(피오 청록 후드)과 이름으로
      await update({ seals: ['orbit'], revives: 1, hint: '상자야, 꼭 붙어 와!', hintSpeaker: 'pio', hintTone: 'gold' });
      assert.match((await page.textContent('#hint')).replace(/\s+/g, ' ').trim(), /^피오: ?상자야, 꼭 붙어 와!$/);
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#hint .hint-face svg[data-face="pio"] image'))), '피오 얼굴(청록 후드)');
      await update({ seals: ['orbit'], revives: 1, hint: null, hintSpeaker: null });
      // 봉인이 둥지에서 사라질 때는 sealLost가 맡는다(둥지 사라짐 띠는 주민만)
      await page.evaluate(() => window.ui.alert('-', 'plain'));
      await waitBand(page, '-');
      await event({ type: 'nestGone', seal: 'meteor', x: 1 });
      assert.equal((await band()).text, '-');
      await event({ type: 'nestGone', seal: null, x: 2 });
      assert.equal((await band()).text, '납치된 주민 1명을 놓쳤습니다');
      // 둥지 방향(화면 밖 둥지의 가장자리 배지 · 화살 · 남은 시간)은 캔버스(sealFx.drawScreen)가 그린다: UI에는 겹치는 표시가 없다
      assert.equal(await page.locator('#nest-arrows, .nest-arrow').count(), 0);
      assert.equal(await page.evaluate(() => typeof window.ui.updateNests), 'undefined');
      // 일어서기를 쓰면(1 → 0) 해가 날아가며 사라진다
      await update({ seals: [], revives: 0 });
      await page.waitForFunction(() => document.querySelector('#revive-mark').hidden, null, { timeout: 2000 });
      assert.ok(!(await visible(page, '#seal-chip')));
      // v0.24(오너 테스트 #5): 하트가 여섯을 넘어도 숫자로 바꾸지 않는다. 그림 그대로 두 줄로 쌓는다(윗줄부터, 잃으면 아랫줄 끝부터 빈다)
      // 자리는 레이아웃 상자로 잰다(잃은 하트의 깨짐 연출이 잠깐 키우는 크기는 빼고)
      const heartCells = () => page.evaluate(() => [...document.querySelectorAll('#hearts .heart')].map(h => ({ full: h.classList.contains('full'), y: h.offsetTop, w: h.offsetWidth, h: h.offsetHeight })));
      for (const [now, max] of [[6, 6], [7, 10], [16, 16], [3, 13]]) {
        await update({ hearts: now, maxHearts: max, guard: true, revives: 1, mission: { rescued: 61, goal: 90, done: false } });
        const cells = await heartCells();
        assert.equal((await page.textContent('#hearts')).trim(), '', `${now}/${max}: 숫자가 없다`);
        assert.equal(cells.length, max, `${now}/${max}: 하트 그림 ${cells.length}개`);
        assert.equal(cells.filter(c => c.full).length, now);
        const rows = [...new Set(cells.map(c => c.y))];
        assert.equal(rows.length, max > 6 ? 2 : 1, `${now}/${max}: ${rows.length}줄 ${JSON.stringify(cells)}`);
        if (max > 6) assert.ok(cells.slice(0, Math.ceil(max / 2)).every(c => c.y === rows[0]) && cells[cells.length - 1].y > rows[0], '윗줄부터 찬다');
        assert.ok(cells.every(c => c.w >= 8.5 && c.h >= 8.5), `${now}/${max}: 칸 크기 ${JSON.stringify(cells.map(c => Math.round(c.w)))}`);
        assert.equal(await page.getAttribute('#hearts', 'aria-label'), `하트 ${now}/${max}`);
        assertLayout(await rects(page, parts), width, height, `하트 ${max}개`);
        assert.deepEqual(await overflowX(page), [], `하트 ${max}개 가로 넘침`);
      }
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('하네스 카드·가방(v0.21): 무기 단계 점 5개, 전설 무기는 금빛 테두리 · 종류 띠 "전설" · 처음이면 "전설 무기"', async () => {
  const env = await openHarness({ width: 360, height: 640 });
  const { page } = env;
  try {
    await page.evaluate(() => {
      window.ui.showHud(true);
      window.ui.showCards([
        { id: 'milkyway', name: '은하수', cat: 'weapon', legend: true, isNew: true, level: 1, max: 5, line: '주변을 도는 별빛 줄기 2개' },
        { id: 'split', name: '빛탄', cat: 'weapon', level: 5, max: 5, line: '빛탄 7갈래' },
        { id: 'boots', name: '날쌘 짚신', cat: 'gear', level: 2, max: 3, line: '이동 속도 +16%' },
      ], { rerolls: 1 });
    });
    const cards = await page.$$eval('#cards .lantern-card', l => l.map(b => [b.dataset.card, b.classList.contains('legend'), b.querySelector('.lc-tag').textContent, b.querySelector('.lc-lv')?.textContent.replace(/\s+/g, '') || '']));
    // 단계 글의 화살표는 아이콘이라 글자에는 없다("4 → 5단계 최대" = "45단계최대")
    assert.deepEqual(cards, [['milkyway', true, '전설', '전설무기'], ['split', false, '무기', '45단계최대'], ['boots', false, '장비', '12단계']]);
    assert.match(await page.getAttribute('#cards [data-card="milkyway"]', 'aria-label'), /전설.*은하수.*전설 무기/);
    await page.evaluate(() => window.ui.hideCards());
    // 가방 줄: 무기 칸 단계 점 5개(.p5), 전설 칸은 금빛
    await page.evaluate(() => window.ui.updateHud(window.snap({ items: { weapons: [{ ...window.it('split', 3), max: 5 }, { id: 'milkyway', name: '은하수', icon: 'milkyway', legend: true, level: 2, max: 5, line: '별빛 줄기 길이 증가', next: '관통 피해 증가' }], gear: [window.it('flint', 1)], lighthouse: [], caravan: [], gifts: [] } })));
    const slots = await page.$$eval('#bag-strip .bs-slot.w', l => l.map(el => [el.dataset.item, el.classList.contains('legend'), el.querySelectorAll('.bs-pips i').length, el.querySelectorAll('.bs-pips i.on').length, el.querySelector('.bs-pips').classList.contains('p5')]));
    assert.deepEqual(slots, [['split', false, 5, 3, true], ['milkyway', true, 5, 2, true]]);
    assert.match(await page.getAttribute('#bag-strip', 'aria-label'), /전설 은하수 2단계/);
    assertLayout(await rects(page, HUD_PARTS), 360, 640, '가방 줄 5단계');
    // 가방 화면: 전설 줄은 금빛 · "전설" 꼬리표, 단계 점 5개
    await page.evaluate(() => window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }));
    const rows = await page.$$eval('#pane-bag .bg-item.cat-weapon', l => l.map(li => [li.dataset.item, li.classList.contains('legend'), li.querySelector('.bg-tag.legend')?.textContent || '', li.querySelectorAll('.bg-pips i').length]));
    assert.deepEqual(rows, [['split', false, '', 5], ['milkyway', true, '전설', 5]]);
    assert.deepEqual(await overflowX(page), [], '가방 가로 넘침');
    // 봉인 무기(대장간에서 아직 안 풂, core itemsHud sealed): 가방 줄은 넷만(가진 → 열린 → 봉인 차례), 봉인 칸은 자물쇠만
    // 가방은 봉인 줄을 끝에: 자물쇠 · 흐림 · 찾음/못 찾음 + 한 줄, 못 찾은 전설은 그림자 · "???". 찾은 봉인은 판 시작 때 main이 setRunSeals로 준다
    await page.evaluate(() => {
      window.sealedItems = () => {
        const weapons = [window.it('split', 2), window.it('firefly', 0), { ...window.it('orbit', 0), sealed: true }, { ...window.it('meteor', 0), sealed: true }, { id: 'milkyway', name: '은하수', icon: 'milkyway', legend: true, sealed: true, level: 0, max: 5, line: null, next: '주변을 도는 별빛 줄기 2개' }];
        return { weapons, gear: [window.it('flint', 1)], lighthouse: [], caravan: [], gifts: [] };
      };
      window.ui.showHud(true);
      window.ui.setRunSeals(['meteor']);
      window.ui.updateHud(window.snap({ items: window.sealedItems() }));
    });
    assert.deepEqual(await page.$$eval('#bag-strip .bs-slot.w', l => l.map(el => [el.dataset.item, el.classList.contains('sealed'), Boolean(el.querySelector('.bs-pips'))])), [['split', false, true], ['firefly', false, true], ['orbit', true, false], ['meteor', true, false]]);
    assertLayout(await rects(page, HUD_PARTS), 360, 640, '봉인 칸이 든 가방 줄');
    await page.evaluate(() => window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }));
    const sealedRows = () => page.$$eval('#pane-bag .bg-item.cat-weapon', l => l.map(li => [li.dataset.item, li.dataset.seal || null, li.classList.contains('secret'), li.querySelector('.bg-name').textContent, li.querySelector('.bg-tag.sealed')?.textContent.replace(/\s+/g, ' ').trim() || null, li.querySelector('.sealed-line')?.textContent.trim() || null, Boolean(li.querySelector('.bg-pips'))]));
    assert.deepEqual(await sealedRows(), [
      ['split', null, false, '빛탄', null, null, true],
      ['firefly', null, false, '반딧불', null, null, true],
      ['orbit', 'unknown', false, '회전 등불', '잠김 미발견', '보스나 대장이 떨어뜨리는 무기 상자를 등대로 가져오면, 그 무기를 반값에 살 수 있습니다', false],
      ['meteor', 'found', false, '별똥별', '잠김 발견', '대장간에서 구매', false],
      ['milkyway', 'unknown', true, '???', '잠김 미발견', '마지막 보스를 잡으면 나옵니다', false],
    ]);
    assert.deepEqual(await overflowX(page), [], '봉인 줄이 든 가방 가로 넘침');
    // 판 안에서 전설 봉인을 맡기면(sealBanked) 그림자가 걷힌다(아직 봉인: 이름 + 찾음)
    await page.evaluate(() => { window.ui.showHud(true); window.ui.setRunSeals(['meteor']); window.ui.updateHud(window.snap({ items: window.sealedItems() })); window.ui.handleEvent({ type: 'sealBanked', weapon: 'milkyway', legend: true }); window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }); });
    assert.deepEqual((await sealedRows()).at(-1).slice(0, 5), ['milkyway', 'found', false, '은하수', '잠김 발견']);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// 통합: 실제 게임(main.js · growth.js · save.applyRun · sim)으로 성장 한 바퀴. 시드 고정. 화면 검사라 하트·등대 체력을 채운다(판정이 아니다).
// 판 안(부활 표 · 줄의 무기 상자 칩 · 막 큰 글씨 · 휴식) → 모루와 무기 상자를 맡긴 뒤 부활 한 번 → 쓰러짐
// → 결과(엽전 항목 = applyRun growth = 저장된 엽전 증가, 마을 주민, 대장간 해금, 새 무기, 다음 목표) → 마을(열린 대장간에서 새 무기 강화 · 훈련) → 다음 판의 무기 묶음
test('통합(v0.28) 성장 한 바퀴: 판 안 표시 → 결과(applyRun growth) → 저장 → 마을(모루 구조로 대장간 열림 · 상자로 만난 무기 반값에 사기 · 강화 · 진화 횟수 · 훈련) → 다음 판에 반영', async () => {
  const { KIT_WEAPON_BY_ID } = await import('../src/core/kit.js');
  const { META } = await import('../src/core/config.js');
  const { uiCountShort } = await import('../src/ui/bag.js');
  const env = await open({ width: 390, height: 844 });
  const { page } = env;
  const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
  const savedMeta = () => page.evaluate(() => JSON.parse(localStorage.getItem('afterlight-lantern-v1')).meta);
  // 봇이 카드를 고르며 조건까지(하트·등대 체력 채움). 조건이 맞은 그 순간(같은 JS 턴) 멈춘다. 처음 줄에 선 무기 상자의 칩도 적어 둔다
  const until = cond => page.evaluate(c => {
    const a = window.__afterlight;
    a.autoplay('balanced');
    // eslint-disable-next-line no-new-func
    const test = new Function('hud', 'state', `return (${c});`);
    for (let i = 0; i < 9000; i++) {
      const s = a.state;
      if (!s || a.scene !== 'night') break;
      s.player.hearts = s.player.maxHearts;
      s.lighthouse.hp = s.lighthouse.maxHp;
      const hud = a.fastForward(0.1);
      if (hud && hud.seals && hud.seals.length && !window.sealSeen) window.sealSeen = { n: hud.seals.length, visible: !document.querySelector('#seal-chip').hidden, aria: document.querySelector('#line-pill').getAttribute('aria-label') };
      if (a.scene === 'night' && test(hud, a.state)) {
        a.autoplay(null);
        return { ok: true, t: a.state.t };
      }
    }
    a.autoplay(null);
    return { ok: false, t: a.state ? a.state.t : null, scene: a.scene };
  }, cond);
  try {
    // v0.20 저장(판 2번) + 엽전 6,000 · 부활 훈련 1. 옛 저장은 대장간 닫힘으로 시작한다(save.normalizeProfile)
    await withProfile(page, { ...OWNER, meta: { shards: 6000, train: { revive: 1 }, arms: [] } });
    assert.match(await t('#title-village'), new RegExp(`^마을 ?${uiCountShort(6000)}$`));
    const start = await page.evaluate(() => {
      const a = window.__afterlight;
      a.start({ seed: 7, embers: null });
      const m = a.state.meta;
      return { open: [...a.state.draft.open].sort(), evoMax: a.state.draft.evoMax, queue: m.sealQueue, legend: m.legendSeal, revives: m.revives, forge: m.forge, forgeOpen: m.forgeOpen };
    });
    // 아무것도 안 산 프로필(v0.36): 처음 가진 무기만 나오고, 파는 무기는 상자 차례로 줄을 선다. 진화는 두 번. 대장간이 닫혀 있으면 ★도 없다
    assert.deepEqual({ ...start, queue: [...start.queue].sort() }, { open: ['anvil', 'ballista', 'boomerang', 'coil', 'firefly', 'gatling', 'grenade', 'landmine', 'lasso', 'needle', 'pylon', 'scatter', 'scissors', 'snipe', 'spikes', 'swatter', 'totem'], evoMax: 2, queue: ['bubble', 'meteor', 'pong', 'ringshot', 'twin'], legend: 'milkyway', revives: 1, forge: null, forgeOpen: false }, '프로필 → 판 옵션');
    await page.evaluate(() => window.__afterlight.fastForward(0.2));
    assert.equal(await page.getAttribute('#revive-mark', 'aria-label'), '부활 1번 남음', '부활 표');
    // 1) 1막 보스(왕밤송이, 2:50)까지 봇이 논다 → winAct로 지금 쓰러뜨린다 → 2막: 큰 글씨 · 휴식. 막 선물 창은 없다(v0.28: 보스 능력 창이 그 자리다)
    const pre = await until('state.actBoss && state.actBoss.kind === "kingBurr"');
    assert.ok(pre.ok, `1막 보스까지 ${JSON.stringify(pre)}`);
    assertLayout(await rects(page, HUD_PARTS), 390, 844, '1막 보스 HUD(부활 표 포함)');
    const won = await page.evaluate(() => window.__afterlight.debug.winAct());
    assert.equal(won && won.act, 2, `winAct → 2막 ${JSON.stringify(won)}`);
    await page.evaluate(() => window.__afterlight.autoplay('balanced'));
    await page.waitForFunction(() => !document.querySelector('#act-banner').hidden, null, { timeout: 8000 });
    assert.equal(await page.getAttribute('#act-banner', 'aria-label'), '2막');
    assertLayout(await rects(page, [...HUD_PARTS, '#act-banner']), 390, 844, '막 큰 글씨');
    assert.equal(await page.evaluate(() => document.querySelector('#cards').classList.contains('act-gift')), false, '막 선물 창 없음');
    await page.waitForFunction(() => document.querySelector('#act-banner').hidden, null, { timeout: 5000 });
    // 2) 모루와 무기 상자를 맡긴 뒤: 하트를 하나만 남기면 부활 한 번(표가 날아간다) → 다시 쓰러지면 결과
    assert.ok((await until('state.stats.namedBanked.includes("moru") && state.stats.sealLog && state.stats.sealLog.banked.length > 0')).ok, '모루와 무기 상자를 맡긴다');
    const chip = await page.evaluate(() => window.sealSeen);
    assert.ok(chip && chip.visible, `무기 상자가 줄에 서면 줄 칩에 상자 ${JSON.stringify(chip)}`);
    assert.match(chip.aria, new RegExp(`줄에 무기 상자 ${chip.n}개$`));
    const fall = await page.evaluate(() => {
      const a = window.__afterlight;
      a.autoplay(null);
      let revive = null;
      for (let i = 0; i < 6000 && a.scene === 'night'; i++) {
        const s = a.state;
        s.lighthouse.hp = s.lighthouse.maxHp;
        if (s.player.hearts > 1) s.player.hearts = 1;
        const before = s.meta.revives;
        // 손을 뗀 채로도 레벨업 · 상자 창은 열린다(입력이 없으면 fastForward가 창 앞에서 멈춘다): 그 한 걸음만 봇이 고르고 받는다
        if (s.phase === 'cards' || s.phase === 'chest') {
          a.autoplay('balanced');
          a.fastForward(1 / 60);
          a.autoplay(null);
        } else a.fastForward(0.1);
        if (!revive && a.state.meta.revives < before) revive = { t: a.state.t, mark: document.querySelector('#revive-mark').className };
      }
      const s = a.summary();
      return { scene: a.scene, revive, summary: { result: s.result, banked: s.banked, seals: s.seals, moruRescued: s.moruRescued, shards: s.shards } };
    });
    assert.equal(fall.scene, 'result', JSON.stringify(fall));
    assert.ok(fall.revive && /\bfly\b/.test(fall.revive.mark), `부활 표가 날아간다 ${JSON.stringify(fall.revive)}`);
    assert.equal(fall.summary.moruRescued, true);
    assert.ok(fall.summary.seals.length >= 1, `맡긴 무기 상자 ${JSON.stringify(fall.summary.seals)}`);
    // 3) 결과: applyRun growth 그대로(엽전 항목 · 합계 = 저장된 엽전 증가, 마을 주민, 대장간 해금, 새 무기)
    await page.waitForSelector('.result-screen', { timeout: 15000 });
    await page.waitForFunction(() => document.querySelector('#shards-total')?.textContent.replace(/\D/g, '') === document.querySelector('#shards-total').dataset.total, null, { timeout: 6000 });
    const meta1 = await savedMeta();
    const earned = fall.summary.shards.total;
    assert.ok(earned > 0);
    assert.deepEqual([meta1.shards, meta1.earnedTotal, meta1.people], [6000 + earned, earned, fall.summary.banked], '저장: 엽전 · 번 엽전 · 마을 주민');
    const guns = fall.summary.seals.filter(id => KIT_WEAPON_BY_ID[id]);
    assert.deepEqual([meta1.buildings.forge, guns.every(id => meta1.pool.includes(id))], [true, true], '모루를 맡긴 판 → 대장간 열림, 맡긴 무기 상자 → 반값');
    assert.equal(await page.getAttribute('#shards-total', 'data-total'), String(earned));
    assert.deepEqual(await page.$$eval('#result-shards .sb-part', l => l.map(el => el.dataset.part)), fall.summary.shards.parts.map(part => part.id));
    assert.equal(await t('#result-people'), `마을 주민 +${fall.summary.banked}`);
    assert.match(await t('#result-gains'), /대장간이 열렸습니다/);
    assert.deepEqual(await page.$$eval('#result-seals .sf-chip', l => l.map(el => el.dataset.weapon)), fall.summary.seals);
    assert.match(await t('#result-next'), /^대장간에서 \S/);
    assert.match(await page.getAttribute('#village-btn', 'class'), /\bhas-buy\b/, '살 수 있는 게 있으면 마을로 단추에 점');
    // 4) 마을: 대장간이 열렸고(모루 첫 인사), 상자로 만나 본 무기를 반값에 사서 별 하나 → 진화 횟수 하나 → 훈련 하나 → 저장
    await page.click('#village-btn');
    await page.waitForSelector('#village', { timeout: 3000 });
    assert.doesNotMatch(await page.getAttribute('#vtab-forge', 'class'), /\blocked\b/);
    await page.click('#vtab-forge');
    assert.match(await t('#village-keeper'), /^모루 여기가 내 대장간이야/);
    const first = guns[0];
    const price = KIT_WEAPON_BY_ID[first].price * META.weaponFound;
    await page.click('#fchar-pio');
    assert.equal(await page.getAttribute(`#forge-${first}`, 'data-state'), 'sale', '상자로 가져온 무기도 사야 열린다(반값)');
    assert.equal(await t(`#forge-${first} .fw-half`), '반값');
    await page.click(`#fw-open-${first}`);
    await page.click('#fd-buy');
    await page.waitForSelector('#fd-up', { timeout: 2000 });
    await page.waitForTimeout(500); // 연달아 누르는 손가락이 두 번 사지 않게 잠깐 막아 둔 시간
    await page.click('#fd-up');
    await page.click('#fd-close');
    await page.click('#evo-buy');
    await page.click('#evo-buy');
    await page.click('#vtab-training');
    await page.click('#train-power');
    await page.click('#train-power');
    const spent = price + 200 + META.evo.costs[0] + 300;
    const meta2 = await savedMeta();
    assert.deepEqual([meta2.arms, meta2.forge, meta2.evo, meta2.train.power, meta2.shards, meta2.spentTotal], [[first], { [first]: 1 }, 1, 1, meta1.shards - spent, spent], `무기 ${price} · 강화 200 · 진화 횟수 ${META.evo.costs[0]} · 훈련 300이 저장된다`);
    assert.equal(await page.getAttribute('#village-shards', 'aria-label'), `엽전 ${meta2.shards}개`);
    // 5) 나가서 다음 판: 산 무기가 묶음에 들고 상자 차례에서 빠진다, 별 하나, 진화 세 번, 공격력 훈련 1단계 = 피해 ×1.13, 부활 1
    await page.click('#village-leave');
    await page.waitForTimeout(300);
    assert.match(await t('#title-village'), new RegExp(`^마을 ?${uiCountShort(meta2.shards)}$`));
    const next = await page.evaluate(() => {
      const a = window.__afterlight;
      a.start({ seed: 8 });
      const m = a.state.meta;
      return { open: a.state.draft.open, evoMax: a.state.draft.evoMax, queue: m.sealQueue, forgeOpen: m.forgeOpen, stars: m.forge, damage: m.mult.damage, revives: m.revives };
    });
    assert.ok(next.open.includes(first) && !next.queue.includes(first), `산 무기는 다음 판부터 카드로 나온다 ${JSON.stringify(next)}`);
    assert.deepEqual([next.evoMax, next.forgeOpen, next.stars, next.revives], [3, true, { [first]: 1 }, 1]);
    assert.ok(Math.abs(next.damage - 1.13) < 1e-9, `공격력 1단계 ${next.damage}`);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// ───────────────────────── v0.22 「빛을 잇는 밤」 UI(설계 2판 §2 · §3 · §5 · §6 · §8 · §9, 작가 v22 글) ─────────────────────────
// 판 기록: 옛 판(v0.20: 막 · 랭크 · 엽전 없음) · v0.21 판(다올, 막만) · v0.22 판(Core-M 기록 꼴: 결과 화면을 다시 열 만큼)
const V22_HISTORY = [
  { at: Date.UTC(2026, 10, 30, 3, 0), result: 'fallen', time: 248, banked: 31, maxLine: 9, golds: 0, night: 'orchard' },
  { at: Date.UTC(2026, 11, 7, 1, 30), result: 'fallen', time: 396, banked: 63, experiment: 'weaver', act: 2, night: 'orchard' },
  {
    at: Date.UTC(2026, 11, 9, 12, 5), char: 'pio', result: 'dawn', time: 612, act: 3, rescued: 96, goal: 90, kills: 1840, level: 24,
    rank: { grade: 'A', score: 82, parts: RANK_PARTS_S }, golds: 2,
    shards: { total: 400, parts: [{ id: 'villagers', n: 96, amount: 96 }, { id: 'time', n: 612, amount: 102 }, { id: 'kills', n: 1840, amount: 92 }, { id: 'boss', n: 1, amount: 60 }, { id: 'dawn', n: 1, amount: 50 }] },
    items: { split: 5, firefly: 3, flint: 2 }, evolutions: ['split'], byCause: { shot: 900, firefly: 400, burst: 300 }, deathCause: null, night: 'orchard', difficulty: 'normal', version: '0.22.0',
  },
];
const V22_PROFILE = {
  runs: 7, clears: 2, totalRescued: 190,
  met: { bori: true, dodam: true, rang: true, nuri: true, moru: true },
  nights: { orchard: { runs: 7, clears: 2 } },
  characters: { pio: { runs: 5, clears: 2, fastestDawn: 571, bestLevel: 24, bestRank: 'A', bestScore: 82 }, daol: { runs: 2, clears: 0, bestLevel: 14 }, dodam: { runs: 0, clears: 0, bestLevel: 0 } },
  meta: { shards: 500, people: 190, train: { heart: 1 }, weapons: { pio: { found: ['milkyway'], open: ['milkyway'] }, daol: { found: [], open: [] }, dodam: { found: [], open: [] } }, buildings: { training: true, forge: true, tower: true }, seen: { village: true, forge: true, coachTrain: true, coachForge: true }, forge: { split: 4, firefly: 5 }, pool: ['meteor'] },
};
const v22Profile = (page, extra = {}) => page.evaluate(({ h, p, e }) => window.makeProfile(h, { ...p, ...e, meta: { ...p.meta, ...(e.meta || {}) } }), { h: V22_HISTORY, p: V22_PROFILE, e: extra });

test('순수 함수(v0.22): 작가 v22 글(없으면 같은 사본) · 설명서 8쪽 · 강화 계약(임시 대체) · 판 기록 · 짧은 기록 복사 · 별 테두리 · 시험 칸 · 설명 카드', async () => {
  const { uiV22Text } = await import('../src/ui/v22copy.js');
  const { uiManualPages, UI_MANUAL_PAGES } = await import('../src/ui/manual.js');
  const stub = await import('../src/growth.js'); // v0.22 병합: 임시 대체(growthStub.js)를 지우고 Core-M growth.js를 쓴다
  const { uiRecordCells, uiRecordSummary, uiShortRun, uiShortLog, uiRecordDate } = await import('../src/ui/records.js');
  const { uiStarClass, uiStripWeapons, uiBagStripModel } = await import('../src/ui/bag.js');
  const { uiItemInfo, uiTrialItem, uiFindBagItem } = await import('../src/ui/itemInfo.js');
  const { uiCoachTrain } = await import('../src/ui/village.js');
  const { uiForgeStarLines } = await import('../src/ui/forge.js');
  const { forgeWeapons } = await import('../src/growth.js');
  const { loadProfile } = await import('../src/save.js');
  // v0.28 글: 이름과 숫자, 짧은 한 줄
  assert.deepEqual(['records.title', 'records.button', 'records.back', 'icons.close', 'trial.tag', 'preview.bossIn', 'infusion.label'].map(key => uiV22Text(key)),
    ['판 기록', '기록', '뒤로', '계속하기', '새 무기', '지금 등대로!', '폭주']);
  assert.equal(uiV22Text('records.rescued', { n: 63 }), '구출 63명');
  assert.equal(uiV22Text('trial.got', { weapon: '회전 등불' }), '회전 등불 획득!');
  assert.equal(uiV22Text('없는.키'), '');
  // 설명서(manual.js) 여덟 쪽(v0.31 등대 지키기 · v0.38 바다 건너기 · v0.40 화면 보는 법), 쪽마다 두세 줄(v0.30: 줄 수와 길이를 억지로 맞추지 않는다), 껍데기 · 포획자 없음
  const pages = uiManualPages();
  assert.equal(pages.length, 8);
  assert.deepEqual(pages.map(p => p.title), ['주민 구하기', '한꺼번에 데려가기', '화면 보는 법', '보스', '무기 진화', '등대 지키기', '바다 건너기', '마을']);
  for (const page of pages) assert.ok(page.lines.length >= 2 && page.lines.length <= 4 && page.lines.every(line => line.length <= 70), `${page.title} ${page.lines.length}줄`);
  assert.equal(UI_MANUAL_PAGES.length, 8);
  assert.doesNotMatch(JSON.stringify(pages), /껍데기|망태|포획/);
  assert.match(pages[0].lines.join(' '), /구출 목표를 채우고 누리까지 데려오면 클리어/, '클리어 조건(PM 추가 지시 2)');
  // 별마다 바뀌는 것(v0.36): 값은 META.forge에서 읽고, ★3은 무기마다 다르다
  const { META } = await import('../src/core/config.js');
  assert.deepEqual(uiForgeStarLines('flail'), ['공격력 +15%', '크기 +15%', '철퇴 +1개', '공격 속도 +14%', `필살기: 적 ${META.forge.finish.every}마리마다 거대한 철퇴 투하`]);
  // 강화 계약(★는 무기마다 하나): ★1 200 · ★2 400 … 전설 ×1.5, 못 연 무기 · 그 캐릭터 무기 아님 · 최대는 값 없음
  const base = loadProfile({ getItem: () => null });
  const p0 = { ...base, runs: 3, meta: { ...base.meta, shards: 1000, buildings: { training: true, forge: true, tower: false }, weapons: { ...base.meta.weapons, pio: { found: ['milkyway'], open: ['milkyway'] } } } };
  assert.deepEqual([stub.forgeCost(p0, 'pio', 'split'), stub.forgeCost(p0, 'pio', 'milkyway'), stub.forgeCost(p0, 'pio', 'bubble'), stub.forgeCost(p0, 'pio', 'silk')], [200, 300, null, null]);
  assert.equal(stub.canForge(p0, 'pio', 'split'), true);
  const f1 = stub.forgeWeapon(p0, 'pio', 'split');
  assert.deepEqual([f1.ok, f1.star, f1.cost, f1.reason, f1.profile.meta.shards, f1.profile.meta.spentTotal, f1.profile.meta.forge.split], [true, 1, 200, null, 800, 200, 1]);
  assert.equal(stub.forgeCost(f1.profile, 'pio', 'split'), 400, '다음 ★는 400');
  assert.deepEqual(p0.meta.forge, {}, '받은 프로필은 바꾸지 않는다');
  assert.deepEqual(['bubble', 'silk'].map(id => stub.forgeWeapon(p0, 'pio', id).reason), ['sealed', 'unknown']);
  const own = stub.forgeWeapon(p0, 'daol', 'swatter').profile;
  assert.deepEqual(['pio', 'daol', 'dodam'].map(char => forgeWeapons(own, char).find(entry => entry.id === 'swatter')?.star), [undefined, 1, undefined], '무기는 한 캐릭터의 것이다(v0.39)');
  assert.equal(stub.forgeWeapon({ ...p0, meta: { ...p0.meta, buildings: { ...p0.meta.buildings, forge: false } } }, 'pio', 'split').reason, 'locked');
  assert.equal(stub.forgeWeapon({ ...p0, meta: { ...p0.meta, shards: 10 } }, 'pio', 'split').reason, 'shards');
  const maxed = { ...p0, meta: { ...p0.meta, forge: { split: 5 } } };
  assert.deepEqual([stub.forgeCost(maxed, 'pio', 'split'), stub.forgeWeapon(maxed, 'pio', 'split').reason, stub.forgeWeapon(maxed, 'pio', 'split').star], [null, 'max', 5]);
  const rows = forgeWeapons(f1.profile, 'pio');
  assert.deepEqual(rows.map(r => [r.id, r.state, r.star, r.forgeCost ?? null, r.canForge]),
    [['split', 'open', 1, 400, true], ...['scatter', 'snipe', 'gatling', 'grenade', 'boomerang', 'firefly'].map(id => [id, 'open', 0, 200, true]), ...['pong', 'ringshot', 'twin', 'bubble', 'meteor'].map(id => [id, 'sale', 0, null, false]), ['milkyway', 'open', 0, 300, true]], '파는 무기는 사기 전에는 강화하지 못한다');
  // 판 기록: 최신 먼저, 판 번호 n(프로필 runs에서 거꾸로), 옛 항목도 rescued · char
  const hist = stub.runHistory({ ...base, runs: 7, history: V22_HISTORY });
  assert.deepEqual(hist.map(e => [e.n, e.char, e.rescued, e.result]), [[7, 'pio', 96, 'dawn'], [6, 'daol', 63, 'fallen'], [5, 'pio', 31, 'fallen']]);
  assert.deepEqual(stub.runHistory(base), []);
  // 목록 칸: 있는 것만(옛 판은 막 · 랭크 · 엽전 없음)
  const cells = hist.map(uiRecordCells);
  assert.deepEqual(cells.map(c => [c.char, c.result, c.act, c.time, c.rescued, c.shards, c.grade]), [
    ['pio', '클리어', '3막', '10:12', '구출 96명', 400, 'A'],
    ['daol', '실패', '2막', '6:36', '구출 63명', null, null],
    ['pio', '실패', '', '4:08', '구출 31명', null, null],
  ]);
  assert.equal(uiRecordDate(0), '');
  assert.match(uiRecordDate(Date.now()), /^\d{1,2}\.\d{1,2} \d{2}:\d{2}$/);
  // 기록 → 결과 요약: 있는 칸만, 받은 엽전은 { total, parts }, 결과 화면은 record 모드
  const again = uiRecordSummary(hist[0]);
  assert.deepEqual([again.summary.result, again.summary.act, again.summary.banked, again.summary.rank.grade, again.summary.mission.goal, again.result.record, again.result.growth.shards, again.result.growth.parts.length], ['dawn', 3, 96, 'A', 90, true, 400, 5]);
  const old = uiRecordSummary(hist[2]);
  assert.deepEqual([old.summary.rank, old.summary.act, old.result.growth, 'shards' in old.summary], [undefined, undefined, undefined, false]);
  // 기록 복사: history는 최근 12판 짧은 꼴(마지막 판 summary는 그대로)
  assert.deepEqual(uiShortRun(hist[0]), { at: hist[0].at, char: 'pio', result: 'dawn', time: 612, act: 3, rescued: 96, kills: 1840, level: 24, rank: 'A', shards: 400, version: '0.22.0', answers: undefined, step: undefined, embers: undefined });
  const longLog = JSON.stringify({ game: 'afterlight-caravan', summary: { result: 'dawn', bankLog: [1, 2, 3] }, history: Array.from({ length: 15 }, () => V22_HISTORY[2]) }, null, 1);
  const shortLog = JSON.parse(uiShortLog(longLog));
  assert.equal(shortLog.history.length, 12);
  assert.deepEqual(shortLog.summary, { result: 'dawn', bankLog: [1, 2, 3] });
  assert.ok(Object.keys(shortLog.history[0]).every(key => ['at', 'char', 'result', 'time', 'act', 'rescued', 'kills', 'level', 'rank', 'shards', 'version', 'answers', 'step', 'embers'].includes(key)));
  assert.equal(uiShortLog('깨진 글'), '깨진 글');
  // 별 테두리(동 · 은 · 금)
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(uiStarClass), ['', 'st-b', 'st-b', 'st-s', 'st-s', 'st-g']);
  // 시험 칸: 무기 넷과 따로 다섯째 칸(봉인 띠), 무기 목록의 같은 무기는 빠진다
  const items = { weapons: [{ id: 'split', level: 2, star: 5 }, { id: 'firefly', level: 0 }, { id: 'orbit', level: 0, sealed: true }, { id: 'meteor', level: 0, sealed: true }, { id: 'milkyway', level: 0, sealed: true, legend: true }], gear: [], trial: { id: 'orbit', level: 2 } };
  assert.deepEqual(uiStripWeapons(items.weapons.filter(w => w.id !== 'orbit')).map(w => w.id), ['split', 'firefly', 'meteor', 'milkyway']);
  const model = uiBagStripModel(items, { trialTag: '이번 판만' });
  assert.match(model.html, /class="bs-slot w st-g" data-item="split"/);
  assert.match(model.html, /class="bs-slot w trial" data-item="orbit" data-trial="1">[^]*class="bs-band"/);
  assert.equal((model.html.match(/data-item="orbit"/g) || []).length, 1, '시험 칸 무기는 한 칸만');
  assert.match(model.label, /이번 판만 회전 등불 2단계/);
  // 설명 카드: 지금 단계(+ 효과) → 하는 일 → 다음 → 진화 짝 → 강화 별. 시험 칸은 꼬리표
  const trial = uiTrialItem({ id: 'orbit', level: 2 }, 'pio');
  assert.deepEqual([trial.name, trial.level, trial.max, trial.trial], ['회전 등불', 2, 5, true]);
  const card = uiItemInfo(trial, { gear: new Set(['bigEmber']) });
  for (const cls of ['ii-level', 'ii-desc', 'ii-next', 'ii-pair', 'ii-star', 'ii-tag trial']) assert.match(card, new RegExp(cls), cls);
  assert.ok(card.indexOf('ii-level') < card.indexOf('ii-desc') && card.indexOf('ii-desc') < card.indexOf('ii-next') && card.indexOf('ii-next') < card.indexOf('ii-pair') && card.indexOf('ii-pair') < card.indexOf('ii-star'), '설계 §8.2 차례');
  assert.equal(uiFindBagItem(items, 'orbit', 'pio').trial, true, '시험 칸이 먼저');
  assert.equal(uiFindBagItem({ weapons: [], gear: [{ id: 'flint', level: 2 }] }, 'flint').cat, 'gear');
  assert.equal(uiCoachTrain({ ...base, runs: 1, meta: { ...base.meta, shards: 0 } }, { shards: 0, train: {} }), null, '살 수 있는 훈련이 없으면 가리키지 않는다');
});

for (const [width, height] of [[320, 568], [412, 915]]) {
  test(`${width}×${height} 하네스 판 기록(v0.22): 시작 화면 "기록" → 최근 판 목록(얼굴 · 결과 · 막 · 시간 · 구조 · 랭크 · 엽전, 옛 판은 있는 칸만) → 결과 화면을 그 기록으로("뒤로" 하나) → 목록으로, 망루에서도`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
    try {
      const profile = await v22Profile(page);
      await page.evaluate(p => window.ui.showTitle(p), profile);
      // 맨 윗줄 작은 단추(이야기 · 설명서 · 기록): 44px 이상, 소리 단추와 같은 줄 왼쪽, 로고 위. 다른 칸과 겹치지 않고 화면 안(v0.29: 로고 아래는 주인공 그림 자리)
      const top = await rects(page, ['#manual-btn', '#records-btn', '#title-village', '#char-pio', '#start-btn', '#stage-row', '#codex-btn', '#achv-btn', '#sound-btn']);
      for (const r of top.slice(0, 2)) assert.ok(!r.missing && r.h >= 44 && r.w >= 44, `${r.sel} 터치 크기 ${JSON.stringify(r)}`);
      assertLayout(top, width, height, `${width}×${height} 시작 화면 + 설명서 · 기록`);
      const [logo, sound] = await rects(page, ['#title-logo', '#sound-btn']);
      assert.ok(top[1].right <= sound.x && Math.abs(top[0].y - sound.y) < 1 && top[0].bottom <= logo.y + 0.5, `소리 단추 줄 왼쪽 ${JSON.stringify([top[0], top[1], sound, logo])}`);
      assert.deepEqual(await overflowX(page), [], '시작 화면 가로 넘침');
      assert.equal(await t('#records-btn'), '기록');
      await page.click('#records-btn');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'records');
      assert.equal(await t('#codex-title'), '판 기록');
      assert.equal(await t('#records-recent'), '최근 3판');
      // v0.23 목록 위 "최근 판 기록 복사"와 한 줄. 하네스는 저장된 판 기록이 없어(getRunLog 없음) 그 판 history 항목으로 같은 꼴을 만든다.
      // 클립보드 권한이 없으면 대비 칸(textarea)에 글이 펼쳐진다
      assert.equal(await t('#records-copy'), '최근 판 기록 복사');
      await page.evaluate(() => { if (navigator.clipboard) navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); }); // 클립보드가 막힌 기기
      assert.equal(await t('#records-copy-note'), '', '누르기 전에는 말이 없다');
      const copyRect = (await rects(page, ['#records-copy']))[0];
      assert.ok(!copyRect.missing && copyRect.h >= 44 && copyRect.right <= width + 0.5, `복사 단추 ${JSON.stringify(copyRect)}`);
      await page.click('#records-copy');
      await page.waitForFunction(() => document.querySelector('#records-copy-text')?.value, null, { timeout: 3000 });
      const recentLog = JSON.parse(await page.evaluate(() => document.querySelector('#records-copy-text').value));
      assert.equal(recentLog.game, 'afterlight-caravan');
      assert.equal(recentLog.summary.result, 'dawn', '가장 최근 판(최신 먼저)');
      assert.ok(Array.isArray(recentLog.history) && recentLog.history.length === 3 && recentLog.history.at(-1).result === 'dawn', '짧은 꼴 history(그 판이 끝)');
      assert.ok(Object.keys(recentLog.history[0]).every(key => ['at', 'char', 'result', 'time', 'act', 'rescued', 'kills', 'level', 'rank', 'shards', 'version', 'answers', 'step', 'embers'].includes(key)));
      assert.ok('frames' in recentLog && 'quality' in recentLog && 'screen' in recentLog && 'ua' in recentLog, '결과 화면 복사와 같은 꼴');
      const rows = await page.$$eval('#records-list .rec-row', l => l.map(b => ({
        id: b.id, cls: b.className, label: b.getAttribute('aria-label'), facts: [...b.querySelectorAll('.rec-facts > span')].map(el => el.textContent.trim()),
        result: b.querySelector('.rec-result')?.textContent.trim() || '', grade: b.querySelector('.rec-grade')?.textContent || null, face: Boolean(b.querySelector('.rec-face svg')),
      })));
      assert.deepEqual(rows.map(r => [r.result, r.facts, r.grade]), [
        ['클리어', ['3막', '10:12', '구출 96명', '400'], 'A'],
        ['실패', ['2막', '6:36', '구출 63명'], null],
        ['실패', ['4:08', '구출 31명'], null],
      ]);
      assert.ok(rows.every(r => r.face), '캐릭터 얼굴');
      assert.match(rows[1].cls, /\bchar-daol\b/, '옛 실험 id(weaver)는 다올');
      assert.match(rows[0].label, /클리어, 3막, 10:12, 구출 96명, 엽전 400, 랭크 A, 이 판 보기$/);
      const list = await rects(page, ['.codex-card', ...rows.map(r => `#${r.id}`)]);
      for (const r of list) assert.ok(!r.missing && r.x >= -0.5 && r.right <= width + 0.5, `${r.sel} 화면 폭 안 ${JSON.stringify(r)}`);
      for (const r of list.slice(1)) assert.ok(r.h >= 44, `${r.sel} 줄 높이 ${r.h}`);
      assert.deepEqual(await overflowX(page), [], '기록 목록 가로 넘침');
      // 최신 판을 누르면 결과 화면을 그 기록으로: 엽전 항목 · 도장 · 가방, 아래 단추는 "뒤로" 하나(마을로 · 다시 출동 · 다음 목표 없음)
      await page.click('#record-0');
      await page.waitForSelector('.result-screen.record');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
      assert.equal(await t('#result-title'), '클리어!');
      assert.equal(await page.getAttribute('#shards-total', 'data-total'), '400');
      assert.deepEqual(await page.$$eval('#result-shards .sb-part', l => l.map(el => el.dataset.part)), ['villagers', 'time', 'kills', 'boss', 'dawn']);
      assert.equal(await page.getAttribute('#rank-stamp', 'data-grade'), 'A');
      assert.equal(await page.locator('#village-btn, #go-pio, #result-next, #result-seals').count(), 0);
      assert.equal(await t('#record-back'), '뒤로');
      const back = (await rects(page, ['#record-back']))[0];
      assert.ok(back.h >= 44 && back.bottom <= height + 0.5, `뒤로 단추 ${JSON.stringify(back)}`);
      // v0.23 다시 연 결과에도 "이 판 기록 복사"(뒤로 곁, 겹치지 않는다)
      assert.equal(await t('#record-copy'), '이 판 기록 복사');
      const pair = await rects(page, ['#record-copy', '#record-back']);
      assert.ok(pair[0].h >= 44 && pair[0].bottom <= height + 0.5, `이 판 기록 복사 ${JSON.stringify(pair[0])}`);
      assertLayout(pair, width, height, '다시 연 결과 아래 단추');
      await page.click('#record-copy');
      await page.waitForFunction(() => document.querySelector('#record-copy-text')?.value, null, { timeout: 3000 });
      const oneLog = JSON.parse(await page.evaluate(() => document.querySelector('#record-copy-text').value));
      assert.deepEqual([oneLog.summary.result, oneLog.summary.act, oneLog.history.length], ['dawn', 3, 3]);
      assert.deepEqual(await overflowX(page), [], '기록 결과 화면 가로 넘침');
      assert.deepEqual(await page.evaluate(() => window.cues), [], '다시 보기는 소리를 내지 않는다');
      // 옛 판(막 · 랭크 · 엽전 없음)은 있는 칸만
      await page.click('#record-back');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'records', '뒤로 가면 목록');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'record-0', '보던 줄에 포커스');
      assert.ok(await visible(page, '#char-pick'), '시작 화면 위');
      await page.click('#record-2');
      await page.waitForSelector('.result-screen.record');
      assert.equal(await page.locator('#rank-stamp, #result-shards, #result-acts').count(), 0, '옛 판: 도장 · 엽전 · 막 줄 없음');
      // 옛 판도 복사된다(그 판까지의 짧은 history: 그 판이 마지막)
      await page.click('#record-copy');
      await page.waitForFunction(() => document.querySelector('#record-copy-text')?.value, null, { timeout: 3000 });
      const oldLog = JSON.parse(await page.evaluate(() => document.querySelector('#record-copy-text').value));
      assert.deepEqual([oldLog.summary.result, oldLog.history.length, oldLog.history.at(-1).result], ['fallen', 1, 'fallen']);
      assert.match(await t('#result-title'), /쓰러졌습니다/);
      await page.click('#record-back');
      // 망루에서도: 망루 → 기록 → 판 → 뒤로 → 망루와 목록
      await page.click('#codex-close');
      await page.click('#title-village');
      await page.waitForSelector('#village');
      await page.click('#vtab-tower');
      assert.match(await t('#tower-runs'), /판 기록 ?3/);
      await page.click('#tower-runs');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'records');
      await page.click('#record-1');
      await page.waitForSelector('.result-screen.record');
      assert.equal(await page.evaluate(() => window.ui.villageOpen()), null);
      await page.click('#record-back');
      assert.equal(await page.evaluate(() => window.ui.villageOpen()), 'tower', '망루로 돌아간다');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'records');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [412, 915]]) {
  test(`${width}×${height} 하네스 설명서(v0.22): 시작 화면 · 멈춤의 "설명서" → 6쪽(기존 아이콘 + 짧은 세 줄) · 이전/다음(← →) · 쪽 점, 화면 안 · 44px · 가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
    try {
      // 첫 실행 화면에도 설명서(기록은 아직 없다)
      await page.evaluate(() => { const p = window.makeProfile([]); p.runs = 0; p.tutorialDone = false; window.ui.showTitle(p); });
      assert.equal(await page.locator('#manual-btn').count(), 1);
      assert.equal(await page.locator('#records-btn').count(), 0, '첫 실행은 기록 단추 없음');
      await page.click('#manual-btn');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'manual');
      assert.equal(await t('#codex-title'), '설명서');
      const seen = [];
      for (let i = 0; i < 8; i++) {
        seen.push(await page.evaluate(() => ({
          page: document.querySelector('#manual').dataset.page, title: document.querySelector('#manual-title').textContent.replace(/\s+/g, ' ').trim(),
          lines: document.querySelectorAll('.mn-lines li').length, icons: document.querySelectorAll('.mn-icons .mn-icon :is(svg, img)').length,
          dots: [...document.querySelectorAll('.mn-dot')].map(d => d.classList.contains('on')), count: document.querySelector('#manual-count').textContent,
          prev: document.querySelector('#manual-prev').disabled, next: document.querySelector('#manual-next').disabled,
        })));
        const list = await rects(page, ['.codex-card', '#manual-prev', '#manual-next', '#codex-close']);
        for (const r of list) assert.ok(!r.missing && r.y >= -0.5 && r.bottom <= height + 0.5 && r.x >= -0.5 && r.right <= width + 0.5, `${i + 1}쪽 ${r.sel} 화면 안 ${JSON.stringify(r)}`);
        for (const r of list.slice(1)) assert.ok(r.h >= 44, `${r.sel} 높이 ${r.h}`);
        assert.deepEqual(await overflowX(page), [], `${i + 1}쪽 가로 넘침`);
        if (i < 7) await page.click('#manual-next');
      }
      assert.deepEqual(seen.map(s => s.title), ['1주민 구하기', '2한꺼번에 데려가기', '3화면 보는 법', '4보스', '5무기 진화', '6등대 지키기', '7바다 건너기', '8마을']);
      assert.deepEqual(seen.map(s => s.lines), [3, 3, 3, 3, 3, 3, 3, 3], 'v0.32 데려가기 쪽에 단계마다 하트를 채우는 사람 수가 늘었다');
      assert.ok(seen.every(s => s.icons === 3), '쪽마다 그림 셋');
      assert.deepEqual(seen.map(s => s.count), ['1/8', '2/8', '3/8', '4/8', '5/8', '6/8', '7/8', '8/8']);
      assert.deepEqual(seen.map(s => s.dots.indexOf(true)), [0, 1, 2, 3, 4, 5, 6, 7]);
      assert.deepEqual([seen[0].prev, seen[0].next, seen[7].prev, seen[7].next], [true, false, false, true], '처음은 이전, 끝은 다음이 꺼진다');
      assert.doesNotMatch(await page.textContent('#codex'), /[→✓★●○♥✕]/);
      // 키보드 ← → 로도 넘긴다, 닫기 → 단추로 포커스
      await page.focus('#manual-prev');
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(() => document.querySelector('#manual').dataset.page), '6');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.evaluate(() => document.querySelector('#manual').dataset.page), '7');
      await page.click('#codex-close');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'manual-btn');
      // v0.23 설명서 머리의 "도감"(닫기 왼쪽) → 도감 판(처음 보는 것 · 몬스터)
      await page.click('#manual-btn');
      const manualHead = await rects(page, ['#codex-title', '#manual-codex', '#codex-close']);
      for (const r of manualHead.slice(1)) assert.ok(!r.missing && r.h >= 44, `${r.sel} ${JSON.stringify(r)}`);
      assertLayout(manualHead, width, height, '설명서 머리');
      await page.click('#manual-codex');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'codex');
      assert.ok(await visible(page, '#codex [data-codex="rules"]'), '도감의 규칙과 물건 칸');
      await page.click('#codex-close');
      // 멈춤에도 설명서 · 도감(머리 오른쪽), 가방 위에 판이 열린다
      await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap()); window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }); });
      const head = await rects(page, ['#pause-manual', '#pause-codex', '#pause-title', '#tab-bag', '.pause-sheet']);
      for (const r of head.slice(0, 2)) assert.ok(!r.missing && r.h >= 44, `멈춤 ${r.sel} ${JSON.stringify(r)}`);
      assertLayout(head.slice(0, 4), width, height, '멈춤 머리');
      await page.click('#pause-manual');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'manual');
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
      assert.ok(await visible(page, '.pause-sheet'), 'Esc는 설명서만 닫는다');
      await page.click('#pause-codex');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'codex', '멈춤에서 도감이 열린다');
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'pause-codex');
      assert.ok(await visible(page, '.pause-sheet'), 'Esc는 도감만 닫는다');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [412, 915]]) {
  test(`${width}×${height} 하네스 첫 판 안내 다시 하기(v0.22 PM): 튜토리얼을 마친 시작 화면의 설명서에만 단추, 쪽을 넘겨도 남고, 누르면 설명서가 닫히고 onReplayTutorial · 첫 실행과 멈춤에는 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      // 첫 실행(튜토리얼 전): 설명서에 다시 하기 없음
      await page.evaluate(() => { const p = window.makeProfile([]); p.runs = 0; p.tutorialDone = false; window.ui.showTitle(p); });
      await page.click('#manual-btn');
      assert.equal(await page.locator('#manual-replay').count(), 0, '첫 실행은 다시 하기 없음');
      await page.click('#codex-close');
      // 튜토리얼을 마친 프로필: 단추와 한 줄 설명, 화면 안 · 44px · 가로 넘침 없음
      await page.evaluate(() => { const p = window.makeProfile([]); p.runs = 3; p.tutorialDone = true; window.ui.showTitle(p); });
      await page.click('#manual-btn');
      assert.equal(await page.textContent('#manual-replay'), '첫 판 다시 하기');
      assert.match(await page.textContent('.mn-replay-note'), /피오로 첫 판을 다시 합니다\. 엽전과 훈련은 그대로/);
      const list = await rects(page, ['.codex-card', '#manual-replay', '#manual-next', '#codex-close']);
      for (const r of list) assert.ok(!r.missing && r.y >= -0.5 && r.bottom <= height + 0.5 && r.x >= -0.5 && r.right <= width + 0.5, `${r.sel} 화면 안 ${JSON.stringify(r)}`);
      for (const r of list.slice(1)) assert.ok(r.h >= 44, `${r.sel} 높이 ${r.h}`);
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      await page.click('#manual-next');
      assert.equal(await page.locator('#manual-replay').count(), 1, '쪽을 넘겨도 남는다');
      await page.click('#manual-replay');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null, '누르면 설명서가 닫힌다');
      assert.deepEqual(await page.evaluate(() => window.calls.filter(c => c[0] === 'replayTutorial')), [['replayTutorial']]);
      // 멈춤의 설명서에는 없다(판 도중에 첫 판을 다시 열지 않는다)
      await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap()); window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }); });
      await page.click('#pause-manual');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'manual');
      assert.equal(await page.locator('#manual-replay').count(), 0, '멈춤 설명서에는 없음');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [412, 915]]) {
  test(`${width}×${height} 하네스 아이콘 설명(v0.22): 판 위 가방 줄 아이콘을 누르면 멈추고 그 설명(지금 · 하는 일 · 다음 · 진화 짝 · 강화 별, "계속하기"로 판) · 멈춤 가방 줄을 눌러도 같은 카드 · 시험 칸 · 봉인 · 별 테두리`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
    try {
      await page.evaluate(() => {
        window.ui.showHud(true);
        window.ui.setRunSeals(['meteor']);
        const items = window.fakeItems();
        items.weapons = [{ ...items.weapons[0], star: 5 }, { ...items.weapons[1], star: 3 }, { ...window.it('orbit', 0), sealed: true }, { ...window.it('meteor', 0), sealed: true }, { id: 'milkyway', name: '은하수', icon: 'milkyway', legend: true, sealed: true, level: 0, max: 5 }];
        items.trial = { id: 'orbit', level: 2 };
        window.ui.updateHud(window.snap({ items }));
      });
      // 가방 줄: 별 테두리(★5 금 · ★3 은), 시험 칸(봉인 띠) · 봉인 칸(자물쇠)
      const strip = await page.$$eval('#bag-strip .bs-slot.w', l => l.map(el => [el.dataset.item, [...el.classList].filter(c => /^st-|^trial$|^sealed$/.test(c)).join(' '), Boolean(el.querySelector('.bs-band'))]));
      // 칸은 모두 넷: 가진 무기 → 열린 · 봉인 무기 → 끝에 시험 칸(가진 무기가 넷일 때만 다섯)
      assert.deepEqual(strip, [['split', 'st-g', false], ['firefly', 'st-s', false], ['meteor', 'sealed', false], ['orbit', 'trial', true]]);
      assertLayout(await rects(page, HUD_PARTS), width, height, '시험 칸이 든 가방 줄');
      assert.deepEqual(await overflowX(page), [], '가방 줄 가로 넘침');
      // 빛탄 칸을 누르면 멈춤(main) → 멈춤 화면 위에 빛탄 설명
      const slot = (await rects(page, ['#bag-strip .bs-slot[data-item="split"]']))[0];
      await page.mouse.click(slot.x + slot.w / 2, slot.y + slot.h / 2);
      assert.deepEqual(await calls(page), [['pause']]);
      await page.evaluate(() => window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }));
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'item:split');
      const info = await page.evaluate(() => ({
        title: document.querySelector('#codex-title').textContent.trim(),
        rows: [...document.querySelectorAll('#item-info .ii-row')].map(r => r.className.replace('ii-row ', '')),
        level: document.querySelector('#item-info .ii-level').textContent.replace(/\s+/g, ' ').trim(),
        next: document.querySelector('#item-info .ii-next').textContent.replace(/\s+/g, ' ').trim(),
        pair: document.querySelector('#item-info .ii-pair').textContent.replace(/\s+/g, ' ').trim(),
        stars: document.querySelectorAll('#item-info .ii-star .st.on').length,
        close: document.querySelector('#codex-close').textContent.trim(),
        cls: document.querySelector('#item-info').className,
      }));
      assert.equal(info.title, '빛탄');
      assert.deepEqual(info.rows, ['ii-level', 'ii-next max', 'ii-pair', 'ii-star']);
      assert.match(info.level, /^지금 ?5단계/);
      assert.match(info.next, /^다음 ?최대$/);
      assert.match(info.pair, /^진화 짝 ?숫돌 ?별가루 부채$/);
      assert.equal(info.stars, 5);
      assert.match(info.cls, /\bstar-g\b/);
      assert.equal(info.close, '계속하기', '판 위 아이콘으로 열면 닫기는 "계속하기"');
      const card = (await rects(page, ['.codex-card']))[0];
      assert.ok(card.y >= -0.5 && card.bottom <= height + 0.5 && card.right <= width + 0.5, `설명 카드 화면 안 ${JSON.stringify(card)}`);
      assert.doesNotMatch(await page.textContent('#codex'), /[→✓★●○♥✕]/);
      await page.click('#codex-close');
      assert.deepEqual((await calls(page)).slice(-1), [['resume']], '계속하기는 판으로 돌아간다');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
      // 키보드로 가방 줄을 누르면(좌표 없음) 설명 없이 가방 목록만
      await clearCalls(page);
      await page.focus('#bag-strip');
      await page.keyboard.press('Enter');
      await page.evaluate(() => window.ui.showPause({ music: true, sfx: true, shake: true, vibrate: true }));
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
      // 멈춤 가방: 시험 칸 줄(새 무기) · 줄을 누르면 같은 카드(닫기는 가방으로). v0.28: "누르면 설명" 안내 줄은 뺐다
      assert.equal(await page.locator('#bag-info-hint').count(), 0);
      const bagRows = await page.$$eval('#pane-bag .bg-item.cat-weapon', l => l.map(li => [li.dataset.item, li.getAttribute('role'), li.querySelector('.bg-tag.trial')?.textContent || null]));
      assert.deepEqual(bagRows, [['split', 'button', null], ['firefly', 'button', null], ['orbit', 'button', '새 무기'], ['meteor', 'button', null], ['milkyway', 'button', null]]);
      await page.click('#pane-bag .bg-item[data-item="orbit"]');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'item:orbit');
      assert.match(await t('#item-info .ii-name'), /회전 등불 ?무기 ?새 무기/);
      assert.match(await t('#item-info .ii-level'), /^지금 ?2단계 ?등불 3개, 더 넓게/);
      assert.equal(await t('#codex-close'), '닫기', '가방에서 열면 닫기는 가방으로');
      await page.keyboard.press('Escape');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), null);
      assert.ok(await visible(page, '#pane-bag'));
      // 봉인 줄(키보드 Enter): 자물쇠 + 찾음/못 찾음 + 한 줄, 못 찾은 전설은 "???"
      await page.focus('#pane-bag .bg-item[data-item="milkyway"]');
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => window.ui.panelOpen()), 'item:milkyway');
      assert.equal(await t('#codex-title'), '???');
      assert.match(await t('#item-info'), /미발견 ?마지막 보스를 잡으면 나옵니다/);
      await page.click('#codex-close');
      assert.deepEqual(await overflowX(page), [], '가방 가로 넘침');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [360, 640], [412, 915]]) {
  test(`${width}×${height} 하네스 HUD(v0.22 · v0.23): 폭주 막대(금빛 · 끝나 갈 때) · 막 셋 진행 막대(보스 칸에서 기다린다) · 막 보스(우리 · 분노) · 지금 등대로 · 새 무기 띠, 겹침·가로 넘침 없음`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const update = extra => page.evaluate(e => window.ui.updateHud(window.snap(e)), extra);
    const band = () => page.evaluate(() => { const el = document.querySelector('#wave-banner'); return el.hidden ? null : el.textContent.trim(); });
    const event = e => page.evaluate(ev => window.ui.handleEvent(ev), e);
    try {
      await page.evaluate(() => window.ui.showHud(true));
      const night = (act, actProgress, bossAlive) => ({ id: 'orchard', name: '과수원 마을', act, acts: 3, actProgress, bossAlive });
      // 1막 보스까지 40%: 칸 셋(지금 · 아직 · 아직), 옛 새벽 바 채움 · 표식은 숨는다
      await update({ night: night(1, 0.4, false) });
      const acts = () => page.$$eval('#dawn-acts .dn-seg', l => l.map(el => [el.className.replace('dn-seg ', ''), Math.round(parseFloat(el.querySelector('.dn-fill').style.width))]));
      assert.deepEqual(await acts(), [['now', 40], ['later', 0], ['later', 0]]);
      assert.ok(await page.evaluate(() => document.querySelector('#dawn').classList.contains('acts')));
      assert.ok(!(await visible(page, '#dawn-fill')));
      assert.equal(await page.getAttribute('#dawn', 'aria-label'), '1막, 보스까지 40%');
      // 1막 보스가 나와 살아 있다: 보스 칸에서 기다린다(v0.28: "보스를 잡아야 넘어간다"는 막대가 보여 주므로 띠로 말하지 않는다)
      await update({ night: night(1, 1, true), actBoss: { kind: 'kingBurr', hp: 700, maxHp: 1000, shell: 'none', cagesLeft: 3, enraged: false } });
      assert.deepEqual(await acts(), [['boss', 100], ['later', 0], ['later', 0]]);
      assert.equal(await band(), null, '막 문 띠 없음');
      assert.ok(await visible(page, '#boss-row'));
      assert.ok(!(await visible(page, '#midboss-row')), '막 보스가 있으면 옛 중간 보스 막대는 없다');
      assert.equal(await page.textContent('#boss-name'), '왕밤송이');
      assert.equal(await page.textContent('#boss-cages b'), '3');
      assert.equal(await page.getAttribute('#boss-row', 'aria-label'), '왕밤송이 체력 70%, 갇힌 우리 3개');
      // v0.23 어둠 껍데기는 없어졌다: 옛 사건(shellClose · shellCrack · shellBreak)이 와도 띠가 없고, 보스 줄에 자물쇠 · 무늬가 없다(우리는 남는다)
      for (const ev of [{ type: 'shellClose', bossKind: 'kingBurr', bossId: 7, index: 0, x: 0, y: 0 }, { type: 'shellCrack', bossId: 7 }, { type: 'shellBreak', bossKind: 'kingBurr', bossId: 7, index: 0, x: 0, y: 0, damage: 120 }]) await event(ev);
      assert.doesNotMatch((await band()) || '', /껍데기|금이 갔다|깨졌다/, '껍데기 띠 없음');
      await update({ night: night(1, 1, true), actBoss: { kind: 'kingBurr', hp: 700, maxHp: 1000, shell: 'on', cagesLeft: 3, enraged: false } });
      assert.equal(await page.locator('#boss-shell').count(), 0, '자물쇠 표시 없음');
      assert.doesNotMatch(await page.getAttribute('#boss-row', 'class'), /shell/);
      assert.equal(await page.getAttribute('#boss-row', 'aria-label'), '왕밤송이 체력 70%, 갇힌 우리 3개');
      assertLayout(await rects(page, HUD_PARTS), width, height, '중간 보스');
      await update({ night: night(1, 1, true), actBoss: { kind: 'kingBurr', hp: 650, maxHp: 1000, shell: 'cracked', cagesLeft: 3, enraged: true } });
      assert.match(await page.getAttribute('#boss-row', 'class'), /\benraged\b/);
      assert.doesNotMatch(await page.getAttribute('#boss-row', 'class'), /shell/);
      await event({ type: 'bossEnrage', kind: 'kingBurr', id: 7 });
      assert.equal(await band(), '보스가 분노했습니다!');
      // 금빛 예고 원 안에 보스: "지금 맡기세요!"(읽기 도우미: 지금 가면 보스도 맞습니다)
      await update({ night: night(1, 1, true), actBoss: { kind: 'kingBurr', hp: 650, maxHp: 1000, shell: 'cracked', cagesLeft: 3, enraged: true }, preview: { show: true, bossIn: true } });
      assert.ok(await visible(page, '#boss-in'));
      assert.equal((await page.textContent('#boss-in')).trim(), '지금 등대로!');
      assert.equal(await page.getAttribute('#boss-in', 'aria-label'), '지금 가면 보스도 맞습니다. 지금 등대로!');
      assertLayout(await rects(page, HUD_PARTS), width, height, '지금 등대로!');
      // 빛 강화: 가방 줄 위 금빛 막대(남은 비율) · 무기 칸 빛 · 읽기 도우미 "빛 강화, N초 남음", 금빛 귀환 · 끝나 갈 때
      await update({ night: night(1, 1, true), actBoss: { kind: 'kingBurr', hp: 500, maxHp: 1000, shell: 'none', cagesLeft: 2, enraged: false }, infusion: { left: 6, dur: 8, gold: false } });
      assert.ok(!(await visible(page, '#infusion')), '보스전: 가방 줄이 물러나 막대는 이름표 칩에만');
      assert.equal(await page.evaluate(() => parseFloat(document.querySelector('#infusion-fill').style.width)), 75);
      assert.match(await page.getAttribute('#bag-strip', 'class'), /\binfused\b/);
      assert.match(await page.getAttribute('#bag-strip', 'aria-label'), /\. 무기 폭주, 6초 남음$/);
      // 이름표 칩(그림 + 막대, v0.28: 글과 초는 뺐다. 읽기 도우미에는 남는다): 띠가 떠 있는 동안은 물러난다
      assert.equal((await page.textContent('#infuse-chip')).replace(/\s+/g, ''), '');
      assert.equal(await page.getAttribute('#infuse-chip', 'aria-label'), '무기 폭주, 6초 남음');
      await page.evaluate(() => { const b = document.querySelector('#wave-banner'); b.hidden = true; document.querySelector('#hud').classList.remove('wave-on'); });
      assert.ok(await visible(page, '#infuse-chip'));
      assert.ok(!(await visible(page, '#boss-in')), '원 밖이면 지금 맡기세요! 없음');
      await update({ night: night(1, 1, true), infusion: { left: 1.2, dur: 12, gold: true } });
      assert.ok(await visible(page, '#infusion'), '보스가 없으면 가방 줄 위 막대가 돌아온다');
      assert.ok(!(await visible(page, '#infuse-chip')), '가방 줄에 막대가 보이면 가운데 칩은 없다');
      assert.match(await page.getAttribute('#bag-strip', 'class'), /\binfuse-gold\b.*\binfuse-end\b|\binfuse-end\b.*\binfuse-gold\b/);
      assertLayout(await rects(page, HUD_PARTS), width, height, '빛 강화');
      await update({ night: night(2, 0.1, false), infusion: null });
      assert.ok(!(await visible(page, '#infusion')));
      assert.doesNotMatch(await page.getAttribute('#bag-strip', 'class'), /\binfused\b/);
      assert.deepEqual(await acts(), [['done', 100], ['now', 10], ['later', 0]], '2막: 1막은 다 찼다');
      // 2막 보스가 나와도 막 문 한 줄은 판에 한 번(다시 띄우지 않는다)
      await page.evaluate(() => window.ui.alert('-', 'plain'));
      await waitBand(page, '-');
      await update({ night: night(2, 1, true), actBoss: { kind: 'queenSpider', hp: 1, maxHp: 1, shell: 'none', cagesLeft: 3, enraged: false } });
      assert.equal(await band(), '-');
      assert.equal(await page.textContent('#boss-name'), '왕거미');
      // 시험 칸: 무기 상자를 맡기면 "위성 획득!" 한 줄(맡김 사건이 바로 뒤에 와도 한 번)
      await event({ type: 'sealTrial', weapon: 'orbit' });
      await event({ type: 'sealBanked', weapon: 'orbit', legend: false });
      await waitBand(page, '위성 획득!');
      assert.equal(await page.locator('#wave-banner .wb-lines').count(), 0, '한 줄이면 된다');
      // v0.23 작은 포획자(망태 대장)는 없어졌다: 옛 사건에 captor가 붙어 와도 보통 우두머리 띠
      await event({ type: 'eliteSpawn', kind: 'moth', captor: true, x: 3, y: 3 });
      assert.equal(await band(), '대장 나방 등장!');
      // 사건(과수원 장날 · 손주)은 막 막대 안에 작게: 사건 시각(4:20)이 올 것으로 보이는 막 칸(1막 0:30 → 2막 칸), 시작되면 그 자리에 머문다
      await page.evaluate(() => window.ui.showHud(true));
      const evSpot = () => page.evaluate(() => {
        const el = document.querySelector('#dawn-event');
        const r = el.getBoundingClientRect();
        const c = r.left + r.width / 2;
        const segs = [...document.querySelectorAll('#dawn-acts .dn-seg')].map(node => node.getBoundingClientRect());
        const seg = segs.findIndex(b => c >= b.left && c <= b.right);
        // 칸 안 비율은 CSS 변수(--f)로 읽는다(좁은 칸에서는 보스 그림을 피해 9px ~ 칸폭 − 17px로 가둬 실제 자리가 같아질 수 있다)
        return { display: getComputedStyle(el).display, cls: el.className, seg: seg + 1, f: Number(el.style.getPropertyValue('--f')), label: document.querySelector('#dawn').getAttribute('aria-label') };
      });
      const market = stage => ({ id: 'market', name: '반딧불 장날', stage, at: 260 });
      await update({ t: 30, act: { n: 1, name: '1막', t: 30 }, night: night(1, 30 / 170, false), actBoss: null, event: market('scheduled') });
      const ev1 = await evSpot();
      assert.ok(ev1.display !== 'none' && ev1.seg === 2 && /market scheduled/.test(ev1.cls), `사건 "?"는 2막 칸 ${JSON.stringify(ev1)}`);
      assert.equal(ev1.label, '1막, 보스까지 18%, 사건 예정');
      // 1막 보스가 늦게 쓰러져 4:02에 2막이 열렸다 → 사건(4:20)은 2막 칸 앞쪽, 시작되면 그 자리에 머문다(막 칸이 차올라도)
      await update({ t: 262, act: { n: 2, name: '2막', t: 20 }, night: night(2, 20 / 180, false), event: market('active') });
      const ev2 = await evSpot();
      await update({ t: 300, act: { n: 2, name: '2막', t: 58 }, night: night(2, 58 / 180, false), event: market('done') });
      const ev3 = await evSpot();
      assert.ok(Math.abs(ev1.f - 0.22) < 0.011 && ev2.seg === 2 && Math.abs(ev2.f - 0.1) < 0.011 && ev3.seg === 2 && ev3.f === ev2.f, `사건 자리 ${JSON.stringify([ev1, ev2, ev3])}`);
      assert.match(ev3.label, /^2막, 보스까지 32%, 사건 반딧불 장날 끝남$/);
      assertLayout(await rects(page, HUD_PARTS), width, height, '막 막대 안 사건 표식');
      // 막이 하나뿐인 밤(hud.night.acts 1)은 옛 새벽 바, 보스가 나와도 막 문 한 줄("다음 막")은 없다
      await page.evaluate(() => { window.ui.showHud(true); window.ui.alert('-', 'plain'); });
      await update({ t: 230, act: { n: 1, name: '1막', t: 230 }, night: { id: 'orchard', name: '과수원 마을', act: 1, acts: 1, actProgress: 1, bossAlive: true }, actBoss: null, bossHp: 1, bossType: 'beetle', event: null });
      assert.ok(!(await page.evaluate(() => document.querySelector('#dawn').classList.contains('acts'))));
      assert.equal(await band(), '-');
      // 막 셋 진행 막대가 없는 옛 HUD는 그대로(새벽 바 채움)
      await update({ night: { id: 'orchard', name: '과수원 마을' }, actBoss: null, bossHp: null, bossType: null });
      assert.ok(!(await page.evaluate(() => document.querySelector('#dawn').classList.contains('acts'))));
      assert.ok(await visible(page, '#dawn-fill'));
      assert.deepEqual(await overflowX(page), [], 'HUD 가로 넘침');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [412, 915]]) {
  test(`${width}×${height} 하네스 대장간 강화(v0.36): 무기를 누르면 큰 창 → 한 번에 강화(소리 forge { weapon, star, legend } · 엽전 · 새 별 · 모루 한마디) · 별 셋 은빛 · 다섯 흑금 · 전설 ×1.5 · 최대 · 모자람, 마을 첫 안내(훈련 · 대장간 한 번씩)`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const t = sel => page.textContent(sel).then(v => v.replace(/\s+/g, ' ').trim());
    try {
      const profile = await v22Profile(page, { meta: { shards: 3500 } });
      await page.evaluate(p => window.ui.showVillage(p), profile);
      await page.click('#vtab-forge');
      assert.equal(await page.locator('#coach-line').count(), 0, '본 안내는 다시 없다');
      // 칸: 상태 · 켜진 별 · 지금 모습(0 보통 · 1 은빛 · 2 흑금) · 강화할 수 있다는 화살표
      const tile = id => page.evaluate(i => {
        const li = document.querySelector(`#forge-${i}`);
        return [li.dataset.state, li.querySelectorAll('.stars .st.on').length, Number(li.querySelector('.fw-ic').className.match(/look-(\d)/)[1]), Boolean(li.querySelector('.fw-up'))];
      }, id);
      const sheet = () => page.evaluate(() => ({ stars: [...document.querySelectorAll('#fd-stars .fd-star')].map(el => (el.classList.contains('on') ? 'on' : el.classList.contains('next') ? 'next' : '-')).join(' '), up: document.querySelector('#fd-up')?.textContent.replace(/\s+/g, ' ').trim() ?? null, max: Boolean(document.querySelector('#fd-max')), look: document.querySelector('#forge-sheet').dataset.look }));
      // 피오의 무기: 추적탄은 별 다섯, 유탄은 아직
      assert.deepEqual(await tile('firefly'), ['open', 5, 2, false]);
      assert.deepEqual(await tile('grenade'), ['open', 0, 0, true]);
      assert.deepEqual(await tile('split'), ['open', 4, 1, true], '별 넷은 은빛');
      // 전설은 ×1.5
      await page.click('#fw-open-milkyway');
      assert.match((await sheet()).up, /^강화 ?300$/);
      await page.click('#fd-close');
      // 큰 창에서 한 번 눌러 강화한다: ★4 → ★5는 2,500
      await page.click('#fw-open-split');
      const before = await sheet();
      assert.deepEqual([before.stars, before.max, before.look], ['on on on on next', false, '1']);
      assert.match(before.up, /^강화 ?2,500$/);
      await page.click('#fd-up');
      assert.deepEqual((await calls(page)).filter(c => c[0] === 'forge'), [['forge', 'pio', 'split', true]]);
      assert.deepEqual(await page.evaluate(() => window.cues.at(-1)), { type: 'forge', char: 'pio', weapon: 'split', legend: false, star: 5, cost: 2500 });
      await page.waitForFunction(() => document.querySelector('#village-shards b').textContent === '1,000', null, { timeout: 2000 });
      assert.deepEqual(await sheet(), { stars: 'on on on on on', up: null, max: true, look: '2' }, '별 다섯: 흑금 모습, 더 살 것이 없다');
      assert.equal(await page.locator('#forge-sheet .stars .st.new').count(), 1, '새 별이 튀어 오른다');
      await page.click('#fd-close');
      assert.deepEqual(await tile('split'), ['open', 5, 2, false]);
      assert.equal(await t('#village-keeper'), '모루 여긴 더 손볼 데가 없네.', '별 다섯이면 모루 maxLine');
      await page.click('#fw-open-grenade');
      await page.click('#fd-up');
      assert.deepEqual(await page.evaluate(() => window.cues.at(-1)), { type: 'forge', char: 'pio', weapon: 'grenade', legend: false, star: 1, cost: 200 });
      assert.equal((await sheet()).stars, 'on next - - -', '창이 열린 채 다음 별을 바로 산다');
      await page.keyboard.press('Escape');
      assert.equal(await t('#village-keeper'), '모루 다 됐다. 가져가.');
      // 모자라면 회색. 눌러도 사지 않는다
      const poor = await v22Profile(page, { meta: { shards: 30 } });
      await clearCalls(page);
      await page.evaluate(p => window.ui.showVillage(p), poor);
      await page.click('#fw-open-grenade');
      assert.match(await page.getAttribute('#fd-up', 'class'), /\bshort\b/);
      await page.click('#fd-up');
      assert.equal((await calls(page)).filter(c => c[0] === 'forge').length, 0);
      assert.equal((await sheet()).stars, 'next - - - -');
      const foot = await rects(page, ['#fd-try', '#fd-up', '#fd-close']);
      for (const r of foot) assert.ok(!r.missing && r.h >= 40 && r.right <= width + 0.5 && r.bottom <= height + 0.5, `${r.sel} ${JSON.stringify(r)}`);
      await page.click('#fd-close');
      assert.deepEqual(await overflowX(page), [], '대장간 가로 넘침');
      // 마을 첫 안내: 첫 판 뒤 처음 마을 → 살 수 있는 훈련 가운데 맨 위를 가리킨다(한 번) → 사면 사라진다
      await clearCalls(page);
      const fresh = await page.evaluate(() => { const p = window.makeProfile([{ at: 1, result: 'fallen', time: 200, banked: 20 }], { runs: 1, meta: { shards: 220, buildings: { training: true, forge: false, tower: false }, seen: {} } }); return p; });
      await page.evaluate(p => window.ui.showVillage(p), fresh);
      await page.click('#vtab-training');
      assert.equal(await t('#coach-line'), '훈련을 하나 골라 보세요');
      const target = await page.getAttribute('#coach-line', 'data-target');
      assert.equal(target, 'train-reach', '엽전 220으로 살 수 있는 것은 이것뿐');
      assert.match(await page.getAttribute(`#${target}`, 'class'), /\bcoach\b/);
      assert.deepEqual((await calls(page)).filter(c => c[0] === 'seen').map(c => c[1]), ['village', 'coachTrain']);
      const coachRects = await rects(page, ['#coach-line', '#village-keeper', '#train-list', '#village-leave']);
      assertLayout(coachRects.slice(0, 2), width, height, '첫 안내 줄');
      await page.click(`#${target}`);
      await page.click(`#${target}`);
      assert.equal(await page.locator('#coach-line, .coach').count(), 0, '사면 안내가 사라진다');
      // 대장간이 처음 열렸을 때 한 번: 강화(찾은 전설이 있고 살 수 있으면 그 해금 단추)
      await clearCalls(page);
      const opened = await page.evaluate(() => window.makeProfile([{ at: 1, result: 'fallen', time: 300, banked: 40 }], { runs: 2, met: { bori: true, moru: true }, meta: { shards: 300, buildings: { training: true, forge: true, tower: false }, weapons: {}, seen: { village: true, coachTrain: true } } }));
      await page.evaluate(p => window.ui.showVillage(p), opened);
      await page.click('#vtab-forge');
      assert.equal(await t('#coach-line'), '무기를 하나 눌러 보세요');
      const up = await page.getAttribute('#coach-line', 'data-target');
      assert.match(up, /^fw-open-/);
      assert.equal(await page.evaluate(id => document.querySelector(`#${id}`).closest('.fw-item').classList.contains('coached'), up), true, '가리키는 칸이 빛난다');
      assert.deepEqual((await calls(page)).filter(c => c[0] === 'seen').map(c => c[1]), ['forge', 'coachForge']);
      assert.deepEqual(await overflowX(page), [], '첫 안내 가로 넘침');
      assert.doesNotMatch(await page.textContent('#village'), /[→✓★●○♥✕]/);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// ───────────────────────── v0.23 「친절한 밤」(UI 팀): 지금 할 일 · 처음 보는 것 카드 · 판 기록 복사(위) · 도감(위) ─────────────────────────
const V023_OBJECTIVES = ['화면을 끌어서 움직이세요', '할머니를 구하세요', '빼앗긴 상자를 되찾으세요!', '등대벌레부터 잡으세요!', '납치된 주민을 구하세요!', '누리를 등대로 데려가세요!', '주민을 88명 더 데려오세요!', '등대로 가서 진화하세요!'];

for (const [width, height] of [[320, 568], [360, 640], [412, 915]]) {
  test(`${width}×${height} 하네스 지금 할 일(v0.23): 위쪽 HUD 아래 고정 한 줄(가장 긴 글도 잘리지 않음) · 힌트 · 띠는 그 아래 · 보스 막대 · 셋째 줄과 겹치지 않고 가운데 판을 가리지 않는다`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    const update = extra => page.evaluate(e => window.ui.updateHud(window.snap(e)), extra);
    const obj = (key, text, tone = 'guide', icon = 'people') => ({ key, text, tone, icon });
    try {
      await page.evaluate(() => window.ui.showHud(true));
      await update({ objective: obj('find', '길 잃은 주민 찾기'), hint: '등대로 끌고 가!', hintTone: 'info' });
      assert.ok(await visible(page, '#objective'));
      assert.equal((await page.textContent('#objective .obj-text')).trim(), '길 잃은 주민 찾기');
      assert.equal(await page.getAttribute('#objective', 'aria-label'), '지금 할 일: 길 잃은 주민 찾기');
      let [o, h] = await rects(page, ['#objective', '#hint']);
      assert.ok(h.y >= o.bottom - 0.5, `힌트는 할 일 줄 아래 ${JSON.stringify([o, h])}`);
      assert.ok(o.bottom <= height * 0.32, `가운데 판을 가리지 않는다 ${JSON.stringify(o)}`);
      assertLayout(await rects(page, HUD_PARTS), width, height, '할 일 + 힌트');
      // 글이 가장 긴 목표들도 한 줄에 다 보인다(말줄임 없음)
      for (const text of V023_OBJECTIVES) {
        await update({ objective: obj(`k:${text}`, text, 'gold', 'tower') });
        const cut = await page.evaluate(() => { const el = document.querySelector('#objective .obj-text'); return el.scrollWidth - el.clientWidth; });
        assert.ok(cut <= 1, `${text}: ${cut}px 잘림`);
      }
      // 보스 막대 + 셋째 줄(가방 · 우두머리) + 힌트 + 띠: 할 일 줄은 그 아래 · 띠와 겹치지 않는다
      await update({ objective: obj('boss:beetle', '장수풍뎅이 처치하기', 'boss', 'beetle'), bossHp: 0.6, bossType: 'beetle', items: await page.evaluate(() => window.fakeItems(true)), elites: [{ id: 3, kind: 'moth', hp: 0.5 }], hint: '돌등에 뿔을 박게 해!' });
      assertLayout(await rects(page, HUD_PARTS), width, height, '보스 막대');
      // v0.27: "장수풍뎅이 처치하기"는 보스 막대(이름 + 체력)가 대신해 숨는다. 다른 할 일(되찾기 · 분노)은 막대 아래에 그대로
      assert.ok(!(await visible(page, '#objective')), '보스 이름 줄은 보스 막대가 대신한다');
      await update({ objective: obj('enrage:beetle', '분노한 보스 빨리 처치하기', 'danger', 'beetle'), bossHp: 0.6, bossType: 'beetle', items: await page.evaluate(() => window.fakeItems(true)) });
      [o] = await rects(page, ['#objective']);
      const [boss] = await rects(page, ['#boss-row']);
      assert.ok(!o.missing && o.y >= boss.bottom - 0.5, `할 일 줄은 보스 막대 아래 ${JSON.stringify([o, boss])}`);
      assertLayout(await rects(page, HUD_PARTS), width, height, '보스 막대 + 할 일');
      await page.evaluate(() => window.ui.handleEvent({ type: 'eliteSpawn', kind: 'moth', x: 1, y: 1 }));
      // v0.31 띠가 떠 있는 동안 할 일 줄은 숨고 띠가 그 자리에 선다(같은 말이 위아래로 두 번 뜨지 않는다). 띠가 지나가면 다시 보인다
      const [band] = await rects(page, ['#wave-banner']);
      assert.ok(!band.missing && band.y >= boss.bottom - 0.5, `띠는 보스 막대 아래 ${JSON.stringify([boss, band])}`);
      assert.ok(!(await visible(page, '#objective')), '띠가 떠 있는 동안 할 일 줄은 숨는다');
      assertLayout(await rects(page, HUD_PARTS), width, height, '띠 + 할 일');
      await page.waitForFunction(() => document.querySelector('#wave-banner').hidden, null, { timeout: 8000 });
      assert.ok(await visible(page, '#objective'), '띠가 지나가면 할 일 줄이 다시 보인다');
      // 할 일 줄이 있으면 막 문 띠("보스를 처치하면 다음 막으로 넘어가요")는 띄우지 않는다(할 일 줄이 같은 말을 늘 보인다)
      await page.evaluate(() => window.ui.showHud(true));
      await update({ objective: obj('boss:kingBurr', '왕밤송이 처치하기', 'boss', 'burr'), night: { id: 'orchard', name: '과수원 마을', act: 1, acts: 3, actProgress: 1, bossAlive: true }, actBoss: { kind: 'kingBurr', hp: 700, maxHp: 1000, cagesLeft: 3, enraged: false } });
      assert.equal(await page.evaluate(() => (document.querySelector('#wave-banner').hidden ? null : document.querySelector('#wave-banner').textContent.trim())), null, '같은 말 두 번 없음');
      assert.equal((await page.textContent('#objective .obj-text')).trim(), '왕밤송이 처치하기');
      assertLayout(await rects(page, HUD_PARTS), width, height, '막 보스 + 할 일');
      // 위협 색 · 판이 끝나면 숨는다
      await update({ objective: obj('owl', '부엉이를 처치해 주민 되찾기', 'danger', 'owl') });
      assert.match(await page.getAttribute('#objective', 'class'), /\btone-danger\b/);
      await update({ objective: obj('owl', '부엉이를 처치해 주민 되찾기', 'danger', 'owl'), phase: 'ended' });
      assert.ok(!(await visible(page, '#objective')), '판이 끝나면 숨는다');
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [412, 915]]) {
  test(`${width}×${height} 하네스 처음 보는 것 카드(v0.23): 대상 둘레 고리 · 아래쪽 카드(이름 · 무엇 · 어떻게 · 알겠어), 모든 카드 글이 두 줄 안, 0.5초 뒤 켜짐, 카드 밖을 눌러도 안 닫힘, 아래쪽 대상이면 카드가 위, 화면 밖 대상은 화살표, 1/2`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap()); });
      const keys = await page.evaluate(async () => (await import('/src/core/meet.js')).MEET_KEYS);
      assert.ok(keys.length >= 30, `카드 ${keys.length}장`);
      // 모든 카드: 무엇 · 어떻게가 각각 두 줄 안, 카드가 화면 안, 이름 · 단추
      for (const key of keys) {
        await page.evaluate(k => window.ui.showMeet({ key: k, x: innerWidth / 2, y: innerHeight * 0.36, r: 40 }), key);
        const m = await page.evaluate(() => {
          const lh = parseFloat(getComputedStyle(document.querySelector('#meet-what')).lineHeight);
          const lines = sel => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().height / lh) : 0; };
          const card = document.querySelector('#meet-card').getBoundingClientRect();
          return { what: lines('#meet-what'), how: lines('#meet-how'), name: document.querySelector('#meet-name').textContent, top: card.top, bottom: card.bottom, left: card.left, right: card.right };
        });
        assert.ok(m.what <= 2 && m.how <= 2, `${key}(${m.name}): 무엇 ${m.what}줄 · 어떻게 ${m.how}줄`);
        assert.ok(m.top >= -0.5 && m.bottom <= height + 0.5 && m.left >= -0.5 && m.right <= width + 0.5, `${key}: 카드 화면 안 ${JSON.stringify(m)}`);
      }
      assert.doesNotMatch(await page.textContent('#meet'), /[→✓★●○♥✕]/);
      // 길 잃은 주민(1/2): 고리 · 카드(대상 아래) · 꼬리 · 읽기 도우미
      await page.evaluate(() => window.ui.showMeet({ key: 'lost', x: innerWidth * 0.4, y: innerHeight * 0.36, r: 36, index: 1, total: 2 }));
      const info = await page.evaluate(() => ({
        role: document.querySelector('#meet').getAttribute('role'), modal: document.querySelector('#meet').getAttribute('aria-modal'), label: document.querySelector('#meet').getAttribute('aria-label'),
        name: document.querySelector('#meet-name').textContent, what: document.querySelector('#meet-what').textContent, how: document.querySelector('#meet-how')?.textContent || '',
        count: document.querySelector('#meet-count')?.textContent || null, ok: document.querySelector('#meet-ok').textContent, okLabel: document.querySelector('#meet-ok').getAttribute('aria-label'), disabled: document.querySelector('#meet-ok').disabled,
        open: window.ui.meetOpen(), cardTop: document.querySelector('#meet').classList.contains('card-top'),
      }));
      assert.deepEqual([info.role, info.modal, info.label, info.name, info.count, info.ok, info.open, info.cardTop], ['dialog', 'true', '새 몬스터: 주민', '주민', '1/2', '확인', 'lost', false]);
      assert.ok(info.what.length > 0 && info.what.length <= 34 && info.okLabel.length > 0, `한 줄 ${info.what}`);
      assert.doesNotMatch(info.what + info.how, /요[.\s]|!/);
      assert.equal(info.disabled, true, '처음 0.5초는 꺼져 있다');
      const [ring, card, ok] = await rects(page, ['#meet-ring', '#meet-card', '#meet-ok']);
      assert.ok(Math.abs(ring.x + ring.w / 2 - width * 0.4) < 1.5 && Math.abs(ring.y + ring.h / 2 - height * 0.36) < 1.5, `고리가 대상 자리 ${JSON.stringify(ring)}`);
      assert.ok(card.y >= ring.bottom - 0.5, '카드는 대상 아래(화면 아래쪽)');
      assert.ok(ok.h >= 44 && ok.w >= 200, `알겠어 단추 ${JSON.stringify(ok)}`);
      // 카드 밖(그늘)을 눌러도 닫히지 않는다 · 0.5초 뒤 켜지면 "알겠어"가 닫기를 알린다
      await page.mouse.click(10, 10);
      await page.click('#meet-ok', { force: true });
      assert.deepEqual((await calls(page)).filter(c => c[0] === 'meetDone'), [], '꺼진 동안은 눌리지 않는다');
      await page.waitForFunction(() => !document.querySelector('#meet-ok').disabled, null, { timeout: 2000 });
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'meet-ok', '켜지면 단추에 포커스');
      assert.equal(await page.evaluate(() => window.ui.meetOpen()), 'lost', '카드 밖을 눌러도 열려 있다');
      await page.click('#meet-ok');
      assert.deepEqual((await calls(page)).filter(c => c[0] === 'meetDone'), [['meetDone', 'lost']]);
      // 아래쪽 대상: 카드가 위로 올라가 대상을 가리지 않는다
      await page.evaluate(() => window.ui.showMeet({ key: 'chest', x: innerWidth * 0.7, y: innerHeight * 0.86, r: 34 }));
      const [ring2, card2] = await rects(page, ['#meet-ring', '#meet-card']);
      assert.ok(await page.evaluate(() => document.querySelector('#meet').classList.contains('card-top')));
      assert.ok(card2.bottom <= ring2.y + 0.5, `카드가 대상 위 ${JSON.stringify([card2, ring2])}`);
      assert.ok(card2.y >= 0, '카드가 화면 안');
      // 화면 밖 대상: 가장자리 고리 + 그쪽 화살표
      await page.evaluate(() => window.ui.showMeet({ key: 'market', x: innerWidth - 40, y: innerHeight * 0.3, r: 30, edge: 0 }));
      assert.ok(await page.evaluate(() => document.querySelector('#meet').classList.contains('edge') && getComputedStyle(document.querySelector('.meet-arrow')).display !== 'none'));
      // 화면 밖(오른쪽 위, 보스가 들어오는 중): 고리는 위쪽 HUD 아래 · 모서리 안쪽, 화살표는 그쪽을 향하고 화면 안에 보인다
      await page.evaluate(() => window.ui.showMeet({ key: 'kingBurr', x: innerWidth + 200, y: -120, r: 60 }));
      const edge = await page.evaluate(() => {
        const layer = document.querySelector('#meet');
        const hudBottom = Math.max(...[...document.querySelectorAll('#hud .hud-row')].map(el => el.getBoundingClientRect().bottom));
        const arrow = document.querySelector('.meet-arrow').getBoundingClientRect();
        return { edge: layer.classList.contains('edge'), mx: parseFloat(layer.style.getPropertyValue('--mx')), my: parseFloat(layer.style.getPropertyValue('--my')), ma: parseFloat(layer.style.getPropertyValue('--ma')), hudBottom, arrow: [arrow.left, arrow.top] };
      });
      assert.ok(edge.edge && edge.my >= edge.hudBottom && edge.mx <= width - 40 && edge.ma < 0 && edge.ma > -Math.PI / 2, `화면 밖 보스 ${JSON.stringify(edge)}`);
      assert.ok(edge.arrow[0] < width && edge.arrow[1] > 0, `화살표가 화면 안 ${JSON.stringify(edge.arrow)}`);
      // 얼굴 카드(누리)
      await page.evaluate(() => window.ui.showMeet({ key: 'nuri', x: 100, y: 200, r: 30 }));
      assert.ok(await page.evaluate(() => Boolean(document.querySelector('#meet .mc-art.face svg'))));
      await page.evaluate(() => window.ui.hideMeet());
      assert.equal(await page.evaluate(() => window.ui.meetOpen()), null);
      assert.ok(!(await visible(page, '#meet')));
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// v0.40 처음 겪는 공격의 안내(오너 테스트 #16 "처음나오는 패턴은 어떻게 하라는 가이드는 있어야해"): 진짜 보스가 진짜로 공격할 때 뜨는가, 읽을 수 있는 자리인가, 한 번뿐인가
for (const [width, height] of [[320, 568], [411, 829]]) {
  test(`${width}×${height} 통합 공격 안내(v0.40): 보스가 처음 쓰는 공격이면 시간이 느려지고 무엇이 오는지 · 어떻게 하는지 두 줄이 화면 맨 위에 뜨고 아래 줄들은 비킨다(보스를 가리지 않게) → 읽고 나면 작아지고 시간이 다시 흐른다 → 같은 공격에는 다시 뜨지 않는다`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    const guide = () => page.evaluate(() => window.__afterlight.guide());
    const t = () => page.evaluate(() => window.__afterlight.state.t);
    // 보스를 곁에 세우고 가시를 뿜게 한다(다른 공격은 미뤄 둔다)
    const nova = () => page.evaluate(() => {
      const s = window.__afterlight.state;
      const b = s.director.midboss;
      s.hazards.length = 0;
      if (s.enemyShots) s.enemyShots.length = 0;
      for (const key of ['chargeCd', 'spiralCd', 'leapCd', 'spCd']) b[key] = 99;
      Object.assign(b, { state: 'walk', timer: 0, novaCd: 0, x: s.player.x, y: s.player.y - 190, hp: b.maxHp });
    });
    try {
      await page.evaluate(() => {
        const a = window.__afterlight;
        a.setCine(false);
        a.guideClear({ aim: 1 }); // 첫 보스 때 나오는 "금색 테두리" 안내는 본 것으로 둔다
        a.setGuide(true);
        a.start({ seed: 11, firstNight: false, night: 'orchard', step: 1, anyStep: true, event: 'none' });
      });
      await page.waitForFunction(() => window.__afterlight.state.phase === 'cards', null, { timeout: 8000 });
      await page.evaluate(() => window.__afterlight.card(0));
      await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 8000 });
      await page.evaluate(() => {
        const a = window.__afterlight;
        a.debug.boss('kingBurr');
        window.__keep = setInterval(() => { const s = a.state; if (!s) return; s.player.hearts = s.player.maxHearts; s.lighthouse.hp = s.lighthouse.maxHp; if (s.phase === 'cards') a.card(0); }, 60);
      });
      await page.waitForFunction(() => { const b = window.__afterlight.state.director.midboss; return b && !b.dead && b.state !== 'enter'; }, null, { timeout: 12000 });
      await nova();
      await page.waitForFunction(() => window.__afterlight.guide().open === 'nova', null, { timeout: 8000 });
      await page.waitForTimeout(260);
      const t0 = await t();
      const at0 = Date.now();
      const view = await page.evaluate(() => {
        const box = sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, h: r.height }; };
        return {
          hidden: document.querySelector('#guide-band').hidden, what: document.querySelector('.gb-what').textContent, order: document.querySelector('.gb-order').textContent,
          size: parseFloat(getComputedStyle(document.querySelector('.gb-order')).fontSize), band: box('#guide-band'), boss: box(document.querySelector('#midboss-row').hidden ? '#boss-row' : '#midboss-row'), on: document.querySelector('#hud').classList.contains('guide-on'), hearts: box('#hearts'), faded: ['.hud-row2', '#midboss-row'].every(sel => Number(getComputedStyle(document.querySelector(sel)).opacity) < 0.1),
        };
      });
      assert.deepEqual([view.hidden, view.on, view.what, view.order], [false, true, '가시가 사방으로 날아옵니다', '가시와 가시 사이로 피하세요']);
      assert.ok(view.size >= 19, `할 일은 크게 ${view.size}px`);
      assert.ok(view.band.left >= 0 && view.band.right <= width && view.band.top >= view.hearts.bottom - 1 && view.band.bottom <= height * 0.28, `하트 줄 바로 아래 ${JSON.stringify(view)}`);
      assert.ok(view.faded, `읽는 동안 그 아래 줄들은 비킨다 ${JSON.stringify(view)}`);
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      const open1 = await guide();
      assert.ok(open1.slow && open1.spot, '읽는 동안 느려지고, 갈 곳을 가리킨다');
      await page.waitForTimeout(500);
      const ran = ((await t()) - t0) / ((Date.now() - at0) / 1000);
      assert.ok(ran < 0.35, `읽는 동안 판은 거의 서 있다(${ran.toFixed(2)}배)`);
      // 읽고 나면 큰 줄만 작게 남고 시간이 다시 흐른다
      await page.waitForFunction(() => document.querySelector('#guide-band').classList.contains('small'), null, { timeout: 6000 });
      const back = await page.waitForFunction(() => {
        const band = document.querySelector('#guide-band');
        const row = document.querySelector('#midboss-row');
        return band.hidden || (Number(getComputedStyle(row).opacity) > 0.9 && band.getBoundingClientRect().top >= row.getBoundingClientRect().bottom - 1);
      }, null, { timeout: 2000 });
      assert.ok(back, '다 읽으면 보스 막대가 돌아오고 안내는 그 아래로 내려간다');
      await page.waitForFunction(() => document.querySelector('#guide-band').hidden, null, { timeout: 15000 });
      assert.equal(await page.evaluate(() => document.querySelector('#hud').classList.contains('guide-on')), false);
      const seen = (await guide()).seen;
      // 같은 공격을 다시 한다: 맞지 않았다면 다시 안내하지 않는다(보는 동안 하트를 채우므로 맞은 기록은 지운다)
      if (seen.nova === 1) {
        await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('afterlight-guide-v1')); window.__owed = raw.owed; });
        const owed = await page.evaluate(() => Boolean(window.__owed && window.__owed.nova));
        if (!owed) {
          await nova();
          await page.waitForTimeout(1500);
          assert.notEqual((await guide()).open, 'nova', '같은 공격에는 다시 뜨지 않는다');
        }
      }
      // "처음 보는 것 안내"를 끄면 안내도 없다
      await page.evaluate(() => { const a = window.__afterlight; clearInterval(window.__keep); a.guideClear(); a.setMeet(false); });
      await page.evaluate(() => { window.__keep = setInterval(() => { const s = window.__afterlight.state; s.player.hearts = s.player.maxHearts; if (s.phase === 'cards') window.__afterlight.card(0); }, 60); });
      await nova();
      await page.waitForTimeout(1500);
      assert.deepEqual([(await guide()).open, await page.evaluate(() => document.querySelector('#guide-band').hidden)], [null, true], '꺼 두면 뜨지 않는다');
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// v0.40 한 판을 실제 화면으로 끝까지 돌려 보니, 보스를 잡는 순간 띠 셋이 겹쳐 "등대 불을 되찾았습니다!"가 0.1초 만에 바뀌었다
test('411×829 하네스 알림 띠(v0.40): 한꺼번에 온 띠는 줄을 서서 저마다 읽을 만큼 뜨고, 위험 띠만 바로 뜬다(밀려난 띠는 그 뒤에 다시). 물결이 시작되면 기다리던 물결 예고는 버린다', async () => {
  const env = await openHarness({ width: 411, height: 829 });
  const { page } = env;
  const bands = list => page.evaluate(items => { for (const [text, tone] of items) window.ui.alert(text, tone, 'check'); }, list);
  const shown = () => page.evaluate(() => { const el = document.querySelector('#wave-banner'); return el.hidden ? '' : el.textContent.trim(); });
  const wait = text => page.waitForFunction(want => { const el = document.querySelector('#wave-banner'); return (el.hidden ? '' : el.textContent.trim()) === want; }, text, { timeout: 5000 });
  try {
    await page.evaluate(() => {
      window.ui.showHud(true);
      window.ui.updateHud(window.snap({}));
      window.__log = [];
      const el = document.querySelector('#wave-banner');
      let last = '';
      setInterval(() => {
        const text = el.hidden ? '' : el.textContent.trim();
        if (text && text !== last) window.__log.push([text, performance.now()]);
        last = text;
      }, 10);
    });
    await bands([['첫째 띠', 'gold'], ['둘째 띠', 'gold'], ['셋째 띠', 'info']]);
    await page.waitForFunction(() => window.__log.length >= 3, null, { timeout: 8000 });
    const log = await page.evaluate(() => window.__log);
    assert.deepEqual(log.map(([text]) => text), ['첫째 띠', '둘째 띠', '셋째 띠']);
    assert.ok(log[1][1] - log[0][1] >= 1200 && log[2][1] - log[1][1] >= 1200, `저마다 1.3초쯤 ${JSON.stringify(log)}`);
    await wait('');
    // 위험 띠는 기다리지 않는다
    await bands([['평범한 띠', 'gold'], ['위험한 띠', 'danger']]);
    assert.equal(await shown(), '위험한 띠');
    await wait('평범한 띠');
    // 줄 서 있던 물결 예고는 물결이 시작되면 버린다
    await wait('');
    await bands([['평범한 띠', 'gold']]);
    await page.evaluate(() => window.ui.updateHud(window.snap({ wave: { index: 7, kind: 'surge', warning: true } })));
    assert.equal(await shown(), '평범한 띠');
    await page.evaluate(() => window.ui.updateHud(window.snap({ wave: null })));
    await wait('');
    await page.waitForTimeout(400);
    assert.equal(await shown(), '', '지나간 물결 예고는 뜨지 않는다');
    // 판이 끝날 때 줄 서 있던 띠는 다음 판에 뜨지 않는다(띠를 닫으면 다음 것이 바로 떠서, 새 판이 앞 판의 알림으로 시작했다)
    await bands([['앞 판의 띠', 'gold'], ['앞 판의 다음 띠', 'gold']]);
    await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap({})); }); // 일시정지 창의 다시 하기처럼 곧장 새 판
    assert.equal(await shown(), '', '새 판은 앞 판의 알림으로 시작하지 않는다');
    await page.waitForTimeout(400);
    assert.equal(await shown(), '');
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

for (const [width, height] of [[320, 568], [412, 915], [749, 702]]) {
  test(`${width}×${height} 통합 처음 보는 것(v0.24): 첫 판은 카드 없이 할 일 줄로 이끈다 · 보통 판에서 특수몹(꼬리물이)이 화면에 들면 판이 멈추고 카드가 진짜 그 적을 가리킨다 → "알겠어"(0.5초 뒤)로 다시 흐른다 · 같은 프로필은 두 번 안 뜬다 · 보스 · 보통 적 · 규칙은 카드가 없다 · 설정을 끄면 안 뜬다`, async () => {
    const env = await open({ width, height }, { meet: true });
    const { page } = env;
    const meetState = () => page.evaluate(() => window.__afterlight.meet());
    const now = () => page.evaluate(() => window.__afterlight.state.t);
    // v0.28 보통 판은 첫 무기 창부터 뜬다: 고르고 나서 본다(창이 떠 있는 동안 적 카드는 기다린다)
    const pickFirst = async () => {
      await page.waitForSelector('#cards.kit-start .kc-card', { timeout: 8000 });
      await page.evaluate(() => window.__afterlight.card(0));
      await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
      await page.waitForTimeout(300);
    };
    // 다른 특수몹 카드가 먼저 뜨면(판이 그 적을 먼저 부른 경우) "확인"으로 넘기며 기다린다
    const waitCard = async key => {
      const others = [];
      for (let i = 0; i < 120; i++) {
        const open = (await meetState()).open;
        if (open === key) break;
        if (open) {
          others.push(open);
          await page.waitForFunction(() => !document.querySelector('#meet-ok')?.disabled, null, { timeout: 3000 });
          await page.click('#meet-ok');
        }
        await page.waitForTimeout(150);
      }
      assert.equal((await meetState()).open, key, `${key} 카드(먼저 뜬 카드 ${others.join(',')})`);
    };
    try {
      await page.click('#start-btn');
      await page.waitForTimeout(300);
      // 지금 할 일 줄: 위쪽 HUD 아래, 화면 안
      const [objective] = await rects(page, ['#objective']);
      assert.ok(!objective.missing && objective.y >= 0 && objective.bottom <= height * 0.36, `할 일 줄 ${JSON.stringify(objective)}`);
      assert.match(await page.textContent('#objective'), /화면을 끌어서 움직이세요/);
      // 첫 판: 나방이 내려와 코어가 알려도(사건 meet) 카드는 없다. 할 일 줄이 그 단계 글로 이끈다
      await page.evaluate(() => window.__afterlight.setInput({ x: 0.2, y: -1 }));
      await page.waitForTimeout(450);
      await page.evaluate(() => window.__afterlight.setInput(null));
      await page.waitForFunction(() => Boolean(window.__afterlight.state.meet && window.__afterlight.state.meet.done.moth), null, { timeout: 25000 });
      await page.waitForTimeout(1500);
      assert.equal((await meetState()).open, null, '첫 판 나방 카드 없음');
      assert.deepEqual((await meetState()).queue, []);
      assert.match(await page.textContent('#objective'), /나방을 잡으세요|할머니를 구하세요|한 명 더|등대/, '할 일 줄은 그 단계 글');
      // 보통 판: 꼬리물이를 화면 안에 부르면 코어(meet.js)가 찾아 카드를 낸다
      await page.evaluate(() => { const a = window.__afterlight; a.title(); a.start({ firstNight: false, seed: 11 }); });
      await pickFirst();
      const id = await page.evaluate(() => window.__afterlight.debug.spawn('biter', 50, -140));
      assert.ok(id !== null, '꼬리물이를 불렀다');
      await waitCard('biter');
      assert.equal(await page.textContent('#meet-name'), '이빨벌레');
      // 고리 가운데 가까이에 진짜 꼬리물이가 있다(멈춘 화면의 카메라로 잰다)
      const near = await page.evaluate(() => {
        const a = window.__afterlight;
        const cam = a.render().cam;
        const layer = document.querySelector('#meet');
        const mx = parseFloat(layer.style.getPropertyValue('--mx'));
        const my = parseFloat(layer.style.getPropertyValue('--my'));
        const mr = parseFloat(layer.style.getPropertyValue('--mr'));
        const gut = parseFloat(getComputedStyle(layer).getPropertyValue('--gut')) || 0; // 펼친 폴드는 판 그림이 양옆으로 더 나간다(고리 자리는 앱 안 좌표)
        const ds = a.state.enemies.filter(e => e.kind === 'biter' && !e.dead).map(e => Math.hypot((e.x - cam.x + cam.ox) * cam.zoom + cam.w * cam.zoom / 2 - gut - mx, (e.y - cam.y + cam.oy) * cam.zoom + cam.h * cam.zoom / 2 - my));
        return { best: Math.min(...ds), mr };
      });
      assert.ok(near.best <= near.mr, `고리 안에 꼬리물이 ${JSON.stringify(near)}`);
      // 판이 멈췄다(시뮬레이션 시각이 흐르지 않는다)
      const t0 = await now();
      await page.waitForTimeout(700);
      assert.equal(await now(), t0, '카드가 떠 있는 동안 state.t가 멈춘다');
      assert.equal(await page.evaluate(() => document.querySelector('#meet-ok').disabled), false, '0.5초 뒤 켜진다');
      // 카드 밖(그늘)을 눌러 끌어도 닫히지 않고 조이스틱도 잡히지 않는다(층이 누름을 받는다): 누른 채로 "알겠어"를 눌러 닫아도
      // 판이 다시 흐를 때 피오는 끌린 쪽으로 움직이지 않는다(카드가 뜰 때 · 닫을 때 입력을 비운다)
      await page.mouse.move(width / 2, height * 0.2);
      await page.mouse.down();
      await page.mouse.move(width / 2 + 70, height * 0.2 - 50, { steps: 5 });
      assert.equal((await meetState()).open, 'biter', '카드 밖을 눌러도 열려 있다');
      await page.evaluate(() => document.querySelector('#meet-ok').click());
      await page.mouse.move(width / 2 + 120, height * 0.2 - 90, { steps: 5 });
      await page.waitForTimeout(700);
      const resumed = await page.evaluate(() => ({ t: window.__afterlight.state.t, moving: window.__afterlight.state.player.moving, open: window.__afterlight.meet().open }));
      await page.mouse.up();
      assert.ok(resumed.t > t0, '"알겠어"를 누르면 다시 흐른다');
      assert.equal(resumed.open, null);
      assert.equal(resumed.moving, false, '카드 밖 누름은 조이스틱이 되지 않는다');
      assert.ok(!(await visible(page, '#meet')));
      const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('afterlight-meet-v1')));
      assert.equal(saved.seen.biter, true, '본 카드는 프로필과 따로 저장');
      // 같은 프로필: 새 판에서 꼬리물이가 다시 화면에 들어도 카드 없이 흐른다
      await page.evaluate(() => { const a = window.__afterlight; a.title(); a.start({ firstNight: false, seed: 12 }); });
      await pickFirst();
      await page.evaluate(() => window.__afterlight.debug.spawn('biter', 50, -140));
      await page.waitForFunction(() => Boolean(window.__afterlight.state.meet && window.__afterlight.state.meet.done.biter), null, { timeout: 5000 });
      await page.waitForTimeout(800);
      assert.notEqual((await meetState()).open, 'biter', '같은 프로필에서는 두 번 안 뜬다');
      assert.ok(!(await meetState()).queue.includes('biter'));
      // 보스 · 보이는 대로 피하는 적 · 규칙은 카드가 없다(코어가 알려도 줄에 서지 않는다)
      for (const key of ['kingBurr', 'beetle', 'enrage', 'lump', 'moth', 'goal', 'lost']) assert.equal(await page.evaluate(k => window.__afterlight.debug.meet(k), key), false, `${key}: 카드 없음`);
      // 설정을 끄면 안 뜬다: 멈춤 → 설정 → 처음 보는 것 안내
      // (다른 카드가 떠 있어도) Esc로 멈춘다: 멈춤 화면은 카드 위에 뜬다
      await page.keyboard.press('Escape');
      assert.ok(await visible(page, '.pause-sheet'));
      await page.click('#tab-set');
      const sw = '[data-toggle="meet"]';
      assert.equal(await page.getAttribute(sw, 'aria-checked'), 'true');
      assert.match(await page.textContent(sw), /처음 보는 적 안내/);
      // v0.40 공격 안내는 따로 끈다: 예전에 적 카드를 꺼 둔 사람에게도 보스 공격은 알려 준다
      const atk = '[data-toggle="guide"]';
      assert.match(await page.textContent(atk), /처음 보는 공격 안내/);
      await page.click(atk);
      assert.deepEqual([await page.getAttribute(atk, 'aria-checked'), await page.getAttribute(sw, 'aria-checked'), await page.evaluate(() => JSON.parse(localStorage.getItem('afterlight-guide-v1')).on)], ['false', 'true', false]);
      await page.click(atk);
      assert.deepEqual(await overflowX(page), [], '설정 가로 넘침');
      const swRect = (await rects(page, [sw]))[0];
      assert.ok(swRect.h >= 44, `스위치 ${JSON.stringify(swRect)}`);
      await page.click(sw);
      assert.equal(await page.getAttribute(sw, 'aria-checked'), 'false');
      await page.click('#resume-btn');
      assert.equal(await page.evaluate(() => window.__afterlight.debug.meet('wisp')), false, '꺼졌으면 줄에 서지 않는다');
      await page.waitForTimeout(600);
      assert.equal((await meetState()).open, null, '설정을 끄면 안 뜬다');
      // 다시 켜면 본 적 없는 특수몹은 뜬다(카드 사이는 판 시간 6초)
      await page.evaluate(() => window.__afterlight.setMeet(true));
      assert.equal(await page.evaluate(() => window.__afterlight.debug.meet('owl')), true);
      await page.waitForFunction(() => window.__afterlight.meet().open === 'owl', null, { timeout: 12000 });
      const [card] = await rects(page, ['#meet-card']);
      assert.ok(card.bottom <= height + 0.5 && card.y >= 0, `카드 화면 안 ${JSON.stringify(card)}`);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

// ── v0.26 이야기 · 사건 칸 · 보스 띠 둘째 줄(설계 docs/design/afterlight-v026-story-flare.md §4 · §5) ──
// v0.31: 설명하던 다섯 장 대신 네 사람이 주고받는 말. 한 번 누르면 남은 말이 다 뜨고, 다시 누르면 다음 장이다
// 한 장을 본다: (turn이면 먼저 다음 장으로 넘기고) 막 뜬 모습 before를 읽고, 한 번 눌러 말이 다 뜬 모습 after를 읽는다.
// 읽기와 누르기를 한 번에 한다. 따로 하면 느린 기계에서는 그 사이에 말이 저절로 다 떠서, 누름이 다음 장으로 넘겨 버린다
const storyPage = (page, turn = false) => page.evaluate(go => {
  const press = () => document.querySelector('#story-next').click();
  const read = () => {
    const card = document.querySelector('.story-card').getBoundingClientRect();
    const lines = [...document.querySelectorAll('.story-line')];
    return {
      note: document.querySelector('.story-note').textContent.trim(),
      lines: lines.map(l => [l.querySelector('.story-who').textContent, l.querySelector('.story-words').textContent]),
      on: lines.filter(l => l.classList.contains('on')).length,
      faces: lines.every(l => l.querySelector('.story-face image')),
      sides: lines.map(l => (l.classList.contains('right') ? 'right' : 'left')),
      next: document.querySelector('#story-next').textContent.trim(),
      dots: document.querySelectorAll('.story-dots i').length,
      tag: document.querySelector('.story-tag')?.textContent || '',
      inside: card.top >= 0 && card.bottom <= innerHeight + 1,
    };
  };
  if (go) press();
  const before = read();
  if (before.on < before.lines.length) press();
  return { before, after: read() };
}, turn);
const storySeen = page => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('afterlight-story-v6') || '{"seen":{}}').seen).sort());

test('v0.31 이야기: 처음 켜면 다섯 장이 열린다. 말풍선이 차례로 뜨고, 한 번 누르면 남은 말이 다 뜨고 다시 누르면 다음 장, 끝 단추 "출동"이 첫 판을 연다', async () => {
  const env = await open({ width: 411, height: 829 }, { story: true });
  const { page, errors } = env;
  try {
    await page.evaluate(() => window.__afterlight.title());
    await page.waitForSelector('#story');
    const pages = [];
    for (let i = 0; i < 5; i++) {
      const { before, after } = await storyPage(page, i > 0);
      assert.ok(before.inside, `${i + 1}장이 화면 안에 들어온다`);
      if (i) assert.ok(before.on < before.lines.length, `${i + 1}장: 말이 한꺼번에 뜨지 않는다 ${before.on}/${before.lines.length}`);
      assert.equal(after.on, after.lines.length, '한 번 누르면 그 장의 말이 다 뜬다');
      assert.deepEqual(after.lines, before.lines, '아직 다음 장이 아니다');
      pages.push(after);
    }
    assert.ok(pages.every(p => p.dots === 5 && p.faces && p.inside && new Set(p.sides).size === 2), JSON.stringify(pages));
    assert.ok(pages.every(p => new Set(p.lines.map(l => l[0])).size >= 2), '장마다 두 사람 넘게 말한다');
    // 불이 왜 깨졌나 → 벌레가 왜 커졌나 → 누리는 어디 갔나 → 무엇을 하나
    assert.match(JSON.stringify(pages[1].lines), /장수풍뎅이다.*등대가 깨졌어/);
    assert.match(pages[2].note, /하나씩 삼켰습니다/);
    assert.match(JSON.stringify(pages[3].lines), /누리야!.*못 나오고 있어/);
    assert.match(pages[4].note, /불을 되찾아야 등대가 켜집니다/);
    assert.match(JSON.stringify(pages[4].lines), /등대로 데려오자.*누리도 데려올게/);
    assert.deepEqual(pages.map(p => p.next), ['다음', '다음', '다음', '다음', '출동']);
    await page.click('#story-next');
    await page.waitForFunction(() => window.__afterlight.scene === 'night');
    assert.equal(await page.evaluate(() => document.querySelector('#story')), null);
    assert.deepEqual(await storySeen(page), ['intro']);
    // 다시 시작 화면: 저절로 열리지 않는다. "이야기"는 목록이고, 본 단계만 열린다
    await page.evaluate(() => window.__afterlight.title());
    assert.equal(await page.evaluate(() => document.querySelector('#story')), null);
    await page.click('#story-btn');
    await page.waitForSelector('[data-story]');
    assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('[data-story]').length, document.querySelectorAll('.stb-row.locked').length, document.querySelectorAll('.stb-stage').length]), [1, 9, 2], '과수원 1단계만 열리고, 두 마을의 나머지 아홉은 잠겨 있다');
    await page.click('[data-story="1"]');
    await page.waitForSelector('#story');
    await page.click('#story-skip');
    assert.equal(await page.evaluate(() => document.querySelector('#story')), null);
    assert.ok(await visible(page, '[data-story="1"]'), '닫으면 목록으로 돌아온다');
    assert.equal(await page.evaluate(() => window.__afterlight.scene), 'title');
    assert.deepEqual(errors, []);
  } finally {
    await env.close();
  }
});

// 실제 길로 깬다: 봇으로 조금 놀다가 누리를 등대까지 데려온다. 끝나면 새벽(phase 'dawn')이 막 시작된 때
const winRun = page => page.evaluate(async () => {
  const a = window.__afterlight;
  a.autoplay('balanced');
  for (let i = 0; i < 80 && a.scene === 'night' && a.state.t < 30; i++) { a.state.player.hearts = a.state.player.maxHearts; a.fastForward(0.5); }
  a.autoplay(null);
  const s = a.state;
  const clear = () => { while (s.phase === 'cards') a.card(0); for (const e of s.enemies) e.dead = true; s.player.hearts = s.player.maxHearts; };
  clear();
  // 불빛 밖에서 데리고 들어와야 맡겨진다
  s.player.x = s.lighthouse.x + 60;
  s.player.y = s.lighthouse.y + 210;
  a.fastForward(0.1);
  clear();
  s.stats.banked = 200; // 구출 목표(단계마다 다르다)는 채운 것으로
  const { makeVillager } = await import('/src/core/run.js');
  const nuri = makeVillager(s, s.player.x, s.player.y, { named: 'nuri' });
  Object.assign(nuri, { state: 'following', followedAt: s.t });
  s.line.push(nuri);
  s.player.x = s.lighthouse.x + 40;
  s.player.y = s.lighthouse.y + 120;
  a.setInput({ x: -0.2, y: -1 });
  for (let i = 0; i < 400 && s.phase !== 'dawn'; i++) {
    clear();
    if (Math.hypot(s.player.x - s.lighthouse.x, s.player.y - s.lighthouse.y) < 40) a.setInput({ x: 0, y: 0 }); // 등대 앞에 선다: 고를 창이 남아 있으면 누리는 창을 고른 뒤에 맡겨진다(지나쳐 버리면 안 맡겨진다)
    a.fastForward(1 / 60);
  }
  a.setInput(null);
  return s.phase;
});

// v0.32 단계 소개(ui/stepIntro.js) · 시작 아이템 값(main.js startRun). 시작 화면이 1.2초 넘게 떠 있으면 그 단계의 새 몹 그림을 미리 굽는다:
// 이때 상태가 없는데 읽다가 멈춰서, 출동해도 화면이 까만 채였던 적이 있다
for (const [width, height, sel] of [[411, 829, 2], [320, 568, 4]]) {
  test(`v0.32 ${width}×${height} 단계 소개: ${sel}단계로 출동하면 새 몹 · 페널티 · 난이도를 보여 주고 판이 열린다. 산 시작 아이템은 들고 있고 엽전이 준다. 같은 단계를 이어서 하면 바로 시작한다`, async () => {
    const env = await open({ width, height });
    const { page, errors } = env;
    const scene = () => page.evaluate(() => window.__afterlight.scene);
    try {
      await page.evaluate(step => { localStorage.setItem('afterlight-lantern-v1', JSON.stringify({ version: 1, runs: 5, tutorialDone: true, achievements: { firstDawn: true }, meta: { shards: 1000 }, steps: { orchard: { best: 4, sel: step } } })); }, sel);
      await page.reload({ waitUntil: 'load' });
      await ready(page);
      await page.evaluate(() => { window.__afterlight.setMeet(false); window.__afterlight.setStory(false); });
      await page.waitForTimeout(1900);
      await page.click('#start-shop');
      await page.click('#shop-list [data-shop="boots"]');
      await page.click('#shop-list [data-shop="startReroll"]');
      await page.click('#shop-ok');
      await page.click('#start-btn');
      await page.waitForSelector('.step-intro .si-name');
      assert.equal(await scene(), 'intro');
      const text = await page.$eval('.step-intro', el => el.innerText.replace(/\s+/g, ' ').trim());
      assert.match(text, sel === 2 ? /2 ?단계 폭풍우 치는 밤 새 몬스터 메뚜기 .*페널티 회오리바람에 닿으면 하트를 잃습니다 적 체력 \+\d+% 주민 5명부터 하트 회복/ : /4 ?단계 깜깜한 밤 새 몬스터 박쥐 .*페널티 .*등대 체력이 계속 줄어듭니다 적 체력 \+\d+%/);
      const box = await page.$$eval('.step-intro .si-card, .step-intro .si-name', l => l.map(el => { const r = el.getBoundingClientRect(); return [r.left, r.right, r.top, r.bottom, el.scrollWidth - el.clientWidth]; }));
      for (const [left, right, top, bottom, over] of box) assert.ok(left >= 0 && right <= width && top >= 0 && bottom <= height && over <= 1, JSON.stringify(box));
      await page.waitForTimeout(450);
      // v0.40 소개가 걷힌 바로 그 프레임의 캔버스 밝기(한 프레임 동안 HUD 아래가 까맣게 번쩍였다)
      await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const probe = document.createElement('canvas');
        probe.width = probe.height = 8;
        const ink = probe.getContext('2d', { willReadFrequently: true });
        const look = () => {
          if (document.querySelector('.step-intro')) { requestAnimationFrame(look); return; }
          ink.drawImage(canvas, 0, 0, 8, 8);
          window.__firstLight = Math.max(...ink.getImageData(0, 0, 8, 8).data.filter((v, i) => i % 4 !== 3));
        };
        requestAnimationFrame(look);
      });
      await page.mouse.click(width / 2, height / 2); // 누르면 읽을 틈을 건너뛴다
      await page.waitForFunction(() => window.__afterlight.scene === 'night', null, { timeout: 15000 });
      await page.waitForFunction(() => window.__firstLight !== undefined, null, { timeout: 15000 });
      assert.ok(await page.evaluate(() => window.__firstLight) > 30, '소개가 걷히는 순간 첫 그림이 이미 그려져 있다');
      const run = await page.evaluate(() => ({ step: window.__afterlight.state.step, boots: window.__afterlight.state.cards.owned.boots, shards: window.__afterlight.profile.meta.shards }));
      assert.deepEqual(run, { step: sel, boots: 1, shards: 1000 - 60 - 40 });
      const t0 = await page.evaluate(() => window.__afterlight.state.t);
      await page.waitForFunction(from => window.__afterlight.state.t > from + 0.5 || window.__afterlight.state.phase !== 'playing', t0, { timeout: 8000 });
      await page.waitForFunction(() => !document.querySelector('.step-intro') || document.querySelector('.step-intro').hidden);
      // 시작 화면으로 나갔다가 같은 단계로: 소개 없이 바로
      await page.evaluate(() => window.__afterlight.title());
      await page.waitForSelector('#start-btn');
      await page.click('#start-btn');
      await page.waitForFunction(() => window.__afterlight.scene === 'night', null, { timeout: 3000 });
      assert.deepEqual(errors, []);
    } finally {
      await env.close();
    }
  });
}

// v0.38 갯마을: 돌거북이 등대를 업고 바다를 건넌다(설계 docs/design/afterlight-v038-turtle.md). 등대 체력 · 줄 · 레벨은 과수원과 같은 자리에 있고,
// 구출 목표와 막 막대 자리에 거북 표시와 바닷길 막대가 온다
const seaStart = (page, options = {}) => page.evaluate(o => {
  const a = window.__afterlight;
  a.profile.tutorialDone = true;
  a.setCine(false);
  a.start({ seed: 7, firstNight: false, night: 'shore', step: 1, anyStep: true, ...o });
}, options);
// 등대(밑동 · 등롱)와 배가 화면의 어디에 있나(CSS px)
const seaSpots = page => page.evaluate(() => {
  const a = window.__afterlight;
  const cam = a.camera();
  const { clientWidth: w, clientHeight: h } = document.querySelector('#stage');
  const at = (x, y) => [(x - cam.x) * cam.zoom + w / 2, (y - cam.y) * cam.zoom + h / 2];
  const { lighthouse, player } = a.state;
  return { w, h, foot: at(lighthouse.x, lighthouse.y), lamp: at(lighthouse.x, lighthouse.y - 118), boat: at(player.x, player.y) };
});
function assertLampInView({ w, h, foot, lamp, boat }, label) {
  for (const [name, [x, y], top] of [['등대 밑동', foot, 60], ['등롱', lamp, 60], ['배', boat, 20]]) assert.ok(x > 12 && x < w - 12 && y > top && y < h - 12, `${label}: ${name} (${Math.round(x)}, ${Math.round(y)}) / ${w}×${h}`);
}
for (const [width, height] of [[411, 829], [749, 702], [320, 568]]) {
  test(`v0.38 ${width}×${height} 갯마을: 등대 체력 · 줄 · 거북 표시 · 바닷길이 화면 안에서 겹치지 않는다. 사람을 채우면 거북이 자라며 장비를 고르고, 초롱아귀와 보스 셋이 나와도 등대가 늘 보인다`, async () => {
    const env = await open({ width, height });
    const { page, errors } = env;
    const parts = [...HUD_PARTS, '#turtle-pill', '#route-bar'];
    const layout = async label => { const list = await rects(page, parts); assertLayout(list, width, height, label); return Object.fromEntries(list.map(r => [r.sel, r])); };
    const label = sel => page.evaluate(q => document.querySelector(q).getAttribute('aria-label'), sel);
    const shown = (seen, sel) => Boolean(seen[sel]) && !seen[sel].missing && seen[sel].w > 0;
    try {
      await seaStart(page);
      await page.waitForSelector('#cards.kit-start .kc-card', { timeout: 8000 });
      await page.evaluate(() => window.__afterlight.card(0));
      await page.waitForFunction(() => window.__afterlight.state.phase === 'playing' && !document.querySelector('#turtle-pill').hidden, null, { timeout: 5000 });
      const { VOYAGE_STAGES } = await import('../src/core/voyageTable.js');
      const need = VOYAGE_STAGES.map(stage => stage.need);
      assert.match(await label('#turtle-pill'), new RegExp(`^돌거북, 구출 \\d+명, ${need[1]}명이면 거북 마을$`));
      assert.match(await label('#route-bar'), /^바닷길 \d%$/);
      const first = await layout('떠날 때');
      for (const sel of ['#beacon', '#turtle-pill', '#route-bar', '#hearts', '#pause-btn']) assert.ok(shown(first, sel), `${sel}이 보인다`);
      for (const sel of ['#mission-chip', '#dawn']) assert.ok(!shown(first, sel), `바다에는 ${sel}이 없다`);
      assertLampInView(await seaSpots(page), '떠날 때');

      // 봇이 사람을 need[1]명 등대에 올리면 거북이 자라고, 장비를 고르는 창이 열린다
      const grown = await page.evaluate(() => {
        const a = window.__afterlight;
        a.autoplay('balanced', { cards: false }); // 창은 여기서 고른다: 장비 창이 뜨면 멈춰야 한다
        for (let i = 0; i < 7200 && a.scene === 'night'; i++) {
          a.state.player.hearts = a.state.player.maxHearts;
          a.state.lighthouse.hp = a.state.lighthouse.maxHp;
          if (a.state.phase === 'cards') {
            if ((a.state.cards.offer || []).some(card => card.id.startsWith('ember:'))) break;
            a.card(0);
          }
          a.fastForward(1 / 30);
        }
        a.autoplay(null);
        return { t: a.state.t, stage: a.state.voyage.stage, banked: a.state.stats.banked, banks: a.state.stats.banks };
      });
      assert.ok(grown.stage === 1 && grown.banked >= need[1] && grown.banks >= 2 && grown.t < 200, JSON.stringify(grown));
      await page.waitForSelector('#cards .ember-card', { timeout: 8000 });
      await page.waitForTimeout(700);
      assert.equal((await page.textContent('#cards .em-title')).trim(), '거북 마을 완성!');
      assert.equal((await page.textContent('#cards .cards-sub')).trim(), '거북에 달 장비를 하나 고르세요');
      const cards = await pickCards(page, '#cards .ember-card');
      assert.equal(cards.length, 3);
      for (const [k, c] of cards.entries()) {
        assert.ok(c.box.y >= 0 && c.box.bottom <= height + 0.5 && c.box.x >= -0.5 && c.box.right <= width + 0.5, `${c.id} 화면 안 ${JSON.stringify(c.box)}`);
        assert.ok(c.box.h >= 56 && c.box.w >= 140 && !c.spill, `${c.id} 터치 크기 · 글과 그림이 카드 안에`);
        assert.doesNotMatch(c.text, /[→✓★●○♥✕]|[!…]|요[.\s]/, c.text);
        for (const other of cards.slice(k + 1)) assert.ok(!overlap(c.box, other.box), '겹치지 않는다');
      }
      for (const n of await canvasInk(page)) assert.ok(n >= 6, `거북에 단 그림이 그려졌다(색 ${n}가지)`);
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      await page.click(`[data-card="${cards[1].id}"]`);
      await page.waitForFunction(() => window.__afterlight.state.embers.powers.length === 1, null, { timeout: 5000 });
      assert.deepEqual(await page.evaluate(() => window.__afterlight.state.embers.powers), [cards[1].id.replace('ember:', '')]);
      await page.waitForFunction(n => document.querySelector('#turtle-pill').getAttribute('aria-label').endsWith(`명, ${n}명이면 거북 성`), need[2], { timeout: 4000 });

      // 장비를 다섯까지 달고 우두머리의 체력 칸까지 나와도 위쪽 줄이 화면 밖으로 나가지 않는다
      const strip = await page.evaluate(async () => {
        const a = window.__afterlight; const s = a.state;
        const { SHIP_PARTS, gainPower } = await import('/src/core/embers.js');
        const { voySpawn } = await import('/src/core/voyage.js');
        for (const { id } of SHIP_PARTS) if (s.embers.powers.length < 5 && !s.embers.powers.includes(id)) gainPower(s, id);
        const foe = voySpawn(s, 'angler', s.lighthouse.x, s.lighthouse.y - 300, { elite: true, side: 1 });
        foe.hp = foe.maxHp = 1e9;
        for (let i = 0; i < 40; i++) { s.player.hearts = s.player.maxHearts; while (s.phase === 'cards') a.card(0); a.fastForward(1 / 30); }
        return s.embers.powers.length;
      });
      assert.equal(strip, 5);
      await page.waitForFunction(() => document.querySelectorAll('#bag-strip .em').length === 5 && !document.querySelector('#elites').hidden, null, { timeout: 4000 });
      await page.waitForTimeout(200);
      const full = await layout('장비 다섯과 초롱아귀');
      for (const sel of ['#bag-strip', '#elites']) assert.ok(shown(full, sel) && full[sel].x + full[sel].w <= width - 6, `${sel} ${JSON.stringify(full[sel])}`);

      // 보스 셋: 보스의 체력 줄이 떠도 거북 표시 · 바닷길과 겹치지 않고, 등대와 배가 함께 보인다
      for (const [i, kind] of ['kingCrab', 'kingOcto', 'imugi'].entries()) {
        const on = await page.evaluate(async ([kind, act]) => {
          const a = window.__afterlight; const s = a.state;
          const { voyBossSpawn } = await import('/src/core/voyageBoss.js');
          while (s.phase === 'cards') a.card(0);
          for (const e of s.enemies) e.dead = true;
          a.fastForward(1 / 60);
          s.act = act;
          s.voyage.stage = 3;
          Object.assign(s.voyage.route, { phase: 'boss', act, step: 2, t: 0 });
          const boss = voyBossSpawn(s, kind);
          boss.hp = boss.maxHp = 1e9;
          for (let i = 0; i < 24; i++) { s.player.hearts = s.player.maxHearts; s.lighthouse.hp = s.lighthouse.maxHp; while (s.phase === 'cards') a.card(0); a.fastForward(0.25); }
          a.render();
          return s.director.midboss?.kind === kind && s.voyage.boss === boss;
        }, [kind, i + 1]);
        assert.ok(on, `${kind}가 나와 있다`);
        await page.waitForTimeout(300);
        const seen = await layout(kind);
        assert.ok(shown(seen, '#boss-row'), `${kind}: 체력 줄이 보인다`);
        assert.equal(await page.evaluate(() => document.querySelector('#boss-row').dataset.boss), kind);
        assertLampInView(await seaSpots(page), kind);
      }
      assert.deepEqual(errors, []);
    } finally {
      await env.close();
    }
  });
}

test('v0.38 갯마을의 배는 엄지로만 움직인다: 끄는 쪽으로 가고, 떼면 그 자리에 선다. 바다 끝까지 가도 등대가 보인다', async () => {
  const env = await open({ width: 360, height: 640 });
  const { page, errors } = env;
  const boat = () => page.evaluate(() => { const { player, t } = window.__afterlight.state; return { x: player.x, y: player.y, t }; });
  try {
    await seaStart(page, { seed: 3 });
    await page.waitForSelector('#cards.kit-start .kc-card', { timeout: 8000 });
    await page.evaluate(() => window.__afterlight.card(0));
    await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
    for (const [dx, dy] of [[70, 0], [0, -70], [-70, 0], [0, 70]]) {
      await page.evaluate(() => { const s = window.__afterlight.state; s.player.hearts = s.player.maxHearts; s.cards.pendingLevels = 0; });
      const from = await boat();
      await page.mouse.move(180, 480);
      await page.mouse.down();
      await page.mouse.move(180 + dx, 480 + dy, { steps: 4 });
      await page.waitForTimeout(700);
      const to = await boat();
      await page.mouse.up();
      const along = ((to.x - from.x) * dx + (to.y - from.y) * dy) / 70;
      assert.ok(along > 40, `(${dx}, ${dy})로 끌었는데 ${along.toFixed(0)}만큼 갔다`);
      await page.waitForTimeout(400);
      const stop = await boat();
      await page.waitForTimeout(600);
      const later = await boat();
      assert.ok(later.t > stop.t && Math.hypot(later.x - stop.x, later.y - stop.y) < 1.5, `떼었는데 ${Math.hypot(later.x - stop.x, later.y - stop.y).toFixed(1)}만큼 움직였다`);
      assertLampInView(await seaSpots(page), `(${dx}, ${dy})`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await env.close();
  }
});

test('v0.38 갯마을을 끝까지: 봇이 세 보스를 잡고 새벽을 맞으면 결과 화면에 거북과 구한 사람이 나온다. 해상전과 등대 이야기의 옛말은 없다', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page, errors } = env;
  try {
    await seaStart(page, { seed: 43 });
    const end = await page.evaluate(() => {
      const a = window.__afterlight;
      a.autoplay('balanced');
      const bosses = new Set();
      for (let i = 0; i < 9000 && a.scene === 'night'; i++) {
        a.state.player.hearts = Math.max(a.state.player.hearts, 4);
        a.state.lighthouse.hp = Math.max(a.state.lighthouse.hp, 30);
        a.fastForward(0.1);
        if (a.state.voyage.boss) bosses.add(a.state.voyage.boss.kind);
        if (a.state.phase === 'dawn') break;
      }
      a.autoplay(null);
      return { phase: a.state.phase, t: a.state.t, bosses: [...bosses], stage: a.state.voyage.stage, banked: a.state.stats.banked, parts: a.state.embers.powers.length };
    });
    assert.equal(end.phase, 'dawn', JSON.stringify(end));
    assert.deepEqual(end.bosses, ['kingCrab', 'kingOcto', 'imugi']);
    assert.ok(end.stage === 3 && end.parts === 5 && end.banked >= 120 && end.t > 480 && end.t < 800, JSON.stringify(end));
    await page.waitForSelector('#victory', { timeout: 9000 });
    await page.waitForTimeout(1700);
    await page.click('#victory');
    await page.waitForSelector('.result-screen', { timeout: 9000 });
    assert.match(await page.textContent('#result-title'), /^\s*클리어!\s*$/);
    const text = (await page.evaluate(() => document.querySelector('.result-screen').innerText)).replace(/\s+/g, ' ');
    assert.match(text, /철갑 거북/);
    assert.match(text, new RegExp(`${end.banked}`), '구한 사람 수');
    assert.doesNotMatch(text, /충파|연속|거북선|판옥선|해적|누리/, text);
    assert.deepEqual(await overflowX(page), [], '가로 넘침');
    assert.deepEqual(errors, []);
  } finally {
    await env.close();
  }
});

for (const [width, height] of [[411, 829], [749, 702]]) {
  test(`v0.31 ${width}×${height} 단계 이야기와 깬 순간: 2단계 첫 출동 앞에 이야기, 깨면 주인공이 무기를 들고 뛰고, "결과 보기"를 누르면 뒷이야기 다음에 결과`, async () => {
    const env = await open({ width, height }, { story: true });
    const { page, errors } = env;
    try {
      await page.evaluate(() => { localStorage.setItem('afterlight-lantern-v1', JSON.stringify({ version: 1, runs: 5, tutorialDone: true, steps: { orchard: { best: 1, sel: 2 }, shore: { best: 1, sel: 1 } } })); localStorage.setItem('afterlight-story-v6', JSON.stringify({ v: 1, seen: { intro: true, c1: true, h0: true, h1: true, k1: true } })); });
      await page.reload({ waitUntil: 'load' });
      await ready(page);
      await page.evaluate(() => window.__afterlight.setMeet(false));
      assert.equal(await page.evaluate(() => document.querySelector('#story')), null, '본 이야기는 저절로 열리지 않는다');
      await page.click('#start-btn');
      await page.waitForSelector('#story');
      const first = (await storyPage(page)).after;
      assert.equal(first.tag, '과수원 2단계');
      assert.equal(first.next, '다음');
      assert.equal((await storyPage(page, true)).after.next, '출동');
      await page.click('#story-next');
      await page.waitForFunction(() => window.__afterlight.scene === 'night');
      assert.equal(await page.evaluate(() => window.__afterlight.state.step), 2);
      assert.deepEqual(await storySeen(page), ['c1', 'h0', 'h1', 'intro', 'k1', 's2']);

      const zoom0 = await page.evaluate(() => window.__afterlight.camera().zoom);
      assert.equal(await winRun(page), 'dawn');
      await page.waitForSelector('#victory');
      assert.equal(await page.evaluate(() => document.querySelector('.result-screen')), null, '깨자마자 결과가 덮지 않는다');
      await page.waitForFunction(z => window.__afterlight.camera().zoom > z * 1.4, zoom0, { timeout: 9000 }); // 카메라가 주인공에게 다가간다
      await page.waitForTimeout(1700);
      await page.click('#victory');
      await page.waitForSelector('#story', { timeout: 9000 });
      assert.equal(await page.evaluate(() => document.querySelector('#victory:not([hidden])')), null);
      const last = (await storyPage(page)).after;
      assert.match(JSON.stringify(last.lines), /다들 고생했어/, '2단계를 깬 뒤의 이야기');
      assert.equal(last.next, '다음', '뒤에 결과가 이어진다');
      await page.click('#story-next');
      await page.waitForSelector('.result-screen', { timeout: 9000 });
      assert.match(await page.textContent('#result-title'), /^\s*클리어!\s*$/);
      assert.deepEqual(await storySeen(page), ['c1', 'c2', 'h0', 'h1', 'intro', 'k1', 's2']);
      assert.deepEqual(errors, []);
    } finally {
      await env.close();
    }
  });
}

test('v0.31 마을 땅: 조각으로 나눠 둔 땅에 빈틈이 없고(맵 안 · 맵 끝), 화면에 걸친 조각만 그린다', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page, errors } = env;
  try {
    const got = await page.evaluate(async () => {
      const { WORLD } = await import('/src/core/config.js');
      const world = (await import('/src/render/world.js')).buildWorld();
      world.ready();
      const c = document.createElement('canvas');
      [c.width, c.height] = [560, 800];
      const g = c.getContext('2d', { willReadFrequently: true });
      const real = g.drawImage;
      const out = [];
      // 카메라가 소수점 자리 · 소수점 배율에 있을 때가 틈이 보이기 쉽다
      for (const [x, y, z] of [[800.3, 1100.7, 1.37], [385.2, 842.9, 0.83], [1207.6, 388.1, 1.913], [WORLD.width - 3, WORLD.height - 5, 1.21], [6, 9, 1.5]]) {
        let mb = 0;
        g.drawImage = (img, ...at) => { mb += (img.width * img.height * 4) / 1048576; real.call(g, img, ...at); };
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, c.width, c.height);
        g.setTransform(z, 0, 0, z, c.width / 2 - x * z, c.height / 2 - y * z);
        world.drawGround(g, { x, y, viewW: c.width / z, viewH: c.height / z });
        const { data } = g.getImageData(0, 0, c.width, c.height);
        let holes = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] < 255) holes += 1;
        out.push({ at: `${x},${y}`, holes, mb: Math.round(mb) });
      }
      return out;
    });
    for (const { at, holes, mb } of got) {
      assert.equal(holes, 0, `${at}: 빈 점 ${holes}`);
      assert.ok(mb <= 24, `${at}: 한 장에 쓰는 땅 그림 ${mb}MB`); // 다른 그림까지 32MB를 넘으면 그리던 도중에 캔버스가 비워진다(tiles.js)
    }
    assert.deepEqual(errors, []);
  } finally {
    await env.close();
  }
});

test('v0.31 겉모습: 장비를 끼면 주인공 그림이 달라진다(장화 · 패딩 · 자석은 셋 다)', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page, errors } = env;
  try {
    // 같은 자세를 장비만 바꿔 그려 달라진 점의 수를 센다(실제 판에서 쓰는 그리기 함수)
    const got = await page.evaluate(async () => {
      const { heroDrawPio, heroDrawDaol, heroDrawDodam } = await import('/src/render/heroFigure.js');
      const draw = { pio: heroDrawPio, daol: heroDrawDaol, dodam: heroDrawDodam };
      const { HERO_GEAR } = await import('/src/render/heroLook.js');
      await (await import('/src/render/heroSheet.js')).heroSheetsReady; // 묶음과 따로 불러온 모듈이라 그림도 따로 받는다
      const shot = (who, look, f) => {
        const c = document.createElement('canvas');
        c.width = c.height = 260;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.translate(130, 220);
        g.scale(2.4, 2.4);
        draw[who](g, f, false, null, false, look);
        return g.getImageData(0, 0, 260, 260).data;
      };
      const out = {};
      for (const who of ['pio', 'daol', 'dodam']) {
        const bare = [0, 2, 4].map(f => shot(who, 'S1M0', f)); // 숫돌의 반짝임은 때에 따라 뜬다
        out[who] = Object.fromEntries(HERO_GEAR.map((id, i) => {
          const count = [0, 2, 4].map((f, j) => {
            const a = bare[j];
            const b = shot(who, `S1M0W${1 << i}`, f);
            let n = 0;
            for (let k = 0; k < a.length; k += 4) if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) + Math.abs(a[k + 3] - b[k + 3]) > 60) n += 1;
            return n;
          });
          return [id, Math.max(...count)];
        }));
      }
      return out;
    });
    for (const [who, gear] of Object.entries(got)) for (const [id, n] of Object.entries(gear)) assert.ok(n > 60, `${who} ${id}: 달라진 점 ${n} ${JSON.stringify(got)}`);
    assert.deepEqual(errors, []);
  } finally {
    await env.close();
  }
});

for (const [width, height] of [[411, 829], [749, 702]]) {
  test(`v0.26 ${width}×${height} 사건 칸: 손주 찾기 중에 할 일 · 진행 · 남은 시간 · 보상이 "지금 할 일" 아래에 보이고 힌트 · 띠와 겹치지 않는다`, async () => {
    const env = await open({ width, height });
    const { page, errors } = env;
    try {
      await page.evaluate(() => { const a = window.__afterlight; a.start({ seed: 404, firstNight: false, event: 'grandkids', slot80: 'dodam' }); a.autoplay('balanced'); a.fastForward(262); a.autoplay(null); a.fastForward(0.1); });
      await page.waitForFunction(() => !document.querySelector('#quest').hidden);
      const q = await page.evaluate(() => ({ title: document.querySelector('#quest .q-title').textContent, count: document.querySelector('#quest .q-count').textContent, left: document.querySelector('#quest .q-left').textContent, reward: document.querySelector('#quest .q-reward').textContent }));
      assert.equal(q.title, '손주');
      assert.match(q.count, /^[0-4]\/4$/);
      assert.match(q.left, /^0:[0-4]\d$/);
      assert.equal(q.reward, '보상: 황금 상자');
      const r = await page.evaluate(() => {
        const box = sel => { const el = document.querySelector(sel); if (!el || el.hidden || el.closest('[hidden]')) return null; const b = el.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
        return { quest: box('#quest'), obj: box('#objective'), hint: box('#hint'), wave: box('#wave-banner'), w: innerWidth };
      });
      assert.ok(r.quest.left >= 0 && r.quest.right <= r.w, `사건 칸이 화면 안 ${JSON.stringify(r.quest)}`);
      if (r.obj) assert.ok(r.obj.bottom <= r.quest.top + 1, `지금 할 일 아래 ${JSON.stringify([r.obj, r.quest])}`);
      for (const other of [r.hint, r.wave]) if (other) assert.ok(other.top >= r.quest.bottom - 1, `힌트 · 띠는 사건 칸 아래 ${JSON.stringify([r.quest, other])}`);
      assert.deepEqual(errors, []);
    } finally {
      await env.close();
    }
  });
}

test('v0.27 보스 등장: 왕밤송이가 나오면 판이 멈추고 먹 자국 위에 이름이 크게 뜬다(v0.35 설명 줄을 뺐다 · v0.40 왜 싸우는지 한 줄만). 끝나면 HUD와 보스 막대가 돌아온다', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page, errors } = env;
  try {
    await page.evaluate(() => { const a = window.__afterlight; a.setMeet(false); a.start({ seed: 11, firstNight: false, event: null, slot80: 'dodam', embers: null }); a.autoplay('balanced'); a.fastForward(158); a.setCine(true); });
    // 연출은 빨리 감는 동안 나오지 않는다: 등장(170초) 직전까지만 감고 그 뒤는 제 속도로 둔다
    await page.waitForFunction(() => { const a = window.__afterlight; if (!a.cine().holding && a.state.t < 169.2) a.fastForward(0.25); return !document.querySelector('#boss-card').hidden; }, null, { timeout: 45000, polling: 100 }); // 등장 앞 1초는 제 속도로 흐른다: 화면을 느리게 그리는 기계에서는 오래 걸린다
    const card = await page.evaluate(() => ({ name: document.querySelector('.bk-name').textContent.trim(), all: document.querySelector('#boss-card').textContent.trim(), ink: Boolean(document.querySelector('.bk-ink path')), cine: document.querySelector('.cine-on') !== null, t: window.__afterlight.state.t }));
    // 오너 테스트 #13 "보스설명이 짜침" → 소개 글은 없다. 테스트 #16 "왜 내가 보스들과 싸우고있는지" → 싸우는 까닭 한 줄만 있다
    assert.deepEqual([card.name, card.all, card.ink, card.cine], ['왕밤송이', '왕밤송이쓰러뜨려 등대 불을 되찾으세요', true, true], '이름과 싸우는 까닭 한 줄 말고는 아무 글도 없다');
    const box = (await rects(page, ['.bk-name']))[0];
    assert.ok(!box.missing && box.x >= 0 && box.right <= 411 && box.bottom <= 829, `이름이 화면 안 ${JSON.stringify(box)}`);
    // 이름 카드가 떠 있는 동안 판 시각은 멈춰 있다
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(() => window.__afterlight.state.t), card.t, '연출 동안 판은 멈춘다');
    await page.waitForFunction(() => !window.__afterlight.cine().holding && document.querySelector('#boss-card').hidden, null, { timeout: 15000 });
    await page.waitForFunction(() => !document.querySelector('#boss-row').hidden || !document.querySelector('#midboss-row').hidden, null, { timeout: 8000 });
    assert.equal(await page.evaluate(() => document.querySelector('.cine-on')), null, '검은 띠가 물러난다');
    assert.deepEqual(errors, []);
  } finally {
    await env.close();
  }
});


// v0.27 고르는 창 둘(불씨 능력 셋 가운데 하나 · 진화 갈래 둘 가운데 하나): 접은 폰 · 펼친 폰 · 작은 폰에서 잘리지 않고, 그림이 실제로 그려지고, 누르면 그 카드가 간다
const canvasInk = (page, selector = '#cards canvas.em-art') => page.$$eval(selector, list => list.map(c => {
  const d = c.width ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : [];
  const colors = new Set();
  for (let i = 0; i < d.length; i += 44) if (d[i + 3] > 200) colors.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4));
  return colors.size;
}));
const pickCards = (page, selector) => page.$$eval(selector, list => list.map(b => {
  const r = b.getBoundingClientRect();
  return {
    id: b.dataset.card, tag: b.querySelector('.kc-tag')?.textContent.trim() || '', name: b.querySelector('.kc-name')?.textContent.trim() || '', label: b.getAttribute('aria-label'), text: b.innerText.replace(/\s+/g, ' ').trim(), box: { x: r.left, y: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height },
    spill: [...b.querySelectorAll('*')].some(el => { const e = el.getBoundingClientRect(); return e.width > 0 && (e.right > r.right + 1 || e.bottom > r.bottom + 1); }),
  };
}));
for (const [width, height] of [[320, 568], [360, 640], [411, 829], [749, 702]]) {
  test(`${width}×${height} 보스 능력 창(v0.28: 막 보스를 잡은 뒤에만): 세 장이 뜬다. 그림 · 이름 · 두 줄이 카드 안에 있고, 고르면 그 능력이 켜져 HUD에 남는다`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    try {
      // 첫 판(튜토리얼)에는 능력이 없다: 튜토리얼을 마친 프로필로. 판 시작에는 첫 무기 창만 뜬다
      await page.evaluate(() => { const a = window.__afterlight; a.profile.tutorialDone = true; a.setMeet(false); a.start({ seed: 21, firstNight: false, event: null, slot80: 'dodam', night: 'orchard' }); });
      await page.waitForSelector('#cards.kit-start .kc-card', { timeout: 8000 });
      assert.equal(await page.locator('#cards .ember-card').count(), 0, '판 시작에는 보스 능력이 없다');
      await page.evaluate(() => window.__afterlight.card(0));
      await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
      await page.evaluate(() => { const a = window.__afterlight; a.setCine(false); a.debug.winAct(); });
      await page.waitForSelector('#cards .ember-card', { timeout: 12000 });
      await page.waitForTimeout(700);
      assert.equal((await page.textContent('#cards .em-title')).trim(), '왕밤송이 처치!');
      assert.equal((await page.textContent('#cards .cards-sub')).trim(), '능력을 하나 고르세요');
      const cards = await pickCards(page, '#cards .ember-card');
      assert.equal(cards.length, 3);
      for (const [k, c] of cards.entries()) {
        assert.match(c.id, /^ember:/);
        assert.ok(c.box.y >= 0 && c.box.bottom <= height + 0.5 && c.box.x >= -0.5 && c.box.right <= width + 0.5, `${c.id} 화면 안 ${JSON.stringify(c.box)}`);
        assert.ok(c.box.h >= 56 && c.box.w >= 140, `${c.id} 터치 크기`);
        assert.ok(!c.spill, `${c.id} 글과 그림이 카드 안에`);
        assert.ok(c.label.length > 12, c.label);
        assert.doesNotMatch(c.text, /[→✓★●○♥✕]|[!…]|요[.\s]/, c.text);
        for (const other of cards.slice(k + 1)) assert.ok(!overlap(c.box, other.box), '겹치지 않는다');
      }
      for (const n of await canvasInk(page)) assert.ok(n >= 6, `그림이 그려졌다(색 ${n}가지)`);
      assert.deepEqual(await overflowX(page), [], '가로 넘침');
      await page.click(`[data-card="${cards[1].id}"]`);
      await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
      const got = await page.evaluate(() => window.__afterlight.state.embers.powers);
      assert.deepEqual(got, [cards[1].id.replace('ember:', '')]);
      // v0.39 보스를 잡으면 무기 칸이 하나 열린다: 그 칸이 반짝이고, 처음 한 번만 글로 알린다
      await page.waitForSelector('#bag-strip .kb.empty.new', { state: 'attached', timeout: 2000 });
      assert.equal(await page.locator('#bag-strip .kb.empty.new').count(), 1);
      assert.equal(await page.evaluate(() => window.__afterlight.state.tip.text), '보스를 잡아 무기 칸이 하나 열렸습니다');
      // 멈춤 창에도 무슨 능력인지 남는다
      await page.evaluate(() => window.__afterlight.pause(true));
      await page.waitForSelector(`#pane-bag [data-ember="${got[0]}"], #pane-bag [data-group="ember"]`, { timeout: 4000 });
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
  test(`${width}×${height} v0.27 진화 갈래 창: 같은 무기의 두 진화가 나란히 뜬다. 그림 · 이름 · 설명이 잘리지 않고 다시 뽑기는 없다`, async () => {
    const env = await openHarness({ width, height });
    const { page } = env;
    try {
      const { EVOLUTION_BY_WEAPON, EVOLUTION_B_BY_WEAPON, ITEM_BY_ID } = await import('../src/core/items.js');
      const offerOf = weapon => [['a', EVOLUTION_BY_WEAPON[weapon]], ['b', EVOLUTION_B_BY_WEAPON[weapon]]].map(([form, e]) => ({
        id: `form:${weapon}:${form}`, cat: 'evolution', kind: 'form', form, name: e.name, line: e.line, desc: e.desc, icon: e.icon, isNew: true, gold: true, evo: { weapon, gear: e.gear, item: weapon }, note: `${ITEM_BY_ID[weapon].name} 진화`,
      }));
      await page.evaluate(() => { window.ui.showHud(true); window.ui.updateHud(window.snap({ phase: 'cards', rerolls: 2 })); });
      for (const [weapon, char] of [['split', 'pio'], ['zapField', 'daol'], ['scarecrow', 'dodam']]) {
        const offer = offerOf(weapon);
        await page.evaluate(([o, c]) => window.ui.showCards(o, { char: c }), [offer, char]);
        await page.waitForTimeout(600);
        assert.match(await page.textContent('#cards .form-title'), new RegExp(`${ITEM_BY_ID[weapon].name} 진화`));
        const cards = await pickCards(page, '#cards .form-card');
        assert.deepEqual(cards.map(c => c.id), offer.map(c => c.id));
        for (const [k, c] of cards.entries()) {
          assert.ok(c.text.includes(offer[k].name) && c.text.includes(offer[k].line), c.text);
          assert.ok(c.box.y >= 0 && c.box.bottom <= height + 0.5 && c.box.x >= -0.5 && c.box.right <= width + 0.5, `${c.id} 화면 안 ${JSON.stringify(c.box)}`);
          assert.ok(!c.spill, `${c.id} 글과 그림이 카드 안에`);
        }
        assert.ok(!overlap(cards[0].box, cards[1].box));
        for (const n of await canvasInk(page)) assert.ok(n >= 6, `그림이 그려졌다(색 ${n}가지)`);
        assert.equal(await visible(page, '#reroll-btn'), false, '다시 뽑기 없음');
        assert.deepEqual(await overflowX(page), [], '가로 넘침');
      }
      await clearCalls(page);
      await page.click('[data-card="form:scarecrow:b"]');
      await page.waitForFunction(() => window.calls.length > 0, null, { timeout: 4000 }).catch(() => null);
      assert.deepEqual(await calls(page), [['card', 'form:scarecrow:b']]);
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

for (const [width, height] of [[320, 568], [360, 640], [411, 829], [749, 702]]) {
  test(`v0.27 경고 띠 ${width}×${height}: 어떤 사건 · 무기 · 캐릭터의 글도 띠 안에 다 들어가고 화면을 넘지 않는다`, async () => {
    const env = await openHarness({ width, height });
    const { page, errors } = env;
    try {
      const bad = await page.evaluate(async () => {
        const { ITEMS } = await import('/src/core/items.js');
        const { GROWTH_COPY } = await import('/src/core/growthCopy.js');
        const weapons = [...new Set([...ITEMS.filter(i => i.cat === 'weapon').map(i => i.id), ...Object.keys(GROWTH_COPY.legends || {})])];
        const events = [
          ...['surge', 'mixed', 'ring', 'rush'].map((kind, index) => ({ type: 'waveWarning', kind, index })),
          ...['moth', 'burr', 'spider', 'lump', 'boar'].map((kind, x) => ({ type: 'eliteSpawn', kind, x: x + 1 })),
          { type: 'eliteKilled', x: 1 }, { type: 'midbossWarning' }, { type: 'midbossWarning', kind: 'queenSpider' }, { type: 'midbossPhase2' }, { type: 'midbossPhase2', kind: 'queenSpider' },
          { type: 'midbossKilled' }, { type: 'midbossKilled', kind: 'queenSpider' }, { type: 'bossWarning' }, { type: 'lighthouseLow' }, { type: 'missionDone', goal: 105 }, { type: 'dawnBlocked', need: 12 },
          { type: 'nestDrop', seal: true, x: 1, y: 1 }, { type: 'nestDrop', x: 2, y: 2 }, { type: 'nestGone', x: 1 }, { type: 'revive', x: 1 },
          ...['kingBurr', 'queenSpider', 'beetle'].map((kind, id) => ({ type: 'bossEnrage', kind, id })),
          ...weapons.flatMap(weapon => [{ type: 'sealDrop', weapon, x: 1 }, { type: 'sealDrop', weapon, legend: true, x: 2 }, { type: 'sealBanked', weapon }, { type: 'sealBanked', weapon, legend: true }, { type: 'sealLost', weapon }, { type: 'sealTrial', weapon }]),
        ];
        const el = document.querySelector('#wave-banner');
        const out = [];
        let shown = 0;
        for (const experiment of [undefined, 'weaver', 'builder']) {
          window.ui.showHud(true);
          window.ui.updateHud(window.snap(experiment ? { experiment } : {}));
          for (const event of events) {
            window.ui.alert('-', 'plain');
            window.ui.handleEvent(event);
            if (el.hidden || el.textContent.trim() === '-') continue;
            shown++;
            const r = el.getBoundingClientRect();
            if (el.scrollWidth > el.clientWidth + 1 || r.left < 0 || r.right > innerWidth || r.height > 84) out.push([el.innerText.replace(/\s+/g, ' '), el.scrollWidth - el.clientWidth, Math.round(r.height)]);
          }
        }
        return { out, shown };
      });
      assert.ok(bad.shown > 100, `띄운 띠 ${bad.shown}`);
      assert.deepEqual(bad.out, []);
      assert.deepEqual(errors, []);
    } finally {
      await env.close();
    }
  });
}

// ───────────────────────── v0.28 「줍는 무기」(오너 테스트 #8) ─────────────────────────
// 고르기 창 넷(첫 무기 · 레벨 업 · 황금 카드 · 진화): 가로로 넓은 카드를 위아래로 쌓는다(v0.30, 테스트 #9). 카드마다 종류와 이름이 있고 글은 한두 줄뿐이다.
const KIT_TAG = /^((전설 |전용 )?무기|속성|장비|등대|주민|소모품|선물|진화)$/;
// 접은 폰 · 펼친 폰 · 작은 폰에서 화면을 넘지 않고, 그림이 실제로 그려지고, 설명하는 말투(…요 · 느낌표)가 없다.
async function kitWindow(page, width, height, label) {
  await page.waitForTimeout(600);
  const cards = await pickCards(page, '#cards .kc-card');
  for (const [k, c] of cards.entries()) {
    assert.ok(c.box.y >= height * 0.3 && c.box.bottom <= height + 0.5 && c.box.x >= -0.5 && c.box.right <= width + 0.5, `${label}: ${c.id} 화면 안(위쪽은 판이 보인다) ${JSON.stringify(c.box)}`);
    assert.ok(c.box.h >= 84, `${label}: ${c.id} 크기 ${JSON.stringify(c.box)}`);
    assert.ok(!c.spill, `${label}: ${c.id} 글과 그림이 카드 안에`);
    assert.doesNotMatch(c.text, /[→✓★●○♥✕]|[!…]|요(\s|$)/, `${label}: ${c.id} "${c.text}"`);
    assert.match(c.label, /^\d번, .+/, `${label}: 읽기 도우미`);
    assert.match(c.tag, KIT_TAG, `${label}: ${c.id} 종류 "${c.tag}"`);
    assert.ok(c.name, `${label}: ${c.id} 이름`);
    assert.ok(c.box.w >= Math.min(width - 32, 500) && c.box.h <= 150, `${label}: ${c.id} 가로로 넓다 ${JSON.stringify(c.box)}`);
    if (k) assert.ok(c.box.y >= cards[k - 1].box.bottom + 6 && Math.abs(c.box.x - cards[0].box.x) <= 1, `${label}: 위아래로 쌓인다`);
  }
  for (const n of await canvasInk(page, '#cards canvas.kc-art')) assert.ok(n >= 5, `${label}: 그림이 그려졌다(색 ${n}가지)`);
  assert.deepEqual(await overflowX(page), [], `${label}: 가로 넘침`);
  return cards;
}
// 판을 새로 열어 무기 · 속성을 쥐여 준다(창을 보는 시험이라 상태를 바로 놓는다)
const kitScene = (page, seed, code) => page.evaluate(([s0, body]) => {
  const a = window.__afterlight;
  a.start({ seed: s0, firstNight: false, event: null, step: 1 });
  a.autoplay(null);
  const s = a.state;
  s.draft.start = false;
  a.debug.jump(0.2);
  // eslint-disable-next-line no-new-func
  new Function('a', 's', body)(a, s);
}, [seed, code]);
for (const [width, height] of [[320, 568], [360, 640], [411, 829], [749, 702]]) {
  test(`${width}×${height} v0.28 고르기 창 넷: 첫 무기 셋 → 레벨 업(무기 · 속성이 섞인다) → 황금 카드 → 진화("나중에" · 고르면 속성 칸이 빈다), 카드가 잘리지 않고 그림이 그려진다`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    const title = () => page.textContent('#cards .kc-title').then(v => v.trim());
    const playing = () => page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
    try {
      // 1) 첫 무기: 판이 시작되면 저절로. 내 새 무기 하나 · 속성 하나 · 장비 하나 가운데 하나(v0.39 세 장은 늘 서로 다른 종류)
      await page.evaluate(() => { const a = window.__afterlight; a.profile.tutorialDone = true; a.start({ seed: 7, firstNight: false, event: null, step: 1 }); });
      await page.waitForSelector('#cards.kit-start .kc-card', { timeout: 8000 });
      assert.equal(await title(), '하나를 고르세요');
      const start = await kitWindow(page, width, height, '첫 무기');
      assert.equal(start.length, 3);
      assert.equal(new Set(start.map(c => c.id)).size, 3);
      await page.click(`#cards [data-card="${start[1].id}"]`);
      await playing();
      assert.equal(await page.evaluate(id => window.__afterlight.state.cards.owned[id], start[1].id), 1);
      await page.waitForSelector(`#bag-strip .bs-slot[data-item="${start[1].id}"]`, { state: 'attached', timeout: 2000 });
      // 2) 레벨 업: 가진 무기와 새것이 섞여 셋
      await kitScene(page, 8, 'Object.assign(s.cards.owned, { scatter: 2, thunder: 1 }); s.draft.windows = 4; s.level = 6; s.cards.pendingLevels = 1;');
      await page.waitForSelector('#cards.kit-level .kc-card', { timeout: 6000 });
      assert.match(await title(), /^레벨 (업|\d+)$/);
      const level = await kitWindow(page, width, height, '레벨 업');
      assert.equal(level.length, 3);
      await page.click(`#cards [data-card="${level[0].id}"]`);
      await playing();
      // 3) 황금 카드: 두 단계씩, 다시 뽑기 없음, 주민의 선물 하나
      await kitScene(page, 10, "Object.assign(s.cards.owned, { grenade: 2, thunder: 1, gatling: 3, frost: 1, flint: 1 }); a.debug.offerGold(['dodam']);");
      await page.waitForSelector('#cards.kit-gold .kc-card', { timeout: 6000 });
      assert.equal(await title(), '황금 카드');
      const gold = await kitWindow(page, width, height, '황금 카드');
      assert.ok(gold.length >= 2, `황금 카드 ${gold.length}장`);
      assert.equal(await page.locator('#cards #reroll-btn').count(), 0);
      await page.click(`#cards [data-card="${gold[0].id}"]`);
      await playing();
      // 4) 진화: 5단계 무기 둘 + 3단계 속성 둘. "나중에"를 누르면 닫히고 그대로 남는다
      const ready = "Object.assign(s.cards.owned, { grenade: 5, thunder: 3, gatling: 5, frost: 3 }); s.draft.readyAt = 0; s.draft.want = true;";
      await kitScene(page, 11, ready);
      await page.waitForSelector('#cards.kit-fuse .kc-card.fuse', { timeout: 6000 });
      assert.match(await title(), /^무기 진화 ?1\/2$/, '이번 진화가 몇 번째인지(두 번까지)');
      const fuse = await kitWindow(page, width, height, '진화');
      assert.ok(fuse.length >= 2 && fuse.every(c => /^fuse:/.test(c.id)), JSON.stringify(fuse.map(c => c.id)));
      const [later] = await rects(page, ['#kc-later']);
      assert.ok(!later.missing && later.h >= 32 && later.right <= width + 0.5 && fuse.every(c => !overlap(later, c.box)), `나중에 ${JSON.stringify(later)}`);
      await page.click('#kc-later');
      await playing();
      assert.deepEqual(await page.evaluate(() => { const s = window.__afterlight.state; return [s.cards.owned.grenade, s.cards.owned.thunder, Object.keys(s.draft.fused).length]; }), [5, 3, 0], '나중에: 아무것도 쓰지 않았다');
      await kitScene(page, 11, ready);
      await page.waitForSelector('#cards.kit-fuse .kc-card.fuse', { timeout: 6000 });
      await page.waitForTimeout(400);
      const pick = await page.getAttribute('#cards .kc-card.fuse', 'data-card');
      const [, weapon, el] = pick.split(':');
      await page.click(`#cards [data-card="${pick}"]`);
      await page.waitForFunction(w => Boolean(window.__afterlight.state.draft.fused[w]), weapon, { timeout: 5000 });
      assert.deepEqual(await page.evaluate(([w, e]) => { const s = window.__afterlight.state; return [s.draft.fused[w].el, s.cards.owned[e]]; }, [weapon, el]), [el, 0], '속성은 무기 안으로 들어가고 칸이 빈다');
      await page.waitForSelector(`#bag-strip .bs-slot.fused[data-item="${weapon}"]`, { state: 'attached', timeout: 4000 });
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('v0.28 상자: 보통 상자는 판을 멈추지 않고 얻은 것을 띠로만 알리고, 황금 상자는 창이 열려 셋을 한꺼번에 준다', async () => {
  const env = await open({ width: 411, height: 829 });
  const { page } = env;
  const chestAt = kind => `Object.assign(s.cards.owned, { grenade: 2, thunder: 1, gatling: 3, frost: 1, flint: 1 }); s.pickups.push({ id: 90001, kind: '${kind}', x: s.player.x, y: s.player.y, vx: 0, vy: 0, born: s.t });`;
  try {
    await page.evaluate(() => { window.__afterlight.profile.tutorialDone = true; });
    // 띠는 1.8초 뒤 사라진다. 바쁜 기계에서 늦게 읽어도 되게, 뜨는 순간의 모습을 적어 둔다
    await page.evaluate(() => {
      const el = document.querySelector('#wave-banner');
      window.band = null;
      new MutationObserver(() => {
        if (window.watching && !window.band && !el.hidden) window.band = { text: el.innerText.replace(/\s+/g, ' ').trim(), icon: Boolean(el.querySelector('.wb-icon :is(svg, img)')), tone: el.className };
      }).observe(el, { attributes: true, childList: true, subtree: true });
    });
    await kitScene(page, 12, `${chestAt('chest')} window.before = JSON.stringify(s.cards.owned); window.watching = true;`);
    await page.waitForFunction(() => JSON.stringify(window.__afterlight.state.cards.owned) !== window.before, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__afterlight.state.phase), 'playing', '창이 없다');
    assert.ok(!(await visible(page, '#chest')));
    await page.waitForFunction(() => window.band, null, { timeout: 5000 });
    const band = await page.evaluate(() => window.band);
    assert.match(band.text, /^\S.*?( \d단계| \+\d)?$/);
    assert.doesNotMatch(band.text, /[!…]|요(\s|$)/);
    assert.ok(band.icon && /tone-gold/.test(band.tone), JSON.stringify(band));
    // 황금 상자
    await kitScene(page, 13, chestAt('goldChest'));
    await page.waitForFunction(() => window.__afterlight.state.phase === 'chest', null, { timeout: 15000 });
    assert.ok(await visible(page, '#chest.gold'));
    assert.equal((await page.textContent('#chest-title')).trim(), '황금 상자');
    assert.equal(await page.locator('#chest .chest-slot').count(), 3);
    await page.waitForFunction(() => !document.querySelector('#chest-claim').disabled, null, { timeout: 6000 });
    assert.doesNotMatch(await page.textContent('#chest'), /[→✓★●○♥✕]|!/);
    for (const r of await rects(page, ['.chest-panel', '#chest-claim'])) assert.ok(r.y >= 0 && r.bottom <= 829.5 && r.x >= 0 && r.right <= 411.5, `${r.sel} ${JSON.stringify(r)}`);
    await page.click('#chest-claim');
    await page.waitForFunction(() => window.__afterlight.state.phase === 'playing', null, { timeout: 5000 });
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

for (const [width, height] of [[320, 568], [411, 829], [749, 702]]) {
  test(`${width}×${height} v0.28 멈춤 가방: 무기 · 속성 · 장비 · 마을 칸(빈 칸 포함)이 한눈에, 칸을 누르면 움직이는 그림과 지금 · 다음 수치, 진화한 무기는 속성 색`, async () => {
    const env = await open({ width, height });
    const { page } = env;
    try {
      await page.evaluate(() => { window.__afterlight.profile.tutorialDone = true; });
      await kitScene(page, 14, "Object.assign(s.cards.owned, { grenade: 5, boomerang: 3, firefly: 1, gatling: 4, frost: 2, flint: 2, boots: 1, cannon: 1 }); s.draft.fused.grenade = { el: 'thunder', t: 10, plus: 2 };");
      await page.waitForTimeout(300);
      await page.evaluate(() => window.__afterlight.pause(true));
      await page.waitForSelector('#pane-bag .kb-group');
      const groups = await page.$$eval('#pane-bag .kb-group', l => l.map(g => [g.dataset.group, g.querySelectorAll('.kb-tile:not(.none)').length, g.querySelectorAll('.kb-tile.none').length]));
      assert.deepEqual(groups.slice(0, 4).map(g => g[0]), ['weapon', 'element', 'gear', 'village']);
      assert.deepEqual([groups[0][1], groups[0][2]], [5, 0], `탄환 + 네 칸 ${JSON.stringify(groups)}`);
      assert.deepEqual([groups[1][1], groups[1][2]], [1, 1], '속성은 두 칸');
      assert.ok(await page.evaluate(() => document.querySelector('#pane-bag .kb-tile[data-item="grenade"]').classList.contains('fused')));
      assert.deepEqual(await overflowX(page), [], '가방 가로 넘침');
      for (const id of ['grenade', 'frost', 'flint']) {
        await page.click(`#pane-bag .kb-tile[data-item="${id}"]`);
        assert.equal(await page.evaluate(() => window.__afterlight.state.phase !== undefined && document.querySelector('#codex') && !document.querySelector('#codex').hidden), true, `${id} 설명이 열린다`);
        const [card] = await rects(page, ['.codex-card']);
        assert.ok(card.y >= -0.5 && card.bottom <= height + 0.5 && card.right <= width + 0.5, `${id} 설명 화면 안 ${JSON.stringify(card)}`);
        assert.doesNotMatch(await page.evaluate(() => document.querySelector('#codex').innerText), /[→✓★●○♥✕]|[!…]|요(\s|$)/, id);
        assert.deepEqual(await overflowX(page), [], `${id} 설명 가로 넘침`);
        await page.keyboard.press('Escape');
      }
      assert.deepEqual(env.errors, []);
    } finally {
      await env.close();
    }
  });
}

test('411×829 v0.29 판이 끝나는 순간 HUD가 물러난다: 새벽은 바로, 졌을 때는 마지막 하트를 잠깐 본 뒤에. 다음 판에는 돌아온다', async () => {
  const env = await openHarness({ width: 411, height: 829 });
  const { page } = env;
  const update = extra => page.evaluate(e => window.ui.updateHud(window.snap(e)), extra);
  const shown = () => page.evaluate(() => Number(getComputedStyle(document.querySelector('#hud')).opacity));
  try {
    await page.evaluate(() => window.ui.showHud(true));
    await update({});
    await page.waitForTimeout(300);
    assert.equal(await shown(), 1);
    await update({ phase: 'dawn' });
    await page.waitForTimeout(400);
    assert.equal(await shown(), 0, '새벽: 해돋이가 보이게 물러난다');
    await page.evaluate(() => { window.ui.showHud(false); window.ui.showHud(true); });
    await update({});
    await page.waitForTimeout(400);
    assert.equal(await shown(), 1, '다음 판에는 돌아온다');
    await update({ phase: 'fallen', hearts: 0 });
    await page.waitForTimeout(250);
    assert.equal(await shown(), 1, '졌을 때: 빈 하트를 먼저 본다');
    await page.waitForTimeout(1100);
    assert.equal(await shown(), 0);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// v0.30 다올 판에서 드러남: 무기를 여섯 넘게 주우면 결과의 무기 칸이 한 줄에 서서 접은 폰(폭 411) 밖으로 나갔다
test('결과의 무기 칸(v0.30): 셋부터 여덟까지 좁은 폰 · 접은 폰 · 펼친 폰에서 화면 안에 들고, 많으면 두 줄로 고르게 나뉜다', async () => {
  const env = await openHarness({ width: 411, height: 829 });
  const { page } = env;
  const bag = ['split', 'bubble', 'gong', 'top', 'boomerang', 'meteor', 'swatter', 'landmine'];
  try {
    for (const [width, height, single] of [[320, 568, 4], [360, 640, 4], [411, 829, 5], [749, 702, 5]]) {
      await page.setViewportSize({ width, height });
      for (let n = 3; n <= bag.length; n++) {
        const own = bag.slice(0, n);
        await showResultCase(page, {
          summary: { ...RESULT_WIN.summary, items: { ...Object.fromEntries(own.map(id => [id, 5])), thunder: 3, frost: 2, venom: 3, boots: 2 }, fusions: [{ weapon: 'bubble', el: 'thunder', t: 200 }], evolutions: [{ id: 'bubble', el: 'thunder' }] },
          result: RESULT_WIN.result,
        });
        await page.waitForSelector('#result-bag .kb-tile');
        assert.deepEqual(await overflowX(page), [], `폭 ${width} · 무기 ${n}개 가로 넘침`);
        const rows = await page.$$eval('#result-bag .kb-grid .kb-tile', list => {
          const by = new Map();
          for (const el of list) { const r = el.getBoundingClientRect(); const y = Math.round(r.top); by.set(y, [...(by.get(y) || []), Math.round(r.width)]); }
          return [...by.values()];
        });
        assert.equal(rows.flat().length, n);
        assert.deepEqual(rows.map(row => row.length), n <= single ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)], `폭 ${width} · 무기 ${n}개 줄 나눔`);
        assert.ok(rows.flat().every(w => w >= 50), `폭 ${width} · 무기 ${n}개 칸 너비 ${JSON.stringify(rows)}`);
      }
    }
    assert.match(await page.getAttribute('#result-bag', 'aria-label'), /블랙홀 진화/);
    assert.deepEqual(env.errors, []);
  } finally {
    await env.close();
  }
});

// v0.36 시험장(오너 테스트 #13 "같은게임같은행위 반복하는거같아서"): 나와도 고르는 판이 마을 위에 남던 것을 여기서 잡는다
for (const [width, height] of [[320, 568], [411, 829]]) {
  test(`${width}×${height} 통합 시험장(v0.36): 첫 화면에서 들어가 무기 · 속성 · 모습을 누르면 바로 바뀌고, 안 산 무기는 구매를 누르면 대장간 창으로, 대장간에서 들어갔다 나오면 보던 창으로 돌아온다. 저장은 바뀌지 않는다`, async () => {
    const env = await open({ width, height });
    const { page, errors } = env;
    const arena = () => page.evaluate(() => { const { arena: a, char, experiment, player } = window.__afterlight.state; return { weapon: a.weapon, el: a.el, star: a.star, exp: experiment || null, x: Math.round(player.x), char }; });
    const name = () => page.textContent('#arena-name b');
    try {
      await page.evaluate(() => {
        const a = window.__afterlight; const p = a.profile;
        a.setStory(false); a.setMeet(false);
        p.tutorialDone = true; p.runs = 9;
        Object.assign(p.meta, { buildings: { training: true, forge: true, tower: true }, shards: 5200, arms: ['spray'], pool: ['top'], forge: { swatter: 3 }, seen: { village: true, forge: true, coachTrain: true, coachForge: true } });
        a.title();
      });
      const saved = await page.evaluate(() => JSON.stringify(window.__afterlight.profile));
      await page.click('#title-arena');
      await page.waitForSelector('#arena');
      assert.deepEqual([(await arena()).weapon, (await arena()).el, await name()], ['snipe', 'thunder', '벼락 빛의 창'], '고른 캐릭터(피오)의 진화한 무기부터 보인다');
      assert.deepEqual(await page.$$eval('#arena [id^="arena-tab-"]', l => l.map(b => b.id)), ['arena-tab-pio', 'arena-tab-daol', 'arena-tab-dodam'], 'v0.39 묶음은 캐릭터 셋');
      const parts = await rects(page, ['.arn-top', '#arena-back', '.arn-panel', '#arena-line', '#arena-list', '#arena-els', '#arena-stars', '#arena-el-blast', '#arena-star-5']);
      for (const r of parts) assert.ok(!r.missing && r.x >= -0.5 && r.right <= width + 0.5 && r.y >= -0.5 && r.bottom <= height + 0.5, `${r.sel} ${JSON.stringify(r)}`);
      for (const r of await rects(page, ['#arena-back', '#arena-w-snipe', '#arena-el-frost', '#arena-star-3', '#arena-tab-daol'])) assert.ok(r.w >= 34 && r.h >= 34, `누르는 칸 ${JSON.stringify(r)}`);
      assert.ok(parts[2].y > height * 0.45, `떼가 보일 자리 ${parts[2].y}`);
      // 무기 줄은 옆으로 밀어서 본다. 나머지는 모두 화면 안
      assert.deepEqual(await page.$$eval('#arena *', (all, w) => all.filter(el => !el.closest('#arena-list') && el.getBoundingClientRect().right > w + 0.5).map(el => el.className || el.tagName), width), [], '시험장 가로 넘침');
      // 누르면 그 자리에서 바뀐다
      await page.click('#arena-el-frost');
      assert.deepEqual([(await arena()).el, await name()], ['frost', '얼음 빛의 창']);
      assert.equal(await page.textContent('#arena-line'), '맞으면 통째로 얼고, 한 번 더 치면 깨집니다');
      await page.click('#arena-star-5');
      assert.deepEqual([(await arena()).star, await page.locator('#arena-name .st.on').count()], [5, 5]);
      await page.click('#arena-tab-dodam');
      assert.deepEqual([(await arena()).weapon, (await arena()).exp], ['turret', 'builder'], '도담 무기를 누르면 도담이 든다');
      await page.click('#arena-tab-daol');
      await page.click('#arena-w-swatter');
      assert.equal((await arena()).exp, 'weaver', '다올 무기는 다올이 든다');
      assert.equal(await page.isHidden('#arena-buy'), true, '처음부터 있는 무기는 값이 없다');
      // 안 산 무기도 들어 본다. 값을 누르면 대장간의 그 무기 창
      await page.click('#arena-tab-pio');
      await page.click('#arena-w-meteor');
      assert.equal((await arena()).weapon, 'meteor');
      assert.match(await page.textContent('#arena-buy'), /구매.*2,200/);
      await page.click('#arena-buy');
      await page.waitForSelector('#forge-sheet');
      assert.deepEqual([await page.locator('#arena').count(), await page.textContent('#fd-name'), await page.evaluate(() => window.__afterlight.state)], [0, '운석', null], '시험장은 남지 않는다');
      await page.click('#fd-close');
      await page.click('#village-leave');
      await page.waitForSelector('#start-btn');
      // 대장간에서 들어가면 보던 무기 창으로 돌아온다(진화 전, 내 별 그대로)
      await page.click('#title-village');
      await page.click('#vtab-forge');
      await page.click('#fchar-daol');
      await page.click('#fw-open-swatter');
      await page.click('#fd-try');
      await page.waitForSelector('#arena');
      assert.deepEqual([(await arena()).weapon, (await arena()).el, (await arena()).star], ['swatter', null, 3]);
      await page.click('#arena-back');
      await page.waitForSelector('#forge-sheet');
      assert.deepEqual([await page.locator('#arena').count(), await page.textContent('#fd-name')], [0, '대검']);
      await page.click('#fd-close');
      await page.click('#village-leave');
      // 첫 화면에서 들어가면 첫 화면으로. Esc도 나가기다
      await page.click('#title-arena');
      await page.waitForSelector('#arena');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#start-btn');
      assert.equal(await page.locator('#arena').count(), 0);
      assert.equal(await page.evaluate(() => JSON.stringify(window.__afterlight.profile)), saved, '시험장은 저장을 바꾸지 않는다');
      assert.deepEqual(errors, []);
    } finally {
      await env.close();
    }
  });
}
