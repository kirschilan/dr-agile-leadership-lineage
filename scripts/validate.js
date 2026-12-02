#!/usr/bin/env node
// CLI: validates data/nodes.json and data/edges.json. Exit code 1 on any error.
const fs = require("fs");
const path = require("path");
const { validateData } = require("./validate-lib.js");

const root = path.join(__dirname, "..");
const nodes = JSON.parse(fs.readFileSync(path.join(root, "data/nodes.json"), "utf8"));
const edges = JSON.parse(fs.readFileSync(path.join(root, "data/edges.json"), "utf8"));

const errors = validateData(nodes, edges);
if (errors.length) {
  console.error(`Validation failed with ${errors.length} error(s):`);
  for (const m of errors) console.error(" - " + m);
  process.exit(1);
}
console.log(`OK: ${nodes.length} nodes, ${edges.length} edges, all links valid and forward in time.`);
