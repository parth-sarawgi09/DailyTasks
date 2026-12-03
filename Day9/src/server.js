const { createApiServer, createWebServer } = require("./app");

const webPort = 4173;
const apiPort = 3000;

createWebServer().listen(webPort, "localhost", () => {
  console.log(`Inventory browser app listening on http://localhost:${webPort}`);
});

createApiServer({ allowedOrigin: `http://localhost:${webPort}` }).listen(
  apiPort,
  "localhost",
  () => {
    console.log(`Inventory API listening on http://localhost:${apiPort}`);
  },
);
