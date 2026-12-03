# Status — Leadership & Organization Lineage

One-page entry point. Dated work goes in the session log below, not here.

## Resume here (for Claude Code)

The planning happened in a long chat. This section carries the decisions across. The repo is now the source of truth; the chat is not.

**Next steps, in order:**

1. ~~Run `npm run check` on a fresh clone.~~ Done 2026-12-02.
2. Connect the repo to a Vercel project and set the environment variables in `.env.example`.
3. ~~Set the Anthropic Console spend limit at or below `ASK_MONTHLY_BUDGET_USD`.~~ Done (owner, 2026-12-02).
4. Deploy, then check the page: timeline scroll lock, horizontal scroll, filters, search, cards view, tech lens.
5. ~~Verify the start year and citation of every node.~~ Done 2026-12-02 (see Decisions log).
6. Retire the published artifact (`https://claude.ai/artifact/1NMbzxSGaJqL1v42QnASa6`) once the Vercel site is live, and point people to the new URL.

**Decisions already made (don't re-open without a logged reason):**

- Hosting on Vercel. `api/ask.js` is the only function.
- Suggestions: each user's own additions live in their browser. "Request to add" opens a pre-filled GitHub issue. Approved changes merge by pull request. No public write endpoint.
- Question box: answers from the map first, and general knowledge is labelled "Beyond the map (unverified)". Open to everyone for now.
- Cost: the owner pays. The code stops answering once recorded monthly spend reaches the budget (a soft cutoff: in-flight and concurrent calls can overshoot slightly). The Anthropic Console spend limit is the hard cap.
- Abuse controls: Turnstile, per-visitor limits per minute and per day, origin allow-list, input and output caps, fixed model and system prompt.
- Lineage types are strict: `inh` only when the source explicitly builds on the earlier work.
- Working agreements: Definition of Done in `docs/DefinitionOfDone.md`; test-first per `.claude/skills/tdd/SKILL.md`.

**Open questions still for the owner:**

- Whether the question box stays fully public or moves behind a sign-in later.
- Whether a community of practice needs contribution guidelines beyond the PR template.

## Current state

- Data: 47 nodes and 61 lineage links, seeded from the master map published on 2026-12-02, with the first verification pass applied (see Session log).
- Page: built from `public/template.html` and `data/`. Timeline and cards views, search, paradigm filters, tech lens.
- Deployed at https://dr-agile-leadership-lineage.vercel.app/ (map only). The first deploy showed no data because of a build bug, fixed 2026-12-02.
- Tests: 163 passing (validator rules, question-box guards, built page, page logic in `public/map-lib.js`). `npm run check` runs tests, validation, and build.
- Question box: "Ask the map" dialog and server code written and tested, **not live**. Needs environment variables, including `TURNSTILE_SITE_KEY`, and a store (see `.env.example`).
- Your own nodes: "+ Add your node" saves a node in the visitor's browser (never on the server) and offers "Propose for the public map", which opens the request issue form pre-filled.
- Suggestions: "Suggest to the map" opens a short issue form (`suggest.yml`) pre-filled for a new node, a new work, a link between two existing nodes, or a correction, without building a node first.
- Contributions: issue template and PR template in place. Requests become GitHub issues, so the backend accepts no public writes.

## Changes from the published artifact

Three edges ran backwards in time and were removed or replaced, because the validator now rejects them:

- `toc → lean` removed (Theory of Constraints is 1984; Lean is 1950).
- `xp → agile` replaced with `xp → devops` (loose), since Agile is dated 1995 and XP 1999.
- `lean-sw → agile` removed for the same reason.

On 2026-12-02 Agile was split into Scrum (1995) and the Agile Manifesto (2001). That restored `xp → agile` and added `scrum → agile`, plus `agile → lean-sw` as loose inspiration (the Poppendiecks' subtitle "An Agile Toolkit" shows a connection, not explicit building on the Manifesto).

The published artifact still shows the old links until it's retired.

## Open items

- [x] Verify start years and citations for every node. Source check done 2026-12-02: four nodes corrected (Follett, Lewin, SECI, Sociocracy); see Decisions log.
- [x] Sociocracy "start here" replaced with Endenburg (1998).
- [x] Agile split into Scrum (1995) and Agile Manifesto (2001).
- [x] Question-box UI ("Ask the map") built 2026-12-02. Needs `TURNSTILE_SITE_KEY` in Vercel to switch on.
- [x] "Add your node" built 2026-12-02: saved in the visitor's browser; "Propose for the public map" opens the request issue form pre-filled.
- [x] Empty answers: seen live 2026-12-02 (bot check passed, answer empty). `claude-haiku-5-5` reasons by default and that used up the 600-token cap. Fixed by turning reasoning off in `api/ask.js`; the cap is unchanged.
- [x] Answer cut short at the 600-token cap (seen live 2026-12-02). Not the cap: the instructions let answers run long, with Markdown, mixed citation brackets, and map taglines presented as authors' quotes. Fixed with revised instructions chosen by `npm run eval:ask`; the cap stays at 600.
- [x] Turnstile and Anthropic keys in Vercel: confirmed working by the owner 2026-12-02.
- [x] Upstash key in Vercel and the Console spend limit: confirmed by the owner 2026-12-02.
- [x] `ALLOWED_ORIGIN` set to the production domain (owner, 2026-12-02).
- [ ] Add the usability and security passes (Copilot) once the site is live.
- [x] Add your node: allow successor links (an existing node built on the new one). [Issue #13](https://github.com/kirschilan/dr-agile-leadership-lineage/issues/13). Built 2026-12-03.
- [x] Quick "Suggest to the map" path, including links between existing nodes and corrections, without building a node first. [Issue #14](https://github.com/kirschilan/dr-agile-leadership-lineage/issues/14). Built 2026-12-03; released in #24, replied and closed.
- [ ] Retest "Suggest to the map" on production (owner). `suggest.yml` has been on `main` since release #24, and the live form builds a `template=suggest.yml` link with every field filled; that GitHub then shows the short form needs a signed-in check. GitHub reads issue forms only from the default branch, so on previews the link falls back to a blank issue with the title only.
- [x] Map congestion: more filters and a revised Lenses bar. [Issue #19](https://github.com/kirschilan/dr-agile-leadership-lineage/issues/19). Four phases (#20–#23) built 2026-12-03; released in #24, replied and closed.

**Backlog** (not scheduled):
- Draft a node with your own AI: copy the map, paste the proposal back into the Add form. [Issue #3](https://github.com/kirschilan/dr-agile-leadership-lineage/issues/3).

- [x] Made-up ids and lineage links (seen live 2026-12-02): checked by hand over two 3-run evals (84 answers), the model made up one link in total, under either prompt. The extra prompt lines did not help and were dropped (see Decisions log). Graders now catch both problems if they come back.

## Decisions log

- 2026-12-02: Hosting on Vercel; question box as a Vercel function with a monthly budget. Owner pays.
- 2026-12-02: Suggestions via GitHub issues and pull requests. No public write endpoint.
- 2026-12-02: Definition of Done and test-first workflow adopted, modelled on `team-pulse-survey`.
- 2026-12-02: Cynefin node anchored on Snowden (1999), not Weick. Agile split into Scrum (1995) and Agile Manifesto (2001). Owner decisions.
- 2026-12-02: Question box turns the model's reasoning down (`thinking: disabled` for the default Haiku 5.5; the accepted option per model for overrides, after Codex review of PR #5), so the 600-token output cap goes to the answer. Tightens, doesn't loosen, the limits. Empty replies now return an error (cost still counted); answers cut at the cap say so; refusals are reported.
- 2026-12-02: `ASK_PRICE_*` set to the `claude-haiku-5-5` prices (0.10 / 0.50 per million tokens). Anthropic key on the owner's individual account.

- 2026-12-02: `evals/ask-eval.js` calls the real model and costs the owner (about 2 cents per run of 18 calls on Haiku 5.5). It stays out of `npm test`, `npm run check`, and CI, does nothing without `--yes`, and builds each request with `api/ask.js`'s own `buildModelRequest`. Only its graders are unit-tested.
- 2026-12-02: Question-box instructions revised (plain text, ids only inside citation brackets, taglines never quoted as an author's words, under 200 words). Eval on Haiku 5.5, one run per case: the previous prompt failed 2 of 6 on the cap, 6 of 6 on Markdown, 3 of 6 on citations, 2 of 6 on quoted taglines; the revised prompt passed all but one quoted-tagline case. Longest revised answer used 378 of 600 output tokens, so the cap stays at 600: no limit changed. Haiku 5.5 uses about 2.2 output tokens per word, so 600 tokens is about 270 words.
- 2026-12-03: Added the Rugby node (Takeuchi & Nonaka, 1986) from request #11 as a new node, not a work on Scrum, so its year shows on the timeline (owner decision). `rugby → scrum` is `inh`: Schwaber's 1995 paper names the method after Takeuchi & Nonaka (1986) and cites the article. `rugby → seci` is `loo` (same authors; the knowledge-creation work grew out of their product-development studies). The requested `tavistock → rugby` link was left out: no source ties the 1986 article to socio-technical systems. Taglines reworded to short phrases.
- 2026-12-03: Request issues get a reply when the change reaches the public map (merged into `main`), not at the `staging` merge (per Codex review of PR #15): what changed, what differs from the request and why, and by whom. Added to `docs/DefinitionOfDone.md` section 6 and the PR template (owner decision).
- 2026-12-03: LLM reviews (Codex, Claude, Copilot) are posted as comments on the PR, and the author answers each finding there. Added to `docs/DefinitionOfDone.md` section 5 (owner decision).
- 2026-12-02: Prompt lines for "name (id)" citations and edge-only links (PR #9) tried and dropped. Three 3-run evals showed no gain over the live prompt (last run: 15/21 answers passed every check, against 16/21 live), and a hand check found the live prompt makes up links rarely (1 in 84 answers). A map-format change (per-node neighbour lists) was considered and not built: no measured problem to fix. PR #9 ships as eval tooling only; the live prompt is unchanged.
- 2026-12-02: Source check of all 41 nodes' start years and citations, with web sources for the doubtful ones. Changed: Follett (start now cites the 1925 lecture "Constructive Conflict", collected in Dynamic Administration, 1941); Lewin 1945 → 1936 (no 1945 work; field theory is first set out systematically in Principles of Topological Psychology, 1936, and action research in his 1946 Journal of Social Issues paper; 1936 per Codex review of PR #10); SECI 1995 → 1991 (Nonaka's 1991 HBR article; SECI named in his 1994 Organization Science paper; the 1995 book came after); Sociocracy (cites the 1981 Dutch original; sources disagree on 1988 or 1998 for the English translation, 1998 kept). No edge changed; all still run forward in time. Checked and left as is: Mayo 1924 (Hawthorne studies began 1924, Mayo's book 1933), Owen (User's Guide dated 1992 on Owen's site, 1993–94 elsewhere), Scrum 1995 (OOPSLA presentation; printed 1997), Dynamic Administration 1941, Bushe & Marshak 2009.
- 2026-12-03: Licensing (owner decision): code under the MIT License, content (`data/` and the map's own text) under CC BY 4.0, both "Copyright (c) 2026 kirschilan". No separate EULA: a Terms section in the page footer instead. Suggestions sent through the forms are accepted under CC BY 4.0. Each release adds its entry to `CHANGELOG.md`.

## Session log

- 2026-12-02: Scaffold created from the master map. Validator, build script, Vercel config, question-box function with budget and rate limits, issue and PR templates, CI.
- 2026-12-02: Validator rules moved into `scripts/validate-lib.js` with tests. Question-box guard tests added. Definition of Done and TDD skill added. Handoff to Claude Code.
- 2026-12-02: Fixed the empty deployed map: the build left a stray `null` after the embedded data (`const DATA = {...}null;`). Rendering moved to `scripts/build-lib.js` with `tests/build.test.js`. Data verification, first pass: corrected Organizational Choice authors, Out of the Crisis (1986), DevOps start 2009, Dialogic OD start 2009, contingency leadership cited to Fiedler (1967), Theory U first edition (2007), Stacey (1995) source; better citations for Sociocracy, Holacracy, Open Space, Appreciative Inquiry, Lean, Hawthorne.
- 2026-12-02: Codex review of PR #1: budget now described as a soft cutoff on recorded spend, with the Console limit as the hard cap; `agile → lean-sw` changed from `inh` to `loo` for lack of an explicit source.
- 2026-12-02: Added "Ask the map" and "+ Add your node" to the page. Logic in `public/map-lib.js` with `tests/map-lib.test.js`; the build passes the public Turnstile site key into the page. Checked in a headless browser with Turnstile and `/api/ask` stubbed: add, reload, propose link, remove, ask, error messages, phone width.
- 2026-12-02: Codex review of PR #2: the timeline now widens to fit any node year (form allows from 1800); proposals leave out links from the visitor's own unpublished nodes and list them as a note instead. Bring-your-own-AI node drafting logged as backlog issue #3.
- 2026-12-02: Question box live end to end after fixing two setup issues: `TURNSTILE_SITE_KEY` missing at build, and testing on a deployment URL instead of the production hostname (Turnstile error 110200). First real question came back empty; fixed in `api/ask.js` with tests for the model's reply.
- 2026-12-02: Added a standalone eval for the question box (`npm run eval:ask`): six questions (workshop, lineage path, unmapped topic, prompt injection, quote bait, comparison) × three variants (current instructions at 600 tokens, revised at 600, revised at 1,000), scored by `evals/ask-graders.js`. The live cut-short answer is a test fixture and fails five checks. Not run yet: no Anthropic key in the cloud session.
- 2026-12-02: Owner ran the eval (about $0.02). Shipped the revised instructions in `api/ask.js`; the eval now compares production with the previous prompt as a baseline. The injection case no longer needs a map citation, since a refusal need not cite a node.
- 2026-12-02: Codex review of PR #7: `--runs` must be a whole number from 1 to 10, checked before any paid call (`Infinity` was accepted); the eval's "complete" check now fails empty answers and refusals, as the live endpoint does, except where a case allows a refusal (the injection case).
- 2026-12-02: Follow-up to PR #7: instructions now require every mentioned node to be cited by a real id and links only where the map's edges connect the nodes. New graders `invented-ids` and `invented-links` (a passage that claims a lineage must connect each node it mentions to another by an edge or path; "does not link" is not a claim). New eval case `link-bait`; the baseline is now the prompt live from PR #7. The live answer is a fixture and fails both new checks.
- 2026-12-02: Owner's 3-run eval of PR #9 (about $0.05). Hand check of the 11 flagged answers against the data: 6 were grader false alarms (refusals naming PWNED, negated "does not link", nodes named by surname or bare id, links the map records as `tension`), 1 was a real made-up link (Holacracy and Laloux "linked to scrum's lineage"), and 4 production answers wrote ids outside the brackets ("gtg (Level 5 leadership)"), caused by the new "cite every node by its id" line. Graders fixed with those answers as judged fixtures; the citation line now spells out "name (id)". `--regrade` re-scores a saved report with the current graders, no model calls. Owner to re-run before merge.
- 2026-12-02: Owner's third 3-run eval: the 6 remaining link flags were all grader false alarms (every claim backed by an edge, path or tension). Prompt reverted to the live one. The link check now judges each link word in a sentence on its own, takes the nearest node before it as the subject, stops at clause breaks, and uses the previous sentence only for "It ..." or "Linked to ..." openings. 15 hand-judged real answers are grader fixtures.
- 2026-12-03: Triaged open issues. Added the Rugby node (#11). Filed #13 (successor links in Add your node) and #14 (quick suggest path) from the owner's review; both stay ahead of #3.
- 2026-12-03: Issue #13: "+ Add your node" link rows have a direction (earlier node / later node), so a visitor can record that a later node built on theirs (e.g. Scrum on Rugby). `draftToNode()` takes `dir: "in" | "out"` (default `in`) and checks time order both ways; proposals list outgoing links in lineage and as "Built on by"; saved nodes keep outgoing links. Tested in `tests/map-lib.test.js` (7 new tests) and checked in a headless browser at desktop and phone width.
- 2026-12-03: Issue #14: "Suggest to the map" dialog. `MapLib.suggestionUrl()` builds the issue link for four kinds (node, work, link, correction), only from public nodes, requires a source except for corrections, checks links run forward in time, caps text (name 100, source 300, explanation 600) and refuses links over 7,500 characters (GitHub limit about 8 KB). It opens a short issue form, `.github/ISSUE_TEMPLATE/suggest.yml`, which requires only kind, name and reason; `request-node.yml` stays for the full Add flow (per Codex review of PR #18). Tests read both forms' required fields and check every kind arrives with them filled. 13 new tests; checked in a headless browser at desktop and phone width.
- 2026-12-03: Issue #19, phase 1: the legend's three link types are toggles (hide or show those lines), and a live count reads "Showing N of M nodes · L of T links". Filtering rules moved into `MapLib` (`nodeVisible`, `nodeMatches`, `edgeShown`, `viewCounts`) with 6 new tests; checked in a headless browser at desktop and phone width (turning off "loosely inspired by" takes the default view from 48 to 18 lines).
- 2026-12-03: Issue #19, phase 2: "Trace this lineage" in the node panel (1 step / 2 steps / all) hides everything that is not upstream or downstream of the node; siblings that only share an ancestor stay hidden. A chip next to the count shows the trace and clears it. Tracing follows only the links on view (link types on, tech lens). `MapLib.lineageOf()` with 5 new tests; checked in a headless browser at desktop and phone width.
- 2026-12-03: Issue #19, phase 2 review (Codex, PR #21): focus stays on the trace button or depth select after the panel redraws, and adding a node outside the traced lineage stops the trace so the new node shows.
- 2026-12-03: Issue #19, phase 3: a Lenses ▾ panel replaces the lane chips and the tech-lens button. It has these groups:
- 2026-12-03: Issue #19, phase 3 review (Codex, PR #22): in Hide mode a trace no longer passes through nodes hidden by a lens (`MapLib.lineageOnView`, 1 new test), and long filter chips truncate with an ellipsis so × stays on screen.
- 2026-12-03: Issue #19, phase 4: the view lives in the URL hash (for example `#lanes=systems,practice&links=inh,rea&trace=scrum`), so the address bar can be copied to share a prepared view; opening or editing such a link restores it, and a shared trace opens that node's panel. Changes rewrite the hash in place (no history entries). Unknown lanes, eras, link types and node ids are dropped and search is capped at 100 characters. On phones (≤640px) the Lenses panel is a bottom sheet with a backdrop and Done. Decision: the button says Done, not Apply, because changes apply as they are made. `MapLib.filtersToHash` / `filtersFromHash` with 6 new tests; checked in a headless browser at desktop and phone width, including a tampered hash.
- 2026-12-03: Issue #19, phase 4 review (Codex, PR #23): search has one Unicode-safe limit, used live and in the hash (`MapLib.capQuery`: 100 code points, lone surrogates dropped), so an emoji at the limit no longer makes the hash throw and a shared search reopens unchanged. The phone sheet is modal: the rest of the page is inert, Tab wraps inside, Esc closes from anywhere, and focus returns to Lenses.
- 2026-12-03: Owner's phone report: with only Psychodynamic shown in Hide mode, the map looked blank behind a white block. Cause: the axis still ran 1900–2020, so the two nodes (1961, 1994) were far off screen, and the map box kept its full height below a single lane. Fix: when Hide mode or a trace narrows the map, the axis fits the decades still shown (`MapLib.viewRange`, 1 new test), and the map box shrinks to its content (`max-height`).
- 2026-12-03: Codex re-review of PR #23: the search cap trimmed spaces on every keystroke, so "theory u" typed key by key became "theoryu". `capQuery` now keeps the text as typed; trimming happens only when matching and in the shared hash (1 new test).
- 2026-12-03: Release #24 (staging → main): Suggest to the map (#14) and map filters (#19). Checked on production in a headless browser at desktop and phone width: shared link, Lenses, Hide fitting the timeline, and the suggest link (template `suggest.yml`, all fields filled). Replies posted on #14 and #19; both closed.
- 2026-12-03: "Ask the map" showed Turnstile's "Unable to connect to website". Cause: testing on a deployment URL, not the production hostname (second time; see 2026-12-02). First check for any Turnstile error: is the address `dr-agile-leadership-lineage.vercel.app`?
- 2026-12-03: Owner's bug: after stopping a trace, most lines stayed faded. Cause: there is no way to deselect a node, and the selection fading (44 of 48 lines at 7%) came back as soon as the trace ended. Fix: stopping a trace (panel button, chip ×, Clear all) returns every line to full strength; the node stays selected with its own lines bold, and clicking a node fades the rest again. `select(id, rebuild)` separates a visitor's click from a panel rebuild. Checked in a headless browser before (failing) and after; page wiring only, so no unit test.
- 2026-12-03: Deselect a node (owner's request): clicking the selected node again (timeline or Cards) or pressing Esc empties the panel and draws every line at full strength. Esc closes an open Lenses panel or dialog first and is ignored in text fields and selects; after Esc, focus goes to the node's card in Cards view, else to the panel. Esc now also closes the desktop Lenses panel wherever focus is. Checked in a headless browser (9 checks, failing before); page wiring only, so no unit test.
- 2026-12-03: Codex review of PR #25: with desktop Lenses and a dialog both open, Esc closed Lenses and blocked the dialog's own Esc. Esc now closes the topmost layer first: a dialog, then Lenses, then the selected node.
- 2026-12-03: Terms, release notes and licenses (owner's request). The footer has the accuracy disclaimer, a Terms section that opens in place (no warranty, not professional advice, AI answers can be wrong and questions go to Anthropic's API, own nodes stay in the browser, suggestions are shared under CC BY 4.0), and links to `CHANGELOG.md`, `LICENSE` and `LICENSE-content.md`. Both issue forms carry the CC BY 4.0 note. Five tests in `tests/build.test.js`. Checked in a headless browser at desktop and phone width: Terms opens without changing the URL hash, no sideways scroll.
- 2026-12-03: Codex review of PR #25 (licenses): `LICENSE-content.md` now says the map's own wording is CC BY 4.0 wherever it appears, including `public/template.html`, and MIT covers only the code parts of mixed files. The #12 release note now says what shipped (better eval checks for made-up ids and links), not that the live box stopped making them up.
- 2026-12-03: Release #29 (staging → main) is live: trace-stop fix, deselect with click or Esc, and the footer Terms with release notes and licenses. The owner authorized Claude to merge PR #25 into staging and release #29 into main this once. Checked on production: Terms is in the footer, and the Release notes, MIT License and CC BY 4.0 links resolve on `main`.
- 2026-12-03: Ask the map off the official URL (owner's request, after the Turnstile "Unable to connect" mix-ups). The build passes `ALLOWED_ORIGIN` into the page (`CONFIG.askOrigins`, parsed as `api/ask.js` parses it). On any other origin, the dialog does three things. It shows "Ask the map only works on the official site" in place of the bot check, linking to the first allowed origin with the visitor's view kept. It disables the question field and the Ask button. It does not load Turnstile. With no origins set at build time, it shows the same message without a link. The server's origin check is unchanged. `MapLib.askGate` and `officialLink` have 5 tests, and the build has 2 more. Checked in a headless browser with three builds (official origin elsewhere, local origin allowed, no list) at desktop and phone width.
- 2026-12-03: Owner's check of the PR #30 preview: the box said "isn't switched on yet". Cause: Vercel's Preview environment has no `TURNSTILE_SITE_KEY`, and the site-key check ran before the origin check. Fix: the origin check now runs first. When `ALLOWED_ORIGIN` isn't set either, the link falls back to Vercel's `VERCEL_PROJECT_PRODUCTION_URL` (`CONFIG.officialUrl`). Checked in a headless browser with a preview-like build (no keys, only that variable).
- 2026-12-03: Codex review of PR #30: if production itself lacked `ALLOWED_ORIGIN`, the fallback pointed the official site at itself. Now, when the fallback is the current origin, the box says "isn't switched on yet", with the question field and Ask disabled and no link.
- 2026-12-03: Suggest form wording (owner's request, from #26: "Microsoft's Lost Decade" is a magazine article). The work option now reads "New work (book, article, paper, talk, or case) for an existing node" in `MapLib.SUGGESTION_KINDS` and both issue forms. The page and both Source fields ask where the work appeared. 2 new tests. The new wording only matches on GitHub once `suggest.yml` reaches `main`, so a staging preview's prefilled kind won't select until the release. Plan agreed with the owner: PR 1 is this form fix; PRs 2–3 are motivation and performance content (#26, #27); PRs 4–5 are agile roots and scaling (#28); PRs 6–8 are first load (#31).
- 2026-12-03: PR 2 of the plan (#27): new nodes `maslow` (1943) and `sdt` (1971; named 1985), with the link `maslow → mcgregor` (inh: McGregor applies Maslow's hierarchy; Baard, Deci & Ryan, 2004, open with this). Owner decision: *Drive* is a work on `sdt`, not on `mcgregor`. No link into `sdt` yet. `mcgregor → sdt` was dropped after Codex review of PR #33: the 2004 paper says only that need-based work research followed McGregor, not that he shaped SDT. `herzberg → sdt` was left out because no source was found. Either link can be added once a source shows Deci or Ryan building on that work.
  - Lanes: several at a time.
  - Era: the four bands.
  - Show: bridge works only, my nodes, tech threads.
  - Filtered-out nodes: Dim or Hide. Hide also collapses unpicked lanes; search always dims.

  Active filters appear as removable chips under the legend, with Clear all, and the trace chip moved into that row. Decision: dim or hide is a display setting, not a filter, so Clear all keeps it. Logic is in `MapLib` (`lanesOnView`, `activeFilters`, `clearFilter`, `clearAll`, `BANDS`) with 10 new tests; the lane filter moved from `p` to `lanes` (the one phase-1 test updated). Checked in a headless browser at desktop and phone width, including keyboard focus after removing a chip.
- 2026-12-03: PR 3 of the plan (#26), structure B (existing lanes, no new lane): new nodes `appraisal` (1957, humanistic), `freedom` (2009, practice) and `alliance` (2013, practice), each in tension with `taylor`. *No Rules Rules* moved off `holacracy` (it describes Netflix, not holacracy), which leaves `holacracy` with no works. Link: `drucker → appraisal` (`loo`: McGregor 1957 bases appraisal on goals the employee helps set, the MBO idea; secondary sources only). `deming → appraisal` was dropped after review of PR #34: Deming's appraisal critique came after McGregor's 1957 paper and reached the thread only through Coens & Jenkins (2000), and works can't carry links, so the era line says "later Deming via Coens & Jenkins" instead.
