# Weather-aware gardening

## Implementation note

`app` accepts forecast measurements and stores its recommendation and optional
notification in PostgreSQL. At 0 C or below it returns a frost-protection
recommendation and alert; heavy rain and high temperatures also have tailored
advice. `db` uses the `garden-data` named volume. Compose waits for Postgres's
`pg_isready` health check before starting the app; the app's `/health` endpoint
also checks the database, so its healthy status means both services are ready.
Configuration comes from `.env` (copy `.env.example` first); the example
password is for local development only.

## Run and verify

From `Day6.1` in PowerShell:

```powershell
Copy-Item .env.example .env
docker compose up --build -d
docker compose ps
Invoke-RestMethod http://localhost:3000/health
```

Submit a forecast and inspect the persisted record:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/forecasts `
  -ContentType "application/json" `
  -Body '{"location":"North bed","temperatureC":12,"rainfallMm":2}'
Invoke-RestMethod http://localhost:3000/api/forecasts
```

## Edge case: freezing forecast

A forecast at exactly 0 C triggers the frost alert (the threshold is inclusive):

```powershell
$frost = Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/forecasts `
  -ContentType "application/json" `
  -Body '{"location":"North bed","temperatureC":0,"rainfallMm":0}'
$frost.forecast.notification
```

Expected notification: `Frost alert: protect frost-sensitive plants now.`
Omitting `rainfallMm` is rejected with HTTP 400 instead of silently assuming
dry conditions.

To verify persistence, stop and recreate the stack without deleting its
volume, then list forecasts again:

```powershell
docker compose down
docker compose up -d
Invoke-RestMethod http://localhost:3000/api/forecasts
```

`docker compose down -v` deletes the database volume and its stored forecasts.
Run `npm test` for API validation, database readiness, and frost-edge coverage.
