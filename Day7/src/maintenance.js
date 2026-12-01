const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

function parseDateOnly(value, fieldName) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new TypeError(`${fieldName} must use YYYY-MM-DD format`);
  }

  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    throw new TypeError(`${fieldName} must be a valid calendar date`);
  }

  return timestamp;
}

function getServiceStatus(nextServiceDue, today = new Date().toISOString().slice(0, 10)) {
  const dueTimestamp = parseDateOnly(nextServiceDue, "nextServiceDue");
  const todayTimestamp = parseDateOnly(today, "today");
  const daysUntilDue = (dueTimestamp - todayTimestamp) / DAY_IN_MILLISECONDS;

  if (daysUntilDue < 0) return "overdue";
  if (daysUntilDue === 0) return "due_today";
  if (daysUntilDue <= 30) return "due_soon";
  return "current";
}

function getVehicleHealth(vehicle, today) {
  if (!vehicle || typeof vehicle.id !== "string" || !vehicle.id) {
    throw new TypeError("vehicle must have a non-empty id");
  }

  const serviceStatus = getServiceStatus(vehicle.nextServiceDue, today);
  return {
    vehicleId: vehicle.id,
    nextServiceDue: vehicle.nextServiceDue,
    health: serviceStatus,
  };
}

module.exports = { getServiceStatus, getVehicleHealth };
