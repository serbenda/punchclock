# Architecture

> How it is built, from a bird's-eye view. Update it when a piece or a flow changes, not on every commit.
> The reasons behind each choice are in [decisions/](decisions/). The README has the same picture in Spanish.

## Pieces

```mermaid
flowchart LR
  U[Staff, manager, representatives, inspectorate] --> W[Static web app<br/>GitHub Pages]
  T[Bar tablet] --> W
  W -->|supabase-js, RLS| S[(Supabase Postgres<br/>Frankfurt)]
  W -->|accounts| F[Edge Function admin-accounts]
  F --> S
  G[GitHub Actions] -->|monthly export, daily RFC 3161 stamp| B[(GCS bucket, 4-year lock)]
  G -->|uptime every 6 h| W
```

| Piece | What it does | Technology | Folder |
|---|---|---|---|
| Web app | Screens, hours maths, offline queue | HTML, CSS, ES modules, no build step | `index.html`, `css/`, `js/` |
| Third-party libraries | Supabase client, QR drawing | Vendored with SHA-384 (`npm run vendor`) | `js/vendor/`, `js/libs.js` |
| Database | Every rule: append-only, server time, hash chains, RLS, roles | Postgres migrations | `supabase/migrations/` |
| Edge Function | Creates login accounts and one-time links (the only code with the service key) | Deno / TypeScript | `supabase/functions/admin-accounts/` |
| Archive | Monthly export and daily timestamp to a locked bucket | Bash, Terraform | `scripts/`, `terraform/archive/` |
| Installable app | Manifest and a service worker that caches only the app's own files | PWA | `manifest.webmanifest`, `sw.js` |

## Data flow
- **Untrusted input:** everything the browser sends (punches, corrections, names, notes, sign-up fields). The database
  re-derives what matters: it sets the time, the company, the author and the hash, and RLS limits every read to the
  caller's company and role.
- Punches and corrections are append-only ledgers per company: `seq`, `prev_hash`, `hash` (SHA-256 of the row).
- Offline punches wait in `localStorage` and are sent later as correction proposals marked as a technical incident.

## External sources
| Source | What it provides | License | If it fails… |
|---|---|---|---|
| Supabase | Auth, Postgres, Edge Functions | Commercial service | The app shows an error; offline punches queue; the uptime check emails the owner |
| GitHub Pages | Hosting of the web | Commercial service | The web is down; the uptime check emails the owner |
| Google Fonts | The Archivo typeface | OFL | System font fallback |
| RFC 3161 timestamp authority | Daily external timestamp | Service | That day's stamp is missing; the hash chain still holds |

## Code conventions
- Code and comments in English; everything user-facing in Spanish and English (`js/i18n.js`); user docs in Spanish.
- `js/store.js` (demo, `localStorage`) and `js/supabase-store.js` expose the same methods: a feature touches both.
- Business rules go in the database first; the browser only mirrors them for the demo and for the UI.
- One module per screen in `js/views/`; pure logic in `js/timesheet.js`, `js/corrections.js` and friends, unit-tested.
- A new migration never edits an old one; tests for it go in `tests/sql/`.
