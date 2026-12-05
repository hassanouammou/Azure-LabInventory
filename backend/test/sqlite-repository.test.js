const test = require("node:test");
const assert = require("node:assert/strict");
const { createSqliteRepository } = require("../../database/sqlite-repository");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

test("retains records after reopening and cascades history deletion", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "lab-inventory-"));
  const filename = path.join(directory, "inventory.db");
  let repo;
  let inspector;
  try {
    repo = createSqliteRepository(filename);
    const item = await repo.create({ name: "Computer", category: "Computing", status: "available" });
    await repo.setStatus(item.id, "maintenance");
    await repo.close();
    repo = createSqliteRepository(filename);
    const [saved] = await repo.list();
    assert.equal(saved.id, item.id);
    assert.equal(saved.status, "maintenance");
    assert.equal(saved.history.length, 2);
    inspector = new DatabaseSync(filename);
    assert.equal(inspector.prepare("SELECT count(*) AS total FROM EquipmentStatusHistory").get().total, 2);
    await repo.remove(item.id);
    assert.equal(inspector.prepare("SELECT count(*) AS total FROM EquipmentStatusHistory").get().total, 0);
  } finally {
    inspector?.close();
    await repo?.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("initializes SQLite and tracks equipment status history", async t => {
  const repo = createSqliteRepository(":memory:");
  t.after(() => repo.close());
  await repo.init();
  await repo.health();
  assert.deepEqual(await repo.list(), []);

  const item = await repo.create({
    name: "Lab computer", category: "Computing", status: "available"
  });
  assert.equal(item.history.length, 1);
  assert.equal(item.history[0].status, "available");
  const updated = await repo.setStatus(item.id, "in_use");
  assert.equal(updated.status, "in_use");
  assert.deepEqual(updated.history.map(h => h.status), ["available", "in_use"]);
  assert.equal((await repo.setStatus(item.id, "in_use")).history.length, 2);
  assert.equal(await repo.remove(item.id), true);
  assert.deepEqual(await repo.list(), []);
  assert.equal(await repo.setStatus(item.id, "available"), null);
});
