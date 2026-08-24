"""
Corrective fix: Tooltip wrappers that got className="w-full" but wrap a select/input
with w-auto or explicit fixed width (w-28, w-32, w-36, w-40, w-48) should NOT have w-full.
These are filter/header selects in flex rows — they must stay inline/auto-width.
"""
import re
import glob
import os

FIXED_WIDTH_CLASSES = ('w-auto', 'w-28', 'w-32', 'w-36', 'w-40', 'w-44', 'w-48', 'w-52', 'w-56', 'w-60')

def fix_file(path):
    with open(path, encoding='utf-8') as f:
        lines = f.readlines()

    changed = 0
    new_lines = list(lines)

    for i, line in enumerate(lines):
        s = line.strip()

        # Tooltip with className="w-full" wrapping a select/input with fixed/auto width
        if not re.search(r'<Tooltip\b', s):
            continue
        if 'className="w-full"' not in s and "className='w-full'" not in s:
            continue
        if not s.endswith('>'):
            continue

        for j in range(i + 1, min(i + 5, len(lines))):
            ns = lines[j].strip()
            if not ns:
                continue

            is_select = bool(re.search(r'<select\b', ns))
            is_input  = bool(re.search(r'<input\b', ns))

            if not (is_select or is_input):
                break

            # Check if the element has w-auto or a fixed width class (not w-full)
            has_fixed_width = any(f' {w}' in ns or f'"{w}' in ns or f'{w} ' in ns for w in FIXED_WIDTH_CLASSES)
            has_wfull = 'w-full' in ns

            if has_fixed_width and not has_wfull:
                # Remove className="w-full" from the Tooltip tag
                original = lines[i]
                fixed = original.replace(' className="w-full"', '').replace(" className='w-full'", '')
                if fixed != original:
                    new_lines[i] = fixed
                    changed += 1
            break

    if changed:
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.writelines(new_lines)

    return changed

total_changed = 0
total_files = 0
for path in sorted(glob.glob('frontend/src/pages/*.jsx')):
    n = fix_file(path)
    if n:
        fname = os.path.basename(path)
        print(f'  {fname}: {n} fixes')
        total_changed += n
        total_files += 1

print(f'\nTotal: {total_changed} fixes across {total_files} files')
