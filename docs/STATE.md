# jornada status

> **Single source of truth for status.** Claude reads it at the start of every session (`/status`) and updates it when closing a phase (`/close-phase`).
> At most **150 lines**: replace what is outdated instead of piling up, and **link** documents instead of copying them.

Last updated: 2026-12-02

## Where we are
- **Mode:** full <!-- light | full — see AGENTS.md → Project mode -->
- **Current stage:** S2 — Test with people (see [ROADMAP](ROADMAP.md))
- **Phase in progress:** none <!-- full mode -->
- **Environment:** production test at https://jornada.bendi.dev (GitHub Pages) with the Supabase test project
  `eotesipmlapjsramvxyw` (Frankfurt, free plan). Only fictitious data.
- **Working branch:** `development`

## Current work
- Nothing in progress. The owner's to-do list (P08 decisions, before real data, pilot) is in [pendiente.md](pendiente.md).

## Recently done
- P07 — retention: past 4 years the company is asked or records go automatically; never past 10 years; legal
  hold; chains verify from an anchor (migrations 009 and 010, applied; nightly `pg_cron` job).
- P06 — robustness: Madrid time zone on any device, same month boundary in CSV and summary, service worker with
  a 4 s fallback and full precache, sign out on every device, lighter start-up.
- P05 — exports: each worker's own CSV, the gestoría's monthly CSV, print every summary (migration 008, applied).
- P04 — tablet without network (punches arrive as the worker's proposal) and "Propose the clock-out" (migration
  007, applied).
- Pre-pilot review (legal, security, code) and its fixes: migration 006, tablet PIN of 4–6 digits, double-tap guard, CSV formulas, legal templates, risks R-010–R-017.
- Installable app, tablet wake lock, uptime check and vendored libraries (PR #5).
- Companies sign themselves up, with invitation codes during the pilot (PR #4).
- New look: clock logo, day and night themes, state-first punch screen (PR #3).
- Supabase, tablet with PIN and QR, admin panel, workers' representatives (PR #2).

## Next
1. P01 — the owner sets the Supabase Auth URLs and signs up; link their account to the demo company
   "Bar La Esquina (datos ficticios)" (`scripts/demo-company.sql`) or create his own.
2. Before real data (see [RISKS](RISKS.md) R-007, R-010, R-015, R-016): data processing agreement with the bar,
   Supabase Pro with a restore rehearsal, invites and resets by email (own SMTP), self-hosted font.
3. P02 — hour rules per collective agreement, after the gestoría answers.
4. P03 — 4-year archive (`docs/archivo.md`).
5. P08 (security hardening), once the owner decides on mandatory 2FA for managers and binding the tablet session
   to the device.

## Blocked / awaiting decision
- Collective agreement: waiting for the gestoría.
- Supabase Pro and an organisation in the business's name: owner's decision before real data.
- Full security audit: needs Claude Code workflows enabled (`/config` → Dynamic workflows).
