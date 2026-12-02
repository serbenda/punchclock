#!/usr/bin/env bash
# Runs the database rules test against an empty Postgres.
# Usage: PGHOST=... PGUSER=postgres tests/sql/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
files=(tests/sql/supabase_stub.sql supabase/migrations/*.sql tests/sql/rules.sql tests/sql/admin.sql tests/sql/representatives.sql tests/sql/signup.sql tests/sql/review.sql tests/sql/kiosk_offline.sql tests/sql/exports.sql tests/sql/retention.sql)
args=()
for f in "${files[@]}"; do args+=(-f "$f"); done
psql -q -v ON_ERROR_STOP=1 "${args[@]}"
