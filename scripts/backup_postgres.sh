#!/usr/bin/env bash
# Automated PostgreSQL backup with gzip integrity verification, SHA-256 checksum,
# retention pruning, and --dry-run safety mode.

set -euo pipefail
umask 077

DRY_RUN=false
if [[ "${1:-}" == "--dry-run" ]]; then
  DRY_RUN=true
fi

# Load .env if present
if [[ -f ".env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source ".env"
  set +a
fi

POSTGRES_USER="${POSTGRES_USER:-ops_admin}"
POSTGRES_DB="${POSTGRES_DB:-ops_platform}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
ARCHIVE_PATH="${BACKUP_DIR}/${POSTGRES_DB}_${TIMESTAMP}.sql.gz"
CHECKSUM_PATH="${ARCHIVE_PATH}.sha256"

echo "[INFO] Target DB: ${POSTGRES_DB} | Backup Dir: ${BACKUP_DIR} | Retention: ${RETENTION_DAYS}d"

if [[ "${DRY_RUN}" == "true" ]]; then
  echo "[DRY-RUN] Would create ${ARCHIVE_PATH}, verify gzip + sha256, and prune backups older than ${RETENTION_DAYS} days."
  exit 0
fi

mkdir -p "${BACKUP_DIR}"

echo "[INFO] Dumping PostgreSQL database from running container..."
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists | gzip -9 > "${ARCHIVE_PATH}"

echo "[INFO] Verifying gzip archive integrity..."
gzip -t "${ARCHIVE_PATH}"

echo "[INFO] Generating SHA-256 checksum..."
sha256sum "${ARCHIVE_PATH}" > "${CHECKSUM_PATH}"

echo "[INFO] Pruning backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -type f \( -name "${POSTGRES_DB}_*.sql.gz" -o -name "${POSTGRES_DB}_*.sha256" \) -mtime +"${RETENTION_DAYS}" -delete

echo "[OK] Backup complete: ${ARCHIVE_PATH}"
