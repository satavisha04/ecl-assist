# ECL Assist – Technical Handoff (for a new Claude Code session)

Prepared: 2026-12-16. Project root on the user's PC: `C:\xampp\htdocs\ecl assist`

**Read this first:** This handoff separates what was **verified by reading the code/files** from what was only **planned or claimed** in earlier development. Nothing has been implemented or changed during the assessment session that produced this document — it was read-only. Treat the actual codebase and actual database as the source of truth, and re-verify anything marked UNVERIFIED before relying on it.

The existing `CLAUDE.md` in the project root is **out of date** (it says `server.js` talks to Firestore; it now talks to PostgreSQL). Trust this handoff + the code over `CLAUDE.md` until it is updated.

---

## 1. Project summary

ECL Assist (Emergency & Medical Support System) is a web app for Eastern Coalfields Limited (ECL) employees. ECL operates around Asansol / Paschim Bardhaman (West Bengal) and the Santhal Pargana / Dhanbad region (Jharkhand).

Intended core features:
1. Emergency Contacts directory
2. Hospital Locator (search/filter, nearest facility)
3. Medical Support information
4. Emergency Support (procedures)
5. Rule-based chatbot (emergency contacts, nearest hospital, injury claim procedure, safety protocols)
6. Admin authentication / authorization

Original stack: HTML/CSS/vanilla JS frontend; Node.js + Express backend; Firebase Firestore (data); Firebase Authentication; Firebase Custom Claims (`admin: true`) for admin; Firebase Hosting; Firebase Admin SDK.

**Constraint:** keep the frontend as plain HTML/CSS/JS — do not migrate to React or another framework.

## 2. Target architecture (the migration goal)

```
Frontend (HTML/CSS/JS)  →  Node.js + Express REST API  →  PostgreSQL (database: ecl_assist)
```
- Firebase **Authentication is kept** (at least initially); PostgreSQL holds all structured application data.
- Firebase and PostgreSQL may coexist during transition, but Firestore dependencies should eventually be removed for core data.

Planned PostgreSQL tables (from the original plan — **existence UNVERIFIED**):
`users` (linked to Firebase UID), `hospitals`, `emergency_contacts`, `incidents`, `medical_requests`, `hospital_visits`, `audit_logs`, with PKs/FKs/indexes, plus analytical views (incident summaries, hospital capacity). The user states these tables and views were created earlier, but **no schema/migration file exists in the project and the database has not been inspected yet.**

## 3. Verified file layout

```
ecl assist/
├── CLAUDE.md                 (outdated, see above)
├── package.json              (stray root package: only "pg" dependency)
├── node_modules/             (root – pg only)
├── ecl_backend/
│   ├── server.js             Express app, port 3000 (hard-coded)
│   ├── db.js                 pg Pool: user 'postgres', host 'localhost', db 'ecl_assist', port 5432 hard-coded; password from process.env.DB_PASSWORD
│   ├── script.js             byte-identical copy of ecl_frontend/script.js
│   ├── setAdminClaim.js      one-off: sets {admin:true} custom claim via firebase-admin for a hard-coded UID
│   ├── .env                  SECRET – keys: MONGODB_URI, DB_NAME, PORT, DB_PASSWORD (never print values)
│   ├── serviceAccountKey.json.json   SECRET – Firebase Admin service account (note double .json)
│   ├── .gitignore            ignores .env, serviceAccountKey.json, serviceAccountKey.json.json
│   ├── package.json          deps: bcryptjs, cors, dotenv, express ^5.1.0, firebase ^11, firebase-admin ^13, mongodb, pg
│   └── pglite-debug.log      empty stray file
└── ecl_frontend/
    ├── firebase.json / .firebaserc   Firebase Hosting, project hospitaldb-8af6e, publishes public/ only
    ├── chatbot.html          near-duplicate of public/chatbot.html (different hospital contact text)
    ├── script.js             fetch helpers (fetchHospitals, adminLogin, addHospital, adminLogout)
    ├── pglite-debug.log      empty stray file
    └── public/
        index.html, features.html, about.html, emergency.html, medical.html,
        login.html, admin.html, chatbot.html, 404.html, styles.css, assets/{hero1.jpg, logo.jpg}
```
- Not a git repository. No tests, no lint, no SQL files, no migration scripts.
- Express serves the whole `ecl_frontend/` folder statically, so pages are at `http://localhost:3000/public/<page>.html`.
- Run backend: `cd ecl_backend && npm start`.

## 4. Verified current implementation

### Backend (`ecl_backend/server.js`)
- Initializes the **client** `firebase` SDK server-side (Firestore + Auth). Firestore imports remain but are no longer used for hospitals.
- `GET /` → sends `ecl_frontend/homepage.html` — **file does not exist (broken)**.
- `POST /admin/login` → `signInWithEmailAndPassword` server-side, returns `{ success, token: <Firebase UID> }`.
- `GET /hospitals` → PostgreSQL: `SELECT id, name, address, total_beds, available_beds, created_at FROM hospitals ORDER BY id`.
- `POST /hospitals` → PostgreSQL insert (name, address, total_beds, available_beds = total_beds). Auth: `req.body.token === ADMIN_UID` (hard-coded constant).
- `DELETE /hospitals/:id` → PostgreSQL delete, 404 if not found. Auth: `req.query.token === ADMIN_UID`.
- All SQL uses parameterized queries ($1…). No input validation. No CORS configuration in use (cors is installed, not used). `dotenv` is loaded before `db.js` is required.

### Frontend pages
| Page | Data source | State |
|---|---|---|
| `medical.html` | `fetch('/hospitals')` → PostgreSQL | Works if DB has rows. Still initializes Firestore compat SDK (dead code). Renders with `innerHTML`. |
| `admin.html` | **Firestore directly** (modular SDK 9.22.2): `onSnapshot`/`addDoc`/`deleteDoc` on collection `hospitals` with fields `{name, location, beds}` | Not migrated. Only checks a user is signed in (not the admin claim). |
| `emergency.html` | **Firestore directly** (SDK 9.6.1): `getDocs(collection 'EmergencyContacts')`, fields `Name`, `Contact` | Not migrated. |
| `login.html` | Firebase Auth (modular 9.22.2); gets ID token, stores `adminToken` in localStorage, redirects to admin.html only if `claims.admin === true` | Works (client-side check). |
| `index.html` | loads `script.js` and calls `fetchHospitals()` | **Broken**: `public/script.js` does not exist (script.js is one level up) and the page has no `#hospital-list` element. `script.js` also reads `hospital.beds`, which the PG API doesn't return. |
| `chatbot.html` (×2) | hard-coded `knowledgeBase`, keyword `includes()` matching; embedded via iframe on several pages | Works, but the two copies give different "nearest hospital" contact details, and helpline numbers (1800-123-4567, 1800-765-4321) look like placeholders — **not verified real numbers**. |
| `features.html`, `about.html`, `404.html` | static | — |

Firebase web config (apiKey etc. for project `hospitaldb-8af6e`) is copy-pasted inline in server.js and several pages; SDK versions differ per page (9.6.1 / 9.22.0 compat / 9.22.2 modular). The web apiKey is public by design — not a secret — but the duplication is a maintenance problem.

## 5. Migration status (≈15–20%)

- **Migrated to PostgreSQL:** hospital read API (`GET /hospitals`) consumed by `medical.html`; hospital create/delete API endpoints exist but no working page uses them.
- **Still on Firestore:** admin hospital management (`admin.html`), emergency contacts (`emergency.html`).
- **Duplicated / inconsistent:** hospital data lives in BOTH Firestore (`hospitals`: name/location/beds) and PostgreSQL (`hospitals`: name/address/total_beds/available_beds). Hospitals added via the admin panel go to Firestore and never appear on `medical.html`. This is the most visible functional bug.
- **Not implemented at all:** users, incidents, medical_requests, hospital_visits, audit_logs APIs/pages; analytical views in use; search/filter; nearest-hospital lookup; emergency-contact API.
- **Unused dependencies:** `mongodb` (+ `MONGODB_URI` in .env), `bcryptjs`, `cors` (installed, unused), client `firebase` SDK in backend (removable once auth uses firebase-admin).

## 6. Known issues

Security (highest priority):
1. API admin auth is a static, non-expiring Firebase UID compared to a hard-coded `ADMIN_UID`. Replace with: frontend sends Firebase **ID token** in `Authorization: Bearer <token>`; backend verifies with `firebase-admin` `auth().verifyIdToken()` and requires `decoded.admin === true`. Remove `POST /admin/login` server-side password handling.
2. `admin.html` does not check the admin claim; Firestore write protection depends on Firestore security rules (not inspected).
3. XSS: all pages render DB values via `innerHTML` template strings → use `textContent`/DOM creation or escaping.
4. No backend input validation (empty names, negative beds, non-numeric ids).
5. Secrets in working tree (`.env`, service account key) — gitignored in `ecl_backend/.gitignore`; keep it that way if `git init` is run; never print or commit them.

Correctness/structure:
6. `GET /` points to non-existent `homepage.html`.
7. `db.js` hard-codes user/host/port (should come from env).
8. Duplicate `script.js` and `chatbot.html` copies; stray root `package.json`/`node_modules`; empty `pglite-debug.log` files.
9. `setAdminClaim.js` requires `./serviceAccountKey.json` (resolves to `.json.json` via Node's extension lookup — works, but rename the file to avoid confusion).
10. `CLAUDE.md` outdated.

## 7. Datasets (downloaded by the user, in `C:\Users\satav\Downloads`)

Inspected (read-only) on 2026-12-16. Sources are inferred from file contents unless stated — **the user has not yet confirmed sources**; do not label any data as "verified" in the UI.

ECL region used for filtering: West Bengal – Bardhaman/Paschim Bardhaman/Purba Bardhaman, Bankura, Purulia, Birbhum; Jharkhand – Dhanbad, Jamtara, Deoghar, Godda, Pakur, Dumka.

| File | Size / rows | Contents | ECL-region coverage | Decision |
|---|---|---|---|---|
| `hospital_directory.csv` | 10 MB, 30,273 rows, 48 cols | All-India hospital directory. Columns include Hospital_Name, Hospital_Category, Hospital_Care_Type, Discipline_Systems_of_Medicine, Address_Original_First_Line, State, District, Subdistrict, Pincode, Location_Coordinates ("lat, lon" string), Telephone, Mobile_Number, Emergency_Num, Ambulance_Phone_No, Bloodbank_Phone_No, Specialties, Facilities, Total_Num_Beds, Emergency_Services, Town, State_ID, District_ID. Missing values encoded as `"0"`. Column layout matches the National Health Profile hospital directory published on data.gov.in (inferred). | 286 rows (Bardhaman 117, Dhanbad 44, Bankura 35, Birbhum 31, Dumka 18, Deoghar 14, Godda 10, Purulia 10, Jamtara 5, Pakur 2). Only 50 have coordinates, 2 have telephone, **0** have beds/specialties/emergency info; all have pincode. | USE – primary hospital source. Convert `"0"` → NULL. |
| `geocode_health_centre.csv` | 21 MB, 200,438 rows | Geocoded public health facilities. Columns: State Name, District Name, Subdistrict Name, Facility Type (sub_cen, phc, chc, dis_h, s_t_h …), Facility Name, Facility Address, Latitude, Longitude, ActiveFlag_C, NOTIONAL_PHYSICAL, Location Type (Rural/Urban), Type Of Facility (Public), Nin_N. Missing = `NA`. Likely data.gov.in / NIN health facility geocodes (inferred). | 2,244 rows, all with coordinates (Bankura 658, Birbhum 564, Dumka 295, Godda 200, Deoghar 197, Dhanbad 181, Jamtara 149; types: sub_cen 1924, phc 226, chc 81, dis_h 9, s_t_h 4). **Bardhaman, Purulia, Pakur returned 0** – probably district-name spelling differences; investigate before concluding they're absent. | USE – for nearest-facility search. |
| `india-osm-places-and-facilities-geojson.zip` | 13 MB zip → health_facilities.geojson (42 MB), markets, places, schools | OpenStreetMap extract (© OpenStreetMap contributors, ODbL – attribution required). health_facilities: 134,377 Point features; properties: osm_id, osm_type, facility_type, amenity, healthcare, name, name_en, name_bn, operator. | ~2,346 points in bounding box lon 86.2–88.0, lat 23.0–25.3 (rough ECL-area box). | USE `health_facilities.geojson` only, to fill coordinate gaps / extra facilities. Ignore markets/places/schools. |
| `wib-hospitals-all.csv` | 96 KB, 463 rows | name, city, type, beds, rating, specialties, nabh, address, source (wibest.in) – scraped big-city hospital listing with ratings. | ~none relevant | SKIP – non-authoritative, no regional coverage. |
| `india-261214.osm.pbf` | 1.7 GB | Raw OSM India extract | — | SKIP – the GeoJSON zip already contains the extracted facilities. |

Data gaps to handle honestly: no dataset provides reliable bed counts, emergency services, or ambulance numbers for the region. ECL's own hospitals (e.g. ECL Central Hospital, Kalla, Asansol) may not appear under their ECL names. An official ECL list of hospitals/dispensaries would be the most valuable addition — ask the user if one exists. Store missing values as NULL and show "Not available" in the UI; never fabricate values.

## 8. Decisions and constraints

- Codebase and live DB are the source of truth; verify before modifying.
- Incremental changes; explain each change, give exact file paths; wait for user's test results before dependent steps. The user is a student developer who wants to understand the implementation.
- Parameterized SQL only; transactions for multi-statement operations; secrets only in env vars; never print `.env` values or the service account key.
- Keep Firebase Auth + custom claims for admin; move all application data to PostgreSQL; remove Firestore usage once each feature is migrated.
- No unnecessary features or dependencies; don't remove working functionality without reason.
- Don't fabricate test results or dataset provenance.

## 9. Next steps (prioritized)

1. **Inspect the real database** (not yet done). Run:
   - `pg_dump -U postgres -d ecl_assist --schema-only -f schema.sql` (full path to pg_dump may be needed, e.g. `C:\Program Files\PostgreSQL\<ver>\bin\pg_dump.exe`)
   - `psql -U postgres -d ecl_assist -c "SELECT relname, n_live_tup FROM pg_stat_user_tables ORDER BY 1;"`
   - list views: `\dv`. Compare against the planned schema in §2. Commit `schema.sql` (schema only) to the project as the baseline migration.
2. **Ask the user** what's in Firestore `hospitals` and `EmergencyContacts` (count; real vs test data) to decide whether to migrate or discard it.
3. **Secure the API**: firebase-admin `verifyIdToken` middleware + `admin` claim; frontend sends ID token as Bearer header; remove `ADMIN_UID` and server-side password login.
4. **Remove the hospital duplication**: rewrite `admin.html` to use the Express API (GET/POST/DELETE, plus PUT for edit); align field names (address vs location, beds).
5. **Hospital schema + dataset import**: extend/redesign `hospitals` (state, district, subdistrict, pincode, latitude, longitude, category, care_type, facility_type, phone fields, ownership, `source`, `source_record_id`, nullable beds); staging tables + a Node or SQL import script for the three USE datasets filtered to ECL districts; de-duplicate across sources; indexes on district and (lat, lon).
6. **Search & nearest API**: `GET /hospitals?district=&type=&q=` and `GET /hospitals/nearest?lat=&lon=&limit=` (Haversine in SQL; PostGIS only if justified). Update `medical.html` (and fix `index.html`) to use it.
7. **Emergency contacts** → PostgreSQL table + API + admin CRUD; update `emergency.html` and chatbot to read from API.
8. Incidents / medical_requests / hospital_visits / audit_logs workflows as required; analytical views.
9. Validation, safe DOM rendering, env-based db config, fix `GET /`, remove duplicates and unused deps (`mongodb`, client `firebase`), update `CLAUDE.md`, `git init` with secrets ignored.
10. End-to-end testing.
