# Finder

Finder is the Next.js interface for the existing FastAPI, PostgreSQL, and private file-storage service. Its backend remains the source of truth for authentication, roles, search, upload, review, audit, and PDF access. The default app uses live backend data; invented demo data is only enabled when `NEXT_PUBLIC_USE_MOCK=true`.

## Run locally

From the repository root, open separate terminals.

Start the API:

```powershell
py -m uvicorn api:app --app-dir scripts --reload
```

Start the OCR worker in another terminal:

```powershell
py scripts/worker.py
```

Start Finder from `finder/`:

```powershell
cd finder
npm install
npm run dev
```

Open <http://localhost:3000>. `next.config.ts` rewrites `/api/:path*` to `FINDER_API_URL` (default `http://127.0.0.1:8000`), keeping the browser on one origin so the backend `session` cookie is sent automatically. Set `NEXT_PUBLIC_USE_MOCK=false` (or leave it unset) for backend mode. Set it to `true` only to use the synthetic dashboard and search fixtures; authentication and file operations still use the backend.

From the repository root, create test accounts interactively with `py scripts/auth.py create-user --role admin` or `py scripts/auth.py create-user --role user`. Each command prompts for the account name and password; passwords are not command-line arguments or source-code values.

On this Windows workstation, if Next.js reports a blocked native SWC binary, use its WebAssembly compiler fallback:

```powershell
$env:NEXT_TEST_WASM_DIR = (Resolve-Path .\node_modules\@next\swc-wasm-nodejs).Path
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
npm.cmd run dev -- --webpack
```

## Authentication and roles

- `/signin` posts the username (or email-shaped account name) and password to `POST /api/login`, then loads `GET /api/me`.
- `/register` posts to `POST /api/register`. It creates a pending request and does not start a session. An administrator approves it through the Access requests page.
- The backend's HTTP-only `session` cookie controls access. Finder does not keep a browser-only login marker.
- Admins can upload, correct documents, and manage accounts and audit records. Users can search, open, and download only. The API enforces these restrictions.
- Sign out sends `POST /api/logout`.

## Live API connections

Finder uses `GET /api/status`, `/api/jobs?status=...`, `/api/documents`, `/api/document/{id}`, `/api/search?q=...`, `/api/me`, `/api/admin/requests`, `/api/admin/users`, and `/api/admin/audit`; it sends `POST /api/login`, `/api/logout`, `/api/register`, `/api/upload`, `/api/review/{id}`, admin approval/rejection and deactivation calls, and `PATCH /api/admin/users/{name}/role`. Private previews and downloads use `/api/file/{id}` and `/api/file/{id}?download=true`.

Search uses a stable keyset cursor from the backend; the page fetches the next result batch as the user scrolls. The paginated All documents list and search results use each document's display name. Admins can correct the display name. Stored files remain keyed by SHA-256 because OCR titles can repeat or be misread. Downloads use the display name and keep the hash-based storage key private. Uploads use an individual request per PDF so each file has its own network progress. Word files are rejected in the browser; the backend rejects non-PDF content and exact duplicate PDF bytes before storage or OCR. Audit events are loaded in batches of 15 and can be filtered by action and username. PDF previews use authenticated metadata and file routes, not a public sample file. The EmbedPDF viewer and thumbnails load lazily, and its PDFium WASM is served from `public/pdfium.wasm`; if EmbedPDF cannot start, the private PDF endpoint falls back to the browser PDF viewer.

Related-document groups are not shown in the Finder interface; users work from Search and All documents.

## Prototype limits

- The dashboard has aggregate counts for queued, reading, done, needs checking, and failed documents. It does not yet expose individual job progress or a recent-upload feed.
- Search cursors fetch up to 100 rows per request. Finder requests 50 at a time.
- Backend registration accepts an account name and password. It does not store or verify an email address or send a confirmation email.
- Keep `.env`, private PDFs, OCR output, and real personal data out of source control and `public/`.
