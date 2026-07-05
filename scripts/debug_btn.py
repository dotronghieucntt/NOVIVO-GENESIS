"""Debug BTN_PRIMARY matching."""
import re
import os

pages_dir = r"c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages"

for fname in os.listdir(pages_dir):
    if fname != "TrainingPage.jsx":
        continue
    fpath = os.path.join(pages_dir, fname)
    with open(fpath, "r", encoding="utf-8") as f:
        content = f.read()
    
    # Check raw content
    idx = content.find("BTN_PRIMARY")
    if idx >= 0:
        snippet = content[idx:idx+200]
        print(f"Found BTN_PRIMARY at {idx}:")
        print(repr(snippet[:100]))
    else:
        print("BTN_PRIMARY not found!")
    
    # Try the regex
    pattern = re.compile(r"(const BTN_PRIMARY\s*=\s*')[^']+(')")
    m = pattern.search(content)
    if m:
        print(f"Regex matched: {m.group(0)[:80]}")
    else:
        print("Regex NO MATCH")
    break
