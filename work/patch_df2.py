p='/Users/nzubechukwuezudo/Downloads/earnduel/outputs/earnduel-duel-first.html'; s=open(p).read()
def R(a,b,n=1):
    global s
    assert s.count(a)==n, (s.count(a), a[:90]); s=s.replace(a,b)

# css additions
R(".final{margin-top:56px;", """.def{border:1px solid var(--line);border-radius:16px;background:var(--surface);padding:24px;display:grid;gap:16px}
.def .term{font:700 clamp(22px,3.6vw,34px)/1.15 var(--display);margin:0;text-wrap:balance}
.def .term .b{color:var(--b)}
.def .sub{font-size:17px;color:var(--muted);margin:0}
.def blockquote{margin:0;padding:14px 16px;border-left:3px solid var(--b);background:var(--raised);border-radius:4px 10px 10px 4px;font-size:17px;line-height:1.5}
.def blockquote small{display:block;font:500 10.5px/1 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--faint);margin-bottom:8px}
.rules{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:0;padding:0;list-style:none}
.rules li{border:1px solid var(--line-soft);border-radius:10px;padding:10px 12px;font-size:13.5px;line-height:1.45;color:var(--muted)}
.rules li b{display:block;color:var(--text);font-size:14px;margin-bottom:2px}
.steps9{display:grid;gap:1px;background:var(--line);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.steps9>div{display:grid;grid-template-columns:150px minmax(0,1fr);gap:16px;background:var(--surface);padding:14px 16px}
.steps9 .k{font:500 10.5px/1.4 var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--faint);padding-top:2px}
.steps9 p{margin:0;font-size:15px;line-height:1.55}
.decided{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border:1px solid var(--b);border-radius:12px;background:var(--tint-b)}
.decided .mono{font-size:11px;letter-spacing:.08em;color:var(--b);white-space:nowrap;padding-top:3px}
.decided p{margin:0;font-size:15px}
@media (max-width:820px){.rules{grid-template-columns:minmax(0,1fr)}.steps9>div{grid-template-columns:minmax(0,1fr);gap:4px}.decided{flex-direction:column;gap:6px}}
.final{margin-top:56px;""")

# header + nav
R('<span class="chip v">Proposal</span>','<span class="chip v">Promise chosen</span>')
R('<span class="chip">1 Oct 2026</span>','<span class="chip">Updated 2 Oct 2026</span>')
R('<a href="#answer">Answer</a>','<a href="#answer">Answer</a>\n      <a href="#line">The line</a>')
R('<a href="#house">Message house</a>','<a href="#house">Message house</a>\n      <a href="#campaign">Campaign 02</a>')

# decision under the verdict boxes
R("""giving each pair its own stream and record.</p></div>
    </div>
  </section>""", """giving each pair its own stream and record.</p></div>
    </div>
    <div class="decided"><span class="mono">DECIDED · 2 OCT</span><p><b>The promise is "Broadcast your trading duels."</b> Campaign 02 teaches what a trading duel is before the line leads on its own. "Callout" is retired from anything customers see: duels start with an invitation the other trader accepts.</p></div>
  </section>

  <section class="s" id="line">
    <div class="sh">
      <span class="eyebrow">The line</span>
      <h2>Name the format, then own it</h2>
    </div>
    <div class="def">
      <p class="term">Broadcast your <span class="b">trading duels</span>.</p>
      <p class="sub">Two traders, two audiences, one price.</p>
      <blockquote><small>The definition · said the same way everywhere</small>A trading duel is two traders, the same market and the same clock, scored on risk, live.</blockquote>
      <ul class="rules">
        <li><b>Same clock</b>Both corners trade the same markets in the same rounds, from the same bell.</li>
        <li><b>Scored on risk</b>EarnDuel Score decides it, never raw P&amp;L, with a minimum number of trades.</li>
        <li><b>Tapped out</b>A 15% drawdown ends a trader's duel.</li>
        <li><b>Same price</b>Copiers fill in the trader's own order, at the trader's price.</li>
        <li><b>Nothing riding on it</b>No money between the two traders and no money on who wins.</li>
      </ul>
    </div>
    <div class="read" style="margin-top:22px">
      <p>The line names a format, not a person. That matters for safety: a line like "Duel a trader live" points the reader at someone to go after, while "your trading duels" describes what you do and leaves the who to an invitation the other trader accepts.</p>
      <p>It also builds a category. Today traders don't duel, so on day one the line asks the reader to picture something new. That is the job of Campaign 02. Whoever teaches people to do something gets to name it, and here the name of the thing is already inside the name of the company: every "trading duel" is half of "EarnDuel".</p>
      <p>The definition protects the term. It carries the rules (score, drawdown cap, same price), so a rival who borrows the words without the rules is visibly running something else.</p>
    </div>
    <div class="tw" style="margin-top:6px">
      <table>
        <thead><tr><th></th><th>Broadcast your trading duels</th><th>Duel a trader live. We'll broadcast it.</th></tr></thead>
        <tbody>
          <tr><td class="k">Works on day one</td><td>Not alone. It needs the campaign to teach the term.</td><td>Yes. The reader knows what a trader is.</td></tr>
          <tr><td class="k">Long-term payoff</td><td>Owns a category named after the brand.</td><td>A good line, nothing more.</td></tr>
          <tr><td class="k">Invitation and harassment risk</td><td>Low. It names a format.</td><td>Higher. It names a target.</td></tr>
          <tr><td class="k">Says what you get</td><td>Only with the subline: two audiences, one price.</td><td>Weakly.</td></tr>
          <tr><td class="k">Cost</td><td>Education spend first.</td><td>Cheaper to start.</td></tr>
          <tr><td class="k">Role</td><td><b>Promise</b> (creator headline, bios, end cards)</td><td>Retired. "Duel a trader. Meet their audience." stays as a supporting line.</td></tr>
        </tbody>
      </table>
    </div>
  </section>""")

# loop + lexicon + product shape: invitation, not callout
R('<div><b>Callout</b><span>Chen challenges Ada. The boarding pass is the challenge.</span></div>','<div><b>Invite</b><span>Chen invites Ada to a duel. The boarding pass is the invitation.</span></div>')
R('<div><b>Rematch</b><span>The loser calls it. Head to head: 1–0.</span></div>','<div><b>Rematch</b><span>Either trader asks; both accept. Head to head: 1–0.</span></div>')
R('<tr><td class="k">Challenge</td><td>Chen called you out</td><td>Boarding pass · Callout · accept or decline</td></tr>','<tr><td class="k">Invitation</td><td>Chen invited you to a trading duel</td><td>Boarding pass · Duel invite · accept or decline</td></tr>')
R('<p><b>Never on screen:</b> bet, wager, odds, back, stake on.','<p><b>Never on screen:</b> bet, wager, odds, back, stake on, call out, ducked.')
R('<h3>Callout</h3><p>A 1v1 a trader starts. The boarding pass carries the challenge. Both corners share one watch link, instant or scheduled, with the same 2-day, 1-hour and 30-minute reminders.</p><span class="st todo">To build · callout and accept</span>','<h3>Duel invite</h3><p>A 1v1 a trader sets up. The boarding pass carries the invitation, and the duel goes public only when the other trader accepts. Both corners share one watch link, instant or scheduled, with the same 2-day, 1-hour and 30-minute reminders.</p><span class="st todo">To build · invite and accept</span>')
R('<td>Callout as a contest type: two seats, challenge and accept, decline without public shaming</td>','<td>Duel as a contest type: two seats, invite and accept, decline privately</td>')

# message house
R('<div class="new">Duel a trader. Meet their audience.<small>Same outcome (audience), now with the mechanism that delivers it.</small></div>','<div class="new">Broadcast your trading duels.<small>Subline: "Two traders, two audiences, one price." While the campaign teaches the term, ads open with the definition and the line closes them. "Duel a trader. Meet their audience." stays as a supporting line.</small></div>')
R('<div class="new">02 · Call out a trader. Settle it live.<small>Delete keeps winning creators on cost; Callout wins them on reach and rivalry.</small></div>','<div class="new">02 · What\'s a trading duel?<small>Delete keeps winning creators on cost. Campaign 02 makes the format known, so the promise can lead on its own.</small></div>')

# campaign section before risks
R('  <section class="s" id="risks">', """  <section class="s" id="campaign">
    <div class="sh">
      <span class="eyebrow">Campaign 02 · the playbook's nine steps</span>
      <h2>What's a trading duel?</h2>
    </div>
    <div class="read"><p>Campaign 01 (Delete) wins creators on cost. Campaign 02 teaches the format, so "Broadcast your trading duels" means something the first time a trader reads it. It runs the Campaign Playbook's workflow: every step is filled before anything ships.</p></div>
    <div class="steps9">
      <div><span class="k">The feeling</span><p>"Anyone can post a P&amp;L screenshot. Nobody can fake beating someone live." (The playbook's "screenshots don't count", turned into a reason to duel.)</p></div>
      <div><span class="k">The promise</span><p>Broadcast your trading duels: two traders, the same market and clock, scored on risk, live, and produced for you.</p></div>
      <div><span class="k">The proof</span><p>Real duels between known creators, with EarnDuel Score and drawdown on screen the whole time. The result can't be faked because it happened live, under rules.</p></div>
      <div><span class="k">The hook asset</span><p>A 30-second "What's a trading duel?" cut from a real duel: the bell, two faces split screen, one card each, the result by score, the definition on the end card. Plus the rules card: one image with the definition and the five rules.</p></div>
      <div><span class="k">Channels</span><p>1 · Seeded duels between signed creators: both post the one watch link, so each audience learns the format from someone they already follow. 2 · X, TikTok, Reels and Shorts with Versus thumbnails. 3 · Trading Telegram and Discord groups: the rules card and the watch link, not an ad. 4 · Paid only once a hook wins organically.</p></div>
      <div><span class="k">The yes moment</span><p>"Set up a duel" → sign up → invite a trader you know. It goes public when they accept. No one is challenged in public.</p></div>
      <div><span class="k">First win</span><p>Within a day: the first duel produced, and the Versus clip posted to both traders' audiences with no editing.</p></div>
      <div><span class="k">Keep loop</span><p>The Daily board with its belt, rematches between the same pair, and a weekly "duels of the week" recap.</p></div>
      <div><span class="k">Measure</span><p>Term recall (the share of reached traders who can say what a trading duel is), mentions and searches of "trading duel", duels set up, invites accepted, cross-audience share, rematch rate.</p></div>
    </div>
    <div class="grid3" style="margin-top:16px">
      <div class="card"><span class="tag">Phase 1 · teach</span><h3>The definition leads</h3><p>Every ad and post opens with the definition and the rules card. The promise is the sign-off.</p></div>
      <div class="card"><span class="tag">Phase 2 · show</span><h3>Seeded duels</h3><p>Known creators duel each other on a regular schedule, so the format has faces people already follow.</p></div>
      <div class="card"><span class="tag">Phase 3 · claim</span><h3>The promise leads</h3><p>When term recall reaches the bar in the test below, "Broadcast your trading duels" leads on its own, without the definition.</p></div>
    </div>
  </section>

  <section class="s" id="risks">""")

# risks
R('Qualifiers seed a pool of verified traders who accept callouts.','Qualifiers seed a pool of verified traders open to duel invites.')
R('<tr><td class="k">Callouts turn into harassment</td><td>A callout is public only once accepted.','<tr><td class="k">Invites turn into harassment</td><td>A duel is public only once both traders accept. Customer-facing copy never says "call out".')

# test
R('<h3>Delete against Callout</h3>','<h3>Delete against "What\'s a trading duel?"</h3>')
R('<h3>Ten callout duels</h3><p>Pair signed creators by size and run them as Callouts with one watch link.','<h3>Ten seeded duels</h3><p>Pair signed creators by size and run them as invited duels with one watch link.')
R('<tr><td>Callout ads match or beat Delete on cost per contest created</td>','<tr><td>Campaign 02 ads match or beat Delete on cost per contest created</td>')
R("""          <tr><td>Duelists back for another contest within 7 days</td><td class="mono">≥ 40%</td><td>The Daily has to create a habit.</td></tr>""","""          <tr><td>Duelists back for another contest within 7 days</td><td class="mono">≥ 40%</td><td>The Daily has to create a habit.</td></tr>
          <tr><td>Reached traders who can say what a trading duel is</td><td class="mono">≥ 40%</td><td>The bar for phase 3: the promise leads without the definition.</td></tr>""")
R('cross-audience share, callout acceptance, rematch rate, daily return.','cross-audience share, invite acceptance, rematch rate, daily return, term recall.')

# verdict
R('<h2>Yes. Make the duel the story and keep the broadcast as the engine.</h2>','<h2>Broadcast your trading duels. Teach the term first, then let it lead.</h2>')
R('the handbook changes in six places: the Overview headline, the message house, deck slides 1–2, the lexicon (Corner for copying, The Daily, Callout), Campaign 02 and the default thumbnail variant (duel-led).','the handbook changes in six places: the Overview headline ("Broadcast your trading duels."), the message house, deck slides 1–2, the lexicon (trading duel, Corner for copying, The Daily, Duel invite), Campaign 02 ("What\'s a trading duel?") and the default thumbnail variant (duel-led).')

# rubric
R('<th>A · current promise</th><th>C · supporting</th><th>D · Callout</th><th>E · Meet their audience</th></tr>','<th>A · current promise</th><th>C · supporting</th><th>D · Call out a trader</th><th>E · Meet their audience</th><th>F · Broadcast your trading duels (day one)</th><th>F · after Campaign 02</th><th>G · Improve the production value</th></tr>')
R("""    ['Clear at a glance',15,5,4,5,4],
    ['Speaks to the crowd',20,5,3,4,5],
    ['Promises an outcome',15,5,3,2,4],
    ['Only we can say it',20,2,5,5,4],
    ['Memorable and repeatable',10,4,4,5,4],
    ['Product can prove it',10,4,4,5,4],
    ['On brand',10,2,3,5,5]""","""    ['Clear at a glance',15,5,4,5,4,5,5,3],
    ['Speaks to the crowd',20,5,3,4,5,3,5,2],
    ['Promises an outcome',15,5,3,2,4,2,2,2],
    ['Only we can say it',20,2,5,5,4,4,5,3],
    ['Memorable and repeatable',10,4,4,5,4,5,5,2],
    ['Product can prove it',10,4,4,5,4,5,5,4],
    ['On brand',10,2,3,5,5,5,5,3]""")
R("""    ['A · current promise','Grow your trading audience with EarnDuel.',tot(2),''],
    ['C · supporting line','Tomorrow’s trading desk is social…',tot(3),''],
    ['D · campaign line','Call out a trader. Settle it live.',tot(4),'d'],
    ['E · proposed promise','Duel a trader. Meet their audience.',tot(5),'d']""","""    ['F · chosen promise, after Campaign 02','Broadcast your trading duels.',tot(7),'d'],
    ['E · supporting line','Duel a trader. Meet their audience.',tot(5),'d'],
    ['F · chosen promise, day one','Broadcast your trading duels.',tot(6),'d'],
    ['A · current promise','Grow your trading audience with EarnDuel.',tot(2),''],
    ['C · supporting line today','Tomorrow’s trading desk is social…',tot(3),''],
    ['D · retired (names a target)','Call out a trader. Settle it live.',tot(4),''],
    ['G · retired (jargon)','Improve the production value of your trading duels.',tot(8),'']""")
R("var hi=function(r,i){var m=Math.max(r[2],r[3],r[4],r[5]);","var hi=function(r,i){var m=Math.max.apply(null,r.slice(2));")
R("return '<tr><td class=\"k\">'+r[0]+'</td><td class=\"mono\">'+r[1]+'</td>'+hi(r,2)+hi(r,3)+hi(r,4)+hi(r,5)+'</tr>';","return '<tr><td class=\"k\">'+r[0]+'</td><td class=\"mono\">'+r[1]+'</td>'+[2,3,4,5,6,7,8].map(function(i){return hi(r,i)}).join('')+'</tr>';")
R("""<td class="mono"><b>'+tot(2)+'</b></td><td class="mono"><b>'+tot(3)+'</b></td><td class="mono"><b>'+tot(4)+'</b></td><td class="mono"><b>'+tot(5)+'</b></td></tr>';""","""'+[2,3,4,5,6,7,8].map(function(i){return '<td class="mono"><b>'+tot(i)+'</b></td>'}).join('')+'</tr>';""")
R('<p class="muted small" style="margin-top:12px">A and C are the handbook\'s own scores. I scored D and E myself, so treat them as a hypothesis.','<p class="muted small" style="margin-top:12px">A and C are the handbook\'s own scores. I scored D to G myself, so treat them as a hypothesis. F is scored twice: on day one the reader doesn\'t know what a trading duel is (3 on reach); after Campaign 02 the term is known and owned (5 on reach and on "only we can say it"). No score fixes F\'s outcome gap, which is why the subline carries the outcome.')
R('<h2>Duel-led lines fix the two places the current promise is weak</h2>','<h2>The chosen line wins once the term is known</h2>')

# footer
R('EarnDuel · Duel First · proposal, 1 October 2026','EarnDuel · Duel First · proposal, 1 October 2026, updated 2 October 2026 (promise chosen)')
R("scores D and E and every threshold are proposals.","scores D to G and every threshold are proposals.")
open(p,'w').write(s); print('ok')
