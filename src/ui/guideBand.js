// v0.40 처음 겪는 공격의 안내 글(설계 docs/design/afterlight-v040-clear-eyes.md §3): 무엇이 오는지 작은 한 줄, 어떻게 하는지 큰 한 줄.
// 글은 core/guide.js의 표, 언제 뜨고 지는지는 guidePlay.js가 정한다. 읽는 동안은 위쪽 줄들이 비킨 자리에 크게 떠 공격하는 보스를 가리지 않고(guide-big),
// 읽을 틈이 지나면 큰 줄만 작게 남아 보스 막대 아래로 내려간다.
const GB_TIGHT = 0.8; // 긴 글은 여기까지만 줄인다(이보다 작으면 읽기 어렵다. 그래도 넘치면 두 줄)
export function createGuideBand(root) {
  const el = root.querySelector('#guide-band');
  const hud = root.querySelector('#hud');
  const order = el.querySelector('.gb-order');
  // 큰 줄이 한 줄에 들어가게 글씨를 맞춘다
  function fit() {
    el.style.setProperty('--fit', 1);
    order.style.whiteSpace = 'nowrap';
    const need = order.scrollWidth;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).paddingRight);
    const room = Math.min(hud.clientWidth - 20, 480) - pad;
    if (need > room && room > 0) el.style.setProperty('--fit', Math.max(GB_TIGHT, (room / need) * 0.985).toFixed(3));
    order.style.whiteSpace = '';
  }
  return {
    // view = { what, order, mark, first } | null
    show(view) {
      el.hidden = !view;
      hud.classList.toggle('guide-on', Boolean(view));
      hud.classList.toggle('guide-big', Boolean(view && view.first));
      if (!view) return;
      el.className = `guide-band tone-${view.mark === 'hit' ? 'hit' : view.mark ? 'go' : 'plain'}${view.first ? '' : ' small'}`;
      el.querySelector('.gb-what').textContent = view.what;
      order.textContent = view.order;
      fit();
      void el.offsetWidth; // 잇달아 떠도 들어오는 움직임을 다시 튼다
      el.classList.add('show');
    },
    // 다 읽었다: 큰 줄만 작게 남는다
    settle() {
      el.classList.add('small');
      hud.classList.remove('guide-big');
    },
  };
}
