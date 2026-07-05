import re, glob

files_to_fix = ['AudiencePage.jsx', 'CalendarPage.jsx', 'DepartmentPage.jsx', 'DramaPage.jsx', 'EvolutionPage.jsx']
for fname in files_to_fix:
    path = 'frontend/src/pages/' + fname
    with open(path, encoding='utf-8') as f:
        lines = f.readlines()
    changed = 0
    new_lines = list(lines)
    for i, line in enumerate(lines):
        s = line.strip()
        if re.search(r'<Tooltip\b', s) and 'w-full' in s and s.endswith('>'):
            for j in range(i+1, min(i+5, len(lines))):
                ns = lines[j].strip()
                if not ns:
                    continue
                if re.search(r'<select\b', ns) and 'minWidth' in ''.join(lines[j:j+6]):
                    fixed = lines[i].replace(' className="w-full"', '')
                    if fixed != lines[i]:
                        new_lines[i] = fixed
                        changed += 1
                break
    if changed:
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.writelines(new_lines)
        print(fname + ': ' + str(changed) + ' fixes')
    else:
        print(fname + ': no match (check manually)')
