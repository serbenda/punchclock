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

## S3 — Release to other businesses
<!-- Detailed once S2 is done. -->
