"""Debug the substitution."""
import re
import os

pages_dir = r"c:\Users\HIEU\Desktop\NOVIVO GENESIS\frontend\src\pages"
standard = (
    "inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-semibold text-sm "
    "bg-gradient-to-r from-violet-600 to-cyan-600 hover:from-violet-500 hover:to-cyan-500 "
    "text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
)

fpath = os.path.join(pages_dir, "TrainingPage.jsx")
with open(fpath, "r", encoding="utf-8") as f:
    content = f.read()

pattern = re.compile(r"(const BTN_PRIMARY\s*=\s*')[^']+(')")
m = pattern.search(content)
if m:
    print(f"Group 1: {repr(m.group(1))}")
    print(f"Group 2: {repr(m.group(2))}")
    old_val = m.group(0)[len(m.group(1)):-len(m.group(2))]
    print(f"Old value: {old_val[:80]}")
    print(f"Standard:  {standard[:80]}")
    print(f"Same? {old_val == standard}")

new_content, n = pattern.subn(lambda m: m.group(1) + standard + m.group(2), content)
print(f"\nSubstitutions: {n}")
print(f"Content changed: {new_content != content}")
