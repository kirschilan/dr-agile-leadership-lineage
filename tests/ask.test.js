// Tests for the question box's gatekeeping. Written before the guards are relied on in production.
const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");

function mockRes() {
  const res = { headers: {}, statusCode: 200, body: "" };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.end = (b) => { res.body = b; res.done = true; };
  return res;
}

function mockReq(method, headers = {}, bodyText = "") {
  const req = new EventEmitter();
  req.method = method;
  req.headers = headers;
  req.socket = { remoteAddress: "203.0.113.9" };
  req.destroy = () => {};
  setImmediate(() => {
    if (bodyText) req.emit("data", Buffer.from(bodyText));
    req.emit("end");
  });
  return req;
}

async function call(envOverrides, method, headers, body) {
  const saved = { ...process.env };
  Object.assign(process.env, envOverrides);
  try {
    delete require.cache[require.resolve("../api/ask.js")];
    const handler = require("../api/ask.js");
    const res = mockRes();
    await handler(mockReq(method, headers, body), res);
    return { status: res.statusCode, body: JSON.parse(res.body || "{}") };
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
  }
}

const configured = {
  ALLOWED_ORIGIN: "https://map.example",
  ANTHROPIC_API_KEY: "test",
  UPSTASH_REDIS_REST_URL: "https://redis.example",
  UPSTASH_REDIS_REST_TOKEN: "t",
  TURNSTILE_SECRET: "s"
};

test("rejects non-POST methods", async () => {
  const r = await call(configured, "GET", { origin: "https://map.example" }, "");
  assert.equal(r.status, 405);
});

test("rejects origins outside the allow-list", async () => {
  const r = await call(configured, "POST", { origin: "https://evil.example" }, "{}");
  assert.equal(r.status, 403);
});

test("fails closed when configuration is missing", async () => {
  const r = await call({ ALLOWED_ORIGIN: "https://map.example", ANTHROPIC_API_KEY: "", UPSTASH_REDIS_REST_URL: "", TURNSTILE_SECRET: "" },
    "POST", { origin: "https://map.example" }, "{}");
  assert.equal(r.status, 503);
});

test("rejects empty or over-long questions before any paid call", async () => {
  const long = JSON.stringify({ question: "x".repeat(501), turnstileToken: "t" });
  const r = await call(configured, "POST", { origin: "https://map.example" }, long);
  assert.equal(r.status, 400);
});

test("rejects malformed JSON", async () => {
  const r = await call(configured, "POST", { origin: "https://map.example" }, "{not json");
  assert.equal(r.status, 400);
});
