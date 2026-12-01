# jornada vision

> The filter for deciding what goes in and what doesn't. In Spanish the app is **jornada**; in English it keeps the
> name **punchclock**. Everything user-facing is in Spanish and English; these process docs are in English.

## The problem
Since 2019 every employer in Spain must keep a daily record of when each person starts and finishes work
(Workers' Statute art. 34.9), keep it for four years and show it to the worker, their representatives and the Labour
Inspectorate. Small bars do it on paper or in a spreadsheet that anyone can edit, and the draft royal decree will
require a digital, tamper-proof record.

## Who it is for
1. The **manager of a small hospitality business** (the first one is Álvaro's Gastrobar) who has to comply without an
   HR department.
2. **The staff**, who clock in from the bar's tablet or their phone and must be able to check their own record.
3. The **workers' representatives** and the **Labour Inspectorate**, who read it.

## The idea
A time clock on the bar's tablet and on each person's phone whose records nobody can change or delete, with every
correction agreed and on record, that any small business can sign up for by itself.

## Main hypothesis
> A small business will use jornada if clocking in takes two seconds, the manager can fix mistakes without breaking the
> law, and an inspection can be answered with a link and an export.

## What it really competes with
Paper sign-in sheets, a shared spreadsheet, the manager's memory, and general HR suites (Factorial, Sesame…) that are
too big and too expensive for a bar.

## Differentiators
1. **Tamper-proof by design:** append-only tables, server time, a hash chain and a daily external timestamp.
2. **Corrections with consent:** propose, accept or reject; disagreement stays on record and reaches the representatives.
3. **Made for a bar:** the tablet with PINs, a rotating QR code, split shifts and shifts that end after midnight.

## What NOT to do
- Don't track location (GPS), biometrics (fingerprint, face) or anything beyond what the law requires.
- Don't let anyone edit or delete a record, not even the operator: changes are new records.
- Don't let staff sign up by themselves into a company: only their manager invites them.
- Don't become an HR or payroll suite (rotas, payslips, holidays approval workflows) unless the law needs it.
- Don't store working-time records anywhere but the EU database (no analytics, no third-party trackers).

## How we'll know it works
- Álvaro's staff clock in every shift for a month with no paper backup.
- An export answers an inspection request without manual edits.
