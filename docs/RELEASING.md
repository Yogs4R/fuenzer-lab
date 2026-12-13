# Releasing

Releases are cut by pushing a version tag. `.github/workflows/auto-release.yml` then:

1. checks that the tag (`v0.1.0`) matches `version` in `package.json`;
2. runs the full CI (`ci.yml`);
3. publishes `fuenzer-lab` to npm with provenance (`latest`, or `next` for versions like `0.2.0-beta.1`), unless that version is already on npm;
4. creates a GitHub Release whose notes are grouped from the commit messages since the previous tag (`.github/changelog-config.json`): Breaking Changes (`type!:`), Features (`feat`), Bug Fixes (`fix`), Performance (`perf`), Maintenance (`refactor`, `chore`, `build`, `ci`, `test`), Documentation (`docs`), and Other Changes (anything without a prefix).

The notes are only as good as the commit subjects, so write them as [Conventional Commits](https://www.conventionalcommits.org) (AGENTS.md, Git).

## Cut a release

```bash
git switch main && git pull
npm version 0.1.0 -m "chore(release): v%s"   # bumps package.json + lock, commits, tags v0.1.0
git push --follow-tags
```

Watch **Actions → Auto Release**. Pre-releases work the same way: `npm version 0.2.0-beta.1 …` → GitHub pre-release + npm `next` tag.

## One-time setup: `NPM_TOKEN`

1. Sign in at npmjs.com (2FA on) → **Access Tokens → Generate New Token → Granular Access Token**.
2. Permissions: **Read and write**, packages: **All packages** for the first publish (the package does not exist yet); after `v0.1.0` is out, replace it with a token limited to `fuenzer-lab`. Set an expiry date.
3. GitHub → repository → **Settings → Secrets and variables → Actions** → secret `NPM_TOKEN`.

Without `NPM_TOKEN` the npm step is skipped with a warning and the GitHub Release is still created.

## Staged publishing (approve on npm)

The v0.1.0 publish from Actions went to npm's **staging area** instead of going live: npm put up a public placeholder `0.0.0-stage` and waits for a maintainer to approve the real version with 2FA. When that happens:

1. npmjs.com → your avatar → **Account settings → Staged Packages** → review the version → **Approve** (2FA prompt). Or from a terminal: `npm stage list fuenzer-lab`, then `npm stage approve <stage-id>` (npm 11.15+).
2. Check: `npm view fuenzer-lab dist-tags` must show `latest: '<version>'`. If `latest` still points at `0.0.0-stage`: `npm dist-tag add fuenzer-lab@<version> latest`.
3. Optional, once: `npm deprecate fuenzer-lab@0.0.0-stage "Placeholder; use the latest version"`.

## If something fails

- **Tag does not match package.json:** delete the tag (`git tag -d v0.1.0 && git push origin :refs/tags/v0.1.0`), fix the version, tag again.
- **npm publish failed:** fix the cause, then re-run the failed jobs in Actions. A version that is already on npm is skipped, so re-runs are safe.
