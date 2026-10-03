import json, sys
# pull.py MARKER -> prints the text of the latest tool_result containing MARKER
J='/root/.claude/projects/-home-claude/b089d550-5162-5bb6-80a2-1a1abe337cac.jsonl'
mk=sys.argv[1]; last=None
for line in open(J):
    if "tool_result" not in line: continue
    try: o=json.loads(line)
    except: continue
    msg=o.get('message') or {}
    for c in (msg.get('content') or []) if isinstance(msg.get('content'),list) else []:
        if c.get('type')=='tool_result':
            cc=c.get('content'); 
            if isinstance(cc,list): cc=''.join(x.get('text','') for x in cc if isinstance(x,dict))
            if mk in (cc or ''): last=cc
sys.stdout.write(last or '')
