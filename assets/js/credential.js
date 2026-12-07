/* Credential Management → Credential tab.
   Figma: BuilderFax By Lumber 1 · Admin Workbench · "Admin Workbench - Enhanced Functionality for V2"
   (Credential 9329:169686, Columns 9329:169348, Filters 9329:169476, More actions 9329:168883,
   Bulk 9329:167558). Row actions, status chips and Add Credential show a toast for now. */

import { credentialCatalog, CREDENTIAL_KINDS, ISSUERS, STATUS_CHIPS } from './modules/credentialCatalog.js';
import { esc, fmt, icon, renderChrome, toast, paginationHtml } from './modules/ui.js';
import { $, $$ } from './modules/utils.js';

const ROOT = '..';

const FILTER_CATS = [
  { key: 'kind', label: 'Type', options: CREDENTIAL_KINDS.map((k) => ({ value: k, label: k })) },
  { key: 'issuer', label: 'Issuing Authority', options: ISSUERS.map((k) => ({ value: k, label: k })) },
  { key: 'status', label: 'Employee Status', options: STATUS_CHIPS.map((s) => ({ value: s.key, label: s.label })) },
];
const emptyFilters = () => ({ kind: new Set(), issuer: new Set(), status: new Set() });
const cloneFilters = (f) => ({ kind: new Set(f.kind), issuer: new Set(f.issuer), status: new Set(f.status) });
const filterCount = (f) => f.kind.size + f.issuer.size + f.status.size;
const sameFilters = (a, b) => FILTER_CATS.every(({ key }) => a[key].size === b[key].size && [...a[key]].every((v) => b[key].has(v)));

const state = {
  search: '',
  filters: emptyFilters(),
  draft: emptyFilters(),
  cat: 'kind',
  columns: [
    { key: 'name', label: 'Name', visible: true, locked: true },
    { key: 'kind', label: 'Type', visible: true },
    { key: 'issuer', label: 'Issuing Authority', visible: true },
    { key: 'status', label: 'Employee Status', visible: true },
    { key: 'projects', label: 'Projects', visible: true },
  ],
  selected: new Set(),
  page: 1,
  perPage: 25,
};

/* ---------------------------------------------------------------- Helpers */
function hydrateIcons(scope = document) {
  $$('[data-icon]', scope).forEach((el) => {
    el.outerHTML = icon[el.dataset.icon](el.dataset.size === 'sm' ? 'icon-sm' : 'icon');
  });
}

function filteredRows() {
  const q = state.search.trim().toLowerCase();
  const f = state.filters;
  return credentialCatalog.filter((c) => {
    if (q && !`${c.name} ${c.issuer} ${c.kind}`.toLowerCase().includes(q)) return false;
    if (f.kind.size && !f.kind.has(c.kind)) return false;
    if (f.issuer.size && !f.issuer.has(c.issuer)) return false;
    if (f.status.size && ![...f.status].some((s) => c.counts[s] > 0)) return false;
    return true;
  });
}

const visibleCols = () => state.columns.filter((c) => c.visible);

/* ----------------------------------------------------------------- Cells */
function statusChips(c) {
  if (!c.holders) return `<button class="cl-assign" type="button" data-assign="${c.id}" aria-label="Assign ${esc(c.name)}">Assign</button>`;
  return `<div class="status-chips">${STATUS_CHIPS.map((s) => `
    <button class="status-chip status-chip--${s.tone}" type="button" data-chip="${s.key}" data-id="${c.id}"
      ${c.counts[s.key] ? '' : 'data-zero'} aria-label="${esc(s.label)}: ${c.counts[s.key]} employees">
      ${icon[s.icon]('status-chip__icon')}<span class="num">${fmt(c.counts[s.key])}</span>
    </button>`).join('')}</div>`;
}

const CELL = {
  name: (c) => `<td class="cell-strong">${esc(c.name)}</td>`,
  kind: (c) => `<td>${esc(c.kind)}</td>`,
  issuer: (c) => `<td>${esc(c.issuer)}</td>`,
  status: (c) => `<td>${statusChips(c)}</td>`,
  projects: (c) => `<td><span class="pill num">${fmt(c.projects)}</span></td>`,
};

/* ----------------------------------------------------------------- Render */
function renderTable() {
  const rows = filteredRows();
  const pages = Math.max(1, Math.ceil(rows.length / state.perPage));
  state.page = Math.min(state.page, pages);
  const pageRows = rows.slice((state.page - 1) * state.perPage, state.page * state.perPage);
  const cols = visibleCols();

  $('#cl-table thead tr').innerHTML = `
    <th scope="col" class="cell-check"><input class="check" type="checkbox" id="cl-all" aria-label="Select all rows on this page" /></th>
    ${cols.map((c) => `<th scope="col">${esc(c.label)}</th>`).join('')}
    <th scope="col" class="cell-actions"><span class="sr-only">Actions</span></th>`;

  $('#cl-table tbody').innerHTML = pageRows.length ? pageRows.map((c) => `
    <tr data-id="${c.id}" ${state.selected.has(c.id) ? 'class="is-selected"' : ''}>
      <td class="cell-check"><input class="check" type="checkbox" data-select="${c.id}" ${state.selected.has(c.id) ? 'checked' : ''} aria-label="Select ${esc(c.name)}" /></td>
      ${cols.map((col) => CELL[col.key](c)).join('')}
      <td class="cell-actions">
        <button class="cl-icon-btn" type="button" data-menu="${c.id}" aria-haspopup="menu" aria-label="More actions for ${esc(c.name)}">${icon.dotsVertical('icon')}</button>
      </td>
    </tr>`).join('')
    : `<tr><td colspan="${cols.length + 2}"><p class="empty">No credentials match your search or filters.</p></td></tr>`;

  const all = $('#cl-all');
  const onPage = pageRows.filter((c) => state.selected.has(c.id)).length;
  all.checked = pageRows.length > 0 && onPage === pageRows.length;
  all.indeterminate = onPage > 0 && onPage < pageRows.length;
  all.disabled = !pageRows.length;

  $('#cl-pagination').innerHTML = paginationHtml('cl', state.page, pages, state.perPage, [10, 25, 50], ROOT);
  renderBulk();
}

function renderBulk() {
  const n = state.selected.size;
  $('#cl-bulk').hidden = n === 0;
  $('#cl-bulk-count').textContent = `${n} selected`;
}

function renderColumns() {
  $('#cl-columns').innerHTML = `<ul class="cols-pop__list" role="list">${state.columns.map((c, i) => `
    <li class="cols-pop__item" draggable="true" data-col="${c.key}" data-index="${i}">
      <span class="cols-pop__grip" title="Drag to reorder">${icon.grip('icon-sm')}</span>
      <label class="cols-pop__label">
        <input class="check" type="checkbox" data-col-toggle="${c.key}" ${c.visible ? 'checked' : ''} ${c.locked ? 'disabled' : ''} />
        ${esc(c.label)}
      </label>
    </li>`).join('')}</ul>`;
}

function renderFilters() {
  $('#cl-filter-cats').innerHTML = FILTER_CATS.map((c) => `
    <button class="filter-pop__cat" type="button" role="tab" data-cat="${c.key}" aria-selected="${c.key === state.cat}">
      ${esc(c.label)}${state.draft[c.key].size ? `<span class="pill num">${state.draft[c.key].size}</span>` : ''}
    </button>`).join('');
  const cat = FILTER_CATS.find((c) => c.key === state.cat);
  $('#cl-filter-opts').innerHTML = cat.options.map((o) => `
    <label class="filter-pop__opt">
      <input class="check" type="checkbox" data-opt="${esc(o.value)}" ${state.draft[cat.key].has(o.value) ? 'checked' : ''} />
      ${esc(o.label)}
    </label>`).join('');
  $('#cl-filter-apply').disabled = sameFilters(state.draft, state.filters);
  $('#cl-filter-reset').disabled = filterCount(state.draft) === 0;

  const n = filterCount(state.filters);
  const badge = $('#cl-filter-count');
  badge.hidden = n === 0;
  badge.textContent = n;
}

/* --------------------------------------------------------------- Popovers */
const POPS = [
  { btn: '#cl-columns-btn', pop: '#cl-columns', onOpen: renderColumns },
  { btn: '#cl-filters-btn', pop: '#cl-filters', onOpen: () => { state.draft = cloneFilters(state.filters); renderFilters(); } },
  { btn: '#cl-add-btn', pop: '#cl-add-menu' },
];

function closePops(except) {
  POPS.forEach((p) => {
    if (p.pop === except) return;
    $(p.pop).hidden = true;
    $(p.btn).setAttribute('aria-expanded', 'false');
  });
  if (except !== '#cl-row-menu') $('#cl-row-menu').hidden = true;
}

function initPopovers() {
  POPS.forEach((p) => {
    $(p.btn).addEventListener('click', (e) => {
      e.stopPropagation();
      const open = $(p.pop).hidden;
      closePops(p.pop);
      if (open) p.onOpen?.();
      $(p.pop).hidden = !open;
      $(p.btn).setAttribute('aria-expanded', String(open));
    });
    $(p.pop).addEventListener('click', (e) => e.stopPropagation());
  });
  document.addEventListener('click', () => closePops());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePops(); });
  window.addEventListener('resize', () => { $('#cl-row-menu').hidden = true; });
  window.addEventListener('scroll', () => { $('#cl-row-menu').hidden = true; }, { passive: true });
}

/* ------------------------------------------------------------------ Events */
function initColumns() {
  const pop = $('#cl-columns');
  pop.addEventListener('change', (e) => {
    const key = e.target.dataset.colToggle;
    if (!key) return;
    state.columns.find((c) => c.key === key).visible = e.target.checked;
    renderTable();
  });

  let dragFrom = null;
  pop.addEventListener('dragstart', (e) => {
    const li = e.target.closest('[data-index]');
    dragFrom = Number(li.dataset.index);
    li.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  pop.addEventListener('dragover', (e) => {
    if (dragFrom === null) return;
    e.preventDefault();
    $$('.cols-pop__item', pop).forEach((li) => li.classList.remove('is-over'));
    e.target.closest('[data-index]')?.classList.add('is-over');
  });
  pop.addEventListener('drop', (e) => {
    e.preventDefault();
    const li = e.target.closest('[data-index]');
    if (li && dragFrom !== null) {
      const to = Number(li.dataset.index);
      const [moved] = state.columns.splice(dragFrom, 1);
      state.columns.splice(to, 0, moved);
      renderColumns();
      renderTable();
    }
    dragFrom = null;
  });
  pop.addEventListener('dragend', () => {
    dragFrom = null;
    $$('.cols-pop__item', pop).forEach((li) => li.classList.remove('is-dragging', 'is-over'));
  });
}

function initFilters() {
  $('#cl-filter-cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    state.cat = b.dataset.cat;
    renderFilters();
  });
  $('#cl-filter-opts').addEventListener('change', (e) => {
    const v = e.target.dataset.opt;
    if (v === undefined) return;
    const set = state.draft[state.cat];
    if (e.target.checked) set.add(v); else set.delete(v);
    renderFilters();
  });
  $('#cl-filter-reset').addEventListener('click', () => {
    state.draft = emptyFilters();
    renderFilters();
  });
  $('#cl-filter-apply').addEventListener('click', () => {
    state.filters = cloneFilters(state.draft);
    state.page = 1;
    renderFilters();
    renderTable();
    closePops();
  });
}

function openRowMenu(btn) {
  const menu = $('#cl-row-menu');
  closePops('#cl-row-menu');
  menu.dataset.id = btn.dataset.menu;
  menu.hidden = false;
  const r = btn.getBoundingClientRect();
  const h = menu.offsetHeight;
  const below = r.bottom + 4 + h <= window.innerHeight;
  menu.style.top = `${below ? r.bottom + 4 : r.top - h - 4}px`;
  menu.style.left = `${Math.max(8, r.right - menu.offsetWidth)}px`;
  menu.querySelector('button')?.focus();
}

function initTable() {
  $('#cl-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    state.page = 1;
    renderTable();
  });

  const table = $('#cl-table');
  table.addEventListener('change', (e) => {
    if (e.target.id === 'cl-all') {
      const ids = [...$$('[data-select]', table)].map((x) => x.dataset.select);
      ids.forEach((id) => (e.target.checked ? state.selected.add(id) : state.selected.delete(id)));
      renderTable();
      return;
    }
    const id = e.target.dataset.select;
    if (!id) return;
    if (e.target.checked) state.selected.add(id); else state.selected.delete(id);
    renderTable();
  });

  table.addEventListener('click', (e) => {
    const menuBtn = e.target.closest('[data-menu]');
    if (menuBtn) {
      e.stopPropagation();
      const menu = $('#cl-row-menu');
      if (!menu.hidden && menu.dataset.id === menuBtn.dataset.menu) { menu.hidden = true; return; }
      openRowMenu(menuBtn);
      return;
    }
    const assign = e.target.closest('[data-assign]');
    if (assign) {
      const cred = credentialCatalog.find((c) => c.id === assign.dataset.assign);
      toast(`Assign Employees: ${cred.name}. This flow isn't built yet.`);
      return;
    }
    const chip = e.target.closest('[data-chip]');
    if (chip) {
      const cred = credentialCatalog.find((c) => c.id === chip.dataset.id);
      const s = STATUS_CHIPS.find((x) => x.key === chip.dataset.chip);
      const n = cred.counts[s.key];
      toast(`${cred.name}: ${n} ${s.label.toLowerCase()} employee${n === 1 ? '' : 's'}. The employee panel isn't built yet.`);
    }
  });

  $('#cl-row-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    const item = e.target.closest('[data-action]');
    if (!item) return;
    const cred = credentialCatalog.find((c) => c.id === $('#cl-row-menu').dataset.id);
    $('#cl-row-menu').hidden = true;
    toast(`${item.dataset.action}: ${cred?.name ?? ''}. This flow isn't built yet.`);
  });

  $('#cl-add-menu').addEventListener('click', (e) => {
    const item = e.target.closest('[data-toast]');
    if (!item) return;
    closePops();
    toast(`${item.dataset.toast} isn't built yet.`);
  });

  $('#cl-bulk').addEventListener('click', (e) => {
    if (e.target.closest('#cl-bulk-clear')) {
      state.selected.clear();
      renderTable();
      return;
    }
    const b = e.target.closest('[data-bulk]');
    if (!b) return;
    const n = state.selected.size;
    toast(`${b.dataset.bulk} for ${n} credential${n === 1 ? '' : 's'}. This flow isn't built yet.`);
  });

  $('#cl-pagination').addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (!b || b.disabled) return;
    state.page = Number(b.dataset.page);
    renderTable();
  });
  $('#cl-pagination').addEventListener('change', (e) => {
    if (e.target.id !== 'cl-per-page') return;
    state.perPage = Number(e.target.value);
    state.page = 1;
    renderTable();
  });
}

/* -------------------------------------------------------------------- Boot */
renderChrome({ root: ROOT, activeTab: 'credential' });
hydrateIcons();
initPopovers();
initColumns();
initFilters();
initTable();
renderFilters();
renderTable();
