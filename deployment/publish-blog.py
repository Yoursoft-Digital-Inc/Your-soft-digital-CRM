"""Publish only blog files and policy layout, preserving all other live content."""
import argparse
from contextlib import ExitStack
import importlib.util
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import sys
import xml.etree.ElementTree as ET

spec = importlib.util.spec_from_file_location('privacy_publisher', Path(__file__).with_name('publish-privacy.py'))
pub = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = pub
spec.loader.exec_module(pub)
POLICIES = ('privacy-policy', 'terms-of-service', 'cookie-policy', 'accessibility')
BACKUPS = Path('/var/backups/zodo-blog')


def valid_slugs(slugs):
    pub.require(slugs and len(slugs) == len(set(slugs)) and all(re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*', slug) for slug in slugs), 'Invalid article slugs')


def patch_routes(source, slugs):
    valid_slugs(slugs)
    marker = '# zodo-blog-release-20261027'
    rule = '~^0:(?:www\\.)?zodo\\.ca:/blog/(?:' + '|'.join(slugs) + ')/?$ 1;'
    if marker in source:
        pub.require(rule in source, 'Existing blog release has different route rules')
        return source
    maps = [node for node in pub.parse_config(source) if node.words == ['map', '$zodo_shared_known_route:$host:$uri', '$zodo_known_route']]
    pub.require(len(maps) == 1, 'Expected the deployed host-aware route map')
    offset = maps[0].opening + 1
    return source[:offset] + '\n    ' + marker + '\n    ' + rule + '\n' + source[offset:]


def merge_sitemap(source, slugs, date):
    valid_slugs(slugs)
    namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'
    ET.register_namespace('', namespace)
    tag = lambda name: '{' + namespace + '}' + name
    root = ET.fromstring(source)
    pub.require(root.tag == tag('urlset'), 'Expected sitemap URL set')
    urls = {entry.findtext(tag('loc')).rstrip('/'): entry for entry in root.findall(tag('url'))}
    for route in ['/blog', *['/blog/' + slug for slug in slugs]]:
        url = 'https://www.zodo.ca' + route
        entry = urls.get(url)
        if entry is None:
            entry = ET.SubElement(root, tag('url'))
            ET.SubElement(entry, tag('loc')).text = url
        modified = entry.find(tag('lastmod'))
        if modified is None:
            modified = ET.SubElement(entry, tag('lastmod'))
        modified.text = date
    return ET.tostring(root, encoding='utf-8', xml_declaration=True)


def allowed_file(name, slugs):
    path = PurePosixPath(name)
    if path.is_absolute() or '..' in path.parts or any(part.startswith('.') for part in path.parts):
        return False
    pages = {'blog/index.html', *('blog/' + slug + '/index.html' for slug in slugs), *(route + '/index.html' for route in POLICIES)}
    return name in pages or (name.startswith('assets/zodo-blog/') and path.suffix in {'.css', '.js', '.png', '.svg', '.jpg', '.jpeg'})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['publish', 'rollback'])
    parser.add_argument('--source', type=Path)
    parser.add_argument('--node-runtime', default='node')
    parser.add_argument('--release-id', required=True)
    args = parser.parse_args()
    pub.require(re.fullmatch('[a-f0-9]{40}-[0-9]+-[0-9]+', args.release_id), 'Invalid release identity')
    backup = BACKUPS / args.release_id
    with ExitStack() as stack:
        pub.lock_profile(stack, 'roofing')
        dump = subprocess.run(['nginx', '-T'], check=True, capture_output=True, text=True).stdout
        tree, sources = pub.nginx_tree(dump)
        root, server = pub.document_root(tree, 'zodo.ca')
        pub.require({'zodo.ca', 'www.zodo.ca'} <= set(pub.names(server)), 'Expected corporate virtual host')
        if args.action == 'rollback':
            manifest = json.loads((backup / 'manifest.json').read_text())
            pub.require(manifest['roots'] == [str(root)] and manifest['release_id'] == args.release_id, 'Recovery root or identity changed')
            pub.rollback(backup)
            print('Blog release rolled back: ' + args.release_id)
            return
        pub.require(args.source, 'Staged source required')
        source = args.source.resolve(strict=True)
        pub.require(not pub.overlaps(source, root) and str(source).startswith('/tmp/zodo-blog-release.'), 'Expected private release staging')
        built = source / 'blog-artifact'
        pub.require(not built.exists(), 'Artifact directory must be fresh')
        subprocess.run([args.node_runtime, str(source / 'corporate-site/build-blog-release.mjs'), str(root), str(built)], check=True)
        manifest = json.loads((built / 'release-manifest.json').read_text())
        slugs = manifest['slugs']
        valid_slugs(slugs)
        pub.require(len(slugs) == 10 and manifest['version'] == 1, 'Expected ten reviewed articles')
        for relative, expected in manifest['baseline'].items():
            pub.require(pub.sha(pub.safe_file(root, relative).read_bytes()) == expected, 'Live source changed while building: ' + relative)
        changes, checks = {}, []
        for relative, expected in manifest['files'].items():
            pub.require(allowed_file(relative, slugs), 'Artifact outside publication scope: ' + relative)
            data = pub.safe_file(built, relative).read_bytes()
            pub.require(pub.sha(data) == expected, 'Artifact digest mismatch')
            target = pub.safe_file(root, relative)
            if relative.startswith('assets/') and target.exists():
                pub.require(target.read_bytes() == data, 'Immutable asset collision')
            changes[target] = data
            route = '/' + relative.removesuffix('index.html')
            for host in ('www.zodo.ca', 'zodo.ca'):
                checks.append({'host': host, 'route': route, 'sha256': expected})
        sitemap = pub.safe_file(root, 'sitemap.xml')
        changes[sitemap] = merge_sitemap(sitemap.read_bytes(), slugs, manifest['date'])
        checks.append({'host': 'www.zodo.ca', 'route': '/sitemap.xml', 'sha256': pub.sha(changes[sitemap])})
        maps = [node for node in pub.flatten(tree) if node.words == ['map', '$zodo_shared_known_route:$host:$uri', '$zodo_known_route']]
        pub.require(len(maps) == 1, 'Cannot isolate public blog routing')
        name = maps[0].path
        config = pub.config_file(name)
        pub.require(config.read_text() == sources[name], 'Nginx changed during release preparation')
        patched = patch_routes(sources[name], slugs).encode()
        configs = set()
        if patched != config.read_bytes():
            changes[config] = patched
            configs.add(config)
        # These pages must remain byte-for-byte unchanged by the publication.
        for route, relative in [('/', 'index.html'), ('/blog/roofing-crm/', 'blog/roofing-crm/index.html')]:
            checks.append({'host': 'www.zodo.ca', 'route': route, 'sha256': pub.sha(pub.safe_file(root, relative).read_bytes())})
        pub.publish(changes, backup, [root], configs, checks, 'corporate-blog', args.release_id,
                    recovery_files={'publish-blog.py': Path(__file__).read_bytes()})
        print(json.dumps({'status': 'published', 'release_id': args.release_id, 'files': len(changes), 'https_checks': len(checks), 'backup': str(backup)}))


if __name__ == '__main__':
    main()
