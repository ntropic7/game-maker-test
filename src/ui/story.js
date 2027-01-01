// 이야기 창: 위에 장면 그림, 그 아래 까닭 한 줄, 그 아래에 말풍선이 하나씩 뜬다(글 storyText.js, 그림 storyArt.js, 설계 docs/design/afterlight-v031-impact.md §9)
// v0.31(오너 테스트 #10): 한 사람이 설명하던 글 대신 네 사람이 주고받는 말. 말은 차례로 뜨고, 누르면 그 장의 말이 다 나온 뒤 다음 장으로 간다.
// 여는 때는 main.js가 정한다: 처음 켰을 때 · 2~5단계로 처음 출동할 때 · 단계를 처음 깼을 때 · 시작 화면 "이야기" 목록에서 고를 때
import { NIGHTS, STAGE_STEPS } from '../core/config.js';
import { faceSvg, icon } from './icons.js';
import { US_STILL, uiStoryDraw } from './storyArt.js';
import { UI_STORY_CHAPTERS, UI_STORY_LABEL, UI_STORY_MAIN, UI_STORY_STAGES, UI_STORY_WHO } from './storyText.js';

const usEsc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
// 줄은 문장이 끝나는 데서 바뀐다(말 한가운데에서 끊기지 않게)
const usBreak = (text, at) => text.split(at).map(part => `<span>${usEsc(part)}</span>`).join(' ');
const usNote = text => usBreak(text, /(?<=[.,])\s+/);
const usWords = text => usBreak(text, /(?<=[.!?…])\s+/);
const usStepName = n => UI_STORY_LABEL.step.replace('{n}', String(n)).replace('{name}', STAGE_STEPS[n - 1].name);
// 말이 뜨는 때(초): 첫 말은 까닭 한 줄을 읽을 만큼 뒤, 그다음부터는 적어 둔 때가 없으면 앞 말을 읽을 만큼 뒤
export function uiStoryTimes({ note = '', lines }) {
  let at = note ? 0.5 + note.length * 0.03 : 0.35;
  return lines.map(([, , given], i) => {
    if (given !== undefined) at = given;
    else if (i) at += Math.max(1, 0.6 + lines[i - 1][1].length * 0.055);
    return at;
  });
}
// 말풍선이 붙는 쪽: 말하는 사람이 바뀔 때마다 반대쪽(같은 사람이 이어 말하면 그대로)
function usSides(lines) {
  let side = 1;
  return lines.map(([who], i) => {
    if (i && lines[i - 1][0] !== who) side = -side;
    return side > 0 ? 'left' : 'right';
  });
}

function usPageMarkup(pages, index, mode) {
  const page = pages[index];
  const last = index >= pages.length - 1;
  const next = !last || mode === 'clear' ? UI_STORY_LABEL.next : mode === 'first' || mode === 'start' ? UI_STORY_LABEL.start : UI_STORY_LABEL.close;
  const sides = usSides(page.lines);
  const step = /^([sh])([1-5])$/.exec(page.chapter);
  // 마을의 첫 이야기(UI_STORY_MAIN)는 몇 단계로 들어가든 나오므로 마을 이름만 적는다
  const tag = step && `${NIGHTS[step[1] === 's' ? 'orchard' : 'shore'].short}${Object.values(UI_STORY_MAIN).some(list => list.includes(page.chapter)) ? '' : ` ${step[2]}단계`}`;
  return `<div class="story-card" role="document">
      <div class="story-stage"><canvas class="story-art" id="story-art" aria-hidden="true"></canvas>${tag ? `<span class="story-tag">${usEsc(tag)}</span>` : ''}</div>
      <div class="story-note"><p>${usNote(page.note)}</p></div>
      <div class="story-talk" id="story-text">${page.lines.map(([who, text], i) => `
        <p class="story-line ${sides[i]} who-${who}"><span class="story-face" aria-hidden="true">${faceSvg(who)}</span><span class="story-say"><b class="story-who">${usEsc(UI_STORY_WHO[who])}</b><span class="story-words">${usWords(text)}</span></span></p>`).join('')}
      </div>
      <div class="story-foot">
        <button class="ghost story-skip" id="story-skip" type="button"${last ? ' hidden' : ''}>${usEsc(UI_STORY_LABEL.skip)}</button>
        <span class="story-dots" aria-hidden="true">${pages.length > 1 ? pages.map((_, i) => `<i class="${i === index ? 'on' : ''}"></i>`).join('') : ''}</span>
        <button class="primary story-next" id="story-next" type="button">${usEsc(next)}</button>
      </div>
    </div>`;
}

// 캔버스를 보이는 크기에 맞추고 장면을 그린다
function usPaint(canvas, scene, t) {
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const px = Math.min(2, globalThis.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * px) || canvas.height !== Math.round(h * px)) {
    canvas.width = Math.round(w * px);
    canvas.height = Math.round(h * px);
  }
  const g = canvas.getContext('2d');
  if (!g) return;
  g.setTransform(px, 0, 0, px, 0, 0);
  uiStoryDraw(g, w, h, scene, t);
}

// 토막들을 이어서 보인다. mode = 'first'(처음 켰을 때, 끝 단추 "출동") | 'start'(출동 앞, 끝 단추 "출동") | 'clear'(깬 뒤, 결과 앞) | 'auto' · 'replay'(끝 단추 "닫기").
// onDone(finished: 끝 단추까지 갔나)은 닫힐 때 한 번. sound(who)는 말이 하나 뜰 때마다. 돌려주는 함수로 밖에서 닫는다(테스트 · 화면 바뀜)
export function uiOpenStory(host, { chapters = ['intro'], mode = 'replay', onDone = null, sound = null, reducedMotion = false } = {}) {
  const pages = chapters.flatMap(id => (UI_STORY_CHAPTERS[id] || []).map(page => ({ ...page, chapter: id })));
  const sheet = document.createElement('section');
  sheet.className = 'story-sheet';
  sheet.id = 'story';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  host.appendChild(sheet);
  let index = 0;
  let raf = 0;
  let closed = false;
  let shown = 0; // 이 장에서 뜬 말의 수
  let times = [];
  let t0 = performance.now(); // 장을 넘길 때마다 처음부터(그림과 말이 같은 시계로 흐른다)
  const reveal = (count, quiet = false) => {
    const lines = sheet.querySelectorAll('.story-line');
    while (shown < count && shown < lines.length) {
      lines[shown].classList.add('on');
      if (!quiet && sound) sound(pages[index].lines[shown][0]);
      shown += 1;
    }
    sheet.classList.toggle('ready', shown >= lines.length);
  };
  const paint = () => {
    const canvas = sheet.querySelector('#story-art');
    if (!canvas) return;
    const t = (performance.now() - t0) / 1000;
    if (!reducedMotion) reveal(times.filter(at => at <= t).length);
    usPaint(canvas, pages[index].scene, reducedMotion ? US_STILL[pages[index].scene] : t);
  };
  const loop = () => {
    if (closed) return;
    paint();
    if (!reducedMotion) raf = requestAnimationFrame(loop);
  };
  const close = (finished = false) => {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf);
    removeEventListener('keydown', onKey, true);
    sheet.remove();
    if (onDone) onDone(finished);
  };
  const advance = () => {
    if (shown < pages[index].lines.length) { // 아직 말이 남았으면 먼저 다 보인다
      reveal(Infinity, true);
      return;
    }
    if (index >= pages.length - 1) {
      close(true);
      return;
    }
    index += 1;
    render();
  };
  const onKey = event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(false);
    } else if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopPropagation();
      advance();
    }
  };
  function render() {
    shown = 0;
    times = uiStoryTimes(pages[index]);
    t0 = performance.now();
    sheet.classList.remove('ready');
    sheet.setAttribute('aria-label', UI_STORY_LABEL.aria.replace('{i}', String(index + 1)).replace('{n}', String(pages.length)));
    sheet.innerHTML = usPageMarkup(pages, index, mode);
    sheet.querySelector('#story-next').addEventListener('click', event => { event.stopPropagation(); advance(); });
    sheet.querySelector('#story-skip').addEventListener('click', event => { event.stopPropagation(); close(false); });
    // 그림이나 말풍선을 눌러도 넘어간다(엄지 하나)
    sheet.querySelector('#story-art').addEventListener('click', advance);
    sheet.querySelector('.story-note').addEventListener('click', advance);
    sheet.querySelector('#story-text').addEventListener('click', advance);
    if (reducedMotion) reveal(Infinity, true);
    paint();
    sheet.querySelector('#story-next').focus({ preventScroll: true });
  }
  addEventListener('keydown', onKey, true);
  render();
  raf = requestAnimationFrame(loop);
  return close;
}

// ── 이야기 목록(시작 화면 "이야기"): 마을마다 묶고 단계마다 한 줄. 아직 못 본 단계는 잠겨 있다 ──
// best(night) = 그 마을에서 깬 가장 높은 단계. 이야기를 새로 쓴 뒤에도(열쇠가 바뀐다) 이미 깬 단계는 바로 볼 수 있다
export function uiStoryBook(seen, nightName, best = () => 0) {
  return UI_STORY_STAGES.map(stage => {
    const rows = stage.steps.map(({ n, before }) => (seen[before] || n <= best(stage.night)
      ? `<button class="stb-row" type="button" data-night="${stage.night}" data-story="${n}"><canvas class="stb-art" data-scene="${UI_STORY_CHAPTERS[before][UI_STORY_CHAPTERS[before].length - 1].scene}" aria-hidden="true"></canvas><b>${usEsc(usStepName(n))}</b></button>`
      : `<div class="stb-row locked"><i class="stb-art" aria-hidden="true">${icon('lock')}</i><span><b>${usEsc(usStepName(n))}</b><small>${usEsc(UI_STORY_LABEL.locked.replace('{n}', String(n)))}</small></span></div>`)).join('');
    return `<section class="stb-stage"><h3>${usEsc(nightName(stage.night))}</h3>${rows}</section>`;
  }).join('');
}
export function uiStoryBookPaint(host) {
  host.querySelectorAll('canvas[data-scene]').forEach(canvas => usPaint(canvas, canvas.dataset.scene, US_STILL[canvas.dataset.scene]));
}
// 목록에서 고른 단계의 토막들: 출동 앞 이야기와, 이미 봤거나 깼으면 깬 뒤 이야기까지
export function uiStoryPick(night, n, seen, best = 0) {
  const row = UI_STORY_STAGES.find(stage => stage.night === night).steps[n - 1];
  return [row.before, ...row.after].filter(id => seen[id] || n <= best);
}
