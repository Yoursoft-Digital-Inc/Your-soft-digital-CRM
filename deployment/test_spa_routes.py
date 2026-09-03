import re
import unittest
from pathlib import Path


ROUTE_MAP = Path(__file__).parent / "nginx" / "zodo-spa-routes.conf"


class SpaRouteMapTest(unittest.TestCase):
    def test_production_workspace_routes_include_insurance_claims(self) -> None:
        route_map = ROUTE_MAP.read_text()
        workspace_rule = next(
            line.strip()
            for line in route_map.splitlines()
            if line.strip().startswith("~^/(?:dashboard|")
        )

        self.assertRegex(workspace_rule, re.compile(r"(?:^|\|)insurance-claims(?:\||/|\))"))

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
