# ECL Assist - project tasks

**Deadline:** working prototype by the afternoon of 2026-12-17.

**Rule:** each task is tested, committed and pushed before the next one starts. A commit cannot contain its own hash, so each task's hash is filled in by the commit that follows it.

Status values: `todo`, `in progress`, `blocked`, `done`.

## Needed for the prototype

| # | Task | Status | Tests | Commit | Pushed |
|---|---|---|---|---|---|
| 0 | Read-only audit, `schema.sql` baseline, `CLAUDE.md` rewrite | done | Routes checked with GET; schema has 7 tables and 3 views | `0c88a8f` | yes |
| 1 | Protect secrets, root `.gitignore`, database backup, Git setup | done | 13 app URLs load and 19 sensitive URLs return 403 on a temporary Apache; backup readable, 459 hospital rows; no secret values in staged files | `0c88a8f` | yes |
| 2 | Secure API: Firebase ID token + `admin` claim, validation, remove password login and `ADMIN_UID` | done | 8 automated API tests pass on a throwaway database (auth, forged tokens, CRUD, validation, protected records); live server still returns 459 rows. Real admin login confirmed by the owner in task 7 | `1e0b65e` | yes |
| 3 | One hospital source: `admin.html` on the API, safe rendering, fix `/`, home page script and hero image, API access from Apache | done | 10 API tests pass; browser checks: list loads through Apache and Express, simulated admin can add, edit and delete, HTML in names stays inert, signed-out visitors are sent to login. Real admin login confirmed by the owner in task 7 | `8fb4efa` | yes |
| 4 | Hospital data: additive schema changes, import regional data next to the existing rows | done | Backup restored to a copy and used to rehearse; real import added 4,541 regional facilities; the 459 originals are unchanged (hash check) and hidden from public view; second import adds nothing; 11 API tests and browser checks pass | `997ee1b` | yes |
| 5 | Hospital search, filter and nearest facility | done | 13 API tests pass, including distances, hidden rows and bad input; browser checks: filters, show more, simulated location at Asansol, declined location, phone layout; nearest query takes 0.1 s on 5,000 rows | `27da7a2` | yes |
| 6 | Emergency contacts in PostgreSQL; chatbot uses live data; fix chatbot matching | done | 16 tests pass; browser checks: emergency page, contacts admin panel (simulated admin), chatbot by place, district and location, declined location, HTML input, and API switched off (112 still shown) | `67892ca` | yes |
| 7 | End-to-end test of the prototype | done | Owner confirmed on 2026-12-17: real admin login, add, edit, delete, bed validation, protected records, nearest search, logout. 17 automated tests pass; 31 changed files reviewed; no secrets in files or Git history; 459 originals match the first backup | pending | pending |

## After the prototype

| # | Task | Status |
|---|---|---|
| 8 | Incidents, medical requests, visits, audit logs, analytical views in use | todo |
| 9 | Remove unused dependencies and duplicate files; shared Firebase config | todo |

## Standing rules

- **The 459 existing `hospitals` rows are not to be deleted or replaced** until both their contents and the replacement data have been verified by the project owner. Task 4 may only add to them or hide them from view.
- Back up the database before every structural change (`ecl_backend/backups/`, not in Git).
- Contact details are shown as official only when traced to an official source.

## Open questions and blockers

- **Owner:** coordinates for Kalla and Sanctoria hospitals. Without them they cannot appear in nearest results.
- **Owner:** confirm the ECL phone numbers, including 0341-2526000 in every page footer, and any control room or ambulance number.
- **Owner:** confirm the injury claim steps (Form A-1, 24 hours) with ECL HR.
- Area hospitals named in ECL reports (for example Jhanjra, Kunustoria, Bansra, Mugma, Chora) are not added yet: no address or location was found.

## Official ECL information: research log (2026-12-16)

ECL's own site (easterncoal.nic.in) timed out from this PC, so the items marked "search" were seen only as search-engine extracts of official pages and must be opened and confirmed before use.

| Item | Value | Source | State |
|---|---|---|---|
| Facilities | 2 Central Hospitals, 7 Area Hospitals, 575 beds in total, 99 dispensaries | ECL `corpinfo/medicalamenities.pdf` and Annual Report 2024-25 | official, via search |
| Central Hospital Kalla beds | 375 | ECL notice `notices/impnotices/20150709kalla.pdf` (2015) | official but old; Firestore says 200 |
| Sanctoria Hospital beds | - | none found; Firestore says 100 | unverified |
| Names of the 7 Area Hospitals | - | none found | missing |
| 0341-2520052 / 2520053 | listed as general contact lines | third-party directory; also in Firestore as the main emergency number | unverified as emergency numbers |
| Emergency, ambulance or control-room number | - | none found; the DGMS crisis plan (2023) has no ECL entry | missing |
