import hashlib, pathlib, re, psycopg

DB = "postgresql://postgres:change-me@127.0.0.1:55432/postgres"
PATTERNS = {
    "UPI": r"\b[1-5] ?/ ?\d{1,2} ?/ ?\d{1,2} ?/ ?\d{1,2} ?/ ?\d{1,6}\b",
    "ORG": r"\b\d{5,6}[A-Z]? ?/ ?\d{4} ?/ ?ORG\b",
}

with psycopg.connect(DB) as db:
    for txt in pathlib.Path("out").glob("*.txt"):
        pdf = pathlib.Path("samples") / f"{txt.stem}.pdf"
        if not pdf.exists():
            continue
        sha = hashlib.sha256(pdf.read_bytes()).hexdigest()
        row = db.execute(
            "insert into documents (filename, sha256) values (%s, %s) "
            "on conflict (sha256) do nothing returning id", (pdf.name, sha)).fetchone()
        if not row:
            print("Already loaded:", pdf.name)
            continue
        pages = txt.read_text(encoding="utf-8").split("\f")
        for page, content in enumerate(pages, 1):
            if not content.strip():
                continue
            db.execute("insert into pages values (%s, %s, %s)", (row[0], page, content))
            for kind, rx in PATTERNS.items():
                for value in re.findall(rx, content):
                    db.execute(
                        "insert into entities (document_id, type, value, page) "
                        "values (%s, %s, %s, %s) on conflict do nothing",
                        (row[0], kind, value.replace(" ", ""), page))
        print("Loaded:", pdf.name)
