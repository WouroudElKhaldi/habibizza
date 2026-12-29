#!/usr/bin/env bash
# Restores into an EMPTY database. Usage: restore.sh <stamp>
# Needs: RESTORE_DATABASE_URL, AGE_KEY_FILE, BACKUP_BUCKET
set -euo pipefail
umask 077
stamp="${1:?usage: restore.sh <stamp>}"
tables="$(psql "$RESTORE_DATABASE_URL" -Atc "select count(*) from information_schema.tables where table_schema='public'")"
if [ "$tables" != "0" ]; then echo "Target database is not empty. Stopped." >&2; exit 1; fi
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
aws s3 cp "s3://${BACKUP_BUCKET}/daily/${stamp}.dump.age" "$work/db.dump.age" --only-show-errors
age -d -i "$AGE_KEY_FILE" -o "$work/db.dump" "$work/db.dump.age"
pg_restore --exit-on-error --single-transaction --no-owner --dbname="$RESTORE_DATABASE_URL" "$work/db.dump"
psql "$RESTORE_DATABASE_URL" -c "select count(*) as orders, max(created_at) as newest from orders"
