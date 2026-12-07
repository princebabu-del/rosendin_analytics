/* Credential tab catalog (Credential Management → Credential).

   One row per company credential. Status counts and project counts are derived from
   `assignedCredentials` (same fictional data as Compliance & Insights), so the two
   tabs always agree. Library credentials that nobody holds yet have all-zero counts. */

import { assignedCredentials, employeeById, HEALTH_STATUSES } from './data.js';

export const CREDENTIAL_KINDS = ['Certificate', 'Training', 'Education', 'License', 'Others'];

/** Order of the six chips in the Employee Status column (Figma left → right). */
export const STATUS_CHIPS = [
  { key: 'incomplete', label: 'Incomplete', tone: 'gray', icon: 'hourglass' },
  { key: 'verified', label: 'Verified', tone: 'success', icon: 'checkCircle' },
  { key: 'valid', label: 'Valid', tone: 'success', icon: 'circle' },
  { key: 'verified-expiring', label: 'Verified Expiring', tone: 'warning', icon: 'checkCircle' },
  { key: 'valid-expiring', label: 'Valid Expiring', tone: 'warning', icon: 'circle' },
  { key: 'expired', label: 'Expired', tone: 'error', icon: 'x' },
];

const KIND_BY_NAME = {
  'OSHA 10': 'Certificate',
  'OSHA 30': 'Certificate',
  'NFPA 70E arc flash': 'Training',
  'Fall protection': 'Training',
  'First Aid / CPR': 'Certificate',
  'Lockout / Tagout': 'Training',
  'Confined space entry': 'Training',
  'MEWP operator': 'Certificate',
  'Respirator fit test': 'Others',
  'Forklift operator': 'Certificate',
  'Site orientation': 'Training',
  'Silica awareness': 'Training',
};

// In the credential library but not assigned to anyone yet.
const UNASSIGNED = [
  ['Journeyman electrician license', 'License', 'State licensing board'],
  ['Master electrician license', 'License', 'State licensing board'],
  ['CDL Class A', 'License', 'State DMV'],
  ['NCCER Electrical Level 4', 'Certificate', 'NCCER'],
  ['NCCER Instrumentation Level 1', 'Certificate', 'NCCER'],
  ['Crane signal person', 'Certificate', 'NCCCO'],
  ['Hot work permit', 'Training', 'Rosendin Safety'],
  ['Electrical apprenticeship (4-year)', 'Education', 'Joint Apprenticeship Training Committee'],
  ['Associate degree, electrical technology', 'Education', 'Community college'],
  ['Drug & alcohol clearance', 'Others', 'Occupational health'],
];

export const credentialCatalog = (() => {
  const byName = new Map();
  assignedCredentials.forEach((a) => {
    let row = byName.get(a.name);
    if (!row) {
      row = {
        name: a.name,
        kind: KIND_BY_NAME[a.name] ?? 'Others',
        issuer: a.issuer,
        counts: Object.fromEntries(HEALTH_STATUSES.map((s) => [s.key, 0])),
        projects: new Set(),
      };
      byName.set(a.name, row);
    }
    row.counts[a.status] += 1;
    const emp = employeeById(a.employeeId);
    if (emp?.project) row.projects.add(emp.project);
  });

  const assigned = [...byName.values()].map((r) => ({ ...r, projects: r.projects.size }));
  const unassigned = UNASSIGNED.map(([name, kind, issuer]) => ({
    name, kind, issuer, counts: Object.fromEntries(HEALTH_STATUSES.map((s) => [s.key, 0])), projects: 0,
  }));
  const byNameAsc = (a, b) => a.name.localeCompare(b.name);
  // Credentials people hold first (A–Z), then library credentials nobody holds yet.
  return [...assigned.sort(byNameAsc), ...unassigned.sort(byNameAsc)]
    .map((r, i) => ({ id: `c${i + 1}`, ...r, holders: Object.values(r.counts).reduce((s, n) => s + n, 0) }));
})();

export const ISSUERS = [...new Set(credentialCatalog.map((c) => c.issuer))].sort((a, b) => a.localeCompare(b));
