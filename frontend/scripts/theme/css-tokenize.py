"""Rewrite hex colours in page CSS to Planora design tokens.
Classifies each colour by hue/saturation/lightness and by the CSS property it sits on.
Skips gradients, shadows and anything it can't classify confidently.
Usage: python3 css-tokenize.py [--write] file.css ..."""
import re, sys, colorsys, collections

def hsl(hexs):
    h = hexs.lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    r, g, b = (int(h[i:i+2], 16) / 255 for i in (0, 2, 4))
    hh, l, s = colorsys.rgb_to_hls(r, g, b)
    return hh * 360, s * 100, l * 100

def chroma(hexs):
    h = hexs.lstrip('#')
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    v = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return max(v) - min(v)

def tok(name, alpha=None):
    return f"hsl(var(--{name}) / {alpha})" if alpha else f"hsl(var(--{name}))"

def family(h, s, l):
    if l < 22 or s < 30 or (s < 50 and l > 80) or (s < 40 and l < 32): return "neutral"
    if 235 <= h <= 290: return "purple"
    if 290 < h <= 340: return "pink"
    if h > 340 or h < 15: return "red"
    if 15 <= h < 55: return "amber"
    if 55 <= h < 165: return "green"
    if 165 <= h < 190: return "teal"
    if 190 <= h < 235: return "blue"
    return None

STATUS = {"green": "success", "red": "destructive", "amber": "warning", "blue": "info", "pink": "pink", "teal": "teal"}

def classify(hexs, kind):
    h, s, l = hsl(hexs)
    fam = "neutral" if chroma(hexs) < 0.045 else family(h, s, l)
    if fam == "neutral":
        if kind == "color":
            if l >= 99: return None  # white text on coloured buttons: keep
            if l < 20: return tok("foreground")
            if l < 45: return tok("ink-2")
            if l < 75: return tok("muted-foreground")
            if l < 90: return tok("muted-foreground")  # light-grey text (placeholders, icons)
            return tok("foreground")             # near-white text inside dark-mode blocks
        if kind == "bg":
            if l >= 99: return tok("card")
            if l >= 96: return tok("soft")
            if l >= 91: return tok("soft-2")
            if l >= 80: return tok("line-2")
            if l < 9: return tok("background")
            if l < 14: return tok("card")
            if l < 20: return tok("soft")
            if l < 32: return tok("soft-2")
            return None
        if kind == "border":
            if l >= 92: return tok("border")
            if l >= 80: return tok("line-2")
            if l < 30: return tok("border")
            return None
        return None
    if fam == "purple":
        if kind == "bg":
            if l >= 92: return tok("primary-soft")
            if l >= 80: return tok("primary", 0.25)
            if l < 30: return tok("primary-soft")   # deep purple tints in dark blocks
            return tok("primary")
        if kind == "border":
            if l >= 88: return tok("primary", 0.2)
            if l < 30: return tok("primary", 0.35)
            return tok("primary")
        if l < 30: return tok("primary")
        return tok("primary")
    if fam in STATUS:
        base = STATUS[fam]
        soft = {"success": "success-soft", "destructive": "destructive-soft", "warning": "warning-soft", "info": "info-soft", "pink": "pink-soft", "teal": "teal-soft"}[base]
        ink = {"success": "success-ink", "destructive": "destructive-ink", "warning": "warning-ink", "info": "info-ink", "pink": "pink", "teal": "teal"}[base]
        if kind == "bg": return tok(soft) if l >= 88 else tok(base)
        if kind == "border": return tok(base, 0.35) if l >= 80 else tok(base)
        return tok(ink)
    return None

PROP_KIND = {"color": "color", "background": "bg", "background-color": "bg", "fill": "color", "stroke": "color",
             "caret-color": "color", "outline-color": "border", "text-decoration-color": "color"}
DECL = re.compile(r'(?<![\w-])([a-z-]+)\s*:\s*([^;{}]+)')
HEX = re.compile(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b')

def kind_of(prop):
    if prop.startswith("--"):
        n = prop[2:]
        if any(k in n for k in ("shadow", "glow", "gradient", "tw-")): return None
        if any(k in n for k in ("border", "line", "divider", "stroke", "ring", "outline", "rule")): return "border"
        if any(k in n for k in ("bg", "surface", "soft", "tint", "light", "fill", "panel", "card", "page", "canvas", "background", "track")): return "bg"
        return "color"
    if prop in PROP_KIND: return PROP_KIND[prop]
    if prop.startswith("border") and "radius" not in prop and "width" not in prop and "style" not in prop and "spacing" not in prop and "collapse" not in prop: return "border"
    return None

def run(path, write, stats):
    s = open(path, encoding="utf8").read()
    def fix(m):
        prop, val = m.group(1), m.group(2)
        k = kind_of(prop)
        if not k or "gradient" in val or "url(" in val or "var(" in val: return m.group(0)
        def rep(hm):
            t = classify(hm.group(0), k)
            if t: stats["done"] += 1; return t
            stats["left"] += 1; return hm.group(0)
        return f"{prop}:{' ' if m.group(0)[len(prop)+1:len(prop)+2]==' ' else ''}{HEX.sub(rep, val.lstrip())}"
    only = [a[7:] for a in sys.argv if a.startswith("--only=")]
    if only:
        out = re.sub(r"([^{}]+)\{([^{}]*)\}", lambda b: b.group(0) if not any(o in b.group(1) for o in only) else b.group(1) + "{" + DECL.sub(fix, b.group(2)) + "}", s)
    else:
        out = DECL.sub(fix, s)
    if write and out != s: open(path, "w", encoding="utf8").write(out)

stats = collections.Counter(); write = "--write" in sys.argv
for f in [a for a in sys.argv[1:] if not a.startswith("--")]: run(f, write, stats)
print(dict(stats))
