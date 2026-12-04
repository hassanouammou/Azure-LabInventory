const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { app } = require("../server");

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
