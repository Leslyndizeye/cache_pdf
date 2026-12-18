import hashlib
import hmac
import re
import secrets
import sys

from fastapi import Body, Form, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import HTMLResponse, JSONResponse, RedirectResponse

from db import connect

ROLES = ("admin", "user")
LOCKOUT_LIMIT = 20
LOCKOUT_MINUTES = 15
SESSION_HOURS = 8
TABLES = [
    "create table if not exists users (name text primary key, salt text not null, hash text not null)",
    "create table if not exists sessions (token text primary key, name text not null references users(name) on delete cascade, expires timestamptz not null)",
    "create table if not exists audit_log (id bigserial primary key, name text, action text not null, detail text, at timestamptz not null default now())",
    "create table if not exists auth_failures (id bigserial primary key, action text not null, subject text not null, at timestamptz not null default now())",
]


def init():
    with connect() as db:
        for sql in TABLES:
            db.execute(sql)
        # Existing accounts stay active; only newly registered accounts start pending.
        # Normalize old role names to the current two-role model.
        db.execute("alter table users add column if not exists role text not null default 'user'")
        db.execute("alter table users alter column role set default 'user'")
        db.execute("update users set role = 'user' where role = 'viewer'")
        db.execute("update users set role = 'user' where role = 'reviewer'")
        db.execute("alter table users add column if not exists status text not null default 'active'")
        db.execute("alter table users add column if not exists created_at timestamptz not null default now()")
        db.execute("create index if not exists audit_log_at_id_idx on audit_log (at desc, id desc)")
        db.execute("create index if not exists users_status_created_idx on users (status, created_at)")
        db.execute("create index if not exists auth_failures_lookup_idx on auth_failures (action, subject, at desc)")


def hash_password(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1).hex()


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def log(db, name, action, detail=""):
    db.execute("insert into audit_log (name, action, detail) values (%s, %s, %s)", (name, action, detail))


def record(name, action, detail=""):
    with connect() as db:
        log(db, name, action, detail)


def who(token):
    if not token:
        return None
    with connect() as db:
        row = db.execute(
            "select s.name from sessions s join users u on u.name = s.name "
            "where s.token = %s and s.expires > now() and u.status = 'active'",
            (digest(token),),
        ).fetchone()
    return row[0] if row else None


def user_role(name):
    with connect() as db:
        row = db.execute("select role from users where name = %s and status = 'active'", (name,)).fetchone()
    return row[0] if row else None


def _client_ip(request):
    return request.client.host if request.client else "unknown"


def _failure_count(db, action, subject):
    row = db.execute(
        "select count(*) from auth_failures where action = %s and subject = %s "
        "and at > now() - (%s * interval '1 minute')",
        (action, subject, LOCKOUT_MINUTES),
    ).fetchone()
    return row[0]


def _locked(db, action, subjects):
    return any(_failure_count(db, action, subject) >= LOCKOUT_LIMIT for subject in subjects)


def _failed_attempt(db, action, subjects, name, detail):
    for subject in set(subjects):
        db.execute("insert into auth_failures (action, subject) values (%s, %s)", (action, subject))
    log(db, name, f"{action} failed", detail)


def _clear_failures(db, action, subjects):
    for subject in set(subjects):
        db.execute("delete from auth_failures where action = %s and subject = %s", (action, subject))


def _admin_name(request):
    name = getattr(request.state, "user_name", None)
    if not name:
        raise HTTPException(401, "Please sign in.")
    if getattr(request.state, "user_role", None) != "admin":
        raise HTTPException(403, "Administrator access required.")
    return name


def create_user_interactive(role=None):
    """Create or reset an active account without accepting a password on the command line."""
    from getpass import getpass

    init()
    name = input("User name: ").strip()
    password = getpass("Password (12+ characters): ")
    if not re.fullmatch(r"[A-Za-z0-9_.-]{3,32}|[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", name) or len(password) < 12:
        raise SystemExit("Not saved: use a valid username/email and a password of at least 12 characters.")
    role = role or input("Role (admin or user): ").strip().lower()
    if role not in ROLES:
        raise SystemExit("Not saved: role must be admin or user.")
    salt = secrets.token_hex(16)
    with connect() as db:
        db.execute(
            "insert into users (name, salt, hash, role, status) values (%s, %s, %s, %s, 'active') "
            "on conflict (name) do update set salt = excluded.salt, hash = excluded.hash, "
            "role = excluded.role, status = 'active'",
            (name, salt, hash_password(password, salt), role),
        )
    print("Saved user:", name, "as", role)


if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] != "create-user":
        raise SystemExit("Usage: python scripts/auth.py create-user [--role admin|user]")
    role = None
    if len(sys.argv) == 4 and sys.argv[2] == "--role":
        role = sys.argv[3].lower()
    elif len(sys.argv) != 2:
        raise SystemExit("Usage: python scripts/auth.py create-user [--role admin|user]")
    create_user_interactive(role)


def page(message=""):
    frontend = __import__("pathlib").Path(__file__).resolve().parent.parent / "frontend" / "dist" / "index.html"
    if frontend.exists():
        return HTMLResponse(frontend.read_text(encoding="utf-8"))
    return HTMLResponse(f"""<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Sign in</title>
<style>:root{{color-scheme:light dark}}body{{font-family:system-ui;max-width:320px;margin:15vh auto;padding:16px}}
input,button{{width:100%;box-sizing:border-box;padding:12px;margin:6px 0}}
button{{background:#1d7347;color:#fff;border:0;border-radius:8px}}</style>
<h1>Finder</h1><p>{message}</p>
<form method="post" action="/login"><input name="name" placeholder="User name" required>
<input name="password" type="password" placeholder="Password" required><button>Sign in</button></form>""")


def setup(app):
    init()

    @app.middleware("http")
    async def require_login(request: Request, call_next):
        path = request.url.path
        public = path in ("/", "/login", "/register", "/favicon.ico", "/favicon.svg") or path.startswith("/assets/")
        if public:
            return await call_next(request)

        name = await run_in_threadpool(who, request.cookies.get("session", ""))
        if not name:
            await run_in_threadpool(record, None, "access denied", f"{request.method} {path}; unauthenticated")
            return JSONResponse({"detail": "Please sign in."}, 401)

        role = await run_in_threadpool(user_role, name)
        request.state.user_name = name
        request.state.user_role = role
        admin_area = path.startswith("/admin/")
        admin_write = path == "/upload" or path.startswith("/review/")
        if admin_area and role != "admin":
            await run_in_threadpool(record, name, "access denied", f"{request.method} {path}; admin required")
            return JSONResponse({"detail": "Administrator access required."}, 403)
        if admin_write and role != "admin":
            await run_in_threadpool(record, name, "access denied", f"{request.method} {path}; admin required")
            return JSONResponse({"detail": "Administrator access required."}, 403)

        response = await call_next(request)
        if path == "/search":
            query_length = len(request.query_params.get("q", ""))
            await run_in_threadpool(record, name, "search", f"query_length={query_length}; status={response.status_code}")
        elif path.startswith("/file/") and request.method != "HEAD":
            action = "download" if request.query_params.get("download", "false").lower() == "true" else "view"
            await run_in_threadpool(record, name, action, f"{path}; status={response.status_code}")
        elif path == "/upload":
            await run_in_threadpool(record, name, "upload", f"status={response.status_code}")
        elif path.startswith("/review/"):
            await run_in_threadpool(record, name, "review", f"{path}; status={response.status_code}")
        return response

    @app.get("/login")
    def login_page():
        return page()

    @app.get("/register")
    def register_page():
        return page()

    @app.post("/register")
    def register(request: Request, name: str = Form(), password: str = Form()):
        name = name.strip()
        ip = _client_ip(request)
        subjects = [f"ip:{ip}"]
        valid_name = re.fullmatch(r"[A-Za-z0-9_.-]{3,32}|[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", name)
        if not valid_name or len(password) < 12 or len(password) > 256:
            with connect() as db:
                if _locked(db, "register", subjects):
                    return JSONResponse({"detail": "Too many registration attempts. Try again later."}, 429)
                _failed_attempt(db, "register", subjects, name or None, "invalid registration fields")
            return JSONResponse({"detail": "Check the username and password requirements."}, 400)

        with connect() as db:
            if _locked(db, "register", subjects):
                return JSONResponse({"detail": "Too many registration attempts. Try again later."}, 429)
            salt = secrets.token_hex(16)
            created = db.execute(
                "insert into users (name, salt, hash, role, status) values (%s, %s, %s, 'user', 'pending') "
                "on conflict (name) do nothing returning name",
                (name, salt, hash_password(password, salt)),
            ).fetchone()
            if created:
                log(db, name, "register", "status=pending")
                _clear_failures(db, "register", subjects)
            else:
                # Keep duplicate names indistinguishable from newly queued requests.
                _failed_attempt(db, "register", subjects, name, "duplicate registration request")
        return JSONResponse(
            {"message": "Registration request received. An administrator will review it."},
            status_code=202,
        )

    @app.post("/login")
    def login(request: Request, name: str = Form(), password: str = Form()):
        name = name.strip()
        ip = _client_ip(request)
        subjects = [f"name:{name.casefold()}", f"ip:{ip}"]
        with connect() as db:
            if _locked(db, "login", subjects):
                return JSONResponse({"detail": f"Too many attempts. Wait {LOCKOUT_MINUTES} minutes before trying again."}, 429)
            user = db.execute("select salt, hash, status from users where name = %s", (name,)).fetchone()
            correct = bool(user and hmac.compare_digest(hash_password(password, user[0]), user[1]))
            if not correct:
                _failed_attempt(db, "login", subjects, name or None, "invalid credentials")
                return JSONResponse({"detail": "Wrong username or password."}, 401)
            if user[2] != "active":
                status = user[2]
                log(db, name, "login denied", f"account status={status}")
                return JSONResponse({"detail": "Your account is waiting for approval"}, 403)
            _clear_failures(db, "login", subjects)
            token = secrets.token_urlsafe(32)
            db.execute("insert into sessions values (%s, %s, now() + interval '8 hours')", (digest(token), name))
            log(db, name, "login", "success")

        response = RedirectResponse("/", 303)
        response.set_cookie("session", token, httponly=True, samesite="lax", max_age=SESSION_HOURS * 3600, path="/")
        return response

    @app.post("/logout")
    def logout(request: Request):
        token = request.cookies.get("session", "")
        name = request.state.user_name
        with connect() as db:
            db.execute("delete from sessions where token = %s", (digest(token),))
            log(db, name, "logout", "success")
        response = JSONResponse({"message": "Signed out."})
        response.delete_cookie("session", path="/")
        return response

    @app.get("/admin/requests")
    def pending_requests(request: Request):
        _admin_name(request)
        with connect() as db:
            rows = db.execute("select name, role, status, created_at from users where status = 'pending' order by created_at, name").fetchall()
        return [{"name": n, "role": r, "status": s, "created_at": at.isoformat()} for n, r, s, at in rows]

    @app.post("/admin/requests/{name}/approve")
    def approve_request(name: str, request: Request, data: dict = Body(...)):
        admin = _admin_name(request)
        role = data.get("role")
        if role not in ROLES:
            raise HTTPException(400, "Role must be admin or user.")
        with connect() as db:
            row = db.execute(
                "update users set role = %s, status = 'active' where name = %s and status = 'pending' returning name",
                (role, name),
            ).fetchone()
            if not row:
                raise HTTPException(404, "Pending registration not found.")
            log(db, admin, "approve", f"user={name}; role={role}")
        return {"message": "Account approved.", "name": name, "role": role, "status": "active"}

    @app.post("/admin/requests/{name}/reject")
    def reject_request(name: str, request: Request):
        admin = _admin_name(request)
        with connect() as db:
            row = db.execute(
                "update users set status = 'rejected' where name = %s and status = 'pending' returning name",
                (name,),
            ).fetchone()
            if not row:
                raise HTTPException(404, "Pending registration not found.")
            log(db, admin, "reject", f"user={name}")
        return {"message": "Registration rejected.", "name": name, "status": "rejected"}

    @app.get("/admin/users")
    def list_users(request: Request, status: str | None = None, role: str | None = None):
        _admin_name(request)
        clauses, params = [], []
        if status:
            if status not in ("pending", "active", "rejected"):
                raise HTTPException(400, "Invalid account status.")
            clauses.append("status = %s")
            params.append(status)
        if role:
            if role not in ROLES:
                raise HTTPException(400, "Role must be admin or user.")
            clauses.append("role = %s")
            params.append(role)
        where = f" where {' and '.join(clauses)}" if clauses else ""
        with connect() as db:
            rows = db.execute(f"select name, role, status, created_at from users{where} order by name", tuple(params)).fetchall()
        return [{"name": n, "role": r, "status": s, "created_at": at.isoformat()} for n, r, s, at in rows]

    @app.patch("/admin/users/{name}/role")
    def change_role(name: str, request: Request, data: dict = Body(...)):
        admin = _admin_name(request)
        role = data.get("role")
        if role not in ROLES:
            raise HTTPException(400, "Role must be admin or user.")
        with connect() as db:
            row = db.execute("update users set role = %s where name = %s returning status", (role, name)).fetchone()
            if not row:
                raise HTTPException(404, "User not found.")
            log(db, admin, "role change", f"user={name}; role={role}")
        return {"name": name, "role": role, "status": row[0]}

    @app.post("/admin/users/{name}/deactivate")
    def deactivate_user(name: str, request: Request):
        admin = _admin_name(request)
        if name == admin:
            raise HTTPException(400, "An administrator cannot deactivate their own account.")
        with connect() as db:
            row = db.execute("update users set status = 'rejected' where name = %s and status <> 'rejected' returning name", (name,)).fetchone()
            if not row:
                raise HTTPException(404, "Active user not found.")
            db.execute("delete from sessions where name = %s", (name,))
            log(db, admin, "deactivate", f"user={name}; status=rejected")
        return {"name": name, "status": "rejected"}

    @app.delete("/admin/users/{name}")
    def delete_user(name: str, request: Request):
        admin = _admin_name(request)
        if name == admin:
            raise HTTPException(400, "You cannot delete your own account.")
        with connect() as db:
            row = db.execute("delete from users where name = %s returning name", (name,)).fetchone()
            if not row:
                raise HTTPException(404, "User not found.")
            log(db, admin, "delete user", f"user={name}")
        return {"name": name, "message": "User deleted."}

    @app.get("/admin/audit")
    def audit_events(
        request: Request,
        action: str | None = None,
        name: str | None = None,
        limit: int = Query(15, ge=1, le=100),
        offset: int = Query(0, ge=0),
    ):
        _admin_name(request)
        clauses, params = [], []
        if action:
            clauses.append("action = %s")
            params.append(action)
        if name:
            clauses.append("name ilike %s")
            params.append(f"%{name}%")
        where = f" where {' and '.join(clauses)}" if clauses else ""
        with connect() as db:
            total = db.execute(f"select count(*) from audit_log{where}", tuple(params)).fetchone()[0]
            rows = db.execute(
                f"select id, name, action, detail, at from audit_log{where} order by at desc, id desc limit %s offset %s",
                tuple(params + [limit, offset]),
            ).fetchall()
        return {
            "total": total,
            "limit": limit,
            "offset": offset,
            "items": [{"id": i, "name": n, "action": a, "detail": d, "at": at.isoformat()} for i, n, a, d, at in rows],
        }
