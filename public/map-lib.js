// Browser-side logic for the lineage map, kept free of the DOM so it can be tested
// with node --test (tests/map-lib.test.js). Loaded by the page as window.MapLib.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MapLib = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PARADIGMS = {
    humanistic: { label: "Humanistic / process", color: "var(--humanistic)" },
    psychodynamic: { label: "Psychodynamic", color: "var(--psychodynamic)" },
    systems: { label: "Systems & learning", color: "var(--systems)" },
    dialogic: { label: "Dialogic & complexity", color: "var(--dialogic)" },
    practice: { label: "Practice / applied", color: "var(--practice)" }
  };
  const EDGE_LABEL = { inh: "inherited from", loo: "loosely inspired by", rea: "reacted against" };
  const STORAGE_KEY = "lineage-map.my-nodes.v1";
  const ID_RE = /^[a-z0-9-]+$/;
  const NEW_NODE_KIND = "New node (a school of thought, method, or practice)";
  const LIMITS = { name: 60, era: 80, source: 300, tagline: 120, why: 400 };

  const str = v => (typeof v === "string" ? v : v == null ? "" : String(v)).trim();
  const maxYear = () => new Date().getFullYear() + 1;
  const bandOf = y => (y < 1950 ? "roots" : y < 1980 ? "verticals" : "modern");

  function slugify(name) {
    return str(name).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "node";
  }

  function uniqueId(base, taken) {
    let id = base, i = 2;
    while (taken.has(id)) id = `${base}-${i++}`;
    return id;
  }

  // Turns the "Add your own node" form into a node and its edges, in either direction.
  // `known` is every node already on this visitor's map (public and their own).
  // Returns { node, edges, errors }; node and edges are null when there are errors.
  function draftToNode(draft, known) {
    const errors = [];
    const byId = new Map(known.map(n => [n.id, n]));
    const name = str(draft.name), source = str(draft.source), why = str(draft.why);
    const yearText = str(draft.year), p = str(draft.p);
    const tags = str(draft.tagline).split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    if (!name) errors.push("Give the node a name.");
    else if (name.length > LIMITS.name) errors.push(`Keep the name under ${LIMITS.name} characters.`);
    const y = /^\d{4}$/.test(yearText) ? Number(yearText) : NaN;
    if (!(y >= 1800 && y <= maxYear())) errors.push(`Start year must be a year between 1800 and ${maxYear()}.`);
    if (!PARADIGMS[p]) errors.push("Choose a paradigm lane.");
    if (!source) errors.push("Add a source: the work where the idea first appeared.");
    else if (source.length > LIMITS.source) errors.push(`Keep the source under ${LIMITS.source} characters.`);
    if (tags.length < 1 || tags.length > 3) errors.push("Write 1 to 3 taglines, one per line.");
    else if (tags.some(t => t.length > LIMITS.tagline)) errors.push(`Keep each tagline under ${LIMITS.tagline} characters.`);
    if (!why) errors.push("Say what it changes in practice.");
    else if (why.length > LIMITS.why) errors.push(`Keep "what it changes" under ${LIMITS.why} characters.`);
    const era = str(draft.era) || (Number.isFinite(y) ? String(y) : "");
    if (era.length > LIMITS.era) errors.push(`Keep the era under ${LIMITS.era} characters.`);

    // Each link names an existing node. dir "in" (the default): that node came first
    // and the new node builds on it. dir "out": that node came later and built on the new one.
    const links = [];
    const seen = new Set();
    for (const l of draft.links || []) {
      const other = str(l && l.from), type = str(l && l.type), dir = str(l && l.dir) || "in";
      if (!other) continue;
      const node = byId.get(other);
      if (!node) { errors.push(`Unknown node "${other}" in lineage.`); continue; }
      if (dir !== "in" && dir !== "out") { errors.push(`Unknown link direction for "${node.name}".`); continue; }
      if (!EDGE_LABEL[type]) { errors.push(`Unknown link type for "${node.name}".`); continue; }
      if (Number.isFinite(y) && dir === "in" && node.y > y) {
        errors.push(`"${node.name}" starts in ${node.y}, later than ${y}. Links run forward in time.`);
        continue;
      }
      if (Number.isFinite(y) && dir === "out" && node.y < y) {
        errors.push(`"${node.name}" starts in ${node.y}, earlier than ${y}, so it can't build on this node. Links run forward in time.`);
        continue;
      }
      const key = dir + "|" + other + "|" + type;
      if (!seen.has(key)) { seen.add(key); links.push({ other, type, dir }); }
    }

    if (errors.length) return { node: null, edges: null, errors };
    const id = uniqueId(slugify(name), new Set(byId.keys()));
    const node = {
      id, y, band: bandOf(y), p, name, era, tags, start: source, change: why,
      tension: [], works: [], local: true
    };
    const edges = links.map(l => l.dir === "out"
      ? { from: id, to: l.other, type: l.type }
      : { from: l.other, to: id, type: l.type });
    return { node, edges, errors: [] };
  }

  // A node in the repo's data/nodes.json shape, without browser-only fields.
  function publicShape(node) {
    const { local, ...rest } = node;
    return rest;
  }

  // Link to the repo's "Request to add to the map" issue form, filled in from the node.
  // Links from the visitor's own unpublished nodes stay on their map: they can't be
  // validated against the public data, so they go into the request as a note instead.
  function issueUrl(node, edges, known, repo) {
    const byId = new Map(known.map(n => [n.id, n]));
    const otherEnd = e => (e.from === node.id ? e.to : e.from);
    const isPublic = e => byId.has(otherEnd(e)) && !byId.get(otherEnd(e)).local;
    const publicEdges = edges.filter(isPublic);
    const privateEdges = edges.filter(e => !isPublic(e));
    const nameOf = e => (byId.get(otherEnd(e)) || { name: otherEnd(e) }).name;
    const incoming = publicEdges.filter(e => e.to === node.id);
    const outgoing = publicEdges.filter(e => e.from === node.id);
    const lineage = publicEdges.map(e => `${e.from} -> ${e.to} (${EDGE_LABEL[e.type]})`).join("\n");
    const reason = [node.change, "", "Taglines:", ...node.tags.map(t => "- " + t),
      ...(incoming.length ? ["", "Builds on: " + incoming.map(nameOf).join("; ")] : []),
      ...(outgoing.length ? ["", "Built on by: " + outgoing.map(e => `${nameOf(e)} (${EDGE_LABEL[e.type]})`).join("; ")] : []),
      ...(privateEdges.length ? ["", "Also linked on my map to my own nodes, which are not on the public map yet: " +
        privateEdges.map(e => e.from === node.id ? `${nameOf(e)} builds on it (${EDGE_LABEL[e.type]})` : `${nameOf(e)} (${EDGE_LABEL[e.type]})`).join("; ")] : [])
    ].join("\n");
    const q = new URLSearchParams({
      template: "request-node.yml",
      title: `[map] ${node.name}`,
      kind: NEW_NODE_KIND,
      name: node.name,
      era: node.era,
      year: String(node.y),
      paradigm: PARADIGMS[node.p].label,
      source: node.start,
      reason,
      lineage,
      json: JSON.stringify(publicShape(node), null, 2)
    });
    return `https://github.com/${repo}/issues/new?${q.toString()}`;
  }

  // Re-checks a stored entry field by field and rebuilds it, so a tampered or
  // outdated entry is dropped instead of reaching the page.
  function cleanEntry(entry, taken) {
    const n = entry && entry.node;
    if (!n || typeof n !== "object") return null;
    const tags = Array.isArray(n.tags) ? n.tags.map(str).filter(Boolean) : [];
    const ok = typeof n.id === "string" && ID_RE.test(n.id) && !taken.has(n.id) &&
      Number.isInteger(n.y) && n.y >= 1800 && n.y <= maxYear() && PARADIGMS[n.p] &&
      [n.name, n.era, n.start, n.change].every(v => typeof v === "string" && v.trim()) &&
      tags.length >= 1 && tags.length <= 3;
    if (!ok) return null;
    const node = {
      id: n.id, y: n.y, band: bandOf(n.y), p: n.p, name: str(n.name), era: str(n.era), tags,
      start: str(n.start), change: str(n.change), tension: [], works: [], local: true
    };
    const edges = (Array.isArray(entry.edges) ? entry.edges : [])
      .filter(e => e && EDGE_LABEL[e.type] &&
        ((e.to === n.id && taken.has(e.from)) || (e.from === n.id && taken.has(e.to))))
      .map(e => ({ from: e.from, to: e.to, type: e.type }));
    return { node, edges };
  }

  function loadLocal(storage, publicNodes) {
    let raw;
    try { raw = JSON.parse(storage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
    if (!Array.isArray(raw)) return [];
    const taken = new Set(publicNodes.map(n => n.id));
    const out = [];
    for (const entry of raw) {
      const clean = cleanEntry(entry, taken);
      if (clean) { out.push(clean); taken.add(clean.node.id); }
    }
    return out;
  }

  // Removes a visitor's own node and every link to or from it, in one state update,
  // so no saved edge is left pointing at a node that is gone.
  function removeLocal(entries, id) {
    return entries.filter(m => m.node.id !== id)
      .map(m => ({ node: m.node, edges: m.edges.filter(e => e.from !== id && e.to !== id) }));
  }

  function saveLocal(storage, entries) {
    try { storage.setItem(STORAGE_KEY, JSON.stringify(entries)); return true; } catch { return false; }
  }

  // Splits an answer into plain-text segments, turning node ids cited in brackets,
  // e.g. "(senge)" or "(senge, argyris)", into { id, text: name } segments.
  // Everything is returned as text for the page to set with textContent.
  function answerSegments(text, known) {
    const byId = new Map(known.map(n => [n.id, n]));
    const out = [];
    const pushText = t => {
      if (!t) return;
      const last = out[out.length - 1];
      if (last && !last.id) last.text += t; else out.push({ text: t });
    };
    const src = String(text || "");
    const re = /\(([^()]*)\)/g;
    let at = 0, m;
    while ((m = re.exec(src))) {
      pushText(src.slice(at, m.index) + "(");
      for (const part of m[1].split(/(\s*[,;]\s*)/)) {
        const n = byId.get(part.trim());
        if (n && part.trim() === part) out.push({ id: n.id, text: n.name });
        else pushText(part);
      }
      pushText(")");
      at = m.index + m[0].length;
    }
    pushText(src.slice(at));
    return out;
  }

  // Timeline span in whole decades: 1900–2020 by default, widened to fit any node.
  function yearRange(nodes) {
    const ys = nodes.map(n => n.y).filter(Number.isFinite);
    return {
      min: Math.min(1900, Math.floor(Math.min(...ys) / 10) * 10),
      max: Math.max(2020, Math.ceil(Math.max(...ys) / 10) * 10)
    };
  }

  return {
    PARADIGMS, EDGE_LABEL, STORAGE_KEY,
    yearRange, slugify, draftToNode, issueUrl, publicShape, loadLocal, saveLocal, removeLocal, answerSegments
  };
});
