import importlib.util
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("publish_admin", Path(__file__).with_name("publish_admin.py"))
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class PublishAdminTest(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.base = Path(self.temporary.name).resolve()
        self.root = self.base / "admin" / "dist"
        self.root.mkdir(parents=True)
        (self.root / "index.html").write_bytes(b"old index")
        (self.root / "favicon.svg").write_bytes(b"old favicon")
        (self.root / "assets").mkdir()
        (self.root / "assets" / "old-hash.js").write_bytes(b"old lazy chunk")
        self.backup = self.base / "backups" / "release-1"

    def config(self, extra="", root=None):
        return (f"events {{}} http {{server {{listen 443 ssl; server_name admin.zodo.ca; "
                f"root {root or self.root}; {extra} location / {{try_files $uri $uri/ /index.html;}}}}}}")

    def release(self):
        return {"index.html": b"new index", "favicon.svg": b"new favicon",
                "zodo-mark.svg": b"new logo", "assets/new-hash.js": b"new lazy chunk"}

    def test_detect_exact_isolated_root(self):
        self.assertEqual(MODULE.detect_root(self.config()), self.root)

    def test_quoted_delimiters_regex_comments_and_adjacent_blocks(self):
        extra = ('add_header X-Delimiter ";"; add_header X-Braces "{}"; '
                 'location ~ "^/assets/.{1,200}\\.js$" { expires 1d; } '
                 'add_header X-Variable "${host}"; # ignored } ; {\n')
        self.assertEqual(MODULE.detect_root(self.config(extra)), self.root)
        self.assertEqual(MODULE.detect_root(self.config(root='"' + str(self.root) + '"')), self.root)

    def test_reject_ambiguous_alias_proxy_variable_and_nested_root(self):
        cases = [self.config() + self.config(), self.config("alias /tmp;"),
                 self.config("location /api {proxy_pass http://127.0.0.1:3000;}"),
                 self.config(root="$document_root"), self.config("location /other {root /tmp/other;}"),
                 self.config().replace("server_name admin.zodo.ca", "server_name admin.zodo.ca other.zodo.ca")]
        for text in cases:
            with self.subTest(text=text), self.assertRaises(ValueError):
                MODULE.detect_root(text)

    def test_reject_shared_or_overlapping_vhost_roots(self):
        for root in (self.root, self.root.parent, self.root / "assets"):
            other = f"server {{listen 443 ssl; server_name other.zodo.ca; root {root};}}"
            with self.subTest(root=root), self.assertRaisesRegex(ValueError, "shared"):
                MODULE.detect_root(self.config() + other)

    def test_reject_other_vhost_alias_and_inherited_shared_root(self):
        other = f"server {{listen 443 ssl; server_name other.zodo.ca; location /admin {{alias {self.root};}}}}"
        with self.assertRaisesRegex(ValueError, "shared"):
            MODULE.detect_root(self.config() + other)
        inherited = f"http {{root {self.root}; server {{listen 80; server_name other.zodo.ca;}}}}"
        with self.assertRaisesRegex(ValueError, "shared"):
            MODULE.detect_root(self.config() + inherited)

    def test_dump_includes_expand_in_context(self):
        dump = ("# configuration file /etc/nginx/nginx.conf:\nhttp { include /etc/nginx/sites-enabled/*; }\n"
                "# configuration file /etc/nginx/sites-enabled/admin:\n"
                f"server {{listen 443 ssl; server_name admin.zodo.ca; root {self.root}; "
                "include /etc/nginx/snippets/headers.conf;}\n"
                "# configuration file /etc/nginx/snippets/headers.conf:\nadd_header X-Frame-Options SAMEORIGIN;\n")
        self.assertEqual(MODULE.detect_root(dump), self.root)
        with self.assertRaisesRegex(ValueError, "proxy"):
            MODULE.detect_root(dump.replace("add_header X-Frame-Options SAMEORIGIN;", "proxy_pass http://127.0.0.1:3000;"))

    def test_success_backups_every_overwrite_and_index_is_last(self):
        files = self.release()
        writes = []
        original = MODULE.atomic_write

        def recording(path, data, metadata=None):
            if self.root in path.parents:
                writes.append(path.relative_to(self.root).as_posix())
            return original(path, data, metadata)

        with patch.object(MODULE, "atomic_write", recording):
            MODULE.publish(self.root, files, self.backup, verify=lambda _: None)
        self.assertEqual(writes[-1], "index.html")
        self.assertEqual((self.backup / "files/index.html").read_bytes(), b"old index")
        self.assertEqual((self.backup / "files/favicon.svg").read_bytes(), b"old favicon")
        self.assertEqual((self.root / "assets/old-hash.js").read_bytes(), b"old lazy chunk")
        MODULE.rollback(self.root, self.backup)
        self.assert_restored()

    def assert_restored(self):
        self.assertEqual((self.root / "index.html").read_bytes(), b"old index")
        self.assertEqual((self.root / "favicon.svg").read_bytes(), b"old favicon")
        self.assertTrue((self.root / "assets/old-hash.js").exists())
        self.assertFalse((self.root / "zodo-mark.svg").exists())
        self.assertFalse((self.root / "assets/new-hash.js").exists())

    def test_verification_failure_automatically_rolls_back(self):
        def failed(_):
            raise RuntimeError("simulated HTTPS failure")
        with self.assertRaisesRegex(RuntimeError, "HTTPS failure"):
            MODULE.publish(self.root, self.release(), self.backup, verify=failed)
        self.assert_restored()

    def test_partial_write_failure_automatically_rolls_back(self):
        original = MODULE.atomic_write
        failed = False

        def fail_once(path, data, metadata=None):
            nonlocal failed
            if path == self.root / "favicon.svg" and not failed:
                failed = True
                raise OSError("simulated disk failure")
            original(path, data, metadata)

        with patch.object(MODULE, "atomic_write", fail_once), self.assertRaises(OSError):
            MODULE.publish(self.root, self.release(), self.backup, verify=lambda _: None)
        self.assert_restored()

    def test_rollback_refuses_to_overwrite_later_changes(self):
        MODULE.publish(self.root, self.release(), self.backup, verify=lambda _: None)
        (self.root / "index.html").write_bytes(b"later release")
        with self.assertRaisesRegex(ValueError, "changed after"):
            MODULE.rollback(self.root, self.backup)
        self.assertEqual((self.root / "index.html").read_bytes(), b"later release")

    def test_backup_and_symlink_safety(self):
        with self.assertRaisesRegex(ValueError, "outside"):
            MODULE.publish(self.root, self.release(), self.root / "backup", verify=lambda _: None)
        (self.root / "zodo-mark.svg").symlink_to(self.base / "outside.svg")
        with self.assertRaisesRegex(ValueError, "Symlink"):
            MODULE.publish(self.root, self.release(), self.backup, verify=lambda _: None)
        self.assertFalse(self.backup.exists())

    def artifact(self):
        directory = self.base / "stage"
        directory.mkdir()
        files = {"index.html": b'<script src="/assets/entry.js"></script><link href="/assets/style.css">',
                 "assets/entry.js": b'const api="' + MODULE.API + b'";',
                 "assets/style.css": b" ".join(MODULE.COLORS),
                 "zodo-mark.svg": b"<svg>" + b" ".join(MODULE.COLORS) + b"</svg>"}
        files["favicon.svg"] = files["zodo-mark.svg"]
        for name, data in files.items():
            path = directory / name
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(data)
        return directory

    def test_validate_production_artifact(self):
        directory = self.artifact()
        self.assertEqual(len(MODULE.validate_dist(directory)), 5)
        entry = directory / "assets/entry.js"
        entry.write_bytes(entry.read_bytes() + b'const fixture="http://127.0.0.1:4185";')
        with self.assertRaisesRegex(ValueError, "Fixture"):
            MODULE.validate_dist(directory)

    def test_reject_nonproduction_api_and_missing_assets(self):
        directory = self.artifact()
        entry = directory / "assets/entry.js"
        entry.write_bytes(entry.read_bytes() + b'const other="https://stage.zodo.ca/api/v1/admin";')
        with self.assertRaisesRegex(ValueError, "Non-production"):
            MODULE.validate_dist(directory)
        entry.unlink()
        with self.assertRaisesRegex(ValueError, "missing assets"):
            MODULE.validate_dist(directory)

    def test_https_verifies_bytes_status_and_local_sni_without_insecure_tls(self):
        files = self.release()

        def curl(args, **kwargs):
            self.assertIn("admin.zodo.ca:443:127.0.0.1", args)
            self.assertNotIn("--insecure", args)
            self.assertNotIn("--location", args)
            self.assertTrue(kwargs["check"])
            name = args[-1].removeprefix("https://admin.zodo.ca/")
            body = files.get(name, files["index.html"])
            return SimpleNamespace(stdout=body + b"200")

        with patch.object(MODULE.subprocess, "run", curl):
            MODULE.verify_https(files)
        with patch.object(MODULE.subprocess, "run", return_value=SimpleNamespace(stdout=b"wrong200")):
            with self.assertRaisesRegex(ValueError, "HTTPS verification"):
                MODULE.verify_https(files)

    def test_inspection_requires_existing_index_and_does_not_write(self):
        before = sorted(p.relative_to(self.base).as_posix() for p in self.base.rglob("*"))
        MODULE.detect_root(self.config())
        self.assertEqual(before, sorted(p.relative_to(self.base).as_posix() for p in self.base.rglob("*")))
        (self.root / "index.html").unlink()
        with self.assertRaisesRegex(ValueError, "index.html required"):
            MODULE.detect_root(self.config())


if __name__ == "__main__":
    unittest.main()
