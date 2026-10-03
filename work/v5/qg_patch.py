import os
D = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(D, 'golive.js'); s = open(p).read()
def one(a, b):
    global s
    assert s.count(a) == 1, a[:70]; s = s.replace(a, b)
one("""    rows.push({ ok: cam, tx: 'Your camera · ' + (cam ? 'live' : 'off · going live asks for it'), step: 1, check: !cam });
    rows.push({ ok: !muted, tx: 'Mics · ' + (seated - muted) + ' of ' + seated + (muted ? ' (' + muted + ' muted)' : '') + ' · simulated', step: 1, check: !!muted });
    rows.push({ ok: true, tx: 'Markets · ' + env.instruments().length + ' venues streaming prices', step: 1 });
    if (S.spons !== 'off') { const fix = S.partners.filter(p => p.fix).length; rows.push({ ok: !fix, tx: 'Partners · ' + (fix ? S.partners.filter(p => p.fix).map(p => p.v + ' ' + p.note.toLowerCase()).join(' · ') : 'all approved for air') + ' · simulated', step: 2, check: !!fix }); }
    rows.push({ ok: true, tx: 'The turn · ' + (env.get('turn') === 'floor' ? 'Open Floor · 60 s tape delay · verified fills only' : 'Sealed Reveal · one lock, one price, one flip'), step: 1 });
    return rows; }""",
"""    /* Figma 195:5490 · the pre-flight list: Sponsorship, Cameras, Mics, Markets, Partners, Clip desk (Seats only when it needs a look) */
    if (rows.length && rows[rows.length - 1].tx.indexOf('Seats') === 0 && rows[rows.length - 1].ok && !rows[rows.length - 1].check) rows.pop();
    if (S.spons !== 'paid') rows.unshift({ ok: true, tx: 'Sponsorship · ' + (S.spons === 'free' ? 'free, no funding gate' : 'off, no funding gate'), step: 1 });
    const mutedNames = seats.filter(s => s.taken && S.mics[s.id] === false).map(s => s.name), camLive = (cam ? 1 : 0) + Math.max(0, seated - 1);
    rows.push({ ok: camLive === seated, tx: 'Cameras · ' + camLive + ' of ' + seated + ' live' + (cam ? '' : ' · yours comes on when you hold') + ' · seats simulated', step: 1, check: camLive !== seated });
    rows.push({ ok: !muted, tx: 'Mics · ' + (seated - muted) + ' of ' + seated + (muted ? ' (' + mutedNames.slice(0, 2).join(', ') + (muted > 2 ? ' +' + (muted - 2) : '') + ' muted)' : '') + ' · simulated', step: 1, check: !!muted });
    rows.push({ ok: true, tx: 'Markets · ' + env.instruments().length + ' venue' + (env.instruments().length === 1 ? '' : 's') + ' streaming prices', step: 1 });
    if (S.spons !== 'off') { const fix = S.partners.filter(p => p.fix).length; rows.push({ ok: !fix, tx: 'Partners · ' + (fix ? S.partners.filter(p => p.fix).map(p => p.v + ' ' + p.note.toLowerCase()).join(' · ') : 'all approved for air') + ' · simulated', step: 2, check: !!fix }); }
    else rows.push({ ok: true, tx: 'Partners · off, no sponsor slots on air', step: 1 });
    rows.push({ ok: true, tx: 'Clip desk · ' + (env.clipDesk ? env.clipDesk() : 'records the program from the first bell'), step: 1 });
    return rows; }""")
one("return { 1: null, 2: skipped(2) ? ['', 'SKIPPED'] :", "return { 1: null, 2: skipped(2) ? ['off', 'OFF'] :")
one("3: skipped(3) ? ['', 'SKIPPED'] :", "3: skipped(3) ? ['off', 'OFF'] :")
one("4: block ? ['short', block + ' BLOCKING'] : check ? ['amber', check + ' TO CHECK'] : null }; }", "4: block ? ['short', block + ' BLOCKING'] : ['signal', 'READY'] }; }")
one("<em>' + (g.ok ? 'HOLD FOR A SECOND' :", "<em>' + (g.ok ? 'READY · HOLD 1.5 S' :")
one("const p = Math.min(1, (performance.now() - t0) / 900);", "const p = Math.min(1, (performance.now() - t0) / 1500);")
one("<i class=\"gl-foot\">ANYTHING NOT READY LINKS BACK TO ITS STEP · THE RAIL BADGES SHOW WHERE</i>", "<i class=\"gl-foot\">CHECK ITEMS WARN BUT DO NOT BLOCK · BLOCKING ITEMS STOP THE HOLD</i>")
one("(S.spons === 'paid' ? funding(false) : sec('Go live', S.spons === 'free' ? 'FREE SPONSORSHIP · NO FUNDING GATE' : 'SPONSORSHIP OFF · NO FUNDING GATE'))",
    "(S.spons === 'paid' ? funding(false) : '<div class=\"gl-uns\"><b>' + (S.spons === 'free' ? 'Free sponsorship' : 'Unsponsored show') + '</b><p>No funding gate. ' + (S.start === 'scheduled' ? 'Scheduled start: the doors open at ' + esc(S.doors || '09:00') + ' and the first bell rings at ' + esc(S.bell || '09:35') + '.' : 'Instant start: the pre-show runs for two minutes after you hold, then the first bell.') + (S.spons === 'free' ? ' Offers only need accepting.' : ' Sponsorship can be switched on for the next show.') + '</p></div>')")
one("capT = live ? 'ON AIR' : S.start === 'scheduled' ? 'FIRST BELL IN' : 'READY WHEN YOU HOLD', capS = live ? env.clock() : S.start === 'scheduled' ? 'DOORS ' + esc(S.doors || '09:00') + ' · BELL ' + esc(S.bell || '09:35') : 'TWO-MINUTE PRE-SHOW',",
    "capT = live ? 'ON AIR' : S.start === 'scheduled' ? 'FIRST BELL IN' : 'START', capS = live ? env.clock() : S.start === 'scheduled' ? 'DOORS ' + esc(S.doors || '09:00') + ' · BELL ' + esc(S.bell || '09:35') : 'INSTANT · WHEN YOU HOLD',")
one("'</span></div>' + env.led(ledTx) + '</div><button class=\"gl-x\"", "'</span></div>' + (live || S.start === 'scheduled' ? env.led(ledTx) : '') + '</div><button class=\"gl-x\"")
one("gate().ok ? 'READY · HOLD TO GO LIVE' :", "gate().ok ? 'STEP 4 OF 4 · ' + (S.start === 'scheduled' ? 'SCHEDULED' : 'INSTANT') + ' · SPONSORSHIP ' + S.spons.toUpperCase() + (skipped(2) && skipped(3) ? ' · STEPS 2 AND 3 SKIPPED' : '') :")
open(p, 'w').write(s)
c = open(os.path.join(D, 'golive.css')).read()
c += """
/* Figma 195:5439 · Go live · quick game (instant + sponsorship off) */
.gl-step.skip{opacity:.55} .gl-step.skip .l{color:var(--ed-ink-300)}
.gl-b.off{background:var(--ed-ink-800);color:var(--ed-ink-300)} .gl-b.signal{background:rgba(79,214,200,.16);color:var(--ed-brand-signal)}
.gl-pfs{gap:12px} .gl-pf{min-height:36px;padding:8px 10px}
.gl-pf .sq{min-width:23px;height:20px;padding:3px 7px;border-radius:5px;font-size:10px;letter-spacing:.08em;box-sizing:border-box}
.gl-foot{font-size:11px;letter-spacing:.08em}
.gl-uns{display:flex;flex-direction:column;gap:6px;padding:16px 18px;border-radius:12px;background:var(--ed-ink-900);border:1px solid var(--ed-ink-700)} .gl-uns b{font-family:var(--ed-font-body);font-weight:600;font-size:16px;color:var(--ed-paper)} .gl-uns p{margin:0;font-size:13px;line-height:1.45;color:var(--ed-ink-300)}
.gl-hold:not(.off):not(.end){background:var(--ed-brand-volt);border-color:var(--ed-ink-700);border-radius:14px;color:var(--ed-ink-950)} .gl-hold:not(.off):not(.end) i{background:var(--ed-ink-950)} .gl-hold:not(.off):not(.end) b,.gl-hold:not(.off):not(.end) em{color:var(--ed-ink-950)} .gl-hold:not(.off):not(.end) .fill{background:rgba(11,12,14,.22)}
.gl-foot2{min-height:88px}
"""
open(os.path.join(D, 'golive.css'), 'w').write(c)
print('patched')
