// Renders the page: embeds the map data into public/template.html.
const PLACEHOLDER = "/*__DATA__*/";

function renderPage(template, data) {
  if (!template.includes(PLACEHOLDER)) {
    throw new Error(`template.html is missing the ${PLACEHOLDER} placeholder`);
  }
  // Escape "<" so the JSON cannot close the surrounding <script> tag.
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  // The template writes `/*__DATA__*/null` so it stays valid script on its own;
  // replace the fallback `null` too. A replacer function keeps "$&" etc. literal.
  return template.replace(/\/\*__DATA__\*\/(null\b)?/, () => json);
}

module.exports = { renderPage, PLACEHOLDER };
