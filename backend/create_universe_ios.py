import sqlite3
import json
from datetime import datetime

conn = sqlite3.connect('content_planner.db')
cur = conn.cursor()

now = datetime.utcnow().isoformat()
voice = json.dumps({"tone": "professional", "style": "authoritative", "language": "vi"})
visual = json.dumps({"palette": "dark", "mood": "trustworthy"})

cur.execute(
    """
    INSERT INTO universes
        (name, slug, description, genre, platform, target_platform,
         status, conflict_level, episode_count, lore_summary,
         voice_profile, visual_style, created_at, updated_at,
         unspoken_laws, library_source)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """,
    (
        "iOS",
        "ios",
        "Vu tru noi dung cho nen tang iOS — UDA Certification",
        "Educational / B2B",
        "iOS",
        "tiktok",
        "active",
        3,
        0,
        "Vu tru tap trung vao noi dung chung nhan ISO, kiem dinh chat luong va cac tieu chuan quoc te danh cho doanh nghiep Viet Nam.",
        voice,
        visual,
        now,
        now,
        "[]",
        "external",
    ),
)

conn.commit()
new_id = cur.lastrowid
print(f"Created universe 'iOS' with ID: {new_id}")
conn.close()
