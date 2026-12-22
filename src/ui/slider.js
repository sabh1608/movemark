// Before/after comparison slider. Drag anywhere on the picture, or use the arrow keys.
export function sliderHTML({ before, after, ratio = '4 / 3', pos = 50, className = '', name = 'Compare move-in and move-out' }) {
  return `
    <div class="slider ${className}" style="--pos:${pos}%;aspect-ratio:${ratio}">
      <div class="slider-layer">${after}</div>
      <div class="slider-layer slider-before">${before}</div>
      <span class="slider-tag left">Move-in</span>
      <span class="slider-tag right">Move-out</span>
      <div class="slider-line" aria-hidden="true"><i><svg viewBox="0 0 24 24"><path d="m9 7-5 5 5 5M15 7l5 5-5 5"/></svg></i></div>
      <input type="range" min="0" max="100" value="${pos}" aria-label="${name}">
    </div>`;
}

export function bindSliders(root) {
  root.querySelectorAll('.slider:not([data-bound])').forEach((el) => {
    el.dataset.bound = '1';
    const input = el.querySelector('input');
    const set = (v) => {
      const p = Math.max(0, Math.min(100, v));
      el.style.setProperty('--pos', `${p}%`);
      input.value = p;
    };
    const fromEvent = (e) => {
      const r = el.getBoundingClientRect();
      set(((e.clientX - r.left) / r.width) * 100);
    };
    input.addEventListener('input', () => set(+input.value));
    el.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      el.classList.remove('intro');
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
      fromEvent(e);
    });
    el.addEventListener('pointermove', (e) => el.classList.contains('dragging') && fromEvent(e));
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => el.classList.remove('dragging'));
  });
}
