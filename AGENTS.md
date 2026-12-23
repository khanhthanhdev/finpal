# AGENTS.md

An AI working-capital advisory MVP for the hackathon case in `Problem.md`. A rule engine computes every figure and conclusion; a drafting agent only explains them; an RM approves before a customer sees anything.

## Working here

- Run the tests for what you changed, once, then `bun run lint`, `bun run typecheck` and `bun run test` once at the end. Check further only for a risky change: an engine rule, `AdvisoryCase.replay`, masking, or the deploy.
- Do what was asked. List other work you notice at the end and leave it alone.
- Weigh what other agents and reviewers say against the code and tests; an objection without evidence is no reason to stop.
- `data/`, `docs/`, `samples/` and `practice_set/` are the organisers' data package, and the tests compare the engine with it. Leave them unchanged; the project's own documents are `README.md`, `SOURCE_OF_TRUTH.md` and `deliverables/`.
- `packages/api-client/src/client` is generated, so change the API and run `bun run gen` instead of editing it.
- Read `apps/web/DESIGN.md` before changing how the web app looks. Style with the tokens in `src/theme.css` and the primitives in `src/ui`, not another component library.

## Commands

Run from the repository root. Turbo orders the tasks and caches them, including the Python tests.

- `bun install` then `uv sync --all-packages` to set up.
- `bun run dev`: API on :8000 and web on :5173.
- `bun run test`, `bun run typecheck`, `bun run build`, `bun run lint`, `bun run format`.
- `bun run gen` after any change to an API route or model; commit the regenerated `openapi.json` and client. CI fails when they are stale.
- Use `turbo run <task>`, never `turbo <task>`: `turbo gen` is Turbo's own code generator.

## Source of truth

`SOURCE_OF_TRUTH.md` issues every code (BR, UC, SU, rule ids, DQ) and says where each kind of fact lives; the BRD, deck, wireframes and UI references cite its codes and never define their own. Change it in the same commit as the rule, event, requirement or screen it lists, following its section 10. `test_source_of_truth.py` fails when it or the BRD disagrees with the engine.

## Wording

Terms, labels and conclusion sentences people read live in `packages/engine/engine/terms.vi.json`, read by the engine, the API (`engine.terms.TERMS`) and the web app. Add or reword them there; keys are codes and stay as they are.

The web app is bilingual. Give every term the same key in `terms.en.json`, and write text of its own as `tr('<Vietnamese>', '<English>')`. The engine and API write Vietnamese only, because their sentences are logged and replayed: show them through `localize` (`apps/web/src/terms.ts`), and list a new sentence written in Python in its `SERVER_LITERALS`. A draft or an assistant answer is written in the reader's language (`X-Lang`), logged as `lang` only when `en`. A new or changed O rule that reads words needs its pattern in both languages in `output_check.py`, and the English template (`template_text_en`) follows the Vietnamese one.

## Where business logic goes

- A figure, threshold or conclusion belongs in an engine rule, which records one `Ledger.add` evidence entry with its inputs. The API and the web app display engine results; they never compute a figure. The model never computes one either.
- A method parameter (buffer, weights, thresholds) goes in `packages/engine/engine/params.py` with its rationale, and changing one means bumping `RULE_SET_VERSION`. Cases logged under another version refuse to replay, by design.
- Binding product conditions (Appendix A of `Problem.md`) are E rules; `test_engine.py` checks them against `practice_set/`. Keep that test passing.
- A new workflow event needs a row in `TRANSITIONS`, a `_<event>` handler, a branch in `AdvisoryCase.replay`, and a test that replays a log containing it.
- Who may do what comes from `TRANSITIONS` and the session role. The web app shows only the `allowed_events` the API returns; never decide permissions in the client.

## The drafting agent

- Draft text states figures only as `{{evidence_id.field}}` placeholders. Every draft must pass `check_draft` in `output_check.py`, which runs every O rule but O09; a new requirement for drafts is a new O rule, or a stricter existing one under a raised `CHECK_EDITION` that keeps the old check for old logs, plus a line in `prompts/system.md` telling the model about it.
- `prompts/system.md` is the prompt the code uses and the source for the Prompt Engineering Document. Its hash is logged with every draft, so edit it there and nowhere else.
- The RM assistant (`assistant.py`) is a second agent with its own prompt, `prompts/assistant.md`, whose hash is logged with every `ask` answer. Its answers pass O01, O02, O04, O06, O08 and O09 (`check_answer`); a new tool for it follows the rules above. An ask is replayed under the answer rules it was logged with, so changing them never breaks a stored case.
- Everything sent to the model, prompt or tool result, passes through `agent._mask`. A new tool must return masked data and read the case only through `ctx.deps`.
- `H4B_LLM=mock` (default) is deterministic and needs no key; tests use it. Never make a test call a real model.
- `apps/api/evals/assistant.toml` holds the assistant's regression questions, each with what a sound answer must cite, call, mention or leave out. `bun run --cwd apps/api eval` asks them of the model `.env` names and writes a report to `var/evals/`; pass `--compare <earlier report>` to list regressions. Run it after changing `prompts/assistant.md`, a tool, the answer rules or the model, and add a question for every wrong answer someone reports.

## Data protection

No business name, tax code or account number in prompts, logs, traces or test fixtures. Each query reads one `sme_id`; nothing may read across customers.

## Deploy

`main` accepts only commits that passed CI's `check` job, so push a branch and open a pull request. Every merge goes live: CI builds the image and restarts the production server over SSH. Merge only when the user asks for it. A merge that bumps `RULE_SET_VERSION` also makes the server move its case log aside and start with sample cases, so say so before merging one. `deploy/README.md` covers the server.

Anything the image needs at run time must be copied in the Dockerfile, and `.dockerignore` keeps the data package down to `data/working_capital.sqlite`.
