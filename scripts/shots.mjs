// 화면 검토용 캡처: 실제 입력 경로(봇·입력 덮어쓰기)로 진행하며 주요 장면을 저장한다.
// --set v013(기본, artifacts/v013/): 나루 지도 · 배다리 앞 서성임 · 돌다리 싸움 · 해오라기 예고(물/땅) · 젖은 해오라기 · 풀린 배다리 ·
//   너울 · 나루 새벽 · 결과 화면(얼굴 카드) + 판 사이 기록 점검(startPath·nextStartDelay·pickedNight, 타이틀 출동 버튼이 고르는 밤).
// --set v012(artifacts/v012/): 금빛 예고 원 · 금빛 귀환 · 금빛 창 · 장날 · 손주들 · 새벽 예고 · 결과 화면(+ 타이틀)
// 시뮬레이션 시간을 빠르게 넘기므로 사람 플레이 시간이나 재미의 증거가 아니다. 그림·UI는 다시 그리는 중이라 스크립트(장면 조건)가 기준이다.
// 사용법: npm run build && node scripts/node20.mjs scripts/shots.mjs [출력 폴더] [--set v013|v012] [--wrapped 조각.html] [--seed 2026] [--size 411x829]
// 쓰는 창구(window.__afterlight): start({night, event, firstNight, slot80, firstVisit, seed}) · autoplay(name, {cards}) · fastForward · debug.jump(t)
//   · debug.offerGold(named) · lockQuality(2) · setInput · hud · state(읽기) · profile · plan
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { launch, root } from './browser.mjs';

const positional = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] || '').startsWith('--'));
const flag = name => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : null);
const set = flag('set') || 'v013';
const out = resolve(root, positional[0] || `artifacts/${set}`);
const wrapped = flag('wrapped');
const seed = Number(flag('seed') || 2026);
await mkdir(out, { recursive: true });
// --size 411x829: 오너 기기(안드로이드 웹뷰) 크기로 찍는다(v0.13 설계 10절 자동 기준)
const [vw, vh] = (flag('size') || '390x844').split('x').map(Number);
const { page, errors, url, close } = await launch({ width: vw, height: vh, wrappedPage: wrapped });
const log = [];

const hudOf = () => page.evaluate(() => {
  const h = window.__afterlight.hud();
  if (!h) return null;
  return { t: Math.round(h.t * 10) / 10, phase: h.phase, hearts: h.hearts, line: h.line, lineN: h.lineN, level: h.level, golds: h.golds, preview: h.preview && { show: h.preview.show, n: h.preview.n, K: h.preview.K, gold: h.preview.gold }, event: h.event && { id: h.event.id, stage: h.event.stage, kidsFound: h.event.kidsFound }, offerGold: h.offerGold, offer: h.offer && h.offer.map(card => card.id), hint: h.hint };
});
// 장면 하나: 찍기 직전(조건을 만족한 순간)의 HUD와 찍은 뒤의 HUD를 함께 남긴다(실제 시간이 흐르는 사이 상태가 바뀔 수 있다).
const shot = async (name, note = '', wait = 260) => {
  const before = await hudOf();
  await page.waitForTimeout(wait);
  await page.screenshot({ path: resolve(out, `${name}.png`) });
  const hud = await hudOf();
  log.push({ name, note, scene: await page.evaluate(() => window.__afterlight.scene), before, hud });
  console.log(`  ${name}: ${note}${before ? ` (조건 시점 t=${before.t} ${before.phase}${before.preview?.show ? ` ×${before.preview.K}${before.preview.gold ? '·금' : ''}` : ''})` : ''}`);
};

// 페이지 안에서 조건이 맞을 때까지 빠르게 진행한다(렌더 없이). 조건은 (a, hud, s) => boolean 문자열.
// cards: 'auto'는 모든 카드 창을 첫 장으로 넘기고, 'gold-stop'은 레벨 창만 넘기고 금빛 창에서 멈춘다.
async function advance(until, { step = 0.05, max = 400, cards = 'auto' } = {}) {
  return page.evaluate(({ until, step, max, cards }) => {
    const a = window.__afterlight;
    const cond = new Function('a', 'hud', 's', `return (${until});`);
    const limit = Math.ceil(max / step);
    for (let i = 0; i < limit; i++) {
      if (!a.state || a.state.phase === 'ended') break;
      if (a.state.phase === 'cards') {
        if (cards === 'gold-stop' && a.state.cards.offerGold) return { ok: false, gold: true, t: a.state.t, phase: 'cards' };
        a.card(0);
      }
      const hud = a.fastForward(step);
      if (hud && cond(a, hud, a.state)) return { ok: true, t: hud.t, phase: hud.phase };
    }
    return { ok: false, t: a.state?.t ?? null, phase: a.state?.phase ?? null };
  }, { until, step, max, cards });
}

// 피오를 목표 지점으로 걸어가게 한다(입력 덮어쓰기 = 실제 이동 경로).
async function walkTo(target, { stopAt = 120, max = 40 } = {}) {
  await page.evaluate(() => window.__afterlight.autoplay(null));
  for (let i = 0; i < max * 4; i++) {
    const done = await page.evaluate(({ target, stopAt }) => {
      const a = window.__afterlight;
      const s = a.state;
      if (!s || s.phase === 'ended') return true;
      if (s.phase === 'cards') a.card(0);
      const t = typeof target === 'string' ? new Function('s', `return (${target});`)(s) : target;
      if (!t) return true;
      const dx = t.x - s.player.x;
      const dy = t.y - s.player.y;
      const d = Math.hypot(dx, dy);
      if (d <= stopAt) { a.setInput({ x: 0, y: 0 }); return true; }
      a.setInput({ x: dx / d, y: dy / d });
      a.fastForward(0.25);
      return false;
    }, { target, stopAt });
    if (done) break;
  }
  await page.evaluate(() => window.__afterlight.setInput({ x: 0, y: 0 }));
}

async function shotsV012() {
  // ── 1. 장날 판(v0.12 둘째 판): 예고 원 → 금빛 귀환 → 금빛 창 ──
  await page.evaluate(seed => window.__afterlight.start({ event: 'market', firstNight: false, slot80: 'dodam', seed }), seed);
  await page.waitForTimeout(400);
  await page.evaluate(() => window.__afterlight.autoplay('lure', { cards: false }));
  // 금빛 예고: 충전 등대 근처에서 사람·적 문턱을 모두 넘은 순간(아직 원 밖)
  const ring = await advance('hud.phase === "playing" && hud.preview && hud.preview.show && hud.preview.gold', { step: 0.05, max: 200 });
  await page.evaluate(() => { window.__afterlight.autoplay(null); window.__afterlight.setInput({ x: 0, y: 0 }); });
  await shot('01-preview-gold', ring.ok ? '예고 원이 금빛(사람·적 문턱 충족), 아직 등대 원 밖' : '예고 원 금빛을 못 찾음(봇 경로) — 마지막 상태', 120);
  // 금빛 귀환 순간: 유인 봇으로 들어가 금빛이 터진 직후(슬로·섬광 중)
  await page.evaluate(() => window.__afterlight.autoplay('lure', { cards: false }));
  const goldsBefore = (await hudOf()).golds;
  const ret = await advance(`hud.golds > ${goldsBefore}`, { step: 1 / 60, max: 120, cards: 'gold-stop' });
  await page.evaluate(() => { window.__afterlight.autoplay(null); window.__afterlight.setInput({ x: 0, y: 0 }); });
  await shot('02-golden-return', ret.ok ? '금빛 귀환 직후(0.35초 슬로·섬광·빛기둥)' : '자연 금빛 귀환 없음 — 마지막 상태', 0);
  // 금빛 등불 창: 자연 경로로 열리기를 기다리고, 안 열리면 debug.offerGold로 연다
  await page.evaluate(() => window.__afterlight.autoplay('lure', { cards: false }));
  let windowOpen = await advance('hud.phase === "cards" && hud.offerGold', { step: 0.05, max: 30, cards: 'gold-stop' });
  if (windowOpen.gold) windowOpen = { ok: true };
  if (!windowOpen.ok) {
    await page.evaluate(() => { const a = window.__afterlight; if (a.state.phase === 'cards') a.card(0); });
    await page.evaluate(() => window.__afterlight.debug.offerGold(['dodam']));
    windowOpen = { ok: false, forced: true };
  }
  await page.evaluate(() => window.__afterlight.autoplay(null));
  await shot('03-gold-window', windowOpen.forced ? '금빛 등불 창(debug.offerGold, 도담과 함께)' : '금빛 등불 창(자연 경로)', 600);
  await page.evaluate(() => window.__afterlight.card(0));

  // ── 2. 장날 진행 중: 고리 근처까지 걸어간다 ──
  await page.evaluate(() => window.__afterlight.autoplay('lure'));
  await page.evaluate(() => window.__afterlight.debug.jump(141));
  await advance('s.t >= 141', { step: 0.25, max: 120 });
  await walkTo('s.event && s.event.r ? { x: s.event.x, y: s.event.y + 60 } : null', { stopAt: 130 });
  await shot('04-market-active', '장날 진행: 반딧불 고리·춤추는 주민·몰려오는 나방');
  // ── 3. 손주들 판 ──
  await page.evaluate(seed => window.__afterlight.start({ event: 'grandkids', firstNight: false, slot80: 'rang', seed: seed + 1 }), seed);
  await page.waitForTimeout(300);
  await page.evaluate(() => window.__afterlight.autoplay('lure'));
  await page.evaluate(() => window.__afterlight.debug.jump(141));
  await advance('s.t >= 141', { step: 0.25, max: 120 });
  // 가장 가까운 손주에게 걸어가 한 명을 데려온 뒤, 다음 손주 쪽에서 찍는다
  const nearestKid = 's.lost.filter(v => v.kid && v.status !== "homing").sort((a, b) => Math.hypot(a.x - s.player.x, a.y - s.player.y) - Math.hypot(b.x - s.player.x, b.y - s.player.y))[0] || null';
  await walkTo(nearestKid, { stopAt: 4 });
  await page.evaluate(() => window.__afterlight.fastForward(0.3));
  await walkTo(nearestKid, { stopAt: 140 });
  await shot('05-grandkids-active', '손주들 진행: 웅크린 손주(0.75배)·가장자리 마커·줄의 손주');

  // ── 4. 새벽까지 가는 판: 새벽 끝 예고 → 결과 화면 ──
  // 봇이 쓰러지면 시드를 바꿔 다시 한다(상태를 고치지 않는다). 새벽 연출은 화면 시계로 흐르므로 실제 시간으로 기다린다.
  let reached = null;
  for (let attempt = 0; attempt < 4 && !reached; attempt++) {
    const runSeed = seed + 10 + attempt;
    await page.evaluate(runSeed => window.__afterlight.start({ event: 'market', firstNight: false, slot80: 'dodam', seed: runSeed }), runSeed);
    await page.evaluate(() => window.__afterlight.autoplay('greedy'));
    const r = await advance('s.phase === "dawn" || s.phase === "fallen" || s.phase === "ended"', { step: 0.25, max: 700 });
    log.push({ name: `dawn-attempt-${attempt}`, seed: runSeed, phase: r.phase, t: r.t });
    if (r.phase === 'dawn') reached = runSeed;
  }
  await page.evaluate(() => { window.__afterlight.autoplay(null); window.__afterlight.setInput({ x: 0, y: 0 }); });
  if (reached) {
    // fastForward 한 번(0.25초) 안에서 새벽이 이미 조금 흘렀다: 2.6초 예고 + 여유
    await shot('06-dawn-teaser', `새벽 끝 예고(안개 나루 실루엣, 시드 ${reached})`, 2650);
    // 결과 화면: UI가 다시 그려지는 중이라 선택자 대신 장면 전환(scene === 'result') 뒤 표시 지연(새벽 2.4초)을 기다린다.
    await page.waitForFunction(() => window.__afterlight.scene === 'result', null, { timeout: 15000 });
    await page.waitForTimeout(3000);
    await shot('07-result', '결과 화면(오늘 밤의 장면·다음에 열 것·도감·목적지)');
    log.push({ name: 'profile-after-dawn', profile: await page.evaluate(() => { const p = window.__afterlight.profile; return { runs: p.runs, gold: p.gold, events: p.events, records: p.records, plan: window.__afterlight.plan() }; }) });
  } else {
    log.push({ name: '06-dawn-teaser', note: '4번 시도 모두 새벽 전에 쓰러짐(캡처 없음)' });
  }


}

// ── v0.13 안개 나루 ──
// 오너 v0.12 프로필(2판·금빛 도감 5칸·장날만 봄): v0.13을 켜면 나루가 열린 상태(설계 §1)
const OWNER_V012 = { version: 1, runs: 2, clears: 2, tutorialDone: true, totalRescued: 71, windows: 12, met: { bori: true, dodam: true, rang: true, nuri: true }, records: { fastestDawn: 301, maxLine: 12, maxBurstKills: 49, goldReturns: 3, maxK: 49 }, settings: { music: true, sfx: true, shake: true }, history: [{ at: 1, result: 'dawn', time: 301, banked: 38 }, { at: 2, result: 'dawn', time: 318, banked: 33, event: 'market' }], gold: { split: true, tailLantern: true, knot: true, echo: true, bread: true, cannon: false, lullaby: false }, events: { market: true, grandkids: false }, lastEvent: 'market', tips: {} };
const FERRY_FOG = { night: 'ferry', event: 'fogBridge', slot80: 'neoul', firstVisit: true, firstNight: false };
const stateOf = () => page.evaluate(() => { const s = window.__afterlight.state; if (!s) return null; return { t: Math.round(s.t * 10) / 10, phase: s.phase, night: s.night.id, player: [Math.round(s.player.x), Math.round(s.player.y)], line: s.line.length, boss: s.boss && { type: s.boss.type, state: s.boss.state, wet: s.boss.wet, soaked: s.boss.soaked, x: Math.round(s.boss.x), y: Math.round(s.boss.y), end: [Math.round(s.boss.x2), Math.round(s.boss.y2)] }, crossings: s.terrain && s.terrain.crossings.map(c => `${c.id}:${c.open ? 'open' : 'closed'}`).join(','), stalled: s.enemies.filter(e => e.stallT > 0).map(e => e.kind) }; });
const ferryShot = async (name, note, wait = 120) => { const st = await stateOf(); await shot(name, `${note} · ${JSON.stringify(st)}`, wait); };
async function startFerry(seedOffset, extra = {}) {
  await page.evaluate(opts => window.__afterlight.start(opts), { ...FERRY_FOG, seed: seed + seedOffset, ...extra });
  await page.waitForTimeout(300);
}
async function stopBot() { await page.evaluate(() => { window.__afterlight.autoplay(null); window.__afterlight.setInput({ x: 0, y: 0 }); }); }


// 나루 걷기: 목표가 강 건너면 돌다리(510) 입구 → 출구를 거친다(입력 경로 그대로).
async function walkVia(target) {
  const side = y => (y < 600 ? 'north' : y > 740 ? 'south' : 'river');
  const p = await page.evaluate(() => { const s = window.__afterlight.state; return s ? { x: s.player.x, y: s.player.y } : null; });
  if (!p) return;
  const from = side(p.y);
  const to = side(target.y);
  if (from !== to) {
    if (from !== 'river') await walkTo({ x: 510, y: from === 'north' ? 575 : 765 }, { stopAt: 10 });
    await walkTo({ x: 510, y: to === 'north' ? 575 : 765 }, { stopAt: 10 });
  }
  await walkTo(target, { stopAt: 14, max: 10 });
}
// 내리꽂기 띠에서 옆으로 0.5초 비켜선다(끝점은 예고 시작 때 정해졌으므로 물이면 그대로 젖는다).
async function dodgePlunge() {
  await page.evaluate(() => {
    const a = window.__afterlight;
    const s = a.state;
    if (!s || !s.boss) return;
    const b = s.boss;
    const side = (s.player.x - b.x1) * b.dirY - (s.player.y - b.y1) * b.dirX > 0 ? 1 : -1;
    a.setInput({ x: b.dirY * side, y: -b.dirX * side });
    a.fastForward(0.5);
    a.setInput({ x: 0, y: 0 });
  });
}

async function shotsV013() {
  const checks = {};
  // 오너 프로필로 다시 연다(타이틀 = 나루 열림)
  await page.evaluate(o => localStorage.setItem('afterlight-lantern-v1', JSON.stringify(o)), OWNER_V012);
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__afterlight);
  await page.evaluate(() => window.__afterlight.lockQuality(2));
  checks.planAtTitle = await page.evaluate(() => window.__afterlight.plan());
  await shot('00-title-owner', `오너 프로필 타이틀(추천 밤 ${checks.planAtTitle.night})`);
  // 타이틀 출동 버튼이 실제로 고르는 밤(F16: onStart() → night undefined가 계획을 덮어 과수원으로 간다)
  if (await page.$('#start-btn')) {
    await page.click('#start-btn');
    await page.waitForTimeout(300);
    checks.titleButton = await page.evaluate(() => { const s = window.__afterlight.state; return { night: s.night.id, event: s.options.event, slot80: s.options.slot80, firstVisit: s.options.firstVisit }; });
    checks.titleButton.matchesPlan = checks.titleButton.night === checks.planAtTitle.night && checks.titleButton.event === checks.planAtTitle.event;
    console.log(`  타이틀 출동 → ${JSON.stringify(checks.titleButton)} (계획 ${checks.planAtTitle.night}/${checks.planAtTitle.event})`);
  }

  // 1. 나루 지도: 두 다리가 함께 보이는 남쪽 물가
  await startFerry(0);
  await walkVia({ x: 690, y: 790 });
  await ferryShot('01-ferry-map', '나루 지도: 강(y600~740)·돌다리(x470~550)·배다리(x810~890)·부두 등대(560,880)', 150);

  // 2. 배다리 앞 서성임: 피오가 배다리 북쪽 입구에서 적을 모은 뒤 배다리로 남쪽에 건너면, 입구 근처 적이 0.8초 서성인다
  //    (땅 적은 enemyStalled, 나방은 조용히). 땅 적 서성임을 먼저 찾고, 없으면 나방 서성임으로 찍는다.
  let r = { ok: false };
  const crossFind = cond => page.evaluate(({ cond }) => {
    const a = window.__afterlight;
    const test = new Function('s', `return (${cond});`);
    const go = (tx, ty, seconds, check) => {
      for (let i = 0; i < seconds * 60; i++) {
        const s = a.state;
        if (!s || s.phase === 'ended') return null;
        if (s.phase === 'cards') a.card(0);
        const dx = tx - s.player.x;
        const dy = ty - s.player.y;
        const d = Math.hypot(dx, dy);
        a.setInput(d < 8 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d });
        a.fastForward(1 / 60);
        if (check && test(a.state)) return true;
      }
      return false;
    };
    for (let attempt = 0; attempt < 8 && a.state && a.state.t < 128; attempt++) {
      go(850, 575, 6, false); // 북쪽 입구에서 적을 모은다
      const hit = go(850, 790, 4, true); // 배다리로 남쪽에 건넌다
      if (hit) { a.setInput({ x: 0, y: 0 }); return { ok: true, t: a.state.t }; }
      if (hit === null) break;
    }
    a.setInput({ x: 0, y: 0 });
    return { ok: false, t: a.state?.t ?? null };
  }, { cond });
  await stopBot();
  await page.evaluate(() => window.__afterlight.debug.jump(36)); // 첫 꼬리물이(34초) 뒤
  r = await crossFind('s.enemies.some(e => e.kind !== "moth" && e.stallT > 0.5)');
  if (!r.ok) r = await crossFind('s.enemies.some(e => e.stallT > 0.5)');
  await ferryShot('02-pontoon-stall', r.ok ? '배다리 앞에서 서성이는 적(0.8초)' : '서성임을 못 찾음 — 마지막 상태', 0);

  // 3. 돌다리 싸움: 돌다리만 봇이 다리 위에서 적 여럿과 맞붙은 순간
  await startFerry(1);
  await page.evaluate(() => window.__afterlight.autoplay('stoneOnly'));
  r = await advance('s.player.y > 605 && s.player.y < 735 && s.player.x > 470 && s.player.x < 550 && s.enemies.filter(e => Math.hypot(e.x - s.player.x, e.y - s.player.y) < 200).length >= 6', { step: 1 / 30, max: 200 });
  await stopBot();
  await ferryShot('03-stone-bridge-fight', r.ok ? '돌다리 위 싸움(적이 좁은 다리로 몰림)' : '돌다리 싸움을 못 찾음 — 마지막 상태', 0);

  // 4. 너울(80초, 동쪽 갈대밭) — 배다리로 건너가 만난다
  await startFerry(2);
  await page.evaluate(() => window.__afterlight.autoplay('balanced'));
  await advance('s.lost.some(v => v.named === "neoul") || s.line.some(v => v.named === "neoul")', { step: 0.25, max: 120 });
  await stopBot();
  await walkVia({ x: 850, y: 790 });
  await walkTo('s.lost.find(v => v.named === "neoul") ? { x: 850, y: 560 } : null', { stopAt: 10 });
  await walkTo('(() => { const n = s.lost.find(v => v.named === "neoul"); return n ? { x: n.x, y: n.y + 50 } : null; })()', { stopAt: 30 });
  await ferryShot('04-neoul', '뱃사공 너울(80초 고정, 배다리 북쪽 동쪽 갈대밭)', 200);

  // 5. 풀린 배다리(140~172초): 닫힌 배다리 앞
  await page.evaluate(() => window.__afterlight.autoplay('balanced'));
  await advance('s.t >= 141', { step: 0.25, max: 120 });
  await stopBot();
  await walkVia({ x: 850, y: 790 });
  await ferryShot('05-pontoon-closed', '풀린 배다리: 140~172초 배다리 닫힘(사람도 돌다리로만)', 150);

  // 6~8. 해오라기: 남쪽 물가(강을 등짐)에 서서 예고(물/땅)를 찾고, 찍은 뒤 옆으로 비켜선다(끝점은 그대로라 물이면 젖는다).
  //      쓰러지거나 판이 끝나면 새 판으로 해오라기전까지 다시 간다.
  const need = { wet: false, soaked: false, dry: false };
  for (let attempt = 0; attempt < 4 && !(need.wet && need.soaked && need.dry); attempt++) {
    const alive = await page.evaluate(() => { const s = window.__afterlight.state; return Boolean(s && s.phase !== 'ended' && s.phase !== 'fallen' && s.boss && s.boss.type === 'heron' && s.boss.state !== 'dead'); });
    if (!alive) {
      if (attempt > 0 || !(await page.evaluate(() => Boolean(window.__afterlight.state?.boss)))) {
        await startFerry(20 + attempt);
        await page.evaluate(() => window.__afterlight.autoplay('balanced'));
      }
      r = await advance('s.boss && s.boss.type === "heron" && s.boss.state === "hover"', { step: 0.25, max: 260 });
      await stopBot();
      if (!r.ok) continue;
    }
    for (let plunge = 0; plunge < 18 && !(need.wet && need.soaked && need.dry); plunge++) {
      await walkVia({ x: 300, y: 768 });
      const found = await advance('s.boss && (s.boss.state === "dead" || (s.boss.state === "telegraph" && s.boss.timer > 0.6))', { step: 1 / 60, max: 16 });
      const info = await page.evaluate(() => { const s = window.__afterlight.state; const b = s?.boss; return b && s.phase !== 'ended' && s.phase !== 'fallen' ? { state: b.state, wet: b.wet } : null; });
      if (!info || info.state === 'dead') break; // 판이 끝났거나 해오라기를 쓰러뜨림 → 다음 판
      if (!found.ok || info.state !== 'telegraph') continue;
      if (info.wet && !need.wet) { await ferryShot('06-heron-telegraph-wet', '해오라기 예고: 끝점이 물(파란 원·물결)', 0); need.wet = true; }
      if (!info.wet && !need.dry) { await ferryShot('08-heron-telegraph-dry', '해오라기 예고: 끝점이 땅(회색 원)', 0); need.dry = true; }
      await dodgePlunge();
      if (info.wet && !need.soaked) {
        const soak = await advance('s.boss && (s.boss.state === "dead" || (s.boss.state === "stun" && s.boss.soaked))', { step: 1 / 60, max: 4 });
        if (soak.ok && (await page.evaluate(() => window.__afterlight.state.boss.state === 'stun'))) { await ferryShot('07-heron-soaked', '물에 빠진 해오라기(3초 기절, ×3)', 0); need.soaked = true; }
      }
    }
  }
  for (const [key, name] of [['wet', '06-heron-telegraph-wet'], ['soaked', '07-heron-soaked'], ['dry', '08-heron-telegraph-dry']]) if (!need[key]) log.push({ name, note: '장면을 못 찾음(4판)' });

  // 9~10. 나루 새벽 → 결과 화면(얼굴 카드). 쓰러지면 시드를 바꿔 다시(상태를 고치지 않는다).
  let reached = null;
  for (let attempt = 0; attempt < 4 && !reached; attempt++) {
    await startFerry(10 + attempt);
    await page.evaluate(() => window.__afterlight.autoplay('greedy'));
    const run = await advance('s.phase === "dawn" || s.phase === "fallen" || s.phase === "ended"', { step: 0.25, max: 700 });
    log.push({ name: `ferry-dawn-attempt-${attempt}`, seed: seed + 10 + attempt, phase: run.phase, t: run.t });
    if (run.phase === 'dawn') reached = seed + 10 + attempt;
  }
  await stopBot();
  if (reached) {
    await shot('09-ferry-dawn', `나루 새벽(시드 ${reached}) — 2.6초 새벽 예고까지`, 2650);
    await page.waitForFunction(() => window.__afterlight.scene === 'result', null, { timeout: 15000 });
    await page.waitForTimeout(3000);
    await shot('10-result-face-card', '결과 화면(얼굴 카드·다른 밤 타일·아깝다 1줄)');
    checks.afterDawn = await page.evaluate(() => { const p = window.__afterlight.profile; return { plan: window.__afterlight.plan(), unlocked: p.unlocked, nights: p.nights, last: p.history.at(-1) }; });
    // 얼굴 카드(있으면) 또는 다시 출동으로 다음 판을 시작해 기록 필드를 본다
    const card = await page.$('[data-face-card], .face-card, #face-card');
    const again = card || (await page.$('#again-btn'));
    if (again) {
      await page.waitForTimeout(1200);
      await again.click();
      await page.waitForTimeout(300);
      checks.nextStart = await page.evaluate(() => { const s = window.__afterlight.state; const p = window.__afterlight.profile; return { via: null, night: s.night.id, event: s.options.event, prev: p.history.at(-1) }; });
      checks.nextStart.via = card ? 'face-card' : 'again-btn';
      const prev = checks.nextStart.prev || {};
      checks.historyFields = { startPath: prev.startPath ?? null, nextStartDelay: prev.nextStartDelay ?? null, pickedNight: prev.pickedNight ?? null, night: prev.night ?? null, hookNight: prev.hookNight ?? null, pickedHook: prev.pickedHook ?? null };
      console.log(`  다음 출발(${checks.nextStart.via}) → ${checks.nextStart.night}/${checks.nextStart.event} · 직전 기록 ${JSON.stringify(checks.historyFields)}`);
    }
  } else {
    log.push({ name: '09-ferry-dawn', note: '4번 시도 모두 새벽 전에 쓰러짐(캡처 없음)' });
  }
  log.push({ name: 'checks-v013', checks });
}

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => window.__afterlight.resetProfile());
  await page.evaluate(() => window.__afterlight.lockQuality(2));
  if (set === 'v012') {
    await shot('00-title', '첫 실행 마을');
    await shotsV012();
  } else {
    await shotsV013();
  }
  log.push({ errors, audio: await page.evaluate(() => window.__afterlight.audio()), fps: await page.evaluate(() => window.__afterlight.fps()) });
  await writeFile(resolve(out, 'shots.json'), JSON.stringify(log, null, 1));
  console.log(JSON.stringify({ out, shots: log.filter(item => item.hud !== undefined).length, errors }, null, 1));
} finally {
  await close();
}
