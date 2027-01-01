// v0.40 처음 겪는 공격의 안내 글(설계 docs/design/afterlight-v040-clear-eyes.md §3): 무엇이 오는지 작은 한 줄, 어떻게 하는지 큰 한 줄.
// 글은 core/guide.js의 표, 언제 뜨고 지는지는 guidePlay.js가 정한다. 보스 막대 바로 아래에 뜨고, 읽을 틈이 지나면 큰 줄만 작게 남는다.
export function createGuideBand(root) {
  const el = root.querySelector('#guide-band');
  const hud = root.querySelector('#hud');
  return {
    // view = { what, order, mark, first } | null
    show(view) {
      el.hidden = !view;
      hud.classList.toggle('guide-on', Boolean(view));
      if (!view) return;
      el.className = `guide-band tone-${view.mark === 'hit' ? 'hit' : view.mark ? 'go' : 'plain'}${view.first ? '' : ' small'}`;
      el.querySelector('.gb-what').textContent = view.what;
      el.querySelector('.gb-order').textContent = view.order;
      void el.offsetWidth; // 잇달아 떠도 들어오는 움직임을 다시 튼다
      el.classList.add('show');
    },
    // 다 읽었다: 큰 줄만 작게 남는다
    settle() {
      el.classList.add('small');
    },
  };
}
