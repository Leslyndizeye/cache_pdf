# Finder setup and backend integration

## Project

Finder is the Next.js App Router interface in this folder. It uses TypeScript, Tailwind CSS v4, Lucide icons, and the existing FastAPI service. The backend continues to own PostgreSQL records, login sessions, user roles, audit events, document processing, and private file storage.

## Local run

1. From the repository root, start FastAPI with `py -m uvicorn api:app --app-dir scripts --reload`.
2. In another terminal start OCR processing with `py scripts/worker.py`.
3. In a third terminal, run `cd finder`, `npm install`, and `npm run dev`.
4. Open `http://localhost:3000`.

`next.config.ts` rewrites `/api/:path*` to `http://127.0.0.1:8000/:path*`. This keeps browser API requests same-origin and lets the HTTP-only `session` cookie travel with them. There are no frontend backend URL secrets; the development destination is the local API URL in the rewrite.

## Authentication lifecycle

| Operation | Request | Result |
| --- | --- | --- |
| Register | `POST /api/register` | Account is `pending`; no session is created |
| Sign in | `POST /api/login`, then `GET /api/me` | Backend sets and checks the session cookie |
| Sign out | `POST /api/logout` | Backend revokes the session and clears the cookie |
| Approve | `POST /api/admin/requests/{name}/approve` | Admin chooses `admin` or `user` |
| Reject | `POST /api/admin/requests/{name}/reject` | Request status becomes `rejected` |

Users can search, preview, and download. Admins can also upload and correct documents, manage access requests and accounts, and view audit events. Backend middleware enforces these permissions; hiding a UI control is not the security boundary.

## API contract used by Finder

- Session and account: `POST /login`, `GET /me`, `POST /logout`, `POST /register`.
- Dashboard and discovery: `GET /status`, `GET /jobs?status=...`, `GET /documents`, `GET /search?q=...&cursor=...&limit=...`.
- Files: multipart `POST /upload`, `GET /file/{id}`, `GET /file/{id}?download=true`.
- Review: admin-only `POST /review/{id}` with `{ "display_name": "...", "upi": "..." }`.
- Administration: pending requests, users, role updates, deactivation, and paginated/filterable audit at `/admin/...`.

## Synthetic data mode

`NEXT_PUBLIC_USE_MOCK` defaults to false. Only set it to `true` to display the invented records in `lib/mock-data.ts` for dashboard and search UI work. Do not add real document text, names, account details, or identifiers to that file. Authentication and privileged operations still require the backend.

## Current limits

- `/status` provides aggregate counts; it does not provide per-job progress or a recent-upload feed.
- The API registration form accepts a unique account name and password only. It does not verify email or send notification mail.
- `@embedpdf/plugin-search` and `@embedpdf/plugin-selection` are pinned to `2.15.1`, matching the installed EmbedPDF 2.x generation. The self-hosted engine is `public/pdfium.wasm`; never replace it with a public CDN URL.
- Keep R2 credentials in the ignored root `.env`. Never paste secrets into the Next app or put private files under `public/`.
