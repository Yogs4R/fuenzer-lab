# Fuenzer Lab — Planning

> Solo build. All times in **WIB (UTC+7)**.
> Hard deadline: X post live by **Tue Dec 15, 14:59 WIB** (Dec 14, 11:59 PM PT).
> **Internal deadline: Tue Dec 15, 12:00 WIB** (a 3-hour buffer).

---

## 1. Timeline at a glance

| Block | When (WIB) | Goal | Exit criterion |
|---|---|---|---|
| **D0** | Fri 11 Dec, 20:30 → 00:30 | Spike + skeleton | Python runs on an Archil disk; repo scaffolded |
| **D1** | Sat 12 Dec, 09:00 → 23:00 | Core engine + CLI `run` | `fuenzer-lab run "…" --data survey.csv` produces report.docx with real refs |
| **D2** | Sun 13 Dec, 09:00 → 23:00 | Onboarding + Telegram + Discord | Cross-platform continuation works (Telegram → Discord) |
| **D3** | Mon 14 Dec, 09:00 → 23:59 | Slack + polish + README + video | All 4 channels work; video recorded |
| **D4** | Tue 15 Dec, 07:00 → 12:00 | Ship | npm published, repo public, YouTube up, X post live |

Rule: **if a block runs > 2 h late, apply the cut list (§4) immediately.**

## 2. Detailed tasks

### D0 — Fri night: spike and skeleton (≈ 4 h)
- [x] Create an Archil API key; region: `aws-us-east-1`.
- [x] Join via the hackathon link (adds the $100 credits) and check whether the account moves to Developer limits (ARCHITECTURE §12, Q4). Credits confirmed Dec 12; plan limits still to verify.
- [x] Get a free OpenAlex API key; pick a Crossref `mailto`.
- [x] Check npm name availability: `npm view fuenzer-lab` (fallback `@fuenzer/lab`). Free as of Dec 12.
- [x] **Spike script** (`scripts/spike.ts`), answering ARCHITECTURE §12 (16/16 steps passed on Dec 12; results in ARCHITECTURE §8.1 and §12):
  - [x] `createDisk` → `exec("python3 -c 'import pandas, matplotlib, docx'", { baseImage: "python:3.13" })` (use an AWS region; exec is not available on GCP)
  - [x] If the import fails: `pip install --target /mnt/archil/.pylib pandas matplotlib scipy python-docx` → re-test. Works on the Free plan (exec egress is unrestricted when `network` is omitted): ≈ 17 s, 51 MB, once per disk
  - [x] Upload a Buffer to `inputs/test.csv` with `putObject`, read it back with `disk.getObject` (confirmed: `getObject` returns `Uint8Array`)
  - [x] Measure exec latency: ≈ 150–250 ms per call on the default image; `python:3.13` analysis with pandas + chart + DOCX ≈ 9–12 s
  - [x] `createDiskTools` + one `generateText` call with your chosen provider (OpenRouter; project default is now `deepseek/deepseek-v4.1-flash-1017` for both roles) (`ai@^7`, `disk@1.20.0`, `@archildata/ai-sdk@0.0.37`)
- [x] Scaffold: `package.json` (bin, type module, `engines.node >= 22.19`), `tsup`, `tsconfig`, eslint/prettier, folder layout from ARCHITECTURE §3.
- [x] Commit `examples/survey.csv` (120 synthetic rows: screen_time, social_media_hours, sleep_hours, gpa, faculty, gender).
- [x] Public GitHub repo created now (README + Apache-2.0 license), so history shows the work was done during the hackathon.

### D1 — Sat: core engine (≈ 12 h)
- [x] `config/schema.ts` + `store.ts` (read env first, then `~/.fuenzer-lab`)
- [x] `llm/providers.ts`: registry with the 13 providers; lazy imports; `fast`/`smart` model getters (tested with OpenRouter only)
- [x] `core/archil.ts`: wrapper (`createLabDisk`, `getLabDisk`, `exec` with timeout/retry, `putFile`, `getFile`)
- [x] `python/bootstrap.sh`, `render_docx.py`, `profile_data.py`
- [x] `tools/openalex.ts` (abstract reconstruction, ID+EN queries, year filter)
- [x] `tools/crossref.ts` (verify DOI → APA string + BibTeX entry)
- [x] `tools/exec.ts` (`run_python` with stdout/stderr truncation)
- [x] Agents + prompts: **Orchestrator**, **Researcher**, **Analyst**, **Writer**
- [x] Citation post-check (only `refs.json` keys allowed; reference list generated from `refs.json`)
- [x] `core/progress.ts`: event emitter → spinner (CLI) / message edit (chat)
- [x] `channels/cli.ts` + `cli/run.ts` (+ `labs list`)
- [x] ✅ **Milestone:** a full run on `examples/survey.csv` → `reports/v1/report.docx`, 8–10 verified refs, 3+ charts. Commit + push. Passed Dec 12: 8/8 verified refs, 5 charts, ≈ 4 min; revise → `reports/v2` and memory questions also work from the CLI.

### D2 — Sun: onboarding and first two chat channels (≈ 12 h)
- [x] `cli/onboard.ts`: full wizard from ARCHITECTURE §7.3 (select, multiselect, password, live validation spinners)
- [x] `cli/doctor.ts`: checks with ✔/✖ table; test disk created and deleted (`--quick` skips the disk; passed Dec 13)
- [x] `core/state.ts` (built-in `node:sqlite`: labs, bindings, join codes) + `core/labs.ts`
- [x] `core/router.ts`: `/lab new|join|status`, `/ask`, `/report`, `/refs`, `/files`, `/help`, mention = ask
- [x] `channels/telegram.ts` (grammY: commands, document upload, edit progress, sendDocument)
- [x] `channels/discord.ts` (slash command registration, attachments, deferred replies + edits)
- [x] `cli/gateway.ts`: start the enabled channels; graceful shutdown
- [x] Memory updates after each task (`facts.md`, `decisions.md`, `conversation.jsonl`)
- [x] "revise" intent: the Writer edits an existing report → `reports/v2`
- [x] Per-role LLM providers: fast and smart can each use a different provider and key (`llm.fast` / `llm.smart`, `FZ_LLM_SMART_*`); old config migrated.
- [x] Tests (`npm test`): state, router with a fake chat (Telegram → Discord join, upload, ask, busy lock), citations, upload names.
- [x] ✅ **Milestone:** create a Lab in Telegram, upload a CSV, get the report → `/lab join` in Discord → "revise section 2 in English" → v2 delivered. Passed Dec 13 on the VPS: one Lab linked from Telegram, Discord and Slack; v2 report with 5 charts delivered in Telegram and Discord. Fixed on the way: Discord file uploads (undici dispatcher clash), `.env` reload after onboarding, Fireworks model ID, a notice when analysis is asked for without data.

### D3 — Mon: Slack, polish, docs, video (≈ 15 h)
- [x] `channels/slack.ts` (Bolt Socket Mode, slash commands, `files.uploadV2`), written in D2; `/lab join` tested live on the VPS Dec 13
- [x] **Access control (P0 before sharing the bot):** invite codes for `/lab new`, admins via `/whoami`, `maxLabs`, runs per Lab per day, the bot leaves Telegram groups that do not create/join a Lab within 10 min, Discord server allowlist + Public Bot warning, `fuenzer-lab access` CLI. Done Dec 13.
- [x] LLM fallback: when a provider fails (5xx, rate limit, retired model) retry the step on a configured backup provider/model; wizard + `doctor` support. Verified live Dec 13 (unknown model on OpenRouter → DeepSeek backup).
- [x] **Optional (P2), only after Slack and the LLM fallback work:** `/lab model <preset>` so chat users can pick a model per Lab from an operator-approved list in `config.json` (e.g. `hemat`, `kuat`; each checked by `doctor`). The choice is stored in `lab.json` on the Lab disk, so it applies on every platform; `/lab status` shows it. Users never see or enter keys. ≈ 1–2 h
- [x] Reviewer agent (P1): number check against `stats.json` + one fast-model pass over citations and claims + one Writer fix pass; verified live Dec 13 (caught a wrong r, a causal claim and an overstated citation).
- [x] `cli/labs.ts`: `list`, `pull`, `delete` (pull/delete never exec; a disk already gone is not an error). Test Labs f4a865 and 286dc2 deleted Dec 13.
- [x] Error UX: friendly messages for missing keys, rate limits, exec failures (`core/errors.ts`; chat gets a short message, the gateway log gets the full error under a ref id)
- [x] README (see §5), architecture diagram (`docs/img/architecture.svg` + PNG), `.env.example`, LICENSE (Apache-2.0)
- [x] `npm publish --dry-run`; test `npx` from a clean folder/user. Dry run passes Dec 13 (31 files, 161 kB; the name `fuenzer-lab` is free); v0.1.0 published Dec 13 via Auto Release; `npx fuenzer-lab` and `curl … install.sh | bash` tested from npm in a clean HOME.
- [x] Graceful shutdown (SIGINT/SIGTERM) in the gateway (P0)
- [x] **P1, start only after Slack works:** service step in the wizard + `src/service/` (pm2 CLI, systemd unit), wrapper commands `status/logs/restart/stop/update` (ARCHITECTURE §13.3–13.5). pm2 lifecycle tested in a container Dec 13; systemd tested on the VPS Dec 13.
- [x] CI/CD (`.github/workflows/ci.yml`): typecheck, lint, format, tests, build and `npm pack --dry-run` on every push/PR; on `main` a deploy job SSHes to the VPS and runs `fuenzer-lab update` (skipped until the `VPS_*` secrets are set; guide in [DEPLOY.md](./DEPLOY.md)).
- [x] **P1:** `install.sh` (Node check/install via fnm, user npm prefix, `npm i -g`, launch wizard). Tested Dec 13 in a clean HOME without Node (fnm → Node 22.24 → package from a local tarball → `doctor`), plus `--uninstall` and the root guard; the npm path is tested after the v0.1.0 release.
- [x] Deploy the gateway to the VPS with the new flow (or manually if P1 was cut); confirm the bots survive a restart and a VPS reboot. Done Dec 13: systemd service, access control (admin + invite), GitHub Actions SSH deploy, reboot test all passed; test Lab 992ed4 deleted.
- [x] Record the demo video (script in §6) by **21:00**, using the VPS-hosted gateway; edit + upload as unlisted by **23:59**

### Landing page `lab.fuenzer.web.id` (P2, added Dec 13; never at the expense of the video)
Design: one-page mockup from Stitch (`code.html`, Tailwind, light/dark, EN/ID toggle). Code lives in `site/` in this repo (open source), deployed separately from the gateway.
- [x] Import the mockup into `site/`: compiled Tailwind instead of the CDN script, embedded base64 images extracted to `site/assets/` (WebP/PNG), no external image hosts
- [x] Fix content: real Telegram screenshot (the mockup links to an external placeholder), live GitHub star count or none (no hard-coded number), footer links to Security / Code of conduct / npm instead of non-existent Privacy and Terms pages, the footer logo, the `doctor` screenshot cropped to the passing run
- [x] EN/ID toggle that translates all copy, not only headings
- [x] SEO and sharing: title/description, Open Graph image, favicon from the logo
- [x] Serve `install.sh` at `https://lab.fuenzer.web.id/install.sh` (copied from the repo root at deploy time, so it never drifts)
- [x] `ci.yml` ignores `site/**` so page edits never restart the VPS gateway
- [x] Deploy `site/` on Cloudflare Pages (Git integration, root `site`, see docs/DEPLOY.md §3) + custom domain `lab.fuenzer.web.id` (maintainer, dashboard)
- [x] Real Telegram screenshot
- [x] Privacy policy (`/privacy`) and terms of service (`/tos`) pages, EN/ID; provider logos in the BYOM section
- [x] Link the page from the README
- [ ] GitHub repo "website" field (maintainer); [x] demo video: set `data-youtube-id` on `#demo-video` in `site/src/index.html` once the YouTube link exists

### D4 — Tue morning: ship (by 12:00)
- [x] Tag `v0.1.0` (`npm version 0.1.0`, push with tags): `auto-release.yml` runs CI, publishes to npm (needs the `NPM_TOKEN` secret) and writes the GitHub release notes from Conventional Commits ([RELEASING.md](./RELEASING.md))
- [x] YouTube link in the README
- [ ] X post (template in §7), tagging @archildata + #ArchilHolidayHack, with repo + video links
- [ ] Verify all 4 eligibility items in an incognito window

## 3. Definition of done (submission)
- [x] `npx fuenzer-lab` → onboarding → `doctor` all green on a clean machine (Windows 11 laptop, Node 24.22, Dec 13: Archil exec, Fireworks tool call, OpenAlex, Crossref all ✔)
- [x] Works on CLI, Telegram, Discord, Slack
- [x] Demo report: every citation is a verified DOI; charts embedded in DOCX
- [x] README states exactly how Archil is used (disks, `disk.exec`, `createDiskTools`)
- [ ] Public repo · public/unlisted YouTube video · X post live

## 4. Cut list (apply in this order if behind)
1. Reviewer agent → move to the roadmap
1b. One-flow deploy → keep pm2 only (drop systemd), then drop `install.sh`, then fall back to the manual commands in ARCHITECTURE §13.8
2. `labs pull/delete` → keep only `labs list`
3. PDF output → DOCX + MD only (already the default)
4. Report versioning → overwrite `reports/latest/`
5. Slack slash commands → mention-only on Slack
6. Provider list → keep OpenRouter, Gemini, OpenAI, Anthropic, and custom OpenAI-compatible (the custom option still covers Fireworks, AI/ML API, Groq, etc. via base URL)

7. Landing page (`lab.fuenzer.web.id`) → keep the README as the only page. Cut this **first** if the video or the release is at risk.

**Never cut:** Archil disk memory, `disk.exec` analysis, DOI verification, the cross-platform demo, the video.

## 5. README outline
1. Banner + one-line pitch + demo GIF/video link
2. **Quick start:** `npx fuenzer-lab` (try it) · `curl -fsSL https://raw.githubusercontent.com/Yogs4R/fuenzer-lab/main/install.sh | bash` (VPS, ends with a running pm2/systemd service)
3. What it does (Researcher / Analyst / Writer, shared Lab memory)
4. **How Fuenzer Lab uses Archil** (disk per Lab, `disk.exec`, `createDiskTools`, file layout screenshot)
5. Architecture diagram
6. Supported LLM providers + channels
7. Commands (CLI + chat)
8. Cost notes (BYOK; Archil ≈ $0.001 per run)
9. Limitations + academic-integrity note
10. Roadmap, license, Fuenzer ecosystem link

## 6. Demo video script (≤ 3 min)
Full script, copy-paste messages and recording checklist: [DEMO.md](./DEMO.md). Outline:

| Time | Scene |
|---|---|
| 0:00–0:15 | Hook: "Group research is chaos. Meet Fuenzer Lab." Logo + one line |
| 0:15–0:40 | Terminal: `npx fuenzer-lab` → wizard (provider select, channel checkboxes) → `doctor` all green |
| 0:40–1:30 | **Telegram:** `/lab new`, upload `survey.csv`, ask a question → live progress (Researcher ‖ Analyst) → DOCX + charts arrive |
| 1:30–2:05 | **Discord:** `/lab join FZ-XXXX` → "revise section 2 in English, add a chart by faculty" → v2 arrives |
| 2:05–2:25 | **Slack** quick ask: "what have we decided so far?" → answer from memory |
| 2:25–2:45 | **Archil view:** the Lab disk file tree (`memory/`, `research/refs.json`, `analysis/scripts/`) + one DOI clicked to prove it is real |
| 2:45–3:00 | Outro: open source, BYOK, link to repo, #ArchilHolidayHack |

Tips: record each scene separately; pre-warm the disk so exec latency doesn't stall the video; speed up waiting segments 2–4×.

## 7. X post template
```
I built Fuenzer Lab for the #ArchilHolidayHack with @archildata 🎄

A multi-agent research team for student groups:
🔎 finds DOI-verified references (OpenAlex + Crossref)
📊 runs Python on your data inside Archil
📝 writes the report (DOCX + charts)
💬 one shared Lab memory across Telegram, Discord, Slack & CLI

npx fuenzer-lab

Repo: <github link>
Demo: https://youtu.be/X4VYfMaLSBE
```

## 8. Budget tracking
| Item | Budget | Notes |
|---|---|---|
| Archil | ≤ $5 of $100 credits | Delete test disks in `doctor`; reuse the demo Lab |
| LLM | ≤ $5 | DeepSeek V4.1 Flash via OpenRouter for every role (`deepseek/deepseek-v4.1-flash-1017`) |
| OpenAlex | $0 | Free key, $1/day |
| Crossref | $0 | Polite pool with `mailto` |
| Hosting | $0 extra | Gateway runs on your existing VPS with pm2 or systemd (Node ≥ 22.19) |

## 9. Daily check-in questions
1. Did today's milestone pass end-to-end (not just unit pieces)?
2. Is anything from the cut list now needed?
3. Is the repo pushed, with a meaningful commit history?
