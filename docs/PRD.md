# Fuenzer Lab — Product Requirements Document

> A multi-agent research team for student groups that lives in your chat (Telegram, Discord, Slack) and your terminal, with a shared memory on an Archil disk.

| | |
|---|---|
| **Product** | Fuenzer Lab (part of the [Fuenzer](https://fuenzer.web.id) ecosystem) |
| **Owner** | Ridwan Yoga Suryantara ([@Yogs4R](https://github.com/Yogs4R)) |
| **Event** | Archil Holiday Hackathon (#ArchilHolidayHack), Dec 3 – Dec 14, 2026 |
| **Submission deadline** | Dec 14, 11:59 PM PT = **Dec 15, 14:59 WIB** |
| **Status** | Draft v1 — Dec 11, 2026 |
| **License** | Apache-2.0 (open source) |

---

## 1. Problem

Indonesian university students do a large share of their work in **groups**: course projects, research papers, and thesis work (*skripsi*). That work is scattered:

- The group discusses in a chat app, but files, notes, and decisions get lost in the scroll.
- Members use different apps: one prefers Telegram, the lab or club uses Discord, and the campus organization uses Slack.
- Finding **credible references** (with DOIs, including Indonesian journals) takes hours, and many references cited by AI chatbots are hallucinated.
- Analyzing survey data (CSV/XLSX) requires Python or SPSS skills that not every member has.
- Generic AI assistants (e.g. deep-research tools) work for **one person**, on **web pages**, with **no access to the group's own data** and **no memory shared by the group**.

## 2. Solution

Fuenzer Lab is a **team of AI agents** that a student group invites into its chat. Each group gets its own **Lab**, backed by one **Archil disk** that acts as the group's shared, durable memory and workspace.

When the group asks a research question and uploads its data, the agents:

1. **Plan** the work (Orchestrator).
2. **Find and verify academic references** with real DOIs (Researcher → OpenAlex + Crossref).
3. **Analyze the group's data** by writing and running Python inside Archil (Analyst → `disk.exec`).
4. **Write a structured report** with charts and a bibliography (Writer), and render it to DOCX/PDF inside Archil.

Because everything lives on the Lab's disk, **any member can continue the work from any platform**: upload the data in Telegram, ask for a revision from Discord, and pull the final report from the CLI.

### One-line pitch
> *"Your study group's research team: it finds real references, runs the stats on your data, and writes the report, from whichever chat app you use."*

## 3. Target users

| Persona | Description | Main need |
|---|---|---|
| **Primary: Student group** (3–6 members, Indonesian university) | Working on a course project, research paper, or thesis together | Shared workspace, verified references, data analysis without coding |
| **Secondary: Individual student / researcher** | Uses the CLI or a private chat | Fast literature search and a first-draft analysis |
| **Tertiary: Developer / self-hoster** | Wants to run their own instance (open source) | One-command install, bring-your-own-keys, multi-provider LLM |

## 4. Goals and non-goals

### Goals (hackathon scope)
- G1. A group can go from **question + dataset → report with charts + verified references** in one conversation.
- G2. The same Lab is reachable from **CLI, Telegram, Discord, and Slack** (all four in the MVP).
- G3. **Archil is central and visible**: disk = memory and workspace; `disk.exec` = analysis and report rendering.
- G4. **One-command setup**: `npx fuenzer-lab`, with an interactive onboarding wizard (BYOK).
- G5. **Low running cost**: the only meaningful cost is LLM inference. OpenAlex and Crossref are free, and Archil usage is cents.
- G6. **Multi-provider LLM**: the user chooses from many providers during onboarding.

### Non-goals (for now)
- Writing a full thesis automatically (the product produces **drafts and analysis** for students to review, not finished work to submit).
- Web UI / dashboard.
- Vector database / embeddings (not needed at this scale; see ARCHITECTURE §9).
- WhatsApp channel.
- User accounts, billing, or a hosted multi-tenant service.
- Firecrawl or any other paid scraper in the core flow (optional BYOK plugin only, post-hackathon).

## 5. Core user stories

| ID | As a… | I want to… | So that… |
|---|---|---|---|
| US1 | developer | run `npx fuenzer-lab` and get an interactive setup | I can self-host in minutes |
| US2 | group member | type `/lab new "Social media & student GPA"` in my group chat | our group gets its own Lab (disk) |
| US3 | group member | upload `survey.csv` to the chat | the agents can analyze our data |
| US4 | group member | ask "find 10 references since 2019, include Indonesian journals" | I get a list of real, DOI-verified sources |
| US5 | group member | ask "run a correlation between screen time and GPA, make charts" | I get stats and charts without writing code |
| US6 | group member | ask "write the report" | I get `report.docx` + `report.md` with charts and an APA bibliography |
| US7 | group member on another platform | type `/lab join <code>` in Discord and "revise section 2" | I continue the same work with full context |
| US8 | individual | run `fuenzer-lab run "topic" --data survey.csv` | I get the same report from the terminal |
| US9 | any member | ask "what have we decided so far?" | the Lab answers from its memory files |

## 6. Functional requirements

### 6.1 CLI (`fuenzer-lab`)
| ID | Requirement | Priority |
|---|---|---|
| F-CLI-1 | `npx fuenzer-lab` runs the onboarding wizard when no config exists, otherwise shows a help/status menu | P0 |
| F-CLI-2 | `onboard`: an interactive wizard (`@clack/prompts`) with **select** (LLM provider, Archil region), **multiselect checkboxes** (channels to enable), **password inputs** (API keys/tokens), **text inputs** (model IDs), and **confirm** steps. Each key is validated live with a spinner. | P0 |
| F-CLI-3 | `doctor`: checks config, pings the LLM, creates/deletes a test disk, runs `echo ok` via `disk.exec`, validates bot tokens and OpenAlex | P0 |
| F-CLI-4 | `gateway`: starts all enabled channel adapters in one process | P0 |
| F-CLI-5 | `run "<question>" [--data <file>...] [--lab <name>]`: runs the full pipeline from the terminal with live progress | P0 |
| F-CLI-6 | `labs list | open <name> | pull <name> | delete <name>`: manage Labs, download reports | P1 |
| F-CLI-7 | `config get/set`, `onboard --channels-only`, `onboard --llm-only` | P1 |
| F-CLI-8 | Non-interactive mode: every prompt can be supplied via env vars / flags (for CI and Docker) | P2 |
| F-CLI-9 | **One-flow deploy:** the last wizard step asks how to run the gateway (background service via **pm2** or **systemd**, foreground, or later). It installs fuenzer-lab permanently if run via npx, registers the service, optionally enables start on boot (one sudo prompt), and ends with the service online | P1 |
| F-CLI-10 | **`install.sh`** served from GitHub raw: `curl -fsSL https://raw.githubusercontent.com/Yogs4R/fuenzer-lab/main/install.sh \| bash` checks/installs Node (no sudo), installs fuenzer-lab, then launches the wizard | P1 |
| F-CLI-11 | Service wrappers: `status`, `logs`, `restart`, `stop`, `update`, `service install/uninstall` | P1 |

### 6.2 Chat channels (Telegram, Discord, Slack)
| ID | Requirement | Priority |
|---|---|---|
| F-CH-1 | Shared command set on all platforms: `/lab new`, `/lab join <code>`, `/lab status`, `/ask <text>`, `/report`, `/refs`, `/files`, `/help` (Discord/Slack: slash commands; Telegram: bot commands) | P0 |
| F-CH-2 | Replying to or mentioning the bot = `/ask` | P0 |
| F-CH-3 | File uploads (CSV, XLSX, PDF, DOCX, TXT; ≤ 20 MB) are saved to the Lab disk under `inputs/` | P0 |
| F-CH-4 | Progress updates are streamed as message edits ("🔎 Researcher: 6/10 references verified…") | P0 |
| F-CH-5 | Results are sent back as files (DOCX, PNG charts, `.bib`) + a short summary message | P0 |
| F-CH-6 | A Lab can be linked to channels on several platforms through a **join code** | P0 |

### 6.3 Agents
| ID | Agent | Responsibilities | Priority |
|---|---|---|---|
| F-AG-1 | **Orchestrator** | Classifies intent, reads Lab memory, writes a task plan (`plan.json`), dispatches agents (Researcher and Analyst **in parallel**), updates memory | P0 |
| F-AG-2 | **Researcher** | Generates search queries (ID + EN), searches OpenAlex, ranks by relevance/citations/recency, **verifies every DOI with Crossref**, writes `refs.json`, `references.bib`, and short annotated notes from abstracts | P0 |
| F-AG-3 | **Analyst** | Inspects uploaded data, writes Python scripts, runs them with `disk.exec`, saves charts (PNG) + `stats.json`, explains the results in plain language, retries on script errors (max 3) | P0 |
| F-AG-4 | **Writer** | Composes `report.md` (Background, Literature Review, Method, Results, Discussion, Conclusion, References), cites only references in `refs.json`, renders DOCX inside Archil | P0 |
| F-AG-5 | **Reviewer** | Checks that every citation exists in `refs.json`, numbers match `stats.json`, and flags weak claims; the Writer applies fixes once | P1 |

### 6.4 Memory
| ID | Requirement | Priority |
|---|---|---|
| F-MEM-1 | All Lab state is stored as plain files on the Lab's Archil disk (see ARCHITECTURE §5) | P0 |
| F-MEM-2 | `memory/facts.md` and `memory/decisions.md` are updated by the Orchestrator after each task | P0 |
| F-MEM-3 | Every run is logged to `runs/<runId>/trace.jsonl` (agent, tool, duration, tokens) | P1 |
| F-MEM-4 | Reports are versioned (`reports/v1`, `v2`, …) | P1 |

### 6.5 LLM providers (BYOK)
Selectable in `onboard` with separate model choices for **fast** (orchestration, query generation) and **smart** (writing, analysis) roles:

OpenRouter · Google AI Studio (Gemini) · Anthropic (Claude) · OpenAI · Fireworks AI · AI/ML API · Groq · DeepSeek · Mistral · Together AI · xAI (Grok) · Ollama (local) · Custom OpenAI-compatible endpoint.

## 7. Non-functional requirements

| Area | Requirement |
|---|---|
| **Lightweight server** | Gateway idle RAM ≤ 150 MB; no heavy compute on the gateway (all Python runs in Archil) |
| **Cost** | Demo budget: ≤ $5 Archil (from the $100 credits); OpenAlex free key; LLM ≤ $5 for the whole hackathon using cheap models |
| **Latency** | Reference search < 60 s; full pipeline (10 refs + analysis + report) < 5 min |
| **Reliability** | Each `disk.exec` call has a timeout below Archil's 5-minute per-command limit; failed scripts retry up to 3× with the error fed back to the Analyst |
| **Security** | Keys stored in `~/.fuenzer-lab/.env` with `chmod 600`; never written to a Lab disk; one disk per Lab = isolation between groups |
| **Honesty** | The Writer may only cite references present in `refs.json` (DOI-verified). Reports carry a footer: *"AI-assisted draft. Review before submission."* |
| **Portability** | Node ≥ 22.19 (the only supported runtime; required by Archil's `disk` SDK); runs on Linux/macOS/Windows; production deployment on a VPS as a pm2 or systemd service |
| **Open source** | Public repo, Apache-2.0, README with setup, architecture diagram, and how Archil is used |

## 8. Success metrics

**Hackathon (judging: useful, creative, well made)**
- The full demo works live: Telegram upload → Discord revision → CLI pull, in a ≤ 3-minute video.
- 100% of cited references in the demo report resolve to real DOIs.
- README clearly explains which Archil features are used and why.
- All 4 eligibility items (Archil, public repo, YouTube video, X post) done by **Dec 15, 12:00 WIB**.

**After the hackathon**
- 10+ GitHub stars in the first month; 3+ real student groups using it.

## 9. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Solo developer + 4 channels in ~3 days | High | One shared channel interface; Telegram first, then Discord, then Slack. Cut list in [PLANNING.md](./PLANNING.md) §4 |
| Archil exec image lacks pandas/matplotlib | Medium | Run exec with `baseImage: "python:3.13"`; Day-0 spike checks whether `pip install --target /mnt/archil/.pylib` works on the Free plan (exec `network` is Developer-only), else use a public image with the packages preinstalled |
| Free-tier caps (5 disks, 1,000 serverless tool calls/month, 1 h sandbox; hard caps, no overage) | Medium | Confirm the $100 credits lift the caps; reuse disks; clean up test disks in `doctor` |
| Sandbox egress restricted | Medium | All external API calls (LLM, OpenAlex, Crossref) are made by the gateway, not inside Archil |
| LLM hallucinated citations | High (trust) | Citations restricted to `refs.json`; Reviewer check; Crossref verification |
| Academic integrity concerns | Medium | Positioned as a research **assistant**; draft footer; shows sources and code for transparency |
| npm name `fuenzer-lab` taken | Low | Check on Day 0; fallback `@fuenzer/lab` |

## 10. Release scope

- **MVP (submission):** P0 items above, all four channels.
- **Stretch:** Reviewer agent, report versions, `labs pull`, PDF output, Docker image.
- **Later:** Firecrawl BYOK plugin for full-text reading, WhatsApp, web dashboard, SINTA/Garuda sources, embeddings for very large Labs.
