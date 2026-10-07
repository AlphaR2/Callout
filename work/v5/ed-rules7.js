/* =====================================================================
   EarnDuel V7 · R425 (teammate line, 7 Oct) · The rules, in one place.
   "How this contest works": a dialog any player, the host or a spectator opens (Rules), built only from the room it is
   about (never a made-up fact on screen): the format, the field and its rounds (who goes through), the times, the start
   balance, how you are ranked, the limits, when trading is open, privacy and recording, and what happens if you reload,
   lose your connection or leave. The same text for everyone, so a player and the host read the same rules.
   RULES7.open(facts) · RULES7.fromConsole() (the host's console) · RULES7.fromRoom(room, venue) (a pass or watch page).
   ===================================================================== */
var RULES7 = (function(){
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const ROUND = { 1: 'Solo session', 2: 'Final', 4: 'Semi-final', 8: 'Quarter-final', 16: 'Round of 16', 32: 'Round of 32' };
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  /* the field halves each round to one winner (the console's own bracket rule) */
  function bracket(n){ if (n <= 1) return [1, 1]; if (n === 2) return [2, 1]; const b = []; let k = n; while (k >= 1) { b.push(k); if (k === 1) break; k = Math.max(1, Math.floor(k / 2)); } return b; }
  function roundsOf(size){ const b = bracket(size); return b.slice(0, -1).map((seats, i) => ({ name: ROUND[seats] || 'Round ' + (i + 1), seats, keep: b[i + 1] })); }
  const paperCfg = () => { try { return PAPERCORE.DEFAULTS; } catch (e) { return { startBalance: 10000, leverage: 5, ddLock: 0.15, latencyMs: 250, depthShare: 0.25 }; } };

  /* the facts from the host's console */
  function fromConsole(){ const v = window.__V7; if (!v) return null; const c = v.contest(); let r = null; try { r = ROOM7.cur(); } catch (e) {}
    let rounds = null; try { rounds = v.schedule().segs.filter(s => s.kind === 'round').map(s => ({ name: String(s.name).replace(/\w\S*/g, w => w[0] + w.slice(1).toLowerCase()), seats: s.seats, keep: s.keep })); } catch (e) {}
    let venue = null; if (c.play === 'canvas') { try { const vn = v.venueNow() || {}, list = typeof ROOMNET7 !== 'undefined' ? ROOMNET7.venueList() : []; venue = list.find(x => x.id === vn.id) || { name: vn.name }; } catch (e) {} }
    return { name: c.name || (r && r.name) || '', play: c.play === 'reveal' ? 'floor' : c.play, size: c.size, roundMin: c.roundMin, breakMin: c.breakMin || 0, preshowMin: c.preshowMin || 0,
      rounds: rounds && rounds.length ? rounds : roundsOf(c.size), timing: r && r.timing ? r.timing : null, hostPlays: r ? r.role !== 'host' : true, venue, online: !!(r && r.net) }; }
  /* the facts from a room as the room service gives it to a pass or the watch page */
  function fromRoom(room, venue){ if (!room) return null; const d = room.drum || {};
    return { name: room.name, play: room.play, size: room.size, roundMin: d.roundMin, breakMin: d.breakMin || 0, preshowMin: d.preshowMin || 0, rounds: roundsOf(room.size), timing: room.timing || null, hostPlays: !!room.hostPlays, venue: venue || null, online: true }; }

  function sections(f){ const P = paperCfg(), paper = f.play === 'paper', venue = f.play === 'canvas', floor = !paper && !venue, solo = f.size === 1;
    const vName = venue ? ((f.venue && f.venue.name) || 'the venue') : '', start = venue ? ((f.venue && f.venue.startBalance) || null) : P.startBalance;
    const when = !f.timing ? 'The host opens the doors when they go live.' : f.timing.mode === 'at' && f.timing.at ? 'The doors open at ' + new Date(f.timing.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '; the host rings the bell when the room is ready.' : 'The doors open when the host goes live; the host rings the bell when the room is ready.';
    const rounds = f.rounds || [], S = [];
    S.push(['How the contest runs', [when,
      (f.preshowMin ? 'A ' + f.preshowMin + '-minute pre-show comes first: the host introduces the field and nobody trades.' : 'There is no pre-show: the first round starts at the bell.'),
      solo ? 'One ' + f.roundMin + '-minute session.' : rounds.length === 1 ? 'One round: the ' + rounds[0].name.toLowerCase() + ', ' + f.roundMin + ' minutes, ' + rounds[0].seats + ' players, one winner.' : rounds.length + ' rounds of ' + f.roundMin + ' minutes' + (f.breakMin ? ', with a ' + f.breakMin + '-minute break between rounds' : '') + ':',
      ...(!solo && rounds.length > 1 ? rounds.map(r => r.name + ': ' + r.seats + ' players, the top ' + r.keep + ' go through' + (r.keep === 1 ? ' and win' : '')) : []),
      'Seats close at the bell: a player not let in by then does not play.']]);
    if (paper) S.push(['Your account', ['Every player trades their own paper account: ' + money(start) + ' to start, paper money, nothing real at stake.', 'Your orders are real orders: you choose the market, Long or Short, the size and the leverage, and each fills against the live order book (Phoenix perpetuals) with the market’s taker fee, at most ' + Math.round(P.depthShare * 100) + '% of the visible book per order.', rounds.length > 1 ? 'Every player who goes through starts the next round fresh at ' + money(start) + '.' : 'Nothing carries over after the contest.']]);
    if (venue) S.push(['Your account', ['You trade inside ' + esc(vName) + '’s own screen, on a contest account ' + esc(vName) + ' makes for you' + (start ? ' with ' + money(start) + ' to start' : '') + '. Your main ' + esc(vName) + ' account is never touched.', esc(vName) + ' fills your orders and reports every fill and balance to EarnDuel; that is what the scoreboard reads.']]);
    if (floor) S.push(['Your account', ['You trade on your own exchange account and share your screen. Only verified fills inside the contest window count.']]);
    S.push(['How you are ranked', floor ? ['By EarnDuel Score.', 'Only verified fills inside the contest window count.'] : ['By realised profit in dollars: the profit on trades you have closed, after fees.', 'A trade still open shows as open P&L on the scoreboard but does not count until you close it.', 'At the end of every round all trades are closed at the market, so the final result is complete. A tie goes to the higher account value.']]);
    if (!floor) S.push(['Limits', [(paper ? 'Leverage up to ' + P.leverage + '×, never above the market’s own maximum. ' : 'Leverage up to the contest’s cap, never above the market’s maximum. ') + 'An order larger than your free margin is refused, and the screen says why.',
      'The ' + Math.round(P.ddLock * 100) + '% loss limit: if your account falls ' + Math.round(P.ddLock * 100) + '% below its highest point, open trades included, your seat is locked: your trades are closed and you cannot trade again in this contest. Example: ' + money(start || 10000) + ' grows to ' + money((start || 10000) * 1.2) + ', then falls to ' + money((start || 10000) * 1.2 * (1 - P.ddLock)) + ': locked.']]);
    S.push(['When you can trade', floor ? ['During each round. Between rounds and before the bell, fills do not count.'] : ['Trading opens at each round’s bell and locks at its end' + (f.breakMin ? ' and through the break' : '') + '.', 'Before the bell and between rounds you can look, but orders are refused.']]);
    S.push(['Fair play and privacy', ['Nobody sees another player’s account, positions or chart: only you see yours. The scoreboard shows each player’s profit, rank and fills.', 'The show is recorded and may be clipped with your name. Your camera is on during rounds; the host can mute you.', 'Only the host decides who is let in, and when the bell rings.']]);
    S.push(['If something goes wrong', ['You reload or close the page: open your pass link again. You come back to your seat with your account and positions as they were; the show does not stop.', 'Your connection drops: the host is told, and your positions stay open at ' + (venue ? esc(vName) : 'the market') + ' until you are back or the round ends.', 'You leave the room: your trades are closed at the market and your seat is out; your realised profit stands. You cannot come back in after the bell.', 'The host reloads: the show goes on where it was, with every account kept.']]);
    return S; }

  /* the numbered sections, for the dialog and for a page that shows the rules as a screen (R431) */
  const body = f => sections(f).map((s, i) => '<section><h3><i>' + (i + 1) + '</i>' + esc(s[0]) + '</h3><ul>' + s[1].map(l => '<li>' + l + '</li>').join('') + '</ul></section>').join('');
  let openEl = null;
  function open(f){ if (!f) return; if (openEl) openEl.close(); const prev = document.activeElement, bk = document.createElement('div'); bk.className = 'edm-bk ru7-bk';
    const fmt = f.play === 'paper' ? 'Paper' : f.play === 'canvas' ? ((f.venue && f.venue.name) || 'Venues') : 'Open Floor';
    bk.innerHTML = '<div class="edm ru7" role="dialog" aria-modal="true" aria-labelledby="ru7T"><div class="ru7-h"><div><span class="ru7-k">THE RULES · ' + esc(fmt.toUpperCase()) + ' · ' + (f.size === 1 ? 'SOLO' : esc(f.size) + ' PLAYERS') + '</span><h2 id="ru7T">How this contest works</h2>' + (f.name ? '<p class="ru7-n">' + esc(f.name) + '</p>' : '') + '</div><button type="button" class="ru7-x" data-ru7="close" aria-label="Close">×</button></div>'
      + '<div class="ru7-b">' + body(f) + '</div>'
      + '<div class="edm-a"><button type="button" class="edm-o" data-ru7="close">Got it</button></div></div>';
    const close = () => { if (!openEl) return; openEl = null; document.removeEventListener('keydown', key, true); bk.remove(); try { prev && prev.focus && prev.focus(); } catch (e) {} };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } else if (e.key === 'Tab') { const b = [...bk.querySelectorAll('button')], i = b.indexOf(document.activeElement); e.preventDefault(); b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); } };
    bk.addEventListener('click', e => { if (e.target === bk || e.target.closest('[data-ru7="close"]')) close(); });
    document.addEventListener('keydown', key, true); document.body.appendChild(bk); openEl = { close }; bk.querySelector('.edm-o').focus(); }

  function evals(){ const R = [], add = (n, ok, d) => R.push({ name: n, ok: !!ok, detail: d || '' });
    const t = sections({ play: 'paper', size: 4, roundMin: 30, breakMin: 5, preshowMin: 5, rounds: roundsOf(4) }).map(s => s[1].join(' ')).join(' ');
    add('R425 · the rules come from the room: a field of 4 is a semi-final (top 2 through) then a final, with its own minutes', /Semi-final: 4 players, the top 2 go through/.test(t) && /Final: 2 players, the top 1 go through and win/.test(t) && /30 minutes/.test(t));
    add('R425 · the rules say how players are ranked: realised profit, open trades shown but not counted', /realised profit/.test(t) && /does not count until you close it/.test(t));
    return R; }
  return { open, body, fromConsole, fromRoom, sections, roundsOf, evals, close: () => openEl && openEl.close() };
})();
