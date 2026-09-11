import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import publish_support_static as publisher


class PublishTests(unittest.TestCase):
    def test_atomic_copy_and_permissions(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / 'source'
            destination = Path(directory) / 'nested/index.html'
            source.write_text('new')
            publisher.atomic_copy(source, destination)
            self.assertEqual(destination.read_text(), 'new')
            self.assertEqual(destination.stat().st_mode & 0o777, 0o644)
            self.assertEqual(list(destination.parent.glob('.support-release-*')), [])

    def test_symlinks_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'link').symlink_to('/etc/passwd')
            with self.assertRaises(ValueError):
                list(publisher.files_under(root))

    def test_failed_https_verification_restores_both_sites(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            destinations = [root / 'roofing-live', root / 'corporate-live']
            sources = [root / 'roofing-build', root / 'corporate-build']
            for directory in destinations:
                directory.mkdir()
                (directory / 'index.html').write_text('old index')
            for directory in sources:
                directory.mkdir()
                (directory / 'index.html').write_text('new index')
                for route in ['terms-of-service', 'privacy-policy', 'product']:
                    (directory / route).mkdir()
                    (directory / route / 'index.html').write_text('new legal page')
            mapping = dict(zip(['/var/www/zodo-crm/frontend/dist', '/var/www/zodo-landing/frontend/build'], destinations))
            def request(command):
                return b'new index' if command[-1].startswith('https://roofing.') else b'wrong response'
            with patch.object(publisher, 'Path', side_effect=lambda value: mapping.get(value, Path(value))), patch.object(publisher.subprocess, 'check_output', side_effect=request):
                with self.assertRaises(ValueError):
                    publisher.publish(*sources, root / 'backup')
            for directory in destinations:
                self.assertEqual((directory / 'index.html').read_text(), 'old index')


if __name__ == '__main__':
    unittest.main()
