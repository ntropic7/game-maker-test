// 같은 훈련 A/B(QA): 성장 단계(기본 중반)의 프로필에서 봉인 해방과 대장간 ★만 바꿔 같은 시드 짝으로 돈다.
// - v0.21 해방 규칙: 같은 훈련에서 봉인을 푼 판 ≥ 안 푼 판(QA 2차 도담 역설 → 3차 수정 확인)
// - v0.22 벼림 규칙(QA 제안, 설계 §6): 같은 훈련에서 ★를 올린 판 ≥ 안 올린 판
// 변형: stage = 단계 정의 그대로 · noForge = ★ 없이 · noSeal = 봉인 안 풂(대장간은 열림) · bare = 둘 다 없이
// 사용(작업 공간 루트, 잠금 안, 워커 대신 --parts로 나눠 두 프로세스까지):
//   node scripts/meta-ab.mjs --out=artifacts/v022/ab.jsonl [--stage=mid] [--chars=pio,daol,dodam] [--variants=stage,noForge,noSeal,bare]
//                            [--seeds=20] [--first=1] [--part=0 --parts=1] [--src=src]
//   node scripts/meta-ab.mjs --summary=artifacts/v022/ab.jsonl     (요약 표: 새벽 · Wilson · 같은 시드 짝 · 처치 몫)
// 봇 결과는 안전망이다. 재미의 증거가 아니다.
import { appendFileSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCore, growthApi, stageProfile, playNight, STAGES } from './meta-sim.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name, fallback) => { const hit = process.argv.find(a => a.startsWith(`--${name}=`)); return hit ? hit.slice(name.length + 3) : fallback; };
export const AB_VARIANTS = Object.freeze({
  stage: null,
  noForge: Object.freeze({ forge: null }),
  noSeal: Object.freeze({ seals: 0, forgeOpen: true }),
  bare: Object.freeze({ seals: 0, forge: null, forgeOpen: true }),
});
// 판 계획은 meta-sim과 같다(사건 alt: 홀수 시드 장날, 짝수 시드 손주들)
const planFor = index => (index % 2 === 1 ? { event: 'market', slot80: 'dodam' } : { event: 'grandkids', slot80: index % 4 === 0 ? 'rang' : 'dodam' });

async function run() {
  const out = resolve(ROOT, arg('out', 'artifacts/v022/ab.jsonl'));
  const stageId = arg('stage', 'mid');
  if (!STAGES[stageId] || STAGES[stageId].meta === false) throw new Error(`단계 ${stageId} 없음`);
  const chars = arg('chars', 'pio,daol,dodam').split(',');
  const variants = arg('variants', 'stage,noForge,noSeal,bare').split(',');
  for (const v of variants) if (!(v in AB_VARIANTS)) throw new Error(`변형 ${v} 없음(${Object.keys(AB_VARIANTS).join('·')})`);
  const seeds = Number(arg('seeds', 20));
  const first = Number(arg('first', 1));
  const part = Number(arg('part', 0));
  const parts = Number(arg('parts', 1));
  const core = await loadCore(resolve(ROOT, arg('src', 'src')));
  const api = growthApi(core);
  const jobs = [];
  for (const char of chars) for (const variant of variants) for (let i = first; i < first + seeds; i++) jobs.push({ char, variant, index: i, seed: i * 101 });
  const mine = jobs.filter((_, j) => j % parts === part);
  for (const job of mine) {
    const sp = stageProfile(api, stageId, job.char, AB_VARIANTS[job.variant]);
    const meta = api.metaFor(sp.profile, job.char);
    const { rec } = playNight(core, api, { char: job.char, seed: job.seed, firstNight: false, ...planFor(job.index), difficulty: STAGES[stageId].difficulty || 'normal', meta });
    const row = {
      stage: stageId, char: job.char, variant: job.variant, index: job.index, spent: sp.spent, setupFails: sp.fails,
      open: meta?.open ?? null, forge: sp.profile.meta?.forge?.[job.char] ?? null, metaForge: rec.sig?.keys?.state?.metaForge ?? false,
      result: rec.result, time: rec.time, kills: rec.kills, banked: rec.banked, hits: rec.hits, byCause: rec.byCause, deathCause: rec.deathCause,
      infusion: rec.sig?.infusion ?? null,
    };
    appendFileSync(out, `${JSON.stringify(row)}\n`);
  }
}

function summary(file) {
  const rows = readFileSync(resolve(ROOT, file), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
  const med = a => { const s = a.filter(v => v != null).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const wil = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; return `${Math.round(100 * Math.max(0, c - h))}–${Math.round(100 * Math.min(1, c + h))}%`; };
  const mmss = v => (v == null ? '-' : `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}`);
  const lines = ['| 단계 · 캐릭터 | 변형 | 판 | 새벽(95% 구간) | 같은 시드 짝(stage 대비 새벽 얻음/잃음) | 쓰러진 시각 중앙 | 쓴 엽전 | 처치 몫 상위 3 | 머금은 시간 비율 중앙 | 판정 |', '|---|---|---|---|---|---|---|---|---|---|'];
  for (const stage of [...new Set(rows.map(r => r.stage))]) for (const char of [...new Set(rows.map(r => r.char))]) {
    const C = rows.filter(r => r.stage === stage && r.char === char);
    if (!C.length) continue;
    const base = new Map(C.filter(r => r.variant === 'stage').map(r => [r.index, r]));
    const rate = v => { const R = C.filter(r => r.variant === v); return R.length ? R.filter(r => r.result === 'dawn').length / R.length : null; };
    for (const variant of Object.keys(AB_VARIANTS)) {
      const R = C.filter(r => r.variant === variant);
      if (!R.length) continue;
      const k = R.filter(r => r.result === 'dawn').length;
      const pairs = R.filter(r => base.has(r.index));
      const won = pairs.filter(r => r.result === 'dawn' && base.get(r.index).result !== 'dawn').length;
      const lost = pairs.filter(r => r.result !== 'dawn' && base.get(r.index).result === 'dawn').length;
      const kills = {};
      for (const r of R) for (const [w, v] of Object.entries(r.byCause || {})) kills[w] = (kills[w] || 0) + v;
      const total = Object.values(kills).reduce((a, b) => a + b, 0) || 1;
      const top = Object.entries(kills).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, v]) => `${w} ${Math.round((100 * v) / total)}%`).join(' · ');
      const inf = R.filter(r => r.infusion && r.time > 0).map(r => r.infusion.time / r.time);
      // 규칙: 단계 그대로(풂·벼림) ≥ 그것을 뺀 변형. 같으면 PASS(잡음 안), 정의 판이 더 낮으면 FAIL로 적고 시드를 늘려 본다
      const rule = variant === 'stage' ? '' : rate('stage') >= rate(variant) ? `단계 ≥ ${variant} PASS` : `단계 < ${variant} FAIL`;
      lines.push(`| ${stage} · ${char} | ${variant} | ${R.length} | ${Math.round((100 * k) / R.length)}%(${wil(k, R.length)}) | ${variant === 'stage' ? '-' : `+${won}/−${lost}`} | ${mmss(med(R.filter(r => r.result !== 'dawn').map(r => r.time)))} | ${med(R.map(r => r.spent))} | ${top} | ${inf.length ? `${Math.round(100 * med(inf))}%` : '-'} | ${rule} |`);
    }
  }
  const noForgeEffect = rows.filter(r => r.variant === 'stage' && !r.metaForge && r.forge && Object.keys(r.forge).length).length;
  if (noForgeEffect) lines.push('', `주의: ★를 산 판 ${noForgeEffect}개에서 state.meta.forge가 없었다(병합 전이면 ★가 판에 듣지 않는다 → noForge와 stage는 같은 판이다).`);
  console.log(lines.join('\n'));
}

const sumArg = arg('summary', null);
if (sumArg) summary(sumArg);
else await run();
