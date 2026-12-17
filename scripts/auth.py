import hashlib, hmac, secrets
from fastapi import Form, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse
from db import connect

TABLES = [
    "create table if not exists users (name text primary key, salt text not null, hash text not null)",
    "create table if not exists sessions (token text primary key, name text not null references users(name) "
    "on delete cascade, expires timestamptz not null)",
    "create table if not exists audit_log (id bigserial primary key, name text, action text not null, "
    "detail text, at timestamptz not null default now())",
]

def init():
    with connect() as db:
        for sql in TABLES:
            db.execute(sql)
        db.execute("alter table users add column if not exists role text not null default 'admin'")

def hash_password(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex()

def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()

def log(db, name, action, detail=""):
    db.execute("insert into audit_log (name, action, detail) values (%s, %s, %s)", (name, action, detail))

def who(token):
    with connect() as db:
        row = db.execute("select name from sessions where token = %s and expires > now()",
                         (digest(token),)).fetchone()
    return row[0] if row else None

def is_viewer(name):
    with connect() as db:
        row = db.execute("select role from users where name = %s", (name,)).fetchone()
    return not row or row[0] != "admin"

def record(name, action, detail):
    with connect() as db:
        log(db, name, action, detail)

def page(message=""):
    return HTMLResponse(f"""<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Sign in</title>
<style>:root{{color-scheme:light dark}}body{{font-family:system-ui;max-width:320px;margin:15vh auto;padding:16px}}
input,button{{width:100%;box-sizing:border-box;padding:12px;margin:6px 0}}
button{{background:#1d7347;color:#fff;border:0;border-radius:8px}}</style>
<h1>DocFinder RW</h1><p>{message}</p>
<form method="post" action="/login"><input name="name" placeholder="User name" required>
<input name="password" type="password" placeholder="Password" required><button>Sign in</button></form>""")

def setup(app):
    init()

    @app.middleware("http")
    async def require_login(request: Request, call_next):
        path = request.url.path
        if path in ("/login", "/favicon.ico"):
            return await call_next(request)
        name = await run_in_threadpool(who, request.cookies.get("session", ""))
        if not name:
            if path == "/":
                return RedirectResponse("/login")
            return JSONResponse({"detail": "Please sign in."}, 401)
        if (path == "/upload" or path.startswith("/review/")) and await run_in_threadpool(is_viewer, name):
            await run_in_threadpool(record, name, "refused", path)
            return JSONResponse({"detail": "Your account can only view documents."}, 403)
        response = await call_next(request)
        if path in ("/search", "/upload", "/logout") or path.startswith("/file/"):
            detail = f"{path}?{request.url.query} -> {response.status_code}"
            await run_in_threadpool(record, name, path.split("/")[1], detail)
        return response

    @app.get("/login")
    def login_page():
        return page()

    @app.post("/login")
    def login(name: str = Form(), password: str = Form()):
        with connect() as db:
            fails = db.execute("select count(*) from audit_log where name = %s and action = 'login failed' "
                               "and at > now() - interval '15 minutes'", (name,)).fetchone()[0]
            if fails >= 5:
                return page("Too many attempts. Wait 15 minutes.")
            user = db.execute("select salt, hash from users where name = %s", (name,)).fetchone()
            if not user or not hmac.compare_digest(hash_password(password, user[0]), user[1]):
                log(db, name, "login failed")
                return page("Wrong user name or password.")
            token = secrets.token_urlsafe(32)
            db.execute("insert into sessions values (%s, %s, now() + interval '8 hours')",
                       (digest(token), name))
            log(db, name, "login")
        response = RedirectResponse("/", 303)
        response.set_cookie("session", token, httponly=True, samesite="strict", max_age=8 * 3600)
        return response

    @app.get("/logout")
    def logout(request: Request):
        with connect() as db:
            db.execute("delete from sessions where token = %s",
                       (digest(request.cookies.get("session", "")),))
        response = RedirectResponse("/login")
        response.delete_cookie("session")
        return response