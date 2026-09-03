import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ZONES, STAGE1_ACTS, ROUTES, UPGRADES, GEARS,
  RUN_CONDITIONS, CONVOY_TACTICS, THREAT_PATTERNS
} from '../src/game.js';

const read = path => readFile(new URL(`../${path}`, import.meta.url));

test('v0.7 한 스테이지는 상황·경로·습격·성장 선택을 그림과 대응 설명으로 제공한다', () => {
  assert.equal(ZONES[0].durationMs, 360000);
  assert.equal(STAGE1_ACTS.length, 4);
  assert.equal(ROUTES.length, 2);
  assert.equal(RUN_CONDITIONS.length, 3);
  assert.equal(CONVOY_TACTICS.length, 3);
  assert.equal(THREAT_PATTERNS.length, 3);
  assert.ok(ROUTES.every(item => item.icon && item.name && item.detail && item.target));
  assert.ok(CONVOY_TACTICS.every(item => item.icon && item.name && item.detail && item.tradeoff));
  assert.ok(THREAT_PATTERNS.every(item => item.name && item.warning && item.counter));
  assert.ok(UPGRADES.length >= 8);
  assert.ok(UPGRADES.every(item => item.icon && item.category && item.name && item.detail && item.result && item.counter));
  assert.equal(GEARS.length, 2);
  assert.ok(GEARS.every(item => item.icon && item.counter));
});

test('v0.7 대표 배경·피오 초상·캐릭터 도감·생성 출처가 프로젝트에 포함된다', async () => {
  assert.ok((await read('assets/art/afterlight/ember-orchard-stage-v2.png')).length > 1000000);
  assert.ok((await read('assets/art/afterlight/pio-rescuer-portrait.png')).length > 100000);
  assert.ok((await read('assets/art/afterlight/character-atlas-v1.png')).length > 100000);
  const provenance = (await read('docs/art/provenance.md')).toString('utf8');
  assert.match(provenance, /exec-d326c94b-dd83-415e-8dfa-84e7fb6ae176/);
  assert.match(provenance, /기존 게임·프랜차이즈/);
});

test('한글 폰트와 v0.7 캐시 버전·자연스러운 핵심 용어가 배포 파일에 포함된다', async () => {
  for (const weight of [400, 800]) assert.ok((await read(`assets/fonts/noto-sans-kr-${weight}.woff2`)).length > 1000);
  const html = (await read('index.html')).toString('utf8');
  assert.match(html, /Afterlight Caravan/);
  assert.match(html, /defer src="\.\/src\/bundle\.js\?v=0\.7\.0"/);
  assert.match(html, /게임 코드를 시작하지 못했습니다/);
  const bundle = (await read('src/bundle.js')).toString('utf8');
  for (const text of ['globalThis.__afterlight', '대시', '게임 방법', '안전지대', '후방 기습', '불꽃 기둥', '강화 효과']) assert.match(bundle, new RegExp(text));
});
