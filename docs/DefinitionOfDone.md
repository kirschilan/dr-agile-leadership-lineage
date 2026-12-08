# Definition of Done

The standing bar every change clears before it is called done. Update this file by pull request when a working agreement changes.

For what has been decided, see `STATUS.md`. For how to write a test here, see `docs/TDD.md`. Shared instructions for every agent and contributor are in `AGENTS.md`.

## 1. Testing

- Every change to `scripts/`, `api/`, or `public/template.html` starts with a **failing test** written before the implementation. The only exception is a structure-only refactor (rename, move, extract) that changes no observable behavior. For a refactor, first confirm existing tests cover the code being moved, and add a characterization test if they don't.
- Data changes (`data/*.json`) are covered by `npm run validate`. Add a validator rule when a new kind of error could slip through.
- Before calling anything done, run `npm test` and `npm run build`. Both must pass with zero failures.

## 2. Content

- Every node and work has a citable source in the PR description.
- Start years are when the idea or work first appeared.
- Lineage types follow the rules in `AGENTS.md`. Inherited links need an explicit source that builds on the earlier work.

## 3. Security and cost (question box)

- Any change to `api/ask.js` keeps every guard: origin allow-list, Turnstile, rate limits, monthly budget, input and output caps, fixed system prompt.
- A change that weakens a guard needs a logged decision in `STATUS.md` before it merges.
- Logs hold hashes and token counts, never raw IPs or question text.

## 4. Before opening a pull request

Re-read your own diff against this list and fix what it shows:

- Does the diff match what the PR description claims, with no leftover debug code and no wider scope?
- Does every claim in a comment or doc have a test or a source behind it?
- Does any new code path reach the paid model without passing every guard first?
- Does any new JSON field have a validator rule?
- For a release PR (one PR into `main`, carrying `staging`): does `CHANGELOG.md` have its entry, in plain words for visitors, linking the release PR? The release author (whoever opens the release, person or agent) syncs a branch with `staging`, opens the PR from it into `main`, then pushes one commit to the same PR dating the entries under its number. The owner reviews and approves it. No separate PR dates the notes. Until a later PR carries that commit into `staging`, `staging` still lists the shipped entries under Unreleased. So before the next edit to `CHANGELOG.md` or the next release, whichever comes first, merge `main` into the working branch. Do this on any branch, fresh or reused, and check that `## Unreleased` holds only entries `main` hasn't shipped. CI fails a PR into `main` while `## Unreleased` still has entries (`scripts/check-release-notes.js`). The `check` job is a required status check on `main` (ruleset "Require status checks for main", no bypass), so that failure blocks the merge. Each dated release opens with an "In short:" line for visitors (the launch splash shows the latest three; the build fails without it). Claude proposes it; the owner reviews it with the release.

## 5. Review

- Current workflow preference (owner's choice of tools, not a requirement of the bar): Codex reviews pull requests; Copilot runs usability and security passes on request. Any reviewer, person or agent, follows the rest of this section.
- When an LLM (Codex, Claude, Copilot) reviews a pull request, its findings go on the PR as comments, not only into a chat, so the review stays with the change. The author answers each finding on the PR: what was fixed and in which commit, or why it was left.
- A human approves content changes. Nothing reaches `main` without that approval.

## 6. Map change proposals

A proposal is a request issue (usually opened from "Propose for the public map" or the issue form). Handling one is done only when the proposer has been told the outcome.

- The pull request that implements it links the issue (`Closes #N`) and includes a draft of the reply in its description.
- When the change reaches the public map (merged into `main` and deployed), not when the pull request merges into `staging`, reply on the request issue with:
  - **what changed:** each node, work or lineage link added or corrected, by id and type, with its source;
  - **what differs from the request, and why**, including any change to the kind of request (a proposed work added as its own node, say) as well as smaller edits (a link left out for lack of a source, reworded taglines, a changed year);
  - **by whom:** everyone who did the work, e.g. "Claude and kirschilan", and the pull request link.
- The request issue closes when the change reaches `main` (`Closes #N` does this on its own once the release is merged).
- A proposal that is declined gets the same kind of reply: what was decided and why, then the issue is closed.
