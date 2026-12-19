# AGENTS.md

An AI working-capital advisory MVP for the hackathon case in `Problem.md`. A rule engine computes every figure and conclusion; a drafting agent only explains them; an RM approves before a customer sees anything.

## Layout

- `packages/engine`: the rule engine (Python, no dependencies). Rule groups run in a fixed order: C cash, E eligibility, P pricing, N non-credit actions, D decision, V for the VPBank alternative, then H (`handoff.py`) for the payment-deadline ETA and the handoff to appraisal. H reruns in a ledger of its own each time the RM records a fact it reads. `output_check.py` holds the O rules every draft must pass; `workflow.py` is the case state machine.
- `apps/api`: FastAPI over the engine. `cases.py` holds the routes, `agent.py` the PydanticAI drafting agent, `prompts/system.md` its system prompt, `store.py` the append-only audit log, `settings.py` every setting.
- `packages/api-client`: generated from `apps/api/openapi.json`. Never edit `src/client` by hand.
- `apps/web`: React, TanStack Router and Query, Zustand for UI-only state, Tailwind, Recharts.
- `data/`, `docs/`, `samples/`, `practice_set/`: the organisers' data package. Read-only.

## Commands

Run from the repository root. Turbo orders the tasks and caches them, including the Python tests.

- `bun install` then `uv sync --all-packages` to set up.
- `bun run dev`: API on :8000 and web on :5173.
- `bun run test`, `bun run typecheck`, `bun run build`, `bun run lint`, `bun run format`.
- `bun run gen` after any change to an API route or model; commit the regenerated `openapi.json` and client. CI fails when they are stale.
- Use `turbo run <task>`, never `turbo <task>`: `turbo gen` is Turbo's own code generator.

## Source of truth

`SOURCE_OF_TRUTH.md` issues every code (BR, UC, SU, rule ids, DQ) and says where each kind of fact lives; the BRD, deck, wireframes and UI references cite its codes and never define their own. Change it in the same commit as the rule, event, requirement or screen it lists, following its section 10. `test_source_of_truth.py` fails when it or the BRD disagrees with the engine.

## Where business logic goes

- A figure, threshold or conclusion belongs in an engine rule, which records one `Ledger.add` evidence entry with its inputs. The API and the web app display engine results; they never compute a figure. The model never computes one either.
- A method parameter (buffer, weights, thresholds) goes in `packages/engine/engine/params.py` with its rationale, and changing one means bumping `RULE_SET_VERSION`. Cases logged under another version refuse to replay, by design.
- Binding product conditions (Appendix A of `Problem.md`) are E rules; `test_engine.py` checks them against `practice_set/`. Keep that test passing.
- A new workflow event needs a row in `TRANSITIONS`, a `_<event>` handler, a branch in `AdvisoryCase.replay`, and a test that replays a log containing it.
- Who may do what comes from `TRANSITIONS` and the session role. The web app shows only the `allowed_events` the API returns; never decide permissions in the client.

## The drafting agent

- Draft text states figures only as `{{evidence_id.field}}` placeholders. Every O rule in `output_check.py` runs on every draft; a new requirement for drafts is a new O rule, plus a line in `prompts/system.md` telling the model about it.
- `prompts/system.md` is the prompt the code uses and the source for the Prompt Engineering Document. Its hash is logged with every draft, so edit it there and nowhere else.
- The RM assistant (`assistant.py`) is a second agent with its own prompt, `prompts/assistant.md`, whose hash is logged with every `ask` answer. Its answers pass O01, O02, O04, O06, O08 and O09 (`check_answer`); a new tool for it follows the rules above. An ask is replayed under the answer rules it was logged with, so changing them never breaks a stored case.
- Everything sent to the model, prompt or tool result, passes through `agent._mask`. A new tool must return masked data and read the case only through `ctx.deps`.
- `H4B_LLM=mock` (default) is deterministic and needs no key; tests use it. Never make a test call a real model.
- `apps/api/evals/assistant.toml` holds the assistant's regression questions, each with what a sound answer must cite, call, mention or leave out. `bun run --cwd apps/api eval` asks them of the model `.env` names and writes a report to `var/evals/`; pass `--compare <earlier report>` to list regressions. Run it after changing `prompts/assistant.md`, a tool, the answer rules or the model, and add a question for every wrong answer someone reports.

## Data protection

No business name, tax code or account number in prompts, logs, traces or test fixtures. Each query reads one `sme_id`; nothing may read across customers.

## Deploy

`Dockerfile` builds the one production image; `deploy/` holds the Compose stack and its setup guide. CI pushes the image for `main` and deploys it over SSH once `DEPLOY_HOST` is set. Anything the image needs at run time must be copied in the Dockerfile, and `.dockerignore` keeps the data package down to `data/working_capital.sqlite`.
