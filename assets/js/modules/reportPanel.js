/**
 * "Generate Report" side panel: a chat that turns a plain-language request
 * into a report plan the user can adjust, then generates it. A History tab
 * lists pending (not yet generated) and ready reports.
 */
import { TRADES, tradeName } from './data.js';
import { esc, icon, toast } from './ui.js';
import {
  SUGGESTED_REPORTS, REPORT_TITLES, matchReport, detectTrade, reportSections,
} from './reports.js';
import { store, relativeTime } from './reportStore.js';
import { $ } from './utils.js';

const STEPS = [
  'Reading employee and worker-profile records',
  'Crunching the numbers',
  'Writing key takeaways',
  'Laying out the report',
];
const STEP_MS = 650;
const TYPING_MS = 700;

export function initReportPanel({ openReport, downloadReport }) {
  const panel = $('#report-panel');
  const body = $('#drawer-body');
  const form = $('#composer');
  const input = $('#composer-input');
  const ui = { tab: 'chat', currentId: null, typing: false, steps: {}, renaming: null };

  const current = () => (ui.currentId ? store.get(ui.currentId) : null);
  const isOpen = () => document.body.classList.contains('panel-open');

  /* ------------------------------------------------------------ Chat bits */
  const aiMsg = (html) => `
    <div class="msg msg--ai">
      <span class="msg__avatar">${icon.sparkle('icon-sm')}</span>
      <div class="msg__content">${html}</div>
    </div>`;

  const chips = (list) => `<div class="chip-stack">${list.map((r) =>
    `<button class="chip" type="button" data-suggest="${esc(r.question)}">${esc(r.question)}</button>`).join('')}</div>`;

  function welcome() {
    return `
      <div class="welcome">
        <span class="welcome__icon">${icon.sparkle('icon')}</span>
        <div class="welcome__content">
          <h3 class="welcome__title">Ask for a report</h3>
          <p class="welcome__text">Describe a report in plain language. I'll propose what goes in it, you adjust, then I generate it. Every report is kept in History.</p>
        </div>
        <div class="welcome__suggestions">
          <p class="welcome__label">Try one of these</p>
          ${chips(SUGGESTED_REPORTS)}
        </div>
      </div>`;
  }

  function planCard(r, interactive) {
    const sections = reportSections(r.templateId);
    if (!interactive) {
      return `<div class="plan plan--static">
        <span class="plan__icon">${icon.file('icon-sm')}</span>
        <div><p class="plan__eyebrow">Proposed report</p>
        <p class="plan__title">${esc(REPORT_TITLES[r.templateId])}</p>
        <p class="plan__meta">${esc(tradeName(r.trade))} · ${r.sections.length} of ${sections.length} sections</p></div>
      </div>`;
    }
    return `<div class="plan" data-plan="${r.id}">
      <div class="plan__head">
        <span class="plan__icon">${icon.file('icon-sm')}</span>
        <div><p class="plan__eyebrow">Proposed report</p><p class="plan__title">${esc(r.title)}</p></div>
      </div>
      <label class="plan__field">
        <span class="plan__label">Trade scope</span>
        <span class="select-wrap select-wrap--block">
          <select class="select select--sm" data-plan-trade>
            <option value="all">All trades</option>
            ${TRADES.map((t) => `<option value="${t.id}" ${t.id === r.trade ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}
          </select>
          <img class="chev" src="assets/icons/chevron-down.svg" alt="" />
        </span>
      </label>
      <fieldset class="plan__field">
        <legend class="plan__label">Include</legend>
        <div class="plan__checks">
          ${sections.map((s) => `<label class="check"><input type="checkbox" data-plan-section="${s.key}" ${r.sections.includes(s.key) ? 'checked' : ''} /><span>${esc(s.label)}</span></label>`).join('')}
        </div>
      </fieldset>
      <div class="plan__foot">
        <button class="btn btn--primary btn--sm" type="button" data-generate="${r.id}">${icon.sparkle('icon-sm')}Generate report</button>
        <span class="plan__saved">${icon.clock('icon-sm')}Saved to Pending</span>
      </div>
    </div>`;
  }

  function progressHtml(r, live) {
    const step = live ? (ui.steps[r.id] ?? 0) : STEPS.length;
    return `<ul class="steps" aria-live="polite">${STEPS.map((s, i) => {
      const state = i < step ? 'done' : i === step ? 'active' : 'todo';
      return `<li class="steps__item steps__item--${state}">
        <span class="steps__dot">${state === 'done' ? icon.check('icon-sm') : ''}</span>${esc(s)}${state === 'active' ? '…' : ''}</li>`;
    }).join('')}</ul>`;
  }

  function renderMessage(r, m, i, lastPlan, lastProgress) {
    if (m.role === 'user') return `<div class="msg msg--user"><div class="msg__bubble">${esc(m.text)}</div></div>`;
    switch (m.kind) {
      case 'plan': return aiMsg(planCard(r, i === lastPlan && r.status === 'draft'));
      case 'suggest': return aiMsg(`<p>${m.html}</p>${chips(SUGGESTED_REPORTS)}`);
      case 'progress': return aiMsg(`<p>${r.status === 'generating' && i === lastProgress ? 'Generating your report…' : 'Report generated.'}</p>${progressHtml(r, r.status === 'generating' && i === lastProgress)}`);
      case 'ready': return aiMsg(`
        <p><strong>${esc(r.title)}</strong> is ready. It's open on the left and saved in History.</p>
        <div class="msg__actions">
          <button class="btn btn--sm" type="button" data-open="${r.id}">${icon.eye('icon-sm')}Open preview</button>
          <button class="btn btn--sm" type="button" data-download="${r.id}">${icon.download('icon-sm')}Download PDF</button>
        </div>`);
      default: return aiMsg(`<p>${m.html}</p>`);
    }
  }

  function renderChat() {
    const r = current();
    if (!r) return welcome();
    const kinds = r.messages.map((m) => m.kind);
    const lastPlan = kinds.lastIndexOf('plan');
    const lastProgress = kinds.lastIndexOf('progress');
    return `<div class="thread">
      ${r.messages.map((m, i) => renderMessage(r, m, i, lastPlan, lastProgress)).join('')}
      ${ui.typing ? aiMsg('<span class="typing" aria-label="Thinking"><i></i><i></i><i></i></span>') : ''}
    </div>`;
  }

  /* -------------------------------------------------------------- History */
  function historyItem(r) {
    const pending = r.status !== 'ready';
    const meta = r.status === 'generating' ? 'Generating…'
      : pending ? `Updated ${relativeTime(r.updatedAt)}` : `Generated ${relativeTime(r.generatedAt)}`;
    const action = pending ? `data-continue="${r.id}"` : `data-open="${r.id}"`;
    const meta_ = `<span class="hitem__meta">${esc(tradeName(r.trade))} · ${meta}</span>`;
    if (ui.renaming === r.id) {
      return `<li class="hitem is-renaming">
        <div class="hitem__main">
          <span class="hitem__text">
            <span class="hitem__title hitem__rename" contenteditable="plaintext-only" spellcheck="false" role="textbox" aria-label="Report name" data-rename="${r.id}">${esc(r.title)}</span>
            ${meta_}
          </span>
        </div>
        <div class="hitem__actions" aria-hidden="true"><span class="btn btn--ghost btn--sm btn--icon"></span></div>
      </li>`;
    }
    return `<li class="hitem">
      <button class="hitem__main" type="button" ${action}>
        <span class="hitem__text">
          <span class="hitem__title">${esc(r.title)}</span>
          ${meta_}
        </span>
      </button>
      <div class="hitem__actions">
        <button class="btn btn--ghost btn--sm btn--icon" type="button" data-menu="${r.id}" aria-haspopup="menu" aria-expanded="false" aria-controls="hitem-menu" aria-label="More actions for ${esc(r.title)}">${icon.dotsVertical('icon-sm')}</button>
      </div>
    </li>`;
  }

  function renderHistory() {
    const byDate = (k) => (a, b) => new Date(b[k]) - new Date(a[k]);
    const pending = store.pending().sort(byDate('updatedAt'));
    const ready = store.all().filter((r) => r.status === 'ready').sort(byDate('generatedAt'));
    const group = (title, list, empty) => `
      <section class="history__group">
        <h3 class="history__title">${title}<span class="badge num">${list.length}</span></h3>
        ${list.length ? `<ul class="history__list" role="list">${list.map(historyItem).join('')}</ul>` : `<p class="history__empty">${empty}</p>`}
      </section>`;
    return `<div class="history">
      ${group('Pending', pending, 'Nothing pending.')}
      ${group('Ready', ready, 'No reports yet. Generate one in New Report.')}
    </div>`;
  }

  /* --------------------------------------------------------------- Render */
  function render({ scroll = false } = {}) {
    panel.querySelectorAll('[data-panel-tab]').forEach((t) => {
      const on = t.dataset.panelTab === ui.tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    closeMenu();
    body.innerHTML = ui.tab === 'chat' ? renderChat() : renderHistory();
    const renameInput = body.querySelector('[data-rename]');
    if (renameInput) {
      requestAnimationFrame(() => {
        renameInput.focus();
        // Select the whole title so typing replaces it.
        const range = document.createRange();
        range.selectNodeContents(renameInput);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      });
    }
    body.setAttribute('aria-labelledby', `panel-tab-${ui.tab}`);
    form.hidden = ui.tab !== 'chat';
    const r = current();
    const busy = ui.typing || r?.status === 'generating';
    input.disabled = busy;
    form.querySelector('button').disabled = busy;
    input.placeholder = r?.templateId ? 'Refine it, e.g. “only foremen”' : 'Describe the report you want…';
    if (scroll) body.scrollTop = body.scrollHeight;
  }

  function updateCounts() {
    const n = store.pending().length;
    const badge = $('#history-count');
    badge.textContent = n ? String(n) : '';
    badge.hidden = !n;
    // Yellow dot on the Generate Report button while any report is pending.
    const dot = $('#pending-dot');
    if (dot) dot.hidden = !n;
    $('#open-ask')?.setAttribute('aria-label', n ? `Generate Report, ${n} report${n === 1 ? '' : 's'} pending` : 'Generate Report');
  }
  store.subscribe(updateCounts);
  updateCounts();

  /* ------------------------------------------------------------- Behavior */
  function respond(id, text) {
    const r = store.get(id);
    const match = matchReport(text);
    const trade = detectTrade(text);
    const say = (html) => store.addMessage(id, { role: 'ai', kind: 'text', html });
    const plan = () => store.addMessage(id, { role: 'ai', kind: 'plan' });

    if (match && match.id !== r.templateId && (match.confident || !r.templateId)) {
      const title = REPORT_TITLES[match.id];
      const scope = trade ?? r.trade;
      store.update(id, { templateId: match.id, title, trade: scope, sections: reportSections(match.id).map((s) => s.key) });
      say(match.confident
        ? `Here's what I'll put together for <strong>${esc(tradeName(scope))}</strong>. Adjust the scope or sections, then generate.`
        : `I think you're after <strong>${esc(title)}</strong>. It's the closest report I can build in this demo. Adjust it, then generate.`);
      plan();
    } else if (r.templateId) {
      if (trade && trade !== r.trade) {
        store.update(id, { trade });
        say(`Done. Scoped to <strong>${esc(tradeName(trade))}</strong>.`);
      } else if (match && match.id === r.templateId) {
        say("That's the report I have lined up. Generate it when you're ready.");
      } else {
        say('I can change the trade scope (e.g. “only foremen”) or the sections below. For a different report, describe it or start a new one.');
      }
      plan();
    } else {
      if (trade) store.update(id, { trade });
      store.addMessage(id, {
        role: 'ai',
        kind: 'suggest',
        html: "I can't build that one in this demo yet. In the full product, AI would build a custom analysis on live data. These are the reports I can put together now:",
      });
    }
  }

  function send(raw) {
    const text = raw.trim();
    let r = current();
    if (!text || ui.typing || r?.status === 'generating') return;
    if (!r || r.status === 'ready') {
      // Refining a finished report starts a new one that inherits its setup.
      const base = r ? { templateId: r.templateId, title: r.title, trade: r.trade, sections: r.sections } : { trade: 'all' };
      r = store.create({ ...base, question: text });
      ui.currentId = r.id;
    }
    store.addMessage(r.id, { role: 'user', text });
    input.value = '';
    autosize();
    ui.typing = true;
    render({ scroll: true });
    const id = r.id;
    setTimeout(() => {
      ui.typing = false;
      respond(id, text);
      if (ui.currentId === id) { render({ scroll: true }); input.focus(); }
    }, TYPING_MS);
  }

  function generate(id) {
    const r = store.get(id);
    if (!r.sections.length) { toast('Pick at least one section to include'); return; }
    store.update(id, { status: 'generating', messages: [...r.messages, { role: 'ai', kind: 'progress' }] });
    ui.steps[id] = 0;
    render({ scroll: true });
    const tick = () => {
      ui.steps[id] += 1;
      if (ui.steps[id] < STEPS.length) {
        if (ui.currentId === id && ui.tab === 'chat') render({ scroll: true });
        setTimeout(tick, STEP_MS);
        return;
      }
      const done = store.get(id);
      if (!done) return; // deleted mid-generation
      store.update(id, {
        status: 'ready',
        generatedAt: new Date().toISOString(),
        messages: [...done.messages, { role: 'ai', kind: 'ready' }],
      });
      if (isOpen()) render({ scroll: true });
      if (isOpen() && ui.currentId === id) openReport(id);
      else toast(`Report ready: ${done.title}`);
    };
    setTimeout(tick, STEP_MS);
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
  }

  /* ------------------------------------------------- History item menu */
  // One shared menu, fixed-positioned so the scrolling body can't clip it.
  const menu = document.createElement('div');
  menu.className = 'menu hmenu';
  menu.id = 'hitem-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;
  menu.innerHTML = `
    <button class="menu__item" type="button" role="menuitem" data-menu-action="rename">${icon.edit('icon-sm')}Rename</button>
    <button class="menu__item menu__item--danger" type="button" role="menuitem" data-menu-action="delete">${icon.trash('icon-sm')}Delete</button>`;
  panel.append(menu);
  let menuFor = null; // { id, btn }

  function openMenu(btn, id) {
    closeMenu();
    menuFor = { id, btn };
    btn.setAttribute('aria-expanded', 'true');
    btn.closest('.hitem')?.classList.add('is-active');
    menu.hidden = false;
    const b = btn.getBoundingClientRect();
    const h = menu.offsetHeight;
    const below = b.bottom + 4 + h <= window.innerHeight - 8;
    menu.style.top = `${below ? b.bottom + 4 : b.top - 4 - h}px`;
    menu.style.left = `${Math.max(8, b.right - menu.offsetWidth)}px`;
    menu.querySelector('.menu__item').focus();
  }

  function closeMenu({ focus = false } = {}) {
    if (!menuFor) return;
    const { btn } = menuFor;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    btn.closest('.hitem')?.classList.remove('is-active');
    if (focus && btn.isConnected) btn.focus();
    menuFor = null;
  }

  function deleteReport(id) {
    const r = store.get(id);
    // eslint-disable-next-line no-alert
    if (r && window.confirm(`Delete “${r.title}”? This can't be undone.`)) {
      store.remove(r.id);
      if (ui.currentId === r.id) ui.currentId = null;
      render();
      toast('Report deleted');
    }
  }

  function finishRename(save) {
    const id = ui.renaming;
    if (!id) return;
    const field = body.querySelector('[data-rename]');
    const title = field?.textContent.replace(/\s+/g, ' ').trim().slice(0, 80);
    ui.renaming = null;
    if (save && title && title !== store.get(id)?.title) store.update(id, { title });
    render();
    body.querySelector(`[data-menu="${id}"]`)?.focus();
  }

  menu.addEventListener('click', (e) => {
    const item = e.target.closest('[data-menu-action]');
    if (!item || !menuFor) return;
    const { id } = menuFor;
    closeMenu();
    if (item.dataset.menuAction === 'rename') { ui.renaming = id; render(); }
    else deleteReport(id);
  });
  menu.addEventListener('keydown', (e) => {
    const items = [...menu.querySelectorAll('.menu__item')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.stopPropagation(); closeMenu({ focus: true }); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Tab') closeMenu();
  });
  document.addEventListener('click', (e) => {
    if (menuFor && !menu.contains(e.target) && !e.target.closest('[data-menu]')) closeMenu();
  });
  body.addEventListener('scroll', () => closeMenu(), { passive: true });
  window.addEventListener('resize', () => closeMenu());

  body.addEventListener('keydown', (e) => {
    if (!e.target.matches('[data-rename]')) return;
    if (e.key === 'Enter') { e.preventDefault(); finishRename(true); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finishRename(false); }
  });
  body.addEventListener('focusout', (e) => {
    if (e.target.matches('[data-rename]')) finishRename(true);
  });

  /* --------------------------------------------------------------- Events */
  form.addEventListener('submit', (e) => { e.preventDefault(); send(input.value); });
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
  });

  panel.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.menu) {
      if (menuFor?.id === t.dataset.menu) closeMenu();
      else openMenu(t, t.dataset.menu);
      return;
    }
    if (t.dataset.panelTab) {
      // "New Report" starts fresh once the current report is finished.
      if (t.dataset.panelTab === 'chat' && current()?.status === 'ready') ui.currentId = null;
      ui.renaming = null;
      ui.tab = t.dataset.panelTab; render({ scroll: ui.tab === 'chat' }); return;
    }
    if (t.hasAttribute('data-close-panel')) { api.close(); return; }
    if (t.dataset.suggest) { send(t.dataset.suggest); return; }
    if (t.dataset.generate) { generate(t.dataset.generate); return; }
    if (t.dataset.continue) { api.open({ tab: 'chat', id: t.dataset.continue }); return; }
    if (t.dataset.open) { ui.currentId = t.dataset.open; openReport(t.dataset.open); return; }
    if (t.dataset.download) { downloadReport(t.dataset.download); return; }
  });

  // Plan edits save straight to the record (no re-render, so focus stays put).
  panel.addEventListener('change', (e) => {
    const planEl = e.target.closest('[data-plan]');
    if (!planEl) return;
    const id = planEl.dataset.plan;
    if (e.target.matches('[data-plan-trade]')) store.update(id, { trade: e.target.value });
    if (e.target.matches('[data-plan-section]')) {
      const keys = [...planEl.querySelectorAll('[data-plan-section]:checked')].map((c) => c.dataset.planSection);
      store.update(id, { sections: keys });
    }
  });

  // Arrow keys move between the two panel tabs.
  panel.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    ui.tab = ui.tab === 'chat' ? 'history' : 'chat';
    render();
    panel.querySelector(`[data-panel-tab="${ui.tab}"]`).focus();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen() && !document.querySelector('dialog[open]')) api.close();
  });

  // Keep the drawer below the top nav and the page header; as the header
  // scrolls away the drawer grows up to the (pinned) nav.
  function placeDrawer() {
    const nav = document.querySelector('#global-nav');
    const sub = document.querySelector('#sub-header');
    const navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
    const subBottom = sub && sub.offsetParent !== null && sub.offsetHeight ? sub.getBoundingClientRect().bottom : 0;
    panel.style.setProperty('--drawer-top', `${Math.round(Math.max(navBottom, subBottom))}px`);
  }
  window.addEventListener('scroll', () => { if (isOpen()) placeDrawer(); }, { passive: true });
  window.addEventListener('resize', () => { if (isOpen()) placeDrawer(); });
  window.addEventListener('hashchange', () => { if (isOpen()) requestAnimationFrame(placeDrawer); });
  // The header can change height (wrapping as the page narrows, re-renders).
  const subHeader = document.querySelector('#sub-header');
  if (subHeader && 'ResizeObserver' in window) new ResizeObserver(() => { if (isOpen()) placeDrawer(); }).observe(subHeader);

  const api = {
    /** id: a record to show; null = fresh chat; undefined = keep current. */
    open({ tab = 'chat', id } = {}) {
      if (id !== undefined) ui.currentId = id;
      else if (tab === 'chat' && current()?.status === 'ready') ui.currentId = null;
      ui.tab = tab;
      document.body.classList.add('panel-open');
      placeDrawer();
      panel.inert = false;
      panel.setAttribute('aria-hidden', 'false');
      render({ scroll: tab === 'chat' });
      requestAnimationFrame(() => (tab === 'chat' && !input.disabled ? input : panel.querySelector(`[data-panel-tab="${tab}"]`)).focus());
    },
    close() {
      document.body.classList.remove('panel-open');
      panel.inert = true;
      panel.setAttribute('aria-hidden', 'true');
      document.querySelector('#open-ask')?.focus();
    },
    isOpen,
    /** Open a fresh chat and ask `text` straight away. */
    ask(text) {
      api.open({ tab: 'chat', id: null });
      send(text);
    },
    refresh: () => isOpen() && render(),
  };
  panel.inert = true;
  return api;
}
