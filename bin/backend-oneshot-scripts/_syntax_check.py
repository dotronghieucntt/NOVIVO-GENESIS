import ast, os
errs = []
ok = 0
skip_dirs = {'__pycache__', 'chroma_data', 'chroma_test_tmp', 'chroma_test2', 'dist-backend', 'build-backend', 'build-tmp'}
for root, dirs, files in os.walk('.'):
    dirs[:] = [d for d in dirs if d not in skip_dirs]
    for fn in files:
        if not fn.endswith('.py'):
            continue
        p = os.path.join(root, fn)
        try:
            src = open(p, encoding='utf-8', errors='replace').read()
            ast.parse(src)
            ok += 1
        except SyntaxError as e:
            errs.append(f'SYNTAX {p}: {e}')
if errs:
    for e in errs:
        print(e)
else:
    print(f'ALL OK - {ok} files checked')
