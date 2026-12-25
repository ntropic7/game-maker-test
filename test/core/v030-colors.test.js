// v0.30 화면에서 내 것과 적 것이 색으로 갈린다(오너 테스트 #9 "내이펙트 몬스터이펙트가 좀 햇갈리는것도 있고").
// 적의 공격 표시는 언제나 빨강, 내 이펙트에는 그 빨강을 쓰지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VX_FOE, vxIsFoe } from '../../src/render/vfxArt.js';

const read = name => readFileSync(new URL(`../../src/render/${name}.js`, import.meta.url), 'utf8');
const MINE = ['toolFx', 'toolArt', 'evoFx', 'evoArt', 'formFx', 'arsenalFx', 'threadFx', 'emberFx', 'emberArt', 'legendFx'];

test('적의 공격 표시 색은 빨강으로 읽힌다', () => {
  assert.ok(vxIsFoe(VX_FOE.line));
  assert.ok(vxIsFoe('foe'));
  for (const name of ['gold', 'fire', 'mint', '#ffcf6a', '#5fe0f0', '#9be15a']) assert.ok(!vxIsFoe(name), name);
});

test('내 이펙트(무기 · 진화 · 불씨 능력)의 터짐과 고리에는 적의 빨강을 쓰지 않는다', () => {
  let seen = 0;
  for (const file of MINE) {
    for (const [, color] of read(file).matchAll(/color: '(#[0-9a-f]{6})'/gi)) {
      seen++;
      assert.ok(!vxIsFoe(color), `${file}.js ${color}`);
    }
  }
  assert.ok(seen > 20, `살펴본 색 ${seen}`);
});

test('적의 공격을 그리는 곳은 모두 같은 빨강(VX_FOE)을 쓴다', () => {
  for (const file of ['renderer', 'bestiaryFx', 'nightBeasts', 'heronArt']) assert.match(read(file), /VX_FOE\.(line|fill|ink|arrow)/, file);
});
