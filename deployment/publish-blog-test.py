import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch
from tempfile import TemporaryDirectory
import xml.etree.ElementTree as ET

spec = importlib.util.spec_from_file_location('blog', Path(__file__).with_name('publish-blog.py'))
blog = importlib.util.module_from_spec(spec)
spec.loader.exec_module(blog)


class BlogReleaseTests(unittest.TestCase):
    def test_recovery_entrypoint_exists_before_first_live_write(self):
        with TemporaryDirectory() as directory:
            root = Path(directory).resolve() / 'public'
            root.mkdir()
            target = root / 'index.html'
            target.write_bytes(b'old')
            backup = Path(directory).resolve() / 'backup'
            original_write = blog.pub.atomic_write
            def checked_write(path, data, record=None):
                if path == target:
                    self.assertEqual((backup / 'publish-blog.py').read_bytes(), b'recovery')
                return original_write(path, data, record)
            with patch.object(blog.pub, 'atomic_write', side_effect=checked_write):
                blog.pub.publish({target: b'new'}, backup, [root], set(), [], 'corporate-blog', 'test',
                                 reload=lambda: None, verify=lambda checks: None,
                                 recovery_files={'publish-blog.py': b'recovery'})

    def test_routes_are_host_scoped_and_preserve_existing_rules(self):
        original = 'map "$zodo_shared_known_route:$host:$uri" $zodo_known_route {\n default 0;\n ~^1: 1;\n ~^0:www.zodo.ca:/careers$ 1;\n}\n'
        patched = blog.patch_routes(original, ['crm-guide', 'sales-guide'])
        self.assertIn('~^0:(?:www\\.)?zodo\\.ca:/blog/(?:crm-guide|sales-guide)/?$ 1;', patched)
        self.assertIn('~^0:www.zodo.ca:/careers$ 1;', patched)
        self.assertEqual(blog.patch_routes(patched, ['crm-guide', 'sales-guide']), patched)

    def test_rejects_unexpected_route_map_and_invalid_slugs(self):
        with self.assertRaises(ValueError):
            blog.patch_routes('map $uri $zodo_known_route { default 0; }', ['crm-guide'])
        with self.assertRaises(ValueError):
            blog.patch_routes('map "$zodo_shared_known_route:$host:$uri" $zodo_known_route {}', ['.*'])

    def test_sitemap_retains_other_routes_and_is_idempotent(self):
        source = b'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://www.zodo.ca/careers</loc><lastmod>2026-01-01</lastmod></url></urlset>'
        result = blog.merge_sitemap(source, ['crm-guide'], '2026-10-27')
        root = ET.fromstring(result)
        locations = [node.text for node in root.iter('{http://www.sitemaps.org/schemas/sitemap/0.9}loc')]
        self.assertEqual(locations, ['https://www.zodo.ca/careers', 'https://www.zodo.ca/blog', 'https://www.zodo.ca/blog/crm-guide'])
        self.assertIn(b'2026-01-01', result)
        self.assertEqual(blog.merge_sitemap(result, ['crm-guide'], '2026-10-27'), result)

    def test_publication_allowlist_excludes_other_pages_and_traversal(self):
        for name in ['blog/index.html', 'blog/crm-guide/index.html', 'privacy-policy/index.html', 'assets/zodo-blog/123/blog.css']:
            self.assertTrue(blog.allowed_file(name, ['crm-guide']))
        for name in ['index.html', 'assets/site-runtime.js', 'blog/roofing-crm/index.html', '../backend/.env', 'assets/zodo-blog/../site-runtime.js']:
            self.assertFalse(blog.allowed_file(name, ['crm-guide']))


if __name__ == '__main__':
    unittest.main(verbosity=2)
