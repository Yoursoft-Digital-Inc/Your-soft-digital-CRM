import re
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit


ROUTE_MAP = Path(__file__).parent / "nginx" / "zodo-spa-routes.conf"


class SpaRouteMapTest(unittest.TestCase):
    def test_published_blog_guides_are_routable_on_roofing_and_corporate(self) -> None:
        rules = [line.strip().split()[0][1:] for line in ROUTE_MAP.read_text().splitlines()
                 if line.strip().startswith('~^/blog/')]
        blog_rule = next((rule for rule in rules if 'crm-for-small-business' in rule), None)
        self.assertIsNotNone(blog_rule)
        for slug in ('crm-for-small-business', 'sales-pipeline-stages', 'lead-follow-up-process',
                     'crm-automation-workflows', 'customer-communication-playbook',
                     'roofing-estimate-workflow', 'spreadsheet-to-crm-migration',
                     'crm-data-quality', 'sales-to-project-handoff', 'crm-reports-for-business-owners'):
            self.assertRegex(f'/blog/{slug}/', blog_rule)
        self.assertNotRegex('/blog/not-a-real-guide/', blog_rule)

    def test_new_detail_pages_are_corporate_only(self) -> None:
        rule = next(line.strip().split()[0][1:] for line in ROUTE_MAP.read_text().splitlines()
                    if line.strip().startswith('~^0:') and 'www' in line)
        for route in ('careers', 'product/crm-leads', 'product/jobs-projects',
                      'product/estimates-proposals', 'product/invoices-payments',
                      'product/calendar-scheduling', 'product/reports-analytics'):
            self.assertRegex(f'0:www.zodo.ca:/{route}', rule)
            self.assertRegex(f'0:zodo.ca:/{route}/', rule)
            self.assertNotRegex(f'0:roofing.zodo.ca:/{route}', rule)
        self.assertNotRegex('0:www.zodo.ca:/product/missing', rule)

    def test_roofing_careers_redirect_is_allowed(self) -> None:
        self.assertIn(r"~^0:roofing\.zodo\.ca:/careers/?$ 1;", ROUTE_MAP.read_text())

    def test_roofing_booking_alias_is_publicly_routable(self) -> None:
        self.assertIn(r"~^/roofing/get-demo/?$ 1;", ROUTE_MAP.read_text())

    def test_frontend_favicon_is_allowed_and_exists(self) -> None:
        class IconParser(HTMLParser):
            icons = []

            def handle_starttag(self, tag, attrs):
                attrs = dict(attrs)
                if tag == "link" and attrs.get("rel") == "icon":
                    self.icons.append(attrs["href"])

        frontend = Path(__file__).parent.parent / "frontend"
        parser = IconParser()
        parser.feed((frontend / "index.html").read_text())
        self.assertEqual(len(parser.icons), 1)
        icon_path = urlsplit(parser.icons[0]).path
        patterns = [line.strip().split()[0][1:] for line in ROUTE_MAP.read_text().splitlines()
                    if line.strip().startswith("~^")]
        self.assertTrue(any(re.search(pattern, icon_path) for pattern in patterns),
                        f"Nginx rejects the frontend favicon: {icon_path}")
        self.assertTrue((frontend / "public" / icon_path.lstrip("/")).is_file())

    def test_production_workspace_routes_include_insurance_claims(self) -> None:
        route_map = ROUTE_MAP.read_text()
        workspace_rule = next(
            line.strip()
            for line in route_map.splitlines()
            if line.strip().startswith("~^/(?:dashboard|")
        )

        self.assertRegex(workspace_rule, re.compile(r"(?:^|\|)insurance-claims(?:\||/|\))"))

    def test_policy_routes_and_consent_assets_are_allowed_in_production(self) -> None:
        patterns = [line.strip()[1:-3].strip() for line in ROUTE_MAP.read_text().splitlines()
                    if line.strip().startswith("~") and line.strip().endswith(" 1;")]
        for route in ("/privacy-policy", "/cookie-policy", "/cookie-policy/", "/accessibility",
                      "/accessibility/", "/legal/privacy-controls.js", "/legal/legal.css"):
            self.assertTrue(any(re.search(pattern, route) for pattern in patterns), route)
        for route in ("/not-a-real-route", "/cookie-policy/unknown"):
            self.assertFalse(any(re.search(pattern, route) for pattern in patterns), route)

    def test_demo_hierarchy_remains_publicly_routable(self) -> None:
        route_map = ROUTE_MAP.read_text()

        self.assertIn(r"~^/demo(?:/|$) 1;", route_map)
        self.assertIn(r"favicon\.ico", route_map)

    def test_corporate_site_and_legacy_routes_are_publicly_routable(self) -> None:
        route_map = ROUTE_MAP.read_text()
        public_rule = next(
            line.strip()
            for line in route_map.splitlines()
            if line.strip().startswith(r"~^/(?:features|")
        )

        for route in (
            "automation",
            r"pricing\.html",
            r"contact-us\.html",
            r"book-demo\.html",
        ):
            self.assertIn(route, route_map)
        self.assertTrue(public_rule.endswith(r"/?$ 1;"))


if __name__ == "__main__":
    unittest.main()
