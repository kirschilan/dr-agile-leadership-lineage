#!/usr/bin/env node
// Builds public/index.html from public/template.html by embedding the data.
// Runs validation first, so a broken dataset never reaches the site.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { renderPage } = require("./build-lib.js");
const { splashReleases } = require("./changelog-lib.js");

const root = path.join(__dirname, "..");
execFileSync(process.execPath, [path.join(__dirname, "validate.js")], { stdio: "inherit" });

const nodes = JSON.parse(fs.readFileSync(path.join(root, "data/nodes.json"), "utf8"));
const edges = JSON.parse(fs.readFileSync(path.join(root, "data/edges.json"), "utf8"));
const template = fs.readFileSync(path.join(root, "public/template.html"), "utf8");

let html;
try {
  // The Turnstile site key is public; it lets the question box show its bot check.
  // ALLOWED_ORIGIN is public too: off those origins the page says to use the official site.
  // Fails if a release the splash shows has no "In short:" line.
  const releases = splashReleases(fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8"));
  html = renderPage(template, { nodes, edges }, {
    releases,
    turnstileSiteKey: process.env.TURNSTILE_SITE_KEY,
    allowedOrigin: process.env.ALLOWED_ORIGIN,
    // Set by Vercel in every environment (host name only), so previews can link to production.
    productionHost: process.env.VERCEL_PROJECT_PRODUCTION_URL
  });
} catch (err) {
  console.error(err.message);
  process.exit(1);
}
fs.writeFileSync(path.join(root, "public/index.html"), html);
console.log(`Built public/index.html (${html.length} bytes).`);
