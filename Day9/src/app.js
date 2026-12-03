const http = require("node:http");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const inventory = [
  {
    sku: "KB-104",
    name: "Mechanical keyboard",
    available: 4,
    threshold: 10,
    supplierId: "northstar",
    supplierName: "Northstar Supply",
  },
  {
    sku: "CM-220",
    name: "1080p webcam",
    available: 12,
    threshold: 8,
    supplierId: "clearview",
    supplierName: "Clearview Wholesale",
  },
  {
    sku: "HB-310",
    name: "USB-C hub",
    available: 2,
    threshold: 6,
    supplierId: "clearview",
    supplierName: "Clearview Wholesale",
  },
];

const replenishments = [];
const publicDirectory = path.join(__dirname, "..", "public");
const publicFiles = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
};

function sendJson(response, status, body, requestId, extraHeaders = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Request-Id": requestId,
    ...extraHeaders,
  });
  response.end(JSON.stringify(body));
}

function createApiServer({ allowedOrigin = "http://localhost:4173" } = {}) {
  return http.createServer((request, response) => {
    const requestId = randomUUID();
    const origin = request.headers.origin;
    const corsHeaders = {
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Expose-Headers": "X-Request-Id, Retry-After",
      Vary: "Origin",
    };

    if (origin === allowedOrigin) {
      corsHeaders["Access-Control-Allow-Origin"] = allowedOrigin;
    }

    if (request.method === "OPTIONS") {
      response.writeHead(204, {
        ...corsHeaders,
        "X-Request-Id": requestId,
      });
      response.end();
      console.log(`${requestId} OPTIONS ${request.url} 204`);
      return;
    }

    if (request.method === "GET" && request.url === "/api/inventory") {
      sendJson(
        response,
        200,
        {
          data: inventory.map((item) => ({
            ...item,
            needsReorder: item.available <= item.threshold,
          })),
        },
        requestId,
        corsHeaders,
      );
      console.log(`${requestId} GET ${request.url} 200`);
      return;
    }

    if (request.method === "POST" && request.url === "/api/replenishments") {
      let rawBody = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => {
        rawBody += chunk;
      });
      request.on("end", () => {
        let payload;
        try {
          payload = JSON.parse(rawBody);
        } catch {
          sendJson(
            response,
            400,
            { error: { code: "invalid_json", message: "Body must be valid JSON" } },
            requestId,
            corsHeaders,
          );
          console.log(`${requestId} POST ${request.url} 400`);
          return;
        }

        const item = inventory.find((entry) => entry.sku === payload.sku);
        if (!item || !Number.isInteger(payload.quantity) || payload.quantity < 1) {
          sendJson(
            response,
            422,
            {
              error: {
                code: "invalid_replenishment",
                message: "Provide a known SKU and a positive integer quantity",
              },
            },
            requestId,
            corsHeaders,
          );
          console.log(`${requestId} POST ${request.url} 422`);
          return;
        }

        if (item.supplierId === "northstar") {
          sendJson(
            response,
            503,
            {
              error: {
                code: "supplier_unavailable",
                message: `${item.supplierName} is temporarily unavailable`,
                diagnosis:
                  "The API received the request and returned a supplier integration error.",
              },
              requestId,
            },
            requestId,
            { ...corsHeaders, "Retry-After": "30" },
          );
          console.log(`${requestId} POST ${request.url} 503 supplier_unavailable`);
          return;
        }

        const replenishment = {
          id: randomUUID(),
          sku: item.sku,
          supplierName: item.supplierName,
          quantity: payload.quantity,
          status: "submitted",
        };
        replenishments.push(replenishment);
        sendJson(
          response,
          201,
          { data: replenishment },
          requestId,
          corsHeaders,
        );
        console.log(`${requestId} POST ${request.url} 201`);
      });
      return;
    }

    sendJson(
      response,
      404,
      { error: { code: "not_found", message: "API route not found" } },
      requestId,
      corsHeaders,
    );
    console.log(`${requestId} ${request.method} ${request.url} 404`);
  });
}

function createWebServer() {
  return http.createServer((request, response) => {
    const file = publicFiles[request.url];
    if (!file || request.method !== "GET") {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Not found");
      return;
    }

    const [fileName, contentType] = file;
    fs.readFile(path.join(publicDirectory, fileName), (error, contents) => {
      if (error) {
        response.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Unable to load the inventory application");
        return;
      }

      response.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      });
      response.end(contents);
    });
  });
}

module.exports = { createApiServer, createWebServer };
