#!/usr/bin/env python3
import argparse
import re
from pathlib import Path


TARGET_HOST = re.compile(
    r"(?:^|\s)(?:www\.)?zodo\.ca(?:\s|$)|(?:^|\s)roofing\.zodo\.ca(?:\s|$)",
)

MANAGED_HEADER = re.compile(
    r"^[ \t]*add_header[ \t]+(?:"
    r"Strict-Transport-Security|X-Content-Type-Options|X-Frame-Options|"
    r"Referrer-Policy|Permissions-Policy|Cross-Origin-Opener-Policy|"
    r"Content-Security-Policy|X-XSS-Protection"
    r")[^\n]*;[ \t]*(?:\n|$)",
    re.IGNORECASE | re.MULTILINE,
)

STATIC_ASSET_LOCATIONS = """    # zodo-static-assets-v2: missing files never fall back to the SPA shell.
    location ^~ /assets/ {
        include /etc/nginx/snippets/zodo-security-headers.conf;
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }
    location ~ ^/(?:landing|social|crm-reference)(?:/|$) {
        include /etc/nginx/snippets/zodo-security-headers.conf;
        add_header Cache-Control "public, max-age=3600";
        try_files $uri =404;
    }"""


PRIVACY_ASSET_LOCATION = """    # zodo-privacy-assets: revalidate unversioned consent controls on each visit.
    location ^~ /legal/ {
        include /etc/nginx/snippets/zodo-security-headers.conf;
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }"""


def matching_brace(source: str, opening: int) -> int:
    depth = 0
    for index in range(opening, len(source)):
        if source[index] == "{":
            depth += 1
        elif source[index] == "}":
            depth -= 1
            if depth == 0:
                return index
    raise RuntimeError("Unbalanced Nginx configuration braces")


def harden_location_headers(block: str) -> str:
    location_pattern = re.compile(
        r"\blocation\s+(?:(?:=|~\*?|\^~)\s+)?[^{}\n]+\{",
    )
    locations: list[tuple[int, int, int]] = []
    cursor = 0
    while True:
        match = location_pattern.search(block, cursor)
        if not match:
            break
        opening = block.find("{", match.start())
        closing = matching_brace(block, opening)
        locations.append((match.start(), opening, closing + 1))
        cursor = closing + 1

    for start, opening, end in reversed(locations):
        location_block = block[start:end]
        if "add_header" not in location_block or "zodo-security-headers.conf" in location_block:
            continue
        insertion = "\n        include /etc/nginx/snippets/zodo-security-headers.conf;"
        block = block[:opening + 1] + insertion + block[opening + 1:]
    return block


def revalidate_html_documents(block: str) -> str:
    match = re.search(r"\blocation\s+(?:\^~\s+)?/\s*\{", block)
    if not match:
        return block
    opening = block.find("{", match.start())
    closing = matching_brace(block, opening)
    location = block[opening + 1:closing]
    if "zodo-html-revalidate" in location:
        return block
    location = re.sub(r'\badd_header\s+Cache-Control\s+[^;]+;', '', location)
    location = re.sub(r'\bexpires\s+[^;]+;', '', location)
    policy = '\n        # zodo-html-revalidate: do not keep an obsolete page between releases.\n        expires off;\n        add_header Cache-Control "no-cache, must-revalidate" always;'
    return block[:opening + 1] + policy + location + block[closing:]


def serve_public_route_shells(block: str) -> str:
    match = re.search(r"\blocation\s+(?:\^~\s+)?/\s*\{", block)
    if not match:
        return block
    opening = block.find("{", match.start())
    closing = matching_brace(block, opening)
    location = block[opening + 1:closing]
    if "zodo-public-route-shells" in location:
        return block
    fallback = re.compile(r"\btry_files\s+\$uri\s+(?:\$uri/\s+)?/index\.html\s*;")
    if not fallback.search(location):
        return block
    location = fallback.sub("try_files $uri $uri/ /index.html;", location, count=1)
    marker = "\n        # zodo-public-route-shells: serve generated page HTML before SPA fallback."
    return block[:opening + 1] + marker + location + block[closing:]


def remove_legacy_asset_locations(block: str) -> str:
    location_pattern = re.compile(
        r"\blocation\s+~\*\s+[^{}\n]+\{",
    )
    locations: list[tuple[int, int]] = []
    cursor = 0
    while True:
        match = location_pattern.search(block, cursor)
        if not match:
            break
        opening = block.find("{", match.start())
        closing = matching_brace(block, opening)
        location_block = block[match.start():closing + 1]
        is_legacy_asset_cache = (
            "Cache-Control" in location_block
            and any(extension in location_block for extension in ("js|css", "woff", "png", "svg"))
        )
        if is_legacy_asset_cache:
            line_start = block.rfind("\n", 0, match.start()) + 1
            locations.append((line_start, closing + 1))
        cursor = closing + 1

    for start, end in reversed(locations):
        block = block[:start] + block[end:]
    return block


def upgrade_static_asset_locations(block: str) -> str:
    if "zodo-static-assets-v2" in block:
        return block
    marker = block.find("# zodo-static-assets:")
    if marker < 0:
        return block

    line_start = block.rfind("\n", 0, marker) + 1
    location_start = block.find("location", marker)
    if location_start < 0:
        return block
    opening = block.find("{", location_start)
    closing = matching_brace(block, opening)
    return block[:line_start] + STATIC_ASSET_LOCATIONS + block[closing + 1:]


def harden_server(block: str) -> str:
    server_name = re.search(r"server_name\s+[^;]+;", block)
    if not server_name:
        return block

    block = MANAGED_HEADER.sub("", block)
    block = remove_legacy_asset_locations(block)
    block = upgrade_static_asset_locations(block)
    server_name = re.search(r"server_name\s+[^;]+;", block)
    assert server_name

    has_spa_location = bool(re.search(r"location\s+/\s*\{", block))
    document_root = re.search(r"\broot\s+([^;]+);", block)
    serves_spa = has_spa_location or bool(
        document_root and (
            "index.html" in block
            or "zodo" in document_root.group(1).lower()
            or "frontend" in document_root.group(1).lower()
        )
    )
    insertions: list[str] = []
    if re.search(r"(?:^|\s)zodo\.ca(?:\s|$)", server_name.group(0)) and "zodo-apex-redirect" not in block:
        insertions.extend([
            "    # zodo-apex-redirect: use one canonical host for corporate pages.",
            "    if ($host = zodo.ca) { return 301 https://www.zodo.ca$request_uri; }",
        ])
    if "zodo-text-compression" not in block:
        gzip_directive = re.compile(r"^[ \t]*gzip[ \t]+(?:on|off);[ \t]*$", re.MULTILINE)
        if gzip_directive.search(block):
            block = gzip_directive.sub("    gzip on;", block, count=1)
        else:
            insertions.append("    gzip on;")
        if not re.search(r"^[ \t]*gzip_vary[ \t]+", block, re.MULTILINE):
            insertions.append("    gzip_vary on;")
        if not re.search(r"^[ \t]*gzip_min_length[ \t]+", block, re.MULTILINE):
            insertions.append("    gzip_min_length 1024;")
        if not re.search(r"^[ \t]*gzip_types[ \t]+", block, re.MULTILINE):
            insertions.append("    gzip_types text/plain text/css application/javascript application/json application/xml image/svg+xml;")
        insertions.insert(0, "    # zodo-text-compression: compress marketing HTML, CSS, JS, XML and SVG.")
    # HTTP/2 multiplexes the page's many asset and API requests over one
    # connection; under HTTP/1.1 the browser queues all but six of them.
    if re.search(r"^[ \t]*listen[^;]*\b443\b[^;]*\bssl\b", block, re.MULTILINE) and not re.search(r"\bhttp2\b", block):
        insertions.extend([
            "    # zodo-http2: serve this TLS host over HTTP/2 (nginx 1.25.1+).",
            "    http2 on;",
        ])
    if "zodo-security-headers.conf" not in block:
        insertions.append("    include /etc/nginx/snippets/zodo-security-headers.conf;")
    if serves_spa and "zodo-known-route-guard" not in block:
        insertions.extend([
            "    # zodo-known-route-guard: reject unknown SPA paths with a real HTTP 404.",
            "    if ($zodo_known_route = 0) { return 404; }",
        ])
    if serves_spa and "error_page 404 /404.html;" not in block:
        insertions.extend([
            "    error_page 404 /404.html;",
            "    location = /404.html { internal; }",
        ])
    if serves_spa and "zodo-privacy-assets" not in block and not re.search(r"\blocation\s+\^~\s+/legal/\s*\{", block):
        insertions.append(PRIVACY_ASSET_LOCATION)
    if serves_spa and "zodo-static-assets-v2" not in block:
        insertions.append(STATIC_ASSET_LOCATIONS)
    if insertions:
        block = block[:server_name.end()] + "\n" + "\n".join(insertions) + block[server_name.end():]

    if serves_spa:
        block = revalidate_html_documents(block)
        if "roofing.zodo.ca" in server_name.group(0):
            block = serve_public_route_shells(block)
    return harden_location_headers(block)


def harden_config(text: str) -> str:
    server_pattern = re.compile(r"\bserver\s*\{")
    server_ranges: list[tuple[int, int]] = []
    cursor = 0
    while True:
        match = server_pattern.search(text, cursor)
        if not match:
            break
        opening = text.find("{", match.start())
        closing = matching_brace(text, opening)
        server_ranges.append((match.start(), closing + 1))
        cursor = closing + 1

    for start, end in reversed(server_ranges):
        block = text[start:end]
        names = re.search(r"server_name\s+([^;]+);", block)
        if not names or not TARGET_HOST.search(names.group(1)):
            continue
        text = text[:start] + harden_server(block) + text[end:]
    return text


def main() -> None:
    parser = argparse.ArgumentParser(description="Harden ZODO Nginx virtual hosts in place")
    parser.add_argument("site_file", type=Path)
    args = parser.parse_args()
    original = args.site_file.read_text()
    args.site_file.write_text(harden_config(original))


if __name__ == "__main__":
    main()
