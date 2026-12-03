// Tests for public/map-lib.js: the browser-side logic behind "Add your own node",
// "Propose for the public map", and the question box. Pure functions, no DOM.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const lib = require("../public/map-lib.js");
const { validateData } = require("../scripts/validate-lib.js");

const root = path.join(__dirname, "..");
const nodes = JSON.parse(fs.readFileSync(path.join(root, "data/nodes.json"), "utf8"));
const edges = JSON.parse(fs.readFileSync(path.join(root, "data/edges.json"), "utf8"));
const issueTemplate = fs.readFileSync(path.join(root, ".github/ISSUE_TEMPLATE/request-node.yml"), "utf8");

const draft = (over = {}) => ({
  name: "Example method",
  year: "2012",
  p: "practice",
  era: "2012 · A. Author",
  source: "Author, Example Book (2012)",
  tagline: "First short phrase.\nSecond short phrase.",
  why: "What it changes in practice.",
  links: [{ from: "senge", type: "loo" }],
  ...over
});

// ── Turning the form into a node ────────────────────────────────────────────

test("a complete draft becomes a node that passes the repo's own data rules", () => {
  const r = lib.draftToNode(draft(), nodes);
  assert.deepEqual(r.errors, []);
  assert.equal(r.node.name, "Example method");
  assert.equal(r.node.y, 2012);
  assert.deepEqual(r.node.tags, ["First short phrase.", "Second short phrase."]);
  assert.deepEqual(r.edges, [{ from: "senge", to: r.node.id, type: "loo" }]);
  assert.deepEqual(validateData([...nodes, r.node], [...edges, ...r.edges]), []);
});

test("a draft without a source is rejected", () => {
  const r = lib.draftToNode(draft({ source: "  " }), nodes);
  assert.ok(r.errors.some(e => /source/i.test(e)), r.errors.join("\n"));
});

test("a start year outside 1800 to next year is rejected", () => {
  assert.ok(lib.draftToNode(draft({ year: "1700" }), nodes).errors.some(e => /year/i.test(e)));
  assert.ok(lib.draftToNode(draft({ year: "abc" }), nodes).errors.some(e => /year/i.test(e)));
});

test("an unknown paradigm lane is rejected", () => {
  assert.ok(lib.draftToNode(draft({ p: "astrology" }), nodes).errors.some(e => /lane/i.test(e)));
});

test("more than three taglines is rejected", () => {
  const r = lib.draftToNode(draft({ tagline: "a\nb\nc\nd" }), nodes);
  assert.ok(r.errors.some(e => /tagline/i.test(e)));
});

test("a link from a later node is rejected, because edges run forward in time", () => {
  // devops starts 2009; a 1990 node cannot inherit from it.
  const r = lib.draftToNode(draft({ year: "1990", links: [{ from: "devops", type: "inh" }] }), nodes);
  assert.ok(r.errors.some(e => /later|forward|before/i.test(e)), r.errors.join("\n"));
});

test("a link to an unknown node or with an unknown type is rejected", () => {
  assert.ok(lib.draftToNode(draft({ links: [{ from: "nope", type: "inh" }] }), nodes).errors.length);
  assert.ok(lib.draftToNode(draft({ links: [{ from: "senge", type: "xyz" }] }), nodes).errors.length);
});

test("a new node never reuses an existing id", () => {
  const r = lib.draftToNode(draft({ name: "Theory U", year: "2010" }), nodes);
  assert.ok(!nodes.some(n => n.id === r.node.id), r.node.id);
});

// ── Proposing a node for the public map ─────────────────────────────────────

test("the proposal link opens the repo's request-to-add issue form", () => {
  const { node, edges: e } = lib.draftToNode(draft(), nodes);
  const url = new URL(lib.issueUrl(node, e, nodes, "kirschilan/dr-agile-leadership-lineage"));
  assert.equal(url.origin + url.pathname, "https://github.com/kirschilan/dr-agile-leadership-lineage/issues/new");
  assert.equal(url.searchParams.get("template"), "request-node.yml");
  assert.equal(url.searchParams.get("name"), "Example method");
  assert.equal(url.searchParams.get("year"), "2012");
  assert.equal(url.searchParams.get("source"), "Author, Example Book (2012)");
  assert.match(url.searchParams.get("lineage"), /senge -> example-method \(loosely inspired by\)/);
});

test("prefilled dropdown values match the issue form's options exactly", () => {
  const { node, edges: e } = lib.draftToNode(draft(), nodes);
  const url = new URL(lib.issueUrl(node, e, nodes, "o/r"));
  for (const field of ["kind", "paradigm"]) {
    const value = url.searchParams.get(field);
    assert.ok(issueTemplate.includes(`- ${value}\n`), `${field} "${value}" is not an option in request-node.yml`);
  }
  for (const p of Object.keys(lib.PARADIGMS)) {
    assert.ok(issueTemplate.includes(`- ${lib.PARADIGMS[p].label}\n`), `lane label for ${p} missing from the issue form`);
  }
});

test("the proposed node JSON is in the repo's shape, without browser-only fields", () => {
  const { node, edges: e } = lib.draftToNode(draft(), nodes);
  const json = JSON.parse(new URL(lib.issueUrl(node, e, nodes, "o/r")).searchParams.get("json"));
  assert.equal(json.local, undefined);
  assert.deepEqual(validateData([...nodes, json], edges), []);
});

// ── Keeping a visitor's own nodes in their browser ──────────────────────────

const memStore = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };

test("saved nodes load back", () => {
  const s = memStore();
  const r = lib.draftToNode(draft(), nodes);
  lib.saveLocal(s, [{ node: r.node, edges: r.edges }]);
  const back = lib.loadLocal(s, nodes);
  assert.equal(back.length, 1);
  assert.equal(back[0].node.name, "Example method");
});

test("broken or tampered storage loads as an empty list instead of breaking the page", () => {
  const throwing = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } };
  assert.deepEqual(lib.loadLocal(throwing, nodes), []);
  assert.doesNotThrow(() => lib.saveLocal(throwing, []));
  const s = memStore();
  s.setItem(lib.STORAGE_KEY, "{not json");
  assert.deepEqual(lib.loadLocal(s, nodes), []);
  s.setItem(lib.STORAGE_KEY, JSON.stringify([{ node: { id: "x", name: "<b>no year</b>" }, edges: [] }]));
  assert.deepEqual(lib.loadLocal(s, nodes), []);
});

test("a stored node that collides with a public id is dropped", () => {
  const s = memStore();
  const r = lib.draftToNode(draft(), nodes);
  r.node.id = "senge";
  lib.saveLocal(s, [{ node: r.node, edges: [] }]);
  assert.deepEqual(lib.loadLocal(s, nodes), []);
});

// ── Showing an answer from the question box ─────────────────────────────────

test("node ids in an answer become links; unknown ids stay as text", () => {
  const segs = lib.answerSegments("Systems thinking (senge) came from (sysdyn) and (madeup).", nodes);
  assert.deepEqual(segs.filter(s => s.id).map(s => s.id), ["senge", "sysdyn"]);
  assert.equal(segs.map(s => s.text).join(""), "Systems thinking (Learning organization) came from (System dynamics & cybernetics) and (madeup).");
});

test("answer text is returned as plain segments, never as markup", () => {
  const segs = lib.answerSegments("<img src=x onerror=alert(1)> (senge)", nodes);
  assert.equal(segs[0].text, "<img src=x onerror=alert(1)> (");
  assert.ok(segs.every(s => typeof s.text === "string"));
});

test("several ids in one bracket each become links", () => {
  const segs = lib.answerSegments("See (senge, argyris).", nodes);
  assert.deepEqual(segs.filter(s => s.id).map(s => s.id), ["senge", "argyris"]);
});

// ── Review fixes (PR #2) ────────────────────────────────────────────────────

test("the timeline range covers every node, including years before 1900 and after 2020", () => {
  assert.deepEqual(lib.yearRange(nodes), { min: 1900, max: 2020 });
  assert.deepEqual(lib.yearRange([...nodes, { y: 1800 }]), { min: 1800, max: 2020 });
  assert.deepEqual(lib.yearRange([...nodes, { y: 1847 }, { y: 2026 }]), { min: 1840, max: 2030 });
});

test("a proposal leaves out links from the visitor's own unpublished nodes", () => {
  // Codex repro: link two local nodes, propose only the second one.
  const a = lib.draftToNode(draft({ name: "My first idea", year: "2010" }), nodes);
  const known = [...nodes, a.node];
  const b = lib.draftToNode(draft({ name: "My second idea", year: "2015",
    links: [{ from: "senge", type: "loo" }, { from: a.node.id, type: "inh" }] }), known);
  const q = new URL(lib.issueUrl(b.node, b.edges, known, "o/r")).searchParams;

  const proposed = q.get("lineage").split("\n").filter(Boolean).map(line => {
    const m = line.match(/^(\S+) -> (\S+) \((.+)\)$/);
    const type = Object.keys(lib.EDGE_LABEL).find(k => lib.EDGE_LABEL[k] === m[3]);
    return { from: m[1], to: m[2], type };
  });
  assert.deepEqual(proposed.map(e => e.from), ["senge"]);
  assert.deepEqual(validateData([...nodes, JSON.parse(q.get("json"))], [...edges, ...proposed]), []);
  // The reviewer still learns about the unpublished link, as a note.
  assert.match(q.get("reason"), /My first idea/);
  assert.match(q.get("reason"), /not on the public map/);
});

// ── Successor links (issue #13) ─────────────────────────────────────────────
// A link with dir "out" says an existing, later node built on the new one.

test("an outgoing link makes the new node the source of the edge (Rugby -> Scrum)", () => {
  const r = lib.draftToNode(draft({ name: "Rugby test", year: "1986",
    links: [{ from: "scrum", type: "inh", dir: "out" }] }), nodes);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.edges, [{ from: r.node.id, to: "scrum", type: "inh" }]);
});

test("an outgoing link to a node that starts earlier is rejected, since links run forward in time", () => {
  const r = lib.draftToNode(draft({ year: "2000", links: [{ from: "scrum", type: "inh", dir: "out" }] }), nodes);
  assert.ok(r.errors.some(e => /forward in time/.test(e) && /Scrum/.test(e)), r.errors.join("; "));
});

test("a link without a direction still means the existing node came first", () => {
  const r = lib.draftToNode(draft({ links: [{ from: "senge", type: "loo" }] }), nodes);
  assert.deepEqual(r.edges, [{ from: "senge", to: r.node.id, type: "loo" }]);
  const explicit = lib.draftToNode(draft({ links: [{ from: "senge", type: "loo", dir: "in" }] }), nodes);
  assert.deepEqual(explicit.edges, r.edges);
});

test("an unknown direction is rejected", () => {
  const r = lib.draftToNode(draft({ links: [{ from: "senge", type: "loo", dir: "sideways" }] }), nodes);
  assert.ok(r.errors.some(e => /direction/i.test(e)), r.errors.join("; "));
});

test("repeats of the same link are dropped; links in each direction are kept", () => {
  const r = lib.draftToNode(draft({ year: "1990", links: [
    { from: "scrum", type: "loo", dir: "out" }, { from: "scrum", type: "loo", dir: "out" },
    { from: "senge", type: "loo", dir: "in" }] }), nodes);
  assert.deepEqual(r.edges.map(e => `${e.from}>${e.to}`), [`${r.node.id}>scrum`, `senge>${r.node.id}`]);
});

test("a proposal lists outgoing links in lineage and the data still passes the repo's rules", () => {
  const r = lib.draftToNode(draft({ name: "Rugby test", year: "1986", links: [
    { from: "tavistock", type: "loo" }, { from: "scrum", type: "inh", dir: "out" }] }), nodes);
  const q = new URL(lib.issueUrl(r.node, r.edges, nodes, "o/r")).searchParams;
  const lines = q.get("lineage").split("\n");
  assert.ok(lines.includes(`tavistock -> ${r.node.id} (loosely inspired by)`));
  assert.ok(lines.includes(`${r.node.id} -> scrum (inherited from)`));
  assert.match(q.get("reason"), /Builds on: Socio-technical systems/);
  assert.match(q.get("reason"), /Built on by: Scrum \(inherited from\)/);
  assert.doesNotMatch(q.get("reason"), /Builds on:.*Scrum/);
  const proposed = lines.map(l => { const m = l.match(/^(\S+) -> (\S+) \((.+)\)$/);
    return { from: m[1], to: m[2], type: Object.keys(lib.EDGE_LABEL).find(k => lib.EDGE_LABEL[k] === m[3]) }; });
  assert.deepEqual(validateData([...nodes, JSON.parse(q.get("json"))], [...edges, ...proposed]), []);
});

test("a saved node keeps its outgoing links; links to nodes that are gone are dropped", () => {
  const s = memStore();
  const r = lib.draftToNode(draft({ year: "1986", links: [{ from: "scrum", type: "inh", dir: "out" }] }), nodes);
  lib.saveLocal(s, [{ node: r.node, edges: [...r.edges, { from: r.node.id, to: "no-such-node", type: "loo" }] }]);
  const back = lib.loadLocal(s, nodes);
  assert.deepEqual(back[0].edges, [{ from: r.node.id, to: "scrum", type: "inh" }]);
});

test("removing a local node also removes every link to or from it (Codex review of PR #16)", () => {
  // Add B, then an earlier A with B as its successor; removing B must not leave A -> B behind.
  const b = lib.draftToNode(draft({ name: "Later idea", year: "2015" }), nodes);
  const a = lib.draftToNode(draft({ name: "Earlier idea", year: "2010",
    links: [{ from: "senge", type: "loo" }, { from: b.node.id, type: "inh", dir: "out" }] }), [...nodes, b.node]);
  const mine = [{ node: b.node, edges: b.edges }, { node: a.node, edges: a.edges }];
  const left = lib.removeLocal(mine, b.node.id);
  assert.deepEqual(left.map(m => m.node.id), [a.node.id]);
  assert.deepEqual(left[0].edges, [{ from: "senge", to: a.node.id, type: "loo" }]);
  const nowKnown = new Set([...nodes, ...left.map(m => m.node)].map(n => n.id));
  assert.ok(left.flatMap(m => m.edges).every(e => nowKnown.has(e.from) && nowKnown.has(e.to)));
});
