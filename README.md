# Hospice Emanuel · Visit Reporting Assistant

A Romanian-language hackathon demo for recording a visit by voice, chat or form. Staff can resume a draft, check the administrative details and confirm it. Reports show active confirmed visits and time by team member and period.

**Use fictional data only.** Everyone with the demo password shares the same fictional account and records. Keep patient details, clinical notes and real register numbers out of the app, including the microphone and chat.

## Run locally

Use Node.js 24 and npm. From this folder, run the following commands on a fresh checkout.

```sh
npm ci
cp .env.example .env.local
npm run db:local
```

Set `DEMO_PASSWORD` in `.env.local` to a random password of 16–128 characters. For chat and voice, set `OPENAI_API_KEY` to a server-side key with access to `gpt-6-luna` and `gpt-live-1.1`. Leave the key blank for a manual walkthrough. Restart the server after changing either value.

Run `npm run dev` and open [localhost:3000](http://localhost:3000). Allow microphone access for calls. Sign out under **Ajutor → Deconectare**.

The Cloudflare Worker uses a local D1 database. The first read populates it with fictional visits and drafts. The database ID in the checked-in configuration is a placeholder. No Cloudflare login or remote database is needed for local use.

## Try a visit

1. Open **Ciorne** and choose the sample home visit starting at 14:00 with Eduard and Andrei. On a fresh database this is today's draft.
2. Open the assistant. It greets you with the draft already in context. Type or say “Am terminat la trei după-amiază.” Correct it with “De fapt, am terminat la 14:45.” Check that the duration changes from 60 to 45 minutes. You can also enter the times directly.
3. End the call and wait for **Ciornă salvată**. Check **Rapoarte** for the visit date. The draft stays out of the totals.
4. Reopen the draft, review the details and use a fictional register number and the two manual acknowledgements to simulate completion of the separate paperwork. Press **Confirmă vizita**.
5. Check **Vizite** and **Rapoarte** again. The visit counts once overall and appears for each participant. A confirmed correction replaces the original.

## How it works

TanStack Start loads the workspace through TanStack Query. Server functions validate changes and check the D1 revision to prevent stale saves. Other tabs refresh on focus. If a conflict appears, preserve any unsaved edits before reloading.

When you send a message or start a call, the app shares the current page, structured filters and the open record’s administrative details with OpenAI. The screen context excludes manual review, free-text search and other records. A draft opened from **Azi** is the active draft. Switching to another screen updates context for the next message or spoken turn.

Chat and voice share a set of validated actions. The assistant can navigate and update an open draft through UI SDK. Manual review and confirmation are hidden from those actions. The app sends chat context and relevant tool results to OpenAI. Calls use browser WebRTC. The app keeps the conversation in tab memory and stores visit records in D1.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

Tests simulate provider responses and audio devices. A real call requires microphone permission and model access.
