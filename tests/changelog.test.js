// Tests for scripts/changelog-lib.js: release notes must be dated before a release reaches main.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { unreleasedItems, releases, splashReleases } = require("../scripts/changelog-lib.js");

const md = (unreleased) => `# Release notes

Intro text.

## Unreleased
${unreleased}
## 2026-12-04: A release ([#42](https://example.com/42))

- Something shipped.
`;

test("an empty Unreleased section has no items", () => {
  assert.deepEqual(unreleasedItems(md("\n")), []);
});

test("bullets under Unreleased are listed, up to the next heading", () => {
  assert.deepEqual(unreleasedItems(md("\n- First change.\n- Second change.\n\n")), ["First change.", "Second change."]);
});

test("any Markdown bullet marker (-, *, +) under Unreleased counts as an item", () => {
  assert.deepEqual(unreleasedItems(md("\n* Star entry.\n+ Plus entry.\n  - Nested entry.\n\n")), ["Star entry.", "Plus entry.", "Nested entry."]);
});

test("ordered-list items under Unreleased count as items too", () => {
  assert.deepEqual(unreleasedItems(md("\n1. First.\n2) Second.\n\n")), ["First.", "Second."]);
});

test("plain text under Unreleased counts as an item, so no formatting slips past the check", () => {
  assert.deepEqual(unreleasedItems(md("\nA note without a bullet.\n\n")), ["A note without a bullet."]);
});

test("a changelog without an Unreleased heading has no unreleased items", () => {
  assert.deepEqual(unreleasedItems("# Release notes\n\n## 2026-12-04: A release\n\n- Shipped.\n"), []);
});

test("the Unreleased section at the end of the file is read to the end", () => {
  assert.deepEqual(unreleasedItems("# Release notes\n\n## Unreleased\n\n- Last change.\n"), ["Last change."]);
});

test("the check script fails while Unreleased has items, and passes once it is empty", () => {
  const { execFileSync } = require("child_process");
  const tmp = fs.mkdtempSync(path.join(require("os").tmpdir(), "chlog-"));
  const script = path.join(__dirname, "..", "scripts", "check-release-notes.js");
  const pending = path.join(tmp, "pending.md"), dated = path.join(tmp, "dated.md");
  fs.writeFileSync(pending, md("\n- Not yet dated.\n\n"));
  fs.writeFileSync(dated, md("\n"));
  assert.throws(() => execFileSync("node", [script, pending], { stdio: "pipe" }), /Not yet dated/);
  assert.match(execFileSync("node", [script, dated], { encoding: "utf8" }), /OK/);
});

// ── Launch splash: the latest releases, each with a one-line summary for visitors ──
const rel = (date, title, n, summary) => `## ${date}: ${title} ([#${n}](https://github.com/o/r/pull/${n}))\n\n${summary ? "In short: " + summary + "\n\n" : ""}- Detail.\n\n`;
const log = (...parts) => "# Release notes\n\nIntro.\n\n## Unreleased\n\n- Pending.\n\n" + parts.join("");

test("releases are read newest first with date, title, PR number and summary; Unreleased is skipped", () => {
  const r = releases(log(rel("2026-12-04", "Second", 42, "Two new things."), rel("2026-12-03", "First", 29, "")));
  assert.deepEqual(r, [
    { date: "2026-12-04", title: "Second", pr: 42, summary: "Two new things." },
    { date: "2026-12-03", title: "First", pr: 29, summary: null }
  ]);
});

test("the splash takes the latest three releases", () => {
  const md = log(rel("2026-12-06", "D", 50, "d."), rel("2026-12-05", "C", 46, "c."), rel("2026-12-04", "B", 42, "b."), rel("2026-12-03", "A", 29, ""));
  assert.deepEqual(splashReleases(md).map(r => r.pr), [50, 46, 42]);
});

test("the splash refuses a shown release without a summary, and names it", () => {
  const md = log(rel("2026-12-05", "C", 46, "c."), rel("2026-12-04", "No summary", 42, ""));
  assert.throws(() => splashReleases(md), /#42.*In short/);
});

test("the splash refuses a release heading it can't read, wherever it is, and quotes it", () => {
  const bad = "## 2026-12-06: New release\n\nIn short: x.\n\n- Shipped.\n\n";
  const md = log(bad, rel("2026-12-05", "C", 46, "c."), rel("2026-12-04", "B", 42, "b."), rel("2026-12-03", "A", 29, "a."));
  assert.throws(() => splashReleases(md), /## 2026-12-06: New release/);
  const old = log(rel("2026-12-05", "C", 46, "c."), rel("2026-12-04", "B", 42, "b."), rel("2026-12-03", "A", 29, "a."), "## Older notes\n\n- x.\n");
  assert.throws(() => splashReleases(old), /## Older notes/);
});

test("the real release notes have a summary for each release the splash shows", () => {
  const md = fs.readFileSync(path.join(__dirname, "..", "CHANGELOG.md"), "utf8");
  const shown = splashReleases(md);
  assert.equal(shown.length, 3);
  for (const r of shown) assert.ok(r.summary.length <= 160, `#${r.pr} summary is one short line`);
});
