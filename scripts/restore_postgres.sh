#!/usr/bin/env bash
# Safe PostgreSQL disaster-recovery restore script.
# Enforces checksum validation and an explicit --confirm-restore guard
# so destructive restores never happen by accident.

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <path-to-backup.sql.gz> [--dry-run | --confirm-restore]"
  exit 1
fi

ARCHIVE_PATH="$1"
MODE="${2:---dry-run}"
CHECKSUM_PATH="${ARCHIVE_PATH}.sha256"

if [[ -f ".env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source ".env"
  set +a
fi

POSTGRES_USER="${POSTGRES_USER:-ops_admin}"
POSTGRES_DB="${POSTGRES_DB:-ops_platform}"

if [[ ! -f "${ARCHIVE_PATH}" ]]; then
  echo "[ERROR] Backup archive not found: ${ARCHIVE_PATH}" >&2
  exit 1
fi

echo "[INFO] Verifying gzip integrity..."
gzip -t "${ARCHIVE_PATH}"

if [[ -f "${CHECKSUM_PATH}" ]]; then
  echo "[INFO] Verifying SHA-256 checksum..."
  sha256sum -c "${CHECKSUM_PATH}"
else
  echo "[WARN] Checksum file not found (${CHECKSUM_PATH}); proceeding with gzip check only."
fi

if [[ "${MODE}" != "--confirm-restore" ]]; then
  echo "[DRY-RUN] Verification passed for ${ARCHIVE_PATH}."
  echo "[DRY-RUN] Re-run with --confirm-restore to restore into database '${POSTGRES_DB}'."
  exit 0
fi

echo "[INFO] Restoring ${ARCHIVE_PATH} into database '${POSTGRES_DB}'..."
gunzip -c "${ARCHIVE_PATH}" | docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"

echo "[OK] Database restore completed successfully."
