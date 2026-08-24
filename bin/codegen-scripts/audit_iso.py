import glob, re
from collections import defaultdict

patterns = [
    r'\bISO\b',
    r'ch\u1ee9ng nh\u1eadn',
    r'ti\u00eau chu\u1ea9n s\u1ea3n ph\u1ea9m',
    r'UDACERT',
    r'udacert',
]

skip_paths = ['seed_', 'inspect_db', '_syntax_check', 'venv\\', '/venv/']
skip_line_patterns = [
    r'\.isoformat\(',      # Python datetime method
    r'episode_id',         # DB field
    r'episode_number',     # DB field
    r'episode_count',      # DB field
    r'episode_title',      # DB field
    r'episode_num',        # variable
]

results = []
for path in glob.glob('backend/**/*.py', recursive=True):
    if any(x in path for x in skip_paths):
        continue
    try:
        with open(path, encoding='utf-8') as f:
            lines = f.readlines()
        for i, line in enumerate(lines, 1):
            stripped = line.strip()
            if stripped.startswith('#'):
                continue
            if any(re.search(p, line) for p in skip_line_patterns):
                continue
            for pat in patterns:
                if re.search(pat, line, re.IGNORECASE):
                    results.append((path, i, line.rstrip()))
                    break
    except Exception:
        pass

by_file = defaultdict(list)
for path, lineno, text in results:
    by_file[path].append((lineno, text))

for path in sorted(by_file):
    print(f'\n=== {path} ===')
    for lineno, text in by_file[path]:
        print(f'  L{lineno}: {text[:130]}')

print(f'\nTotal hits: {len(results)} across {len(by_file)} files')
