#!/usr/bin/env python3
"""Builds the Chrome Web Store upload: dist/propspector-<version>.zip, with manifest.json at the
zip's top level and the tests left out. Run from the repository root: python3 tools/package-extension.py"""
import json, os, zipfile

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ext = os.path.join(root, 'extension')
version = json.load(open(os.path.join(ext, 'manifest.json')))['version']
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)
out = os.path.join(root, 'dist', f'propspector-{version}.zip')
skip_dirs = {'test'}
skip_files = {'README.md'}
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for d, dirs, files in os.walk(ext):
        dirs[:] = sorted(x for x in dirs if x not in skip_dirs)
        for f in sorted(files):
            if f in skip_files or f.startswith('.'):
                continue
            full = os.path.join(d, f)
            z.write(full, os.path.relpath(full, ext))
print(f'{out}: {len(zipfile.ZipFile(out).namelist())} files')
