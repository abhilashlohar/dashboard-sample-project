import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { Box, Button, Card, CardContent, Chip, CssBaseline, FormControl, InputLabel, List, ListItem, ListItemIcon, ListItemText, MenuItem, Paper, Select, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import dayjs from 'dayjs';

function createDashboardTheme(mode) {
  const dark = mode === 'dark';
  return createTheme({
    palette: { mode, primary: { main: dark ? '#83c6a6' : '#136c54' }, background: { default: dark ? '#101a17' : '#f7f8f5', paper: dark ? '#172521' : '#ffffff' }, text: { primary: dark ? '#e6eee9' : '#172523', secondary: dark ? '#a5b5ad' : '#7e8983' } },
    typography: { fontFamily: '"DM Sans", sans-serif', button: { textTransform: 'none', fontWeight: 500 } },
    shape: { borderRadius: 8 },
    components: {
      MuiCard: { styleOverrides: { root: { boxShadow: 'none', border: `1px solid ${dark ? '#2b4037' : '#e8ece8'}` } } },
      MuiPaper: { styleOverrides: { root: { boxShadow: 'none', backgroundImage: 'none' } } },
      MuiButton: { styleOverrides: { root: { borderRadius: 6, fontWeight: 600, transition: 'background-color 160ms ease, transform 160ms ease' } } },
    },
  });
}

const fmtInt = n => Math.round(n).toLocaleString('en-US');
const fmtMoney = n => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = s => new Date(`${s}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

function Metric({ title, value, note, icon, tone }) {
  return <Card component="article" className="metric" elevation={0}><CardContent className="metric-content"><Typography component="div" className="metric-head">{title}<Chip size="small" label={icon} className={`metric-icon ${tone}`} /></Typography><Typography component="strong" className="metric-value">{value}</Typography><Typography component="div" className="metric-foot">{note}</Typography></CardContent></Card>;
}

function TrendChart({ rows, dates }) {
  const byDate = new Map(dates.map(date => [date, { requests: 0, errors: 0 }]));
  rows.forEach(row => { const day = byDate.get(row.date); day.requests += row.requests || 0; day.errors += row.errors || 0; });
  const values = [...byDate.values()];
  const max = Math.max(1, ...values.map(day => day.requests));
  return <><div className="chart">{values.length ? values.map((day, index) => <div className="bar-group" key={dates[index]} style={{ '--bar-delay': `${Math.min(index, 25) * 14}ms` }} data-tip={`${fmtDate(dates[index])} · ${fmtInt(day.requests)} requests · ${fmtInt(day.errors)} errors`}><div className="bar req" style={{ height: `${Math.max(2, day.requests / max * 100)}%` }} /><div className="bar err" style={{ height: `${Math.max(2, day.errors / max * 100)}%` }} /></div>) : <div className="empty">No readings match these filters.</div>}</div><div className="chart-axis"><span>{dates.length ? fmtDate(dates[0]) : '—'}</span><span>{dates.length ? fmtDate(dates[Math.floor((dates.length - 1) / 2)]) : '—'}</span><span>{dates.length ? fmtDate(dates.at(-1)) : '—'}</span></div></>;
}

function Insights({ rows }) {
  const groups = new Map();
  rows.forEach(row => { if (!groups.has(row.service)) groups.set(row.service, []); groups.get(row.service).push(row); });
  const scored = [...groups].map(([name, readings]) => {
    const requests = readings.reduce((sum, row) => sum + (row.requests || 0), 0), errors = readings.reduce((sum, row) => sum + (row.errors || 0), 0);
    const latency = readings.filter(row => row.p95_ms !== null);
    return { name, rate: requests ? errors / requests : 0, latency: latency.length ? latency.reduce((sum, row) => sum + row.p95_ms, 0) / latency.length : 0, spend: readings.reduce((sum, row) => sum + (row.cost_usd || 0), 0) };
  }).sort((a, b) => b.rate - a.rate);
  const findings = [];
  if (scored.length) {
    findings.push({ title: `${scored[0].name} has the highest error rate`, body: `${(scored[0].rate * 100).toFixed(2)}% across the selected period. Review recent failures first.` });
    const slowest = [...scored].sort((a, b) => b.latency - a.latency)[0];
    if (slowest.name !== scored[0].name) findings.push({ title: `${slowest.name} is the slowest service`, body: `Mean daily p95 is ${Math.round(slowest.latency)} ms. Check for latency spikes.` });
    const topSpend = [...scored].sort((a, b) => b.spend - a.spend)[0];
    if (topSpend.name !== scored[0].name && topSpend.name !== slowest.name) findings.push({ title: `${topSpend.name} leads on spend`, body: `${fmtMoney(topSpend.spend)} accumulated in this date window.` });
  }
  return findings.length ? <List dense disablePadding className="insights">{findings.map(item => <ListItem disableGutters key={item.title} className="insight"><ListItemIcon className="insight-icon"><Chip size="small" label="!" className="insight-mark" /></ListItemIcon><ListItemText primary={<Typography component="b" className="insight-title">{item.title}</Typography>} secondary={<Typography component="p" className="insight-copy">{item.body}</Typography>} /></ListItem>)}</List> : <Box className="empty">No service readings to assess.</Box>;
}

function DailyTable({ rows }) {
  const latest = [...rows].sort((a, b) => b.date.localeCompare(a.date) || a.service.localeCompare(b.service)).slice(0, 100);
  return <TableContainer component={Paper} className="table-wrap"><Table size="small" aria-label="Daily service readings"><TableHead><TableRow>{['DATE', 'SERVICE', 'REGION', 'REQUESTS', 'ERROR RATE', 'P95 LATENCY', 'SPEND'].map(label => <TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead><TableBody>
    {latest.length ? latest.map(row => { const rate = row.requests ? row.errors / row.requests * 100 : null; return <TableRow key={`${row.date}-${row.service}-${row.region}`}><TableCell>{fmtDate(row.date)}</TableCell><TableCell>{row.service}</TableCell><TableCell><Chip size="small" variant="outlined" className="badge" label={row.region} /></TableCell><TableCell>{fmtInt(row.requests)}</TableCell><TableCell className={`rate ${rate > 1 ? 'high' : ''}`}>{rate === null ? '—' : `${rate.toFixed(2)}%`}</TableCell><TableCell>{row.p95_ms === null ? '—' : `${row.p95_ms} ms`}</TableCell><TableCell>{row.cost_usd === null ? '—' : fmtMoney(row.cost_usd)}</TableCell></TableRow>; }) : <TableRow><TableCell colSpan={7} className="empty">No readings match these filters.</TableCell></TableRow>}
  </TableBody></Table></TableContainer>;
}

function Dashboard({ mode, onToggleTheme }) {
  const [filters, setFilters] = useState({ service: 'all', from: '', to: '', search: '' });
  const [data, setData] = useState(null), [error, setError] = useState(''), [updatedAt, setUpdatedAt] = useState('—');
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams(Object.entries(filters).filter(([key, value]) => value && !(key === 'service' && value === 'all')));
      fetch(`/api/usage?${params}`, { signal: controller.signal }).then(response => { if (!response.ok) throw new Error('The usage API returned an error.'); return response.json(); })
        .then(result => { setData(result); setError(''); setUpdatedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })); })
        .catch(reason => { if (reason.name !== 'AbortError') setError(reason.message); });
    }, 120);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [filters]);
  const rows = data?.rows || [];
  const totals = useMemo(() => rows.reduce((acc, row) => { acc.requests += row.requests || 0; acc.errors += row.errors || 0; acc.spend += row.cost_usd || 0; if (row.p95_ms !== null) { acc.latency += row.p95_ms; acc.latencyCount++; } return acc; }, { requests: 0, errors: 0, spend: 0, latency: 0, latencyCount: 0 }), [rows]);
  const dates = [...new Set(rows.map(row => row.date))].sort();
  const update = (key, value) => setFilters(previous => ({ ...previous, [key]: value }));
  return <Box className={`app-root ${mode}`}><aside className="rail"><div className="brand">◒</div><div className="rail-icons"><span className="selected">▦</span><span>⌁</span><span>◷</span></div><div className="avatar">OL</div></aside>
    <main className="shell"><header className="top"><div className="crumb">OPERATIONS <span>/</span> SERVICE HEALTH</div><div className="top-actions"><Button className="theme-toggle" variant="outlined" size="small" onClick={onToggleTheme} aria-label={`Switch to ${mode === 'dark' ? 'light' : 'dark'} mode`} aria-pressed={mode === 'dark'}><span aria-hidden="true">{mode === 'dark' ? '☀' : '☾'}</span><span>{mode === 'dark' ? 'Light mode' : 'Dark mode'}</span></Button><div className="updated"><i /> LIVE DATA <span>{updatedAt}</span></div></div></header>
      <section className="intro"><div><div className="eyebrow">MONITORING / DAILY BRIEF</div><h1>Service pulse<span className="period">{dates.length ? `${fmtDate(dates[0])} — ${fmtDate(dates.at(-1))}` : 'No data'}</span></h1><p className="sub">A clear read on reliability, latency, and spend.</p></div><div className="date-badge"><span>REPORTING WINDOW</span><strong>30 days</strong></div></section>
      <section className="filters" aria-label="Filters"><FormControl size="small" className="filter-control service-filter"><InputLabel id="service-filter-label">SERVICE</InputLabel><Select labelId="service-filter-label" label="SERVICE" value={filters.service} onChange={event => update('service', event.target.value)}><MenuItem value="all">All services</MenuItem>{(data?.services || []).map(service => <MenuItem key={service} value={service}>{service}</MenuItem>)}</Select></FormControl>
        <DatePicker label="FROM" format="MMM D, YYYY" value={filters.from ? dayjs(filters.from) : null} minDate={data?.minDate ? dayjs(data.minDate) : undefined} maxDate={filters.to ? dayjs(filters.to) : data?.maxDate ? dayjs(data.maxDate) : undefined} onChange={value => update('from', value?.isValid() ? value.format('YYYY-MM-DD') : '')} slotProps={{ textField: { size: 'small', className: 'filter-control date-filter' }, openPickerButton: { color: 'primary', 'aria-label': 'Choose start date' }, field: { clearable: true } }} />
        <DatePicker label="TO" format="MMM D, YYYY" value={filters.to ? dayjs(filters.to) : null} minDate={dayjs(filters.from || data?.minDate)} maxDate={data?.maxDate ? dayjs(data.maxDate) : undefined} onChange={value => update('to', value?.isValid() ? value.format('YYYY-MM-DD') : '')} slotProps={{ textField: { size: 'small', className: 'filter-control date-filter' }, openPickerButton: { color: 'primary', 'aria-label': 'Choose end date' }, field: { clearable: true } }} />
        <TextField size="small" className="filter-control search" label="SEARCH" placeholder="Service or region…" value={filters.search} onChange={event => update('search', event.target.value)} />
        <Button className="reset-button" variant="outlined" color="primary" onClick={() => setFilters({ service: 'all', from: '', to: '', search: '' })}>Reset filters</Button></section>
      <section className="metrics"><Metric title="TOTAL REQUESTS" value={fmtInt(totals.requests)} note={`${rows.length.toLocaleString()} daily service readings`} icon="↗" tone="blue" /><Metric title="ERROR RATE" value={totals.requests ? `${(totals.errors / totals.requests * 100).toFixed(2)}%` : '—'} note={`${fmtInt(totals.errors)} failed requests`} icon="!" tone="coral" /><Metric title="P95 LATENCY" value={totals.latencyCount ? `${Math.round(totals.latency / totals.latencyCount)} ms` : '—'} note="Mean of available daily readings" icon="◷" tone="violet" /><Metric title="TOTAL SPEND" value={fmtMoney(totals.spend)} note="USD · selected period" icon="$" tone="amber" /></section>
      <section className="content-grid"><article className="panel trend-panel"><div className="panel-title"><div><div className="eyebrow">THIRTY DAY TREND</div><h2>Request volume &amp; errors</h2></div><div className="legend"><span><i className="dot requests-dot" /> Requests</span><span><i className="dot error-dot" /> Errors</span></div></div><TrendChart rows={rows} dates={dates} /></article>
        <article className="panel insight-panel"><div className="panel-title"><div><div className="eyebrow">NEEDS A LOOK</div><h2>Worth your attention</h2></div><span className="spark">✳</span></div><Insights rows={rows} /></article></section>
      <section className="panel table-panel"><div className="panel-title table-heading"><div><div className="eyebrow">SERVICE BREAKDOWN</div><h2>Daily operations</h2></div><span className="row-count">{rows.length} readings</span></div><DailyTable rows={rows} /></section>
      <footer><span>OPS / SERVICE TELEMETRY</span><span>{data ? `DATA HYGIENE · ${data.dataQuality.duplicateRowsRemoved} duplicates removed · ${data.dataQuality.invalidValuesSetToNull} invalid values excluded` : error || 'Data checks loading…'}</span></footer>
    </main></Box>;
}

function App() {
  const [mode, setMode] = useState(() => localStorage.getItem('service-pulse-mode') || 'dark');
  const theme = useMemo(() => createDashboardTheme(mode), [mode]);
  useEffect(() => { localStorage.setItem('service-pulse-mode', mode); document.documentElement.dataset.theme = mode; }, [mode]);
  return <ThemeProvider theme={theme}><CssBaseline /><LocalizationProvider dateAdapter={AdapterDayjs}><Dashboard mode={mode} onToggleTheme={() => setMode(current => current === 'dark' ? 'light' : 'dark')} /></LocalizationProvider></ThemeProvider>;
}
createRoot(document.getElementById('root')).render(<App />);
