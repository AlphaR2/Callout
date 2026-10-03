import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
ho = open(P('ho_v2.html')).read()
k = 'are for the founder to confirm.</p>'
if 'Follow-on (2 Oct)' not in ho:
    ho = ho.replace(k, 'are for the founder to confirm. Follow-on (2 Oct): the build runs from one kit, <code>earnduel-live-rooms-kit.zip</code> (about 374 files, 26 MB: built apps, V7 sources and the base chain, Paper, tests, specs, doc sources), with CLAUDE.md, a SHA-256 manifest checked before any work, SKILLS_AND_APIS.md and FOUNDER_NOTES.md; the prompt opens with a plan review (GATE −1). Services revised: LiveKit carries the seats and the room\'s live data (data messages, RPC, attributes, metadata, webhooks) and renders the program with Web Egress; Cloudflare Stream serves viewers; Ably is dropped unless a test fails; Upstash for rate limits. Load-test budget raised to US$500 with a cheaper test shape. Costs: about $30–105 a month while building; about $620 per one-hour show at 10,000 viewers, nearly all video delivery. EarnDuel\'s apps do not use LiveKit yet; Vidbloq does.</p>', 1)
open(P('ho_v2.html'), 'w').write(ho)
print('ok')
