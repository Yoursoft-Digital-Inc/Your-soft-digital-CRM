#!/usr/bin/env python3
"""Publish only the two public website artifacts, with backups and HTTPS checks."""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile


def atomic_copy(source, destination):
    destination.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix='.support-release-', dir=destination.parent)
    try:
        with os.fdopen(fd, 'wb') as output, source.open('rb') as input_file:
            shutil.copyfileobj(input_file, output)
            output.flush()
            os.fsync(output.fileno())
            os.fchmod(output.fileno(), 0o644)
        os.replace(temporary, destination)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def files_under(directory):
    for file in directory.rglob('*'):
        if file.is_symlink():
            raise ValueError(f'Symlink in release path: {file}')
        if file.is_file():
            yield file


def publish(roofing_source, corporate_source, backup):
    sites = [
        ('roofing.zodo.ca', roofing_source, Path('/var/www/zodo-crm/frontend/dist')),
        ('zodo.ca', corporate_source, Path('/var/www/zodo-landing/frontend/build')),
    ]
    saved = []
    try:
        for host, source, target in sites:
            if target.is_symlink() or not (target / 'index.html').is_file():
                raise ValueError(f'Unsafe existing target: {target}')
            artifacts = list(files_under(source))
            if not artifacts or not (source / 'index.html').is_file():
                raise ValueError('Missing compiled index')
            list(files_under(target))
            saved_dir = backup / host
            shutil.copytree(target, saved_dir)
            saved.append((target, saved_dir))
            # Keep previous hashed chunks available for already-open browser tabs.
            for file in sorted(artifacts, key=lambda path: (path.suffix == '.html', str(path))):
                atomic_copy(file, target / file.relative_to(source))
            paths = ['/terms-of-service', '/privacy-policy'] if host.startswith('roofing') else ['/terms-of-service/', '/privacy-policy/', '/product/']
            for route in paths:
                actual = subprocess.check_output([
                    'curl', '--fail', '--silent', '--show-error', '--compressed', '--max-time', '30',
                    '--noproxy', '*', '--resolve', f'{host}:443:127.0.0.1', f'https://{host}{route}',
                ])
                expected = source / ('index.html' if host.startswith('roofing') else route.strip('/') + '/index.html')
                if actual != expected.read_bytes():
                    raise ValueError(f'HTTPS verification failed: {host}{route}')
            print(f'Published and verified {host}: {len(artifacts)} files')
    except Exception:
        for target, saved_dir in reversed(saved):
            for file in sorted(files_under(saved_dir), key=lambda path: (path.suffix == '.html', str(path))):
                atomic_copy(file, target / file.relative_to(saved_dir))
        raise


if __name__ == '__main__':
    publish(*(Path(argument).resolve() for argument in sys.argv[1:]))
