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
| R-007 | Operating for other businesses without a data processing agreement | High | Medium | OPEN | Art. 28 GDPR agreement, terms and privacy policy before `open` mode | S3 |
| R-008 | A third-party library is tampered with | Medium | Low | MITIGATED | Vendored with SHA-384 checked by `npm test`; lockfile; OSV-Scanner in CI | — |
| R-009 | The app is framed by another site (clickjacking) | Low | Low | OPEN | GitHub Pages can't send `frame-ancestors`; a hosting with headers (or Cloudflare in front) fixes it | S3 |

## How to use it
- Any phase that touches data, authentication, dependencies or deployment reviews this table.
- A `MITIGATED` risk needs a test or check that proves it, linked in *Mitigation*.
- Security risks are cross-checked with the `security-audit` skill (see [SECURITY_GUIDE.md](SECURITY_GUIDE.md)).
