import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.js";

const makeRequest = (path, body, ip = "192.0.2.10", origin = "https://lumora.test") =>
  new Request("https://lumora.test" + path, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": ip,
    },
    body: JSON.stringify(body),
  });

const assets = { fetch: async () => new Response("LUMORA") };

test("health reports missing bindings accurately", async () => {
  const response = await worker.fetch(new Request("https://lumora.test/api/health"), {}, {});
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), {
    ok: false,
    service: "LUMORA AI Image Studio",
    bindings: { ai: false, assets: false },
  });
});

test("health succeeds when AI and assets bindings exist", async () => {
  const response = await worker.fetch(
    new Request("https://lumora.test/api/health"),
    { AI: {}, ASSETS: assets },
    {},
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).ok, true);
});

test("story endpoint returns generated Georgian story text", async () => {
  let calledModel = "";
  const env = {
    AI: {
      run: async (model, input) => {
        calledModel = model;
        assert.equal(input.messages[1].content.includes("ჩემი იდეა"), true);
        return { choices: [{ message: { content: "სათაური\nეპიზოდი 1" } }] };
      },
    },
    ASSETS: assets,
  };
  const response = await worker.fetch(
    makeRequest("/api/generate-story", { idea: "ჩემი იდეა", count: 3 }, "192.0.2.11"),
    env,
    {},
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).story, "სათაური\nეპიზოდი 1");
  assert.equal(calledModel, "@cf/zai-org/glm-4.7-flash");
});

test("story endpoint rejects cross-origin requests", async () => {
  const response = await worker.fetch(
    makeRequest("/api/generate-story", { idea: "ტესტი" }, "192.0.2.12", "https://evil.test"),
    { AI: { run: async () => ({ response: "არ უნდა გამოიძახოს" }) }, ASSETS: assets },
    {},
  );
  assert.equal(response.status, 403);
});

test("story endpoint rejects missing and oversized ideas", async () => {
  const env = { AI: { run: async () => ({ response: "ok" }) }, ASSETS: assets };
  const missing = await worker.fetch(makeRequest("/api/generate-story", {}, "192.0.2.13"), env, {});
  const oversized = await worker.fetch(
    makeRequest("/api/generate-story", { idea: "ა".repeat(2501) }, "192.0.2.14"),
    env,
    {},
  );
  assert.equal(missing.status, 400);
  assert.equal(oversized.status, 400);
});

test("story endpoint applies a per-isolate short-window request limit", async () => {
  const env = { AI: { run: async () => ({ response: "ok" }) }, ASSETS: assets };
  const ip = "192.0.2.15";
  const statuses = [];
  for (let n = 0; n < 4; n++) {
    const response = await worker.fetch(
      makeRequest("/api/generate-story", { idea: "ტესტი" }, ip),
      env,
      {},
    );
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 429]);
});

test("image endpoint translates Georgian prompt and returns image data", async () => {
  const calls = [];
  const env = {
    AI: {
      run: async (model, input) => {
        calls.push({ model, input });
        if (model === "@cf/zai-org/glm-4.7-flash") {
          return { response: "A little girl wearing a red dress, standing in a flower-filled meadow, holding a bouquet of flowers." };
        }
        if (model === "@cf/black-forest-labs/flux-1-schnell") {
          assert.match(input.prompt, /little girl wearing a red dress/);
          assert.match(input.prompt, /Portrait composition/);
          return { image: "ZmFrZQ==" };
        }
        throw new Error("Unexpected model: " + model);
      },
    },
    ASSETS: assets,
  };
  const response = await worker.fetch(
    makeRequest("/api/generate-image", { prompt: "ზღაპრული სასახლე", orientation: "landscape" }, "192.0.2.16"),
    env,
    {},
  );
  assert.equal(response.status, 200);
  assert.match((await response.json()).dataURI, /^data:image\/jpeg/);
  assert.deepEqual(calls.map((call) => call.model), [
    "@cf/zai-org/glm-4.7-flash",
    "@cf/black-forest-labs/flux-1-schnell",
  ]);
  assert.match(calls[0].input.messages[1].content, /ზღაპრული სასახლე/);
});

test("unknown routes are served by static assets", async () => {
  const response = await worker.fetch(
    new Request("https://lumora.test/"),
    { ASSETS: assets },
    {},
  );
  assert.equal(await response.text(), "LUMORA");
});
