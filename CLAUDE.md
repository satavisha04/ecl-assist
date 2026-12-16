# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Last checked against the code and the live database: 2026-12-16. `ECL_Assist_Handoff.md` holds the longer roadmap and dataset notes; where it disagrees with this file, this file is newer.

## Project overview

ECL Assist is a web app for Eastern Coalfields Limited employees (Asansol / Paschim Bardhaman region and neighbouring Jharkhand districts): emergency contacts, hospital information, a rule-based chatbot, and an admin panel for hospitals.

All application data is in PostgreSQL. Firebase is used only for admin sign-in; nothing reads Firestore any more.

```
HTML/CSS/vanilla JS  ->  Express REST API  ->  PostgreSQL (ecl_assist)
Firebase Auth (browser) -> ID token with `admin` claim -> checked by the API
```

Constraints: keep the frontend plain HTML/CSS/JS (no framework, no build step); parameterized SQL only; keep Firebase Auth; never invent bed counts, phone numbers or other medical data (store NULL, show "Not available").

Git remote: private GitHub repo `satavisha04/ecl-assist`, branch `main`. `PROJECT_TASKS.md` tracks tasks; each one is tested, committed and pushed before the next starts. There is no linter.

## Layout

- `ecl_backend/` - Express API: `server.js` (starts the server), `app.js` (`createApp()`, all routes), `auth.js` (admin check), `validation.js`, `regions.js` (districts and facility types), `db.js` (loads `.env`, pg `Pool`), `migrations/`, `scripts/` (migrate, backup, import), `test/`, `schema.sql` (generated, do not edit), `setAdminClaim.js` (one-off: sets `{admin: true}` on a hard-coded UID).
- `ecl_frontend/public/` - the site. `js/api.js` is the shared helper (`window.ECL`); `js/firebase.js` is the only Firebase setup; each data page has its own module in `js/`.
- `ecl_frontend/chatbot.html` only redirects to `public/chatbot.html`. `ecl_frontend/script.js` and `ecl_backend/script.js` are dead code for the old API.
- Root `package.json` / `node_modules` - stray install containing only `pg`; the backend has its own copy.

## Running

```
cd ecl_backend
npm start        # node server.js, PORT from .env or 3000
npm test         # all tests
node --test --test-name-pattern="invalid input" test/hospitals.test.js   # one test
npm run migrate  # apply new migrations/*.sql
npm run backup   # full dump into backups/ (not in Git)
npm run schema   # regenerate schema.sql
node scripts/import-hospitals.js <dataset folder> [--dry-run]
```

PostgreSQL 18 must be running on localhost:5432. Settings are listed in `.env.example`; only `DB_PASSWORD` is required. `DB_NAME` in `.env` is left over from MongoDB and is not used; the PostgreSQL override is `PG_DATABASE`.

Tests create and drop a separate `ecl_assist_test` database from `schema.sql`, so keep that file current. They never write to `ecl_assist`.

Express mounts the whole `ecl_frontend/` folder at the site root, so **pages live under `/public/`**: `http://localhost:3000/public/index.html`. `/` redirects there; `/index.html` is a 404.

Firebase Hosting (`firebase deploy` from `ecl_frontend/`, project `hospitaldb-8af6e`) publishes only `public/`, at the root, with no API, so data pages show an error there.

Under XAMPP's Apache the pages are at `http://localhost/ecl assist/`. `js/api.js` sees port 80/443 and calls the API on port 3000 of the same host, which CORS allows (`CORS_ORIGINS`). Express must be running either way.

## API (`app.js`)

| Route | Behaviour | Auth |
|---|---|---|
| `GET /hospitals` | `{items, total}`; `q`, `district`, `type` (comma list), `limit`, `offset` | none; `listed=false` (hidden rows) needs admin |
| `GET /hospitals/nearest` | `{items}` with `distance_km`; `lat`, `lon`, `type`, `district`, `limit` | none |
| `POST /hospitals`, `PUT`/`DELETE /hospitals/:id` | create, replace, delete | admin |
| `GET /emergency-contacts` | `{items, total}`, verified first; `q`, `limit`, `offset` | none; `listed=false` needs admin |
| `POST /emergency-contacts`, `PUT`/`DELETE /emergency-contacts/:id` | create, replace, delete | admin |

Admin routes need `Authorization: Bearer <Firebase ID token>`. `auth.js` verifies it with `firebase-admin` (project id only, no service account key) and requires `admin === true`: 401 for a missing or bad token, 403 for a non-admin. Sign-in happens in the browser through Firebase; the server never handles passwords.

Editable columns are listed in `EDITABLE` and `CONTACT_EDITABLE` in `app.js`; a new one also needs `validation.js` and the field list in `js/admin.js`. `PUT` replaces every editable field. Validation failures return 400 with a `fields` object.

**Original records are protected:** `PUT` and `DELETE` answer 409 for ids up to `PROTECTED_HOSPITAL_MAX_ID` (460, covering the 459 original rows). Do not lift this until the project owner has verified those rows and their replacement.

`pg` returns `bigint` ids and `count(*)` as strings.

## Frontend conventions

- Build DOM with `ECL.el()`, which inserts text as text. Do not put data into `innerHTML`.
- The district and facility type lists exist in both `regions.js` and `js/api.js`; keep them the same.
- Show missing values as "Not available" (`ECL.orMissing`) and unverified data as unverified.
- `js/chatbot-intents.js` holds the chatbot's topic rules (first match wins, urgent topics first) and is unit tested. Answers are in `js/chatbot.js`.
- 112 is written directly into the emergency page and chatbot so it shows even when the API is down. Keep that.

## Database

Tables: `users` (unique `firebase_uid`), `hospitals`, `emergency_contacts`, `incidents`, `medical_requests`, `hospital_visits`, `audit_logs`. Views: `hospital_capacity`, `incident_summary`, `incident_location_summary`. Status, role, severity and priority columns have CHECK constraints; see `schema.sql` for allowed values. Foreign keys are `ON DELETE SET NULL`. There are no triggers, so `hospitals.updated_at` is not maintained automatically.

`hospitals` holds about 5,000 rows. `source` says where each came from:

| `source` | Rows | Notes |
|---|---|---|
| `wib-hospitals-all.csv` | 459 | The original rows (ids up to 460): scraped big-city hospitals, none in the ECL region. `is_listed = false`, protected. |
| `geocode_health_centre.csv` | 3,834 | government facilities, with coordinates |
| `hospital_directory.csv` | 286 | addresses; 123 have coordinates |
| `openstreetmap` | 419 | district is an estimate and can be wrong near borders; ODbL attribution is required on pages that show it |
| `firestore` | 2 | Kalla and Sanctoria (ECL); no coordinates, so they never appear in nearest results |
| `admin` | - | added in the admin panel |

No regional row has bed counts and nothing is verified yet. NULL means unknown. `emergency_contacts` is seeded by migration 002: only 112 is verified. The other tables are empty and unused.

Schema changes go in a new numbered file in `migrations/`. Back up first, and rehearse on a restored copy.

After migrating, run `npm run schema`; the tests build their database from it.

## Things that bite

- Header, nav, footer and the chatbot toggle are still copy-pasted into every page, including the unverified footer phone number 0341-2526000.
- `mongodb`, `bcryptjs` and the client `firebase` package are installed in the backend but unused.

## Secrets

`ecl_backend/.env` (database password, legacy MongoDB URI) and `ecl_backend/serviceAccountKey.json.json` (Firebase Admin key) are live credentials. Never print, quote or commit them. The root `.gitignore` covers both, plus database backups. The Firebase web `apiKey` in the pages is public by design.

The project sits inside XAMPP's `htdocs`. The root `.htaccess` lets Apache serve only `ecl_frontend/` and answers 403 for everything else; `ecl_backend/.htaccess` is a second layer. Keep both. Its `RewriteBase` contains the folder name, so update it if the folder is renamed.
