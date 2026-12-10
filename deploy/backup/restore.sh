#!/bin/sh
# Restore one backup into the database PG* points at. Used for the monthly drill
# (restore production's latest backup into staging). Needs the age private key.
#   restore.sh <backup-name>/<file> /path/to/age-key.txt
set -euo pipefail

source_path="$1"
key_file="$2"
file="/tmp/$(basename "$source_path")"

rclone copyto "r2:${R2_BUCKET}/${source_path}" "$file"
age --decrypt --identity "$key_file" "$file" | pg_restore --clean --if-exists --no-owner --dbname "$PGDATABASE"
rm -f "$file"

echo "{\"event\":\"backup.restored\",\"file\":\"$(basename "$source_path")\"}"
