#!/usr/bin/env python3
"""Scoped, rollback-capable static admin release. Never changes nginx or services."""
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
from urllib.parse import quote

HOST = "admin.zodo.ca"
BACKUPS = Path("/var/backups/zodo-admin")
API = b"https://api.zodo.ca/api/v1/admin"
COLORS = (b"#01ace2", b"#67b52f", b"#f87b01", b"#fdbf02")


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


def detect_root(dump):
    servers = []

    def visit(nodes, inherited=()):
        roots = [w for w, _ in nodes if w[0] == "root"] or list(inherited)
        for words, children in nodes:
            if words[0] == "server" and children:
                servers.append((children, roots))
            else:
                visit(children, roots)

    visit(expanded_config(dump))
    candidates = []
    for nodes, inherited in servers:
        names = [v for w, _ in nodes if w[0] == "server_name" for v in w[1:]]
        https = any(w[0] == "listen" and "ssl" in w and
                    any(re.fullmatch(r"(?:.*:)?443", v) for v in w[1:]) for w, _ in nodes)
        if HOST in names and https:
            require(names == [HOST], "Admin HTTPS vhost must name only admin.zodo.ca")
            candidates.append((nodes, inherited))
    require(len(candidates) == 1, "Expected exactly one admin HTTPS vhost")
    chosen, _ = candidates[0]
    directives = list(flattened(chosen))
    require(not any(w[0] in {"alias", "proxy_pass", "fastcgi_pass", "uwsgi_pass", "scgi_pass", "grpc_pass"}
                    for w in directives), "Admin vhost contains proxy or alias routing")
    roots = [w for w in directives if w[0] == "root"]
    require(len(roots) == 1 and any(w is roots[0] for w, _ in chosen),
            "Admin requires exactly one server-level document root")
    require(len(roots[0]) == 2 and roots[0][1].startswith("/") and "$" not in roots[0][1],
            "Admin root must be a literal absolute path")
    literal = Path(roots[0][1])
    require(not literal.is_symlink(), "Admin document root cannot be a symlink")
    root = literal.resolve(strict=True)
    require(root.is_dir() and len(root.parts) >= 4, "Unsafe admin document root")
    require((root / "index.html").is_file() and not (root / "index.html").is_symlink(),
            "Existing regular admin index.html required")
    for nodes, inherited in servers:
        if nodes is chosen:
            continue
        paths = [w for w in flattened(nodes) if w[0] in {"root", "alias"}]
        if not any(w[0] == "root" for w, _ in nodes):
            paths.extend(inherited)
        for words in paths:
            require(len(words) == 2 and words[1].startswith("/") and "$" not in words[1],
                    "Cannot prove isolation from another vhost's dynamic root/alias")
            require(not overlaps(root, Path(words[1]).resolve()), "Admin root shared with another vhost")
    return root


def validate_dist(directory):
    directory = Path(directory).resolve(strict=True)
    require(directory.is_dir(), "Dist directory missing")
    files = {}
    for file in sorted(directory.rglob("*")):
        require(not file.is_symlink(), "Symlink in release artifact")
        if file.is_dir():
            continue
        require(file.is_file(), "Non-regular release artifact")
        name = file.relative_to(directory).as_posix()
        require(not any(part.startswith(".") for part in Path(name).parts), "Hidden release artifact")
        files[name] = file.read_bytes()
    require({"index.html", "zodo-mark.svg", "favicon.svg"} <= files.keys(), "Required release assets missing")
    require(len(files) < 1000 and sum(map(len, files.values())) < 100_000_000, "Oversized release artifact")
    entry = files["index.html"].decode()
    refs = re.findall(r'(?:src|href)=["\'](/(?!/)[^"\']+)["\']', entry)
    require(any(p.endswith(".js") for p in refs), "No compiled entry script")
    require(all(p[1:] in files for p in refs), "Entry references missing assets")
    js = b"\n".join(v for k, v in files.items() if k.endswith(".js"))
    css = b"\n".join(v.lower() for k, v in files.items() if k.endswith(".css"))
    require(API in js, "Production admin API missing from bundle")
    api_urls = re.findall(rb'https?://[^\s"\'`<>(){}]*?/api/v1/admin', js)
    require(set(api_urls) == {API}, "Non-production admin API found in bundle")
    require(not re.search(rb"127\.0\.0\.1|localhost:418[45]|fixture-account|ui-review-only|UI Fixture Admin", js),
            "Fixture/loopback bundle cannot be published")
    require(all(color in css for color in COLORS), "Four-color brand tokens missing")
    require(files["zodo-mark.svg"] == files["favicon.svg"], "Logo and favicon differ")
    require(all(color in files["zodo-mark.svg"].lower() for color in COLORS), "Logo brand colors missing")
    for match in re.finditer(rb'(?:\./|assets/)([\w-]+\.(?:js|css))', js):
        require("assets/" + match[1].decode() in files, "Missing lazy asset")
    return files


def safe_target(root, name):
    path = root / name
    require(not Path(name).is_absolute() and ".." not in Path(name).parts, "Unsafe artifact path")
    require(not path.is_symlink() and path.resolve().is_relative_to(root), "Symlink escapes document root")
    for parent in path.parents:
        if parent == root:
            break
        require(not parent.is_symlink(), "Symlink asset directory")
    require(not path.exists() or path.is_file(), "Target is not a regular file")
    return path


def atomic_write(path, data, metadata=None):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o755)
    fd, temporary = tempfile.mkstemp(prefix=".admin-release-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
            os.fchmod(stream.fileno(), metadata["mode"] if metadata else 0o644)
            if metadata and (os.geteuid() == 0):
                os.fchown(stream.fileno(), metadata["uid"], metadata["gid"])
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def verify_https(files):
    checks = {"/" + name: content for name, content in files.items()}
    checks.update({p: files["index.html"] for p in ("/", "/login", "/tenants", "/revenue",
                                                   "/subscriptions", "/system", "/support-tickets")})
    for url, expected in checks.items():
        result = subprocess.run(["curl", "--silent", "--show-error", "--fail", "--compressed",
                                 "--noproxy", "*", "--proto", "=https", "--max-time", "20",
                                 "--resolve", HOST + ":443:127.0.0.1", "-H", "Cache-Control: no-cache",
                                 "--write-out", "%{http_code}", "https://" + HOST + quote(url, safe="/")],
                                check=True, capture_output=True)
        require(result.stdout[-3:] == b"200" and digest(result.stdout[:-3]) == digest(expected),
                "Local HTTPS verification failed: " + url)


def rollback(root, backup):
    manifest = json.loads((backup / "manifest.json").read_text())
    require(manifest["root"] == str(root), "Backup root differs from current admin vhost")
    for name, record in manifest["files"].items():
        target = safe_target(root, name)
        if target.exists():
            require(digest(target.read_bytes()) in {record["new"], record.get("old")},
                    "File changed after release; refusing rollback: " + name)
        if record.get("old"):
            require(digest((backup / "files" / name).read_bytes()) == record["old"], "Backup hash mismatch")
    for name in sorted(manifest["files"], key=lambda n: n == "index.html"):
        record = manifest["files"][name]
        target = safe_target(root, name)
        if record.get("old"):
            atomic_write(target, (backup / "files" / name).read_bytes(), record)
        elif target.exists():
            target.unlink()
    return manifest


def publish(root, files, backup, verify=verify_https):
    require(not overlaps(root, backup.resolve()), "Backup must be outside document root")
    require(not backup.exists(), "Release backup already exists; use a new release ID")
    records = {}
    for name, content in files.items():
        target = safe_target(root, name)
        record = {"new": digest(content)}
        if target.exists():
            stat = target.stat()
            record.update(old=digest(target.read_bytes()), mode=stat.st_mode & 0o7777,
                          uid=stat.st_uid, gid=stat.st_gid)
        records[name] = record
    backup.mkdir(parents=True, mode=0o700)
    for name, record in records.items():
        if record.get("old"):
            destination = backup / "files" / name
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(safe_target(root, name), destination)
            require(digest(destination.read_bytes()) == record["old"], "Backup changed during creation")
    manifest = {"root": str(root), "files": records}
    atomic_write(backup / "manifest.json", json.dumps(manifest, indent=2).encode())
    try:
        for name in sorted(files, key=lambda n: n == "index.html"):
            atomic_write(safe_target(root, name), files[name], records[name] if records[name].get("old") else None)
        verify(files)
    except BaseException:
        rollback(root, backup)
        raise
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    actions.add_parser("inspect")
    deploy = actions.add_parser("publish")
    deploy.add_argument("--dist", type=Path, required=True)
    deploy.add_argument("--release-id", required=True)
    undo = actions.add_parser("rollback")
    undo.add_argument("--release-id", required=True)
    args = parser.parse_args()
    dump = subprocess.run(["nginx", "-T"], check=True, capture_output=True, text=True).stdout
    root = detect_root(dump)
    if args.action == "inspect":
        print(json.dumps({"host": HOST, "document_root": str(root), "index_sha256": digest((root / "index.html").read_bytes())}))
        return
    require(os.geteuid() == 0, "Publish and rollback require sudo")
    require(re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,100}", args.release_id), "Invalid release ID")
    import fcntl
    with open("/var/lock/zodo-admin-publish.lock", "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        backup = BACKUPS / args.release_id
        if args.action == "publish":
            files = validate_dist(args.dist)
            require(not overlaps(root, args.dist.resolve()), "Stage release outside document root")
            publish(root, files, backup)
        else:
            rollback(root, backup)
        print(json.dumps({"action": args.action, "host": HOST, "document_root": str(root), "backup": str(backup), "result": "ok"}))


if __name__ == "__main__":
    main()
