import sqlite3
conn = sqlite3.connect('content_planner.db')
cur = conn.cursor()
cur.execute("SELECT key, value FROM system_settings WHERE key = 'review_enabled'")
row = cur.fetchone()
print('Current:', row)
if row:
    cur.execute("UPDATE system_settings SET value = 'false' WHERE key = 'review_enabled'")
else:
    cur.execute("INSERT INTO system_settings (key, value) VALUES ('review_enabled', 'false')")
conn.commit()
print('Done: review_enabled = false')
conn.close()
