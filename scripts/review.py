import re
from fastapi import Body, HTTPException, Request
import auth
from db import connect

CATEGORIES = ["Mortgage registration", "Mortgage deregistration", "Auction notice", "Valuation report",
              "Ownership certificate", "Credit agreement", "Unclassified (needs review)"]

def setup(app):
    @app.post("/review/{doc_id}")
    def review(doc_id: int, request: Request, category: str = Body(""), upi: str = Body("")):
        upi = upi.replace(" ", "")
        if category and category not in CATEGORIES:
            raise HTTPException(400, "Unknown category.")
        if upi and not re.fullmatch(r"[1-5]/\d{1,2}/\d{1,2}/\d{1,2}/\d{1,6}", upi):
            raise HTTPException(400, "A UPI looks like 1/02/03/04/1234.")
        with connect() as db:
            if not db.execute("select 1 from documents where id = %s", (doc_id,)).fetchone():
                raise HTTPException(404, "Document not found.")
            if category:
                db.execute("update documents set category = %s where id = %s", (category, doc_id))
            if upi:
                db.execute("insert into entities (document_id, type, value, page) "
                           "values (%s, 'UPI', %s, 1) on conflict do nothing", (doc_id, upi))
        name = auth.who(request.cookies.get("session", ""))
        auth.record(name, "review", f"document {doc_id}: category={category} upi={upi}")
        return {"message": "Saved."}