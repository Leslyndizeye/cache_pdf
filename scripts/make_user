import getpass, secrets
from auth import hash_password, init
from db import connect

init()
name = input("User name: ").strip()
password = getpass.getpass("Password (12+ characters): ")
if not name or len(password) < 12:
    raise SystemExit("Not saved: give a name and at least 12 characters.")
role = input("Role (admin or viewer): ").strip().lower()
if role not in ("admin", "viewer"):
    raise SystemExit("Not saved: type admin or viewer.")
salt = secrets.token_hex(16)
with connect() as db:
    db.execute("insert into users values (%s, %s, %s) on conflict (name) do update "
               "set salt = excluded.salt, hash = excluded.hash", (name, salt, hash_password(password, salt)))
    db.execute("update users set role = %s where name = %s", (role, name))
print("Saved user:", name, "as", role)