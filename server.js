const fs = require('node:fs');
const path = require('node:path');
const DATA_PATH = path.join(__dirname, 'data', 'service-usage.json');
const records = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));

function normalize(input) {
  const seen = new Set();
  const rows = [];
  let duplicateCount = 0;
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const row = { ...raw, service: String(raw.service || '').trim().toLowerCase() };
    const key = `${row.date}|${row.service}|${row.region}`;
    if (seen.has(key)) { duplicateCount++; continue; }
    seen.add(key);
    for (const field of ['requests', 'errors', 'p95_ms', 'cost_usd']) {
      if (row[field] !== null && (!Number.isFinite(row[field]) || row[field] < 0)) row[field] = null;
    }
    rows.push(row);
  }
  return { rows, duplicateCount };
}
const cleaned = normalize(records);
const allRows = cleaned.rows;
const dates = allRows.map(r => r.date).filter(Boolean).sort();
const services = [...new Set(allRows.map(r => r.service).filter(Boolean))].sort();
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };

function apiHandler(req, res, next) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/api/usage') {
    const service = (url.searchParams.get('service') || '').toLowerCase();
    const from = url.searchParams.get('from') || '';
    const to = url.searchParams.get('to') || '';
    const search = (url.searchParams.get('search') || '').toLowerCase();
    const rows = allRows.filter(r => (!service || service === 'all' || r.service === service) && (!from || r.date >= from) && (!to || r.date <= to) && (!search || `${r.service} ${r.region}`.includes(search))).sort((a,b) => a.date.localeCompare(b.date) || a.service.localeCompare(b.service));
    return json(res, 200, { rows, services, minDate: dates[0], maxDate: dates.at(-1), dataQuality: { duplicateRowsRemoved: cleaned.duplicateCount, invalidValuesSetToNull: allRows.reduce((n,r) => n + ['requests','errors','p95_ms','cost_usd'].filter(k => r[k] === null).length, 0) } });
  }
  if (url.pathname === '/api/health') return json(res, 200, { ok: true });
  return next();
}

module.exports = { apiHandler, normalize };
