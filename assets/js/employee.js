/**
 * Credential Management → Employee tab (Figma node 9329:168599).
 *
 * Same 200 employees and company-assigned credentials as Compliance & Insights,
 * so the per-employee badges and compliance status add up to the dashboard's
 * Credential Health donut and 148 / 18 / 34 split.
 *
 * Deep links: ?project=<name> · ?trade=<id> · ?status=compliant,noncompliant,atrisk · ?q=<text>
 */
import {
  employees, assignedCredentials, HEALTH_STATUSES, COMPLIANCE_PROJECTS, TRADES, scoreStatus, tradeName,
} from './modules/data.js';
import { esc, renderChrome, toast, paginationHtml } from './modules/ui.js';
import { $, $$ } from './modules/utils.js';

const ROOT = '..';
const ICONS = `${ROOT}/assets/icons/employee`;
// CSS url() inside a custom property resolves against the stylesheet, so masks need absolute URLs.
const ICONS_ABS = new URL(`${ICONS}/`, location.href).href;

/* Credential Status badges, in Figma order. Labels come from the Credential Health statuses. */
const CRED_BADGES = [
  { key: 'incomplete', icon: 'hourglass-01', tone: 'neutral' },
  { key: 'verified', icon: 'check-circle-success', tone: 'success' },
  { key: 'valid', icon: 'placeholder-success', tone: 'success' },
  { key: 'verified-expiring', icon: 'check-circle-warning', tone: 'warning' },
  { key: 'valid-expiring', icon: 'placeholder-warning', tone: 'warning' },
  { key: 'expired', icon: 'x-error', tone: 'error' },
].map((b) => ({ ...b, label: HEALTH_STATUSES.find((s) => s.key === b.key).label }));

const COMPLIANCE_OPTIONS = [
  { key: 'compliant', label: 'Compliant' },
  { key: 'noncompliant', label: 'Non-compliant' },
  { key: 'atrisk', label: 'At Risk' },
];

const COLUMNS = [
  { id: 'check', width: 68 },
  { id: 'first', label: 'First Name', locked: true, width: 200 },
  { id: 'last', label: 'Last Name', width: 200 },
  { id: 'empId', label: 'Employee ID', width: 160 },
  { id: 'project', label: 'Project', width: 280 },
  { id: 'creds', label: 'Credential Status', width: 360 },
  { id: 'compliance', label: 'Compliance Status', width: 200 },
  { id: 'actions', width: 88 },
];
const COLS_KEY = 'emp-hidden-columns-v1';

/* ------------------------------------------------------------- Row model */
const credsByEmployee = new Map();
assignedCredentials.forEach((c) => {
  const counts = credsByEmployee.get(c.employeeId) ?? {};
  counts[c.status] = (counts[c.status] ?? 0) + 1;
  credsByEmployee.set(c.employeeId, counts);
});

const rows = employees.map((e, i) => {
  const [first, ...rest] = e.name.split(' ');
  // Some employees are staffed on more than one project ("Project Name +2" in Figma).
  const extraCount = (i * 13) % 7 === 0 ? 2 : (i * 13) % 7 === 3 ? 1 : 0;
  const others = [];
  for (let k = 1; others.length < extraCount; k += 1) {
    const p = COMPLIANCE_PROJECTS[(i * 5 + k * 3) % COMPLIANCE_PROJECTS.length];
    if (p !== e.project && !others.includes(p)) others.push(p);
  }
  return {
    id: e.id,
    first,
    last: rest.join(' '),
    empId: String(10000 + ((i * 7919) % 89999)),
    trade: e.trade,
    project: e.project,
    projects: [e.project, ...others],
    creds: credsByEmployee.get(e.id) ?? {},
    status: scoreStatus(e.score),
  };
}).sort((a, b) => a.first.localeCompare(b.first) || a.last.localeCompare(b.last));

/* ------------------------------------------------------------------ State */
const params = new URLSearchParams(location.search);
const state = {
  q: params.get('q') ?? '',
  statuses: new Set((params.get('status') ?? '').split(',').filter((s) => COMPLIANCE_OPTIONS.some((o) => o.key === s))),
  project: COMPLIANCE_PROJECTS.includes(params.get('project')) ? params.get('project') : '',
  trade: TRADES.some((t) => t.id === params.get('trade')) ? params.get('trade') : '',
  page: 1,
  perPage: 25,
  hidden: new Set(readHidden()),
  selected: new Set(),
};

function readHidden() {
  try { return JSON.parse(localStorage.getItem(COLS_KEY)) ?? []; } catch { return []; }
}
function saveHidden() {
  try { localStorage.setItem(COLS_KEY, JSON.stringify([...state.hidden])); } catch { /* storage unavailable */ }
}

function syncUrl() {
  const url = new URL(location.href);
  const set = (k, v) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k));
  set('q', state.q.trim());
  set('status', [...state.statuses].join(','));
  set('project', state.project);
  set('trade', state.trade);
  history.replaceState(null, '', url);
}

function filtered() {
  const q = state.q.trim().toLowerCase();
  return rows.filter((r) => (!state.statuses.size || state.statuses.has(r.status.key))
    && (!state.project || r.projects.includes(state.project))
    && (!state.trade || r.trade === state.trade)
    && (!q || `${r.first} ${r.last} ${r.empId} ${r.projects.join(' ')}`.toLowerCase().includes(q)));
}

/* ----------------------------------------------------------------- Render */
const visibleCols = () => COLUMNS.filter((c) => !state.hidden.has(c.id));

function renderHead() {
  const cols = visibleCols();
  $('#emp-table colgroup').innerHTML = cols.map((c) => `<col${c.width ? ` style="width:${c.width}px"` : ''} />`).join('');
  $('#emp-table thead tr').innerHTML = cols.map((c) => {
    if (c.id === 'check') return '<th scope="col" class="cell-check"><input class="check" type="checkbox" id="emp-all" aria-label="Select all employees on this page" /></th>';
    if (c.id === 'actions') return '<th scope="col"><span class="sr-only">Actions</span></th>';
    return `<th scope="col">${c.label}</th>`;
  }).join('');
}

const tip = (text) => `<span class="etip" role="tooltip">${esc(text)}<img src="${ICONS}/tooltip-arrow.svg" alt="" width="16" height="8.51471" /></span>`;

function credBadges(r) {
  const summary = CRED_BADGES.map((b) => `${r.creds[b.key] ?? 0} ${b.label}`).join(', ');
  return `<span class="cred-badges" aria-label="${esc(summary)}">${CRED_BADGES.map((b) => `
    <span class="cred-badge cred-badge--${b.tone}" aria-hidden="true">
      <span class="cred-badge__icon" style="--icon:url('${ICONS_ABS}${b.icon}.svg')"></span><span class="num">${r.creds[b.key] ?? 0}</span>${tip(b.label)}
    </span>`).join('')}</span>`;
}

function cell(col, r) {
  switch (col.id) {
    case 'check':
      return `<td class="cell-check"><input class="check" type="checkbox" data-select="${r.id}" ${state.selected.has(r.id) ? 'checked' : ''} aria-label="Select ${esc(`${r.first} ${r.last}`)}" /></td>`;
    case 'first':
      return `<td><span class="emp-name"><img class="emp-avatar" src="${ROOT}/assets/images/avatar.png" alt="" width="32" height="32" />${esc(r.first)}</span></td>`;
    case 'last': return `<td>${esc(r.last)}</td>`;
    case 'empId': return `<td class="num">${r.empId}</td>`;
    case 'project': {
      const more = r.projects.length - 1;
      return `<td><span class="emp-project"><span class="emp-project__name">${esc(r.project)}</span>${more ? `
        <span class="badge emp-more num" tabindex="0" aria-label="${more} more: ${esc(r.projects.slice(1).join(', '))}">+${more}${tip(r.projects.slice(1).join(' · '))}</span>` : ''}</span></td>`;
    }
    case 'creds': return `<td>${credBadges(r)}</td>`;
    case 'compliance': return `<td><span class="badge badge--md badge--${r.status.tone}">${r.status.label}</span></td>`;
    case 'actions':
      return `<td class="cell-actions"><button class="icon-btn" type="button" data-menu="${r.id}" aria-haspopup="menu" aria-label="Actions for ${esc(`${r.first} ${r.last}`)}"><img src="${ICONS}/dots-vertical.svg" alt="" width="20" height="20" /></button></td>`;
    default: return '<td></td>';
  }
}

function render() {
  const list = filtered();
  const pages = Math.max(1, Math.ceil(list.length / state.perPage));
  state.page = Math.min(state.page, pages);
  const pageRows = list.slice((state.page - 1) * state.perPage, state.page * state.perPage);
  const cols = visibleCols();

  $('#emp-table tbody').innerHTML = pageRows.map((r) => `
    <tr class="${state.selected.has(r.id) ? 'is-selected' : ''}">${cols.map((c) => cell(c, r)).join('')}</tr>`).join('')
    || `<tr><td colspan="${cols.length}" class="empty">No employees match these filters.</td></tr>`;

  const all = $('#emp-all');
  if (all) {
    const onPage = pageRows.filter((r) => state.selected.has(r.id)).length;
    all.checked = pageRows.length > 0 && onPage === pageRows.length;
    all.indeterminate = onPage > 0 && onPage < pageRows.length;
  }
  $('#emp-pagination').innerHTML = paginationHtml('emp', state.page, pages, state.perPage, [10, 25, 50], ROOT);
  renderSelection();
  renderFilterSummary(list.length);
}

function renderSelection() {
  const n = state.selected.size;
  $('#emp-selection').hidden = n === 0;
  $('#emp-selection-count').textContent = `${n} selected`;
}

function renderFilterSummary(count) {
  const chips = [
    ...[...state.statuses].map((s) => ({ key: `status:${s}`, text: COMPLIANCE_OPTIONS.find((o) => o.key === s).label })),
    state.project && { key: 'project', text: `Project: ${state.project}` },
    state.trade && { key: 'trade', text: `Trade: ${tradeName(state.trade)}` },
  ].filter(Boolean);
  const badge = $('#emp-filter-count');
  badge.hidden = !chips.length;
  badge.textContent = chips.length;
  const box = $('#emp-chips');
  box.hidden = !chips.length;
  box.innerHTML = chips.length ? `
    <span class="emp-chips__count num">${count} of ${rows.length} employees</span>
    ${chips.map((c) => `<span class="filter-chip">${esc(c.text)}<button type="button" data-unfilter="${esc(c.key)}" aria-label="Remove filter ${esc(c.text)}">×</button></span>`).join('')}
    <button class="link-action" type="button" data-unfilter="all">Clear all</button>` : '';
}

function renderFilterControls() {
  $('#emp-filter-status').innerHTML = COMPLIANCE_OPTIONS.map((o) => `
    <label class="opt"><input type="checkbox" value="${o.key}" ${state.statuses.has(o.key) ? 'checked' : ''} />${o.label}</label>`).join('');
  $('#emp-filter-project').innerHTML = ['<option value="">All projects</option>',
    ...[...COMPLIANCE_PROJECTS].sort().map((p) => `<option ${p === state.project ? 'selected' : ''}>${esc(p)}</option>`)].join('');
  $('#emp-filter-trade').innerHTML = ['<option value="">All trades</option>',
    ...TRADES.map((t) => `<option value="${t.id}" ${t.id === state.trade ? 'selected' : ''}>${esc(t.name)}</option>`)].join('');
}

function renderColumnControls() {
  $('#emp-columns').innerHTML = `<p class="popover__label">Show columns</p><div class="popover__checks">${COLUMNS.filter((c) => c.label).map((c) => `
    <label class="opt"><input type="checkbox" value="${c.id}" ${state.hidden.has(c.id) ? '' : 'checked'} ${c.locked ? 'disabled' : ''} />${c.label}</label>`).join('')}</div>`;
}

/* ----------------------------------------------------------------- Popovers */
function togglePopover(btn, pop, open = pop.hidden) {
  $$('.popover').forEach((p) => { if (p !== pop) closePopover(p); });
  pop.hidden = !open;
  btn.setAttribute('aria-expanded', String(open));
}
function closePopover(pop) {
  pop.hidden = true;
  document.querySelector(`[aria-controls="${pop.id}"]`)?.setAttribute('aria-expanded', 'false');
}

let menuFor = null;
function openMenu(btn) {
  const menu = $('#emp-menu');
  menuFor = btn.dataset.menu;
  menu.hidden = false;
  const r = btn.getBoundingClientRect();
  const w = menu.offsetWidth;
  const below = r.bottom + 4 + menu.offsetHeight < window.innerHeight;
  menu.style.left = `${Math.max(8, r.right - w)}px`;
  menu.style.top = `${below ? r.bottom + 4 : r.top - menu.offsetHeight - 4}px`;
  btn.setAttribute('aria-expanded', 'true');
  menu.querySelector('button').focus({ preventScroll: true });
}
function closeMenu() {
  const menu = $('#emp-menu');
  if (menu.hidden) return;
  menu.hidden = true;
  const btn = document.querySelector(`[data-menu="${menuFor}"]`);
  btn?.setAttribute('aria-expanded', 'false');
  menuFor = null;
}

/* ------------------------------------------------------------------- Events */
function applyFilters() {
  state.page = 1;
  syncUrl();
  render();
}

function init() {
  renderChrome({ root: ROOT, activeTab: 'employee' });
  renderHead();
  renderFilterControls();
  renderColumnControls();

  const search = $('#emp-search');
  search.value = state.q;
  search.addEventListener('input', () => { state.q = search.value; applyFilters(); });

  // Filters
  $('#emp-filters-btn').addEventListener('click', () => togglePopover($('#emp-filters-btn'), $('#emp-filters')));
  $('#emp-filter-status').addEventListener('change', (e) => {
    if (e.target.checked) state.statuses.add(e.target.value); else state.statuses.delete(e.target.value);
    applyFilters();
  });
  $('#emp-filter-project').addEventListener('change', (e) => { state.project = e.target.value; applyFilters(); });
  $('#emp-filter-trade').addEventListener('change', (e) => { state.trade = e.target.value; applyFilters(); });
  const clearAll = () => {
    state.statuses.clear(); state.project = ''; state.trade = '';
    renderFilterControls();
    applyFilters();
  };
  $('#emp-filter-clear').addEventListener('click', clearAll);
  $('#emp-chips').addEventListener('click', (e) => {
    const key = e.target.closest('[data-unfilter]')?.dataset.unfilter;
    if (!key) return;
    if (key === 'all') return clearAll();
    if (key.startsWith('status:')) state.statuses.delete(key.slice(7));
    else state[key] = '';
    renderFilterControls();
    applyFilters();
  });

  // Columns
  $('#emp-columns-btn').addEventListener('click', () => togglePopover($('#emp-columns-btn'), $('#emp-columns')));
  $('#emp-columns').addEventListener('change', (e) => {
    if (e.target.checked) state.hidden.delete(e.target.value); else state.hidden.add(e.target.value);
    saveHidden();
    renderHead();
    render();
  });

  // Selection + row menu
  $('#emp-table').addEventListener('change', (e) => {
    if (e.target.id === 'emp-all') {
      const list = filtered().slice((state.page - 1) * state.perPage, state.page * state.perPage);
      list.forEach((r) => (e.target.checked ? state.selected.add(r.id) : state.selected.delete(r.id)));
      render();
    } else if (e.target.dataset.select) {
      const id = e.target.dataset.select;
      if (e.target.checked) state.selected.add(id); else state.selected.delete(id);
      render();
    }
  });
  $('#emp-table').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-menu]');
    if (!btn) return;
    if (menuFor === btn.dataset.menu) closeMenu();
    else { closeMenu(); openMenu(btn); }
  });
  $('#emp-menu').addEventListener('click', (e) => {
    const action = e.target.closest('[data-action]')?.dataset.action;
    const r = rows.find((x) => x.id === menuFor);
    if (!action || !r) return;
    const name = `${r.first} ${r.last}`;
    closeMenu();
    if (action === 'remind') toast(`Credential reminder sent to ${name}`);
    else toast(`Opens ${name}'s ${action === 'profile' ? 'profile' : 'credentials'} (not part of this prototype)`);
  });
  $('#emp-remind').addEventListener('click', () => {
    const n = state.selected.size;
    toast(`Credential reminder sent to ${n} employee${n === 1 ? '' : 's'}`);
    state.selected.clear();
    render();
  });

  // Pagination
  $('#emp-pagination').addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (!b || b.disabled) return;
    state.page = Number(b.dataset.page);
    render();
    $('#emp-table').scrollIntoView({ block: 'nearest' });
  });
  $('#emp-pagination').addEventListener('change', (e) => {
    state.perPage = Number(e.target.value);
    state.page = 1;
    render();
  });

  // Dismiss popovers / menu
  document.addEventListener('click', (e) => {
    $$('.popover:not([hidden])').forEach((p) => {
      if (!p.parentElement.contains(e.target)) closePopover(p);
    });
    if (!e.target.closest('#emp-menu, [data-menu]')) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const open = $('.popover:not([hidden])');
    if (open) { closePopover(open); document.querySelector(`[aria-controls="${open.id}"]`)?.focus(); }
    if (menuFor) { const id = menuFor; closeMenu(); document.querySelector(`[data-menu="${id}"]`)?.focus(); }
  });
  window.addEventListener('scroll', closeMenu, { passive: true });
  window.addEventListener('resize', closeMenu);

  render();
}

document.addEventListener('DOMContentLoaded', init);
