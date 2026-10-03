import re
p='inv/handbook.html'; s=open(p).read()
MEMO='https://claude.ai/code/artifact/34e3fc3f-7b40-4989-8206-b90785a4d5bb'
API='https://claude.ai/artifact/9qEnu7UWXacHKND3mwcx5o'
desks=open('fig/desks.b64').read().strip()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:60],s.count(a)); s=s.replace(a,b)
rep('<span class="chip v">Dated 28 Sep 2026</span>','<span class="chip v">Dated 30 Sep 2026</span>')
rep('<span class="chip">v0.9 · design complete, pre-build</span>','<span class="chip">v1.0 · design complete, raising pre-seed</span>')

# ---- Overview: the raise + desks, after thesis
thesis_end='with creators and content first and the trade as the action inside it.</p></div>\n'
ov=thesis_end+f'''
  <div class="block">
    <div class="eyebrow">The raise · <a href="{MEMO}">investment memo</a></div>
    <h2>$750K pre-seed on a post-money SAFE at a $7M cap, in two tranches.</h2>
    <p class="lede">$300K at signing buys the proof: counsel’s regulatory memo, the non-custodial copy flow live on one venue, the production clip pipeline, 10 weekly live shows and a compliance and business-development hire. $450K is released when four gates are met: a venue has paid for a pilot, 10 shows have aired with real fills, 30% of viewers return week over week, and counsel has signed off the design.</p>
    <div class="grid3">
      <div class="panel stat"><span class="n">5 of 5</span><span class="l">investor-council judges said yes with conditions, at $50K–$500K each; every condition is a tranche-2 gate</span><span class="s">Crypto fund · creator economy · regulatory · operator · analyst</span></div>
      <div class="panel stat"><span class="n">$4.0M</span><span class="l">year-3 net revenue in the base case (bear $1M, bull $15M); at 8–12× that is 4.6–6.9× the cap</span><span class="s">Creators $1.2M · venues $0.95M · sponsorship $0.86M · routing $0.95M</span></div>
      <div class="panel stat"><span class="n">0</span><span class="l">custody and orders placed for users in version 1: every copy is signed by the viewer’s own wallet on the venue</span><span class="s">Pooled order and profit share only through a licensed partner</span></div>
    </div>
  </div>

  <div class="block">
    <div class="eyebrow">The framing · for venues and investors · <a href="{API}">Leaderboard and Identity API §9.1</a></div>
    <h2>Every room is a trading desk.</h2>
    <p class="lede">Every trading community already trades together. EarnDuel scores each one like a desk: its P&amp;L, the volume it trades and the fees it pays on Solana, from signed trades on members’ linked wallets. That turns a chat room into measurable order flow a venue can buy, and the public ledger on the website adds every desk up: volume, fees on Solana, rooms live, copies filled, paid to creators and traders on the board.</p>
    <figure style="margin:0"><img src="data:image/webp;base64,{desks}" alt="One room equals one desk: Maya’s Room with desk P&amp;L, volume and fees on Solana, beside a desk board ranking six example desks" style="width:100%;height:auto;border-radius:12px;display:block"><figcaption class="muted" style="font-size:12px;margin-top:6px">Illustrative figures. One wallet counts for one desk at a time.</figcaption></figure>
  </div>
'''
rep(thesis_end,ov)

# ---- Bloomberg corrections (overview)
rep('<p class="lede">Bloomberg earns $15B a year, more than ICE ($13.1B), the largest listed exchange group.',
    '<p class="lede">Bloomberg earns an estimated $15B a year (it is private), more than ICE’s $12.64B of total revenue in FY2025, the largest listed exchange group.')
rep('Priced at CME’s multiple it would be worth about $212B. EarnDuel follows the same order: creators first, broadcasting second, the venue last.</p>',
    'Priced at CME’s multiple it would be worth about $212B. EarnDuel follows the same order: creators first, broadcasting second, the venue last.</p>\n    <p class="note">Read this as a framework for where value sits, not as data. The investor council asked that the valuation case rest on the bottom-up model in the <a href="'+MEMO+'">investment memo</a>; Bloomberg’s revenue is an estimate and eToro’s multiple changes with the revenue line used.</p>')

# ---- Pitch: the ask block after first block
pitch_anchor='creators and content first, then the trade, and the two are one object.</p>\n  </div>\n'
ask=pitch_anchor+f'''
  <div class="block">
    <h3>The ask · <a class="k" href="{MEMO}">investment memo</a></h3>
    <p class="muted">$750K pre-seed, post-money SAFE, $7M cap (about 10.7%). The first tranche only pays for proof; the second only moves when the proof is in.</p>
    <div class="tablewrap"><table>
      <thead><tr><th>Tranche</th><th>Amount</th><th>Released when</th><th>What it buys</th></tr></thead>
      <tbody>
        <tr><td class="term">1</td><td class="mono">$300K</td><td>At signing</td><td>Counsel’s memo; non-custodial copy flow on one venue; clip pipeline; 10 weekly live shows; compliance and BD hire</td></tr>
        <tr><td class="term">2</td><td class="mono">$450K</td><td>All four gates met, targeted within 6 months</td><td>Second venue; 30 creators on recurring shows; desk board and public ledger live; runway to a priced seed</td></tr>
      </tbody>
    </table></div>
    <ol class="lines">
      <li><span><b>Gate 1.</b> A venue has paid for a pilot ($1,500 or more, cash received) with a $4,900-a-month renewal option.</span></li>
      <li><span><b>Gate 2.</b> 10 live shows aired with real viewers and real fills, cost per show measured.</span></li>
      <li><span><b>Gate 3.</b> 30%+ of viewers return week over week across 6 consecutive shows.</span></li>
      <li><span><b>Gate 4.</b> Counsel’s memo signed, the non-custodial design live, and profit share cleared or held behind a named licensed partner.</span></li>
    </ol>
  </div>

  <div class="block">
    <h3>The investor council · five independent judges</h3>
    <p class="muted">A seed crypto fund, a creator-economy investor, a fintech regulatory partner, a growth operator and a financial analyst each scored the same fact pack without seeing the others. All five: yes with conditions.</p>
    <div class="tablewrap"><table>
      <thead><tr><th>Dimension</th><th>Score /10</th><th>What raises it</th></tr></thead>
      <tbody>
        <tr><td class="term">Founder–market fit</td><td class="mono">6</td><td>A second operator on compliance and venue sales</td></tr>
        <tr><td class="term">Market</td><td class="mono">7</td><td>Already strong</td></tr>
        <tr><td class="term">Product</td><td class="mono">5–6</td><td>A real show on a real venue with real viewers</td></tr>
        <tr><td class="term">Business model</td><td class="mono">3–4</td><td>One paid pilot; creators paying from earnings</td></tr>
        <tr><td class="term">Distribution</td><td class="mono">3–4</td><td>60% creator return, 25K median views a show, 30% viewer return</td></tr>
        <tr><td class="term">Defensibility</td><td class="mono">3–4</td><td>Desk history and verified track records only EarnDuel holds</td></tr>
        <tr><td class="term">Risk (higher is safer)</td><td class="mono">2</td><td>Non-custodial version 1, confirmed by counsel</td></tr>
      </tbody>
    </table></div>
    <p class="note"><b>Regulatory design statement:</b> EarnDuel never takes custody of user funds and never places an order for a user. Automatic copying with profit share is licensed activity in the EU, UK and Nigeria, so version 1 copies are one-tap and user-signed, leaders earn from prize pots and subscriptions, and the pooled order and 10% profit share return only through a licensed partner.</p>
  </div>
'''
rep(pitch_anchor,ask)

rep('and its $15B of revenue would make it the largest exchange group in the world.','and its estimated $15B of revenue (it is private) would top ICE’s $12.64B.')
rep('and eToro, copy trading without a show, at about 2×. Priced as copy trading, EarnDuel is small; priced as distribution, it is in Robinhood’s market.</p>',
    'and eToro, copy trading without a show, at about 2× (the figure depends on which revenue line is used). Priced as copy trading, EarnDuel is small; priced as distribution, it is in Robinhood’s market. This is a framework, not the valuation case; the round is priced bottom-up in the memo.</p>')

# ---- Slides
old_sl=s[s.index('const SL=['):s.index('];',s.index('const SL=['))+2]
new_sl='''const SL=[
['Title','Grow your trading audience with EarnDuel. Subline: traders duel live, and viewers copy them at their price.'],
['The thesis','Tomorrow’s trading desk is social: people trade by copying the creators they watch. Exchanges bolt that on; EarnDuel is built for it from the ground up.'],
['Why now','Robinhood Social (March 2026) proves demand with manual copying only; venues already pay for attention (Kick, pump.fun); onchain venues like Hyperliquid have execution and no audience.'],
['The problem','Venues start with trades and bolt on content; followers lose while leaders win (97% vs 43–48%).'],
['The creator problem','Trading creators juggle five tools, and clip money leaks to middlemen.'],
['The product','Just stream your trades, we’ll do the rest: the produced show, 47 on-air graphics, clips in every format, thumbnails, copy links, invites and seats, in one app.'],
['Old way vs EarnDuel','$6,657 a month of tools, hires and middlemen against $99 a month; one record in, six finished deliverables out.'],
['Every room is a trading desk','Each community scored by desk P&L, volume and fees on Solana; the public ledger adds every desk up. Order flow a venue can buy, measured before it spends.'],
['Why it is fair','Same price for leader and copier; ranked by risk-adjusted score; drawdown always shown.'],
['Regulatory design','EarnDuel never takes custody and never places an order for a user. Version 1 copies are user-signed; pooled orders and profit share only through a licensed partner.'],
['Market','$310B creator economy, ~120B hours of live viewing, 10–20M copy traders.'],
['Business model','Venues $4,900 a month or a $1,500 pilot; creators $29 / $99 / $299 with the first show free and Pro paid from earnings; sponsorship around a $5K–$50K pot; routing fees.'],
['Year-3 model','Base $4.0M net revenue (bear $1M, bull $15M); at 8–12× that is 4.6–6.9× the cap. Bloomberg and κ are the framework, not the case.'],
['The first 90 days','30 hand-recruited Solana and perps streamers, a fixed weekly show, two paid venue pilots. Pull: 60% creator return, 25K median views, 30% viewer return.'],
['The council','Five independent judges, five yeses with conditions; every condition is a tranche-2 gate.'],
['The ask','$750K post-money SAFE at $7M: $300K now buys the proof, $450K releases on four gates.']
];'''
s=s.replace(old_sl,new_sl)

# ---- Decisions
dl='const DL=[\n'
rep(dl,dl+"['30 Sep · 17:10','Raise','The investment memo is written from a five-judge investor council: $750K pre-seed on a post-money SAFE at a $7M cap, $300K at signing and $450K on four gates. The Overview and Pitch now lead with the ask, the council and the desks framing; Bloomberg and κ are marked as a framework, with ICE corrected to $12.64B (FY2025) and Bloomberg’s $15B marked as an estimate (R207).','Every judge said yes with conditions; tranches turn each condition into a gate, so an investor can commit today with $300K at risk before demand is proven.'],\n['30 Sep · 17:05','Regulation','Version 1 is non-custodial by construction: EarnDuel never takes custody and never places an order for a user. Copies are one-tap and user-signed; the pooled order and 10% profit share return only through a licensed partner (R207).','Automatic copying with profit share is licensed activity in the EU, UK and Nigeria; this keeps the show, clips, desks and copy link while removing the licence question for the first 12 months.'],\n['30 Sep · 16:00','Framing','Every room is a trading desk: each community scored by desk P&L, volume and fees on Solana; a public ledger of totals across all rooms on the website (R205–R206).','Desk volume and fees are the numbers a venue pays for.'],\n")

# ---- Sources (pitch)
src_anchor='<li>Social trading playbook (internal document supplied by the founder): 97% vs 43–48% study, 40% copy-first, Bybit WSOT 2025.</li>'
rep(src_anchor, src_anchor+'''
      <li><a href="https://ir.theice.com/press/news-details/2026/Intercontinental-Exchange-Reports-Strong-Full-Year-2025-Results/default.aspx">ICE full-year 2025 results</a></li>
      <li><a href="https://robinhood.com/us/en/newsroom/robinhood-social-beta">Robinhood Social beta</a></li>
      <li><a href="https://www.coinperps.com/learn/hyperliquid-statistics">Hyperliquid statistics, CoinPerps</a></li>
      <li><a href="https://www.esma.europa.eu/press-news/esma-news/esma-provides-guidance-supervision-copy-trading-services">ESMA guidance on copy trading</a> · <a href="https://www.esma.europa.eu/publications-data/questions-answers/2463">MiCA Q&amp;A 2463</a></li>
      <li><a href="https://www.fca.org.uk/news/press-releases/fca-leads-international-crackdown-illegal-finfluencers">FCA on illegal finfluencers</a></li>
      <li><a href="https://sec.gov.ng/documents/1319/Investments_and_Securities_Act_2025_x9rSXtI.pdf">Nigeria Investments and Securities Act 2025</a></li>''')
open(p,'w').write(s); print(len(s))
