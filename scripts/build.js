#!/usr/bin/env node
// Builds public/index.html from public/template.html by embedding the data.
// Runs validation first, so a broken dataset never reaches the site.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const root = path.join(__dirname, "..");
execFileSync(process.execPath, [path.join(__dirname, "validate.js")], { stdio: "inherit" });

const nodes = JSON.parse(fs.readFileSync(path.join(root, "data/nodes.json"), "utf8"));
const edges = JSON.parse(fs.readFileSync(path.join(root, "data/edges.json"), "utf8"));

// Escape "<" so the JSON cannot close the surrounding <script> tag.
const json = JSON.stringify({ nodes, edges }).replace(/</g, "\\u003c");

const template = fs.readFileSync(path.join(root, "public/template.html"), "utf8");
if (!template.includes("/*__DATA__*/")) {
  console.error("template.html is missing the /*__DATA__*/ placeholder");
  process.exit(1);
}
const html = template.replace("/*__DATA__*/", json);
fs.writeFileSync(path.join(root, "public/index.html"), html);
console.log(`Built public/index.html (${html.length} bytes).`);
