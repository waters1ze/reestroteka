#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER="${PG_CONTAINER:-reestroteka-postgres}"
PG_USER="${POSTGRES_USER:-reestroteka}"
PG_DB="${POSTGRES_DB:-reestroteka}"

mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%d_%H%M%S)"
OUT="$BACKUP_DIR/reestroteka_${STAMP}.sql.gz"

echo "[backup] Dumping database '$PG_DB' from container '$CONTAINER'..."
docker exec -t "$CONTAINER" pg_dump -U "$PG_USER" "$PG_DB" | gzip > "$OUT"

echo "[backup] Removing backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f -name 'reestroteka_*.sql.gz' -mtime "+$RETENTION_DAYS" -delete

echo "[backup] Saved: $OUT"
