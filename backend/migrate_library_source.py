"""One-time migration: add library_source column to universes table."""
import sqlite3

db_path = "content_planner.db"
conn = sqlite3.connect(db_path)
cur = conn.cursor()
cols = [row[1] for row in cur.execute("PRAGMA table_info(universes)").fetchall()]
if "library_source" not in cols:
    cur.execute("ALTER TABLE universes ADD COLUMN library_source TEXT NOT NULL DEFAULT 'internal'")
    conn.commit()
    print("Migration OK — library_source column added")
else:
    print("Column already exists")
conn.close()
