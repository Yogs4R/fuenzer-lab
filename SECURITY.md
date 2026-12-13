# Security Policy

Fuenzer Lab handles API keys, bot tokens, and student data, so we take security reports seriously.

## Supported versions

Security fixes go to the latest release on npm (`fuenzer-lab@latest`) and the `main` branch. Please update before reporting: `fuenzer-lab update`.

## Reporting a vulnerability

**Do not open a public issue.** Report privately through GitHub:

1. Go to the repository's **Security** tab → **Report a vulnerability** ([direct link](https://github.com/Yogs4R/fuenzer-lab/security/advisories/new)).
2. Describe the problem, the affected version, steps to reproduce, and the impact you expect.
3. Never include real API keys, bot tokens, or student data in the report; use placeholders.

You can expect a first reply within 3 days. We will keep you updated, agree on a disclosure date with you, and credit you in the release notes unless you prefer otherwise.

## Scope

In scope, for example:

- Leaking secrets from `~/.fuenzer-lab/.env` into logs, Lab disks, chat messages, generated reports, or the npm package.
- Bypassing access control: creating Labs without an admin or a valid invite code, exceeding the daily run limit, or reaching another group's Lab.
- Path traversal or unsafe file handling in uploads (`inputs/`) or `labs pull`.
- Making the gateway run code on the host instead of in Archil, or giving agents tools they should not have (`run_bash`, `delete_file`).
- Prompt injection (for example in an uploaded file or a paper abstract) that leads to one of the above.

Out of scope:

- Problems in Archil, an LLM provider, or a chat platform themselves (report them to that vendor).
- An operator's own configuration choices, such as `access.mode: "open"` or sharing their bot publicly.
- Wrong or weak content in an AI-generated draft without a security impact (open a normal issue).

## For operators

- Keep `~/.fuenzer-lab/.env` at mode 600 and never paste tokens into chats or issues.
- Use invite mode (the default), add yourself as an admin, and turn off **Public Bot** for Discord ([docs/CHANNELS.md](./docs/CHANNELS.md)).
- Run the gateway as a dedicated non-root user when you can, and keep it updated with `fuenzer-lab update`.
