# Deploying to a VPS

Fuenzer Lab runs as one gateway process on a small Linux server. This guide sets it up once by hand, then lets GitHub Actions update it on every push to `main`.

## 1. First install (once, on the VPS)

```bash
git clone https://github.com/Yogs4R/fuenzer-lab.git ~/fuenzer-lab
cd ~/fuenzer-lab
npm ci && npm run build
node dist/cli.js onboard            # keys, models, channels; saved to ~/.fuenzer-lab/
node dist/cli.js doctor
node dist/cli.js service install    # systemd (or --pm2); starts now and on boot
node dist/cli.js status
```

Without the git checkout, `curl -fsSL https://raw.githubusercontent.com/Yogs4R/fuenzer-lab/main/install.sh | bash` installs the npm package and starts the same wizard (its service step replaces `service install`); `update` then upgrades from npm. Automatic deploys (section 2) need the git checkout.

If the gateway already runs in the foreground (for example in tmux), stop it first: `tmux kill-session -t fz`. The service refuses to share the bot tokens with a second gateway.

Day-to-day commands: `status`, `logs -f`, `restart`, `stop`, `update` (git pull, `npm ci`, build, restart).

To type `fuenzer-lab …` instead of `node dist/cli.js …`, run `npm link` once in `~/fuenzer-lab` (`sudo npm link` if Node came from apt and you get `EACCES`; not needed with nvm). It only links the command to this checkout, so automatic deploys keep working. Do not use `npx fuenzer-lab` here: it downloads the npm release instead of running this checkout.

Limits are settings in `~/.fuenzer-lab/config.json`, not code: `fuenzer-lab access list` shows them, and for example `fuenzer-lab access set --runs-per-day 30` changes the daily runs per Lab and restarts the gateway. Admins are not limited.

## 2. Automatic deploys (GitHub Actions)

`.github/workflows/ci.yml` runs typecheck, lint, format check, tests and build on every push and pull request. On a push to `main`, after those pass, the **deploy** job connects to the VPS over SSH and runs `node dist/cli.js update`, then checks that the service is running (and prints the last log lines if not). Pushes that only touch Markdown or `docs/` skip CI and deploy.

Without the secrets below, the deploy job is skipped with a notice; CI still runs.

### 2.1 Create a deploy key (on the VPS)

Use a key made only for deploys, not your personal key:

```bash
ssh-keygen -t ed25519 -N '' -C 'github-deploy' -f ~/.ssh/fuenzer_deploy
cat ~/.ssh/fuenzer_deploy.pub >> ~/.ssh/authorized_keys
chmod 600 ~/.ssh/authorized_keys
cat ~/.ssh/fuenzer_deploy         # the private key: paste it into VPS_SSH_KEY
```

After pasting the private key into GitHub, remove it from the VPS: `rm ~/.ssh/fuenzer_deploy` (the `.pub` line stays in `authorized_keys`).

### 2.2 Add the repository secrets

GitHub → repository → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret            | Required | Value                                                                                 |
| ----------------- | -------- | ------------------------------------------------------------------------------------- |
| `VPS_HOST`        | yes      | Server IP or hostname                                                                 |
| `VPS_USER`        | yes      | SSH user that owns the checkout and the service (e.g. `root`)                         |
| `VPS_SSH_KEY`     | yes      | The whole private key from 2.1, including the `BEGIN`/`END` lines                     |
| `VPS_KNOWN_HOSTS` | no       | Output of `ssh-keyscan -H <VPS_HOST>` run from your own computer; pins the host key   |
| `VPS_PORT`        | no       | SSH port (default 22)                                                                 |
| `VPS_APP_DIR`     | no       | Path of the checkout (default `~/fuenzer-lab`; e.g. `/root/fuenzer-lab`)              |

Without `VPS_KNOWN_HOSTS` the job trusts whatever host key it sees at deploy time and logs a warning. Setting it is safer.

### 2.3 Test it

Push a commit to `main` (or open **Actions → CI → Run workflow**). The deploy log shows `Deploying <sha>`, the update steps and the service status.

## 3. Landing page (Cloudflare Pages)

The website [lab.fuenzer.web.id](https://lab.fuenzer.web.id) is the static page in `site/`. Cloudflare Pages builds it from this repository on every push; the gateway workflow ignores `site/**`, so page edits never restart the VPS.

`npm run build` in `site/` compiles Tailwind and writes `site/dist/` with the page, its assets, `install.sh` (copied from the repo root, so `curl -fsSL https://lab.fuenzer.web.id/install.sh | bash` always matches `main`), `_headers` and `_redirects` (`/install` → `/install.sh`).

Set it up once in the Cloudflare dashboard:

1. **Workers & Pages → Create → Pages → Connect to Git**, pick `Yogs4R/fuenzer-lab`, production branch `main`.
2. Build settings: framework preset **None**, root directory `site`, build command `npm ci && npm run build`, output directory `dist`. Environment variable `NODE_VERSION` = `22`.
3. After the first deploy: **Settings → Build → Build watch paths**, include `site/*` and `install.sh` (press Enter after each so it becomes a chip), exclude `*.md`. Use a desktop browser: on mobile the form saved an empty include list, which skips every build. Check afterwards that the setting shows the paths, and that the next push gets a "Cloudflare Pages" check on GitHub.
4. **Custom domains → Set up a custom domain** → `lab.fuenzer.web.id`. If the `fuenzer.web.id` zone is on Cloudflare, the record is added for you; otherwise add `CNAME lab <project>.pages.dev` at your DNS provider.

No token or GitHub secret is needed. Branches other than `main` get preview URLs.

Local preview: `cd site && npm ci && npm run build && npx serve dist`.

To embed the demo video, put the YouTube video id in `data-youtube-id` on `#demo-video` in `site/src/index.html`.

## Notes

- The VPS pulls from GitHub over HTTPS, so the repository must be public, or the checkout needs its own read-only deploy key.
- Keep local edits out of the VPS checkout: `git pull --ff-only` stops on conflicts, and the deploy fails instead of overwriting them.
- Secrets never leave the VPS: the workflow only sends the SSH key (to GitHub's runner) and never touches `~/.fuenzer-lab/.env`.
- An npm install (`npm i -g fuenzer-lab`) works too; `update` then installs `fuenzer-lab@latest` instead of pulling.
