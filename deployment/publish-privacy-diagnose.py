#!/usr/bin/env python3
"""Read-only metadata to diagnose a scoped privacy publication."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
spec = importlib.util.spec_from_file_location('publisher', Path(__file__).with_name('publish-privacy.py'))
m = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = m
spec.loader.exec_module(m)
assert os.geteuid() == 0
mask = os.umask(0)
os.umask(mask)
print(json.dumps({'umask': oct(mask)}))
dump = subprocess.run(['nginx', '-T'], check=True, capture_output=True, text=True).stdout
tree, sources = m.nginx_tree(dump)
for host in ['roofing.zodo.ca', 'zodo.ca', 'sales.zodo.ca']:
 server = m.select_server(tree, host)
 def routing(nodes):
  return [{'words': n.words, 'children': routing(n.children)} for n in nodes
          if n.words[0] in {'root', 'alias', 'location', 'if', 'return', 'try_files', 'deny', 'allow', 'error_page', 'expires'}]
 print(json.dumps({'host': host, 'routing': routing(server.children)}))
 for node in server.children:
  if node.words[0] == 'root':
   root = Path(node.words[1]).resolve()
   for path in [root, root/'legal', root/'legal/legal.css', root/'assets']:
    print(json.dumps({'path': str(path), 'mode': oct(path.stat().st_mode & 0o7777) if path.exists() else None}))
for node in m.flatten(tree):
 if node.words[0] == 'map' and node.words[-1] in {'$zodo_known_route', '$zodo_shared_known_route'}:
  print(json.dumps({'route_map': node.words, 'rules': [n.words for n in node.children if 'legal' in ' '.join(n.words) or n.words[0] in {'default', '~^1:'}]}))
backups = sorted((m.BACKUP_ROOT/'roofing').glob('*/manifest.json'), key=lambda p:p.stat().st_mtime, reverse=True)
for path in backups[:1]:
 manifest=json.loads(path.read_text())
 mismatches=[]
 for record in manifest['records']:
  current=Path(record['path'])
  actual=m.sha(current.read_bytes()) if current.is_file() else None
  if actual!=record['old']: mismatches.append(record['path'])
 print(json.dumps({'backup':str(path.parent),'status':manifest['status'],'restoration_mismatches':mismatches}))
