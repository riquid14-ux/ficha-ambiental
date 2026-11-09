#!/usr/bin/env bash
set -Eeuo pipefail
# LOCAL LAB ONLY. Does not read DATABASE_URL or connect to any network service.
HERE=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
ROOT=$(cd "$HERE/../../.." && pwd)
EVIDENCE=${EVIDENCE_DIR:-/home/ubuntu/north-start-it/evidence}
mkdir -p "$EVIDENCE"
command -v mariadbd >/dev/null
command -v mariadb-install-db >/dev/null
command -v mariadb >/dev/null
LAB=$(mktemp -d /tmp/northstart-mariadb-02.XXXXXX)
PID=''
cleanup() {
  if [[ -n "$PID" ]] && kill -0 "$PID" 2>/dev/null; then kill "$PID"; wait "$PID" || true; fi
  [[ ! -f "$LAB/server.log" ]] || cp "$LAB/server.log" "$EVIDENCE/02-mariadb-server.log"
  rm -rf "$LAB"
}
trap cleanup EXIT
exec > >(tee "$EVIDENCE/02-mariadb-import.log") 2>&1
printf 'Local isolated fresh-start drill: %s\n' "$(date -u +%FT%TZ)"
mariadbd --version
mariadb-install-db --no-defaults --datadir="$LAB/data" --auth-root-authentication-method=normal --skip-test-db > "$EVIDENCE/02-mariadb-init.log" 2>&1
mariadbd --no-defaults --datadir="$LAB/data" --socket="$LAB/mariadb.sock" --pid-file="$LAB/mariadb.pid" --skip-networking --log-error="$LAB/server.log" --innodb-buffer-pool-size=64M --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci &
PID=$!
ready=false
for _ in {1..60}; do
  if mariadb --no-defaults --socket="$LAB/mariadb.sock" -u root -e 'SELECT 1' >/dev/null 2>&1; then ready=true; break; fi
  kill -0 "$PID" 2>/dev/null || { cat "$LAB/server.log"; exit 1; }
  sleep .25
done
$ready || { echo 'Local server readiness timeout'; exit 1; }
SQL=(mariadb --no-defaults --default-character-set=utf8mb4 --socket="$LAB/mariadb.sock" -u root --batch)
"${SQL[@]}" -e "SELECT VERSION(); SHOW VARIABLES LIKE 'skip_networking'; CREATE DATABASE pga_manual CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; CREATE DATABASE pga_node CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
cd "$ROOT"
node handover/database-fresh-start/validate-baseline.mjs
echo 'Command: mariadb --no-defaults --socket=<isolated> -u root pga_manual < baseline.sql'
"${SQL[@]}" pga_manual < "$HERE/0000_stand_schema_baseline.sql"
echo 'Raw SQL import exit=0'
"${SQL[@]}" -e "SELECT TABLE_SCHEMA,COUNT(*) tables_count,SUM(ENGINE='InnoDB') innodb_count,SUM(TABLE_COLLATION='utf8mb4_unicode_ci') collation_count FROM information_schema.TABLES WHERE TABLE_SCHEMA='pga_manual' GROUP BY TABLE_SCHEMA; SELECT COUNT(*) primary_keys FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='pga_manual' AND CONSTRAINT_TYPE='PRIMARY KEY'; SELECT COUNT(*) foreign_keys FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='pga_manual' AND CONSTRAINT_TYPE='FOREIGN KEY'; SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA='pga_manual' ORDER BY TABLE_NAME; SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA='pga_manual' AND COLUMN_NAME='id' AND TABLE_NAME IN ('user_feedback','kpi_metrics','kpi_submissions','kpi_values','kpi_submission_changes','kpi_targets'); SHOW CREATE TABLE pga_manual.standards_training_progress;"
export DATABASE_SOCKET="$LAB/mariadb.sock" DATABASE_NAME=pga_node DATABASE_USER=root DATABASE_PASSWORD=''
unset DATABASE_URL
node handover/database-fresh-start/apply-baseline.mjs
[[ $("${SQL[@]}" --skip-column-names -e "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA='pga_node'") == 0 ]]
node handover/database-fresh-start/apply-baseline.mjs --apply
if node handover/database-fresh-start/apply-baseline.mjs --apply; then echo 'FAIL: second application unexpectedly accepted'; exit 1; else echo 'PASS: nonempty DB refused'; fi
"${SQL[@]}" -e "SELECT COUNT(*) total_tables FROM information_schema.TABLES WHERE TABLE_SCHEMA='pga_node'; SELECT COUNT(*) primary_keys FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA='pga_node' AND CONSTRAINT_TYPE='PRIMARY KEY'; SELECT hash,created_at FROM pga_node.__drizzle_migrations;"
DATABASE_NAME=pga_manual node --input-type=module - <<'JS'
import mysql from 'mysql2/promise';
import { connectionOptions, verifyInstalledBaseline } from './handover/database-fresh-start/apply-baseline.mjs';
import { validateBaseline } from './handover/database-fresh-start/validate-baseline.mjs';
const conn=await mysql.createConnection(connectionOptions());
try { console.log('Raw SQL verification:', JSON.stringify(await verifyInstalledBaseline(conn,validateBaseline()))); }
finally { await conn.end(); }
JS
echo 'PASS: isolated MariaDB10.11 raw import, offline production installer, preflight, PK/engine/collation and nonempty refusal. No Dev DB contacted.'
