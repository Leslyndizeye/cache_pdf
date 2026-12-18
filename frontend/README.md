# Finder frontend

This React and TypeScript frontend uses the FastAPI service in `../scripts` for sign in, roles, document search, PDF upload, review, and file delivery. It does not include document data or credentials.

## Local development

Start the API and OCR worker from the project root in separate terminals. Then run:

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL. The Vite development server proxies API requests to `http://127.0.0.1:8000`.

## Production bundle

From this directory, run `npm run build`. FastAPI serves the result from `dist/` at the project root after the API is restarted. Keep `dist/` generated from the source; do not edit the bundled files directly.

## Main interface files

- `src/App.tsx`: sign in, role-aware dashboard, search, upload, all documents, and PDF dialog.
- `src/components/ui/glyph-portal.tsx`: scroll-driven sign-in visual. Preserve its MIT attribution.
- `src/index.css`: responsive interface and theme.
