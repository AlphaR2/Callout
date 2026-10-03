# Figma parity audit · 28 Sep 2026, batch 8 (file 0y5FgDAx9wrAQNGT4j7PGC, 5 pages)

Status: OK built to the frame · PART built, with the gap named · MISS not built · DEV a deliberate deviation (named).
Apps: A = Arena V5 · P = Producer V5 · S = Spectator V1 · K = the show kit (in P).

## App components (12:1230)
| Component | Node | Status | Where / note |
|---|---|---|---|
| Icons ×28 | 12:1232 | OK | all |
| Venue mark ×4 · venue tag ×3 | 29:2460 | OK | all |
| LED digit, colon, timer | 21:2363 | OK | all |
| Badge ×8 | 12:1335 | PART | Rare, Voice unused |
| P&L pill ×3 · Button ×7 | 12:1346 · 12:1374 | OK | |
| Room standings · accordion | 58:2497 / 66:1256 | OK | A (room + board sheet), S (rail, Copy page) |
| Trade card ×7 · risk slider ×2 · voice note · ticket ×2 · consent ×2 | 15:1806 · 19:1450 | OK | A |
| Stat cell · avatar · toolbar item · ticker item · timeline seg | 14:* | OK | |
| Seat tile ×6 | 14:1280 | PART | Out/Voice states not drawn |
| Widgets (HUD, session header, room stats, room panel, ticker, timeline, dock, camera box) | 17:1182 | OK | |
| Position banner | 18:1413 | PART | |
| Leaderboard row ×4 tiers · Leaderboard widget | 18:1467 · 18:1468 | OK | P/S on air (ovlb2: sparkline, trophy, you/first tints) |
| Bracket match | 18:1540 | OK | inside the Bracket L4 (ed-bx) |
| Lower third widget | 18:1558 | OK | |
| C1 Copy sheet ×5 · copy status chip ×3 · copy wave toast | 61:3214 · 61:3240 · 61:3241 | OK | S (setup this trade · auto-copy · copying · paused · ended; chip copying · paused · following; wave toast) |

## Broadcast (22:1116)
| Component | Node | Status | Note |
|---|---|---|---|
| B0 pipeline, layer rules, event table, safe areas | 22:1130 | OK | R66 as amended by R98; PED fallback queue on the B0 table |
| Brand bug L1 ×3 (Live, Replay, Break) | 23:1484 | OK | x1638; BREAK reachable while live; pulse |
| Scorebug L2 | 23:1120 | OK | slides off under L4 except scene keeps |
| Lower third L3 ×6 | 23:1323 | OK | Trader seed + avg R; Stat this round; Market volatility; Caller = guest on the line (handles seeded) |
| Alert L5 ×7 | 23:1393 | OK | tone border .7 + glow; eliminated; TIME = round length; y54 with the scorebug off |
| Countdown ×4 | 25:1377 | OK | L5 piece; punch, linear drain, rays, exits 3.6 s |
| Round title ×3 · battle card ×4 · versus 1v1 · 3-way · lineup | 25:1438 · 25:1532 · 25:1533 | OK · DEV | versus kicker says ROUND n, not BOUT n (field format, no pairings); slam motion |
| Race bar · H2H · P&L race · donut/recap · trade of the round · poll | 26:* | OK | ed-bx |
| Bracket · round results · champion · podium · up next | 27:* | OK | up next in amber on the break card |
| Program feed placeholders | 28:1728 | OK | compositor camera silhouette to Figma geometry |
| Scenes 1–9 | 28:1908 | OK | one-tap presets + Shift+1…9 (R97); starting-soon and break cards; scrim; scene 5 multi-L3 |
| Strips: activity, markets, partners, stack, partner markets, sponsor tab | 30:3588 | OK | activity = trader actions; Markets 44; Partners 56 |
| Motion storyboards | 31:3881 | OK · PART | L3, L5, versus, countdown, lock stinger built; show-open/outro stings use the lock |
| Compositor parity | — | PART | every layer and strip redrawn to geometry; L4 moments other than countdown/soon/break drawn as a titled card |

## Invites & IRL (45:1116) — the show kit
| Artwork | Node | Status | Note |
|---|---|---|---|
| Boarding pass ×3 tiers · QR · barcode | 45:1117 | OK · DEV | real QR (ECC H, claim link + serial); barcode decorative as in Figma |
| Wallet pass · email invite · post 4:5 · story 9:16 | 46:2203 | OK · DEV | email is a design comp (SVG); the ESP HTML build is a seam |
| Credential ×4 roles · seat placard · print spec · spec notes | 47:3398 | OK | notes shipped as PRINT-NOTES.txt in the zip |

## Social V2 (65:1116)
| Frame | Node | Status | Note |
|---|---|---|---|
| Spectator V2.1 above the fold · rail tabs | 115:14070 · 115:14417 | OK | S Watch |
| Spectator V2 desktop (scrolls) | 68:1592 | OK | superseded by V2.1; research card + copier league used |
| Spectator mobile portrait · landscape | 82:6587 · 82:7123 | OK · DEV | basket CTA is a volt tint (5% volt rule) |
| Spectator Copy · League · Rooms · Hall of champions | 106:12112 · 106:12499 · 107:12454 · 107:13269 | OK | league/squads/Hall history seeded (SIMULATED) |
| Social feed · copy · share (mobile) | 69:3550 · 69:4078 · 69:4223 | OK | Story/Post export PNG via downloads |
| Proof strip · capacity meter · verified tick · score | 66:1116 | OK | |
| Copy sheet V2 (this trade · basket) | 66:1430 | OK | |
| Signal ×4 · share card · research card · leader desk · portfolio + copier league · room chat | 67:1251 | OK | |
| Producer V2 on-air components | 72:4458 | PART | copier league overlay not on air |
| Trader V2.1 · Producer V4.2 (all orientations) | 68:2703 · 83:* · 118:16143 | OK | |
| Go live V3 ×4 · quick game · free sponsorship | 191:* · 195:5439 · 195:45112 | OK | quick game built (V5.10) |

## Identity (0:1)
| Item | Node | Status | Note |
|---|---|---|---|
| Mark (Curl Clasp · Mono ink) | 2:2 · 95:1672 | OK | byte-identical master |
| Lockups (horizontal dark, volt, stacked) · app icon | 3:54 | OK | K |
| Contrast system · usage variants | 109:2000 · 109:2597 | PART | Mono white variant not generated |
| Stickers / seal (win screens, belt) | 7:382 · 10:997 | OK | sticker sheet: 01 Guard, the seal, the badge, eight fight words |
| Fight-night vocabulary | 3:351 | OK · DEV | Combo, Belt holder, Tapped out in the Arena; Slip not adopted (decision) |
