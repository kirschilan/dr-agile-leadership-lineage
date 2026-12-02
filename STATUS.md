# Status — Leadership & Organization Lineage

One-page entry point. Dated work goes in the session log below, not here.

## Resume here (for Claude Code)

The planning happened in a long chat. This section carries the decisions across. The repo is now the source of truth; the chat is not.

**Next steps, in order:**

1. Run `npm run check` and confirm it's green on a fresh clone.
2. Connect the repo to a Vercel project and set the environment variables in `.env.example`.
3. Set the Anthropic Console spend limit at or below `ASK_MONTHLY_BUDGET_USD`.
4. Deploy, then check the page: timeline scroll lock, horizontal scroll, filters, search, cards view, tech lens.
5. Verify the start year and citation of every node (see Open items).
6. Retire the published artifact (`https://claude.ai/artifact/1NMbzxSGaJqL1v42QnASa6`) once the Vercel site is live, and point people to the new URL.

**Decisions already made (don't re-open without a logged reason):**

- Hosting on Vercel. `api/ask.js` is the only function.
- Suggestions: each user's own additions live in their browser. "Request to add" opens a pre-filled GitHub issue. Approved changes merge by pull request. No public write endpoint.
- Question box: answers from the map first, and general knowledge is labelled "Beyond the map (unverified)". Open to everyone for now.
- Cost: the owner pays. A global monthly budget is enforced in code and backed by a spend limit in the Anthropic Console.
- Abuse controls: Turnstile, per-visitor limits per minute and per day, origin allow-list, input and output caps, fixed model and system prompt.
- Lineage types are strict: `inh` only when the source explicitly builds on the earlier work.
- Working agreements: Definition of Done in `docs/DefinitionOfDone.md`; test-first per `.claude/skills/tdd/SKILL.md`.

**Open questions still for the owner:**

- Whether the question box stays fully public or moves behind a sign-in later.
- Whether a community of practice needs contribution guidelines beyond the PR template.

## Current state

- Data: 40 nodes and 54 lineage links, seeded from the master map published on 2026-12-02.
- Page: built from `public/template.html` and `data/`. Timeline and cards views, search, paradigm filters, tech lens.
- Tests: 12 passing (validator rules, question-box guards). `npm run check` runs tests, validation, and build.
- Question box: code and tests written, **not deployed**. Needs environment variables and a store (see README).
- Contributions: issue template and PR template in place. Requests become GitHub issues, so the backend accepts no public writes.

## Changes from the published artifact

Three edges ran backwards in time and were removed or replaced, because the validator now rejects them:

- `toc → lean` removed (Theory of Constraints is 1984; Lean is 1950).
- `xp → agile` replaced with `xp → devops` (loose), since Agile is dated 1995 and XP 1999.
- `lean-sw → agile` removed for the same reason.

The published artifact still shows the old links until it's retired.

## Open items

- [ ] Verify start years and citations for every node before workshop use.
- [ ] Sociocracy "start here" is a pointer, not a specific title. Replace it.
- [ ] Agile & Scrum start year is 1995 (the Scrum origin). Confirm it's the right anchor, since the Manifesto is 2001.
- [ ] Add Turnstile, Upstash, and Anthropic keys in Vercel; set the Console spend limit.
- [ ] Set `ALLOWED_ORIGIN` to the production domain.
- [ ] Add the usability and security passes (Copilot) once the site is live.

## Decisions log

- 2026-12-02: Hosting on Vercel; question box as a Vercel function with a monthly budget. Owner pays.
- 2026-12-02: Suggestions via GitHub issues and pull requests. No public write endpoint.
- 2026-12-02: Definition of Done and test-first workflow adopted, modelled on `team-pulse-survey`.

## Session log

- 2026-12-02: Scaffold created from the master map. Validator, build script, Vercel config, question-box function with budget and rate limits, issue and PR templates, CI.
- 2026-12-02: Validator rules moved into `scripts/validate-lib.js` with tests. Question-box guard tests added. Definition of Done and TDD skill added. Handoff to Claude Code.
