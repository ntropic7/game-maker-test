// v0.28 글(오너 테스트 #8 "아직 멘트들이 너무 AI같아 … 게임중간중간나오는 메세지도 똑같아"). 규칙:
// ① 판 안에는 이름과 숫자만 ② 설명은 짧은 "~한다" 한 줄 ③ 해요체 · 느낌표 · 말줄임 · 물결은 사람 말풍선에만, 아주 짧게 ④ 같은 말을 두 번 하지 않는다
// 내보낸 글을 모두 훑는다. 이제 화면에 나오지 않는 옛 규칙 카드(v0.27까지의 강화 카드 · 진화 설명)는 뺀다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { KIT_ELEMENTS, KIT_EVOLVED, KIT_TOP, KIT_WEAPONS, fusedName, kitLine } from '../../src/core/kit.js';
import { EMBER_LIST } from '../../src/core/embers.js';
import { ITEMS } from '../../src/core/items.js';

const OLD_VOICE = /(요|니다|시오|까요|죠)([.,!?…~\s"']|$)|[!…~]/u;
const OLD_RULES = /^config\.js:(VERB|WEAPON|XFORM)_CARDS|^items\.js:(EVOLUTION|ITEM)\w*[[.].*desc$/;
const SPEECH = /^config\.js:(NAMED|NURI_LINES)|^growthCopy\.js:GROWTH_COPY\.(moru|v22\.captive|v22\.forge)/; // 사람이 하는 말
const SURVEY = /^result\.js:UI_SURVEY/; // 오너에게 묻는 말

const SRC = new URL('../../src/', import.meta.url);
const texts = new Map();
function walk(value, path, depth = 0) {
  if (depth > 9) return;
  if (typeof value === 'string') {
    if (/[가-힣]/.test(value)) texts.set(path, value);
  } else if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${path}[${i}]`, depth + 1));
  else if (value && typeof value === 'object' && !(value instanceof Set) && !(value instanceof Map)) for (const key of Object.keys(value)) walk(value[key], `${path}.${key}`, depth + 1);
}
for (const dir of ['core', 'ui']) {
  for (const file of readdirSync(new URL(`${dir}/`, SRC)).filter(name => name.endsWith('.js'))) {
    const mod = await import(new URL(`${dir}/${file}`, SRC));
    for (const [name, value] of Object.entries(mod)) if (typeof value !== 'function') walk(value, `${file}:${name}`);
  }
}

test('내보낸 글에 해요체 · 느낌표 · 말줄임이 없다(사람 말 · 설문 · 옛 규칙 카드는 빼고)', () => {
  assert.ok(texts.size > 600, `훑은 글 ${texts.size}개`);
  const bad = [...texts].filter(([path, text]) => OLD_VOICE.test(text) && !OLD_RULES.test(path) && !SPEECH.test(path) && !SURVEY.test(path));
  assert.deepEqual(bad, []);
});

test('사람이 하는 말도 짧다(16자 안)', () => {
  const long = [...texts].filter(([path, text]) => /^config\.js:NURI_LINES|^config\.js:NAMED\[\d\]\.(lines|joinBy)|^growthCopy\.js:GROWTH_COPY\.(moru\.(calls|join|banked)|v22\.captive\.(moru|rang|calls))/.test(path) && text.length > 16);
  assert.deepEqual(long, []);
});

test('무기 · 속성 카드: 이름은 짧고, 무엇을 하는지 한 줄, 단계마다 오르는 수치 한 줄', () => {
  for (const def of [...KIT_WEAPONS, ...KIT_ELEMENTS]) {
    assert.ok(def.name.length <= 5, def.name);
    assert.ok(def.what.length <= 24, `${def.name}: ${def.what}`);
    for (let level = 2; level <= def.max; level++) {
      const line = kitLine(def, level);
      assert.ok(line && line.length <= 32, `${def.name} ${level}단계: "${line}"`);
      assert.match(line, /\d|[가-힣]/, line);
    }
  }
  for (const el of KIT_ELEMENTS) assert.ok(el.fused && el.fused.length <= 26, `${el.name}: ${el.fused}`);
  // v0.30 진화한 모습: 무기마다 새 이름이 따로 있고, 하는 일은 한 줄
  assert.deepEqual(Object.keys(KIT_EVOLVED).sort(), KIT_WEAPONS.map(def => def.id).sort());
  const names = Object.values(KIT_EVOLVED).map(evo => evo.name);
  assert.equal(new Set([...names, ...KIT_WEAPONS.map(def => def.name)]).size, names.length + KIT_WEAPONS.length, '바탕 무기와도, 서로도 이름이 겹치지 않는다');
  for (const [weapon, evo] of Object.entries(KIT_EVOLVED)) {
    assert.ok(evo.what.length <= 20, `${evo.name}: ${evo.what}`);
    for (const el of KIT_ELEMENTS) assert.ok(fusedName(weapon, el.id).length <= 9, fusedName(weapon, el.id));
  }
});

test('장비 · 마을 카드와 보스 능력: 한 줄, 서른 자 안', () => {
  for (const item of ITEMS.filter(item => item.cat !== 'weapon')) for (const line of item.levels) assert.ok(line.length <= 30, `${item.name}: ${line}`);
  for (const line of Object.values(KIT_TOP)) assert.ok(line.length <= 30, line);
  for (const power of EMBER_LIST) assert.ok(power.name.length <= 8 && power.line.length <= 30, `${power.name}: ${power.line}`);
  // 같은 말을 두 번 하지 않는다: 둘째 줄이 첫 줄을 되풀이하지 않는다
  for (const power of EMBER_LIST) if (power.tip) assert.ok(!power.line.includes(power.tip) && !power.tip.includes(power.line), power.name);
});
