import os, re
D = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(D, '..', 'hb_full.html')).read()
frag = lambda f: open(os.path.join(D, f)).read()
s = src

def R(a, b, n=1):
    global s
    c = s.count(a)
    assert c == n, (c, a[:100])
    s = s.replace(a, b)

def section(id_):
    i = s.index('<section role="tabpanel" id="%s"' % id_)
    j = s.index('</section>', i) + len('</section>')
    return i, j

def replace_section(id_, html):
    global s
    i, j = section(id_)
    s = s[:i] + html.strip() + s[j:]

def insert_after_open(id_, html):
    global s
    i, _ = section(id_)
    k = s.index('>', i) + 1
    s = s[:k] + '\n' + html + s[k:]

def js_append(name, rows):
    """append rows before the closing of the JS array `name=[`"""
    global s
    i = re.search(r'(?<![A-Za-z_$])' + name + r'=\[', s).start()
    j = s.index('\n];', i)
    s = s[:j] + ',\n' + rows.strip().rstrip(',') + s[j:]

def js_prepend(name, rows):
    global s
    i = re.search(r'(?<![A-Za-z_$])' + name + r'=\[', s).end()
    s = s[:i] + '\n' + rows.strip().rstrip(',') + ',' + s[i:]

# ---------- head, header, tabs, footer ----------
R('<title>EarnDuel Handbook</title>', '<title>Trading Duels Handbook</title>')
R('<h1>EarnDuel Handbook</h1>', '<h1>Broadcast Your Trading Duels <span class="h1s">Handbook</span></h1>')
R('<span class="chip v">Dated 28 Sep 2026</span>', '<span class="chip v">Dated 2 Oct 2026</span>')
R('<span class="chip">v0.9 · design complete, pre-build</span>', '<span class="chip">v1.0 · duel-led narrative</span><span class="chip">Companion to Handbook v0.9</span>')
R('<button role="tab" id="t-overview" aria-controls="overview" aria-selected="true">Overview</button>',
  '<button role="tab" id="t-overview" aria-controls="overview" aria-selected="true">Overview</button>\n    <button role="tab" id="t-guardrails" aria-controls="guardrails" aria-selected="false">Guardrails</button>')
R('<span>EarnDuel Handbook · dated 27 September 2026</span>', '<span>EarnDuel · Broadcast Your Trading Duels Handbook · dated 2 October 2026 · companion to the EarnDuel Handbook v0.9, which stays as it is</span>')

# ---------- CSS ----------
CSS = r"""
.h1s{font:500 .62em var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);vertical-align:.2em;margin-left:6px}
.rstrip{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:0;padding:0;list-style:none}
.rstrip li{border:1px solid var(--line);border-radius:10px;padding:12px;background:var(--surface);font-size:13.5px;line-height:1.45;color:var(--muted)}
.rstrip li b{display:block;color:var(--text);font-size:14px;margin-bottom:3px}
@media (max-width:820px){.rstrip{grid-template-columns:minmax(0,1fr)}}
/* the deck: broadcast stage colours in both themes, by choice */
.deck{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,460px),1fr));gap:18px}
.sf{margin:0;display:grid;gap:8px;min-width:0}
.sf figcaption{font-size:13px;color:var(--muted);line-height:1.45}
.sl{--s-bg:#0B0C0E;--s-fg:#F3F3EE;--s-mute:#A2A6B0;--s-faint:#6B707B;--s-line:#2A2D33;--s-volt:#D7F04A;--s-a:#4FD6C8;--s-b:#8E7CF8;
  container-type:inline-size;position:relative;aspect-ratio:16/9;width:100%;max-width:100%;overflow:hidden;border-radius:12px;border:1px solid var(--line);
  background:radial-gradient(120% 90% at 100% 0%,rgba(142,124,248,.10),transparent 60%),var(--s-bg);color:var(--s-fg);
  padding:6cqw 6cqw 5cqw;display:flex;flex-direction:column;gap:2.2cqw;justify-content:center}
.sl-no{position:absolute;top:3.4cqw;right:4cqw;font:500 2.1cqw/1 var(--mono);color:var(--s-faint)}
.sl-k{font:500 2.1cqw/1.2 var(--mono);letter-spacing:.14em;text-transform:uppercase;color:var(--s-faint)}
.sl-h{font:700 4.6cqw/1.08 var(--display);letter-spacing:-.01em;text-wrap:balance;max-width:24ch}
.sl-h.xl{font-size:7cqw;max-width:14ch}
.sl-sub{font:600 3cqw/1.3 var(--body);color:var(--s-mute)}
.sl-sub.b{color:var(--s-b)}
.sl-p{font:400 2.8cqw/1.42 var(--body);color:var(--s-mute);max-width:56ch}
.sl-q{font:500 3.4cqw/1.35 var(--body);border-left:.5cqw solid var(--s-b);padding-left:2cqw;max-width:44ch}
.sl-chips{display:flex;flex-wrap:wrap;gap:1.2cqw}
.sl-chips span{font:500 2.2cqw/1 var(--mono);padding:1.2cqw 1.6cqw;border:1px solid var(--s-line);border-radius:1cqw;color:var(--s-fg)}
.sl-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2cqw}
.sl-stats.four{grid-template-columns:repeat(4,minmax(0,1fr))}
.sl-stats div{display:grid;gap:.6cqw;border-top:1px solid var(--s-line);padding-top:1.4cqw}
.sl-stats b{font:500 4.4cqw/1 var(--display);font-variant-numeric:tabular-nums}
.sl-stats.four b{font-size:3.4cqw}
.sl-stats span{font:400 2.2cqw/1.35 var(--body);color:var(--s-mute)}
.sl .v{color:var(--s-fg)}
.sl-ul{margin:0;padding-left:3cqw;display:grid;gap:1cqw;font:400 2.8cqw/1.38 var(--body);color:var(--s-mute)}
.sl-ul li::marker{color:var(--s-b)}
.sl-flow{display:flex;flex-wrap:wrap;gap:1cqw;align-items:center}
.sl-flow span{font:500 2.3cqw/1.2 var(--body);padding:1.2cqw 1.6cqw;border:1px solid var(--s-line);border-radius:999px}
.sl-flow i{font-style:normal;color:var(--s-faint);font-size:2.3cqw}
.sl-grid6{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.2cqw}
.sl-grid6 span{font:600 2.5cqw/1.25 var(--body);padding:1.6cqw;border:1px solid var(--s-line);border-radius:1.2cqw;background:rgba(142,124,248,.08)}
.sl-tbl{display:grid;gap:.8cqw;font:400 2.5cqw/1.2 var(--body)}
.sl-tbl div{display:grid;grid-template-columns:2.4fr repeat(4,1fr);gap:1cqw;align-items:center;border-bottom:1px solid var(--s-line);padding-bottom:.8cqw}
.sl-tbl b{font:500 2.1cqw/1 var(--mono);color:var(--s-faint);text-align:center}
.sl-tbl b.v{color:var(--s-volt)}
.sl-tbl em{font-style:normal;text-align:center;color:var(--s-faint)}
.sl-tbl em.y{color:var(--s-volt)}
.sl-venn{width:48%;max-width:100%;height:auto;aspect-ratio:400/170;flex:none;align-self:center;display:block}
.sl-phases{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.4cqw}
.sl-phases div{display:grid;gap:.6cqw;padding:1.6cqw;border:1px solid var(--s-line);border-radius:1.2cqw}
.sl-phases b{font:700 2.8cqw/1 var(--display)}
.sl-phases span{font:400 2.2cqw/1.35 var(--body);color:var(--s-mute)}
.sl-mk{position:absolute;right:5cqw;bottom:5cqw;width:13cqw;height:13cqw}
.s-title{justify-content:flex-end}
.s-ask .sl-p{color:var(--s-fg)}
.dtable td.term{white-space:nowrap}
.g4{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
@media (max-width:720px){.g4{grid-template-columns:minmax(0,1fr)}}
"""
R('</style>', CSS + frag('dk.css') + '</style>')

# ---------- sections ----------
replace_section('overview', frag('overview.html'))
i, j = section('overview')
s = s[:j] + '\n\n<!-- ================= GUARDRAILS ================= -->\n' + frag('guardrails.html').strip() + s[j:]
replace_section('pitch', frag('pitch.html').replace('</section>', '<div id="slides" hidden></div>\n</section>', 1) if False else frag('pitch.html'))
# keep the old outline renderer harmless: add a hidden #slides inside the deck block
R('<div class="block" id="deck">', '<div id="slides" hidden></div>\n  <div class="block" id="deck">')

# design system: duel kit leads; the shared foundations fold away
i, j = section('system')
k = s.index('>', i) + 1
inner = s[k:j-len('</section>')]
s = s[:k] + '\n' + frag('duelkit.html') + '\n  <details class="found"><summary>Foundations shared with Handbook v0.9 <span>MARK · COLOUR · TYPE · SPACE · MOTION · ICONS · CORE COMPONENTS</span></summary><div class="fbody">' + inner + '</div></details>\n' + s[j-len('</section>'):]

insert_after_open('thumbs', """  <div class="block">
    <div class="eyebrow">For duels</div>
    <h2>Versus becomes the default, and three archetypes join it</h2>
    <p class="muted">Every duel clip is a two-person story, so the duel-led variant (one of the three variants per clip) becomes the default for duel clips. The eight archetypes below still apply; these three are added. Two heroes are allowed only in Versus and Head to head.</p>
    <div class="dk-thumbs">
      <figure class="dk-fig"><div class="dk-th"><svg class="sil" style="left:2%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><circle cx="50" cy="40" r="15" fill="#2F3238" stroke="#4FD6C8" stroke-width="1.5"/><path d="M14 104C14 72 32 60 50 60C68 60 86 72 86 104Z" fill="#2F3238" stroke="#4FD6C8" stroke-width="1.5"/></svg><svg class="sil" style="right:2%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><circle cx="50" cy="40" r="15" fill="#2F3238" stroke="#8E7CF8" stroke-width="1.5"/><path d="M14 104C14 72 32 60 50 60C68 60 86 72 86 104Z" fill="#2F3238" stroke="#8E7CF8" stroke-width="1.5"/></svg><svg class="mk" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><span class="vs">VS</span><span class="num">3–2</span><span class="sub">THURSDAY OPEN · REMATCH</span><span class="hl">Chen vs Ada</span></div><figcaption class="dk-thc"><b>Head to head</b>rematch.scheduled · two heroes, corner rims · the record is the number</figcaption></figure>
      <figure class="dk-fig"><div class="dk-th"><svg class="sil" style="right:6%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><circle cx="50" cy="40" r="15" fill="#2F3238" stroke="#D7F04A" stroke-width="1.5"/><path d="M14 104C14 72 32 60 50 60C68 60 86 72 86 104Z" fill="#2F3238" stroke="#D7F04A" stroke-width="1.5"/></svg><svg class="mk" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><span class="num">82</span><span class="sub">CHEN WU · THU 01 OCT</span><span class="hl">Today\'s belt</span></div><figcaption class="dk-thc"><b>Daily belt</b>daily.closed · one hero, volt rim · the day\'s score</figcaption></figure>
      <figure class="dk-fig"><div class="dk-th"><svg class="sil" style="left:4%;opacity:.4" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><circle cx="50" cy="40" r="15" fill="#2F3238" stroke="#8E7CF8" stroke-width="1.5"/><path d="M14 104C14 72 32 60 50 60C68 60 86 72 86 104Z" fill="#2F3238" stroke="#8E7CF8" stroke-width="1.5"/></svg><svg class="sil" style="right:4%" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><circle cx="50" cy="40" r="15" fill="#2F3238" stroke="#4FD6C8" stroke-width="1.5"/><path d="M14 104C14 72 32 60 50 60C68 60 86 72 86 104Z" fill="#2F3238" stroke="#4FD6C8" stroke-width="1.5"/></svg><svg class="mk" viewBox="0 0 240 240" aria-hidden="true"><use href="#ed-mark"/></svg><span class="num">84–71</span><span class="sub">HIGHER P&amp;L, LOWER SCORE</span><span class="hl">Won on risk</span></div><figcaption class="dk-thc"><b>Upset</b>duel.result where the higher P&amp;L lost · the winner lit, the other dimmed (with permission)</figcaption></figure>
    </div>
    <div class="tablewrap"><table>
      <thead><tr><th>Game event</th><th>Archetype</th><th>Hero</th><th>Number</th><th>Headline formula</th><th>Example</th></tr></thead>
      <tbody>
        <tr><td class="mono">rematch.scheduled</td><td class="term">Head to head</td><td>Both traders</td><td>record</td><td>{A} VS {B} · {W}–{L}</td><td class="mono">CHEN VS ADA · 3–2</td></tr>
        <tr><td class="mono">daily.closed</td><td class="term">Daily belt</td><td>Belt holder + seal</td><td>score</td><td>TODAY'S BELT</td><td class="mono">82 · TODAY'S BELT</td></tr>
        <tr><td class="mono">duel.result (higher P&amp;L lost)</td><td class="term">Upset</td><td>Winner, lit</td><td>score</td><td>WON ON RISK</td><td class="mono">71–64 · WON ON RISK</td></tr>
      </tbody>
    </table></div>
    <p class="note">The copy pre-flight (Guardrails tab) applies to thumbnails too: no betting words, and the loser's frame only with their permission.</p>
  </div>
""")

insert_after_open('inventory', """  <div class="block">
    <div class="eyebrow">New page in Figma · Duels (226:5938)</div>
    <h2>Duel components · 12 built, 3 thumbnails to design</h2>
    <p class="muted">Twelve duel components, drawn in the Design system tab: Duel card (Live, Result, Void), Duel scorebug, Versus lower third, Duel invite pass (Sent, Accepted), Pick a corner copy sheet, Head-to-head chip and rivalry card, The Daily board, Open Floor seat card, Pairing reveal, Duel result share card, Rules strip with end card, and the Guardrail tile. Plus three thumbnail archetypes (Head to head, Daily belt, Upset) in the Thumbnails tab. All twelve are built on the Figma page Duels with their node IDs in the Design system tab; the three thumbnails are still to design. The inventory below is the rest of the Figma file.</p>
  </div>
""")

R('<div class="eyebrow">Decisions log · 27 September 2026</div>', '<div class="eyebrow">Decisions log · from 27 September 2026</div>')

# build order and open questions
R("""        <li><span>Contest, card and scoring services, with the drawdown cap.</span></li>""",
  """        <li><span>Contest, card and scoring services, with the drawdown cap.</span></li>
        <li><span>Duel service: two-seat contests, invite and accept, result rules (minimum trades, best of three, tie-break).</span></li>
        <li><span>Pairing engine for Open Floor, and a stream and watch link per pair.</span></li>
        <li><span>Head-to-head records, rematch, The Daily and its belt; guardrail metrics in the Ledger.</span></li>""")
R("""        <li><span>Licensing: can copy trading and leader profit share run in each launch market?</span></li>""",
  """        <li><span>Licensing: can copy trading and leader profit share run in each launch market?</span></li>
        <li><span>Classification: is a free-entry trading duel with sponsor prizes paid by score treated as a skill contest in each launch market?</span></li>
        <li><span>Duel rules: the minimum trades and round length that keep results skill-decided (set from guardrail G2 data).</span></li>""")

# ---------- JS data ----------
js_prepend('F', r"""
['Trading duel',['Invited · Paired','Doors','Bell','Rounds','Result','Rematch?'],[
 'A duel starts in one of two ways: a duel invite the other trader accepts, or a seat taken on an Open Floor that pairs by score.',
 'New contest has already created the duel, its watch link and both boarding passes; nothing is on air.',
 'Go live opens the doors; both corners pass Seat check; the host rings the bell when both are ready; round one starts 15 seconds later.',
 'Same markets and clock; in Reveal both corners are dealt identical sealed cards; best of three rounds.',
 'Winner by EarnDuel Score with a minimum number of trades; ties go to lower max drawdown, then a draw; under the minimum the duel is void. A 15% drawdown taps a trader out.',
 'Clips publish to both audiences; the head-to-head record updates; a rematch needs two yeses.']],
['Duel invite',['Draft','Sent','Accepted · Declined · Expired','Scheduled'],[
 'A trader invites a trader they know, with a proposed bell; the invitation is private.',
 'Declining is silent: the sender sees "not this time", never who saw it or why.',
 'A repeat invite to someone who declined waits 7 days; one tap blocks all invites from a sender.',
 'Accepted: the duel goes public with one watch link, and both audiences get reminders 2 days, 1 hour and 30 minutes before.']],
['Open Floor pairing',['Seats open','Seated','Paired','Dueling','Re-paired'],[
 'Floors run at fixed times; any trader with Seat check done can take a seat until the doors close.',
 'At the bell the engine pairs seats by score within a tier (Swiss pairing), keeping the score gap small.',
 'An odd seat gets a qualifier from the pool or a bye; each pair gets its own two-up stream and watch link.',
 'After each round the floor re-pairs by standings; every pair result feeds The Daily.']],
['The Daily',['Open','Live','Closed','Belt'],[
 'Every settled duel of the day feeds one board, ranked by EarnDuel Score.',
 'A trader needs a minimum number of duels to hold the belt.',
 'The board closes at midnight show time; the top score takes the daily belt and a Daily belt thumbnail.',
 'Tomorrow starts empty.']],
['Guardrail watch',['Normal','Tripped','Responding','Normal'],[
 'Six indicators, one per guardrail, run in the Ledger with written trip levels.',
 'A trip runs that guardrail\'s written response (for example a 7-day invite cool-down, or pausing a hook).',
 'No campaign pauses if it would leave a guardrail with no live campaign holding it.',
 'Every campaign asset passes the copy pre-flight before it ships.']],
""")

js_append('G', r"""
['Trading duel','Duel','Two traders, the same market and the same clock, scored on risk, live. The definition, said the same way everywhere.'],
['Broadcast your trading duels','Duel','The promise to creators; leads on its own once Campaign 02 has taught the term.'],
['Duel invite','Duel','A private invitation from one trader to another; public only once accepted.'],
['Accepted','Duel','The stamp on a duel invite pass once both traders have said yes.'],
['Open Floor pairing','Duel','Seats taken at a scheduled floor are paired by score at the bell (Swiss pairing); nobody picks an opponent.'],
['Tier','Duel','Cadet, Contender or Champion; pairing and first duels stay within a tier.'],
['Identical cards','Duel','In Reveal both corners of a duel are dealt the same sealed cards, so the duel measures decisions.'],
['Minimum trades','Duel','The number of trades a corner must make for the duel to count; under it the duel is void.'],
['Best of three','Duel','A duel decided over three rounds, to reduce luck.'],
['Head to head','Duel','The record between two traders, for example 3–2.'],
['Rematch','Duel','A new duel between the same pair; needs two yeses.'],
['The Daily','Duel','The day\'s board of duels, ranked by score; closes at midnight with a daily belt.'],
['Daily belt','Duel','The title for the top score on The Daily.'],
['Get in a corner','Duel','The headline word for copying a trader in a duel; the button still says Copy.'],
['Rules strip','Duel','The five rules on every end card, pass back, watch page and share card.'],
['Guardrail','Duel','One of six risks of the duel format with a product rule, an indicator, a trip level and two campaigns holding it.'],
['Two keys per risk','Duel','The campaign model: four campaigns, each guardrail held by two.'],
['Copy pre-flight','Duel','The checklist every campaign asset passes: no betting words, no earnings promises, no named target without consent.'],
['Cross-audience share','Duel','The share of a duel\'s viewers who arrived through the opponent\'s link; target 30%+.'],
['Term recall','Duel','The share of traders reached who can say what a trading duel is; 40% lets the promise lead alone.'],
['Host who plays','Duel','A host who runs the show and takes a corner in the same duel (built in V7).']
""")

js_append('SV', r"""
['Duel service','Duels as two-seat contests: invites and acceptance, result rules (minimum trades, best of three, tie-break), void handling.'],
['Pairing engine','Open Floor pairing by score within tier at each bell, byes, re-pairing per round, a stream and watch link per pair.'],
['Head-to-head and The Daily','Pair records, rematches, the day\'s board and its belt.'],
['Guardrail metrics','Six indicators with trip levels and responses in the Ledger; copy pre-flight records for campaign assets.']
""")

js_append('SC', r"""
['Duel, invite, pairing, record',`type Duel = {
  id: string; contestId: string;
  corners: [SeatRef, SeatRef];
  origin: "invite" | "open_floor";
  tier: "cadet" | "contender" | "champion";
  rules: { rankBy: "earnduel_score"; minTrades: number; rounds: 1 | 3;
           identicalCards: boolean; drawdownCapPct: 15 };
  watchUrl: string;                                    // one link, both audiences
  status: "invited" | "scheduled" | "doors" | "live" | "settled" | "void";
  result?: { winnerSeatId: string | null; scores: [number, number];
             tieBreak?: "max_dd" | "draw" };
};
type DuelInvite = {
  id: string; fromTraderId: string; toTraderId: string;
  proposedBellAt?: string;
  status: "sent" | "accepted" | "declined" | "expired" | "withdrawn";
  visibility: "private";                               // public only once accepted
  sentAt: string; respondedAt?: string;
};
type Pairing = { contestId: string; round: number;
  pairs: { duelId: string; a: SeatRef; b: SeatRef; scoreGap: number }[];
  byes: SeatRef[] };
type HeadToHead = { a: string; b: string; wins: number; losses: number; draws: number; lastDuelId: string };
type DailyBoard = { date: string; closesAt: string;
  rows: { traderId: string; duels: number; score: number }[]; beltTraderId?: string };
type GuardrailMetric = { key: "g1" | "g2" | "g3" | "g4" | "g5" | "g6";
  indicator: string; value: number; tripAt: number;
  status: "normal" | "tripped" | "responding"; heldBy: ("A" | "B" | "C" | "D")[] };`]
""")

js_append('SM', r"""
['Duel','invited | paired → scheduled → doors → live → settled | void','Public only after both accept (invite) or the floor pairs them. Winner by EarnDuel Score with the minimum trades; under the minimum the duel is void.'],
['Duel invite','sent → accepted | declined | expired | withdrawn','Private until accepted; decline is silent; a repeat invite after a decline waits 7 days; a block ends all invites from that sender.'],
['Pairing round','open → paired → live → closed','Pairs by score within tier; an odd seat gets a qualifier or a bye; re-pairs each round by standings.'],
['Daily board','open → closed → belt awarded','Closes at midnight show time; the belt needs the minimum number of duels.'],
['Guardrail','normal → tripped → responding → normal','A trip runs the written response; no campaign pauses if it leaves a guardrail without a live holder.']
""")

js_append('A', r"""
['POST','/v1/duel-invites','Invite a trader to a duel (private)','Duelist'],
['POST','/v1/duel-invites/:id/accept','Accept; makes the duel public and issues both passes','Duelist'],
['POST','/v1/duel-invites/:id/decline','Decline silently','Duelist'],
['POST','/v1/blocks','Block all invites from a trader','Duelist'],
['POST','/v1/contests/:id/pairings','Pair the floor for the next round','System'],
['GET','/v1/duels/:id','Duel, corners, rules, result and watch link','All'],
['POST','/v1/duels/:id/rematch','Ask for a rematch; needs the other corner to accept','Duelist'],
['GET','/v1/h2h/:a/:b','Head-to-head record between two traders','All'],
['GET','/v1/daily/:date','The Daily board and belt','All'],
['GET','/v1/guardrails','Six indicators, trip levels and status','Integrity']
""")

js_append('E', r"""
['duel.paired','show.{id}','round, pairs[duelId, a, b, scoreGap]','Pairing reveal, per-pair streams'],
['duel.result','show.{id}','duelId, winnerSeatId, scores, tieBreak','Duel card, head-to-head chip, Upset thumbnail'],
['invite.status','user.{id}','inviteId, status','Duel invite pass, notifications'],
['daily.update','daily.{date}','rows, beltTraderId, closesAt','The Daily board'],
['guardrail.tripped','ops','key, value, tripAt, response','Integrity monitor, Ledger']
""")

js_append('W', r"""
['Duel card · pair tile','to design','duel.*, standings.update','Copy either corner, Follow'],
['Duel invite pass','to design','invite.status','Accept, Decline, Block'],
['Rules strip','to design','static','None'],
['Head-to-head chip','to design','GET h2h, duel.result','Open record'],
['The Daily board','to design','daily.update','Open a duel'],
['Pairing reveal (L5)','to design','duel.paired','None (on air)'],
['Duel scorebug (L2)','to design','clock.tick, standings.update','None (on air)'],
['Versus lower third (L3)','to design','duel.*, GET h2h','None (on air)'],
['Pick a corner copy sheet','to design','GET proof (both corners), copy.capacity','POST copies (hold)'],
['Open Floor seat card','to design','GET floors, seats.count','Take a seat'],
['Duel result share card','to design','duel.result','Share, Watch the clip, Rematch'],
['Guardrail tile','to design','guardrail.tripped, GET guardrails','Open response'],
['Rivalry card','to design','GET h2h, invite.status','Ask for a rematch']
""")

js_prepend('DL', r"""
['02 Oct · 01:38','Figma','The twelve duel components are built on a new Figma page, Duels: components and variants bound to the Ezudo variables and text styles, three corner variables (corner/a, corner/b, duel/belt as aliases) and eleven tint variables for translucent paints, plus a review frame with every state.','The components now live where the style guide lives; tint variables because paint opacity on a bound variable is lost in instances.'],
['02 Oct · 01:27','Design system','The Design system tab leads with twelve duel components drawn from the tokens (Duel card, Duel scorebug, Versus lower third, Duel invite pass, Pick a corner, Head to head, The Daily, Open Floor seat card, Pairing reveal, Result share card, Rules strip, Guardrail tile) and two corner tokens; the shared foundations fold away underneath. Three duel thumbnails are drawn.','The tab copied from the first handbook said nothing about duels; the components are what makes the format recognisable on screen.'],
['02 Oct · 01:02','Handbook','A second handbook, Broadcast Your Trading Duels, carries the duel-led narrative with its own deck; the first handbook stays as it is.','The two directions can be compared side by side before either replaces the other.'],
['02 Oct · 01:02','Guardrails','Four campaigns hold the six duel guardrails, each guardrail by two: A He made more. He lost the duel. · B Every belt holder has a wipeout. · C There\'s always a seat at the bell. · D Every duel starts with a yes. A rules strip on every surface, a risk dashboard with trip levels, and a copy pre-flight for every asset.','A rule people can see shapes how the format is read; two keys per risk keep every risk covered when one campaign pauses.'],
['02 Oct · 00:37','Pitch','Promise: Broadcast your trading duels. Subline: Two traders, two audiences, one price. Definition: two traders, the same market and the same clock, scored on risk, live. Campaign 02, What\'s a trading duel?, teaches the term before the promise leads alone.','Names a format, not a person; builds a category inside the company name; scores 91 once the term is known (79 on day one).'],
['02 Oct · 00:29','Voice','Callout is retired from anything customers see; duels start with an invitation the other trader accepts. Duel a trader live and Improve the production value of your trading duels are retired.','A line that names a target invites harassment; production value is jargon.'],
['01 Oct · 23:36','Strategy','Duel First: lead the public story with the duel; the broadcast stays what creators and venues pay for.','Every duel has two audiences; the name, the mark and the lexicon already say duel.'],
['01 Oct','Producer','New contest and Go live are two acts: New contest creates the contest, its watch link and passes; Go live opens the doors; the host rings the bell (R215, R228).','Creating a contest never puts anything on air.'],
""")

# framing table: new rubric
i = s.index('FR=[')
j = s.index("$('#fr-body').innerHTML=", i)
j = s.index(';\n', j) + 2
s = s[:i] + r"""FR=[
['Clear at a glance',15,5,5,5,4,'All three new lines are short; E has two sentences.'],
['Speaks to the crowd',20,5,3,5,5,'F needs the term known; once it is, it speaks to every trading creator.'],
['Promises an outcome',15,5,2,2,4,'F names the format, not the gain; the subline carries the outcome (two audiences, one price).'],
['Only we can say it',20,2,4,5,4,'The term sits inside the company name; A could be any venue’s line.'],
['Memorable and repeatable',10,4,5,5,4,'Four words that fit a bio.'],
['Product can prove it',10,4,5,5,4,'The console that runs a duel is built.'],
['On brand',10,2,5,5,5,'The fight-night voice, at last in the headline.']
];
const frT=i=>FR.reduce((a,r)=>a+r[1]*r[i],0)/5;
const frC=(r,i)=>`<td class="mono"${r[i]===Math.max(r[2],r[3],r[4],r[5])?' style="color:var(--long);font-weight:600"':''}>${r[i]}</td>`;
$('#fr-body').innerHTML=FR.map(r=>`<tr><td class="term">${r[0]}</td><td class="mono">${r[1]}</td>${frC(r,2)}${frC(r,3)}${frC(r,4)}${frC(r,5)}<td class="muted">${esc(r[6])}</td></tr>`).join('')+`<tr><td class="term">Weighted score</td><td class="mono">100</td><td class="mono"><b>${frT(2)}</b></td><td class="mono"><b>${frT(3)}</b></td><td class="mono"><b>${frT(4)}</b></td><td class="mono"><b>${frT(5)}</b></td><td class="muted">F leads after Campaign 02; the definition leads until then; E supports.</td></tr>`;
""" + s[j:]

out = '/Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-trading-duels-handbook.html'
open(out, 'w').write(s)
print('wrote', out, len(s))
