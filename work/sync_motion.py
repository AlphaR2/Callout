def ed(f,pairs):
    s=open(f).read()
    for a,b in pairs:
        assert s.count(a)>=1,(f,a[:80]); s=s.replace(a,b,1)
    open(f,'w').write(s)
RULES=[('R251','Motion runs on the show clock','Every on-air animation is a timeline seeked to the show clock, never a free-running animation; any frame renders from its time, so playback, seeking and the recording match (extends R196).'),
('R252','One hero at a time','A hero moment owns the frame; alerts and lower thirds queue behind it. Exits are faster than entrances and every entrance has an exit. Only the EarnDuel · Motion tokens are used on air.'),
('R253','Data never makes noise','Continuously changing data (P&amp;L, prices, ranks, tags, strips, sidebars, race bars) animates small and silently. Sound marks a change of state, never a change of number.'),
('R254','One palette, one key','Only cues in the sound manifest (S0–S14, B1–B3) play on air, all in D. No coins, cash registers, slot or crowd sounds; losses are quiet and never comic.'),
('R255','Voice first','Host and caller always win: beds duck 12 dB and effects 6 dB under a voice; no sting starts within 1.5 s of a caller starting.'),
('R256','Loudness','The program measures −14 LUFS integrated (±1), true peak at or below −1 dBTP; every test recording is measured in CI and fails the build if out of range.'),
('R257','Sting budget','One sting at a time, at least 2 s apart, at most 6 a minute inside a heat; beds only in the pre-show, walk-in, break and result, plus the tension layer in the last 5 minutes.'),
('R258','The operator holds the fader','The Producer has an audio desk (effects, bed level, tension layer, kill-all); the compositor page is the single mix, so the program and the recording sound the same.')]
# ---- build doc
rows=''.join(f'\n      <tr><td class="n">{r}</td><td><b>{t}</b></td><td>{d}</td><td class="n">P5</td></tr>' for r,t,d in RULES)
r250='<tr><td class="n">R250</td><td><b>The layout is part of the rundown</b></td><td>The brain picks a layout for every segment and cut; traffic rules count per zone.</td><td class="n">P5</td></tr>'
ed('live-rooms.src.html',[
 ('<span class="chip">Proposed rules R232–R250</span>','<span class="chip">Proposed rules R232–R258</span>'),
 ('6 · Proposed rules · R232–R250','6 · Proposed rules · R232–R258'),
 (r250, r250+rows),
 ('a containment check on every layout, overlay and frame size.</li></ul>','a containment check on every layout, overlay and frame size.</li><li>Motion and sound (R251–R258, Overlay Sequencing §15): every on-air animation runs on the show clock (GSAP timelines from the Figma motion studies, EarnDuel · Motion tokens); a Web Audio cue engine on the same clock with the sound palette S0–S14 and beds B1–B3 in D, voice-first ducking, a −14 LUFS program checked in CI, and a Producer audio desk. P0 cues first: countdown and GO, TIME bell, results reveal, new leader, tapped out, champion, sonic logo and stinger.</li></ul>'),
 ('Nine accounts and about a dozen installs.','Ten accounts and about fifteen installs.'),
 ('<tr><td><b>Phoenix perps</b></td>','<tr><td><b>ElevenLabs</b></td><td>Drafts and variants of the sound cues and beds (Overlay Sequencing §15); the final kit is a sound designer’s</td><td><code>ELEVENLABS_API_KEY</code></td><td>REST API</td><td>ElevenLabs skills: <code>npx skills add elevenlabs/skills</code></td><td>Creator $22/mo (commercial use on paid plans)</td></tr>\n        <tr><td><b>Phoenix perps</b></td>'),
 ('so new graphics (the Fours bracket, the timeline’s doors segment) come from file 0y5FgDAx9wrAQNGT4j7PGC rather than from memory.</li>','so new graphics (the Fours bracket, the timeline’s doors segment) come from file 0y5FgDAx9wrAQNGT4j7PGC rather than from memory. Its motion skills (figma-use-motion, figma-implement-motion, get_motion_context) read the B9 motion studies’ keyframes.</li>\n      <li><b>GSAP</b> for on-air timelines (<code>npm i gsap</code>, free with all plugins) and GreenSock’s skills: <code>npx skills add https://github.com/greensock/gsap-skills</code>. Phase 2 only: the Rive MCP (desktop editor) and <code>npx skills add remotion-dev/skills</code>.</li>'),
 ('proposed R232–R250 ·','proposed R232–R258 ·'),
 ('· Reveal shelved 2 Oct</footer>','· Reveal shelved 2 Oct · motion and sound (R251–R258) 2 Oct</footer>'),
])
s=open('live-rooms.src.html').read()
i=s.find('<tr><td class="n">D10</td>'); j=s.find('</tr>',i)+5
s=s[:j]+'\n      <tr><td class="n">D11</td><td>Motion and sound supply</td><td>GSAP runs every on-air timeline; Figma Motion is the design source (B7, B9); a sound designer makes the sonic logo and master kit (estimate US$1.5k–5k, 2–3 quotes); ElevenLabs (Creator, $22/mo) drafts cues and beds. Rive ($17 a seat a month) and Remotion come in phase 2 for hero pieces and rendered clips.</td><td class="n">P5</td></tr>'+s[j:]
open('live-rooms.src.html','w').write(s)
# ---- prompt
p=open('live-rooms.prompt.md').read()
p=p.replace('this build proposes R232–R250','this build proposes R232–R258',1)
a='- D10 Fours runtime:'; i=p.find(a); j=p.find('\n',i)
p=p[:j]+'\n- D11 Motion and sound: GSAP runs every on-air timeline; Figma Motion (B7 storyboards, B9 motion studies) is the design source; the sonic logo and master kit come from a sound designer; ElevenLabs (ELEVENLABS_API_KEY, Creator plan) drafts cues and beds; Rive and Remotion are phase 2.'+p[j:]
a='- Done when: an eight-player Fours show runs end to end'
assert a in p
p=p.replace(a,'- Motion and sound (R251–R258): build Overlay Sequencing §15 exactly. Every on-air animation is a GSAP timeline seeked to the show clock (no free-running CSS on air), using only the EarnDuel · Motion tokens; read the B9 motion studies (Figma file 0y5FgDAx9wrAQNGT4j7PGC, Broadcast page, frames "M1 · Lead change" to "M6 · Scorebug") with get_motion_context and match their keyframes. A Web Audio cue engine in the compositor page schedules S0–S14 and beds B1–B3 on the same clock, with buses, voice-first ducking (beds −12 dB, effects −6 dB), a limiter at −1 dBTP and the sting budget; the Producer gets an audio desk (effects, bed level, tension layer, kill-all). Until the designer\'s kit lands, use ElevenLabs drafts from the §15 prompts. Add GSAP, the GSAP skills and the ElevenLabs skills to SKILLS_AND_APIS.md. Done when: the frame test (20 random times, playback vs seek) matches pixel for pixel, the countdown never flickers in a recording, and every test recording measures −14 LUFS ±1.\n'+a,1)
a='R250 The layout is part of the rundown'
assert a in p
p=p.replace(a,a+' · R251 Motion runs on the show clock · R252 One hero at a time · R253 Data never makes noise · R254 One palette, one key · R255 Voice first · R256 Loudness · R257 Sting budget · R258 The operator holds the fader',1)
assert '</script' not in p
open('live-rooms.prompt.md','w').write(p)
# ---- rulebook
s=open('v5/rb_v2.html').read()
i=s.find('<tr><td><b>R250</b></td>'); j=s.find('</tr>',i)+5
rr=''.join(f'\n    <tr><td><b>{r}</b></td><td><b>{t}.</b> {d}</td><td>Proposed · Overlay Sequencing §15 (2 Oct)</td></tr>' for r,t,d in RULES)
s=s[:j]+rr+s[j:]; open('v5/rb_v2.html','w').write(s)
ed('v5/build_docs.py',[("IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R248', 'The stage grid'), ('R249', 'A camera is never covered'), ('R250', 'The layout is part of the rundown')]]",
 "IDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R248', 'The stage grid'), ('R249', 'A camera is never covered'), ('R250', 'The layout is part of the rundown')]]\nIDX += [(r, t, '#v2-44', '§44 · Live Rooms') for r, t in [('R251', 'Motion runs on the show clock'), ('R252', 'One hero at a time'), ('R253', 'Data never makes noise'), ('R254', 'One palette, one key'), ('R255', 'Voice first'), ('R256', 'Loudness'), ('R257', 'Sting budget'), ('R258', 'The operator holds the fader')]]"),
 ('R232–R250:','R232–R258:')])
# ---- handover
s=open('v5/ho_v2.html').read()
i=s.find("<p><b>Stage grid (2 Oct; R248–R250 proposed).</b>"); j=s.find('</p>',i)+4
s=s[:j]+"\n<p><b>Motion and sound (2 Oct; R251–R258 proposed).</b> Overlay Sequencing gains §15. What existed: 35 motion tokens (EarnDuel · Motion), five static storyboards (B7), CSS entrances for about ten overlays in the Producer, and no program sound (only Reveal's operator-side card rip and tick). The section adds a gap analysis of every overlay (motion: hero, standard, micro or none; sound: a cue or silent; P0–P2); research on comparable shows (F1, esports, poker, game shows); the placement (the overlay sequencer, with the sonic identity mastered in the brand system); a weighted tool rubric (chosen: GSAP as the runtime, Figma Motion as the design source, Web Audio as the sound runtime, a sound designer for the sonic logo and kit, ElevenLabs for drafts with ELEVENLABS_API_KEY; Rive and Remotion phase 2); the motion system on the existing tokens; the sound palette S0–S14 and beds B1–B3 in D with ElevenLabs draft prompts; mix and loudness (−14 LUFS, −1 dBTP, voice-first ducking, sting budget); and an operator audio desk. Six motion studies were animated in Figma (Broadcast page, B9: M1 lead change morph, M2 tapped out, M3 the bell, M4 standings reveal, M5 champion, M6 scorebug rank swap). Their keyframes were read back and are played in §15 by a clock-driven player with prototype Web Audio sound and a sound board. Build: Live Rooms P5, D11.</p>"+s[j:]
open('v5/ho_v2.html','w').write(s)
# ---- pipeline
s=open('v5/ap_body.html').read()
i=s.find('<p><b>The stage grid (proposed R248–R250).</b>'); j=s.find('</p>',i)+4
s=s[:j]+'\n<p><b>Motion and sound (proposed R251–R258).</b> Every cue the director fires now also carries its motion and its sound. Timelines and sound cues run on the show clock, so the program and the recording match frame for frame. Data changes (P&amp;L, ranks, tags, strips) move silently. State changes that matter get one cue from a fixed palette in D: the sonic logo and stinger at segment changes, ticks and GO at the bell, the closing bell at TIME, a cue each for new leader, big fill, stopped out, tapped out, combo, cut line, upset and champion, and soft ticks as results reveal. The traffic controller treats stings like alerts: one at a time, at least 2 s apart, at most 6 a minute in a heat. Voices duck everything. Beds play in the pre-show, walk-in, break and result, with a tension layer in the last 5 minutes when the cut is close. The operator has an audio desk with a kill-all. See Overlay Sequencing §15.</p>'+s[j:]
open('v5/ap_body.html','w').write(s)
print('ok')
