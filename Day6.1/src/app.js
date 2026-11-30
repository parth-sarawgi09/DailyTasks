const http = require("node:http");

const MAX_BODY_BYTES = 10 * 1024;

function recommendationForForecast({ temperatureC, rainfallMm }) {
  if (temperatureC <= 0) {
    return {
      recommendation: "Protect frost-sensitive plants with covers and move potted plants under shelter.",
      notification: "Frost alert: protect frost-sensitive plants now.",
    };
  }
  if (rainfallMm >= 20) {
    return {
      recommendation: "Skip watering and check beds for standing water after the heavy rain.",
      notification: null,
    };
  }
  if (temperatureC >= 30) {
    return {
      recommendation: "Water early in the morning and shade heat-sensitive plants.",
      notification: null,
    };
  }
  return {
    recommendation: rainfallMm < 5
      ? "Check soil moisture; water beds if the top layer is dry."
      : "Conditions look suitable for routine garden care.",
    notification: null,
  };
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(data));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    let tooLarge = false;
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      if (tooLarge) {
        return;
      }
      size += Buffer.byteLength(chunk);
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        body = "";
        return;
      }
      body += chunk;
    });
    request.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("Request body is too large"), { statusCode: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("Request body must be valid JSON"), { statusCode: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function validateForecast(forecast) {
  if (!forecast || typeof forecast !== "object" || Array.isArray(forecast)) {
    return "A JSON object is required.";
  }
  if (typeof forecast.location !== "string" || !forecast.location.trim() || forecast.location.length > 100) {
    return "location must be a non-empty string of at most 100 characters.";
  }
  if (!Number.isFinite(forecast.temperatureC) || forecast.temperatureC < -80 || forecast.temperatureC > 60) {
    return "temperatureC must be a number between -80 and 60.";
  }
  if (!Number.isFinite(forecast.rainfallMm) || forecast.rainfallMm < 0 || forecast.rainfallMm > 1000) {
    return "rainfallMm must be a number between 0 and 1000.";
  }
  return null;
}

function createApp(pool) {
  return http.createServer(async (request, response) => {
    const url = new URL(request.url, "http://localhost");

    if (request.method === "GET" && url.pathname === "/health") {
      try {
        await pool.query("SELECT 1");
        sendJson(response, 200, { status: "ok", database: "ready" });
      } catch (error) {
        console.error("Database health check failed:", error.message);
        sendJson(response, 503, { status: "unavailable", database: "not ready" });
      }
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/forecasts") {
      try {
        const result = await pool.query(
          "SELECT id, location, temperature_c AS \"temperatureC\", rainfall_mm AS \"rainfallMm\", recommendation, notification, created_at AS \"createdAt\" FROM forecasts ORDER BY id DESC LIMIT 20",
        );
        sendJson(response, 200, { forecasts: result.rows });
      } catch (error) {
        console.error("Forecast query failed:", error.message);
        sendJson(response, 503, { error: "Forecast service is unavailable." });
      }
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/forecasts") {
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        sendJson(response, 415, { error: "Content-Type must be application/json." });
        return;
      }

      let forecast;
      try {
        forecast = await readJson(request);
      } catch (error) {
        if (!response.destroyed) {
          sendJson(response, error.statusCode || 400, { error: error.message });
        }
        return;
      }

      const validationError = validateForecast(forecast);
      if (validationError) {
        sendJson(response, 400, { error: validationError });
        return;
      }

      const advice = recommendationForForecast(forecast);
      try {
        const result = await pool.query(
          "INSERT INTO forecasts (location, temperature_c, rainfall_mm, recommendation, notification) VALUES ($1, $2, $3, $4, $5) RETURNING id, location, temperature_c AS \"temperatureC\", rainfall_mm AS \"rainfallMm\", recommendation, notification, created_at AS \"createdAt\"",
          [forecast.location.trim(), forecast.temperatureC, forecast.rainfallMm, advice.recommendation, advice.notification],
        );
        sendJson(response, 201, { forecast: result.rows[0] });
      } catch (error) {
        console.error("Forecast save failed:", error.message);
        sendJson(response, 503, { error: "Forecast service is unavailable." });
      }
      return;
    }

    sendJson(response, 404, { error: "Not found." });
  });
}

module.exports = { createApp, recommendationForForecast };
