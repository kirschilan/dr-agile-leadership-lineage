#!/usr/bin/env node
// Validates data/nodes.json and data/edges.json.
// Run with: node scripts/validate.js   (exit code 1 on any error)
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const nodes = JSON.parse(fs.readFileSync(path.join(root, "data/nodes.json"), "utf8"));
const edges = JSON.parse(fs.readFileSync(path.join(root, "data/edges.json"), "utf8"));

const PARADIGMS = ["humanistic", "psychodynamic", "systems", "dialogic", "practice"];
const BANDS = ["roots", "verticals", "bridges", "modern"];
const EDGE_TYPES = ["inh", "loo", "rea"];
const WORK_KINDS = ["theory", "applied", "bridge"];
const ID_RE = /^[a-z0-9-]+$/;

const errors = [];
const err = (msg) => errors.push(msg);
const byId = new Map();

for (const n of nodes) {
  const where = `node "${n.id}"`;
  if (!n.id || !ID_RE.test(n.id)) err(`${where}: id must be lowercase letters, digits, hyphens`);
  if (byId.has(n.id)) err(`${where}: duplicate id`);
  byId.set(n.id, n);
  if (!Number.isInteger(n.y) || n.y < 1800 || n.y > 2100) err(`${where}: y (start year) must be an integer 1800–2100`);
  if (!PARADIGMS.includes(n.p)) err(`${where}: p must be one of ${PARADIGMS.join(", ")}`);
  if (!BANDS.includes(n.band)) err(`${where}: band must be one of ${BANDS.join(", ")}`);
  if (!n.name || !n.era || !n.start || !n.change) err(`${where}: name, era, start and change are required`);
  if (!Array.isArray(n.tags) || n.tags.length < 1 || n.tags.length > 3) err(`${where}: tags must have 1–3 entries`);
  if (!Array.isArray(n.tension)) err(`${where}: tension must be an array`);
  if (!Array.isArray(n.works)) err(`${where}: works must be an array`);
  for (const w of n.works || []) {
    if (!w.t) err(`${where}: work is missing title "t"`);
    if (!WORK_KINDS.includes(w.k)) err(`${where}: work "${w.t}" has kind "${w.k}", expected ${WORK_KINDS.join("/")}`);
  }
}

for (const n of nodes) {
  for (const t of n.tension || []) {
    if (!byId.has(t)) err(`node "${n.id}": tension points to unknown node "${t}"`);
  }
}

const seenEdges = new Set();
for (const e of edges) {
  const where = `edge ${e.from} -> ${e.to} (${e.type})`;
  if (!EDGE_TYPES.includes(e.type)) err(`${where}: type must be inh, loo or rea`);
  const a = byId.get(e.from), b = byId.get(e.to);
  if (!a) { err(`${where}: unknown source node`); continue; }
  if (!b) { err(`${where}: unknown target node`); continue; }
  if (a.y > b.y) err(`${where}: runs backwards in time (${a.y} -> ${b.y})`);
  const key = `${e.from}|${e.to}|${e.type}`;
  if (seenEdges.has(key)) err(`${where}: duplicate edge`);
  seenEdges.add(key);
}

if (errors.length) {
  console.error(`Validation failed with ${errors.length} error(s):`);
  for (const m of errors) console.error(" - " + m);
  process.exit(1);
}
console.log(`OK: ${nodes.length} nodes, ${edges.length} edges, all links valid and forward in time.`);
