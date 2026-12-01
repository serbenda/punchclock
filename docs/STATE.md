# jornada status

> **Single source of truth for status.** Claude reads it at the start of every session (`/status`) and updates it when closing a phase (`/close-phase`).
> At most **150 lines**: replace what is outdated instead of piling up, and **link** documents instead of copying them.

Last updated: 2026-12-01

## Where we are
- **Mode:** full <!-- light | full — see AGENTS.md → Project mode -->
- **Current stage:** S2 — Test with people (see [ROADMAP](ROADMAP.md))
- **Phase in progress:** none <!-- full mode -->
- **Environment:** production test at https://jornada.bendi.dev (GitHub Pages) with the Supabase test project
  `eotesipmlapjsramvxyw` (Frankfurt, free plan). Only fictitious data.
- **Working branch:** `development`

## Current work
- Adopting [project-template](https://github.com/serbenda/project-template) (this change).

## Recently done
- Installable app, tablet wake lock, uptime check and vendored libraries (PR #5).
- Companies sign themselves up, with invitation codes during the pilot (PR #4).
- New look: clock logo, day and night themes, state-first punch screen (PR #3).
- Supabase, tablet with PIN and QR, admin panel, workers' representatives (PR #2).

## Next
1. P01 — the owner sets the Supabase Auth URLs and signs up; link his account to the demo company
   "Bar La Esquina (datos ficticios)" (`scripts/demo-company.sql`) or create his own.
2. The owner runs `scripts/setup-repo.sh` once (ruleset, git hooks) and adds jornada's CI jobs to the required checks.
3. P02 — hour rules per collective agreement, after the gestoría answers.
4. P03 — 4-year archive (`docs/archivo.md`).

## Blocked / awaiting decision
- Collective agreement: waiting for the gestoría.
- Supabase Pro and an organisation in the business's name: owner's decision before real data.
- Full security audit: needs Claude Code workflows enabled (`/config` → Dynamic workflows).
