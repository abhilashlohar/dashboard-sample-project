# Service pulse

A React and MUI operations dashboard for the included 30 day service usage dataset. It includes a small Node API, service and date filters, search, data quality handling, and a dark/light theme toggle.

## Run locally

Install [Node.js 18 or newer](https://nodejs.org/) with npm. From the project folder, run this single command:

```sh
npm start
```

The `prestart` script installs dependencies from `package-lock.json`, then starts the app. On first run, npm needs internet access to download packages. Open [http://localhost:3000](http://localhost:3000) when Vite reports that the server is ready. Press `Ctrl+C` in the terminal to stop it.

No GitHub account, external API key, database, or separate backend process is needed.

## Tests

Run the data cleanup and API filter tests with:

```sh
npm test
```

## API

- `GET /api/usage` returns readings and the source-derived service list.
- Optional query parameters: `service`, `from`, `to`, and `search`.
- `GET /api/health` returns a basic health status.

The API only serves service names present in `data/service-usage.json`; unknown service filters return no rows.

## Data handling

- Service names are trimmed and lowercased (`Payments-API` becomes `payments-api`).
- Duplicate date/service/region readings are counted once.
- Missing, non-finite, and negative numeric metrics are exposed as `null`; aggregations ignore them.
- Error rate is weighted by request volume. The latency card is the mean of available daily p95 readings, not a recomputed period p95.
- The table shows the latest 100 filtered daily readings.
- The source file has two duplicate readings after service-name normalization, two missing p95 values, one negative cost, and inconsistent service capitalization.

Theme choice is saved in the browser. Dark mode is the default when no preference has been saved.

## One thing I would change

For a production dashboard, I would retain the underlying latency distributions so the selected-period p95 can be calculated accurately, and add configurable service-level objectives for alert thresholds.
