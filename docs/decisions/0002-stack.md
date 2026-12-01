# 0002 — Stack: static web on GitHub Pages and Supabase

- **Status:** accepted
- **Date:** 2026-11-07 (recorded 2026-12-01, when the template was adopted)

## Context
A small bar needs a legal working-time record: cheap to run, data in the EU, tamper-proof, usable from a tablet and
phones, and maintainable by one person. The owner already uses GitHub Pages for his projects.

## Options
| Option | Pros | Cons |
|---|---|---|
| A. Static ES modules on GitHub Pages + Supabase (Postgres, RLS, Auth) | No server to run; rules enforced in the database; free tier for the pilot; EU region | Rules live in SQL; GitHub Pages can't set custom headers |
| B. A full-stack framework on a PaaS (Next.js, Django…) | Server-side rules in a mainstream language; headers | A server to pay, patch and monitor; more moving parts |
| C. A no-code tool or spreadsheet | Fastest | Not tamper-proof; fails the law's intent |

## Challenge
Not challenged: the decision was taken before the template was adopted and is recorded here as it stands. The
strongest objection then raised was that rules in SQL are harder to test; it was answered with the SQL test suite
(`tests/sql/`) and a CI job against a real Supabase.

## Decision
Option A: a static web with no build step served by GitHub Pages, and Supabase as the only backend, with every
business rule enforced in Postgres.

## Consequences
- Gained: no server; the database is the single place that decides what is allowed.
- Costs: Supabase Pro before real use; security headers limited to `<meta>` (RISKS R-009).
- Ruled out: business rules that only the browser enforces; a bundler or framework without a new decision.
