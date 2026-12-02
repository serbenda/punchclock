# Risk register

> The bar for release is not "everything is coded" but "no High risks open".
> States: `OPEN` → `MITIGATED` (fixed and covered by tests) → `CLOSED` (validated in the real world).

| ID | Risk | Impact | Probability | State | Mitigation | Phase |
|---|---|---|---|---|---|---|
| R-001 | Records lost before 4 years (project deleted, unpaid plan) | High | Medium | OPEN | Monthly export to a GCS bucket with a retention lock (`docs/archivo.md`); not yet created | P03 |
| R-002 | The free Supabase project pauses and nobody can clock in | High | High | MITIGATED | Uptime check every 6 h keeps it awake and emails on failure (`.github/workflows/uptime.yml`); Supabase Pro before real use | P01 |
| R-003 | Hours computed against the wrong collective agreement | Medium | High | OPEN | Agreement rules per company after the gestoría's answer | P02 |
| R-004 | A manager rewrites history | High | Low | MITIGATED | Append-only triggers, revoked UPDATE/DELETE, hash chain, integrity check (`tests/sql/rules.sql`) | — |
| R-005 | One company reads another's data | High | Low | MITIGATED | RLS through `current_worker()`; tests in `tests/sql/` and `tests/e2e/supabase_smoke.py` | — |
| R-006 | Mass sign-ups or abuse once sign-up opens | Medium | Medium | OPEN | Invitation codes now; captcha, own SMTP and rate limits before `open` mode | S3 |
| R-007 | Operating without a data processing agreement: the app's operator is already the bar's processor | High | High | OPEN | Art. 28 GDPR agreement with each business (sub-processors Supabase, Google Cloud, GitHub) before real data; terms, privacy policy and legal notice (LSSI art. 10) before `open` mode | P01 |
| R-008 | A third-party library is tampered with | Medium | Low | MITIGATED | Vendored with SHA-384 checked by `npm test`; lockfile; OSV-Scanner in CI | — |
| R-009 | The app is framed by another site (clickjacking) | Low | Low | OPEN | GitHub Pages can't send `frame-ancestors`; a hosting with headers (or Cloudflare in front) fixes it | S3 |
| R-010 | A manager signs in as a worker or representative with the invite or reset link the Edge Function returns to them | High | Low | OPEN | Send invites and resets by email only (`inviteUserByEmail`, `resetPasswordForEmail`) once the own SMTP is set up; notify the person on every reset | P01 |
| R-011 | A stolen tablet session tries PINs from elsewhere, or punches remotely despite "presence required" | Medium | Low | MITIGATED | 5 failures in 15 min or 10 since the last success lock the PIN until a manager unlocks it (migration 006, `tests/sql/review.sql`); still open: a tablet session bound to the device | P01 |
| R-012 | A photo of the rotating QR code is forwarded to someone at home | Low | Medium | OPEN | Accepted for the pilot; later a shorter window, single use per person and an alert on suspicious QR punches | S3 |
| R-013 | Anyone with write access runs the archive workflow from another branch and reads `ARCHIVE_DATABASE_URL` | Medium | Low | OPEN | Move the secret to an `archive` environment limited to `main`; add the repository id to the Workload Identity condition | P03 |
| R-014 | Data kept longer than 4 years (GDPR art. 5.1.e) | Medium | Low | MITIGATED | P07: past 4 years the company is asked or records are deleted automatically, never kept past 10 years; legal hold with a reason; access log and PIN attempts deleted with the rest (migration 009, nightly with `pg_cron`) | P07 |
| R-015 | No tested restore: the free plan has no point-in-time recovery | High | Medium | OPEN | Supabase Pro (daily backups) and a restore rehearsal before real data | P01 |
| R-016 | Google Fonts receives every visitor's IP address | Low | High | OPEN | Serve the font from the site, as the libraries already are | P01 |
| R-017 | A worker or manager applies a correction without the other party's consent by re-proposing an existing correction id | High | Medium | MITIGATED | One proposal per correction id and only within the company (migration 006, `tests/sql/review.sql`) | — |

## How to use it
- Any phase that touches data, authentication, dependencies or deployment reviews this table.
- A `MITIGATED` risk needs a test or check that proves it, linked in *Mitigation*.
- Security risks are cross-checked with the `security-audit` skill (see [SECURITY_GUIDE.md](SECURITY_GUIDE.md)).
