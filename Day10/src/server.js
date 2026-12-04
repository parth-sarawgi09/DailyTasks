const { createApiServer } = require("./app");

createApiServer().listen(3001, "127.0.0.1", () => {
  console.log("Recipe planning API listening on http://127.0.0.1:3001");
});
