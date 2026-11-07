# punchclock

Working-time records (clocking in and out) for small businesses in Spain, built for a bar. Records are append-only, every change leaves a trace, and the worker, the manager and the Labour Inspectorate can each see and export what the law lets them see.

> **Status: proof of concept.** The demo stores fictional data in the browser only. Do not use it with real staff data.

## Read first (in Spanish)

- **[La ley, artículo por artículo](docs/ley-registro-jornada.md)**: every legal requirement with a link to the BOE, the literal text, a plain explanation, and where the app handles it.
- **[Qué hace la app](docs/que-hace-la-app.md)**: roles, how clocking works, how hours are calculated, how corrections work, and how to test the demo.

## Try it

The interface is available in Spanish and English (switch in the top bar).

```sh
npm start          # serves the site on http://localhost:8000
npm test           # unit tests for hours, corrections and the hash chain (Node 20+)
```

No build step and no dependencies: it is plain HTML, CSS and ES modules, so it runs as-is on GitHub Pages. Demo PINs are shown on the login screen.

## How it works

| File | What it does |
| --- | --- |
| `js/ledger.js` | Append-only, SHA-256 hash-chained records; `verifyChain()` detects any change |
| `js/timesheet.js` | Punches → shifts, daily and monthly totals, ordinary vs overtime/complementary hours, warnings |
| `js/corrections.js` | Propose / accept / reject / enforce / withdraw; applies corrections without touching the originals |
| `js/roles.js` | Who can see and do what (worker, manager, inspectorate) |
| `js/export.js` | CSV exports and the printable monthly summary handed out with the payslip |
| `js/store.js` | Demo storage in `localStorage`, append operations only |
| `js/seed.js` | Fictional demo data with the hard cases (split shifts, closings after midnight, disputes) |
| `js/i18n.js` | Spanish and English interface strings |
| `js/app.js` | User interface |
| `supabase/migrations/` | Phase 2 database: server time, append-only tables, hash chain and row-level security |

## Roadmap

1. **Proof of concept** (this version): demo in the browser.
2. **Supabase**: real users, server time, database-enforced append-only records, EU region, daily backups.
3. **Archive**: monthly export to a Cloud Storage bucket with a 4-year retention lock.
4. **Clock-in from phones** with a rotating QR code shown on the bar's tablet (no GPS).

This is not legal advice. Have a payroll advisor or labour lawyer review the setup before using it as an official record.
