import os
D = os.path.dirname(os.path.abspath(__file__)); P = lambda f: os.path.join(D, f)
ho = open(P('ho_v2.html')).read()
if 'Build valuation (2 Oct 2026)' not in ho:
    a = '<h3 id="v5-open">V5.6 · Open items</h3>'
    ho = ho.replace(a, '<p><b>Build valuation (2 Oct 2026).</b> A replacement-cost valuation of the build lives in <code>earnduel-build-valuation.html</code>. Method: COCOMO II on de-duplicated authored code (3.10 MB across the five apps, 40 characters a line, less 20%: 66.3 KSLOC, 296 engineering person-months), plus 1 designer and 1 product manager per 7 engineers (381 person-months in all), priced in four hiring markets and run without AI, with AI tools (÷1.20) and AI-native (÷3). Central figures, with AI tools: US $7.92M, UK $3.72M, Eastern Europe and LatAm $3.13M, Nigeria $1.55M; a team needs 17–24 months against the 39 working days of the build (11 Aug to 2 Oct 2026, to be confirmed). Re-run it when the apps grow: the inputs are in <code>valuation.json</code>. It does not change the pipeline or any rule.</p>\n' + a)
open(P('ho_v2.html'), 'w').write(ho)
ap = open(P('ap_body.html')).read()
if 'Build valuation' not in ap:
    a = '<p><b>The rail (R231).</b>'
    ap = ap.replace(a, '<p><b>Build valuation.</b> Replacement cost of the pipeline and apps as of 2 Oct 2026 is recorded in the EarnDuel Build Valuation page (US $7.92M with AI tools; $1.55M–$9.51M across markets and scenarios). No change to the pipeline.</p>\n' + a)
open(P('ap_body.html'), 'w').write(ap)
print('ok')
