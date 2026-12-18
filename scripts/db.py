import contextlib, os, pathlib, pg8000.dbapi
from dotenv import load_dotenv

load_dotenv(pathlib.Path(__file__).resolve().parent.parent / ".env")

class DB:
    def __init__(self, cursor):
        self.cursor = cursor

    def execute(self, sql, params=()):
        self.cursor.execute(sql, params)
        return self.cursor

@contextlib.contextmanager
def connect():
    con = pg8000.dbapi.connect(user="postgres", password=os.environ["DB_PASSWORD"],
                               host="127.0.0.1", port=55432, database="postgres")
    try:
        yield DB(con.cursor())
        con.commit()
    finally:
        con.close()