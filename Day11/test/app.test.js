const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApiServer } = require("../src/app");
const {
  CACHE_TTL_SECONDS,
  invalidateGardeningRecommendations,
  recommendationCacheKey,
} = require("../src/recommendations");

function createCache() {
  const values = new Map();
  return {
    values,
    async get(key) {
      return values.has(key) ? values.get(key) : null;
    },
    async set(key, value, options) {
      assert.deepEqual(options, { EX: CACHE_TTL_SECONDS });
      values.set(key, value);
    },
    async del(key) {
      values.delete(key);
    },
  };
}

const cache = createCache();
const logs = [];
let providerCalls = 0;
const forecastProvider = {
  async getForecast(latitude, longitude) {
    providerCalls += 1;
    return {
      rainMmNext24h: 8,
      minTempC: 1,
      location: { latitude, longitude },
    };
  },
};
let server;
let apiOrigin;

before(async () => {
  server = createApiServer({
    cache,
    forecastProvider,
    logger: {
      warn: (message) => logs.push(message),
      error: (message) => logs.push(message),
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  apiOrigin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("repeated location reads use the Redis value and avoid provider calls", async () => {
  const url = `${apiOrigin}/api/gardening/recommendations?lat=47.6101&lon=-122.3301`;
  const first = await fetch(url).then((response) => response.json());
  const second = await fetch(url).then((response) => response.json());

  assert.equal(first.data.cache, "miss");
  assert.equal(second.data.cache, "hit");
  assert.equal(providerCalls, 1);
  assert.match(second.data.recommendations.join(" "), /Skip watering/);
});

test("refreshing a location invalidates its cached forecast", async () => {
  await invalidateGardeningRecommendations({
    latitude: 47.6101,
    longitude: -122.3301,
    cache,
  });
  const response = await fetch(
    `${apiOrigin}/api/gardening/recommendations?lat=47.6101&lon=-122.3301`,
  );
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.data.cache, "miss");
  assert.equal(providerCalls, 2);
});

test("Redis read failure still serves a fresh forecast and logs the cache error", async () => {
  const unavailableCache = {
    async get() {
      throw new Error("connection lost");
    },
    async set() {
      throw new Error("connection lost");
    },
  };
  const isolatedServer = createApiServer({
    cache: unavailableCache,
    forecastProvider: {
      async getForecast(latitude, longitude) {
        return { rainMmNext24h: 0, minTempC: 4, location: { latitude, longitude } };
      },
    },
    logger: { warn: (message) => logs.push(message), error: (message) => logs.push(message) },
  });
  await new Promise((resolve) => isolatedServer.listen(0, "127.0.0.1", resolve));
  const isolatedOrigin = `http://127.0.0.1:${isolatedServer.address().port}`;
  const response = await fetch(
    `${isolatedOrigin}/api/gardening/recommendations?lat=35&lon=139`,
  );
  const result = await response.json();

  await new Promise((resolve, reject) => {
    isolatedServer.close((error) => (error ? reject(error) : resolve()));
  });
  assert.equal(response.status, 200);
  assert.equal(result.data.cache, "miss");
  assert.equal(result.data.forecast.location.latitude, 35);
  assert.ok(logs.some((message) => message.includes("Redis read failed")));
  assert.ok(logs.some((message) => message.includes("Redis write failed")));
});

test("invalid coordinates are rejected instead of sharing a cache entry", async () => {
  assert.throws(
    () => recommendationCacheKey("not-a-latitude", -122),
    /valid coordinates/,
  );
  const response = await fetch(
    `${apiOrigin}/api/gardening/recommendations?lat=91&lon=-122`,
  );
  assert.equal(response.status, 400);
  const missingCoordinates = await fetch(
    `${apiOrigin}/api/gardening/recommendations`,
  );
  assert.equal(missingCoordinates.status, 400);
});
