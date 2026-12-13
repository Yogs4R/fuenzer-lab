# Fuenzer Lab — Architecture

> Companion to [PRD.md](./PRD.md). Items marked **(verify)** depend on Archil API details that must be confirmed against https://docs.archil.com during the Day-0 spike. Facts already checked against the docs and npm (Dec 12, 2026) are collected in §8.1.

---

## 1. Overview

```
            ┌──────────── Users ─────────────┐
            │ CLI   Telegram  Discord  Slack │
            └──┬───────┬────────┬───────┬────┘
               │       │        │       │
┌──────────────▼───────▼────────▼───────▼─────────────────┐
│  GATEWAY  (Node.js / TypeScript, one lightweight process)│
│                                                          │
│  Channel adapters ──► Router ──► Lab Manager             │
│        (normalize to one Message type)   │               │
│                                          ▼               │
│                Orchestrator ──► Researcher ─┐            │
│                     │      └──► Analyst ────┤ (parallel) │
│                     │                       ▼            │
│                     └────────────────► Writer ─► Reviewer│
│                                                          │
│  Providers: LLM (AI SDK, BYOK) · OpenAlex · Crossref      │
│  Local state: ~/.fuenzer-lab/ (.env, config, state.db)   │
└──────────────────────────┬───────────────────────────────┘
                           │  Archil SDK (`disk`, `@archildata/ai-sdk`)
┌──────────────────────────▼───────────────────────────────┐
│  ARCHIL                                                  │
│  ┌── Lab disk "lab-<id>" (one per group) ─────────────┐  │
│  │ inputs/ memory/ research/ analysis/ reports/ runs/ │  │
│  └────────────────────────────────────────────────────┘  │
│  disk.exec → fresh microVM: Python analysis, charts,     │
│              DOCX/PDF rendering against the same files   │
└──────────────────────────────────────────────────────────┘
```

**Key principle:** the gateway *thinks and talks*, Archil *stores and computes*. The gateway makes every outbound API call (LLM, OpenAlex, Crossref, chat platforms); Archil holds every Lab file and runs every piece of generated code.

## 2. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Language/runtime | **TypeScript on Node ≥ 22.19 (official and only supported runtime)** | Archil's `disk` SDK requires Node ≥ 22.19 (`engines`); Archil's official SDKs (`disk`, `@archildata/ai-sdk`) are JS; best bot libraries; native `npx` distribution. Heavy work runs in Archil, so Node's footprint is acceptable (~60–120 MB idle). Bun is not a target for the hackathon. |
| Agent framework | **Vercel AI SDK** (`ai@^7`) | Native Archil integration via `createDiskTools`; tool calling, multi-step loops, and many provider packages. `@archildata/ai-sdk@0.0.37` has peer deps `ai@^7` and `disk@1.20.0` (exact), so pin `disk` to `1.20.0` and upgrade both together. |
| CLI | `commander` + `@clack/prompts` + `picocolors` | Subcommands + interactive select / multiselect / password / spinner |
| Telegram | `grammY` | Light, typed, long-polling (no public URL needed) |
| Discord | `discord.js` v14 | Slash commands, attachments, message edits |
| Slack | `@slack/bolt` (Socket Mode) | No public URL needed |
| Local state | Built-in `node:sqlite` | Lab registry, channel ↔ Lab bindings, join codes (tiny, embedded, no native build) |
| Validation | `zod` | Config, tool inputs, agent outputs |
| Build | `tsup` → single ESM bundle, `bin: fuenzer-lab` | Fast `npx` start |
| Python (inside Archil) | `baseImage: "python:3.13"` + pandas, matplotlib, scipy, python-docx | Analysis, charts, report rendering (the default exec image does not document Python) |

Rejected: **Rust/Go** (lighter, but no first-party Archil agent SDK and slower to build solo in 3 days); **Python** gateway (good libs, but `npx` distribution and Archil AI-SDK integration favor TS).

## 3. Repository layout

```
fuenzer-lab/
├─ src/
│  ├─ cli/                 # commander entry + commands
│  │  ├─ index.ts          # `fuenzer-lab` bin
│  │  ├─ onboard.ts        # interactive wizard
│  │  ├─ doctor.ts
│  │  ├─ gateway.ts
│  │  ├─ run.ts
│  │  ├─ labs.ts
│  │  └─ service.ts        # service install/status/logs/restart/stop/update
│  ├─ service/             # pm2 + systemd backends (§13.4)
│  │  ├─ types.ts
│  │  ├─ pm2.ts
│  │  └─ systemd.ts
│  ├─ channels/
│  │  ├─ types.ts          # Channel, IncomingMessage, Responder
│  │  ├─ telegram.ts
│  │  ├─ discord.ts
│  │  ├─ slack.ts
│  │  └─ cli.ts            # terminal as a channel (used by `run`)
│  ├─ core/
│  │  ├─ router.ts         # commands → handlers
│  │  ├─ labs.ts           # Lab Manager (create/join/bind, disk lifecycle)
│  │  ├─ archil.ts         # thin wrapper over Archil SDK (+ retries, timeouts)
│  │  ├─ progress.ts       # progress events → message edits / spinners; run trace
│  │  ├─ memory.ts         # facts.md, decisions.md, conversation.jsonl
│  │  ├─ pipeline.ts       # plan → research ‖ analysis → report → memory
│  │  └─ state.ts          # SQLite bindings (D2; D1 uses a labs.json registry)
│  ├─ agents/
│  │  ├─ orchestrator.ts
│  │  ├─ researcher.ts
│  │  ├─ analyst.ts
│  │  ├─ writer.ts
│  │  ├─ reviewer.ts       # number check + claim/citation review
│  │  ├─ run-agent.ts      # generateText loop + step cap + trace
│  │  └─ prompts.ts        # system prompts (TS strings, so they ship in the bundle)
│  ├─ tools/
│  │  ├─ openalex.ts
│  │  ├─ crossref.ts
│  │  └─ exec.ts           # run_python on the Lab disk
│  ├─ llm/
│  │  └─ providers.ts      # provider registry (fast/smart model per role)
│  └─ config/
│     ├─ schema.ts         # zod schema
│     └─ store.ts          # ~/.fuenzer-lab/ read/write
├─ python/                 # scripts uploaded to each disk at bootstrap
│  ├─ bootstrap.sh
│  ├─ render_docx.py
│  └─ profile_data.py
├─ examples/survey.csv     # demo dataset
├─ docs/                   # PRD.md, ARCHITECTURE.md, PLANNING.md, architecture.png
├─ install.sh              # curl | bash installer (§13.2)
├─ README.md  AGENTS.md  CLAUDE.md  LICENSE
└─ package.json
```

## 4. Channel abstraction

```ts
interface IncomingMessage {
  platform: 'cli' | 'telegram' | 'discord' | 'slack';
  channelId: string;          // chat/group/channel id (the binding key)
  userId: string; userName: string;
  text: string;
  command?: { name: string; args: string };
  files: { name: string; mime: string; size: number; fetch(): Promise<Buffer> }[];
  addressedToBot: boolean;    // mention, reply to the bot, or DM
  respond: Responder;         // built per message by the adapter
}

interface Responder {
  reply(text: string): Promise<MessageHandle>;
  edit(handle: MessageHandle, text: string): Promise<void>;   // live progress
  sendFile(file: { name: string; data: Buffer }): Promise<void>;
}

interface Channel {
  start(onMessage: (m: IncomingMessage) => Promise<void>): Promise<void>;
  stop(): Promise<void>;
}
```

The `Responder` travels with each message, so platform reply mechanics stay inside the adapter: Discord slash commands answer through the deferred interaction (`editReply`, then `followUp`), Slack replies in the thread of the mention, Telegram replies to the message. `core/router.ts` (platform-agnostic) turns messages into Lab operations; adapters split long text (Telegram 4096, Discord 2000, Slack 3500 chars) and the router throttles progress edits to 1 per 1.5 s. The gateway hands each message to the router without awaiting it, so a 4-minute run never blocks other chats; one request runs per Lab at a time.

Ordinary group messages are ignored unless they carry a file (saved to `inputs/` when the chat is bound) or address the bot. Telegram needs privacy mode off to see uploads in groups; Discord needs the Message Content intent; Slack handles mentions, DMs and uploads in one `message` handler (no separate `app_mention` handler, to avoid duplicates).

## 5. Lab = one Archil disk

### 5.1 Lifecycle
1. `/lab new "<title>"` → `const { disk } = await archil.createDisk({ name: "lab-<shortid>" })` → run `python/bootstrap.sh` via `disk.exec` → write `lab.json` → bind the current channel in SQLite → return a **join code** (e.g. `FZ-7K3Q`).
2. `/lab join FZ-7K3Q` on another platform/channel → binds that channel to the same Lab.
3. Every message in a bound channel resolves to `labId → disk` via SQLite, then `archil.getDisk(diskId)` (disk IDs look like `dsk-…`).

`~/.fuenzer-lab/state.db` (`core/state.ts`) has five tables: `labs` (id, title, disk id, created, scripts version), `bindings` (platform + channel id → lab id), `invites` and `usage` (runs per Lab per day; see §10), and `join_codes` (`FZ-` + 4 characters without look-alikes such as 0/O/1/I/L; valid 7 days; `/lab code reset` revokes the old code). An old `labs.json` registry is migrated on first start.

### 5.2 Disk layout (`/mnt/archil/`, the working directory of `disk.exec`)
```
lab.json                     # title, members, created, linked channels
inputs/                      # uploaded files, original names
memory/
  facts.md                   # topic, variables, hypotheses, constraints
  decisions.md               # "use APA 7", "focus on 2019+", ...
  conversation.jsonl         # compact log: who asked what, from which platform
research/
  refs.json                  # verified references (source of truth for citations)
  references.bib
  notes.md                   # annotated summaries from abstracts
analysis/
  profile.json               # data profile (profile_data.py), input for the Analyst
  scripts/NN_<name>.py       # every script the Analyst ran (reproducible)
  charts/*.png
  stats.json                 # results + chart captions (source of truth for numbers)
  summary.md                 # Analyst's plain-language summary
reports/
  v1/report.md  v1/report.docx
runs/<runId>/
  plan.json  trace.jsonl
.pylib/                      # Python packages (pip --target, installed by bootstrap.sh)
.fuenzer/                    # helper scripts: bootstrap.sh, profile_data.py, render_docx.py
```

Plain files make the memory **human-readable, inspectable in the demo, and portable** (any S3 tool can read them, see Archil's data-ownership docs).

### 5.3 Writing uploaded files to the disk
`await disk.putObject(key, body)` with `body: string | Uint8Array | ArrayBuffer` (returns `{ etag }`); read back with `await disk.getObject(key)`, which returns a `Uint8Array`. Both go to the region's S3 endpoint. Verified in the Day-0 spike; no exec fallback is needed. Files are capped at 20 MB.

## 6. Agent pipeline

```
user msg ─► Orchestrator
              │ reads memory/facts.md, decisions.md, last N conversation lines
              │ classifies intent: research | analyze | write | revise | ask-memory | full
              ▼
          plan.json  ──┬──► Researcher ──► research/*        ┐
                       └──► Analyst    ──► analysis/*        ┤ Promise.all
                                                             ▼
                                   Writer ──► reports/vN/report.md ─► disk.exec render_docx.py
                                                             ▼
                                   Reviewer ──► one Writer fix pass ──► review.json
              ▼
          Orchestrator updates memory/*.md, posts summary + files
```

| Agent | Model tier | Tools | Step cap |
|---|---|---|---|
| Orchestrator | fast | none: memory and Lab state are put in the prompt; returns a zod-validated plan (structured output, JSON fallback) | 1 |
| Researcher | fast | `openalex_search`, `crossref_verify` | 20 |
| Analyst | smart | `run_python` (the gateway runs `profile_data.py` first and passes the profile) | 14 (≤ 8 execs) |
| Writer | smart | none: one generation; the gateway renders DOCX | 1 (+1 retry) |
| Reviewer | fast | none: a script first lists numbers not found in `stats.json` or a reference abstract; the model returns zod-validated issues (number, citation, claim) that must quote the draft | 1 (+1 Writer fix pass) |

The gateway, not the LLM, writes `refs.json`, `references.bib`, `notes.md`, `report.md`, and memory files. This keeps file writes deterministic and avoids extra disk tool calls. `createDiskTools` stays available for later agents that need to browse files.

Each agent is an AI SDK `generateText` loop with its own system prompt (`agents/prompts.ts`) and a `stopWhen: isStepCount(n)` step cap. File tools come from `createDiskTools(disk)`, restricted to the Lab disk. `createDiskTools` returns `read_file`, `write_file`, `delete_file`, `list_files`, `glob`, `grep`, and `run_bash`; each agent gets only the subset in the table above (in particular, no agent gets `run_bash` or `delete_file` directly, so every exec goes through `run_python` and is counted, logged, and time-limited).

### 6.1 Tools
- **`openalex_search({ query, from_year?, lang?, limit })`** → `GET https://api.openalex.org/works?search=…&filter=from_publication_date:…&select=id,doi,title,publication_year,authorships,primary_location,cited_by_count,abstract_inverted_index&api_key=…`. The abstract is rebuilt from the inverted index. Queries are run in both Indonesian and English.
- **`crossref_verify({ doi })`** → `GET https://api.crossref.org/works/{doi}` with a `mailto` param (polite pool). It returns the canonical metadata used for the APA/BibTeX output. References whose DOI fails verification are dropped (or kept as "unverified" only when the user explicitly asks).
- **`run_python({ script_name, code, timeout_s })`** → writes `analysis/scripts/<name>.py` with `putObject` (as a file, not inline in the command, because of the 100 KiB command limit), then `disk.exec("PYTHONPATH=.pylib python3 analysis/scripts/<name>.py", { baseImage: "python:3.13" })`. The exec working directory is already `/mnt/archil`. `timeout_s` must stay below Archil's **5-minute** per-command limit (a longer run returns `504 Exec timed out`). It returns `{ exitCode, stdout (truncated 8 KB), stderr (truncated 4 KB) }`; Archil itself caps each stream at 4 MiB. The Analyst retries with the stderr up to 3×.
- **File tools** → `createDiskTools(disk)` (`read_file`, `write_file`, `list_files`, `glob`, `grep` on the Lab disk).

### 6.2 Anti-hallucination rules
- The Writer receives `refs.json` and may cite **only** those keys, written as `[@key]`. A post-check finds unknown keys and asks the Writer for one rewrite; keys still unknown are removed. The gateway then converts `[@key]` to APA in-text citations and generates the reference list from the cited entries, so the LLM never writes a reference itself.
- Chart images in the report must be files that exist in `analysis/charts/`; others are removed.
- Numbers in the report must come from `stats.json`; the Reviewer flags mismatches (rounding, decimal commas and percentages are matched by `agents/reviewer.ts`; thresholds like `p < 0.05` are skipped). After the fix pass, numbers still unmatched are listed in the chat reply and saved to `reports/vN/review.json`. Turn it off with `report.review: false`.
- The report footer states it is an AI-assisted draft.

## 7. Configuration and onboarding

### 7.1 Files (`~/.fuenzer-lab/`, mode 700)
```
.env           # secrets only, chmod 600
config.json    # non-secret settings
state.db       # Lab registry, channel ↔ lab bindings, join codes
```

### 7.2 `config.json` (zod-validated)
```json
{
  "llm": {
    "fast":  { "provider": "openrouter", "model": "deepseek/deepseek-v4.1-flash-1017", "baseUrl": null },
    "smart": { "provider": "openrouter", "model": "deepseek/deepseek-v4.1-flash-1017", "baseUrl": null }
  },
  "archil": { "region": "aws-us-east-1" },
  "research": { "mailto": "you@example.com", "defaultFromYear": 2019, "maxRefs": 10 },
  "channels": { "telegram": true, "discord": true, "slack": true },
  "report": { "language": "id", "citationStyle": "apa7", "formats": ["md", "docx"] }
}
```
Each role has its own provider: **fast** (Orchestrator, Researcher) and **smart** (Analyst, Writer), e.g. OpenRouter for fast and Anthropic for smart. Keys: `FZ_LLM_API_KEY` for the fast provider and `FZ_LLM_SMART_API_KEY` for the smart one, which falls back to `FZ_LLM_API_KEY` when both roles use the same provider. A pre-Dec-13 `llm` block (`provider`, `fastModel`, `smartModel`) is migrated on load. An optional `llm.fallback` slot (provider, model, key `FZ_LLM_FALLBACK_API_KEY`, or the key of a role on the same provider) backs up both roles: `llm/fallback.ts` repeats a failed call on the backup when the cause is provider-side (rejected key, no credit, rate limit, unknown or retired model, 5xx, network) and skips the primary for 5 minutes. Bad requests (other 400s) do not switch. `doctor` checks the backup too.

**Model presets (`/lab model`).** `llm.presets` lists named model pairs the operator allows, e.g.

```json
"presets": {
  "hemat": { "label": "murah, cepat", "fast": { "model": "deepseek/deepseek-v4.1-flash-1017" }, "smart": { "model": "deepseek/deepseek-v4.1-flash-1017" } },
  "kuat":  { "label": "analisis lebih teliti", "fast": { "model": "deepseek/deepseek-v4.1-flash-1017" }, "smart": { "provider": "anthropic", "model": "claude-sonnet-5-5" } }
}
```

Names are lowercase (`a-z`, `0-9`, `-`, ≤ 20 characters). A preset reuses the key of a role on the same provider (`slotKey`), so chat users never see or enter keys, and the backup model still applies. Any member of a linked chat can run `/lab model` (list); with access control on, only admins may run `/lab model <name>` or `/lab model default`; the choice is saved as `model` in the Lab's `lab.json`, so it applies on every platform, and `/lab status` shows it. A run whose preset was removed from config falls back to the default models. `doctor` checks each preset model once. Presets are edited in `config.json` (restart the gateway after editing).

Model IDs are examples. The default for development and the demo is DeepSeek V4.1 Flash for both roles (≈ $0.026 / $0.26 per M input/output tokens on OpenRouter, tool calling verified Dec 12, 2026) to stay within the $5 LLM budget; a stronger smart model can be set later. IDs get retired (e.g. `google/gemini-2.5-flash` already was); onboarding fetches or suggests current IDs per provider. `archil.region` must be one of the exec-capable regions: `aws-us-east-1`, `aws-us-west-2`, `aws-eu-west-1`.

### 7.3 Onboarding wizard (`npx fuenzer-lab` / `fuenzer-lab onboard`)
```
◆ Welcome to Fuenzer Lab
│
◇ Archil API key ············ (password)   → validated: list disks
◇ Archil region ············· (select)     aws-us-east-1 / aws-us-west-2 / aws-eu-west-1
│                                          (gcp-us-central1 is not offered: disks work there, but disk.exec does not)
│
◇ LLM provider ·············· (select)     OpenRouter · Google AI Studio (Gemini) · Anthropic (Claude) ·
│                                          OpenAI · Fireworks AI · AI/ML API · Groq · DeepSeek · Mistral ·
│                                          Together AI · xAI · Ollama (local) · Custom OpenAI-compatible
◇ API key ··················· (password)   → validated: 1-token test call
◇ Fast model / Smart model ·· (select from suggestions, or type)
│
◇ OpenAlex API key (free) ··· (password, optional) + email for Crossref polite pool (text)
│
◇ Enable channels ··········· (multiselect ☑ CLI ☑ Telegram ☐ Discord ☐ Slack)
│   ↳ Telegram bot token ···· (password)   → getMe
│   ↳ Discord token + app ID  (password)   → login, register slash commands
│   ↳ Slack bot + app token · (password)   → auth.test
│
◇ Report language ··········· (select) Bahasa Indonesia / English
◇ Run `doctor` now? ········· (confirm)
└ Done. Start with: fuenzer-lab gateway
```
Every prompt has an env-var equivalent (`ARCHIL_API_KEY`, `FZ_LLM_PROVIDER`, `TELEGRAM_BOT_TOKEN`, …) for non-interactive use.

### 7.4 Provider registry
| Provider | Package |
|---|---|
| OpenRouter | `@openrouter/ai-sdk-provider` |
| Google AI Studio | `@ai-sdk/google` |
| Anthropic | `@ai-sdk/anthropic` |
| OpenAI | `@ai-sdk/openai` |
| Fireworks AI | `@ai-sdk/fireworks` |
| Groq | `@ai-sdk/groq` |
| DeepSeek | `@ai-sdk/deepseek` |
| Mistral | `@ai-sdk/mistral` |
| Together AI | `@ai-sdk/togetherai` |
| xAI | `@ai-sdk/xai` |
| AI/ML API, Ollama, Custom | `@ai-sdk/openai-compatible` (base URL preset or user-supplied) |

Provider packages are loaded lazily so the `npx` cold start stays fast. Provider package versions must be the ones built for `ai@^7` (check each package's peer dependency on `ai` when pinning). The models chosen must support tool calling; `doctor` checks this.

## 8. Archil usage and cost model

| Archil feature | Used for |
|---|---|
| **Disks** (`createDisk` / `getDisk`) | One per Lab: shared memory + workspace across platforms |
| **Serverless tool calls** (`disk.exec`) | Python analysis, charts, DOCX rendering, bootstrap |
| **`@archildata/ai-sdk` `createDiskTools`** | File tools given directly to agents |
| Persistent sandbox (optional) | Hosting the gateway itself 24/7 instead of a laptop/VPS |

Estimated usage for one full pipeline run: ~10–25 `exec` calls, < 50 MB storage.
- Tool calls: $0.05 / 1,000 → about **$0.001 per run**
- Storage: $0.20 / GiB-month → negligible
- Optional gateway in a 1 vCPU / 2 GiB sandbox: ~$0.095/h (~$9 for 4 days); **default: run the gateway locally**, which costs $0

Free-plan caps are hard caps with no overage: 5 disks (10 GB each), 1,000 serverless tool calls per month, 1 h sandbox compute per month, default-size exec only, no `network` option on exec, and a managed egress allowlist for sandboxes. They are acceptable for development if test disks are deleted (`doctor` must delete its test disk, or it uses one of the 5 slots). Check whether the hackathon's $100 credits move the account to the Developer plan **(verify)**. The gateway makes every external API call, so Lab code never needs outbound network access, except possibly a one-time `pip install` (see §12, Q1).

### 8.1 Verified Archil facts (docs.archil.com + npm, Dec 12, 2026)
| Topic | Fact |
|---|---|
| Packages | `disk@1.20.0` (`engines: node >= 22.19.0`), `@archildata/ai-sdk@0.0.37` (peer deps `ai@^7`, `disk@1.20.0`), install with `npm install ai disk @archildata/ai-sdk` |
| Client | `import * as archil from "disk"` (env `ARCHIL_API_KEY`, `ARCHIL_REGION`) or `new Archil({ apiKey, region })` |
| Disks | `const { disk } = await archil.createDisk({ name })`; `await archil.getDisk("dsk-…")` |
| Exec | `await disk.exec(command, options?)`; options include `stream`, `baseImage` (e.g. `"python:3.13"`), `imageId`, `vcpuCount`, `memSizeMib`, `network` (Developer+), and for streamed execs `cwd`, `env`, `timeoutSeconds`. Streamed: `const proc = await disk.exec(cmd, { stream: true }); const { stdout } = await proc.wait();` |
| Exec limits | 5 min per command (then `504 Exec timed out`); stdout/stderr capped at 4 MiB each; command ≤ 100 KiB; default 2 vCPU / 4096 MiB; working dir `/mnt/archil` |
| Exec regions | AWS only: `aws-us-east-1`, `aws-us-west-2`, `aws-eu-west-1`. On `gcp-us-central1`, exec returns "Exec is not enabled" |
| Files | `disk.putObject(key, string \| Uint8Array \| ArrayBuffer)` → `{ etag }`; `disk.getObject(key)` → `Uint8Array` (S3 endpoint) |
| Exec result | `{ exitCode, stdout, stderr, timing: { totalMs, queueMs, executeMs } }`. A blocking exec waits up to 4.5 min, then answers 202 with the exec ID; `timeoutSeconds` defaults to 300 |
| Exec egress | Unrestricted when `network` is omitted (Free plan included); `network` itself is Developer+ |
| Endpoints + auth | `https://control.green.<region>.aws.prod.archil.com` and `https://s3.green.<region>.aws.prod.archil.com`, `Authorization: Bearer <key>`. The SDK uses its own undici agent and ignores `HTTPS_PROXY` (see `scripts/dev/proxy.mjs` for proxied sandboxes) |
| AI SDK file tools | Paths are relative to the disk root; `list_files` returns entries like `/inputs/test.csv` |
| AI SDK tools | `createDiskTools(disk)` → `read_file`, `write_file`, `delete_file`, `list_files`, `glob`, `grep`, `run_bash` |
| Default exec image | Ubuntu 22.04 with Python 3.10.12, no pandas. Use `baseImage: "python:3.13"` (first use converts the image, ≈ 3–5 s) |
| Full run (D1, Dec 12) | `run` with `examples/survey.csv`: ≈ 4 min, 5–7 execs (+1 bootstrap), 8–13 verified refs, 5 charts, ≈ 130–165k tokens (≈ $0.01 with DeepSeek V4.1 Flash). Revision ≈ 25 s, 1 exec; memory question ≈ 4 s, 0 execs |
| Measured (Dec 12, `aws-us-east-1`) | `echo` ≈ 150–250 ms client round trip (server ≈ 45–120 ms); `pip install --target .pylib pandas matplotlib scipy python-docx openpyxl` ≈ 17 s, 51 MB; pandas + scipy + chart + DOCX script ≈ 9–12 s |

Other costs: **LLM** (the main cost; BYOK). **OpenAlex**: free key, $1/day budget at ≈ $0.001 per search. **Crossref**: free.

## 9. Why no vector DB / embeddings / Supermemory
- References are retrieved by OpenAlex's own search, so no local semantic search is needed.
- One Lab's memory files are small (KBs) and fit directly into context; `rg` covers keyword lookups.
- An extra memory service would add cost and setup steps and would hide the Archil disk, which is the point of the project.
- Future path: a SQLite + embeddings file **on the Lab disk** if Labs grow large.

## 10. Security
- Secrets live only in `~/.fuenzer-lab/.env` (600) or env vars; they never touch Lab disks or logs.
- One disk per Lab gives isolation; the Lab ID is resolved only from the server-side channel binding, never from user input.
- Join codes (`FZ-XXXX`) expire after 7 days and can be revoked with `/lab code reset`. With access control on (`mode: invite`), only admins may reset a join code or change a Lab's model, so a Lab whose join code is public (a demo Lab) cannot be locked or reconfigured by its members.
- **Access control** (`core/access.ts`, `config.access`). The instance is self-hosted and shared by the operator's classes: every Lab is an Archil disk on the operator's account and every run spends the operator's LLM credit. In the default `invite` mode, `/lab new` needs an admin (`platform:id`, shown by `/whoami`) or an invite code (`FZI-XXXXXX`, N uses, expiry; `fuenzer-lab access invite` or `/lab invite` by an admin). Invites are redeemed atomically and refunded if Lab creation fails. Limits: `maxLabs` per instance and `maxRunsPerLabPerDay` (time zone `Asia/Jakarta` by default; admin requests are neither limited nor counted, while `maxLabs` applies to admins too because it protects the Archil disk quota). When a non-admin adds the bot to a Telegram group, the bot explains the instance is private and leaves after `graceMinutes` (10) unless the group creates or joins a Lab; three wrong invite codes in an unlinked chat also make it leave. Discord: the bot leaves servers not in `discordGuilds` (when the list is set), and `doctor` warns while "Public Bot" is on. Slack apps are workspace-only unless distributed. `/lab join` stays open: a join code only reaches an existing Lab and creates no disk.
- Generated Python runs in Archil microVMs, not on the gateway host.
- Uploads: extension + size whitelist; filenames are sanitized (no path traversal).

## 11. Observability
- `runs/<runId>/trace.jsonl` holds the agent, tool, args digest, duration, token usage, and exit codes.
- `fuenzer-lab labs open <name>` prints the latest run summary and estimated cost.

## 12. Open questions (resolve in the Day-0 spike)
1. **Resolved.** The default image has Python 3.10 but no pandas. Use `baseImage: "python:3.13"` and run `pip install --target .pylib …` once per disk in `bootstrap.sh` (≈ 17 s, works on the Free plan because exec egress is unrestricted by default). Later optimization: a public image with the packages preinstalled.
2. **Resolved.** `disk.putObject(key, Uint8Array | string)` and `disk.getObject(key) → Uint8Array`.
3. **Resolved.** 5 minutes per command; a blocking call answers 202 after 4.5 min; output capped at 4 MiB per stream; command ≤ 100 KiB.
4. **Open.** Do the $100 hackathon credits switch the account to Developer-level limits?
5. **Resolved.** `ai@^7`, with `disk` pinned to `1.20.0`.


## 13. Installation and deployment

The gateway is a single long-running Node process on the developer's own VPS (or laptop). All heavy compute stays in Archil. Installation and service setup are **one interactive flow**; manual commands exist only as a fallback.

### 13.1 Two install methods, one destination

| Method | Command | Best for |
|---|---|---|
| **Quick try** | `npx fuenzer-lab` | A developer machine that already has Node (incl. Windows) |
| **VPS install** | `curl -fsSL https://raw.githubusercontent.com/Yogs4R/fuenzer-lab/main/install.sh \| bash` | A fresh Linux/macOS server |

Both end in the same wizard (`fuenzer-lab onboard`) and the same result: a permanent install and an optional background service.

### 13.2 `install.sh` (in the repo root, served from GitHub raw)
1. Detect the OS/arch; refuse to run as root unless `--allow-root` is passed (recommend a dedicated user).
2. Check Node ≥ 22.19. If missing or older, offer to install the latest Node 22 LTS (or newer LTS) user-locally via `fnm`; no sudo.
3. Set a user-level npm prefix (`~/.local`) if the global prefix is not writable, and add `~/.local/bin` to PATH in the shell rc.
4. `npm i -g fuenzer-lab@latest` (permanent path, not the npx cache).
5. `exec fuenzer-lab onboard </dev/tty` (keeps the wizard interactive under `curl | bash`).

Flags: `--version <x>`, `--skip-onboard`, `--uninstall`. Script size target: < 200 lines, `set -euo pipefail`, every step echoed.

### 13.3 Wizard: service step (end of `onboard`)
```
… (keys, provider, channels) → doctor runs automatically, all ✔
│
◆ How should Fuenzer Lab run?
│  ● Background service — pm2       (Linux/macOS/Windows, easy logs)
│  ○ Background service — systemd   (Linux only, lightest: no extra daemon)
│  ○ Foreground now                 (fuenzer-lab gateway)
│  ○ Later
│
◇ (if run via npx) Install fuenzer-lab permanently first?  Yes  → npm i -g (user prefix)
◇ Start on boot? (needs your sudo password once)            Yes
│
└ ✔ fuenzer-lab is online · service: systemd · RAM 68 MB
   Manage it with: fuenzer-lab status | logs | restart | stop
```

**Why the permanent install:** `npx` runs from a temporary cache. A service pointing there breaks when the cache is cleared, so the service always points at the global install's `dist/cli.js`.

### 13.4 Service backends (`src/service/`)

```ts
interface ServiceBackend {
  name: 'pm2' | 'systemd';
  available(): Promise<boolean>;
  install(opts: { cliPath: string; nodePath: string; bootStart: boolean }): Promise<void>;
  status(): Promise<{ running: boolean; pid?: number; memoryMB?: number; uptimeS?: number }>;
  logs(follow: boolean): Promise<void>;
  restart(): Promise<void>;
  stop(): Promise<void>;
  uninstall(): Promise<void>;
}
```
The chosen backend is saved in `config.json` (`"service": "systemd"`), and the wrapper commands dispatch to it.

**pm2 backend**
- Uses the `pm2` CLI on PATH (`npm i -g pm2`), not a dependency: pm2 is large and most users of `npx fuenzer-lab` never need it. `service install` says how to install it when it is missing.
- `pm2 start <cliPath> --name fuenzer-lab --interpreter <nodePath> --max-memory-restart 400M --kill-timeout 15000 --restart-delay 3000 -- gateway`, then `pm2 save`.
- Boot start: `pm2 startup -u <user> --hp <home>` (through `sudo env PATH=…` when not root).

**systemd backend** (Linux only)
- Writes `/etc/systemd/system/fuenzer-lab.service` (via `sudo tee`), then `systemctl daemon-reload && systemctl enable --now fuenzer-lab`:
```ini
[Unit]
Description=Fuenzer Lab gateway
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=<current user>
WorkingDirectory=/home/<user>/.fuenzer-lab
ExecStart=<nodePath> <cliPath> gateway
Restart=always
RestartSec=3
TimeoutStopSec=15
Environment=NODE_ENV=production
Environment=FZ_SERVICE=systemd
MemoryMax=400M

[Install]
WantedBy=multi-user.target
```
- Logs via `journalctl -u fuenzer-lab`; `fuenzer-lab logs` wraps it.
- No extra daemon, so it uses the least RAM of all options.

**Both:** `instances` = 1 always (two Telegram pollers would conflict); the service sets `FZ_SERVICE`, and `fuenzer-lab gateway` in the foreground refuses to start while the service runs. Secrets stay in `~/.fuenzer-lab/.env`, which the gateway reads itself; they are never written into unit or ecosystem files.

### 13.5 Wrapper commands
| Command | Does |
|---|---|
| `fuenzer-lab service install [--pm2\|--systemd]` | Run only the service step of the wizard |
| `fuenzer-lab status` | running/stopped, PID, RAM, uptime, enabled channels |
| `fuenzer-lab logs [-f]` | pm2 logs or journalctl |
| `fuenzer-lab restart` / `stop` | Service control (use after `onboard --channels-only`) |
| `fuenzer-lab update` | Git checkout: `git pull --ff-only`, `npm ci`, `npm run build`; npm install: `npm i -g fuenzer-lab@latest`. Then restart the service. CI/CD runs this over SSH |
| `fuenzer-lab service uninstall` | Remove the service (keeps config and Labs) |

### 13.6 VPS requirements
- Linux VPS (e.g. Ubuntu 22.04+); **1 vCPU / 1 GB RAM** is enough.
- **Node 22.19 or later** (installed by `install.sh` if missing).
- **No domain, public IP, or open inbound port**: Telegram long polling, Slack Socket Mode, and the Discord gateway are all outbound. The firewall can block everything inbound except SSH.
- Run as a non-root user; config/state live in `~/.fuenzer-lab/`.

### 13.7 Gateway requirements this implies
- Handle `SIGINT`/`SIGTERM`: stop adapters, wait for in-flight runs (≤ 10 s), close SQLite.
- Log to stdout/stderr only (pm2/journald capture it); never log secrets.
- A crash loses no Lab data: Lab state is on the Archil disk and `state.db` writes are synchronous.

### 13.8 Manual fallback (documented in README)
```bash
npm i -g fuenzer-lab && fuenzer-lab onboard   # choose "Later" at the service step
fuenzer-lab gateway                           # foreground
```

### 13.9 Continuous deploy

`.github/workflows/ci.yml` runs the checks on every push and pull request. On `main`, after they pass, a deploy job connects to the VPS over SSH with a dedicated key from the repository secrets and runs `fuenzer-lab update` (13.5), then fails if the service is not running. Nothing but the SSH key crosses GitHub; bot and API keys stay in `~/.fuenzer-lab/.env`. Setup: [DEPLOY.md](./DEPLOY.md).
