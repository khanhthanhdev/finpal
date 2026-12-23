# Deploying to an Ubuntu server

Every push to `main` that passes CI builds `ghcr.io/khanhthanhdev/finpal:<commit>`. When the repository variable `DEPLOY_HOST` is set, CI then copies `compose.yaml` and `Caddyfile` to the server over SSH, pulls that image and restarts the stack, waiting until the app's health check passes.

The stack is the app (API plus built web app, cases in the `app-data` volume) behind Caddy on ports 80 and 443. Phoenix tracing is optional; see [Traces for admins](#traces-for-admins).

## One-time server setup

1. Install Docker with the Compose plugin: `curl -fsSL https://get.docker.com | sh`, then add the deploy user to the `docker` group.
2. Make a deploy key and authorise it for that user:
   `ssh-keygen -t ed25519 -N '' -f h4b_deploy` and append `h4b_deploy.pub` to `~/.ssh/authorized_keys`.
3. Create `~/h4b/.env` from `deploy/.env.example`. Set:
   - `H4B_SESSION_SECRET` (`openssl rand -base64 32`).
   - `H4B_DOMAIN` and `H4B_COOKIE_SECURE=true` with a domain pointing at the server; without one, leave `H4B_DOMAIN` empty and keep `H4B_COOKIE_SECURE=false`.
   - `H4B_LLM=openai` with `LLM_MODEL`, `LLM_API_KEY` and, for an endpoint other than OpenAI's, `LLM_BASE_URL`, so a real model drafts; `mock` needs no key.
   - `DEMO_ACCESS_CODE`, the code the login page asks for before anyone signs in. Sign-in has no rate limit, so use a long phrase such as four or five random words. Empty: anyone who reaches the site can sign in.
   - `H4B_HIDE_NAMES=true` to show every business as "Doanh nghiệp <sme_id>", for recording the screen. Empty: names are shown.
4. Open ports 80 and 443 in the firewall.

## GitHub settings

In the repository's Settings → Secrets and variables → Actions:

| Kind | Name | Value |
|-|-|-|
| Secret | `DEPLOY_SSH_KEY` | Contents of the private key `h4b_deploy` |
| Variable | `DEPLOY_HOST` | Server address |
| Variable | `DEPLOY_USER` | Deploy user |
| Variable | `DEPLOY_PORT` | SSH port, if not 22 |
| Variable | `DEPLOY_PATH` | Stack directory, if not `h4b` (relative to the user's home) |

The deploy job runs in the `production` environment, so required reviewers can be added there to approve each deploy.

## Traces for admins

Phoenix shows each draft's agent run, model calls and tool calls. The spans hold what the model saw: masked briefs and placeholder text, never names, tax codes or account numbers. Every page and the trace endpoint need a sign-in, and traces are deleted after 30 days (`PHOENIX_RETENTION_DAYS` changes it).

1. In `~/h4b/.env`, set `PHOENIX_SECRET` and `PHOENIX_ADMIN_PASSWORD` (`openssl rand -hex 32` each). Phoenix refuses to start without the secret; without the password it starts with `admin`/`admin`, which the first visitor could take over.
2. To reach Phoenix from a browser, point a second domain such as `traces.example.com` at the server and set `H4B_TRACES_DOMAIN` to it; Caddy serves it over HTTPS. Without one, use a tunnel: `ssh -L 6006:localhost:6006 <server>`, then open `http://localhost:6006`.
3. Start it: `docker compose --profile tracing up -d`.
4. Sign in as `admin` with `PHOENIX_ADMIN_PASSWORD` and change the password. Under Settings > API Keys, create a system key.
5. In `.env`, set `H4B_OTLP_ENDPOINT=http://phoenix:6006/v1/traces` and `H4B_OTLP_API_KEY` to that key, then `docker compose --profile tracing up -d` again so the app picks them up.
6. Add other admins under Settings > Users, each with their own account. Give the viewer role to anyone who only reads traces.

An audit log entry for a draft records its `trace_id`; search for it in Phoenix to open that run.

## Operations

- Logs: `cd ~/h4b && docker compose logs -f app`
- Roll back: `H4B_TAG=<older commit> docker compose up -d --wait`. A version from before the draft checks had editions (`CHECK_EDITION`) cannot open cases drafted since, and `--if-stale` does not notice them: fix forward, or back up the cases and reset by hand as below.
- Back up cases: `docker compose cp app:/data/app.sqlite ./app-$(date +%F).sqlite`
- The server keeps the GHCR login from the last deploy only for that job's token lifetime; a manual pull of a new tag needs `docker login ghcr.io` with a personal token that can read packages.

Cases computed under another `RULE_SET_VERSION` refuse to replay (409). So the app, as it starts, moves `app.sqlite` aside as `app.<UTC time>.sqlite` on the same volume when it holds such a case (`python -m api.seed reset --if-stale`), and the deploy job then records consent on ten sample cases not yet logged (`python -m api.seed samples`), each drafted by the configured model. To start over by hand: `docker compose stop app && docker compose run --rm app python -m api.seed reset && docker compose up -d --wait && docker compose exec -T app python -m api.seed samples`.
