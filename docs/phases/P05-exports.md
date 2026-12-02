# P05 — Exports for the worker and the gestoría

- **Stage:** S2
- **Status:** ✅ done
- **Issue:** — (after PR #13; next PR from development)
- **Dates:** 2026-12-02 → 2026-12-02
- **Owner approvals:** 2026-12-02 "vale vete haciendo tu ponlo como roadmap"

## Goal
Each person gets their own record in a file, and at month end the manager hands the gestoría one file and
prints every summary in one go.

## Scope
**In:**
- "Download my punches" in each person's own month (their right to their record, ET 34.9): the same CSV as the
  manager's, only their rows.
- The gestoría's monthly CSV: one row per person with contract hours, days worked, worked / ordinary / extra or
  complementary hours, breaks, absence days by kind and corrections still open.
- "Print the whole team's summaries": one summary per page.
- Every one of them in the access log (migration 008 widens `log_access`).

**Out:**
- Payroll formats of a specific program (A3, Sage…): wait for the gestoría to say which one, after P02.
- Sending the files by email.

## Acceptance criteria
- [x] A worker's CSV has only their rows (demo check).
- [x] The gestoría CSV has one row per person with the totals of the month summary (unit test).
- [x] Printing all gives one sheet per person, each starting on a new page.
- [x] The three new actions are accepted by `log_access` and an unknown one is refused (SQL test).
- [x] Migration 008 applied to the test project after CI is green.

## Security impact
- No new data leaves the app: the worker's file is their own record, already on screen; the gestoría file and the
  printout are for managers and readers (`canExport`), as the existing CSVs. Each export is logged.

## Risks and open questions
- The gestoría may want other columns or a program's own format: P02 decides it.

---

## Result
- **What was done:** see the acceptance criteria.
- **How it was tested:** `npm test` (31), SQL tests in CI, demo in the browser (Ana: gestoría CSV with 3 rows and
  3 printed sheets; Luis: his own CSV with only his punches).
- **What was left out and why:** see "Out".
- **Lessons learned:** —
- **PR:** next one from development
