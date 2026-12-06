import re, sys, colorsys, pathlib
root = pathlib.Path(sys.argv[1]); write = '--write' in sys.argv
PAT = re.compile(r'(?<![\w-])((?:[a-z0-9]+:)*)(text|bg|border)-\[#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\]')
def hsl(h):
    if len(h)==3: h=''.join(c*2 for c in h)
    r,g,b=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    H,L,S=colorsys.rgb_to_hls(r,g,b); return H*360,S*100,L*100
def tok(util,h):
    H,S,L=hsl(h)
    neutral = S<35 or L<20
    purple = 235<=H<=280 and S>=40
    if util=='text' and neutral:
        if L<30: return 'text-foreground'
        if L<55: return 'text-ink-2'
        if L<75: return 'text-muted-foreground'
    if util=='bg':
        if neutral and L>=94: return 'bg-soft'
        if purple and L>=92: return 'bg-primary-soft'
        if S>=40 and L>=90:
            if H<15 or H>=345: return 'bg-destructive-soft'
            if H<65: return 'bg-warning-soft'
            if 80<=H<170: return 'bg-success-soft'
            if 170<=H<200: return 'bg-teal-soft'
            if 200<=H<235: return 'bg-info-soft'
            if 300<=H<345: return 'bg-pink-soft'
    if util=='border':
        if neutral and L>=80: return 'border-border'
        if purple and L>=80: return 'border-primary/20'
    return None
tot=0; files=0
for p in root.rglob('*.tsx'):
    s=str(p)
    if '/public-v2/' in s or '/site/' in s: continue
    src=p.read_text(); n=0
    def rep(m):
        global n
        t=tok(m.group(2),m.group(3))
        if not t: return m.group(0)
        n+=1; return m.group(1)+t
    new=PAT.sub(rep,src)
    if n:
        files+=1; tot+=n
        if write: p.write_text(new)
print({'files':files,'replaced':tot})
