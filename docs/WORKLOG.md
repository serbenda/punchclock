# Worklog

> The **context** of each change: what, why, what was rejected, commits, how it was tested and what is pending.
> Maintained by the agent with the `record-changes` skill. New entries **on top**.
> In full mode, user-visible changes go once per phase in [CHANGELOG.md](../CHANGELOG.md); the current status is in [STATE.md](STATE.md).

<!--
## YYYY-MM-DD — Short title of the change
- **Phase / issue:** P03 · #12 (or "—")
- **What:**
- **Why:**
- **Rejected:**
- **Files:**
- **Commits:**
- **Tested:**
- **Pending:**
-->

## 2026-12-02 — P07: retention (4 years, ask or auto, never past 10, legal hold)
- **Phase / issue:** P07 · next PR from development
- **What:** migration `009_retention.sql`: `companies.retention_mode` ('ask' by default, or 'auto'), `legal_hold` and
  its reason; `retention_purge()` deletes the records of a company older than a cut-off (never younger than 4 years,
  never under a hold): a prefix of each hash chain, whole corrections only, never the chain's last row nor a punch a
  remaining correction points at; also absences, summary receipts, access log and PIN attempts. `chain_anchors` keeps
  the last deleted seq and hash, and `verify_chains()` starts there. `forbid_change()` lets a delete through only with
  the purge's transaction flag. Managers: `retention_status()`, `admin_set_retention()`, `retention_purge_now()`.
  Nightly `retention_run()` with `pg_cron` (enabled by the migration where available): 'auto' at 4 years, 'ask' at
  10. Administration shows the setting, the hold, how many records are past 4 years and the delete button.
- **Why:** the owner's decision: keep 4 years (Workers' Statute art. 34.9); after that ask or delete automatically;
  never keep more than 10 (GDPR art. 5.1.e). The legal hold covers open inspections and lawsuits (GDPR art. 17.3.e).
- **Rejected:** re-sealing the chains after a delete (it would rewrite every remaining hash and look like tampering);
  a configurable number of years (the owner's rule is 4 with ask/auto and a cap of 10); deleting workers' rows.
- **Files:** supabase/migrations/009_retention.sql, supabase/migrations/010_retention_grants.sql, tests/sql/retention.sql, tests/sql/run.sh, js/store.js,
  js/supabase-store.js, js/app.js, js/views/admin.js, js/i18n.js, css/style.css, tests/features.test.js,
  docs/phases/P07-retention.md, docs/phases/README.md, docs/ROADMAP.md, docs/RISKS.md, docs/THREAT_MODEL.md,
  docs/STATE.md, CHANGELOG.md
- **Commits:** this one.
- **Tested:** the whole SQL suite on Postgres 16 in Docker (`tests/sql/run.sh`, retention.sql with records aged 5 and
  11 years); `npm test` (39, twice); the demo in the browser (panel, hold without a reason refused, hold saved).
- **Pending:** nothing. Migration 009 applied to the test project after green CI; `cron.job` lists
  `punchclock-retention` (03:17 UTC). Its grants showed `anon` could also execute the three manager functions
  (Supabase's default privileges; they refused anyway): migration `010_retention_grants.sql` revokes it.

## 2026-12-02 — Lint: `setTimeout` in the service worker
- **Phase / issue:** P06 · next PR from development
- **What:** `setTimeout` added to the service worker's globals in `eslint.config.js`.
- **Why:** the P06 CI run (07d1c42) failed only on Lint: the new network timeout in `sw.js` uses `setTimeout`,
  which the service worker's ESLint block didn't declare.
- **Rejected:** an `eslint-disable` comment in `sw.js`.
- **Files:** eslint.config.js, docs/WORKLOG.md
- **Commits:** 3e510c5 and this entry.
- **Tested:** the Lint job in CI (3e510c5 passed Lint; Records asked for this entry).
- **Pending:** nothing.

## 2026-12-02 — P06: robustness (time zone, month boundary, service worker, sessions, loading)
- **Phase / issue:** P06 · next PR from development
- **What:** `js/format.js` computes days, times and months in `TIME_ZONE = 'Europe/Madrid'` with `Intl`
  (`zonedParts`, `zonedDate`, `addDayKey`, `addMonthKey`, `fromInputValue`…), and the proposal form reads its
  time as Madrid time; `punchMonths()` puts each punch of the CSV in the month its shift started; `sw.js` v2
  stores every app file at install and falls back to the stored copy after 4 s; "Sign out on every device" in
  Settings; `OfflineError` in `js/errors.js` so the real version doesn't load the demo store, which is now a
  dynamic import; modulepreload links from `scripts/module-graph.mjs`. Tests build their dates in Madrid and
  `npm test` runs a second time with `TZ=America/New_York`.
- **Why:** the review's "10/10" list: a device in another zone (or an inspector abroad) saw other days and
  totals; a night shift was split across months between CSV and summary; on a weak Wi-Fi the app waited for the
  network with a copy on hand; no way to end a session on a lost phone.
- **Rejected:** a date library (Intl is enough); a time zone per company (no company outside the peninsula
  yet); self-hosting the font (R-016, the owner's).
- **Files:** js/format.js, js/timesheet.js, js/seed.js, js/app.js, js/export.js, js/errors.js, js/store.js,
  js/supabase-store.js, js/views/manage.js, js/i18n.js, sw.js, index.html, scripts/module-graph.mjs,
  package.json, tests/*.test.js, docs/
- **Commits:** this commit.
- **Tested:** `npm test` (38 pass, in Madrid and New York; also run with UTC and Kiritimati); the demo in the
  browser (month navigation, a proposal with a typed time, the service worker stores 35 files); CI.
- **Pending:** nothing.

## 2026-12-02 — P05: exports for the worker and the gestoría
- **Phase / issue:** P05 · PR #13
- **What:** "Download my punches" in each person's month (`punchesCsv` with a worker filter); the gestoría's
  monthly CSV (`payrollRows`/`payrollCsv`, one row per person: contract hours, days worked, worked / ordinary /
  extra hours, breaks, absence days by kind, open corrections); "Print the whole team's summaries"
  (`printAllSummaries`, one sheet per page); migration `008_export_log.sql` so `log_access` accepts the three new
  actions; access-log labels for them and for `kiosk_offline_punch`.
- **Why:** the review's "10/10" list: at month end the manager had to print summaries one by one and the gestoría
  had no file of its own; workers had no copy of their record to take away.
- **Rejected:** a specific payroll program's format (waits for P02 and the gestoría).
- **Files:** js/export.js, js/app.js, js/i18n.js, js/views/manage.js, js/views/month.js, css/style.css,
  supabase/migrations/008_export_log.sql, tests/sql/exports.sql, tests/sql/run.sh, tests/export.test.js, docs/
- **Commits:** this commit.
- **Tested:** `npm test` (31 pass); demo in the browser (Ana: gestoría CSV with 3 rows and 3 printed sheets;
  Luis: his own CSV, only his rows, no gestoría button); SQL tests in CI.
- **Pending:** nothing. CI green on 2efbdc3; migration 008 applied to the test project the same day (grants kept:
  `authenticated` only).

## 2026-12-02 — P04: tablet without network and the forgotten clock-out
- **Phase / issue:** P04 · PR #13
- **What:** migration `007_kiosk_offline.sql` (`kiosk_offline_punch()`: the tablet's offline punch becomes the
  worker's own pending proposal to add it, idempotent by the item id, times within the last 7 days, note required,
  logged; `seal_correction_action` accepts it only from the tablet role); client queue in `js/offline.js`
  (`punchclock.kiosk-queue`, never the PIN), flushed on `online` and every 5 s; the tablet shows the four punch
  types when it can't check the PIN, and a pending count; "Propose the clock-out" on the open-shift warning opens
  that person's month with the form prefilled. Roadmap: P04–P08 and the owner's list before real data.
- **Why:** the review's "10/10" list: a Wi-Fi cut left the tablet useless, and a forgotten clock-out took several
  steps to fix.
- **Rejected:** checking the PIN offline (PIN hashes on the tablet); applying the punch directly (nobody confirmed
  it was that person).
- **Files:** supabase/migrations/007_kiosk_offline.sql, tests/sql/kiosk_offline.sql, tests/sql/run.sh, js/offline.js,
  js/store.js, js/supabase-store.js, js/app.js, js/views/kiosk.js, js/views/manage.js, js/views/month.js, js/i18n.js,
  css/style.css, tests/features.test.js, docs/phases/, docs/ROADMAP.md, CHANGELOG.md
- **Commits:** this commit.
- **Tested:** `npm test` (30 pass); demo in the browser (tablet offline → saved → sent on `online` → pending
  proposal by Marta for Ana; the clock-out shortcut prefills kind, type, minimum time and reason); SQL tests in CI.
- **Pending:** nothing. CI green on fb37b69; migration 007 applied to the test project the same day
  (`kiosk_offline_punch` executable only by `authenticated`, which the function narrows to the tablet role; the
  security advisor lists it with the other RPCs, by design).

## 2026-12-02 — Review SQL tests: their own ids and presence off
- **Phase / issue:** — (follow-up to the pre-pilot review, PR #13)
- **What:** `tests/sql/review.sql` uses ids no other SQL test uses and switches "presence required" off before
  punching from the app.
- **Why:** the Database rules job failed: `admin.sql` already creates company 2 and the `…f1`/`…f2` ids
  (duplicate key in `auth.users`), and leaves presence required on, so the app punches would be refused.
- **Rejected:** reordering the SQL test files (the others depend on their order).
- **Files:** tests/sql/review.sql, docs/WORKLOG.md
- **Commits:** 93de12b and this entry.
- **Tested:** the Database rules job in CI.
- **Pending:** nothing.

## 2026-12-02 — Pre-pilot review: corrections, punch sequence, tablet PIN, CSV and legal texts
- **Phase / issue:** — (review before Supabase Pro and real data, asked by the owner)
- **What:** three independent reviews (legal, security, code) and the fixes that need no decision from the owner:
  migration `006_review_fixes.sql` (a correction id is proposed once and only within the company; the punch sequence
  is checked after the company lock; an open shift older than 16 h no longer blocks the next clock-in, also in
  `worker_state`; 10 PIN failures since the last success lock the PIN; foreign-key indexes); the tablet accepts PINs
  of 4–6 digits with an OK key; one punch request at a time in the app; CSV cells that start a formula are prefixed
  with `'`; "null h" in the printed summary; legal templates (sick leave as health data, the operator as processor,
  transfers, retention still manual), claims in the docs and README toned down to what is active; risks R-007 and
  R-010–R-017, threat model rows.
- **Why:** the security review found a High issue: re-proposing an existing correction id let a worker (or a manager)
  apply their own proposal without the other party; the code review found that a forgotten clock-out blocked the next
  clock-in, that 5–6 digit PINs could not be typed on the tablet and that a double tap made two clock-ins; the legal
  review found the templates said "no health data" and "deleted after 4 years", which the app does not do.
- **Rejected:** fixing the PIN at 4 digits (weaker; the review suggests longer PINs); a full "effective state" from
  corrections in the database (bigger change; the 16-hour rule removes the blocking case); changing the Edge Function
  to send links by email (needs the own SMTP, owner's step: R-010); downloading the font to self-host it (owner's
  call, R-016).
- **Files:** supabase/migrations/006_review_fixes.sql, tests/sql/review.sql, tests/sql/run.sh, js/app.js,
  js/views/common.js, js/views/kiosk.js, js/i18n.js, js/export.js, css/style.css, tests/export.test.js,
  tests/e2e/smoke.py, docs/plantillas/*, docs/ley-registro-jornada.md, docs/que-hace-la-app.md, docs/RISKS.md,
  docs/THREAT_MODEL.md, docs/STATE.md, README.md, README.es.md, CHANGELOG.md
- **Commits:** see the PR.
- **Tested:** `npm test` (28 pass, 2 new); the tablet in demo mode in the browser (6 slots, OK enabled at 4 digits,
  right PIN shows the punch buttons, a double tap makes one punch); the SQL rules (`tests/sql/review.sql`) and the
  browser tests run in CI (no local Postgres or Playwright).
- **Pending:** (migration 006 applied to the test Supabase project on 2026-12-02 after CI, as `006_review_fixes`); owner decisions in RISKS (R-007, R-010,
  R-013, R-015, R-016); from the code review: queue for tablet punches without network, "forgotten clock-out" flow,
  monthly CSV per worker for the gestoría, inactivity sign-out per device, service worker timeout, workers' own CSV.

## 2026-12-02 — Sync project-template: Records skips this project's Spanish README
- **Phase / issue:** — (maintenance; template PR serbenda/project-template#31)
- **What:** synced project-template `abb7117` (`scripts/sync-from-template.sh --apply`): `scripts/check-records.sh`
  compares the diagrams of `docs/WORKFLOWS.md` and `README.es.md` only while `README.es.md` is the template's
  Spanish guide (it starts with `# Guía de la plantilla`); its tests and `.claude/TEMPLATE_VERSION` updated.
  Also on GitHub: the owner ran `scripts/setup-repo.sh` (rulesets for `main`, `development` and tags), and at the
  owner's request jornada's own CI jobs (Unit tests, Lint, Database rules, both End-to-end) were added to `main`'s
  required checks.
- **Why:** this project's `README.es.md` is a Spanish copy of its own README, so Records failed on every push since
  6739f47 and, as a required check, would block every PR into `main`. The fix belongs in the template:
  `check-records.sh` is template-owned and a local change would be undone by the next sync.
- **Rejected:** renaming this project's `README.es.md`; editing `check-records.sh` only here.
- **Files:** scripts/check-records.sh, scripts/test-check-records.sh, .claude/TEMPLATE_VERSION, docs/WORKLOG.md
- **Commits:** the owner's.
- **Tested:** `bash scripts/test-check-records.sh` (48 pass; the template-only test is skipped here) and
  `bash scripts/check-records.sh` (the Spanish README is no longer compared).
- **Pending:** running `scripts/setup-repo.sh` again rewrites `main`'s ruleset and drops jornada's five checks: add
  them back after any re-run.


## 2026-12-01 — Dependabot updates and vendored libraries (PR #10)
- **Phase / issue:** — (maintenance)
- **What:** the owner merged Dependabot's updates (GitHub Actions, the devcontainer's Claude Code, and the web group:
  supabase-js 2.119.2, esbuild 0.28.2, qrcode-generator 2.0.4); `js/libs.js` and `js/vendor/` were rebuilt for them.
- **Why:** after the bump the vendored copies no longer matched `package.json` and `npm test` failed, as the Dependabot
  note in `.github/dependabot.yml` warns.
- **Rejected:** pinning qrcode-generator back to 1.4.4: its 2.x API is the same for what the app uses.
- **Files:** js/libs.js, js/vendor/*, package.json, package-lock.json, .github/workflows/*, .devcontainer/claude-code/*
- **Commits:** 959272e and the Dependabot merges #7, #8, #9.
- **Tested:** `npm test`, `npm run test:e2e`, the QR library's SVG checked in CI and on the tablet screen; the
  bundles' SHA-384 built in CI matched the copies here. PR #10's Records check failed because this entry was missing
  (the earlier entry was updated instead), and Authorship because the PR tool appended a "Generated by" line.
- **Pending:** nothing.

## 2026-12-01 — Adopt project-template; demo company for testing
- **Phase / issue:** — (before P01; the project existed before the template)
- **What:** the template's guardrails (`.claude/` settings, guard hook, agents, commands and skills; `.githooks/`;
  `.github/OWNER`, CODEOWNERS, Dependabot, PR template; scanner images; `scripts/` checks), merged CI (the template's
  Secrets, Authorship, Hook, SAST, Dependencies and Records jobs plus jornada's own), every action pinned to a commit
  SHA, process docs filled in for jornada (VISION, STATE, ROADMAP, ARCHITECTURE, RISKS, THREAT_MODEL, SETUP, DoD,
  ADRs 0002 and 0003), a Content Security Policy and referrer policy in `index.html`, and
  `scripts/demo-company.sql` (a fictitious company with three weeks of records, already loaded in the test project).
- **Why:** the owner asked to bring jornada under his template, in full mode (it is deployed and handles personal data),
  with process docs in English and the app's own docs kept in Spanish; and for a company with fictitious data to try
  the real mode.
- **Rejected:** translating the Spanish user docs (the owner wants them in Spanish); the template's `README test counts`
  step (it skips itself in projects); allowing the CDN in the CSP (the libraries are vendored).
- **Files:** .claude/**, .githooks/*, .github/**, .scanners/*, .devcontainer/**, AGENTS.md, CLAUDE.md, .gitignore,
  docs/*.md, docs/decisions/*, docs/phases/*, scripts/*.sh, scripts/demo-company.sql, index.html, CHANGELOG.md, README.md
- **Commits:** this one. The guardrail files would normally be committed by the owner with `GUARDRAILS_OWNER_CHANGE=1`;
  the git hooks are not installed yet in this clone (`scripts/setup-repo.sh` does it), so they arrive through this PR,
  which the owner reviews and merges.
- **Follow-up (CI findings):** Semgrep flagged `${{ }}` interpolated into `run:` in `archive.yml` (now through `env:`,
  and the month is validated), the inline `data:` favicon (now `icons/favicon.svg`) and the `replaceAll` chain in
  `escapeHtml` (now one regex pass with a lookup table; same output). OSV-Scanner flagged esbuild 0.24.0
  (GHSA-67mh-4wv8-2f99, dev server only): bumped to 0.27.5, lockfile and vendored bundles rebuilt in CI with their
  SHA-384 checked here.
- **Tested:** `npm test`, `npm run test:e2e` with the CSP (no violations in demo or real mode), `bash scripts/test-guard.sh`,
  `bash scripts/test-check-records.sh`, the demo company's hash chains recomputed in the database (both valid).
- **Pending:** the owner runs `scripts/setup-repo.sh` (ruleset and git hooks) and adds jornada's CI jobs to the required
  checks; Supabase Auth URLs; link his account to the demo company.
