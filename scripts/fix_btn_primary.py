"""Fix BTN_PRIMARY to standard violet→cyan across all page JSX files."""
import re
import os

pages_dir = r"c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages"
standard = (
    "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm "
    "bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 "
    "text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
)

pattern = re.compile(r"(const BTN_PRIMARY\s*=\s*')[^']+(')")
fixed = 0

for fname in os.listdir(pages_dir):
    if not fname.endswith(".jsx"):
        continue
    fpath = os.path.join(pages_dir, fname)
    with open(fpath, "r", encoding="utf-8") as f:
        content = f.read()
    new_content, n = pattern.subn(lambda m: m.group(1) + standard + m.group(2), content)
    if n > 0 and new_content != content:
        with open(fpath, "w", encoding="utf-8") as f:
            f.write(new_content)
        print(f"Fixed: {fname}")
        fixed += 1

print(f"\nTotal fixed: {fixed}")
