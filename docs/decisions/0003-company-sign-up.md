# 0003 — Any business signs itself up; staff join only by invitation

- **Status:** accepted
- **Date:** 2026-11-07 (recorded 2026-12-01)

## Context
jornada started for one bar. The owner wants any business to be able to use it without him creating accounts by
hand, while the law says the record must not be reachable by anyone who does not have to use it.

## Options
| Option | Pros | Cons |
|---|---|---|
| A. Open sign-up creates a new company; staff only by manager invitation | Self-service; nobody can join a company uninvited | Abuse of sign-up must be handled |
| B. The operator creates every company by hand | Full control | Doesn't scale; manual work |
| C. Anyone signs up and asks to join a company | Familiar | Requests to approve; risk of joining the wrong company |

## Challenge
Not challenged at the time (recorded after the fact). The main objection, abuse of open sign-up, is handled by the
`signup_mode` setting: `invite_code` during the pilot, `open` only after captcha, own SMTP and the data processing
agreement (RISKS R-006, R-007).

## Decision
Option A, with the sign-up mode (`closed`, `invite_code`, `open`) stored in the database so it changes without code.

## Consequences
- One account creates one company and becomes its manager; staff accounts come only from the manager's invitation.
- Before `open`: captcha, own SMTP, rate limits and the art. 28 GDPR agreement.
