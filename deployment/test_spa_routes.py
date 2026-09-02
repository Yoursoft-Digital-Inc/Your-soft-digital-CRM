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


if __name__ == "__main__":
    unittest.main()
