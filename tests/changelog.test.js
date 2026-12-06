// Tests for scripts/changelog-lib.js: release notes must be dated before a release reaches main.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { unreleasedItems } = require("../scripts/changelog-lib.js");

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
