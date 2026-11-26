'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEventPayload } = require('../lib/validators');

test('accepts valid operational event payload', () => {
  const res = validateEventPayload({
    service: 'nginx-proxy',
    severity: 'warn',
    message: 'Upstream latency exceeded 250ms'
  });
  assert.equal(res.valid, true);
  assert.equal(res.data.service, 'nginx-proxy');
  assert.equal(res.data.severity, 'warn');
});

test('rejects invalid severity value', () => {
  const res = validateEventPayload({
    service: 'postgres',
    severity: 'urgent',
    message: 'Disk 90% full'
  });
  assert.equal(res.valid, false);
});

test('rejects unsafe service characters', () => {
  const res = validateEventPayload({
    service: 'api; DROP TABLE platform_events;--',
    severity: 'error',
    message: 'Attempted injection'
  });
  assert.equal(res.valid, false);
});
