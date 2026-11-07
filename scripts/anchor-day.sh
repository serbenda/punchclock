#!/usr/bin/env bash
# Gets an RFC 3161 timestamp for the current head of every hash chain.
#
# The timestamp token, signed by an external Time Stamping Authority, proves
# that the chain already looked exactly like this at that moment. Not even a
# database administrator can later rebuild the history without it showing.
# For legal weight in Spain use a *qualified* TSA (eIDAS) from the trusted list.
#
# Usage: DATABASE_URL=... TSA_URL=https://... scripts/anchor-day.sh [output-dir]
set -euo pipefail

: "${DATABASE_URL:?Set DATABASE_URL to a read-only connection string}"
: "${TSA_URL:?Set TSA_URL to the Time Stamping Authority endpoint}"
day="$(TZ=Europe/Madrid date +%Y-%m-%d)"
out="${1:-anchors/${day}}"
mkdir -p "$out"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q -At -F ' ' -c "
  select 'punches', company_id, seq, hash from (
    select distinct on (company_id) company_id, seq, hash from public.punches order by company_id, seq desc) p
  union all
  select 'corrections', company_id, seq, hash from (
    select distinct on (company_id) company_id, seq, hash from public.correction_actions order by company_id, seq desc) c
  order by 1, 2" > "${out}/heads.txt"

openssl ts -query -data "${out}/heads.txt" -sha256 -cert -out "${out}/request.tsq"
curl --fail --silent --show-error -H 'Content-Type: application/timestamp-query' \
  --data-binary "@${out}/request.tsq" "$TSA_URL" -o "${out}/response.tsr"
openssl ts -reply -in "${out}/response.tsr" -text > "${out}/response.txt"
grep -q 'Status: Granted' "${out}/response.txt"
echo "Anchored chain heads for ${day} in ${out}"
