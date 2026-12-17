import pathlib, re, subprocess, time
from db import connect

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATTERNS = {
    "UPI": r"\b[1-5] {0,2}/ {0,2}\d{1,2} {0,2}/ {0,2}\d{1,2} {0,2}/ {0,2}\d{1,2} {0,2}/ {0,2}\d{1,6}\b",
    "ORG": r"\b\d{5,6}[A-Z]? {0,2}/ {0,2}\d{4} {0,2}/ {0,2}ORG\b",
}

def process(doc_id, sha):
    subprocess.run([
        "docker", "run", "--rm", "-v", f"{ROOT}:/data", "jbarlow83/ocrmypdf",
        "-l", "eng+fra", "--force-ocr", "--jobs", "2",
        "--sidecar", f"/data/out/{sha}.txt",
        f"/data/samples/{sha}.pdf", f"/data/out/{sha}.pdf"], check=True)
    text = (ROOT / "out" / f"{sha}.txt").read_text(encoding="utf-8")
    with connect() as db:
        for page, content in enumerate(text.split("\f"), 1):
            if not content.strip():
                continue
            db.execute("insert into pages (document_id, page, content) values (%s, %s, %s)",
                       (doc_id, page, content))
            for kind, rx in PATTERNS.items():
                for value in re.findall(rx, content):
                    db.execute("insert into entities (document_id, type, value, page) "
                               "values (%s, %s, %s, %s) on conflict do nothing",
                               (doc_id, kind, value.replace(" ", ""), page))
        db.execute("update documents set status = 'done' where id = %s", (doc_id,))

# put back any file left half-done when the worker was stopped (run one worker only)
with connect() as db:
    db.execute("update documents set status = 'queued' where status = 'running'")

print("Worker waiting for files...")
while True:
    with connect() as db:
        job = db.execute(
            "update documents set status = 'running' where id = ("
            "select id from documents where status = 'queued' "
            "order by id limit 1 for update skip locked) returning id, sha256").fetchone()
    if not job:
        time.sleep(3)
        continue
    try:
        process(*job)
        print("Done:", job[0])
    except Exception as error:
        print("Failed:", job[0], error)
        with connect() as db:
            db.execute("update documents set status = 'failed' where id = %s", (job[0],))