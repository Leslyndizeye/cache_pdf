import re
from fastapi import HTTPException, Request
from pydantic import BaseModel, Field
from db import connect

FORBIDDEN_FILENAME_CHARS = re.compile(r'[\\/:*?"<>|]')

class ReviewPayload(BaseModel):
    display_name: str = Field(default="", max_length=80)

def clean_display_name(value):
    if not isinstance(value, str) or len(value) > 80:
        raise HTTPException(400, "Display name must be 80 characters or fewer.")
    cleaned = re.sub(r"[\x00-\x1f\x7f-\x9f]", " ", value)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = FORBIDDEN_FILENAME_CHARS.sub("", cleaned).strip()
    cleaned = re.sub(r"[\W_]+$", "", cleaned, flags=re.UNICODE)
    if not cleaned or len(cleaned) > 80:
        raise HTTPException(400, "Display name must contain a visible character and be 80 characters or fewer.")
    return cleaned

def setup(app):
    @app.post("/review/{doc_id}")
    def review(doc_id: int, request: Request, payload: ReviewPayload):
        display_name = clean_display_name(payload.display_name) if payload.display_name else ""
        with connect() as db:
            if not db.execute("select 1 from documents where id = %s", (doc_id,)).fetchone():
                raise HTTPException(404, "Document not found.")
            if display_name:
                db.execute("update documents set display_name = %s where id = %s", (display_name, doc_id))
                db.execute("insert into audit_log (name, action, detail) values (%s, %s, %s)",
                           (request.state.user_name, "display name change", f"document_id={doc_id}"))
        return {"message": "Saved."}
