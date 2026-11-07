#!/usr/bin/env bash
# Exports one month of records to CSV files plus a SHA256SUMS manifest.
#
# Rows are selected by the moment they were *recorded* (Madrid time), so each
# monthly archive is complete and never needs to change: later corrections are
# new rows that land in a later month's archive.
#
# Usage: DATABASE_URL=postgres://archiver... scripts/archive-month.sh [YYYY-MM] [output-dir]
set -euo pipefail

month="${1:-$(TZ=Europe/Madrid date -d "$(TZ=Europe/Madrid date +%Y-%m-01) -1 month" +%Y-%m)}"
out="${2:-archive/${month}}"
: "${DATABASE_URL:?Set DATABASE_URL to a read-only connection string}"

if [[ ! "$month" =~ ^[0-9]{4}-[0-9]{2}$ ]]; then
  echo "Month must be YYYY-MM, got: $month" >&2
  exit 1
fi

mkdir -p "$out"
from="'${month}-01'::timestamp at time zone 'Europe/Madrid'"
to="(('${month}-01'::date + interval '1 month')::timestamp at time zone 'Europe/Madrid')"

export_table() {
  local table="$1" column="$2" order="$3"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c \
    "\copy (select * from public.${table} where ${column} >= ${from} and ${column} < ${to} order by ${order}) to '${out}/${table}.csv' with csv header"
}

export_table punches recorded_at "company_id, seq"
export_table correction_actions recorded_at "company_id, seq"
export_table absences recorded_at "recorded_at, id"
export_table summary_receipts acknowledged_at "acknowledged_at, id"
export_table access_log at "at, id"

# Head of each hash chain at the end of the month, to tie the archive to the chain.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -c "\copy (
  select 'punches' as ledger, company_id, max(seq) as last_seq,
         (array_agg(hash order by seq desc))[1] as last_hash
    from public.punches where recorded_at < ${to} group by company_id
  union all
  select 'corrections', company_id, max(seq), (array_agg(hash order by seq desc))[1]
    from public.correction_actions where recorded_at < ${to} group by company_id
) to '${out}/chain_heads.csv' with csv header"

(cd "$out" && sha256sum ./*.csv > SHA256SUMS)
echo "Archived ${month} to ${out}"
