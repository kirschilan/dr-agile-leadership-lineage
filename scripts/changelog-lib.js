// Reads CHANGELOG.md. Release notes must be dated before a release reaches main:
// the CI check on pull requests into main fails while "## Unreleased" has entries.

// The entries under "## Unreleased", up to the next "## " heading (or the end of the file).
// Every non-blank line counts, whatever its list marker (-, *, +, 1.), so no formatting slips past.
function unreleasedItems(md) {
  const lines = String(md).split(/\r?\n/);
  const start = lines.findIndex(l => /^## Unreleased\s*$/.test(l));
  if (start === -1) return [];
  const items = [];
  for (const line of lines.slice(start + 1)) {
    if (/^## /.test(line)) break;
    const text = line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, "").trim();
    if (text) items.push(text);
  }
  return items;
}

// Dated releases, newest first (the file's order): "## YYYY-MM-DD: Title ([#N](url))".
// A release's visitor summary is the line "In short: ..." under its heading, before its bullets.
const HEADING = /^## (\d{4}-\d{2}-\d{2}): (.*?) \(\[#(\d+)\]\([^)]*\)\)\s*$/;
function releases(md) {
  const out = [];
  let cur = null;
  for (const line of String(md).split(/\r?\n/)) {
    if (/^## /.test(line)) {
      const m = line.match(HEADING);
      cur = m ? { date: m[1], title: m[2], pr: Number(m[3]), summary: null } : null;
      if (cur) out.push(cur);
      continue;
    }
    const s = cur && cur.summary === null && line.match(/^In short: (.*\S)\s*$/);
    if (s) cur.summary = s[1];
  }
  return out;
}

// The releases the launch splash can show: the latest three, each with a summary.
const SPLASH_COUNT = 3;
function splashReleases(md) {
  // A "## " heading that is neither Unreleased nor a readable release would drop that release silently.
  const unread = String(md).split(/\r?\n/).filter(l => /^## /.test(l) && !/^## Unreleased\s*$/.test(l) && !HEADING.test(l));
  if (unread.length) {
    throw new Error(`CHANGELOG.md: can't read the release heading "${unread[0].trim()}". Use "## YYYY-MM-DD: Title ([#N](link to the release PR))".`);
  }
  const shown = releases(md).slice(0, SPLASH_COUNT);
  const missing = shown.filter(r => !r.summary);
  if (missing.length) {
    throw new Error(`CHANGELOG.md: release ${missing.map(r => "#" + r.pr).join(", ")} needs an "In short: ..." line under its heading (the launch splash shows it).`);
  }
  return shown;
}

module.exports = { unreleasedItems, releases, splashReleases, SPLASH_COUNT };
