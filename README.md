# Aegis Ops Platform — Self-Hosted Container, Monitoring & DR Stack

A production-style, self-hosted infrastructure stack demonstrating day-to-day **DevOps & Platform Engineering** practices: reverse proxying with **Nginx**, a non-root containerized **Node.js + PostgreSQL** service, **Prometheus & Grafana** observability with alert rules, **systemd** service management, defensive **Bash backup/restore** scripts, and dual **GitHub Actions + GitLab CI** pipelines with **Trivy** scanning.

---

## Architecture

```text
                    +---------------------+
  Client :8080 ---> | Nginx Reverse Proxy |  (Rate limiting, security headers, blocks public /metrics)
                    +----------+----------+
                               | frontend_net
                    +----------v----------+
                    |   Node.js REST API  |  (Non-root Alpine, /health, /ready, /metrics, JSON logs)
                    +----+-----------+----+
                         |           | backend_net (isolated from public ingress)
             +-----------v--+     +--v------------+     +-----------------+
             | PostgreSQL 16|     |  Prometheus   | --> |     Grafana     |
             | (Named Vol.) |     | :9090 + Alerts|     | :3000 Dashboard |
             +--------------+     +---------------+     +-----------------+
```

---

## Quick Start (Local / Linux Server)

```bash
# 1. Create environment configuration
cp .env.example .env

# 2. Validate Docker Compose configuration before starting
docker compose config

# 3. Build and start the full stack
docker compose up -d --build

# 4. Verify container health
docker compose ps
```

### Verify Endpoints

```bash
# Nginx health
curl -i http://localhost:8080/nginx-health

# API liveness & PostgreSQL readiness
curl -i http://localhost:8080/health
curl -i http://localhost:8080/ready

# Verify public /metrics is blocked by Nginx (expect 403 Forbidden)
curl -i http://localhost:8080/metrics

# Test PostgreSQL persistence via API
curl -X POST http://localhost:8080/api/events \
  -H "Content-Type: application/json" \
  -d '{"service":"platform-check","severity":"info","message":"Initial smoke test passed"}'

curl http://localhost:8080/api/events
```

* **Prometheus UI:** `http://127.0.0.1:9090` (bound to localhost only)
* **Grafana UI:** `http://127.0.0.1:3000` (auto-provisioned Prometheus datasource + *Aegis Platform Operations Overview* dashboard)

---

## Backup, Restore & Disaster Recovery Runbook

All operational scripts enforce `set -euo pipefail`, strict permissions (`umask 077`), integrity checks, and a `--dry-run` mode so nothing destructive executes unintentionally.

```bash
# Preview backup without modifying disk
bash scripts/backup_postgres.sh --dry-run

# Run verified backup (pg_dump -> gzip -> gzip -t -> sha256sum -> 7-day retention prune)
bash scripts/backup_postgres.sh

# Dry-run restore verification (validates gzip & SHA-256 checksum first)
bash scripts/restore_postgres.sh backups/<backup_file>.sql.gz --dry-run

# Execute confirmed restore
bash scripts/restore_postgres.sh backups/<backup_file>.sql.gz --confirm-restore
```

---

## Linux Server Administration (`systemd` & `journalctl`)

To run this stack as a managed Linux service on an Ubuntu/Debian VM or homelab host:

```bash
sudo mkdir -p /opt/aegis-ops-platform
sudo cp -r . /opt/aegis-ops-platform
sudo cp systemd/aegis-ops-platform.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now aegis-ops-platform.service

# Operational triage & logs
systemctl status aegis-ops-platform.service
journalctl -u aegis-ops-platform.service -n 50 --no-pager
bash scripts/server_healthcheck.sh
```

---

## CI/CD Pipelines Included

* **GitHub Actions (`.github/workflows/ci-cd.yml`):** `docker compose config` validation, `shellcheck` Bash linting, Node.js unit tests, Docker image build, and Trivy vulnerability scan.
* **GitLab CI (`.gitlab-ci.yml`):** Multi-stage `validate -> test -> build -> security -> deploy` pipeline with a manual approval gate (`when: manual`) for production deployments.
