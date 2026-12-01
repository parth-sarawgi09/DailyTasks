const assert = require("node:assert/strict");
const test = require("node:test");
const { getServiceStatus, getVehicleHealth } = require("../src/maintenance");

test("classifies past due and due-today fleet services separately", () => {
  assert.equal(getServiceStatus("2026-11-30", "2026-12-01"), "overdue");
  assert.equal(getServiceStatus("2026-12-01", "2026-12-01"), "due_today");
});

test("marks services due within 30 days as due soon and later services current", () => {
  assert.equal(getServiceStatus("2026-12-31", "2026-12-01"), "due_soon");
  assert.equal(getServiceStatus("2027-01-01", "2026-12-01"), "current");
});

test("returns a vehicle health record suitable for a fleet API response", () => {
  assert.deepEqual(
    getVehicleHealth({ id: "TRUCK-204", nextServiceDue: "2026-12-01" }, "2026-12-01"),
    {
      vehicleId: "TRUCK-204",
      nextServiceDue: "2026-12-01",
      health: "due_today",
    },
  );
});

test("rejects malformed dates and vehicles without an id", () => {
  assert.throws(() => getServiceStatus("2026-02-30", "2026-02-01"), /valid calendar date/);
  assert.throws(() => getVehicleHealth({ nextServiceDue: "2026-12-01" }, "2026-12-01"), /id/);
});

