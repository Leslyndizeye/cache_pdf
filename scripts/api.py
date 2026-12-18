import base64, binascii, hashlib, hmac, io, json, os, pathlib, re
from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.responses import FileResponse, Response, StreamingResponse
from starlette.datastructures import UploadFile as StarletteUploadFile
from starlette.background import BackgroundTask
from urllib.parse import quote
from db import connect
import storage
from converter import ConversionRefused, MAX_INPUT_BYTES, convert_to_pdf, safe_upload_name

ROOT = pathlib.Path(__file__).resolve().parent.parent
app = FastAPI()

def case_reference(value: str) -> str:
    normalized = re.sub(r"\s+", "", value)
    key = os.environ["DB_PASSWORD"].encode("utf-8")
    return hmac.new(key, normalized.encode("utf-8"), hashlib.sha256).hexdigest()

@app.post("/upload")
def upload(files: list[UploadFile]):
    results = []
    for file in files:
        file.file.seek(0)
        if not file.file.read(4).startswith(b"%PDF"):
            results.append({"file": file.filename,
                            "status": "rejected: not a PDF. Save it as PDF and upload again."})
            continue
        file.file.seek(0)
        digest = hashlib.sha256()
        while chunk := file.file.read(1024 * 1024):
            digest.update(chunk)
        sha = digest.hexdigest()
        file.file.seek(0)
        # Reject identical document bytes before touching storage or the OCR queue.
        with connect() as db:
            existing = db.execute("select 1 from documents where sha256 = %s", (sha,)).fetchone()
        if existing:
            results.append({"file": file.filename, "status": "error: This PDF has already been uploaded."})
            continue
        if storage.enabled():
            storage.client().upload_fileobj(file.file, os.environ["R2_BUCKET"], f"{sha}.pdf")
        else:
            with (ROOT / "samples" / f"{sha}.pdf").open("wb") as saved:
                while chunk := file.file.read(1024 * 1024):
                    saved.write(chunk)
            file.file.seek(0)
        with connect() as db:
            row = db.execute(
                "insert into documents (filename, sha256, status) values (%s, %s, 'queued') "
                "on conflict (sha256) do nothing returning id",
                (file.filename, sha)).fetchone()
        results.append({"file": file.filename, "status": "queued" if row else "error: This PDF has already been uploaded."})
    return results

def conversion_audit(request, filename, file_type, size, result):
    name = re.sub(r"[\x00-\x1f\x7f]", "", filename or "")[:200]
    detail = f"file={name}; type={file_type}; bytes={size}; result={result}"
    with connect() as db:
        db.execute("insert into audit_log (name, action, detail) values (%s, 'convert', %s)",
                   (request.state.user_name, detail[:1000]))

@app.post("/convert")
async def convert_file(request: Request, file: UploadFile | None = File(default=None), add: bool = False):
    filename = safe_upload_name(file.filename if file else "")
    file_type = pathlib.Path(filename).suffix.lower().lstrip(".") or "unknown"
    size = int(getattr(file, "size", 0) or 0) if file else 0
    try:
        if file is None:
            conversion_audit(request, filename, file_type, 0, "refused_missing_file")
            raise HTTPException(400, "Choose a file to convert.")

        with connect() as db:
            recent = db.execute(
                "select count(*) from audit_log where name = %s and action = 'convert' "
                "and at > now() - interval '1 hour'", (request.state.user_name,)
            ).fetchone()[0]
        if recent >= 20:
            conversion_audit(request, filename, file_type, size, "refused_rate_limit")
            raise HTTPException(429, "Conversion limit reached. Try again later.")

        if size > MAX_INPUT_BYTES:
            conversion_audit(request, filename, file_type, size, "refused_over_50mb")
            raise HTTPException(413, "This file is larger than the 50 MB limit.")
        data = await file.read(MAX_INPUT_BYTES + 1)
        size = len(data)
        if not data:
            conversion_audit(request, filename, file_type, size, "refused_empty")
            raise HTTPException(400, "This file is empty.")

        pdf, file_type = convert_to_pdf(data, filename)
        if add:
            if request.state.user_role != "admin":
                conversion_audit(request, filename, file_type, size, "refused_add_permission")
                raise HTTPException(403, "Your account can convert files, but only an administrator can add files to Finder.")
            pdf_name = pathlib.Path(filename).stem + ".pdf"
            result = upload([StarletteUploadFile(file=io.BytesIO(pdf), filename=pdf_name)])[0]
            if result.get("status") != "queued":
                conversion_audit(request, filename, file_type, size, f"refused_add:{result.get('status', 'upload_failed')}")
                raise HTTPException(409, result.get("status", "The converted PDF could not be added to Finder."))

        conversion_audit(request, filename, file_type, size, "converted_and_queued" if add else "converted")
        download_name = pathlib.Path(filename).stem + ".pdf"
        fallback = re.sub(r"[^A-Za-z0-9._-]", "_", download_name)
        headers = {"Content-Disposition": f'attachment; filename="{fallback}"; filename*=UTF-8\'\'{quote(download_name, safe="")}' }
        if add:
            headers["X-Finder-Upload-Status"] = "queued"
        return Response(content=pdf, media_type="application/pdf", headers=headers)
    except ConversionRefused as error:
        conversion_audit(request, filename, file_type, size, f"refused:{str(error)}")
        raise HTTPException(400, str(error))
    except RuntimeError as error:
        message = str(error)
        conversion_audit(request, filename, file_type, size, "unavailable:" + message)
        raise HTTPException(503, "Conversion is unavailable. Install LibreOffice and the Finder conversion packages, then restart the backend.")
    except HTTPException:
        raise
    except Exception:
        conversion_audit(request, filename, file_type, size, "failed:internal_error")
        raise HTTPException(500, "Conversion failed unexpectedly. Try again with another copy of the file.")
    finally:
        if file is not None:
            await file.close()

@app.get("/status")
def status():
    with connect() as db:
        rows = db.execute("select status, count(*) from documents group by status").fetchall()
        workflow = db.execute("""
            select count(*) filter (where status = 'queued'),
                   count(*) filter (where status = 'running'),
                   count(*) filter (where status = 'done' and coalesce(display_name, filename) <> filename),
                   count(*) filter (where status = 'done' and coalesce(display_name, filename) = filename),
                   count(*) filter (where status = 'failed')
            from documents
        """).fetchone()
        cases = db.execute("""
            select count(distinct regexp_replace(e.value, '\\s+', '', 'g'))
            from entities e join documents d on d.id = e.document_id
            where e.type = 'UPI' and d.status = 'done'
        """).fetchone()[0]
    result = {name: count for name, count in rows}
    result.update(dict(zip(("queued", "reading", "done", "needs_checking", "failed"), workflow)))
    result["total"] = sum(workflow)
    result["cases"] = cases
    return result

@app.get("/cases")
def cases():
    """Group processed PDFs by their extracted UPI so related property records stay together."""
    with connect() as db:
        rows = db.execute("""
            select regexp_replace(e.value, '\\s+', '', 'g') as upi,
                   d.id, coalesce(d.display_name, d.filename)
            from entities e join documents d on d.id = e.document_id
            where e.type = 'UPI' and d.status = 'done'
            order by upi, d.filename, d.id
        """).fetchall()
        unlinked = db.execute("""
            select d.id, coalesce(d.display_name, d.filename)
            from documents d
            where d.status = 'done' and not exists (
              select 1 from entities e where e.document_id = d.id and e.type = 'UPI'
            )
            order by d.filename, d.id
        """).fetchall()
    grouped = {}
    for upi, doc_id, filename in rows:
        case_key = case_reference(upi)
        case = grouped.setdefault(case_key, {"id": case_key, "documents": []})
        if not any(doc["id"] == doc_id for doc in case["documents"]):
            case["documents"].append({"id": str(doc_id), "title": filename})
    return {
        "cases": [{**case, "count": len(case["documents"])} for case in grouped.values()],
        "unlinked": [{"id": str(doc_id), "title": filename} for doc_id, filename in unlinked],
    }

@app.get("/jobs")
def jobs(status: str = "queued", limit: int = Query(10, ge=1, le=100)):
    filters = {
        "total": "true",
        "done": "d.status = 'done' and coalesce(d.display_name, d.filename) <> d.filename",
        "needs_checking": "d.status = 'done' and coalesce(d.display_name, d.filename) = d.filename",
        "queued": "d.status = 'queued'",
        "reading": "d.status = 'running'",
        "failed": "d.status = 'failed'",
    }
    if status not in filters:
        raise HTTPException(400, "Unknown overview status.")
    where = filters[status]
    with connect() as db:
        count = db.execute(f"select count(*) from documents d where {where}").fetchone()[0]
        rows = db.execute(
            f"select d.id, coalesce(d.display_name, d.filename), d.status "
            f"from documents d where {where} order by d.id desc limit %s", (limit,)
        ).fetchall()
    return {"total": count, "items": [{"id": str(doc_id), "title": title, "status": state}
                                       for doc_id, title, state in rows]}

def number_parts(q):
    """Return the parts of a UPI or ORG number typed any way, or None if q is not a number."""
    if sum(c.isdigit() for c in q) < 4:
        return None
    t = re.sub(r"[\W_]*ORG\s*$", "", q.strip().upper())
    t = t.translate(str.maketrans("OIL", "011"))
    if not re.fullmatch(r"(?:\d+[A-Z]?|[\s/\\|.,_-])+", t):
        return None
    return re.findall(r"\d+[A-Z]?", t)

# stored value without "/ORG" and without leading zeros
CLEAN = r"regexp_replace(regexp_replace(e.value, '/ORG$', ''), '(^|/)0+(?=[0-9])', '\1', 'g')"

def find_number(db, parts, after=None, limit=51):
    key = "/".join(p.lstrip("0") or "0" for p in parts)
    joined = "".join(parts)
    return db.execute(f"""
        with matches as (
          select distinct coalesce(d.display_name, d.filename) AS filename, e.page, e.value,
            case when {CLEAN} = %s::text
                   or replace(regexp_replace(e.value, '/ORG$', ''), '/', '') = %s::text
                 then 'exact' else 'partial' end as match_type, d.id
          from entities e join documents d on d.id = e.document_id
          where ({CLEAN} = %s::text
             or replace(regexp_replace(e.value, '/ORG$', ''), '/', '') = %s::text
             or strpos({CLEAN}, %s::text) = 1)
        )
        select filename, page, value, match_type, id from matches
        where (%s::text is null or (match_type, filename, page, id) > (%s::text, %s::text, %s::int, %s::int))
        order by match_type, filename, page, id limit %s""",
        (key, joined, key, joined, key + "/",
         after[0] if after else None, *(after or (None, None, None, None)), limit)).fetchall()

def find_text(db, q, after=None, limit=51):
    like = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    fuzzy = not any(c.isdigit() for c in q)
    db.execute("select set_config('pg_trgm.word_similarity_threshold', '0.5', true)")
    return db.execute("""
        with matches as (
          select coalesce(d.display_name, d.filename) AS filename, p.page, null as number,
            case when p.norm like '%%' || norm_text(%s::text) || '%%' then 'exact'
                 when p.squashed like '%%' || squash_text(%s::text) || '%%' then 'spacing'
                 else 'similar' end as match_type, d.id
          from pages p join documents d on d.id = p.document_id
          where (p.norm like '%%' || norm_text(%s::text) || '%%'
             or p.squashed like '%%' || squash_text(%s::text) || '%%'
             or (%s::boolean and p.norm %%> norm_text(%s::text)))
        )
        select filename, page, number, match_type, id from matches
        where (%s::text is null or (match_type, filename, page, id) > (%s::text, %s::text, %s::int, %s::int))
        order by match_type, filename, page, id limit %s""", (like, like, like, like, fuzzy, q,
        after[0] if after else None, *(after or (None, None, None, None)), limit)).fetchall()

def close_numbers(db, parts, after=None, limit=51):
    typed = "/".join(parts)
    return db.execute("""
        with matches as (
          select coalesce(d.display_name, d.filename) AS filename, e.page, e.value as number,
            'DIFFERENT NUMBER - check carefully'::text as match_type, d.id
          from entities e join documents d on d.id = e.document_id
          where similarity(e.value, %s::text) > 0.4
        )
        select filename, page, number, match_type, id from matches
        where (%s::text is null or (match_type, filename, page, id) > (%s::text, %s::text, %s::int, %s::int))
        order by match_type, filename, page, id limit %s""", (typed,
        after[0] if after else None, *(after or (None, None, None, None)), limit)).fetchall()

@app.get("/search")
def search(q: str, cursor: str | None = None, limit: int = Query(50, ge=1, le=100)):
    q = q.strip()
    if len("".join(q.split())) < 3:
        return {"message": "Type at least 3 characters.", "results": [], "next_cursor": None}
    query_key = hashlib.sha256(q.casefold().encode("utf-8")).hexdigest()[:20]
    parts = number_parts(q)
    after = None
    mode = None
    if cursor:
        try:
            token = json.loads(base64.urlsafe_b64decode(cursor + "=" * (-len(cursor) % 4)))
            if not isinstance(token, list) or len(token) != 6 or token[0] != query_key or token[1] not in ("number", "text", "close"):
                raise ValueError("cursor query mismatch")
            mode = token[1]
            after = (str(token[2]), str(token[3]), int(token[4]), int(token[5]))
        except (ValueError, TypeError, IndexError, json.JSONDecodeError, binascii.Error):
            raise HTTPException(400, "Invalid search cursor.")
    message = ""
    try:
        with connect() as db:
            if mode == "number":
                rows = find_number(db, parts, after, limit + 1)
            elif mode == "close":
                rows = close_numbers(db, parts, after, limit + 1)
                message = "No document has this number. These numbers look close."
            elif mode == "text":
                rows = find_text(db, q, after, limit + 1)
            elif parts:
                rows = find_number(db, parts, None, limit + 1)
                if rows:
                    mode = "number"
                else:
                    rows = find_text(db, q, None, limit + 1)
                    mode = "text"
                if not rows and mode == "text":
                    rows = close_numbers(db, parts, None, limit + 1)
                    if rows:
                        mode = "close"
                        message = "No document has this number. These numbers look close."
            else:
                mode = "text"
                rows = find_text(db, q, None, limit + 1)
    except Exception as error:
        print("Search failed:", error)
        raise HTTPException(503, "Search is not available. Check that the database is running.")
    if not rows and not message:
        message = "Nothing found. Check the number, or try an owner name or one word."
    has_more = len(rows) > limit
    page = rows[:limit]
    next_cursor = None
    if has_more:
        last = page[-1]
        raw = json.dumps([query_key, mode, str(last[3]), str(last[0]), int(last[1]), int(last[4])], separators=(",", ":"))
        next_cursor = base64.urlsafe_b64encode(raw.encode("utf-8")).decode("ascii").rstrip("=")
    return {"message": message,
            "results": [{"file": f, "page": p,
                         "case_id": case_reference(n)
                         if n and re.fullmatch(r"[1-5]/\d{1,2}/\d{1,2}/\d{1,2}/\d{1,6}", re.sub(r"\s+", "", n)) else None,
                         "match": m, "id": i}
                        for f, p, n, m, i in page],
            "next_cursor": next_cursor}

@app.get("/")
def home():
    frontend = ROOT / "frontend" / "dist" / "index.html"
    if frontend.exists():
        return FileResponse(frontend, media_type="text/html")
    return FileResponse(ROOT / "scripts" / "index.html", media_type="text/html")

@app.get("/favicon.svg")
def favicon():
    icon = ROOT / "frontend" / "dist" / "favicon.svg"
    if icon.exists():
        return FileResponse(icon, media_type="image/svg+xml")
    raise HTTPException(404, "Icon not found.")

@app.get("/file/{doc_id}")
def open_file(doc_id: int, download: bool = False):
    with connect() as db:
        row = db.execute("select filename, sha256, coalesce(display_name, filename) from documents where id = %s", (doc_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document not found.")
    path = ROOT / "out" / f"{row[1]}.pdf"
    if not path.exists():
        path = ROOT / "samples" / f"{row[1]}.pdf"
    if not path.exists():
        path = ROOT / "samples" / row[0]
    download_name = row[2] if row[2].lower().endswith(".pdf") else f"{row[2]}.pdf"
    fallback_name = re.sub(r"[^A-Za-z0-9._-]", "_", download_name)
    disposition = "attachment" if download else "inline"
    content_disposition = (f'{disposition}; filename="{fallback_name}"; '
                           f"filename*=UTF-8''{quote(download_name, safe='')}")
    if not path.exists():
        if not storage.enabled():
            raise HTTPException(404, "The PDF file is missing.")
        key = f"{row[1]}.ocr.pdf"
        try:
            obj = storage.get_object(key)
        except Exception:
            try:
                obj = storage.get_object(f"{row[1]}.pdf")
            except Exception:
                raise HTTPException(404, "The PDF file is missing.")
        headers = {"Content-Disposition": content_disposition}
        body = obj["Body"]
        return StreamingResponse(body, media_type="application/pdf", headers=headers,
                                 background=BackgroundTask(body.close))
    return FileResponse(path, media_type="application/pdf", headers={"Content-Disposition": content_disposition})

@app.get("/document/{doc_id}")
def document_metadata(doc_id: int):
    """Return the small amount of metadata needed to open one private PDF."""
    with connect() as db:
        row = db.execute(
            "select coalesce(display_name, filename), status "
            "from documents where id = %s", (doc_id,)
        ).fetchone()
    if not row:
        raise HTTPException(404, "Document not found.")
    return {"id": str(doc_id), "title": row[0], "status": row[1]}

@app.head("/file/{doc_id}")
def check_file(doc_id: int):
    """Check private PDF access without downloading the document body."""
    with connect() as db:
        row = db.execute("select filename, sha256 from documents where id = %s", (doc_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document not found.")

    filename, sha = row
    candidates = (ROOT / "out" / f"{sha}.pdf", ROOT / "samples" / f"{sha}.pdf", ROOT / "samples" / filename)
    if any(path.is_file() for path in candidates):
        return Response(status_code=200, headers={"Content-Type": "application/pdf"})

    if not storage.enabled():
        raise HTTPException(404, "The PDF file is missing from local storage.")

    s3 = storage.client()
    for key in (f"{sha}.ocr.pdf", f"{sha}.pdf"):
        try:
            s3.head_object(Bucket=os.environ["R2_BUCKET"], Key=key)
            return Response(status_code=200, headers={"Content-Type": "application/pdf"})
        except Exception as error:
            code = str(getattr(error, "response", {}).get("Error", {}).get("Code", ""))
            if code in ("404", "NoSuchKey", "NotFound"):
                continue
            print("Private PDF storage check failed:", error)
            raise HTTPException(503, "Could not reach private PDF storage.")
    raise HTTPException(404, "The PDF file is missing from private storage.")

import auth
auth.setup(app)
import review
review.setup(app)

@app.delete("/document/{doc_id}")
def delete_document(doc_id: int, request: Request):
    admin = auth._admin_name(request)
    with connect() as db:
        row = db.execute("select filename, sha256 from documents where id = %s", (doc_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Document not found.")
        filename, sha = row
        db.execute("delete from documents where id = %s", (doc_id,))
        auth.log(db, admin, "delete document", f"document_id={doc_id}")

    cleanup_failures = []
    if storage.enabled():
        try:
            client = storage.client()
            for key in (f"{sha}.pdf", f"{sha}.ocr.pdf"):
                try:
                    client.delete_object(Bucket=os.environ["R2_BUCKET"], Key=key)
                except Exception:
                    cleanup_failures.append(key)
        except Exception:
            cleanup_failures.append("private storage")
    else:
        sample_dir = (ROOT / "samples").resolve()
        paths = [ROOT / "out" / f"{sha}.pdf", ROOT / "out" / f"{sha}.txt", sample_dir / f"{sha}.pdf"]
        legacy_path = (sample_dir / filename).resolve()
        if legacy_path.parent == sample_dir:
            paths.append(legacy_path)
        for path in paths:
            try:
                if path.is_file():
                    path.unlink()
            except OSError:
                cleanup_failures.append("local storage")
    if cleanup_failures:
        auth.record(admin, "document storage cleanup failed", f"document_id={doc_id}")
    return {"id": str(doc_id), "message": "Document deleted.", "storage_cleanup_failed": bool(cleanup_failures)}

@app.get("/me")
def current_user(request: Request):
    name = auth.who(request.cookies.get("session", ""))
    if not name:
        raise HTTPException(401, "Please sign in.")
    with connect() as db:
        row = db.execute("select role from users where name = %s", (name,)).fetchone()
    return {"name": name, "role": row[0] if row else "user"}

@app.get("/documents")
def list_documents(q: str = "", limit: int = Query(15, ge=1, le=100), offset: int = Query(0, ge=0)):
    """Paginated archive list with the safe display name."""
    term = f"%{q.strip()}%"
    where = "where (%s = '' or coalesce(d.display_name, d.filename) ilike %s or d.filename ilike %s)"
    with connect() as db:
        total = db.execute(f"select count(*) from documents d {where}", (q.strip(), term, term)).fetchone()[0]
        rows = db.execute(
            f"select d.id, coalesce(d.display_name, d.filename), d.status "
            f"from documents d {where} order by d.id desc limit %s offset %s",
            (q.strip(), term, term, limit, offset),
        ).fetchall()
    return {"total": total, "limit": limit, "offset": offset,
            "items": [{"id": str(i), "title": title, "status": status}
                      for i, title, status in rows]}

frontend_assets = ROOT / "frontend" / "dist" / "assets"
if frontend_assets.is_dir():
    from fastapi.staticfiles import StaticFiles
    app.mount("/assets", StaticFiles(directory=frontend_assets), name="frontend-assets")
