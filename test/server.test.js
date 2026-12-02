const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { apiHandler, normalize } = require('../server');

function callApi(url) {
  let status;
  let payload;
  const req = { url, headers: { host: 'localhost' } };
  const res = {
    writeHead(code) { status = code; },
    end(body) { payload = JSON.parse(body); },
  };
  let nextCalled = false;
  apiHandler(req, res, () => { nextCalled = true; });
  return { status, payload, nextCalled };
}

test('normalizes service names and removes duplicate readings', () => {
  const record = { date: '2026-10-01', service: ' Payments-API ', region: 'ap-south-1', requests: 10, errors: 1, p95_ms: 20, cost_usd: 2 };
  const result = normalize([record, { ...record, service: 'payments-api' }]);

  assert.equal(result.duplicateCount, 1);
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].service, 'payments-api');
});

test('sets negative and non-finite metrics to null and keeps missing values null', () => {
  const result = normalize([{ date: '2026-10-01', service: 'example', region: 'region-1', requests: -1, errors: Infinity, p95_ms: null, cost_usd: 2 }]);

  assert.deepEqual(result.rows[0], { date: '2026-10-01', service: 'example', region: 'region-1', requests: null, errors: null, p95_ms: null, cost_usd: 2 });
});

test('API service list contains only names present in the supplied dataset', () => {
  const inputPath = path.join(__dirname, '..', 'data', 'service-usage.json');
  const input = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const expected = [...new Set(input.map(row => row.service.trim().toLowerCase()))].sort();
  const response = callApi('/api/usage');

  assert.equal(response.status, 200);
  assert.deepEqual(response.payload.services, expected);
  assert.ok(response.payload.rows.every(row => expected.includes(row.service)));
});

test('unknown service filter returns no rows', () => {
  const response = callApi('/api/usage?service=not-in-the-provided-data');

  assert.equal(response.status, 200);
  assert.deepEqual(response.payload.rows, []);
});

test('date and service filters are applied to the supplied records', () => {
  const response = callApi('/api/usage?service=payments-api&from=2026-10-10&to=2026-10-12');

  assert.equal(response.status, 200);
  assert.ok(response.payload.rows.length > 0);
  assert.ok(response.payload.rows.every(row => row.service === 'payments-api' && row.date >= '2026-10-10' && row.date <= '2026-10-12'));
});
