/**
 * Simulated "Generate Report" engine.
 *
 * Concept: AI curates the analysis on live data (proposed, not built).
 * Demo: a plain-language request is keyword-matched to one of five report
 * templates, each computed from the fictional data in data.js. Every report is
 * a list of named sections so the user can choose what to include.
 */
import {
  TRADES, credentials, experience, workers, workerById, workerYears,
  tradeName, daysUntil, formatDate, getAnalytics, getCompliance,
} from './data.js';
import { esc, fmt, bars, progress, donut, legend } from './ui.js';

export const SUGGESTED_REPORTS = [
  { id: 'executive', question: 'Give me an executive summary of compliance and worker profiles' },
  { id: 'expiring', question: 'Which credentials are expiring, and for which trades?' },
  { id: 'coverage', question: 'How complete is credential coverage across workers?' },
  { id: 'experience', question: 'Which workers have the most experience?' },
];

const KEYWORDS = {
  executive: ['executive', 'summary', 'overview', 'complian', 'score', 'project', 'at risk', 'risk', 'leadership', 'snapshot'],
  expiring: ['expir', 'expiring', 'expires', 'expired', 'renew', 'lapse', 'due', 'valid', 'date', 'soon', 'outdated'],
  coverage: ['coverage', 'complete', 'missing', 'gap', 'gaps', 'without', 'how many', 'cert', 'badge', 'nccer', 'issuer', 'license'],
  experience: ['experience', 'years', 'senior', 'veteran', 'employer', 'role', 'tenure', 'background', 'most', 'skilled'],
};

export const REPORT_TITLES = {
  executive: 'Executive summary',
  expiring: 'Expiring credentials by trade',
  coverage: 'Credential coverage across workers',
  experience: 'Most experienced workers',
};

export function matchReport(question) {
  const q = question.toLowerCase();
  const exact = SUGGESTED_REPORTS.find((r) => r.question.toLowerCase() === q);
  if (exact) return { id: exact.id, confident: true };
  let best = null;
  let bestScore = 0;
  for (const [id, words] of Object.entries(KEYWORDS)) {
    const score = words.reduce((s, w) => s + (q.includes(w) ? (w.length > 6 ? 2 : 1) : 0), 0);
    if (score > bestScore) { best = id; bestScore = score; }
  }
  return best ? { id: best, confident: bestScore >= 2 } : null;
}

const TRADE_PATTERNS = [
  ['all', /\ball trades\b|\bevery trade\b|\beveryone\b|\ball workers\b/],
  ['journeyman', /journeym[ae]n|inside wire|wirem[ae]n/],
  ['apprentice', /apprentice/],
  ['foreman', /forem[ae]n/],
  ['low-voltage', /low[- ]?voltage|\blv\b/],
  ['solar', /solar|\bpv\b/],
  ['estimator', /\bestimators?\b/],
];
/** Pick a trade scope out of free text ("only foremen" → 'foreman'). */
export function detectTrade(text) {
  const q = text.toLowerCase();
  return TRADE_PATTERNS.find(([, re]) => re.test(q))?.[0] ?? null;
}

/* ------------------------------------------------------------ Helpers */
const tradesInScope = (trade) => (trade === 'all' ? TRADES : TRADES.filter((t) => t.id === trade));
const inTrade = (trade) => (workerId) => trade === 'all' || workerById(workerId).trade === trade;
const metric = (label, value, sub) => `
  <article class="card metric">
    <p class="metric__label">${label}</p>
    <div class="metric__row"><span class="metric__value num">${value}</span>${sub ? `<span class="metric__sub">${sub}</span>` : ''}</div>
  </article>`;
const card = (title, desc, body, { flush = false } = {}) => `
  <section class="card">
    <div class="card__header"><div><h3 class="card__title">${title}</h3>${desc ? `<p class="card__desc">${desc}</p>` : ''}</div></div>
    ${flush ? body : `<div class="card__body">${body}</div>`}
  </section>`;
const table = (head, rows, { compact = false } = {}) => `
  <div class="table-scroll" style="border-top:0">
    <table class="table ${compact ? 'table--compact' : ''}">
      <thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead>
      <tbody>${rows.length ? rows.join('') : `<tr><td colspan="${head.length}" class="empty">Nothing to show for this trade.</td></tr>`}</tbody>
    </table>
  </div>`;
const insights = (items) => card('Key takeaways', '', `<ul class="insights">${items.filter(Boolean).map((i) => `<li><span>${i}</span></li>`).join('')}</ul>`);
const sec = (key, label, html) => ({ key, label, html });
const grid2 = (...cards) => `<div class="grid-2" style="gap:16px">${cards.join('')}</div>`;
const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);

/* ---------------------------------------------------- 0. Executive summary */
function executiveReport(trade) {
  const c = getCompliance(trade);
  const a = getAnalytics(trade);
  const due30 = c.attention.filter((x) => x.days >= 0 && x.days <= 30).length;
  const expired = c.attention.filter((x) => x.days < 0).length;
  const worstProject = c.byProject[0];
  const worstTrade = c.byTrade[0];
  const rowFor = (r) => `<tr>
    <td class="cell-strong">${esc(r.name)}</td>
    <td style="min-width:220px">${progress(r.score)}</td>
    <td><span class="badge badge--${r.status.tone}">${r.status.label}</span></td>
    <td class="num">${r.employees}</td>
    <td class="num">${r.expiring}</td>
  </tr>`;
  const head = ['Name', 'Compliance score', 'Status', 'Employees', 'Expiring in 90 days'];

  return {
    title: REPORT_TITLES.executive,
    sections: [
      sec('kpis', 'Headline numbers', `<div class="grid-4">
        ${metric('Overall Compliance', `${c.overall}%`, `${fmt(c.compliant)} of ${fmt(c.total)} employees`)}
        ${metric('Employees at Risk', fmt(c.atRisk), 'score below 70%')}
        ${metric('Credentials Expired', fmt(expired), `${fmt(due30)} more due in 30 days`)}
        ${metric('Sharing Their Profile', `${c.total ? Math.round((c.sharing / c.total) * 100) : 0}%`, `${fmt(c.sharing)} of ${fmt(c.total)} employees`)}
      </div>`),
      sec('takeaways', 'Key takeaways', insights([
        `<strong>${c.overall}%</strong> of employees are fully compliant (${c.trend >= 0 ? 'up' : 'down'} ${Math.abs(c.trend)} pts vs. last 7 days); <strong>${fmt(c.atRisk)}</strong> ${plural(c.atRisk, 'is', 'are')} at risk.`,
        worstProject ? `<strong>${esc(worstProject.name)}</strong> is the lowest-scoring project at ${worstProject.score}% — ${worstProject.expiring} ${plural(worstProject.expiring, 'credential')} there expire within 90 days.` : '',
        c.byTrade.length > 1 ? `<strong>${esc(worstTrade.name)}</strong> trails the other trades at ${worstTrade.score}%.` : '',
        `<strong>${fmt(expired)}</strong> ${plural(expired, 'credential has', 'credentials have')} already expired and <strong>${fmt(due30)}</strong> more expire in the next 30 days.`,
        `Worker-added data: ${a.kpis.withCredsPct}% of sharing workers list personal credentials and ${a.kpis.withExpPct}% list work experience.`,
      ])),
      sec('trades', 'Compliance by trade', card('Compliance by trade', 'Average credential score of active employees in each trade', table(head, c.byTrade.map(rowFor)), { flush: true })),
      sec('projects', 'Lowest-scoring projects', card('Lowest-scoring projects', 'The five projects that need the most attention', table(head, c.byProject.slice(0, 5).map(rowFor)), { flush: true })),
      sec('profiles', 'Worker profile completeness', card('Worker profile completeness', 'Share of profile-sharing workers who added each kind of data', bars([
        { label: 'Personal credentials', value: a.kpis.withCredsPct },
        { label: 'Work experience', value: a.kpis.withExpPct },
      ], { variant: 'teal', max: 100, suffix: '%' }))),
    ],
  };
}

/* ---------------------------------------------------- 1. Expiring */
function expiringReport(trade) {
  const list = credentials
    .filter((c) => c.expires && inTrade(trade)(c.workerId))
    .map((c) => ({ ...c, days: daysUntil(c.expires), worker: workerById(c.workerId) }))
    .sort((a, b) => a.days - b.days);
  const within = (d) => list.filter((c) => c.days >= 0 && c.days <= d);
  const expired = list.filter((c) => c.days < 0);
  const in365 = within(365);

  const byTrade = tradesInScope(trade).map((t) => ({
    label: t.name, value: in365.filter((c) => c.worker.trade === t.id).length,
  })).sort((a, b) => b.value - a.value);
  const byType = new Map();
  in365.forEach((c) => byType.set(c.name, (byType.get(c.name) ?? 0) + 1));
  const typeRows = [...byType.entries()].sort((a, b) => b[1] - a[1]);

  const topTrade = byTrade[0];
  const topType = typeRows[0];
  const tone = (d) => (d < 0 ? 'error' : d <= 90 ? 'warning' : d <= 180 ? 'blue' : '');
  const n90 = within(90).length;

  return {
    title: REPORT_TITLES.expiring,
    sections: [
      sec('kpis', 'Headline numbers', `<div class="grid-4">
        ${metric('Expiring in 30 Days', fmt(within(30).length))}
        ${metric('Expiring in 90 Days', fmt(n90))}
        ${metric('Expiring in 6 Months', fmt(within(182).length))}
        ${metric('Expiring in 12 Months', fmt(in365.length), `of ${fmt(list.length)} that expire`)}
      </div>`),
      sec('takeaways', 'Key takeaways', insights([
        `<strong>${fmt(n90)}</strong> ${plural(n90, 'credential needs', 'credentials need')} action in the next 90 days${expired.length ? ` and <strong>${expired.length}</strong> already expired` : ''}.`,
        topTrade && topTrade.value ? `<strong>${esc(topTrade.label)}</strong> has the most renewals coming up in the next 12 months (${topTrade.value}).` : 'No renewals are due in the next 12 months.',
        topType ? `<strong>${esc(topType[0])}</strong> is the credential renewing most often (${topType[1]} in 12 months) — a candidate for a group renewal session.` : '',
        'NCCER badges and OSHA cards do not expire, so they are excluded from this view.',
      ])),
      sec('charts', 'Renewals by trade and credential', grid2(
        card('Renewals due in 12 months, by trade', 'Count of self-added credentials expiring', bars(byTrade, { variant: 'gold' })),
        card('Renewals due in 12 months, by credential', 'Which credentials drive the renewals', bars(typeRows.map(([label, value]) => ({ label, value })))),
      )),
      sec('table', 'Upcoming expirations table', card('Upcoming expirations', 'Next 6 months, soonest first', table(
        ['Credential', 'Worker', 'Trade', 'Issuer', 'Expires', 'Status'],
        list.filter((c) => c.days <= 182).map((c) => `<tr>
          <td class="cell-strong">${esc(c.name)}</td>
          <td class="nowrap">${esc(c.worker.name)}</td>
          <td class="nowrap">${esc(tradeName(c.worker.trade))}</td>
          <td class="nowrap">${esc(c.issuer)}</td>
          <td class="nowrap num">${formatDate(c.expires)}</td>
          <td class="nowrap"><span class="badge ${tone(c.days) ? `badge--${tone(c.days)}` : ''}">${c.days < 0 ? 'Expired' : `Expires in ${c.days} days`}</span></td>
        </tr>`),
      ), { flush: true })),
    ],
  };
}

/* ---------------------------------------------------- 2. Coverage */
function coverageReport(trade) {
  const a = getAnalytics(trade);
  const rows = tradesInScope(trade).map((t) => {
    const ws = workers.filter((w) => w.trade === t.id);
    const cs = credentials.filter((c) => workerById(c.workerId).trade === t.id);
    const holders = new Set(cs.map((c) => c.workerId)).size;
    return {
      trade: t.name,
      workers: ws.length,
      holders,
      pct: Math.round((holders / ws.length) * 100),
      avg: holders ? cs.length / holders : 0,
      nccerPct: cs.length ? Math.round((cs.filter((c) => c.nccer).length / cs.length) * 100) : 0,
    };
  }).sort((x, y) => y.pct - x.pct);

  const holderIds = new Set(a.credentials.map((c) => c.workerId));
  const missing = a.workers.filter((w) => !holderIds.has(w.id));
  const typeCoverage = a.creds.byType.slice(0, 8).map((r) => ({
    label: r.label, value: Math.round((r.value / a.totalWorkers) * 100),
  }));
  const segments = [
    { label: 'With credentials', value: a.kpis.withCreds, color: 'var(--chart-teal)' },
    { label: 'No credentials yet', value: a.totalWorkers - a.kpis.withCreds, color: 'var(--chart-gray)' },
  ];
  const best = rows[0];
  const worst = rows[rows.length - 1];

  return {
    title: REPORT_TITLES.coverage,
    sections: [
      sec('kpis', 'Headline numbers', `<div class="grid-4">
        ${metric('Coverage', `${a.kpis.withCredsPct}%`, `${fmt(a.kpis.withCreds)} of ${fmt(a.totalWorkers)} workers`)}
        ${metric('Credentials per Holder', fmt(a.kpis.withCreds ? a.creds.total / a.kpis.withCreds : 0, 1))}
        ${metric('NCCER-Sourced', `${a.creds.total ? Math.round((a.creds.nccer / a.creds.total) * 100) : 0}%`, `${fmt(a.creds.nccer)} badges`)}
        ${metric('Workers with None', fmt(missing.length), 'nudge candidates')}
      </div>`),
      sec('takeaways', 'Key takeaways', insights([
        `<strong>${a.kpis.withCredsPct}%</strong> of sharing workers have added at least one personal credential.`,
        rows.length > 1 ? `<strong>${esc(best.trade)}</strong> leads at ${best.pct}%; <strong>${esc(worst.trade)}</strong> trails at ${worst.pct}%.` : '',
        `<strong>${fmt(missing.length)}</strong> ${plural(missing.length, 'worker has', 'workers have')} not added any credentials yet — a single nudge campaign could close most of the gap.`,
      ])),
      sec('trades', 'Coverage by trade', card('Coverage by trade', 'Share of workers with at least one self-added credential', table(
        ['Trade', 'Workers', 'With credentials', 'Coverage', 'Avg per holder', 'NCCER share'],
        rows.map((r) => `<tr>
          <td class="cell-strong">${esc(r.trade)}</td>
          <td class="num">${r.workers}</td>
          <td class="num">${r.holders}</td>
          <td style="min-width:220px">${progress(r.pct)}</td>
          <td class="num">${fmt(r.avg, 1)}</td>
          <td class="num">${r.nccerPct}%</td>
        </tr>`),
      ), { flush: true })),
      sec('charts', 'Coverage charts', grid2(
        card('Workers with vs without credentials', '', `<div class="donut-block">${donut(segments, { centerValue: `${a.kpis.withCredsPct}%`, centerLabel: 'covered', size: 180 })}${legend(segments)}</div>`),
        card('How widely each credential is held', '% of sharing workers holding it', bars(typeCoverage, { variant: 'teal', max: 100, suffix: '%' })),
      )),
      sec('missing', 'Workers with no credentials', card('Workers with no personal credentials', 'Good candidates for a nudge to complete their profile', table(
        ['Worker', 'Trade', 'Has experience'],
        missing.map((w) => `<tr>
          <td class="cell-strong">${esc(w.name)}</td>
          <td>${esc(tradeName(w.trade))}</td>
          <td>${experience.some((e) => e.workerId === w.id) ? '<span class="badge badge--success">Yes</span>' : '<span class="badge">No</span>'}</td>
        </tr>`),
        { compact: true },
      ), { flush: true })),
    ],
  };
}

/* ---------------------------------------------------- 3. Experience */
function experienceReport(trade) {
  const a = getAnalytics(trade);
  const ids = [...new Set(a.experience.map((e) => e.workerId))];
  const ranked = ids.map((id) => {
    const recs = experience.filter((e) => e.workerId === id);
    return {
      worker: workerById(id),
      years: workerYears.get(id),
      employers: [...new Set(recs.map((r) => r.employer))],
      roles: [...new Set(recs.map((r) => r.role))],
      creds: credentials.filter((c) => c.workerId === id).length,
    };
  }).sort((x, y) => y.years - x.years || y.creds - x.creds || x.worker.name.localeCompare(y.worker.name));

  const avgByTrade = tradesInScope(trade).map((t) => {
    const ys = ranked.filter((r) => r.worker.trade === t.id).map((r) => r.years);
    return { label: t.name, value: ys.length ? Math.round((ys.reduce((s, y) => s + y, 0) / ys.length) * 10) / 10 : 0 };
  }).sort((x, y) => y.value - x.value);
  const veterans = ranked.filter((r) => r.years > 10);
  const top = ranked[0];
  const depthCard = card('Experience depth', 'Workers by years in the trade', bars(a.exp.depth, { variant: 'teal' }));

  return {
    title: REPORT_TITLES.experience,
    sections: [
      sec('kpis', 'Headline numbers', `<div class="grid-4">
        ${metric('Workers with Experience', fmt(ids.length), `${a.kpis.withExpPct}% of sharing workers`)}
        ${metric('Avg. Years in Trade', fmt(a.exp.avgYears, 1))}
        ${metric('10+ Year Veterans', fmt(veterans.length))}
        ${metric('Experience Records', fmt(a.exp.records))}
      </div>`),
      sec('takeaways', 'Key takeaways', insights([
        top ? `<strong>${esc(top.worker.name)}</strong> (${esc(tradeName(top.worker.trade))}) lists the most experience at ${top.years} years.` : 'No experience records for this trade yet.',
        `<strong>${fmt(veterans.length)}</strong> ${plural(veterans.length, 'worker has', 'workers have')} more than 10 years in the trade — strong candidates for foreman or mentor roles.`,
        avgByTrade.length > 1 ? `<strong>${esc(avgByTrade[0].label)}</strong> has the deepest bench (${fmt(avgByTrade[0].value, 1)} avg years).` : '',
      ])),
      sec('ranking', 'Top workers by years', card(`Top ${Math.min(15, ranked.length)} by years in the trade`, 'Self-reported on worker profiles', table(
        ['#', 'Worker', 'Trade', 'Years', 'Roles listed', 'Past employers', 'Credentials'],
        ranked.slice(0, 15).map((r, i) => `<tr>
          <td><span class="rank">${i + 1}</span></td>
          <td class="cell-strong nowrap">${esc(r.worker.name)}</td>
          <td class="nowrap">${esc(tradeName(r.worker.trade))}</td>
          <td class="num cell-strong">${r.years}</td>
          <td>${esc(r.roles.join(', '))}</td>
          <td>${esc(r.employers.join(', '))}</td>
          <td class="num">${r.creds}</td>
        </tr>`),
      ), { flush: true })),
      sec('charts', 'Experience charts', trade === 'all'
        ? grid2(card('Average years by trade', '', bars(avgByTrade, { variant: 'teal', decimals: 1 })), depthCard)
        : depthCard),
    ],
  };
}

const BUILDERS = {
  executive: executiveReport,
  expiring: expiringReport,
  coverage: coverageReport,
  experience: experienceReport,
};

/**
 * Build a report. `include` (optional) is the list of section keys to keep;
 * omit it to get every section.
 */
export function buildReport(id, trade = 'all', include) {
  const report = BUILDERS[id](trade);
  if (!include) return report;
  return { ...report, sections: report.sections.filter((s) => include.includes(s.key)) };
}

/** Section keys + labels for a template, used by the plan card. */
export const reportSections = (id) => BUILDERS[id]('all').sections.map(({ key, label }) => ({ key, label }));
