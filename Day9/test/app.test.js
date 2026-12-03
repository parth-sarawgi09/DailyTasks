const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { createApiServer } = require("../src/app");

const allowedOrigin = "http://localhost:4173";
let server;
let apiOrigin;

before(async () => {
  server = createApiServer({ allowedOrigin });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  apiOrigin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("inventory reports reorder state and allows the configured browser origin", async () => {
  const response = await fetch(`${apiOrigin}/api/inventory`, {
    headers: { Origin: allowedOrigin },
  });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
  assert.equal(result.data.find((item) => item.sku === "KB-104").needsReorder, true);
  assert.equal(result.data.find((item) => item.sku === "CM-220").needsReorder, false);
});

test("JSON replenishment preflight permits the browser request", async () => {
  const response = await fetch(`${apiOrigin}/api/replenishments`, {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    },
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
  assert.match(response.headers.get("Access-Control-Allow-Headers"), /Content-Type/i);
});

test("available supplier accepts a replenishment request", async () => {
  const response = await fetch(`${apiOrigin}/api/replenishments`, {
    method: "POST",
    headers: {
      Origin: allowedOrigin,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sku: "HB-310", quantity: 16 }),
  });
  const result = await response.json();

  assert.equal(response.status, 201);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
  assert.equal(result.data.sku, "HB-310");
  assert.equal(result.data.quantity, 16);
});

test("unavailable supplier returns readable 503 diagnosis and retry interval", async () => {
  const response = await fetch(`${apiOrigin}/api/replenishments`, {
    method: "POST",
    headers: {
      Origin: allowedOrigin,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sku: "KB-104", quantity: 26 }),
  });
  const result = await response.json();

  assert.equal(response.status, 503);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
  assert.equal(response.headers.get("Retry-After"), "30");
  assert.equal(response.headers.get("X-Request-Id"), result.requestId);
  assert.equal(result.error.code, "supplier_unavailable");
});

test("unknown browser origins do not receive CORS permission", async () => {
  const response = await fetch(`${apiOrigin}/api/inventory`, {
    headers: { Origin: "http://localhost:9999" },
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
});
