<p align="center">
  <img src="site/src/assets/og-image.png" alt="Fuenzer Lab: your study group's research team, in every chat" width="80%" />
</p>

<h1 align="center">Fuenzer Lab</h1>

<p align="center">
  <b>A multi-agent research team for student groups</b><br>
  Lives in your chat (Telegram, Discord, Slack) and your terminal, with a shared memory on an <a href="https://archil.com">Archil</a> disk
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/fuenzer-lab"><img src="https://img.shields.io/npm/v/fuenzer-lab?style=flat-square&color=CB3837&logo=npm" alt="npm" /></a>
  <a href="https://github.com/Yogs4R/fuenzer-lab/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/Yogs4R/fuenzer-lab/ci.yml?branch=main&style=flat-square&label=CI" alt="CI" /></a>
  <img src="https://img.shields.io/badge/Node-%3E%3D22.19-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node >= 22.19" />
  <img src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Storage-Archil-14532D?style=flat-square" alt="Archil" />
  <img src="https://img.shields.io/badge/Chat-Telegram%20%C2%B7%20Discord%20%C2%B7%20Slack-26A5E4?style=flat-square" alt="Telegram, Discord, Slack" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-blue?style=flat-square" alt="License: Apache-2.0" /></a>
  <img src="https://img.shields.io/badge/Status-beta-yellow?style=flat-square" alt="Status: beta" />
</p>

<p align="center">
  <a href="https://lab.fuenzer.web.id">Website</a> •
  <a href="https://youtu.be/X4VYfMaLSBE">Demo video</a> •
  <a href="#try-it-on-telegram">Try it</a> •
  <a href="#quick-start">Quick start</a> •
  <a href="#how-fuenzer-lab-uses-archil">Archil</a> •
  <a href="#commands">Commands</a> •
  <a href="#security-and-academic-integrity">Security</a>
</p>

Built for the **Archil Holiday Hackathon** (#ArchilHolidayHack; [submission post on X](https://x.com/Yogs4R/status/2132382864230568105)). Part of the [Fuenzer](https://fuenzer.web.id) ecosystem. Website source is in [`site/`](./site).

> **Beta.** Built during the hackathon (Dec 11–15, 2026). The CLI, the three chat bots, access control and the background service work and run on a VPS; see the [roadmap](#status--roadmap).

## Demo

<p align="center">
  <a href="https://youtu.be/X4VYfMaLSBE"><img src="https://img.youtube.com/vi/X4VYfMaLSBE/maxresdefault.jpg" alt="Watch the Fuenzer Lab demo on YouTube" width="80%" /></a>
</p>
<p align="center">
  <i>One Lab, three chat apps and a terminal: <a href="https://youtu.be/X4VYfMaLSBE">watch the demo on YouTube</a></i>
</p>

<p align="center">
  <img src="site/src/assets/telegram.webp" alt="Fuenzer Lab in a Telegram group" width="28%" />
  &nbsp;
  <img src="site/src/assets/discord.webp" alt="Fuenzer Lab in Discord" width="33%" />
  &nbsp;
  <img src="site/src/assets/slack.webp" alt="Fuenzer Lab in Slack" width="33%" />
</p>
<p align="center">
  <i>The same Lab in Telegram, Discord and Slack</i>
</p>

## Table of contents

- [Demo](#demo)
- [Try it on Telegram](#try-it-on-telegram)
- [Why](#why)
- [What it does](#what-it-does)
- [How Fuenzer Lab uses Archil](#how-fuenzer-lab-uses-archil)
- [Quick start](#quick-start)
  - [Run it on a VPS](#run-it-on-a-vps)
- [Commands](#commands)
- [Supported LLM providers](#supported-llm-providers)
- [Cost](#cost)
- [Limitations](#limitations)
- [Security and academic integrity](#security-and-academic-integrity)
- [Status / roadmap](#status--roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Try it on Telegram

No install needed: open [@fuenzer_lab_bot](https://t.me/fuenzer_lab_bot) and send

```
/lab join FZ-X4DR
```

This links your chat to a shared demo Lab that already holds sample data and a report. Try `/lab status`, `/refs`, `/report`, or ask something with `/ask …`. Everyone shares this Lab and its daily run limit, so please don't upload private data. The code is valid until Dec 20, 2026.

## Why

Student group work is scattered across chat apps. Finding credible references takes hours, and AI chatbots often make up citations. Analyzing survey data needs Python or SPSS skills that not every member has. Generic AI assistants work for one person and do not remember what the group has done.

Fuenzer Lab gives each group a **Lab**: a team of AI agents with a shared, durable memory on **one Archil disk**. Any member can continue the work from any platform. Upload data in Telegram, ask for a revision in Discord, and pull the final report from the terminal.

## What it does

| Agent | Job |
|---|---|
| **Orchestrator** | Reads the Lab memory, plans the task, runs the Researcher and Analyst in parallel, and updates memory |
| **Researcher** | Searches [OpenAlex](https://openalex.org) (Indonesian + English queries) and **verifies every DOI with [Crossref](https://www.crossref.org)** |
| **Analyst** | Writes Python for your CSV/XLSX and runs it **inside Archil** to produce statistics and charts |
| **Writer** | Writes `report.md` and renders `report.docx` inside Archil. It may cite only verified references |
| **Reviewer** | Checks every number against `stats.json`, every citation against its abstract, and flags causal or overgeneralized claims; the Writer fixes them in one pass |

Every report ends with: *"AI-assisted draft. Review before submission."*

## How Fuenzer Lab uses Archil

Archil is the core of the project, not an add-on:

| Archil feature | Used for |
|---|---|
| **Disks** (`createDisk` / `getDisk`, npm package [`disk`](https://www.npmjs.com/package/disk)) | One disk per Lab: the group's shared memory and workspace across every platform |
| **Serverless execution** (`disk.exec`) | Python analysis, charts, DOCX rendering, run in isolated microVMs against the Lab's own files |
| **AI SDK integration** ([`@archildata/ai-sdk`](https://www.npmjs.com/package/@archildata/ai-sdk) `createDiskTools`) | File tools (read, write, list, grep) given directly to the agents, scoped to the Lab disk |

The gateway *thinks and talks* (LLM, OpenAlex, Crossref, chat platforms). Archil *stores and computes* (every Lab file and every piece of generated code).

Lab disk layout (plain files, readable by any S3 client):

```
lab.json
inputs/            # uploaded files
memory/            # facts.md, decisions.md, conversation.jsonl
research/          # refs.json, references.bib, notes.md
analysis/          # scripts/*.py, charts/*.png, stats.json
reports/           # v1/report.md, v1/report.docx, ...
runs/<runId>/      # plan.json, trace.jsonl
```

![Fuenzer Lab architecture: chat platforms and the terminal talk to one gateway process; its agents keep every Lab file on an Archil disk and run Python with disk.exec](./docs/img/architecture.png)

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for details, and [docs/CHANNELS.md](./docs/CHANNELS.md) to set up the Telegram, Discord, and Slack bots.

## Quick start

Requires **Node.js 22.19 or later** (needed by Archil's `disk` SDK).

```bash
# Try it without installing (prefix every command with npx: npx fuenzer-lab doctor)
npx fuenzer-lab

# Or install it to use the fuenzer-lab command directly
npm install -g fuenzer-lab
fuenzer-lab

# Or install on a Linux/macOS server (installs Node 22 with fnm if needed, no sudo)
curl -fsSL https://lab.fuenzer.web.id/install.sh | bash
# (same file: https://raw.githubusercontent.com/Yogs4R/fuenzer-lab/main/install.sh)

# Or from source
git clone https://github.com/Yogs4R/fuenzer-lab.git && cd fuenzer-lab
npm ci && npm run build && node dist/cli.js onboard
```

`install.sh` takes `--version <x>`, `--skip-onboard`, `--allow-root` and `--uninstall`.

The onboarding wizard asks for:

- an **Archil API key** and region (`aws-us-east-1`, `aws-us-west-2`, `aws-eu-west-1`; serverless exec is available only in AWS regions)
- a *fast* and a *smart* **LLM** (BYOK), each from any supported provider, e.g. a cheap model for search and a stronger one for analysis and writing, plus an optional *backup* model
- an optional **OpenAlex API key** and an email for the Crossref polite pool
- the **channels** to enable (CLI, Telegram, Discord, Slack) and their tokens ([setup guide](./docs/CHANNELS.md))
- whether to run the gateway as a background service (systemd or pm2)

Keys are saved to `~/.fuenzer-lab/.env` (mode 600). Then:

```bash
fuenzer-lab doctor     # check keys, the LLM, and Archil
fuenzer-lab gateway    # start all enabled chat channels in the foreground
fuenzer-lab run "Social media use and student GPA" --data examples/survey.csv
```

(From a clone, use `node dist/cli.js` in place of `fuenzer-lab`, or run `npm link` once.)

### Run it on a VPS

`fuenzer-lab service install` runs the gateway as a systemd (or pm2) service that restarts on failure and starts on boot; `status`, `logs -f`, `restart` and `update` manage it. With the GitHub Actions workflow in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml), every push to `main` that passes CI is deployed to the VPS over SSH. See [docs/DEPLOY.md](./docs/DEPLOY.md).

## Commands

**CLI**

| Command | Description |
|---|---|
| `fuenzer-lab onboard` | Interactive setup wizard |
| `fuenzer-lab doctor` | Health check of config, LLM, Archil, and bot tokens |
| `fuenzer-lab gateway` | Run all enabled channel adapters in one process |
| `fuenzer-lab run "<question>" [--data <file>...] [--lab <name>]` | Full pipeline from the terminal |
| `fuenzer-lab labs list \| pull \| delete` | List Labs, download a Lab to a folder, delete a Lab and its disk |
| `fuenzer-lab access invite \| list \| revoke \| admin \| guild \| set` | Invite codes, admins and limits (who may create Labs) |
| `fuenzer-lab service install [--systemd\|--pm2] \| uninstall` | Run the gateway in the background, started on boot |
| `fuenzer-lab status \| logs [-f] \| restart \| stop \| update` | Manage the background service; `update` pulls the new version and restarts |

**Chat (Telegram, Discord, Slack)**

| Command | Description |
|---|---|
| `/lab new "<title>" FZI-XXXXXX` | Create a Lab (a new Archil disk) with an invite code and get a join code |
| `/lab join <code>` | Link this channel to an existing Lab |
| `/lab status` | Show the Lab summary |
| `/lab code` · `/lab code reset` | Show the join code; admins can replace it (the old code stops working) |
| `/lab model [name\|default]` | List the AI model presets of this Lab; admins pick one (presets are set by the operator) |
| `/ask <text>` (or mention / reply to the bot) | Ask the research team |
| `/report` · `/refs` · `/files` | Get the latest report, references, or Lab files |
| `/lab invite [uses] [days] [label]` | Admins only: create an invite code |
| `/whoami` | Show your user id (to become an admin) |
| `/help` | Show help |

**Access.** An instance is meant for the operator's own classes: Labs live on the operator's Archil account and runs use the operator's LLM key. By default only admins and holders of an invite code can create Labs, each Lab gets a daily request limit, and the bot leaves Telegram groups that add it without creating or joining a Lab. Set it up with `/whoami` → `fuenzer-lab access admin add <id>` → `fuenzer-lab access invite --uses 10 --label "Kelas A"`.

Uploaded files (CSV, XLSX, PDF, DOCX, TXT, ≤ 20 MB) are saved to the Lab disk under `inputs/`.

## Supported LLM providers

OpenRouter · Google AI Studio (Gemini) · Anthropic (Claude) · OpenAI · Fireworks AI · AI/ML API · Groq · DeepSeek · Mistral · Together AI · xAI (Grok) · Ollama (local) · any OpenAI-compatible endpoint.

The fast model (planning, literature search) and the smart model (data analysis, writing) can use different providers, and an optional backup model takes over when a provider fails (rejected key, no credit, rate limit, retired model, outage). The models you choose must support tool calling; `onboard` and `doctor` check it.

## Cost

You bring your own keys. The main cost is LLM inference.

- **Archil:** about 10–25 serverless tool calls per full run (≈ $0.001 at $0.05 per 1,000) plus negligible storage. The Archil Free plan allows 5 disks and 1,000 serverless tool calls per month.
- **OpenAlex:** free API key. **Crossref:** free.
- **Hosting:** the gateway is one lightweight Node process. It runs on a laptop or a small VPS (1 vCPU / 1 GB RAM) and needs no public IP or open inbound port.

## Limitations

- Analysis covers descriptive statistics, correlations, group comparisons and charts on tabular data (CSV/XLSX). PDF, DOCX and TXT uploads are stored on the Lab disk but not analyzed yet.
- Literature comes from OpenAlex metadata and abstracts, not full texts.
- One gateway serves one operator's Archil account and LLM key; it is meant for the operator's own classes, not as a public bot.
- The Archil Free plan allows 5 disks, so a free instance holds at most 5 Labs.

## Security and academic integrity

- Secrets stay in `~/.fuenzer-lab/.env` (mode 600) or environment variables. They are never written to a Lab disk or logs.
- One disk per Lab isolates groups from each other. Generated code runs in Archil microVMs, not on your server.
- The Writer may cite **only** DOI-verified references from `refs.json`.
- Fuenzer Lab produces **drafts and analysis for students to review**, not finished work to submit. Follow your institution's rules on AI use.

## Status / roadmap

- [x] Product, architecture, and planning docs ([PRD](./docs/PRD.md), [Architecture](./docs/ARCHITECTURE.md), [Planning](./docs/PLANNING.md))
- [x] Day-0 spike: Archil disk, exec, file API, `createDiskTools`
- [x] Core engine + `fuenzer-lab run`
- [x] Onboarding wizard + `doctor`
- [x] Telegram, Discord and Slack adapters, `gateway`, join codes for cross-platform Labs (tested live on a VPS)
- [x] Access control (invite codes, admins, daily limits), friendly errors, backup LLM
- [x] Background service (systemd/pm2), `update`, CI and SSH deploy
- [x] Reviewer agent
- [x] `install.sh`, npm release
- [x] Landing page ([lab.fuenzer.web.id](https://lab.fuenzer.web.id))
- [x] [Demo video](https://youtu.be/X4VYfMaLSBE)

Later: full-text reading plugin, WhatsApp, web dashboard, SINTA/Garuda sources.

## Contributing

Contributions are welcome: see [CONTRIBUTING.md](./CONTRIBUTING.md), the [Code of Conduct](./CODE_OF_CONDUCT.md) and [CONTRIBUTORS.md](./CONTRIBUTORS.md). Report security issues privately as described in [SECURITY.md](./SECURITY.md).

## License

[Apache License 2.0](./LICENSE) © 2026 Ridwan Yoga Suryantara
