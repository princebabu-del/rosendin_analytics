/**
 * Dropdown (Figma 16817:9331, "_Command dropdown menu item", no leading icon).
 *
 * Enhances a native <select> inside a .select-wrap: the select stays in the DOM (hidden) as the
 * source of truth, so existing code can keep reading/setting `select.value`, replacing its
 * options and listening for `change`. The trigger and list mirror it.
 */
const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
let openDropdown = null;

document.addEventListener('click', (e) => {
  if (openDropdown && !openDropdown.wrap.contains(e.target)) openDropdown.close();
});

let uid = 0;

export function enhanceSelect(select) {
  if (select.dataset.enhanced) return;
  select.dataset.enhanced = 'true';
  const wrap = select.closest('.select-wrap');
  wrap.classList.add('dropdown');
  const listId = `${select.id || `dd-${++uid}`}-list`;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = `${select.className} dropdown__trigger`;
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', listId);
  const label = select.getAttribute('aria-label') || wrap.querySelector('.sr-only')?.textContent;
  if (label) trigger.setAttribute('aria-label', label);
  const text = document.createElement('span');
  text.className = 'dropdown__value';
  trigger.append(text);

  const list = document.createElement('ul');
  list.className = 'dropdown__menu';
  list.id = listId;
  list.setAttribute('role', 'listbox');
  list.tabIndex = -1;
  list.hidden = true;

  select.hidden = true;
  select.tabIndex = -1;
  select.after(trigger);
  wrap.append(list);

  let active = -1;
  const items = () => [...list.children];
  const setActive = (i) => {
    const all = items();
    active = Math.max(0, Math.min(i, all.length - 1));
    all.forEach((el, k) => el.classList.toggle('is-active', k === active));
    all[active]?.scrollIntoView({ block: 'nearest' });
    if (all[active]) list.setAttribute('aria-activedescendant', all[active].id);
  };

  const sync = () => {
    const opt = select.selectedOptions[0];
    text.textContent = opt ? opt.textContent : '';
    items().forEach((el) => el.setAttribute('aria-selected', String(el.dataset.value === select.value)));
  };
  const build = () => {
    list.innerHTML = [...select.options].map((o, i) =>
      `<li class="dropdown__item" role="option" id="${listId}-${i}" data-value="${o.value.replace(/"/g, '&quot;')}"><span>${o.textContent.replace(/</g, '&lt;')}</span></li>`).join('');
    sync();
  };

  const api = {
    wrap,
    open() {
      if (openDropdown && openDropdown !== api) openDropdown.close();
      openDropdown = api;
      list.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      setActive(select.selectedIndex);
      list.focus();
    },
    close(refocus = false) {
      if (openDropdown === api) openDropdown = null;
      list.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      if (refocus) trigger.focus();
    },
  };
  const choose = (value) => {
    api.close(true);
    if (value === select.value) return;
    valueDesc.set.call(select, value);
    sync();
    select.dispatchEvent(new Event('change', { bubbles: true }));
  };

  trigger.addEventListener('click', () => (list.hidden ? api.open() : api.close()));
  trigger.addEventListener('keydown', (e) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); api.open(); }
  });
  list.addEventListener('click', (e) => {
    const item = e.target.closest('.dropdown__item');
    if (item) choose(item.dataset.value);
  });
  list.addEventListener('mousemove', (e) => {
    const item = e.target.closest('.dropdown__item');
    if (item) setActive(items().indexOf(item));
  });
  list.addEventListener('keydown', (e) => {
    const n = items().length;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((active + 1) % n); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((active - 1 + n) % n); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(n - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (items()[active]) choose(items()[active].dataset.value); }
    else if (e.key === 'Escape') { e.preventDefault(); api.close(true); }
    else if (e.key === 'Tab') api.close();
  });

  // Keep the trigger in step when code sets `select.value` or replaces the options.
  Object.defineProperty(select, 'value', {
    configurable: true,
    get() { return valueDesc.get.call(this); },
    set(v) { valueDesc.set.call(this, v); sync(); },
  });
  new MutationObserver(build).observe(select, { childList: true, subtree: true });
  build();
  return api;
}

/* Rows-per-page selects are re-rendered with every pagination update: enhance each new one as it appears
   (its menu opens upward, see .per-page .dropdown__menu). */
const enhancePerPage = (root) => root.querySelectorAll?.('select[id$="-per-page"]:not([data-enhanced])').forEach(enhanceSelect);
new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && enhancePerPage(n))))
  .observe(document.documentElement, { childList: true, subtree: true });
enhancePerPage(document);
