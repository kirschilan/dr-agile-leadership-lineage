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
