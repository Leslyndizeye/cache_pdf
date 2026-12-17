import getpass, secrets
from auth import hash_password, init
from db import connect

init()
name = input("User name: ").strip()
password = getpass.getpass("Password (12+ characters): ")
if not name or len(password) < 12:
    raise SystemExit("Not saved: give a name and at least 12 characters.")
salt = secrets.token_hex(16)
with connect() as db:
    db.execute("insert into users values (%s, %s, %s) on conflict (name) do update "
               "set salt = excluded.salt, hash = excluded.hash", (name, salt, hash_password(password, salt)))
print("Saved user:", name)