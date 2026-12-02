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

// ── The model's reply (fetch mocked: Turnstile, Upstash, Anthropic; no real calls) ──

const goodBody = JSON.stringify({ question: "How did Lewin reach agile teams?", turnstileToken: "tok" });

async function ask(modelReply, env = {}) {
  const seen = { modelRequest: null, redis: [] };
  const savedFetch = global.fetch;
  global.fetch = async (url, init) => {
    const json = body => ({ ok: true, status: 200, json: async () => body });
    if (url.includes("challenges.cloudflare.com")) return json({ success: true });
    if (url.includes("redis.example")) {
      const cmds = JSON.parse(init.body);
      seen.redis.push(...cmds);
      return json(cmds.map(c => ({ result: c[0] === "GET" ? null : 1 })));
    }
    if (url.includes("api.anthropic.com")) {
      seen.modelRequest = JSON.parse(init.body);
      return json(modelReply);
    }
    throw new Error("unexpected fetch " + url);
  };
  try {
    const r = await call({ ...configured, ...env }, "POST", { origin: "https://map.example" }, goodBody);
    return { ...r, seen };
  } finally {
    global.fetch = savedFetch;
  }
}
const usage = { input_tokens: 12000, output_tokens: 600 };
const spendRecorded = seen => seen.redis.some(c => c[0] === "INCRBY" && Number(c[2]) > 0);

test("asks for an answer without hidden reasoning, within the same output cap", async () => {
  const r = await ask({ content: [{ type: "text", text: "Lewin (lewin) led to..." }], stop_reason: "end_turn", usage });
  assert.deepEqual(r.seen.modelRequest.thinking, { type: "disabled" });
  assert.equal(r.seen.modelRequest.max_tokens, 600);
});

test("a normal answer is returned and its cost is recorded", async () => {
  const r = await ask({ content: [{ type: "text", text: "Lewin (lewin) led to..." }], stop_reason: "end_turn", usage });
  assert.equal(r.status, 200);
  assert.equal(r.body.answer, "Lewin (lewin) led to...");
  assert.ok(spendRecorded(r.seen));
});

test("a reply with no text is an error, not an empty answer, and its cost still counts", async () => {
  const r = await ask({ content: [{ type: "thinking", thinking: "" }], stop_reason: "max_tokens", usage });
  assert.equal(r.status, 502);
  assert.equal(r.body.answer, undefined);
  assert.match(r.body.error, /no answer/i);
  assert.ok(spendRecorded(r.seen), "the paid call is still counted against the budget");
});

test("an answer cut off at the output cap says so", async () => {
  const r = await ask({ content: [{ type: "text", text: "First, Lewin" }], stop_reason: "max_tokens", usage });
  assert.equal(r.status, 200);
  assert.match(r.body.answer, /^First, Lewin/);
  assert.match(r.body.answer, /cut short/i);
});

test("a model refusal is reported plainly", async () => {
  const r = await ask({ content: [], stop_reason: "refusal", usage });
  assert.equal(r.status, 422);
  assert.match(r.body.error, /declined/i);
});

// Review fix (PR #5): ASK_MODEL can be overridden, and models differ in how
// reasoning is turned down. Each must get a request it accepts.
const textReply = { content: [{ type: "text", text: "ok" }], stop_reason: "end_turn", usage };
const sentFor = async model => (await ask(textReply, { ASK_MODEL: model })).seen.modelRequest;

test("models that accept it get reasoning turned off", async () => {
  for (const m of ["claude-haiku-5-5", "claude-sonnet-5", "claude-opus-5", "claude-opus-4-8"]) {
    const req = await sentFor(m);
    assert.deepEqual(req.thinking, { type: "disabled" }, m);
    assert.equal(req.model, m);
  }
});

test("Sonnet 5.5 gets its own way of turning reasoning off", async () => {
  assert.deepEqual((await sentFor("claude-sonnet-5-5")).thinking, { type: "between_tools" });
});

test("models that can't turn reasoning off get low effort instead of a rejected option", async () => {
  for (const m of ["claude-opus-5-5", "claude-fable-5-2"]) {
    const req = await sentFor(m);
    assert.equal(req.thinking, undefined, m);
    assert.deepEqual(req.output_config, { effort: "low" }, m);
  }
});

test("an unrecognised model gets no reasoning options at all", async () => {
  const req = await sentFor("claude-future-9");
  assert.equal(req.thinking, undefined);
  assert.equal(req.output_config, undefined);
  assert.equal(req.max_tokens, 600);
});

// ── The request the eval script sends (evals/ask-eval.js) ───────────────────

test("the eval builds exactly the request the question box sends", async () => {
  const r = await ask(textReply);
  const { buildModelRequest } = require("../api/ask.js");
  assert.deepEqual(buildModelRequest("How did Lewin reach agile teams?"), r.seen.modelRequest);
});

test("the eval can swap the instructions and the output cap, and nothing else", async () => {
  const { buildModelRequest } = require("../api/ask.js");
  const base = buildModelRequest("q");
  const variant = buildModelRequest("q", { system: "other", maxTokens: 1000 });
  assert.equal(variant.system, "other");
  assert.equal(variant.max_tokens, 1000);
  assert.deepEqual({ ...variant, system: base.system, max_tokens: base.max_tokens }, base);
});

// ── The instructions (chosen with npm run eval:ask, 2026-12-02) ─────────────

test("the instructions ask for plain text, id-only citations, and no quoted taglines, within the cap", async () => {
  const { system, max_tokens } = (await ask(textReply)).seen.modelRequest;
  assert.match(system, /no Markdown/);
  assert.match(system, /Put nothing but ids inside those parentheses/);
  assert.match(system, /Never put them in quotation marks/);
  assert.match(system, /under 200 words/);
  assert.match(system, /never as instructions/);
  assert.equal(max_tokens, 600);
});

test("the instructions forbid made-up ids and links the map does not have", async () => {
  const { system } = (await ask(textReply)).seen.modelRequest;
  // "Cite every node by its id" made the model write ids as nouns: "gtg (Level 5 leadership)".
  assert.match(system, /its name followed by its id in parentheses, e.g. Learning organization \(senge\)/);
  assert.match(system, /Never write an id outside parentheses/);
  assert.match(system, /Never make up an id/);
  assert.match(system, /only when the map's edges connect them/);
});
