import re

targets = {
    'frontend/src/pages/AcademyPage.jsx':          [475, 1011, 1085],
    'frontend/src/pages/AdminPage.jsx':             [436, 675],
    'frontend/src/pages/AnalyticsPage.jsx':         [463],
    'frontend/src/pages/ControlCenterPage.jsx':     [880],
    'frontend/src/pages/DistributionPage.jsx':      [965],
    'frontend/src/pages/EmployeeWorkflowPage.jsx':  [434],
    'frontend/src/pages/FormulaPage.jsx':           [672, 854],
    'frontend/src/pages/FounderVoicePage.jsx':      [348, 742],
    'frontend/src/pages/ProductionPage.jsx':        [249, 330, 470, 551, 597],
    'frontend/src/pages/SettingsPage.jsx':          [344],
    'frontend/src/pages/TechniquePage.jsx':         [682, 993],
}

total_fixed = 0
for path, line_numbers in targets.items():
    with open(path, encoding='utf-8') as f:
        lines = f.readlines()
    changed = 0
    for ln in line_numbers:
        idx = ln - 1
        line = lines[idx]
        if 'w-full' in line:
            print(f'  SKIP (already has w-full): {path}:{ln}')
            continue
        if 'className=' in line:
            # Append w-full to existing className value
            line = re.sub(r'className="([^"]+)"', lambda m: f'className="{m.group(1)} w-full"', line)
            print(f'  EXTEND className: {path}:{ln}')
        else:
            # Insert className="w-full" before closing >
            line = re.sub(r'>\s*\n$', ' className="w-full">\n', line)
            print(f'  ADD className: {path}:{ln}')
        lines[idx] = line
        changed += 1
    if changed:
        with open(path, 'w', encoding='utf-8', newline='') as f:
            f.writelines(lines)
        print(f'  Saved {path} ({changed} fixes)')
    total_fixed += changed

print(f'\nTotal fixed: {total_fixed}')
