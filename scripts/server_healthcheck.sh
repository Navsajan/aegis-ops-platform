#!/usr/bin/env bash
# Read-only Linux host & Docker container health triage script.
# Safe to run on staging/production servers for quick operational diagnostics.

set -euo pipefail

SERVICE_NAME="${1:-aegis-ops-platform.service}"

echo "============================================================"
echo "  Linux & Platform Diagnostics - $(hostname) ($(date -u))"
echo "============================================================"

echo -e "\n--- 1. Uptime & Load Average ---"
uptime

echo -e "\n--- 2. Memory Usage (MB) ---"
free -m

echo -e "\n--- 3. Disk Usage (Root & Var) ---"
df -h / /var 2>/dev/null || df -h

echo -e "\n--- 4. Listening TCP Ports ---"
if command -v ss >/dev/null 2>&1; then
  ss -tuln | head -n 20
else
  echo "ss command not installed."
fi

echo -e "\n--- 5. Systemd Service & Recent Journalctl Errors ---"
if command -v systemctl >/dev/null 2>&1; then
  systemctl is-active "${SERVICE_NAME}" || true
  journalctl -u "${SERVICE_NAME}" -p err -n 10 --no-pager 2>/dev/null || echo "No journal entries or insufficient permissions."
else
  echo "systemd not active in this environment."
fi

echo -e "\n--- 6. Docker Compose Container Status ---"
if command -v docker >/dev/null 2>&1; then
  docker compose ps 2>/dev/null || docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
else
  echo "Docker CLI not found."
fi
