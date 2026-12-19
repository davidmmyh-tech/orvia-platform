#!/bin/sh
# Dump, encrypt with age (public key only on the server), upload to R2, prune after 30 days.
# Env (backup.env): PGHOST PGUSER PGPASSWORD PGDATABASE AGE_RECIPIENT R2_BUCKET
#                   RCLONE_CONFIG_R2_* (see deploy/env/backup.env.example), BACKUP_NAME.
set -euo pipefail

stamp=$(date -u +%Y%m%dT%H%M%SZ)
file="/tmp/orvistra-${BACKUP_NAME}-${stamp}.dump.age"

pg_dump --format=custom --no-owner | age --recipient "$AGE_RECIPIENT" > "$file"
rclone copyto "$file" "r2:${R2_BUCKET}/${BACKUP_NAME}/$(basename "$file")"
rclone delete --min-age 30d "r2:${R2_BUCKET}/${BACKUP_NAME}/"
rm -f "$file"

echo "{\"event\":\"backup.completed\",\"name\":\"${BACKUP_NAME}\",\"file\":\"$(basename "$file")\"}"
