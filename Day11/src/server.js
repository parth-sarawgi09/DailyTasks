const { createClient } = require("redis");
const { createApiServer } = require("./app");

async function start() {
  const redisUrl = process.env.REDIS_URL || "redis://127.0.0.1:6379";
  const redis = createClient({
    url: redisUrl,
    disableOfflineQueue: true,
  });
  redis.on("error", (error) => console.warn(`Redis client error: ${error.message}`));
  await redis.connect();

  const forecastProvider = {
    async getForecast(latitude, longitude) {
      console.log(`Forecast provider call for ${latitude},${longitude}`);
      return {
        rainMmNext24h: 0,
        minTempC: 1,
        source: "sample-weather-provider",
        location: { latitude, longitude },
      };
    },
  };

  const server = createApiServer({ cache: redis, forecastProvider });
  const port = Number(process.env.PORT || 3011);
  server.listen(port, "127.0.0.1", () => {
    console.log(`Gardening API listening on http://127.0.0.1:${port}`);
  });

  const shutdown = async () => {
    server.close(async () => {
      await redis.quit();
      process.exit(0);
    });
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error) => {
  console.error(`Unable to start gardening API: ${error.message}`);
  process.exitCode = 1;
});
