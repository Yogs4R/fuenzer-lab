# Fuenzer Lab — Architecture

> Companion to [PRD.md](./PRD.md). Items marked **(verify)** depend on Archil API details that must be confirmed against https://docs.archil.com during the Day-0 spike.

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
| Language/runtime | **TypeScript on Node ≥ 20 (official and only supported runtime)** | Archil's official SDKs (`disk`, `@archildata/ai-sdk`) are JS; best bot libraries; native `npx` distribution. Heavy work runs in Archil, so Node's footprint is acceptable (~60–120 MB idle). Bun is not a target for the hackathon. |
| Agent framework | **Vercel AI SDK** (`ai`) | Native Archil integration via `createDiskTools`; tool calling, multi-step loops, and many provider packages. Pin the `ai` version that `@archildata/ai-sdk` supports **(verify)**. |
| CLI | `commander` + `@clack/prompts` + `picocolors` | Subcommands + interactive select / multiselect / password / spinner |
| Telegram | `grammY` | Light, typed, long-polling (no public URL needed) |
| Discord | `discord.js` v14 | Slash commands, attachments, message edits |
| Slack | `@slack/bolt` (Socket Mode) | No public URL needed |
| Local state | `better-sqlite3` | Channel ↔ Lab bindings, join codes (tiny, embedded) |
| Validation | `zod` | Config, tool inputs, agent outputs |
| Build | `tsup` → single ESM bundle, `bin: fuenzer-lab` | Fast `npx` start |
| Python (inside Archil) | pandas, matplotlib, scipy, python-docx | Analysis, charts, report rendering |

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
│  │  ├─ types.ts          # Channel interface, IncomingMessage, OutgoingMessage
│  │  ├─ telegram.ts
│  │  ├─ discord.ts
│  │  ├─ slack.ts
│  │  └─ cli.ts            # terminal as a channel (used by `run`)
│  ├─ core/
│  │  ├─ router.ts         # commands → handlers
│  │  ├─ labs.ts           # Lab Manager (create/join/bind, disk lifecycle)
│  │  ├─ archil.ts         # thin wrapper over Archil SDK (+ retries, timeouts)
│  │  ├─ progress.ts       # progress events → message edits / spinners
│  │  └─ state.ts          # SQLite bindings
│  ├─ agents/
│  │  ├─ orchestrator.ts
│  │  ├─ researcher.ts
│  │  ├─ analyst.ts
│  │  ├─ writer.ts
│  │  ├─ reviewer.ts
│  │  └─ prompts/*.md
│  ├─ tools/
│  │  ├─ openalex.ts
│  │  ├─ crossref.ts
│  │  ├─ exec.ts           # run_python / run_bash on the Lab disk
│  │  └─ files.ts          # read/write/list (wraps createDiskTools)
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
├─ docs/architecture.png
├─ install.sh              # curl | bash installer (§13.2)
├─ PRD.md  ARCHITECTURE.md  PLANNING.md  README.md
└─ package.json
```

## 4. Channel abstraction

```ts
interface IncomingMessage {
  platform: 'cli' | 'telegram' | 'discord' | 'slack';
  channelId: string;          // chat/group/channel id
  userId: string; userName: string;
  text: string;
  command?: { name: string; args: string };
  files: { name: string; mime: string; size: number; fetch(): Promise<Buffer> }[];
  replyToBot: boolean;
}

interface Channel {
  start(onMessage: (m: IncomingMessage) => Promise<void>): Promise<void>;
  reply(channelId: string, text: string): Promise<MessageHandle>;
  edit(handle: MessageHandle, text: string): Promise<void>;   // live progress
  sendFile(channelId: string, file: { name: string; data: Buffer }): Promise<void>;
  stop(): Promise<void>;
}
```

All four adapters implement `Channel`; everything above this line is platform-agnostic. Platform limits (message length, edit rate) are handled inside each adapter, e.g. progress edits throttled to 1 per 1.5 s.

## 5. Lab = one Archil disk

### 5.1 Lifecycle
1. `/lab new "<title>"` → `archil.createDisk({ name: "lab-<shortid>" })` → run `python/bootstrap.sh` via `disk.exec` → write `lab.json` → bind the current channel in SQLite → return a **join code** (e.g. `FZ-7K3Q`).
2. `/lab join FZ-7K3Q` on another platform/channel → binds that channel to the same Lab.
3. Every message in a bound channel resolves to `labId → disk` via SQLite, then `archil.getDisk(diskId)`.

### 5.2 Disk layout (`/mnt/archil/`)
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
  scripts/NN_<name>.py       # every script the Analyst ran (reproducible)
  charts/*.png
  stats.json
reports/
  v1/report.md  v1/report.docx
runs/<runId>/
  plan.json  trace.jsonl
.pylib/                      # pip --target fallback (if needed)
```

Plain files make the memory **human-readable, inspectable in the demo, and portable** (any S3 tool can read them, see Archil's data-ownership docs).

### 5.3 Writing uploaded files to the disk
Preferred: the SDK's object/put API **(verify)**. Fallback: stream the file with `disk.exec` (base64 chunks into `inputs/`). Files are capped at 20 MB.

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
                                   Reviewer (P1) ──► one fix pass
              ▼
          Orchestrator updates memory/*.md, posts summary + files
```

| Agent | Model tier | Tools | Step cap |
|---|---|---|---|
| Orchestrator | fast | `read_file`, `write_file` | 6 |
| Researcher | fast | `openalex_search`, `crossref_verify`, `write_file` | 15 |
| Analyst | smart | `list_files`, `read_file`, `write_file`, `run_python` | 20 |
| Writer | smart | `read_file`, `write_file`, `run_python` (render) | 10 |
| Reviewer | fast | `read_file` | 4 |

Each agent is an AI SDK `generateText` loop with its own system prompt (`agents/prompts/*.md`) and a `stopWhen` step cap. File tools come from `createDiskTools(disk)`, restricted to the Lab disk.

### 6.1 Tools
- **`openalex_search({ query, from_year?, lang?, limit })`** → `GET https://api.openalex.org/works?search=…&filter=from_publication_date:…&select=id,doi,title,publication_year,authorships,primary_location,cited_by_count,abstract_inverted_index&api_key=…`. The abstract is rebuilt from the inverted index. Queries are run in both Indonesian and English.
- **`crossref_verify({ doi })`** → `GET https://api.crossref.org/works/{doi}` with a `mailto` param (polite pool). It returns the canonical metadata used for the APA/BibTeX output. References whose DOI fails verification are dropped (or kept as "unverified" only when the user explicitly asks).
- **`run_python({ script_name, code, timeout_s })`** → writes `analysis/scripts/<name>.py`, then `disk.exec("cd /mnt/archil && PYTHONPATH=.pylib python3 analysis/scripts/<name>.py")`. It returns `{ exitCode, stdout (truncated 8 KB), stderr (truncated 4 KB) }`. The Analyst retries with the stderr up to 3×.
- **File tools** → `createDiskTools(disk)` (read/write/list on the Lab disk).

### 6.2 Anti-hallucination rules
- The Writer receives `refs.json` and may cite **only** those keys; a post-check regex rejects unknown citation keys.
- Numbers in the report must come from `stats.json`; the Reviewer flags mismatches.
- The report footer states it is an AI-assisted draft.

## 7. Configuration and onboarding

### 7.1 Files (`~/.fuenzer-lab/`, mode 700)
```
.env           # secrets only, chmod 600
config.json    # non-secret settings
state.db       # channel ↔ lab bindings, join codes
```

### 7.2 `config.json` (zod-validated)
```json
{
  "llm": {
    "provider": "openrouter",
    "fastModel": "google/gemini-2.5-flash",
    "smartModel": "anthropic/claude-sonnet-4.5",
    "baseUrl": null
  },
  "archil": { "region": "aws-us-east-1" },
  "research": { "openalexEmail": "you@example.com", "defaultFromYear": 2019, "maxRefs": 10 },
  "channels": { "telegram": true, "discord": true, "slack": true },
  "report": { "language": "id", "citationStyle": "apa7", "formats": ["md", "docx"] }
}
```
Model IDs are examples; onboarding fetches or suggests current IDs per provider.

### 7.3 Onboarding wizard (`npx fuenzer-lab` / `fuenzer-lab onboard`)
```
◆ Welcome to Fuenzer Lab
│
◇ Archil API key ············ (password)   → validated: list disks
◇ Archil region ············· (select)     aws-us-east-1 / aws-us-west-2 / aws-eu-west-1 / gcp-us-central1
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

Provider packages are loaded lazily so the `npx` cold start stays fast. Package versions must match the pinned `ai` major **(verify)**. The models chosen must support tool calling; `doctor` checks this.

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

Free-plan caps (5 disks, 1,000 tool calls, 1 h sandbox, sandbox egress allowlist) are acceptable for development. Check whether the hackathon's $100 credits lift them **(verify)**. Because only the gateway calls external APIs, the egress allowlist is not a problem.

Other costs: **LLM** (the main cost; BYOK). **OpenAlex**: free key, $1/day budget at ≈ $0.001 per search. **Crossref**: free.

## 9. Why no vector DB / embeddings / Supermemory
- References are retrieved by OpenAlex's own search, so no local semantic search is needed.
- One Lab's memory files are small (KBs) and fit directly into context; `rg` covers keyword lookups.
- An extra memory service would add cost and setup steps and would hide the Archil disk, which is the point of the project.
- Future path: a SQLite + embeddings file **on the Lab disk** if Labs grow large.

## 10. Security
- Secrets live only in `~/.fuenzer-lab/.env` (600) or env vars; they never touch Lab disks or logs.
- One disk per Lab gives isolation; the Lab ID is resolved only from the server-side channel binding, never from user input.
- Join codes are 6 characters, expire after 7 days, and can be revoked with `/lab code reset`.
- Generated Python runs in Archil microVMs, not on the gateway host.
- Uploads: extension + size whitelist; filenames are sanitized (no path traversal).

## 11. Observability
- `runs/<runId>/trace.jsonl` holds the agent, tool, args digest, duration, token usage, and exit codes.
- `fuenzer-lab labs open <name>` prints the latest run summary and estimated cost.

## 12. Open questions (resolve in the Day-0 spike)
1. Does the default `disk.exec` image include Python 3 + pandas/matplotlib? If not, does the `pip install --target` fallback work under the Free egress allowlist?
2. What is the exact SDK call for uploading a Buffer to a disk path?
3. What is the max `disk.exec` duration (the CI example suggests ~5 min)?
4. Do the $100 hackathon credits switch the account to Developer-level limits?
5. Which `ai` major does `@archildata/ai-sdk` require?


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
2. Check Node ≥ 20. If missing, offer to install Node 22 LTS user-locally via `fnm`; no sudo.
3. Set a user-level npm prefix (`~/.local`) if the global prefix is not writable, and add `~/.local/bin` to PATH in the shell rc.
4. `npm i -g fuenzer-lab@latest` (permanent path, not the npx cache).
5. If `better-sqlite3` has no prebuilt binary, print the exact command for `build-essential` + `python3`.
6. `exec fuenzer-lab onboard </dev/tty` (keeps the wizard interactive under `curl | bash`).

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
- Uses pm2's **programmatic API** (`pm2` as a dependency), so no global pm2 install is needed.
- `pm2.start({ name: 'fuenzer-lab', script: <cliPath>, args: 'gateway', exec_mode: 'fork', instances: 1, max_memory_restart: '300M', kill_timeout: 10000, restart_delay: 3000 })` → `pm2.dump()` (= `pm2 save`).
- Boot start: run `pm2 startup` and execute the sudo line it prints, with inherited stdio so the user types their own password.
- Also writes `ecosystem.config.cjs` to `~/.fuenzer-lab/` for manual use.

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
TimeoutStopSec=10
Environment=NODE_ENV=production
MemoryMax=300M

[Install]
WantedBy=multi-user.target
```
- Logs via `journalctl -u fuenzer-lab`; `fuenzer-lab logs` wraps it.
- No extra daemon, so it uses the least RAM of all options.

**Both:** `instances` = 1 always (two Telegram pollers would conflict). Secrets stay in `~/.fuenzer-lab/.env`, which the gateway reads itself; they are never written into unit or ecosystem files.

### 13.5 Wrapper commands
| Command | Does |
|---|---|
| `fuenzer-lab service install [--pm2\|--systemd]` | Run only the service step of the wizard |
| `fuenzer-lab status` | running/stopped, PID, RAM, uptime, enabled channels |
| `fuenzer-lab logs [-f]` | pm2 logs or journalctl |
| `fuenzer-lab restart` / `stop` | Service control (use after `onboard --channels-only`) |
| `fuenzer-lab update` | `npm i -g fuenzer-lab@latest` then restart |
| `fuenzer-lab service uninstall` | Remove the service (keeps config and Labs) |

### 13.6 VPS requirements
- Linux VPS (e.g. Ubuntu 22.04+); **1 vCPU / 1 GB RAM** is enough.
- **Node 20 or 22 LTS** (installed by `install.sh` if missing).
- `build-essential` + `python3` only if `better-sqlite3` must compile.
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
