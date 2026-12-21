/* Shared UI helpers: icons, escaping, charts, toast, layout chrome. */

import { employees } from './data.js';
import { credentialCatalog } from './credentialCatalog.js';
import { isV1, isV1V2, renderVersionSwitcher } from './version.js';
import './dropdown.js'; // enhances rows-per-page selects

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Gray initials avatar + name, e.g. "Tony Hamilton" → TH. */
export const personCell = (name) => {
  const initials = String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return `<span class="person"><span class="avatar-initials" aria-hidden="true">${esc(initials)}</span>${esc(name)}</span>`;
};
export const fmt = (n, d = 0) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

/* ----------------------------------------------------------------- Icons
   Untitled UI–style line icons (same family the Figma file uses). */
const svg = (paths, cls = 'icon') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/* AI gradient (blue → pink) shared by every sparkle icon via stroke="url(#ai-grad)". */
if (typeof document !== 'undefined' && !document.getElementById('ai-grad')) {
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defs.setAttribute('aria-hidden', 'true');
  defs.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
  defs.innerHTML = '<defs><linearGradient id="ai-grad" gradientUnits="userSpaceOnUse" x1="3" y1="3" x2="21" y2="21">'
    + '<stop offset="0" stop-color="#2970ff"/><stop offset="1" stop-color="#da32f3"/></linearGradient></defs>';
  (document.body ?? document.documentElement).prepend(defs);
}

export const icon = {
  sparkle: (c) => svg('<path d="M10 3 11.8 8.2 17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8L10 3Z"/><path d="M18 14l.9 2.1L21 17l-2.1.9L18 20l-.9-2.1L15 17l2.1-.9L18 14Z"/>', `${c} icon--ai`),
  search: (c) => svg('<circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/>', c),
  bell: (c) => svg('<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>', c),
  // Untitled UI "bell-ringing-01" (Figma 21652:145846): reminder action in tables.
  bellRinging: (c) => svg('<path d="M9.35 21a3 3 0 0 0 5.3 0"/><path d="M18 8.4c0-1.6-.63-3.12-1.76-4.24A6 6 0 0 0 6 8.4c0 3.13-.78 5.18-1.64 6.57-.73 1.17-1.1 1.76-1.08 1.92.01.18.05.25.2.36.13.1.72.1 1.91.1h13.22c1.19 0 1.78 0 1.91-.1.15-.11.19-.18.2-.36.02-.16-.35-.75-1.08-1.92C18.78 13.58 18 11.53 18 8.4Z"/><path d="M2.21 5.61A6 6 0 0 1 5.05 2.1M21.8 5.61a6 6 0 0 0-2.85-3.51"/>', c),
  download: (c) => svg('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>', c),
  bank: (c) => svg('<path d="M3 21h18"/><path d="M5 21V10m4 11V10m6 11V10m4 11V10"/><path d="m12 3 9 5H3l9-5Z"/>', c),
  tool: (c) => svg('<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z"/>', c),
  file: (c) => svg('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h5"/>', c),
  award: (c) => svg('<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>', c),
  idCard: (c) => svg('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.3 1.7-2 3-2s2.4.7 3 2"/><path d="M15 10h3M15 14h3"/>', c),
  x: (c) => svg('<path d="M18 6 6 18M6 6l12 12"/>', c),
  calendar: (c) => svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', c),
  check: (c) => svg('<path d="M20 6 9 17l-5-5"/>', c),
  checkCircle: (c) => svg('<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="M22 4 12 14.01l-3-3"/>', c),
  arrowLeft: (c) => svg('<path d="M19 12H5M12 19l-7-7 7-7"/>', c),
  arrowRight: (c) => svg('<path d="M5 12h14M12 5l7 7-7 7"/>', c),
  info: (c) => svg('<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>', c),
  image: (c) => svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>', c),
  printer: (c) => svg('<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>', c),
  sort: (c) => svg('<path d="M12 5v14M19 12l-7 7-7-7"/>', c),
  eye: (c) => svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', c),
  history: (c) => svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>', c),
  clock: (c) => svg('<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', c),
  arrowUp: (c) => svg('<path d="M12 19V5M5 12l7-7 7 7"/>', c),
  send: (c) => svg('<path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7Z"/>', c),
  trash: (c) => svg('<path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', c),
  plus: (c) => svg('<path d="M12 5v14M5 12h14"/>', c),
  arrowUpRight: (c) => svg('<path d="M7 17 17 7M7 7h10v10"/>', c),
  arrowDownRight: (c) => svg('<path d="M7 7l10 10M17 7v10H7"/>', c),
  hourglass: (c) => svg('<path d="M6 2h12M6 22h12"/><path d="M7 2v4a5 5 0 0 0 5 5 5 5 0 0 0 5-5V2M7 22v-4a5 5 0 0 1 5-5 5 5 0 0 1 5 5v4"/>', c),
  circle: (c) => svg('<circle cx="12" cy="12" r="9"/>', c),
  columns: (c) => svg('<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>', c),
  home: (c) => svg('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9"/>', c),
  chevronRight: (c) => svg('<path d="m9 18 6-6-6-6"/>', c),
  filter: (c) => svg('<path d="M22 3H2l8 9.46V19l4 2v-8.54L22 3Z"/>', c),
  dotsVertical: (c) => svg('<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>', c),
  refresh: (c) => svg('<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5M3 21v-5h5"/>', c),
  edit: (c) => svg('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5Z"/>', c),
  chevronDown: (c) => svg('<path d="m6 9 6 6 6-6"/>', c),
  grip: (c) => svg('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>', c),
  users: (c) => svg('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>', c),
  edit: (c) => svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>', c),
};

/* ------------------------------------------------------------- Layout chrome
   Global nav + "Credential Management" sub header, matching the Figma frame. */
export function renderChrome({ root = '.', activeTab = 'compliance' } = {}) {
  // [label, hasDropdown] — order matches the product header (Performance intentionally omitted)
  const navItems = [
    ['Time', true], ['Expenses', false], ['Pay', true], ['Scheduler', true],
    ['Resources', true], ['Reports', false], ['Documents', true], ['HR', true],
    ['Learning', true], ['Forms', false],
  ];
  const nav = document.getElementById('global-nav');
  if (nav) {
    nav.innerHTML = `
      <div class="global-nav__inner">
        <div class="global-nav__left">
          <a class="logo" href="${root}/index.html" aria-label="Lumber home">
            <img class="logo__mark" src="${root}/assets/icons/logomark.svg" alt="" />
            <img class="logo__type" src="${root}/assets/icons/logotype.svg" alt="Lumber" />
          </a>
          <ul class="nav-list" role="list" aria-label="Main navigation">
            ${navItems.map(([n, hasMenu]) => `
              <li><a class="nav-item" href="#" ${n === 'HR' ? 'aria-current="page"' : ''}>${n}${hasMenu ? `
                <img src="${root}/assets/icons/nav-chevron-down.svg" alt="" />` : ''}</a></li>`).join('')}
          </ul>
        </div>
        <div class="global-nav__right">
          <button class="nav-icon-btn nav-icon-btn--badged" type="button" aria-label="Notifications, 15 unread">
            <img src="${root}/assets/icons/bell.svg" alt="" />
            <span class="nav-icon-btn__count">15</span>
          </button>
          <button class="nav-icon-btn" type="button" aria-label="Settings"><img src="${root}/assets/icons/settings.svg" alt="" /></button>
        </div>
      </div>`;
  }

  renderVersionSwitcher();

  const sub = document.getElementById('sub-header');
  if (sub) {
    const tabs = [
      { id: 'employee', label: 'Employee', count: employees.length, href: `${root}/pages/employee.html` },
      { id: 'credential', label: 'Credential', count: credentialCatalog.length, href: `${root}/pages/credential.html` },
      { id: 'compliance', label: isV1V2 ? 'BuilderFax Insights' : 'Compliance &amp; Insights', href: `${root}/index.html` },
    ];
    if (isV1) tabs.unshift(tabs.pop()); // V1: BuilderFax Insights is the first tab
    sub.innerHTML = `
      <div class="sub-header__row">
        <h1 class="page-title">Credential Management</h1>
      </div>
      <nav class="tabs" aria-label="Credential Management sections">
        ${tabs.map((t) => `
          <a class="tab" href="${t.href ?? '#'}" ${t.id === activeTab ? 'aria-current="page"' : ''}>
            ${t.label}
            ${t.count ? `<span class="badge">${t.count}</span>` : ''}
            ${t.isNew ? '<span class="badge badge--new">New</span>' : ''}
          </a>`).join('')}
      </nav>`;
    // Expose the pinned header height so in-page scrolls clear it (see scroll-padding-top)
    const setH = () => document.documentElement.style.setProperty('--sticky-header-h', `${Math.round(sub.getBoundingClientRect().height + (nav?.offsetHeight || 0))}px`);
    setH();
    if ('ResizeObserver' in window) new ResizeObserver(setH).observe(sub);
  }
}

/* --------------------------------------------------------------- Pagination
   "25 ▾ per page" + numbered pages. `root` is the path back to the site root. */
/** `total` (optional): adds "Showing N results" beside the page buttons and labels the select "Per page". */
export function paginationHtml(prefix, page, pages, perPage, options = [10, 25, 50], root = '.', { total, centered = false } = {}) {
  // First 3 and last 3 pages always show, plus the current page and its neighbours;
  // gaps between them collapse to "…" (a one-page gap shows that page instead).
  const EDGE = 3;
  const keep = new Set();
  for (let p = 1; p <= pages; p += 1) {
    if (p <= EDGE || p > pages - EDGE || Math.abs(p - page) <= 1) keep.add(p);
  }
  const nums = [];
  let prev = 0;
  [...keep].sort((a, b) => a - b).forEach((p) => {
    if (p - prev === 2) nums.push(prev + 1);
    else if (p - prev > 2) nums.push('…');
    nums.push(p);
    prev = p;
  });
  const perPageSelect = `
    <span class="select-wrap">
      <select class="select select--sm" id="${prefix}-per-page" aria-label="Rows per page">
        ${options.map((n) => `<option ${n === perPage ? 'selected' : ''}>${n}</option>`).join('')}
      </select>
      <img class="chev" src="${root}/assets/icons/chevron-down.svg" alt="" />
    </span>`;
  const pageNav = `
    <nav class="pages" aria-label="Pagination">
      <button class="page-btn" type="button" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page"><img src="${root}/assets/icons/chevron-left.svg" alt="" /></button>
      ${nums.map((p) => (p === '…' ? '<span class="page-btn" aria-hidden="true">…</span>'
        : `<button class="page-btn num" type="button" data-page="${p}" ${p === page ? 'aria-current="page"' : ''}>${p}</button>`)).join('')}
      <button class="page-btn" type="button" data-page="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page"><img src="${root}/assets/icons/chevron-right.svg" alt="" /></button>
    </nav>`;
  // V1 Employee Profiles footer: "Showing N results" on the left · [25] rows per page + pages on the right
  if (centered) {
    return `
    ${total == null ? '<span></span>' : `<span class="pagination__count" aria-live="polite">Showing ${Number(total).toLocaleString('en-US')} result${total === 1 ? '' : 's'}</span>`}
    <div class="pagination__end">
      <label class="per-page">${perPageSelect} rows per page</label>
      ${pageNav}
    </div>`;
  }
  return `
    <label class="per-page">
      <span class="select-wrap">
        <select class="select select--sm" id="${prefix}-per-page" aria-label="Rows per page">
          ${options.map((n) => `<option ${n === perPage ? 'selected' : ''}>${n}</option>`).join('')}
        </select>
        <img class="chev" src="${root}/assets/icons/chevron-down.svg" alt="" />
      </span>
      ${total == null ? 'per page' : 'Per page'}
    </label>
    ${total == null ? '' : `<div class="pagination__right"><span class="pagination__count" aria-live="polite">Showing ${Number(total).toLocaleString('en-US')} result${total === 1 ? '' : 's'}</span>`}
    <nav class="pages" aria-label="Pagination">
      <button class="page-btn" type="button" data-page="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page"><img src="${root}/assets/icons/chevron-left.svg" alt="" /></button>
      ${nums.map((p) => (p === '…' ? '<span class="page-btn" aria-hidden="true">…</span>'
        : `<button class="page-btn num" type="button" data-page="${p}" ${p === page ? 'aria-current="page"' : ''}>${p}</button>`)).join('')}
      <button class="page-btn" type="button" data-page="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page"><img src="${root}/assets/icons/chevron-right.svg" alt="" /></button>
    </nav>${total == null ? '' : '</div>'}`;
}

/* -------------------------------------------------------------------- Toast */
export function toast(message) {
  let region = document.querySelector('.toast-region');
  if (!region) {
    region = document.createElement('div');
    region.className = 'toast-region';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `${icon.checkCircle('icon')}<span>${esc(message)}</span>`;
  region.append(el);
  setTimeout(() => el.remove(), 3200);
}

/* ------------------------------------------------------------------- Charts */

/** Segments with a `key` are clickable (data-seg); `dim: true` fades a segment that isn't selected. */
const segAttrs = (s) => (s.key == null ? '' : `data-seg="${esc(s.key)}" class="donut__seg${s.dim ? ' is-dim' : ''}"`);

/** Donut built from SVG arcs. segments: [{label, value, color, key?, dim?}] */
export function donut(segments, { centerValue, centerLabel, size = 200, thickness = 30, hideCenter = false } = {}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  const r = size / 2;
  const ri = r - thickness;
  const gap = segments.filter((s) => s.value > 0).length > 1 ? 0.012 : 0;
  let angle = -Math.PI / 2;
  const pt = (rad, a) => [r + rad * Math.cos(a), r + rad * Math.sin(a)];
  const paths = segments.map((s) => {
    if (!total || !s.value) return '';
    const sweep = (s.value / total) * Math.PI * 2;
    if (sweep >= Math.PI * 2 - 1e-6) {
      return `<circle ${segAttrs(s)} cx="${r}" cy="${r}" r="${r - thickness / 2}" fill="none" stroke="${s.color}" stroke-width="${thickness}"><title>${esc(s.label)}: ${s.value}</title></circle>`;
    }
    const a0 = angle + gap;
    const a1 = angle + sweep - gap;
    angle += sweep;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = pt(r, a0); const [x1, y1] = pt(r, a1);
    const [x2, y2] = pt(ri, a1); const [x3, y3] = pt(ri, a0);
    return `<path ${segAttrs(s)} d="M${x0} ${y0} A${r} ${r} 0 ${large} 1 ${x1} ${y1} L${x2} ${y2} A${ri} ${ri} 0 ${large} 0 ${x3} ${y3} Z" fill="${s.color}"><title>${esc(s.label)}: ${s.value} (${Math.round((s.value / total) * 100)}%)</title></path>`;
  }).join('');
  const empty = total ? '' : `<circle cx="${r}" cy="${r}" r="${r - thickness / 2}" fill="none" stroke="var(--chart-track)" stroke-width="${thickness}"/>`;
  return `
    <div class="donut" style="width:${size}px;height:${size}px">
      <svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(segments.map((s) => `${s.label} ${s.value}`).join(', '))}">${empty}${paths}</svg>
      ${hideCenter ? '' : `<div class="donut__center"><strong class="num">${esc(centerValue ?? total)}</strong><span>${esc(centerLabel ?? '')}</span></div>`}
    </div>`;
}

/**
 * countFirst: the count is the main value with the share after it in parentheses, e.g. "45 (23%)".
 * Segments with a `key` render as buttons (data-seg) so the legend can filter like the donut.
 */
export function legend(segments, { countFirst = false, hidePct = false } = {}) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  const pct = (s) => Math.round((s.value / total) * 100);
  if (countFirst) {
    return `<div class="legend legend--count-first">${segments.map((s) => {
      const tag = s.key == null ? 'div' : 'button';
      const attrs = s.key == null ? '' : ` type="button" data-seg="${esc(s.key)}" aria-pressed="${!!s.active}"`;
      return `
    <${tag} class="legend__row${s.dim ? ' is-dim' : ''}"${attrs}>
      <span class="legend__swatch" style="background:${s.color}" aria-hidden="true"></span>
      <span class="legend__label">${esc(s.label)}</span>
      <span class="legend__count num">${fmt(s.value)}</span>
      ${hidePct ? '' : `<span class="legend__pct num">${pct(s)}%</span>`}
    </${tag}>`;
    }).join('')}</div>`;
  }
  return `<div class="legend">${segments.map((s) => `
    <div class="legend__row">
      <span class="legend__swatch" style="background:${s.color}" aria-hidden="true"></span>
      <span class="legend__label">${esc(s.label)}</span>
      ${hidePct ? '' : `<span class="legend__pct num">${Math.round((s.value / total) * 100)}%</span>`}
      <span class="legend__count num">${fmt(s.value)}</span>
    </div>`).join('')}</div>`;
}

/**
 * Empty state for a chart, table or card body: a title and a short explanation.
 * Used when the selected trade has no data for that section.
 */
export function emptyState({ title = 'No data yet', desc = 'Nothing to show for this trade yet.' } = {}) {
  return `<div class="empty-state" role="status">
    <p class="empty-state__title">${esc(title)}</p>
    ${desc ? `<p class="empty-state__desc">${esc(desc)}</p>` : ''}
  </div>`;
}

/** One-line note under a chart that is drawn at zero (fixed categories, no data yet). */
export const emptyNote = ({ desc = 'Nothing to show yet.' } = {}) => `<p class="empty-note" role="status">${esc(desc)}</p>`;

/** Horizontal bar list. rows: [{label, value}] */
export function bars(rows, { variant = '', max, suffix = '', decimals = 0, empty } = {}) {
  if (!rows.length) return emptyState(empty);
  const top = max ?? Math.max(...rows.map((r) => r.value), 1);
  return `<ul class="bars" role="list">${rows.map((r) => `
    <li class="bar" role="meter" aria-label="${esc(r.label)}" aria-valuemin="0" aria-valuemax="${top}" aria-valuenow="${r.value}" aria-valuetext="${fmt(r.value, decimals)}${suffix}">
      <span class="bar__label">${esc(r.label)}</span>
      <span class="bar__track"><span class="bar__fill ${variant ? `bar__fill--${variant}` : ''}" style="width:${(r.value / top) * 100}%"></span></span>
      <span class="bar__value num">${fmt(r.value, decimals)}${suffix}</span>
    </li>`).join('')}</ul>`;
}

/**
 * Vertical (optionally stacked) column chart — the Figma "Upcoming Expirations" chart.
 * rows: [{label, <seriesKey>: n}] · series: [{key, label, color}] (first = bottom of stack)
 */
export function columnChart(rows, series, { yLabel = '', xLabel = '', height = 220, unit = 'credentials' } = {}) {
  const totals = rows.map((r) => series.reduce((s, x) => s + (r[x.key] || 0), 0));
  const maxV = Math.max(...totals, 1);
  const step = maxV <= 8 ? 2 : maxV <= 20 ? 5 : maxV <= 40 ? 10 : maxV <= 100 ? 25 : 50;
  const top = Math.max(step * 2, Math.ceil(maxV / step) * step);
  const ticks = [];
  for (let v = 0; v <= top; v += step) ticks.push(v);
  const pct = (v) => (v / top) * 100;
  return `
    <div class="colchart">
      <div class="colchart__main">
        <div class="colchart__ylabel" aria-hidden="true"><span>${esc(yLabel)}</span></div>
        <div class="colchart__plot" style="height:${height}px">
          ${ticks.map((v) => `<div class="colchart__tick" style="bottom:${pct(v)}%"><span class="num">${v}</span></div>`).join('')}
          <div class="colchart__cols">
            ${rows.map((r, i) => `
              <div class="colchart__col" tabindex="0" aria-label="${esc(r.label)} ${esc(xLabel)}: ${totals[i]} ${unit} (${series.map((s) => `${s.label} ${r[s.key] || 0}`).join(', ')})">
                <div class="colchart__stack" style="height:${pct(totals[i])}%">
                  ${series.map((s) => (r[s.key] ? `<span style="flex:${r[s.key]};background:${s.color}"></span>` : '')).join('')}
                </div>
                <div class="colchart__tip" style="bottom:calc(${pct(totals[i])}% + 10px)">
                  <strong class="num">${totals[i]}</strong><small>${esc(unit.charAt(0).toUpperCase() + unit.slice(1))}</small>
                  ${series.length > 1 ? series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)} <b class="num">${r[s.key] || 0}</b></span>`).join('') : ''}
                </div>
              </div>`).join('')}
          </div>
        </div>
      </div>
      <div class="colchart__x">${rows.map((r) => `<span>${esc(r.label)}</span>`).join('')}</div>
      ${xLabel ? `<div class="colchart__xlabel">${esc(xLabel)}</div>` : ''}
      ${series.length > 1 ? `<div class="colchart__legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join('')}</div>` : ''}
    </div>`;
}

/** Inline progress bar (the "Compliance Score" cell style from Figma). */
export function progress(pct) {
  const color = pct >= 90 ? 'var(--success-500)' : pct >= 70 ? 'var(--warning-500)' : 'var(--error-500)';
  return `<div class="progress" role="progressbar" aria-label="Completion" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span class="progress__track"><span class="progress__fill" style="width:${pct}%;background:${color}"></span></span><span class="progress__value num">${pct}%</span></div>`;
}

/** Download rows as a CSV file (opens directly in Excel). */
export function downloadCsv(filename, header, rows) {
  const cell = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
  const blob = new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * Download several sheets as one Excel workbook (SpreadsheetML 2003, opens in Excel).
 * sheets: [{name, header: [..], rows: [[..], ..]}]
 */
export function downloadExcel(filename, sheets) {
  const x = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cell = (v, style = '') => {
    const type = typeof v === 'number' && Number.isFinite(v) ? 'Number' : 'String';
    return `<Cell${style ? ` ss:StyleID="${style}"` : ''}><Data ss:Type="${type}">${x(v)}</Data></Cell>`;
  };
  const used = new Set();
  const sheetName = (n) => {
    let base = String(n).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet';
    let name = base; let i = 2;
    while (used.has(name)) name = `${base.slice(0, 28)} ${i++}`;
    used.add(name);
    return name;
  };
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#F2F4F7" ss:Pattern="Solid"/></Style></Styles>
${sheets.map((sh) => `<Worksheet ss:Name="${x(sheetName(sh.name))}"><Table>
${sh.header.map(() => '<Column ss:Width="150"/>').join('')}
<Row>${sh.header.map((h) => cell(h, 'h')).join('')}</Row>
${sh.rows.map((r) => `<Row>${r.map((v) => cell(v)).join('')}</Row>`).join('\n')}
</Table></Worksheet>`).join('\n')}
</Workbook>`;
  const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
