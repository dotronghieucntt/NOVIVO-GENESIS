"""
Fix mojibake in all backend service Python files.
The files were UTF-8, opened as cp1252/latin-1 (interpreted wrong), re-saved as UTF-8.
We reverse that using the CP1252 back-mapping table.
"""
import os
import glob

# CP1252 special chars (0x80-0x9F) that differ from Latin-1 — map back to original bytes
CP1252_BACK = {
    '\u20ac': 0x80, '\u201a': 0x82, '\u0192': 0x83, '\u201e': 0x84,
    '\u2026': 0x85, '\u2020': 0x86, '\u2021': 0x87, '\u02c6': 0x88,
    '\u2030': 0x89, '\u0160': 0x8a, '\u2039': 0x8b, '\u0152': 0x8c,
    '\u017d': 0x8e, '\u2018': 0x91, '\u2019': 0x92, '\u201c': 0x93,
    '\u201d': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97,
    '\u02dc': 0x98, '\u2122': 0x99, '\u0161': 0x9a, '\u203a': 0x9b,
    '\u0153': 0x9c, '\u017e': 0x9e, '\u0178': 0x9f,
}

# Also map control chars U+0080..U+009F that appear literally (the \x9d case)
for i in range(0x80, 0xa0):
    ch = chr(i)
    if ch not in CP1252_BACK:
        CP1252_BACK[ch] = i

def decode_mojibake(text):
    buf = bytearray()
    for ch in text:
        cp = ord(ch)
        if cp <= 0xFF:
            buf.append(cp)
        elif ch in CP1252_BACK:
            buf.append(CP1252_BACK[ch])
        else:
            # Genuine unicode char — encode as UTF-8 (shouldn't be mojibake)
            buf.extend(ch.encode('utf-8'))
    return buf.decode('utf-8')

TARGETS = [
    'backend/services/graph_service.py',
    'backend/services/formula_service.py',
    'backend/services/technique_service.py',
    'backend/services/ext_library_service.py',
    'backend/services/learning_service.py',
    'backend/services/failure_service.py',
    'backend/services/rag_service.py',
    'backend/services/founder_voice_service.py',
    'backend/services/orchestrator_service.py',
]

base = os.path.dirname(os.path.abspath(__file__))
fixed_count = 0
for rel in TARGETS:
    path = os.path.join(base, rel)
    if not os.path.exists(path):
        print(f"SKIP (not found): {rel}")
        continue
    with open(path, encoding='utf-8') as f:
        text = f.read()
    try:
        fixed = decode_mojibake(text)
        if fixed != text:
            with open(path, 'w', encoding='utf-8') as f:
                f.write(fixed)
            print(f"FIXED: {rel}")
            fixed_count += 1
        else:
            print(f"OK (no change): {rel}")
    except Exception as e:
        print(f"ERROR {rel}: {e}")

print(f"\nDone. {fixed_count} files fixed.")



