/**
 * Fictional, deterministic demo data for Rosendin Analytics.
 *
 * Everything here is what workers add to their own BuilderFax profile and share
 * with Rosendin: personal credentials, work experience and work samples.
 * With "All trades" selected the totals reproduce the concept screenshots
 * (64 workers, 138 credentials, 54 NCCER badges, …). A handful of personal credentials
 * expire within 30 days or have expired so every status shows up in the demo.
 */

const DAY = 86_400_000;
const today = new Date();
today.setHours(0, 0, 0, 0);
export const TODAY = today;
const addDays = (date, n) => new Date(date.getTime() + n * DAY);

/* ---------------------------------------------------------------- Workers */

const NAMES = [
  'Travis Powell', 'Alex Simmons', 'Cody Long', 'Kenny Barnes', 'Shane Sullivan', 'Tony Hamilton',
  'Marcus Reed', 'Dylan Ortiz', 'Brandon Hayes', 'Luis Romero', 'Jake Whitaker', 'Ray Delgado',
  'Kyle Brennan', 'Andre Wallace', 'Derek Lawson', 'Jesse Moreno', 'Nate Holloway', 'Victor Salas',
  'Caleb Foster', 'Omar Haddad', 'Trent Gibson', 'Miguel Navarro', 'Ryan Kessler', 'Darius Cole',
  'Hector Ibarra', 'Wes Callahan', 'Jordan Pike', 'Mason Clark', 'Eli Thornton', 'Grant Mercer',
  'Sam Ochoa', 'Isaac Bell', 'Owen Pratt', 'Pedro Vega', 'Colin Marsh', 'Rafael Duarte',
  'Garrett Shaw', 'Felix Tran', 'Bobby Nguyen', 'Austin Kerr', 'Diego Fuentes', 'Logan Briggs',
  'Chris Patel', 'Ethan Rowe', 'Julian Ramos', 'Blake Turner', 'Manny Castillo', 'Scott Lindgren',
  'Zach Morrow', 'Ivan Petrov', 'Curtis Dunn', 'Rob Alvarez', 'Tyler Banks', 'Noah Fischer',
  'Elijah Grant', 'Mateo Rojas', 'Lance Sutton', 'Jared Webb', 'Kevin Osei', 'Paul Herrera',
  'Dominic Russo', 'Seth Calloway', 'Adrian Cruz', 'Greg Holt',
];

export const TRADES = [
  { id: 'journeyman', name: 'Journeyman Electrician', count: 20 },
  { id: 'apprentice', name: 'Apprentice Electrician', count: 14 },
  { id: 'foreman', name: 'Foreman', count: 8 },
  { id: 'low-voltage', name: 'Low-Voltage Technician', count: 10 },
  { id: 'solar', name: 'Solar Installer', count: 7 },
  { id: 'estimator', name: 'Estimator', count: 5 },
];

const tradeSlots = TRADES.flatMap((t) => Array(t.count).fill(t.id));

export const workers = NAMES.map((name, i) => ({
  id: `w${i + 1}`,
  name,
  // Stride by a number coprime with 64 so trades are spread across the roster.
  trade: tradeSlots[(i * 5) % 64],
  sharing: true,
}));

const byId = new Map(workers.map((w) => [w.id, w]));
export const workerById = (id) => byId.get(id);
export const tradeName = (id) => TRADES.find((t) => t.id === id)?.name ?? 'All trades';

// Membership rules (each is a permutation of 0..63, so the counts are exact).
const hasCreds = (i) => (i * 7) % 64 < 45;          // 45 workers
const hasExperience = (i) => (i * 11 + 3) % 64 < 55; // 55 workers
const hasSamples = (i) => (i * 13 + 5) % 64 < 33;    // 33 workers

/* ------------------------------------------------- Personal credentials */

/** Values for the credentials table's Type column and filter. */
export const CREDENTIAL_CATEGORIES = ['Certificate', 'License', 'Training', 'Membership', 'Education', 'Others'];

export const CREDENTIAL_TYPES = [
  // NCCER-sourced badges (54)
  { name: 'NCCER Power Line Worker', category: 'Certificate', issuer: 'NCCER', nccer: true, count: 15, validYears: null },
  { name: 'NCCER Electrical Level 1', category: 'Education', issuer: 'NCCER', nccer: true, count: 13, validYears: null },
  { name: 'NCCER Electrical Level 2', category: 'Education', issuer: 'NCCER', nccer: true, count: 11, validYears: null },
  { name: 'NCCER Core', category: 'Education', issuer: 'NCCER', nccer: true, count: 10, validYears: null },
  { name: 'NCCER Electrical Level 3', category: 'Education', issuer: 'NCCER', nccer: true, count: 5, validYears: null },
  // Other issuers (91)
  { name: 'State journeyman card', category: 'License', issuer: 'State licensing board', nccer: false, count: 16, validYears: 3 },
  { name: 'CDL Class B', category: 'License', issuer: 'State DMV', nccer: false, count: 14, validYears: 4 },
  { name: 'First Aid / CPR', category: 'Certificate', issuer: 'American Red Cross', nccer: false, count: 11, validYears: 2 },
  { name: 'MEWP / scissor lift', category: 'Training', issuer: 'Training provider', nccer: false, count: 8, validYears: 5 },
  { name: 'OSHA 30', category: 'Training', issuer: 'OSHA', nccer: false, count: 7, validYears: null },
  { name: 'OSHA 10', category: 'Training', issuer: 'OSHA', nccer: false, count: 7, validYears: null },
  { name: 'NFPA 70E', category: 'Training', issuer: 'NFPA', nccer: false, count: 7, validYears: 3 },
  { name: 'Confined space', category: 'Training', issuer: 'Training provider', nccer: false, count: 6, validYears: 2 },
  { name: 'Fall protection', category: 'Training', issuer: 'Training provider', nccer: false, count: 5, validYears: 2 },
  { name: 'Rigging & signal person', category: 'Certificate', issuer: 'NCCCO', nccer: false, count: 3, validYears: 5 },
  { name: 'IBEW union membership', category: 'Membership', issuer: 'IBEW', nccer: false, count: 4, validYears: 1 },
  { name: 'TWIC card', category: 'Others', issuer: 'TSA', nccer: false, count: 3, validYears: 5 },
];

const credHolders = workers.filter((_, i) => hasCreds(i));
const ADDED_START = new Date(2025, 1, 2); // Feb 2, 2025

export const credentials = (() => {
  const list = [];
  let pointer = 0;
  let seq = 0;
  let firstExpiringAssigned = false;
  for (const type of CREDENTIAL_TYPES) {
    for (let k = 0; k < type.count; k += 1) {
      const worker = credHolders[pointer % credHolders.length];
      pointer += 1;
      seq += 1;
      // Spread "added" dates from Feb 2025 through Oct 2026.
      const added = addDays(ADDED_START, (seq * 37) % 620);
      let expires = null;
      if (type.validYears) {
        if (!firstExpiringAssigned && type.name === 'MEWP / scissor lift') {
          expires = addDays(TODAY, 83); // the single "Needs attention" item
          firstExpiringAssigned = true;
        } else {
          // Everything else expires comfortably outside the 90-day window.
          expires = addDays(TODAY, 120 + ((seq * 53) % 760));
        }
      }
      const prefix = type.issuer.replace(/[^A-Z]/g, '').slice(0, 4) || 'ID';
      list.push({
        id: `c${seq}`,
        name: type.name,
        category: type.category,
        issuer: type.issuer,
        nccer: type.nccer,
        workerId: worker.id,
        added,
        issued: addDays(added, -(10 + ((seq * 29) % 300))), // issued before the worker added it
        credentialId: `${prefix}-${100000 + ((seq * 7919) % 900000)}`,
        expires,
      });
    }
  }

  // Demo coverage for the All Personal Credentials status column: a few credentials expiring
  // within 30 days (some still waiting on verification = "Valid", some "Verified") and a few expired.
  const ageDays = (c) => Math.round((TODAY - c.added) / DAY);
  const dated = list.filter((c) => c.expires && c.name !== 'MEWP / scissor lift');
  const pending = dated.filter((c) => ageDays(c) >= 0 && ageDays(c) <= 60);
  const settled = dated.filter((c) => ageDays(c) > 60);
  [12, 26].forEach((d, i) => { if (pending[i]) pending[i].expires = addDays(TODAY, d); });
  [[5, 9], [20, 18], [40, 24]].forEach(([i, d]) => { if (settled[i]) settled[i].expires = addDays(TODAY, d); });
  [[10, -14], [30, -37], [50, -63], [70, -95]].forEach(([i, d]) => { if (settled[i]) settled[i].expires = addDays(TODAY, d); });

  // Top up every trade so its All Personal Credentials table always has more than 25 rows.
  // Extras go to workers who already hold credentials, were added well over 60 days ago and
  // expire beyond the 90-day window, so worker coverage, Expiring Soon / Expired and
  // "to verify" counts are unchanged.
  const MIN_PER_TRADE = 26;
  const tradeOf = (c) => workers.find((w) => w.id === c.workerId).trade;
  [...new Set(credHolders.map((w) => w.trade))].forEach((trade) => {
    const holders = credHolders.filter((w) => w.trade === trade);
    let have = list.filter((c) => tradeOf(c) === trade).length;
    for (let k = 0; have < MIN_PER_TRADE; k += 1, have += 1) {
      const type = CREDENTIAL_TYPES[(k * 5 + seq) % CREDENTIAL_TYPES.length];
      const worker = holders[k % holders.length];
      seq += 1;
      const added = addDays(ADDED_START, (seq * 37) % 480); // Feb 2025 – mid 2026
      const prefix = type.issuer.replace(/[^A-Z]/g, '').slice(0, 4) || 'ID';
      list.push({
        id: `c${seq}`,
        name: type.name,
        category: type.category,
        issuer: type.issuer,
        nccer: type.nccer,
        workerId: worker.id,
        added,
        issued: addDays(added, -(10 + ((seq * 29) % 300))),
        credentialId: `${prefix}-${100000 + ((seq * 7919) % 900000)}`,
        expires: type.validYears ? addDays(TODAY, 120 + ((seq * 53) % 760)) : null,
      });
    }
  });
  return list;
})();

/* ------------------------------------------------------ Work experience */

export const EMPLOYERS = [
  ['Copperline Services', 16], ['Helix Electric', 15], ['Truevolt Inc.', 14],
  ['Northgate Electric', 13], ['Beacon Electrical', 13], ['Bayline Electric', 10],
  ['Summit Power Co.', 8], ['Redline Electric', 7], ['Ironbridge Contractors', 6],
  ['Clearpath Utilities', 5], ['Westfield Electric', 4],
];
const ROLES_BY_TRADE = {
  journeyman: ['Journeyman electrician', 'Inside wireman', 'Electrician'],
  apprentice: ['Electrical apprentice', 'Helper', 'Material handler'],
  foreman: ['General foreman', 'Foreman', 'Journeyman electrician'],
  'low-voltage': ['Low voltage technician', 'Fire alarm technician', 'Data cabling tech'],
  solar: ['Solar installer', 'PV technician', 'Solar apprentice'],
  estimator: ['Estimator', 'Project estimator', 'Assistant estimator'],
};

/* Expertise areas a worker can list, by trade. */
const EXPERTISE_BY_TRADE = {
  journeyman: ['Residential wiring', 'Commercial electrical', 'Industrial and controls', 'Troubleshooting and maintenance', 'Conduit bending and raceway'],
  apprentice: ['Residential wiring', 'Conduit bending and raceway', 'Commercial electrical'],
  foreman: ['Commercial electrical', 'Industrial and controls', 'High-voltage and substation work', 'Estimating and project management'],
  'low-voltage': ['Low-voltage and data cabling', 'Fire alarm and life safety', 'Troubleshooting and maintenance'],
  solar: ['Solar and energy storage', 'High-voltage and substation work', 'Conduit bending and raceway'],
  estimator: ['Estimating and project management', 'Commercial electrical'],
};

const expWorkers = workers.filter((_, i) => hasExperience(i));
// Years in the trade per experienced worker, by bucket (5 / 14 / 13 / 23).
const YEAR_PLAN = [
  ...[1, 2, 1, 2, 1],
  ...Array.from({ length: 14 }, (_, i) => [3, 4, 5, 4][i % 4]),
  ...Array.from({ length: 13 }, (_, i) => [6, 7, 8, 9, 10, 8][i % 6]),
  ...Array.from({ length: 23 }, (_, i) => [11, 12, 14, 13, 16, 12, 11, 15][i % 8]),
];
export const workerYears = new Map(expWorkers.map((w, i) => [w.id, YEAR_PLAN[(i * 17) % 55]]));

export const experience = (() => {
  const slots = EMPLOYERS.flatMap(([name, n]) => Array(n).fill(name)); // 111 slots
  const n = expWorkers.length; // 55
  const list = [];
  expWorkers.forEach((w, j) => {
    const own = [slots[j], slots[j + n]];
    if (j === 0) own.push(slots[2 * n]);
    const total = workerYears.get(w.id);
    const roles = ROLES_BY_TRADE[w.trade];
    own.forEach((employer, k) => {
      const share = k === 0 ? Math.ceil(total / own.length) : Math.floor(total / own.length);
      list.push({
        id: `e${list.length + 1}`,
        workerId: w.id,
        employer,
        role: roles[(j + k) % roles.length],
        expertise: EXPERTISE_BY_TRADE[w.trade][(j + k) % EXPERTISE_BY_TRADE[w.trade].length],
        years: Math.max(share, 1),
      });
    });
  });
  return list;
})();

export const EXPERIENCE_BUCKETS = [
  { label: '0-2 yrs', min: 0, max: 2 },
  { label: '3-5 yrs', min: 3, max: 5 },
  { label: '6-10 yrs', min: 6, max: 10 },
  { label: '10+ yrs', min: 11, max: Infinity },
];

/* ---------------------------------------------------------- Work samples */

export const SAMPLE_TYPES = [
  { name: 'Panel install', color: 'var(--chart-teal)' },
  { name: 'Conduit bending', color: 'var(--chart-blue)' },
  { name: 'Switchgear', color: 'var(--chart-gold)' },
  { name: 'Low-voltage cabling', color: 'var(--chart-purple)' },
  { name: 'Lighting retrofit', color: 'var(--chart-red)' },
  { name: 'Overhead line work', color: 'var(--chart-gray)' },
];
const PROJECTS = [
  'Riverside Data Center', 'Mesa Solar Farm', 'Harbor Medical Pavilion', 'Eastgate Substation',
  'Valley Transit Depot', 'Northpoint Campus', 'Canyon Water Plant', 'Bayfront Arena',
];
const sampleWorkers = workers.filter((_, i) => hasSamples(i));
export const samples = (() => {
  const list = [];
  sampleWorkers.forEach((w, j) => {
    const n = [2, 3, 1, 2, 4, 2, 1, 3][j % 8];
    for (let k = 0; k < n; k += 1) {
      const seq = list.length + 1;
      list.push({
        id: `s${seq}`,
        workerId: w.id,
        type: SAMPLE_TYPES[(j + k * 2) % SAMPLE_TYPES.length].name,
        project: PROJECTS[(j * 3 + k) % PROJECTS.length],
        added: addDays(new Date(2025, 2, 10), (seq * 29) % 600),
      });
    }
  });
  return list;
})();

/* ------------------------------------------------------------- Selectors */

export function daysUntil(date) {
  return Math.round((date.getTime() - TODAY.getTime()) / DAY);
}

export function credentialStatus(c) {
  if (!c.expires) return { key: 'valid', label: 'Valid', tone: 'success', days: null };
  const days = daysUntil(c.expires);
  if (days < 0) return { key: 'expired', label: 'Expired', tone: 'error', days };
  if (days <= 90) return { key: 'expiring', label: `Expires in ${days} days`, tone: 'warning', days };
  return { key: 'valid', label: 'Valid', tone: 'success', days };
}

const countBy = (items, keyFn) => {
  const m = new Map();
  items.forEach((it) => {
    const k = keyFn(it);
    m.set(k, (m.get(k) ?? 0) + 1);
  });
  return [...m.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
};

/** All metrics for the dashboard, scoped to a trade (or 'all'). */
export function getAnalytics(trade = 'all') {
  const inTrade = (workerId) => trade === 'all' || workerById(workerId).trade === trade;
  const ws = workers.filter((w) => trade === 'all' || w.trade === trade);
  const creds = credentials.filter((c) => inTrade(c.workerId));
  const exp = experience.filter((e) => inTrade(e.workerId));
  const smp = samples.filter((s) => inTrade(s.workerId));

  const uniq = (list) => new Set(list.map((x) => x.workerId)).size;
  const total = ws.length;
  const pct = (n) => (total ? Math.round((n / total) * 100) : 0);

  const withCreds = uniq(creds);
  const withExp = uniq(exp);
  const withSamples = uniq(smp);

  const statuses = creds.map((c) => ({ ...c, status: credentialStatus(c) }));
  const expiring30 = statuses.filter((c) => c.status.key === 'expiring' && c.status.days <= 30);
  const expiring90 = statuses.filter((c) => c.status.key === 'expiring');
  const expired = statuses.filter((c) => c.status.key === 'expired');

  const expWorkerIds = [...new Set(exp.map((e) => e.workerId))];
  const yearsList = expWorkerIds.map((id) => workerYears.get(id));
  const avgYears = yearsList.length ? yearsList.reduce((a, b) => a + b, 0) / yearsList.length : 0;

  return {
    trade,
    workers: ws,
    totalWorkers: total,
    credentials: statuses,
    experience: exp,
    samples: smp,
    kpis: {
      withCreds, withCredsPct: pct(withCreds),
      withExp, withExpPct: pct(withExp),
      withSamples, withSamplesPct: pct(withSamples),
    },
    creds: {
      total: creds.length,
      nccer: creds.filter((c) => c.nccer).length,
      other: creds.filter((c) => !c.nccer).length,
      expiring30, expiring90, expired,
      byType: countBy(creds, (c) => c.name),
      byIssuer: countBy(creds, (c) => c.issuer).map((r) => ({ ...r, nccer: r.label === 'NCCER' })),
    },
    exp: {
      records: exp.length,
      avgYears,
      depth: EXPERIENCE_BUCKETS.map((b) => ({
        label: b.label,
        value: yearsList.filter((y) => y >= b.min && y <= b.max).length,
      })),
      employers: countBy(exp, (e) => e.employer),
      // Expertise areas listed in work history; counts distinct workers per area.
      expertise: countBy(
        [...new Map(exp.map((e) => [`${e.workerId}|${e.expertise}`, e])).values()],
        (e) => e.expertise,
      ),
    },
    smp: {
      total: smp.length,
      perWorker: withSamples ? smp.length / withSamples : 0,
      byType: countBy(smp, (s) => s.type),
      recent: [...smp].sort((a, b) => b.added - a.added),
    },
  };
}

export const formatDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

/* ===================================================================
   Compliance & Insights — company-assigned credentials (fictional)
   200 active employees; the 64 profile-sharing workers above are a subset
   (same ids, same trades). With "All trades": 148 compliant / 18
   non-compliant / 34 at risk → 74% overall, matching the Figma frame.
   =================================================================== */

function mulberry32(seed) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(20261111);
const pick = (list) => list[Math.floor(rand() * list.length)];

const FIRST = ['James', 'Robert', 'Michael', 'David', 'Carlos', 'Jose', 'Daniel', 'Anthony', 'Mark', 'Steven',
  'Juan', 'Brian', 'Eric', 'Jason', 'Aaron', 'Gabriel', 'Sean', 'Patrick', 'Luke', 'Henry',
  'Roberto', 'Frank', 'Ricardo', 'Javier', 'Tom', 'Jeff', 'Martin', 'Ben', 'Vince', 'Ken'];
const LAST = ['Garcia', 'Martinez', 'Johnson', 'Lee', 'Walker', 'Young', 'King', 'Wright', 'Lopez', 'Hill',
  'Scott', 'Green', 'Adams', 'Baker', 'Nelson', 'Carter', 'Mitchell', 'Perez', 'Roberts', 'Phillips',
  'Campbell', 'Parker', 'Evans', 'Edwards', 'Collins', 'Stewart', 'Morris', 'Rogers', 'Cook', 'Morgan',
  'Murphy', 'Rivera', 'Cooper', 'Richardson', 'Howard', 'Ward', 'Torres', 'Peterson', 'Gray', 'Ramirez'];

// Remaining employees per trade so totals are 64 / 46 / 24 / 32 / 21 / 13 = 200.
const EXTRA_BY_TRADE = { journeyman: 44, apprentice: 32, foreman: 16, 'low-voltage': 22, solar: 14, estimator: 8 };
const extraSlots = Object.entries(EXTRA_BY_TRADE).flatMap(([id, n]) => Array(n).fill(id)); // 136

export const COMPLIANCE_PROJECTS = [
  'Riverside Data Center', 'Mesa Solar Farm', 'Harbor Medical Pavilion', 'Eastgate Substation',
  'Valley Transit Depot', 'Northpoint Campus', 'Canyon Water Plant', 'Bayfront Arena',
  'Sierra Logistics Hub', 'Lakeview Tower', 'Oakridge Biotech Lab', 'Pacific Fab Expansion',
  'Granite Peak Wind', 'Union Station Retrofit',
];
const TROUBLED = [3, 8, 12]; // projects where most at-risk employees sit
const TRADE_BIAS = { journeyman: 0.05, apprentice: -0.3, foreman: 0.2, 'low-voltage': 0, solar: 0.12, estimator: 0.1 };

export const employees = (() => {
  const list = [
    ...workers.map((w) => ({ id: w.id, name: w.name, trade: w.trade, sharesProfile: true })),
    ...extraSlots.map((_, k) => ({
      id: `e${65 + k}`,
      name: `${FIRST[k % FIRST.length]} ${LAST[(k * 7 + Math.floor(k / 120)) % LAST.length]}`,
      trade: extraSlots[(k * 3) % extraSlots.length],
      sharesProfile: false,
    })),
  ];
  // Rank by a trade-biased random draw, then cut into exact bucket sizes.
  const ranked = list.map((e) => ({ e, r: rand() + TRADE_BIAS[e.trade] })).sort((a, b) => b.r - a.r);
  ranked.forEach(({ e }, i) => {
    if (i < 148) { e.bucket = 'compliant'; e.score = 91 + Math.floor(rand() * 10); }
    else if (i < 166) { e.bucket = 'noncompliant'; e.score = 70 + Math.floor(rand() * 20); }
    else { e.bucket = 'atrisk'; e.score = 25 + Math.floor(rand() * 45); }
    const troubledOdds = { compliant: 0.08, noncompliant: 0.4, atrisk: 0.7 }[e.bucket];
    e.project = rand() < troubledOdds ? COMPLIANCE_PROJECTS[pick(TROUBLED)] : pick(COMPLIANCE_PROJECTS);
  });
  return list;
})();
const empById = new Map(employees.map((e) => [e.id, e]));
export const employeeById = (id) => empById.get(id);

export const HEALTH_STATUSES = [
  { key: 'verified', label: 'Verified', color: 'var(--chart-teal)' },
  { key: 'valid', label: 'Valid', color: 'var(--chart-blue)' },
  { key: 'verified-expiring', label: 'Verified Expiring', color: 'var(--chart-gold)' },
  { key: 'valid-expiring', label: 'Valid Expiring', color: 'var(--chart-purple)' },
  { key: 'expired', label: 'Expired', color: 'var(--chart-red)' },
  { key: 'incomplete', label: 'Incomplete', color: 'var(--chart-gray)' },
];
const STATUS_ODDS = {
  compliant: [0.42, 0.38, 0.09, 0.07, 0.02, 0.02],
  noncompliant: [0.25, 0.25, 0.15, 0.12, 0.1, 0.13],
  atrisk: [0.12, 0.12, 0.12, 0.1, 0.24, 0.3],
};
const ASSIGNED_TYPES = [
  ['OSHA 10', 'OSHA'], ['OSHA 30', 'OSHA'], ['NFPA 70E arc flash', 'NFPA'], ['Fall protection', 'Training provider'],
  ['First Aid / CPR', 'American Red Cross'], ['Lockout / Tagout', 'Rosendin Safety'], ['Confined space entry', 'Training provider'],
  ['MEWP operator', 'Training provider'], ['Respirator fit test', 'Occupational health'], ['Forklift operator', 'Training provider'],
  ['Site orientation', 'Rosendin Safety'], ['Silica awareness', 'Rosendin Safety'],
];

export const assignedCredentials = (() => {
  const list = [];
  employees.forEach((e) => {
    const n = 3 + Math.floor(rand() * 3);
    const types = [...ASSIGNED_TYPES].sort(() => rand() - 0.5).slice(0, n);
    types.forEach(([name, issuer]) => {
      let x = rand();
      const odds = STATUS_ODDS[e.bucket];
      let idx = 0;
      while (idx < odds.length - 1 && x > odds[idx]) { x -= odds[idx]; idx += 1; }
      const status = HEALTH_STATUSES[idx].key;
      let expires = null;
      if (status === 'verified' || status === 'valid') expires = addDays(TODAY, 91 + Math.floor(rand() * 800));
      else if (status.endsWith('expiring')) expires = addDays(TODAY, Math.floor(rand() * 91));
      else if (status === 'expired') expires = addDays(TODAY, -1 - Math.floor(rand() * 150));
      list.push({ id: `a${list.length + 1}`, employeeId: e.id, name, issuer, status, expires });
    });
  });
  return list;
})();

const TREND = { all: 3, journeyman: 2, apprentice: -2, foreman: 5, 'low-voltage': -1, solar: 4, estimator: 1 };

export function scoreStatus(score) {
  if (score >= 90) return { key: 'compliant', label: 'Compliant', tone: 'success' };
  if (score >= 70) return { key: 'noncompliant', label: 'Non-compliant', tone: 'warning' };
  return { key: 'atrisk', label: 'At Risk', tone: 'error' };
}

export const EXPIRY_WINDOWS = [
  { label: 'Next 30', min: 0, max: 30 },
  { label: '31 - 60', min: 31, max: 60 },
  { label: '61 - 90', min: 61, max: 90 },
];

/** Company-assigned compliance metrics, scoped to a trade (or 'all'). */
export function getCompliance(trade = 'all') {
  const emps = employees.filter((e) => trade === 'all' || e.trade === trade);
  const ids = new Set(emps.map((e) => e.id));
  const assigned = assignedCredentials
    .filter((c) => ids.has(c.employeeId))
    .map((c) => ({ ...c, days: c.expires ? daysUntil(c.expires) : null }));
  const selfAdded = credentials
    .filter((c) => ids.has(c.workerId) && c.expires)
    .map((c) => ({ ...c, employeeId: c.workerId, days: daysUntil(c.expires) }));

  const count = (b) => emps.filter((e) => e.bucket === b).length;
  const compliant = count('compliant');
  const total = emps.length;
  const avg = (list) => (list.length ? Math.round(list.reduce((s, e) => s + e.score, 0) / list.length) : 0);
  const expiring90 = (empIds) => assigned.filter((c) => empIds.has(c.employeeId) && c.days != null && c.days >= 0 && c.days <= 90).length;

  const group = (keyFn, names) => names.map((name) => {
    const members = emps.filter((e) => keyFn(e) === name.id);
    if (!members.length) return null;
    const score = avg(members);
    return {
      id: name.id, name: name.name, score, status: scoreStatus(score),
      employees: members.length, expiring: expiring90(new Set(members.map((m) => m.id))),
    };
  }).filter(Boolean).sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));

  // "Needs attention" lists, one per credential source (Compliance vs BuilderFax Insights).
  const attention = assigned
    .filter((c) => c.days != null && c.days <= 90)
    .map((c) => ({ ...c, source: 'assigned' }))
    .sort((a, b) => a.days - b.days);
  const selfAttention = selfAdded
    .filter((c) => c.days <= 90)
    .map((c) => ({ ...c, source: 'self' }))
    .sort((a, b) => a.days - b.days);

  // Self-added credentials workers uploaded in the last 60 days, waiting on an admin to verify.
  const toVerify = credentials
    .filter((c) => ids.has(c.workerId) && c.added <= TODAY && daysUntil(c.added) >= -60)
    .map((c) => ({ ...c, employeeId: c.workerId, days: c.expires ? daysUntil(c.expires) : null, source: 'self' }))
    .sort((a, b) => b.added - a.added);

  return {
    trade,
    total,
    compliant,
    nonCompliant: count('noncompliant'),
    atRisk: count('atrisk'),
    overall: total ? Math.round((compliant / total) * 100) : 0,
    trend: TREND[trade] ?? 0,
    sharing: emps.filter((e) => e.sharesProfile).length,
    assigned,
    health: HEALTH_STATUSES.map((s) => ({ ...s, value: assigned.filter((c) => c.status === s.key).length })),
    windows: EXPIRY_WINDOWS.map((w) => {
      const inWin = (c) => c.days != null && c.days >= w.min && c.days <= w.max;
      return { label: w.label, assigned: assigned.filter(inWin).length };
    }),
    attention,
    selfAttention,
    toVerify,
    byProject: group((e) => e.project, COMPLIANCE_PROJECTS.map((p) => ({ id: p, name: p }))),
    byTrade: group((e) => e.trade, TRADES.map((t) => ({ id: t.id, name: t.name }))),
  };
}
