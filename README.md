<div align="center">

# ⏱ punchclock

**Working-time records for small businesses in Spain, built for a bar.**
*In Spanish the app is called **jornada**.*

Clock in on the bar's tablet with a PIN or from your phone with a rotating QR code.
Records can't be edited or deleted, every change leaves a trace,
and the worker, the manager and the Labour Inspectorate each see what the law lets them see.

[![CI](https://github.com/serbenda/punchclock/actions/workflows/ci.yml/badge.svg?branch=development)](https://github.com/serbenda/punchclock/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-test%20environment-a9781f)
![Interface](https://img.shields.io/badge/interface-ES%20%7C%20EN-1c2a23)
![Data](https://img.shields.io/badge/data-EU%20only-2d7a4b)

**🇪🇸 [Léelo en castellano: qué hace la app](docs/que-hace-la-app.md) · [La ley, artículo por artículo](docs/ley-registro-jornada.md) · [Puesta en marcha](docs/puesta-en-marcha.md)**

<img src="docs/img/tablet.png" alt="The bar's tablet: a large clock, a name to tap per worker and a rotating code to clock in from a phone" width="820">

</div>

> [!WARNING]
> **Test environment.** Use fictional data only until a payroll advisor or labour lawyer has reviewed the setup. This is not legal advice.

---

## How it works

Anyone can follow this, no technical knowledge needed.

```mermaid
flowchart LR
    A([Arrive at the bar]) --> B{Where?}
    B -->|Bar tablet| C[Tap your name<br/>type your PIN]
    B -->|Your phone| D[Scan the tablet's<br/>QR code]
    C --> E[Clock in]
    D --> E
    E --> F[The server writes<br/>the exact time]
    F --> G[(Saved with a fingerprint.<br/>Can't be edited or deleted)]
    G --> H[Monthly summary<br/>with the payslip]
    G --> I[Archived<br/>for 4 years]
    G --> J[Inspectorate access<br/>when the manager grants it]
```

Mistakes are fixed with **corrections**, never by editing: one side proposes, the other accepts or rejects. If a worker disagrees with a manager's correction, the manager can still apply it, but the worker's disagreement stays on record next to it forever. [See all three flows, in Spanish →](docs/que-hace-la-app.md#cómo-funciona-en-tres-dibujos)

## Features

| | |
| --- | --- |
| 🟢 **Clock in three ways** | Bar tablet with a personal PIN, phone with a QR code that changes every 30 s, or the app. Optionally require presence at the bar. No GPS, no fingerprints, no face recognition. |
| 🔒 **Tamper-proof** | Append-only tables, server time, SHA-256 hash chain, a one-click integrity check and a daily RFC 3161 timestamp from an external authority. |
| ✍️ **Corrections with consent** | Propose, accept, reject with a reason, or apply over a recorded disagreement, as the draft Royal Decree requires. |
| 🧮 **Hours that add up** | Split shifts, closings after midnight, overtime (full-time) vs complementary hours (part-time), absences, and warnings on rest and long days. |
| 🧾 **Monthly summary** | Printable or PDF, to hand out with the payslip; the worker confirms receipt and is told if it changes later. |
| 🕵️ **Inspectorate on demand** | Read-only account that only works while the manager grants access, with an expiry date. Every access is logged. |
| 📴 **Works offline** | Punches made without a connection are queued and sent later as technical-incident corrections. |
| 🌍 **Spanish and English** | Switch any time; dates follow the language. |

<table>
  <tr>
    <td width="66%"><img src="docs/img/month.png" alt="A worker's month: shifts, absences, ordinary and overtime hours"></td>
    <td width="34%"><img src="docs/img/mobile-punch.png" alt="Clocking in from a phone"></td>
  </tr>
</table>

## Try it

```sh
npm start                  # serves the site on http://localhost:8000
open "http://localhost:8000/?demo=1"
```

`?demo=1` runs everything in the browser with fictional data; the demo PINs are on the sign-in screen. Without it, the app connects to the Supabase project in [`js/config.js`](js/config.js).

No build step and no runtime dependencies: plain HTML, CSS and ES modules, served as-is by GitHub Pages.

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser · GitHub Pages"]
        UI[Views<br/>js/views/] --> APP[js/app.js]
        APP --> LOGIC[Hours, corrections,<br/>receipts, offline queue]
        APP --> STORE{Store}
    end
    STORE -->|?demo=1| DEMO[(localStorage)]
    STORE -->|default| SB
    subgraph Supabase["Supabase · Frankfurt"]
        SB[Auth + Data API] --> DB[(Postgres<br/>RLS · triggers · hash chain)]
    end
    subgraph Archive["Google Cloud · Madrid"]
        GCS[(Bucket with<br/>4-year retention lock)]
    end
    GH[GitHub Actions] -->|monthly export<br/>daily timestamp| GCS
    GH -.->|read-only role| DB
    TSA[Time Stamping<br/>Authority] -->|RFC 3161| GH
```

The database enforces every rule; the browser only displays. See [`supabase/migrations/`](supabase/migrations/).

| Layer | What it guarantees |
| --- | --- |
| **Postgres triggers** | Server time, punch sequence (no two clock-ins in a row), append-only, hash chain, correction rules |
| **Row Level Security** | Workers see their own rows; managers and the inspectorate see their company's; the tablet sees only names |
| **Security definer functions** | Tablet PIN check with lockout, rotating QR code, inspector access grants, integrity check |
| **Auth** | Email and password, TOTP two-factor for managers (enforced in the database), sign-ups closed |

## Project structure

```
js/
  app.js               entry point: state, actions, routing by role
  views/               one module per screen (login, tablet, clock, month, corrections, management)
  timesheet.js         punches → shifts, totals, overtime, absences, warnings
  corrections.js       propose / accept / reject / enforce / withdraw
  ledger.js            append-only hash chain
  store.js             demo store (localStorage), same interface as…
  supabase-store.js    …the Supabase store
  offline.js           offline queue
  receipts.js          monthly summary fingerprints
  i18n.js              Spanish and English strings
supabase/migrations/   database schema, rules and security
terraform/archive/     4-year archive bucket with Workload Identity Federation
scripts/               monthly export and daily timestamp
tests/                 unit (Node), database (SQL) and end-to-end (Playwright)
docs/                  Spanish documentation and templates
```

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Hours, overtime, absences, corrections, hash chain, receipts, offline queue, tablet rules |
| `npm run test:db` | 37 database rules on a real Postgres: server time, append-only, PIN lockout, QR, presence, corrections, inspector access, 2FA, tampering detection |
| `npm run test:e2e` | Every role in a real browser, both languages, offline mode, tablet and QR |
| `npm run lint` | ESLint |

All four run on every pull request in [GitHub Actions](.github/workflows/ci.yml).

## Documentation (Spanish)

- 📖 [Qué hace la app](docs/que-hace-la-app.md): roles, clocking, hours, corrections, with flow diagrams
- ⚖️ [La ley, artículo por artículo](docs/ley-registro-jornada.md): each requirement with a link to the BOE, the literal text, a plain explanation and where the app handles it
- 🚀 [Puesta en marcha](docs/puesta-en-marcha.md): from the demo to a real deployment
- 🗄️ [Archivo y sello de tiempo](docs/archivo.md): the 4-year archive and daily timestamps
- 📝 [Plantillas](docs/plantillas/): protocol, GDPR notice and processing record, to review with the payroll advisor

## Status

- [x] Proof of concept in the browser
- [x] Supabase test project in Frankfurt with all rules enforced in the database
- [x] Tablet, QR code, offline mode, absences, receipts, inspectorate access, access log, 2FA
- [x] CI, archive infrastructure and timestamp workflow (inactive until configured)
- [ ] Review by a payroll advisor and adjustment to the collective agreement
- [ ] Bar's own Supabase organisation on the Pro plan
- [ ] Archive bucket applied and retention locked
- [ ] Qualified (eIDAS) timestamp provider

See the [changelog](CHANGELOG.md) and [how to contribute](CONTRIBUTING.md). Security issues: [SECURITY.md](SECURITY.md).
