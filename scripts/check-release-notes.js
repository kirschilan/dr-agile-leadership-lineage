#!/usr/bin/env node
// Fails while CHANGELOG.md still lists entries under "## Unreleased".
// CI runs it on pull requests into main, so a release can't go out with undated notes.
// Usage: node scripts/check-release-notes.js [path/to/CHANGELOG.md]
const fs = require("fs");
const path = require("path");
const { unreleasedItems } = require("./changelog-lib.js");

const file = process.argv[2] || path.join(__dirname, "..", "CHANGELOG.md");
const items = unreleasedItems(fs.readFileSync(file, "utf8"));
if (items.length) {
  console.error(`Release notes not dated: ${items.length} entr${items.length === 1 ? "y" : "ies"} under "## Unreleased" in ${path.basename(file)}.`);
  for (const i of items) console.error("  - " + i.slice(0, 120));
  console.error('Move them under a dated heading linking the release PR, e.g. "## 2026-12-06: Title ([#N](...))".');
  process.exit(1);
}
console.log("OK: no undated release notes.");
