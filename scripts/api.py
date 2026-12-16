import psycopg
from fastapi import FastAPI

DB = "postgresql://postgres:change-me@127.0.0.1:55432/postgres"
app = FastAPI()

@app.get("/search")
def search(q: str):
    with psycopg.connect(DB) as db:
        rows = db.execute(
            "select distinct d.filename, p.page from pages p "
            "join documents d on d.id = p.document_id "
            "where strpos(lower(p.content), lower(%s)) > 0 "
            "order by 1, 2", (q.strip(),)).fetchall()
    return [{"file": f, "page": n} for f, n in rows]
