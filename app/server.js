'use strict';

const express = require('express');
const { Pool } = require('pg');
const client = require('prom-client');
const { validateEventPayload } = require('./lib/validators');

const PORT = Number(process.env.PORT || 4000);
const DATABASE_URL = process.env.DATABASE_URL || 'postgres://ops_admin:change_me_strong_password_here@localhost:5432/ops_platform';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

// PostgreSQL connection pool
const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 3000
});

// Prometheus metrics registry
const register = new client.Registry();
client.collectDefaultMetrics({ register, prefix: 'aegis_api_' });

const httpRequestsTotal = new client.Counter({
  name: 'aegis_http_requests_total',
  help: 'Total HTTP requests handled by the API',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register]
});

const httpRequestDuration = new client.Histogram({
  name: 'aegis_http_request_duration_seconds',
  help: 'HTTP request latency in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2],
  registers: [register]
});

// Structured JSON logging & metrics middleware
app.use((req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationSec = Number(process.hrtime.bigint() - start) / 1e9;
    const routePath = req.route ? req.route.path : req.path;
    const labels = {
      method: req.method,
      route: routePath,
      status_code: String(res.statusCode)
    };
    httpRequestsTotal.inc(labels);
    httpRequestDuration.observe(labels, durationSec);

    if (req.path !== '/metrics') {
      console.log(JSON.stringify({
        ts: new Date().toISOString(),
        level: res.statusCode >= 500 ? 'error' : 'info',
        method: req.method,
        path: req.path,
        status: res.statusCode,
        duration_ms: Number((durationSec * 1000).toFixed(2))
      }));
    }
  });
  next();
});

// Liveness endpoint
app.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', uptime_seconds: Math.round(process.uptime()) });
});

// Readiness endpoint (verifies live PostgreSQL connectivity)
app.get('/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.status(200).json({ status: 'ready', database: 'connected' });
  } catch (err) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'db_readiness_failed', error: err.message }));
    res.status(503).json({ status: 'degraded', database: 'disconnected' });
  }
});

// Prometheus scrape endpoint (blocked at public Nginx layer, reachable internally)
app.get('/metrics', async (_req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// List recent operational events (parameterized query)
app.get('/api/events', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  try {
    const result = await pool.query(
      'SELECT id, service, severity, message, created_at FROM platform_events ORDER BY created_at DESC LIMIT $1',
      [limit]
    );
    res.status(200).json({ count: result.rowCount, events: result.rows });
  } catch (err) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'fetch_events_failed', error: err.message }));
    res.status(500).json({ error: 'Database query failed' });
  }
});

// Ingest a new operational/security event
app.post('/api/events', async (req, res) => {
  const check = validateEventPayload(req.body);
  if (!check.valid) {
    return res.status(400).json({ error: check.error });
  }

  try {
    const { service, severity, message } = check.data;
    const result = await pool.query(
      'INSERT INTO platform_events (service, severity, message) VALUES ($1, $2, $3) RETURNING id, service, severity, message, created_at',
      [service, severity, message]
    );
    res.status(201).json({ event: result.rows[0] });
  } catch (err) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', msg: 'insert_event_failed', error: err.message }));
    res.status(500).json({ error: 'Failed to store event' });
  }
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', msg: 'server_started', port: PORT }));
});

// Graceful shutdown for systemd / Docker stop
async function shutdown(signal) {
  console.log(JSON.stringify({ ts: new Date().toISOString(), level: 'info', msg: 'shutdown_initiated', signal }));
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
