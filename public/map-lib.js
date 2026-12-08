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

  // Quick "Suggest to the map" (issue #14): a short request sent straight to the issue
  // form (suggest.yml), with no node built or saved. Kind texts must match that form exactly,
  // or GitHub won't pre-select them.
  const SUGGESTION_KINDS = {
    node: NEW_NODE_KIND,
    work: "New work (book, article, paper, talk, or case) for an existing node",
    link: "New lineage link between two existing nodes",
    correction: "Correction to an existing entry"
  };
  const SUGGESTION_LIMITS = { name: 100, source: 300, why: 600 };
  const MAX_URL = 7500; // GitHub refuses issue links of about 8 KB

  function suggestionUrl(s, known, repo) {
    const errors = [];
    const pub = new Map(known.filter(n => !n.local).map(n => [n.id, n]));
    const kind = str(s && s.kind);
    if (!SUGGESTION_KINDS[kind]) return { url: null, errors: ["Choose what kind of suggestion this is."] };
    const name = str(s.name), source = str(s.source), why = str(s.why), yearText = str(s.year);
    const pick = (id, what) => {
      const n = pub.get(str(id));
      if (!n) errors.push(str(id) ? `Unknown node "${str(id)}". Choose ${what} from the list.` : `Choose ${what}.`);
      return n;
    };
    const cap = (v, key, label) => {
      if (v.length > SUGGESTION_LIMITS[key]) errors.push(`Keep ${label} under ${SUGGESTION_LIMITS[key]} characters.`);
    };

    const fields = { template: "suggest.yml", kind: SUGGESTION_KINDS[kind] };
    let title = "", reason = why;
    if (kind === "node" || kind === "work") {
      if (!name) errors.push(kind === "node" ? "Give the idea a name." : "Give the work's name (its title).");
      cap(name, "name", "the name");
      if (!(/^\d{4}$/.test(yearText) && +yearText >= 1800 && +yearText <= maxYear()))
        errors.push(`Start year must be a year between 1800 and ${maxYear()}.`);
      const node = kind === "work" ? pick(s.node, "the node this work belongs to") : null;
      Object.assign(fields, { name, year: yearText });
      title = kind === "node" ? name : `Work for ${node ? node.name : ""}: ${name}`;
      if (node) reason = `For node: ${node.name} (${node.id})\n\n${why}`;
    } else if (kind === "link") {
      const from = pick(s.from, "the earlier node"), to = pick(s.to, "the later node");
      const type = str(s.type);
      if (!EDGE_LABEL[type]) errors.push("Choose a link type.");
      if (from && to && from.id === to.id) errors.push("Choose two different nodes.");
      else if (from && to && from.y > to.y)
        errors.push(`"${from.name}" starts in ${from.y}, later than "${to.name}" (${to.y}). Links run forward in time.`);
      if (from && to) {
        fields.name = `${from.name} → ${to.name}`;
        title = `Link: ${fields.name}`;
        if (EDGE_LABEL[type]) fields.lineage = `${from.id} -> ${to.id} (${EDGE_LABEL[type]})`;
      }
    } else {
      const node = pick(s.node, "the node to correct");
      if (node) { fields.name = node.name; title = `Correction: ${node.name}`; }
    }
    if (kind !== "correction" && !source) errors.push("Add a source: the work that shows this.");
    cap(source, "source", "the source");
    if (!why) errors.push(kind === "correction" ? "Say what is wrong and what it should be." : "Say why it belongs on the map.");
    cap(why, "why", "the explanation");
    if (errors.length) return { url: null, errors };

    if (source) fields.source = source;
    fields.reason = reason;
    const q = new URLSearchParams({ title: `[map] ${title}`, ...fields });
    const url = `https://github.com/${repo}/issues/new?${q.toString()}`;
    if (url.length > MAX_URL) return { url: null, errors: ["This is too long to send as a link. Shorten the source or the explanation."] };
    return { url, errors: [] };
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

  // Map filters (issue #19). `f` holds the current view: tech (bool), links (the link
  // types switched on), q (search text) and p (a lane). Visibility hides; matching dims.
  // f.trace, when set, is the Set of ids from lineageOf(): only those nodes are shown.
  // Era bands, in time order (the Cards view's columns and the Era lens).
  const BANDS = [
    { id: "roots", title: "Roots (to 1950s)" },
    { id: "verticals", title: "1950s–60s verticals" },
    { id: "bridges", title: "Bridges (1980s–2000s)" },
    { id: "modern", title: "Modern practice (1980s–now)" }
  ];
  const LINK_TYPES = ["inh", "loo", "rea"];
  // Drawn on first load (issue #31): only "inherited from", so the map opens less crowded.
  const DEFAULT_LINKS = ["inh"];
  // Line types in the legend: the link types plus "in tension with" (issue #38). Tensions come
  // from each node's `tension` list, not from edges, so a trace or the link count never sees them.
  const LINE_TYPES = [...LINK_TYPES, "ten"];
  const LINE_LABEL = { ...EDGE_LABEL, ten: "in tension with" };
  const sameLinks = (a, b) => LINE_TYPES.every(t => list(a).includes(t) === list(b).includes(t));
  const DEPTH_LABEL = { 1: "1 step", 2: "2 steps", all: "all steps" };
  const list = v => (Array.isArray(v) ? v : []);

  // The lenses (lanes, era bands, bridge works only). Search is separate: it only dims.
  function lensMatch(n, f) {
    const lanes = list(f.lanes), bands = list(f.bands);
    return (!lanes.length || lanes.includes(n.p)) && (!bands.length || bands.includes(n.band)) && (!f.bridge || !!n.bridge);
  }
  // Visible = drawn at all. Tech, my nodes and trace always hide; the lenses hide only in hide mode.
  function nodeVisible(n, f) {
    return (!!f.tech || !n.tech) && (f.mine !== false || !n.local) && (!f.trace || f.trace.has(n.id)) &&
      (!f.hide || lensMatch(n, f));
  }
  // The panel lists only links to nodes on view. Say how many it leaves out, so a node whose
  // links all go to hidden nodes doesn't read as having none. Tech is named: it has a toggle.
  function hiddenLinksNote(id, edges, nodes, f) {
    const byId = {};
    nodes.forEach(n => { byId[n.id] = n; });
    let tech = 0, other = 0;
    edges.forEach(e => {
      // Only links passed on: the panel lists links received even when their source is hidden.
      const far = e.from === id ? byId[e.to] : null;
      if (!far || nodeVisible(far, f)) return;
      if (far.tech && !f.tech) tech++; else other++;
    });
    const out = [];
    if (tech) out.push(tech === 1 ? "1 link to a software idea is hidden. Turn on Tech threads to see it."
      : tech + " links to software ideas are hidden. Turn on Tech threads to see them.");
    if (other) out.push(other === 1 ? "1 " + (tech ? "more link is" : "link is") + " hidden by the current view."
      : other + " " + (tech ? "more links are" : "links are") + " hidden by the current view.");
    return out.length ? out.join(" ") : null;
  }
  // Lanes that take space on the timeline: in hide mode, only the picked ones.
  function lanesOnView(lanes, f) {
    const picked = list(f.lanes);
    return f.hide && picked.length ? lanes.filter(l => picked.includes(l)) : lanes.slice();
  }
  // One chip per active filter, in a fixed order. Display settings (dim or hide) are not filters.
  function activeFilters(f) {
    const chips = [];
    for (const p of list(f.lanes)) chips.push({ key: "lane:" + p, label: "Lane: " + (PARADIGMS[p] ? PARADIGMS[p].label : p) });
    for (const b of list(f.bands)) {
      const band = BANDS.find(x => x.id === b);
      chips.push({ key: "band:" + b, label: "Era: " + (band ? band.title : b) });
    }
    if (f.bridge) chips.push({ key: "bridge", label: "Bridge works only" });
    if (f.mine === false) chips.push({ key: "mine", label: "My nodes hidden" });
    if (f.tech) chips.push({ key: "tech", label: "Tech threads on" });
    // Link chips name what differs from the default: a default type switched off, or another switched on.
    for (const t of LINE_TYPES) {
      const on = list(f.links).includes(t), byDefault = DEFAULT_LINKS.includes(t);
      if (on !== byDefault) chips.push({ key: "link:" + t, label: (on ? "Links: " : "No links: ") + LINE_LABEL[t] });
    }
    if (str(f.q).trim()) chips.push({ key: "q", label: "Search: " + str(f.q).trim() });
    if (f.tracing) chips.push({ key: "trace", label: `Tracing: ${f.tracing.name} · ${DEPTH_LABEL[f.tracing.depth] || f.tracing.depth}` });
    return chips;
  }
  // A copy of the filters with the one named by `key` turned off.
  function clearFilter(f, key) {
    const g = { ...f, lanes: list(f.lanes).slice(), bands: list(f.bands).slice(), links: list(f.links).slice() };
    const [kind, val] = String(key).split(":");
    if (kind === "lane") g.lanes = g.lanes.filter(x => x !== val);
    else if (kind === "band") g.bands = g.bands.filter(x => x !== val);
    else if (kind === "link" && LINE_TYPES.includes(val)) {
      g.links = g.links.filter(x => x !== val);
      if (DEFAULT_LINKS.includes(val)) g.links.push(val);
    }
    else if (kind === "bridge") g.bridge = false;
    else if (kind === "mine") g.mine = true;
    else if (kind === "tech") g.tech = false;
    else if (kind === "q") g.q = "";
    else if (kind === "trace") { g.tracing = null; g.trace = null; }
    return g;
  }
  function clearAll(f) {
    return activeFilters(f).reduce((g, c) => clearFilter(g, c.key), f);
  }

  // The node, its ancestors (followed upstream) and its descendants (followed
  // downstream), up to `depth` links each way (a number, or "all"). Siblings that
  // only share an ancestor are left out. Only the given edges are followed.
  function lineageOf(id, edges, depth) {
    const max = depth === "all" ? Infinity : Number(depth);
    const out = new Set([id]);
    const walk = (from, next) => {
      let frontier = [from], seen = new Set([from]);
      for (let step = 0; step < max && frontier.length; step++) {
        const nxt = [];
        for (const cur of frontier) for (const e of edges) {
          const other = next(e, cur);
          if (other && !seen.has(other)) { seen.add(other); out.add(other); nxt.push(other); }
        }
        frontier = nxt;
      }
    };
    walk(id, (e, cur) => (e.to === cur ? e.from : null));
    walk(id, (e, cur) => (e.from === cur ? e.to : null));
    return out;
  }
  // The lineage of `id` through the links on view: the same rules as drawing (tech, my nodes,
  // link types, and in hide mode the lenses), so a trace never passes through a hidden node.
  function lineageOnView(id, depth, nodes, edges, f) {
    const byId = new Map(nodes.map(n => [n.id, n]));
    // The root keeps all its own links, as a selected node does; this doesn't depend on
    // the selection, so a shared URL rebuilds the same trace (Codex review of PR #37).
    const base = { ...f, trace: null, selected: id };
    return lineageOf(id, edges.filter(e => edgeShown(e, byId, base)), depth);
  }
  // ── The view in the URL hash, so a prepared view can be shared ────────────
  // Defaults are left out, so the default view has an empty hash. Reading is
  // strict: only known lanes, bands, link types and node ids are kept.
  const LANE_IDS = Object.keys(PARADIGMS);
  const MAX_Q = 100;
  // The one search limit, used live and in the hash: 100 characters (code points, so an
  // emoji is never split), with any lone half of a surrogate pair dropped so it can be encoded.
  // It keeps spaces as typed (the search box holds it while the visitor types); trimming
  // happens only when matching and when sharing.
  // Ask the map works only from the origins in ALLOWED_ORIGIN (api/ask.js rejects the rest,
  // and the Turnstile widget fails on other hostnames). Exact match, as the server checks it.
  // `here`: the page is already on the official URL (e.g. production missing ALLOWED_ORIGIN),
  // so there is nowhere to send the visitor; the box is just not switched on.
  function askGate(origin, allowed, fallback) {
    const list = Array.isArray(allowed) ? allowed : [];
    const ok = list.includes(origin);
    const official = list[0] || fallback || "";
    const here = !ok && official === origin;
    return { ok, official: here ? "" : official, here };
  }
  function officialLink(official, hash) {
    return official + "/" + (hash || "");
  }

  function capQuery(q) {
    const raw = typeof q === "string" ? q : q == null ? "" : String(q);
    return Array.from(raw).filter(ch => !/^[\uD800-\uDFFF]$/.test(ch)).slice(0, MAX_Q).join("");
  }
  function filtersToHash(v) {
    const parts = [];
    const add = (k, val) => parts.push(k + "=" + encodeURIComponent(val));
    if (v.view === "cards") add("view", "cards");
    if (list(v.lanes).length) parts.push("lanes=" + list(v.lanes).join(","));
    if (list(v.bands).length) parts.push("eras=" + list(v.bands).join(","));
    if (!sameLinks(v.links, DEFAULT_LINKS)) parts.push("links=" + LINE_TYPES.filter(t => list(v.links).includes(t)).join(","));
    if (v.bridge) add("bridge", 1);
    if (v.mine === false) add("mine", 0);
    if (v.tech) add("tech", 1);
    if (v.hide) add("hide", 1);
    const q = capQuery(v.q).trim();
    if (q) add("q", q);
    if (v.trace) {
      parts.push("trace=" + encodeURIComponent(v.trace.id));
      if (v.trace.depth !== "all") add("depth", v.trace.depth);
    }
    return parts.join("&");
  }
  function filtersFromHash(hash, known) {
    const ids = new Set(list(known && known.ids));
    const raw = {};
    for (const part of str(hash).replace(/^#/, "").split("&")) {
      const i = part.indexOf("=");
      if (i < 1) continue;
      let val;
      try { val = decodeURIComponent(part.slice(i + 1).replace(/\+/g, " ")); } catch (e) { continue; }
      raw[part.slice(0, i)] = val;
    }
    const pick = (key, allowed) => (key in raw ? raw[key].split(",").filter((x, j, a) => allowed.includes(x) && a.indexOf(x) === j) : null);
    const depth = raw.depth === "1" ? 1 : raw.depth === "2" ? 2 : "all";
    return {
      view: raw.view === "cards" ? "cards" : "timeline",
      lanes: pick("lanes", LANE_IDS) || [],
      bands: pick("eras", BANDS.map(b => b.id)) || [],
      links: pick("links", LINE_TYPES) || DEFAULT_LINKS.slice(),
      bridge: raw.bridge === "1",
      mine: raw.mine !== "0",
      tech: raw.tech === "1",
      hide: raw.hide === "1",
      q: capQuery(raw.q).trim(),
      trace: raw.trace && ids.has(raw.trace) ? { id: raw.trace, depth } : null
    };
  }
  function nodeMatches(n, f) {
    const q = str(f.q).toLowerCase();
    const textHit = !q || [n.name, n.era, ...(n.tags || [])].join(" ").toLowerCase().includes(q);
    return textHit && lensMatch(n, f);
  }
  // A link is drawn when both ends are visible and its type is on, or when it touches
  // the selected node (f.selected) or the traced root (f.tracing.id), whose own lineage is always shown.
  function edgeShown(e, nodes, f) {
    const byId = nodes instanceof Map ? nodes : new Map(nodes.map(n => [n.id, n]));
    const a = byId.get(e.from), b = byId.get(e.to);
    const roots = [f.selected, f.tracing && f.tracing.id].filter(Boolean);
    const own = roots.includes(e.from) || roots.includes(e.to);
    return !!a && !!b && nodeVisible(a, f) && nodeVisible(b, f) && (own || list(f.links).includes(e.type));
  }
  // Tensions as undirected pairs, one per pair even when both nodes list it; unknown ids are skipped.
  function tensionPairs(nodes) {
    const ids = new Set(nodes.map(n => n.id)), seen = new Set(), pairs = [];
    for (const n of nodes) {
      for (const t of list(n.tension)) {
        const key = [n.id, t].sort().join("\n");
        if (t === n.id || !ids.has(t) || seen.has(key)) continue;
        seen.add(key);
        pairs.push({ a: n.id, b: t });
      }
    }
    return pairs;
  }
  // A tension line is drawn only when the type is on and both nodes are visible.
  // Unlike links, a selected node doesn't turn them on: off means off.
  function tensionShown(pair, nodes, f) {
    const byId = nodes instanceof Map ? nodes : new Map(nodes.map(n => [n.id, n]));
    const a = byId.get(pair.a), b = byId.get(pair.b);
    return list(f.links).includes("ten") && !!a && !!b && nodeVisible(a, f) && nodeVisible(b, f);
  }
  function viewCounts(nodes, edges, f) {
    const byId = new Map(nodes.map(n => [n.id, n]));
    return {
      nodes: nodes.filter(n => nodeVisible(n, f) && nodeMatches(n, f)).length,
      totalNodes: nodes.length,
      links: edges.filter(e => edgeShown(e, byId, f)).length,
      totalLinks: edges.length
    };
  }

  // Cards draws no lines, so links are counted only on the timeline.
  function countLabel(c, view) {
    const nodesPart = `Showing ${c.nodes} of ${c.totalNodes} nodes`;
    return view === "timeline" ? `${nodesPart} · ${c.links} of ${c.totalLinks} links` : nodesPart;
  }

  // Timeline span in whole decades: 1900–2020 by default, widened to fit any node.
  // The timeline's span for the current view. When Hide mode or a trace narrows the map,
  // it fits the decades still shown, so they don't sit far off screen; otherwise the full axis.
  function viewRange(nodes, f) {
    const narrowed = !!f.trace || (!!f.hide && (list(f.lanes).length > 0 || list(f.bands).length > 0 || !!f.bridge));
    const ys = narrowed ? nodes.filter(n => nodeVisible(n, f)).map(n => n.y).filter(Number.isFinite) : [];
    if (!ys.length) return yearRange(nodes);
    const min = Math.floor(Math.min(...ys) / 10) * 10;
    return { min, max: Math.max(min + 10, Math.ceil(Math.max(...ys) / 10) * 10) };
  }
  // Year to x on the timeline (issue #31, part B). Years before `knee` hold few nodes, so they
  // take `earlyPx` per year; from `knee` on, `px` per year as before. x0 is the left margin.
  const TIME_SCALE = { x0: 20, px: 26, earlyPx: 10, knee: 1950 };
  function timeScale(range) {
    const { x0, px, earlyPx, knee } = TIME_SCALE;
    const min = range.min;
    const kneeX = x0 + Math.max(0, knee - min) * earlyPx;
    const x = y => (y < knee ? x0 + (y - min) * earlyPx : kneeX + (y - Math.max(knee, min)) * px);
    return { x, min, max: range.max };
  }
  // Link routing. A link runs from the right side of its source to the left side of its target.
  // Drawn as a plain curve, it can run behind a node it doesn't touch, meeting both its sides, and
  // seem to pass through it (Sociocracy → Holacracy behind Rugby and Scrum). Such a link drops into a gap between rows
  // instead, runs along it, and rises into its target. Links sharing a gap get their own lanes.
  // `pos` maps node id → {x, y, w, h}; `opts.gap` is the space between rows.
  function bezierPts(p0, p1, p2, p3, n) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([0, 1].map(k => Math.round((u*u*u*p0[k] + 3*u*u*t*p1[k] + 3*u*t*t*p2[k] + t*t*t*p3[k]) * 10) / 10));
    }
    return out;
  }
  function detour(x1, y1, x2, y2, g, s, e) {
    const run = [];
    const from = x1 + 2*s, to = x2 - 2*e, steps = Math.max(1, Math.ceil((to - from) / 8));
    for (let i = 1; i < steps; i++) run.push([from + (to - from) * i / steps, g]);
    return {
      d: `M${x1},${y1} C${x1+s},${y1} ${x1+s},${g} ${from},${g} L${to},${g} C${x2-e},${g} ${x2-e},${y2} ${x2},${y2}`,
      points: bezierPts([x1,y1], [x1+s,y1], [x1+s,g], [from,g], 12).concat(run, bezierPts([to,g], [x2-e,g], [x2-e,y2], [x2,y2], 12)),
      run: [from, to]
    };
  }
  // Two gaps: drop into gap g1, run to column xc, step to gap g2, run on, rise into the target.
  function detour2(x1, y1, x2, y2, g1, g2, xc, s, e) {
    const t = 7, from = x1 + 2*s, to = x2 - 2*e;
    const line = (u, v, g) => { const out = [], n = Math.max(1, Math.ceil((v - u) / 8));
      for (let i = 1; i < n; i++) out.push([u + (v - u) * i / n, g]); return out; };
    return {
      d: `M${x1},${y1} C${x1+s},${y1} ${x1+s},${g1} ${from},${g1} L${xc-t},${g1} C${xc},${g1} ${xc},${g2} ${xc+t},${g2} L${to},${g2} C${x2-e},${g2} ${x2-e},${y2} ${x2},${y2}`,
      points: bezierPts([x1,y1], [x1+s,y1], [x1+s,g1], [from,g1], 12).concat(line(from, xc - t, g1),
        bezierPts([xc-t,g1], [xc,g1], [xc,g2], [xc+t,g2], 12), line(xc + t, to, g2),
        bezierPts([to,g2], [x2-e,g2], [x2-e,y2], [x2,y2], 12)),
      runs: [[g1, from, xc - t], [g2, xc + t, to]]
    };
  }
  function routeLinks(links, pos, opts) {
    const gap = (opts && opts.gap) || 10, half = gap / 2;
    const lanes = [0];
    for (let k = 3; k <= half - 2; k += 3) lanes.push(-k, k);
    const ids = Object.keys(pos);
    const clear = (pts, a, b) => !ids.some(id => {
      if (id === a || id === b) return false;
      const o = pos[id];
      return pts.some(([x, y]) => x > o.x - 2 && x < o.x + o.w + 2 && y > o.y - 1 && y < o.y + o.h + 1);
    });
    // Reads as passing through a node: the line meets both its left and its right side.
    // A line that only crosses behind a node at an angle reads fine and keeps its curve.
    const yAt = (pts, x) => { let best = null;
      for (const p of pts) if (!best || Math.abs(p[0] - x) < Math.abs(best[0] - x)) best = p;
      return best && Math.abs(best[0] - x) < 6 ? best[1] : null; };
    const passesThrough = (pts, a, b) => ids.some(id => {
      if (id === a || id === b) return false;
      const o = pos[id], l = yAt(pts, o.x), r = yAt(pts, o.x + o.w);
      return l !== null && r !== null && l > o.y && l < o.y + o.h && r > o.y && r < o.y + o.h;
    });
    const levels = [...new Set(ids.flatMap(id => [pos[id].y - half, pos[id].y + pos[id].h + half]))];
    const taken = {};  // gap level → [{lane, from, to}]
    return links.map(({ a, b, type }) => {
      const p1 = pos[a], p2 = pos[b];
      const x1 = p1.x + p1.w, y1 = p1.y + p1.h / 2, x2 = p2.x, y2 = p2.y + p2.h / 2;
      const dx = Math.max(40, (x2 - x1) / 2);
      const plain = { a, b, type, routed: false,
        d: `M${x1},${y1} C${x1+dx},${y1} ${x2-dx},${y2} ${x2},${y2}`,
        points: bezierPts([x1,y1], [x1+dx,y1], [x2-dx,y2], [x2,y2], Math.max(60, Math.ceil(Math.abs(x2 - x1) / 4))) };
      if (!passesThrough(plain.points, a, b)) return plain;
      const mid = (y1 + y2) / 2;
      const near = [p1.y + p1.h + half, p1.y - half, p2.y - half, p2.y + p2.h + half];
      const order = near.concat(levels.slice().sort((u, v) => Math.abs(u - mid) - Math.abs(v - mid) || u - v));
      let shared = null;  // the first clear route, if every lane of every clear gap is taken
      for (const [s, e] of [[14, 14], [5, 14], [14, 5], [5, 5]]) {
        if (x2 - x1 <= 2*s + 2*e) continue;
        for (const g of order) {
          const middle = detour(x1, y1, x2, y2, g, s, e);
          if (!clear(middle.points, a, b)) continue;
          if (!shared) shared = middle;
          const used = taken[g] || (taken[g] = []);
          for (const lane of lanes) {
            const r = detour(x1, y1, x2, y2, g + lane, s, e);
            if (used.some(u => u.lane === lane && u.from < r.run[1] && r.run[0] < u.to)) continue;
            if (!clear(r.points, a, b)) continue;
            used.push({ lane, from: r.run[0], to: r.run[1] });
            return { a, b, type, routed: true, d: r.d, points: r.points };
          }
        }
      }
      if (shared) return { a, b, type, routed: true, d: shared.d, points: shared.points };
      // No single gap is clear: step from a gap near the source to one near the target,
      // in the first clear column, on lanes not yet taken.
      const byDist = y => levels.slice().sort((u, v) => Math.abs(u - y) - Math.abs(v - y) || u - v).slice(0, 4);
      for (const [s, e] of [[14, 14], [5, 14], [14, 5], [5, 5]]) {
        const lo = x1 + 2*s + 14, hi = x2 - 2*e - 14;
        if (hi <= lo) continue;
        for (const g1 of byDist(y1)) for (const g2 of byDist(y2)) {
          if (g1 === g2) continue;
          for (let xc = lo; xc <= hi; xc += 8) {
            if (!clear(detour2(x1, y1, x2, y2, g1, g2, xc, s, e).points, a, b)) continue;
            for (const lane of lanes) {
              const r = detour2(x1, y1, x2, y2, g1 + lane, g2 + lane, xc, s, e);
              const free = r.runs.every(([g, f, t]) => !(taken[g - lane] || []).some(u => u.lane === lane && u.from < t && f < u.to));
              if (!free || !clear(r.points, a, b)) continue;
              for (const [g, f, t] of r.runs) (taken[g - lane] || (taken[g - lane] = [])).push({ lane, from: f, to: t });
              return { a, b, type, routed: true, d: r.d, points: r.points };
            }
            break;  // the column is clear but every lane is taken: try the next pair of gaps
          }
        }
      }
      return plain;
    });
  }

  // Launch splash. `releases` are the latest ones, newest first, each with a PR number.
  // The browser keeps the PR number of the latest release the visitor has seen (SPLASH_KEY).
  // New visitors get the welcome; returning ones get the releases since their last visit;
  // without browser storage, nothing (the reading guide is still on the page).
  const SPLASH_KEY = "lineage-map:last-release";
  function readSeen(v) {
    return typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null;
  }
  function splashMarker(releases) {
    return releases && releases.length ? releases[0].pr : null;
  }
  // The marker to store on close: never older than what is stored now (another tab may have moved it on).
  function nextSeen(stored, latest) {
    if (stored === null || stored === undefined) return latest === undefined ? null : latest;
    if (latest === null || latest === undefined) return stored;
    return Math.max(stored, latest);
  }
  function splashFor(visitor, releases) {
    if (!visitor.storage) return null;
    const list = releases || [];
    if (visitor.seen === null || visitor.seen === undefined) {
      // Visitors from before the splash have no marker, but their own nodes show they've been here.
      if (!visitor.hasOwnNodes) return { kind: "welcome", releases: [] };
      return list.length ? { kind: "whatsnew", releases: list.slice() } : null;
    }
    const fresh = list.filter(r => r.pr > visitor.seen);
    return fresh.length ? { kind: "whatsnew", releases: fresh } : null;
  }
  function yearRange(nodes) {
    const ys = nodes.map(n => n.y).filter(Number.isFinite);
    return {
      min: Math.min(1900, Math.floor(Math.min(...ys) / 10) * 10),
      max: Math.max(2020, Math.ceil(Math.max(...ys) / 10) * 10)
    };
  }

  return {
    PARADIGMS, EDGE_LABEL, STORAGE_KEY, SUGGESTION_KINDS, SUGGESTION_LIMITS, suggestionUrl,
    nodeVisible, hiddenLinksNote, nodeMatches, lanesOnView, activeFilters, clearFilter, clearAll, BANDS, LINK_TYPES, LINE_TYPES, LINE_LABEL, DEFAULT_LINKS, DEPTH_LABEL, edgeShown, tensionPairs, tensionShown, viewCounts, countLabel, lineageOf, lineageOnView, filtersToHash, filtersFromHash, capQuery, viewRange, timeScale, TIME_SCALE, routeLinks, splashFor, splashMarker, readSeen, nextSeen, SPLASH_KEY, askGate, officialLink,
    yearRange, slugify, draftToNode, issueUrl, publicShape, loadLocal, saveLocal, removeLocal, answerSegments
  };
});
