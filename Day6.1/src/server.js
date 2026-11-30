const { Pool } = require("pg");
const { createApp } = require("./app");

function requiredEnvironment(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set before starting the gardening API.`);
  }
  return value;
}

async function start() {
  const pool = new Pool({
    host: requiredEnvironment("PGHOST"),
    port: Number(process.env.PGPORT || 5432),
    database: requiredEnvironment("PGDATABASE"),
    user: requiredEnvironment("PGUSER"),
    password: requiredEnvironment("PGPASSWORD"),
  });

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS forecasts (
        id BIGSERIAL PRIMARY KEY,
        location VARCHAR(100) NOT NULL,
        temperature_c REAL NOT NULL,
        rainfall_mm REAL NOT NULL,
        recommendation TEXT NOT NULL,
        notification TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
  } catch (error) {
    await pool.end();
    throw error;
  }

  const port = Number(process.env.PORT || 3000);
  const server = createApp(pool);
  server.listen(port, "0.0.0.0", () => {
    console.log(`Weather gardening API listening on port ${port}`);
  });

  function shutdown() {
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  }
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

start().catch((error) => {
  console.error("Failed to start weather gardening API:", error.message);
  process.exitCode = 1;
});
