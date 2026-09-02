#!/usr/bin/env python3
import argparse
import re
from pathlib import Path


TARGET_HOST = re.compile(
    r"(?:^|\s)(?:www\.)?zodo\.ca(?:\s|$)|(?:^|\s)roofing\.zodo\.ca(?:\s|$)",
)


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


def harden_server(block: str) -> str:
    server_name = re.search(r"server_name\s+[^;]+;", block)
    if not server_name:
        return block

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
    if serves_spa and "zodo-static-assets" not in block:
        insertions.extend([
            "    # zodo-static-assets: missing versioned/public files must not fall back to the SPA shell.",
            "    location ~ ^/(?:assets|landing|social|crm-reference)(?:/|$) { try_files $uri =404; }",
        ])
    if insertions:
        block = block[:server_name.end()] + "\n" + "\n".join(insertions) + block[server_name.end():]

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
