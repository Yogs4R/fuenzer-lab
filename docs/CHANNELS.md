# Setting up chat channels

Fuenzer Lab connects to Telegram, Discord, and Slack with **outbound connections only** (Telegram long polling, the Discord gateway, Slack Socket Mode). You do not need a domain, public IP, or open port.

Keep every token secret. Do not paste tokens into chats, issues, or commits. `fuenzer-lab onboard` stores them in `~/.fuenzer-lab/.env` (mode 600); you can also set the environment variables below.

| Platform | You need | Environment variables |
|---|---|---|
| Telegram | Bot token | `TELEGRAM_BOT_TOKEN` |
| Discord | Bot token + Application ID | `DISCORD_TOKEN`, `DISCORD_APP_ID` |
| Slack | Bot token (`xoxb-…`) + App-level token (`xapp-…`) | `SLACK_BOT_TOKEN`, `SLACK_APP_TOKEN` |

## Telegram (≈ 3 min)

1. In Telegram, open **@BotFather** and send `/newbot`.
2. Enter a display name (e.g. `Fuenzer Lab`) and a username that ends in `bot` (e.g. `fuenzer_lab_bot`). BotFather replies with the **bot token**.
3. Send `/setprivacy`, choose your bot, then **Disable**. With privacy on, the bot cannot see files uploaded to a group. If the bot is already in a group, remove it and add it again after this change.
4. Optional: send `/setcommands`, choose your bot, and paste:
   ```
   lab - Lab: new "Title" | join CODE | status
   ask - Ask the research team
   report - Get the latest report
   refs - List verified references
   files - List files in the Lab
   whoami - Your user id (for admins)
   help - Show help
   ```
   The gateway also sets this list itself when it starts.
5. Optional: `/setdescription` and `/setuserpic`.
6. Create a test group and add the bot.

If a token leaks, send `/revoke` to BotFather and use the new token.

## Discord (≈ 5 min)

1. Go to <https://discord.com/developers/applications> → **New Application** → name it `Fuenzer Lab`.
2. **General Information**: copy the **Application ID**.
3. **Bot**: click **Reset Token** and copy the **bot token** (it is shown only once).
   - Under **Privileged Gateway Intents**, turn on **Message Content Intent**. The bot needs it to read file uploads and messages that are not slash commands.
   - Turn off **Public Bot**, so only you can add it to servers (`doctor` warns while it is on). To be strict, also list your servers with `fuenzer-lab access guild add <serverId>`; the bot then leaves any other server.
4. **OAuth2 → URL Generator**:
   - Scopes: `bot`, `applications.commands`
   - Bot permissions: View Channels, Send Messages, Send Messages in Threads, Attach Files, Read Message History, Embed Links
5. Open the generated URL and add the bot to a test server.

Fuenzer Lab registers its slash commands (`/lab`, `/ask`, `/report`, `/refs`, `/files`, `/help`) when the gateway starts.

## Slack (≈ 5 min)

1. Go to <https://api.slack.com/apps> → **Create New App** → **From a manifest** → choose your workspace.
2. Paste [`examples/slack-app-manifest.yml`](../examples/slack-app-manifest.yml) and create the app. It enables Socket Mode, the slash commands, and the bot scopes.
3. **Basic Information → App-Level Tokens** → **Generate Token and Scopes**: name `socket`, add the scope `connections:write`, generate, and copy the **`xapp-…` token**.
4. **Install App** → **Install to Workspace** → allow, then copy the **Bot User OAuth Token (`xoxb-…`)**.
5. In Slack, invite the bot to a channel: `/invite @Fuenzer Lab`.

If `/lab` or another command name is already taken in your workspace, rename it in the manifest; mentioning the bot (`@Fuenzer Lab …`) always works.

## Check

```bash
fuenzer-lab doctor     # validates each enabled token
fuenzer-lab gateway    # starts all enabled channels in one process
```

Then in a chat: `/lab new "Social media & GPA"`, upload a CSV, and mention the bot with a question. In another platform, use `/lab join <code>` to continue the same Lab.

## Model choices for Labs (optional)

Add `llm.presets` to `~/.fuenzer-lab/config.json` (format in [ARCHITECTURE §7.2](./ARCHITECTURE.md)), run `fuenzer-lab doctor`, then `fuenzer-lab restart`. Groups pick one with `/lab model <name>`; every run of that Lab then uses it, on every platform. Each preset must use a provider you already have a key for.

## Access control (after the bots work)

Every Lab is an Archil disk on your account and every request uses your LLM key, so the instance is private by default:

1. Send `/whoami` to the bot on each platform and run `fuenzer-lab access admin add telegram:<id>` (and `discord:…`, `slack:…`). Restart the gateway.
2. Create an invite code per class: `fuenzer-lab access invite --uses 10 --days 14 --label "Kelas A"` (or `/lab invite 10 14 Kelas A` as an admin in a DM with the bot). New codes work without a restart.
3. Groups add the bot and send `/lab new "Judul" FZI-XXXXXX` within 10 minutes; otherwise the bot leaves the group. Other platforms join with `/lab join FZ-XXXX`.
4. `fuenzer-lab access list` shows codes and usage; `fuenzer-lab access set --max-labs 20 --runs-per-day 15` changes limits.

Slack: add the `/whoami` command from `examples/slack-app-manifest.yml` to your app (or mention the bot with `/whoami`).
