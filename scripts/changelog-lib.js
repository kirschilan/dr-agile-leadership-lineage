// Reads CHANGELOG.md. Release notes must be dated before a release reaches main:
// the CI check on pull requests into main fails while "## Unreleased" has entries.

// The bullet items under "## Unreleased", up to the next "## " heading (or the end of the file).
function unreleasedItems(md) {
  const lines = String(md).split(/\r?\n/);
  const start = lines.findIndex(l => /^## Unreleased\s*$/.test(l));
  if (start === -1) return [];
  const items = [];
  for (const line of lines.slice(start + 1)) {
    if (/^## /.test(line)) break;
    const m = line.match(/^- (.*\S)\s*$/);
    if (m) items.push(m[1]);
  }
  return items;
}

module.exports = { unreleasedItems };
