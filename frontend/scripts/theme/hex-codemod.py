"""Replace hard-coded hex Tailwind colour classes with Planora design tokens.
Usage: python3 hex-codemod.py <src-dir> [--write]
Only well-understood colours are mapped; everything else is left untouched."""
import re, sys, os, collections

T = {}  # (utility-group, hex) -> token class suffix
def m(groups, hexes, token):
    for g in groups.split():
        for h in hexes.split():
            T[(g, h.lower())] = token

INK = "0f172a 111827 141428 1a1a2e 1e1e3f 1e293b 18181b"
INK2 = "334155 374151 475569 3d4761"
MUTED = "64748b 6b7280 94a3b8 9ca3af 8a8aa8 888 999"
FAINT = "cbd5e1 d1d5db"
PURPLE = "6c5ce7 6637f4 5b4bd5 4413f6 8b5cf6 7c3aed 1264ff 6d28d9 7429f5"
m("text", INK, "foreground"); m("text", INK2, "ink-2"); m("text", MUTED, "muted-foreground"); m("text", FAINT, "faint")
m("text", PURPLE, "primary")
m("text", "16a34a 166534 009e47 15803d", "success-ink"); m("text", "dc2626 991b1b b91c1c", "destructive-ink")
m("text", "d97706 b45309", "warning-ink"); m("text", "2563eb 1e40af 1d4ed8", "info-ink"); m("text", "0d9488 0f766e", "teal")
m("bg", PURPLE, "primary"); m("bg", "f0eeff ede9fe fbfaff f5f3ff f0edff", "primary-soft")
m("bg", "f1f5f9 f3f4f6", "soft"); m("bg", "e2e8f0 e5e7eb", "soft-2")
m("bg", "d97706 f59e0b", "warning"); m("bg", "16a34a 22c55e", "success"); m("bg", "dc2626 ef4444", "destructive")
m("bg", "1e40af 2563eb", "info"); m("bg", "0d9488 14b8a6", "teal")
m("bg", "fee2e2 fef2f2", "destructive-soft"); m("bg", "dcfce7 f0fdf4", "success-soft"); m("bg", "fef3c7 fffbeb", "warning-soft")
m("bg", "eff6ff e0f2fe dbeafe", "info-soft"); m("bg", "ccfbf1 f0fdfa", "teal-soft")
m("border divide", "e2e8f0 e5e7eb f1f5f9 ececf4 eceafb e8e8f0", "border"); m("border divide", "cbd5e1 d1d5db", "line-2")
m("border", PURPLE, "primary"); m("border", "fbbf24 f59e0b d97706", "warning"); m("border", "bbf7d0 86efac", "success/40")
m("border", "fecaca fca5a5", "destructive/40")
m("ring outline", PURPLE, "primary"); m("from via to", PURPLE, "primary")
m("fill stroke", PURPLE, "primary"); m("placeholder", MUTED, "muted-foreground"); m("caret accent", PURPLE, "primary")

m("text", "f59e0b", "warning"); m("border", "1e40af 2563eb", "info"); m("text", "ef4444 ea5455", "destructive-ink")
m("text", "92400e", "warning-ink"); m("border", "dc2626 ef4444", "destructive"); m("bg", "3410c7", "primary"); m("bg", "01c44a", "success")
m("text", "666 777 6a6a8a 5b6b9a", "muted-foreground"); m("text", "3e3e3e", "ink-2"); m("text", "6366f1", "primary")
m("text", "10b981", "success-ink"); m("text", "0369a1", "info-ink"); m("bg", "e8f0ff", "info-soft"); m("bg", "fff7ed", "warning-soft")
m("border", "dfe7ff c9c0f5", "line-2"); m("bg", "14a89a", "teal"); m("bg", "fcfeff", "card")
PAGE_BG = "f8fafc f9fafb f7f7fb fafafa fcfcfd"
RX = re.compile(r'(?<![\w\[-])((?:[a-z0-9-]+:)*)(bg|text|border|divide|ring|outline|from|via|to|fill|stroke|placeholder|caret|accent)-\[#([0-9a-fA-F]{3,8})\]')
CLASS_ATTR = re.compile(r'(["\'`])((?:(?!\1).)*?)\1', re.S)

def fix_string_line(line, stats):
    if '[#' not in line:
        return line
    def rep(mm):
        prefix, util, hx = mm.group(1), mm.group(2), mm.group(3).lower()
        if util == "bg" and hx in PAGE_BG.split():
            tok = "background" if ("min-h-screen" in line or "min-h-[100" in line) else "soft"
        else:
            tok = T.get((util, hx))
        if not tok:
            stats["skipped", f"{util}-[#{hx}]"] += 1
            return mm.group(0)
        stats["done", f"{util}-[#{hx}] -> {util}-{tok}"] += 1
        return f"{prefix}{util}-{tok}"
    return RX.sub(rep, line)

def convert(text, stats):
    def fix_string(sm):
        q, body = sm.group(1), sm.group(2)
        if '[#' not in body:
            return sm.group(0)
        def rep(mm):
            prefix, util, hx = mm.group(1), mm.group(2), mm.group(3).lower()
            if len(hx) == 3:
                hx3 = hx
            if util == "bg" and hx in PAGE_BG.split():
                tok = "background" if ("min-h-screen" in body or "min-h-[100" in body) else "soft"
            else:
                tok = T.get((util, hx))
            if not tok:
                stats["skipped", f"{util}-[#{hx}]"] += 1
                return mm.group(0)
            stats["done", f"{util}-[#{hx}] -> {util}-{tok}"] += 1
            return f"{prefix}{util}-{tok}"
        return q + RX.sub(rep, body) + q
    return ''.join(fix_string_line(line, stats) for line in text.splitlines(keepends=True))

def main():
    root = sys.argv[1]; write = "--write" in sys.argv
    stats = collections.Counter(); files = 0
    for d, _, fs in os.walk(root):
        if "node_modules" in d: continue
        for f in fs:
            if not f.endswith((".tsx", ".ts")): continue
            p = os.path.join(d, f)
            s = open(p, encoding="utf8").read()
            n = convert(s, stats)
            if n != s:
                files += 1
                if write: open(p, "w", encoding="utf8").write(n)
    done = sum(v for (k, _), v in stats.items() if k == "done")
    skipped = sum(v for (k, _), v in stats.items() if k == "skipped")
    print(f"files changed: {files}  replaced: {done}  left: {skipped}")
    left = sorted(((v, n) for (k, n), v in stats.items() if k == "skipped"), reverse=True)
    for v, n in left[:30]: print("  left", v, n)
main()
