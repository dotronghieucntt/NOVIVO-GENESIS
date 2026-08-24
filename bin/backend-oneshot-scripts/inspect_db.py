from database import SessionLocal
from sqlalchemy import text

db = SessionLocal()

# List all tables
tables = db.execute(text("SELECT name FROM sqlite_master WHERE type='table'")).fetchall()
print("Tables:", [t[0] for t in tables])
print()

# Check KnowledgeSource (source group membership)
for table_name in [t[0] for t in tables]:
    if "source" in table_name.lower() or "group" in table_name.lower():
        count = db.execute(text(f"SELECT COUNT(*) FROM {table_name}")).scalar()
        cols = db.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
        print(f"Table {table_name}: {count} rows, cols:", [c[1] for c in cols])
        rows = db.execute(text(f"SELECT * FROM {table_name} LIMIT 5")).fetchall()
        for r in rows:
            print("  ", r)
        print()

db.close()
