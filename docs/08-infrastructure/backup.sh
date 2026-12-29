#!/usr/bin/env bash
# Daily extra copy, besides the point-in-time recovery of the managed database.
# Needs: DATABASE_URL, AGE_RECIPIENT, BACKUP_BUCKET, AWS credentials that can write but not delete.
set -euo pipefail
umask 077
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
pg_dump --format=custom --no-owner --dbname="$DATABASE_URL" | age -r "$AGE_RECIPIENT" > "$work/db.dump.age"
test "$(stat -c %s "$work/db.dump.age")" -gt 10000
aws s3 cp "$work/db.dump.age" "s3://${BACKUP_BUCKET}/daily/${stamp}.dump.age" --only-show-errors
echo "backup ${stamp} done"
