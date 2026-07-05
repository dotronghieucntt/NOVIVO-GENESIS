"""
Fix Tooltip wrappers around input/textarea/select that are missing className="w-full".
Logic:
 - If wrapped element has w-full → add className="w-full" to Tooltip
 - If wrapped element has w-auto or no w-full → add className="w-full" only for input/textarea
   (select with w-auto are filter dropdowns, leave them alone)
 - If Tooltip already has className= → skip
"""
import re
import glob
import os

def fix_file(path):
    with open(path, encoding='utf-8') as f:
        lines = f.readlines()

    changed = 0
    new_lines = list(lines)

    for i, line in enumerate(lines):
        s = line.strip()

        # Must be a Tooltip opening tag that closes on this line, no existing className, no w-full/block
        if not re.search(r'<Tooltip\b', s):
            continue
        if not s.endswith('>'):
            continue
        if 'className=' in s:
            continue
        if 'w-full' in s or 'block' in s:
            continue

        # Look ahead for the wrapped element
        for j in range(i + 1, min(i + 5, len(lines))):
            ns = lines[j].strip()
            if not ns:
                continue

            # Identify element type
            is_input_or_textarea = bool(re.search(r'<(input|textarea)\b', ns))
            is_select = bool(re.search(r'<select\b', ns))

            if not (is_input_or_textarea or is_select):
                break  # Not a form element

            # Determine desired className
            if 'w-full' in ns:
                add_class = 'w-full'
            elif is_input_or_textarea:
                add_class = 'w-full'  # inputs/textareas should always stretch
            else:
                # select with w-auto — it's a filter dropdown, still wrap w-full so tooltip doesn't clip
                add_class = 'w-full'

            # Insert className before closing >
            original = lines[i]
            fixed = re.sub(r'>\s*$', f' className="{add_class}">', original.rstrip())
            if original.endswith('\n'):
                fixed += '\n'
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
