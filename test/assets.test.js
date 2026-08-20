import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENES } from '../src/game.js';

const read = path => readFile(new URL(`../${path}`,import.meta.url));

test('세 구역 배경과 네 캐릭터 그림 및 한글 폰트가 배포 파일에 포함된다',async()=>{
  const decorByScene={'lantern-market':'birthday-confetti.svg','moon-fountain':'fountain-sparkle.svg','wind-alley':'alley-wind.svg'};
  assert.equal(new Set(SCENES.map(scene=>scene.background)).size,SCENES.length,'세 장면은 서로 다른 배경을 사용');
  for(const scene of SCENES){
    const png=await read(`assets/art/${scene.background}`);
    assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10],`${scene.id} 배경 PNG`);
    const decor=(await read(`assets/decor/${decorByScene[scene.id]}`)).toString('utf8');assert.match(decor,/<svg\b/);assert.doesNotMatch(decor,/<text\b/);
  }
  for(const name of ['pio','nuri','moa','resident-silhouette']){
    const svg=(await read(`assets/art/${name}.svg`)).toString('utf8');
    assert.match(svg,/<svg\b/);
    assert.doesNotMatch(svg,/<text\b/);
  }
  for(const weight of [400,800])assert.ok((await read(`assets/fonts/noto-sans-kr-${weight}.woff2`)).length>1000);
});

test('시작 문서는 직접 실행 번들과 더블클릭 안내를 함께 제공한다',async()=>{
  const html=(await read('index.html')).toString('utf8');
  assert.match(html,/defer src="\.\/src\/bundle\.js"/);
  assert.match(html,/npm run dev/);
  assert.match(html,/index\.html/);
  const bundle=(await read('src/bundle.js')).toString('utf8');
  assert.match(bundle,/자동 생성 파일입니다/);
  assert.match(bundle,/globalThis\.__momentMenders/);
});
