import hashlib, pathlib, re
from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import FileResponse
from db import connect
from storage import backup

ROOT = pathlib.Path(__file__).resolve().parent.parent
app = FastAPI()

@app.post("/upload")
def upload(files: list[UploadFile]):
    results = []
    for file in files:
        data = file.file.read()
        if not data.startswith(b"%PDF"):
            results.append({"file": file.filename,
                            "status": "rejected: not a PDF. Save it as PDF and upload again."})
            continue
        sha = hashlib.sha256(data).hexdigest()
        (ROOT / "samples" / f"{sha}.pdf").write_bytes(data)
        backup(f"{sha}.pdf", data)
        with connect() as db:
            row = db.execute(
                "insert into documents (filename, sha256, status) values (%s, %s, 'queued') "
                "on conflict (sha256) do update set status = 'queued' "
                "where documents.status = 'failed' returning id",
                (file.filename, sha)).fetchone()
        results.append({"file": file.filename, "status": "queued" if row else "already uploaded"})
    return results

@app.get("/status")
def status():
    with connect() as db:
        rows = db.execute("select status, count(*) from documents group by status").fetchall()
    return {name: count for name, count in rows}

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

def find_number(db, parts):
    key = "/".join(p.lstrip("0") or "0" for p in parts)
    joined = "".join(parts)
    return db.execute(f"""
        select distinct d.filename, e.page, e.value,
          case when {CLEAN} = %s::text
                 or replace(regexp_replace(e.value, '/ORG$', ''), '/', '') = %s::text
               then 'exact' else 'partial' end, d.id
        from entities e join documents d on d.id = e.document_id
        where {CLEAN} = %s::text
           or replace(regexp_replace(e.value, '/ORG$', ''), '/', '') = %s::text
           or strpos({CLEAN}, %s::text) = 1
        order by 4, 1, 2 limit 50""",
        (key, joined, key, joined, key + "/")).fetchall()

def find_text(db, q):
    like = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    fuzzy = not any(c.isdigit() for c in q)
    db.execute("select set_config('pg_trgm.word_similarity_threshold', '0.5', true)")
    return db.execute("""
        select d.filename, p.page, null,
          case when p.norm like '%%' || norm_text(%s::text) || '%%' then 'exact'
               when p.squashed like '%%' || squash_text(%s::text) || '%%' then 'spacing'
               else 'similar' end, d.id
        from pages p join documents d on d.id = p.document_id
        where p.norm like '%%' || norm_text(%s::text) || '%%'
           or p.squashed like '%%' || squash_text(%s::text) || '%%'
           or (%s::boolean and p.norm %%> norm_text(%s::text))
        order by 4, 1, 2 limit 50""", (like, like, like, like, fuzzy, q)).fetchall()

def close_numbers(db, parts):
    typed = "/".join(parts)
    return db.execute("""
        select d.filename, e.page, e.value, 'DIFFERENT NUMBER - check carefully', d.id
        from entities e join documents d on d.id = e.document_id
        where similarity(e.value, %s::text) > 0.4
        order by similarity(e.value, %s::text) desc limit 5""", (typed, typed)).fetchall()

@app.get("/search")
def search(q: str):
    q = q.strip()
    if len("".join(q.split())) < 3:
        return {"message": "Type at least 3 characters.", "results": []}
    parts = number_parts(q)
    message = ""
    try:
        with connect() as db:
            rows = (find_number(db, parts) if parts else []) or find_text(db, q)
            if not rows and parts:
                rows = close_numbers(db, parts)
                if rows:
                    message = "No document has this number. These numbers look close."
    except Exception as error:
        print("Search failed:", error)
        raise HTTPException(503, "Search is not available. Check that the database is running.")
    if not rows:
        message = "Nothing found. Check the number, or try an owner name or one word."
    return {"message": message,
            "results": [{"file": f, "page": p, "number": n, "match": m, "id": i}
                        for f, p, n, m, i in rows]}

@app.get("/")
def home():
    return FileResponse(ROOT / "scripts" / "index.html", media_type="text/html")

@app.get("/file/{doc_id}")
def open_file(doc_id: int, download: bool = False):
    with connect() as db:
        row = db.execute("select filename, sha256 from documents where id = %s", (doc_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Document not found.")
    path = ROOT / "out" / f"{row[1]}.pdf"
    if not path.exists():
        path = ROOT / "samples" / f"{row[1]}.pdf"
    if not path.exists():
        path = ROOT / "samples" / row[0]
    if not path.exists():
        raise HTTPException(404, "The PDF file is missing.")
    return FileResponse(path, media_type="application/pdf", filename=row[0],
                        content_disposition_type="attachment" if download else "inline")

import auth
auth.setup(app)
@app.get("/categories")
def categories():
    with connect() as db:
        rows = db.execute("select category, id, filename from documents "
                          "where status = 'done' order by category, filename").fetchall()
    return [{"category": c, "id": i, "file": f} for c, i, f in rows]
