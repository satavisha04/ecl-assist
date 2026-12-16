# ECL Assist - project tasks

**Deadline:** working prototype by the afternoon of 2026-12-17.

**Rule:** each task is tested, committed and pushed before the next one starts. A commit cannot contain its own hash, so each task's hash is filled in by the commit that follows it.

Status values: `todo`, `in progress`, `blocked`, `done`.

## Needed for the prototype

| # | Task | Status | Tests | Commit | Pushed |
|---|---|---|---|---|---|
| 0 | Read-only audit, `schema.sql` baseline, `CLAUDE.md` rewrite | done | Routes checked with GET; schema has 7 tables and 3 views | with task 1 | no |
| 1 | Protect secrets, root `.gitignore`, database backup, Git setup | done locally | 13 app URLs load and 19 sensitive URLs return 403 on a temporary Apache; backup readable, 459 hospital rows; no secret values in staged files | pending | **blocked:** no GitHub repository exists |
| 2 | Secure API: Firebase ID token + `admin` claim, validation, remove password login and `ADMIN_UID` | todo | | | |
| 3 | One hospital source: `admin.html` on the API, safe rendering, fix `/`, home page script and hero image, API access from Apache | todo | | | |
| 4 | Hospital data: additive schema changes, import regional data next to the existing rows | todo | | | |
| 5 | Hospital search, filter and nearest facility | todo | | | |
| 6 | Emergency contacts in PostgreSQL; chatbot uses live data; fix chatbot matching | todo | | | |
| 7 | End-to-end test of the prototype | todo | | | |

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

- No ECL Assist repository was found on the connected GitHub account.
- Under Apache the pages load, but `medical.html` cannot reach the API, because it requests `/hospitals` from Apache instead of Express on port 3000. Planned in task 3.
- Chatbot numbers 1800-123-4567 and 1800-765-4321 are unverified and look like placeholders.
