# Status — Leadership & Organization Lineage

One-page entry point. Dated work goes in the session log below, not here.

## Current state

- Data: 40 nodes and 54 lineage links, seeded from the master map published on 2026-12-02.
- Map: built from `public/template.html` and `data/`. Timeline and cards views, search, paradigm filters, tech lens.
- Question box: code written, **not deployed**. Needs environment variables and a store (see README).
- Contributions: issue template and PR template in place. Requests become GitHub issues, so the backend accepts no public writes.

## Decisions locked in

- Hosting: Vercel, serving `public/`, with `api/ask.js` as the only function.
- Suggestions: local browser storage for personal additions; "Request to add" opens a pre-filled GitHub issue; approved changes merge as pull requests.
- Question box: answers from the map first; general knowledge is labelled "Beyond the map (unverified)".
- Cost: a global monthly budget enforced in code and backed by an Anthropic Console spend limit. The owner pays.
- Access: open to the public for now. Restricting to community members is deliberately deferred.

## Changes from the published artifact

The following edges were removed or changed because they ran backwards in time and the validator now rejects them:

- `toc → lean` removed (Theory of Constraints is 1984; Lean is 1950).
- `xp → agile` replaced with `xp → devops` (loose), since Agile is dated 1995 and XP 1999.
- `lean-sw → agile` removed for the same reason.

The published artifact still shows the old links until the next build from this repo.

## Open items

- [ ] Choose the start year for Agile & Scrum. It is 1995 here, which the validator accepts.
- [ ] Verify start years and citations for every node before workshop use.
- [ ] Sociocracy "start here" is a pointer, not a specific title. Replace it.
- [ ] Add Turnstile, Upstash, and Anthropic keys in Vercel; set the Console spend limit.
- [ ] Set `ALLOWED_ORIGIN` to the production domain.
- [ ] Decide whether the question box stays open to the public or moves behind a sign-in.

## Session log

- 2026-12-02: Scaffold created from the master map. Validator, build script, Vercel config, question-box function with budget and rate limits, issue and PR templates, CI.
