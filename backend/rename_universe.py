import sqlite3
conn = sqlite3.connect('content_planner.db')
cur = conn.cursor()
cur.execute("UPDATE universes SET name=? WHERE id=4", ("Chứng chỉ ISO",))
conn.commit()
print('Updated:', cur.rowcount, 'row')
cur.execute('SELECT id, name FROM universes WHERE id=4')
print('New name:', cur.fetchone())
conn.close()
