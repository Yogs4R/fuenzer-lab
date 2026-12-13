# AGENTS.md

Instructions for AI coding agents working on this repository.

## Project

Fuenzer Lab is a multi-agent research team for student groups. It runs as one Node.js gateway process that serves CLI, Telegram, Discord, and Slack. Each group's Lab is one Archil disk that holds the group's shared memory and files. Built solo for the Archil Holiday Hackathon; the hard deadline is **Tue Dec 15, 2026, 12:00 WIB** (internal).

Read these before making design decisions. They are the source of truth:

- [docs/PRD.md](./docs/PRD.md): what to build and priorities (P0/P1/P2)
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md): how to build it; §8.1 lists verified Archil API facts
- [docs/PLANNING.md](./docs/PLANNING.md): day-by-day tasks and the **cut list** (§4)

If code and docs disagree, update the docs in the same change, or ask.

## Stack (pinned)

- TypeScript, ESM, Node **≥ 22.19** (required by `disk`). Bun is not a target.
- `disk@1.20.0` (exact) + `@archildata/ai-sdk@0.0.37` + `ai@^7`. Upgrade `disk` and `@archildata/ai-sdk` together.
- CLI: `commander`, `@clack/prompts`, `picocolors`. Channels: `grammY`, `discord.js` v14, `@slack/bolt` (Socket Mode).
- Built-in `node:sqlite` for local state (no native build), `zod` for config and tool schemas, `tsup` for the bundle.
- Python inside Archil only: exec with `baseImage: "python:3.13"` and `PYTHONPATH=.pylib`; pandas, matplotlib, scipy, python-docx, openpyxl are pip-installed into `.pylib/` on the Lab disk once (`bootstrap.sh`).

## Layout

Follow ARCHITECTURE §3: `src/{cli,service,channels,core,agents,tools,llm,config}`, `python/` (scripts uploaded to each Lab disk), `examples/`, `docs/`.

## Commands

```bash
npm install
npm run typecheck      # tsc --noEmit
npm run lint           # eslint
npm run format         # prettier --write (format:check in CI)
npm test               # node:test + tsx (state, router with a fake chat, citations)
npm run build          # tsup → dist/cli.js
npm run dev -- --help  # run the CLI from source with tsx
npm run dev:cloud -- run "<question>" --data examples/survey.csv   # same, behind HTTPS_PROXY
npm run spike          # Day-0 Archil spike (needs ARCHIL_API_KEY; creates and deletes one disk)
npm run spike:cloud    # same, routed through HTTPS_PROXY (Claude Code cloud sessions)
```

Default LLM for development: OpenRouter `deepseek/deepseek-v4.1-flash-1017` (budget: $5 total). Do not switch to pricier models without asking.

CI (`.github/workflows/ci.yml`) runs typecheck, lint, format:check, test, build and `npm pack --dry-run`; on `main` it then deploys to the VPS over SSH (`fuenzer-lab update`, see docs/DEPLOY.md). Pushing a `v*.*.*` tag runs `auto-release.yml` (CI, npm publish, GitHub Release notes from commit prefixes; docs/RELEASING.md). Keep the workflow in step when scripts change.

Tests never call Archil, LLMs or chat platforms; they use in-memory fakes. Keep this section updated when scripts change.

Chat bots cannot be tested from a cloud session (bot tokens cannot be proxy-injected); the maintainer runs `fuenzer-lab gateway` on a VPS. `doctor --quick` checks Archil, the LLM and the research APIs without creating a disk.

In Claude Code cloud sessions, keys are injected by the network proxy, so set placeholders for the run: `ARCHIL_API_KEY=key-proxy-injected FZ_LLM_API_KEY=proxy-injected`. The `disk` SDK ignores `HTTPS_PROXY`; `scripts/dev/proxy.mjs` (used by `spike:cloud`) fixes that and is never part of the published CLI.

## Rules

**Architecture**
- The gateway makes every external API call (LLM, OpenAlex, Crossref, chat platforms). Code running in Archil must not need outbound network access.
- All generated code runs in Archil via `disk.exec`, never on the gateway host.
- All Lab state lives as plain files on the Lab disk (ARCHITECTURE §5.2). Local `~/.fuenzer-lab/state.db` holds only the Lab registry (id → disk id), channel bindings, join codes, invite codes, and daily run counts.
- Resolve a Lab only from the server-side channel binding, never from user input.
- Anything that creates a Lab (an Archil disk) or runs the pipeline goes through `core/access.ts` (invite codes, admins, limits). Do not add a path around it.
- Everything above `channels/` is platform-agnostic; platform limits belong inside each adapter.
- Do not give agents `run_bash` or `delete_file` from `createDiskTools`; exec goes through `run_python` (timeout, truncation, logging).

**Archil limits**
- Exec: 5 min per command, 4 MiB per output stream, command ≤ 100 KiB. Write scripts to files and run them; never inline large code or data in the command.
- Exec works only in `aws-us-east-1`, `aws-us-west-2`, `aws-eu-west-1`.
- Free plan: 5 disks, 1,000 serverless tool calls per month (hard caps). Tests and `doctor` must delete disks they create and avoid needless exec calls.
- Tell the maintainer before running anything that creates Archil disks or calls `disk.exec`.
- Mark unconfirmed Archil API details as **(verify)** in docs and check https://docs.archil.com rather than guessing.

**Honesty of output**
- The Writer may cite only keys in `research/refs.json` (DOI-verified via Crossref). Keep the post-check that rejects unknown keys.
- Numbers in reports come from `analysis/stats.json`.
- Reports keep the footer "AI-assisted draft. Review before submission."

**Security**
- Secrets live only in `~/.fuenzer-lab/.env` (mode 600) or environment variables. Never write them to Lab disks, logs, unit files, or the repo.
- Sanitize upload filenames (no path traversal); enforce the extension and 20 MB size whitelist.
- Log to stdout/stderr only.

**Code style**
- Strict TypeScript; validate external input and LLM tool arguments with `zod`.
- Small, readable modules. Prefer the simplest solution that meets a P0 requirement; this is a 3-day solo build.
- Load LLM provider packages lazily to keep `npx` start fast.

**Scope**
- Build P0 first. Before starting P1 work, check PLANNING §4 (cut list).
- Never cut: Archil disk memory, `disk.exec` analysis, DOI verification, the cross-platform demo, the video.

## Git

- Work on `main` unless asked otherwise; small commits with clear messages in English.
- Use [Conventional Commits](https://www.conventionalcommits.org): `type(scope): summary`, imperative, lower case after the colon, no period. Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`. Scopes are optional and name the area (`cli`, `gateway`, `telegram`, `discord`, `slack`, `access`, `llm`, `archil`, `service`, `deps`). Mark breaking changes with `!` (`feat(config)!: …`) and a `BREAKING CHANGE:` footer. Release notes are built from these prefixes.
- Do **not** add AI attribution to commits or PRs (no `Co-Authored-By` trailers for AI tools, no session links). Commits are authored by the maintainer.
- Never commit `.env`, `state.db`, real API keys, or files from Lab disks.

## Language

Docs and code are in English. The maintainer may write in Bahasa Indonesia; reply in the language they use. Reports default to Bahasa Indonesia (`report.language: "id"`).
