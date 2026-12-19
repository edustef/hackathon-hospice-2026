# Hospice Emanuel · Visit Reporting Assistant

A Romanian-language hackathon demo for recording a visit by voice, chat or form. Staff can resume a draft, check the administrative details and confirm it. Reports show active confirmed visits and time by team member and period.

**Use fictional data only.** Everyone with the demo password can switch between fictional profiles. This is a shared demonstration with no individual credentials. Keep real patient details, medical records and register numbers out of the app, including the microphone and chat. This demo is separate from official documentation.

## Run locally

Use Node.js 24 and npm. From this folder, run the following commands on a fresh checkout.

```sh
npm ci
cp .env.example .env.local
npm run db:local
```

Set `DEMO_PASSWORD` in `.env.local` to a random password of 16–128 characters. For chat and voice, set `OPENAI_API_KEY` to a server-side key with access to `gpt-6-luna` and `gpt-live-1.1`. Leave the key blank for a manual walkthrough. Restart the server after changing either value.

Run `npm run dev` and open [localhost:3000](http://localhost:3000). Allow microphone access for calls. Sign out under **Ajutor → Deconectare**.

The Cloudflare Worker uses a local D1 database. Run `npm run db:local` again after pulling new migrations. D1 holds the procedure catalog, role requirements and two administrative prompts per code. The first read populates fictional visits and drafts. The database ID in the checked-in configuration is a placeholder. No Cloudflare login or remote database is needed for local use.

## Reset the local demo

After applying the migrations, run `npm run db:reseed` to clear all local visits and drafts across demo profiles, including archived and deleted visits. Save a backup first if you need those records. Reload the app to create fresh examples dated relative to today in Romania. The patient and procedure tables stay intact.

## Try a visit

1. Open **Ciorne** as Eduard. Choose V105 and say “De fapt, am început la 14:15.” The home visit ends at 15:45. Chat and voice can fill the date, team, start, patient, locality, procedure codes, blood pressure, pulse, oxygen saturation and notes.
2. Select HC48. Use **Adaugă procedură** to add HC50. Answer a prompt and press **Adaugă** to append it to the editable notes. Use fictional administrative details only.
3. End the call. The draft stays out of reports until you acknowledge the separate paperwork and press **Confirmă vizita**. Multiple procedures count as one 90-minute visit.
4. Open the two **De verificat** examples. V106 lacks a doctor for HC40. V107 lacks a physiotherapist for HC61. Check the actual team or correct the procedure. The form and server block confirmation until every selected procedure matches at least one participant. These demo rules and short labels are for rehearsal only.
5. Click the initials at the top right and choose **Schimbă contul demo**. Switching saves pending edits and opens a fresh conversation. Each profile sees its own drafts and the team's confirmed visits.

A visit may end at 16:00. Try a start of 14:31 to see a late finish, or 12:30 on V105 to see a conflict with Eduard’s existing visit. Drafts retain the times for review. Confirmation and restoration check each participant against active confirmed visits. Back-to-back visits are allowed.

### Try patient matching

Choose Ana and start a fresh draft. Try “Am fost singură la David Popescu, la domiciliu, de la 08:30 la 10:00.” Include the date. The fictional patient directory supplies the address in Sânmartin, Bihor. “Popescu” alone matches two patients and requires clarification. “Pacient X” is a separate example. The signed-in profile supplies the name for a solo visit.

## How it works

TanStack Start loads the workspace through TanStack Query. Server functions validate changes and check the D1 revision to prevent stale saves. Other tabs refresh on focus. If a conflict appears, preserve any unsaved edits before reloading.

When you send a message or start a call, the app shares the current page, structured filters and the open record’s administrative details with OpenAI. The screen context excludes manual review, free-text search and other records. A draft opened from **Azi** is the active draft. Switching to another screen updates context for the next message or spoken turn.

Chat and voice share a set of validated actions. The assistant can navigate and update an open draft through UI SDK. Manual review and confirmation are hidden from those actions. The app sends chat context and relevant tool results to OpenAI, which can include fictional patient details, measurements, notes and procedures. Calls use browser WebRTC. The app keeps the conversation in tab memory and stores visit records in D1.

## Checks

```sh
npm run typecheck
npm test
npm run build
```

Tests simulate provider responses and audio devices. A real call requires microphone permission and model access.
