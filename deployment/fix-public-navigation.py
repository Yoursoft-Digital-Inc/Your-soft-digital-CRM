#!/usr/bin/env python3
"""Keep the corporate page files and Careers links reachable on all Zodo sites."""
from __future__ import annotations

import argparse
from pathlib import Path
import shutil
import subprocess
from datetime import datetime, timezone


def replace_once(path: Path, before: str, after: str) -> bool:
    text = path.read_text()
    if after in text:
        return False
    if before not in text:
        raise RuntimeError(f"Expected Nginx block missing: {path}")
    backup = path.with_name(path.name + ".bak-" + datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S"))
    shutil.copy2(path, backup)
    path.write_text(text.replace(before, after, 1))
    print(f"Updated {path} (backup: {backup})")
    return True


def apply(root: Path) -> None:
    for relative in (
        "etc/nginx/sites-available/zodo.ca",
        "var/www/zodo-landing/deploy/zodo.ca.nginx.conf",
    ):
        path = root / relative
        replace_once(path, "try_files $uri /index.html;", "try_files $uri $uri/ /index.html;")

    for host in ("roofing.zodo.ca", "sales.zodo.ca"):
        path = root / "etc/nginx/sites-available" / host
        marker = f"server_name {host};"
        redirects = (
            "    location = /careers { return 302 https://zodo.ca/careers/; }\n"
            "    location = /careers/ { return 302 https://zodo.ca/careers/; }"
        )
        replace_once(path, marker, marker + "\n" + redirects)

    sales = root / "etc/nginx/sites-available/sales.zodo.ca"
    legal_redirects = (
        "    location = /cookie-policy { return 302 https://zodo.ca/cookie-policy/; }\n"
        "    location = /cookie-policy/ { return 302 https://zodo.ca/cookie-policy/; }\n"
        "    location = /accessibility { return 302 https://zodo.ca/accessibility/; }\n"
        "    location = /accessibility/ { return 302 https://zodo.ca/accessibility/; }"
    )
    careers_marker = "    location = /careers/ { return 302 https://zodo.ca/careers/; }"
    replace_once(sales, careers_marker, careers_marker + "\n" + legal_redirects)

    route_map = root / "etc/nginx/conf.d/zodo-spa-routes.conf"
    replace_once(
        route_map,
        "    ~^1: 1;\n",
        "    ~^1: 1;\n    ~^0:roofing\\.zodo\\.ca:/careers/?$ 1;\n",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path("/"), help="filesystem root for testing")
    parser.add_argument("--reload", action="store_true", help="validate and reload live Nginx")
    args = parser.parse_args()
    apply(args.root)
    if args.reload:
        if args.root != Path("/"):
            parser.error("--reload requires the live filesystem root")
        subprocess.run(["nginx", "-t"], check=True)
        subprocess.run(["systemctl", "reload", "nginx"], check=True)


if __name__ == "__main__":
    main()
