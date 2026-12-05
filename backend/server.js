const express = require("express");
const path = require("node:path");
const {
  ValidationError,
  validateEquipment,
  parseEquipmentId
} = require("./lib/validation");
const { createSqliteRepository } = require("../database/sqlite-repository");

function createApp({ repository } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "16kb" }));
  app.use(express.static(path.join(__dirname, "..", "frontend", "public"), {
    index: false,
    dotfiles: "deny"
  }));

  let repo = repository;

  function getRepo() {
    if (!repo) {
      repo = createSqliteRepository();
    }
    return repo;
  }

  app.get(["/", "/index.html", "/frontend/index.html"], (req, res) => {
    res.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
  });

  app.get("/api/health", async (req, res, next) => {
    try {
      const r = getRepo();
      await r.health();
      res.json({ status: "ok", database: r.driver });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/equipment", async (req, res, next) => {
    try {
      res.json(await getRepo().list());
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/equipment", async (req, res, next) => {
    try {
      const equipment = validateEquipment(req.body);
      res.status(201).json(await getRepo().create(equipment));
    } catch (error) {
      next(error);
    }
  });

  app.patch("/api/equipment/:id", async (req, res, next) => {
    try {
      const id = parseEquipmentId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Equipment ID must be a positive integer." });
      }
      const { status } = validateEquipment(req.body, { allowPartial: true });
      const updated = await getRepo().setStatus(id, status);
      if (!updated) {
        return res.status(404).json({ error: "Equipment not found." });
      }
      res.json(updated);
    } catch (error) {
      next(error);
    }
  });

  app.delete("/api/equipment/:id", async (req, res, next) => {
    try {
      const id = parseEquipmentId(req.params.id);
      if (id === null) {
        return res.status(400).json({ error: "Equipment ID must be a positive integer." });
      }
      if (!(await getRepo().remove(id))) {
        return res.status(404).json({ error: "Equipment not found." });
      }
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }
    if (error instanceof ValidationError) {
      return res.status(400).json({ error: error.message, details: error.details });
    }
    if (error.type === "entity.parse.failed") {
      return res.status(400).json({ error: "Request body must contain valid JSON." });
    }
    if (error.type === "entity.too.large") {
      return res.status(413).json({ error: "Request body is too large." });
    }
    console.error("Request failed:", error);
    res.status(500).json({ error: "Internal server error." });
  });

  return app;
}

const app = createApp();

async function start() {
  const envPath = path.join(__dirname, "..", ".env");
  if (require("node:fs").existsSync(envPath)) process.loadEnvFile(envPath);
  const r = createSqliteRepository();
  await r.init();
  const runtimeApp = createApp({ repository: r });
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    await r.close();
    throw new Error("PORT must be an integer between 0 and 65535.");
  }
  const server = runtimeApp.listen(port, process.env.HOST || "0.0.0.0", () => {
    console.log(`it-lab-resource-management API listening on port ${port}.`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(async () => {
        await r.close();
        process.exit(0);
      });
    });
  }
}

if (require.main === module) {
  start().catch(error => {
    console.error("Could not start it-lab-resource-management API:", error);
    process.exitCode = 1;
  });
}

module.exports = { app, createApp, start };
