// Renders the page: embeds the map data and the page config into public/template.html.
const PLACEHOLDER = "/*__DATA__*/";
const CONFIG_PLACEHOLDER = "/*__CONFIG__*/";
const REPO = "kirschilan/dr-agile-leadership-lineage";

// Escape "<" so the JSON cannot close the surrounding <script> tag.
const toScriptJson = value => JSON.stringify(value).replace(/</g, "\\u003c");

// The template writes `/*__X__*/null` so it stays valid script on its own; the
// fallback `null` is replaced too. A replacer function keeps "$&" etc. literal.
const fill = (html, marker, value) => {
  const re = new RegExp(marker.replace(/[/*]/g, "\\$&") + "(null\\b)?");
  return html.replace(re, () => toScriptJson(value));
};

function renderPage(template, data, options = {}) {
  if (!template.includes(PLACEHOLDER)) {
    throw new Error(`template.html is missing the ${PLACEHOLDER} placeholder`);
  }
  // Same parsing as api/ask.js, so the page knows where the question box will work.
  const askOrigins = String(options.allowedOrigin || "").split(",").map(s => s.trim()).filter(Boolean);
  const host = String(options.productionHost || "").trim();
  const config = {
    turnstileSiteKey: String(options.turnstileSiteKey || ""),
    askOrigins,
    // Where to send visitors from other URLs: the first allowed origin, else Vercel's production host.
    officialUrl: askOrigins[0] || (host ? "https://" + host : ""),
    repo: REPO,
    // The latest releases for the launch splash (scripts/changelog-lib.js splashReleases).
    releases: Array.isArray(options.releases) ? options.releases : []
  };
  return fill(fill(template, PLACEHOLDER, data), CONFIG_PLACEHOLDER, config);
}

module.exports = { renderPage, PLACEHOLDER, CONFIG_PLACEHOLDER };
