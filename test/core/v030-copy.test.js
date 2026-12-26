// v0.30 글(오너 테스트 #9 "아직도 문구들이 너무 AI인데? 스토리 문구들이 읽으면 누가봐도 AI문구야 … 사람이 쓴것처럼좀 봐주라").
// 말끝만 바꾼 세 번(반말 → 해요체 → "~한다")이 모두 실패했다. 이제 규칙은 문장의 짜임이다(docs/design/afterlight-v030-copy.md):
// ① 설명은 보통 게임처럼 "~합니다", 시키는 말은 "~하세요". 잘라 낸 "~한다"와 해요체 설명은 쓰지 않는다 ② 사람 말풍선은 그 사람이 할 법한 말
// ③ 한 가지는 한 이름으로. 지어낸 낱말 · 옛말은 쓰지 않는다 ④ "무엇 + 무엇"처럼 기호로 잇지 않는다
// 내보낸 글을 모두 훑는다. 이제 화면에 나오지 않는 옛 규칙 카드(v0.27까지의 강화 카드 · 진화 설명)는 뺀다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { KIT_ELEMENTS, KIT_EVOLVED, KIT_TOP, KIT_WEAPONS, fusedName, kitLine } from '../../src/core/kit.js';
import { EMBER_LIST } from '../../src/core/embers.js';
import { ITEMS } from '../../src/core/items.js';
import { MONSTER_NAMES } from '../../src/save.js';
import { UI_CAT_LABEL, uiCatLabel, uiCatOf } from '../../src/ui/bag.js';
import { uiKitGainText } from '../../src/ui/kitBag.js';

const OLD_RULES = /^config\.js:(VERB|WEAPON|XFORM)_CARDS|^items\.js:(EVOLUTION|ITEM)\w*[[.].*desc$/;
const SPEECH = /^config\.js:(NAMED|NURI_LINES)|^growthCopy\.js:GROWTH_COPY\.(moru|buildings\.\w+\.(greet|done\w*|poor)|v22\.captive|v22\.forge)|^storyText\.js:UI_STORY_CHAPTERS/; // 사람이 하는 말
const SURVEY = /^result\.js:UI_SURVEY/; // 오너에게 묻는 말
const NAMES = /\.name$/;
// 옛 이름과 AI 티가 나던 낱말: 화면에 다시 나오면 안 된다
const BANNED = /꼬리물이|빛갉이|잿덩이|재덩이|등롱|배다리|잿불|안개 해오라기|금빛|둘레|구조 목표|머금|귀환|새벽을 맞|떨군|덤 칸|채 간/;

const SRC = new URL('../../src/', import.meta.url);
const texts = new Map();
function walk(value, path, depth = 0) {
  if (depth > 9) return;
  if (typeof value === 'string') {
    if (/[가-힣]/.test(value)) texts.set(path, value);
  } else if (Array.isArray(value)) value.forEach((item, i) => walk(item, `${path}[${i}]`, depth + 1));
  else if (value && typeof value === 'object' && !(value instanceof Set) && !(value instanceof Map)) for (const key of Object.keys(value)) walk(value[key], `${path}.${key}`, depth + 1);
}
for (const dir of ['core/', 'ui/', '']) {
  for (const file of readdirSync(new URL(dir || './', SRC)).filter(name => name.endsWith('.js') && name !== 'bundle.js' && name !== 'main.js')) {
    const mod = await import(new URL(`${dir}${file}`, SRC));
    for (const [name, value] of Object.entries(mod)) if (typeof value !== 'function') walk(value, `${file}:${name}`);
  }
}
const shown = [...texts].filter(([path]) => !OLD_RULES.test(path));
const sentences = text => text.split(/(?<=[.!?])\s+/);

test('설명은 "~합니다", 시키는 말은 "~하세요"로 끝난다(잘라 낸 "~한다"와 해요체 설명이 없다)', () => {
  assert.ok(texts.size > 1200, `훑은 글 ${texts.size}개`);
  const plain = shown.filter(([path]) => !SPEECH.test(path) && !SURVEY.test(path) && !NAMES.test(path));
  const clipped = plain.filter(([, text]) => sentences(text).some(s => /다[.!]?$/.test(s) && !/니다[.!]?$/.test(s)));
  assert.deepEqual(clipped, [], '잘라 낸 말끝');
  const yo = plain.filter(([, text]) => sentences(text).some(s => /요[.!?]?$/.test(s) && !/세요[.!]?$/.test(s)));
  assert.deepEqual(yo, [], '해요체 설명');
  assert.deepEqual(plain.filter(([, text]) => /[…~]/.test(text)), [], '말줄임 · 물결');
});

test('옛 이름 · 지어낸 낱말이 없고, 낱말을 기호로 잇지 않는다', () => {
  assert.deepEqual(shown.filter(([, text]) => BANNED.test(text)), []);
  assert.deepEqual(shown.filter(([, text]) => /[가-힣0-9] \+ [가-힣]/.test(text)), [], '"무엇 + 무엇"');
});

test('사람이 하는 말은 말풍선 한 줄(18자 안)', () => {
  const long = shown.filter(([path, text]) => /^config\.js:NURI_LINES|^config\.js:NAMED\[\d\]\.(lines|joinBy)|^growthCopy\.js:GROWTH_COPY\.(moru\.(calls|join|banked)|v22\.captive\.(moru|rang|calls))/.test(path) && text.length > 18);
  assert.deepEqual(long, []);
});

test('무기 · 속성 카드: 이름은 짧고, 무엇을 하는지 한 줄, 단계마다 오르는 수치 한 줄', () => {
  for (const def of [...KIT_WEAPONS, ...KIT_ELEMENTS]) {
    assert.ok(def.name.length <= 5, def.name);
    assert.ok(def.what.length <= 24, `${def.name}: ${def.what}`);
    assert.match(def.what, /니다$/, def.what);
    for (let level = 2; level <= def.max; level++) {
      const line = kitLine(def, level);
      assert.ok(line && line.length <= 32, `${def.name} ${level}단계: "${line}"`);
      assert.match(line, /\d|[가-힣]/, line);
    }
  }
  for (const el of KIT_ELEMENTS) assert.ok(el.fused && el.fused.length <= 26, `${el.name}: ${el.fused}`);
  // v0.30 진화한 모습: 무기마다 새 이름이 따로 있고, 하는 일은 한 줄
  assert.deepEqual(Object.keys(KIT_EVOLVED).sort(), KIT_WEAPONS.map(def => def.id).sort());
  for (const [weapon, evo] of Object.entries(KIT_EVOLVED)) {
    assert.ok(evo.what.length <= 24, `${evo.name}: ${evo.what}`);
    for (const el of KIT_ELEMENTS) assert.ok(fusedName(weapon, el.id).length <= 9, fusedName(weapon, el.id));
  }
});

test('무기 이름은 서로 겹치지 않고, 몬스터 이름과도 겹치지 않는다', () => {
  const names = [...KIT_WEAPONS.map(def => def.name), ...Object.values(KIT_EVOLVED).map(evo => evo.name)];
  assert.equal(new Set(names).size, names.length, '바탕 무기와 진화한 무기');
  const mobs = new Set(Object.values(MONSTER_NAMES));
  assert.deepEqual(names.filter(name => mobs.has(name)), [], '몬스터와 같은 이름');
  // v0.31: 카드로 나오는 것 모두(속성 · 장비 · 마을 · 소모품 · 보스 능력)까지. 진화한 "불꽃놀이"와 한 번 쓰는 카드 "불꽃놀이"가 같은 이름이었다
  const cards = [...names, ...KIT_ELEMENTS.map(def => def.name), ...ITEMS.filter(item => item.cat !== 'weapon').map(item => item.name), ...EMBER_LIST.map(power => power.name)];
  assert.deepEqual(cards.filter((name, i) => cards.indexOf(name) !== i), [], '카드 이름');
});

test('장비 · 마을 카드와 보스 능력: 한 줄, 서른 자 안', () => {
  for (const item of ITEMS.filter(item => item.cat !== 'weapon')) for (const line of item.levels) assert.ok(line.length <= 30, `${item.name}: ${line}`);
  for (const line of Object.values(KIT_TOP)) assert.ok(line.length <= 30, line);
  for (const power of EMBER_LIST) assert.ok(power.name.length <= 9 && power.line.length <= 34, `${power.name}: ${power.line}`);
  // 같은 말을 두 번 하지 않는다: 둘째 줄이 첫 줄을 되풀이하지 않는다
  for (const power of EMBER_LIST) if (power.tip) assert.ok(!power.line.includes(power.tip) && !power.tip.includes(power.line), power.name);
});

test('종류 표기: 상자에서 나온 속성은 "속성"이다(분류표에 없어서 "주민"으로 나오던 오류). 새로 얻은 것은 "획득!"', () => {
  const kinds = { weapon: KIT_WEAPONS, element: KIT_ELEMENTS, gear: ITEMS.filter(def => def.cat === 'gear'), lighthouse: ITEMS.filter(def => def.cat === 'lighthouse'), caravan: ITEMS.filter(def => def.cat === 'caravan') };
  const css = readFileSync(new URL('../../src/style.css', import.meta.url), 'utf8');
  for (const [cat, defs] of Object.entries(kinds)) {
    assert.ok(defs.length > 0, cat);
    for (const def of defs) assert.equal(uiCatLabel(uiCatOf({ id: def.id, cat: def.cat })), UI_CAT_LABEL[cat], `${def.id}`);
    assert.ok(css.includes(`.cat-${cat} { --cat:`), `${cat} 색`);
  }
  assert.equal(uiKitGainText({ name: '독', isNew: true, level: 1 }), '독 획득!');
  assert.equal(uiKitGainText({ name: '독', level: 2 }), '독 2단계');
  assert.equal(uiKitGainText({ name: '얼음 수레바퀴', plus: 2 }), '얼음 수레바퀴 +2');
});
