# Roadmap

This roadmap separates what works in the current prototype from the larger design described in the reference notes. Keep development on fake documents until the readiness work below is complete.

## 1. Stabilize the prototype

- Keep R2 object upload, download, OCR, and retry behavior reliable.
- Add a reproducible database bootstrap and versioned migrations; reconcile the SQL scripts with the columns used by the running API and worker.
- Keep the admin and user interface controls aligned with server permissions and verify them with fake accounts.
- Add clear per-file upload/processing status, retry feedback, and safe duplicate handling.
- Record a repeatable manual verification checklist for local mode and R2 mode.

**Exit check:** a fake PDF can be uploaded, OCR-processed by the worker, searched, opened, and downloaded after restarting the API and worker. The current end-to-end check verifies upload, search, and file access with synthetic extracted metadata; Docker is unavailable in this environment, so OCR processing itself still needs a local run.

## 2. Complete the document experience

- The Next.js Finder shell now uses backend sessions, pending registration approval, role-aware admin/user navigation, live status/search/document-list endpoints, private PDF routes, and backend upload/review/admin APIs. Admins can upload and correct display names and UPIs; users can search, open, and download.
- Expand the on-demand native PDF viewer to include the required viewer controls only after validating the supplied viewer package's dependencies and self-hosting its PDF engine assets.
- Add OCR job polling and clear processing refresh/feedback after upload.
- Add pagination or virtualized results when archive size requires it.
- Keep fonts, PDF engine assets, and other frontend dependencies self-hosted before any confidential deployment.

**Exit check:** users can move from search to the matching PDF page, download it, and use the agreed review controls in a responsive interface.

## 3. Prepare for a real-data decision

- Decide where PostgreSQL and the application will run and who can administer them.
- Confirm R2 account, region, private bucket policy, credential scope, retention, and backup requirements with the project owner.
- Review authentication, roles, audit coverage, session security, TLS, upload limits, and access to document files.
- Define data retention and deletion behavior, and get the required legal/security review for the intended documents and jurisdiction.
- Measure OCR and search accuracy using approved, minimized, anonymized samples; do not copy private documents into this development workspace.
- Test restore and recovery procedures before storing important records.

**Exit check:** the owner has approved the hosting, access, retention, and recovery model, and the implementation has been reviewed against it.

## 4. Expand only from measured needs

- Improve identifier extraction, OCR languages, confidence scoring, and review prioritization using measured errors.
- Add filters, keyset pagination, and virtualized lists when archive scale calls for them.
- Add richer staff roles, MFA, and operational dashboards when user workflows are agreed.

Avoid building these features from assumptions alone; collect prototype feedback and accuracy measurements first.
