# P04 — Tablet without network and the forgotten clock-out

- **Stage:** S2
- **Status:** ✅ done
- **Issue:** — (PR #13)
- **Dates:** 2026-12-02 → 2026-12-02
- **Owner approvals:** 2026-12-02 "vale vete haciendo tu ponlo como roadmap" (do the agent-doable items of the review)

## Goal
The bar's tablet keeps working when the Wi-Fi drops, and a manager fixes a forgotten clock-out in two taps,
without either one weakening the record (nothing becomes a punch without the other party's confirmation).

## Scope
**In:**
- Tablet offline queue: who, what and the tablet's time, never the PIN; sent when the network is back.
- `kiosk_offline_punch()` (migration 007): each queued item arrives as that person's **own proposal** to add the
  punch, marked as a technical incident with the PIN not checked, which a manager confirms.
- "Propose the clock-out" on the "open shift" warning: opens that person's month with the proposal ready.

**Out:**
- Checking the PIN offline (it would mean keeping PIN hashes on the tablet).
- Applying the offline punch straight away (the server can't know it was really that person).
- Offline work on the phone app: it already has its own queue (`js/offline.js`, first part).

## Acceptance criteria
- [x] Without network the tablet offers the four punch types after the PIN and keeps the item on the tablet, with
      a notice and a pending count.
- [x] The PIN is never stored (unit test).
- [x] When the network is back the queue is sent; a resend after a lost response is stored once (unit + SQL test).
- [x] The item is a pending proposal by the worker; no punch until a manager accepts (SQL test).
- [x] Times over 7 days old or in the future, empty notes, other companies' people and non-tablet callers are
      refused (SQL test).
- [x] "Propose the clock-out" opens the form with "add a clock-out", a minimum time after the clock-in and a reason.
- [x] Migration 007 applied to the test project after CI's Database rules job is green.

## Plan
1. Migration 007: `kiosk_offline_punch()` and a `kiosk_offline` branch in `seal_correction_action`.
2. Client queue in `js/offline.js`, stores, tablet view and flush on `online` and every 5 s.
3. Button on the open-shift warning and a prefilled proposal form.
4. Tests: `tests/features.test.js`, `tests/sql/kiosk_offline.sql`.

## Security impact
- New entry point `kiosk_offline_punch()`, only for the tablet role. An attacker with a stolen tablet session
  could create **proposals** in any worker's name, never punches: a manager must accept each one, the note says
  "PIN not checked" and the access log records each call. Times are limited to the last 7 days. T-row in
  `docs/THREAT_MODEL.md` (tablet session) is unchanged: binding the session to the device is P08.

## Risks and open questions
- A tablet offline for days fills the manager's queue with proposals to confirm. Acceptable: it's the incident
  procedure of the draft Royal Decree (art. 4.d).

---

## Result
- **What was done:** see the acceptance criteria.
- **How it was tested:** `npm test` (30), SQL tests in CI, manual run in the demo (tablet offline → proposal by
  the worker → pending for the manager; the clock-out shortcut fills the form).
- **What was left out and why:** see "Out".
- **Lessons learned:** —
- **PR:** #13
