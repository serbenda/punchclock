# P07 — Retention

- **Stage:** S2
- **Status:** ✅ done
- **Issue:** — (next PR from development)
- **Dates:** 2026-12-02 → 2026-12-02
- **Owner approvals:** 2026-12-02 "4 años se debe guardar pero preguntar si borra preguntar al usuario o borrar pasado 4 años.... se puede conservar maximo 10"

## Goal
Records are kept the 4 years the law asks for (Workers' Statute art. 34.9) and no longer than needed (GDPR
art. 5.1.e): past 4 years each company chooses between being asked or deleting automatically, and nothing is kept past
10 years, unless a legal hold is on.

## Scope
**In:**
- Per company (Administration → "Conservación de los registros"): **ask** (default; the manager sees how many records
  are past 4 years and deletes them with one button) or **auto** (a nightly job deletes them at 4 years).
- **10-year limit:** in "ask" mode the nightly job deletes whatever is past 10 years.
- **Legal hold** with a mandatory reason: stops every deletion, the 10-year one too (GDPR art. 17.3.e, legal claims).
- What is deleted: punches and corrections (whole corrections only), absences, summary receipts, access log and PIN
  attempts older than the cut-off.
- The hash chains stay checkable: `chain_anchors` keeps the seq and hash of the last deleted row and `verify_chains()`
  starts there. Only a prefix of each chain goes, never its last row, nor a punch a remaining correction points at.
- Every deletion (count per table) and every change of the setting is in the access log.
- Migration `009_retention.sql`; nightly job with `pg_cron` (enabled by the migration where available) at 03:17 UTC.

**Out:**
- Workers' rows (name, role) of people with no records left: they stay; deleting accounts is a separate decision.
- The 4-year archive in Cloud Storage (P03) has its own lock and lifecycle (`docs/archivo.md`).
- Deleting in the demo: its records are recent; the panel and the rules work the same.

## Acceptance criteria
- [x] Only a manager sees the panel and deletes; nobody calls the purge or the job directly; records still cannot be deleted from the app (`tests/sql/retention.sql`).
- [x] "Ask": the job deletes only what is past 10 years; the manager's button deletes what is past 4 years.
- [x] "Auto": the job deletes what is past 4 years.
- [x] A legal hold needs a reason and stops the manual delete and the job.
- [x] After a deletion both chains verify, and a new punch links to the chain.
- [x] Deletions and setting changes are logged.
- [x] The panel shows the state in the demo; a hold without a reason is refused (unit test and browser).

## Security impact
- A new way to delete records, so a new row in `docs/THREAT_MODEL.md`: the delete runs only inside
  `retention_purge()` (not granted to anyone), and only for records past 4 years; `forbid_change()` lets a delete
  through only with a transaction flag that no exposed function but the purge sets, and clients hold no DELETE grant.

## Risks and open questions
- The migration enables `pg_cron` where it is available (Supabase has it); without it the nightly job doesn't run
  and only the manager's button deletes.

---

## Result
- **What was done:** see the scope.
- **How it was tested:** `tests/sql/retention.sql` on Postgres 16 (whole SQL suite), `npm test` (39, twice), the demo in
  the browser, CI.
- **What was left out and why:** see "Out".
- **Lessons learned:** a hash chain can lose its oldest rows if the last deleted hash is kept as the new start.
