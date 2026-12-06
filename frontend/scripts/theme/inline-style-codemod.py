"""Tokenize hex colours inside inline style objects: { background: '#efeaff', color: '#6c5ce7' }.
Usage: python3 -I inline-style-codemod.py [--write] file.tsx|dir ..."""
import re, sys, pathlib, importlib.util
here = pathlib.Path(__file__).parent
spec = importlib.util.spec_from_file_location("tk", here / "css-tokenize.py")
argv = sys.argv; sys.argv = ["x"]; tk = importlib.util.module_from_spec(spec); spec.loader.exec_module(tk); sys.argv = argv
KIND = {"background": "bg", "backgroundColor": "bg", "color": "color", "borderColor": "border", "fill": "color", "stroke": "color"}
PAT = re.compile(r'\b(background|backgroundColor|color|borderColor|fill|stroke)(\s*:\s*)([\'"])(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})\3')
write = "--write" in argv; done = left = 0
files = []
for a in argv[1:]:
    if a.startswith("--"): continue
    p = pathlib.Path(a); files += list(p.rglob("*.tsx")) + list(p.rglob("*.ts")) if p.is_dir() else [p]
for f in files:
    s = f.read_text()
    def rep(m):
        global done, left
        t = tk.classify(m.group(4), KIND[m.group(1)])
        if not t: left += 1; return m.group(0)
        done += 1; return f'{m.group(1)}{m.group(2)}{m.group(3)}{t}{m.group(3)}'
    out = PAT.sub(rep, s)
    if write and out != s: f.write_text(out)
print({"done": done, "left": left})
