# Changelog

All notable changes to this project. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Bar tablet: workers tap their name and type a personal PIN (bcrypt-hashed, locked for 15 minutes after 5 failures).
- Rotating QR code on the tablet (changes every 30 s) to clock in from a phone; optional "presence required" per company.
- Supabase backend: email sign-in, server time, append-only tables, hash chain and Row Level Security.
- Two-factor authentication (TOTP) for managers, enforced in the database.
- Labour Inspectorate access on demand, with an expiry date.
- Access log of sign-ins, exports, printed summaries, integrity checks and access changes.
- Absences (holidays, sick leave, leave, public holidays), append-only, shown in monthly summaries.
- Monthly summary receipts with a fingerprint of the exact summary acknowledged.
- Offline queue: punches made without a connection are sent later as technical-incident corrections.
- Reminders for pending corrections, open shifts, queued punches and missing PIN.
- Monthly archive to a Cloud Storage bucket with a 4-year retention lock (Terraform, Workload Identity Federation).
- Daily RFC 3161 timestamp of the hash chain heads.
- CI: unit, database, end-to-end and lint checks on every pull request.
- Spanish templates: protocol, GDPR notice and record of processing activities.
- The app is called *jornada* in Spanish and *punchclock* in English.

### Changed
- The interface is split into one module per screen under `js/views/`.
- Hashes in the database use a fixed UTC timestamp format, so verification never depends on the session's time zone.

## [0.1.0] - 2026-11-07

### Added
- Proof of concept in the browser: clocking in, split shifts, closings after midnight, overtime and complementary hours, corrections with disagreement, hash chain, CSV export, printable monthly summary, warnings, Spanish and English interface.
- Spanish legal guide and functional description.
