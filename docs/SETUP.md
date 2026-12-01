# Local environment

> How to run and verify jornada. Claude reads it before calling anything done. The Spanish guide to putting it in
> production is [puesta-en-marcha.md](puesta-en-marcha.md).

## Requirements
- git and python3 (for the security hook and the local server)
- Node.js 22 (unit tests, lint, `npm run vendor`)
- PostgreSQL 16 (`npm run test:db`), Playwright for Python 1.48 (`npm run test:e2e`)
- Optional: Docker and the Supabase CLI for `npm run test:supabase`

## First time
```bash
git clone https://github.com/serbenda/punchclock.git
cd punchclock
git switch development
git config core.hooksPath .githooks
```

## Daily use
| To | Command |
|---|---|
| Run locally | `npm start`, then http://localhost:8000/?demo=1 |
| Unit tests | `npm test` |
| Database rules | `npm run test:db` (needs a local PostgreSQL) |
| Browser test | `npm start &` then `npm run test:e2e` |
| Against a real Supabase | see CONTRIBUTING.md → *Contra un Supabase de verdad* |
| Lint | `npm run lint` |
| Rebuild vendored libraries | `npm ci && npm run vendor` |
| Demo company in Supabase | run `scripts/demo-company.sql` in the SQL editor |

If the project has a local server, also define it in `.claude/launch.json` for the Claude Code preview.

## Verify
Same as CI's Hook job (plus the stack's own job). Must pass before anything is considered done:
```bash
shellcheck --severity=error scripts/*.sh .claude/hooks/*.sh .githooks/*
bash scripts/test-guard.sh           # the Claude guard hook
bash scripts/test-check-records.sh   # the worklog and STATE check
bash scripts/test-githooks.sh        # the git hooks (needs gitleaks)
npm test && npm run lint && npm run test:db   # jornada
npm start & npm run test:e2e                   # jornada, in the browser
```

## Stack checklist (done)
Done when the template was adopted (2026-12-01); kept for reference.
The template ships no stack-specific tooling. Phase P03 is not done until every item below is done or marked "not applicable" with a reason. `/new-phase` copies this list into the P03 acceptance criteria.

- [x] **Requirements, Daily use and Verify** in this file filled in with real commands, and `Verify` passes locally.
- [x] **`.claude/launch.json`** defines the local server, if there is one (Claude may edit this file; the rest of `.claude/` is owner-only).
- [x] **CI job** (Unit tests, Lint, Database rules, End-to-end, End-to-end on a real Supabase) (owner applies it: `.github/` is protected from the agent; Claude writes the exact job in the phase file and you paste it) in `.github/workflows/ci.yml` running the same tests and lint as `Verify`, with actions pinned to a full commit SHA and `permissions: contents: read`.
- [x] **Dependabot** (npm) (owner applies it, same as the CI job): add the stack's ecosystem (`npm`, `pip`, `gomod`, `cargo`, `pub`…) to `.github/dependabot.yml`, next to the `github-actions` entry the template already has.
- [x] **Static analysis**: Semgrep already runs on every repo (the SAST job). Optionally, a CodeQL workflow for the project's language if the repo is public (code scanning is free only on public repos).
- [x] **`.gitignore`** extended with the stack's build output, caches and virtual environments.
- [x] **Environment variables** documented in the section below; real values only in `.env`.
- [x] **Definition of Done**: delete the project-type blocks in `docs/DEFINITION_OF_DONE.md` that don't apply.
- [ ] **Owner:** add the new CI job's name to the required checks of the "Protect main" ruleset (GitHub → Settings → Rules). The agent can't do this: the hook blocks ruleset changes.

## Environment variables
Real values go in `.env`, which is never committed. Document each variable here: what it is for and where to get it, never its value.

The web itself has none: `js/config.js` holds the Supabase URL and the **publishable** key, both public by design.
Never the service key.

| Variable | Where | What for |
|---|---|---|
| `ARCHIVE_BUCKET`, `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_SERVICE_ACCOUNT` | GitHub repository variables | The archive workflow's access to the bucket (`docs/archivo.md`) |
| `TSA_URL` | GitHub repository variable | The RFC 3161 timestamp authority for the daily stamp |
| `ARCHIVE_DATABASE_URL` | GitHub Secret | Read-only database user for the monthly export (`docs/archivo.md`) |
