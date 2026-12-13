# Demo video: script and checklist

Target: **≤ 3:00**, recorded **Mon Dec 14 by 21:00 WIB**, uploaded (unlisted or public) by **23:59**. Narration in English (the judges and the Archil team), chat messages in Bahasa Indonesia with English captions: that shows the product works for Indonesian students and still reads for everyone.

The story in one sentence: *a student group works across three chat apps, and one Archil disk keeps the whole team's research in one place.*

## 1. Prepare (the day before or 1 hour before)

**Accounts and bots**
- [ ] Gateway runs on the VPS as a service: `fuenzer-lab status` → running; `fuenzer-lab doctor --quick` all green.
- [ ] Bot names and avatars set (Telegram BotFather `/setuserpic`, Discord app icon, Slack app icon). Same name everywhere, e.g. "Fuenzer Lab".
- [ ] A fresh demo chat on each platform: Telegram group "Kelompok 3: Media Sosial & IPK", Discord server channel `#riset`, Slack channel `#kelompok-3`. Bot added to all three; the Telegram group has the bot as admin or privacy mode off.
- [ ] A fresh invite code for the Telegram demo user: `fuenzer-lab access invite --uses 1 --label demo`. Use a second Telegram account that is **not** an admin, so the invite flow is real.
- [ ] Free Archil disk slot: `fuenzer-lab labs list` (Free plan: 5 disks). Delete old test Labs.
- [ ] `examples/survey.csv` on the phone/desktop you record Telegram from.

**Warm-up run (do not record)**
- [ ] Run the exact Telegram request once on a throwaway Lab to check timing and output, then `fuenzer-lab labs delete <id>`. A full run takes ~3–6 min; you will speed it up in editing.

**Screen**
- [ ] 1920×1080, browser/app zoom 125–150 %, terminal font ≥ 18 pt, dark or light theme consistently.
- [ ] Do Not Disturb on; close other chats; hide bookmarks, email, and tabs with personal data.
- [ ] **Never show** `~/.fuenzer-lab/.env`, tokens, the GitHub secrets page, or `access list` with real user ids. In the wizard scene use a throwaway HOME (below) so no real key is on screen.
- [ ] Recorder: OBS (or the OS recorder) at 30 fps; record each scene as a separate clip.

## 2. Script

| Time | Scene | On screen | Voice-over |
|---|---|---|---|
| 0:00–0:12 | **Hook** | Fast cuts of a messy group chat ("siapa yang cari jurnal?", "datanya mana?"), then the Fuenzer Lab title card | "Group research is chaos: references in one chat, data in another, and AI chatbots that invent citations. This is Fuenzer Lab." |
| 0:12–0:35 | **Install** (terminal) | `npx fuenzer-lab` → wizard: pick providers, tick Telegram/Discord/Slack, service step → `fuenzer-lab doctor` all green (speed up 3×) | "It's open source and bring-your-own-key. One command sets it up on a laptop or a small server, checks every key, and runs as a service." |
| 0:35–1:25 | **Telegram**: start a Lab | 1) `/lab new "Media Sosial & IPK" FZI-XXXXXX` → "Lab siap" + join code. 2) Upload `survey.csv`. 3) `/ask cari 8 referensi sejak 2019 tentang media sosial, tidur, dan IPK mahasiswa, lalu analisis datanya dan tulis laporan`. 4) Live progress: Orchestrator → Researcher ‖ Analyst → Writer → Reviewer (speed up 4×). 5) Summary + DOCX + charts arrive; open the DOCX for 3 s (charts, APA references). | "Each group gets a Lab: its own Archil disk. The Researcher searches OpenAlex and verifies every DOI with Crossref. At the same time the Analyst writes Python and runs it inside Archil on the group's own data. The Writer drafts the report, and a Reviewer checks every number against the analysis output and every citation against its source." |
| 1:25–1:35 | **Honesty** (zoom) | Zoom on the reply lines "🔎 8 referensi terverifikasi DOI" and "🧐 Reviewer: … masalah diperbaiki" | "No invented references, no invented numbers." |
| 1:35–2:05 | **Discord**: continue | `/lab join FZ-XXXX` → "terhubung". `/ask revisi bagian pembahasan dalam bahasa Inggris dan tambahkan grafik per fakultas` → v2 DOCX arrives | "Another member is on Discord. One join code, and the same Lab continues here, with the same memory and files. Ask for a revision, get version two." |
| 2:05–2:20 | **Slack**: memory | `/lab join FZ-XXXX`, then `/ask apa saja yang sudah kita putuskan sejauh ini?` → answer from memory | "And on Slack, the Lab remembers what the group decided, because memory is just files on the disk." |
| 2:20–2:45 | **Archil** | Terminal: `fuenzer-lab labs pull <id>` then `tree -L 2 lab-<id>` showing `memory/`, `research/refs.json`, `analysis/scripts/`, `reports/v1 v2`; open `memory/decisions.md`; click one DOI from the report in the browser | "Everything lives on one Archil disk as plain files: memory, verified references, the analysis scripts, every report version. Archil stores it and runs the code; the gateway only thinks and talks." |
| 2:45–3:00 | **Outro** | Repo page + `npx fuenzer-lab` + "#ArchilHolidayHack" + GitHub URL | "Fuenzer Lab. Open source on GitHub. Built for the Archil Holiday Hackathon." |

### Exact messages (copy-paste)

```text
/lab new "Media Sosial & IPK" FZI-XXXXXX
/ask cari 8 referensi sejak 2019 tentang media sosial, tidur, dan IPK mahasiswa, lalu analisis datanya dan tulis laporan
/lab join FZ-XXXX
/ask revisi bagian pembahasan dalam bahasa Inggris dan tambahkan grafik per fakultas
/ask apa saja yang sudah kita putuskan sejauh ini?
```

English captions for them: "create a Lab", "find 8 references since 2019 on social media, sleep and student GPA, analyze the data and write the report", "join the Lab", "revise the discussion in English and add a chart by faculty", "what have we decided so far?".

### Wizard scene without real keys

```bash
export FZ_HOME=$(mktemp -d)      # a clean, throwaway config folder
npx fuenzer-lab                  # record the wizard; paste dummy keys or skip the key steps
```

Record `doctor` all green separately on the real server, cropped so no key is visible (doctor never prints keys).

## 3. If something goes wrong while recording

- **Slow run:** keep recording; cut or speed up the wait in editing. Never fake a result.
- **Error message in chat:** note the `ref` id, check `fuenzer-lab logs -n 50`, fix, and re-record the scene in a new Lab.
- **LLM provider down:** the backup model takes over (`llm.fallback`); if none is set, wait or switch the model with `onboard`.
- **Out of disk slots:** `fuenzer-lab labs delete <old-id>`.

## 4. Edit and publish

- [ ] Cut to ≤ 3:00; speed up waiting 3–4×; add a small "4× speed" label when sped up.
- [ ] Captions for every chat message (English) and for the voice-over.
- [ ] Quiet background music, voice clearly louder.
- [ ] Title: "Fuenzer Lab: a multi-agent research team for student groups (Archil Holiday Hackathon)".
- [ ] Description: one-paragraph pitch, the repo link, "Built with Archil disks and serverless exec", `#ArchilHolidayHack`.
- [ ] Visibility: **Public** or **Unlisted** (both are eligible); check the link in an incognito window.
- [ ] Put the link in the README (PLANNING D4) and in the X post.
