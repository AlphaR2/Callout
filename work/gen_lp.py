import re, datetime, json, os
D = os.path.dirname(os.path.abspath(__file__))
mark = open(os.path.join(D, 'v5/mark-symbol.svg')).read().strip()
inner = re.sub(r'^<symbol[^>]*>|</symbol>$', '', mark)
_mk=[0]
def MK(sz):
    # R-LP2 · the exact app mark: its 8px stroke is clipped to the inner disc (the app defines #ed-clip once; the page gives each copy its own clip so nothing spills past the teeth of the E)
    _mk[0]+=1; cid='edclip%d'%_mk[0]
    return '<svg viewBox="0 0 240 240" width="%d" height="%d" aria-hidden="true" style="display:block;flex-shrink:0"><defs><clipPath id="%s"><rect x="30.4" y="30.4" width="179.2" height="179.2" rx="89.6"/></clipPath></defs>%s</svg>' % (sz, sz, cid, inner.replace('url(#ed-clip)','url(#%s)'%cid))
CK = '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" style="flex-shrink:0"><path d="M4 10.5l4 4 8-9" fill="none" stroke="#D7F04A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
NO = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" style="flex-shrink:0"><path d="M5 5l10 10M15 5L5 15" fill="none" stroke="#6B707B" stroke-width="2" stroke-linecap="round"/></svg>'
HALF = '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" style="flex-shrink:0"><circle cx="10" cy="10" r="6" fill="none" stroke="#F0AE3C" stroke-width="2"/><path d="M10 4a6 6 0 0 1 0 12z" fill="#F0AE3C"/></svg>'
def ic(path): return '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" style="flex-shrink:0"><g fill="none" stroke="#D7F04A" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">%s</g></svg>' % path
I = {
 'dir': '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4M7 9l3 2-3 2"/>',
 'story': '<path d="M4 18h16M6 14l4-4 3 3 5-6"/><circle cx="18" cy="7" r="1.5"/>',
 'fmt': '<rect x="3" y="4" width="8" height="7" rx="1.5"/><rect x="13" y="4" width="8" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/>',
 'copy': '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 'pay': '<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1 1.6 2.5 2 2.5.9 2.5 2-1.1 2-2.5 2c-1.1 0-2.1-.5-2.6-1.5M12 6.5V8M12 16v1.5"/>',
 'clip': '<path d="M6 4v16M18 4v16M6 8h12M6 16h12M10 4v4M14 16v4"/>',
 'spon': '<path d="M12 3l7 4v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V7z"/><path d="M9 12l2 2 4-4"/>',
 'score': '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
 'brk': '<path d="M3 5h5v4h5M3 19h5v-4h5M13 9v6h8"/>',
 'eye': '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 'id': '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="12" r="2.5"/><path d="M14 10h4M14 14h4"/>',
 'rec': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="#D7F04A"/>',
 'lock': '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
 'news': '<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
}
feat = [('dir', 'Auto-producer', 'Look like a TV show with no crew', 'A director cuts cameras, fires graphics and runs the show from bell to champion. You trade; it produces.'),
 ('story', 'Live overlays', 'Viewers always know who’s winning', 'Scorebug, lower thirds, lead-change alerts, the cut line and the podium, all driven by the live leaderboard.'),
 ('fmt', 'Three formats', 'A fresh show every night', 'Reveal flips sealed calls on air, Open Floor makes your screen the show, and Venues puts a partner’s app on stage.'),
 ('copy', 'Copy desk', 'Viewers act, not just watch', 'They copy your trade from $10, filled in your order at your price and capped at 1.5% of liquidity.'),
 ('pay', 'Leader payouts', 'Get paid when your audience wins', 'You earn 10% of what copiers keep. Your audience becomes income without selling a course.'),
 ('clip', 'Clip desk', 'A week of posts from one stream', 'Every moment is cut for every screen within a minute, with thumbnails and a copy badge on each clip.'),
 ('spon', 'Sponsor desk', 'Sponsors that are easy to say yes to', 'Packages with prize pots from $5K to $50K, escrowed onchain in USDC before the bell and shown on air.'),
 ('score', 'EarnDuel Score', 'A record that proves your skill', 'Ranked on risk-adjusted skill with a 15% drawdown cap, not raw P&amp;L. The record follows you from show to show.'),
 ('brk', 'Solo to 16 seats', 'Grow from solo to tournaments', 'A solo show, a head-to-head or a 16-seat bracket, with the same show quality at every size.'),
 ('eye', 'Spectator app', 'Fans who follow you everywhere', 'Viewers watch, follow and copy in one tap, even from their watch, and see exactly what you air.'),
 ('id', 'One ID, one wallet', 'Sign-up in seconds, for you and fans', 'Email, Google, Apple or a wallet. An embedded wallet is created, so nobody drops off at setup.'),
 ('rec', '1080p recording', 'A clean VOD the moment you finish', 'Every show is recorded in 1080p, sharp and flicker-free, and the full video is ready at the final bell.')]
F = ''.join('<div class="fc">%s<span style="font-family:\'Geist Mono\',monospace;font-size:11.5px;letter-spacing:.12em;text-transform:uppercase;color:#8B8F98">%s</span><div class="fh">%s</div><div class="fb">%s</div></div>' % (ic(I[k]), l, h, b) for k, l, h, b in feat)
rows = [('A produced live show, directed automatically', CK, NO, NO, HALF),
 ('Overlays driven by a live leaderboard', CK, NO, NO, HALF),
 ('Clips in five formats within a minute', CK, HALF, NO, NO),
 ('Viewers copy your trades at the same price', CK, NO, CK, NO),
 ('You earn from copiers (10% of what they keep)', CK, NO, HALF, NO),
 ('No cut of your own revenue', CK, NO, HALF, CK),
 ('Sponsor desk with escrowed prize pots', CK, NO, NO, HALF),
 ('Ranked on risk-adjusted skill, capped drawdown', CK, NO, NO, NO),
 ('Players never pay to enter', CK, CK, CK, HALF),
 ('Cost for a creator’s month', "<b style='color:#D7F04A;font-size:17px'>$99</b>", "<b style='font-size:17px'>≈ $6,657</b>", "<span style='color:#A2A6B0'>Not built for creators</span>", "<span style='color:#A2A6B0'>Not built for creators</span>")]
T = ''.join('<div class="tr"><div class="tl">%s</div><div class="tc ed">%s</div><div class="tc">%s</div><div class="tc">%s</div><div class="tc">%s</div></div>' % r for r in rows)
stack = [('Streaming studio', 'StreamYard Core', '$40'), ('Multistreaming', 'Restream', '$34'), ('Overlays and alerts', 'Streamlabs Ultra', '$22'), ('AI clipping', 'OpusClip or Klap', '$27'), ('Editing', 'Descript Creator', '$30'), ('Thumbnails and A/B tests', 'Canva Pro + ThumbnailTest', '$51'), ('Charts', 'TradingView', '$45'), ('Community', 'Discord Nitro + boosts', '$18'), ('Clip editor', 'Monthly retainer', '$1,650'), ('Live producer', '8 shows at about $475', '$3,800'), ('Clipping marketplace', '200k views a month', '$384'), ('Membership platform', '4–6.5% of member revenue', '$158'), ('Sponsor agency', '15–25% of sponsor revenue', '$400')]
S = ''.join('<div class="sl"><span class="sn">%s<small>%s</small></span><span class="sv">%s</span></div>' % s for s in stack)

DELIV = '<div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #F3F3EE">1</span><div class="fh" style="font-size: 18px">Full show in 1080p</div><div class="fb" style="font-size: 14.5px">The complete stream, sharp and flicker-free, ready at the final bell.</div></div><div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #F3F3EE">1</span><div class="fh" style="font-size: 18px">Recap reel</div><div class="fb" style="font-size: 14.5px">The show’s best moments cut into one reel for your channel and your fans.</div></div><div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #F3F3EE">~10</span><div class="fh" style="font-size: 18px">Highlight moments</div><div class="fb" style="font-size: 14.5px">Lead changes, big fills, knockouts, card flips and copy waves, found and cut for you.</div></div><div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #D7F04A">~50</span><div class="fh" style="font-size: 18px">Ready-to-post clips</div><div class="fb" style="font-size: 14.5px">Every highlight in 5 formats: 9:16 for Reels, TikTok and Shorts, plus 16:9, 1:1, 4:5 and watch.</div></div><div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #D7F04A">~50</span><div class="fh" style="font-size: 18px">Copy badges</div><div class="fb" style="font-size: 14.5px">One on every clip. A viewer taps it and copies your trade at your price. Clips that earn.</div></div><div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #F3F3EE">A/B</span><div class="fh" style="font-size: 18px">Tested thumbnails</div><div class="fb" style="font-size: 14.5px">A contest thumbnail with variants tested, so the best one wins the click.</div></div><div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #F3F3EE">5</span><div class="fh" style="font-size: 18px">Invites per seat</div><div class="fb" style="font-size: 14.5px">Boarding pass, wallet pass, email invite, feed post and story, made for every player.</div></div><div class="fc" style="gap: 10px; min-height: 200px"><span class="num" style="font-family: Unbounded, sans-serif; font-weight: 700; font-size: 44px; color: #F3F3EE">1</span><div class="fh" style="font-size: 18px">Champion card</div><div class="fb" style="font-size: 14.5px">The winner’s card and final standings, on air and ready to share.</div></div>'
W, H = 1440, 16367
tpl = open(os.path.join(D, 'lp_template.html')).read()
subs = {'W': str(W), 'H': str(H), 'MK34': MK(34), 'MK30': MK(30), 'MK14': MK(14), 'MK64': MK(64), 'MK28': MK(28), 'CK': CK, 'NO': NO, 'HALF': HALF,
 'STACK': S, 'FEATURES': F, 'TABLE': T, 'I_SCORE': ic(I['score']), 'I_LOCK': ic(I['lock']), 'I_SHIELD': ic(I['spon']), 'I_NEWS': ic(I['news']), 'DELIV': DELIV, 'I_STAGE': ic(I['dir']), 'I_ATTR': ic(I['id']), 'I_BRAND': ic(I['fmt']), 'I_FAIR': ic(I['score'])}
IMGS = json.load(open(os.path.join(D, 'lp_imgs.json')))
subs.update({'IMG_'+k: v[0] for k, v in IMGS.items()})
subs['FUNNEL'] = open(os.path.join(D, 'funnel.svg')).read()
subs['DESKS'] = open(os.path.join(D, 'fig/desks.b64')).read()
out = re.sub(r'\[\[(\w+)\]\]', lambda m: subs[m.group(1)], tpl)
os.makedirs(os.path.join(D, 'lp/project'), exist_ok=True)
open(os.path.join(D, 'lp/project/Main.dc.html'), 'w').write(out)
now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
idx = {"v": 3, "createdOnFiles": {"v": 1, "at": now}, "title": "EarnDuel Landing Page", "launch": {"view": "focused", "file": "Main.dc.html"}, "pages": [], "boards": {"Main.dc.html": {"x": 0, "y": 0, "w": W, "h": H, "title": "Landing page · desktop"}}, "order": ["Main.dc.html"], "notes": {}, "designSystems": []}
if not os.path.exists(os.path.join(D, 'lp/project/canvas.json')):
    open(os.path.join(D, 'lp/project/canvas.json'), 'w').write(json.dumps(idx))
print(len(out), 'unresolved:', re.findall(r'\[\[\w+\]\]', out))
