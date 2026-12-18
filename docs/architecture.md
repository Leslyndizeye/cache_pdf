# Architecture and current behavior

## System overview

```text
Browser
  +-- FastAPI app ---- PostgreSQL
       +-- authenticated PDF upload ---- R2 (source PDF)
       +-- search ---------------------- PostgreSQL page text and identifiers
       +-- view/download --------------- R2 object stream

OCR worker ---- R2 source PDF ---- temporary .work/ files + OCRmyPDF in Docker
                                      +-- searchable PDF ---- R2
                                      +-- extracted text ---- PostgreSQL
```

The diagram describes the current R2 mode. In local mode, PDF files are kept under `samples/` and `out/`. PostgreSQL remains local in either mode; R2 stores PDF objects, not the database or search index.

## Upload and processing flow

1. An administrator uploads one or more files through the Finder React interface or the legacy HTML page.
2. The API checks the `%PDF` file signature, calculates a SHA-256 digest, and stores the source PDF in the configured storage mode.
3. The API creates a `queued` document row in PostgreSQL. A matching digest prevents duplicate document rows.
4. The worker claims queued rows, downloads the source PDF from R2 when R2 mode is active, and runs OCRmyPDF in a Docker container.
5. The worker stores the searchable PDF in R2 (or `out/` in local mode), saves page text and recognized UPI/ORG identifiers to PostgreSQL, and marks the document `done`.
6. Search results link to an authenticated endpoint that opens or downloads the PDF.

In R2 mode, `.work/<sha256>/` is temporary local working space and is removed when processing finishes or errors. A single document must still fit in the available temporary disk space while OCR runs.

## Components

| Component | Location | Responsibility |
|---|---|---|
| HTTP API and page | `scripts/api.py`, `scripts/index.html` | Login-protected API routes and production static asset serving; legacy browser fallback |
| Finder frontend | `finder/` (Next.js) and `frontend/` (legacy Vite) | Next.js Finder UI uses the same-origin `/api/*` rewrite; Vite remains an older alternative |
| Authentication | `scripts/auth.py` | Password verification, sessions, admin/user checks, and audit events |
| Database connection | `scripts/db.py` | PostgreSQL connection using `DB_PASSWORD` from `.env` |
| Object storage | `scripts/storage.py` | R2 client and object upload/download operations |
| OCR worker | `scripts/worker.py` | Polls queued documents, runs OCRmyPDF through Docker, saves extracted text |
| Review endpoint | `scripts/review.py` | Validates and saves an admin display-name correction and optional UPI correction; mounted by `api.py` |
| SQL | `scripts/*.sql` | Current schema additions, text normalization, categorization, and indexes |

## Current API surface

| Route | Purpose |
|---|---|
| `GET /` | Public Finder landing page |
| `GET /login`, `POST /login`, `POST /logout` | Sign-in, session creation, and sign out |
| `GET /register`, `POST /register` | Public registration; creates a pending request without creating a session |
| `GET /me` | Return the signed-in username and role |
| `POST /upload` | Queue uploaded PDFs (admin only) |
| `GET /status` | Counts documents by status |
| `GET /search?q=...` | Search OCR text and extracted identifiers |
| `GET /admin/requests`, `POST /admin/requests/{name}/approve`, `POST /admin/requests/{name}/reject` | Admin-only pending account review; approval chooses `admin` or `user` |
| `GET /admin/users`, `PATCH /admin/users/{name}/role`, `POST /admin/users/{name}/deactivate` | Admin-only user management; self-deactivation is refused |
| `GET /admin/audit?action=&name=&limit=&offset=` | Admin-only filtered and paginated audit log |
| `GET /documents?q=&limit=&offset=` | Paginated list of documents using their safe display names |
| `GET /file/{id}` | Open a PDF; `?download=true` downloads it |
| `POST /review/{id}` | Saves a display-name and/or UPI correction (admin only) |

## Access roles

- `admin`: may search, open, download, upload, correct documents, and manage accounts and audit records.
- `user`: may search, open, and download; upload, correction, and admin requests are rejected by middleware.
- Public self-registration always assigns `user`; the form and API do not accept a role. Admin accounts must be provisioned by an existing administrator.
- New registrations stay `pending` and receive no session. Legacy `viewer` and `reviewer` roles are migrated to `user`. Use `py scripts/auth.py create-user --role admin` to provision an administrator interactively.

The Finder interface hides upload and review controls for users, while the server independently rejects those requests. Existing accounts keep their stored role, with legacy read-only roles migrated to `user`.

## Current limits

- The Next.js interface has a public Finder landing page, separate sign-in and registration pages, and role-aware workspace/admin screens. Its development rewrite proxies `/api/*` to the FastAPI service at port 8000. The Vite interface remains a legacy option.
- PDF viewing is currently lazy-loaded in a browser iframe with download support. The supplied advanced React PDF viewer is not yet integrated, so page thumbnails, annotation, rotate, and in-view search are not available.
- Search returns at most 50 rows and does not yet provide date filters, keyset pagination, or virtualized results.
- Upload validation checks the PDF signature but does not yet enforce a configured file-size limit or fully validate the PDF structure.
- OCR extracts English and French. Kinyarwanda accuracy and identifier extraction need validation against representative fake or anonymized samples before expansion.
- The app streams R2 objects through the authenticated API; it does not issue signed URLs.
- External font services are not referenced by the frontend. The Font Awesome magnifying glass is bundled with the frontend assets.
- MFA, production TLS/session-cookie settings, robust review history/undo, backup retention, and disaster-recovery procedures are not implemented.
- The checked-in SQL scripts are incremental and do not yet form a verified clean-install migration sequence.
