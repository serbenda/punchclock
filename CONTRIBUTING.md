# Contributing

## Workflow

1. Work on the `development` branch, never directly on `main`.
2. Open a pull request from `development` to `main`. The maintainer reviews and merges it.
3. Every pull request must pass CI: unit tests, database rules, end-to-end tests and lint.

## Conventions

- **Code, comments and commit messages in English. User documentation in Spanish** (`docs/`), and the interface in both languages (`js/i18n.js`: add every new string in Spanish *and* English).
- No build step and no runtime dependencies. Plain ES modules that run as-is on GitHub Pages.
- Business rules live in the database (`supabase/migrations/`). The browser only displays and asks; never rely on it to enforce a rule.
- Database changes are new numbered migrations. Never edit a migration that has already been applied.
- Records are append-only. A change to a record is a new record that references it.
- Comment *why* a rule exists, citing the article of the law when there is one.

## Running checks locally

```sh
npm test                                   # unit tests (Node 20+)
npm run lint                               # ESLint
PGHOST=... PGUSER=postgres npm run test:db # database rules on an empty Postgres
npm start & BASE_URL=http://localhost:8000 npm run test:e2e   # browser (needs Playwright)
```

## Secrets

Never commit secrets. The Supabase URL and publishable key in `js/config.js` are public by design; the `service_role` key, database passwords and `terraform.tfvars` must never be in the repository.
