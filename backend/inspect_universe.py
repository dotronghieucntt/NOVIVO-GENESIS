import sqlite3
import json
from datetime import datetime

conn = sqlite3.connect('content_planner.db')
cur = conn.cursor()

# List all tables
cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
tables = [r[0] for r in cur.fetchall()]
print("Tables:", tables)

# Check which tables have universe_id column
for t in tables:
    try:
        cur.execute(f"PRAGMA table_info({t})")
        cols = [c[1] for c in cur.fetchall()]
        if 'universe_id' in cols:
            print(f"  {t}: {cols}")
    except:
        pass

conn.close()
