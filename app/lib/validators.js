'use strict';

const ALLOWED_SEVERITIES = new Set(['info', 'warn', 'error', 'critical']);

function validateEventPayload(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const service = typeof body.service === 'string' ? body.service.trim() : '';
  const severity = typeof body.severity === 'string' ? body.severity.trim().toLowerCase() : 'info';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (!service || service.length > 64 || !/^[a-zA-Z0-9._-]+$/.test(service)) {
    return { valid: false, error: 'Field "service" must be 1-64 alphanumeric/._- characters.' };
  }
  if (!ALLOWED_SEVERITIES.has(severity)) {
    return { valid: false, error: 'Field "severity" must be one of: info, warn, error, critical.' };
  }
  if (!message || message.length > 500) {
    return { valid: false, error: 'Field "message" must be 1-500 characters.' };
  }

  return { valid: true, data: { service, severity, message } };
}

module.exports = { validateEventPayload, ALLOWED_SEVERITIES };
