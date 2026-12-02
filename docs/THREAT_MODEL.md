# Threat model

> What we protect, from whom, where the attacks come in and what stops them. Reviewed in every phase that touches
> input, accounts, personal data or the network. `security-reviewer` checks each change against it.
> A threat without a control is a risk and also goes in [RISKS.md](RISKS.md).

Last reviewed: 2026-12-02

## What we protect (assets)
| Asset | Why it matters | Sensitive? |
|---|---|---|
| Working-time records (punches, corrections) | Legal evidence for 4 years; basis of pay and overtime | Yes (personal data, labour law) |
| Absences | Include sick leave: health data (GDPR art. 9) | Yes |
| Accounts (email, password, TOTP, kiosk PIN) | Whoever holds them clocks in or reads for others | Yes |
| The Supabase service key | Bypasses every rule | Yes, never leaves Supabase |
| Integrity of the ledgers | If edits are possible, the record is worthless in court | Yes |
| Availability at clock-in time | People must be able to clock in when the shift starts | — |

## Who could attack (actors)
- A **worker** trying to clock in from home, for a colleague, or to read others' records.
- A **manager** trying to rewrite or delete records, or to see more than the law allows.
- **Another company** using the same service.
- An **anonymous internet user** probing the API or abusing sign-up.
- A **malicious dependency** or a compromised GitHub Action.
- An **AI agent** fed instructions through issues, files or web pages (prompt injection).

## Where attacks come in (entry points and trust boundaries)
| Entry point | Who can reach it | Data it receives | Authenticated? |
|---|---|---|---|
| Supabase REST/RPC (`/rest/v1`) | Anyone with the public key | Punches, corrections, RPC arguments | Yes, except `signup_mode` |
| Supabase Auth (`/auth/v1`) | Anyone | Email, password, sign-up metadata | No (sign-up, sign-in) |
| Edge Function `admin-accounts` | Signed-in users | Worker id, email, redirect URL | Yes, and checks manager role |
| Bar tablet (kiosk account) | Anyone at the bar | Worker choice and PIN | Kiosk session + PIN |
| Rotating QR code | Anyone who sees the tablet | Code in the URL | Worker session + code valid 30–60 s |
| Static web (GitHub Pages) | Anyone | — | No |
| GitHub Actions | Repo writers, schedules | Repo contents, secrets | GitHub |

## Threats and controls
| Threat | Entry point | Control | How it is checked |
|---|---|---|---|
| Edit or delete a record (Tampering) | REST | Append-only triggers, UPDATE/DELETE revoked, hash chain, server time | `tests/sql/rules.sql`, integrity check button |
| Clock in for someone else (Spoofing) | REST, tablet | `seal_punch` forces the caller's id; tablet needs the person's PIN; PIN locks after 5 failures | `tests/sql/rules.sql` |
| Clock in from home | REST, QR | Optional presence mode: only tablet or a QR code that rotates every 30 s | `tests/sql/rules.sql` |
| Read another company's or colleague's data (Disclosure) | REST | RLS by `current_worker()` and role; representatives see no health data | `tests/sql/*.sql`, `tests/e2e/supabase_smoke.py` |
| Manager account takeover | Auth | Optional TOTP, enforced in the database (aal2) once enrolled | `tests/sql/rules.sql` |
| Inspectorate keeps access forever | REST | `access_until`; access ends when it expires | `tests/sql/rules.sql` |
| Deny having agreed to a change (Repudiation) | REST | Every step of a correction is its own chained row with author and reason | `tests/logic.test.js` |
| Apply one's own correction without the other party (re-proposing an existing id) | REST | A correction id is proposed once, only for a worker of the proposer's company (migration 006) | `tests/sql/review.sql` |
| Guess a colleague's PIN with the tablet's session | RPC | 5 failures in 15 min, or 10 since the last success, lock the PIN until a manager unlocks it | `tests/sql/rules.sql`, `tests/sql/review.sql` |
| Offline punch sent in someone else's name from a stolen tablet session | RPC | `kiosk_offline_punch` only creates that person's proposal ("PIN not checked"); a manager must accept it; last 7 days only; logged (migration 007) | `tests/sql/kiosk_offline.sql` |
| Records deleted to hide hours (Tampering) | RPC | Only `retention_purge()` deletes, not granted to anyone; it refuses anything younger than 4 years and anything under a legal hold; a manager reaches it only through `retention_purge_now()`; every deletion is logged and the chains verify from the anchor (migration 009) | `tests/sql/retention.sql` |
| Session left open on a lost or shared device | Auth | "Sign out on every device" ends every session of the account; the app also signs out after inactivity | Manual (Supabase `signOut({ scope: 'global' })`) |
| A manager impersonates a worker with the invite or reset link | Edge Function | None yet: the link is returned to the manager (R-010) | — |
| Join another company | Auth, RPC | Staff only by manager invite; `create_company` makes a new company; one per account | `tests/sql/signup.sql` |
| Abuse of sign-up | Auth | Invitation codes; email confirmation; captcha (Turnstile) when configured | `tests/sql/signup.sql`, `tests/e2e/supabase_smoke.py` |
| Cross-site scripting | Web | All user text through `escapeHtml`; no `eval` | ESLint, SAST job |
| Leaked service key | Repo, web | Only the publishable key in `js/config.js`; service key only inside the Edge Function | Secrets job (Gitleaks) |
| Vulnerable or tampered dependency | Web, CI | Vendored libraries with SHA-384, lockfile, actions pinned to SHAs | `tests/libs.test.js`, Dependencies job |
| Records lost before 4 years | — | Monthly export to a locked bucket (pending); the retention purge refuses anything younger than 4 years | R-001, `tests/sql/retention.sql` |

## Out of scope
- A manager with physical access to the tablet watching people type their PIN (a social control, not technical).
- Denial of service against Supabase or GitHub Pages (we rely on the providers; the uptime check detects it).
- The owner's own Supabase and GitHub accounts being compromised (2FA required: see SECURITY_GUIDE).
