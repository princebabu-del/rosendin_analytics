/*
 * Prototype version switcher (fixed, bottom-left of the viewport).
 *   v1 · New baseline          — starts as a copy of v2; diverge it with isV1 / [data-v1-only]
 *   v2 · Initial Requirements  — BuilderFax Insights only (no Compliance view)
 *   v3 · Additional features   — the full Compliance & Insights layout
 * The choice is saved in localStorage and can be forced with ?version=v1|v2|v3.
 * `<html data-version>` drives the [data-v1-only] / [data-v2-only] / [data-v3-only] CSS rules
 * ([data-v2-only] shows in v1 and v2).
 */

const KEY = 'bf-prototype-version-3'; // new key: old saved 'v1'/'v2' meant today's v2/v3
export const VERSIONS = [
  { id: 'v1', label: 'V1', desc: 'New baseline' },
  { id: 'v2', label: 'V2', desc: 'Initial Requirements' },
  { id: 'v3', label: 'V3', desc: 'Additional features' },
];
const DEFAULT = 'v1';
const valid = (v) => VERSIONS.some((x) => x.id === v);

export function getVersion() {
  const fromUrl = new URLSearchParams(location.search).get('version');
  if (valid(fromUrl)) {
    try { localStorage.setItem(KEY, fromUrl); } catch { /* storage unavailable */ }
    return fromUrl;
  }
  try {
    const saved = localStorage.getItem(KEY);
    if (valid(saved)) return saved;
  } catch { /* storage unavailable */ }
  return DEFAULT;
}

export const VERSION = getVersion();
export const isV1 = VERSION === 'v1';
export const isV2 = VERSION === 'v2';
export const isV3 = VERSION === 'v3';
/** V1 and V2 share the BuilderFax Insights-only layout (V1 starts as a copy of V2). */
export const isV1V2 = !isV3;
document.documentElement.dataset.version = VERSION;

function setVersion(v) {
  try { localStorage.setItem(KEY, v); } catch { /* storage unavailable */ }
  const url = new URL(location.href);
  url.searchParams.delete('version');
  if (v !== 'v3') url.searchParams.delete('view'); // v1/v2 have no Compliance | Insights switch
  url.hash = '';
  // Without storage the URL param carries the choice.
  let stored = false;
  try { stored = localStorage.getItem(KEY) === v; } catch { /* storage unavailable */ }
  if (!stored) url.searchParams.set('version', v);
  location.href = url.toString();
}

const EXPERTISE_KEY = 'bf-show-we-expertise'; // hidden by default
let EXPERTISE_ON = false;
try { EXPERTISE_ON = localStorage.getItem(EXPERTISE_KEY) === '1'; } catch { /* storage unavailable */ }
document.documentElement.dataset.weExpertise = EXPERTISE_ON ? 'on' : 'off';

/* Scenarios · Empty state: the dashboard renders as if no employees have shared any data. */
const EMPTY_KEY = 'bf-scenario-empty'; // off by default
let EMPTY_ON = false;
try { EMPTY_ON = localStorage.getItem(EMPTY_KEY) === '1'; } catch { /* storage unavailable */ }
export const isEmptyScenario = () => EMPTY_ON;

export function renderVersionSwitcher() {
  if (document.getElementById('version-switcher')) return;
  const current = VERSIONS.find((v) => v.id === VERSION);
  const wrap = document.createElement('div');
  wrap.className = 'version-switcher no-print';
  wrap.id = 'version-switcher';
  wrap.innerHTML = `
    <div class="version-switcher__panel" id="version-panel" role="radiogroup" aria-labelledby="version-panel-title" hidden>
      <p class="version-switcher__title" id="version-panel-title">Version</p>
      ${VERSIONS.map((v) => `
        <button type="button" class="version-option" role="radio" aria-checked="${v.id === VERSION}" data-version="${v.id}">
          <span class="version-option__label">${v.label}</span>
          <span class="version-option__desc">${v.desc}</span>
        </button>`).join('')}
      <label class="version-check">
        <input type="checkbox" id="we-expertise-toggle" ${EXPERTISE_ON ? 'checked' : ''} />
        <span>Show Work Experience by Expertise</span>
      </label>
      <p class="version-switcher__title version-switcher__title--section">Scenarios</p>
      <label class="version-check version-check--plain">
        <input type="checkbox" id="empty-scenario-toggle" ${EMPTY_ON ? 'checked' : ''} />
        <span>Empty state</span>
      </label>
    </div>
    <button type="button" class="version-switcher__toggle" aria-expanded="false" aria-controls="version-panel">
      <span class="version-switcher__dot" aria-hidden="true"></span>${current.label} · ${current.desc}
    </button>`;
  document.body.append(wrap);

  const toggle = wrap.querySelector('.version-switcher__toggle');
  const panel = wrap.querySelector('#version-panel');
  const setOpen = (open) => {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) panel.querySelector('[aria-checked="true"]').focus();
  };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  panel.addEventListener('click', (e) => {
    const opt = e.target.closest('[data-version]');
    if (!opt) return;
    if (opt.dataset.version === VERSION) { setOpen(false); return; }
    setVersion(opt.dataset.version);
  });
  panel.querySelector('#we-expertise-toggle').addEventListener('change', (e) => {
    document.documentElement.dataset.weExpertise = e.target.checked ? 'on' : 'off';
    try { localStorage.setItem(EXPERTISE_KEY, e.target.checked ? '1' : '0'); } catch { /* storage unavailable */ }
  });
  panel.querySelector('#empty-scenario-toggle').addEventListener('change', (e) => {
    EMPTY_ON = e.target.checked;
    try { localStorage.setItem(EMPTY_KEY, EMPTY_ON ? '1' : '0'); } catch { /* storage unavailable */ }
    document.dispatchEvent(new CustomEvent('bf:scenario'));
  });
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { setOpen(false); toggle.focus(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const opts = [...panel.querySelectorAll('[data-version]')];
      const i = opts.indexOf(document.activeElement);
      opts[(i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length].focus();
    }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#version-switcher')) setOpen(false); });
}
