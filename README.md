# Analog

Analog tracks the physical media you own, so you can check what's on your shelf back home. It covers CDs, DVDs, video games, books, manga and comics. Scan a book's barcode to add it to a collection.

I'm building it to get better at:

- Fullstack TypeScript
- API design with end-to-end type safety
- Database management
- Session auth with token rotation
- Self-hosting on a VPS with a reverse proxy, TLS, a CDN and zero-downtime deploys
- CI/CD with automated testing
- Observability with structured logs, metrics and uptime monitoring
- Pulling data from outside sources

## Development

### Root scripts

```bash
# Format and lint, applying safe fixes in place
pnpm check

# Format and lint without writing changes. CI runs this one.
pnpm check:ci

# Start local Postgres and Redis if they aren't running, then the API and web dev servers
pnpm dev

# Build every workspace package
pnpm build

# Start local Postgres and Redis, then migrate and seed the database
pnpm local:up

# Stop local Postgres and Redis
pnpm local:down

# Stop, wipe the database volume, then run local:up
pnpm local:reset

# Generate a migration from schema changes, apply migrations, seed test data
pnpm db:generate
pnpm db:migrate
pnpm db:seed

# Look up books again on Google Books and Open Library when either one didn't
# answer last time, and update their covers and details. Only the missing
# source is asked. Series, volumes and admin-verified books aren't changed.
# Add `--dry-run` to list the books without changing them.
pnpm books:refresh

# Make a user an admin, or back to a member. There is no API for this.
pnpm users:set-role you@example.com admin
pnpm users:set-role you@example.com member

# Remove someone's passkeys and sign them out, for a lost device or a passkey
# they didn't add. They can then add a new one.
pnpm users:remove-passkeys you@example.com

# Add one or more shadcn-vue components to the web app
pnpm add-component button
pnpm add-component button card dialog
```

### Adding shadcn-vue components

`pnpm add-component <name...>` wraps the shadcn-vue CLI in `scripts/add-component.mjs`. It:

1. Downloads the shadcn-vue CLI and runs its `add` from `apps/web`, so it reads
   `apps/web/components.json`. Components land in
   `apps/web/src/components/shadcn-components/`.
2. Never overwrites an existing component. It answers no to every
   overwrite prompt and refuses `--overwrite`.
3. Formats the new files.

With no component name, it opens the shadcn interactive picker.

### Formatting and linting

Biome formats and lints everything except the templates in `.vue` files,
which it can't format. Prettier formats `.vue` files. Both run in
`pnpm check` and in the lint-staged pre-commit hook.

## Deployment

The app runs on a VPS set up with [vps-infra](https://github.com/c-tollison/vps-infra).
vps-infra provides the shared `vps`, `db` and `redis` Docker networks, Traefik,
one Postgres server, one Redis server and the deploy script. Visitors reach it
through a Cloudflare Tunnel. Its README has the Cloudflare settings.

Every push to `main` runs `.github/workflows/deploy.yml`. The workflow lints
and builds, then builds both images for amd64. It pushes them to GitHub
Container Registry tagged `latest`, `sha-<commit>` and `build-<number>`, then
SSHes into the VPS with the `sha-<commit>` tag.

The workflow's SSH key is bound to a forced command on the VPS. All it can do
is pass a tag to vps-infra's `deploy.sh`. It can't run other commands, copy
files or read the `.env`. The VPS holds no source and builds nothing. It has
one directory:

```
~/analog/
  docker-compose.yml   # copied by hand, from this repo
  .env                 # written once by hand, never leaves the box
  migrate.env          # the same. Holds the login that can change tables
  deploy.log           # output of the last deploy, written by deploy.sh
```

### One-time setup

1. **Database.** On the VPS, in `vps-infra`, run `scripts/create-db.sh analog`.
   Keep the URL it prints.
2. **Env files.** On the VPS, run `mkdir -m 700 ~/analog`. Write
   `~/analog/migrate.env` with one line, `DATABASE_URL=` and the URL from step 1.
   Then write `~/analog/.env` from `.env.example` with these values:
    - `STAGE=deployed`
    - `DATABASE_URL` set to the URL from step 1. Step 8 replaces it
    - `BETTER_AUTH_SECRET` set to the output of `openssl rand -base64 32`
    - `RESEND_API_KEY` set to a Resend sending key for the domain in
      `[deployed.email].from` in `apps/api/config/config.toml`
    - `GOOGLE_BOOKS_API_KEY` set to a Google Cloud API key restricted to the
      Books API
    - `REDIS_URL` set to `redis://:<password>@redis:6379`, with the password
      from `secrets/redis_password` in `vps-infra`
    - `TURNSTILE_SECRET_KEY` set to the secret key of the Cloudflare Turnstile
      widget. Its site key is public and goes in `deploy.yml`
    - `IMAGE_TAG` left empty

    Then run `chmod 600 ~/analog/.env ~/analog/migrate.env`.
3. **Compose file.** Copy `docker-compose.yml` from this repo to `~/analog/`.
   Copy it again whenever it changes. The workflow doesn't deliver it.
4. **Deploy key.** On your laptop:

    ```bash
    ssh-keygen -t ed25519 -f ~/.ssh/analog-deploy -C github-actions-analog -N ""
    cat ~/.ssh/analog-deploy.pub
    ssh-keyscan -p <port> -H <host>
    ```

    On the VPS, append one line to `~/.ssh/authorized_keys`. Use the public
    key that `cat` printed and the absolute path of your `vps-infra` checkout:

    ```
    restrict,command="/home/<user>/vps-infra/scripts/deploy.sh analog" ssh-ed25519 AAAA... github-actions-analog
    ```

    Test it from your laptop. The VPS should refuse the first command and
    deploy the tag you name in the second:

    ```bash
    ssh -i ~/.ssh/analog-deploy -o IdentitiesOnly=yes -p <port> <user>@<host> 'docker ps'
    ssh -i ~/.ssh/analog-deploy -o IdentitiesOnly=yes -p <port> <user>@<host> sha-<short sha>
    ```
5. **Secrets.** In the repo, open Settings, then Environments. Create
   `production` and only let the `main` branch use it. Add the `VPS_*` secrets
   there, so a workflow on another branch can't read them. Add the rest under
   Secrets and variables, then Actions:

    | Secret                        | Value                                                         |
    | ----------------------------- | ------------------------------------------------------------- |
    | `VPS_HOST`                    | host or IP                                                    |
    | `VPS_PORT`                    | ssh port                                                      |
    | `VPS_USER`                    | ssh user in the `docker` group                                |
    | `VPS_SSH_KEY`                 | contents of `~/.ssh/analog-deploy`, including BEGIN/END lines |
    | `VPS_KNOWN_HOSTS`             | full output of the `ssh-keyscan` command                      |
    | `POSTHOG_SOURCE_MAP_KEY`      | PostHog key with only the `error_tracking:write` scope        |
    | `DISCORD_ALERTS_WEBHOOK`      | webhook for the `alerts` channel, gets failed deploys         |
    | `DISCORD_MAINTENANCE_WEBHOOK` | webhook for the `maintenance` channel, gets good deploys      |

6. **Address.** In Cloudflare, open the tunnel and add a route from
   `analog.coji-dev.com` to `http://traefik:8000`. This makes the DNS record too.
   The rest of the Cloudflare settings are in the `vps-infra` README.
7. **First deploy.** Push to `main` and watch the run under Actions. The
   deploy job ends with `docker compose ps`. The api and web services should
   be healthy. Then run `curl https://analog.coji-dev.com/api/health`.
   It returns a 503 if the API can't reach the database.
8. **Database login.** Once the tables exist, run
   `scripts/create-app-login.sh analog` in `vps-infra`. Put the URL it prints in
   `~/analog/.env` as `DATABASE_URL`, then run `docker compose up -d` in
   `~/analog`. The API can now read and write rows, but not change or drop
   tables.
9. **Protect `main`.** In Settings, then Rules, add a ruleset for `main` that
   needs a pull request with 0 approvals and a passing `check-and-build`, and
   blocks force pushes and deletion.

If the first deploy fails, the cause is usually a wrong secret. If it works but
the site doesn't load, check the tunnel route. Fix it and
click "Re-run failed jobs". You don't need a new push.

### Day to day

- **Deploy.** Merge a PR to `main`. New containers start next to the old ones and
  take over once they're healthy, so the site stays up.
- **Failed deploy.** If migrations fail or a container never gets healthy, the
  deploy fails and the old version keeps running. The reason is in
  `~/analog/deploy.log` on the VPS.
- **Logs.** On the VPS, run `cd ~/analog && docker compose logs -f api`.
- **Roll back.** On the VPS, set `IMAGE_TAG` in `~/analog/.env` to an older
  `build-<number>` and run `docker compose up -d`. The number is in each deploy's
  Discord message and in the Actions list. Use it instead of `sha-<commit>`, as
  the Monday rebuild replaces that one. Deploys delete old images,
  so compose pulls that tag from GHCR first. This takes the site down for a
  few seconds. The next push to `main` deploys the latest image again, so
  revert or fix the bad commit on `main` too.
  Migrations don't roll back: the old code runs against the new schema.
- **Compose changes.** Copy the new `docker-compose.yml` to the VPS by hand
  and run `docker compose up -d`. If `vps-infra` changed too, update that first.
- **Migrations.** On every deploy, the `migrate` service applies any new SQL
  migrations from `packages/db/drizzle` before the new API starts. With no new
  migrations it does nothing. The old API keeps running on the new schema for
  about 30 seconds, so to drop or rename a column, first deploy code that
  doesn't use it.
- **Database limits.** Postgres stops a query from the API after 8 seconds, and
  one from a migration after 15 minutes. The person sees "That took too long",
  and the error goes to PostHog. To change a limit, see "Postgres limits" in the
  `vps-infra` README.
- **Refresh books.** To look up books again when Google Books or Open Library
  didn't answer last time, run `cd ~/analog && docker compose run --rm
  --no-deps api node dist/scripts/refresh-books.js`. Only the missing source
  is asked. Add `--dry-run` to list the books first. Series, volumes and
  admin-verified books aren't changed. Google allows 1,000 requests a day, and each book
  uses 1.
- **Admins.** To make someone an admin, run `cd ~/analog && docker compose
  run --rm --no-deps api node dist/scripts/set-role.js you@example.com
  admin`. Use `member` to undo it. The change can take up to 5 minutes to
  reach their session. Then they reload the app.
- **Passkeys.** Admin pages need a passkey, and stay open for 12 hours after it's
  used. An admin adds their first one when they open the dashboard, so do that
  right after making someone an admin. They need to have signed in within the
  last day. Each new passkey posts to `alerts`. For a lost device, run
  `cd ~/analog && docker compose run --rm --no-deps api node
  dist/scripts/remove-passkeys.js you@example.com`.
- **Admin record.** Every change an admin makes is a row in `app.admin_action`:
  who, what and when.

### Dependencies

Every Monday:

1. `deploy.yml` rebuilds and deploys both images, so they get the newest base
   images even when no code changed.
2. Dependabot opens its PRs: one per kind for small updates (packages, Actions,
   base images), and one for each major version. It opens a PR for a security
   fix as soon as there is one.
3. The `Dependency report` workflow in `vps-infra` checks the packages and the
   images on the server, and posts to Discord. It also looks for new critical
   problems every other day. It runs there because that repo is private, and
   the report lists open security problems.

Nothing under 3 days old gets in. `minimumReleaseAge` in `pnpm-workspace.yaml`
makes pnpm refuse it, on your laptop and in CI, and Dependabot waits just as
long. Its security PRs don't wait, so CI fails on those until the fix is 3 days
old.

To give the full report to an agent, run this and hand it `report.md`:

```bash
gh run download -R c-tollison/vps-infra -n report
```

pnpm's version is set twice in `package.json` and once in each Dockerfile.
Dependabot doesn't change those. After a bump, run `pnpm self-update <version>`
on your laptop.
