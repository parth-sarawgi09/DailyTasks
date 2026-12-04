const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const { suggestSubstitution, buildGroceryList } = require("../src/planner");
const { createApiServer } = require("../src/app");

test("butter substitution applies the 0.75 quantity ratio", () => {
  assert.deepEqual(
    suggestSubstitution({ name: "Butter", quantity: 8, unit: "tablespoons" }),
    { substituteName: "olive oil", quantity: 6, unit: "tablespoons" },
  );
});

test("allergen-tagged users are not offered incompatible oat milk", () => {
  assert.equal(
    suggestSubstitution({ name: "milk", quantity: 1, unit: "cup" }, ["gluten"]),
    null,
  );
});

test("grocery totals merge normalized names but keep unlike units separate", () => {
  assert.deepEqual(
    buildGroceryList([
      { name: " Tomato ", quantity: 2, unit: "pieces" },
      { name: "tomato", quantity: 3, unit: "pieces" },
      { name: "tomato", quantity: 500, unit: "grams" },
    ]),
    [
      { name: "tomato", quantity: 500, unit: "grams" },
      { name: "tomato", quantity: 5, unit: "pieces" },
    ],
  );
});

let server;
let apiOrigin;

before(async () => {
  server = createApiServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  apiOrigin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("POST /api/grocery-list returns an aggregated grocery list", async () => {
  const response = await fetch(`${apiOrigin}/api/grocery-list`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ingredients: [
        { name: "Carrot", quantity: 2, unit: "pieces" },
        { name: "carrot", quantity: 4, unit: "pieces" },
      ],
    }),
  });
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Content-Type"), "application/json");
  assert.deepEqual(result.data, [{ name: "carrot", quantity: 6, unit: "pieces" }]);
});
