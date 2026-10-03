"""Re-tone a V3 stylesheet onto the EarnDuel tokens.
Every colour literal becomes the nearest token colour (alpha kept); the V3 custom properties
are re-pointed at the tokens; fonts are swapped to the handbook's three families."""
import re, colorsys
TOK = {
 'brand-volt':'#D7F04A','brand-signal':'#4FD6C8','ink-950':'#0B0C0E','ink-900':'#121316','ink-800':'#1A1B1F',
 'ink-700':'#2A2D33','ink-500':'#5C606B','ink-300':'#A2A6B0','paper':'#F3F3EE','market-long':'#3DDC84',
 'market-short':'#F0445A','event-amber':'#F0AE3C','event-violet':'#8E7CF8'}
def hx(h):
    h=h.lstrip('#')
    if len(h)==3: h=''.join(c*2 for c in h)
    return tuple(int(h[i:i+2],16) for i in (0,2,4))
TRGB={k:hx(v) for k,v in TOK.items()}
def lin(c):
    c=c/255; return c/12.92 if c<=.04045 else ((c+.055)/1.055)**2.4
def lab(rgb):
    r,g,b=(lin(x) for x in rgb)
    X=(r*.4124+g*.3576+b*.1805)/.95047; Y=(r*.2126+g*.7152+b*.0722); Z=(r*.0193+g*.1192+b*.9505)/1.08883
    f=lambda t: t**(1/3) if t>.008856 else 7.787*t+16/116
    return (116*f(Y)-16, 500*(f(X)-f(Y)), 200*(f(Y)-f(Z)))
TLAB={k:lab(v) for k,v in TRGB.items()}
def nearest(rgb):
    L=lab(rgb); best=None
    for k,v in TLAB.items():
        d=sum((a-b)**2 for a,b in zip(L,v))
        if best is None or d<best[0]: best=(d,k)
    return best[1]
def tok_rgba(k,a):
    r,g,b=TRGB[k]
    return f'rgba({r},{g},{b},{a})' if a is not None and float(a)<1 else f'var(--ed-{k})'
def sub_colors(css):
    def rgba(m):
        parts=[p.strip() for p in m.group(1).split(',')]
        rgb=tuple(int(float(p)) for p in parts[:3]); a=parts[3] if len(parts)>3 else None
        return tok_rgba(nearest(rgb),a)
    css=re.sub(r'rgba?\(\s*([0-9.]+\s*,\s*[0-9.]+\s*,\s*[0-9.]+(?:\s*,\s*[0-9.]+)?)\s*\)',rgba,css)
    def hexs(m):
        h=m.group(0)
        if len(h) in (5,9):  # #rgba / #rrggbbaa
            hh=h[1:]; a = int(hh[-2:] if len(hh)==8 else hh[-1]*2,16)/255; base='#'+(hh[:-2] if len(hh)==8 else hh[:-1])
            return tok_rgba(nearest(hx(base)),round(a,3))
        return tok_rgba(nearest(hx(h)),None)
    css=re.sub(r'#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{4}\b|#[0-9a-fA-F]{3}\b',hexs,css)
    css=re.sub(r'\b(white|black)\b(?=[;\s,)])',lambda m: 'var(--ed-paper)' if m.group(1)=='white' else 'var(--ed-ink-950)',css)
    return css
FONTS=[(r"'JetBrains Mono'[^;,)]*(,\s*ui-monospace)?(,\s*monospace)?", 'var(--ed-font-mono)'),
       (r"'Inter'[^;,)]*(,\s*system-ui)?(,\s*sans-serif)?", 'var(--ed-font-body)'),
       (r"'Instrument Serif'[^;,)]*(,\s*serif)?", 'var(--ed-font-display)'),
       (r"Archivo(,\s*system-ui)?(,\s*sans-serif)?", 'var(--ed-font-body)'),
       (r"'IBM Plex Sans'[^;,)]*", 'var(--ed-font-body)')]
def sub_fonts(css):
    for a,b in FONTS: css=re.sub(a,b,css)
    return css
VARS = ('--bg:var(--ed-ink-950); --panel:var(--ed-ink-900); --panel2:var(--ed-ink-800); --edge:var(--ed-ink-700); --hair:var(--ed-ink-700);'
        ' --ink:var(--ed-paper); --dim:var(--ed-ink-300); --faint:var(--ed-ink-500);'
        ' --up:var(--ed-market-long); --down:var(--ed-market-short); --blue:var(--ed-brand-signal); --agent:var(--ed-brand-volt); --pending:var(--ed-event-amber); --reader:var(--ed-event-amber); --hot:var(--ed-event-amber);'
        ' --mono:var(--ed-font-mono); --body:var(--ed-font-body); --serif:var(--ed-font-display);'
        ' --t-micro:9px; --t-fine:10px; --t-small:11px; --t-mid:13px; --t-val:15px; --t-clock:17px; --t-hero:22px; --r:var(--ed-radius-card);')
def retone(css):
    # drop the V3 :root blocks (and their theme variants); the tokens replace them
    css=re.sub(r':root\{[^{}]*\}', ':root{'+VARS+'}', css, count=1)
    css=re.sub(r'@media\(prefers-color-scheme:dark\)\{:root:not\(\[data-theme="light"\]\)\{[^{}]*\}\}','',css)
    css=re.sub(r':root\[data-theme="dark"\]\{[^{}]*\}','',css)
    css=sub_fonts(css)
    css=re.sub(r'\{([^{}]*)\}', lambda m: '{'+sub_colors(m.group(1))+'}', css)
    return css
if __name__=='__main__':
    import sys
    t=open(sys.argv[1]).read(); print(retone(t)[:1500])

def _tok_lit(k, a):
    r, g, b = TRGB[k]
    return 'rgba(%d,%d,%d,%s)' % (r, g, b, a) if a is not None and float(a) < 1 else TOK[k]
def retone_js(s, names):
    """Re-tone the colour and font literals inside named JS functions (the chart painters), so the
    SVG they draw uses the EarnDuel palette. SVG attributes cannot read CSS variables, so the tokens'
    literal values are written."""
    n_done = 0
    for name in names:
        i = s.find('\nfunction ' + name + '(')
        if i < 0: continue
        j = i + 1
        m = re.search(r'\n(?:function |const |let |var |/\*)', s[j + 10:])
        e = j + 10 + (m.start() if m else len(s) - j - 10)
        blk = s[j:e]
        def rgba(m):
            parts = [p.strip() for p in m.group(1).split(',')]
            rgb = tuple(int(float(p)) for p in parts[:3]); a = parts[3] if len(parts) > 3 else None
            return _tok_lit(nearest(rgb), a)
        blk = re.sub(r'rgba?\(\s*([0-9.]+\s*,\s*[0-9.]+\s*,\s*[0-9.]+(?:\s*,\s*[0-9.]+)?)\s*\)', rgba, blk)
        blk = re.sub(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])', lambda m: _tok_lit(nearest(hx(m.group(0))), None), blk)
        blk = blk.replace("'JetBrains Mono'", "'Geist Mono'").replace('"JetBrains Mono"', '"Geist Mono"').replace('JetBrains Mono', 'Geist Mono').replace('Archivo', 'Geist').replace("'Inter'", "'Geist'")
        s = s[:j] + blk + s[e:]; n_done += 1
    return s, n_done
