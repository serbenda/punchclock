# P06 — Robustness

- **Stage:** S2
- **Status:** ✅ done
- **Issue:** — (next PR from development)
- **Dates:** 2026-12-02 → 2026-12-02
- **Owner approvals:** 2026-12-02 "Sí, sigue con P06"

## Goal
The same record shows the same days, hours and months on any device, the app opens quickly on a weak
connection, and a person can end a session left open on a lost or shared device.

## Scope
**In:**
- Days, times and months always in Europe/Madrid (`js/format.js`), whatever the device's zone; the proposal
  form's date and time are read as Madrid time.
- The punches CSV puts each punch in the month its shift started, as the monthly summary does.
- Service worker: every file of the app stored at install, and the stored copy used when the network takes more
  than 4 s.
- "Sign out on every device" in Settings (Supabase `signOut({ scope: 'global' })`).
- Lighter start: the demo store and its sample data load only in the demo; `<link rel="modulepreload">` for the
  modules of the real version (`scripts/module-graph.mjs`).

**Out:**
- A time zone per company (the Canary Islands): one constant, `TIME_ZONE`, until a company there signs up.
- Self-hosting the font (R-016, the owner's decision).

## Acceptance criteria
- [x] The unit tests pass with the clock in Madrid, UTC, New York and Kiritimati; `npm test` runs them twice,
      the second time in New York (tests/time.test.js covers midnight, DST changes and form input).
- [x] A night shift from 31 October to 1 November is October's in the CSV and in the summary (unit test).
- [x] Every file under `js/` is in the service worker's list and every listed file exists (unit test); installed
      in the browser it stores 35 files.
- [x] Every start-up module of the real version is preloaded (unit test).
- [x] The demo loads, moves between months and sends a proposal with a typed time.

## Security impact
- "Sign out on every device" ends every refresh token of the account (new row in `docs/THREAT_MODEL.md`). The service worker still never stores Supabase responses.

## Risks and open questions
- A business in the Canary Islands would need `TIME_ZONE` per company.

---

## Result
- **What was done:** see the scope.
- **How it was tested:** `npm test` (38, twice), the demo in the browser, CI.
- **What was left out and why:** see "Out".
- **Lessons learned:** tests built their dates with the machine's zone, so a zone bug could not show; they now
  build them in Madrid and run a second time in another zone.
- **PR:** next one from development
