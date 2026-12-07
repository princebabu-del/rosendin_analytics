/**
 * Report history: every report the user asks for, pending or ready.
 *
 * A record: { id, title, question, templateId|null, trade, sections[], status,
 *             createdAt, updatedAt, generatedAt?, messages[] }
 * status: 'draft' (pending — waiting on the user) · 'generating' · 'ready'
 *
 * Saved in localStorage so history survives a reload (per browser only — the
 * real product would keep this server-side). Falls back to memory if storage
 * is blocked.
 */
import { reportSections, REPORT_TITLES } from './reports.js';

const KEY = 'ci-reports-v2'; // v2: new trade ids
const listeners = new Set();
const HOUR = 3_600_000;
const ago = (h) => new Date(Date.now() - h * HOUR).toISOString();
const allKeys = (id) => reportSections(id).map((s) => s.key);

function seed() {
  const mk = (id, templateId, trade, question, hoursAgo, status) => ({
    id,
    title: REPORT_TITLES[templateId],
    question,
    templateId,
    trade,
    sections: allKeys(templateId),
    status,
    createdAt: ago(hoursAgo),
    updatedAt: ago(hoursAgo),
    ...(status === 'ready' ? { generatedAt: ago(hoursAgo) } : {}),
    messages: [
      { role: 'user', text: question },
      { role: 'ai', kind: 'plan' },
      ...(status === 'ready' ? [{ role: 'ai', kind: 'progress' }, { role: 'ai', kind: 'ready' }] : []),
    ],
  });
  return [
    mk('r-seed-3', 'coverage', 'apprentice', 'Which apprentices still have gaps in their credentials?', 20, 'draft'),
    mk('r-seed-2', 'expiring', 'all', 'What credentials expire across all trades this year?', 50, 'ready'),
    mk('r-seed-1', 'experience', 'solar', 'Which solar installers have the most experience?', 150, 'ready'),
  ];
}

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      // A generation interrupted by a reload finishes "server-side".
      // Drop reports whose template no longer exists (e.g. the removed work-samples report).
      return JSON.parse(raw).filter((r) => !r.templateId || REPORT_TITLES[r.templateId]).map((r) => (r.status === 'generating'
        ? { ...r, status: 'ready', generatedAt: r.updatedAt, messages: [...r.messages, { role: 'ai', kind: 'ready' }] }
        : r));
    }
  } catch { /* storage unavailable or corrupt — start fresh */ }
  return seed();
}

let items = load();

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* memory only */ }
  listeners.forEach((fn) => fn());
}

export const store = {
  all: () => [...items],
  get: (id) => items.find((r) => r.id === id) ?? null,
  pending: () => items.filter((r) => r.status !== 'ready'),
  create(partial) {
    const now = new Date().toISOString();
    const record = {
      id: `r-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      title: 'Untitled report',
      question: '',
      templateId: null,
      trade: 'all',
      sections: [],
      status: 'draft',
      messages: [],
      createdAt: now,
      updatedAt: now,
      ...partial,
    };
    items = [record, ...items];
    persist();
    return record;
  },
  update(id, patch) {
    items = items.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: new Date().toISOString() } : r));
    persist();
    return store.get(id);
  },
  addMessage(id, message) {
    const r = store.get(id);
    return r ? store.update(id, { messages: [...r.messages, message] }) : null;
  },
  remove(id) {
    items = items.filter((r) => r.id !== id);
    persist();
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

export function relativeTime(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  if (d === 1) return 'yesterday';
  if (d < 7) return `${d} days ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
