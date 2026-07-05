import sqlite3

conn = sqlite3.connect('content_planner.db')
cur = conn.cursor()

# Fix macro_arcs: 'rising' -> 'khai_sinh'
cur.execute("UPDATE macro_arcs SET current_stage='khai_sinh' WHERE current_stage='rising'")
print('macro_arcs fixed:', cur.rowcount, 'rows')

# Fix viral_rules: map invalid categories to valid ones
cur.execute("UPDATE viral_rules SET category='retention' WHERE category='content'")
print('viral_rules content->retention:', cur.rowcount, 'rows')

cur.execute("UPDATE viral_rules SET category='structure' WHERE category='format'")
print('viral_rules format->structure:', cur.rowcount, 'rows')

cur.execute("UPDATE viral_rules SET category='engagement' WHERE category='brand'")
print('viral_rules brand->engagement:', cur.rowcount, 'rows')

conn.commit()
conn.close()
print('All fixes committed.')
