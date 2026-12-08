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

// ── Quick "Suggest to the map" (issue #14) ──────────────────────────────────
// A short request that goes straight to the issue form: no node is built or saved.

const sug = (over = {}) => ({ kind: "node", name: "Liberating Structures", year: "2014",
  source: "Lipmanowicz & McCandless, The Surprising Power of Liberating Structures (2014)",
  why: "Small facilitation patterns that spread participation.", ...over });
const params = r => new URL(r.url).searchParams;
const str = v => (v == null ? "" : String(v)).trim();

// Reads an issue form's fields (id, required, dropdown options) from its YAML. The
// forms are simple and hand-written, so a line scan is enough; no YAML dependency.
function formFields(file) {
  const text = fs.readFileSync(path.join(root, ".github/ISSUE_TEMPLATE", file), "utf8");
  return text.split(/\n  - type: /).slice(1).map(block => ({
    type: block.split("\n")[0].trim(),
    id: (block.match(/\n    id: (\S+)/) || [])[1],
    required: /\n      required: true/.test(block),
    options: [...block.matchAll(/\n        - (.+)/g)].map(m => m[1].trim())
  })).filter(f => f.id);
}
const suggestForm = formFields("suggest.yml");

test("every suggestion kind matches an option in the short suggestion form exactly", () => {
  const kindField = suggestForm.find(f => f.id === "kind");
  for (const k of Object.keys(lib.SUGGESTION_KINDS)) {
    assert.ok(kindField.options.includes(lib.SUGGESTION_KINDS[k]), k);
  }
  assert.deepEqual(Object.keys(lib.SUGGESTION_KINDS).sort(), ["correction", "link", "node", "work"]);
});

test("a new-node suggestion opens the issue form with kind, name, year, source and reason", () => {
  const r = lib.suggestionUrl(sug(), nodes, "o/r");
  assert.deepEqual(r.errors, []);
  const q = params(r);
  assert.ok(r.url.startsWith("https://github.com/o/r/issues/new?"));
  assert.equal(q.get("template"), "suggest.yml");
  assert.equal(q.get("kind"), lib.SUGGESTION_KINDS.node);
  assert.equal(q.get("title"), "[map] Liberating Structures");
  assert.equal(q.get("name"), "Liberating Structures");
  assert.equal(q.get("year"), "2014");
  assert.match(q.get("source"), /Lipmanowicz/);
  assert.match(q.get("reason"), /Small facilitation patterns/);
  assert.equal(q.get("json"), null);
});

test("a new node or work needs a name, a valid year, a source and a reason", () => {
  for (const kind of ["node", "work"]) {
    const extra = kind === "work" ? { node: "scrum" } : {};
    const r = lib.suggestionUrl(sug({ kind, ...extra, name: " ", year: "99", source: "", why: "" }), nodes, "o/r");
    assert.equal(r.url, null);
    for (const re of [/name/i, /year/i, /source/i, /why/i]) assert.ok(r.errors.some(e => re.test(e)), `${kind}: ${re}`);
  }
});

test("a new work names the existing node it belongs to", () => {
  const r = lib.suggestionUrl(sug({ kind: "work", name: "The Scrum Guide", year: "2010", node: "scrum" }), nodes, "o/r");
  assert.deepEqual(r.errors, []);
  assert.equal(params(r).get("kind"), lib.SUGGESTION_KINDS.work);
  assert.equal(params(r).get("title"), "[map] Work for Scrum: The Scrum Guide");
  assert.match(params(r).get("reason"), /For node: Scrum \(scrum\)/);
  assert.ok(lib.suggestionUrl(sug({ kind: "work", node: "" }), nodes, "o/r").errors.some(e => /node/i.test(e)));
  assert.ok(lib.suggestionUrl(sug({ kind: "work", node: "nope" }), nodes, "o/r").errors.some(e => /node/i.test(e)));
});

test("a new link between existing nodes goes into lineage and passes the repo's rules", () => {
  const r = lib.suggestionUrl({ kind: "link", from: "deming", to: "agile", type: "loo",
    source: "Some citation (2001)", why: "Shewhart cycle behind iterations." }, nodes, "o/r");
  assert.deepEqual(r.errors, []);
  const q = params(r);
  assert.equal(q.get("kind"), lib.SUGGESTION_KINDS.link);
  assert.equal(q.get("lineage"), "deming -> agile (loosely inspired by)");
  assert.match(q.get("title"), /Link: .+ → Agile Manifesto/);
  assert.deepEqual(validateData(nodes, [...edges, { from: "deming", to: "agile", type: "loo" }]), []);
});

test("a link must join two different known nodes, run forward in time, have a type and a source", () => {
  const link = (o) => lib.suggestionUrl({ kind: "link", from: "deming", to: "agile", type: "loo", source: "S", why: "W", ...o }, nodes, "o/r");
  assert.ok(link({ from: "nope" }).errors.some(e => /unknown|choose/i.test(e)));
  assert.ok(link({ to: "deming" }).errors.some(e => /different/i.test(e)));
  assert.ok(link({ from: "agile", to: "deming" }).errors.some(e => /forward in time/.test(e)));
  assert.ok(link({ type: "xyz" }).errors.some(e => /type/i.test(e)));
  assert.ok(link({ source: "" }).errors.some(e => /source/i.test(e)));
});

test("a correction names an existing node and says what is wrong; a source is optional", () => {
  const r = lib.suggestionUrl({ kind: "correction", node: "lewin", source: "", why: "Start year should be 1936." }, nodes, "o/r");
  assert.deepEqual(r.errors, []);
  assert.equal(params(r).get("kind"), lib.SUGGESTION_KINDS.correction);
  assert.match(params(r).get("title"), /Correction: Field theory/);
  assert.equal(params(r).get("name"), nodes.find(n => n.id === "lewin").name);
  assert.ok(lib.suggestionUrl({ kind: "correction", node: "", why: "x" }, nodes, "o/r").errors.some(e => /node/i.test(e)));
  assert.ok(lib.suggestionUrl({ kind: "correction", node: "lewin", why: "" }, nodes, "o/r").errors.some(e => /wrong|why/i.test(e)));
});

test("an unknown kind is rejected", () => {
  assert.ok(lib.suggestionUrl(sug({ kind: "poem" }), nodes, "o/r").errors.some(e => /kind/i.test(e)));
});

test("the visitor's own unpublished nodes can't be picked in a suggestion", () => {
  const mineNode = { ...nodes.find(n => n.id === "scrum"), id: "my-idea", name: "My idea", local: true };
  const r = lib.suggestionUrl({ kind: "correction", node: "my-idea", why: "x" }, [...nodes, mineNode], "o/r");
  assert.ok(r.errors.some(e => /node/i.test(e)));
});

test("long text is refused before the link gets too long for GitHub", () => {
  const ok = lib.suggestionUrl(sug({ source: "a".repeat(lib.SUGGESTION_LIMITS.source), why: "b".repeat(lib.SUGGESTION_LIMITS.why) }), nodes, "o/r");
  assert.deepEqual(ok.errors, []);
  assert.ok(ok.url.length < 8000);
  assert.ok(lib.suggestionUrl(sug({ why: "b".repeat(lib.SUGGESTION_LIMITS.why + 1) }), nodes, "o/r").errors.some(e => /under/i.test(e)));
  // Within the character limits but non-ASCII text grows when encoded in the URL.
  const wide = lib.suggestionUrl(sug({ source: "—".repeat(lib.SUGGESTION_LIMITS.source), why: "—".repeat(lib.SUGGESTION_LIMITS.why) }), nodes, "o/r");
  assert.equal(wide.url, null);
  assert.ok(wide.errors.some(e => /shorten/i.test(e)));
});

// ── Handoff to GitHub (Codex review of PR #18) ──────────────────────────────
// Checks the form the link opens, not just the link: every field that form requires
// must arrive filled, so the visitor isn't asked on GitHub for what the page left out.

const SAMPLES = {
  node: sug(),
  work: sug({ kind: "work", name: "The Scrum Guide", year: "2010", node: "scrum" }),
  link: { kind: "link", from: "deming", to: "agile", type: "loo", source: "S (2001)", why: "W" },
  correction: { kind: "correction", node: "lewin", source: "", why: "Start year should be 1936." }
};

test("every suggestion kind opens the short form with all of its required fields filled", () => {
  for (const [kind, s] of Object.entries(SAMPLES)) {
    const r = lib.suggestionUrl(s, nodes, "o/r");
    assert.deepEqual(r.errors, [], kind);
    const q = params(r);
    assert.equal(q.get("template"), "suggest.yml", kind);
    for (const f of suggestForm.filter(f => f.required)) {
      assert.ok(str(q.get(f.id)), `${kind}: required field "${f.id}" is empty`);
    }
    for (const id of q.keys()) {
      if (!["template", "title"].includes(id)) assert.ok(suggestForm.some(f => f.id === id), `${kind}: "${id}" is not a field of suggest.yml`);
    }
  }
});

test("the short form only requires what every kind provides (no era, lane, year or source)", () => {
  const required = suggestForm.filter(f => f.required).map(f => f.id).sort();
  assert.deepEqual(required, ["kind", "name", "reason"]);
});

test("the full Add flow opens request-node.yml with all of its required fields filled", () => {
  const full = formFields("request-node.yml");
  const { node, edges: e } = lib.draftToNode(draft({ era: "" }), nodes);
  const q = new URL(lib.issueUrl(node, e, nodes, "o/r")).searchParams;
  for (const f of full.filter(f => f.required)) assert.ok(str(q.get(f.id)), `required field "${f.id}" is empty`);
  for (const f of full.filter(f => f.type === "dropdown")) {
    if (q.get(f.id)) assert.ok(f.options.includes(q.get(f.id)), `"${q.get(f.id)}" is not an option of ${f.id}`);
  }
});

// ── Map filters, phase 1 (issue #19): link types and the shown count ────────

const ALL_LINKS = ["inh", "loo", "rea"];
const techIds = new Set(nodes.filter(n => n.tech).map(n => n.id));
const nonTechEdges = edges.filter(e => !techIds.has(e.from) && !techIds.has(e.to));

test("with every link type on and the tech lens on, every node and link is shown", () => {
  const c = lib.viewCounts(nodes, edges, { tech: true, links: ALL_LINKS });
  assert.deepEqual(c, { nodes: nodes.length, totalNodes: nodes.length, links: edges.length, totalLinks: edges.length });
});

test("with the tech lens off, tech nodes and their links are not shown", () => {
  const c = lib.viewCounts(nodes, edges, { tech: false, links: ALL_LINKS });
  assert.equal(c.nodes, nodes.length - techIds.size);
  assert.equal(c.links, nonTechEdges.length);
});

test("turning off 'loosely inspired by' drops exactly those links", () => {
  const f = { tech: true, links: ["inh", "rea"] };
  const shown = edges.filter(e => lib.edgeShown(e, nodes, f));
  assert.equal(shown.length, edges.length - edges.filter(e => e.type === "loo").length);
  assert.ok(shown.every(e => e.type !== "loo"));
  assert.equal(lib.viewCounts(nodes, edges, f).nodes, nodes.length, "nodes stay on the map");
});

test("with no link types on, no links are shown", () => {
  assert.equal(lib.viewCounts(nodes, edges, { tech: true, links: [] }).links, 0);
});

test("search and lane count only matching nodes; links are counted by what is drawn", () => {
  const f = { tech: true, links: ALL_LINKS, q: "scrum" };
  const c = lib.viewCounts(nodes, edges, f);
  assert.equal(c.nodes, nodes.filter(n => lib.nodeMatches(n, f)).length);
  assert.ok(c.nodes >= 1 && c.nodes < nodes.length);
  assert.equal(c.links, edges.length);
  const lane = lib.viewCounts(nodes, edges, { tech: true, links: ALL_LINKS, lanes: ["psychodynamic"] });
  assert.equal(lane.nodes, nodes.filter(n => n.p === "psychodynamic").length);
});

test("search matches name, era and taglines, ignoring case", () => {
  const scrum = nodes.find(n => n.id === "scrum");
  assert.ok(lib.nodeMatches(scrum, { q: "SCHWABER" }));
  assert.ok(lib.nodeMatches(scrum, { q: "sprints" }));
  assert.ok(!lib.nodeMatches(scrum, { q: "zzzz" }));
  assert.ok(lib.nodeMatches(scrum, {}));
});

test("the count mentions links only on the timeline, since Cards draws no lines (Codex review of PR #20)", () => {
  const c = { nodes: 38, totalNodes: 42, links: 48, totalLinks: 59 };
  assert.equal(lib.countLabel(c, "timeline"), "Showing 38 of 42 nodes · 48 of 59 links");
  assert.equal(lib.countLabel(c, "cards"), "Showing 38 of 42 nodes");
});

// ── Map filters, phase 2 (issue #19): trace a node's lineage ────────────────
// Ancestors (what it came from) and descendants (what came from it), followed
// along links; siblings that merely share an ancestor are not part of it.

test("tracing one step gives the node and its direct neighbours", () => {
  const t = lib.lineageOf("scrum", edges, 1);
  assert.deepEqual([...t].sort(), ["agile", "deming", "large-scale-scrum", "rugby", "scaled-agile", "scrum", "tavistock"]);
});

test("tracing all steps follows ancestors and descendants, not siblings", () => {
  const t = lib.lineageOf("scrum", edges, "all");
  for (const id of ["scrum", "rugby", "tavistock", "deming", "agile", "devops", "lean-sw"]) assert.ok(t.has(id), id);
  assert.ok(!t.has("lean"), "Lean shares an ancestor (Deming) but is neither upstream nor downstream of Scrum");
  assert.ok(!t.has("senge"));
});

test("tracing two steps stops after two links in each direction", () => {
  const two = lib.lineageOf("rugby", edges, 2);
  assert.ok(two.has("scrum") && two.has("agile"));
  assert.ok(!two.has("devops"), "devops is three links down from rugby");
  assert.ok(lib.lineageOf("rugby", edges, "all").has("devops"));
});

test("tracing only follows the links it is given", () => {
  const noLoo = edges.filter(e => e.type !== "loo");
  const t = lib.lineageOf("scrum", noLoo, "all");
  assert.ok(t.has("rugby") && t.has("agile"));
  assert.ok(!t.has("tavistock") && !t.has("deming"), "those reach Scrum only by 'loosely inspired' links");
});

test("while tracing, nodes outside the lineage are not shown and the count follows", () => {
  const f = { tech: true, links: ALL_LINKS, trace: lib.lineageOf("scrum", edges, 1) };
  const c = lib.viewCounts(nodes, edges, f);
  assert.equal(c.nodes, 7);
  assert.ok(edges.filter(e => lib.edgeShown(e, nodes, f)).every(e => f.trace.has(e.from) && f.trace.has(e.to)));
  assert.equal(lib.nodeVisible(nodes.find(n => n.id === "senge"), f), false);
});

// ── Map filters, phase 3 (issue #19): the Lenses panel ──────────────────────
const lensBase = (over = {}) => ({ tech: true, links: ALL_LINKS, ...over });
const local = { id: "mine-1", name: "My idea", y: 2015, p: "practice", band: "modern", era: "2015", tags: ["x"], local: true };

test("several lanes can be picked at once; a node in any of them matches", () => {
  const f = lensBase({ lanes: ["systems", "dialogic"] });
  const c = lib.viewCounts(nodes, edges, f);
  assert.equal(c.nodes, nodes.filter(n => n.p === "systems" || n.p === "dialogic").length);
  assert.ok(lib.nodeMatches(nodes.find(n => n.p === "systems"), f));
  assert.ok(!lib.nodeMatches(nodes.find(n => n.p === "practice"), f));
});

test("era bands and lanes combine: a node must be in a picked lane and a picked band", () => {
  const f = lensBase({ lanes: ["practice"], bands: ["modern"] });
  const want = nodes.filter(n => n.p === "practice" && n.band === "modern");
  assert.ok(want.length > 0);
  assert.equal(lib.viewCounts(nodes, edges, f).nodes, want.length);
  assert.ok(!lib.nodeMatches(nodes.find(n => n.p === "practice" && n.band !== "modern"), f));
});

test("dim mode keeps filtered-out nodes and their links on the map; hide mode removes them", () => {
  const out = nodes.find(n => n.p !== "systems");
  const dim = lensBase({ lanes: ["systems"] });
  const hide = lensBase({ lanes: ["systems"], hide: true });
  assert.equal(lib.nodeVisible(out, dim), true);
  assert.equal(lib.nodeMatches(out, dim), false);
  assert.equal(lib.nodeVisible(out, hide), false);
  assert.equal(lib.viewCounts(nodes, edges, dim).links, edges.length);
  const hidden = lib.viewCounts(nodes, edges, hide);
  assert.equal(hidden.links, edges.filter(e => [e.from, e.to].every(id => nodes.find(n => n.id === id).p === "systems")).length);
});

test("search only dims, even in hide mode", () => {
  const n = nodes.find(x => x.id === "senge");
  const f = lensBase({ q: "zzzz", hide: true });
  assert.equal(lib.nodeVisible(n, f), true);
  assert.equal(lib.nodeMatches(n, f), false);
});

test("bridge works only shows the 12 bridge works", () => {
  const f = lensBase({ bridge: true, hide: true });
  assert.equal(nodes.filter(n => n.bridge).length, 12);
  assert.equal(lib.viewCounts(nodes, edges, f).nodes, 12);
});

test("turning off my nodes hides the visitor's own nodes but no public ones", () => {
  const all = nodes.concat([local]);
  assert.equal(lib.viewCounts(all, edges, lensBase()).nodes, nodes.length + 1);
  assert.equal(lib.viewCounts(all, edges, lensBase({ mine: false })).nodes, nodes.length);
  assert.equal(lib.nodeVisible(local, lensBase({ mine: false })), false);
});

test("hide mode collapses lanes that were not picked; dim mode keeps every lane", () => {
  const lanes = ["humanistic", "psychodynamic", "systems", "dialogic", "practice"];
  assert.deepEqual(lib.lanesOnView(lanes, lensBase({ lanes: ["practice", "systems"], hide: true })), ["systems", "practice"]);
  assert.deepEqual(lib.lanesOnView(lanes, lensBase({ lanes: ["practice"] })), lanes);
  assert.deepEqual(lib.lanesOnView(lanes, lensBase({ hide: true })), lanes);
});

test("each active filter gets a chip naming it, and no chips when nothing is filtered", () => {
  assert.deepEqual(lib.activeFilters(lensBase({ tech: false, links: lib.DEFAULT_LINKS })), []);
  const chips = lib.activeFilters({
    tech: true, links: ["inh", "rea"], lanes: ["systems"], bands: ["roots"], bridge: true, mine: false, q: "lewin",
    tracing: { id: "scrum", name: "Scrum", depth: "all" }
  });
  const labels = chips.map(c => c.label);
  assert.deepEqual(labels, [
    "Lane: Systems & learning", "Era: Roots (to 1950s)", "Bridge works only", "My nodes hidden", "Tech threads on",
    "Links: reacted against", "Search: lewin", "Tracing: Scrum · all steps"
  ]);
  assert.equal(new Set(chips.map(c => c.key)).size, chips.length, "each chip has its own key");
});

test("removing one chip clears just that filter, and Clear all returns to the default view", () => {
  const f = { tech: true, links: ["inh", "loo"], lanes: ["systems", "practice"], bands: ["roots"], bridge: true, mine: false, q: "x",
    tracing: { id: "scrum", name: "Scrum", depth: 1 }, trace: new Set(["scrum"]), hide: true };
  const chips = lib.activeFilters(f);
  const lane = lib.clearFilter(f, chips.find(c => c.key === "lane:systems").key);
  assert.deepEqual(lane.lanes, ["practice"]);
  assert.deepEqual(lane.bands, ["roots"], "other filters stay");
  const loo = lib.clearFilter(f, chips.find(c => c.label === "Links: loosely inspired by").key);
  assert.deepEqual(loo.links, ["inh"]);
  const untraced = lib.clearFilter(f, chips.find(c => /^Tracing/.test(c.label)).key);
  assert.equal(untraced.tracing, null);
  assert.equal(untraced.trace, null);
  assert.equal(f.lanes.length, 2, "the original is not changed");
  const clear = lib.clearAll(f);
  assert.deepEqual(lib.activeFilters(clear), []);
  assert.equal(clear.hide, true, "dim or hide is a display setting, not a filter, so it stays");
});

test("bands are listed in time order with their titles", () => {
  assert.deepEqual(lib.BANDS.map(b => b.id), ["roots", "verticals", "bridges", "modern"]);
  assert.ok(nodes.every(n => lib.BANDS.some(b => b.id === n.band)));
});

test("in hide mode, tracing follows only links between nodes still on view (Codex review of PR #22)", () => {
  const f = lensBase({ tech: false, lanes: ["psychodynamic", "dialogic"], hide: true });
  const set = lib.lineageOnView("follett", "all", nodes, edges, f);
  assert.ok(!set.has("heifetz"), "Heifetz is only reached through hidden Practice and Humanistic nodes");
  assert.ok(!set.has("taylor") && !set.has("greenleaf"));
  assert.ok(set.has("dialogic-od"));
  // In dim mode the same lenses hide nothing, so the trace still goes through them.
  assert.ok(lib.lineageOnView("follett", "all", nodes, edges, { ...f, hide: false }).has("heifetz"));
  // An earlier trace set never narrows the next one.
  assert.ok(lib.lineageOnView("follett", "all", nodes, edges, { ...f, hide: false, trace: new Set(["follett"]) }).has("heifetz"));
});

// ── Map filters, phase 4 (issue #19): shareable view in the URL hash ────────
const hashKnown = { ids: nodes.map(n => n.id) };
const defaultView = lib.filtersFromHash("", hashKnown);

test("the default view has an empty hash, and an empty hash gives the default view", () => {
  assert.equal(lib.filtersToHash(defaultView), "");
  assert.deepEqual(defaultView, {
    view: "timeline", lanes: [], bands: [], links: ["inh"], bridge: false, mine: true,
    tech: false, hide: false, q: "", trace: null
  });
});

test("a view round-trips through the hash", () => {
  const v = { view: "cards", lanes: ["systems", "practice"], bands: ["modern"], links: ["inh", "rea"], bridge: true,
    mine: false, tech: true, hide: true, q: "action research & more", trace: { id: "scrum", depth: 2 } };
  const h = lib.filtersToHash(v);
  assert.ok(!h.startsWith("#"));
  assert.deepEqual(lib.filtersFromHash(h, hashKnown), v);
  assert.deepEqual(lib.filtersFromHash("#" + h, hashKnown), v, "a leading # is fine");
});

test("the issue's example link opens the view it describes", () => {
  const v = lib.filtersFromHash("#lanes=systems,practice&links=inh,rea&trace=scrum", hashKnown);
  assert.deepEqual(v.lanes, ["systems", "practice"]);
  assert.deepEqual(v.links, ["inh", "rea"]);
  assert.deepEqual(v.trace, { id: "scrum", depth: "all" });
});

test("unknown or tampered values in the hash are ignored, never kept", () => {
  const v = lib.filtersFromHash("#lanes=systems,<script>,astrology&eras=roots,jurassic&links=inh,zzz&trace=nobody&depth=9" +
    "&view=graph&bridge=yes&tech=1&q=" + "x".repeat(300) + "&evil=1", hashKnown);
  assert.deepEqual(v.lanes, ["systems"]);
  assert.deepEqual(v.bands, ["roots"]);
  assert.deepEqual(v.links, ["inh"]);
  assert.equal(v.trace, null, "a trace of an unknown node is dropped");
  assert.equal(v.view, "timeline");
  assert.equal(v.bridge, false, "only 1 turns a switch on");
  assert.equal(v.tech, true);
  assert.equal(v.q.length, 100, "search is capped");
  assert.ok(!("evil" in v));
  assert.deepEqual(lib.filtersFromHash("#trace=scrum&depth=9", hashKnown).trace, { id: "scrum", depth: "all" });
});

test("a broken hash never throws", () => {
  for (const h of ["#%E0%A4%A", "#q=%", "#&&==&", "#lanes", "#=x", null, undefined, 42]) {
    assert.doesNotThrow(() => lib.filtersFromHash(h, hashKnown), String(h));
  }
  assert.deepEqual(lib.filtersFromHash("#%E0%A4%A&lanes=systems", hashKnown).lanes, ["systems"]);
});

test("all link types off is kept as an empty list, not reset to all", () => {
  const h = lib.filtersToHash({ ...defaultView, links: [] });
  assert.equal(h, "links=");
  assert.deepEqual(lib.filtersFromHash(h, hashKnown).links, []);
});

test("search is capped by characters, never splitting an emoji, and the cap is the same live and in the hash (Codex review of PR #23)", () => {
  const edge = "a".repeat(99) + "😀";
  assert.equal(lib.capQuery(edge), edge, "100 characters, one of them an emoji, fit");
  assert.equal(lib.capQuery("a".repeat(99) + "😀😀"), edge);
  assert.equal(lib.capQuery("x\uD800y"), "xy", "a lone half of a pair is dropped");
  assert.doesNotThrow(() => lib.filtersToHash({ ...defaultView, q: edge }));
  assert.equal(lib.filtersFromHash(lib.filtersToHash({ ...defaultView, q: edge }), hashKnown).q, edge);
  assert.doesNotThrow(() => lib.filtersToHash({ ...defaultView, q: "a\uDC00" }));
  const long = "b".repeat(150);
  assert.equal(lib.filtersFromHash(lib.filtersToHash({ ...defaultView, q: lib.capQuery(long) }), hashKnown).q, lib.capQuery(long),
    "a capped live query reopens as the same query");
});

test("when Hide or a trace narrows the map, the timeline spans only the decades still shown (phone report, PR #23)", () => {
  // Psychodynamic alone in Hide mode: Bion (1961) and Heifetz (1994), not 1900–2020.
  assert.deepEqual(lib.viewRange(nodes, lensBase({ tech: false, lanes: ["psychodynamic"], hide: true })), { min: 1960, max: 2000 });
  const scrumOnly = lib.viewRange(nodes, lensBase({ trace: new Set(["scrum"]) }));
  assert.deepEqual(scrumOnly, { min: 1990, max: 2000 }, "a single year still gets one decade");
  // Without narrowing (dim mode, or nothing picked) the full 1900–2020 axis stays.
  assert.deepEqual(lib.viewRange(nodes, lensBase({ lanes: ["psychodynamic"] })), { min: 1900, max: 2020 });
  assert.deepEqual(lib.viewRange(nodes, lensBase({ hide: true })), { min: 1900, max: 2020 });
  // Nothing left on view: fall back to the full axis rather than an empty one.
  assert.deepEqual(lib.viewRange(nodes, lensBase({ trace: new Set(["no-such-node"]) })), { min: 1900, max: 2020 });
});

test("typing a multi-word search key by key keeps its spaces (Codex re-review of PR #23)", () => {
  let box = "";
  for (const ch of "theory u") box = lib.capQuery(box + ch);  // what the search box does on every keystroke
  assert.equal(box, "theory u");
  assert.equal(lib.capQuery("  lean  "), "  lean  ", "the editable text is kept as typed");
  assert.equal(lib.filtersToHash({ ...defaultView, q: "theory " }), "q=theory", "spaces at the ends are trimmed when shared");
  assert.equal(lib.filtersToHash({ ...defaultView, q: "   " }), "", "a search of only spaces is no search");
  assert.ok(lib.nodeMatches(nodes.find(n => n.id === "scrum"), { q: "scrum " }), "matching ignores spaces at the ends");
});

// ── Ask the map: only from the official origin ─────────────────────────────
const OFFICIAL = "https://dr-agile-leadership-lineage.vercel.app";

test("the question box is open on an origin in the allowed list", () => {
  assert.deepEqual(lib.askGate(OFFICIAL, [OFFICIAL]), { ok: true, official: OFFICIAL, here: false });
});

test("on a preview or other deployment URL the question box is closed and points to the official site", () => {
  const preview = "https://dr-agile-leadership-line-git-5ae29d-ilan-kirschenbaums-projects.vercel.app";
  assert.deepEqual(lib.askGate(preview, [OFFICIAL]), { ok: false, official: OFFICIAL, here: false });
  assert.equal(lib.askGate("http://localhost:8765", [OFFICIAL]).ok, false);
});

test("the origin must match exactly, as api/ask.js checks it", () => {
  assert.equal(lib.askGate(OFFICIAL, [OFFICIAL + "/"]).ok, false);
  assert.equal(lib.askGate("http://dr-agile-leadership-lineage.vercel.app", [OFFICIAL]).ok, false);
});

test("with no allowed origins configured the question box is closed, with no link to offer", () => {
  assert.deepEqual(lib.askGate(OFFICIAL, []), { ok: false, official: "", here: false });
  assert.deepEqual(lib.askGate(OFFICIAL, undefined), { ok: false, official: "", here: false });
});

test("the official link keeps the visitor's view", () => {
  assert.equal(lib.officialLink(OFFICIAL, "#view=cards&q=lewin"), OFFICIAL + "/#view=cards&q=lewin");
  assert.equal(lib.officialLink(OFFICIAL, ""), OFFICIAL + "/");
});

test("with no allowed origins, the official link falls back to the URL the build was given", () => {
  assert.deepEqual(lib.askGate("https://preview.example", [], OFFICIAL), { ok: false, official: OFFICIAL, here: false });
  assert.deepEqual(lib.askGate(OFFICIAL, [OFFICIAL], "https://other.example"), { ok: true, official: OFFICIAL, here: false });
});

test("on the official site itself with no allowed origins, the box is off with no link back to the same page (Codex review of PR #30)", () => {
  assert.deepEqual(lib.askGate(OFFICIAL, [], OFFICIAL), { ok: false, official: "", here: true });
  assert.equal(lib.askGate("https://preview.example", [], OFFICIAL).here, false);
});

// Issue #26: "Microsoft's Lost Decade" is a magazine article, and the form only offered
// "book, paper, or applied case". A work can be any citable piece; the source says where it appeared.
test("a suggested work can be an article or a talk, in the page and in both issue forms", () => {
  assert.match(lib.SUGGESTION_KINDS.work, /article/);
  assert.match(lib.SUGGESTION_KINDS.work, /talk/);
  for (const file of ["suggest.yml", "request-node.yml"]) {
    const kind = formFields(file).find(f => f.id === "kind");
    assert.ok(kind.options.includes(lib.SUGGESTION_KINDS.work), file);
  }
  const page = fs.readFileSync(path.join(root, "public/template.html"), "utf8");
  assert.match(page, /<option value="work">[^<]*article[^<]*<\/option>/);
});

test("the Source fields ask where the work appeared, not only author, title and year", () => {
  const page = fs.readFileSync(path.join(root, "public/template.html"), "utf8");
  for (const id of ["sSource", "fSource"]) {
    assert.match(page, new RegExp(`id="${id}"[^>]*placeholder="[^"]*where it appeared`), id);
  }
  for (const file of ["suggest.yml", "request-node.yml"]) {
    const text = fs.readFileSync(path.join(root, ".github/ISSUE_TEMPLATE", file), "utf8");
    const source = text.split(/\n  - type: /).find(b => /\n    id: source\n/.test(b));
    assert.match(source, /where it appeared/, file);
  }
});

// ── First load, part A (issue #31): fewer links by default ──────────────────
// Only "inherited from" links are drawn at first; a selected node always shows all its own links.
test("the default view draws only 'inherited from' links", () => {
  assert.deepEqual(lib.DEFAULT_LINKS, ["inh"]);
  const c = lib.viewCounts(nodes, edges, { tech: true, links: lib.DEFAULT_LINKS });
  assert.equal(c.links, edges.filter(e => e.type === "inh").length);
  assert.ok(c.links < edges.length);
});

test("a selected node shows all its own links, whatever the link filter", () => {
  const f = { tech: true, links: ["inh"], selected: "scrum" };
  const own = edges.filter(e => e.from === "scrum" || e.to === "scrum");
  assert.ok(own.some(e => e.type === "loo"), "Scrum has 'loosely inspired by' links to test with");
  for (const e of own) assert.equal(lib.edgeShown(e, nodes, f), true, `${e.from} → ${e.to}`);
  const other = edges.find(e => e.type === "loo" && e.from !== "scrum" && e.to !== "scrum");
  assert.equal(lib.edgeShown(other, nodes, f), false, "links that don't touch the selected node still follow the filter");
});

test("a selected node's own links still respect hidden nodes", () => {
  const f = { tech: false, links: ["inh"], selected: "scrum" };
  const toTech = edges.find(e => e.from === "scrum" && nodes.find(n => n.id === e.to).tech);
  assert.ok(toTech, "Scrum links to a tech node");
  assert.equal(lib.edgeShown(toTech, nodes, f), false);
});

test("the link count follows the selected node's exception", () => {
  const base = lib.viewCounts(nodes, edges, { tech: true, links: ["inh"] }).links;
  const sel = lib.viewCounts(nodes, edges, { tech: true, links: ["inh"], selected: "scrum" }).links;
  const extra = edges.filter(e => e.type !== "inh" && (e.from === "scrum" || e.to === "scrum")).length;
  assert.equal(sel, base + extra);
});

test("link types are written to the hash only when they differ from the default", () => {
  assert.equal(lib.filtersToHash({ ...defaultView, links: ["inh"] }), "");
  const all = lib.filtersToHash({ ...defaultView, links: ["inh", "loo", "rea"] });
  assert.equal(all, "links=inh,loo,rea");
  assert.deepEqual(lib.filtersFromHash(all, hashKnown).links, ["inh", "loo", "rea"]);
  const none = lib.filtersToHash({ ...defaultView, links: [] });
  assert.equal(none, "links=");
  assert.deepEqual(lib.filtersFromHash(none, hashKnown).links, []);
});

test("link chips name the change from the default, and clearing them restores the default", () => {
  assert.deepEqual(lib.activeFilters({ links: ["inh"] }), [], "the default shows no chip");
  const f = { links: ["loo"] };
  const labels = lib.activeFilters(f).map(c => c.label);
  assert.deepEqual(labels, ["No links: inherited from", "Links: loosely inspired by"]);
  assert.deepEqual(lib.clearAll(f).links, ["inh"]);
  const inhBack = lib.clearFilter(f, lib.activeFilters(f)[0].key);
  assert.deepEqual(inhBack.links.slice().sort(), ["inh", "loo"]);
});

// A trace must be the same when its shared URL is opened, where nothing is selected yet
// (Codex review of PR #37): the trace root carries the selected node's exception itself.
test("tracing from the hash follows the root's own non-default links without a selection", () => {
  const f = { tech: true, links: ["inh"] };
  const set = lib.lineageOnView("mcgregor", 1, nodes, edges, f);
  assert.ok(set.has("edmondson"), "McGregor → Edmondson is 'loosely inspired by', and McGregor is the root");
  assert.deepEqual([...set].sort(), [...lib.lineageOnView("mcgregor", 1, nodes, edges, { ...f, selected: "mcgregor" })].sort());
});

test("while tracing, the root's own links are drawn even with no node selected", () => {
  const f = { tech: true, links: ["inh"], tracing: { id: "mcgregor", name: "Theory X / Theory Y", depth: 1 },
    trace: lib.lineageOnView("mcgregor", 1, nodes, edges, { tech: true, links: ["inh"] }) };
  const e = edges.find(x => x.from === "mcgregor" && x.to === "edmondson");
  assert.equal(lib.edgeShown(e, nodes, f), true);
  assert.equal(lib.viewCounts(nodes, edges, f).links, edges.filter(x => lib.edgeShown(x, nodes, f)).length);
});

// ── Tension lines (issue #38) ───────────────────────────────────────────────
// "In tension with" is a fourth line type in the legend, off by default. Tensions are not
// lineage links: no direction, not traced, not counted.
test("tension lines are a line type that is off by default", () => {
  assert.deepEqual(lib.LINE_TYPES, ["inh", "loo", "rea", "ten"]);
  assert.ok(!lib.DEFAULT_LINKS.includes("ten"));
  assert.deepEqual(lib.LINK_TYPES, ["inh", "loo", "rea"], "link types (forms, edges) don't include tension");
  const [pair] = lib.tensionPairs(nodes).filter(p => p.a === "follett" || p.b === "follett");
  assert.equal(lib.tensionShown(pair, nodes, { tech: true, links: lib.DEFAULT_LINKS }), false);
  assert.equal(lib.tensionShown(pair, nodes, { tech: true, links: ["inh", "ten"] }), true);
});

test("each tension pair is drawn once, even when both nodes list it", () => {
  const pairs = lib.tensionPairs(nodes);
  const keys = pairs.map(p => [p.a, p.b].sort().join("|"));
  assert.equal(new Set(keys).size, keys.length, "no pair twice");
  assert.equal(keys.filter(k => k === "large-scale-scrum|scaled-agile").length, 1, "SAFe and LeSS list each other");
  assert.equal(keys.filter(k => k === "mayo|taylor").length, 1, "Mayo and Taylor list each other");
  const expected = new Set(nodes.flatMap(n => (n.tension || []).map(t => [n.id, t].sort().join("|"))));
  assert.equal(pairs.length, expected.size);
});

test("tension pairs skip ids that aren't on the map", () => {
  const pairs = lib.tensionPairs([{ id: "a", tension: ["b", "ghost"] }, { id: "b", tension: [] }]);
  assert.deepEqual(pairs.map(p => [p.a, p.b]), [["a", "b"]]);
});

test("a tension line is drawn only between visible nodes", () => {
  const pair = lib.tensionPairs(nodes).find(p => [p.a, p.b].sort().join("|") === "large-scale-scrum|scaled-agile");
  assert.equal(lib.tensionShown(pair, nodes, { tech: false, links: ["ten"] }), false, "both are tech nodes");
  assert.equal(lib.tensionShown(pair, nodes, { tech: true, links: ["ten"] }), true);
  const trace = new Set(["scaled-agile", "scrum"]);
  assert.equal(lib.tensionShown(pair, nodes, { tech: true, links: ["ten"], trace }), false, "LeSS is outside the trace");
});

test("a selected node doesn't turn tension lines on: off means off", () => {
  const pair = lib.tensionPairs(nodes).find(p => p.a === "scaled-agile" || p.b === "scaled-agile");
  assert.equal(lib.tensionShown(pair, nodes, { tech: true, links: ["inh"], selected: "scaled-agile" }), false);
});

test("tension lines are not traced and not counted as links", () => {
  const f = { tech: true, links: ["inh", "loo", "rea"] };
  const g = { ...f, links: [...f.links, "ten"] };
  assert.deepEqual(lib.viewCounts(nodes, edges, g), lib.viewCounts(nodes, edges, f));
  assert.deepEqual([...lib.lineageOnView("scaled-agile", "all", nodes, edges, g)].sort(),
    [...lib.lineageOnView("scaled-agile", "all", nodes, edges, f)].sort());
});

test("tension lines are kept in the hash, and the default writes nothing", () => {
  assert.equal(lib.filtersToHash({ ...defaultView, links: ["inh"] }), "");
  const h = lib.filtersToHash({ ...defaultView, links: ["inh", "ten"] });
  assert.equal(h, "links=inh,ten");
  assert.deepEqual(lib.filtersFromHash(h, hashKnown).links, ["inh", "ten"]);
  assert.deepEqual(lib.filtersFromHash("links=ten,bogus", hashKnown).links, ["ten"]);
});

test("a tension chip shows when the lines are on, and clearing it turns them off", () => {
  const f = { links: ["inh", "ten"] };
  const chips = lib.activeFilters(f);
  assert.deepEqual(chips.map(c => c.label), ["Links: in tension with"]);
  assert.deepEqual(lib.clearFilter(f, chips[0].key).links, ["inh"]);
  assert.deepEqual(lib.clearAll(f).links, ["inh"]);
});

// ── First load, part B (issue #31): compressed early decades ────────────────
// Years before 1950 hold few nodes, so they take less width; from 1950 on, the scale is unchanged.
test("decades from 1950 on keep their width on the timeline", () => {
  const s = lib.timeScale({ min: 1900, max: 2020 });
  assert.equal(s.x(1990) - s.x(1980), 10 * lib.TIME_SCALE.px);
  assert.equal(s.x(2020) - s.x(1950), 70 * lib.TIME_SCALE.px);
});

test("decades before 1950 are narrower", () => {
  const s = lib.timeScale({ min: 1900, max: 2020 });
  assert.ok(lib.TIME_SCALE.earlyPx < lib.TIME_SCALE.px);
  assert.equal(s.x(1920) - s.x(1910), 10 * lib.TIME_SCALE.earlyPx);
  assert.equal(s.x(1900), lib.TIME_SCALE.x0, "the axis starts at the left margin");
  assert.equal(s.x(1950), lib.TIME_SCALE.x0 + 50 * lib.TIME_SCALE.earlyPx, "no jump at 1950");
});

test("the compressed timeline is narrower than the old one, and keeps years in order", () => {
  const s = lib.timeScale({ min: 1900, max: 2020 });
  const old = y => lib.TIME_SCALE.x0 + (y - 1900) * lib.TIME_SCALE.px;
  assert.ok(s.x(2020) < old(2020));
  const ys = [...new Set(nodes.map(n => n.y))].sort((a, b) => a - b);
  for (let i = 1; i < ys.length; i++) assert.ok(s.x(ys[i]) > s.x(ys[i - 1]), `${ys[i - 1]} before ${ys[i]}`);
});

test("a view that starts at or after 1950 uses the full scale throughout", () => {
  const s = lib.timeScale({ min: 1960, max: 2000 });
  assert.equal(s.x(1960), lib.TIME_SCALE.x0);
  assert.equal(s.x(1970) - s.x(1960), 10 * lib.TIME_SCALE.px);
});

test("a view that starts before 1900 is compressed up to 1950 too", () => {
  const s = lib.timeScale({ min: 1800, max: 2020 });
  assert.equal(s.x(1800), lib.TIME_SCALE.x0);
  assert.equal(s.x(1850) - s.x(1840), 10 * lib.TIME_SCALE.earlyPx);
  assert.equal(s.x(2000) - s.x(1990), 10 * lib.TIME_SCALE.px);
});

test("the timeline fitted to a narrowed view keeps the same scale rules", () => {
  // Hide mode with only Psychodynamic fits 1960–2000 (viewRange): uniform full scale.
  const r = lib.viewRange(nodes, lensBase({ tech: false, lanes: ["psychodynamic"], hide: true }));
  const s = lib.timeScale(r);
  assert.equal(s.x(r.max) - s.x(r.min), (r.max - r.min) * lib.TIME_SCALE.px);
});

// ── Launch splash: welcome for new visitors, what's new for returning ones ──
const REL = [50, 46, 42].map(pr => ({ pr, date: "2026-12-0" + (pr % 9), title: "R" + pr, summary: "s" + pr }));

test("a new visitor gets the welcome", () => {
  assert.deepEqual(lib.splashFor({ seen: null, hasOwnNodes: false, storage: true }, REL), { kind: "welcome", releases: [] });
});

test("a returning visitor who has seen the latest release gets nothing", () => {
  assert.equal(lib.splashFor({ seen: 50, storage: true }, REL), null);
});

test("a returning visitor gets the releases since their last visit, newest first", () => {
  assert.deepEqual(lib.splashFor({ seen: 42, storage: true }, REL), { kind: "whatsnew", releases: REL.slice(0, 2) });
});

test("a visitor whose last release is older than all shown gets the latest three", () => {
  assert.deepEqual(lib.splashFor({ seen: 17, storage: true }, REL).releases.map(r => r.pr), [50, 46, 42]);
});

test("a visitor from before the splash, with own nodes saved, counts as returning", () => {
  assert.equal(lib.splashFor({ seen: null, hasOwnNodes: true, storage: true }, REL).kind, "whatsnew");
});

test("without browser storage there is no splash", () => {
  assert.equal(lib.splashFor({ seen: null, storage: false }, REL), null);
});

test("the stored marker is the latest release, and a bad stored value reads as none", () => {
  assert.equal(lib.splashMarker(REL), 50);
  assert.equal(lib.splashMarker([]), null);
  assert.equal(lib.readSeen("46"), 46);
  for (const bad of [null, "", "abc", "-3", "4.5"]) assert.equal(lib.readSeen(bad), null, String(bad));
});

test("closing the splash only moves the stored marker forward (another tab may have stored a newer one)", () => {
  assert.equal(lib.nextSeen(null, 46), 46);
  assert.equal(lib.nextSeen(42, 46), 46);
  assert.equal(lib.nextSeen(50, 46), 50);
  assert.equal(lib.nextSeen(46, null), 46);
  assert.equal(lib.nextSeen(null, null), null);
});

// Link routing: a link must not seem to pass through a node it doesn't touch.
const box = (x, y) => ({ x, y, w: 200, h: 30 });
const inside = (pt, b) => pt[0] > b.x && pt[0] < b.x + b.w && pt[1] > b.y && pt[1] < b.y + b.h;
const ROUTE = { gap: 16 };

test("a link with a clear path keeps its plain curve, from the source's right side to the target's left side", () => {
  const pos = { a: box(0, 0), b: box(400, 46) };
  const [r] = lib.routeLinks([{ a: "a", b: "b", type: "inh" }], pos, ROUTE);
  assert.equal(r.routed, false);
  assert.match(r.d, /^M200,15 C/);
  assert.deepEqual(r.points[r.points.length - 1], [400, 61]);
});

test("a link that only crosses behind a node at an angle keeps its plain curve (it doesn't look like it passes through)", () => {
  const pos = { a: box(0, 0), mid: box(350, 100), c: box(700, 200) };
  const [r] = lib.routeLinks([{ a: "a", b: "c", type: "inh" }], pos, ROUTE);
  assert.ok(r.points.some(pt => inside(pt, pos.mid)), "precondition: the curve crosses behind mid");
  assert.equal(r.routed, false);
});

test("a link that would run behind a node on its row goes around it, through the gap between rows", () => {
  const pos = { a: box(0, 0), mid: box(300, 0), c: box(700, 0) };
  const [r] = lib.routeLinks([{ a: "a", b: "c", type: "inh" }], pos, ROUTE);
  assert.equal(r.routed, true);
  assert.ok(!r.points.some(pt => inside(pt, pos.mid)), "never behind the middle node");
  assert.deepEqual(r.points[0], [200, 15]);
  assert.deepEqual(r.points[r.points.length - 1], [700, 15]);
});

test("a routed link never runs behind any node, even with neighbours right next to its ends", () => {
  const pos = { a: box(0, 46), n1: box(212, 46), mid: box(500, 46), c: box(900, 46), n2: box(688, 46), up: box(450, 0), down: box(450, 92) };
  const [r] = lib.routeLinks([{ a: "a", b: "c", type: "loo" }], pos, ROUTE);
  assert.equal(r.routed, true);
  for (const id of ["n1", "mid", "n2", "up", "down"]) assert.ok(!r.points.some(pt => inside(pt, pos[id])), id);
});

test("routed links sharing a gap get their own lanes, a few pixels apart, all inside the gap", () => {
  const pos = { a: box(0, 0), b: box(50, 46), mid: box(400, 0), mid2: box(450, 46), c: box(800, 0), d: box(850, 46) };
  const rs = lib.routeLinks([{ a: "a", b: "c", type: "inh" }, { a: "b", b: "d", type: "loo" }, { a: "a", b: "c", type: "rea" }], pos, ROUTE);
  assert.ok(rs.every(r => r.routed));
  const runs = rs.map(r => r.points.find(pt => pt[0] > 600 && pt[0] < 700)[1]);
  assert.equal(new Set(runs).size, 3, "three different heights: " + runs);
  for (const r of rs) for (const id of Object.keys(pos)) if (id !== r.a && id !== r.b) assert.ok(!r.points.some(pt => inside(pt, pos[id])), `${r.a}>${r.b} ${id}`);
});

test("when no single gap is clear, a routed link steps from one gap to another through a clear column", () => {
  // Owner review of #53: Sociocracy -> Holacracy with OKRs under the source and Beyond Budgeting
  // beside the target. Rows 40px apart, 10px gaps: the drop into the lower gap is blocked by
  // "under", the rise out of the upper gap by "beside", so only a step between gaps clears.
  const pos = { a: box(0, 0), under: box(80, 40), mid: box(700, 40), beside: box(1250, 40), c: box(1400, 80) };
  const [r] = lib.routeLinks([{ a: "a", b: "c", type: "inh" }], pos, { gap: 10 });
  assert.equal(r.routed, true);
  for (const id of ["under", "mid", "beside"]) assert.ok(!r.points.some(pt => inside(pt, pos[id])), id);
  assert.deepEqual(r.points[0], [200, 15]);
  assert.deepEqual(r.points[r.points.length - 1], [1400, 95]);
  const ys = new Set(r.points.filter(pt => pt[0] > 230 && pt[0] < 1370).map(pt => Math.round(pt[1])));
  assert.ok(ys.has(35) && ys.has(75), "runs in both gaps: " + [...ys]);
});

test("a link with no clear route still gets drawn, as its plain curve", () => {
  // A neighbour 5px from the source's right side leaves no room to turn.
  const pos = { a: box(0, 0), tight: box(205, 0), c: box(700, 0) };
  const [r] = lib.routeLinks([{ a: "a", b: "c", type: "inh" }], pos, ROUTE);
  assert.equal(r.routed, false);
  assert.match(r.d, /^M200,15 C/);
});

test("when every lane in one gap is taken, a routed link tries the next clear gap before sharing a lane", () => {
  // Owner review of #51: four same-row boxes, four links crossing the middle one, 10px gap (3 lanes).
  const pos = { a: box(0, 0), mid: box(300, 0), c: box(700, 0), d: box(950, 0) };
  const links = [["a", "c", "inh"], ["a", "c", "loo"], ["a", "c", "rea"], ["a", "d", "inh"]].map(([a, b, type]) => ({ a, b, type }));
  const rs = lib.routeLinks(links, pos, { gap: 10 });
  assert.ok(rs.every(r => r.routed));
  const runY = r => r.points.find(pt => pt[0] > 520 && pt[0] < 560)[1];
  const ys = rs.map(runY);
  assert.equal(new Set(ys).size, 4, "four separate runs: " + ys);
  assert.ok(ys.some(y => y < 0) && ys.some(y => y > 30), "uses the gaps above and below the row: " + ys);
});

// A selected node's panel lists only links to nodes on view. When some are hidden, it says so
// instead of claiming there are none (owner, PR #60: New view of safety showed "No mapped
// lineage links yet" while its one link, to DevOps, was hidden by the tech lens).
test("a panel note says how many links the tech lens hides, and how to show them", () => {
  const f = { tech: false };
  assert.equal(lib.hiddenLinksNote("new-view", edges, nodes, f), "1 link to a software idea is hidden. Turn on Tech threads to see it.");
  assert.equal(lib.hiddenLinksNote("new-view", edges, nodes, { tech: true }), null);
  const two = [{ from: "a", to: "t1", type: "loo" }, { from: "a", to: "t2", type: "inh" }];
  const ns = [{ id: "a" }, { id: "t1", tech: true }, { id: "t2", tech: true }];
  assert.equal(lib.hiddenLinksNote("a", two, ns, f), "2 links to software ideas are hidden. Turn on Tech threads to see them.");
});

test("a panel note counts links hidden by other filters, such as a trace, separately", () => {
  const es = [{ from: "a", to: "b", type: "loo" }, { from: "a", to: "t", type: "loo" }];
  const ns = [{ id: "a" }, { id: "b" }, { id: "t", tech: true }];
  const f = { tech: false, trace: new Set(["a"]) };
  assert.equal(lib.hiddenLinksNote("a", es, ns, f), "1 link to a software idea is hidden. Turn on Tech threads to see it. 1 more link is hidden by the current view.");
  assert.equal(lib.hiddenLinksNote("a", es, ns, { tech: true, trace: new Set(["a"]) }), "2 links are hidden by the current view.");
});

test("a panel note counts only links passed on, since links received always show", () => {
  const es = [{ from: "t", to: "a", type: "inh" }];
  const ns = [{ id: "a" }, { id: "t", tech: true }];
  assert.equal(lib.hiddenLinksNote("a", es, ns, { tech: false }), null);
});

test("a node with nothing hidden gets no note", () => {
  assert.equal(lib.hiddenLinksNote("taylor", edges, nodes, { tech: true }), null);
});
