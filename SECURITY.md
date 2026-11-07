# Security

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's **[private vulnerability reporting](https://github.com/serbenda/punchclock/security/advisories/new)** with the steps to reproduce it. You will get an answer within a week.

## What is in scope

- Reading or changing someone else's records.
- Editing or deleting records without it showing in the integrity check.
- Clocking in as someone else, or bypassing the PIN lockout, the QR code or two-factor authentication.
- Access by the inspectorate account without a current grant.

## Design notes

- All rules are enforced by the database (`supabase/migrations/`), not by the browser.
- PIN hashes are stored with bcrypt in a table no API role can read.
- Only two keys are public by design: the Supabase project URL and its publishable key. Row Level Security limits what they allow.
