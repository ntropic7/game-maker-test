// v0.31 이야기(ui/storyText.js, 설계 docs/design/afterlight-v031-impact.md §9): 설명하는 글이 아니라 네 사람이 주고받는 말.
// 오너 테스트 #10 "아직도 문장이 어색하고 스토리를 좀더 만져봣으면", "스테이지마다 스토리를 만드는건가?"
// v0.40 오너 테스트 #16 "왜 내가 보스들과 싸우고있는지 왜 배를타고 거북이가 등대를 갖고가는지등등 설명이 되어야지": 장마다 까닭 한 줄(note)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROAD, STAGE_STEPS } from '../../src/core/config.js';
import { UI_STORY_CHAPTERS, UI_STORY_IDS, UI_STORY_KEY, UI_STORY_MAIN, UI_STORY_STAGES, UI_STORY_WHO, uiStoryAll, uiStoryQueue, uiStoryRead, uiStoryWrite } from '../../src/ui/storyText.js';
import { uiStoryBook, uiStoryPick, uiStoryTimes } from '../../src/ui/story.js';

const pages = Object.entries(UI_STORY_CHAPTERS).flatMap(([id, list]) => list.map((page, i) => ({ id, i, ...page })));
const lines = pages.flatMap(page => page.lines.map(([who, text]) => ({ who, text, at: `${page.id}[${page.i}]` })));

test('길 위의 마을마다, 단계마다 출동 앞 이야기와 깬 뒤 이야기가 있다. 목록에 없는 토막은 없다', () => {
  assert.deepEqual(UI_STORY_STAGES.map(stage => stage.night), [...ROAD]);
  for (const { night, steps } of UI_STORY_STAGES) {
    assert.equal(steps.length, STAGE_STEPS.length, night);
    for (const { n, before, after } of steps) assert.ok(after.length > 0 && [before, ...after].every(id => UI_STORY_CHAPTERS[id]), `${night} ${n}단계`);
  }
  const used = UI_STORY_STAGES.flatMap(stage => stage.steps.flatMap(step => [step.before, ...step.after]));
  assert.equal(new Set(used).size, used.length, '한 토막은 한 자리에만');
  if (ROAD.includes('shore')) assert.deepEqual([...used].sort(), [...UI_STORY_IDS].sort());
});

test('대화다: 한 장에 두 사람 넘게 말하고, 말 하나는 두 줄 안(44자), 한 장은 네 마디까지', () => {
  for (const page of pages) {
    assert.ok(page.lines.length >= 2 && page.lines.length <= 4, `${page.id}[${page.i}] ${page.lines.length}마디`);
    assert.ok(new Set(page.lines.map(([who]) => who)).size >= 2, `${page.id}[${page.i}]은 한 사람만 말한다`);
  }
  assert.deepEqual(lines.filter(({ who }) => !UI_STORY_WHO[who]), []);
  assert.deepEqual(lines.filter(({ text }) => text.length > 44), []);
  // 안내문 말투(~합니다 · ~하세요)는 이야기에 쓰지 않는다: 네 사람은 서로 반말을 하는 사이다
  assert.deepEqual(lines.filter(({ text }) => /(니다|세요|어요|아요|해요)[.!?…]*$/.test(text)), []);
});

test('까닭 한 줄: 장마다 있고, "~습니다"로 끝나는 문장 둘까지. 한 문장은 폰에서 한 줄에 든다(26자)', () => {
  for (const { id, i, note } of pages) {
    const at = `${id}[${i}] ${note}`;
    const parts = note.split(/(?<=[.])\s+/);
    assert.ok(parts.length <= 2, at);
    for (const part of parts) assert.match(part, /니다\.$/, at);
    for (const line of note.split(/(?<=[.,])\s+/)) assert.ok(line.length <= 26, `${at}: "${line}" ${line.length}자`);
  }
});

test('까닭: 왜 보스와 싸우나 · 왜 배를 타나 · 왜 거북이 등대를 업고 가나를 마을의 첫 이야기가 말한다', () => {
  const notes = id => UI_STORY_CHAPTERS[id].map(page => page.note).join(' ');
  const talk = id => UI_STORY_CHAPTERS[id].flatMap(page => page.lines.map(line => line[1])).join(' ');
  assert.match(notes('intro'), /등대 불빛 안으로는 들어오지 못합니다.*장수풍뎅이가 등대를 들이받았습니다.*하나씩 삼켰습니다.*불을 되찾아야 등대가 켜집니다/);
  assert.match(notes('h1'), /여의주로 알고 삼켰습니다.*떠내려가고.*돌거북의 등에 서 있었습니다.*배를 타고 돌거북과 등대를 지킵니다/);
  assert.match(talk('h1'), /여의주를 삼키면 용이 되거든.*배를 타고 가서 건져야겠다.*빼앗긴 불을 찾으러 가는 거야/);
  assert.deepEqual(Object.keys(UI_STORY_MAIN).sort(), [...ROAD].sort(), '마을마다 첫 이야기가 있다');
});

test('말은 까닭을 읽은 뒤부터 차례로 뜨고, 한 장은 9초 안에 다 뜬다', () => {
  for (const page of pages) {
    const times = uiStoryTimes(page);
    times.forEach((at, i) => assert.ok(i === 0 ? at >= 0.8 && at < 3.5 : at - times[i - 1] >= 0.999, `${page.id}[${page.i}] ${times.map(t => t.toFixed(1))}`));
    assert.ok(times[times.length - 1] < 9, `${page.id}[${page.i}] ${times[times.length - 1].toFixed(1)}초`);
  }
});

test('장면마다 그림이 있다(storyArt.js)', () => {
  const art = ['storyArt', 'storyShoreArt'].map(name => readFileSync(new URL(`../../src/ui/${name}.js`, import.meta.url), 'utf8')).join('\n');
  const drawn = new Set([...art.matchAll(/^ {2}(\w+)\(g, w, h, t\) \{/gm)].map(m => m[1]));
  const still = [...art.matchAll(/_STILL = Object\.freeze\(\{([^}]*)\}/g)].map(m => m[1]).join(' ');
  for (const scene of new Set(pages.map(page => page.scene))) assert.ok(drawn.has(scene) && still.includes(`${scene}:`), scene);
});

test('여는 때: 처음 켰을 때, 새 단계로 처음 출동할 때, 처음 깼을 때 한 번씩. 마을의 첫 이야기는 몇 단계로 들어가든 맨 먼저', () => {
  assert.deepEqual(uiStoryQueue('title', 0, {}), ['intro']);
  assert.deepEqual(uiStoryQueue('title', 0, { intro: true }), []);
  assert.deepEqual(uiStoryQueue('start', 1, { intro: true }), [], '1단계는 첫 이야기가 출동 앞이다');
  assert.deepEqual(uiStoryQueue('clear', 1, { intro: true }), ROAD.includes('shore') ? ['c1', 'h0'] : ['c1'], '과수원 1단계를 깨면 갯마을 등대가 꺼진다');
  assert.deepEqual(uiStoryQueue('clear', 5, {}), ['c5']);
  if (ROAD.includes('shore')) {
    assert.deepEqual(uiStoryQueue('start', 1, { intro: true, c1: true, h0: true }, 'shore'), ['h1']);
    assert.deepEqual(uiStoryQueue('start', 1, { intro: true }, 'shore'), ['h0', 'h1']);
    assert.deepEqual(uiStoryQueue('start', 3, { intro: true }, 'shore'), ['h0', 'h1', 'h3'], '예전 버전에서 1단계를 깬 사람도 배와 돌거북의 까닭부터 본다');
    assert.deepEqual(uiStoryQueue('start', 3, { h0: true, h1: true }, 'shore'), ['h3']);
    assert.deepEqual(uiStoryQueue('clear', 1, { h1: true }, 'shore'), ['k1']);
    assert.deepEqual(uiStoryQueue('start', 2, { intro: true }), ['s2']);
    assert.deepEqual(uiStoryQueue('start', 4, {}), ['intro', 's4']);
    assert.deepEqual(uiStoryQueue('clear', 5, {}, 'shore'), ['k5']);
  }
  for (const night of ROAD) for (const when of ['title', 'start', 'clear']) for (let n = 1; n <= 5; n++) assert.deepEqual(uiStoryQueue(when, n, uiStoryAll(), night), []);
});

test('본 토막은 프로필과 따로 저장되고, 망가진 저장은 안 본 것으로 읽는다. 목록에서는 본 토막만 이어서 나온다', () => {
  const box = new Map();
  const store = { getItem: key => box.get(key) ?? null, setItem: (key, value) => box.set(key, value) };
  assert.deepEqual(uiStoryRead(store), {});
  uiStoryWrite(store, { intro: true, c1: true, 없는것: true });
  assert.deepEqual(uiStoryRead(store), { intro: true, c1: true });
  assert.ok(box.has(UI_STORY_KEY));
  box.set(UI_STORY_KEY, '{');
  assert.deepEqual(uiStoryRead(store), {});
  // v0.40 이야기를 새로 썼다: 예전 열쇠로 본 것은 세지 않는다
  box.clear();
  box.set('afterlight-story-v5', JSON.stringify({ v: 3, seen: uiStoryAll() }));
  assert.deepEqual(uiStoryRead(store), {});
  assert.deepEqual(uiStoryPick('orchard', 1, { intro: true }), ['intro']);
  assert.deepEqual(uiStoryPick('orchard', 1, { intro: true, c1: true }), ['intro', 'c1']);
  assert.deepEqual(uiStoryPick('orchard', 3, { s3: true, c3: true }), ['s3', 'c3']);
  // 이미 깬 단계는 새 이야기를 아직 안 봤어도 목록에서 바로 볼 수 있다
  assert.deepEqual(uiStoryPick('shore', 2, {}, 2), ['h2', 'k2']);
  const open = (seen, best) => (uiStoryBook(seen, id => id, id => best[id] || 0).match(/data-story="/g) || []).length;
  assert.equal(open({}, {}), 0);
  assert.equal(open({ intro: true }, {}), 1);
  assert.equal(open({ intro: true }, { orchard: 2, shore: 1 }), 3);
});
