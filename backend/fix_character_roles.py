import sqlite3

conn = sqlite3.connect('content_planner.db')
cur = conn.cursor()

# Fix all invalid character roles
fixes = [
    ("supporter", "supporting"),
    ("mentor", "supporting"),
    ("hero", "protagonist"),
    ("villain", "antagonist"),
    ("guide", "supporting"),
    ("ally", "supporting"),
    ("narrator", "supporting"),
]

for old, new in fixes:
    cur.execute("UPDATE universe_characters SET role=? WHERE role=?", (new, old))
    if cur.rowcount:
        print(f"  {old} -> {new}: {cur.rowcount} rows")

conn.commit()

# Verify
cur.execute("SELECT id, name, role FROM universe_characters")
print("\nAll characters after fix:")
for row in cur.fetchall():
    print(f"  {row}")

conn.close()
print("\nDone.")
