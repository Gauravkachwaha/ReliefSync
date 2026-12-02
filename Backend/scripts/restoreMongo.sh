#!/usr/bin/env bash
# Restores an archive made by backupMongo.sh.
#
#   MONGO_URL=... ./scripts/restoreMongo.sh <archive.gz> --confirm [--drop]
#
# Restoring overwrites data, so --confirm is mandatory. --drop removes each
# collection before restoring it (a clean restore); without it, existing
# documents with the same _id are left untouched.
set -euo pipefail

usage() {
  echo "Usage: MONGO_URL=... $0 <archive.gz> --confirm [--drop]" >&2
  exit 1
}

archive="${1:-}"
[[ -n "$archive" ]] || usage
shift

confirm=false
drop=false
for arg in "$@"; do
  case "$arg" in
    --confirm) confirm=true ;;
    --drop) drop=true ;;
    *) usage ;;
  esac
done

if [[ "$confirm" != true ]]; then
  echo "Refusing to restore without --confirm (this modifies the target database)." >&2
  exit 1
fi

if [[ -z "${MONGO_URL:-}" ]]; then
  echo "MONGO_URL is required" >&2
  exit 1
fi

if [[ ! -f "$archive" ]]; then
  echo "Archive not found: $archive" >&2
  exit 1
fi

if ! command -v mongorestore >/dev/null 2>&1; then
  echo "mongorestore not found. Install the MongoDB Database Tools first." >&2
  exit 1
fi

args=(--uri="$MONGO_URL" --archive="$archive" --gzip --quiet)
[[ "$drop" == true ]] && args+=(--drop)

mongorestore "${args[@]}"
echo "Restore complete from: $archive"
