# Leadership & Organization Lineage

An interactive map of how leadership and organization ideas inherit from, borrow from, and react against each other, from the 1900s to now. Time runs left to right, and each paradigm is a lane.

- **Map:** `public/index.html`, built from `public/template.html` and the data in `data/`.
- **Data:** `data/nodes.json` (ideas and their works), `data/edges.json` (lineage links).
- **Question box:** "Ask the map" on the page, answered by `api/ask.js`, a Vercel function with usage limits. Off until configured (`TURNSTILE_SITE_KEY` and the keys in `.env.example`).
- **Your own nodes:** "+ Add your node" adds a node to your own map, saved in your browser only. "Propose for the public map" opens a pre-filled request issue for review.
- **Page logic:** `public/map-lib.js` (form checks, proposals, saved nodes, answer links), tested in `tests/map-lib.test.js`.
- **Contributions:** community members suggest additions through the "Request to add to the map" issue template. Approved changes come in as pull requests.

## Run locally

```bash
npm run validate   # schema, links, edges forward in time
npm run build      # writes public/index.html
```

Open `public/index.html` in a browser.

## Checking the question box against the real model

`npm test` never calls the model. To see how the real model answers, run the eval on your own machine with your Anthropic key:

```bash
ANTHROPIC_API_KEY=sk-ant-... npm run eval:ask -- --yes
```

Without `--yes` it only prints the plan and a cost estimate (about 1.5 cents for 12 calls on Haiku 5.5). It compares the production instructions with the previous ones as a baseline, prints a pass rate per check for each and writes every answer to `evals/out/`, which git ignores.

## Add or change content

1. Edit `data/nodes.json` or `data/edges.json`.
2. Run `npm run validate`. Fix any error it reports.
3. Run `npm run build` and open the page to check the change.
4. Open a pull request using the template. Each new work needs a source.

Start years are the year the idea or work first appeared. Lineage types are strict: **inherited from** only when the source explicitly builds on the earlier work; otherwise **loosely inspired by** or **reacted against**.

## Deploy

Vercel builds with `node scripts/build.js` and serves `public/`. Set the environment variables in `.env.example` in the Vercel project. Without them, the map still works and the question box shows "not configured".

## Question box limits

- Monthly cutoff on recorded spend (`ASK_MONTHLY_BUDGET_USD`), checked before each call. A call in flight, or several at once, can take spend slightly past it, so the Anthropic Console spend limit on the API key is the hard cap.
- Per-visitor limits per minute and per day, keyed on a salted hash of the IP.
- Cloudflare Turnstile before each question, origin allow-list, body and input size caps, and a fixed output-token cap.
- The model and system prompt are fixed on the server; visitor text is delimited and treated as data.

## License

- Code: [MIT License](LICENSE), Copyright (c) 2026 kirschilan.
- Content (`data/` and the map's own text, including the wording in `public/template.html`): [CC BY 4.0](LICENSE-content.md). [`LICENSE-content.md`](LICENSE-content.md) says where the line falls in mixed files. Cited works belong to their authors and publishers.
- Suggestions sent through the issue forms are accepted under CC BY 4.0.
- Release notes: [`CHANGELOG.md`](CHANGELOG.md).
