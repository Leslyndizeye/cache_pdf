import contextlib, pg8000.dbapi

class DB:
    def __init__(self, cursor):
        self.cursor = cursor

    def execute(self, sql, params=()):
        self.cursor.execute(sql, params)
        return self.cursor

@contextlib.contextmanager
def connect():
    con = pg8000.dbapi.connect(user="postgres", password="change-me",
                               host="127.0.0.1", port=55432, database="postgres")
    try:
        yield DB(con.cursor())
        con.commit()
    finally:
        con.close()
