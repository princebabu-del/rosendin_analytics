/* Edit layout: reorder and resize dashboard sections on a 12-column grid. */
const MIN_SPAN = 3;
const U = 4; // vertical grid unit (px); sections are placed and sized in whole units
const SPLIT = '.grid-2, .grid-3'; // top-level card rows are flattened so every card is its own section

// Layouts live in memory only, so a page reload (Cmd+R) always returns to the original layout.
try { Object.keys(localStorage).filter((k) => k.startsWith('bf-dashboard-layout')).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* ignore */ }

function collect(view) {
  const items = [];
  [...view.children].forEach((child) => {
    if (child.matches('dialog')) return;
    const kids = child.classList.contains('dash-view__main') ? [...child.children] : [child];
    kids.forEach((el) => {
      if (el.matches('dialog')) return;
      if (el.matches(SPLIT) && el.querySelector(':scope > .card')) {
        // width = what the page already gives these cards (the row's own column count, e.g. 2 columns in V1/V2, 3 in V3)
        const cols = getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length;
        const span = cols >= 2 && cols <= 4 ? 12 / cols : (el.matches('.grid-2') ? 6 : 4);
        el.classList.add('layout-flat');
        [...el.children].forEach((c) => items.push({ el: c, span, group: el, cssOrder: parseInt(getComputedStyle(c).order, 10) || 0 }));
      } else items.push({ el, span: 12 });
    });
  });
  // the page's own CSS can reorder cards inside a row: that is the default order
  for (let a = 0; a < items.length;) {
    let b = a + 1;
    while (b < items.length && items[b].group && items[b].group === items[a].group) b++;
    if (b - a > 1) items.splice(a, b - a, ...items.slice(a, b).sort((x, y) => x.cssOrder - y.cssOrder));
    a = b;
  }
  items.forEach((it, i) => {
    it.id = it.el.id || it.el.getAttribute('aria-labelledby') || it.el.getAttribute('aria-label') || `item-${i}`;
    it.el.classList.add('layout-item');
    it.el.dataset.layoutId = it.id;
  });
  return items;
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const shown = (i) => getComputedStyle(i.el).display !== 'none' && i.el.getClientRects().length > 0;
const GAP_Y = 16;

export function initLayoutEditor({ root, button, bar, doneBtn, resetBtn }) {
  // state.pos = { id: { col, row, span, rs } }: column, row (in U px units), width in columns, height in row units.
  // Every section sits at an explicit cell, so nothing reflows when another one moves (bento grid).
  const views = [...root.querySelectorAll('.dash-view')].map((view) => ({ view, key: view.id, items: collect(view), state: { pos: {} }, baseline: null }));
  const has = (v) => Object.keys(v.state.pos).length > 0;
  const sig = (v, pos) => v.items.map((i) => (pos[i.id] ? `${i.id}:${pos[i.id].col},${pos[i.id].row},${pos[i.id].span},${pos[i.id].rs}` : '')).join('|');
  let editing = false;

  const clearStyles = (v) => v.items.forEach((i) => { i.el.style.removeProperty('--span'); i.el.style.order = ''; i.el.style.gridColumn = ''; i.el.style.gridRow = ''; i.el.style.alignSelf = ''; i.el.style.minHeight = ''; });

  // The original arrangement, expressed on the 12 columns (the page's own row widths, order and row breaks).
  const applyDefault = (v) => {
    const seen = new Set();
    v.items.forEach((i, n) => {
      i.el.style.setProperty('--span', i.span);
      i.el.style.order = n;
      let start = '';
      if (i.group && shown(i) && !seen.has(i.group)) { seen.add(i.group); start = `1 / span ${i.span}`; } // a bare start column would drop the span
      i.el.style.gridColumn = start;
    });
  };
  const applyPos = (v) => v.items.forEach((i) => {
    const p = v.state.pos[i.id];
    if (!p) return;
    i.el.style.setProperty('--span', p.span);
    i.el.style.gridColumn = `${p.col} / span ${p.span}`;
    i.el.style.gridRow = `${p.row} / span ${p.rs}`;
    // each section keeps exactly the height it had; it only grows if its content needs more at a narrower width
    if (v.heights && v.heights[i.id]) { i.el.style.minHeight = `${v.heights[i.id]}px`; i.el.style.alignSelf = 'start'; }
  });
  const apply = (v) => {
    const on = editing || has(v);
    v.view.classList.toggle('layout-grid', on);
    v.view.classList.toggle('layout-bento', on && has(v));
    clearStyles(v);
    if (on) (has(v) ? applyPos : applyDefault)(v);
  };

  const geometry = (v) => {
    const vr = v.view.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(v.view).columnGap) || 16;
    const col = (vr.width - gap * 11) / 12;
    return { vr, gap, col, step: col + gap };
  };
  const measure = (v) => {
    const { vr, step, gap } = geometry(v);
    const vis = v.items.filter(shown);
    const pos = {};
    v.heights = {};
    const placed = [];
    [...vis].sort((a, b) => a.el.getBoundingClientRect().top - b.el.getBoundingClientRect().top).forEach((i) => {
      const r = i.el.getBoundingClientRect();
      v.heights[i.id] = r.height;
      const q = {
        col: Math.max(1, Math.min(12, Math.round((r.left - vr.left) / step) + 1)),
        row: Math.max(1, Math.round((r.top - vr.top) / U) + 1),
        span: Math.max(1, Math.min(12, Math.round((r.width + gap) / step))),
        rs: Math.max(1, Math.ceil((r.height + GAP_Y - 0.01) / U)),
      };
      // rounding must never make two stacked sections overlap: nudge down to just below whatever is above
      placed.forEach((o) => { if (q.col < o.col + o.span && o.col < q.col + q.span && q.row < o.row + o.rs && o.row < q.row + q.rs) q.row = o.row + o.rs; });
      placed.push(q);
      pos[i.id] = q;
    });
    return pos;
  };
  // Freeze the current look into explicit cells, so entering edit mode changes nothing.
  const prepare = (v) => {
    if (!v.baseline) {
      const had = v.state.pos;
      v.state.pos = {};
      v.view.classList.add('layout-grid');
      v.view.classList.remove('layout-bento');
      clearStyles(v); applyDefault(v);
      const m = measure(v);
      if (Object.keys(m).length) v.baseline = m;
      v.state.pos = had;
      apply(v);
    }
    if (v.baseline && !has(v)) { v.state.pos = clone(v.baseline); apply(v); }
  };

  const activeView = () => views.find((v) => !v.view.hidden) || views[0];
  const visible = (v) => v.items.filter((i) => i.el.offsetParent !== null || i.el.getClientRects().length);

  let snapshot = null;
  const setEditing = (on, keep = true) => {
    if (on) snapshot = views.map((v) => clone(v.state.pos));
    else if (!keep && snapshot) views.forEach((v, n) => { v.state.pos = snapshot[n]; }); // Esc: discard changes
    editing = on;
    if (!on) {
      setCursor(null, '');
      if (keep) views.forEach((v) => { if (v.baseline && sig(v, v.state.pos) === sig(v, v.baseline)) v.state.pos = {}; }); // untouched = original
    }
    views.forEach(apply);
    if (on) prepare(activeView());
    root.classList.toggle('is-editing-layout', on);
    button.setAttribute('aria-pressed', String(on));
    bar.hidden = !on;
  };
  button.addEventListener('click', () => setEditing(!editing));
  doneBtn.addEventListener('click', () => setEditing(false));
  resetBtn.addEventListener('click', () => setEditing(false, false)); // Cancel: discard this session's changes and leave edit mode
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && editing) setEditing(false, false); });

  /* Pointer: edges resize (corners both ways), anywhere else drags */
  const EDGE = 14;
  const setCursor = (it, c) => { views.forEach((v) => v.items.forEach((i) => { i.el.style.cursor = i === it ? c : ''; })); };
  const hit = (e) => {
    const v = activeView();
    const it = visible(v).find((i) => { const r = i.el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; });
    if (!it) return null;
    const r = it.el.getBoundingClientRect();
    const x = e.clientX >= r.right - EDGE ? 'right' : (e.clientX <= r.left + EDGE ? 'left' : null);
    return { v, it, x };
  };
  const cursorFor = (h) => (!h ? '' : (h.x ? 'ew-resize' : 'grab'));

  root.addEventListener('pointermove', (e) => {
    if (!editing || drag) return;
    const h = hit(e);
    setCursor(h && h.it, cursorFor(h));
  });

  let drag = null;
  root.addEventListener('pointerdown', (e) => {
    if (!editing || e.button !== 0) return;
    const h = hit(e);
    if (!h) return;
    e.preventDefault();
    prepare(h.v);
    if (!h.v.state.pos[h.it.id]) return;
    const r = h.it.el.getBoundingClientRect();
    const resize = !!h.x;
    drag = { ...h, resize, dx: e.clientX - r.left, dy: e.clientY - r.top };
    h.it.el.classList.add(resize ? 'is-resizing' : 'is-dragging');
    setCursor(h.it, resize ? cursorFor(h) : 'grabbing');
    document.body.style.userSelect = 'none';
  });

  const clash = (v, it, c) => visible(v).some((o) => {
    const q = v.state.pos[o.id];
    return o !== it && q && c.col < q.col + q.span && q.col < c.col + c.span && c.row < q.row + q.rs && q.row < c.row + c.rs;
  });
  const overlaps = (a, b) => a.col < b.col + b.span && b.col < a.col + a.span && a.row < b.row + b.rs && b.row < a.row + a.rs;
  const pushDown = (v, q0, it0) => {
    const queue = [[q0, it0]];
    while (queue.length) {
      const [q, it] = queue.shift();
      visible(v).forEach((o) => {
        const r = v.state.pos[o.id];
        if (o !== it && r && overlaps(q, r)) { r.row = q.row + q.rs; queue.push([r, o]); }
      });
    }
  };
  // rows a section needs at its current width: its original height, or more if the content wraps
  const needRs = (v, it) => {
    it.el.style.alignSelf = 'start';
    const h = it.el.getBoundingClientRect().height;
    return Math.max(1, Math.ceil((h + GAP_Y - 0.01) / U));
  };

  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const { v, it } = drag;
    const p = v.state.pos[it.id];
    const { vr, step, gap } = geometry(v);
    const c = { ...p };
    if (drag.resize) {
      const endCol = p.col + p.span;
      // a section can declare a minimum width in px (data-layout-min), e.g. the metric cards stop at their 3-up layout
      const minSpan = Math.max(MIN_SPAN, Math.ceil(((+it.el.dataset.layoutMin || 0) + gap) / step));
      if (drag.x === 'right') c.span = Math.max(minSpan, Math.min(13 - p.col, Math.round((e.clientX - vr.left + gap) / step) + 1 - p.col));
      else { c.col = Math.max(1, Math.min(endCol - minSpan, Math.round((e.clientX - vr.left) / step) + 1)); c.span = endCol - c.col; }
      // stop at the neighbours: shrink back toward the fixed edge until nothing overlaps
      while (clash(v, it, c)) {
        if (drag.x === 'right' && c.span > minSpan) c.span--;
        else if (drag.x === 'left' && c.col < endCol - minSpan) { c.col++; c.span--; }
        else return;
      }
      if (c.col === p.col && c.span === p.span) return;
      Object.assign(p, c); apply(v);
      const rs = needRs(v, it); // the content may reflow (e.g. 6 metric cards -> 3 per row) and need more or fewer rows
      if (rs !== p.rs) { p.rs = rs; pushDown(v, p, it); } // sections below make room instead of being overlapped
      apply(v);
      return;
    }
    c.col = Math.max(1, Math.min(13 - p.span, Math.round((e.clientX - drag.dx - vr.left) / step) + 1));
    c.row = Math.max(1, Math.round((e.clientY - drag.dy - vr.top) / U) + 1);
    // dropped onto another section: sit just below it
    for (let n = 0; n < 30 && clash(v, it, c); n++) {
      c.row = Math.max(...visible(v).map((o) => {
        const q = v.state.pos[o.id];
        return o !== it && q && c.col < q.col + q.span && q.col < c.col + c.span && c.row < q.row + q.rs && q.row < c.row + c.rs ? q.row + q.rs : 0;
      }));
    }
    if (clash(v, it, c)) return;
    if (c.col !== p.col || c.row !== p.row) { p.col = c.col; p.row = c.row; apply(v); }
  });

  const end = () => {
    if (!drag) return;
    drag.it.el.classList.remove('is-dragging', 'is-resizing');
    drag = null;
    setCursor(null, '');
    document.body.style.userSelect = '';
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
}
