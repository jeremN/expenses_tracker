#!/usr/bin/env bash
# Copy all data from the v1 D1 database into the new (empty) v2 database.
#
# Read-only on v1: it only exports. Writes only to the v2 database, and only
# when every app table there is empty, so it can't merge into live data.
#
# Usage (from apps/web, logged in with `wrangler login` or CLOUDFLARE_API_TOKEN set):
#   ./scripts/copy-v1-data.sh
# Options (env):
#   V1_DB    v1 database name           (default: expenses-tracker-db)
#   V2_DB    v2 database name           (default: expenses-tracker-v2-db)
#   OUT_DIR  where backups are written  (default: ./backups, gitignored)
set -euo pipefail

V1_DB="${V1_DB:-expenses-tracker-db}"
V2_DB="${V2_DB:-expenses-tracker-v2-db}"
OUT_DIR="${OUT_DIR:-./backups}"
[ "$V1_DB" = "$V2_DB" ] && { echo "V1_DB and V2_DB must differ" >&2; exit 1; }

# App tables in dependency order (parents first). Migration bookkeeping
# (d1_migrations, __alchemy_migrations) and sqlite internals are not copied.
TABLES=(categories recurring_rules transactions investment_snapshots budgets bank_imports
        accounts holdings net_worth_snapshots account_valuations asset_transfers)

stamp="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT_DIR"
full="$OUT_DIR/v1-full-$stamp.sql"
data="$OUT_DIR/v1-data-$stamp.sql"
wr() { npx wrangler "$@"; }

count() { # count <db> <table> -> row count
  wr d1 execute "$1" --remote --json --command "SELECT COUNT(*) AS n FROM $2" 2>/dev/null \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s)[0].results[0].n))'
}

echo "1/5 Full backup of $V1_DB -> $full"
wr d1 export "$V1_DB" --remote --output "$full"

echo "2/5 Data-only export of $V1_DB -> $data"
table_args=(); for t in "${TABLES[@]}"; do table_args+=(--table "$t"); done
wr d1 export "$V1_DB" --remote --no-schema "${table_args[@]}" --output "$data"

echo "3/5 Checking $V2_DB is empty"
for t in "${TABLES[@]}"; do
  n="$(count "$V2_DB" "$t")"
  if [ "$n" != "0" ]; then echo "  $t already has $n rows in $V2_DB; refusing to import." >&2; exit 1; fi
done

echo "4/5 Importing into $V2_DB"
wr d1 execute "$V2_DB" --remote --file "$data" --yes

echo "5/5 Comparing row counts"
ok=1
for t in "${TABLES[@]}"; do
  a="$(count "$V1_DB" "$t")"; b="$(count "$V2_DB" "$t")"
  printf '  %-22s v1=%-6s v2=%-6s %s\n' "$t" "$a" "$b" "$([ "$a" = "$b" ] && echo ok || echo MISMATCH)"
  [ "$a" = "$b" ] || ok=0
done
[ "$ok" = 1 ] && echo "Done. Backups kept in $OUT_DIR." || { echo "Row counts differ; see above." >&2; exit 1; }
