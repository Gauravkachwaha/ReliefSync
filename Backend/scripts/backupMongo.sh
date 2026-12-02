#!/usr/bin/env bash
# Creates a compressed MongoDB archive with mongodump.
#
#   MONGO_URL=... ./scripts/backupMongo.sh [output-dir]
#
# Env:
#   MONGO_URL              required; the connection string is never printed.
#   BACKUP_DIR             output directory (default ./backups, or the first argument).
#   BACKUP_RETENTION_DAYS  delete archives older than this many days (default 14, 0 = keep all).
set -euo pipefail

if [[ -z "${MONGO_URL:-}" ]]; then
  echo "MONGO_URL is required" >&2
  exit 1
fi

if ! command -v mongodump >/dev/null 2>&1; then
  echo "mongodump not found. Install the MongoDB Database Tools first." >&2
  exit 1
fi

out_dir="${1:-${BACKUP_DIR:-./backups}}"
retention="${BACKUP_RETENTION_DAYS:-14}"

if ! [[ "$retention" =~ ^[0-9]+$ ]]; then
  echo "BACKUP_RETENTION_DAYS must be a non-negative integer" >&2
  exit 1
fi

mkdir -p "$out_dir"
archive="$out_dir/reliefsync-$(date -u +%Y%m%dT%H%M%SZ).archive.gz"

# Write to a temp name so a failed dump never leaves a file that looks valid.
mongodump --uri="$MONGO_URL" --archive="$archive.partial" --gzip --quiet
mv "$archive.partial" "$archive"
echo "Backup written: $archive"

if [[ "$retention" -gt 0 ]]; then
  find "$out_dir" -maxdepth 1 -name 'reliefsync-*.archive.gz' -type f -mtime "+$retention" -print -delete \
    | sed 's/^/Pruned old backup: /'
fi
