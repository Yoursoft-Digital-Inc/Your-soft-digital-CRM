import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("publisher", Path(__file__).with_name("publish_corporate.py"))
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class CorporatePublisherTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.base = Path(temporary.name).resolve()
        self.root = self.base / "corporate" / "dist"
        self.root.mkdir(parents=True)
        self.old_css = b".section-hero { padding: 10px; }"
        self.new_css = b".section-hero { padding: 20px; }"
        runtime = b'const API="https://api.zodo.ca"; const CRM="https://roofing.zodo.ca";'
        version = MODULE.digest(runtime + self.old_css)[:12]
        for name, contents in [(MODULE.CSS, self.old_css), (MODULE.RUNTIME, runtime),
                               *[(p, (f'<html><link href="/{MODULE.CSS}?v={version}">'
                                      f'<script src="/{MODULE.RUNTIME}?v={version}"></script>'
                                      '<input name="whatsappConsent"><p>Preserve every other byte.</p></html>').encode())
                                  for p in MODULE.PAGES]]:
            destination = self.root / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(contents)
        (self.root / "unrelated.svg").write_bytes(b"unchanged legacy asset")
        self.backup = self.base / "backups" / "release-1"
        self.inventory = MODULE.read_inventory(self.root)[1]
        self.hosts = {host: {"kind": "static", "document_root": str(self.root)} for host in MODULE.HOSTS}

    def config(self, names="zodo.ca www.zodo.ca", extra=""):
        return f'server {{ listen 443 ssl; server_name {names}; root "{self.root}"; {extra} location / {{try_files $uri $uri/ =404;}}}}'

    def publish(self, verify=lambda *_: None):
        return MODULE.publish(self.root, self.hosts, self.new_css, self.inventory["css_sha256"],
                              self.inventory["runtime_sha256"], self.inventory["inventory_sha256"], self.backup, verify)

    def snapshot(self):
        return {str(p.relative_to(self.root)): p.read_bytes() for p in self.root.rglob("*") if p.is_file()}

    def test_combined_and_separate_static_hostnames_share_one_isolated_root(self):
        for config in (self.config(), self.config("zodo.ca") + self.config("www.zodo.ca")):
            root, hosts = MODULE.detect_site(config)
            self.assertEqual(root, self.root)
            self.assertEqual(set(hosts), set(MODULE.HOSTS))

    def test_apex_redirect_to_canonical_www(self):
        config = self.config("www.zodo.ca") + 'server {listen 443 ssl; server_name zodo.ca; return 301 https://www.zodo.ca$request_uri;}'
        root, hosts = MODULE.detect_site(config)
        self.assertEqual(root, self.root)
        self.assertEqual(hosts["zodo.ca"]["target_host"], "www.zodo.ca")

    def test_rejects_proxy_alias_shared_roots_and_unrelated_names(self):
        bad = [self.config(extra="location /api {proxy_pass http://127.0.0.1:3000;}"),
               self.config(extra="location /media {alias /tmp;}"), self.config("zodo.ca www.zodo.ca admin.zodo.ca"),
               self.config() + f'server {{listen 443 ssl; server_name admin.zodo.ca; root "{self.root}";}}',
               self.config() + f'server {{listen 443 ssl; server_name other.zodo.ca; root "{self.root.parent}";}}']
        for config in bad:
            with self.subTest(config=config), self.assertRaises(ValueError):
                MODULE.detect_site(config)

    def test_diagnostics_redact_proxy_credentials_query_and_headers(self):
        config = self.config(extra='location /api {proxy_pass https://secret-user:secret-pass@api.internal/secret-upstream-path?token=secret-token; proxy_set_header Authorization secret-header;}')
        result = json.dumps(MODULE.inspect_config(config))
        for secret in ("secret-user", "secret-pass", "secret-token", "secret-header", "/secret-upstream-path"):
            self.assertNotIn(secret, result)
        self.assertIn("api.internal", result)
        self.assertIn("/api", result)

    def test_allows_only_observed_disjoint_literal_api_proxy(self):
        allowed = 'location /api/ { proxy_pass http://127.0.0.1:8002; proxy_set_header Host $host; }'
        self.assertEqual(MODULE.detect_site(self.config(extra=allowed))[0], self.root)
        paths = ["/", "/" + MODULE.CSS, "/" + MODULE.RUNTIME, *("/" + page for page in MODULE.PAGES)]
        self.assertTrue(all(not path.startswith("/api/") for path in paths))
        forbidden = [
            allowed.replace("/api/", "/api"), allowed.replace("/api/", "/assets/"),
            allowed.replace("location /api/", "location ~ ^/api/"),
            allowed.replace("location /api/", "location ^~ /api/"),
            allowed.replace("8002", "3000"), allowed.replace("127.0.0.1:8002", "user:pass@127.0.0.1:8002"),
            allowed.replace("8002;", "8002/private;"),
            'location /api/ { if ($request_method = GET) { proxy_pass http://127.0.0.1:8002; } }',
            'location / { location /api/ { proxy_pass http://127.0.0.1:8002; } }',
            allowed + allowed,
            allowed.replace("proxy_set_header Host $host;", "rewrite ^ / break;"),
        ]
        for extra in forbidden:
            with self.subTest(extra=extra), self.assertRaises(ValueError):
                MODULE.detect_site(self.config(extra=extra))

    def test_read_only_inspection_provides_exact_hashes_without_writes(self):
        before = self.snapshot()
        result = MODULE.inspect_site(self.root, self.hosts, public_check=False)
        self.assertEqual(result["css_sha256"], MODULE.digest(self.old_css))
        self.assertEqual(len(result["files"]), 13)
        self.assertTrue(result["read_only"])
        self.assertEqual(before, self.snapshot())

    def test_patch_is_only_css_and_two_version_substitutions_in_eleven_pages(self):
        before = self.snapshot()
        writes = []
        original = MODULE.atomic_write

        def recording(path, contents, metadata):
            if self.root in path.parents:
                writes.append(path.relative_to(self.root).as_posix())
            original(path, contents, metadata)

        with patch.object(MODULE, "atomic_write", recording):
            result = self.publish()
        self.assertEqual(writes[0], MODULE.CSS)
        self.assertEqual(writes[-1], "index.html")
        self.assertEqual(len(writes), 12)
        after = self.snapshot()
        self.assertEqual(after[MODULE.RUNTIME], before[MODULE.RUNTIME])
        self.assertEqual(after["unrelated.svg"], before["unrelated.svg"])
        for name in MODULE.PAGES:
            restored = after[name].replace(result["new_version"].encode(), result["old_version"].encode())
            self.assertEqual(restored, before[name])
            self.assertEqual((self.backup / "files" / name).read_bytes(), before[name])
        MODULE.rollback(self.root, self.backup)
        self.assertEqual(self.snapshot(), before)

    def test_baseline_mismatch_aborts_before_backup_or_writes(self):
        before = self.snapshot()
        with self.assertRaisesRegex(ValueError, "baseline"):
            MODULE.publish(self.root, self.hosts, self.new_css, "0" * 64,
                           self.inventory["runtime_sha256"], self.inventory["inventory_sha256"], self.backup)
        self.assertEqual(before, self.snapshot())
        self.assertFalse(self.backup.exists())

    def test_html_drift_or_stale_versions_abort(self):
        (self.root / "index.html").write_bytes((self.root / "index.html").read_bytes() + b"edited")
        with self.assertRaisesRegex(ValueError, "inventory"):
            self.publish()
        (self.root / "index.html").write_bytes(b"missing cache references")
        with self.assertRaisesRegex(ValueError, "references"):
            MODULE.read_inventory(self.root)

    def test_partial_write_and_verification_failure_roll_back(self):
        before = self.snapshot()
        original = MODULE.atomic_write
        failed = False

        def fail_once(path, contents, metadata):
            nonlocal failed
            if path == self.root / "product/index.html" and not failed:
                failed = True
                raise OSError("simulated write failure")
            original(path, contents, metadata)

        with patch.object(MODULE, "atomic_write", fail_once), self.assertRaises(OSError):
            self.publish()
        self.assertEqual(self.snapshot(), before)
        self.backup = self.base / "backups" / "release-2"
        with self.assertRaisesRegex(ValueError, "simulated HTTPS"):
            self.publish(lambda *_: (_ for _ in ()).throw(ValueError("simulated HTTPS")))
        self.assertEqual(self.snapshot(), before)

    def test_rollback_refuses_later_edits(self):
        self.publish()
        (self.root / MODULE.CSS).write_bytes(b"later release")
        with self.assertRaisesRegex(ValueError, "Later file"):
            MODULE.rollback(self.root, self.backup)
        self.assertEqual((self.root / MODULE.CSS).read_bytes(), b"later release")

    def test_https_verifies_both_hosts_and_restricts_redirects(self):
        files, _ = MODULE.read_inventory(self.root)
        hosts = {**self.hosts, "zodo.ca": {"kind": "redirect", "target_host": "www.zodo.ca", "status": 301}}
        seen = []

        def fetch(host, url):
            seen.append((host, url))
            if host == "zodo.ca":
                return b"redirect", 301, "https://www.zodo.ca" + url
            name = "index.html" if url == "/" else url[1:] + ("index.html" if url.endswith("/") else "")
            return files[name], 200, ""

        with patch.object(MODULE, "fetch_local", fetch):
            MODULE.verify_https(hosts, files)
        self.assertEqual({host for host, _ in seen}, set(MODULE.HOSTS))
        with patch.object(MODULE, "fetch_local", return_value=(b"", 302, "https://admin.zodo.ca/")):
            with self.assertRaisesRegex(ValueError, "Unexpected public"):
                MODULE.verify_https(hosts, files)


if __name__ == "__main__":
    unittest.main()
