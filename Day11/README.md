# Day 11: Redis caching for weather-aware gardening

The API caches forecast-based gardening recommendations by rounded location.
Rainfall controls watering advice, and near-freezing forecasts trigger a frost
protection recommendation.

## Run

Requires Node.js 18 or newer and Docker Compose.

```powershell
cd Day11
npm install
docker compose up -d redis
npm test
npm start
```

Request a location:

```powershell
curl "http://127.0.0.1:3011/api/gardening/recommendations?lat=47.61&lon=-122.33"
```

Set `REDIS_URL` to use a different Redis instance. The included sample forecast
provider is deterministic; replace `getForecast` with the production weather
provider. Redis must be available for the API process to start, but a request
continues with live forecast data if an established Redis connection fails.

## Compact implementation note

- **Read-heavy endpoint:** `GET /api/gardening/recommendations?lat=...&lon=...`
- **Key:** `garden:recommendations:v1:<lat-to-2-decimals>:<lon-to-2-decimals>`.
  The rounded coordinates intentionally share one approximately kilometre-scale
  cache cell instead of creating keys for insignificant GPS jitter.
- **TTL:** 600 seconds. Weather advice is refreshed frequently without calling
  the weather provider on every page load.
- **Invalidation:** when forecast ingestion publishes updated data, call
  `invalidateGardeningRecommendations` for each affected location cell. The
  short TTL bounds staleness if an invalidation event is missed. Increment the
  `v1` key namespace if the cached response shape or recommendation rules change.
- **Miss:** fetch the current forecast, derive recommendations, then store JSON
  with Redis `EX: 600`. Return the fresh result even if the cache write fails.
  Invalid cached JSON is logged and treated as a miss.
- **Redis outage:** log read/write failures and fail open to the weather
  provider. The client disables its offline command queue so a disconnected
  Redis command does not wait indefinitely. A weather-provider failure returns
  HTTP 503 rather than stale data or a success-shaped placeholder.
- **Call comparison:** for 100 requests to one location within 10 minutes,
  cold-cache behavior calls the provider 100 times; with this cache, the first
  request misses and the following 99 hit Redis: an estimated 100 to 1 provider
  calls (99% fewer). The test verifies the actual two-request case (2 to 1).

## Edge case demonstrated

If Redis reads and writes fail while the weather provider remains available,
the request still succeeds with fresh recommendations and logs both cache
errors. This avoids making Redis availability a dependency for serving weather
advice; the cache simply provides no acceleration until it recovers.

## Verification

Run `npm test` for endpoint hit/miss behavior, location invalidation, coordinate
validation, and the Redis-outage edge case.
