# FamSync

**Everything Your Family Needs, In Sync.**

A minimalist, intelligent, privacy-first shared digital family ecosystem built with React, TypeScript, Tailwind CSS, Express, and optional Firebase (Auth, Firestore, Storage) + server-side Google Gemini AI.

---

## Product Architecture

The **shared family calendar** is the default authenticated home screen. Every other module connects back to it:

| Module | What it does |
|---|---|
| **Calendar (Home)** | Month, week, day, and agenda views; member, personal & shared filters; private & busy-only event privacy; recurring events; conflict detection against timetables; birthdays & anniversaries; RSVP; customizable side widgets. |
| **Tasks** | Personal to-dos, parent/admin-assigned tasks with comments, and claimable shared household tasks. Due dates appear on the calendar. |
| **Timetable & Academics** | Weekly recurring school/college/work/coaching/gym schedules plus exams, assignments, holidays, and PTMs synced to the calendar. |
| **Memories** | Shared & private photo albums, **On This Day** automatic resurfacing, and auto-advancing trip slideshows. |
| **Connect & Safety** | Voluntary availability status with expected return time, permission-based location sharing (pause/stop anytime), pickup & help requests synced to the calendar, emergency info cards, emergency contacts, and SOS incident workflow. |
| **Finances & Subscriptions** | Monthly budgets, category breakdown bars, expenses/income with receipts, savings goals, bill due tracking, and recurring subscription manager with monthly/annual projections. |
| **Document Vault** | Categorized family records, search, expiry reminders, role-based access, access history audit log, and password reauthentication before opening sensitive files. |
| **Announcements & Polls** | Pinned household updates with read acknowledgements and expiration dates; family voting polls whose winning option converts directly into a calendar event. |
| **FamBee** | Permission-aware AI companion using server-side Gemini 2.5 Flash (with grounded local fallback). Always asks confirmation before creating events, tasks, or expenses. |
| **Settings** | Light / Dark / System theme (no flash), member management, invite code, granular privacy/permission toggles, notification preferences, JSON backup export, and password-reauthenticated **primary administrator transfer**. |

## Privacy & Security

- **Family isolation**: workspaces are isolated by `familyId` in both local storage and Firestore/Storage security rules (`firestore.rules`, `storage.rules`).
- **Role-based access**: `admin`, `adult`, and `child` roles control visibility of finances, vault documents, private events, and timetables.
- **No secret keys in frontend**: `GEMINI_API_KEY` is read strictly server-side (`server/geminiAssistant.js` & `vite.config.ts`).
- **Real password reauthentication**: sensitive vault documents and primary admin transfer require verifying your password (PBKDF2 SHA-256 locally or Firebase `reauthenticateWithCredential`). No fake biometrics are used.

## Web vs Native Mobile Capabilities

Some capabilities require a native iOS/Android wrapper (e.g., Capacitor, React Native, or Swift/Kotlin) and are **not** simulated as working in a plain web browser:

- **Background GPS tracking**: Web geolocation only updates while the page is open with explicit user permission.
- **SMS / Push / Email SOS dispatch**: SOS incidents and timestamps are recorded inside FamSync; external SMS/email/push requires configuring a provider (e.g., Twilio, FCM, Resend).
- **Automatic background audio/video recording**: Web only supports explicit, permission-prompted audio recording while the modal is open.
- **Face ID / Touch ID**: Web uses password reauthentication instead of fake biometrics.
- **Native home-screen widgets**: Customizable widgets are provided inside the web Calendar view.

## Run Locally

```bash
npm install
cp .env.example .env
# Optionally set GEMINI_API_KEY and VITE_FIREBASE_* variables in .env
npm run dev
```

To run the production Express API + static build together:

```bash
npm run build
npm start
```

Run tests:

```bash
npm test
```

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` — optional server-side Google Gemini API key (enables live AI responses).
- `PORT` — optional Express server port (default `3001`).
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` — optional Firebase project credentials. When unset, FamSync operates cleanly in Local + optional Express Workspace mode using PBKDF2-hashed accounts and IndexedDB file storage.

## Deploy

1. Push to GitHub and import into **Vercel** (frontend uses `npm run build` → `dist/`).
2. Deploy `firestore.rules` and `storage.rules` if using Firebase.
3. Host the Express API (`server/index.js`) with `GEMINI_API_KEY` configured in server environment variables (or wire `/api/assistant` as a Vercel Serverless Function).
