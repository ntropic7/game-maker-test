// v0.22 「빛을 잇는 밤」 시그니처 지표(QA 도구 공용, 설계 docs/design/afterlight-v022-signature.md §2·§3·§12·§13).
// scripts/meta-sim.mjs와 scripts/balance.mjs가 함께 쓴다. 게임 코드(src)는 읽기만 한다.
// 병합 전(v0.21 판)에는 새 상태·사건·요약 필드가 없다 → 값은 null로 두고 표에는 "-"로 찍는다.
// 다만 막 시작·보스 싸움은 v0.21에도 있는 사건(actChange·midbossSpawn·midbossKilled·bossArrive·bossDefeated)으로 채워 비교용 기준선을 남긴다.

// §3.1 막 보스(막마다 하나). 이 밖의 종류가 껍데기를 닫으면 작은 포획자(§3.4)로 본다.
export const ACT_BOSS_KINDS = Object.freeze(['kingBurr', 'queenSpider', 'beetle']);
const ACT_BOSS_SET = new Set(ACT_BOSS_KINDS);
export const ACT_BOSS_NAME = Object.freeze({ kingBurr: '왕밤송이', queenSpider: '왕거미', beetle: '장수풍뎅이' });

// §13 목표(좋은 봇). 비율은 0~1, 시각·길이는 초.
export const SIG_TARGETS = Object.freeze({
  firstInfuseBy: 45, // 첫 머금기 0:45 안
  firstInfuseShare: 0.9, // …인 판 90% 이상
  infusedTime: Object.freeze([0.3, 0.5]), // 머금은 시간 비율 30~50%
  infusedKills: 0.4, // 처치의 40% 이상이 머금은 동안
  captorBy: 130, // 작은 포획자 껍데기를 2:10 안에 깬다
  captorShare: 0.7, // …인 판 70% 이상
  actShells: 9, // 막 보스 껍데기 3개 × 보스 3
  actShellsBroken: 6, // 9개 중 6개 이상 맡기기로 깬다
  captivesBanked: 0.6, // 붙잡혔던 사람 60% 이상 맡긴다
  dawnLength: Object.freeze([570, 660]), // 새벽 판 9:30~11:00
  midbossFight: Object.freeze([40, 80]), // (v0.22) 중간 보스전 40~80초
  bossFight: Object.freeze([60, 110]), // (v0.22) 장수풍뎅이전 60~110초
  // v0.23 PM(껍데기를 뺀 뒤 "피로감": 짧은 쪽이 낫다, 성장 중반 좋은 봇): 왕밤송이 25~40초 · 왕거미 30~45초 · 장수풍뎅이 45~75초
  fights: Object.freeze({ kingBurr: Object.freeze([25, 40]), queenSpider: Object.freeze([30, 45]), beetle: Object.freeze([45, 75]) }),
});

// 계약 점검(§12): 판을 연 직후 상태 키, 1:00 HUD 키, 판 요약 키, 새 사건, 판 밖 API
export const SIG_STATE_KEYS = Object.freeze(['infusion', 'actBoss', 'trial']);
export const SIG_HUD_KEYS = Object.freeze(['infusion', 'actBoss', 'night']);
export const SIG_SUMMARY_KEYS = Object.freeze(['infusion', 'shells', 'captives', 'acts', 'trial', 'forgeStars', 'version']);
export const SIG_EVENTS = Object.freeze(['infuse', 'infuseEnd', 'shellClose', 'shellCrack', 'shellBreak', 'shellPing', 'cageOpen', 'captiveBanked', 'bossEnrage', 'sealTrial']);
export const SIG_API = Object.freeze(['forgeCost', 'canForge', 'forgeWeapon', 'runHistory']);
const SIG_EVENT_SET = new Set(SIG_EVENTS);

const r1 = value => Math.round(value * 10) / 10;
const num = value => (Number.isFinite(value) ? value : null);

// 한 판 추적기. 판을 연 직후 start(state), 틱마다 step(state, dt), 사건마다 event(e, state), 끝에 finish(state, summary).
export function createSignatureTracker() {
  const t = {
    keys: { state: {}, hud: null },
    infusion: { firstAt: null, time: 0, kills: 0, count: 0, gold: 0 },
    shells: [], // 막 보스 껍데기마다 { kind, id, index, closedAt, crackedAt, brokenAt, end }
    captor: null, // 작은 포획자 { kind, id, closedAt, crackedAt, brokenAt }
    cages: { opened: 0, freed: 0, named: [] },
    banked: { n: 0, named: [] },
    bosses: [], // 막 보스(상태 state.actBoss로 본 것) { act, kind, id, spawnAt, killedAt, enragedAt }
    enrage: [],
    trial: null,
    pings: 0,
    ev: {},
    // v0.21 사건으로 채우는 막·보스(병합 전 기준선, 병합 뒤 대조)
    legacy: { actAt: {}, mids: [], bossAt: null, bossKilledAt: null },
  };
  const openShell = new Map(); // 보스 id → 지금 닫힌 껍데기(막 보스·작은 포획자 모두)
  let lastKills = null;
  let lastBoss = null;
  const infusionOn = state => Boolean(state.infusion && Number.isFinite(state.infusion.until) && state.t < state.infusion.until);
  return {
    data: t,
    start(state) {
      for (const key of SIG_STATE_KEYS) t.keys.state[key] = key in state;
      t.keys.state.metaForge = Boolean(state.meta && state.meta.forge && typeof state.meta.forge === 'object');
      lastKills = state.stats?.kills ?? null;
    },
    // 1:00 즈음 한 번: HUD 키(hud.preview.bossIn, hud.items.trial 포함)
    hud(hud) {
      if (t.keys.hud) return;
      t.keys.hud = Object.fromEntries(SIG_HUD_KEYS.map(key => [key, key in hud]));
      // v0.21에도 hud.night(밤 정보)가 있다 → §12.3 모양(actProgress)이 있어야 v0.22 것으로 센다
      t.keys.hud.night = Boolean(hud.night && typeof hud.night === 'object' && 'actProgress' in hud.night);
      t.keys.hud.previewBossIn = Boolean(hud.preview && 'bossIn' in hud.preview);
      t.keys.hud.itemsTrial = Boolean(hud.items && 'trial' in hud.items);
    },
    step(state, dt) {
      const kills = state.stats?.kills;
      if (t.keys.state.infusion && infusionOn(state)) {
        if (t.infusion.firstAt == null) t.infusion.firstAt = r1(state.t);
        t.infusion.time += dt;
        if (Number.isFinite(kills) && Number.isFinite(lastKills)) t.infusion.kills += Math.max(0, kills - lastKills);
      }
      lastKills = kills ?? lastKills;
      if (t.keys.state.actBoss) {
        const boss = state.actBoss;
        if (boss && boss.id != null) {
          let rec = t.bosses.find(b => b.id === boss.id);
          if (!rec) {
            rec = { act: boss.act ?? state.act ?? null, kind: boss.kind ?? null, id: boss.id, spawnAt: r1(num(boss.spawnAt) ?? state.t), killedAt: null, enragedAt: null };
            t.bosses.push(rec);
          }
          if (boss.enraged && rec.enragedAt == null) rec.enragedAt = r1(state.t);
        }
        // 막 보스가 사라지면(쓰러짐, 다음 막 보스로 바뀜) 그때를 쓰러뜨린 시각으로 둔다(요약 acts.bossKilledAt이 있으면 그것이 먼저)
        if (lastBoss && (!boss || boss.id !== lastBoss)) {
          const prev = t.bosses.find(b => b.id === lastBoss);
          if (prev && prev.killedAt == null && state.phase !== 'ended') prev.killedAt = r1(state.t);
        }
        lastBoss = boss ? boss.id : null;
      }
    },
    event(e) {
      if (SIG_EVENT_SET.has(e.type)) t.ev[e.type] = (t.ev[e.type] || 0) + 1;
      switch (e.type) {
        case 'infuse':
          t.infusion.count++;
          if (e.gold) t.infusion.gold++;
          if (t.infusion.firstAt == null || e.t < t.infusion.firstAt) t.infusion.firstAt = r1(e.t);
          break;
        case 'shellClose': {
          const rec = { kind: e.bossKind ?? null, id: e.bossId ?? null, index: e.index ?? null, closedAt: r1(e.t), crackedAt: null, brokenAt: null, end: null };
          if (e.bossKind && !ACT_BOSS_SET.has(e.bossKind)) {
            if (!t.captor) t.captor = rec; // 1:30 작은 포획자(첫 껍데기 하나만 본다)
          } else t.shells.push(rec);
          openShell.set(e.bossId, rec);
          break;
        }
        case 'shellCrack': {
          const rec = openShell.get(e.bossId);
          if (rec && rec.crackedAt == null) rec.crackedAt = r1(e.t);
          break;
        }
        case 'shellBreak': {
          const rec = openShell.get(e.bossId) || [...t.shells, t.captor].find(s => s && s.id === e.bossId && s.brokenAt == null);
          if (rec) { rec.brokenAt = r1(e.t); rec.end = 'break'; }
          openShell.delete(e.bossId);
          break;
        }
        case 'shellPing': t.pings++; break;
        case 'cageOpen':
          t.cages.opened++;
          t.cages.freed += Number(e.n) || 0;
          if (e.named) t.cages.named.push(e.named);
          break;
        case 'captiveBanked':
          t.banked.n += Number(e.n) || 0;
          for (const id of e.named || []) t.banked.named.push(id);
          break;
        case 'bossEnrage': t.enrage.push({ kind: e.kind ?? null, t: r1(e.t) }); break;
        case 'sealTrial': if (!t.trial) t.trial = e.weapon ?? null; break;
        // v0.21에도 있는 사건(기준선)
        case 'actChange': if (e.act != null) t.legacy.actAt[e.act] = r1(e.t); break;
        case 'midbossSpawn': t.legacy.mids.push({ kind: e.kind || 'kingBurr', id: e.id, at: r1(e.t), killedAt: null }); break;
        case 'midbossKilled': {
          const open = t.legacy.mids.find(x => x.id === e.id && x.killedAt == null) || t.legacy.mids.find(x => x.killedAt == null && (!e.kind || x.kind === e.kind));
          if (open) open.killedAt = r1(e.t);
          break;
        }
        case 'bossArrive': if (t.legacy.bossAt == null) t.legacy.bossAt = r1(e.t); break;
        case 'bossDefeated': if (t.legacy.bossKilledAt == null) t.legacy.bossKilledAt = r1(e.t); break;
        default: break;
      }
    },
    // 판 요약(§12.4)이 있으면 그것이 먼저, 없으면 추적한 값. 둘 다 없으면 null("-")
    finish(state, s) {
      for (const rec of [...t.shells, t.captor].filter(Boolean)) if (!rec.end) rec.end = rec.crackedAt != null ? 'crackEnd' : 'open';
      const sum = s || {};
      const has = key => key in sum && sum[key] != null;
      const infAvail = has('infusion') || t.keys.state.infusion;
      const infusion = infAvail ? {
        count: num(sum.infusion?.count) ?? t.infusion.count,
        time: num(sum.infusion?.time) ?? r1(t.infusion.time),
        kills: num(sum.infusion?.kills) ?? t.infusion.kills,
        firstAt: t.infusion.firstAt,
        gold: t.infusion.gold,
      } : null;
      const shellAvail = has('shells') || (t.ev.shellClose || 0) > 0;
      const captAvail = has('captives') || (t.ev.cageOpen || 0) > 0;
      const captives = captAvail ? {
        freed: num(sum.captives?.freed) ?? t.cages.freed,
        banked: num(sum.captives?.banked) ?? t.banked.n,
        named: Array.isArray(sum.captives?.named) ? [...sum.captives.named] : [...t.banked.named],
        namedFreed: [...t.cages.named],
      } : null;
      // 막 시작(acts.at[막])과 막 보스를 쓰러뜨린 시각(acts.bossKilledAt[막-1]): 요약 → 상태 추적 → v0.21 사건
      const actsAt = Array.isArray(sum.acts?.at) ? sum.acts.at.map(num) : [null, 0, t.legacy.actAt[2] ?? null, t.legacy.actAt[3] ?? null];
      const fights = [];
      if (t.bosses.length) {
        for (const b of t.bosses) {
          const idx = (b.act ?? ACT_BOSS_KINDS.indexOf(b.kind) + 1) - 1;
          const killed = num(sum.acts?.bossKilledAt?.[idx]) ?? b.killedAt;
          fights.push({ act: idx + 1, kind: b.kind, spawnAt: b.spawnAt, killedAt: killed, enragedAt: b.enragedAt });
        }
      } else {
        const legacyKind = { kingBurr: 1, queenSpider: 2 };
        for (const mid of t.legacy.mids) if (legacyKind[mid.kind]) fights.push({ act: legacyKind[mid.kind], kind: mid.kind, spawnAt: mid.at, killedAt: mid.killedAt, enragedAt: null });
        if (t.legacy.bossAt != null) fights.push({ act: 3, kind: 'beetle', spawnAt: t.legacy.bossAt, killedAt: t.legacy.bossKilledAt, enragedAt: null });
      }
      return {
        keys: { state: t.keys.state, hud: t.keys.hud, summary: Object.fromEntries(SIG_SUMMARY_KEYS.map(key => [key, key in sum])), ev: t.ev },
        source: { acts: Array.isArray(sum.acts?.at) ? 'summary' : 'v021', fights: t.bosses.length ? 'state' : 'v021' },
        infusion,
        captor: t.captor,
        shells: shellAvail ? t.shells : null,
        shellSum: has('shells') ? { closed: num(sum.shells.closed), broken: num(sum.shells.broken), cracked: num(sum.shells.cracked) } : null,
        captives,
        actsAt,
        bossKilledAt: Array.isArray(sum.acts?.bossKilledAt) ? sum.acts.bossKilledAt.map(num) : null,
        fights,
        enrage: t.enrage,
        pings: t.pings,
        trial: has('trial') ? sum.trial : t.trial ? { weapon: t.trial, level: null } : null,
        forgeStars: has('forgeStars') ? sum.forgeStars : null,
        version: has('version') ? sum.version : null,
      };
    },
  };
}

// ───────── 표(마크다운) ─────────
const sortNum = list => [...list].sort((a, b) => a - b);
const quantile = (list, q) => { const a = sortNum(list.filter(v => v != null && Number.isFinite(v))); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * q))] : null; };
const median = list => quantile(list, 0.5);
const mean = list => { const a = list.filter(v => v != null && Number.isFinite(v)); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; };
const pct = (k, n) => (n ? `${Math.round((100 * k) / n)}%` : '-');
const fmt = (v, d = 0) => (v == null || !Number.isFinite(v) ? '-' : d ? v.toFixed(d) : String(Math.round(v)));
const mmss = v => (v == null || !Number.isFinite(v) ? '-' : `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`.replace(/:60$/, ':59'));
const verdict = ok => (ok == null ? '' : ok ? ' PASS' : ' FAIL');

// rows: [{ label, list }]. list 항목 = { result, time, kills, sig }(sig = finish()의 값)
export function signatureTables(rows) {
  const md = [];
  // v0.23: 껍데기·작은 포획자를 껐다. 어느 판에도 껍데기가 닫히지 않았으면(포획자도 없으면) 그 칸 셋을 빼고, 대신 닫힌 껍데기 합을 한 줄로 적는다
  const shellData = rows.some(({ list }) => list.some(r => r.sig?.captor || (Array.isArray(r.sig?.shells) && r.sig.shells.length)));
  md.push('#### 시그니처가 보이는가(§13, 좋은 봇)');
  md.push('');
  md.push(`목표: 첫 머금기 ${mmss(SIG_TARGETS.firstInfuseBy)} 안 판 ${pct(SIG_TARGETS.firstInfuseShare, 1)} 이상 · 머금은 시간 비율 ${SIG_TARGETS.infusedTime.map(v => pct(v, 1)).join('~')} · 머금은 동안 처치 ${pct(SIG_TARGETS.infusedKills, 1)} 이상${shellData ? ` · 작은 포획자 껍데기 ${mmss(SIG_TARGETS.captorBy)} 안 깬 판 ${pct(SIG_TARGETS.captorShare, 1)} 이상 · 막 보스 껍데기 ${SIG_TARGETS.actShells}개 중 ${SIG_TARGETS.actShellsBroken}개 이상 맡기기로 깸` : ''} · 붙잡혔던 사람 ${pct(SIG_TARGETS.captivesBanked, 1)} 이상 맡김. 비율은 판마다 낸 값의 중앙(머금은 시간 = 머금은 초 ÷ 판 길이, 처치 = 머금은 동안 처치 ÷ 모든 처치). "-" = 그 필드가 아직 없다(병합 전).`);
  if (!shellData) {
    const all = [...new Set(rows.flatMap(({ list }) => list))]; // 묶음(단계·캐릭터 줄과 셋 합 줄)에 같은 판이 겹쳐 있다
    const closed = all.reduce((a, r) => a + (r.sig?.shellSum?.closed || 0), 0);
    md.push('');
    md.push(`어둠 껍데기·작은 포획자(v0.23에서 뺌): 닫힌 껍데기 합 ${closed} · 사건 shellClose가 나온 판 ${all.filter(r => (r.sig?.keys?.ev?.shellClose || 0) > 0).length}/${all.length} → 칸을 뺐다.`);
  }
  md.push('');
  if (shellData) {
    md.push('| 묶음 | 판 | 첫 머금기 중앙 · 0:45 안 판 | 머금은 시간 비율 중앙(p25–p75) | 머금은 동안 처치 중앙 | 머금기/판 · 금빛 | 작은 포획자: 껍데기 닫은 판 · 2:10 안 깬 판 | 막 보스 껍데기/판: 닫힘 · 맡기기로 깸 · 금 감으로 끝 · 닫힌 채 끝 | 깬 비율(합) · 새벽 판 깬 수 중앙 | 붙잡힌 사람/판: 풀려남 · 맡긴 비율(합) | 성난 보스/판 |');
    md.push('|---|---|---|---|---|---|---|---|---|---|---|');
  } else {
    md.push('| 묶음 | 판 | 첫 머금기 중앙 · 0:45 안 판 | 머금은 시간 비율 중앙(p25–p75) | 머금은 동안 처치 중앙 | 머금기/판 · 금빛 | 붙잡힌 사람/판: 풀려남 · 맡긴 비율(합) | 성난 보스/판 |');
    md.push('|---|---|---|---|---|---|---|---|');
  }
  for (const { label, list } of rows) {
    const n = list.length;
    if (!n) continue;
    const inf = list.filter(r => r.sig?.infusion);
    let infCells = ['-', '-', '-', '-'];
    if (inf.length) {
      const firsts = inf.map(r => r.sig.infusion.firstAt);
      const by = inf.filter(r => r.sig.infusion.firstAt != null && r.sig.infusion.firstAt <= SIG_TARGETS.firstInfuseBy).length;
      const timeShare = inf.map(r => (r.time > 0 ? r.sig.infusion.time / r.time : null));
      const killShare = inf.map(r => (r.kills > 0 ? r.sig.infusion.kills / r.kills : null));
      const tm = median(timeShare);
      const km = median(killShare);
      infCells = [
        `${mmss(median(firsts.filter(v => v != null)))} · ${pct(by, inf.length)}${verdict(by / inf.length >= SIG_TARGETS.firstInfuseShare)}`,
        `${pct(tm ?? 0, 1)}(${pct(quantile(timeShare, 0.25) ?? 0, 1)}–${pct(quantile(timeShare, 0.75) ?? 0, 1)})${verdict(tm == null ? null : tm >= SIG_TARGETS.infusedTime[0] && tm <= SIG_TARGETS.infusedTime[1])}`,
        `${km == null ? '-' : pct(km, 1)}${verdict(km == null ? null : km >= SIG_TARGETS.infusedKills)}`,
        `${fmt(mean(inf.map(r => r.sig.infusion.count)), 1)} · ${fmt(mean(inf.map(r => r.sig.infusion.gold)), 1)}`,
      ];
    }
    const capSeen = list.filter(r => r.sig?.captor);
    const capCell = list.some(r => r.sig?.shells || r.sig?.captor)
      ? `${pct(capSeen.length, n)} · ${pct(list.filter(r => r.sig?.captor?.brokenAt != null && r.sig.captor.brokenAt <= SIG_TARGETS.captorBy).length, n)}${verdict(list.filter(r => r.sig?.captor?.brokenAt != null && r.sig.captor.brokenAt <= SIG_TARGETS.captorBy).length / n >= SIG_TARGETS.captorShare)}`
      : '-';
    const sh = list.filter(r => Array.isArray(r.sig?.shells));
    let shellCells = ['-', '-'];
    if (sh.length) {
      const all = sh.flatMap(r => r.sig.shells);
      const broken = all.filter(s => s.end === 'break').length;
      const dawnBroken = sh.filter(r => r.result === 'dawn').map(r => r.sig.shells.filter(s => s.end === 'break').length);
      const dm = median(dawnBroken);
      shellCells = [
        `${fmt(all.length / sh.length, 1)} · ${fmt(broken / sh.length, 1)} · ${fmt(all.filter(s => s.end === 'crackEnd').length / sh.length, 1)} · ${fmt(all.filter(s => s.end === 'open').length / sh.length, 1)}`,
        `${pct(broken, all.length)}${verdict(all.length ? broken / all.length >= SIG_TARGETS.actShellsBroken / SIG_TARGETS.actShells : null)} · ${dm == null ? '-' : `${fmt(dm)}/9`}${verdict(dm == null ? null : dm >= SIG_TARGETS.actShellsBroken)}`,
      ];
    }
    const cap = list.filter(r => r.sig?.captives);
    const freed = cap.reduce((a, r) => a + (r.sig.captives.freed || 0), 0);
    const bankedC = cap.reduce((a, r) => a + (r.sig.captives.banked || 0), 0);
    const capCell2 = cap.length ? `${fmt(freed / cap.length, 1)} · ${pct(bankedC, freed)}${verdict(freed ? bankedC / freed >= SIG_TARGETS.captivesBanked : null)}` : '-';
    const enr = list.some(r => r.sig?.keys?.ev && ('bossEnrage' in r.sig.keys.ev || r.sig.keys.state?.actBoss)) ? fmt(mean(list.map(r => r.sig?.enrage?.length || 0)), 2) : '-';
    if (shellData) md.push(`| ${label} | ${n} | ${infCells.join(' | ')} | ${capCell} | ${shellCells[0]} | ${shellCells[1]} | ${capCell2} | ${enr} |`);
    else md.push(`| ${label} | ${n} | ${infCells.join(' | ')} | ${capCell2} | ${enr} |`);
  }
  md.push('');
  md.push('#### 막과 보스(§3.1 · §13)');
  md.push('');
  const F = SIG_TARGETS.fights;
  md.push(`막은 보스가 쓰러져야 넘어간다(v0.22). 목표: 새벽 판 길이 ${SIG_TARGETS.dawnLength.map(mmss).join('~')} · 보스전(v0.23 PM) 왕밤송이 ${F.kingBurr.join('~')}초 · 왕거미 ${F.queenSpider.join('~')}초 · 장수풍뎅이 ${F.beetle.join('~')}초(성장 중반 좋은 봇 기준, 다른 단계는 참고). 싸움 = 나온 때부터 쓰러질 때까지(쓰러뜨린 판만). 칸 = 중앙(본 판 수). 막 시작·보스 시각은 요약 \`acts\`가 먼저이고, 없으면(병합 전) v0.21 사건(actChange·midbossSpawn·bossArrive)으로 채운다 — 그래서 기준선에서는 막이 시간(3:40·7:20)으로 넘어간다.`);
  md.push('');
  md.push(`| 묶음 | 원자료 | 2막 시작 | 3막 시작 | 왕밤송이 나옴 · 쓰러뜨림 · 싸움(${F.kingBurr.join('~')}초) | 왕거미 나옴 · 쓰러뜨림 · 싸움(${F.queenSpider.join('~')}초) | 장수풍뎅이 나옴 · 쓰러뜨림 · 싸움(${F.beetle.join('~')}초) | 성난 보스 판 | 새벽 판 길이 중앙(범위) · 9:30~11:00 |`);
  md.push('|---|---|---|---|---|---|---|---|---|');
  for (const { label, list } of rows) {
    const n = list.length;
    if (!n) continue;
    const src = [...new Set(list.map(r => `${r.sig?.source?.acts || '-'}/${r.sig?.source?.fights || '-'}`))].join(', ');
    const actAt = a => list.map(r => r.sig?.actsAt?.[a] ?? null).filter(v => v != null);
    const fightCell = (kind, range) => {
      const fs = list.map(r => (r.sig?.fights || []).find(f => f.kind === kind)).filter(Boolean);
      if (!fs.length) return '-';
      const lens = fs.filter(f => f.killedAt != null && f.spawnAt != null).map(f => f.killedAt - f.spawnAt);
      const m = median(lens);
      const shown = m == null ? null : Math.round(m); // 표에 찍힌 초로 판정한다(39.9초가 40초로 보이며 FAIL이 되지 않게)
      return `${mmss(median(fs.map(f => f.spawnAt)))} · ${mmss(median(fs.map(f => f.killedAt).filter(v => v != null)))}(${fs.filter(f => f.killedAt != null).length}/${fs.length}) · ${fmt(m)}초${verdict(shown == null ? null : shown >= range[0] && shown <= range[1])}`;
    };
    const enraged = list.filter(r => (r.sig?.enrage || []).length > 0 || (r.sig?.fights || []).some(f => f.enragedAt != null)).length;
    const dawnLen = list.filter(r => r.result === 'dawn').map(r => r.time);
    const dm = median(dawnLen);
    const enrCell = list.some(r => r.sig?.keys?.state?.actBoss) ? pct(enraged, n) : '-';
    md.push(`| ${label} | ${src} | ${mmss(median(actAt(2)))}(${actAt(2).length}) | ${mmss(median(actAt(3)))}(${actAt(3).length}) | ${fightCell('kingBurr', F.kingBurr)} | ${fightCell('queenSpider', F.queenSpider)} | ${fightCell('beetle', F.beetle)} | ${enrCell} | ${dawnLen.length ? `${mmss(dm)}(${mmss(Math.min(...dawnLen))}–${mmss(Math.max(...dawnLen))}, ${dawnLen.length}판)${verdict(dm >= SIG_TARGETS.dawnLength[0] && dm <= SIG_TARGETS.dawnLength[1])}` : '-'} |`);
  }
  md.push('');
  md.push('#### 시험 칸 · 대장간 ★ · 버전(§5 · §6 · §12.4)');
  md.push('');
  md.push('| 묶음 | 시험 칸에 든 판 · 무기(판 수) · 단계 중앙 | 요약 forgeStars가 있는 판 · ★ 합 중앙 | 요약 version |');
  md.push('|---|---|---|---|');
  for (const { label, list } of rows) {
    const n = list.length;
    if (!n) continue;
    const trialAvail = list.some(r => r.sig?.keys?.summary?.trial || r.sig?.keys?.ev?.sealTrial || r.sig?.keys?.state?.trial);
    const trials = list.filter(r => r.sig?.trial?.weapon);
    const weapons = {};
    for (const r of trials) weapons[r.sig.trial.weapon] = (weapons[r.sig.trial.weapon] || 0) + 1;
    const trialCell = trialAvail ? `${pct(trials.length, n)} · ${Object.entries(weapons).map(([k, v]) => `${k} ${v}`).join(' · ') || '-'} · ${fmt(median(trials.map(r => r.sig.trial.level).filter(v => v != null)))}` : '-';
    const fs = list.filter(r => r.sig?.forgeStars && typeof r.sig.forgeStars === 'object');
    const starSum = fs.map(r => Object.values(r.sig.forgeStars).reduce((a, b) => a + (Number(b) || 0), 0));
    const forgeCell = list.some(r => r.sig?.keys?.summary?.forgeStars) ? `${pct(fs.length, n)} · ${fmt(median(starSum))}` : '-';
    const versions = [...new Set(list.map(r => r.sig?.version).filter(Boolean))];
    md.push(`| ${label} | ${trialCell} | ${forgeCell} | ${versions.join(', ') || '-'} |`);
  }
  md.push('');
  return md;
}

// 계약 점검 한 줄들(§12): 상태·HUD·요약 키, 새 사건이 나온 판 수, 판 밖 API
export function signatureContract(list, apiPresence) {
  const md = [];
  const n = list.length;
  if (!n) return md;
  const count = f => list.filter(f).length;
  md.push(`- v0.22 상태 키(판을 연 직후, 있는 판/판): ${SIG_STATE_KEYS.map(k => `state.${k} ${count(r => r.sig?.keys?.state?.[k])}`).join(' · ')} · state.meta.forge(meta를 넘긴 판) ${count(r => r.sig?.keys?.state?.metaForge)}/${count(r => r.metaGiven ?? true)}.`);
  md.push(`- v0.22 HUD(1:00 표본): ${SIG_HUD_KEYS.map(k => `${k} ${count(r => r.sig?.keys?.hud?.[k])}`).join(' · ')} · preview.bossIn ${count(r => r.sig?.keys?.hud?.previewBossIn)} · items.trial ${count(r => r.sig?.keys?.hud?.itemsTrial)} (/${n}).`);
  md.push(`- v0.22 판 요약 키(있는 판/판): ${SIG_SUMMARY_KEYS.map(k => `${k} ${count(r => r.sig?.keys?.summary?.[k])}`).join(' · ')} (/${n}).`);
  md.push(`- v0.22 새 사건(나온 판/판): ${SIG_EVENTS.map(k => `${k} ${count(r => (r.sig?.keys?.ev?.[k] || 0) > 0)}`).join(' · ')} (/${n}).`);
  if (apiPresence) md.push(`- v0.22 판 밖 API(src/growth.js): ${SIG_API.map(k => `${k} ${apiPresence[k] ? '있음' : '없음'}`).join(' · ')}.`);
  return md;
}
