// Tests for the page build: the data must land in the page as valid, runnable script.
// Regression: the template's `/*__DATA__*/null` placeholder left a stray `null`
// after the JSON, so the deployed page threw a syntax error and showed no data.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { renderPage } = require("../scripts/build-lib.js");

const realTemplate = fs.readFileSync(path.join(__dirname, "../public/template.html"), "utf8");
const sample = () => ({
  nodes: [{ id: "a", y: 1950, name: "A </script><script>alert(1)</script>", tags: [], works: [] }],
  edges: []
});

const inlineScripts = html =>
  [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);

// Runs only the `const DATA = ...;` statement and returns its value.
const embeddedData = html => {
  const script = inlineScripts(html).find(s => /const DATA\s*=/.test(s));
  assert.ok(script, "page has a script that declares DATA");
  const decl = script.match(/const DATA\s*=[\s\S]*?;\s*\n/)[0];
  return JSON.parse(new vm.Script(`${decl}; JSON.stringify(DATA)`).runInNewContext());
};

test("every inline script in the built page parses as JavaScript", () => {
  const html = renderPage(realTemplate, sample());
  const scripts = inlineScripts(html);
  assert.ok(scripts.length > 0, "page has inline scripts");
  for (const s of scripts) assert.doesNotThrow(() => new vm.Script(s));
});

test("the built page carries the data it was given", () => {
  assert.deepEqual(embeddedData(renderPage(realTemplate, sample())), sample());
});

test("data containing </script> cannot close the page's script tag", () => {
  const html = renderPage(realTemplate, sample());
  assert.equal(inlineScripts(html).filter(s => s.includes("alert(1)")).length, 1);
  assert.ok(!html.includes("</script><script>alert(1)"));
});

test("a template without the data placeholder is rejected", () => {
  assert.throws(() => renderPage("<html><script>const DATA = 1;\n</script></html>", sample()), /placeholder/);
});

// Page config: the question box needs the public Turnstile site key at build time.
const embeddedConfig = html => {
  const script = inlineScripts(html).find(s => /const CONFIG\s*=/.test(s));
  assert.ok(script, "page has a script that declares CONFIG");
  const decl = script.match(/const CONFIG\s*=[\s\S]*?;\s*\n/)[0];
  return JSON.parse(new vm.Script(`${decl}; JSON.stringify(CONFIG)`).runInNewContext());
};

test("the Turnstile site key given at build time reaches the page", () => {
  const html = renderPage(realTemplate, sample(), { turnstileSiteKey: "0x4AAA</script>" });
  assert.equal(embeddedConfig(html).turnstileSiteKey, "0x4AAA</script>");
  for (const s of inlineScripts(html)) assert.doesNotThrow(() => new vm.Script(s));
});

test("without a site key the page still builds and the key is empty", () => {
  assert.equal(embeddedConfig(renderPage(realTemplate, sample())).turnstileSiteKey, "");
});

test("the page loads map-lib.js before its own script", () => {
  const html = renderPage(realTemplate, sample());
  const lib = html.indexOf('<script src="map-lib.js"></script>');
  assert.ok(lib > -1, "map-lib.js is loaded");
  assert.ok(lib < html.indexOf("const DATA"), "map-lib.js loads before the page script");
});

// Footer: accuracy disclaimer, terms, release notes and licenses. The URL hash holds the
// view state, so the terms open in place (<details>) rather than through a #anchor link.
const root = path.join(__dirname, "..");
const footerOf = html => (html.match(/<footer[\s\S]*?<\/footer>/) || [""])[0];
const REPO = "https://github.com/kirschilan/dr-agile-leadership-lineage";

test("the footer carries the accuracy disclaimer and the terms in a details block", () => {
  const f = footerOf(renderPage(realTemplate, sample()));
  assert.match(f, /contested/, "accuracy disclaimer");
  assert.match(f, /<details[^>]*>\s*<summary>Terms<\/summary>/, "Terms opens in place");
  assert.match(f, /without warrant/i, "no warranty");
  assert.match(f, /not professional advice/i);
  assert.match(f, /AI[- ]generated/i, "Ask the map answers are AI-generated");
  assert.match(f, /Anthropic/, "names where questions are sent");
  assert.match(f, /this browser only/i, "your own nodes stay local");
  assert.match(f, /CC BY 4\.0/, "suggestions are licensed for publication");
  assert.ok(!/href="#/.test(f), "no #anchor links: the hash holds the view state");
});

test("the footer links to the release notes and both licenses, and those files exist", () => {
  const f = footerOf(renderPage(realTemplate, sample()));
  for (const file of ["CHANGELOG.md", "LICENSE", "LICENSE-content.md"]) {
    assert.ok(f.includes(`href="${REPO}/blob/main/${file}"`), `links ${file}`);
    assert.ok(fs.existsSync(path.join(root, file)), `${file} exists`);
  }
});

test("the code is MIT-licensed to kirschilan and the content CC BY 4.0", () => {
  const mit = fs.readFileSync(path.join(root, "LICENSE"), "utf8");
  assert.match(mit, /^MIT License/);
  assert.match(mit, /Copyright \(c\) 2026 kirschilan/);
  assert.equal(require("../package.json").license, "MIT");
  const cc = fs.readFileSync(path.join(root, "LICENSE-content.md"), "utf8");
  assert.match(cc, /creativecommons\.org\/licenses\/by\/4\.0\//);
  assert.match(cc, /data\//);
  assert.match(cc, /public\/template\.html/, "says how the mixed template file is licensed (Codex review of PR #25)");
});

test("each release on main has an entry in the release notes", () => {
  const log = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
  for (const pr of [1, 4, 6, 8, 12, 17, 24]) assert.match(log, new RegExp(`pull/${pr}\\)`), `release #${pr}`);
});

test("both issue forms tell contributors their suggestion is shared under CC BY 4.0", () => {
  for (const file of ["suggest.yml", "request-node.yml"]) {
    const text = fs.readFileSync(path.join(root, ".github/ISSUE_TEMPLATE", file), "utf8");
    assert.match(text, /CC BY 4\.0/, file);
  }
});

// The question box only works from the origins in ALLOWED_ORIGIN (api/ask.js rejects the rest),
// so the build hands the same list to the page, parsed the same way.
test("the allowed origins given at build time reach the page as a trimmed list", () => {
  const html = renderPage(realTemplate, sample(), { allowedOrigin: " https://a.example , ,https://b.example" });
  assert.deepEqual(embeddedConfig(html).askOrigins, ["https://a.example", "https://b.example"]);
});

test("without allowed origins the page gets an empty list", () => {
  assert.deepEqual(embeddedConfig(renderPage(realTemplate, sample())).askOrigins, []);
});

// Owner's report on PR #30: Vercel previews had neither ALLOWED_ORIGIN nor the site key, so the
// box said "isn't switched on yet". The link to the official site falls back to Vercel's own
// VERCEL_PROJECT_PRODUCTION_URL (a host name, set in every environment).
test("the official URL is the first allowed origin, else Vercel's production host", () => {
  const cfg = o => embeddedConfig(renderPage(realTemplate, sample(), o));
  assert.equal(cfg({ allowedOrigin: "https://a.example,https://b.example", productionHost: "p.example" }).officialUrl, "https://a.example");
  assert.equal(cfg({ productionHost: "p.example" }).officialUrl, "https://p.example");
  assert.equal(cfg({}).officialUrl, "");
});

// ── First load, part C (issue #31): the map within the first screen on a phone ──
const introOf = html => html.match(/<p class="sub">([\s\S]*?)<\/p>/)[1];
const howTo = html => (html.match(/<details class="howto">([\s\S]*?)<\/details>/) || [])[1];

test("the intro is one short sentence, with the rest under 'How to read the map'", () => {
  const intro = introOf(realTemplate).replace(/<[^>]+>/g, "");
  assert.ok(intro.length <= 120, `intro is ${intro.length} characters`);
  assert.equal((intro.match(/[.!?](\s|$)/g) || []).length, 1, "one sentence");
  const h = howTo(realTemplate);
  assert.ok(h, "a details block holds the reading guide");
  assert.match(h, /<summary>How to read the map<\/summary>/);
});

test("the reading guide explains the default links, the legend and the selected node", () => {
  const h = howTo(realTemplate).replace(/<[^>]+>/g, " ");
  assert.match(h, /inherited/i);
  assert.match(h, /legend/i);
  assert.match(h, /select|click/i);
  assert.match(h, /Esc/);
});

test("the reading guide says the decades before 1950 are drawn narrower", () => {
  assert.match(howTo(realTemplate).replace(/<[^>]+>/g, " "), /before 1950[^.]*narrower/);
});

test("the reading guide uses no #anchor links, since the URL hash holds the view", () => {
  assert.doesNotMatch(howTo(realTemplate), /href="#/);
});

test("the legend starts with only 'inherited from' pressed, matching the default view", () => {
  const pressed = [...realTemplate.matchAll(/data-link="(\w+)" aria-pressed="(\w+)"/g)].map(m => m[1] + "=" + m[2]);
  assert.deepEqual(pressed, ["inh=true", "loo=false", "rea=false", "ten=false"]);
});

test("the legend offers tension lines, and the reading guide says they are off at first", () => {
  assert.match(realTemplate, /data-link="ten"[^>]*>.*?<span class="lbl">in tension with<\/span>/);
  const h = howTo(realTemplate).replace(/<[^>]+>/g, " ");
  assert.match(h, /tension/i);
  // A selected node doesn't turn tension lines on, so the guide mustn't promise "all of its own lines".
  assert.doesNotMatch(h, /all of its own lines/);
  assert.match(h, /own lineage links/);
});

// ── Launch splash ───────────────────────────────────────────────────────────
test("the page config carries the releases the splash shows", () => {
  const releases = [{ pr: 46, date: "2026-12-04", title: "T", summary: "S </script>" }];
  const html = renderPage("<script>const DATA = /*__DATA__*/null; const CONFIG = /*__CONFIG__*/null;</script>", { nodes: [], edges: [] }, { releases });
  const cfg = JSON.parse(html.match(/const CONFIG = (.*?);<\/script>/)[1]);
  assert.deepEqual(cfg.releases, releases);
  assert.doesNotMatch(html, /S <\/script>/, "release text can't close the script tag");
});

test("the splash dialog has the welcome steps and the link to earlier releases", () => {
  const d = realTemplate.match(/<dialog id="splash"[\s\S]*?<\/dialog>/);
  assert.ok(d, "a splash dialog");
  assert.match(d[0], /aria-labelledby="splashTitle"/);
  assert.match(d[0], /For earlier releases, click here for full release notes/);
  assert.match(d[0], /href="https:\/\/github\.com\/kirschilan\/dr-agile-leadership-lineage\/blob\/main\/CHANGELOG\.md"/);
  const text = d[0].replace(/<[^>]+>/g, " ");
  for (const word of [/lane/i, /node/i, /legend/i, /Lenses/]) assert.match(text, word);
});

// ── Link routing and arrowheads ─────────────────────────────────────────────
test("links end in an arrowhead of their own type; tension lines, which have no direction, don't", () => {
  for (const t of ["inh", "loo", "rea"]) {
    assert.match(realTemplate, new RegExp(`<marker id="arrow-${t}"`), `a marker for ${t}`);
    const swatch = realTemplate.match(new RegExp(`data-link="${t}"[^>]*><svg[\\s\\S]*?</svg>`))[0];
    assert.match(swatch, /<path class="arrowhead/, `the ${t} legend swatch shows the arrowhead`);
  }
  assert.doesNotMatch(realTemplate, /arrow-ten/);
  assert.doesNotMatch(realTemplate.match(/data-link="ten"[^>]*><svg[\s\S]*?<\/svg>/)[0], /arrowhead/);
  assert.match(realTemplate, /"marker-end"/);
  assert.match(howTo(realTemplate).replace(/<[^>]+>/g, " "), /arrow/i);
});

test("the page draws links through MapLib.routeLinks, so no link seems to pass through a node", () => {
  assert.match(realTemplate, /MapLib\.routeLinks\(/);
});
