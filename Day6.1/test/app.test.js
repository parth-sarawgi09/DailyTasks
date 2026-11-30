const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApp, recommendationForForecast } = require("../src/app");

let server;
let baseUrl;
const savedForecasts = [];

before(async () => {
  const pool = {
    async query(sql, values) {
      if (sql === "SELECT 1") {
        return { rows: [{ "?column?": 1 }] };
      }
      if (sql.startsWith("INSERT INTO forecasts")) {
        const [location, temperatureC, rainfallMm, recommendation, notification] = values;
        const forecast = {
          id: savedForecasts.length + 1,
          location,
          temperatureC,
          rainfallMm,
          recommendation,
          notification,
          createdAt: new Date().toISOString(),
        };
        savedForecasts.push(forecast);
        return { rows: [forecast] };
      }
      if (sql.startsWith("SELECT id, location")) {
        return { rows: savedForecasts };
      }
      throw new Error("Unexpected query");
    },
  };

  server = createApp(pool);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("freezing forecast produces a stored frost notification", async () => {
  const advice = recommendationForForecast({ temperatureC: 0, rainfallMm: 0 });
  assert.match(advice.recommendation, /Protect frost-sensitive plants/);
  assert.match(advice.notification, /Frost alert/);

  const response = await fetch(`${baseUrl}/api/forecasts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ location: "North bed", temperatureC: 0, rainfallMm: 0 }),
  });
  const body = await response.json();
  assert.equal(response.status, 201);
  assert.equal(body.forecast.notification, advice.notification);
});

test("missing forecast measurements are rejected", async () => {
  const response = await fetch(`${baseUrl}/api/forecasts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ location: "North bed", temperatureC: 12 }),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /rainfallMm/);
});

test("oversized request bodies receive HTTP 413", async () => {
  const response = await fetch(`${baseUrl}/api/forecasts`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: `{"unused":"${"x".repeat(11 * 1024)}"}`,
  });
  assert.equal(response.status, 413);
  assert.match((await response.json()).error, /too large/);
});

test("health endpoint reports database readiness", async () => {
  const response = await fetch(`${baseUrl}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok", database: "ready" });
});
