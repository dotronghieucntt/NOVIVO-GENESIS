import sqlite3
import json

conn = sqlite3.connect('content_planner.db')
cur = conn.cursor()

cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
tables = [r[0] for r in cur.fetchall()]
print("ALL TABLES:", tables)

# Check all columns per table
for t in tables:
    cur.execute(f"PRAGMA table_info({t})")
    cols = [(c[1], c[2]) for c in cur.fetchall()]
    print(f"\n--- {t} ---")
    for col in cols:
        print(f"  {col[0]} ({col[1]})")

conn.close()
