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
  SHA-384 checked here. After the owner merged Dependabot's web bump (supabase-js 2.119.2, esbuild 0.28.2,
  qrcode-generator 2.0.4), `js/libs.js` and the vendored bundles were rebuilt for those versions; the QR library's
  2.x API was checked in CI and on the tablet screen.
- **Tested:** `npm test`, `npm run test:e2e` with the CSP (no violations in demo or real mode), `bash scripts/test-guard.sh`,
  `bash scripts/test-check-records.sh`, the demo company's hash chains recomputed in the database (both valid).
- **Pending:** the owner runs `scripts/setup-repo.sh` (ruleset and git hooks) and adds jornada's CI jobs to the required
  checks; Supabase Auth URLs; link his account to the demo company.
