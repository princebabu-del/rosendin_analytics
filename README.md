# Compliance & Insights (with Rosendin worker-profile analytics) — Frontend

Static HTML/CSS/JS frontend. No build step required.

One dashboard in the **Compliance & Insights** tab under *Resources → Credential Management*
(Figma: BuilderFax "Compliance & Insights" frame, node 15390-173758). It merges the existing
compliance view (company-assigned credentials) with what Rosendin workers add to their own
profiles. There is no separate Rosendin tab.

**Page layout, top to bottom**
1. Toolbar: Compliance | BuilderFax Insights button group · View Executive Summary · Export (menu: Export as PDF, Export as Excel; on BuilderFax Insights, Excel asks for entire view or Personal credentials only).
   BuilderFax Insights only: Trade filter · ✨ Generate Report (yellow dot top-right while a report is pending; history lives in the panel’s History tab).
   The Compliance view always shows all trades.
2. Compliance KPIs (overall score, compliant / non-compliant / at risk)
3. Credential Health donut · Upcoming Expirations (assigned credentials only, no legend)
4. Compliance Score by Project | Trade
   *(Steps 2-4 are the **Compliance** view; the button group at the top switches to **BuilderFax Insights** — `?view=profile`)*
5. BuilderFax Insights · Worker profiles: profile KPIs, Needs attention for personal credentials (Expiring Soon · Expired ·
   Ready to Verify, 30/60/90-day window, row selection, bell reminder icon button / Verify, pagination), then a Personal credentials card (NCCER Badges vs Other Issuers, Top Issuers, Top Personal Credentials with an Others row, table with an issuer select) and two Work experience cards (by years, by past employer) above the table

All table rows are 44px.

**Version switcher** (bottom-left of every page, `assets/js/modules/version.js`)
- **V3 · Additional features**: the layout above.
- **V1 · New baseline** (default): starts as an exact copy of V2. Diverge it with `isV1` in JS,
  `html[data-version="v1"]` in CSS, or `data-v1-only` markup. V1 differences so far: BuilderFax Insights is the
  first tab; Top Credential Issuers comes before Top Personal Credentials; the Work Experience donut uses the
  Filters drawer's Work Experience buckets ("No work experience" last), shows the count (bold) then % (light gray), and clicking a slice filters
  All Employees; View All dialogs are tables; All Employees splits Employee Name into First Name (with avatar) + Last Name, both pinned on horizontal scroll, and sorts A→Z by first name; View All tables use the All Employees text style; its footer shows "Showing N results" on the left and "[25] rows per page" + pages on the right.
- **V2 · Initial Requirements**: the tab is called *BuilderFax Insights* and shows only that view. It has no Compliance | BuilderFax Insights
  button group, no View Executive Summary, a single *Export as PDF* button (no Excel), no *NCCER Badges vs Other Issuers*,
  *Top Credential Issuers* instead of *Top Issuers*, and an **Employee Profiles** table (Employee Name, Trade, Total Credentials,
  Verified, Valid, Expiring Soon, Expired, Incomplete, Total Work Experience, Joined On, Last Activity On) in place of
  All Personal Credentials. The five status columns count each employee's personal credentials and add up to the total
  (Incomplete = uploaded in the last 60 days but missing its document; fictional).
  V2 also shows a *BuilderFax Insights* page title + description in the toolbar row, no card descriptions, summary metrics
  without the left stroke, "of N workers" under Fully Completed Profiles, and charts in #547cae.
  Employee Profiles has Search employees · Filters · Export (Excel of the filtered rows). Filters opens a right-side drawer
  (Credentials · Work Experience · Trade with search · Joined On · Last Activity On; Select All, Reset per category,
  Reset / Apply for all). Clicking a row opens the **Employee Details** drawer on Credentials → Personal, with Work History below.
- The choice is saved in `localStorage` (`bf-prototype-version-3`); `?version=v1|v2|v3` forces one. Markup uses
  `data-v1-only` / `data-v2-only` (shown in V1 and V2) / `data-v3-only`; JS uses `isV1V2` for the shared V1/V2 layout.

**Employee tab** (`pages/employee.html`, Figma node 9329-168599)
- Same 200 employees as Compliance & Insights. Credential Status badges count each employee's assigned
  credentials by Credential Health status (Incomplete · Verified · Valid · Verified Expiring · Valid Expiring · Expired),
  and Compliance Status uses the same score buckets, so the totals match the dashboard.
- Search, Columns (choice saved in `localStorage`), and Filters (compliance status, project, trade), plus row selection → Send reminder and a ⋮ row menu.
- Deep links: `?project=` · `?trade=` · `?status=compliant,noncompliant,atrisk` · `?q=`. The Employees counts in
  *Compliance Score by Project | Trade* open this tab pre-filtered.

**Reports**
- "Generate Report" opens a side panel (Chat | History). A request becomes a *plan* (trade scope
  + sections to include), which is saved as **Pending** right away. Generating it opens the preview in
  the main area (`#/report/<id>`) with *Back to dashboard*, *Refine in chat* and *Download PDF*.
- History lists Pending reports (Continue) and Ready ones (open, PDF, delete). It is stored in
  `localStorage` (`ci-reports-v2`) and starts with three example reports.
- View Executive Summary renders `#/summary`, a cross-dataset report that is not saved to history.
- Matching is simulated: keywords → 5 templates in `assets/js/modules/reports.js`.

All data is fictional (`assets/js/modules/data.js`): 200 employees (148 / 18 / 34 → 74%), of whom
64 share their profile (138 personal credentials, 54 NCCER badges, …).

## Credential tab (`pages/credential.html`)

Figma: Admin Workbench → "Enhanced Functionality for V2" (Credential 9329:169686, Columns 9329:169348,
Filters 9329:169476, More actions 9329:168883, Bulk 9329:167558).

- Search, Columns (show/hide, drag to reorder; Name is locked), Filters (Type · Issuing Authority ·
  Employee Status, with Reset / Apply), row selection with the bulk bar, 25 per page.
- One row per company credential (`assets/js/modules/credentialCatalog.js`). The six Employee Status
  chips (Incomplete · Verified · Valid · Verified expiring · Valid expiring · Expired) and the Projects
  count are derived from the same assigned-credential data as Compliance & Insights. Library credentials
  nobody holds yet show a blue **Assign** text button instead of chips.
- Not built yet (they show a toast): the status-chip employee panels, the Assign button, the row ⋮ actions (Assign, Edit,
  Verify, Reminder, Renew), bulk actions and Add Credential.

## Structure

```
.
├── index.html              # Entry page
├── pages/                  # Additional HTML pages
├── assets/
│   ├── css/
│   │   ├── reset.css       # Browser reset
│   │   ├── variables.css   # Design tokens (colors, spacing, type)
│   │   └── main.css        # Layout & component styles
│   ├── js/
│   │   ├── main.js         # Dashboard, report preview view, routing
│   │   └── modules/        # data, reports, reportStore, reportPanel, ui, utils
│   ├── images/             # Raster/vector images
│   ├── icons/              # Favicon & UI icons
│   ├── fonts/              # Self-hosted web fonts
│   └── data/               # Static/mock JSON data
├── .gitignore
└── README.md
```

## Run locally

ES modules and `fetch` need an HTTP server (opening the file directly won't work):

```bash
python3 serve.py   # like http.server, but turns off browser caching
# then open http://localhost:8000
```
