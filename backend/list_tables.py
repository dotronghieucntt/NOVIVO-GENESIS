import sqlite3
conn=sqlite3.connect('content_planner.db')
cur=conn.cursor()
cur.execute(chr(34)+'SELECT name FROM sqlite_master WHERE type='+chr(39)+'table'+chr(39)+chr(34))
print([r[0] for r in cur.fetchall()])
conn.close()
