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

## The `0.0.0-stage` version

npm created a placeholder `0.0.0-stage` when the package was first published (Dec 13); `0.1.0` went live a few minutes later on its own and `latest` points at it. The placeholder is harmless. To hide it from version pickers, once: `npm deprecate fuenzer-lab@0.0.0-stage "Placeholder; use the latest version"`.

If a future publish is ever held in npm's staging area instead (Account settings → **Staged Packages** on npmjs.com), approve it there with 2FA, or run `npm stage list fuenzer-lab` and `npm stage approve <stage-id>`.

## If something fails

- **Tag does not match package.json:** delete the tag (`git tag -d v0.1.0 && git push origin :refs/tags/v0.1.0`), fix the version, tag again.
- **npm publish failed:** fix the cause, then re-run the failed jobs in Actions. A version that is already on npm is skipped, so re-runs are safe.
