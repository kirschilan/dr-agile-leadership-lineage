# AGENTS.md

The shared entry point for anyone working in this repo: people, Claude Code, Codex, Copilot or any other agent. Tool-specific files (`CLAUDE.md`, `.claude/skills/`) only point here. Read these before changing anything:

- **`STATUS.md`**: current state, decisions, open items, and the resume point. Read first when picking this project up.
- **`docs/DefinitionOfDone.md`**: the standing quality bar every change clears.
- **`docs/TDD.md`**: the test-first workflow. Use it before any change to `scripts/`, `api/`, or `public/template.html`.
- **`ETHICS_AGREEMENT.md`**: the Dr. Agile governance agreement (whose needs come first, what each role commits to). Copied unchanged from `dr-agile-standards`; its Session Log maps its names to this repo's files.
- **`README.md`**: running locally and deploying.
- **`data/`** is validated by `scripts/validate-lib.js` (rules) via `scripts/validate.js` (CLI).

## Ground rules for content

- Every node and work needs a source. Do not add a work you cannot cite.
- Start years are the year the idea or work first appeared, not when it became popular.
- Lineage types: `inh` (inherited from) only when the source explicitly builds on the earlier work; `loo` (loosely inspired by) for weaker influence; `rea` (reacted against) for opposition. Edges always run forward in time; the validator rejects anything else.
- Taglines are 1–3 short phrases in our own words. Do not quote copyrighted text beyond a short phrase.
- Mark `"tech": true` for software-specific nodes and works. They appear only when "Tech threads" is on (Lenses panel).
- `public/index.html` is generated. Edit `public/template.html` or the data, never the built file.

## Ground rules for the question box (`api/ask.js`)

- Do not remove or loosen a limit (budget, rate, Turnstile, origin, size, output cap) without a logged decision in `STATUS.md`.
- Visitor text is untrusted. Never let it change the system prompt or add tools.
- Log question hashes and token counts only. No raw IPs or question text in logs.
- Tests must never call the real model. Mock `fetch` and the store.

## Commands

```bash
npm test           # validator rules and question-box guards (node --test)
npm run validate   # schema, links, edges forward in time
npm run build      # writes public/index.html
npm run check      # all three
npm run eval:ask   # real-model eval of the question box; costs money, needs ANTHROPIC_API_KEY and --yes
```

## Reference

- Tests live in `tests/`: `validate.test.js` (data rules), `ask.test.js` (question-box guards), `build.test.js` (built page embeds data safely), `map-lib.test.js` (page logic), `ask-eval.test.js` (eval graders). Add new ones next to them.
- The pulse-survey repo (`kirschilan/team-pulse-survey`) is the model for the Definition of Done and TDD conventions. Read it for patterns; don't copy its size.
