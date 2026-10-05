#!/usr/bin/env python3
"""Run once after unzipping (and again if you move this folder).

The build and test scripts were written on a cloud machine and carry absolute paths. This rewrites them to the
three folders inside this project:
    work/     the source: modules (work/v5), build scripts, tests (work/sg, work/cold), doc sources
    home/     the intermediate builds the chain reads and writes (producer-v5/v6/v7.html, arena, rulebook, handover)
    outputs/  the finished files: perch-producer-v7.html and the published docs
It records what it did in .paths.json, so running it again after a move rewrites from the last location.
"""
import json, os, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent
NEW = {'work': (ROOT / 'work').as_posix(), 'home': (ROOT / 'home').as_posix(), 'outputs': (ROOT / 'outputs').as_posix(), 'tmp': (ROOT / '.tmp').as_posix()}
STATE = ROOT / '.paths.json'
# the cloud machine's folders, longest first so nothing is rewritten twice
# the founder's Mac (5 Oct handoff), then the cloud machine's folders
ORIGINAL = [('/Users/nzubechukwuezudo/Downloads/earnduel/work', 'work'), ('/Users/nzubechukwuezudo/Downloads/earnduel/home', 'home'), ('/Users/nzubechukwuezudo/Downloads/earnduel/outputs', 'outputs'), ('/Users/nzubechukwuezudo/Downloads/earnduel/.tmp', 'tmp'),
            ('/tmp/claude-0/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac/scratchpad', 'work'), ('/mnt/attach/outputs', 'outputs'), ('/mnt/user-data/outputs', 'outputs'), ('/home/claude', 'home'), ('/tmp/claude-0', 'tmp')]
old = ORIGINAL if not STATE.exists() else [(v, k) for k, v in sorted(json.loads(STATE.read_text()).items(), key=lambda kv: -len(kv[1]))]
TEXT = {'.py', '.md', '.sh', '.txt'}
changed = 0
for p in (ROOT / 'work').rglob('*'):
    if not p.is_file() or p.suffix not in TEXT: continue
    t = p.read_text(encoding='utf-8', errors='surrogateescape'); t0 = t
    marks = []
    for i, (src, key) in enumerate(old):  # two passes via markers so a new path never matches an old one
        m = '\x00%d\x00' % i; t = t.replace(src, m); marks.append((m, NEW[key]))
    for m, dst in marks: t = t.replace(m, dst)
    if t != t0: p.write_text(t, encoding='utf-8', errors='surrogateescape'); changed += 1
for k in ('home', 'outputs', 'tmp'): pathlib.Path(NEW[k]).mkdir(exist_ok=True)
STATE.write_text(json.dumps(NEW, indent=1))
print('rewrote paths in %d files' % changed); [print('  %-8s %s' % (k, v)) for k, v in NEW.items()]
