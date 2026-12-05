const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { app, createApp } = require("../server");
const { createSqliteRepository } = require("../../database/sqlite-repository");

async function inventoryApi(t) {
  const repository = createSqliteRepository(":memory:");
  const server = createApp({ repository }).listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await repository.close();
  });
  return (route, options) => fetch(`http://127.0.0.1:${server.address().port}${route}`, options);
}

test("serves the supplied frontend and completes the inventory workflow", async t => {
  const request = await inventoryApi(t);
  for (const route of ["/", "/index.html", "/frontend/index.html"]) {
    const response = await request(route);
    assert.equal(response.status, 200);
    assert.equal(await response.text(), fs.readFileSync(path.join(__dirname, "..", "..", "frontend", "index.html"), "utf8"));
  }
  assert.deepEqual(await (await request("/api/health")).json(), { status: "ok", database: "sqlite" });
  assert.deepEqual(await (await request("/api/equipment")).json(), []);
  const created = await request("/api/equipment", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "  Lab computer  ", category: "Computing", serial: "PC-001", location: "B101", status: "available", notes: "Shared computer" })
  });
  assert.equal(created.status, 201);
  const item = await created.json();
  assert.equal(item.name, "Lab computer");
  assert.equal(item.serial, "PC-001");
  assert.equal(item.history.length, 1);
  assert.equal(typeof item.updated, "number");
  for (let i = 0; i < 2; i++) {
    const response = await request(`/api/equipment/${item.id}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: '{"status":"maintenance"}'
    });
    assert.equal(response.status, 200);
    const updated = await response.json();
    assert.equal(updated.status, "maintenance");
    assert.deepEqual(updated.history.map(h => h.status), ["available", "maintenance"]);
  }
  assert.equal((await (await request("/api/equipment")).json())[0].status, "maintenance");
  assert.equal((await request(`/api/equipment/${item.id}`, { method: "DELETE" })).status, 204);
  assert.deepEqual(await (await request("/api/equipment")).json(), []);
  assert.equal((await request(`/api/equipment/${item.id}`, { method: "DELETE" })).status, 404);
});

test("rejects invalid writes and malformed JSON without changing inventory", async t => {
  const request = await inventoryApi(t);
  for (const body of ['{"name":"","category":"Computing","status":"available"}', '{"name":"PC","category":"bad","status":"available"}', '{"name":"PC","category":"Computing","status":"bad"}', 'null', '{broken']) {
    const response = await request("/api/equipment", { method: "POST", headers: { "Content-Type": "application/json" }, body });
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, "string");
  }
  const oversized = await request("/api/equipment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notes: "x".repeat(17000) }) });
  assert.equal(oversized.status, 413);
  assert.deepEqual(await (await request("/api/equipment")).json(), []);
  assert.equal((await request("/api/equipment/999", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: '{"status":"out"}' })).status, 404);
});

test("rejects malformed equipment IDs without querying the database", async t => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(
    `http://127.0.0.1:${server.address().port}/api/equipment/not-an-id`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: '{"status":"out"}' }
  );

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "Equipment ID must be a positive integer."
  });
});

test("returns a JSON 404 for unknown API routes", async t => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/unknown`);

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: "API endpoint not found." });
});
