// Tests for the data validator's core rules. Written before scripts/validate-lib.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { validateData } = require("../scripts/validate-lib.js");

const good = () => ({
  nodes: [
    { id: "a", y: 1950, band: "roots", p: "systems", name: "A", era: "1950", tags: ["one"], start: "src", change: "c", tension: [], works: [] },
    { id: "b", y: 1990, band: "modern", p: "practice", name: "B", era: "1990", tags: ["two", "three"], start: "src", change: "c", tension: ["a"], works: [{ t: "W", k: "theory" }] }
  ],
  edges: [{ from: "a", to: "b", type: "inh" }]
});

test("valid data has no errors", () => {
  assert.deepEqual(validateData(good().nodes, good().edges), []);
});

test("an edge that runs backwards in time is rejected", () => {
  const d = good();
  d.edges = [{ from: "b", to: "a", type: "inh" }];
  const errs = validateData(d.nodes, d.edges);
  assert.ok(errs.some(e => /backwards in time/.test(e)), errs.join("\n"));
});

test("an edge to an unknown node is rejected", () => {
  const d = good();
  d.edges = [{ from: "a", to: "nope", type: "loo" }];
  assert.ok(validateData(d.nodes, d.edges).some(e => /unknown target/.test(e)));
});

test("duplicate ids are rejected", () => {
  const d = good();
  d.nodes[1].id = "a";
  assert.ok(validateData(d.nodes, d.edges).some(e => /duplicate id/.test(e)));
});

test("tags must have one to three entries", () => {
  const d = good();
  d.nodes[0].tags = [];
  assert.ok(validateData(d.nodes, d.edges).some(e => /1–3 entries/.test(e)));
});

test("unknown lineage type is rejected", () => {
  const d = good();
  d.edges[0].type = "maybe";
  assert.ok(validateData(d.nodes, d.edges).some(e => /type must be/.test(e)));
});

test("tension must point to existing nodes", () => {
  const d = good();
  d.nodes[1].tension = ["ghost"];
  assert.ok(validateData(d.nodes, d.edges).some(e => /unknown node "ghost"/.test(e)));
});

// ── Unlinked nodes (owner decision, December 2026) ──────────────────────────
// A node with no lineage link in or out floats free on the map. Each one must be
// accepted here with the reason; a new unlinked node fails until it is linked or added.
const { unlinkedNodes } = require("../scripts/validate-lib.js");
const fs = require("fs");
const path = require("path");
const readData = f => JSON.parse(fs.readFileSync(path.join(__dirname, "../data", f), "utf8"));

const ACCEPTED_UNLINKED = {
  leadership: "Fiedler and Hersey & Blanchard build on the Ohio State studies and Reddin, which are not on the map.",
  freedom: "No source found tying the Netflix deck to an earlier node or a later one to it.",
  alliance: "No source found tying Tours of Duty to an earlier node.",
  "second-order": "Its cybernetics comes from Bateson's project, not from Forrester or Beer (sysdyn); no source found tying Dialogic OD to it.",
  goleman: "Primal Leadership only compares its visionary style with Burns's transformational leaders; no source shows Burns or another node shaping it, or a later node building on it."
};

test("a node with no lineage link in or out is reported as unlinked", () => {
  const d = good();
  d.nodes.push({ ...d.nodes[0], id: "c" });
  assert.deepEqual(unlinkedNodes(d.nodes, d.edges), ["c"]);
});

test("tension alone does not count as a link", () => {
  const d = good();
  d.edges = [];
  assert.deepEqual(unlinkedNodes(d.nodes, d.edges).sort(), ["a", "b"]);
});

test("every unlinked node on the map is an accepted one, and every accepted one is still unlinked", () => {
  assert.deepEqual(unlinkedNodes(readData("nodes.json"), readData("edges.json")).sort(), Object.keys(ACCEPTED_UNLINKED).sort());
});
