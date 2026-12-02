<div align="center">

<img src="docs/img/logo.svg" alt="" width="96">

# punchclock

**Working-time records for small businesses in Spain. Built for a bar, ready for any business.**
*In Spanish the app is called **jornada**. [Léelo en castellano](README.es.md).*

Staff clock in on the bar's tablet with a PIN, or on their phone with a QR code that changes every 30 seconds.
Records can't be edited or deleted, every change leaves a trace, and workers, managers, staff representatives
and the Labour Inspectorate each see exactly what the law allows them to.

[![CI](https://github.com/serbenda/punchclock/actions/workflows/ci.yml/badge.svg?branch=development)](https://github.com/serbenda/punchclock/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-pilot-a9781f)
![Interface](https://img.shields.io/badge/interface-ES%20%7C%20EN-2b59c3)
![Data](https://img.shields.io/badge/data-EU%20only-1d7f46)

**[Try the demo](https://jornada.bendi.dev/?demo=1) · [What the app does](docs/que-hace-la-app.md) · [The law, article by article](docs/ley-registro-jornada.md) · [Going live](docs/puesta-en-marcha.md)**

<img src="docs/img/tablet.png" alt="The bar's tablet: a large clock, a button with each person's name and a code to clock in from a phone" width="820">

</div>

> [!WARNING]
> **Pilot.** Use fictitious data only until a labour advisor or lawyer has reviewed the set-up. This is not legal advice.

---

## Why

Since 2019 every employer in Spain must record when each person starts and finishes work every day
([Workers' Statute, art. 34.9](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11430#a34)), keep that record for
four years, and show it to the worker, their representatives and the Labour Inspectorate. A paper sheet or a
spreadsheet anyone can edit doesn't prove much, and a draft royal decree will require the record to be digital and
tamper-proof. punchclock does that without an HR department.

## How it works

```mermaid
flowchart LR
    A([You arrive at work]) --> B{Where do you clock in?}
    B -->|Bar tablet| C[Tap your name<br/>and type your PIN]
    B -->|Your phone| D[Scan the tablet's<br/>QR code]
    C --> E[Clocked in]
    D --> E
    E --> F[The server records<br/>the exact time]
    F --> G[(Stored with a hash.<br/>Can't be changed or deleted)]
    G --> H[Monthly summary<br/>with the payslip]
    G --> I[Kept for<br/>4 years]
    G --> J[The Inspectorate reads it<br/>when the manager grants access]
```

Mistakes are fixed with **corrections**, never by editing: one side proposes, the other accepts or rejects. If a
worker disagrees with a manager's correction, the manager can still apply it, but the worker's disagreement stays on
record next to it, and the staff representatives see it straight away.

## What's included

| | |
| --- | --- |
| 🟢 **Three ways to clock in** | The bar's tablet with a personal PIN, a phone with a QR code that changes every 30 s, or the app. Optional "must be on site" mode. No GPS, no fingerprints, no face recognition. |
| 🔒 **Tamper-evident** | Append-only tables, server time, a SHA-256 hash chain and a one-click integrity check; a daily RFC 3161 timestamp from an external authority once the archive is set up ([docs/archivo.md](docs/archivo.md)). |
| ✍️ **Corrections with consent** | Propose, accept, reject with a reason, or apply while keeping the disagreement on record, as the draft royal decree asks. |
| 🧮 **Hours that add up** | Split shifts, shifts that end after midnight, overtime (full-time) and extra hours (part-time), absences, and warnings for short rests and long days. |
| 🧾 **Monthly summary** | Printable or PDF, to hand out with the payslip. The worker confirms receipt and is told if it changes later. |
| 🏪 **Any business can sign up** | Each company signs itself up and its creator becomes the manager. Staff join only by invitation. The database keeps every company's data apart. During the pilot, sign-up needs an invitation code. |
| 🛠️ **Admin panel** | The manager adds people and creates their accounts with a one-time link (never knowing their password), and manages PINs and the business details. |
| 🤝 **Staff representatives** | Read and export the whole record at any time and see every disagreement as it happens, with no access to sick leave or payslips. |
| 🕵️ **Inspectorate on request** | A read-only account that works only while the manager grants access, with an expiry date. Every access is logged. |
| 📴 **Works offline** | Punches made without a connection are kept and sent later, flagged as a technical incident. |
| 📱 **Installs like an app** | On phones and on the tablet, full screen, and it opens without a connection. The tablet's screen stays on while it waits for punches. |
| 🌗 **Day and night** | Calm colours by day and dark ones for the closing shift. Everyone picks their own; otherwise it follows the device. |
| 🌍 **Spanish and English** | Switch at any time; dates follow the language. |

<table>
  <tr>
    <td width="66%"><img src="docs/img/month.png" alt="A worker's month: shifts, absences, regular hours and overtime"></td>
    <td width="34%"><img src="docs/img/mobile-punch.png" alt="Clocking in from a phone"></td>
  </tr>
</table>

## Try it

**In your browser, no account:** open [jornada.bendi.dev/?demo=1](https://jornada.bendi.dev/?demo=1). Everything runs
in your browser with fictitious data, and you sign in with a PIN:

| Profile | PIN | What you'll see |
| --- | --- | --- |
| Bar tablet | `0000` | The screen at the bar: names, PIN pad and the rotating QR code |
| Luis (worker) | `2222` | His status, today's punches and his month |
| Ana (manager) | `1111` | Who's working now, corrections, warnings, admin and exports |
| Staff committee | `8888` | The whole record and every disagreement |
| Inspectorate | `9999` | Read-only access and downloads |

**Locally:**

```sh
npm start                  # serves the web at http://localhost:8000
open "http://localhost:8000/?demo=1"
```

There's nothing to build: it's HTML, CSS and JavaScript modules that GitHub Pages serves as they are. Without
`?demo=1` the app connects to the Supabase project in [`js/config.js`](js/config.js).

**With real data:** [`scripts/demo-company.sql`](scripts/demo-company.sql) creates *Bar La Esquina*, a fictitious
company with eight profiles and three weeks of punches, corrections and absences, sealed exactly as the database seals
real records, so the integrity check passes.

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser · GitHub Pages"]
        UI[Screens<br/>js/views/] --> APP[js/app.js]
        APP --> LOGIC[Hours, corrections,<br/>receipts, offline queue]
        APP --> STORE{Storage}
    end
    STORE -->|?demo=1| DEMO[(localStorage)]
    STORE -->|default| SB
    subgraph Supabase["Supabase · Frankfurt"]
        SB[Auth + Data API] --> DB[(Postgres<br/>row-level security · triggers · hashes)]
        FN[Edge Function<br/>admin-accounts] --> SB
    end
    APP -->|accounts and passwords| FN
    subgraph Archive["Google Cloud · Madrid"]
        GCS[(Bucket with a<br/>4-year retention lock)]
    end
    GH[GitHub Actions] -->|monthly export<br/>daily timestamp| GCS
    GH -.->|read-only user| DB
    TSA[Timestamp<br/>authority] -->|RFC 3161| GH
```

The database enforces every rule; the browser only displays and asks. See [`supabase/migrations/`](supabase/migrations/).

| Layer | What it guarantees |
| --- | --- |
| **Postgres triggers** | Server time, punch order (no clocking in twice in a row), nothing edited or deleted, the hash chain, correction rules |
| **Row-level security (RLS)** | Workers see their own records; managers, representatives and the Inspectorate see their company's; the tablet sees names only |
| **Security-definer functions** | Tablet PIN with lockout, rotating QR code, Inspectorate access, integrity check, admin panel and company sign-up |
| **Edge Function** | Account creation and password-reset links. The only place the Supabase service key exists |
| **Authentication** | Email and password, two-factor for managers (enforced by the database), staff only by invitation |
| **The web page** | A Content Security Policy that only loads the app's own code; libraries vendored with their SHA-384 |

## Project layout

```
js/
  app.js                 entry point: state, actions and screens per profile
  views/                 one module per screen (sign-in, tablet, punch, month, corrections, management, admin)
  timesheet.js           punches → shifts, totals, overtime, absences and warnings
  corrections.js         propose / accept / reject / apply / withdraw
  ledger.js              append-only hash chain
  store.js               demo storage (localStorage), with the same methods as…
  supabase-store.js      …the Supabase storage
  offline.js             offline queue
  receipts.js            monthly summary fingerprint
  i18n.js                Spanish and English texts
  libs.js, vendor/       third-party libraries, pinned and vendored
supabase/migrations/     schema, rules and database security
supabase/functions/      Edge Function for account creation
terraform/archive/       4-year archive bucket with Workload Identity Federation
scripts/                 monthly export, daily timestamp, demo company, vendoring
tests/                   unit (Node), database (SQL) and browser (Playwright) tests
docs/                    project docs (English) and user docs (Spanish)
```

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Hours, overtime, absences, corrections, hash chain, receipts, offline queue, tablet rules, representatives, admin, the installable app and the libraries' versions and hashes |
| `npm run test:db` | 111 database rules on a real Postgres: server time, nothing deleted, PIN lockout, QR, presence, corrections, Inspectorate access, representatives, company sign-up, two-factor, admin and tamper detection |
| `npm run test:e2e` | Every profile in a real browser, both languages, offline mode, the tablet, the QR code and the admin panel |
| `npm run test:supabase` | The same web against a **real Supabase** running locally: company sign-up with a code, sign-in, account creation through the Edge Function, punching with server time, representatives and the integrity check |
| `npm run lint` | ESLint |

Every pull request runs these five plus the checks from [project-template](https://github.com/serbenda/project-template):
secrets, authorship, the security hook, static analysis (Semgrep), dependencies (OSV-Scanner) and the work log.

## Documentation

For people using the app (in Spanish):

- 📖 [What the app does](docs/que-hace-la-app.md): profiles, clocking in, hours, corrections and admin, with diagrams
- ⚖️ [The law, article by article](docs/ley-registro-jornada.md): each requirement with its link to the BOE, the literal text, a plain explanation and where the app meets it
- 🚀 [Going live](docs/puesta-en-marcha.md): from the demo to real use
- 🗄️ [Archive and timestamps](docs/archivo.md): the 4-year archive and daily stamps
- 📝 [Templates](docs/plantillas/): protocol, staff notice and record of processing, to review with a labour advisor

For people building it (in English), following [project-template](https://github.com/serbenda/project-template):

- [STATE](docs/STATE.md), [ROADMAP](docs/ROADMAP.md), [VISION](docs/VISION.md) and [ARCHITECTURE](docs/ARCHITECTURE.md)
- [THREAT_MODEL](docs/THREAT_MODEL.md), [RISKS](docs/RISKS.md) and the [decisions](docs/decisions/)
- [SETUP](docs/SETUP.md), [Definition of Done](docs/DEFINITION_OF_DONE.md) and the [WORKLOG](docs/WORKLOG.md)
- Rules for AI agents: [AGENTS.md](AGENTS.md)

## Status

- [x] In-browser proof of concept
- [x] Supabase test project (Frankfurt) with every rule in the database
- [x] Tablet, QR code, offline mode, absences, receipts, Inspectorate access, access log and two-factor
- [x] Admin panel with one-time sign-up links
- [x] Staff representatives and disagreement notices
- [x] Company self sign-up, with invitation codes during the pilot
- [x] Installable app, tablet wake lock, uptime check, vendored libraries and a Content Security Policy
- [x] CI, archive infrastructure and timestamp workflow (inactive until configured)
- [x] Adopted [project-template](https://github.com/serbenda/project-template)
- [ ] Review by a labour advisor and hours per collective agreement
- [ ] Several venues under one owner account
- [ ] Supabase organisation in the business's name, on the Pro plan
- [ ] Archive bucket created and retention locked
- [ ] Own email (SMTP), captcha and a data processing agreement before opening sign-up to everyone
- [ ] Qualified timestamp provider (eIDAS)

See the [changelog](CHANGELOG.md) (in Spanish) and [how to contribute](CONTRIBUTING.md). Security issues:
[SECURITY.md](SECURITY.md).
