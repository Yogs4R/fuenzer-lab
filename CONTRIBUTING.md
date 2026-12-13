# Contributing to Fuenzer Lab

Thanks for helping! Bug reports, docs fixes, translations, and code are all welcome. Issues and discussions may be in English or Bahasa Indonesia; code, commit messages, and docs are in English.

By taking part you agree to the [Code of Conduct](./CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](./SECURITY.md), not in a public issue.

## Before you start

- Read [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md). It explains how the gateway, agents, and Archil disks fit together. [AGENTS.md](./AGENTS.md) lists the rules every change must follow (also for AI coding assistants).
- For anything larger than a small fix, open an issue first so we can agree on the approach.

## Development setup

Requires Node.js **22.19 or later**.

```bash
git clone https://github.com/Yogs4R/fuenzer-lab.git && cd fuenzer-lab
npm ci
npm run dev -- --help        # run the CLI from source
npm run dev -- onboard       # set up your own keys (stored in ~/.fuenzer-lab/)
```

Real runs need your own Archil and LLM keys. The Archil Free plan (5 disks, 1,000 serverless tool calls per month) is enough for development; delete test Labs with `npm run dev -- labs delete <id>`.

## Checks

CI runs these on every pull request; run them before you push:

```bash
npm run typecheck
npm run lint
npm run format:check   # npm run format to fix
npm test
npm run build
```

Tests must not call Archil, an LLM, or a chat platform: use the in-memory fakes in `test/`. Add or update tests for the behavior you change.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org); release notes are generated from them.

```
type(scope): summary in the imperative, lower case, no period
```

- **type:** `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`
- **scope** (optional): `cli`, `gateway`, `telegram`, `discord`, `slack`, `access`, `llm`, `archil`, `agents`, `service`, `install`, `deps`
- Breaking change: add `!` (`feat(config)!: …`) and a `BREAKING CHANGE:` footer.

Examples: `fix(discord): send files with the global fetch`, `docs(readme): explain model presets`.

## Pull requests

1. Fork the repository and create a branch from `main`.
2. Keep each pull request to one change, with a clear description of what and why.
3. Update the docs in the same pull request when behavior, commands, or config change (README, `docs/`, `AGENTS.md`).
4. Make sure CI passes.

## Project rules in short

- The gateway makes every external API call; generated code runs only in Archil (`disk.exec`).
- The Writer cites only DOI-verified references; numbers come from `analysis/stats.json`. Keep those checks.
- Never commit secrets, `.env`, `state.db`, or files from Lab disks. Secrets never go to Lab disks or logs.
- Anything that creates a Lab or runs the pipeline goes through `core/access.ts`.

## Releases

Maintainers release by pushing a version tag; see [docs/RELEASING.md](./docs/RELEASING.md).
