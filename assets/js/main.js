import {
  TRADES, CREDENTIAL_CATEGORIES, getAnalytics, getCompliance, workerById, employeeById, tradeName, formatDate, TODAY,
  workers as allWorkers, workerYears, assignedCredentials,
} from './modules/data.js';
import { isV1, isV1V2, isEmptyScenario } from './modules/version.js';
import {
  esc, personCell, fmt, icon, renderChrome, toast, donut, legend, bars, progress, columnChart, downloadExcel, paginationHtml, emptyState, emptyNote,
} from './modules/ui.js';
import { buildReport } from './modules/reports.js';
import { store } from './modules/reportStore.js';
import { initReportPanel } from './modules/reportPanel.js';
import { initAskBubble } from './modules/askBubble.js';
import { $, $$ } from './modules/utils.js';
import { enhanceSelect } from './modules/dropdown.js';
import { initLayoutEditor } from './modules/layoutEditor.js';

const NCCER_COLOR = 'var(--chart-teal)';
const OTHER_COLOR = 'var(--chart-blue)';
const SERIES = [{ key: 'assigned', label: 'Expiring', color: 'var(--chart-teal)' }];

const state = {
  trade: new URLSearchParams(location.search).get('trade') || 'all',
  // V2 has no Compliance view: always BuilderFax Insights.
  view: isV1V2 || new URLSearchParams(location.search).get('view') === 'profile' ? 'profile' : 'compliance',
  // Worker-added credentials table
  search: '',
  issuer: 'all',
  category: 'all',
  status: 'all',
  sort: { key: 'status', dir: 1 },
  page: 1,
  perPage: 25,
  // Compliance
  verified: new Set(),
  scoreBy: 'project',
  scorePage: 1,
  scorePerPage: 10,
  nudged: new Set(),
  // V2 · Employee Profiles table
  pfSearch: '',
  pfFilters: {}, // applied: { [category]: Set<option value> }
  pfDraft: {}, // being edited in the Filters drawer
  pfCat: 'creds',
  pfSort: isV1 ? { key: 'first', dir: 1 } : { key: 'activity', dir: -1 }, // V1: A→Z by First Name
  pfPage: 1,
  pfPerPage: 25,
};
const TAB_NAME = isV1V2 ? 'BuilderFax Insights' : 'Compliance & Insights';
let data; // worker-added (profile) analytics
let comp; // company-assigned compliance, scoped to the trade filter (BuilderFax Insights)
let compAll; // company-assigned compliance across all trades (Compliance view has no trade filter)
let panel;
let dashboardScroll = 0;

/* ------------------------------------------------------------------ Setup */
function hydrateIcons(scope = document) {
  $$('[data-icon]', scope).forEach((el) => {
    const name = el.dataset.icon;
    el.outerHTML = icon[name](el.dataset.size === 'sm' ? 'icon-sm' : 'icon');
  });
}

function initTradeFilter() {
  const select = $('#trade-filter');
  if (state.trade !== 'all' && !TRADES.some((t) => t.id === state.trade)) state.trade = 'all';
  select.innerHTML = [
    '<option value="all">All trades</option>',
    ...TRADES.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`),
  ].join('');
  select.value = state.trade;
  enhanceSelect(select);
  select.addEventListener('change', () => {
    state.trade = select.value;
    state.page = 1;
    state.pfPage = 1;
    state.scorePage = 1;
    const url = new URL(location.href);
    if (state.trade === 'all') url.searchParams.delete('trade');
    else url.searchParams.set('trade', state.trade);
    history.replaceState(null, '', url);
    render();
    panel.refresh();
  });
}

/* Compliance | BuilderFax Insights button group (same Compliance & Insights tab). */
function applyView() {
  $$('#view-switch [data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === state.view)));
  $('#view-compliance').hidden = state.view !== 'compliance';
  $('#view-profile').hidden = state.view !== 'profile';
  if (state.view !== 'profile' && $('#list-dialog').open) window.closeListPanel();
  // Trade filter, Reports and Generate Report belong to BuilderFax Insights only.
  $$('[data-insights-only]').forEach((el) => { el.hidden = state.view !== 'profile'; });
  $$('[data-compliance-only]').forEach((el) => { el.hidden = state.view !== 'compliance'; });
}

function initViewSwitch() {
  applyView();
  $('#view-switch').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b || b.dataset.view === state.view) return;
    state.view = b.dataset.view;
    const url = new URL(location.href);
    if (state.view === 'compliance') url.searchParams.delete('view');
    else url.searchParams.set('view', state.view);
    history.replaceState(null, '', url);
    applyView();
  });
}

const personOf = (id) => employeeById(id) ?? workerById(id);

/* ===================================================== 1 · Compliance overview */
function renderComplianceKpis() {
  const up = compAll.trend >= 0;
  const trend = !compAll.total ? '' : `<span class="trend trend--${up ? 'up' : 'down'}">${up ? icon.arrowUpRight('icon-sm') : icon.arrowDownRight('icon-sm')}${Math.abs(compAll.trend)}% vs. last 7 days</span>`;
  const cards = [
    { label: 'Overall Compliance Score', value: `${compAll.overall}%`, extra: trend },
    { label: 'Compliant (&gt;90%)', value: fmt(compAll.compliant) },
    { label: 'Non-Compliant (70 - 90%)', value: fmt(compAll.nonCompliant) },
    { label: 'At Risk (&lt;70%)', value: fmt(compAll.atRisk) },
  ];
  $('#compliance-kpis').innerHTML = cards.map((c) => `
    <article class="card metric">
      <p class="metric__label">${c.label}</p>
      <div class="metric__row"><span class="metric__value num">${c.value}</span>${c.extra ?? ''}</div>
    </article>`).join('');
}

function renderHealth() {
  // Figma: 232px ring, no center label, legend 280px wide.
  zeroDonut($('#health-chart'), compAll.health, { size: 232, thickness: 58, hideCenter: true }, EMPTY.assigned());
}

function renderExpirations() {
  // Fixed 30/60/90-day windows: drawn at zero with a note when nothing expires.
  $('#exp-chart').innerHTML = columnChart(compAll.windows, SERIES, { yLabel: 'Credentials', xLabel: 'Days' })
    + (compAll.windows.some((w) => w.assigned) ? '' : emptyNote(EMPTY.expirations()));
}

/* ================================================================ Helpers */
const mdy = (d) => d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric' });

/** 36×36 bell icon button (Figma 21652:145846); a check once the reminder has gone out. */
function remindButton(id, attr, label) {
  return state.nudged.has(id)
    ? `<span class="icon-action icon-action--done" role="img" aria-label="Reminder sent" title="Reminder sent">${icon.check('icon')}</span>`
    : `<button class="icon-action" type="button" ${attr}="${id}" aria-label="Send reminder${label ? ` to ${esc(label)}` : ''}" title="Send reminder">${icon.bellRinging('icon')}</button>`;
}

function nudgeButton(id, name) {
  return remindButton(id, 'data-nudge', name);
}

/* ================================================== 3 · Compliance score table */
function renderScoreTable() {
  const rows = state.scoreBy === 'project' ? compAll.byProject : compAll.byTrade;
  const pages = Math.max(1, Math.ceil(rows.length / state.scorePerPage));
  state.scorePage = Math.min(state.scorePage, pages);
  const start = (state.scorePage - 1) * state.scorePerPage;
  $('#score-name-col').textContent = state.scoreBy === 'project' ? 'Project Name' : 'Trade';
  $$('#score-by [data-by]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.by === state.scoreBy)));
  $('#score-table tbody').innerHTML = rows.slice(start, start + state.scorePerPage).map((r) => `
    <tr>
      <td class="cell-strong">${esc(r.name)}</td>
      <td>${progress(r.score)}</td>
      <td><span class="badge badge--${r.status.tone}">${r.status.label}</span></td>
      <td><a class="link num" href="pages/employee.html?${state.scoreBy}=${encodeURIComponent(r.id)}" aria-label="${r.employees} employees in ${esc(r.name)}">${r.employees}</a></td>
      <td class="num">${r.expiring}</td>
    </tr>`).join('') || emptyRow(5, { title: 'No compliance scores yet', desc: `Scores appear once employees are assigned to ${state.scoreBy === 'project' ? 'projects' : 'trades'}.` });
  $('#score-pagination').hidden = !rows.length;
  $('#score-pagination').innerHTML = paginationHtml('score', state.scorePage, pages, state.scorePerPage, [10, 25]);
}

function initScoreTable() {
  $('#score-by').addEventListener('click', (e) => {
    const b = e.target.closest('[data-by]');
    if (!b) return;
    state.scoreBy = b.dataset.by;
    state.scorePage = 1;
    renderScoreTable();
  });
  $('#score-pagination').addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (!b || b.disabled) return;
    state.scorePage = Number(b.dataset.page);
    renderScoreTable();
  });
  $('#score-pagination').addEventListener('change', (e) => {
    state.scorePerPage = Number(e.target.value);
    state.scorePage = 1;
    renderScoreTable();
  });
}

/* ======================================================= 4 · Worker profiles */
/** 16×16 filled info icon; hovering it shows `text` in the floating tooltip (V1 metric cards). */
const INFO_FILL = (text) => `<span class="metric__info" data-tip="${esc(text)}" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="7.33" fill="currentColor"/><path d="M8 7.33v3.34" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="5.17" r="0.83" fill="#fff"/></svg></span>`;
const CHEVRON_RIGHT = isV1
  // V1: arrow-right
  ? '<svg class="metric__chev" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.167 10h11.666m0 0L10 4.167M15.833 10 10 15.833" fill="none" stroke="currentColor" stroke-width="1.67" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  : '<svg class="metric__chev" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M8.335 5 7.16 6.175 10.977 10 7.16 13.825 8.335 15l5-5-5-5Z" fill="currentColor"/></svg>';

const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? '' : 's'}`;

/* ---- Empty states: the selected trade has no data for a section */
const whose = () => (state.trade === 'all' ? 'No employees' : `No ${tradeName(state.trade)} employees`);
const EMPTY = {
  issuers: () => ({ title: 'No issuers yet', desc: `${whose()} have added personal credentials yet.` }),
  credentials: () => ({ title: 'No personal credentials yet', desc: `${whose()} have added personal credentials yet.` }),
  experience: () => ({ title: 'No work experience yet', desc: `${whose()} have added work experience yet.` }),
  employees: () => ({ title: 'No employees yet', desc: `${whose()} are sharing their BuilderFax profile yet.` }),
  assigned: () => ({ title: 'No assigned credentials yet', desc: 'Credentials appear here once they are assigned to employees.' }),
  expirations: () => ({ title: 'No upcoming expirations', desc: 'No assigned credentials expire in the next 90 days.' }),
};
/** Empty state inside a table body, spanning every column. */
const emptyRow = (cols, empty) => `<tr class="empty-row"><td colspan="${cols}">${emptyState(empty)}</td></tr>`;
/*
 * A donut card's body. Its categories are fixed, so with no data it still draws: a grey ring,
 * the legend with plain 0s (no 0% of nothing), and a one-line note saying why.
 */
function zeroDonut(el, segments, opts, empty, { legendSegments = segments, legendOpts = {} } = {}) {
  const has = segments.some((s) => s.value);
  el.classList.add('donut-block');
  el.innerHTML = donut(segments, opts) + legend(legendSegments, { ...legendOpts, hidePct: !has }) + (has ? '' : emptyNote(empty));
}

/* Metric cards; a card with `status` is a button that filters All Personal Credentials by that status. */
function metricCards(cards) {
  const none = !data.totalWorkers; // no employees: zero values in their usual format, no secondary text or links
  return cards.map((c) => (none ? { label: c.label, info: c.info, value: c.value } : c)).map((c) => {
    const body = `
      <p class="metric__label">${c.info ? `<span class="metric__label-text">${c.label}${INFO_FILL(c.info)}</span>` : c.label}${c.status || c.pfStatus || c.pfJump ? CHEVRON_RIGHT : ''}</p>
      <div class="metric__row">
        <span class="metric__value num">${c.value}</span>
        ${c.sub ? `<span class="metric__sub num">${c.sub}</span>` : ''}
      </div>`;
    if (c.pfJump) { // V2: scrolls to All Employees (no filter)
      return `<button type="button" class="card metric metric--link" data-pf-jump aria-label="${c.label}: ${c.value}. Go to All Employees">${body}</button>`;
    }
    if (c.pfStatus) { // V2: filters Employee Profiles; pressed while that filter is on
      return `<button type="button" class="card metric metric--link" data-pf-status="${c.pfStatus}" aria-pressed="${pfStatusOnly(c.pfStatus)}" aria-label="${c.label}: ${c.value}${c.info ? ` (${c.info})` : ''}. Show employees in All Employees">${body}</button>`;
    }
    return c.status
      ? `<button type="button" class="card metric metric--link" data-pc-status="${c.status}" aria-label="${c.label}: ${c.value}. Show in All Personal Credentials">${body}</button>`
      : `<article class="card metric">${body}</article>`;
  }).join('');
}

function renderProfileKpis() {
  const { kpis, totalWorkers, exp, creds, credentials, experience } = data;
  const of = (n) => `${fmt(n)} of ${fmt(totalWorkers)} workers`;
  const credIds = new Set(credentials.map((c) => c.workerId));
  const complete = new Set(experience.filter((e) => credIds.has(e.workerId)).map((e) => e.workerId)).size;
  const notSharing = Math.max(comp.total - totalWorkers, 0);

  if (isV1V2) {
    $('#kpis-v2').innerHTML = metricCards([
      { label: 'Total Employees', value: fmt(totalWorkers), pfJump: true },
      { label: 'Total Personal Credentials', value: fmt(creds.total) },
      isV1 ? { label: 'Expiring Credentials', value: fmt(creds.expiring90.length), info: 'Credentials expiring in the next 90 days', pfStatus: 'expiring' }
        : { label: 'Expiring Credentials', value: fmt(creds.expiring90.length), sub: 'in the next 90 days', pfStatus: 'expiring' },
      { label: 'Expired Credentials', value: fmt(creds.expired.length), sub: `by ${plural(new Set(creds.expired.map((c) => c.workerId)).size, 'employee')}`, pfStatus: 'expired' },
      { label: 'With Experience', value: fmt(kpis.withExp), sub: `${kpis.withExpPct}% of employees` },
      // V1: "yrs" is part of the value ("8.4 yrs"), not secondary text
      isV1 ? { label: 'Avg. Work Experience', value: `${fmt(exp.avgYears, 1)} yrs` }
        : { label: 'Avg. Work Experience', value: fmt(exp.avgYears, 1), sub: 'years' },
    ]);
    return;
  }
  $('#kpis-profile').innerHTML = metricCards([
    { label: 'Employees Sharing Profile', value: fmt(totalWorkers) },
    { label: 'Employees Not Shared Yet', value: fmt(notSharing) },
    { label: 'Fully Completed Profiles', value: fmt(complete), sub: isV1V2 ? `of ${fmt(totalWorkers)} workers` : undefined },
  ]);
  $('#kpis-creds').innerHTML = metricCards([
    { label: 'Total Personal Credentials', value: fmt(creds.total), sub: of(kpis.withCreds) },
    // V2 has no All Personal Credentials table, so these cards don't link anywhere.
    { label: 'Expiring Credentials', value: fmt(creds.expiring90.length), sub: 'in the next 90 days', status: isV1V2 ? null : 'expiring' },
    { label: 'Expired Credentials', value: fmt(creds.expired.length), status: isV1V2 ? null : 'expired' },
  ]);
  $('#kpis-exp').innerHTML = metricCards([
    { label: 'With Work Experience', value: `${kpis.withExpPct}%`, sub: of(kpis.withExp) },
    { label: 'Avg. Years per Worker', value: fmt(exp.avgYears, 1), sub: 'years' },
    { label: 'Past Employers Listed', value: fmt(exp.employers.length), sub: `across ${fmt(exp.records)} entries` },
  ]);
}

function renderCredentialSummary() {
  const { creds } = data;
  const segments = [
    { label: 'NCCER badges', value: creds.nccer, color: NCCER_COLOR },
    { label: 'Other issuers', value: creds.other, color: OTHER_COLOR },
  ];
  // Same donut spec as Credential Health (232px, 58px ring, no center label), legend stacked below.
  zeroDonut($('#pc-donut'), segments, { size: 232, thickness: 58, hideCenter: true }, EMPTY.credentials());
  // Top 10 actual rows (no "Others" bucket); V2 shows View All when there are more.
  $('#pc-issuers').innerHTML = bars(topN(creds.byIssuer, TOP_BARS), { empty: EMPTY.issuers() });
  $('#view-all-issuers').hidden = !hasOthers(creds.byIssuer, TOP_BARS); // V2 only (button is data-v2-only)
  $('#pc-types').innerHTML = bars(topN(creds.byType, TOP_BARS), { empty: EMPTY.credentials() });
  $('#view-all-credentials').hidden = !hasOthers(creds.byType, TOP_BARS); // V2 only (button is data-v2-only)
}

/** Rows shown in the Top … bar charts: 7 in V2 (rest behind View All), 10 in V3. */
const TOP_BARS = isV1V2 ? 7 : 10;

const hasOthers = (rows, n = 10) => rows.length > n;

/** Top `n` rows by value. */
const topN = (rows, n = 10) => [...rows].sort((a, b) => b.value - a.value).slice(0, n);

/** Top `n` rows, plus an "Others" row (always last) totalling the rest — only when there are more than `n`. */
function topWithOthers(rows, n = 10) {
  const sorted = [...rows].sort((a, b) => b.value - a.value);
  if (sorted.length <= n) return sorted;
  const others = sorted.slice(n).reduce((sum, r) => sum + r.value, 0);
  return [...sorted.slice(0, n), { label: 'Others', value: others }];
}

/*
 * Personal credential status in the All Personal Credentials table: Expired, otherwise Verified
 * (or Valid while it is still waiting in Ready to Verify). A note shows the days left once the
 * credential expires within EXPIRY_NOTE_DAYS.
 */
const EXPIRY_NOTE_DAYS = 30;
function pcStatus(c) {
  if (c.status.key === 'expired') return { label: 'Expired', tone: 'error', rank: 0, expiringIn: null };
  const pending = comp.toVerify.some((v) => v.id === c.id) && !state.verified.has(c.id);
  const days = c.status.days;
  const expiringIn = days != null && days <= EXPIRY_NOTE_DAYS ? days : null;
  return { label: pending ? 'Valid' : 'Verified', tone: 'success', rank: expiringIn != null ? 1 : 2, expiringIn };
}
const expiringText = (days) => (days === 0 ? 'Expiring today' : `Expiring in ${days} day${days === 1 ? '' : 's'}`);
const PC_MIN_PAGE = 25;
/** Status filter. Expiring Soon uses the same 90-day window as the Expiring Credentials card. */
function matchesStatus(c, status) {
  if (status === 'all') return true;
  if (status === 'expired') return c.status.key === 'expired';
  if (status === 'expiring') return c.status.key === 'expiring';
  if (c.status.key === 'expired') return false;
  return pcStatus(c).label.toLowerCase() === status;
}
function filteredCredentials() {
  const q = state.search.toLowerCase();
  const rows = data.credentials.filter((c) => {
    if (state.issuer === 'nccer' && !c.nccer) return false;
    if (state.issuer === 'other' && c.nccer) return false;
    if (state.category !== 'all' && c.category !== state.category) return false;
    if (!matchesStatus(c, state.status)) return false;
    if (!q) return true;
    const w = workerById(c.workerId);
    return [c.name, c.category, c.issuer, w.name, tradeName(w.trade)].some((s) => s.toLowerCase().includes(q));
  });
  const { key, dir } = state.sort;
  const val = (c) => {
    switch (key) {
      case 'worker': return workerById(c.workerId).name;
      case 'issuer': return c.issuer;
      case 'category': return c.category;
      case 'added': return c.added.getTime();
      case 'status': return pcStatus(c).rank * 1e6 + (c.status.days ?? 9e5);
      default: return c.name;
    }
  };
  return rows.sort((a, b) => {
    const va = val(a); const vb = val(b);
    const cmp = typeof va === 'number' ? va - vb : va.localeCompare(vb);
    return cmp * dir || b.added - a.added;
  });
}

function renderCredentialTable() {
  const rows = filteredCredentials();
  const pages = Math.max(1, Math.ceil(rows.length / state.perPage));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * state.perPage;
  const pageRows = rows.slice(start, start + state.perPage);

  $$('#pc-table th button').forEach((b) => {
    const active = b.dataset.sort === state.sort.key;
    b.closest('th').setAttribute('aria-sort', active ? (state.sort.dir === 1 ? 'ascending' : 'descending') : 'none');
    b.dataset.label ??= b.textContent.trim();
    b.innerHTML = `${esc(b.dataset.label)}${active ? `<span aria-hidden="true">${state.sort.dir === 1 ? '↑' : '↓'}</span>` : ''}`;
  });

  $('#pc-table tbody').innerHTML = pageRows.length ? pageRows.map((c) => {
    const w = workerById(c.workerId);
    const st = pcStatus(c);
    return `<tr class="row-link" data-view-cred="${c.id}" tabindex="0" aria-label="View ${esc(c.name)} for ${esc(w.name)}">
      <td class="nowrap"><span class="cell-strong">${esc(c.name)}</span></td>
      <td class="nowrap">${personCell(w.name)}</td>
      <td class="nowrap">${esc(c.category)}</td>
      <td class="nowrap">${esc(tradeName(w.trade))}</td>
      <td class="nowrap">${esc(c.issuer)} ${c.nccer ? '<span class="badge badge--blue">Badge</span>' : ''}</td>
      <td class="nowrap num">${formatDate(c.added)}</td>
      <td class="nowrap"><span class="badge badge--${st.tone}">${st.label}</span>${st.expiringIn != null ? `<span class="cell-sub cell-sub--inline due">${expiringText(st.expiringIn)}</span>` : ''}</td>
      <td class="cell-actions">${st.rank < 2 ? nudgeButton(c.id, w.name) : ''}</td>
    </tr>`;
  }).join('') : data.credentials.length
    ? '<tr><td colspan="8" class="empty">No credentials match your search.</td></tr>'
    : emptyRow(8, EMPTY.credentials());

  // Pagination only appears once there are more credentials than fit on one 25-row page.
  const paged = rows.length > PC_MIN_PAGE;
  $('#pc-pagination').hidden = !paged;
  $('#pc-pagination').innerHTML = paged ? paginationHtml('pc', state.page, pages, state.perPage, [25, 50, 100]) : '';
}

/** Read-only View Credential sheet (Edit Credential layout, nothing editable). */
function openCredentialView(id) {
  const c = data.credentials.find((x) => x.id === id);
  if (!c) return;
  const field = (label, value, { placeholder = '—', icon = '' } = {}) => `
    <div class="view-field">
      <dt>${label}</dt>
      <dd class="view-field__value${value ? '' : ' is-empty'}">${value ? esc(value) : placeholder}${icon}</dd>
    </div>`;
  const cal = icon.calendar('icon view-field__icon');
  $('#cred-view-fields').innerHTML = [
    field('Employee Name', workerById(c.workerId).name),
    field('Type', c.category),
    field('Credential Name', c.name),
    field('Sub Title', ''),
    field('Issuing Authority', c.issuer),
    field('Credential ID', c.credentialId),
    field('Issue Date', mdy(c.issued), { icon: cal }),
    field('Expiration Date', c.expires ? mdy(c.expires) : '', { placeholder: 'MM/DD/YYYY', icon: cal }),
    `<div class="view-check"><input type="checkbox" id="cred-view-never" ${c.expires ? '' : 'checked'} disabled /><label for="cred-view-never">Never Expires</label></div>`,
    field('Links', ''),
  ].join('');
  $('#cred-view').showModal();
  $('#cred-view .sheet__close').focus();
}

function initCredentialTable() {
  $('#pc-search').addEventListener('input', (e) => {
    state.search = e.target.value;
    state.page = 1;
    renderCredentialTable();
  });
  $('#pc-issuer').addEventListener('change', (e) => {
    state.issuer = e.target.value;
    state.page = 1;
    renderCredentialTable();
  });
  $('#pc-category').innerHTML = ['<option value="all" selected>All Types</option>',
    ...CREDENTIAL_CATEGORIES.map((t) => `<option value="${t}">${t}</option>`)].join('');
  $('#pc-category').addEventListener('change', (e) => {
    state.category = e.target.value;
    state.page = 1;
    renderCredentialTable();
  });
  $('#pc-status').addEventListener('change', (e) => {
    state.status = e.target.value;
    state.page = 1;
    renderCredentialTable();
  });
  // Expiring Soon / Expired metric cards: clear other filters, filter by status, scroll to the table.
  $('#kpis-creds').addEventListener('click', (e) => {
    const card = e.target.closest('[data-pc-status]');
    if (!card) return;
    Object.assign(state, { status: card.dataset.pcStatus, search: '', issuer: 'all', category: 'all', page: 1 });
    $('#pc-search').value = '';
    $('#pc-issuer').value = 'all';
    $('#pc-category').value = 'all';
    $('#pc-status').value = state.status;
    renderCredentialTable();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('.pc-card').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  });
  $('#pc-table thead').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (!b) return;
    const key = b.dataset.sort;
    state.sort = { key, dir: state.sort.key === key ? -state.sort.dir : (key === 'added' ? -1 : 1) };
    renderCredentialTable();
  });
  // Row → read-only View Credential sheet (the reminder bell keeps its own action).
  const body = $('#pc-table tbody');
  const rowFrom = (e) => (e.target.closest('button, a, input') ? null : e.target.closest('[data-view-cred]'));
  body.addEventListener('click', (e) => { const r = rowFrom(e); if (r) openCredentialView(r.dataset.viewCred); });
  body.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const r = rowFrom(e); if (!r) return;
    e.preventDefault(); openCredentialView(r.dataset.viewCred);
  });
  const sheet = $('#cred-view');
  sheet.addEventListener('click', (e) => {
    // Close on the X or on the dimmed backdrop (a click landing on the dialog box itself).
    if (e.target.closest('[data-close-sheet]') || e.target === sheet) sheet.close();
  });
  $('#pc-pagination').addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (!b || b.disabled) return;
    state.page = Number(b.dataset.page);
    renderCredentialTable();
  });
  $('#pc-pagination').addEventListener('change', (e) => {
    if (e.target.id !== 'pc-per-page') return;
    state.perPage = Number(e.target.value);
    state.page = 1;
    renderCredentialTable();
  });
}

/* ============================================== V2 · Employee Profiles table */
const DAY_MS = 86_400_000;

/* Personal-credential status, one per credential so the five status columns add up to Total Credentials.
   Expired / Expiring Soon (≤ 90 days) win; otherwise a credential uploaded in the last 60 days is still
   waiting on an admin (Valid, or Incomplete when it is missing its document — every third one, fictional);
   everything older is Verified. */
const PF_STATUSES = [
  { key: 'verified', label: 'Verified', tone: 'success', icon: 'checkCircle' },
  { key: 'valid', label: 'Valid', tone: 'success', icon: 'check' },
  { key: 'expiring', label: 'Expiring', tone: 'warning', icon: 'clock' },
  { key: 'expired', label: 'Expired', tone: 'error', icon: 'x' },
  { key: 'incomplete', label: 'Incomplete', tone: 'gray', icon: 'hourglass' },
];
/** Statuses shown as columns in All Employees (Verified and Valid are intentionally not shown). */
const PF_TABLE_STATUSES = PF_STATUSES.filter((s) => s.key !== 'verified' && s.key !== 'valid');
const PF_STATUS = Object.fromEntries(PF_STATUSES.map((s) => [s.key, s]));
function personalStatus(c, pendingIds) {
  if (c.status.key === 'expired') return 'expired';
  if (c.status.key === 'expiring') return 'expiring';
  if (pendingIds.has(c.id)) return Number(c.id.slice(1)) % 3 === 0 ? 'incomplete' : 'valid';
  return 'verified';
}
const pendingSet = () => new Set(comp.toVerify.map((v) => v.id));

/** "Ava Martinez" → { first: 'Ava', last: 'Martinez' } (everything after the first word is the last name). */
const splitName = (name) => { const [first, ...rest] = String(name).trim().split(/\s+/); return { first, last: rest.join(' ') }; };

/** One row per worker sharing a profile, scoped to the trade filter (fictional, deterministic). */
function profileRows() {
  const pending = pendingSet();
  const counts = new Map();
  data.credentials.forEach((c) => {
    const m = counts.get(c.workerId) ?? { creds: 0, verified: 0, valid: 0, expiring: 0, expired: 0, incomplete: 0 };
    m.creds += 1;
    m[personalStatus(c, pending)] += 1;
    counts.set(c.workerId, m);
  });
  const withExp = new Set(data.experience.map((e) => e.workerId));
  return data.workers.map((w) => {
    const i = allWorkers.indexOf(w);
    const created = new Date(TODAY.getTime() - (90 + ((i * 53) % 640)) * DAY_MS);
    const activity = new Date(TODAY.getTime() - ((i * 17) % 75) * DAY_MS);
    return {
      id: w.id, name: w.name, ...splitName(w.name), trade: tradeName(w.trade),
      creds: 0, verified: 0, valid: 0, expiring: 0, expired: 0, incomplete: 0, ...counts.get(w.id),
      years: withExp.has(w.id) ? workerYears.get(w.id) ?? 0 : 0,
      // About a third of employees with experience also list extra months (fictional, deterministic).
      months: withExp.has(w.id) && i % 3 === 0 ? 1 + ((i * 7) % 11) : 0,
      created, activity: activity < created ? created : activity,
    };
  });
}

/* Filters drawer: one category per column except Employee Name. Options within a category are OR'd, categories AND'd. */
const daysAgo = (d) => Math.round((TODAY.getTime() - d.getTime()) / DAY_MS);
const between = (lo, hi) => (n) => n >= lo && n <= hi;
const PF_FILTERS = [
  { key: 'creds', label: 'Credentials', options: [
    { value: '0-10', label: '0–10', test: (r) => between(0, 10)(r.creds) },
    { value: '11-20', label: '11–20', test: (r) => between(11, 20)(r.creds) },
    { value: '21-30', label: '21–30', test: (r) => between(21, 30)(r.creds) },
    { value: '31-40', label: '31–40', test: (r) => between(31, 40)(r.creds) },
    { value: '41-50', label: '41–50', test: (r) => between(41, 50)(r.creds) },
    { value: '50+', label: 'More than 50', test: (r) => r.creds > 50 },
  ] },
  // Metric cards (Expiring Soon / Expired) set this category, so they show up in the Filters badge.
  { key: 'status', label: 'Status', options: [
    { value: 'verified', label: 'Verified', test: (r) => r.verified > 0 },
    { value: 'valid', label: 'Valid', test: (r) => r.valid > 0 },
    { value: 'expiring', label: 'Expiring', test: (r) => r.expiring > 0 },
    { value: 'expired', label: 'Expired', test: (r) => r.expired > 0 },
    { value: 'incomplete', label: 'Incomplete', test: (r) => r.incomplete > 0 },
  ] },
  { key: 'years', label: 'Work Experience', options: [
    { value: '0', label: 'No work experience', test: (r) => !r.years },
    { value: '1-2', label: '1–2 yrs', test: (r) => between(1, 2)(r.years) },
    { value: '3-5', label: '3–5 yrs', test: (r) => between(3, 5)(r.years) },
    { value: '6-10', label: '6–10 yrs', test: (r) => between(6, 10)(r.years) },
    { value: '11+', label: 'More than 10 yrs', test: (r) => r.years > 10 },
  ] },
  { key: 'trade', label: 'Trade', searchable: true,
    options: TRADES.map((t) => ({ value: t.name, label: t.name, test: (r) => r.trade === t.name })) },
  { key: 'created', label: 'Joined On', options: [
    { value: '30', label: 'Last 30 days', test: (r) => daysAgo(r.created) <= 30 },
    { value: '90', label: '31–90 days ago', test: (r) => between(31, 90)(daysAgo(r.created)) },
    { value: '180', label: '3–6 months ago', test: (r) => between(91, 180)(daysAgo(r.created)) },
    { value: '365', label: '6–12 months ago', test: (r) => between(181, 365)(daysAgo(r.created)) },
    { value: 'older', label: 'More than a year ago', test: (r) => daysAgo(r.created) > 365 },
  ] },
  { key: 'activity', label: 'Last Activity On', options: [
    { value: '7', label: 'Last 7 days', test: (r) => daysAgo(r.activity) <= 7 },
    { value: '30', label: '8–30 days ago', test: (r) => between(8, 30)(daysAgo(r.activity)) },
    { value: '60', label: '31–60 days ago', test: (r) => between(31, 60)(daysAgo(r.activity)) },
    { value: 'older', label: 'More than 60 days ago', test: (r) => daysAgo(r.activity) > 60 },
  ] },
];
if (isV1) { // V1: "No work experience" is the last Work Experience option (filters and donut)
  const opts = PF_FILTERS.find((c) => c.key === 'years').options;
  opts.push(...opts.splice(opts.findIndex((o) => o.value === '0'), 1));
}
const pfEmpty = () => Object.fromEntries(PF_FILTERS.map((c) => [c.key, new Set()]));
const pfClone = (f) => Object.fromEntries(PF_FILTERS.map((c) => [c.key, new Set(f[c.key])]));
const pfCount = (f) => PF_FILTERS.reduce((n, c) => n + f[c.key].size, 0);
const pfSame = (a, b) => PF_FILTERS.every(({ key }) => a[key].size === b[key].size && [...a[key]].every((v) => b[key].has(v)));
state.pfFilters = pfEmpty();
state.pfDraft = pfEmpty();
/** True when the status filter is exactly this one status (the matching metric card shows as pressed). */
const pfStatusOnly = (v) => !!state.pfFilters && state.pfFilters.status.size === 1 && state.pfFilters.status.has(v);
state.pfOptQuery = ''; // search inside a searchable category (Trade)

function filteredProfiles() {
  const q = state.pfSearch.toLowerCase();
  const active = PF_FILTERS.filter((c) => state.pfFilters[c.key].size)
    .map((c) => c.options.filter((o) => state.pfFilters[c.key].has(o.value)));
  const rows = profileRows().filter((r) => (!q || [r.name, r.trade].some((s) => s.toLowerCase().includes(q)))
    && active.every((opts) => opts.some((o) => o.test(r))));
  const { key, dir } = state.pfSort;
  const val = (r) => (key === 'created' || key === 'activity' ? r[key].getTime()
    : key === 'years' ? r.years * 12 + r.months : r[key]);
  return rows.sort((a, b) => {
    const va = val(a); const vb = val(b);
    const cmp = typeof va === 'number' ? va - vb : va.localeCompare(vb);
    return cmp * dir || a.name.localeCompare(b.name);
  });
}

const yearsText = (y) => (y ? `${y} yr${y === 1 ? '' : 's'}` : '–');
/** Total work experience: "11 yrs 5 mos", "1 yr 1 mo", "7 yrs", or – when none. */
const expText = (y, m = 0) => {
  if (!y && !m) return '–';
  const parts = [];
  if (y) parts.push(`${y} yr${y === 1 ? '' : 's'}`);
  if (m) parts.push(`${m} mo${m === 1 ? '' : 's'}`);
  return parts.join(' ');
};
const initialsOf = (name) => String(name).split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const PF_COLS = isV1 ? 10 : 9; // V1 splits Employee Name into First Name + Last Name
const countCell = (n, cls = 'pf-col-sm pf-num') => `<td class="num ${cls}${n ? '' : ' pf-zero'}">${n ? fmt(n) : '–'}</td>`; // empty → –

function renderProfileTable() {
  if (!isV1V2) return;
  const rows = filteredProfiles();
  const pages = Math.max(1, Math.ceil(rows.length / state.pfPerPage));
  state.pfPage = Math.min(state.pfPage, pages);
  const start = (state.pfPage - 1) * state.pfPerPage;

  $$('#pf-table th button').forEach((b) => {
    const active = b.dataset.sort === state.pfSort.key;
    b.closest('th').setAttribute('aria-sort', active ? (state.pfSort.dir === 1 ? 'ascending' : 'descending') : 'none');
    b.dataset.label ??= b.textContent.trim();
    b.innerHTML = `${esc(b.dataset.label)}${active ? `<span aria-hidden="true">${state.pfSort.dir === 1 ? '↑' : '↓'}</span>` : ''}`;
  });

  $('#pf-table tbody').innerHTML = rows.slice(start, start + state.pfPerPage).map((r) => `
    <tr class="row-link pf-row" tabindex="0" data-emp="${r.id}" aria-label="Open ${esc(r.name)}">
      ${isV1 ? `
      <td class="nowrap"><span class="person"><span class="avatar-initials" aria-hidden="true">${esc(initialsOf(r.name))}</span><span class="pf-name">${esc(r.first)}</span></span></td>
      <td class="nowrap">${esc(r.last)}</td>` : `
      <td class="nowrap"><span class="person"><span class="avatar-initials" aria-hidden="true">${esc(initialsOf(r.name))}</span><span class="pf-name">${esc(r.name)}</span></span></td>`}
      <td class="nowrap">${esc(r.trade)}</td>
      ${countCell(r.creds, 'pf-num')}
      ${PF_TABLE_STATUSES.map((s) => countCell(r[s.key])).join('')}
      <td class="nowrap num pf-num${r.years || r.months ? '' : ' pf-zero'}">${expText(r.years, r.months)}</td>
      <td class="nowrap num">${formatDate(r.created)}</td>
      <td class="nowrap num">${formatDate(r.activity)}</td>
    </tr>`).join('') || (profileRows().length
    ? `<tr><td colspan="${PF_COLS}" class="empty">No employees match your search or filters.</td></tr>`
    : emptyRow(PF_COLS, EMPTY.employees()));

  // Footer always shows: Per page · Showing N results · pages
  $('#pf-pagination').hidden = rows.length === 0;
  $('#pf-pagination').innerHTML = paginationHtml('pf', state.pfPage, pages, state.pfPerPage, [25, 50, 100], '.', { total: rows.length, centered: isV1 });
}

/**
 * V1 · dark tooltip above a column header, arrow at bottom center. Header cells clip overflow and sit in a
 * scroll container, so the tooltip is one fixed-position element on <body>, placed over the hovered header.
 * tips: { [data-sort key]: text }
 */
let floatTipEl;
/** One shared fixed-position tooltip on <body> (escapes clipping containers). show(anchor, text) / hide(). */
function floatTip() {
  if (!floatTipEl) {
    floatTipEl = document.createElement('span');
    floatTipEl.className = 'etip etip--float';
    floatTipEl.id = 'float-tip';
    floatTipEl.setAttribute('role', 'tooltip');
    floatTipEl.innerHTML = '<span data-tip-text></span><img src="assets/icons/employee/tooltip-arrow.svg" alt="" width="16" height="8.51471" />';
    document.body.append(floatTipEl);
    window.addEventListener('scroll', () => floatTipEl.classList.remove('is-open'), { passive: true }); // a stale position is worse than none
  }
  const tip = floatTipEl;
  return {
    el: tip,
    show(anchor, text) {
      tip.querySelector('[data-tip-text]').textContent = text;
      const r = anchor.getBoundingClientRect();
      tip.style.left = `${r.left + r.width / 2}px`;
      tip.style.top = `${r.top - 8}px`;
      tip.classList.add('is-open');
    },
    hide() { tip.classList.remove('is-open'); },
  };
}

/** Bar chart labels are truncated with an ellipsis; hovering one shows the full text in the dark tooltip. */
function initBarLabelTips() {
  const { el: tip, show, hide } = floatTip();
  const label = (e) => e.target.closest?.('.bar__label');
  document.addEventListener('mouseover', (e) => {
    const l = label(e);
    if (l && l.scrollWidth > l.clientWidth) { l.setAttribute('aria-describedby', tip.id); show(l, l.textContent); }
  });
  document.addEventListener('mouseout', (e) => { if (label(e)) hide(); });
}
initBarLabelTips();

function initHeaderTips(table, tips) {
  const { el: tip, show: showTip, hide } = floatTip();
  const show = (btn) => showTip(btn, tips[btn.dataset.sort]);
  Object.keys(tips).forEach((key) => {
    const btn = table.querySelector(`th [data-sort="${key}"]`);
    if (!btn) return;
    btn.setAttribute('aria-describedby', tip.id);
    btn.addEventListener('mouseenter', () => show(btn));
    btn.addEventListener('focus', () => show(btn));
    btn.addEventListener('mouseleave', hide);
    btn.addEventListener('blur', hide);
  });
  table.closest('.table-scroll')?.addEventListener('scroll', hide, { passive: true });
}

/** V1 · metric card info icons ([data-tip]): hover shows the floating tooltip. Delegated, since cards re-render. */
function initMetricTips(container) {
  const { show, hide } = floatTip();
  container.addEventListener('mouseover', (e) => {
    const icon = e.target.closest('[data-tip]');
    if (icon) show(icon, icon.dataset.tip);
  });
  container.addEventListener('mouseout', (e) => {
    const icon = e.target.closest('[data-tip]');
    if (icon && !icon.contains(e.relatedTarget)) hide();
  });
}

function initProfileTable() {
  if (!isV1V2) return;
  if (isV1) {
    // V1: Employee Name becomes First Name (with the avatar) + Last Name
    const nameTh = $('#pf-table th:first-child');
    nameTh.querySelector('button').dataset.sort = 'first';
    nameTh.querySelector('button').textContent = 'First Name';
    nameTh.insertAdjacentHTML('afterend', '<th scope="col" class="pf-w-lg"><button type="button" data-sort="last">Last Name</button></th>');
    // Last Name is pinned right after First Name: keep its sticky offset equal to First Name's width (also after resizing)
    const table = $('#pf-table');
    const syncSticky = () => table.style.setProperty('--pf-sticky-2', `${nameTh.getBoundingClientRect().width}px`);
    syncSticky();
    if ('ResizeObserver' in window) new ResizeObserver(syncSticky).observe(nameTh);
    initHeaderTips(table, { expiring: 'Credentials expiring in the next 90 days' });
    initMetricTips($('#kpis-v2'));
  }
  $('#pf-search').addEventListener('input', (e) => {
    state.pfSearch = e.target.value;
    state.pfPage = 1;
    renderProfileTable();
  });
  $('#pf-table thead').addEventListener('click', (e) => {
    const b = e.target.closest('[data-sort]');
    if (!b) return;
    const key = b.dataset.sort;
    const numeric = !['name', 'first', 'last', 'trade'].includes(key);
    state.pfSort = { key, dir: state.pfSort.key === key ? -state.pfSort.dir : (numeric ? -1 : 1) };
    renderProfileTable();
  });
  // Row → Employee Details drawer
  const body = $('#pf-table tbody');
  body.addEventListener('click', (e) => { const r = e.target.closest('[data-emp]'); if (r) openEmployeeDrawer(r.dataset.emp); });
  body.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const r = e.target.closest('[data-emp]'); if (!r) return;
    e.preventDefault(); openEmployeeDrawer(r.dataset.emp);
  });
  $('#pf-pagination').addEventListener('click', (e) => {
    const b = e.target.closest('[data-page]');
    if (!b || b.disabled) return;
    state.pfPage = Number(b.dataset.page);
    renderProfileTable();
  });
  $('#pf-pagination').addEventListener('change', (e) => {
    if (e.target.id !== 'pf-per-page') return;
    state.pfPerPage = Number(e.target.value);
    state.pfPage = 1;
    renderProfileTable();
  });
  // V2: Export asks All vs Only expiring and expired first
  const pfExportDialog = $('#pf-export-dialog');
  $('#pf-export').addEventListener('click', () => {
    pfExportDialog.querySelector('input[value="all"]').checked = true;
    pfExportDialog.showModal();
  });
  pfExportDialog.addEventListener('close', () => {
    if (pfExportDialog.returnValue !== 'export') return;
    exportProfiles(new FormData($('#pf-export-form')).get('scope'));
  });
  pfExportDialog.addEventListener('click', (e) => { if (e.target === pfExportDialog) pfExportDialog.close(); });
  // Expiring Soon / Expired metric cards: toggle the status filter and scroll to the table
  $('#kpis-v2').addEventListener('click', (e) => {
    // Total Employees: just scroll to the All Employees table
    if (e.target.closest('[data-pf-jump]')) {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      $('.pf-card').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    const card = e.target.closest('[data-pf-status]');
    if (!card) return;
    const v = card.dataset.pfStatus;
    card.classList.add('is-flash');
    clearTimeout(card._flash);
    card._flash = setTimeout(() => card.classList.remove('is-flash'), 500);
    const on = !pfStatusOnly(v);
    setProfileStatus(on ? v : null);
    if (on) {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      $('.pf-card').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    }
  });
  initColumnResize($('#pf-table'));
  initListDialog();
  initProfileFilters();
  initEmployeeDrawer();
}

/* Resizable columns: a handle on each header cell's right edge (the stroke). Drag, or focus it and use ←/→.
   The first resize freezes every column at its rendered width (the table is already fixed layout),
   so only the dragged column changes; the table scrolls sideways if it grows. Double-click resets. */
const COL_MIN = 64;
function initColumnResize(table) {
  const ths = [...table.tHead.rows[0].cells];
  const freeze = () => {
    if (table.dataset.resized) return;
    const widths = ths.map((th) => th.getBoundingClientRect().width);
    table.style.width = `${widths.reduce((a, b) => a + b, 0)}px`;
    ths.forEach((th, i) => { th.style.width = `${widths[i]}px`; });
    // CSS width and rendered width differ by the collapsed borders; correct so nothing shifts.
    ths.forEach((th, i) => { th.style.width = `${2 * widths[i] - th.getBoundingClientRect().width}px`; });
    table.style.minWidth = '0';
    table.dataset.resized = 'true';
  };
  const setWidth = (th, w) => {
    const prev = th.getBoundingClientRect().width;
    const next = Math.max(COL_MIN, Math.round(w));
    th.style.width = `${parseFloat(th.style.width) + (next - prev)}px`;
    table.style.width = `${parseFloat(table.style.width) + (next - prev)}px`;
  };
  const reset = () => {
    ths.forEach((th) => { th.style.width = ''; });
    Object.assign(table.style, { width: '', minWidth: '' });
    delete table.dataset.resized;
  };
  ths.slice(0, -1).forEach((th) => {
    const label = th.textContent.trim();
    const handle = document.createElement('span');
    handle.className = 'col-resizer';
    handle.tabIndex = 0;
    handle.setAttribute('role', 'separator');
    handle.setAttribute('aria-orientation', 'vertical');
    handle.setAttribute('aria-label', `Resize ${label} column`);
    th.append(handle);
    handle.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      freeze();
      const startX = e.clientX;
      const startW = th.getBoundingClientRect().width;
      handle.setPointerCapture(e.pointerId);
      table.classList.add('is-resizing');
      const move = (ev) => setWidth(th, startW + ev.clientX - startX);
      const up = () => {
        handle.removeEventListener('pointermove', move);
        table.classList.remove('is-resizing');
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up, { once: true });
      handle.addEventListener('pointercancel', up, { once: true });
    });
    handle.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      freeze();
      setWidth(th, th.getBoundingClientRect().width + (e.key === 'ArrowRight' ? 16 : -16));
    });
    handle.addEventListener('dblclick', reset);
    handle.addEventListener('click', (e) => e.stopPropagation()); // never sorts
  });
}

/** Metric card click: Credential Status filter becomes just this status (or is cleared); other filters stay. */
function setProfileStatus(status) {
  state.pfFilters.status = new Set(status ? [status] : []);
  state.pfPage = 1;
  renderProfileFilterBadge();
  renderProfileTable();
}

/** scope 'attention': only employees with an expiring soon or expired credential. */
function exportProfiles(scope = 'all') {
  const rows = filteredProfiles().filter((r) => scope !== 'attention' || r.expiring > 0 || r.expired > 0);
  downloadExcel(`rosendin-all-employees-${state.trade === 'all' ? 'all-trades' : state.trade}.xls`, [{
    name: 'All employees',
    header: [...(isV1 ? ['First Name', 'Last Name'] : ['Employee Name']), 'Trade', 'Total Credentials', ...PF_TABLE_STATUSES.map((s) => s.label), 'Total Work Experience', 'Joined On', 'Last Activity On'],
    rows: rows.map((r) => [...(isV1 ? [r.first, r.last] : [r.name]), r.trade, r.creds, ...PF_TABLE_STATUSES.map((s) => r[s.key]),
      r.years || r.months ? expText(r.years, r.months) : '', formatDate(r.created), formatDate(r.activity)]),
  }]);
  toast(`Exported ${fmt(rows.length)} employee profile${rows.length === 1 ? '' : 's'}${scope === 'attention' ? ' with expiring or expired credentials' : ''}.`);
}

/* ---- Filters drawer */
const pfVisibleOptions = (cat) => {
  const q = cat.searchable ? state.pfOptQuery.trim().toLowerCase() : '';
  return q ? cat.options.filter((o) => o.label.toLowerCase().includes(q)) : cat.options;
};

function renderProfileFilters() {
  const d = state.pfDraft;
  $('#pf-filter-cats').innerHTML = PF_FILTERS.map((c) => `
    <button class="fdrawer__cat" type="button" role="tab" data-cat="${c.key}" aria-selected="${c.key === state.pfCat}" tabindex="${c.key === state.pfCat ? 0 : -1}">
      <span>${esc(c.label)}</span>${d[c.key].size ? `<span class="pill num">${d[c.key].size}</span>` : ''}
    </button>`).join('');
  const cat = PF_FILTERS.find((c) => c.key === state.pfCat);
  $('#pf-filter-opts').setAttribute('aria-label', cat.label);
  $('#pf-filter-opts').innerHTML = `
    ${cat.searchable ? `
      <label class="input-wrap fdrawer__search">
        <span class="sr-only">Search ${esc(cat.label.toLowerCase())}</span>
        ${icon.search('icon')}
        <input class="input input--md" type="search" data-opt-search placeholder="Search ${esc(cat.label.toLowerCase())}" value="${esc(state.pfOptQuery)}" />
      </label>` : ''}
    <div class="fdrawer__opts-head">
      <span class="fdrawer__count" data-sel-count aria-live="polite"></span>
      <button class="fdrawer__reset" type="button" data-cat-reset>Reset</button>
    </div>
    <div class="fdrawer__list" data-opt-list></div>`;
  renderProfileFilterOptions();
}

/** Option list + Select All / Reset state only, so typing in the search box keeps focus. */
function renderProfileFilterOptions() {
  const cat = PF_FILTERS.find((c) => c.key === state.pfCat);
  const sel = state.pfDraft[cat.key];
  const opts = pfVisibleOptions(cat);
  $('#pf-filter-opts [data-opt-list]').innerHTML = opts.map((o) => `
    <label class="fdrawer__opt">
      <input class="check" type="checkbox" data-opt="${esc(o.value)}" ${sel.has(o.value) ? 'checked' : ''} />${esc(o.label)}
    </label>`).join('') || `<p class="fdrawer__empty">No ${esc(cat.label.toLowerCase())} match your search.</p>`;
  $('#pf-filter-opts [data-sel-count]').textContent = `${sel.size} selected`;
  $('#pf-filter-opts [data-cat-reset]').disabled = sel.size === 0;
  // Category pills + footer buttons
  const pill = (n) => (n ? `<span class="pill num">${n}</span>` : '');
  $$('#pf-filter-cats [data-cat]').forEach((b) => {
    const c = PF_FILTERS.find((x) => x.key === b.dataset.cat);
    b.innerHTML = `<span>${esc(c.label)}</span>${pill(state.pfDraft[c.key].size)}`;
  });
  $('#pf-filter-apply').disabled = pfSame(state.pfDraft, state.pfFilters);
  $('#pf-filter-reset').disabled = pfCount(state.pfDraft) === 0;
}

function renderProfileFilterBadge() {
  const n = pfCount(state.pfFilters);
  const badge = $('#pf-filter-count');
  badge.hidden = n === 0;
  badge.textContent = n;
  $('#pf-reset').hidden = n === 0;
  $$('#kpis-v2 [data-pf-status]').forEach((c) => c.setAttribute('aria-pressed', String(pfStatusOnly(c.dataset.pfStatus))));
  if (isV1) renderExperience(); // donut highlights the Work Experience filter
}

function initProfileFilters() {
  const drawer = $('#pf-filters');
  $('#pf-filters-btn').addEventListener('click', () => {
    state.pfDraft = pfClone(state.pfFilters);
    state.pfOptQuery = '';
    renderProfileFilters();
    drawer.showModal();
    $('#pf-filter-cats [aria-selected="true"]').focus();
  });
  $('#pf-filter-close').addEventListener('click', () => drawer.close());
  drawer.addEventListener('click', (e) => { if (e.target === drawer) drawer.close(); }); // backdrop
  $('#pf-filter-cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b || b.dataset.cat === state.pfCat) return;
    state.pfCat = b.dataset.cat;
    state.pfOptQuery = '';
    renderProfileFilters();
    $(`#pf-filter-cats [data-cat="${state.pfCat}"]`).focus();
  });
  $('#pf-filter-opts').addEventListener('input', (e) => {
    if (!e.target.matches('[data-opt-search]')) return;
    state.pfOptQuery = e.target.value;
    renderProfileFilterOptions();
  });
  $('#pf-filter-opts').addEventListener('change', (e) => {
    const cat = PF_FILTERS.find((c) => c.key === state.pfCat);
    const sel = state.pfDraft[cat.key];
    if (e.target.dataset.opt != null) {
      if (e.target.checked) sel.add(e.target.dataset.opt);
      else sel.delete(e.target.dataset.opt);
    } else return;
    renderProfileFilterOptions();
  });
  $('#pf-filter-opts').addEventListener('click', (e) => {
    if (!e.target.closest('[data-cat-reset]')) return;
    state.pfDraft[state.pfCat].clear();
    renderProfileFilterOptions();
  });
  $('#pf-reset').addEventListener('click', () => {
    state.pfFilters = pfEmpty();
    state.pfDraft = pfEmpty();
    state.pfPage = 1;
    renderProfileFilterBadge();
    renderProfileTable();
  });
  $('#pf-filter-reset').addEventListener('click', () => {
    state.pfDraft = pfEmpty();
    renderProfileFilterOptions();
  });
  $('#pf-filter-apply').addEventListener('click', () => {
    state.pfFilters = pfClone(state.pfDraft);
    state.pfPage = 1;
    renderProfileFilterBadge();
    renderProfileTable();
    drawer.close();
  });
}

/* ---- Employee Details drawer (Credentials tab · Personal active, Work History below) */
const ASSIGNED_STATUS = {
  verified: { label: 'Verified', tone: 'success', icon: 'checkCircle' },
  valid: { label: 'Valid', tone: 'success', icon: 'check' },
  'verified-expiring': { label: 'Verified Expiring', tone: 'warning', icon: 'clock' },
  'valid-expiring': { label: 'Valid Expiring', tone: 'warning', icon: 'clock' },
  expired: { label: 'Expired', tone: 'error', icon: 'x' },
  incomplete: { label: 'Incomplete', tone: 'gray', icon: 'hourglass' },
};
const assignedType = (name) => (/operator/i.test(name) ? 'License' : /First Aid|Respirator/i.test(name) ? 'Certificate' : 'Training');
const emp = { id: null, tab: 'personal' };

function employeeCredentials(id) {
  const pending = pendingSet();
  const personal = data.credentials.filter((c) => c.workerId === id).map((c) => {
    const st = PF_STATUS[personalStatus(c, pending)];
    return { id: c.id, personal: true, name: c.name, type: c.category, issuer: c.issuer, issued: c.issued, expires: c.expires, st, statusKey: st.key };
  });
  const assigned = assignedCredentials.filter((c) => c.employeeId === id).map((c) => ({
    id: c.id, personal: false, name: c.name, type: assignedType(c.name), issuer: c.issuer, expires: c.expires,
    st: ASSIGNED_STATUS[c.status], statusKey: c.status,
  }));
  return { personal, assigned };
}

function credCard(c) {
  const incomplete = c.statusKey === 'incomplete';
  const dates = c.personal
    ? `${mdy(c.issued)} - ${c.expires ? mdy(c.expires) : 'No Expiration'}`
    : (incomplete && c.expires ? `Due ${mdy(c.expires)}` : (c.expires ? `Expires ${mdy(c.expires)}` : 'No Expiration'));
  const remind = ['incomplete', 'expired', 'expiring', 'verified-expiring', 'valid-expiring'].includes(c.statusKey);
  return `
    <article class="emp-cred${incomplete ? ' emp-cred--muted' : ''}">
      <span class="emp-cred__type" aria-hidden="true"><span>${esc(c.type)}</span></span>
      <div class="emp-cred__main">
        <button class="emp-cred__top" type="button" data-cred-open="${c.id}" data-personal="${c.personal}">
          <span class="emp-cred__text">
            <span class="emp-cred__name">${esc(c.name)}</span>
            <span class="emp-cred__meta"><span class="sr-only">${esc(c.type)} · </span>${esc(c.issuer)}<span class="emp-cred__sep" aria-hidden="true"></span>${dates}</span>
          </span>
          ${icon.chevronRight('icon emp-cred__chev')}
        </button>
        <div class="emp-cred__foot">
          <span class="status-chip status-chip--${c.st.tone}">${icon[c.st.icon]('status-chip__icon')}${esc(c.st.label)}</span>
          ${remind ? `<button class="emp-cred__remind" type="button" data-remind-cred="${esc(c.name)}">Send Reminder</button>` : ''}
        </div>
      </div>
    </article>`;
}

function renderEmployeeCreds() {
  const { personal, assigned } = employeeCredentials(emp.id);
  const tabs = [['assigned', 'Assigned', assigned.length], ['personal', 'Personal', personal.length], ['archive', 'Archive', 0]];
  $('#emp-cred-tabs').innerHTML = tabs.map(([k, label, n]) =>
    `<button class="btn" type="button" data-cred-tab="${k}" aria-pressed="${emp.tab === k}">${label} (${n})</button>`).join('');
  const list = emp.tab === 'personal' ? personal : emp.tab === 'assigned' ? assigned : [];
  $('#emp-cred-list').innerHTML = list.map(credCard).join('')
    || `<p class="emp-empty">${emp.tab === 'archive' ? 'No archived credentials' : emp.tab === 'personal' ? 'No personal credentials added yet' : 'No assigned credentials'}</p>`;
}

/* Work History timeline: Role | Trade · Organization · Location · dates · one-line summary with more/less.
   Location, dates and summary are fictional and derived deterministically from the experience entry. */
const WORK_LOCATIONS = ['San Jose, CA', 'Sacramento, CA', 'Phoenix, AZ', 'Austin, TX', 'Denver, CO', 'Las Vegas, NV', 'Portland, OR', 'Salt Lake City, UT'];
const WORK_DUTIES = [
  'installing and maintaining power distribution, lighting and control systems on commercial projects',
  'leading crews through rough-in, trim-out and final inspections while keeping the site safe and on schedule',
  'reading blueprints, bending conduit and pulling wire for tenant improvements and new builds',
  'troubleshooting faults, testing circuits and closing out punch lists with general contractors',
];
const WORK_CLAMP = 75; // characters shown before "more"
const workDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }); // Sep 01, 2023
const hashOf = (str) => [...str].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

function workHistoryHtml(w) {
  const jobs = data.experience.filter((e) => e.workerId === w.id);
  if (!jobs.length) return '<p class="emp-empty">No work experience found</p>';
  const trade = tradeName(w.trade);
  let end = null; // most recent first: the first job is current
  let cursor = new Date(TODAY.getTime() - ((hashOf(w.id) % 40) + 10) * DAY_MS);
  return `<ol class="work-tl">${jobs.map((j, k) => {
    const h = hashOf(j.id);
    const start = new Date(cursor.getTime() - (j.years * 365 + (h % 120)) * DAY_MS);
    const range = `${workDate(start)} – ${end ? workDate(end) : 'Present'}`;
    end = new Date(start.getTime() - ((h % 45) + 15) * DAY_MS);
    cursor = end;
    const summary = `Skilled ${trade.toLowerCase()} with ${j.years}+ year${j.years === 1 ? '' : 's'} of experience at ${j.employer}, ${WORK_DUTIES[(h + k) % WORK_DUTIES.length]}.`;
    const long = summary.length > WORK_CLAMP;
    const short = long ? `${summary.slice(0, WORK_CLAMP).replace(/[\s,]+\S*$/, '')}…` : summary;
    return `
      <li class="work-tl__item${k === 0 ? ' work-tl__item--current' : ''}">
        <span class="work-tl__rail" aria-hidden="true">
          <span class="work-tl__marker"><img src="assets/icons/work/${k === 0 ? 'step-dot-current' : 'step-dot'}.svg" alt="" width="8" height="8" /></span>
          <span class="work-tl__connector"></span>
        </span>
        <div class="work-tl__body">
          <div class="work-tl__basic">
            <h4 class="work-tl__title">${esc(j.role)}${j.role.toLowerCase() === trade.toLowerCase() ? '' : ` | ${esc(trade)}`}</h4>
            <p class="work-tl__line">${esc(j.employer)}</p>
            <p class="work-tl__line">${range}</p>
            <p class="work-tl__line">${esc(WORK_LOCATIONS[h % WORK_LOCATIONS.length])}</p>
          </div>
          <ul class="work-tl__notes">
            <li data-full="${esc(summary)}" data-short="${esc(short)}"><span class="work-tl__text">${esc(short)}</span>${long ? ' <button class="work-tl__more" type="button" aria-expanded="false">more</button>' : ''}</li>
          </ul>
        </div>
      </li>`;
  }).join('')}</ol>`;
}

function openEmployeeDrawer(id) {
  const w = workerById(id);
  if (!w) return;
  emp.id = id;
  emp.tab = 'personal';
  $('#emp-drawer-avatar').textContent = initialsOf(w.name);
  $('#emp-drawer-name').textContent = w.name;
  $('#emp-drawer-home').href = `pages/employee.html?q=${encodeURIComponent(w.name)}`;
  renderEmployeeCreds();
  $('#emp-work').innerHTML = workHistoryHtml(w);
  const d = $('#emp-drawer');
  d.showModal();
  d.querySelector('.emp-drawer__body').scrollTop = 0;
  d.querySelector('[data-close-emp]').focus();
}

function initEmployeeDrawer() {
  const d = $('#emp-drawer');
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close-emp]')) { d.close(); return; }
    const tab = e.target.closest('[data-cred-tab]');
    if (tab) { emp.tab = tab.dataset.credTab; renderEmployeeCreds(); return; }
    const todo = e.target.closest('[data-todo]');
    if (todo) { toast(`${todo.dataset.todo} isn't part of this prototype.`); return; }
    const remind = e.target.closest('[data-remind-cred]');
    if (remind) { toast(`Reminder sent to ${$('#emp-drawer-name').textContent} for ${remind.dataset.remindCred}.`); return; }
    const more = e.target.closest('.work-tl__more');
    if (more) {
      const li = more.closest('li');
      const expand = more.getAttribute('aria-expanded') !== 'true';
      li.querySelector('.work-tl__text').textContent = expand ? li.dataset.full : li.dataset.short;
      more.setAttribute('aria-expanded', String(expand));
      more.textContent = expand ? 'less' : 'more';
      return;
    }
    const open = e.target.closest('[data-cred-open]');
    if (open) {
      if (open.dataset.personal === 'true') openCredentialView(open.dataset.credOpen);
      else toast('Assigned credential details open in the Employee tab.');
    }
  });
}

/** V2 Work Experience by Years donut: 0-2, 3-5, 6-10, 10+ yrs. (--chart-teal is blue in V2, so teal is literal.) */
const YEARS_COLORS = ['#47b2b0', 'var(--chart-blue)', 'var(--chart-gold)', 'var(--chart-purple)']; // Credential Health palette

/* V1 · Work Experience by Years donut uses the Filters drawer's Work Experience options, so each slice
   counts exactly the employees that filter returns. Clicking a slice sets that filter; the legend is display only. */
const V1_YEARS_COLORS = { 0: 'var(--chart-gray)', '1-2': '#47b2b0', '3-5': 'var(--chart-blue)', '6-10': 'var(--chart-gold)', '11+': 'var(--chart-purple)' };
const pfYearsCat = () => PF_FILTERS.find((c) => c.key === 'years');

function renderV1Experience() {
  const rows = profileRows();
  const sel = state.pfFilters.years;
  const segments = pfYearsCat().options.map((o) => ({
    key: o.value, label: o.label, color: V1_YEARS_COLORS[o.value],
    value: rows.filter(o.test).length,
    active: sel.has(o.value), dim: sel.size > 0 && !sel.has(o.value),
  }));
  const el = $('#we-depth');
  el.classList.add('donut-block--interactive');
  zeroDonut(el, segments, { size: 200, thickness: 50, hideCenter: true }, EMPTY.experience(), { legendSegments: segments.map(({ key, ...s }) => s), legendOpts: { countFirst: true } }); // no key → plain rows, not buttons
}

/** Toggle the Work Experience filter to just this bucket (or clear it), then show the table. */
function filterByYears(value) {
  const only = state.pfFilters.years.size === 1 && state.pfFilters.years.has(value);
  state.pfFilters.years = new Set(only ? [] : [value]);
  state.pfPage = 1;
  renderProfileFilterBadge();
  renderProfileTable();
  if (!only) {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('.pf-card').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }
}

function renderExperience() {
  const { exp } = data;
  if (isV1) {
    renderV1Experience();
  } else if (isV1V2) {
    // V2: same donut + legend as the V3 Compliance "Credential Health" chart.
    const segments = exp.depth.map((r, i) => ({ ...r, color: YEARS_COLORS[i % YEARS_COLORS.length] }));
    zeroDonut($('#we-depth'), segments, { size: 208, thickness: 52, hideCenter: true }, EMPTY.experience()); // 240px employer bars − 2×16px extra body padding
  } else {
    $('#we-depth').innerHTML = bars(exp.depth, { variant: 'teal' }) + (exp.depth.some((r) => r.value) ? '' : emptyNote(EMPTY.experience()));
  }
  $('#we-employers').innerHTML = bars(topN(exp.employers, TOP_BARS), { empty: EMPTY.experience() });
  $('#we-expertise').innerHTML = bars(topN(exp.expertise, TOP_BARS), { empty: EMPTY.experience() });
  $('#view-all-employers').hidden = !hasOthers(exp.employers, TOP_BARS); // V2 only (button is data-v2-only)
}

/* ---- V2 · View All Issuers / Employers dialog (Figma 7746:7158) */

/** Every issuer, credential or employer, most first: name plus "N employees • N credentials" (credentials and employers show employees only). */
const LIST_KEY = { issuers: (c) => c.issuer, credentials: (c) => c.name, employers: (e) => e.employer };

function allListRows(kind) {
  const groups = new Map();
  const employers = kind === 'employers';
  const items = employers ? data.experience : data.credentials;
  items.forEach((it) => {
    const key = LIST_KEY[kind](it);
    const g = groups.get(key) ?? { name: key, people: new Set(), total: 0 };
    g.people.add(it.workerId);
    g.total += 1;
    groups.set(key, g);
  });
  // Ranked by the count the row shows: credentials for issuers, employees otherwise.
  const rank = kind === 'issuers' ? (g) => g.total : (g) => g.people.size;
  return [...groups.values()].sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
}

function openListDialog(kind) {
  const showCount = kind === 'issuers'; // only issuers also show a credential count
  const rows = allListRows(kind);
  const n = rows.length;
  const title = { issuers: 'All Credential Issuers', credentials: 'All Personal Credentials', employers: 'All Past Employers' }[kind];
  $('#list-dialog-title').textContent = `${title} (${fmt(n)})`;
  if (isV1) {
    // V1: a table, so "employees" / "credentials" are column headers instead of repeated on every row
    const nameCol = { issuers: 'Issuing Authority', credentials: 'Credential', employers: 'Employer' }[kind];
    const wrap = $('#list-dialog-table');
    wrap.innerHTML = `
      <table class="table list-dialog__table">
        <thead><tr>
          <th scope="col">${nameCol}</th>
          <th scope="col" class="num">Employees</th>
          ${showCount ? '<th scope="col" class="num">Credentials</th>' : ''}
        </tr></thead>
        <tbody>${rows.map((r) => `
          <tr>
            <td>${esc(r.name)}</td>
            <td class="num">${fmt(r.people.size)}</td>
            ${showCount ? `<td class="num">${fmt(r.total)}</td>` : ''}
          </tr>`).join('')}</tbody>
      </table>`;
    wrap.hidden = false;
    $('#list-dialog-list').hidden = true;
    wrap.scrollTop = 0;
    $('#list-dialog').classList.remove('is-closing'); $('#list-dialog').show();
    document.body.classList.add('list-panel-open'); window.placeListPanel();
    return;
  }
  $('#list-dialog-list').innerHTML = rows.map((r) => `
    <li class="list-dialog__row">
      <span class="list-dialog__name">${esc(r.name)}</span>
      <span class="list-dialog__meta">${plural(r.people.size, 'employee')}${showCount ? ` <span class="list-dialog__dot" aria-hidden="true">•</span> ${plural(r.total, 'credential')}` : ''}</span>
    </li>`).join('');
  $('#list-dialog-list').scrollTop = 0;
  $('#list-dialog').classList.remove('is-closing'); $('#list-dialog').show();
  document.body.classList.add('list-panel-open'); window.placeListPanel();
}

function initListDialog() {
  const dialog = $('#list-dialog');
  $$('[data-view-all]').forEach((b) => b.addEventListener('click', () => openListDialog(b.dataset.viewAll)));
  // Slide out (same 300ms ease-in-out as the slide in), then actually close.
  const close = () => {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    document.body.classList.remove('list-panel-open');
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { dialog.close(); return; }
    dialog.classList.add('is-closing');
  };
  dialog.addEventListener('animationend', (e) => {
    if (e.animationName !== 'list-panel-out') return;
    dialog.classList.remove('is-closing');
    dialog.close();
  });
  dialog.querySelector('[data-close-list]').addEventListener('click', close);
  dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Esc
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dialog.open) close(); });
  window.closeListPanel = () => { // tab switch: the panel is hidden anyway, so close without animating
    dialog.classList.remove('is-closing'); document.body.classList.remove('list-panel-open'); dialog.close();
  };
  // Sit below the pinned nav + page header/tabs, so only the Insights content area is narrowed.
  const place = () => {
    if (!dialog.open) return;
    const bottomOf = (el) => (el && el.offsetParent !== null && el.offsetHeight ? el.getBoundingClientRect().bottom : 0);
    const top = Math.max(bottomOf($('#global-nav')), bottomOf($('#sub-header')));
    dialog.style.setProperty('--list-panel-top', `${Math.round(top)}px`);
  };
  window.placeListPanel = place;
  window.addEventListener('scroll', place, { passive: true });
  window.addEventListener('resize', place);
  if (isV1) {
    $('#we-depth').addEventListener('click', (e) => {
      const seg = e.target.closest('[data-seg]');
      if (seg) filterByYears(seg.getAttribute('data-seg'));
    });
  }
}


/* ================================================================ Export */
const tradeSuffix = () => (state.view === 'profile' && state.trade !== 'all' ? state.trade : 'all-trades');

function personalCredentialsSheet() {
  return {
    name: 'Personal credentials',
    header: ['Credential', 'Type', 'Worker', 'Trade', 'Issuer', 'Source', 'Added', 'Expires', 'Status'],
    rows: filteredCredentials().map((c) => {
      const w = workerById(c.workerId);
      return [c.name, c.category, w.name, tradeName(w.trade), c.issuer, c.nccer ? 'NCCER badge' : 'Other issuer',
        formatDate(c.added), c.expires ? formatDate(c.expires) : '',
        ((st) => (st.expiringIn != null ? `${st.label} · ${expiringText(st.expiringIn)}` : st.label))(pcStatus(c))];
    }),
  };
}

const countSheet = (name, label, rows) => ({ name, header: [label, 'Count'], rows: rows.map((r) => [r.label, r.value]) });

function complianceSheets() {
  const score = (rows, label) => ({
    name: `Score by ${label.toLowerCase()}`,
    header: [label, 'Compliance score (%)', 'Status', 'Employees', 'Credentials expiring'],
    rows: rows.map((r) => [r.name, r.score, r.status.label, r.employees, r.expiring]),
  });
  return [
    { name: 'Overview', header: ['Metric', 'Value'], rows: [
      ['Overall compliance score (%)', compAll.overall], ['Compliant (>90%)', compAll.compliant],
      ['Non-compliant (70 - 90%)', compAll.nonCompliant], ['At risk (<70%)', compAll.atRisk]] },
    countSheet('Credential health', 'Status', compAll.health),
    { name: 'Upcoming expirations', header: ['Days', 'Expiring'], rows: compAll.windows.map((w) => [w.label, w.assigned]) },
    score(compAll.byProject, 'Project'),
    score(compAll.byTrade, 'Trade'),
  ];
}

function insightsSheets() {
  const { kpis, totalWorkers, creds, exp } = data;
  const credRows = (list) => list.map((c) => [personOf(c.workerId).name, c.name, c.category, c.expires ? formatDate(c.expires) : '']);
  const credHeader = ['Recipient', 'Credential name', 'Credential type', 'Expiration date'];
  return [
    { name: 'Overview', header: ['Metric', 'Value'], rows: [
      ['Trade', tradeName(state.trade)], ['Workers sharing profile', totalWorkers],
      ['With personal credentials (%)', kpis.withCredsPct], ['With work experience (%)', kpis.withExpPct],
      ['Total personal credentials', creds.total], ['NCCER badges', creds.nccer], ['Other issuers', creds.other],
      ['Expiring in 90 days', creds.expiring90.length], ['Expired', creds.expired.length], ['Avg. years per worker', Number(exp.avgYears.toFixed(1))]] },
    { name: 'Expiring soon', header: credHeader, rows: credRows(creds.expiring90) },
    { name: 'Expired', header: credHeader, rows: credRows(creds.expired) },
    countSheet('Top issuers', 'Issuer', topWithOthers(creds.byIssuer)),
    countSheet('Top personal credentials', 'Credential', topWithOthers(creds.byType)),
    personalCredentialsSheet(),
    countSheet('Experience depth', 'Years in trade', exp.depth),
    countSheet('Past employers', 'Employer', exp.employers),
  ];
}

function exportExcel(scope) {
  if (scope === 'pc') {
    const sheet = personalCredentialsSheet();
    downloadExcel(`rosendin-personal-credentials-${tradeSuffix()}.xls`, [sheet]);
    toast(`Exported ${sheet.rows.length} personal credentials`);
    return;
  }
  const insights = state.view === 'profile';
  downloadExcel(`rosendin-${insights ? 'builderfax-insights' : 'compliance'}-${tradeSuffix()}.xls`,
    insights ? insightsSheets() : complianceSheets());
  toast(`Exported ${insights ? 'BuilderFax Insights' : 'Compliance'} view`);
}

function initExport() {
  const btn = $('#export-btn');
  const menu = $('#export-menu');
  const dialog = $('#export-dialog');
  const setOpen = (open) => {
    menu.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) menu.querySelector('.menu__item').focus();
  };
  // Compliance has a single "Export as PDF" button; the PDF / Excel menu is BuilderFax Insights only.
  $('#export-pdf-btn').addEventListener('click', () => window.print());
  initPdfDialog(); // V2: PDF only, no Excel; choose sections first
  btn.addEventListener('click', () => setOpen(menu.hidden));
  document.addEventListener('click', (e) => { if (!e.target.closest('.popover-wrap')) setOpen(false); });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { setOpen(false); btn.focus(); } });
  menu.addEventListener('click', (e) => {
    const item = e.target.closest('[data-export]');
    if (!item) return;
    setOpen(false);
    if (item.dataset.export === 'pdf') { window.print(); return; }
    dialog.querySelector('input[value="view"]').checked = true;
    dialog.showModal();
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'export') exportExcel(new FormData($('#export-form')).get('scope'));
    dialog.returnValue = '';
  });
}

/* ================================================================ Nudges */
function findNudgeTarget(id) {
  const c = comp.attention.find((x) => x.id === id) ?? data.credentials.find((x) => x.id === id);
  return c ? { name: c.name, person: personOf(c.employeeId ?? c.workerId).name } : null;
}

function initNudges() {
  document.addEventListener('click', (e) => {
    const one = e.target.closest('[data-nudge], [data-remind]');
    if (!one) return;
    const id = one.dataset.nudge ?? one.dataset.remind;
    const t = findNudgeTarget(id);
    state.nudged.add(id);
    if (t) toast(`Reminder sent to ${t.person} to renew ${t.name}`);
    renderCredentialTable();
  });
}

/* ========================================================== Report preview */
function reportViewHtml(route) {
  let report;
  let question = '';
  let trade;
  let generated;
  let record = null;
  if (route.type === 'summary') {
    trade = state.view === 'profile' ? state.trade : 'all';
    report = buildReport('executive', trade);
    generated = TODAY.toISOString();
  } else {
    record = store.get(route.id);
    if (!record || record.status !== 'ready') return null;
    ({ question, trade } = record);
    report = buildReport(record.templateId, trade, record.sections);
    generated = record.generatedAt;
  }
  document.title = `${report.title} · ${TAB_NAME}`;
  const badges = [
    route.type === 'summary'
      ? `<span class="badge badge--blue">${icon.eye('icon-sm')}Executive summary</span>`
      : `<span class="badge badge--blue">${icon.sparkle('icon-sm')}AI-generated report</span>`,
    `<span class="badge">${esc(tradeName(trade))}</span>`,
    `<span class="badge">Generated ${formatDate(new Date(generated))}</span>`,
    '<span class="badge">Fictional data</span>',
  ];
  return `
    <div class="report-bar no-print">
      <button class="btn btn--ghost back-btn" type="button" data-back>${icon.arrowLeft('icon')}Back to dashboard</button>
    </div>
    <section class="page-head">
      <div>
        <div class="page-head__title"><h2>${esc(report.title)}</h2></div>
        ${question ? `<p>“${esc(question)}”</p>` : '<p>Compliance and worker-profile highlights on one page.</p>'}
        <div class="report-meta">${badges.join('')}</div>
      </div>
      <div class="page-head__actions no-print">
        ${record ? `<button class="btn" type="button" data-refine="${record.id}">${icon.edit('icon')}Refine in chat</button>` : ''}
        <button class="btn btn--primary" type="button" data-print>${icon.download('icon')}Download PDF</button>
      </div>
    </section>
    ${report.sections.length ? report.sections.map((s) => s.html).join('') : '<div class="card"><p class="empty">No sections selected for this report.</p></div>'}`;
}

function showRoute() {
  const h = location.hash;
  const m = h.match(/^#\/report\/(.+)$/);
  const route = m ? { type: 'report', id: decodeURIComponent(m[1]) } : h === '#/summary' ? { type: 'summary' } : null;
  const dash = $('#dashboard-view');
  const view = $('#report-view');

  if (route) {
    const html = reportViewHtml(route);
    if (html == null) {
      // Not ready (or gone): back to the dashboard, and resume it in chat if it exists.
      const exists = route.id && store.get(route.id);
      history.replaceState(null, '', location.pathname + location.search);
      showRoute();
      if (exists) panel.open({ tab: 'chat', id: route.id });
      return;
    }
    if (!dash.hidden) dashboardScroll = window.scrollY;
    view.innerHTML = html;
    dash.hidden = true;
    view.hidden = false;
    document.body.classList.add('view-report');
    window.scrollTo(0, 0);
    view.querySelector('[data-back]').focus({ preventScroll: true });
  } else {
    document.title = `${TAB_NAME} · Credential Management`;
    view.hidden = true;
    view.innerHTML = '';
    dash.hidden = false;
    document.body.classList.remove('view-report');
    window.scrollTo(0, dashboardScroll);
  }
}

const goTo = (hash) => {
  if (location.hash === hash) showRoute();
  else location.hash = hash;
};
const openReport = (id) => goTo(`#/report/${encodeURIComponent(id)}`);
const downloadReport = (id) => {
  openReport(id);
  setTimeout(() => window.print(), 400);
};

function initReportView() {
  $('#report-view').addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) {
      history.pushState(null, '', location.pathname + location.search);
      showRoute();
    } else if (e.target.closest('[data-print]')) {
      window.print();
    } else if (e.target.closest('[data-refine]')) {
      panel.open({ tab: 'chat', id: e.target.closest('[data-refine]').dataset.refine });
    }
  });
  window.addEventListener('hashchange', showRoute);
  window.addEventListener('popstate', showRoute);
}

/* ================================================================= Render */
function render() {
  // Scenarios · Empty state: scope to a trade nobody is in, so every section has no data.
  const none = isEmptyScenario();
  data = getAnalytics(none ? '__empty__' : state.trade);
  comp = getCompliance(none ? '__empty__' : state.trade);
  compAll = none ? comp : state.trade === 'all' ? comp : getCompliance('all');
  renderComplianceKpis();
  renderHealth();
  renderExpirations();
  renderScoreTable();
  renderProfileKpis();
  renderCredentialSummary();
  renderCredentialTable();
  renderProfileTable();
  renderExperience();
}

function init() {
  renderChrome({ root: '.', activeTab: 'compliance' });
  hydrateIcons();
  initTradeFilter();
  initViewSwitch();
  initScoreTable();
  initCredentialTable();
  initProfileTable();
  initNudges();

  panel = initReportPanel({ openReport, downloadReport });
  const askBtn = $('#open-ask');
  // V2: Generate Report toggles the side panel (opens it, or closes it when it's already open).
  askBtn.addEventListener('click', () => (isV1V2 && panel.isOpen() ? panel.close() : panel.open({ tab: 'chat' })));
  if (isV1V2) {
    askBtn.setAttribute('aria-controls', 'report-panel');
    const syncExpanded = () => askBtn.setAttribute('aria-expanded', String(panel.isOpen()));
    syncExpanded();
    new MutationObserver(syncExpanded).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  initAskBubble({ onAsk: (q) => panel.ask(q) });
  $('#exec-summary').addEventListener('click', () => goTo('#/summary'));
  initExport();
  initLayoutEditor({ root: $('#dashboard-view'), button: $('#edit-layout'), bar: $('#layout-actions'), doneBtn: $('#layout-done'), resetBtn: $('#layout-reset') });

  initReportView();
  render();
  showRoute();
  // Version switcher · Scenarios › Empty state toggles live.
  document.addEventListener('bf:scenario', () => { state.page = 1; state.pfPage = 1; state.scorePage = 1; render(); });
}

document.addEventListener('DOMContentLoaded', init);

/* ---- V2 · Export as PDF options: unchecked sections are hidden from the printout */
const PDF_SECTIONS = ['metrics', 'credentials', 'experience'];
function initPdfDialog() {
  const dialog = $('#pdf-dialog');
  const form = $('#pdf-form');
  const boxes = () => PDF_SECTIONS.map((k) => form.elements[k]);
  const sync = () => { $('#pdf-export-go').disabled = !boxes().some((b) => b.checked); };
  $('#export-pdf-v2').addEventListener('click', () => {
    boxes().forEach((b) => { b.checked = true; }); // all checked by default
    sync();
    dialog.showModal();
  });
  form.addEventListener('change', sync);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'export') return;
    const omit = PDF_SECTIONS.filter((k) => !form.elements[k].checked).map((k) => `print-no-${k}`);
    document.body.classList.add(...omit);
    window.addEventListener('afterprint', () => document.body.classList.remove(...omit), { once: true });
    setTimeout(() => window.print(), 0); // let the dialog close before the print preview opens
  });
}

// Print header: page title (left) + date & time (right), rendered by the @page margin boxes
window.addEventListener('beforeprint', () => {
  const root = document.documentElement.style;
  const title = document.title.split(' · ')[0];
  const stamp = new Date().toLocaleString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
  root.setProperty('--print-title', JSON.stringify(title));
  root.setProperty('--print-stamp', JSON.stringify(stamp));
});
