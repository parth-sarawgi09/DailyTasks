const CACHE_TTL_SECONDS = 600;

class InvalidLocationError extends Error {}

function normalizeLocation(latitude, longitude) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (
    latitude === null ||
    longitude === null ||
    String(latitude).trim() === "" ||
    String(longitude).trim() === "" ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    throw new InvalidLocationError("latitude and longitude must be valid coordinates");
  }

  return { lat: lat.toFixed(2), lon: lon.toFixed(2) };
}

function recommendationCacheKey(latitude, longitude) {
  const location = normalizeLocation(latitude, longitude);
  return `garden:recommendations:v1:${location.lat}:${location.lon}`;
}

function buildRecommendations(forecast) {
  const recommendations = [];
  if (forecast.rainMmNext24h >= 5) {
    recommendations.push("Skip watering; useful rain is forecast in the next 24 hours.");
  } else {
    recommendations.push("Water early in the morning; little rain is forecast.");
  }
  if (forecast.minTempC <= 2) {
    recommendations.push("Protect frost-sensitive plants; near-freezing temperatures are forecast.");
  }
  return recommendations;
}

async function getGardeningRecommendations({
  latitude,
  longitude,
  cache,
  forecastProvider,
  logger = console,
}) {
  const key = recommendationCacheKey(latitude, longitude);

  if (cache) {
    try {
      const cached = await cache.get(key);
      if (cached !== null) {
        try {
          return { ...JSON.parse(cached), cache: "hit" };
        } catch (error) {
          logger.warn(`Ignoring invalid Redis value for ${key}: ${error.message}`);
        }
      }
    } catch (error) {
      logger.warn(`Redis read failed for ${key}: ${error.message}`);
    }
  }

  const forecast = await forecastProvider.getForecast(
    Number(latitude),
    Number(longitude),
  );
  const result = {
    forecast,
    recommendations: buildRecommendations(forecast),
  };

  if (cache) {
    try {
      await cache.set(key, JSON.stringify(result), { EX: CACHE_TTL_SECONDS });
    } catch (error) {
      logger.warn(`Redis write failed for ${key}: ${error.message}`);
    }
  }

  return { ...result, cache: "miss" };
}

async function invalidateGardeningRecommendations({
  latitude,
  longitude,
  cache,
  logger = console,
}) {
  if (!cache) return;
  const key = recommendationCacheKey(latitude, longitude);
  try {
    await cache.del(key);
  } catch (error) {
    logger.warn(`Redis invalidation failed for ${key}: ${error.message}`);
  }
}

module.exports = {
  CACHE_TTL_SECONDS,
  InvalidLocationError,
  getGardeningRecommendations,
  invalidateGardeningRecommendations,
  recommendationCacheKey,
};
