# Deploying to an Ubuntu server

Every push to `main` that passes CI builds `ghcr.io/khanhthanhdev/h4b:<commit>`. When the repository variable `DEPLOY_HOST` is set, CI then copies `compose.yaml` and `Caddyfile` to the server over SSH, pulls that image and restarts the stack, waiting until the app's health check passes.

The stack is the app (API plus built web app, cases in the `app-data` volume) behind Caddy on ports 80 and 443. Phoenix tracing is optional: `docker compose --profile tracing up -d`.

## One-time server setup

1. Install Docker with the Compose plugin: `curl -fsSL https://get.docker.com | sh`, then add the deploy user to the `docker` group.
2. Make a deploy key and authorise it for that user:
   `ssh-keygen -t ed25519 -N '' -f h4b_deploy` and append `h4b_deploy.pub` to `~/.ssh/authorized_keys`.
3. Create `~/h4b/.env` from `deploy/.env.example`. Set `H4B_SESSION_SECRET` (`openssl rand -base64 32`). With a domain pointing at the server, set `H4B_DOMAIN` and `H4B_COOKIE_SECURE=true`; without one, leave `H4B_DOMAIN` empty and keep `H4B_COOKIE_SECURE=false`.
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

## Operations

- Logs: `cd ~/h4b && docker compose logs -f app`
- Roll back: `H4B_TAG=<older commit> docker compose up -d --wait`
- Back up cases: `docker compose cp app:/data/app.sqlite ./app-$(date +%F).sqlite`
- The server keeps the GHCR login from the last deploy only for that job's token lifetime; a manual pull of a new tag needs `docker login ghcr.io` with a personal token that can read packages.
