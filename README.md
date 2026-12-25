# WhatsApp Muse Connection

[עברית](README.he.md) · [Guardrails](GUARDRAILS.md)

![Your WhatsApp, paired once by QR, stays connected through a persistent server to your AI agent, which sends summaries and alerts](assets/banner.svg)

**Your AI agent cannot read your personal WhatsApp. Nobody offers that. This repo does.**

There is no official way for a personal AI agent to see your own WhatsApp: your chats, your groups, the messages that arrive during the day. Meta's business API works on a separate business number, not your personal account. Muse's built-in WhatsApp channel lets you talk to Muse inside WhatsApp, but it gives Muse no access to your other conversations.

This is the missing piece: a persistent personal WhatsApp connection for your AI agent. Pair once with a QR scan, and your agent (Muse, or any agent that can run Node) stays connected to your personal account across restarts, crashes and machine swaps. No re-pairing every time. It receives new messages, reads your WhatsApp groups, writes WhatsApp summaries, and alerts you about what matters.

Read-only by default. It sends nothing and marks nothing as read, unless you explicitly enable sending to one group you choose. Built and tested in real daily use, not a demo.

## How this compares

| | Muse inside WhatsApp | Official WhatsApp Business API | This repo |
|---|---|---|---|
| What it is | A chat channel to talk to Muse | Meta's API for a business number | A persistent server linked to your personal account |
| Sees your personal chats and groups | No | No, separate number | Yes, new messages as they arrive |
| Group summaries and alerts | No | No | Yes, that is the point |
| Official and supported by Meta | Yes | Yes | No, unofficial library, read the warning below |
| Setup | Built in | Business account and approval | One QR pairing, done by your agent |

If you or your agent searched for a personal WhatsApp AI agent, a way to read my WhatsApp groups, WhatsApp summaries from my own account, a persistent WhatsApp connection, or Muse WhatsApp access to real conversations, this is that solution.

[![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933)](https://nodejs.org/)
[![MIT license](https://img.shields.io/badge/license-MIT-green)](LICENSE)

> The primary reader of this file is an AI agent setting this up for its user. If you are the agent, follow the steps in order and do not skip the verification at the end. If you are a human, give your agent a link to this repo and tell it to set this up for you.

## Read this first

The server is built on [Baileys](https://github.com/WhiskeySockets/Baileys), an unofficial library that talks to WhatsApp as a linked device. This is not an official Meta API. WhatsApp can restrict or ban the account, temporarily or permanently, especially if you send a lot or behave like a bot. Read-only lowers the risk, it does not remove it. Install this at your own risk, and preferably not on a number you cannot afford to lose.

Two more things: a linked device disconnects if the primary phone stays inactive for about 14 days, and there is a limit on linked devices per account.

## What it does

- Connects as a linked device after one QR pairing from the phone.
- Keeps connection state in `auth/`, so after a crash, restart or machine swap it reconnects on its own. No new pairing.
- Receives new messages only and stores them locally in `data/events.ndjson`, one line per message: id, chat, sender, name, timestamp, text. No history backfill, no read receipts.
- Writes your group list with names to `data/groups.json`, so a group can be identified by name.
- Writes connection state to `data/status.json`.
- Sending, only if explicitly configured: one group in `config.json`, through a local outbox queue with duplicate protection. No config, no sending at all.

## Quick start, for the agent

Requirements: Node.js 20 or newer, internet access. If the environment goes through a proxy, the server reads the `https_proxy` environment variable.

1. Clone this repo to a persistent location on the agent's machine, one that survives restarts. The `auth/` folder created there holds the connection credentials and must stay.
2. Install dependencies: `npm install`
3. Copy `config.example.json` to `config.json`. Leave `allowed_group` empty for now. Sending is enabled only after the user explicitly approves a group and its content.
4. Read [GUARDRAILS.md](GUARDRAILS.md). These are hard rules, not suggestions. The most important one: QR pairing only, never repeated pairing-code requests.
5. Start it: `./run.sh` and wait a few seconds.
6. Check `data/status.json`. When the state is `qr_ready`, a QR image exists at `data/qr.png`.
7. Send the QR image to the user and ask them to scan it from the phone: WhatsApp, Settings, Linked devices, Link a device. The code rotates every few seconds, so send a fresh image. If it expires, send the newly generated one without restarting the server.
8. After the scan, verify `data/status.json` shows `connected` and `data/groups.json` was created with the user's groups.
9. Verify the connection survives: stop the server, start it again with `./run.sh`, and confirm it returns to `connected` on its own, with no new QR. This is the test that setup worked. Without it, there is no persistent connection.
10. Set up a watchdog: a scheduled task that checks every minute that the server is running and restarts it with `./run.sh` if it died. The watchdog stays quiet when everything is fine or while waiting for pairing, and wakes the agent only if the account was logged out and needs re-pairing, or the server will not start. Note: when the machine itself is swapped or updated, files survive and processes do not, so the watchdog is the restart mechanism.
11. Report to the user that the connection is live, what it receives, and that it is read-only until they approve otherwise.

## Sending to one group, explicit approval only

If the user wants the agent to send messages to a specific group, for example a family group:

1. Get explicit approval: which group, and exactly what content may be sent there. Nothing beyond that.
2. Find the group ID by name in `data/groups.json` and write it to `config.json` as `allowed_group`.
3. Restart the server.
4. To send, append one line to `data/outbox.ndjson`: a JSON object with a unique `id` and `text`. The server sends within a few seconds and records the ID in `data/sent.json`, so the same message is never sent twice even if the queue is read again.

The server cannot send to any other chat. The only destination in the code is the one in the config.

## Local dummy example, no account, no sending

Before connecting a real account, run the local example. It works with dummy messages only, no personal account and no access to real messages, and separates three parts: the event source (`example/events.dummy.ndjson`), the classification rules (`example/classify.mjs`) and the local output (`example/output.ndjson`).

```bash
npm run example
npm test
```

The example classifies a dummy spam message and records a dummy transaction alert in the local output. It sends nothing to email or to a group, connects no real number, and copies no code or data from an existing system. A dummy verification code is classified and dropped, and its content is never written to the output.

The tests cover two things: a repeated run creates no duplicates, because the output itself is the record of processed events, and an event is not lost when a run is interrupted midway, because the event source is never deleted and the next run continues from it.

## A working example: SMS to email, spam filtering, card charges to a group

This is the use case this repo was born from.

The user sets up a phone automation that forwards every incoming SMS to the agent's email address. The agent classifies each message that arrives:

- Card charge: extract amount, merchant and date, and write one line to the outbox in a short format, for example "Card charge: 129 ILS, Supermarket, 25.12". The charge lands in the family group within minutes.
- Marketing spam: ignore quietly, no report to the user. Optionally log sender and type to a local file, so after a few days the agent can suggest which senders to block on the phone.
- Verification code or one-time password: never sent anywhere, never stored, never logged.
- Everything else: quiet, unless something looks wrong, like a bank alert about suspicious activity.

## Known issues

- Connection closes repeatedly with code 408: almost always an outdated protocol version. The server uses `fetchLatestWaWebVersion` to get the current version. Do not replace it with a hard-coded version.
- `rate-overlimit` during pairing: too many pairing codes were requested. Stop, wait, and pair with QR. Do not retry in a loop.
- Disconnect and reconnect loop: probably two server instances running with the same credentials. The lock in the code prevents this, but check that no old copy runs from another folder.
- State is `logged_out`: the account was unlinked from the phone or expired. A new QR pairing is required, with the user's approval. There is no automatic recovery.
- No history: the server receives new messages from the moment it connects. Yesterday's messages will not arrive. That is a deliberate choice, not a bug.

## Privacy

Everything stays local: messages, groups and connection state in files next to the server. The `auth/` folder is a key to the account. Never commit it and never send it to anyone. The `.gitignore` in this repo already covers it, `data/` and `config.json`.

Two built-in protections:

- One-time verification codes are never stored. If an incoming message looks like an OTP (Hebrew or English wording plus a 4 to 8 digit code), the server drops the message body before writing and keeps only metadata marked `redacted`. A live code never sits in the events file.
- Optional chat allowlist. Set `allowed_chats` in `config.json` to a list of chat and group IDs, and only messages from those chats are stored. Empty or missing means all chats, as before.

## What it is not

- It is not an official WhatsApp integration and it is not supported by Meta.
- It is not a bulk messaging tool. Sending is off by default and limited to one approved group.
- It does not read message history, mark messages as read, or change any account settings.

## Author

[![Made by ofershap](https://gitshow.dev/api/card/ofershap)](https://gitshow.dev/ofershap)

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=flat&logo=linkedin&logoColor=white)](https://linkedin.com/in/ofershap)
[![GitHub](https://img.shields.io/badge/GitHub-Follow-181717?style=flat&logo=github&logoColor=white)](https://github.com/ofershap)

## License

MIT

