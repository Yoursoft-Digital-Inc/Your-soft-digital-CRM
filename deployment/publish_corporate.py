#!/usr/bin/env python3
"""CSS-only corporate hero publishing; never changes services, nginx, databases, or other apps."""
import argparse
import fnmatch
import hashlib
import json
import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import tempfile
from urllib.parse import quote, urlsplit

HOSTS = ("zodo.ca", "www.zodo.ca")
CSS = "assets/responsive-overrides.css"
RUNTIME = "assets/site-runtime.js"
PAGES = ("index.html", "product/index.html", "whats-new/index.html", "contact/index.html",
         "about/index.html", "blog/index.html", "blog/roofing-crm/index.html", "pricing/index.html",
         "book-demo/index.html", "privacy-policy/index.html", "terms-of-service/index.html")
BACKUPS = Path("/var/backups/zodo-corporate-hero")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def parse_config(text):
    pattern = re.compile(r'''\s+|\#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{};]|(?:\$\{\w+\}|\\.|[^\s{};#"'\\])+''')
    parsed, position = [], 0
    while position < len(text):
        match = pattern.match(text, position)
        require(match is not None, "Unparseable nginx configuration")
        raw = match.group()
        position = match.end()
        if raw.isspace() or raw.startswith("#"):
            continue
        quoted = raw.startswith(('"', "'"))
        parsed.append((shlex.split(raw)[0] if quoted else raw, not quoted and raw in "{};"))
    tokens = iter(parsed)

    def block(nested=False):
        result, words = [], []
        for token, structural in tokens:
            if structural and token == ";":
                require(words, "Empty nginx directive")
                result.append((words, []))
                words = []
            elif structural and token == "{":
                require(words, "Unnamed nginx block")
                result.append((words, block(True)))
                words = []
            elif structural and token == "}":
                require(nested and not words, "Malformed nginx block")
                return result
            else:
                words.append(token)
        require(not nested and not words, "Incomplete nginx configuration")
        return result

    return block()


def expanded_config(dump):
    parts = re.split(r"(?m)^# configuration file ([^\n]+):\n", dump)
    if len(parts) == 1:
        return parse_config(dump)  # Also permits compact, self-contained test fixtures.
    files = {parts[i]: parse_config(parts[i + 1]) for i in range(1, len(parts), 2)}
    prefix = str(Path(parts[1]).parent)

    def expand(nodes, chain):
        result = []
        for words, children in nodes:
            if words[0] == "include":
                require(len(words) == 2 and "$" not in words[1], "Unresolved nginx include")
                pattern = words[1] if words[1].startswith("/") else prefix + "/" + words[1]
                matches = sorted(name for name in files if fnmatch.fnmatchcase(name, pattern))
                require(matches or any(c in pattern for c in "*?["), "Missing included config dump")
                for name in matches:
                    require(name not in chain, "Recursive nginx include")
                    result.extend(expand(files[name], chain + [name]))
            else:
                result.append((words, expand(children, chain)))
        return result

    return expand(files[parts[1]], [parts[1]])


def flattened(nodes):
    for words, children in nodes:
        yield words
        yield from flattened(children)


def overlaps(a, b):
    return a == b or a in b.parents or b in a.parents



def validate_static_routing(nodes):
    """Permit only the inspected, untouched /api/ loopback proxy, never asset routing."""
    permitted = []
    for words, children in nodes:
        if words != ["location", "/api/"]:
            continue
        proxies = [w for w in flattened(children) if w[0] == "proxy_pass"]
        if not proxies:
            continue
        require(len(proxies) == 1 and proxies[0] == ["proxy_pass", "http://127.0.0.1:8002"],
                "Unapproved corporate API proxy target")
        require(all(not nested for _, nested in children), "Nested corporate API routing is not allowed")
        require(not any(w[0] in {"root", "alias", "return", "rewrite", "try_files"} for w, _ in children),
                "Corporate API location contains additional routing")
        permitted.append(proxies[0])
    require(len(permitted) <= 1, "Duplicate corporate API proxy location")
    for words in flattened(nodes):
        require(words[0] not in {"alias", "fastcgi_pass", "uwsgi_pass", "scgi_pass", "grpc_pass"},
                "Corporate vhost contains alias or unapproved proxy routing")
        if words[0] == "proxy_pass":
            require(any(words is approved for approved in permitted), "Corporate proxy location is not the approved /api/ prefix")


def detect_site(dump):
    servers = []

    def visit(nodes, inherited=()):
        roots = [w for w, _ in nodes if w[0] == "root"] or list(inherited)
        for words, children in nodes:
            if words[0] == "server" and children:
                servers.append((children, roots))
            else:
                visit(children, roots)

    visit(expanded_config(dump))
    hosts, selected, static_roots = {}, set(), set()
    for index, (nodes, _) in enumerate(servers):
        names = [v for w, _ in nodes if w[0] == "server_name" for v in w[1:]]
        https = any(w[0] == "listen" and "ssl" in w and
                    any(re.fullmatch(r"(?:.*:)?443", v) for v in w[1:]) for w, _ in nodes)
        if not https or not set(names).intersection(HOSTS):
            continue
        require(names and set(names) <= set(HOSTS), "Corporate vhost includes unrelated hostnames")
        require(not any(name in hosts for name in names), "Ambiguous corporate HTTPS vhost")
        directives = list(flattened(nodes))
        validate_static_routing(nodes)
        direct_returns = [w for w, _ in nodes if w[0] == "return"]
        if direct_returns:
            require(len(direct_returns) == 1 and len(direct_returns[0]) == 3, "Ambiguous corporate redirect")
            _, status, target = direct_returns[0]
            match = re.fullmatch(r"https://(zodo\.ca|www\.zodo\.ca)\$request_uri", target)
            require(status in {"301", "302", "307", "308"} and match is not None, "Unapproved corporate redirect")
            info = {"kind": "redirect", "target_host": match[1], "status": int(status)}
        else:
            roots = [w for w in directives if w[0] == "root"]
            require(len(roots) == 1 and any(w is roots[0] for w, _ in nodes),
                    "Corporate static vhost requires one server-level root")
            require(len(roots[0]) == 2 and roots[0][1].startswith("/") and "$" not in roots[0][1],
                    "Corporate document root must be a literal absolute path")
            literal = Path(roots[0][1])
            require(not literal.is_symlink(), "Corporate document root cannot be a symlink")
            root = literal.resolve(strict=True)
            require(root.is_dir() and len(root.parts) >= 4, "Unsafe corporate document root")
            require((root / "index.html").is_file() and not (root / "index.html").is_symlink(),
                    "Existing corporate homepage required")
            static_roots.add(root)
            info = {"kind": "static", "document_root": str(root)}
        selected.add(index)
        for name in names:
            hosts[name] = dict(info)
    require(set(hosts) == set(HOSTS), "Both apex and www HTTPS vhosts must be identified")
    require(len(static_roots) == 1, "Expected one isolated corporate root; different static roots need review")
    root = next(iter(static_roots))
    for host in HOSTS:
        seen, current = set(), host
        while hosts[current]["kind"] == "redirect":
            require(current not in seen, "Corporate redirect loop")
            seen.add(current)
            current = hosts[current]["target_host"]
        require(hosts[current]["document_root"] == str(root), "Corporate redirect reaches another root")
    for index, (nodes, inherited) in enumerate(servers):
        if index in selected:
            continue
        paths = [w for w in flattened(nodes) if w[0] in {"root", "alias"}]
        if not any(w[0] == "root" for w, _ in nodes):
            paths.extend(inherited)
        for words in paths:
            require(len(words) == 2 and words[1].startswith("/") and "$" not in words[1],
                    "Cannot prove isolation from another vhost's dynamic root/alias")
            require(not overlaps(root, Path(words[1]).resolve()), "Corporate root overlaps another vhost")
    return root, hosts


def inspect_config(dump):
    """Only routing metadata for exact corporate HTTPS vhosts, before strict guards."""
    result = []

    def sanitized_target(value):
        if "://" in value:
            try:
                parsed = urlsplit(value)
                return {"scheme": parsed.scheme, "host": parsed.hostname,
                        "port": parsed.port, "has_path": parsed.path not in ("", "/"),
                        "has_query": bool(parsed.query), "has_credentials": bool(parsed.username)}
            except ValueError:
                return {"target": "opaque"}
        return value if re.fullmatch(r"[A-Za-z0-9_./:$\[\]-]+", value) else "opaque"

    def routing(nodes, locations=()):
        found = []
        for words, children in nodes:
            if words[0] == "location":
                found.append({"directive": "location", "locations": list(locations), "arguments": words[1:]})
                found.extend(routing(children, (*locations, " ".join(words[1:]))))
            elif words[0] in {"root", "alias", "proxy_pass", "fastcgi_pass", "uwsgi_pass", "scgi_pass", "grpc_pass", "return"}:
                values = words[1:] if words[0] in {"root", "alias"} else [sanitized_target(v) for v in words[1:]]
                found.append({"directive": words[0], "locations": list(locations), "arguments": values})
                found.extend(routing(children, locations))
            else:
                found.extend(routing(children, locations))
        return found

    def visit(nodes):
        for words, children in nodes:
            if words[0] == "server" and children:
                names = [v for w, _ in children if w[0] == "server_name" for v in w[1:]]
                listens = [w[1:] for w, _ in children if w[0] == "listen"]
                https = any("ssl" in values and any(re.fullmatch(r"(?:.*:)?443", v) for v in values) for values in listens)
                if set(names).intersection(HOSTS) and https:
                    result.append({"server_names": names, "listen": listens, "routing": routing(children)})
            else:
                visit(children)

    visit(expanded_config(dump))
    return {"operation": "corporate-config-inspect", "read_only": True, "servers": result}


def safe_file(root, name):
    require(name in {CSS, RUNTIME, *PAGES}, "File outside CSS-only corporate allowlist")
    path = root / name
    require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(root),
            "Expected regular existing corporate file: " + name)
    for parent in path.parents:
        if parent == root:
            break
        require(not parent.is_symlink(), "Symlink within corporate document root")
    return path


def read_inventory(root):
    files = {name: safe_file(root, name).read_bytes() for name in (CSS, RUNTIME, *PAGES)}
    require(len(files[CSS]) < 2_000_000 and b".section-hero" in files[CSS], "Unexpected corporate stylesheet")
    require(b'https://api.zodo.ca' in files[RUNTIME] and b'https://roofing.zodo.ca' in files[RUNTIME],
            "Unexpected corporate runtime")
    version = digest(files[RUNTIME] + files[CSS])[:12]
    entries = []
    for name in (CSS, RUNTIME, *PAGES):
        row = {"path": name, "sha256": digest(files[name]), "bytes": len(files[name])}
        if name in PAGES:
            refs = re.findall(rb'/assets/(responsive-overrides\.css|site-runtime\.js)\?v=([a-f0-9]{12})(?=["\'])', files[name])
            require(sorted(refs) == sorted([(b"responsive-overrides.css", version.encode()),
                                            (b"site-runtime.js", version.encode())]),
                    "Unexpected or inconsistent shared-asset references: " + name)
            row["shared_version"] = version
        entries.append(row)
    fingerprint = digest(json.dumps(entries, sort_keys=True, separators=(",", ":")).encode())
    return files, {"css_sha256": digest(files[CSS]), "runtime_sha256": digest(files[RUNTIME]),
                   "shared_version": version, "inventory_sha256": fingerprint, "files": entries}


def fetch_local(host, url):
    result = subprocess.run(["curl", "--silent", "--show-error", "--compressed", "--noproxy", "*",
                             "--proto", "=https", "--max-time", "20", "--resolve", host + ":443:127.0.0.1",
                             "-H", "Cache-Control: no-cache", "--write-out", "\n%{http_code}\n%{redirect_url}",
                             "https://" + host + quote(url, safe="/?=&")],
                            check=True, capture_output=True)
    body, status, redirect = result.stdout.rsplit(b"\n", 2)
    return body, int(status), redirect.decode()


def inspect_site(root, hosts, public_check=True):
    files, inventory = read_inventory(root)
    public = {}
    if public_check:
        for host in HOSTS:
            try:
                body, status, redirect = fetch_local(host, "/")
                public[host] = {"status": status, "redirect": redirect or None, "body_sha256": digest(body)}
            except (subprocess.SubprocessError, ValueError):
                public[host] = {"error": "LOCAL_HTTPS_INSPECTION_FAILED"}
    return {"operation": "corporate-hero-inspect", "read_only": True, "document_root": str(root),
            "hosts": hosts, "public_https": public, **inventory}


def plan_css(root, new_css, expected_css, expected_runtime, expected_inventory):
    files, inventory = read_inventory(root)
    require(inventory["css_sha256"] == expected_css, "Live CSS differs from approved baseline")
    require(inventory["runtime_sha256"] == expected_runtime, "Live runtime differs from approved baseline")
    require(inventory["inventory_sha256"] == expected_inventory, "Live HTML/inventory differs from inspected baseline")
    require(len(new_css) < 2_000_000 and b".section-hero" in new_css, "Invalid corporate CSS artifact")
    new_css.decode("utf-8")
    require(digest(new_css) != expected_css, "Stylesheet is unchanged")
    old_version = inventory["shared_version"]
    new_version = digest(files[RUNTIME] + new_css)[:12]
    changes = {CSS: new_css}
    for name in PAGES:
        updated = files[name]
        for asset in (CSS, RUNTIME):
            before = ("/" + asset + "?v=" + old_version).encode()
            after = ("/" + asset + "?v=" + new_version).encode()
            require(updated.count(before) == 1, "Unexpected HTML asset reference count")
            updated = updated.replace(before, after)
        changes[name] = updated
    return files, changes, {"old_version": old_version, "new_version": new_version,
                            "baseline_inventory_sha256": expected_inventory}


def sync_directory(path):
    descriptor = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(descriptor)
    finally:
        os.close(descriptor)


def atomic_write(path, data, metadata):
    fd, temporary = tempfile.mkstemp(prefix=".corporate-hero-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
            os.fchmod(stream.fileno(), metadata["mode"])
            if os.geteuid() == 0:
                os.fchown(stream.fileno(), metadata["uid"], metadata["gid"])
            os.fsync(stream.fileno())
        os.replace(temporary, path)
        sync_directory(path.parent)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def verify_https(hosts, files):
    checks = {"/": files["index.html"], "/" + CSS: files[CSS], "/" + RUNTIME: files[RUNTIME]}
    checks.update({"/" + name.removesuffix("index.html"): files[name] for name in PAGES if name != "index.html"})
    for host in HOSTS:
        for url, expected in checks.items():
            current, visited = host, set()
            while True:
                require(current not in visited, "HTTPS redirect loop")
                visited.add(current)
                body, status, redirect = fetch_local(current, url)
                info = hosts[current]
                if info["kind"] == "redirect":
                    require(status == info["status"] and redirect == "https://" + info["target_host"] + url,
                            "Unexpected public corporate redirect")
                    current = info["target_host"]
                    continue
                require(status == 200 and not redirect and digest(body) == digest(expected),
                        "Corporate HTTPS content mismatch: " + current + url)
                break


def rollback(root, backup):
    manifest = json.loads((backup / "manifest.json").read_text())
    require(manifest["root"] == str(root), "Rollback root differs from current corporate vhost")
    require(set(manifest["files"]) == {CSS, *PAGES}, "Unexpected rollback file allowlist")
    for name, record in manifest["files"].items():
        current = safe_file(root, name).read_bytes()
        require(digest(current) in {record["old"], record["new"]}, "Later file changes prevent rollback")
        require(digest((backup / "files" / name).read_bytes()) == record["old"], "Backup integrity failure")
    for name in (CSS, *[p for p in PAGES if p != "index.html"], "index.html"):
        atomic_write(safe_file(root, name), (backup / "files" / name).read_bytes(), manifest["files"][name])
    return manifest


def publish(root, hosts, new_css, expected_css, expected_runtime, expected_inventory, backup, verify=verify_https):
    require(not overlaps(root, backup.resolve()) and not backup.exists(), "Invalid or existing release backup")
    original, changes, summary = plan_css(root, new_css, expected_css, expected_runtime, expected_inventory)
    records = {}
    for name, data in changes.items():
        stat = safe_file(root, name).stat()
        records[name] = {"old": digest(original[name]), "new": digest(data), "mode": stat.st_mode & 0o7777,
                         "uid": stat.st_uid, "gid": stat.st_gid}
    created_directories, existing_parent = [], backup
    while not existing_parent.exists():
        created_directories.append(existing_parent)
        existing_parent = existing_parent.parent
    backup.mkdir(parents=True, mode=0o700)
    for name in changes:
        destination = backup / "files" / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(safe_file(root, name), destination)
        require(digest(destination.read_bytes()) == records[name]["old"], "Baseline changed during backup")
        with destination.open("rb") as saved:
            os.fsync(saved.fileno())
    manifest = {"root": str(root), "files": records, **summary}
    atomic_write(backup / "manifest.json", json.dumps(manifest, indent=2).encode(),
                 {"mode": 0o600, "uid": os.geteuid(), "gid": os.getegid()})
    directories = {existing_parent, *created_directories, *(p for p in backup.rglob("*") if p.is_dir())}
    for directory in sorted(directories, key=lambda p: len(p.parts), reverse=True):
        sync_directory(directory)
    # Recheck all baseline files, including untouched runtime, immediately before writing.
    require(read_inventory(root)[1]["inventory_sha256"] == expected_inventory, "Baseline changed before publication")
    try:
        for name in (CSS, *[p for p in PAGES if p != "index.html"], "index.html"):
            require(digest(safe_file(root, name).read_bytes()) == records[name]["old"],
                    "File changed immediately before replacement: " + name)
            atomic_write(safe_file(root, name), changes[name], records[name])
        require(digest(safe_file(root, RUNTIME).read_bytes()) == expected_runtime, "Runtime changed during publication")
        verify(hosts, {**original, **changes})
    except BaseException:
        rollback(root, backup)
        raise
    return {"operation": "corporate-hero-published", "document_root": str(root), "backup": str(backup),
            "changed_files": list(changes), **summary}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    actions.add_parser("inspect")
    actions.add_parser("inspect-config")
    deploy = actions.add_parser("publish")
    deploy.add_argument("--css", type=Path, required=True)
    deploy.add_argument("--expected-css-sha256", required=True)
    deploy.add_argument("--expected-runtime-sha256", required=True)
    deploy.add_argument("--expected-inventory-sha256", required=True)
    deploy.add_argument("--release-id", required=True)
    undo = actions.add_parser("rollback")
    undo.add_argument("--release-id", required=True)
    args = parser.parse_args()
    dump = subprocess.run(["nginx", "-T"], check=True, capture_output=True, text=True).stdout
    if args.action == "inspect-config":
        print(json.dumps(inspect_config(dump), sort_keys=True))
        return
    root, hosts = detect_site(dump)
    if args.action == "inspect":
        print(json.dumps(inspect_site(root, hosts), sort_keys=True))
        return
    require(os.geteuid() == 0, "Publishing and rollback require sudo")
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,100}", args.release_id), "Invalid release ID")
    import fcntl
    with open("/var/lock/zodo-corporate-hero.lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        backup = BACKUPS / args.release_id
        if args.action == "publish":
            for value in (args.expected_css_sha256, args.expected_runtime_sha256, args.expected_inventory_sha256):
                require(re.fullmatch(r"[a-f0-9]{64}", value), "Invalid baseline SHA256")
            result = publish(root, hosts, args.css.read_bytes(), args.expected_css_sha256,
                             args.expected_runtime_sha256, args.expected_inventory_sha256, backup)
        else:
            rollback(root, backup)
            result = {"operation": "corporate-hero-rolled-back", "document_root": str(root), "backup": str(backup)}
        print(json.dumps(result, sort_keys=True))


if __name__ == "__main__":
    main()
