---
name: tdd
description: Test-first workflow for the lineage map repo. Use before changing scripts/, api/, or public/template.html, for a bug fix, a new feature, or a refactor. Decides whether a change needs a behavior test or only the refactor discipline, and enforces writing the failing test before the implementation.
---

# Test-first in this repo

This is the how-to for the Testing section of `docs/DefinitionOfDone.md`. It is a working agreement: **write the failing test before the implementation** for any behavior change.

## Step 1: behavior change or structure-only refactor?

- **Behavior change** (bug fix, new rule, new guard, new output): write a failing test first, run it, and watch it fail for the right reason.
- **Structure-only refactor** (rename, move, extract, split) that changes no output: first confirm existing tests cover every function being moved. If they don't, write a characterization test that pins down what the code does now, bugs included. Then move code in small steps and run the tests after each step. Never fix a bug in the same change as a refactor.

## Step 2: pick the right test

| Change | Test location | Runner |
|---|---|---|
| Data rules (schema, links, time order) | `tests/validate.test.js` against `scripts/validate-lib.js` | `node --test` |
| Question-box guards (method, origin, size, config, input) | `tests/ask.test.js` against `api/ask.js` | `node --test` |
| Built page embeds data safely | add a test against `scripts/build.js` output | `node --test` |

Keep tests free of network calls. For `api/ask.js`, mock `fetch` and any store calls; never call the real model in a test.

## Step 3: write the test, then the code

1. Name the behavior in the test title in plain words, e.g. `rejects a question over 500 characters before any paid call`.
2. Assert on the observable result: the status code, the returned error, the validation message. Don't assert on internals.
3. Run `node --test <file>`. The new test must fail. If it passes, it isn't testing the change; rewrite it.
4. Write the smallest implementation that makes it pass.
5. Run `npm test` and `npm run build`. Both must be green before the change is called done.

## Anti-patterns

- Writing the test after the code and having it pass straight away.
- Testing a guard only through its happy path. Each guard needs one test that trips it.
- Adding a validator rule without a test that shows the rule fires on bad data.
