const http = require("node:http");
const { buildGroceryList } = require("./planner");

function sendJson(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) {
        reject(new Error("request body is too large"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("invalid JSON"));
      }
    });
  });
}

function createApiServer() {
  return http.createServer(async (request, response) => {
    if (request.method === "POST" && request.url === "/api/grocery-list") {
      try {
        const payload = await readJson(request);
        if (!Array.isArray(payload.ingredients)) {
          return sendJson(response, 400, {
            error: "ingredients must be provided as an array",
          });
        }
        const list = buildGroceryList(payload.ingredients);
        return sendJson(response, 200, { data: list });
      } catch (error) {
        return sendJson(response, 400, { error: error.message });
      }
    }

    sendJson(response, 404, { error: "route not found" });
  });
}

module.exports = { createApiServer };
