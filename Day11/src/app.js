const http = require("node:http");
const {
  InvalidLocationError,
  getGardeningRecommendations,
} = require("./recommendations");

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function createApiServer({ cache, forecastProvider, logger = console }) {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (request.method !== "GET" || url.pathname !== "/api/gardening/recommendations") {
      return sendJson(response, 404, { error: "route not found" });
    }

    try {
      const data = await getGardeningRecommendations({
        latitude: url.searchParams.get("lat"),
        longitude: url.searchParams.get("lon"),
        cache,
        forecastProvider,
        logger,
      });
      return sendJson(response, 200, { data });
    } catch (error) {
      if (error instanceof InvalidLocationError) {
        return sendJson(response, 400, { error: error.message });
      }
      logger.error(`Forecast request failed: ${error.message}`);
      return sendJson(response, 503, {
        error: "weather forecast is temporarily unavailable",
      });
    }
  });
}

module.exports = { createApiServer };
