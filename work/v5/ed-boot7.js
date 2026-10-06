/* =====================================================================
   EarnDuel V7 · R414 · The page you are about to see, drawn before it exists (teammate line, 6 Oct).
   On a reload the app used to show three pages in a row: V6's default console first (a stranger's "Thursday Open"),
   then the start screen, and only then the page the address named (~1 second in). Now this head script, which runs
   before anything is painted, reads the address, hides the app, and draws a skeleton of the page that address names
   (start · New contest · the passes steps · the console · the Paper terminal · the watch page · a guest's pass). It
   leaves when that page is really on screen and stays put (two checks in a row, never before 350 ms, so it never
   flashes), or after 8 s whatever happens. It carries no data: shapes only, nothing invented (standing rule 6).
   ===================================================================== */
(function(){
  'use strict';
  if (typeof document === 'undefined') return;
  var h = location.hash || '', root = document.documentElement, t0 = Date.now();
  if (/^#testseat=/.test(h) || /[?&]noboot\b/.test(location.search)) return; /* test tabs and the suites' bare loads keep the old behaviour */
  var kind = /^#watch=/.test(h) ? 'watch' : /^#contest=[^&]+&role=seat&pass=/.test(h) ? 'guest' : /^#\/new/.test(h) ? 'new' : /^#\/room\/[^/]+\/(passes|settings|golive)/.test(h) ? 'steps' : /^#\/room\/[^/]+\/terminal/.test(h) ? 'terminal' : /^#\/room\//.test(h) ? 'console' : (typeof ED_PASS_SITE !== 'undefined' && ED_PASS_SITE) ? 'guest' : 'start';
  if (h && h !== '#' && !/^#\/(new|room\/|$)/.test(h) && kind !== 'watch' && kind !== 'guest') return; /* an address this app does not route (a producer link, an old hash) keeps the old behaviour: no skeleton to wait for */
  var el = document.createElement('div'); el.id = 'edBoot'; el.className = 'edb-' + kind; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Loading EarnDuel'); el.setAttribute('aria-live', 'polite');
  var b = function(c, s){ return '<i class="sk ' + c + '"' + (s ? ' style="' + s + '"' : '') + '></i>'; };
  var brand = '<div class="edb-brand">' + b('c', 'width:34px;height:34px') + b('', 'width:110px;height:16px') + '</div>';
  var rail = '<div class="edb-rail">' + b('c') + b('c') + b('c') + b('c') + '</div>';
  var VIEW = {
    start: '<div class="edb-in edb-narrow">' + brand + '<div class="edb-gap"></div>' + b('', 'width:62%;height:40px') + b('', 'width:44%;height:18px') + '<div class="edb-gap"></div><div class="edb-row">' + b('', 'width:220px;height:56px;border-radius:14px') + b('', 'width:150px;height:56px;border-radius:14px') + '</div><div class="edb-gap"></div>' + b('', 'width:100%;height:64px;border-radius:14px') + b('', 'width:180px;height:14px') + '</div>' + rail,
    'new': '<div class="edb-top">' + b('', 'width:130px;height:36px;border-radius:12px') + '<div class="edb-row">' + b('p') + b('p') + b('p') + '</div></div><div class="edb-in edb-two"><div class="edb-col">' + b('', 'height:56px;border-radius:12px') + b('', 'height:230px;border-radius:14px') + b('', 'height:50px;border-radius:12px') + b('', 'height:50px;border-radius:12px') + b('', 'height:50px;border-radius:12px') + '</div><div class="edb-col edb-side">' + b('', 'aspect-ratio:16/9;border-radius:14px') + b('', 'width:60%;height:14px') + '</div></div>',
    steps: '<div class="edb-top">' + b('', 'width:130px;height:36px;border-radius:12px') + '<div class="edb-row">' + b('p') + b('p') + b('p') + '</div></div><div class="edb-in edb-narrow2"><div class="edb-col">' + b('', 'width:40%;height:16px') + b('', 'width:55%;height:34px') + '<div class="edb-row">' + b('p') + b('p') + b('p') + '</div>' + b('', 'height:44px;border-radius:12px') + '<div class="edb-row">' + b('', 'width:90px;height:34px;border-radius:10px') + b('', 'width:110px;height:34px;border-radius:10px') + b('', 'width:90px;height:34px;border-radius:10px') + '</div>' + b('', 'height:68px;border-radius:12px') + b('', 'height:68px;border-radius:12px') + b('', 'height:68px;border-radius:12px') + '</div></div>',
    console: '<div class="edb-stats">' + b() + b() + b() + b() + b() + b() + '</div><div class="edb-in edb-stage"><div class="edb-col">' + b('', 'height:22px;width:50%') + b('', 'aspect-ratio:16/9;border-radius:16px;border:2px solid transparent') + b('', 'height:70px;border-radius:12px') + '</div></div><div class="edb-dock">' + b('', 'width:360px;height:52px;border-radius:16px') + '</div>' + rail,
    terminal: '<div class="edb-top">' + b('', 'width:150px;height:30px;border-radius:10px') + b('', 'width:110px;height:30px;border-radius:10px') + '</div><div class="edb-in edb-two"><div class="edb-col">' + b('', 'height:44px;border-radius:12px') + b('', 'height:340px;border-radius:14px') + b('', 'height:90px;border-radius:12px') + '</div><div class="edb-col edb-side">' + b('', 'height:46px;border-radius:12px') + b('', 'height:46px;border-radius:12px') + b('', 'height:46px;border-radius:12px') + b('', 'height:54px;border-radius:12px') + '</div></div>',
    watch: '<div class="edb-in edb-two"><div class="edb-col">' + b('', 'aspect-ratio:16/9;border-radius:16px') + b('', 'width:50%;height:26px') + b('', 'width:30%;height:14px') + '</div><div class="edb-col edb-side">' + b('', 'height:90px;border-radius:12px') + b('', 'height:90px;border-radius:12px') + b('', 'height:90px;border-radius:12px') + '</div></div>',
    guest: '<div class="edb-top">' + brand + b('', 'width:92px;height:30px;border-radius:999px') + '</div><div class="edb-in edb-narrow2"><div class="edb-col">' + '<div class="edb-row">' + b('p') + b('p') + b('p') + b('p') + '</div>' + b('', 'width:70%;height:34px') + b('', 'width:90%;height:16px') + b('', 'aspect-ratio:11/4;border-radius:14px') + '<div class="edb-grid2">' + b('', 'height:44px') + b('', 'height:44px') + b('', 'height:44px') + b('', 'height:44px') + '</div>' + b('', 'height:48px;border-radius:12px') + '</div></div>'
  };
  el.innerHTML = VIEW[kind]; root.classList.add('ed-boot'); root.appendChild(el);
  var q = function(s){ return document.querySelector(s); }, vis = function(e){ return !!e && !e.hidden && e.getClientRects().length > 0; };
  function ready(){ try {
    if (q('#v7RouteMiss') && vis(q('#v7RouteMiss'))) return true;
    if (kind === 'guest') { if (typeof PASSHOLD !== 'undefined' && PASSHOLD && PASSHOLD.site) return !!q('#v7PassHold'); var st = typeof PASSHOLD7 !== 'undefined' ? PASSHOLD7.state : null; return st === 'found' || st === 'held' || st === 'offline'; }
    if (kind === 'watch') return !!q('#v7Watch');
    if (kind === 'start') return vis(q('#v7Home')) && document.body.classList.contains('v7-fresh');
    if (kind === 'new' || kind === 'steps') return vis(q('#r7Sheet'));
    if (kind === 'terminal') return !vis(q('#v7Home')) && !!q('#pd') && document.body.classList.contains('sg-on') && !!q('.ppv7');
    return !vis(q('#v7Home')) && !!q('#pd') && document.body.classList.contains('sg-on') && !document.body.classList.contains('v7-fresh');
  } catch (e) { return false; } }
  var ok = 0, gone = false;
  function done(){ if (gone) return; gone = true; clearInterval(iv); root.classList.add('ed-boot-out'); setTimeout(function(){ root.classList.remove('ed-boot', 'ed-boot-out'); if (el.parentNode) el.parentNode.removeChild(el); }, 180); }
  var iv = setInterval(function(){ var age = Date.now() - t0; if (age > 8000) { done(); return; } if (age < 350) return; ok = ready() ? ok + 1 : 0; if (ok >= 2) done(); }, 50);
  window.EDBOOT = { kind: kind, done: done, get on(){ return !gone; } };
})();
