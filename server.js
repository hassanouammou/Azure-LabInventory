const express = require("express");
const mssql = require("mssql");
const path = require("node:path");
const {
  ValidationError,
  validateEquipment,
  parseEquipmentId
} = require("./lib/validation");

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

let poolPromise;

function getSqlConfig() {
  const required = [
    "AZURE_SQL_SERVER",
    "AZURE_SQL_DATABASE",
    "AZURE_SQL_USER",
    "AZURE_SQL_PASSWORD"
  ];
  const missing = required.filter(name => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  return {
    server: process.env.AZURE_SQL_SERVER,
    database: process.env.AZURE_SQL_DATABASE,
    user: process.env.AZURE_SQL_USER,
    password: process.env.AZURE_SQL_PASSWORD,
    port: 1433,
    options: {
      encrypt: true,
      trustServerCertificate: process.env.AZURE_SQL_TRUST_SERVER_CERTIFICATE === "true"
    },
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30000
    }
  };
}

function getPool() {
  if (!poolPromise) {
    poolPromise = mssql.connect(getSqlConfig()).catch(error => {
      poolPromise = undefined;
      throw error;
    });
  }
  return poolPromise;
}

function toEquipment(rows) {
  const byId = new Map();
  for (const row of rows) {
    let equipment = byId.get(row.Id);
    if (!equipment) {
      equipment = {
        id: row.Id,
        name: row.Name,
        category: row.Category,
        serial: row.SerialNumber,
        location: row.Location,
        status: row.Status,
        notes: row.Notes,
        updated: row.UpdatedAt.getTime(),
        history: []
      };
      byId.set(row.Id, equipment);
    }
    if (row.HistoryStatus) {
      equipment.history.push({
        status: row.HistoryStatus,
        at: row.HistoryAt.getTime()
      });
    }
  }
  return [...byId.values()];
}

async function findEquipment(id, executor) {
  const request = new mssql.Request(executor);
  const result = await request
    .input("id", mssql.Int, id)
    .query(`
      SELECT e.Id, e.Name, e.Category, e.SerialNumber, e.Location, e.Status,
             e.Notes, e.UpdatedAt, h.Status AS HistoryStatus, h.ChangedAt AS HistoryAt
      FROM dbo.Equipment AS e
      LEFT JOIN dbo.EquipmentStatusHistory AS h ON h.EquipmentId = e.Id
      WHERE e.Id = @id
      ORDER BY h.ChangedAt ASC, h.Id ASC;
    `);
  return toEquipment(result.recordset)[0] || null;
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.get("/api/health", async (req, res, next) => {
  try {
    const pool = await getPool();
    await pool.request().query("SELECT 1 AS ok");
    res.json({ status: "ok" });
  } catch (error) {
    next(error);
  }
});

app.get("/api/equipment", async (req, res, next) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT e.Id, e.Name, e.Category, e.SerialNumber, e.Location, e.Status,
             e.Notes, e.UpdatedAt, h.Status AS HistoryStatus, h.ChangedAt AS HistoryAt
      FROM dbo.Equipment AS e
      LEFT JOIN dbo.EquipmentStatusHistory AS h ON h.EquipmentId = e.Id
      ORDER BY e.Id DESC, h.ChangedAt ASC, h.Id ASC;
    `);
    res.json(toEquipment(result.recordset));
  } catch (error) {
    next(error);
  }
});

app.post("/api/equipment", async (req, res, next) => {
  try {
    const equipment = validateEquipment(req.body);
    const pool = await getPool();
    const transaction = new mssql.Transaction(pool);
    await transaction.begin();

    try {
      const inserted = await new mssql.Request(transaction)
        .input("name", mssql.NVarChar(80), equipment.name)
        .input("category", mssql.NVarChar(30), equipment.category)
        .input("serial", mssql.NVarChar(40), equipment.serial)
        .input("location", mssql.NVarChar(40), equipment.location)
        .input("status", mssql.VarChar(20), equipment.status)
        .input("notes", mssql.NVarChar(200), equipment.notes)
        .query(`
          INSERT INTO dbo.Equipment (Name, Category, SerialNumber, Location, Status, Notes)
          OUTPUT inserted.Id
          VALUES (@name, @category, @serial, @location, @status, @notes);
        `);
      const id = inserted.recordset[0].Id;

      await new mssql.Request(transaction)
        .input("id", mssql.Int, id)
        .input("status", mssql.VarChar(20), equipment.status)
        .query(`
          INSERT INTO dbo.EquipmentStatusHistory (EquipmentId, Status)
          VALUES (@id, @status);
        `);

      const created = await findEquipment(id, transaction);
      await transaction.commit();
      res.status(201).json(created);
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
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

    const pool = await getPool();
    const transaction = new mssql.Transaction(pool);
    await transaction.begin();
    try {
      const current = await new mssql.Request(transaction)
        .input("id", mssql.Int, id)
        .query("SELECT Status FROM dbo.Equipment WITH (UPDLOCK, ROWLOCK) WHERE Id = @id;");

      if (!current.recordset.length) {
        await transaction.rollback();
        return res.status(404).json({ error: "Equipment not found." });
      }

      if (current.recordset[0].Status !== status) {
        await new mssql.Request(transaction)
          .input("id", mssql.Int, id)
          .input("status", mssql.VarChar(20), status)
          .query(`
            UPDATE dbo.Equipment
            SET Status = @status, UpdatedAt = SYSUTCDATETIME()
            WHERE Id = @id;
            INSERT INTO dbo.EquipmentStatusHistory (EquipmentId, Status)
            VALUES (@id, @status);
          `);
      }

      const updated = await findEquipment(id, transaction);
      await transaction.commit();
      res.json(updated);
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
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
    const pool = await getPool();
    const result = await pool.request()
      .input("id", mssql.Int, id)
      .query("DELETE FROM dbo.Equipment WHERE Id = @id;");

    if (!result.rowsAffected[0]) {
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

async function start() {
  await getPool();
  const port = Number(process.env.PORT) || 3000;
  const server = app.listen(port, () => {
    console.log(`LabInventory API listening on port ${port}.`);
  });

  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      server.close(async () => {
        if (poolPromise) {
          const pool = await poolPromise;
          await pool.close();
        }
        process.exit(0);
      });
    });
  }
}

if (require.main === module) {
  start().catch(error => {
    console.error("Could not start LabInventory API:", error);
    process.exitCode = 1;
  });
}

module.exports = { app, start };
