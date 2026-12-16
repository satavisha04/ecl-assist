# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Last checked against the code and the live database: 2026-12-16. `ECL_Assist_Handoff.md` holds the longer roadmap and dataset notes; where it disagrees with this file, this file is newer.

## Project overview

ECL Assist is a web app for Eastern Coalfields Limited employees (Asansol / Paschim Bardhaman region and neighbouring Jharkhand districts): emergency contacts, hospital information, a rule-based chatbot, and an admin panel for hospitals.

It is **part-way through a migration from Firestore to PostgreSQL**. Target:

```
HTML/CSS/vanilla JS  ->  Express REST API  ->  PostgreSQL (ecl_assist)
                         Firebase Auth + `admin` custom claim for admin identity
```

Constraints: keep the frontend plain HTML/CSS/JS (no framework, no build step); parameterized SQL only; keep Firebase Auth; never invent bed counts, phone numbers or other medical data (store NULL, show "Not available").

This is not a git repository. There are no tests and no linter.

## Layout

- `ecl_backend/` - Express API: `server.js` (all routes), `db.js` (pg `Pool`), `schema.sql` (schema-only dump of the live database, the baseline), `setAdminClaim.js` (one-off: sets `{admin: true}` on a hard-coded UID).
- `ecl_frontend/public/` - the site, and the Firebase Hosting root.
- `ecl_frontend/chatbot.html`, `ecl_frontend/script.js` - loose files outside `public/`; reachable only through Express.
- Root `package.json` / `node_modules` - stray install containing only `pg`; the backend has its own copy.

## Running

```
cd ecl_backend
npm start        # node server.js, port 3000 hard-coded (PORT in .env is ignored)
```

PostgreSQL 18 must be running on localhost:5432. `db.js` hard-codes user `postgres`, host, port and database; only `DB_PASSWORD` comes from `.env`.

Express mounts the whole `ecl_frontend/` folder at the site root, so **pages live under `/public/`**: `http://localhost:3000/public/index.html`. `/index.html` is a 404, and so is `/` (its route sends a non-existent `homepage.html`).

Firebase Hosting (`firebase deploy` from `ecl_frontend/`, project `hospitaldb-8af6e`) publishes only `public/`, at the root, with no API. `medical.html` therefore cannot load hospitals there. Paths differ between the two hosts: `styles.css` refers to `../assets/hero1.jpg`, which works on Hosting but 404s under Express.

## API (`server.js`)

| Route | Behaviour | Auth |
|---|---|---|
| `GET /hospitals` | all rows from PostgreSQL, unpaginated | none |
| `POST /hospitals` | insert `name`, `address`, `beds` (sets `available_beds = total_beds`) | `body.token === ADMIN_UID` |
| `DELETE /hospitals/:id` | delete | `query.token === ADMIN_UID` |
| `POST /admin/login` | signs in with the client Firebase SDK, returns the UID as the "token" | - |

The `ADMIN_UID` check is a static identifier, not real authentication; it is due to be replaced by `firebase-admin` `verifyIdToken()` plus `decoded.admin === true`. There is no input validation. Firestore is imported and initialized here but no longer used. `pg` returns `bigint` ids and `count(*)` as strings.

## Which page uses which data source

| Page | Source |
|---|---|
| `medical.html` | `GET /hospitals` (PostgreSQL); its Firestore init is dead code |
| `admin.html` | **Firestore** `hospitals` (`name`, `location`, `beds`), directly from the browser; checks only that someone is signed in, not the claim |
| `emergency.html` | **Firestore** `EmergencyContacts` (`Name`, `Contact`), directly from the browser |
| `login.html` | Firebase Auth; checks the `admin` claim client-side; stores the ID token in `localStorage.adminToken`, which nothing reads |
| `index.html` | static, but loads a missing `public/script.js` and calls `fetchHospitals()`, so it throws a console error |
| `chatbot.html` | hard-coded `knowledgeBase`, keyword `includes()` matching; no API or LLM |

Consequence: **hospitals added or deleted in the admin panel never show up on `medical.html`.**

## Database

Tables: `users` (unique `firebase_uid`), `hospitals`, `emergency_contacts`, `incidents`, `medical_requests`, `hospital_visits`, `audit_logs`. Views: `hospital_capacity`, `incident_summary`, `incident_location_summary`. Status, role, severity and priority columns have CHECK constraints; see `schema.sql` for allowed values. Foreign keys are `ON DELETE SET NULL`. There are no triggers, so `hospitals.updated_at` is not maintained automatically.

Only `hospitals` has rows (459 on 2026-12-16), and the application uses no other table. Those rows match `wib-hospitals-all.csv`, a scraped listing of big-city hospitals: none are in the ECL region, none have a phone number, and `available_beds` is simply a copy of `total_beds`. Do not treat them as verified or as ECL hospitals.

`hospitals` has no district, pincode, coordinate or source columns, and its bed columns are `NOT NULL DEFAULT 0`, so "unknown" cannot currently be stored.

After changing the schema, regenerate `schema.sql` with `pg_dump --schema-only --no-owner --no-privileges`.

## Things that bite

- **No shared frontend code.** Header, nav, footer, chatbot toggle and `firebaseConfig` are copy-pasted per page, with three Firebase SDK versions (9.6.1, 9.22.0 compat, 9.22.2). A change to any of these must be repeated in every file.
- **Two chatbots.** `ecl_frontend/chatbot.html` and `ecl_frontend/public/chatbot.html` differ only in the "nearest hospital" answer. The site's iframes load the `public/` one.
- **Chatbot matching order.** The `hi` key matches inside words such as "which", so "which hospital is near me" returns the greeting.
- `ecl_backend/script.js` is an unused, byte-identical copy of `ecl_frontend/script.js`. Both read `hospital.beds`, which the API does not return.
- Pages render database values through `innerHTML` without escaping.
- `mongodb`, `bcryptjs` and `cors` are installed but unused.

## Secrets

`ecl_backend/.env` (database password, legacy MongoDB URI) and `ecl_backend/serviceAccountKey.json.json` (Firebase Admin key) are live credentials. Never print, quote or commit them. `ecl_backend/.gitignore` covers both; there is no root `.gitignore`. The Firebase web `apiKey` in the pages is public by design.

The project sits inside XAMPP's `htdocs`, whose Apache config serves that whole folder. **If Apache is started, both secret files become downloadable over HTTP.** Express does not expose them. Do not start Apache while the project is here.
