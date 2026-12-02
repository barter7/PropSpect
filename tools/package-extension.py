#!/usr/bin/env python3
"""Builds PropSpector's two zips in dist/ (tests left out):
  propspector-<version>-store.zip    for the Chrome Web Store: manifest.json at the top, no "key"
                                     (the store gives the extension its own ID)
  propspector-<version>-install.zip  for Load unpacked: one propspector/ folder, with the fixed "key",
                                     so a new version loaded from anywhere updates the same extension
Run from the repository root: python3 tools/package-extension.py"""
import json, os, zipfile

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
ext = os.path.join(root, 'extension')
manifest = json.load(open(os.path.join(ext, 'manifest.json')))
version = manifest['version']
os.makedirs(os.path.join(root, 'dist'), exist_ok=True)


def files():
    for d, dirs, names in os.walk(ext):
        dirs[:] = sorted(x for x in dirs if x != 'test')
        for f in sorted(names):
            if f == 'README.md' or f.startswith('.'):
                continue
            full = os.path.join(d, f)
            yield full, os.path.relpath(full, ext)


def build(name, prefix, keep_key):
    out = os.path.join(root, 'dist', name)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for full, rel in files():
            arc = os.path.join(prefix, rel) if prefix else rel
            if rel == 'manifest.json':
                m = dict(manifest)
                if not keep_key:
                    m.pop('key', None)
                z.writestr(arc, json.dumps(m, indent=2) + '\n')
            else:
                z.write(full, arc)
    print(f'dist/{name}: {len(zipfile.ZipFile(out).namelist())} files')


build(f'propspector-{version}-store.zip', '', keep_key=False)
build(f'propspector-{version}-install.zip', 'propspector', keep_key=True)
