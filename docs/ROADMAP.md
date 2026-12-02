# Roadmap

> **A single numbering system:** stages `S0, S1, S2…` and, within each, phases `P01, P02…` (global numbering, never reset).
> A stage ends when its **exit criterion** is met, which must be checkable, not a feeling.
> If the plan changes, edit this file and explain it in a [decision](decisions/).

| Stage | Goal | Exit criterion | Status |
|---|---|---|---|
| S0 | Define | VISION written, stack decided (ADR), local environment running and verifiable (`docs/SETUP.md`) | ✅ |
| S1 | Minimal core | Clock in, corrections, monthly summary and export work end to end on a real Supabase | ✅ |
| S2 | Test with people | Álvaro's staff use it for a month with no paper backup; no High risks open | ⏳ |
| S3 | Release to other businesses | Own SMTP, captcha, data processing agreement, Supabase Pro and the 4-year archive in place; sign-up open | ⬜ |

Legend: ⬜ not started · ⏳ in progress · ✅ done

S0 and S1 were built before the template was adopted (2026-12-01); their history is in the
[CHANGELOG](../CHANGELOG.md) and the pull requests #1–#5. Phases are numbered from P01 from here on.

## S2 — Test with people

| Phase | What | Status |
|---|---|---|
| P01 | Pilot set-up: Auth URLs, the owner's company, staff invited, tablet installed | ⬜ |
| P02 | Collective agreement: hour rules per company, once the gestoría says which agreement applies | ⬜ |
| P03 | 4-year archive bucket and daily timestamp running | ⬜ |
| P04 | Tablet without network and the forgotten clock-out | ✅ |
| P05 | Exports: each worker's own CSV, the gestoría's monthly CSV, all summaries at once | ✅ |
| P06 | Robustness: Madrid time zone, month boundaries, service worker, sign-out per device, lighter loading | ✅ |
| P07 | Retention: purge after 4 years with a legal hold, retention of logs | ✅ |
| P08 | Security hardening: tablet session bound to the device, stricter QR, server-side redirect, mandatory 2FA for managers | ⬜ |

P04–P08 come from the pre-pilot review of 2026-12-02 (`docs/WORKLOG.md`, `docs/RISKS.md`). P04–P07 are done by the
agent (P07 with the owner's retention decision); P08 needs a decision from the owner first (2FA and the tablet session).

**The owner's part before real data** (not phases, but blocking the pilot with real people):
- Data processing agreement with the bar (R-007) and the gestoría's review of the templates marked ⚖️.
- Supabase Pro and a restore rehearsal (R-015).
- Own SMTP, so invites and password resets go by email (R-010).
- Archive set-up: Terraform, GitHub secrets in an `archive` environment, timestamp authority (P03, R-013).
- Font served from the site or a system font (R-016).

## S3 — Release to other businesses
<!-- Detailed once S2 is done. -->
