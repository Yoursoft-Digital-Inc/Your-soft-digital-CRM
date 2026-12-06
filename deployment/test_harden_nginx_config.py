import importlib.util
import unittest
from pathlib import Path


MODULE_PATH = Path(__file__).with_name("harden_nginx_config.py")
SPEC = importlib.util.spec_from_file_location("harden_nginx_config", MODULE_PATH)
assert SPEC and SPEC.loader
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class HardenNginxConfigTest(unittest.TestCase):
    def test_existing_privacy_location_is_not_duplicated(self) -> None:
        original = '''server {
            listen 443 ssl;
            server_name roofing.zodo.ca;
            root /var/www/zodo-crm/frontend/dist;
            location ^~ /legal/ { expires -1; try_files $uri =404; }
            location / { try_files $uri /index.html; }
        }'''
        hardened = MODULE.harden_config(original)
        self.assertEqual(hardened.count('location ^~ /legal/'), 1)
        self.assertIn('zodo-public-route-shells', hardened)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_corporate_html_revalidates_while_assets_remain_cached(self) -> None:
        original = '''server {
            server_name zodo.ca www.zodo.ca;
            root /var/www/zodo-site;
            location /api/ { proxy_pass http://127.0.0.1:3000; }
            location / { expires 1d; add_header Cache-Control "public, max-age=86400"; try_files $uri $uri/ /index.html; }
        }'''
        hardened = MODULE.harden_config(original)
        self.assertIn('add_header Cache-Control "no-cache, must-revalidate" always;', hardened)
        self.assertIn('expires off;', hardened)
        self.assertNotIn('expires 1d;', hardened)
        self.assertNotIn('max-age=86400', hardened)
        self.assertIn('max-age=31536000, immutable', hardened)
        self.assertIn('location /api/ { proxy_pass http://127.0.0.1:3000; }', hardened)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_only_hardens_zodo_spa_server_blocks_and_is_idempotent(self) -> None:
        original = """
server {
    listen 80;
    server_name roofing.zodo.ca;
    return 301 https://$host$request_uri;
}
server {
    listen 443 ssl;
    server_name roofing.zodo.ca www.zodo.ca zodo.ca;
    root /var/www/zodo-crm/frontend/dist;
    location /api { proxy_pass http://127.0.0.1:3000; }
    location / {
        try_files $uri $uri/ /index.html;
        add_header Cache-Control "no-cache";
    }
}
server {
    listen 443 ssl;
    server_name api.zodo.ca;
    location / { proxy_pass http://127.0.0.1:3000; }
}
"""

        hardened = MODULE.harden_config(original)
        self.assertEqual(hardened.count("zodo-security-headers.conf"), 6)
        self.assertEqual(hardened.count("if ($zodo_known_route = 0)"), 1)
        self.assertEqual(hardened.count("zodo-known-route-guard"), 1)
        self.assertEqual(hardened.count("error_page 404 /404.html;"), 1)
        self.assertEqual(hardened.count("zodo-static-assets-v2"), 1)
        api_block = hardened[hardened.index("server_name api.zodo.ca;"):]
        self.assertNotIn("zodo_known_route", api_block)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_hardens_spa_whose_location_is_loaded_from_an_include(self) -> None:
        original = """
server {
    listen 443 ssl;
    server_name roofing.zodo.ca;
    root /var/www/zodo-crm/frontend/dist;
    include /etc/nginx/snippets/roofing-spa.conf;
}
"""

        hardened = MODULE.harden_config(original)
        self.assertIn("zodo-known-route-guard", hardened)
        self.assertIn("if ($zodo_known_route = 0) { return 404; }", hardened)
        self.assertIn("error_page 404 /404.html;", hardened)
        self.assertIn("zodo-static-assets-v2", hardened)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_preserves_cache_headers_without_dropping_security_headers(self) -> None:
        original = """
server {
    listen 443 ssl;
    server_name roofing.zodo.ca;
    root /var/www/zodo-crm/frontend/dist;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-XSS-Protection "1; mode=block" always;
    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        add_header Pragma "no-cache";
        add_header Expires "0";
    }
    location / { try_files $uri $uri/ /index.html; }
    location ~* \\.(css|js|png)$ {
        add_header Cache-Control "public, immutable";
    }
}
"""

        hardened = MODULE.harden_config(original)
        self.assertEqual(hardened.count("zodo-security-headers.conf"), 6)
        self.assertIn('add_header Cache-Control "no-cache, no-store, must-revalidate";', hardened)
        self.assertIn('max-age=31536000, immutable', hardened)
        self.assertNotIn('add_header Cache-Control "public, immutable";', hardened)
        self.assertNotIn('X-Frame-Options "SAMEORIGIN"', hardened)
        self.assertNotIn("X-XSS-Protection", hardened)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_upgrades_the_original_static_asset_guard(self) -> None:
        original = """
server {
    listen 443 ssl;
    server_name roofing.zodo.ca;
    root /var/www/zodo-crm/frontend/dist;
    # zodo-static-assets: missing versioned/public files must not fall back to the SPA shell.
    location ~ ^/(?:assets|landing|social|crm-reference)(?:/|$) { try_files $uri =404; }
    location / { try_files $uri $uri/ /index.html; }
}
"""

        hardened = MODULE.harden_config(original)
        self.assertIn("zodo-static-assets-v2", hardened)
        self.assertIn('add_header Cache-Control "public, max-age=31536000, immutable";', hardened)
        self.assertNotIn("zodo-static-assets:", hardened)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_adds_consent_assets_to_an_already_hardened_server(self) -> None:
        original = """
server {
    server_name roofing.zodo.ca;
    root /var/www/zodo-crm/frontend/dist;
    # zodo-static-assets-v2
    location ^~ /assets/ { try_files $uri =404; }
    location / { try_files $uri $uri/ /index.html; }
}
"""
        hardened = MODULE.harden_config(original)
        self.assertEqual(hardened.count("location ^~ /legal/"), 1)
        privacy = hardened.split("location ^~ /legal/", 1)[1].split("}", 1)[0]
        self.assertIn('add_header Cache-Control "no-cache";', privacy)
        self.assertIn('try_files $uri =404;', privacy)
        self.assertIn('zodo-security-headers.conf', privacy)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_tls_hosts_get_http2_once(self) -> None:
        tls = '''server {
            listen 443 ssl; # managed by Certbot
            server_name roofing.zodo.ca;
            root /var/www/zodo-crm/frontend/dist;
            location / { try_files $uri /index.html; }
        }'''
        hardened = MODULE.harden_config(tls)
        self.assertEqual(hardened.count('http2 on;'), 1)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

        legacy = tls.replace('listen 443 ssl;', 'listen 443 ssl http2;')
        self.assertNotIn('http2 on;', MODULE.harden_config(legacy))

        plain = '''server {
            listen 80;
            server_name roofing.zodo.ca;
            return 301 https://$host$request_uri;
        }'''
        self.assertNotIn('http2 on;', MODULE.harden_config(plain))

    def test_rejects_unbalanced_input(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "Unbalanced"):
            MODULE.harden_config("server { server_name roofing.zodo.ca;")


    def test_apex_redirect_and_compression(self) -> None:
        original = '''server {
    server_name zodo.ca www.zodo.ca;
    root /var/www/zodo-corporate;
    location / { try_files $uri $uri/ /index.html; }
}
'''
        hardened = MODULE.harden_config(original)
        self.assertIn('if ($host = zodo.ca) { return 301 https://www.zodo.ca$request_uri; }', hardened)
        self.assertIn('gzip on;', hardened)
        self.assertIn('gzip_vary on;', hardened)
        self.assertIn('image/svg+xml', hardened)
        self.assertEqual(MODULE.harden_config(hardened), hardened)

    def test_roofing_route_shells_are_served_before_spa_fallback(self) -> None:
        original = '''server {
    server_name roofing.zodo.ca;
    root /var/www/zodo-crm/frontend/dist;
    location / { try_files $uri /index.html; }
}
'''
        hardened = MODULE.harden_config(original)
        self.assertIn('gzip on;', hardened)
        self.assertNotIn('zodo-apex-redirect', hardened)
        self.assertIn('zodo-public-route-shells', hardened)
        self.assertIn('try_files $uri $uri/ /index.html;', hardened)
        self.assertEqual(MODULE.harden_config(hardened), hardened)


if __name__ == "__main__":
    unittest.main()
