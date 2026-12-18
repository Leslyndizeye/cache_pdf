# Finder

Finder is a prototype for uploading PDF documents, extracting searchable text with OCR, and finding, reviewing, opening, or downloading documents. It is being developed with fake/sample data.

## Current prototype

- FastAPI serves the Finder React interface from `frontend/dist` after a production build; the legacy HTML interface remains available as a fallback.
- PostgreSQL stores document metadata, OCR text by page, extracted UPI/ORG identifiers, users, sessions, and audit events.
- A separate worker runs OCRmyPDF in Docker and updates each document's processing status.
- With `STORAGE=r2`, original and OCR-processed PDFs are stored in Cloudflare R2. The worker uses temporary local files while processing. Search text remains in PostgreSQL.
- With `STORAGE=local`, source and processed PDFs are stored under `samples/` and `out/`.
- Login supports `admin` and `user` roles. Public registration creates pending requests without a session; an administrator must approve each request and choose its role. Admins can upload and correct documents; users can search, open, download, and convert supported files to PDF. Only admins can add converted files to the archive.

This is a local development prototype, not a production-ready service. Admins can correct display names; review history and undo are not implemented. Stored files keep their SHA-256 names because OCR titles can repeat or be misread; only the visible and downloaded name changes. See [the architecture](docs/architecture.md) and [the roadmap](docs/roadmap.md).

## Run the prototype

### Requirements

- Python 3.10 or newer
- Docker Desktop running, with a PostgreSQL container named `docfinder-db` reachable at `127.0.0.1:55432`
- A Cloudflare R2 bucket and API credentials if using R2
- The database schema already initialized for this application

Install the Python packages from the project directory:

```powershell
py -m pip install -r scripts/requirements.txt
```

Create `docfinder-rw/.env` from [.env.example](.env.example), then set your local database password and R2 credentials. Keep `.env` private; it is ignored by Git.

```text
STORAGE=r2
```

`STORAGE=r2` is the active file-storage mode. Do not paste credentials into source code, documentation, commits, or chat.

Open two terminals in `docfinder-rw`. Start the API:

```powershell
py -m uvicorn api:app --app-dir scripts --reload
```

Start the OCR worker in the second terminal:

```powershell
py scripts/worker.py
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000) for the backend-served interface. Public registration creates a pending request and does not sign in. An administrator must approve it through `POST /admin/requests/{name}/approve` and select `admin` or `user`. User accounts can search, open, and download; only admins can upload or correct documents. Create a test administrator using `py scripts/make_user.py`. Upload a fake PDF to try the workflow. An identical PDF is rejected as a duplicate before storage or OCR processing. The first OCR job may take longer while Docker downloads the OCR image. Visit [http://127.0.0.1:8000/status](http://127.0.0.1:8000/status) while signed in to see counts by processing status.

### Run the React interface in development

Keep the API and OCR worker running. In another terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL (usually `http://127.0.0.1:5173`). API requests proxy to FastAPI on port 8000, so the same login cookie and backend permissions apply. For the single-origin interface at port 8000, build the frontend and restart FastAPI:

```powershell
npm run build
```

The production build is served by FastAPI from `frontend/dist`.

Create or reset accounts from the repository root. The password is prompted without echo and is never included in the command history:

```powershell
py scripts/auth.py create-user --role admin
py scripts/auth.py create-user --role user
```

Each command asks for a username and a password of at least 12 characters. It sets the account to active and writes only the password hash to PostgreSQL. The compatibility command `py scripts/make_user.py` still prompts for the role.

## Storage behavior

When `STORAGE=r2`, uploads write source PDFs to R2 under a SHA-256 key. The worker downloads a source PDF to `.work/` for OCR, uploads the searchable PDF to R2, then removes the temporary work directory. The app streams files from R2 when no local copy exists. This avoids keeping the archive permanently on the development machine, but one document still needs temporary local space while it is processed.

When `STORAGE` is any value other than `r2`, the app stores source PDFs in `samples/` and OCR output in `out/`. Existing local or R2 files are not moved or deleted when changing the setting.

## Documentation

- [Architecture and current limitations](docs/architecture.md)
- [Roadmap and real-data readiness](docs/roadmap.md)

## Development notes

- Do not use real personal or confidential documents in this prototype.
- Do not commit `.env`, PDFs, OCR outputs, or temporary worker files.
- The SQL files in `scripts/` reflect the current incremental database setup; fresh database provisioning is not yet automated. See the roadmap before building a clean-install workflow.

## Next.js Finder interface

The separate Next.js interface is in [`finder/`](finder/README.md). It connects to the same API through a same-origin `/api/*` rewrite. Start FastAPI and the worker as above, then start Finder in a third terminal:

```powershell
cd finder
npm install
npm run dev
```

Open `http://localhost:3000`. Create test accounts interactively with `py scripts/make_user.py`; it prompts for a username, password, and role and never writes a plaintext password into the project. Public registration remains pending until an admin approves it in Finder’s Access requests page. For endpoint details and current limits, see [`finder/setup.md`](finder/setup.md).

### Local Convert to PDF

Finder's `/convert` endpoint uses local LibreOffice and Pillow; it does not call an outside conversion service. Install LibreOffice on Windows from the [official download page](https://www.libreoffice.org/download/) using the installer wizard, then open a new PowerShell window and confirm it is available:

```powershell
where.exe soffice
soffice --headless --version
```

If `where.exe` cannot find it, add `C:\Program Files\LibreOffice\program` to the Windows `Path`, or set `SOFFICE_PATH` in the private `.env` to the full `soffice.com` path, then restart FastAPI. On a Linux API server install `libreoffice-writer`, `libreoffice-calc`, and `libreoffice-impress` using its package manager, then verify with `soffice --headless --version`. Block network egress for LibreOffice at the host or container firewall; Finder also rejects external OOXML links and never calls a third-party converter. Limits are 50 MB input, 200 output pages, and 60 seconds per Office conversion. Every conversion result and refusal is audited. Run fake-file checks with `py scripts/test_converter.py` from the project root; Office success checks are skipped unless `soffice` is installed, while refusal/signature checks still run. Use fake files only.
