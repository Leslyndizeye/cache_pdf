import pathlib, re, shutil, subprocess, time
from db import connect
import storage

ROOT = pathlib.Path(__file__).resolve().parent.parent
PATTERNS = {
    "UPI": r"\b[1-5] {0,2}/ {0,2}\d{1,2} {0,2}/ {0,2}\d{1,2} {0,2}/ {0,2}\d{1,2} {0,2}/ {0,2}\d{1,6}\b",
    "ORG": r"\b\d{5,6}[A-Z]? {0,2}/ {0,2}\d{4} {0,2}/ {0,2}ORG\b",
}

def process(doc_id, sha):
    work = ROOT / ".work" / sha
    work.mkdir(parents=True, exist_ok=True)
    source = work / "source.pdf"
    processed = work / "processed.pdf"
    sidecar = work / "ocr.txt"
    try:
        if storage.enabled():
            storage.download_file(f"{sha}.pdf", source)
        else:
            source = ROOT / "samples" / f"{sha}.pdf"
        source_in_container = "/data/" + source.relative_to(ROOT).as_posix()
        processed_in_container = "/data/" + processed.relative_to(ROOT).as_posix()
        sidecar_in_container = "/data/" + sidecar.relative_to(ROOT).as_posix()
        subprocess.run([
            "docker", "run", "--rm", "-v", f"{ROOT}:/data", "jbarlow83/ocrmypdf",
            "-l", "eng+fra", "--force-ocr", "--jobs", "2",
            "--sidecar", sidecar_in_container, source_in_container, processed_in_container],
            check=True)
        text = sidecar.read_text(encoding="utf-8")
        if storage.enabled():
            storage.put_file(f"{sha}.ocr.pdf", processed)
        else:
            shutil.copy2(processed, ROOT / "out" / f"{sha}.pdf")
            shutil.copy2(sidecar, ROOT / "out" / f"{sha}.txt")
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
    finally:
        shutil.rmtree(work, ignore_errors=True)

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
