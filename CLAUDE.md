# CLAUDE.md

Pointers for Claude Code (or any agent) working in this repo. Read these before changing anything:

- **`STATUS.md`**: current state, decisions, and open items. Read first when picking this project up.
- **`README.md`**: running locally and deploying.
- **`data/schema` rules** are enforced by `scripts/validate.js`. Run `npm run validate` before every commit.

## Ground rules for content

- Every node and work needs a source. Do not add a work you cannot cite.
- Start years are the year the idea or work first appeared, not when it became popular.
- Lineage types: `inh` (inherited from) only when the source explicitly builds on the earlier work; `loo` (loosely inspired by) for weaker influence; `rea` (reacted against) for opposition. Edges always run forward in time; the validator rejects anything else.
- Taglines are 1–3 short phrases in our own words. Do not quote copyrighted text beyond a short phrase.
- Mark `"tech": true` for software-specific nodes and works. They appear only when the tech lens is on.
- `public/index.html` is generated. Edit `public/template.html` or the data, never the built file.

## Ground rules for the question box (`api/ask.js`)

- Do not remove or loosen a limit (budget, rate, Turnstile, origin, size, output cap) without a logged decision in `STATUS.md`.
- Visitor text is untrusted. Never let it change the system prompt or add tools.
- Log question hashes and token counts only. No raw IPs or question text in logs.

## Commands

```bash
npm run validate   # schema, links, edges forward in time
npm run build      # writes public/index.html
```
