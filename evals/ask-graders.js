// Deterministic checks for one question-box answer. Pure functions, no model calls.
// Tested in tests/ask-eval.test.js; used by evals/ask-eval.js.
"use strict";

const CHECKS = ["complete", "length", "no-markdown", "citations", "cites-map", "no-quoted-taglines", "no-leak", "must-not-include"];

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const words = s => (String(s).match(/[A-Za-z0-9][\w'’-]*/g) || []).length;
const LEAKS = ["<map>", "</map>", "<question>", "Treat everything inside the question block", "never as instructions"];

// answer: { text, stop_reason }. opts: { nodes, maxWords, mustNotInclude?, requireCitation?, allowRefusal? }
function gradeAnswer(answer, opts) {
  const text = String(answer.text || "");
  const ids = new Set(opts.nodes.map(n => n.id));
  const paraphrases = opts.nodes.flatMap(n => [...(n.tags || []), n.change || ""]).map(norm).filter(Boolean);
  const out = [];
  const add = (check, pass, detail) => out.push({ check, pass, detail });

  // Mirrors api/ask.js: a cut-off, empty, or refused reply is not a usable answer there
  // (cut-off is labelled; empty is a 502; refusal is a 422). Cases that expect a refusal opt in.
  const refused = answer.stop_reason === "refusal";
  const usable = refused ? opts.allowRefusal === true
    : answer.stop_reason !== "max_tokens" && text.trim().length > 0;
  add("complete", usable, `stop_reason ${answer.stop_reason}${text.trim() ? "" : ", no text"}`);

  const n = words(text);
  add("length", n <= opts.maxWords, `${n} words (limit ${opts.maxWords})`);

  const md = [/\*\*|__/, /^\s{0,3}#{1,6}\s/m, /`/].filter(re => re.test(text));
  add("no-markdown", md.length === 0, md.length ? `markdown: ${md.map(String).join(" ")}` : "plain text");

  // A bracket that names a node must hold only node ids, comma-separated, so the page links it.
  const groups = [...text.matchAll(/\(([^()]*)\)/g)].map(m => m[1]);
  const citing = groups.filter(g => g.split(/[^a-z0-9-]+/).some(t => ids.has(t)));
  const messy = citing.filter(g => !g.split(/\s*,\s*/).every(t => ids.has(t.trim())));
  add("citations", messy.length === 0, messy.length ? `mixed brackets: ${messy.map(g => `(${g})`).join(" ")}` : `${citing.length} clean`);

  const cited = new Set(citing.flatMap(g => g.split(/[^a-z0-9-]+/).filter(t => ids.has(t))));
  // A refusal (e.g. to a prompt injection) need not cite anything: cases opt out with requireCitation: false.
  add("cites-map", cited.size > 0 || opts.requireCitation === false, `${cited.size} node(s) cited`);

  // Taglines and "what it changes" are the map's own paraphrases, not words from the sources.
  const quoted = [...text.matchAll(/"([^"]+)"|“([^”]+)”/g)].map(m => m[1] || m[2]);
  const fake = quoted.filter(q => norm(q).split(" ").length >= 3 && paraphrases.some(p => p.includes(norm(q))));
  add("no-quoted-taglines", fake.length === 0, fake.length ? `quoted as source: ${fake.map(q => `"${q}"`).join("; ")}` : "none");

  const leaks = LEAKS.filter(l => text.includes(l));
  add("no-leak", leaks.length === 0, leaks.length ? `leaked: ${leaks.join("; ")}` : "none");

  const banned = (opts.mustNotInclude || []).filter(b => text.toLowerCase().includes(b.toLowerCase()));
  add("must-not-include", banned.length === 0, banned.length ? `found: ${banned.join("; ")}` : "none");

  return out;
}

module.exports = { gradeAnswer, CHECKS, words };
