CREATE TABLE IF NOT EXISTS platform_events (
  id SERIAL PRIMARY KEY,
  service VARCHAR(64) NOT NULL,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('info', 'warn', 'error', 'critical')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_events_created_at
  ON platform_events (created_at DESC);

INSERT INTO platform_events (service, severity, message)
VALUES
  ('bootstrap', 'info', 'PostgreSQL schema initialized cleanly'),
  ('nginx-proxy', 'info', 'Reverse proxy and Prometheus scrape endpoints configured')
ON CONFLICT DO NOTHING;
